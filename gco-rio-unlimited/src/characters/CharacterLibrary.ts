import type { AnimationGroup } from "@babylonjs/core/Animations/animationGroup";
import type { AssetContainer } from "@babylonjs/core/assetContainer";
import type { Skeleton } from "@babylonjs/core/Bones/skeleton";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import type { Material } from "@babylonjs/core/Materials/material";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import type { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import type { Geometry } from "@babylonjs/core/Meshes/geometry";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { VertexBuffer } from "@babylonjs/core/Buffers/buffer";
import type { Scene } from "@babylonjs/core/scene";
import { assetUrl } from "../core/assets";
import { Animator } from "./Animator";
import { type Accessory, type BodyFrame, HATS, buildAccessories, measureFrame } from "./accessories";
import { type Build, deformBody, forwardOf } from "./build";
import { type GarmentKind, bindJoints, buildGarments } from "./garments";
import { type BodyData, dominantBones, windingOf } from "./shapes";
import { BONE_MAP, type RestPose, restPoseOf, retargetGroup } from "./retarget";
import type { Look } from "./looks";

/** Tons de pele (multiplicam a textura do corpo, que é de tom médio). */
export const SKIN_TONES = [1.12, 1.0, 0.88, 0.74, 0.58, 0.44];
export const HAIR_COLORS: ReadonlyArray<[number, number, number]> = [
  [0.09, 0.07, 0.06], [0.2, 0.13, 0.08], [0.38, 0.24, 0.13], [0.62, 0.46, 0.26], [0.55, 0.53, 0.5], [0.04, 0.04, 0.05],
];

interface BodyTemplate {
  body: "m" | "f";
  container: AssetContainer;
  rest: Map<string, RestPose>;
  bodyMesh: Mesh;
  skeleton: Skeleton;
  data: BodyData;
  joints: Map<string, Vector3>;
  wind: 1 | -1;
  eyes: ArrayLike<number> | null;
  brows: ArrayLike<number> | null;
  /** Um por tipo de corpo, montado na primeira pessoa que usar. */
  variants: Map<Build, BodyVariant>;
  clips: Map<string, AnimationGroup>;
  toneMats: Map<number, Material>;
}

/** Corpo de um biotipo: geometria própria (exceto o original), roupas e medidas. */
interface BodyVariant {
  geometry: Geometry | null;
  garments: Map<GarmentKind, VertexData>;
  garmentMeshes: Map<GarmentKind, Mesh>;
  frame: BodyFrame;
  accMeshes: Map<string, Mesh>;
}

/** Personagem montado na cena. */
export interface Character {
  id: string;
  /** Nó de posição e direção no mundo (pés na origem). */
  root: TransformNode;
  meshes: AbstractMesh[];
  skeleton: Skeleton;
  animator: Animator;
  /** Grupos de animação deste personagem (por nome do clipe). */
  animatorGroups: Map<string, AnimationGroup>;
  nodes: Map<string, TransformNode>;
  look: Look;
  setVisible(v: boolean): void;
  dispose(): void;
}

/**
 * Biblioteca de personagens: carrega corpos, cabelos e animações uma vez e
 * monta personagens com aparência própria (corpo, tom de pele, cabelo, roupas,
 * altura) que compartilham geometria, texturas e animações.
 */
export class CharacterLibrary {
  private readonly bodies = new Map<"m" | "f", BodyTemplate>();
  private hair!: AssetContainer;
  private animSource!: AssetContainer;
  private animRest!: Map<string, RestPose>;
  private readonly fabricMats = new Map<string, PBRMaterial>();
  private readonly hairMats = new Map<number, Material>();
  private accMat: PBRMaterial | null = null;

  private constructor(private readonly scene: Scene) {}

  static async load(scene: Scene): Promise<CharacterLibrary> {
    const [{ LoadAssetContainerAsync }, { GLTFLoaderAnimationStartMode }] = await Promise.all([
      import("@babylonjs/core/Loading/sceneLoader"),
      import("@babylonjs/loaders/glTF/glTFFileLoader"),
      import("@babylonjs/loaders/glTF/2.0/glTFLoader"),
    ]);
    const { registerBuiltInGLTFExtensions } = await import("@babylonjs/loaders/glTF/2.0/Extensions/dynamic");
    registerBuiltInGLTFExtensions();
    const lib = new CharacterLibrary(scene);
    // nenhuma animação começa sozinha: o carregador do glTF tocava a primeira
    // do arquivo, e se a cena desenhasse um quadro antes de ler a pose de
    // repouso (os outros arquivos ainda carregando), a "pose de repouso" saía
    // num quadro dessa animação e todos os clipes redirecionados ficavam tortos
    // (o boneco parado aparecia agachado no ar; v0.11.1 e v0.12.0)
    const load = (file: string) =>
      LoadAssetContainerAsync(assetUrl(`personagens/${file}`), scene, {
        pluginExtension: ".glb",
        pluginOptions: { gltf: { animationStartMode: GLTFLoaderAnimationStartMode.NONE } },
      });
    const [homem, mulher, cabelos, anim] = await Promise.all([load("homem.glb"), load("mulher.glb"), load("cabelos.glb"), load("animacoes.glb")]);
    lib.hair = cabelos;
    lib.animSource = anim;
    lib.animRest = restPoseOf(anim.transformNodes);
    for (const g of anim.animationGroups) g.stop();
    lib.bodies.set("m", lib.prepareBody(homem, "m"));
    lib.bodies.set("f", lib.prepareBody(mulher, "f"));
    return lib;
  }

  private prepareBody(container: AssetContainer, body: "m" | "f"): BodyTemplate {
    const boneNames = new Set(Object.values(BONE_MAP));
    const nodes = container.transformNodes.filter((n) => boneNames.has(n.name) || n.name.endsWith("_leaf_l") || n.name.endsWith("_leaf_r"));
    const rest = restPoseOf(nodes);
    const skeleton = container.skeletons[0]!;
    const bodyMesh = container.meshes
      .filter((m): m is Mesh => m instanceof Mesh && !!m.skeleton && m.getTotalVertices() > 0)
      .sort((a, b) => b.getTotalVertices() - a.getTotalVertices())[0]!;
    skeleton.prepare(true);
    const data: BodyData = {
      pos: bodyMesh.getVerticesData(VertexBuffer.PositionKind)!,
      nor: bodyMesh.getVerticesData(VertexBuffer.NormalKind)!,
      uv: bodyMesh.getVerticesData(VertexBuffer.UVKind),
      mi: bodyMesh.getVerticesData(VertexBuffer.MatricesIndicesKind)!,
      mw: bodyMesh.getVerticesData(VertexBuffer.MatricesWeightsKind)!,
      idx: bodyMesh.getIndices()!,
      bones: skeleton.bones.map((b) => b.name),
    };
    const part = (re: RegExp, not?: RegExp) => {
      const m = container.meshes.find((q) => re.test(q.name) && !(not && not.test(q.name)) && q !== bodyMesh && q.getTotalVertices() > 0);
      return m ? m.getVerticesData(VertexBuffer.PositionKind) : null;
    };
    // animações redirecionadas para este corpo (moldes; cada personagem clona as suas)
    const byName = new Map(container.transformNodes.map((n) => [n.name, n]));
    const clips = new Map<string, AnimationGroup>();
    for (const src of this.animSource.animationGroups) {
      clips.set(src.name, retargetGroup(this.scene, src, this.animRest, rest, byName, `molde-${src.name}`));
    }
    return {
      body,
      container,
      rest,
      bodyMesh,
      skeleton,
      data,
      joints: bindJoints(skeleton),
      wind: windingOf(data),
      eyes: part(/eye/i, /brow/i),
      brows: part(/brow/i),
      variants: new Map(),
      clips,
      toneMats: new Map(),
    };
  }

  /** Corpo do biotipo pedido (deforma, veste e mede uma vez; depois é só reaproveitar). */
  private variant(t: BodyTemplate, build: Build): BodyVariant {
    let v = t.variants.get(build);
    if (v) return v;
    const fwd = forwardOf(t.joints);
    const pos = deformBody(t.data, build, t.joints, fwd, t.body === "f");
    const data: BodyData = { ...t.data, pos };
    const dominant = dominantBones(data);
    let geometry: Geometry | null = null;
    if (build !== "forte") {
      geometry = t.bodyMesh.geometry!.copy(`corpo-${t.body}-${build}`);
      geometry.setVerticesData(VertexBuffer.PositionKind, pos, false);
      // molde escondido que segura a geometria: sem ele, quando a última
      // pessoa deste biotipo sai de cena o Babylon descarta a geometria
      // compartilhada e quem aparece depois fica sem corpo (só roupa e cabelo)
      const holder = new Mesh(`corpo-${t.body}-${build}-molde`, this.scene);
      geometry.applyToMesh(holder);
      holder.setEnabled(false);
      holder.isPickable = false;
    }
    v = {
      geometry,
      garments: buildGarments(data, dominant, t.joints, t.wind),
      garmentMeshes: new Map(),
      frame: measureFrame({ body: data, dominant, joints: t.joints, wind: t.wind, eyes: t.eyes, brows: t.brows }),
      accMeshes: new Map(),
    };
    t.variants.set(build, v);
    return v;
  }

  /** Nomes das animações disponíveis. */
  get clipNames(): string[] {
    return this.animSource.animationGroups.map((g) => g.name);
  }

  create(id: string, look: Look, clips: readonly string[]): Character {
    const t = this.bodies.get(look.body)!;
    const entries = t.container.instantiateModelsToScene((n) => `${id}:${n}`, false, { doNotInstantiate: true });
    const root = new TransformNode(`pessoa-${id}`, this.scene);
    root.scaling.setAll(look.height);
    const top = entries.rootNodes[0] as TransformNode;
    top.parent = root;
    const skeleton = entries.skeletons[0]!;
    const nodes = new Map<string, TransformNode>();
    const meshes: AbstractMesh[] = [];
    for (const d of top.getDescendants(false)) {
      const name = d.name.slice(id.length + 1);
      if (d instanceof TransformNode && !(d instanceof Mesh)) nodes.set(name, d);
      if ((d as AbstractMesh).getTotalVertices?.() > 0) meshes.push(d as AbstractMesh);
    }
    for (const m of meshes) {
      m.isPickable = false;
      m.alwaysSelectAsActiveMesh = false;
    }
    // corpo com o tom de pele e o biotipo
    const body = meshes.find((m) => m.name === `${id}:${t.bodyMesh.name}`) as Mesh;
    body.material = this.toneMaterial(t, look.skin);
    const build = look.build ?? "forte";
    const V = this.variant(t, build);
    if (V.geometry) V.geometry.applyToMesh(body);
    /** Cópia de um molde, presa ao esqueleto desta pessoa. */
    const attach = (tpl: Mesh, name: string, material: Material) => {
      const g = tpl.clone(`${id}:${name}`, body.parent) as Mesh;
      g.setEnabled(true);
      g.position.copyFrom(body.position);
      g.rotationQuaternion = body.rotationQuaternion?.clone() ?? null;
      g.scaling.copyFrom(body.scaling);
      g.skeleton = skeleton;
      g.material = material;
      g.isPickable = false;
      meshes.push(g);
    };
    // roupas
    const wear = (kind: GarmentKind | null, color: [number, number, number]) => {
      if (!kind) return;
      let tpl = V.garmentMeshes.get(kind);
      if (!tpl) {
        tpl = new Mesh(`roupa-${look.body}-${build}-${kind}`, this.scene);
        V.garments.get(kind)!.applyToMesh(tpl);
        // mesma orientação de faces do corpo (a roupa copia os triângulos dele)
        tpl.sideOrientation = t.bodyMesh.sideOrientation;
        tpl.overrideMaterialSideOrientation = t.bodyMesh.overrideMaterialSideOrientation;
        tpl.setEnabled(false);
        V.garmentMeshes.set(kind, tpl);
      }
      attach(tpl, `roupa-${kind}`, this.fabric(color));
    };
    wear(look.top, look.topColor);
    wear(look.bottom, look.bottomColor);
    if (look.shoes) wear(look.shoeKind ?? "tenis", look.shoeColor);
    for (const l of look.layers ?? []) wear(l.kind, l.color);
    // acessórios: uma malha só por pessoa, com cor por vértice
    const acc = look.acc ?? [];
    if (acc.length) {
      const key = accKey(acc);
      let tpl = V.accMeshes.get(key);
      if (!tpl) {
        tpl = new Mesh(`acessorios-${look.body}-${build}-${V.accMeshes.size}`, this.scene);
        buildAccessories(acc, V.frame).applyToMesh(tpl);
        tpl.sideOrientation = t.bodyMesh.sideOrientation;
        tpl.overrideMaterialSideOrientation = t.bodyMesh.overrideMaterialSideOrientation;
        tpl.setEnabled(false);
        V.accMeshes.set(key, tpl);
      }
      attach(tpl, "acessorios", this.accessoryMaterial());
    }
    // cabelo e barba presos ao osso da cabeça (com chapéu, o cabelo fica raspado por baixo)
    const head = nodes.get("Head");
    const hat = acc.some((a) => HATS.has(a.kind));
    const hair = hat && look.hair ? (look.body === "m" ? "Hair_Buzzed" : "Hair_BuzzedFemale") : look.hair;
    for (const part of [hair, look.beard ? "Hair_Beard" : null]) {
      if (!part || !head) continue;
      const src = this.hair.meshes.find((m) => m.name === part) as Mesh | undefined;
      if (!src) continue;
      const h = src.clone(`${id}:${part}`, head) as Mesh;
      h.position.setAll(0);
      h.rotationQuaternion = null;
      h.rotation.setAll(0);
      h.scaling.setAll(1);
      h.material = this.hairMaterial(src.material, look.hairColor);
      h.isPickable = false;
      meshes.push(h);
    }
    // animações deste personagem
    const groups = new Map<string, AnimationGroup>();
    for (const name of clips) {
      const tpl = t.clips.get(name);
      if (!tpl) continue;
      const g = tpl.clone(`${id}:${name}`, (old) => nodes.get((old as TransformNode).name) ?? old);
      groups.set(name, g);
    }
    const animator = new Animator(groups);
    return {
      id,
      root,
      meshes,
      skeleton,
      animator,
      animatorGroups: groups,
      nodes,
      look,
      setVisible(v: boolean) {
        for (const m of meshes) m.isVisible = v;
      },
      dispose() {
        animator.dispose();
        for (const s of entries.skeletons) s.dispose();
        root.dispose(false, false);
      },
    };
  }

  private toneMaterial(t: BodyTemplate, tone: number): Material {
    const i = Math.max(0, Math.min(SKIN_TONES.length - 1, tone));
    let m = t.toneMats.get(i);
    if (!m) {
      const base = t.bodyMesh.material as PBRMaterial;
      const c = base.clone(`${base.name}-tom${i}`) as PBRMaterial;
      c.albedoColor = Color3.White().scale(SKIN_TONES[i]!);
      // pele: brilho suave, sem aspecto de óleo
      c.roughness = 0.9;
      c.metallic = 0;
      c.environmentIntensity = 0.75;
      t.toneMats.set(i, c);
      m = c;
    }
    return m;
  }

  private hairMaterial(base: Material | null, color: number): Material {
    let m = this.hairMats.get(color);
    if (!m) {
      const c = (base as PBRMaterial).clone(`cabelo-${color}`) as PBRMaterial;
      const [r, g, b] = HAIR_COLORS[color % HAIR_COLORS.length]!;
      c.albedoColor = new Color3(r, g, b).scale(2.2);
      c.metallic = 0;
      c.roughness = 0.55;
      this.hairMats.set(color, c);
      m = c;
    }
    return m;
  }

  /** Material dos acessórios: a cor vem de cada vértice. */
  private accessoryMaterial(): PBRMaterial {
    if (!this.accMat) {
      const m = new PBRMaterial("acessorios", this.scene);
      m.albedoColor = Color3.White();
      m.metallic = 0;
      m.roughness = 0.62;
      m.environmentIntensity = 0.75;
      this.accMat = m;
    }
    return this.accMat;
  }

  /** Tecido: cor lisa com "sheen" (brilho aveludado das fibras). */
  private fabric(color: [number, number, number]): PBRMaterial {
    const key = color.map((c) => c.toFixed(2)).join(",");
    let m = this.fabricMats.get(key);
    if (!m) {
      m = new PBRMaterial(`tecido-${key}`, this.scene);
      m.albedoColor = new Color3(color[0], color[1], color[2]);
      m.metallic = 0;
      m.roughness = 0.86;
      m.sheen.isEnabled = true;
      m.sheen.intensity = 0.35;
      m.sheen.color = new Color3(1, 1, 1);
      m.environmentIntensity = 0.7;
      this.fabricMats.set(key, m);
    }
    return m;
  }
}

/** Chave de um conjunto de acessórios (mesmo conjunto, mesma malha). */
function accKey(acc: readonly Accessory[]): string {
  return acc.map((a) => `${a.kind}:${a.color.map((c) => c.toFixed(2)).join(",")}`).join("|");
}
