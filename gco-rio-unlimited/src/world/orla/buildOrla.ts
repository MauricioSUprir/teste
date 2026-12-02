import "@babylonjs/core/Meshes/thinInstanceMesh";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import { CreateGround } from "@babylonjs/core/Meshes/Builders/groundBuilder";
import { CreateCylinder } from "@babylonjs/core/Meshes/Builders/cylinderBuilder";
import { CreateSphere } from "@babylonjs/core/Meshes/Builders/sphereBuilder";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { VertexBuffer } from "@babylonjs/core/Buffers/buffer";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import type { BaseTexture } from "@babylonjs/core/Materials/Textures/baseTexture";
import type { Texture } from "@babylonjs/core/Materials/Textures/texture";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Matrix, Quaternion, Vector3, Vector4 } from "@babylonjs/core/Maths/math.vector";
import type { Scene } from "@babylonjs/core/scene";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import { createRng, smoothstep } from "../../core/math";
import type { StaticCollision } from "../../physics/Physics";
import type { QualityProfile } from "../../render/quality";
import { type BuildingSpec, type BuildingStyle, type OrlaLayout, type Rect, ORLA_HALF_LENGTH, buildingHeight } from "./layout";
import * as T from "./textures";

export interface KioskAnchor {
  id: string;
  name: string;
  position: Vector3;
}

export interface BuiltOrla {
  kiosks: KioskAnchor[];
  shadowCasters: AbstractMesh[];
  update(dt: number): void;
  stats: { meshes: number; buildings: number; colliders: number };
}

const BUILDING_COLORS = [
  new Color3(0.93, 0.92, 0.89),
  new Color3(0.93, 0.86, 0.72),
  new Color3(0.95, 0.87, 0.6),
  new Color3(0.92, 0.72, 0.62),
  new Color3(0.72, 0.82, 0.88),
  new Color3(0.75, 0.86, 0.76),
  new Color3(0.79, 0.79, 0.77),
  new Color3(0.93, 0.78, 0.8),
];

/** Índices das faces de CreateBox: +Z, -Z, +X, -X, topo, base. */
const FACE = { pz: 0, nz: 1, px: 2, nx: 3, top: 4, bottom: 5 } as const;
/** Região de parede lisa dentro do módulo de fachada (faixa entre andares). */
const PLAIN = new Vector4(0.1, 0.03, 0.9, 0.18);

const BAY = 3.6;

