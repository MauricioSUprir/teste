import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";

/**
 * Ferramentas de geometria para roupas e acessórios gerados por código
 * (saia, avental, boné, óculos, mochila...). Tudo no espaço da malha do corpo
 * (y para cima, em metros) e com pesos de esqueleto: a peça usa o mesmo
 * esqueleto do corpo e acompanha a animação. Funções puras (sem cena).
 */

export type RGB = [number, number, number];
export type V3 = { x: number; y: number; z: number };
/** Pesos de esqueleto de um vértice: pares [índice do osso, peso]. */
export type Skin = ReadonlyArray<readonly [number, number]>;

/** Dados brutos do corpo (o que a malha tem). */
export interface BodyData {
  pos: ArrayLike<number>;
  nor: ArrayLike<number>;
  uv: ArrayLike<number> | null;
  mi: ArrayLike<number>;
  mw: ArrayLike<number>;
  idx: ArrayLike<number>;
  /** Nome do osso de cada índice usado em `mi`. */
  bones: readonly string[];
}

/** Osso de maior peso de cada vértice. */
export function dominantBones(d: BodyData): string[] {
  const nv = d.pos.length / 3;
  const out: string[] = new Array(nv);
  for (let i = 0; i < nv; i++) {
    let best = 0;
    for (let k = 1; k < 4; k++) if (d.mw[i * 4 + k]! > d.mw[i * 4 + best]!) best = k;
    out[i] = d.bones[d.mi[i * 4 + best]!] ?? "";
  }
  return out;
}

/**
 * Sentido em que o corpo ordena os vértices dos triângulos (+1 ou -1) em
 * relação à normal. As peças novas seguem o mesmo sentido, para a face de fora
 * ser a visível com a mesma configuração de material do corpo.
 */
export function windingOf(d: BodyData): 1 | -1 {
  let s = 0;
  const p = d.pos;
  const n = d.nor;
  for (let f = 0; f + 2 < d.idx.length; f += 3 * 7) {
    const a = d.idx[f]!;
    const b = d.idx[f + 1]!;
    const c = d.idx[f + 2]!;
    const ux = p[b * 3]! - p[a * 3]!;
    const uy = p[b * 3 + 1]! - p[a * 3 + 1]!;
    const uz = p[b * 3 + 2]! - p[a * 3 + 2]!;
    const vx = p[c * 3]! - p[a * 3]!;
    const vy = p[c * 3 + 1]! - p[a * 3 + 1]!;
    const vz = p[c * 3 + 2]! - p[a * 3 + 2]!;
    const gx = uy * vz - uz * vy;
    const gy = uz * vx - ux * vz;
    const gz = ux * vy - uy * vx;
    const mx = n[a * 3]! + n[b * 3]! + n[c * 3]!;
    const my = n[a * 3 + 1]! + n[b * 3 + 1]! + n[c * 3 + 1]!;
    const mz = n[a * 3 + 2]! + n[b * 3 + 2]! + n[c * 3 + 2]!;
    s += Math.sign(gx * mx + gy * my + gz * mz);
  }
  return s >= 0 ? 1 : -1;
}

/**
 * Referencial do corpo: centro (x, z) do eixo vertical, frente e lado (no
 * plano do chão). Coordenadas locais: x para o lado, y para cima, z para a frente.
 */
export interface Basis {
  cx: number;
  cz: number;
  /** Frente (unitário, horizontal). */
  fx: number;
  fz: number;
}

/** Ponto local (lado, altura, frente) no espaço da malha. */
export function toMesh(b: Basis, lx: number, y: number, lz: number): V3 {
  // lado = (fz, 0, -fx)
  return { x: b.cx + lx * b.fz + lz * b.fx, y, z: b.cz - lx * b.fx + lz * b.fz };
}
/** Direção local no espaço da malha. */
export function dirMesh(b: Basis, lx: number, y: number, lz: number): V3 {
  return { x: lx * b.fz + lz * b.fx, y, z: -lx * b.fx + lz * b.fz };
}
/** Coordenadas locais (lado, frente) de um ponto da malha. */
export function toLocal(b: Basis, x: number, z: number): [number, number] {
  const dx = x - b.cx;
  const dz = z - b.cz;
  return [dx * b.fz - dz * b.fx, dx * b.fx + dz * b.fz];
}

