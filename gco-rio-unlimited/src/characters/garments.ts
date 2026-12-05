import type { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Skeleton } from "@babylonjs/core/Bones/skeleton";
import { forwardOf } from "./build";
import { type Basis, type BodyData, GeoBuilder, type Skin, dirMesh, lerp, radialProfile, segAngle, smooth, toLocal, toMesh } from "./shapes";

/**
 * Roupas geradas a partir do próprio corpo: escolhe as partes da pele pelos
 * ossos (tronco e braços para a camiseta, quadril e coxas para a bermuda...),
 * copia esses triângulos e afasta a "casca" alguns milímetros da pele. Como a
 * roupa usa os mesmos pesos do esqueleto, ela dobra junto com o corpo em
 * qualquer animação. Funciona com qualquer corpo que use o mesmo esqueleto.
 *
 * Saia, vestido e avental (v0.18.0) não podem copiar a pele (passam por fora,
 * entre as pernas): são montados por código, seguindo o contorno do corpo.
 */

export type GarmentKind =
  | "camiseta"
  | "regata"
  | "manga-longa"
  | "bermuda"
  | "calca"
  | "short"
  | "tenis"
  | "jaqueta"
  | "colete"
  | "bota"
  | "chinelo"
  | "saia"
  | "vestido"
  | "avental";
export const GARMENT_KINDS: readonly GarmentKind[] = ["camiseta", "regata", "manga-longa", "bermuda", "calca", "short", "tenis", "jaqueta", "colete", "bota", "chinelo", "saia", "vestido", "avental"];
/** Peças montadas por código (não copiam a pele). */
export const SHAPED_KINDS: ReadonlySet<GarmentKind> = new Set(["saia", "vestido", "avental"]);