/** Constrói toda a orla a partir do layout de dados. */
export function buildOrla(scene: Scene, layout: OrlaLayout, collision: StaticCollision, profile: QualityProfile): BuiltOrla {
  const casters: AbstractMesh[] = [];
  const statics: Mesh[] = [];
  const s = layout.strips;
  const L = ORLA_HALF_LENGTH;

  // ---------- materiais ----------
  const pbr = (name: string, color: Color3, roughness: number, tex?: BaseTexture): PBRMaterial => {
    const m = new PBRMaterial(name, scene);
    m.albedoColor = color;
    m.metallic = 0;
    m.roughness = roughness;
    if (tex) m.albedoTexture = tex;
    return m;
  };
  const texAsphalt = T.asphaltTexture(scene);
  const texCalcadao = T.calcadaoTexture(scene);
  const texSidewalk = T.sidewalkTexture(scene);
  const texSand = T.sandTexture(scene);
  const matAsphalt = pbr("asfalto", Color3.White(), 0.9, texAsphalt);
  const matCalcadao = pbr("calcadao", Color3.White(), 0.9, texCalcadao);
  const matSidewalk = pbr("calcada", Color3.White(), 0.9, texSidewalk);
  // pisos foscos: reduz o reflexo do céu em ângulos rasantes (que "lavava" a textura)
  for (const m of [matAsphalt, matCalcadao, matSidewalk]) m.environmentIntensity = 0.55;
  const matSand = pbr("areia", Color3.White(), 0.95, texSand);
  const matConcrete = pbr("concreto", new Color3(0.72, 0.71, 0.68), 0.9);
  const matPaint = pbr("pintura", new Color3(0.9, 0.9, 0.86), 0.55);
  // tinta no asfalto: deslocamento de profundidade evita que pisque à distância
  matPaint.zOffset = -2;
  matPaint.zOffsetUnits = -4;
  const matBalcony = pbr("varanda", new Color3(0.94, 0.93, 0.9), 0.7);
  const matRoof = pbr("cobertura", new Color3(0.55, 0.54, 0.52), 0.92);
  const matMetal = pbr("metal", new Color3(0.42, 0.45, 0.46), 0.45);
  matMetal.metallic = 0.6;
  const matLamp = pbr("lampada", new Color3(1, 0.95, 0.8), 0.3);
  matLamp.emissiveColor = new Color3(0.25, 0.22, 0.15);
  const matWood = pbr("madeira", new Color3(0.42, 0.28, 0.17), 0.75);

  // ---------- utilitários ----------
  /** Malhas simples e estáticas que serão mescladas por material no fim. */
  const mergeable = new Set<Mesh>();
  const register = (m: Mesh, opts: { cast?: boolean; receive?: boolean; merge?: boolean } = {}): Mesh => {
    m.receiveShadows = opts.receive ?? true;
    if (opts.cast) casters.push(m);
    statics.push(m);
    if (opts.merge) mergeable.add(m);
    return m;
  };

  /** Plano horizontal com UV em metros (u ao longo de X, v ao longo de Z). */
  const flat = (name: string, r: Rect, y: number, mat: PBRMaterial, tile: number): Mesh => {
    const w = r.x1 - r.x0;
    const d = r.z1 - r.z0;
    const m = CreateGround(name, { width: w, height: d }, scene);
    m.position.set((r.x0 + r.x1) / 2, y, (r.z0 + r.z1) / 2);
    scaleUVs(m, w / tile, d / tile, r.x0 / tile, r.z0 / tile);
    m.material = mat;
    return register(m, { merge: true });
  };

  /**
   * Bloco elevado (calçada/canteiro): meio-fio de concreto nas bordas e piso
   * texturizado no meio. As superfícies não se sobrepõem: superfícies quase
   * coplanares "brigam" na profundidade e o concreto vazava por cima do piso.
   */
  const CURB = 0.14;
  const slab = (name: string, r: Rect, top: number, mat: PBRMaterial, tile: number, collide = true): Mesh => {
    const w = r.x1 - r.x0;
    const d = r.z1 - r.z0;
    const bottom = -0.3;
    const h = top - bottom;
    const curb = (cx: number, cz: number, cw: number, cd: number) => {
      const m = CreateBox(`${name}-meiofio`, { width: cw, height: h, depth: cd }, scene);
      m.position.set(cx, bottom + h / 2, cz);
      m.material = matConcrete;
      register(m, { merge: true });
    };
    const cx = (r.x0 + r.x1) / 2;
    const cz = (r.z0 + r.z1) / 2;
    curb(cx, r.z0 + CURB / 2, w, CURB);
    curb(cx, r.z1 - CURB / 2, w, CURB);
    curb(r.x0 + CURB / 2, cz, CURB, d - 2 * CURB);
    curb(r.x1 - CURB / 2, cz, CURB, d - 2 * CURB);
    if (collide) collision.addBox(new Vector3(cx, (top - 0.5) / 2, cz), new Vector3(w, top + 0.5, d));
    return flat(`${name}-topo`, { x0: r.x0 + CURB, x1: r.x1 - CURB, z0: r.z0 + CURB, z1: r.z1 - CURB }, top, mat, tile);
  };

  // ---------- chão: pistas, calçadas, calçadão ----------
  // um único plano de asfalto sob toda a cidade: pistas, ruas e esquinas sem buracos
  flat("asfalto", { x0: -L, x1: L, z0: s.roadSea[0], z1: s.backStreet[1] }, 0, matAsphalt, 8);
  collision.addBox(new Vector3(0, -0.5, (s.roadSea[0] + s.backStreet[1]) / 2), new Vector3(2 * L, 1, s.backStreet[1] - s.roadSea[0]));

  slab("calcadao", { x0: -L, x1: L, z0: s.calcadao[0], z1: s.calcadao[1] }, 0.15, matCalcadao, 6);
  slab("canteiro", { x0: -L, x1: L, z0: s.median[0], z1: s.median[1] }, 0.2, matSidewalk, 3);
  slab("calcada-fundos", { x0: -L, x1: L, z0: s.backStreet[0], z1: s.backStreet[0] + 3 }, 0.15, matSidewalk, 3);
  slab("calcada-limite", { x0: -L, x1: L, z0: s.backStreet[1] - 3, z1: s.backStreet[1] }, 0.15, matSidewalk, 3);

  // calçada da avenida (interrompida nas ruas transversais) e ruas transversais
  let cursor = -L;
  for (const st of [...layout.crossStreets, { x0: L, x1: L, z0: 0, z1: 0 }]) {
    if (st.x0 > cursor) slab(`calcada-av-${cursor}`, { x0: cursor, x1: st.x0, z0: s.sidewalkCity[0], z1: s.sidewalkCity[1] }, 0.15, matSidewalk, 3);
    if (st.x1 > st.x0) {
      slab(`calcada-tr-a-${st.x0}`, { x0: st.x0, x1: st.x0 + 3, z0: s.sidewalkCity[1], z1: s.backStreet[0] }, 0.15, matSidewalk, 3);
      slab(`calcada-tr-b-${st.x0}`, { x0: st.x1 - 3, x1: st.x1, z0: s.sidewalkCity[1], z1: s.backStreet[0] }, 0.15, matSidewalk, 3);
    }
    cursor = st.x1;
  }

  // miolo dos quarteirões (pátios) e muros nas pontas
  for (const b of layout.blocks) {
    slab(`patio-${b.x0}`, b, 0.15, matConcrete, 4, false);
    for (const wx of [b.x0 + 0.15, b.x1 - 0.15]) {
      const wall = CreateBox(`muro-${wx}`, { width: 0.3, height: 2.6, depth: b.z1 - b.z0 }, scene);
      wall.position.set(wx, 1.3, (b.z0 + b.z1) / 2);
      wall.material = matConcrete;
      register(wall, { merge: true });
      collision.addBox(wall.position.clone(), new Vector3(0.3, 2.6, b.z1 - b.z0));
    }
  }

  // mureta entre calçadão e areia
  const mureta = CreateBox("mureta", { width: 2 * L, height: 0.6, depth: 0.25 }, scene);
  mureta.position.set(0, -0.15, -0.12);
  mureta.material = matConcrete;
  register(mureta, { merge: true });

  // ---------- areia com relevo suave ----------
  const sandDepth = 82;
  const sand = CreateGround("areia", { width: 2 * L + 240, height: sandDepth, subdivisionsX: 140, subdivisionsY: 28, updatable: true }, scene);
  sand.position.set(0, 0, -sandDepth / 2);
  const rngSand = createRng(layout.seed + 1);
  const dunes = Array.from({ length: 6 }, () => [rngSand.range(0.02, 0.06), rngSand.range(0, 6.28), rngSand.range(0.03, 0.08)] as const);
  displace(sand, (x, z) => {
    const wz = z - sandDepth / 2; // z do mundo
    if (wz >= -58) {
      const t = -wz / 58;
      let y = -0.55 * Math.pow(t, 2.4);
      for (const [f, ph, a] of dunes) y += Math.sin(x * f + ph) * a * (1 - t) * t * 4;
      return y - 0.02;
    }
    return -0.55 - (-58 - wz) * 0.09;
  });
  scaleUVs(sand, (2 * L + 240) / 5, sandDepth / 5);
  sand.material = matSand;
  register(sand);
  collision.addMesh(sand);

  // ---------- mar ----------
  const water = CreateGround("mar", { width: 3000, height: 1400 }, scene);
  water.position.set(0, -0.42, -58 - 640);
  const texWater = T.waterNormalTexture(scene);
  texWater.uScale = 260;
  texWater.vScale = 120;
  const matWater = new PBRMaterial("agua", scene);
  matWater.albedoColor = new Color3(0.02, 0.16, 0.18);
  matWater.metallic = 0;
  matWater.roughness = 0.06;
  texWater.level = 0.55;
  matWater.bumpTexture = texWater;
  matWater.environmentIntensity = 1.1;
  water.material = matWater;
  register(water, { receive: profile.level !== "low" });

  // ---------- morros ao fundo e pedra na ponta da praia (cenário, sem colisão) ----------
  const matHill = pbr("mata", Color3.White(), 0.95, T.vegetationTexture(scene));
  const matRock = pbr("pedra", Color3.White(), 0.85, T.rockTexture(scene));
  const hill = CreateGround("morro", { width: 1600, height: 640, subdivisionsX: 120, subdivisionsY: 48, updatable: true }, scene);
  hill.position.set(0, 0, s.backStreet[1] + 320);
  const rngHill = createRng(layout.seed + 2);
  const bumps = Array.from({ length: 16 }, () => ({ x: rngHill.range(-700, 700), z: rngHill.range(90, 560), h: rngHill.range(25, 95), r: rngHill.range(45, 140) }));
  displace(hill, (x, z) => {
    const wz = z + 320; // distância a partir da rua de trás
    const base = smoothstep(18, 320, wz) * 55;
    let peaks = 0;
    for (const b of bumps) peaks += b.h * Math.exp(-(((x - b.x) ** 2) + ((wz - b.z) ** 2)) / (b.r * b.r));
    const ridges = 9 * Math.sin(x / 63 + wz / 41) + 5 * Math.sin(x / 23 - wz / 17) + 3 * Math.sin(x / 9.5 + wz / 13);
    return (base + peaks + ridges * smoothstep(30, 160, wz)) * smoothstep(10, 90, wz) - 0.3;
  });
  scaleUVs(hill, 1600 / 40, 640 / 40);
  hill.material = matHill;
  register(hill);
  const rock = CreateSphere("pedra-ponta", { diameter: 1, segments: 24 }, scene);
  rock.scaling.set(130, 70, 260);
  rock.position.set(L + 110, -14, -30);
  rock.material = matRock;
  register(rock, { cast: true });
  const rock2 = CreateSphere("morro-ponta", { diameter: 1, segments: 24 }, scene);
  rock2.scaling.set(200, 90, 300);
  rock2.position.set(-L - 120, -10, 30);
  rock2.material = matHill;
  register(rock2);

  // ---------- prédios ----------
  const facadeByStyle = new Map<BuildingStyle, T.FacadeTextures>();
  const facadeMats = new Map<string, PBRMaterial>();
  const facadeMat = (style: BuildingStyle, color: number): PBRMaterial => {
    const key = `${style}-${color}`;
    let m = facadeMats.get(key);
    if (!m) {
      let tex = facadeByStyle.get(style);
      if (!tex) {
        tex = T.facadeTextures(scene, style);
        facadeByStyle.set(style, tex);
      }
      m = new PBRMaterial(`fachada-${key}`, scene);
      m.albedoTexture = tex.albedo;
      m.albedoColor = BUILDING_COLORS[color]!;
      m.metallicTexture = tex.metalRough;
      m.useRoughnessFromMetallicTextureGreen = true;
      m.useMetallnessFromMetallicTextureBlue = true;
      m.useRoughnessFromMetallicTextureAlpha = false;
      m.metallic = 1;
      m.roughness = 1;
      facadeMats.set(key, m);
    }
    return m;
  };
  const matStore = pbr("lojas", Color3.White(), 0.4, T.storefrontTexture(scene));

  const byMaterial = new Map<PBRMaterial, Mesh[]>();
  const push = (mat: PBRMaterial, mesh: Mesh) => {
    const list = byMaterial.get(mat) ?? [];
    list.push(mesh);
    byMaterial.set(mat, list);
  };

  const unitBox = (name: string, mat: PBRMaterial): Mesh => {
    const m = CreateBox(name, { size: 1 }, scene);
    m.material = mat;
    return m;
  };
  const balconyMesh = unitBox("varandas", matBalcony);
  const roofMesh = unitBox("telhado-objetos", matRoof);
  const balconyMatrices: number[] = [];
  const roofMatrices: number[] = [];
  const addMatrix = (arr: number[], center: Vector3, size: Vector3, rotY = 0) => {
    Matrix.Compose(size, Quaternion.RotationYawPitchRoll(rotY, 0, 0), center).copyToArray(arr, arr.length);
  };

  const rngB = createRng(layout.seed + 3);
  for (const b of layout.buildings) {
    buildBuilding(b);
  }

  function buildBuilding(b: BuildingSpec): void {
    const { rect } = b;
    const w = rect.x1 - rect.x0;
    const d = rect.z1 - rect.z0;
    const cx = (rect.x0 + rect.x1) / 2;
    const cz = (rect.z0 + rect.z1) / 2;
    const upperH = b.floors * b.floorHeight;
    const totalH = buildingHeight(b);
    const block = layout.blocks.find((bl) => rect.x0 >= bl.x0 - 0.01 && rect.x1 <= bl.x1 + 0.01);
    const cornerLeft = !!block && Math.abs(rect.x0 - block.x0) < 0.01;
    const cornerRight = !!block && Math.abs(rect.x1 - block.x1) < 0.01;

    // térreo comercial
    const gUV = Array.from({ length: 6 }, () => new Vector4(0.1, 0.8, 0.9, 0.97));
    const bays = Math.max(1, Math.round(w / 4));
    gUV[FACE.pz] = new Vector4(0, 0, bays, 1);
    gUV[FACE.nz] = new Vector4(0, 0, bays, 1);
    const sideBays = Math.max(1, Math.round(d / 4));
    if (cornerRight) gUV[FACE.px] = new Vector4(0, 0, sideBays, 1);
    if (cornerLeft) gUV[FACE.nx] = new Vector4(0, 0, sideBays, 1);
    const ground = CreateBox(`${b.id}-terreo`, { width: w, height: b.groundFloorHeight, depth: d, faceUV: gUV }, scene);
    ground.position.set(cx, b.groundFloorHeight / 2, cz);
    push(matStore, ground);

    // corpo do prédio: janelas nas fachadas, empenas lisas nas divisas
    const fUV = Array.from({ length: 6 }, () => PLAIN.clone());
    const nb = Math.max(2, Math.round(w / BAY));
    fUV[FACE.pz] = new Vector4(0, 0, nb, b.floors);
    fUV[FACE.nz] = new Vector4(0, 0, nb, b.floors);
    const nbSide = Math.max(2, Math.round(d / BAY));
    if (cornerRight) fUV[FACE.px] = new Vector4(0, 0, nbSide, b.floors);
    if (cornerLeft) fUV[FACE.nx] = new Vector4(0, 0, nbSide, b.floors);
    const body = CreateBox(`${b.id}-corpo`, { width: w, height: upperH, depth: d, faceUV: fUV }, scene);
    body.position.set(cx, b.groundFloorHeight + upperH / 2, cz);
    push(facadeMat(b.style, b.colorIndex), body);

    collision.addBox(new Vector3(cx, totalH / 2, cz), new Vector3(w, totalH, d));

    // varandas na fachada principal
    if (b.balconies) {
      const facadeZ = b.facing === -1 ? rect.z0 : rect.z1;
      const out = b.facing;
      const bw = w - 0.8;
      for (let f = 0; f < b.floors; f++) {
        const yFloor = b.groundFloorHeight + f * b.floorHeight;
        addMatrix(balconyMatrices, new Vector3(cx, yFloor + 0.08, facadeZ + out * 0.65), new Vector3(bw, 0.16, 1.3));
        addMatrix(balconyMatrices, new Vector3(cx, yFloor + 0.16 + 0.5, facadeZ + out * 1.25), new Vector3(bw, 1.0, 0.1));
      }
    }

    // casa de máquinas e caixa d'água na cobertura
    const mx = cx + rngB.range(-w / 4, w / 4);
    const mz = cz + rngB.range(-d / 5, d / 5);
    addMatrix(roofMatrices, new Vector3(mx, totalH + 1.4, mz), new Vector3(rngB.range(3.5, 5.5), 2.8, rngB.range(3.5, 5)));
    addMatrix(roofMatrices, new Vector3(mx + rngB.range(-1, 1), totalH + 3.6, mz), new Vector3(2.4, 1.6, 2.4));
    addMatrix(roofMatrices, new Vector3(cx, totalH + 0.5, rect.z0 + 0.15), new Vector3(w, 1, 0.3));
    addMatrix(roofMatrices, new Vector3(cx, totalH + 0.5, rect.z1 - 0.15), new Vector3(w, 1, 0.3));
  }

  // mescla por material: poucas chamadas de desenho para dezenas de prédios
  for (const [mat, meshes] of byMaterial) {
    const merged = Mesh.MergeMeshes(meshes, true, true);
    if (!merged) continue;
    merged.name = `predios-${mat.name}`;
    merged.material = mat;
    register(merged, { cast: true });
  }
  setThin(balconyMesh, balconyMatrices);
  setThin(roofMesh, roofMatrices);
  register(balconyMesh, { cast: true });
  register(roofMesh, { cast: true });

  // ---------- sinalização horizontal ----------
  const paint = unitBox("sinalizacao", matPaint);
  const paintMatrices: number[] = [];
  for (const r of [...layout.laneMarks, ...layout.crosswalkStripes]) {
    addMatrix(paintMatrices, new Vector3((r.x0 + r.x1) / 2, 0.01, (r.z0 + r.z1) / 2), new Vector3(r.x1 - r.x0, 0.02, r.z1 - r.z0));
  }
  setThin(paint, paintMatrices);
  register(paint);

  // ---------- postes ----------
  const poleParts = [
    placed(CreateCylinder("poste-haste", { height: 8, diameterTop: 0.12, diameterBottom: 0.2, tessellation: 10 }, scene), 0, 4, 0),
    placed(CreateBox("poste-braco", { width: 0.1, height: 0.1, depth: 2.2 }, scene), 0, 7.95, 1.05),
  ];
  const pole = Mesh.MergeMeshes(poleParts, true)!;
  pole.name = "postes";
  pole.material = matMetal;
  const lampHead = placed(CreateBox("luminarias", { width: 0.34, height: 0.14, depth: 0.7 }, scene), 0, 7.85, 2.0);
  lampHead.material = matLamp;
  const poleM: number[] = [];
  for (const p of layout.streetLights) {
    addMatrix(poleM, new Vector3(p.x, 0.15, p.z), Vector3.One(), p.rotY);
    collision.addCylinder(new Vector3(p.x, 0.15, p.z), 8, 0.14);
  }
  for (const m of [pole, lampHead]) {
    bakePivot(m);
    setThin(m, poleM);
    register(m, { cast: true });
  }

  // ---------- palmeiras ----------
  const palm = buildPalmTemplate(scene);
  const palmM: number[] = [];
  const palmsToUse = layout.palms.filter((_, i) => profile.propDensity >= 1 || i % Math.round(1 / profile.propDensity) === 0 || i < 40);
  for (const p of palmsToUse) {
    const base = new Vector3(p.x, p.z > 0 ? 0.2 : sandHeightAt(p.z), p.z);
    const rot = Quaternion.RotationYawPitchRoll(p.rotY, p.lean, 0);
    Matrix.Compose(new Vector3(p.scale, p.scale, p.scale), rot, base).copyToArray(palmM, palmM.length);
    collision.addCylinder(base, 3, 0.22 * p.scale);
  }
  setThin(palm, palmM);
  register(palm, { cast: true });

  // ---------- quiosques ----------
  const matKiosk = pbr("quiosque", new Color3(0.95, 0.95, 0.92), 0.6);
  const matKioskRoof = pbr("quiosque-teto", Color3.FromHexString("#008F65"), 0.55);
  const kioskBody = CreateCylinder("quiosque-corpo", { height: 2.7, diameter: 3.6, tessellation: 8 }, scene);
  kioskBody.material = matKiosk;
  const kioskRoof = CreateCylinder("quiosque-teto", { height: 1.3, diameterTop: 0.3, diameterBottom: 5.4, tessellation: 8 }, scene);
  kioskRoof.material = matKioskRoof;
  const kioskCounter = CreateBox("quiosque-balcao", { width: 2.6, height: 1.1, depth: 0.6 }, scene);
  kioskCounter.material = matWood;
  const kioskAnchors: KioskAnchor[] = [];
  const kB: number[] = [];
  const kR: number[] = [];
  const kC: number[] = [];
  for (const k of layout.kiosks) {
    const y = sandHeightAt(k.z);
    addMatrix(kB, new Vector3(k.x, y + 1.35, k.z), Vector3.One());
    addMatrix(kR, new Vector3(k.x, y + 3.35, k.z), Vector3.One());
    addMatrix(kC, new Vector3(k.x, y + 0.55, k.z + 2.05), Vector3.One());
    collision.addCylinder(new Vector3(k.x, y, k.z), 2.7, 1.85);
    collision.addBox(new Vector3(k.x, y + 0.55, k.z + 2.05), new Vector3(2.6, 1.1, 0.6));
    kioskAnchors.push({ id: k.id, name: k.name, position: new Vector3(k.x, y + 1, k.z + 2.6) });
  }
  for (const [m, arr] of [[kioskBody, kB], [kioskRoof, kR], [kioskCounter, kC]] as const) {
    setThin(m, arr);
    register(m, { cast: true });
  }

  // ---------- bancos ----------
  const bench = Mesh.MergeMeshes(
    [placed(CreateBox("banco-assento", { width: 1.8, height: 0.08, depth: 0.45 }, scene), 0, 0.45, 0),
     placed(CreateBox("banco-encosto", { width: 1.8, height: 0.4, depth: 0.06 }, scene), 0, 0.75, 0.2),
     placed(CreateBox("banco-pe", { width: 1.6, height: 0.45, depth: 0.35 }, scene), 0, 0.225, 0)],
    true,
  )!;
  bench.name = "bancos";
  bench.material = matConcrete;
  bakePivot(bench);
  const benchM: number[] = [];
  for (const b of layout.benches) {
    addMatrix(benchM, new Vector3(b.x, 0.15, b.z), Vector3.One(), b.rotY);
    collision.addBox(new Vector3(b.x, 0.6, b.z), new Vector3(1.8, 0.9, 0.5), b.rotY);
  }
  setThin(bench, benchM);
  register(bench, { cast: true });

  // ---------- limites invisíveis da área jogável ----------
  const zMid = (s.waterEdge + s.backStreet[1]) / 2;
  const zLen = s.backStreet[1] - s.waterEdge + 10;
  collision.addBox(new Vector3(-L - 0.5, 10, zMid), new Vector3(1, 40, zLen));
  collision.addBox(new Vector3(L + 0.5, 10, zMid), new Vector3(1, 40, zLen));
  collision.addBox(new Vector3(0, 10, s.waterEdge + 2), new Vector3(2 * L, 40, 1));
  collision.addBox(new Vector3(0, 10, s.backStreet[1] + 0.5), new Vector3(2 * L, 40, 1));

  collision.build();

  // mescla chão, calçadas e muros por material: menos chamadas de desenho
  const groups = new Map<PBRMaterial, Mesh[]>();
  for (const m of mergeable) {
    const mat = m.material as PBRMaterial;
    groups.set(mat, [...(groups.get(mat) ?? []), m]);
  }
  for (const [mat, list] of groups) {
    if (list.length < 2) continue;
    const merged = Mesh.MergeMeshes(list, true, true);
    if (!merged) continue;
    merged.name = `chao-${mat.name}`;
    merged.receiveShadows = true;
    statics.push(merged);
  }
  const alive = statics.filter((m) => !m.isDisposed());
  statics.length = 0;
  statics.push(...alive);

  for (const m of statics) {
    m.isPickable = false;
    m.freezeWorldMatrix();
    m.doNotSyncBoundingInfo = true;
  }

  let time = 0;
  return {
    kiosks: kioskAnchors,
    shadowCasters: casters,
    stats: { meshes: statics.length, buildings: layout.buildings.length, colliders: collision.count },
    update(dt: number) {
      time += dt;
      const tex = matWater.bumpTexture as Texture;
      tex.uOffset = time * 0.0018;
      tex.vOffset = time * 0.0031;
    },
  };

  function sandHeightAt(z: number): number {
    if (z >= 0) return 0.15;
    const t = Math.min(1, -z / 58);
    return -0.55 * Math.pow(t, 2.4);
  }
}