/** Junta geometria com pesos (e cor por vértice, se pedida). */
export class GeoBuilder {
  readonly P: number[] = [];
  readonly N: number[] = [];
  readonly U: number[] = [];
  readonly C: number[] = [];
  readonly MI: number[] = [];
  readonly MW: number[] = [];
  readonly I: number[] = [];

  constructor(
    private readonly wind: 1 | -1,
    private readonly colors: boolean,
  ) {}

  get vertexCount(): number {
    return this.P.length / 3;
  }

  vert(p: V3, n: V3, skin: Skin, c: RGB = [1, 1, 1]): number {
    const l = Math.hypot(n.x, n.y, n.z) || 1;
    this.P.push(p.x, p.y, p.z);
    this.N.push(n.x / l, n.y / l, n.z / l);
    this.U.push(0, 0);
    if (this.colors) this.C.push(c[0], c[1], c[2], 1);
    let sum = 0;
    for (let k = 0; k < 4; k++) sum += skin[k]?.[1] ?? 0;
    for (let k = 0; k < 4; k++) {
      this.MI.push(skin[k]?.[0] ?? 0);
      this.MW.push(sum > 0 ? (skin[k]?.[1] ?? 0) / sum : k === 0 ? 1 : 0);
    }
    return this.vertexCount - 1;
  }

  /** Triângulo com a face de fora no lado das normais (o sentido é corrigido aqui). */
  tri(a: number, b: number, c: number): void {
    const P = this.P;
    const N = this.N;
    const ux = P[b * 3]! - P[a * 3]!;
    const uy = P[b * 3 + 1]! - P[a * 3 + 1]!;
    const uz = P[b * 3 + 2]! - P[a * 3 + 2]!;
    const vx = P[c * 3]! - P[a * 3]!;
    const vy = P[c * 3 + 1]! - P[a * 3 + 1]!;
    const vz = P[c * 3 + 2]! - P[a * 3 + 2]!;
    const g = (uy * vz - uz * vy) * (N[a * 3]! + N[b * 3]! + N[c * 3]!) + (uz * vx - ux * vz) * (N[a * 3 + 1]! + N[b * 3 + 1]! + N[c * 3 + 1]!) + (ux * vy - uy * vx) * (N[a * 3 + 2]! + N[b * 3 + 2]! + N[c * 3 + 2]!);
    if (g * this.wind < 0) this.I.push(a, c, b);
    else this.I.push(a, b, c);
  }

  quad(a: number, b: number, c: number, d: number): void {
    this.tri(a, b, c);
    this.tri(a, c, d);
  }

  /** Liga fileiras de vértices em faixas de quadriláteros (fechadas em volta, se `loop`). */
  strips(rows: number[][], loop: boolean): void {
    for (let r = 0; r + 1 < rows.length; r++) {
      const A = rows[r]!;
      const B = rows[r + 1]!;
      const n = A.length;
      for (let i = 0; i < (loop ? n : n - 1); i++) {
        const j = (i + 1) % n;
        this.quad(A[i]!, A[j]!, B[j]!, B[i]!);
      }
    }
  }

