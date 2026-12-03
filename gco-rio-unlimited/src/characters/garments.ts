import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { VertexBuffer } from "@babylonjs/core/Buffers/buffer";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Skeleton } from "@babylonjs/core/Bones/skeleton";

/**
 * Roupas geradas a partir do próprio corpo: escolhe as partes da pele pelos
 * ossos (tronco e braços para a camiseta, quadril e coxas para a bermuda...),
 * copia esses triângulos e afasta a "casca" alguns milímetros da pele. Como a
 * roupa usa os mesmos pesos do esqueleto, ela dobra junto com o corpo em
 * qualquer animação. Funciona com qualquer corpo que use o mesmo esqueleto.
 */

export type GarmentKind = "camiseta" | "regata" | "manga-longa" | "bermuda" | "calca" | "short" | "tenis";
export const GARMENT_KINDS: readonly GarmentKind[] = ["camiseta", "regata", "manga-longa", "bermuda", "calca", "short", "tenis"];

/** Distância da roupa até a pele (m): camadas de cima ficam por fora das de baixo. */
const THICKNESS: Record<GarmentKind, number> = {
  camiseta: 0.011,
  regata: 0.011,
  "manga-longa": 0.011,
  bermuda: 0.008,
  calca: 0.008,
  short: 0.008,
  tenis: 0.014,
};

export interface Joints {
  /** Posição de cada osso na pose de repouso (espaço da malha). */
  get(name: string): Vector3 | undefined;
}

/** Fração de `v` ao longo do segmento a→b (0 em a, 1 em b). */
export function along(v: Vector3, a: Vector3, b: Vector3): number {
  const ab = b.subtract(a);
  const len2 = ab.lengthSquared() || 1;
  return Vector3.Dot(v.subtract(a), ab) / len2;
}

/**
 * Decide se um vértice (pelo osso dominante e pela posição) faz parte da peça.
 * Função pura: testável sem motor gráfico.
 */
export function inGarment(kind: GarmentKind, bone: string, v: Vector3, j: Joints): boolean {
  const side = bone.endsWith("_l") ? "l" : bone.endsWith("_r") ? "r" : "";
  const J = (n: string) => j.get(n) ?? Vector3.Zero();
  const pelvis = J("pelvis");
  const waist = pelvis.y + 0.07;
  const torso = bone.startsWith("spine_") || bone.startsWith("clavicle_");
  const upperBody = kind === "camiseta" || kind === "regata" || kind === "manga-longa";
  if (upperBody) {
    if (torso) {
      if (kind === "regata" && bone.startsWith("clavicle_")) return along(v, J(`clavicle_${side}`), J(`upperarm_${side}`)) < 0.55;
      return true;
    }
    if (bone === "pelvis") return v.y > waist - 0.04; // cobre o cós da calça
    if (kind === "regata") return false;
    if (bone.startsWith("upperarm_")) return kind === "manga-longa" || along(v, J(`upperarm_${side}`), J(`lowerarm_${side}`)) < 0.48;
    if (kind === "manga-longa" && bone.startsWith("lowerarm_")) return along(v, J(`lowerarm_${side}`), J(`hand_${side}`)) < 0.94;
    return false;
  }
  if (kind === "tenis") {
    if (bone.startsWith("foot_") || bone.startsWith("ball_")) return true;
    if (bone.startsWith("calf_")) return along(v, J(`calf_${side}`), J(`foot_${side}`)) > 0.9;
    return false;
  }
  // peças de baixo
  if (bone === "pelvis") return v.y < waist + 0.03;
  if (bone.startsWith("thigh_")) {
    const t = along(v, J(`thigh_${side}`), J(`calf_${side}`));
    return kind === "calca" ? true : kind === "bermuda" ? t < 0.66 : t < 0.26;
  }
  if (kind === "calca" && bone.startsWith("calf_")) return along(v, J(`calf_${side}`), J(`foot_${side}`)) < 0.94;
  return false;
}

/** Posições dos ossos na pose de repouso, a partir das matrizes de bind. */
export function bindJoints(skeleton: Skeleton): Map<string, Vector3> {
  const out = new Map<string, Vector3>();
  for (const b of skeleton.bones) {
    const inv = b.getAbsoluteInverseBindMatrix().clone();
    inv.invert();
    out.set(b.name, inv.getTranslation());
  }
  return out;
}

/**
 * Gera a geometria de cada peça para um corpo. Devolve VertexData com pesos de
 * esqueleto (a malha da roupa usa o mesmo esqueleto do corpo).
 */
export function buildGarments(body: Mesh, skeleton: Skeleton): Map<GarmentKind, VertexData> {
  const pos = body.getVerticesData(VertexBuffer.PositionKind)!;
  const nor = body.getVerticesData(VertexBuffer.NormalKind)!;
  const uv = body.getVerticesData(VertexBuffer.UVKind);
  const mi = body.getVerticesData(VertexBuffer.MatricesIndicesKind)!;
  const mw = body.getVerticesData(VertexBuffer.MatricesWeightsKind)!;
  const idx = body.getIndices()!;
  const nv = pos.length / 3;
  const joints = bindJoints(skeleton);
  // osso dominante de cada vértice
  const dominant: string[] = new Array(nv);
  for (let i = 0; i < nv; i++) {
    let best = 0;
    for (let k = 1; k < 4; k++) if (mw[i * 4 + k]! > mw[i * 4 + best]!) best = k;
    dominant[i] = skeleton.bones[mi[i * 4 + best]!]?.name ?? "";
  }
  const out = new Map<GarmentKind, VertexData>();
  const v = new Vector3();
  for (const kind of GARMENT_KINDS) {
    const take = new Uint8Array(nv);
    for (let i = 0; i < nv; i++) {
      v.set(pos[i * 3]!, pos[i * 3 + 1]!, pos[i * 3 + 2]!);
      take[i] = inGarment(kind, dominant[i]!, v, joints) ? 1 : 0;
    }
    const remap = new Int32Array(nv).fill(-1);
    const P: number[] = [];
    const N: number[] = [];
    const U: number[] = [];
    const MI: number[] = [];
    const MW: number[] = [];
    const I: number[] = [];
    const t = THICKNESS[kind];
    const vert = (i: number) => {
      if (remap[i]! >= 0) return remap[i]!;
      const n = P.length / 3;
      remap[i] = n;
      const nx = nor[i * 3]!;
      const ny = nor[i * 3 + 1]!;
      const nz = nor[i * 3 + 2]!;
      P.push(pos[i * 3]! + nx * t, pos[i * 3 + 1]! + ny * t, pos[i * 3 + 2]! + nz * t);
      N.push(nx, ny, nz);
      U.push(uv ? uv[i * 2]! : 0, uv ? uv[i * 2 + 1]! : 0);
      for (let k = 0; k < 4; k++) {
        MI.push(mi[i * 4 + k]!);
        MW.push(mw[i * 4 + k]!);
      }
      return n;
    };
    for (let f = 0; f < idx.length; f += 3) {
      const a = idx[f]!;
      const b = idx[f + 1]!;
      const c = idx[f + 2]!;
      if (take[a] && take[b] && take[c]) I.push(vert(a), vert(b), vert(c));
    }
    const vd = new VertexData();
    vd.positions = P;
    vd.normals = N;
    vd.uvs = U;
    vd.matricesIndices = MI;
    vd.matricesWeights = MW;
    vd.indices = I;
    out.set(kind, vd);
  }
  return out;
}
