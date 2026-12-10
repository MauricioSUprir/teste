import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import type { Scene } from "@babylonjs/core/scene";

export type V3 = readonly [number, number, number];
export type RGBA = readonly [number, number, number, number];
const WHITE: RGBA = [1, 1, 1, 1];

/**
 * Acumulador de geometria: muitas peças pequenas (casas, lajes, degraus...)
 * viram uma malha só por material, com UV e cor por vértice. Sai bem mais
 * barato que milhares de malhas, e cada peça mantém UV exata (sem esticar a
 * textura como as instâncias finas fariam).
 */
export class Geo {
  readonly positions: number[] = [];
  readonly normals: number[] = [];
  readonly uvs: number[] = [];
  readonly colors: number[] = [];
  readonly indices: number[] = [];

  get vertexCount(): number {
    return this.positions.length / 3;
  }

  vertex(p: V3, n: V3, u: number, v: number, c: RGBA): number {
    this.positions.push(p[0], p[1], p[2]);
    this.normals.push(n[0], n[1], n[2]);
    this.uvs.push(u, v);
    this.colors.push(c[0], c[1], c[2], c[3]);
    return this.vertexCount - 1;
  }

  /**
   * Quadrilátero plano (a, b, c, d em volta) com a normal dada. A ordem dos
   * triângulos é escolhida pela normal: a face sempre fica visível do lado
   * para onde ela aponta.
   */
  quad(a: V3, b: V3, c: V3, d: V3, n: V3, uv: readonly number[], color: RGBA = WHITE): void {
    const i = this.vertex(a, n, uv[0]!, uv[1]!, color);
    this.vertex(b, n, uv[2]!, uv[3]!, color);
    this.vertex(c, n, uv[4]!, uv[5]!, color);
    this.vertex(d, n, uv[6]!, uv[7]!, color);
    if (frontIsCW(a, b, c, n)) this.indices.push(i, i + 1, i + 2, i, i + 2, i + 3);
    else this.indices.push(i, i + 2, i + 1, i, i + 3, i + 2);
  }

  /** Triângulo com a normal dada (mesma regra de orientação do quad). */
  tri(a: V3, b: V3, c: V3, n: V3, uv: readonly number[], color: RGBA = WHITE): void {
    const i = this.vertex(a, n, uv[0]!, uv[1]!, color);
    this.vertex(b, n, uv[2]!, uv[3]!, color);
    this.vertex(c, n, uv[4]!, uv[5]!, color);
    if (frontIsCW(a, b, c, n)) this.indices.push(i, i + 1, i + 2);
    else this.indices.push(i, i + 2, i + 1);
  }