// ---------------------------------------------------------------------------

/** Define as instâncias finas e recalcula a caixa envolvente (senão o motor descarta tudo como fora da tela). */
function setThin(mesh: Mesh, matrices: number[]): void {
  mesh.thinInstanceSetBuffer("matrix", new Float32Array(matrices), 16, true);
  mesh.thinInstanceRefreshBoundingInfo(false);
}

function scaleUVs(mesh: Mesh, su: number, sv: number, ou = 0, ov = 0): void {
  const uvs = mesh.getVerticesData(VertexBuffer.UVKind);
  if (!uvs) return;
  for (let i = 0; i < uvs.length; i += 2) {
    uvs[i] = uvs[i]! * su + ou;
    uvs[i + 1] = uvs[i + 1]! * sv + ov;
  }
  mesh.setVerticesData(VertexBuffer.UVKind, uvs, false);
}

/** Desloca verticalmente os vértices de um plano (coordenadas locais). */
function displace(mesh: Mesh, height: (x: number, z: number) => number): void {
  const pos = mesh.getVerticesData(VertexBuffer.PositionKind)!;
  for (let i = 0; i < pos.length; i += 3) pos[i + 1] = height(pos[i]!, pos[i + 2]!);
  mesh.updateVerticesData(VertexBuffer.PositionKind, pos);
  const normals: number[] = [];
  VertexData.ComputeNormals(pos, mesh.getIndices()!, normals);
  mesh.updateVerticesData(VertexBuffer.NormalKind, normals);
  mesh.refreshBoundingInfo();
}