  /** Caixa orientada: centro, meias medidas nos eixos `ax`, `ay`, `az` (unitários). */
  box(c: V3, ax: V3, ay: V3, az: V3, hx: number, hy: number, hz: number, skin: Skin, color: RGB): void {
    const corner = (sx: number, sy: number, sz: number): V3 => ({
      x: c.x + ax.x * hx * sx + ay.x * hy * sy + az.x * hz * sz,
      y: c.y + ax.y * hx * sx + ay.y * hy * sy + az.y * hz * sz,
      z: c.z + ax.z * hx * sx + ay.z * hy * sy + az.z * hz * sz,
    });
    const faces: Array<[V3, [number, number, number][]]> = [
      [ax, [[1, -1, -1], [1, 1, -1], [1, 1, 1], [1, -1, 1]]],
      [neg(ax), [[-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]]],
      [ay, [[-1, 1, -1], [-1, 1, 1], [1, 1, 1], [1, 1, -1]]],
      [neg(ay), [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]]],
      [az, [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]]],
      [neg(az), [[-1, -1, -1], [-1, 1, -1], [1, 1, -1], [1, -1, -1]]],
    ];
    for (const [n, cs] of faces) {
      const v = cs.map(([sx, sy, sz]) => this.vert(corner(sx, sy, sz), n, skin, color));
      this.quad(v[0]!, v[1]!, v[2]!, v[3]!);
    }
  }

  /** Barra de seção quadrada entre dois pontos (alças, hastes, tiras). */
  beam(a: V3, b: V3, w: number, h: number, up: V3, skin: Skin, color: RGB): void {
    const d = sub(b, a);
    const len = Math.hypot(d.x, d.y, d.z);
    if (len < 1e-6) return;
    const az = scale(d, 1 / len);
    let ax = cross(up, az);
    if (Math.hypot(ax.x, ax.y, ax.z) < 1e-6) ax = cross({ x: 1, y: 0, z: 0 }, az);
    ax = norm(ax);
    const ay = cross(az, ax);
    const c = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 };
    this.box(c, ax, ay, az, w / 2, h / 2, len / 2, skin, color);
  }

  toVertexData(): VertexData {
    const vd = new VertexData();
    vd.positions = this.P;
    vd.normals = this.N;
    vd.uvs = this.U;
    if (this.colors) vd.colors = this.C;
    vd.matricesIndices = this.MI;
    vd.matricesWeights = this.MW;
    vd.indices = this.I;
    return vd;
  }
}

export const sub = (a: V3, b: V3): V3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
export const add = (a: V3, b: V3): V3 => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z });
export const scale = (a: V3, s: number): V3 => ({ x: a.x * s, y: a.y * s, z: a.z * s });
export const neg = (a: V3): V3 => ({ x: -a.x, y: -a.y, z: -a.z });
export const cross = (a: V3, b: V3): V3 => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });
export const norm = (a: V3): V3 => scale(a, 1 / (Math.hypot(a.x, a.y, a.z) || 1));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (e0: number, e1: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

/**
 * Contorno do corpo numa altura: para cada setor em volta do eixo (ângulo
 * local, 0 = lado +x, π/2 = frente), a maior distância horizontal dos vértices
 * aceitos por `take` dentro da faixa `y ± half`. Setores vazios recebem a
 * média dos vizinhos (ou `fallback`).
 */
export function radialProfile(
  d: BodyData,
  dom: readonly string[],
  take: (bone: string) => boolean,
  b: Basis,
  y: number,
  half: number,
  segs: number,
  fallback = 0,
): number[] {
  const r = new Array<number>(segs).fill(-1);
  const p = d.pos;
  const nv = p.length / 3;
  for (let i = 0; i < nv; i++) {
    const vy = p[i * 3 + 1]!;
    if (Math.abs(vy - y) > half || !take(dom[i]!)) continue;
    const [lx, lz] = toLocal(b, p[i * 3]!, p[i * 3 + 2]!);
    const a = Math.atan2(lz, lx);
    const s = Math.floor(((a + Math.PI) / (Math.PI * 2)) * segs) % segs;
    const dist = Math.hypot(lx, lz);
    if (dist > r[s]!) r[s] = dist;
  }
  return fillGaps(r, fallback);
}

/** Ângulo local do centro do setor `s` (o mesmo de `radialProfile`). */
export const segAngle = (s: number, segs: number) => ((s + 0.5) / segs) * Math.PI * 2 - Math.PI;

function fillGaps(r: number[], fallback: number): number[] {
  const n = r.length;
  if (r.every((v) => v < 0)) return r.map(() => fallback);
  const out = r.slice();
  for (let i = 0; i < n; i++) {
    if (out[i]! >= 0) continue;
    let a = i;
    let da = 0;
    while (r[a]! < 0) {
      a = (a - 1 + n) % n;
      da++;
    }
    let c = i;
    let dc = 0;
    while (r[c]! < 0) {
      c = (c + 1) % n;
      dc++;
    }
    out[i] = (r[a]! * dc + r[c]! * da) / (da + dc);
  }
  return out;
}