  /**
   * Caixa girada em Y (yaw do Babylon: o +z local aponta para (sen, cos)), com
   * UV em metros em cada face. `faces` escolhe quais faces entram.
   */
  box(cx: number, y0: number, cz: number, w: number, h: number, d: number, yaw: number, color: RGBA = WHITE, faces: { top?: boolean; bottom?: boolean; sides?: boolean } = {}): void {
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);
    const X: V3 = [c, 0, -s];
    const Z: V3 = [s, 0, c];
    const y1 = y0 + h;
    const at = (lx: number, y: number, lz: number): V3 => [cx + X[0] * lx + Z[0] * lz, y, cz + X[2] * lx + Z[2] * lz];
    const hw = w / 2;
    const hd = d / 2;
    if (faces.sides !== false) {
      const side = (nx: number, nz: number, len: number, a0: [number, number], a1: [number, number]) => {
        const n: V3 = [X[0] * nx + Z[0] * nz, 0, X[2] * nx + Z[2] * nz];
        this.quad(at(a0[0], y0, a0[1]), at(a1[0], y0, a1[1]), at(a1[0], y1, a1[1]), at(a0[0], y1, a0[1]), n, [0, y0, len, y0, len, y1, 0, y1], color);
      };
      side(0, 1, w, [hw, hd], [-hw, hd]);
      side(0, -1, w, [-hw, -hd], [hw, -hd]);
      side(1, 0, d, [hw, -hd], [hw, hd]);
      side(-1, 0, d, [-hw, hd], [-hw, -hd]);
    }
    const flat = (y: number, ny: number) => {
      const p = [at(-hw, y, -hd), at(hw, y, -hd), at(hw, y, hd), at(-hw, y, hd)];
      this.quad(p[0]!, p[1]!, p[2]!, p[3]!, [0, ny, 0], p.flatMap((q) => [q[0], q[2]]), color);
    };
    if (faces.top !== false) flat(y1, 1);
    if (faces.bottom) flat(y0, -1);
  }

  /** Prisma vertical de `sides` lados (caixa d'água, poste), com tampa em cima. */
  prism(cx: number, y0: number, cz: number, radius: number, h: number, sides: number, color: RGBA = WHITE, top = true, radiusTop = radius): void {
    const y1 = y0 + h;
    for (let k = 0; k < sides; k++) {
      const a0 = (k / sides) * Math.PI * 2;
      const a1 = ((k + 1) / sides) * Math.PI * 2;
      const am = (a0 + a1) / 2;
      const n: V3 = [Math.cos(am), (radius - radiusTop) / h, Math.sin(am)];
      const len = Math.hypot(n[0], n[1], n[2]);
      const nn: V3 = [n[0] / len, n[1] / len, n[2] / len];
      const arc = radius * (a1 - a0);
      this.quad(
        [cx + Math.cos(a0) * radius, y0, cz + Math.sin(a0) * radius],
        [cx + Math.cos(a1) * radius, y0, cz + Math.sin(a1) * radius],
        [cx + Math.cos(a1) * radiusTop, y1, cz + Math.sin(a1) * radiusTop],
        [cx + Math.cos(a0) * radiusTop, y1, cz + Math.sin(a0) * radiusTop],
        nn,
        [k * arc, y0, (k + 1) * arc, y0, (k + 1) * arc, y1, k * arc, y1],
        color,
      );
      if (top) {
        this.tri(
          [cx, y1, cz],
          [cx + Math.cos(a0) * radiusTop, y1, cz + Math.sin(a0) * radiusTop],
          [cx + Math.cos(a1) * radiusTop, y1, cz + Math.sin(a1) * radiusTop],
          [0, 1, 0],
          [cx, cz, cx + Math.cos(a0) * radiusTop, cz + Math.sin(a0) * radiusTop, cx + Math.cos(a1) * radiusTop, cz + Math.sin(a1) * radiusTop],
          color,
        );
      }
    }
  }

  /** Barra de seção quadrada entre dois pontos (fio, vergalhão, travessa). */
  beam(p: V3, q: V3, t: number, color: RGBA = WHITE): void {
    const dx = q[0] - p[0];
    const dy = q[1] - p[1];
    const dz = q[2] - p[2];
    const L = Math.hypot(dx, dy, dz) || 1;
    const f: V3 = [dx / L, dy / L, dz / L];
    // dois eixos perpendiculares ao comprimento
    const ref: V3 = Math.abs(f[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    const a = norm(cross(f, ref));
    const b = cross(f, a);
    const h = t / 2;
    const corner = (o: V3, sa: number, sb: number): V3 => [o[0] + (a[0] * sa + b[0] * sb) * h, o[1] + (a[1] * sa + b[1] * sb) * h, o[2] + (a[2] * sa + b[2] * sb) * h];
    const sides: Array<[number, number, number, number, V3]> = [
      [1, -1, 1, 1, a],
      [1, 1, -1, 1, b],
      [-1, 1, -1, -1, [-a[0], -a[1], -a[2]]],
      [-1, -1, 1, -1, [-b[0], -b[1], -b[2]]],
    ];
    for (const [sa0, sb0, sa1, sb1, n] of sides) {
      this.quad(corner(p, sa0, sb0), corner(p, sa1, sb1), corner(q, sa1, sb1), corner(q, sa0, sb0), n, [0, 0, t, 0, t, L, 0, L], color);
    }
  }

  /** Cria a malha (vazia: null). */
  toMesh(name: string, scene: Scene, withColors: boolean): Mesh | null {
    if (this.indices.length === 0) return null;
    const vd = new VertexData();
    vd.positions = this.positions;
    vd.normals = this.normals;
    vd.uvs = this.uvs;
    if (withColors) vd.colors = this.colors;
    vd.indices = this.indices;
    const m = new Mesh(name, scene);
    vd.applyToMesh(m, false);
    return m;
  }
}

function cross(a: V3, b: V3): V3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

function norm(a: V3): V3 {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
}

/**
 * No Babylon (mão esquerda), a face da frente é a que, vista do lado da
 * normal, tem os vértices na ordem em que cross(b − a, c − a) aponta contra a
 * normal (como no plano padrão: normal −z, vértices em volta no sentido
 * anti-horário visto de −z).
 */
export function frontIsCW(a: V3, b: V3, c: V3, n: V3): boolean {
  const cr = cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]]);
  return cr[0] * n[0] + cr[1] * n[1] + cr[2] * n[2] < 0;
}