/** Distância da roupa até a pele (m): camadas de cima ficam por fora das de baixo. */
const THICKNESS: Record<GarmentKind, number> = {
  camiseta: 0.011,
  regata: 0.011,
  "manga-longa": 0.011,
  bermuda: 0.008,
  calca: 0.008,
  short: 0.008,
  tenis: 0.014,
  jaqueta: 0.021,
  colete: 0.019,
  bota: 0.016,
  chinelo: 0.006,
  saia: 0.014,
  vestido: 0.014,
  avental: 0.028,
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
  if (SHAPED_KINDS.has(kind)) return false;
  const side = bone.endsWith("_l") ? "l" : bone.endsWith("_r") ? "r" : "";
  const J = (n: string) => j.get(n) ?? Vector3.Zero();
  const pelvis = J("pelvis");
  const waist = pelvis.y + 0.07;
  const torso = bone.startsWith("spine_") || bone.startsWith("clavicle_");
  if (kind === "jaqueta") {
    // jaqueta aberta: tronco e braços inteiros, com a frente aberta no meio
    if (torso || (bone === "pelvis" && v.y > waist - 0.1)) {
      const c = J("spine_02");
      const [fx, fz] = forwardOf(j);
      const front = (v.x - c.x) * fx + (v.z - c.z) * fz;
      const lateral = (v.x - c.x) * fz - (v.z - c.z) * fx;
      return !(front > 0 && Math.abs(lateral) < 0.045 && v.y < J("neck_01").y - 0.02);
    }
    if (bone.startsWith("upperarm_")) return true;
    if (bone.startsWith("lowerarm_")) return along(v, J(`lowerarm_${side}`), J(`hand_${side}`)) < 0.9;
    return false;
  }
  if (kind === "colete") {
    if (bone.startsWith("clavicle_")) return along(v, J(`clavicle_${side}`), J(`upperarm_${side}`)) < 0.5;
    if (torso) return true;
    return bone === "pelvis" && v.y > waist - 0.06;
  }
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
  if (kind === "tenis" || kind === "bota") {
    if (bone.startsWith("foot_") || bone.startsWith("ball_")) return true;
    if (bone.startsWith("calf_")) return along(v, J(`calf_${side}`), J(`foot_${side}`)) > (kind === "bota" ? 0.55 : 0.9);
    return false;
  }
  if (kind === "chinelo") return (bone.startsWith("foot_") || bone.startsWith("ball_")) && v.y < 0.022;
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

/** Referencial do corpo: eixo no meio das coxas, frente pelos pés. */
export function bodyBasis(j: Joints): Basis {
  const l = j.get("thigh_l") ?? Vector3.Zero();
  const r = j.get("thigh_r") ?? Vector3.Zero();
  const [fx, fz] = forwardOf(j);
  return { cx: (l.x + r.x) / 2, cz: (l.z + r.z) / 2, fx, fz };
}

/** Índice de cada osso pelo nome. */
export function boneIndexOf(d: BodyData): (name: string) => number {
  const m = new Map(d.bones.map((b, i) => [b, i]));
  return (name) => m.get(name) ?? 0;
}

/**
 * Gera a geometria de cada peça para um corpo. Devolve VertexData com pesos de
 * esqueleto (a malha da roupa usa o mesmo esqueleto do corpo). `pos` pode vir
 * deformada pelo biotipo: a roupa acompanha o corpo de cada tipo.
 */
export function buildGarments(d: BodyData, dominant: readonly string[], joints: Joints, wind: 1 | -1): Map<GarmentKind, VertexData> {
  const { pos, nor, uv, mi, mw, idx } = d;
  const nv = pos.length / 3;
  const out = new Map<GarmentKind, VertexData>();
  const v = new Vector3();
  for (const kind of GARMENT_KINDS) {
    if (SHAPED_KINDS.has(kind)) {
      out.set(kind, shapedGarment(kind, d, dominant, joints, wind));
      continue;
    }
    const take = new Uint8Array(nv);
    for (let i = 0; i < nv; i++) {
      v.set(pos[i * 3]!, pos[i * 3 + 1]!, pos[i * 3 + 2]!);
      take[i] = inGarment(kind, dominant[i]!, v, joints) ? 1 : 0;
    }
    const remap = new Int32Array(nv).fill(-1);
    const g = new GeoBuilder(wind, false);
    const t = THICKNESS[kind];
    const vert = (i: number) => {
      if (remap[i]! >= 0) return remap[i]!;
      const n = g.vertexCount;
      remap[i] = n;
      const nx = nor[i * 3]!;
      const ny = nor[i * 3 + 1]!;
      const nz = nor[i * 3 + 2]!;
      g.P.push(pos[i * 3]! + nx * t, pos[i * 3 + 1]! + ny * t, pos[i * 3 + 2]! + nz * t);
      g.N.push(nx, ny, nz);
      g.U.push(uv ? uv[i * 2]! : 0, uv ? uv[i * 2 + 1]! : 0);
      for (let k = 0; k < 4; k++) {
        g.MI.push(mi[i * 4 + k]!);
        g.MW.push(mw[i * 4 + k]!);
      }
      return n;
    };
    // os triângulos copiados mantêm a ordem do corpo
    for (let f = 0; f < idx.length; f += 3) {
      const a = idx[f]!;
      const b = idx[f + 1]!;
      const c = idx[f + 2]!;
      if (take[a] && take[b] && take[c]) g.I.push(vert(a), vert(b), vert(c));
    }
    out.set(kind, g.toVertexData());
  }
  return out;
}

const LEG_BONES = new Set(["pelvis", "thigh_l", "thigh_r", "spine_01"]);
const TORSO_FRONT = new Set(["pelvis", "spine_01", "spine_02", "spine_03", "thigh_l", "thigh_r"]);

/** Saia, vestido (a parte de baixo) e avental, montados pelo contorno do corpo. */
function shapedGarment(kind: GarmentKind, d: BodyData, dom: readonly string[], j: Joints, wind: 1 | -1): VertexData {
  const J = (n: string) => j.get(n) ?? Vector3.Zero();
  const bone = boneIndexOf(d);
  const B = bodyBasis(j);
  const g = new GeoBuilder(wind, false);
  const pelvis = J("pelvis");
  const thigh = J("thigh_l");
  const knee = J("calf_l");
  const waist = pelvis.y + 0.07;
  // de que lado fica a coxa esquerda (no eixo lateral local)
  const [lxL] = toLocal(B, thigh.x, thigh.z);
  const leftSign = lxL >= 0 ? 1 : -1;
  const iP = bone("pelvis");
  const iL = bone("thigh_l");
  const iR = bone("thigh_r");
  /**
   * Pesos de um ponto que desce do quadril (s = 0) para as pernas (s = 1).
   * Da metade da saia para baixo, o pano vai com a coxa daquele lado (na pose
   * parada as pernas abrem, e andando vão para a frente e para trás: a coxa
   * passaria pelo pano); no meio, entre as pernas, com as duas.
   */
  const legSkin = (lx: number, s: number, width: number): Skin => {
    const legs = smooth(0, 0.45, s);
    const wl = smooth(-0.3, 0.3, (lx / width) * leftSign);
    return [
      [iP, 1 - legs],
      [iL, legs * wl],
      [iR, legs * (1 - wl)],
    ];
  };
  if (kind === "saia" || kind === "vestido") {
    const segs = 24;
    const rings = 8;
    const top = waist + 0.03;
    const hem = lerp(thigh.y, knee.y, kind === "saia" ? 0.6 : 0.82);
    const flare = kind === "saia" ? 0.1 : 0.14;
    const radii: number[][] = [];
    for (let i = 0; i < rings; i++) {
      const s = i / (rings - 1);
      const y = lerp(top, hem, s);
      const prof = radialProfile(d, dom, (b) => LEG_BONES.has(b), B, y, 0.03, segs, 0.16);
      radii.push(prof.map((r, k) => Math.max(r + THICKNESS[kind], i > 0 ? radii[i - 1]![k]! : 0)));
    }
    // a saia não segue as pernas separadas: alisa em volta e abre um pouco
    // embaixo, só na frente e atrás (dos lados fica justa, para a mão parada
    // ao lado do corpo não entrar no pano)
    for (let i = 0; i < rings; i++) {
      const s = i / (rings - 1);
      const r = radii[i]!;
      const sm = r.map((_, k) => Math.max(r[k]!, (r[(k + segs - 1) % segs]! + r[k]! * 2 + r[(k + 1) % segs]!) / 4));
      radii[i] = sm.map((x, k) => {
        const fb = Math.sin(segAngle(k, segs)) ** 2;
        return x * (1 + flare * s * s * fb) + 0.01 * s * fb + 0.004 * s;
      });
    }
    const width = Math.max(...radii[rings - 1]!);
    const outer: number[][] = [];
    const inner: number[][] = [];
    for (let i = 0; i < rings; i++) {
      const s = i / (rings - 1);
      const y = lerp(top, hem, s);
      const o: number[] = [];
      const n: number[] = [];
      for (let k = 0; k < segs; k++) {
        const a = segAngle(k, segs);
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        const r = radii[i]![k]!;
        const skin = legSkin(ca * r, s, width);
        o.push(g.vert(toMesh(B, ca * r, y, sa * r), dirMesh(B, ca, 0.12, sa), skin));
        n.push(g.vert(toMesh(B, ca * (r - 0.006), y, sa * (r - 0.006)), dirMesh(B, -ca, 0, -sa), skin));
      }
      outer.push(o);
      inner.push(n);
    }
    g.strips(outer, true);
    g.strips(inner, true);
    // barra: liga a casca de fora com a de dentro, virada para baixo
    const last = rings - 1;
    const hemOut: number[] = [];
    const hemIn: number[] = [];
    for (let k = 0; k < segs; k++) {
      const a = segAngle(k, segs);
      const r = radii[last]![k]!;
      const skin = legSkin(Math.cos(a) * r, 1, width);
      hemOut.push(g.vert(toMesh(B, Math.cos(a) * r, hem, Math.sin(a) * r), { x: 0, y: -1, z: 0 }, skin));
      hemIn.push(g.vert(toMesh(B, Math.cos(a) * (r - 0.006), hem, Math.sin(a) * (r - 0.006)), { x: 0, y: -1, z: 0 }, skin));
    }
    g.strips([hemOut, hemIn], true);
    return g.toVertexData();
  }
  // avental: peitilho estreito no peito e saia larga na frente das pernas
  const cols = 9;
  const rows = 11;
  const top = J("spine_03").y - 0.01;
  const hem = lerp(thigh.y, knee.y, 0.5);
  const waistRow = (y: number) => y <= waist + 0.04;
  const p = d.pos;
  const nv = p.length / 3;
  const zs: number[][] = [];
  const ys: number[] = [];
  const ws: number[] = [];
  for (let r = 0; r < rows; r++) {
    const y = lerp(top, hem, r / (rows - 1));
    ys.push(y);
    const w = waistRow(y) ? 0.17 : 0.105;
    ws.push(w);
    const row: number[] = [];
    for (let c = 0; c < cols; c++) {
      const x = lerp(-w, w, c / (cols - 1));
      let best = -1;
      for (let i = 0; i < nv; i++) {
        const vy = p[i * 3 + 1]!;
        if (Math.abs(vy - y) > 0.03 || !TORSO_FRONT.has(dom[i]!)) continue;
        const [lx, lz] = toLocal(B, p[i * 3]!, p[i * 3 + 2]!);
        if (Math.abs(lx - x) > 0.035 || lz < 0) continue;
        if (lz > best) best = lz;
      }
      row.push(best);
    }
    // sem pele na frente (entre as pernas): usa a fileira de cima
    for (let c = 0; c < cols; c++) {
      const above = r > 0 ? zs[r - 1]![c]! : 0.1;
      if (row[c]! < 0) row[c] = above - THICKNESS.avental;
      row[c] = row[c]! + THICKNESS.avental;
      // da cintura para baixo o pano cai reto: nunca entra para trás
      if (r > 0 && waistRow(y)) row[c] = Math.max(row[c]!, above);
    }
    zs.push(row);
  }
  const iS1 = bone("spine_01");
  const iS2 = bone("spine_02");
  const iS3 = bone("spine_03");
  const skinAt = (x: number, y: number): Skin => {
    if (y > J("spine_02").y) return [[iS3, 0.5], [iS2, 0.5]];
    if (y > waist + 0.04) return [[iS1, 0.6], [iS2, 0.4]];
    const s = Math.max(0, Math.min(1, (waist - y) / (waist - hem)));
    return legSkin(x, s, 0.17);
  };
  const front: number[][] = [];
  const back: number[][] = [];
  for (let r = 0; r < rows; r++) {
    const f: number[] = [];
    const b: number[] = [];
    for (let c = 0; c < cols; c++) {
      const x = lerp(-ws[r]!, ws[r]!, c / (cols - 1));
      const z = zs[r]![c]!;
      const skin = skinAt(x, ys[r]!);
      f.push(g.vert(toMesh(B, x, ys[r]!, z), dirMesh(B, 0, 0, 1), skin));
      b.push(g.vert(toMesh(B, x, ys[r]!, z - 0.004), dirMesh(B, 0, 0, -1), skin));
    }
    front.push(f);
    back.push(b);
  }
  g.strips(front, false);
  g.strips(back, false);
  return g.toVertexData();
}
