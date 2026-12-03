import "@babylonjs/core/Meshes/thinInstanceMesh";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import { CreateGround } from "@babylonjs/core/Meshes/Builders/groundBuilder";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { VertexBuffer } from "@babylonjs/core/Buffers/buffer";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import type { BaseTexture } from "@babylonjs/core/Materials/Textures/baseTexture";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Matrix, Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import type { Material } from "@babylonjs/core/Materials/material";
import type { Scene } from "@babylonjs/core/scene";
import type { StaticCollision } from "../../physics/Physics";
import type { QualityProfile } from "../../render/quality";
import type { TextureLibrary } from "../../render/TextureLibrary";
import type { OrlaLayout, Rect } from "./layout";
import { CityLights } from "./cityLights";

export interface SlabCurbs {
  n: boolean;
  s: boolean;
  e: boolean;
  w: boolean;
}
export const ALL_CURBS: SlabCurbs = { n: true, s: true, e: true, w: true };

/**
 * Kit de construção compartilhado pelos módulos da orla: registro de malhas
 * estáticas, sombras, colisão, instâncias finas e utilidades de geometria.
 */
export class OrlaKit {
  readonly casters: AbstractMesh[] = [];
  readonly statics: Mesh[] = [];
  private readonly mergeable = new Set<Mesh>();
  /** Atualizações por quadro (mar, nuvens...). */
  readonly updaters: Array<(dt: number, time: number) => void> = [];
  /** Reações à mudança de luz do dia (0 = noite, 1 = dia). */
  readonly lightingHooks: Array<(day: number) => void> = [];
  /** Tamanho da malha do relevo da região (painel de desempenho). */
  reliefStats = { triangles: 0, meshes: 0 };
  /** Luzes de verdade da cidade à noite (postes, vitrines). */
  readonly cityLights: CityLights;

  constructor(
    readonly scene: Scene,
    readonly layout: OrlaLayout,
    readonly collision: StaticCollision,
    readonly profile: QualityProfile,
    readonly textures: TextureLibrary,
  ) {
    this.cityLights = new CityLights(scene, profile.level);
  }

  get high(): boolean {
    return this.profile.level !== "low" && this.profile.level !== "medium";
  }

  pbr(name: string, color: Color3, roughness: number, tex?: BaseTexture): PBRMaterial {
    const m = new PBRMaterial(name, this.scene);
    m.albedoColor = color;
    m.metallic = 0;
    m.roughness = roughness;
    if (tex) m.albedoTexture = tex;
    return m;
  }

  register(m: Mesh, opts: { cast?: boolean; receive?: boolean; merge?: boolean } = {}): Mesh {
    m.receiveShadows = opts.receive ?? true;
    if (opts.cast) this.casters.push(m);
    this.statics.push(m);
    if (opts.merge) this.mergeable.add(m);
    return m;
  }

  /** Plano horizontal com UV em metros (u ao longo de X, v ao longo de Z). */
  flat(name: string, r: Rect, y: number, mat: Material, tile = 1): Mesh {
    const w = r.x1 - r.x0;
    const d = r.z1 - r.z0;
    const m = CreateGround(name, { width: w, height: d }, this.scene);
    m.position.set((r.x0 + r.x1) / 2, y, (r.z0 + r.z1) / 2);
    scaleUVs(m, w / tile, d / tile, r.x0 / tile, r.z0 / tile);
    m.material = mat;
    return this.register(m, { merge: true });
  }

  /**
   * Bloco elevado (calçada/canteiro): meio-fio nas bordas e piso no meio.
   * As superfícies não se sobrepõem (superfícies quase coplanares "brigam" na
   * profundidade e uma vaza por cima da outra).
   */
  slab(name: string, r: Rect, top: number, floor: Material, curbMat: Material, tile = 1, collide = true, curbs: SlabCurbs = ALL_CURBS): Mesh {
    const CURB = 0.16;
    const w = r.x1 - r.x0;
    const d = r.z1 - r.z0;
    const bottom = -0.3;
    const h = top - bottom;
    const curb = (cx: number, cz: number, cw: number, cd: number) => {
      const m = CreateBox(`${name}-meiofio`, { width: cw, height: h, depth: cd }, this.scene);
      m.position.set(cx, bottom + h / 2, cz);
      boxUVsInMeters(m, cw, h, cd);
      m.material = curbMat;
      this.register(m, { merge: true });
    };
    const cx = (r.x0 + r.x1) / 2;
    const cz = (r.z0 + r.z1) / 2;
    // meio-fio só nos lados pedidos (onde a calçada encontra a rua); nos lados
    // em que duas calçadas se encostam o piso continua sem emenda
    const zs = curbs.s ? CURB : 0;
    const zn = curbs.n ? CURB : 0;
    if (curbs.s) curb(cx, r.z0 + CURB / 2, w, CURB);
    if (curbs.n) curb(cx, r.z1 - CURB / 2, w, CURB);
    if (curbs.w) curb(r.x0 + CURB / 2, cz + (zs - zn) / 2, CURB, d - zs - zn);
    if (curbs.e) curb(r.x1 - CURB / 2, cz + (zs - zn) / 2, CURB, d - zs - zn);
    if (collide) this.collision.addBox(new Vector3(cx, (top - 0.5) / 2, cz), new Vector3(w, top + 0.5, d));
    // sem meio-fio, o piso vai até a borda: o lado encosta em outra calçada ou
    // no quarteirão, na mesma altura
    const floorRect = { x0: r.x0 + (curbs.w ? CURB : 0), x1: r.x1 - (curbs.e ? CURB : 0), z0: r.z0 + zs, z1: r.z1 - zn };
    return this.flat(`${name}-topo`, floorRect, top, floor, tile);
  }