function placed(m: Mesh, x: number, y: number, z: number): Mesh {
  m.position.set(x, y, z);
  return m;
}

/** Aplica a transformação atual na geometria (para usar a malha como molde). */
function bakePivot(m: Mesh): void {
  m.bakeCurrentTransformIntoVertices();
}

/** Palmeira: tronco afinado + coroa de folhas curvas com transparência. */
function buildPalmTemplate(scene: Scene): Mesh {
  const trunkH = 8.5;
  const trunk = CreateCylinder("palmeira-tronco", { height: trunkH, diameterTop: 0.26, diameterBottom: 0.44, tessellation: 9, subdivisions: 6 }, scene);
  trunk.position.y = trunkH / 2;
  trunk.bakeCurrentTransformIntoVertices();
  const matTrunk = new PBRMaterial("palmeira-tronco", scene);
  matTrunk.albedoColor = new Color3(0.45, 0.39, 0.31);
  matTrunk.metallic = 0;
  matTrunk.roughness = 0.9;
  trunk.material = matTrunk;

  // uma folha: faixa curva (arco para baixo) com 8 segmentos
  const seg = 8;
  const len = 3.4;
  const halfW = 0.55;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i <= seg; i++) {
    const t = i / seg;
    const x = t * len;
    const y = 0.5 * t - 1.6 * t * t;
    positions.push(x, y, -halfW, x, y, halfW);
    uvs.push(t, 0, t, 1);
    if (i < seg) {
      const a = i * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const fronds: Mesh[] = [];
  const count = 9;
  for (let k = 0; k < count; k++) {
    const vd = new VertexData();
    vd.positions = positions.slice();
    vd.uvs = uvs.slice();
    vd.indices = indices.slice();
    const normals: number[] = [];
    VertexData.ComputeNormals(vd.positions, vd.indices, normals);
    vd.normals = normals;
    const f = new Mesh(`folha-${k}`, scene);
    vd.applyToMesh(f);
    f.rotation.set(0, (k / count) * Math.PI * 2 + (k % 2) * 0.2, (k % 3 - 1) * 0.15);
    f.position.y = trunkH;
    f.bakeCurrentTransformIntoVertices();
    fronds.push(f);
  }
  const crown = Mesh.MergeMeshes(fronds, true)!;
  const matFrond = new PBRMaterial("palmeira-folha", scene);
  matFrond.albedoTexture = T.palmFrondTexture(scene);
  matFrond.useAlphaFromAlbedoTexture = true;
  matFrond.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHATEST;
  matFrond.alphaCutOff = 0.45;
  matFrond.backFaceCulling = false;
  matFrond.twoSidedLighting = true;
  matFrond.metallic = 0;
  matFrond.roughness = 0.7;
  crown.material = matFrond;
  const palm = Mesh.MergeMeshes([trunk, crown], true, true, undefined, false, true)!;
  palm.name = "palmeiras";
  return palm;
}