  static addMatrix(arr: number[], center: Vector3, size: Vector3, rotY = 0, pitch = 0, roll = 0): void {
    Matrix.Compose(size, Quaternion.RotationYawPitchRoll(rotY, pitch, roll), center).copyToArray(arr, arr.length);
  }

  /** Instâncias finas (opcionalmente com cor por instância) e caixa envolvente atualizada. */
  setThin(mesh: Mesh, matrices: number[], colors?: number[]): Mesh {
    mesh.thinInstanceSetBuffer("matrix", new Float32Array(matrices), 16, true);
    if (colors) mesh.thinInstanceSetBuffer("color", new Float32Array(colors), 4, true);
    mesh.thinInstanceRefreshBoundingInfo(false);
    return mesh;
  }

  /** Mescla as malhas simples por material e congela tudo o que é estático. */
  finalize(): void {
    const groups = new Map<Material, Mesh[]>();
    for (const m of this.mergeable) {
      if (m.isDisposed() || !m.material) continue;
      groups.set(m.material, [...(groups.get(m.material) ?? []), m]);
    }
    for (const [mat, list] of groups) {
      if (list.length < 2) continue;
      const merged = Mesh.MergeMeshes(list, true, true);
      if (!merged) continue;
      merged.name = `chao-${mat.name}`;
      merged.receiveShadows = true;
      this.statics.push(merged);
    }
    const alive = this.statics.filter((m) => !m.isDisposed());
    this.statics.length = 0;
    this.statics.push(...alive);
    for (const m of this.statics) {
      m.isPickable = false;
      m.freezeWorldMatrix();
      m.doNotSyncBoundingInfo = true;
    }
    const casters = this.casters.filter((m) => !m.isDisposed());
    this.casters.length = 0;
    this.casters.push(...casters);
  }
}

// ---------------------------------------------------------------------------

export function scaleUVs(mesh: Mesh, su: number, sv: number, ou = 0, ov = 0): void {
  const uvs = mesh.getVerticesData(VertexBuffer.UVKind);
  if (!uvs) return;
  for (let i = 0; i < uvs.length; i += 2) {
    uvs[i] = uvs[i]! * su + ou;
    uvs[i + 1] = uvs[i + 1]! * sv + ov;
  }
  mesh.setVerticesData(VertexBuffer.UVKind, uvs, false);
}

/** UV de caixa em metros: cada face usa as próprias dimensões. */
export function boxUVsInMeters(mesh: Mesh, w: number, h: number, d: number): void {
  // ordem das faces do CreateBox: +Z, -Z, +X, -X, topo, base (4 vértices cada)
  const dims: Array<[number, number]> = [[w, h], [w, h], [d, h], [d, h], [w, d], [w, d]];
  const uvs = mesh.getVerticesData(VertexBuffer.UVKind);
  if (!uvs) return;
  for (let f = 0; f < 6; f++) {
    const [su, sv] = dims[f]!;
    for (let v = 0; v < 4; v++) {
      const i = (f * 4 + v) * 2;
      uvs[i] = uvs[i]! * su;
      uvs[i + 1] = uvs[i + 1]! * sv;
    }
  }
  mesh.setVerticesData(VertexBuffer.UVKind, uvs, false);
}

/** Desloca verticalmente os vértices de um plano (coordenadas locais). */
export function displace(mesh: Mesh, height: (x: number, z: number) => number): void {
  const pos = mesh.getVerticesData(VertexBuffer.PositionKind)!;
  for (let i = 0; i < pos.length; i += 3) pos[i + 1] = height(pos[i]!, pos[i + 2]!);
  mesh.updateVerticesData(VertexBuffer.PositionKind, pos);
  const normals: number[] = [];
  VertexData.ComputeNormals(pos, mesh.getIndices()!, normals);
  mesh.updateVerticesData(VertexBuffer.NormalKind, normals);
  mesh.refreshBoundingInfo();
}

export function placed(m: Mesh, x: number, y: number, z: number): Mesh {
  m.position.set(x, y, z);
  return m;
}

/** Mescla peças (já posicionadas) num molde com a origem na base. */
export function template(name: string, parts: Mesh[], material: Material | null, multiMaterial = false): Mesh {
  const m = Mesh.MergeMeshes(parts, true, true, undefined, false, multiMaterial)!;
  m.name = name;
  if (material && !multiMaterial) m.material = material;
  return m;
}

export const hexColor = (hex: string): Color3 => Color3.FromHexString(hex);
