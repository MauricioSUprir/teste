import { Geo, type RGBA, type V3, frontIsCW } from "../favela/geo";
import { type Baker, lampHeight } from "./light";
import { FLOOR_Y, type FloorKind, type Module, type PlaceKind, type PlaceSpec, type RGB, toWorld } from "./places";
import { CELL, atlasUV, signUV } from "./placeTextures";
import { FRONT_DEPTH, frontSpec } from "./structure";

/**
 * Geometria dos estabelecimentos. Tudo é montado em coordenadas locais da sala
 * (u ao longo da fachada, y para cima, v para o fundo) e convertido para o
 * mundo no próprio vértice, com a luz assada aplicada na cor.
 */

type UV = { u0: number; u1: number; v0: number; v1: number };
const WHITE: RGBA = [1, 1, 1, 1];
export const rgba = (c: RGB | readonly number[], k = 1): RGBA => [c[0]! * k, c[1]! * k, c[2]! * k, 1];

/** Acumulador que converte local → mundo e aplica a luz assada. */
export class PlaceGeo extends Geo {
  private p: PlaceSpec | null = null;
  private bake: Baker | null = null;
  /** Desligado: a cor entra como está (luminárias, telas acesas). */
  lit = true;

  setPlace(p: PlaceSpec, bake: Baker | null): this {
    this.p = p;
    this.bake = bake;
    this.lit = true;
    return this;
  }

  override vertex(pos: V3, n: V3, u: number, v: number, c: RGBA): number {
    const p = this.p!;
    let col = c;
    if (this.bake && this.lit) {
      const l = this.bake(pos[0], pos[1], pos[2], n[0], n[1], n[2]);
      col = [c[0] * l[0], c[1] * l[1], c[2] * l[2], c[3]];
    }
    const [x, z] = toWorld(p, pos[0], pos[2]);
    const s = p.facing === -1 ? 1 : -1;
    return super.vertex([x, pos[1], z], [n[0] * s, n[1], n[2] * s], u, v, col);
  }

  /** Plano subdividido (vértices compartilhados), para a luz assada ter resolução. */
  grid(o: V3, a: V3, la: number, b: V3, lb: number, n: V3, step: number, color: RGBA, uv0: readonly [number, number] = [0, 0]): void {
    if (la <= 0.001 || lb <= 0.001) return;
    const na = Math.max(1, Math.ceil(la / step));
    const nb = Math.max(1, Math.ceil(lb / step));
    const base = this.vertexCount;
    const pt = (i: number, j: number): V3 => {
      const sa = (la * i) / na;
      const sb = (lb * j) / nb;
      return [o[0] + a[0] * sa + b[0] * sb, o[1] + a[1] * sa + b[1] * sb, o[2] + a[2] * sa + b[2] * sb];
    };
    for (let j = 0; j <= nb; j++) {
      for (let i = 0; i <= na; i++) this.vertex(pt(i, j), n, uv0[0] + (la * i) / na, uv0[1] + (lb * j) / nb, color);
    }
    const cw = frontIsCW(pt(0, 0), pt(1, 0), pt(1, 1), n);
    const row = na + 1;
    for (let j = 0; j < nb; j++) {
      for (let i = 0; i < na; i++) {
        const q0 = base + j * row + i;
        const q1 = q0 + 1;
        const q2 = q1 + row;
        const q3 = q0 + row;
        if (cw) this.indices.push(q0, q1, q2, q0, q2, q3);
        else this.indices.push(q0, q2, q1, q0, q3, q2);
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Referencial de uma peça (x ao longo da largura, z para a frente = +z)

class Frame {
  readonly c: number;
  readonly s: number;
  readonly y0: number;
  constructor(readonly m: Module) {
    this.c = Math.cos(m.yaw);
    this.s = Math.sin(m.yaw);
    this.y0 = FLOOR_Y + m.y;
  }

  at(lx: number, ly: number, lz: number): V3 {
    return [this.m.u + this.c * lx + this.s * lz, this.y0 + ly, this.m.v - this.s * lx + this.c * lz];
  }

  dir(nx: number, ny: number, nz: number): V3 {
    return [this.c * nx + this.s * nz, ny, -this.s * nx + this.c * nz];
  }

  box(g: Geo, lx: number, ly: number, lz: number, w: number, h: number, d: number, col: RGBA, faces?: { top?: boolean; bottom?: boolean; sides?: boolean }): void {
    if (w <= 0 || h <= 0 || d <= 0) return;
    const p = this.at(lx, 0, lz);
    g.box(p[0], this.y0 + ly, p[2], w, h, d, this.m.yaw, col, faces);
  }

  /** Face vertical com uma célula do atlas, virada para +z (frente) ou −z. */
  panel(g: Geo, uv: UV, lx0: number, lx1: number, y0: number, y1: number, lz: number, front = true, col: RGBA = WHITE): void {
    const n = this.dir(0, 0, front ? 1 : -1);
    const a = this.at(lx0, y0, lz);
    const b = this.at(lx1, y0, lz);
    const c = this.at(lx1, y1, lz);
    const d = this.at(lx0, y1, lz);
    // vista de frente (+z) o x maior fica à esquerda
    const ua = front ? uv.u1 : uv.u0;
    const ub = front ? uv.u0 : uv.u1;
    g.quad(a, b, c, d, n, [ua, uv.v0, ub, uv.v0, ub, uv.v1, ua, uv.v1], col);
  }

  /** Face horizontal virada para cima com uma célula do atlas. */
  lid(g: Geo, uv: UV, lx0: number, lx1: number, lz0: number, lz1: number, y: number, col: RGBA = WHITE): void {
    const a = this.at(lx0, y, lz1);
    const b = this.at(lx1, y, lz1);
    const c = this.at(lx1, y, lz0);
    const d = this.at(lx0, y, lz0);
    g.quad(a, b, c, d, [0, 1, 0], [uv.u1, uv.v0, uv.u0, uv.v0, uv.u0, uv.v1, uv.u1, uv.v1], col);
  }

  prism(g: Geo, lx: number, ly: number, lz: number, r: number, h: number, sides: number, col: RGBA, top = true, rTop = r): void {
    const p = this.at(lx, 0, lz);
    g.prism(p[0], this.y0 + ly, p[2], r, h, sides, col, top, rTop);
  }

  beam(g: Geo, a: readonly [number, number, number], b: readonly [number, number, number], t: number, col: RGBA): void {
    g.beam(this.at(a[0], a[1], a[2]), this.at(b[0], b[1], b[2]), t, col);
  }

  /** Faixa de produtos repetida a cada ~`seg` metros (a célula fica sem esticar). */
  strip(g: PlaceGeo, cells: readonly number[], x0: number, x1: number, y0: number, y1: number, lz: number, front = true, seg = y1 - y0, glow = 0): void {
    const n = Math.max(1, Math.round((x1 - x0) / Math.max(0.3, seg)));
    const w = (x1 - x0) / n;
    if (glow) g.lit = false;
    for (let i = 0; i < n; i++) this.panel(g, atlasUV(cells[i % cells.length]!), x0 + i * w, x0 + (i + 1) * w, y0, y1, lz, front, glow ? [glow, glow, glow, 1] : WHITE);
    g.lit = true;
  }
}

// ---------------------------------------------------------------------------
// Cores

const C = {
  white: [0.93, 0.93, 0.92],
  offWhite: [0.88, 0.87, 0.84],
  steel: [0.6, 0.62, 0.64],
  steelDark: [0.36, 0.38, 0.4],
  dark: [0.13, 0.13, 0.14],
  black: [0.05, 0.05, 0.06],
  granite: [0.22, 0.21, 0.21],
  graniteLight: [0.55, 0.53, 0.5],
  chrome: [0.78, 0.8, 0.83],
  alu: [0.2, 0.21, 0.22],
  terracotta: [0.6, 0.32, 0.2],
  soil: [0.18, 0.12, 0.08],
  leaf: [0.16, 0.42, 0.18],
  leaf2: [0.24, 0.52, 0.2],
  rubber: [0.06, 0.06, 0.06],
  yellow: [0.9, 0.7, 0.1],
  curtain: [0.42, 0.1, 0.16],
} as const;

const darker = (c: RGB, k: number): RGBA => [c[0] * k, c[1] * k, c[2] * k, 1];

// ---------------------------------------------------------------------------
// Casca: piso, paredes, teto, luminárias e vitrine (montada no carregamento)

export interface ShellGeos {
  /** Paredes, teto e luminárias (pintura, sem luz em tempo real). */
  walls: PlaceGeo;
  floors: Record<FloorKind, PlaceGeo>;
  /** Moldura, granito e faixa do letreiro (do lado de fora, com a luz da cena). */
  front: PlaceGeo;
  glass: PlaceGeo;
  signs: PlaceGeo;
}

/** Barrado de azulejo/madeira na parte de baixo das paredes. */
const WAINSCOT: Partial<Record<PlaceKind, { floor: FloorKind; h: number }>> = {
  padaria: { floor: "ceramica", h: 1.4 },
  lanchonete: { floor: "ceramica", h: 1.4 },
  bar: { floor: "ladrilho", h: 1.1 },
  banco: { floor: "madeira", h: 1.0 },
  roupas: { floor: "madeira", h: 0.9 },
};

export function buildShell(p: PlaceSpec, g: ShellGeos, bake: Baker, sign: { index: number; rows: number }): void {
  const r = p.room;
  const f = frontSpec(p);
  const F = FLOOR_Y;
  const H = r.h;
  const FD = FRONT_DEPTH;
  const W = g.walls.setPlace(p, bake);

  // ---- piso ----
  const floor = g.floors[p.floor].setPlace(p, bake);
  floor.grid([r.u0, F, 0], [1, 0, 0], r.u1 - r.u0, [0, 0, 1], r.v1, [0, 1, 0], 0.5, p.floor === "cimento" ? [0.95, 0.95, 0.95, 1] : WHITE, [r.u0, 0]);

  // ---- paredes e teto ----
  const wall = rgba(p.wall);
  const step = 0.5;
  W.grid([r.u0, F, FD], [0, 0, 1], r.v1 - FD, [0, 1, 0], H - F, [1, 0, 0], step, wall);
  W.grid([r.u1, F, FD], [0, 0, 1], r.v1 - FD, [0, 1, 0], H - F, [-1, 0, 0], step, wall);
  W.grid([r.u0, F, r.v1], [1, 0, 0], r.u1 - r.u0, [0, 1, 0], H - F, [0, 0, -1], step, wall);
  W.grid([r.u0, H, FD], [1, 0, 0], r.u1 - r.u0, [0, 0, 1], r.v1 - FD, [0, -1, 0], 0.6, [0.95, 0.95, 0.93, 1]);
  // lado de dentro da fachada (acima do vidro; nas portas de carro, a parede toda)
  const inner = FD + 0.005;
  if (!p.vehicle) {
    W.grid([r.u0, f.topGlass, inner], [1, 0, 0], r.u1 - r.u0, [0, 1, 0], H - f.topGlass, [0, 0, 1], 0.6, wall);
  } else {
    W.grid([r.u0, F, inner], [1, 0, 0], f.dl - r.u0, [0, 1, 0], H - F, [0, 0, 1], step, wall);
    W.grid([f.dr, F, inner], [1, 0, 0], r.u1 - f.dr, [0, 1, 0], H - F, [0, 0, 1], step, wall);
    W.grid([f.dl, p.door.h, inner], [1, 0, 0], f.dr - f.dl, [0, 1, 0], H - p.door.h, [0, 0, 1], step, wall);
    // caixa do rolo da porta de enrolar
    W.box((f.dl + f.dr) / 2, p.door.h, FD + 0.2, f.dr - f.dl + 0.3, Math.min(0.38, H - p.door.h - 0.02), 0.38, 0, rgba(C.steelDark));
  }

  // rodapé
  const base = p.floor === "madeira" ? rgba([0.4, 0.27, 0.16]) : rgba(C.granite, 1.3);
  W.box(r.u0 + 0.008, F, (FD + r.v1) / 2, 0.016, 0.09, r.v1 - FD, 0, base);
  W.box(r.u1 - 0.008, F, (FD + r.v1) / 2, 0.016, 0.09, r.v1 - FD, 0, base);
  W.box((r.u0 + r.u1) / 2, F, r.v1 - 0.008, r.u1 - r.u0, 0.09, 0.016, 0, base);

  // barrado
  const ws = WAINSCOT[p.kind];
  if (ws) {
    const t = g.floors[ws.floor].setPlace(p, bake);
    const y0 = F + 0.09;
    const hh = ws.h - 0.09;
    const off = 0.012;
    t.grid([r.u0 + off, y0, FD], [0, 0, 1], r.v1 - FD, [0, 1, 0], hh, [1, 0, 0], step, WHITE);
    t.grid([r.u1 - off, y0, FD], [0, 0, 1], r.v1 - FD, [0, 1, 0], hh, [-1, 0, 0], step, WHITE);
    t.grid([r.u0, y0, r.v1 - off], [1, 0, 0], r.u1 - r.u0, [0, 1, 0], hh, [0, 0, -1], step, WHITE);
    // arremate em cima do barrado
    W.box(r.u0 + 0.014, F + ws.h, (FD + r.v1) / 2, 0.028, 0.03, r.v1 - FD, 0, base);
    W.box(r.u1 - 0.014, F + ws.h, (FD + r.v1) / 2, 0.028, 0.03, r.v1 - FD, 0, base);
    W.box((r.u0 + r.u1) / 2, F + ws.h, r.v1 - 0.014, r.u1 - r.u0, 0.03, 0.028, 0, base);
  }

  // ---- luminárias (brilham por conta própria) ----
  const glow = rgba(p.lamp.color, 1.75);
  const ly = lampHeight(p);
  for (const s of p.lamp.spots) {
    if (p.lamp.style === "painel") {
      W.box(s.u, H - 0.035, s.v, 0.64, 0.035, 0.64, 0, rgba(C.white), { top: false, bottom: false });
      W.lit = false;
      W.quad([s.u - 0.29, H - 0.036, s.v - 0.29], [s.u + 0.29, H - 0.036, s.v - 0.29], [s.u + 0.29, H - 0.036, s.v + 0.29], [s.u - 0.29, H - 0.036, s.v + 0.29], [0, -1, 0], [0, 0, 1, 0, 1, 1, 0, 1], glow);
      W.lit = true;
    } else if (p.lamp.style === "tubo") {
      W.box(s.u, H - 0.06, s.v, 1.3, 0.06, 0.16, 0, rgba(C.white), { top: false, bottom: false });
      W.lit = false;
      W.quad([s.u - 0.62, H - 0.061, s.v - 0.05], [s.u + 0.62, H - 0.061, s.v - 0.05], [s.u + 0.62, H - 0.061, s.v + 0.05], [s.u - 0.62, H - 0.061, s.v + 0.05], [0, -1, 0], [0, 0, 1, 0, 1, 1, 0, 1], glow);
      W.lit = true;
    } else {
      W.beam([s.u, H, s.v], [s.u, ly + 0.26, s.v], 0.014, rgba(C.dark));
      W.prism(s.u, ly, s.v, 0.24, 0.26, 12, darker(p.accent, 1.2), false, 0.07);
      W.lit = false;
      for (let k = 0; k < 12; k++) {
        const a0 = (k / 12) * Math.PI * 2;
        const a1 = ((k + 1) / 12) * Math.PI * 2;
        W.tri([s.u, ly + 0.03, s.v], [s.u + Math.cos(a0) * 0.22, ly + 0.03, s.v + Math.sin(a0) * 0.22], [s.u + Math.cos(a1) * 0.22, ly + 0.03, s.v + Math.sin(a1) * 0.22], [0, -1, 0], [0, 0, 1, 0, 1, 1], glow);
      }
      W.lit = true;
    }
  }

  buildFront(p, g, sign);
}

/** A fachada da loja (vista de fora): granito, alumínio, vidro e letreiro. */
function buildFront(p: PlaceSpec, g: ShellGeos, sign: { index: number; rows: number }): void {
  const r = p.room;
  const f = frontSpec(p);
  const FD = FRONT_DEPTH;
  const gH = p.groundHeight;
  const E = g.front.setPlace(p, null);
  const G = g.glass.setPlace(p, null);
  const granite = rgba(C.granite);
  const alu = rgba(C.alu);
  const band = rgba(p.accent, 0.9);

  // faixa do letreiro (sai 6 cm da fachada)
  E.box(p.width / 2, f.topGlass, (FD - 0.06) / 2, p.width, gH - f.topGlass, FD + 0.06, 0, band, { top: false, bottom: true });

  if (!p.vehicle) {
    // pilares de granito nas pontas e rodapé sob o vidro
    E.box(r.u0 / 2, 0, (FD - 0.04) / 2, r.u0, f.topGlass, FD + 0.04, 0, granite);
    E.box((r.u1 + p.width) / 2, 0, (FD - 0.04) / 2, p.width - r.u1, f.topGlass, FD + 0.04, 0, granite);
    for (const [a, b] of [[r.u0, f.dl], [f.dr, r.u1]] as const) {
      if (b - a < 0.05) continue;
      E.box((a + b) / 2, 0, FD / 2, b - a, f.sill, FD, 0, granite);
      E.box((a + b) / 2, f.sill, FD / 2, b - a, 0.04, 0.1, 0, alu);
      G.quad([a, f.sill + 0.04, 0.08], [b, f.sill + 0.04, 0.08], [b, f.topGlass, 0.08], [a, f.topGlass, 0.08], [0, 0, -1], [a, f.sill, b, f.sill, b, f.topGlass, a, f.topGlass]);
    }
    // montantes de alumínio
    for (const u of [r.u0 + 0.03, r.u1 - 0.03, ...f.mullions]) E.box(u, f.sill, FD / 2, 0.06, f.topGlass - f.sill, 0.1, 0, alu);
    for (const u of [f.dl - 0.03, f.dr + 0.03]) E.box(u, 0, FD / 2, 0.06, f.topGlass, 0.12, 0, alu);
    // caixa do mecanismo da porta automática e vidro acima dela
    E.box((f.dl + f.dr) / 2, p.door.h, FD / 2 - 0.02, f.dr - f.dl + 0.12, 0.16, FD + 0.04, 0, alu);
    if (f.topGlass - p.door.h - 0.16 > 0.08) {
      const y0 = p.door.h + 0.16;
      G.quad([f.dl, y0, 0.08], [f.dr, y0, 0.08], [f.dr, f.topGlass, 0.08], [f.dl, f.topGlass, 0.08], [0, 0, -1], [f.dl, y0, f.dr, y0, f.dr, f.topGlass, f.dl, f.topGlass]);
    }
  } else {
    // parede com o portão de enrolar
    const wall = rgba([0.86, 0.85, 0.81]);
    E.box(f.dl / 2, 0, (FD - 0.02) / 2, f.dl, f.topGlass, FD + 0.02, 0, wall);
    E.box((f.dr + p.width) / 2, 0, (FD - 0.02) / 2, p.width - f.dr, f.topGlass, FD + 0.02, 0, wall);
    E.box((f.dl + f.dr) / 2, p.door.h, (FD - 0.02) / 2, f.dr - f.dl, f.topGlass - p.door.h, FD + 0.02, 0, wall);
    const jamb = p.kind === "oficina" ? rgba(C.yellow) : rgba(C.steelDark);
    for (const u of [f.dl - 0.06, f.dr + 0.06]) E.box(u, 0, (FD - 0.06) / 2, 0.12, p.door.h + 0.06, FD + 0.06, 0, jamb);
    E.box((f.dl + f.dr) / 2, p.door.h, (FD - 0.06) / 2, f.dr - f.dl + 0.24, 0.08, FD + 0.06, 0, jamb);
  }

  // letreiro com o nome
  let sh = Math.min(f.band - 0.14, 0.95);
  let sw = Math.min(p.width - 0.7, sh * 4);
  sh = sw / 4;
  if (sh < 0.2) return;
  const yc = f.topGlass + f.band / 2;
  const S = g.signs.setPlace(p, null);
  const uv = signUV(sign.index, sign.rows);
  const u0 = p.width / 2 - sw / 2;
  const u1 = p.width / 2 + sw / 2;
  const z = -0.065;
  S.quad([u0, yc - sh / 2, z], [u1, yc - sh / 2, z], [u1, yc + sh / 2, z], [u0, yc + sh / 2, z], [0, 0, -1], [uv.u0, uv.v0, uv.u1, uv.v0, uv.u1, uv.v1, uv.u0, uv.v1]);
}

/** Folha da porta de vidro de correr, na posição fechada. `side` −1 = esquerda. */
export function buildDoorLeaf(p: PlaceSpec, frame: PlaceGeo, glass: PlaceGeo, side: -1 | 1): void {
  const f = frontSpec(p);
  const a = side < 0 ? f.dl : p.door.u - 0.02;
  const b = side < 0 ? p.door.u + 0.02 : f.dr;
  const y0 = FLOOR_Y;
  const y1 = p.door.h;
  const z = -0.015;
  const F = frame.setPlace(p, null);
  const alu = rgba(C.alu, 1.15);
  F.box((a + b) / 2, y0, z, b - a, 0.1, 0.04, 0, alu);
  F.box((a + b) / 2, y1 - 0.06, z, b - a, 0.06, 0.04, 0, alu);
  F.box(a + 0.025, y0, z, 0.05, y1 - y0, 0.04, 0, alu);
  F.box(b - 0.025, y0, z, 0.05, y1 - y0, 0.04, 0, alu);
  const G = glass.setPlace(p, null);
  G.quad([a + 0.05, y0 + 0.1, z], [b - 0.05, y0 + 0.1, z], [b - 0.05, y1 - 0.06, z], [a + 0.05, y1 - 0.06, z], [0, 0, -1], [a, y0, b, y0, b, y1, a, y1]);
}

/** Portão de enrolar fechado (a malha encolhe para cima ao abrir). */
export function buildRollUp(p: PlaceSpec, g: PlaceGeo): void {
  const f = frontSpec(p);
  g.setPlace(p, null).box((f.dl + f.dr) / 2, 0.02, 0.05, f.dr - f.dl + 0.04, p.door.h - 0.02, 0.04, 0, WHITE);
}

// ---------------------------------------------------------------------------
// Móveis (montados só quando o jogador chega perto)

export interface FurnitureGeos {
  paint: PlaceGeo;
  wood: PlaceGeo;
  atlas: PlaceGeo;
  glass: PlaceGeo;
}

const BOARD: ReadonlyArray<{ cell: number; bg: RGB; glow?: boolean }> = [
  { cell: CELL.cardapioPadaria, bg: [0.17, 0.11, 0.08] },
  { cell: CELL.cardapioLanche, bg: [0.72, 0.11, 0.11] },
  { cell: CELL.painelBanco, bg: [0.05, 0.1, 0.23], glow: true },
  { cell: CELL.regrasTiro, bg: [0.95, 0.94, 0.9] },
  { cell: CELL.quadroBar, bg: [0.12, 0.16, 0.13] },
  { cell: CELL.tabelaOficina, bg: [0.98, 0.98, 0.98] },
];

const SHELF_CELLS: Record<number, readonly number[]> = {
  1: [CELL.paes],
  2: [CELL.latas, CELL.salgadinhos],
  3: [CELL.garrafas, CELL.latas],
  4: [CELL.salgadinhos, CELL.garrafas],
  5: [CELL.latas, CELL.garrafas, CELL.salgadinhos],
  6: [CELL.remedios, CELL.frascos],
  7: [CELL.frascos, CELL.remedios],
  8: [CELL.roupaDobrada],
  9: [CELL.municao],
  10: [CELL.papelao, CELL.pecas],
};

export function buildFurniture(p: PlaceSpec, g: FurnitureGeos, bake: Baker): void {
  g.paint.setPlace(p, bake);
  g.wood.setPlace(p, bake);
  g.atlas.setPlace(p, bake);
  g.glass.setPlace(p, null);
  let k = 0;
  for (const m of p.modules) module(p, m, g, k++);
  decor(p, g);
}

function module(p: PlaceSpec, m: Module, g: FurnitureGeos, k: number): void {
  const F = new Frame(m);
  const { paint: P, wood: Wd, atlas: A, glass: G } = g;
  const { w, d, h } = m;
  const accent = rgba(p.accent);
  switch (m.type) {
    case "counter": {
      const v = m.variant;
      const bodyWood = v === 4 || v === 5;
      const body = bodyWood ? rgba([0.62, 0.5, 0.42]) : v === 6 ? rgba([0.45, 0.47, 0.5]) : v === 2 ? rgba([0.74, 0.76, 0.77]) : rgba(C.white);
      F.box(bodyWood ? Wd : P, 0, 0, -0.02, w, h - 0.05, d - 0.04, body);
      const front = v === 5 ? null : v === 4 ? rgba(C.dark) : accent;
      if (front) F.box(P, 0, 0.12, d / 2 - 0.03, w - 0.02, h - 0.24, 0.02, front);
      else F.box(Wd, 0, 0.12, d / 2 - 0.03, w - 0.02, h - 0.24, 0.02, rgba([0.5, 0.36, 0.26]));
      F.box(P, 0, 0, d / 2 - 0.07, w, 0.1, 0.04, rgba(C.dark));
      const top = v === 3 ? rgba(C.white, 1.03) : v === 2 || v === 6 ? rgba(C.dark) : v === 1 ? rgba(C.granite) : null;
      if (top) F.box(P, 0, h - 0.05, 0.02, w + 0.04, 0.05, d + 0.06, top);
      else F.box(Wd, 0, h - 0.05, 0.02, w + 0.04, 0.05, d + 0.06, rgba([0.75, 0.6, 0.48]));
      break;
    }
    case "display": {
      const baseH = 0.85;
      F.box(Wd, 0, 0, 0, w, baseH, d, rgba([0.78, 0.62, 0.5]));
      F.box(P, 0, 0.1, d / 2 + 0.001, w - 0.04, 0.05, 0.01, accent);
      // produtos atrás do vidro
      F.box(P, 0, baseH, 0, w - 0.04, 0.02, d - 0.04, rgba(C.white));
      F.strip(A, [CELL.paes, CELL.doces], -w / 2 + 0.04, w / 2 - 0.04, baseH + 0.02, h - 0.06, -0.05, true, 0.55);
      F.box(G, 0, baseH, 0, w - 0.02, h - baseH - 0.02, d - 0.02, WHITE, { top: true });
      F.box(P, 0, h - 0.025, 0, w, 0.025, d, rgba(C.steel));
      for (const sx of [-1, 1]) F.box(P, sx * (w / 2 - 0.015), baseH, d / 2 - 0.015, 0.03, h - baseH, 0.03, rgba(C.steel));
      break;
    }
    case "backCounter": {
      const body = rgba(p.kind === "bar" ? [0.42, 0.3, 0.22] : C.offWhite);
      F.box(P, 0, 0, 0, w, h - 0.04, d, body);
      F.box(P, 0, h - 0.04, 0.01, w + 0.02, 0.04, d + 0.04, p.kind === "padaria" || p.kind === "lanchonete" ? rgba(C.granite) : rgba(C.graniteLight));
      const n = Math.max(1, Math.round(w / 0.6));
      for (let i = 1; i < n; i++) F.box(P, -w / 2 + (w * i) / n, 0.12, d / 2 + 0.002, 0.008, h - 0.24, 0.005, rgba(C.dark));
      for (let i = 0; i < n; i++) F.box(P, -w / 2 + (w * (i + 0.5)) / n, h - 0.2, d / 2 + 0.01, 0.12, 0.02, 0.02, rgba(C.chrome));
      break;
    }
    case "shelfWall":
    case "boxes": {
      const cells = SHELF_CELLS[m.variant] ?? [CELL.latas];
      const metal = m.variant >= 2 && m.variant <= 7 ? (m.variant >= 6 ? rgba(C.white) : rgba([0.55, 0.57, 0.6])) : null;
      const back = metal ?? rgba([0.7, 0.55, 0.42]);
      const geo = metal ? P : Wd;
      F.box(geo, 0, 0, -d / 2 + 0.02, w, h, 0.04, back);
      for (const sx of [-1, 1]) F.box(geo, sx * (w / 2 - 0.015), 0, 0, 0.03, h, d, back);
      F.box(geo, 0, h - 0.03, 0, w, 0.03, d, back);
      if (m.y < 0.5) F.box(P, 0, 0, d / 2 - 0.05, w - 0.06, 0.1, 0.04, rgba(C.dark));
      const y0 = m.y < 0.5 ? 0.12 : 0.02;
      F.strip(A, cells, -w / 2 + 0.03, w / 2 - 0.03, y0, h - 0.04, d / 2 - 0.08, true, Math.min(1.2, h - y0));
      break;
    }
    case "gondola": {
      const cells = SHELF_CELLS[m.variant] ?? [CELL.latas];
      const metal = rgba(m.variant === 7 ? C.white : [0.55, 0.57, 0.6]);
      F.box(P, 0, 0, 0, w, 0.12, d - 0.1, rgba(C.dark));
      F.box(P, 0, 0, 0, w, h, 0.06, metal);
      F.box(P, 0, h - 0.04, 0, w, 0.04, d, metal);
      for (const sx of [-1, 1]) F.box(P, sx * (w / 2 - 0.015), 0, 0, 0.03, h, d, metal);
      const seg = Math.min(1.1, h - 0.16);
      F.strip(A, cells, -w / 2 + 0.03, w / 2 - 0.03, 0.12, h - 0.05, d / 2 - 0.06, true, seg);
      F.strip(A, [...cells].reverse(), -w / 2 + 0.03, w / 2 - 0.03, 0.12, h - 0.05, -d / 2 + 0.06, false, seg);
      break;
    }
    case "fridge": {
      if (p.kind === "imovel") {
        // geladeira de casa: duas portas (congelador em cima), puxadores e pezinhos
        const col = m.variant === 2 ? rgba(C.steel) : rgba(C.white);
        F.box(P, 0, 0.04, 0, w, h - 0.04, d, col);
        F.box(P, 0, 0, 0, w - 0.06, 0.04, d - 0.06, rgba(C.dark));
        const split = h * 0.68;
        F.box(P, 0, split, d / 2 + 0.002, w - 0.02, 0.012, 0.01, rgba(C.dark));
        F.box(P, w / 2 - 0.1, split - 0.62, d / 2 + 0.02, 0.025, 0.5, 0.03, rgba(C.chrome));
        F.box(P, w / 2 - 0.1, split + 0.08, d / 2 + 0.02, 0.025, 0.28, 0.03, rgba(C.chrome));
        break;
      }
      const body = m.variant === 1 ? rgba([0.7, 0.1, 0.1]) : rgba(C.white);
      F.box(P, 0, 0, 0, w, h, d, body);
      F.strip(A, [m.variant === 1 ? CELL.cervejas : CELL.refrigerantes], -w / 2 + 0.06, w / 2 - 0.06, 0.16, h - 0.3, d / 2 + 0.004, true, 0.7, 1.08);
      const n = Math.max(1, Math.round((w - 0.12) / 0.7));
      for (let i = 0; i <= n; i++) F.box(P, -w / 2 + 0.06 + ((w - 0.12) * i) / n, 0.14, d / 2 + 0.005, 0.03, h - 0.42, 0.02, rgba(C.dark));
      F.box(P, 0, 0.12, d / 2 + 0.004, w - 0.1, 0.04, 0.02, rgba(C.dark));
      F.box(P, 0, h - 0.3, d / 2 + 0.004, w - 0.1, 0.04, 0.02, rgba(C.dark));
      // cabeçalho iluminado
      P.lit = false;
      F.box(P, 0, h - 0.24, d / 2 + 0.003, w - 0.06, 0.18, 0.02, m.variant === 1 ? rgba([1.2, 0.35, 0.2]) : rgba([0.3, 0.65, 1.15]));
      P.lit = true;
      break;
    }
    case "table": {
      F.box(Wd, 0, h - 0.04, 0, w, 0.04, d, rgba([0.85, 0.72, 0.6]));
      F.box(P, 0, 0, 0, 0.07, h - 0.04, 0.07, rgba(C.dark));
      F.box(P, 0, 0, 0, 0.5, 0.03, 0.5, rgba(C.dark));
      break;
    }
    case "chair": {
      const seat = p.kind === "bar" ? rgba([0.75, 0.15, 0.12]) : p.kind === "padaria" ? rgba([0.7, 0.55, 0.4]) : rgba(C.steel);
      F.box(P, 0, 0.43, 0, w, 0.04, d, seat);
      F.box(P, 0, 0.47, -d / 2 + 0.02, w, 0.42, 0.03, seat);
      for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) F.box(P, sx * (w / 2 - 0.03), 0, sz * (d / 2 - 0.03), 0.03, 0.43, 0.03, rgba(C.dark));
      break;
    }
    case "stool": {
      F.prism(P, 0, 0, 0, 0.19, 0.03, 10, rgba(C.chrome));
      F.prism(P, 0, 0.03, 0, 0.025, h - 0.08, 6, rgba(C.chrome), false);
      F.prism(P, 0, 0.22, 0, 0.14, 0.015, 10, rgba(C.chrome), true);
      F.prism(P, 0, h - 0.05, 0, 0.18, 0.05, 12, p.kind === "bar" ? rgba([0.55, 0.12, 0.1]) : accent);
      break;
    }
    case "rack": {
      const chrome = rgba(C.chrome);
      for (const sx of [-1, 1]) {
        F.beam(P, [sx * (w / 2), 0, 0], [sx * (w / 2), h, 0], 0.03, chrome);
        F.box(P, sx * (w / 2), 0, 0, 0.05, 0.03, d, chrome);
      }
      F.beam(P, [-w / 2, h, 0], [w / 2, h, 0], 0.025, chrome);
      const palettes = [
        [[0.9, 0.9, 0.88], [0.2, 0.3, 0.55], [0.85, 0.75, 0.2]],
        [[0.75, 0.12, 0.15], [0.12, 0.12, 0.14], [0.92, 0.92, 0.9]],
        [[0.2, 0.5, 0.3], [0.9, 0.55, 0.2], [0.35, 0.35, 0.4]],
        [[0.95, 0.6, 0.7], [0.5, 0.75, 0.9], [0.95, 0.9, 0.7]],
      ] as const;
      const pal = palettes[m.variant % palettes.length]!;
      const n = Math.floor((w - 0.16) / 0.075);
      for (let i = 0; i < n; i++) {
        const x = -w / 2 + 0.1 + i * 0.075;
        const c = pal[(i + k) % pal.length]!;
        const len = 0.62 + ((i * 7 + k * 3) % 5) * 0.05;
        F.box(P, x, h - 0.05 - len, 0, 0.045, len, 0.42, rgba(c));
      }
      break;
    }
    case "fitting": {
      const wall = rgba(p.wall, 0.85);
      F.box(P, 0, 0, -d / 2 + 0.02, w, h, 0.04, wall);
      for (const sx of [-1, 1]) F.box(P, sx * (w / 2 - 0.02), 0, 0, 0.04, h, d, wall);
      F.beam(P, [-w / 2, h - 0.08, d / 2 - 0.03], [w / 2, h - 0.08, d / 2 - 0.03], 0.02, rgba(C.chrome));
      F.box(P, -w * 0.12, 0.12, d / 2 - 0.03, w * 0.72, h - 0.24, 0.025, rgba(C.curtain));
      A.lit = false;
      F.panel(A, atlasUV(CELL.espelho), -0.25, 0.25, 0.35, 1.85, -d / 2 + 0.045, true, [0.92, 0.94, 0.96, 1]);
      A.lit = true;
      break;
    }
    case "mirror": {
      F.box(P, 0, 0, 0, w + 0.06, h + 0.06, 0.03, rgba(C.dark));
      A.lit = false;
      F.panel(A, atlasUV(CELL.espelho), -w / 2, w / 2, 0.03, h + 0.03, 0.016, true, [0.92, 0.94, 0.96, 1]);
      A.lit = true;
      break;
    }
    case "bankCounter": {
      F.box(P, 0, 0, -0.02, w, h - 0.05, d - 0.04, rgba(C.offWhite));
      F.box(P, 0, 0.1, d / 2 - 0.03, w - 0.02, h - 0.2, 0.02, darker(p.accent, 1));
      const n = w >= 10.6 ? 3 : 2;
      for (let i = 0; i < n; i++) {
        const cx = -w / 2 + (w * (i + 0.5)) / n;
        F.panel(A, atlasUV(CELL.logoBanco), cx - 0.25, cx + 0.25, 0.35, 0.85, d / 2 - 0.018);
      }
      F.box(P, 0, h - 0.05, 0.02, w + 0.02, 0.05, d + 0.06, rgba(C.granite));
      // vidro com divisórias por guichê e monitores do lado de dentro
      F.box(G, 0, h, 0, w - 0.02, 0.75, 0.02, WHITE, { top: true });
      for (let i = 0; i <= n; i++) F.box(P, -w / 2 + (w * i) / n, h, 0, 0.05, 0.8, 0.06, rgba(C.steel));
      F.box(P, 0, h + 0.75, 0, w, 0.04, 0.08, rgba(C.steel));
      for (let i = 0; i < n; i++) {
        const cx = -w / 2 + (w * (i + 0.5)) / n;
        F.box(P, cx + 0.3, h, -d / 2 + 0.15, 0.42, 0.3, 0.04, rgba(C.black));
      }
      break;
    }
    case "atm": {
      F.box(P, 0, 0, 0, w, h, d, darker(p.accent, 1.1));
      F.box(P, 0, 0.9, d / 2 + 0.06, w - 0.16, 0.06, 0.14, rgba(C.steelDark));
      F.strip(A, [CELL.caixaEletronico], -w / 2 + 0.12, w / 2 - 0.12, 1.08, 1.48, d / 2 + 0.003, true, 0.5, 1.05);
      P.lit = false;
      F.box(P, 0, h - 0.18, d / 2 + 0.002, w - 0.04, 0.12, 0.02, rgba([0.45, 0.8, 1.25]));
      P.lit = true;
      break;
    }
    case "queue": {
      const chrome = rgba(C.chrome);
      const posts: Array<[number, number]> = [];
      for (const sx of [-1, 1]) for (const sz of [-1, 0, 1]) posts.push([sx * (w / 2), sz * (d / 2)]);
      for (const [x, z] of posts) {
        F.prism(P, x, 0, z, 0.16, 0.025, 10, chrome);
        F.prism(P, x, 0.025, z, 0.03, h - 0.025, 8, chrome);
      }
      for (const sx of [-1, 1]) F.box(P, sx * (w / 2), h - 0.12, 0, 0.012, 0.05, d, darker(p.accent, 1.3));
      F.box(P, 0, h - 0.12, -d / 2, w, 0.05, 0.012, darker(p.accent, 1.3));
      break;
    }
    case "bench": {
      const leg = rgba(C.dark);
      for (const sx of [-1, 1]) F.box(P, sx * (w / 2 - 0.1), 0, 0, 0.05, h * 0.52, d - 0.1, leg);
      F.box(Wd, 0, h * 0.52, 0.02, w, 0.05, d - 0.08, rgba([0.8, 0.62, 0.48]));
      if (h > 0.6) F.box(Wd, 0, h * 0.58, -d / 2 + 0.04, w, h * 0.42, 0.04, rgba([0.8, 0.62, 0.48]));
      break;
    }
    case "vault": {
      F.box(P, 0, -0.1, 0, w + 0.2, h + 0.2, 0.08, rgba(C.steelDark));
      F.panel(A, atlasUV(CELL.cofre), -w / 2, w / 2, 0, h, 0.045);
      break;
    }
    case "plant": {
      const r = Math.min(w, d) * 0.42;
      F.prism(P, 0, 0, 0, r, 0.38, 10, rgba(C.terracotta), false, r * 1.15);
      F.prism(P, 0, 0.34, 0, r * 1.05, 0.02, 10, rgba(C.soil));
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2 + k;
        const rr = i === 0 ? 0 : r * 0.55;
        F.prism(P, Math.cos(a) * rr, 0.35, Math.sin(a) * rr, 0.13, h - 0.35 - (i % 3) * 0.12, 5, rgba(i % 2 ? C.leaf : C.leaf2), false, 0.01);
      }
      break;
    }
    case "board": {
      const b = BOARD[m.variant % BOARD.length]!;
      F.box(P, 0, -0.03, -0.01, w + 0.06, h + 0.06, 0.03, rgba(C.dark));
      F.box(P, 0, 0, 0.0, w, h, 0.012, rgba(b.bg));
      const s = Math.min(w, h);
      if (b.glow) A.lit = false;
      F.panel(A, atlasUV(b.cell), -s / 2, s / 2, (h - s) / 2, (h + s) / 2, 0.0135, true, b.glow ? [1.05, 1.05, 1.05, 1] : WHITE);
      A.lit = true;
      break;
    }
    case "tv": {
      F.box(P, 0, 0, -0.01, w, h, 0.06, rgba(C.black));
      F.box(P, 0, h / 2 - 0.1, -0.06, 0.1, 0.2, 0.08, rgba(C.dark));
      F.strip(A, [CELL.tv], -w / 2 + 0.03, w / 2 - 0.03, 0.03, h - 0.03, 0.021, true, w, 1.0);
      break;
    }
    case "bottles": {
      F.box(Wd, 0, 0, -d / 2 + 0.02, w, h, 0.03, rgba([0.55, 0.42, 0.32]));
      F.box(Wd, 0, -0.03, 0, w, 0.03, d, rgba([0.55, 0.42, 0.32]));
      F.box(Wd, 0, h - 0.03, 0, w, 0.03, d, rgba([0.55, 0.42, 0.32]));
      F.strip(A, [CELL.destilados], -w / 2 + 0.02, w / 2 - 0.02, 0.0, h - 0.04, 0.0, true, h);
      break;
    }
    case "toolboard": {
      F.box(P, 0, -0.03, -0.01, w + 0.06, h + 0.06, 0.02, rgba(C.dark));
      F.strip(A, [CELL.ferramentas], -w / 2, w / 2, 0, h, 0.002, true, h);
      break;
    }
    case "tires": {
      const n = Math.max(1, Math.round(h / 0.22));
      for (let i = 0; i < n; i++) {
        F.prism(P, 0, i * 0.22, 0, Math.min(w, d) / 2 - 0.02, 0.21, 12, rgba(C.rubber));
        F.prism(P, 0, i * 0.22 + 0.211, 0, 0.17, 0.002, 10, rgba(C.steelDark));
      }
      break;
    }
    case "workbench": {
      const leg = rgba(C.steelDark);
      for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) F.box(P, sx * (w / 2 - 0.05), 0, sz * (d / 2 - 0.05), 0.05, h - 0.06, 0.05, leg);
      F.box(P, 0, 0.18, 0, w - 0.06, 0.03, d - 0.06, rgba(C.steel));
      F.box(Wd, 0, h - 0.06, 0, w, 0.06, d, rgba([0.75, 0.6, 0.45]));
      F.box(P, w / 2 - 0.2, h, 0.1, 0.18, 0.12, 0.14, rgba([0.15, 0.3, 0.6]));
      F.box(P, -w / 4, h, -0.05, 0.4, 0.18, 0.28, rgba([0.75, 0.12, 0.1]));
      break;
    }
    case "lift": {
      const col = rgba([0.12, 0.3, 0.62]);
      F.box(P, 0, 0, 0, 0.7, 0.03, 0.75, rgba(C.steelDark));
      F.box(P, 0, 0, 0, w, h, d, col);
      const toCar = p.carSpot ? Math.sign(p.carSpot.u - m.u) * (Math.cos(m.yaw) >= 0 ? 1 : -1) || 1 : 1;
      F.box(P, toCar * 0.62, 0.42, 0.15, 0.9, 0.07, 0.12, rgba(C.steel));
      F.box(P, toCar * 0.62, 0.42, -0.15, 0.9, 0.07, 0.12, rgba(C.steel));
      F.box(P, 0, h - 0.3, 0, w + 0.04, 0.12, d + 0.04, rgba(C.yellow));
      break;
    }
    case "drum": {
      const r = Math.min(w, d) / 2 - 0.01;
      const cols = [[0.1, 0.3, 0.6], [0.7, 0.12, 0.1], [0.85, 0.62, 0.1]] as const;
      const c = rgba(cols[k % 3]!);
      F.prism(P, 0, 0, 0, r, h, 12, c);
      for (const t of [0.3, 0.65]) F.prism(P, 0, h * t, 0, r + 0.012, 0.03, 12, darker(cols[k % 3]!, 0.7), false);
      break;
    }
    case "register": {
      F.box(P, 0, 0, 0, w, 0.1, d, rgba(C.dark));
      F.box(P, 0, 0.1, -d / 2 + 0.04, w * 0.8, 0.2, 0.03, rgba(C.black));
      F.strip(A, [CELL.telaCaixa], -w * 0.36, w * 0.36, 0.12, 0.28, -d / 2 + 0.024, false, 1, 1.0);
      break;
    }
    case "griddle": {
      F.box(P, 0, 0, 0, w, h, d, rgba(C.steel));
      F.box(P, 0, h, 0, w - 0.06, 0.008, d - 0.06, rgba([0.08, 0.08, 0.08]));
      break;
    }
    case "coffee": {
      F.box(P, 0, 0, 0, w, h, d, rgba(C.chrome));
      F.box(P, 0, 0.12, d / 2 + 0.001, w - 0.08, h * 0.35, 0.01, rgba(C.black));
      F.box(P, 0, h - 0.04, 0, w, 0.04, d, rgba(C.dark));
      break;
    }
    case "gunCase": {
      if (p.kind === "imovel") {
        // armário de aço com duas portas, frestas de ventilação, puxador com cadeado
        const steel = rgba(m.variant === 2 ? [0.2, 0.22, 0.24] : [0.3, 0.36, 0.32]);
        F.box(P, 0, 0, 0, w, h, d, steel);
        F.box(P, 0, 0.06, d / 2 + 0.002, 0.012, h - 0.12, 0.01, rgba(C.black));
        for (const sx of [-1, 1]) for (let k = 0; k < 4; k++) F.box(P, sx * w * 0.25, h - 0.2 - k * 0.05, d / 2 + 0.002, w * 0.3, 0.012, 0.01, rgba(C.black));
        F.box(P, 0.05, h * 0.5, d / 2 + 0.012, 0.03, 0.22, 0.02, rgba(C.chrome));
        F.box(P, -0.05, h * 0.5, d / 2 + 0.012, 0.03, 0.22, 0.02, rgba(C.chrome));
        F.box(P, 0, h * 0.5 - 0.06, d / 2 + 0.03, 0.06, 0.07, 0.03, rgba([0.78, 0.62, 0.2]));
        // caixa de munição em cima
        F.box(P, -w * 0.18, h, 0, 0.3, 0.16, 0.18, rgba([0.33, 0.38, 0.22]));
        break;
      }
      const baseH = h - 0.32;
      F.box(Wd, 0, 0, -0.02, w, baseH, d - 0.04, rgba([0.4, 0.3, 0.24]));
      F.box(P, 0, 0.1, d / 2 - 0.03, w - 0.02, baseH - 0.2, 0.02, darker(p.accent, 0.9));
      F.lid(A, atlasUV(CELL.municao), -w / 2 + 0.05, w / 2 - 0.05, -d / 2 + 0.05, d / 2 - 0.05, baseH + 0.004);
      F.box(G, 0, baseH, 0, w - 0.02, 0.3, d - 0.02, WHITE, { top: true });
      F.box(P, 0, h - 0.02, 0, w, 0.02, d, rgba(C.alu));
      break;
    }
    // ---- imóvel (v0.20.0) ----
    case "bed": {
      const cover: RGB = m.variant === 0 ? [0.32, 0.42, 0.62] : m.variant === 1 ? [0.36, 0.52, 0.4] : [0.52, 0.16, 0.2];
      const wood = m.variant === 2 ? rgba([0.32, 0.22, 0.16]) : rgba([0.62, 0.48, 0.36]);
      F.box(Wd, 0, 0, 0, w, 0.28, d, wood);
      F.box(P, 0, 0.28, 0.01, w - 0.06, 0.18, d - 0.08, rgba(C.offWhite));
      // coberta do meio até os pés (+z), dobrada na ponta
      F.box(P, 0, 0.44, 0.18, w - 0.02, 0.05, d * 0.66, rgba(cover));
      F.box(P, 0, 0.3, d / 2 - 0.03, w - 0.02, 0.16, 0.03, rgba(cover, 0.85));
      // travesseiros e cabeceira (−z, na parede)
      const nP = w > 1.2 ? 2 : 1;
      for (let i = 0; i < nP; i++) F.box(P, nP === 1 ? 0 : (i - 0.5) * (w / 2), 0.45, -d / 2 + 0.3, w / nP - 0.14, 0.1, 0.34, rgba(C.white));
      F.box(Wd, 0, 0, -d / 2 + 0.03, w + 0.04, 1.0, 0.06, wood);
      break;
    }
    case "sofa": {
      const fab: RGB = m.variant === 0 ? [0.42, 0.38, 0.34] : m.variant === 1 ? [0.2, 0.32, 0.42] : [0.72, 0.66, 0.58];
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) F.box(P, sx * (w / 2 - 0.08), 0, sz * (d / 2 - 0.08), 0.05, 0.1, 0.05, rgba(C.dark));
      F.box(P, 0, 0.1, 0, w, 0.3, d, rgba(fab, 0.9));
      // almofadas do assento, encosto (−z) e braços
      for (const sx of [-1, 1]) F.box(P, sx * (w / 4 - 0.05), 0.4, 0.06, w / 2 - 0.26, 0.11, d - 0.3, rgba(fab));
      F.box(P, 0, 0.1, -d / 2 + 0.12, w, 0.72, 0.24, rgba(fab, 0.95));
      for (const sx of [-1, 1]) F.box(P, sx * (w / 2 - 0.1), 0.1, 0.02, 0.2, 0.5, d - 0.04, rgba(fab, 0.92));
      break;
    }
    case "wardrobe": {
      const body = m.variant === 2 ? rgba([0.9, 0.88, 0.84]) : rgba([0.55, 0.42, 0.3]);
      F.box(Wd, 0, 0, 0, w, h, d, body);
      // duas portas com o vão no meio, puxadores e rodapé
      F.box(P, 0, 0.08, d / 2 + 0.002, 0.012, h - 0.16, 0.01, rgba(C.dark));
      for (const sx of [-1, 1]) F.box(P, sx * 0.07, h * 0.45, d / 2 + 0.012, 0.025, 0.28, 0.02, rgba(C.chrome));
      F.box(P, 0, 0, d / 2 - 0.02, w - 0.02, 0.08, 0.02, rgba(C.dark));
      break;
    }
    case "stove": {
      // balcão de cozinha: pia (−x) e fogão de quatro bocas (+x), tampo de granito
      F.box(P, 0, 0, -0.01, w, h - 0.04, d - 0.02, rgba(C.white));
      F.box(P, 0, 0.06, d / 2 - 0.01, w - 0.02, 0.06, 0.02, rgba(C.dark));
      F.box(P, 0, h - 0.04, 0, w + 0.02, 0.04, d + 0.02, rgba(m.variant === 2 ? C.graniteLight : C.granite));
      F.box(P, -w / 4, h - 0.035, 0.02, w * 0.36, 0.04, d * 0.6, rgba(C.chrome));
      F.prism(P, -w / 4, h, -d / 2 + 0.1, 0.02, 0.28, 6, rgba(C.chrome));
      F.box(P, w / 4, h, 0.0, w * 0.4, 0.015, d * 0.75, rgba(C.black));
      for (const [bx, bz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) F.prism(P, w / 4 + bx * w * 0.09, h + 0.015, bz * d * 0.17, 0.07, 0.012, 10, rgba(C.steelDark));
      // porta do forno embaixo do fogão
      F.box(P, w / 4, 0.18, d / 2 + 0.002, w * 0.38, h * 0.55, 0.012, rgba(C.dark));
      break;
    }
    case "curtain": {
      // tecido com pregas: faixas alternando para frente e para trás
      const col: RGB = m.variant === 0 ? [0.78, 0.7, 0.46] : m.variant === 1 ? [0.84, 0.84, 0.8] : [0.62, 0.6, 0.58];
      const n = Math.max(2, Math.round(w / 0.22));
      const sw = w / n;
      for (let i = 0; i < n; i++) F.box(P, -w / 2 + sw * (i + 0.5), 0.02, i % 2 ? 0.02 : -0.02, sw + 0.01, h - 0.02, 0.025, rgba(col, i % 2 ? 0.9 : 1));
      F.prism(P, 0, h - 0.02, 0, 0.015, 0.03, 4, rgba(C.dark));
      F.box(P, 0, h - 0.01, 0, w, 0.03, 0.03, rgba(C.dark));
      break;
    }
    case "rug": {
      const col: RGB = m.variant === 0 ? [0.55, 0.22, 0.18] : m.variant === 1 ? [0.28, 0.36, 0.5] : [0.82, 0.78, 0.7];
      F.box(P, 0, 0.002, 0, w, 0.012, d, rgba(col, 0.7));
      F.box(P, 0, 0.006, 0, w - 0.16, 0.012, d - 0.16, rgba(col));
      break;
    }
    case "targets": {
      F.box(P, 0, -0.1, -0.01, w, h + 0.2, 0.03, rgba([0.22, 0.18, 0.15]));
      const s = Math.min(h - 0.1, (w - 0.4) / 3.2);
      for (let i = -1; i <= 1; i++) F.panel(A, atlasUV(CELL.alvo), i * (s + 0.25) - s / 2, i * (s + 0.25) + s / 2, (h - s) / 2, (h + s) / 2, 0.006);
      break;
    }
  }
}

/** Quadros e pôsteres nas paredes livres. */
function decor(p: PlaceSpec, g: FurnitureGeos): void {
  const picks: Partial<Record<PlaceKind, number[]>> = {
    lanchonete: [CELL.fotoPraia],
    padaria: [CELL.poster],
    bar: [CELL.poster, CELL.fotoPraia],
    banco: [CELL.fotoPraia],
    roupas: [CELL.poster],
    oficina: [CELL.poster],
    garagem: [CELL.fotoPraia],
    mercado: [CELL.fotoPraia],
    imovel: [CELL.fotoPraia, CELL.poster],
  };
  const cells = picks[p.kind];
  if (!cells) return;
  const r = p.room;
  const y0 = 1.55;
  const s = 0.7;
  let n = 0;
  // procura um trecho livre nas paredes laterais, de trás para a frente
  for (const side of [1, -1] as const) {
    for (let v = r.v1 - 1.2; v > r.v0 + 1.2 && n < cells.length; v -= 0.6) {
      const u = side < 0 ? r.u0 + 0.02 : r.u1 - 0.02;
      const busy = p.modules.some((m) => {
        const c = Math.abs(Math.cos(m.yaw));
        const sn = Math.abs(Math.sin(m.yaw));
        const hu = (m.w * c + m.d * sn) / 2;
        const hv = (m.w * sn + m.d * c) / 2;
        const nearWall = side < 0 ? m.u - hu < r.u0 + 0.9 : m.u + hu > r.u1 - 0.9;
        return nearWall && Math.abs(m.v - v) < hv + s / 2 + 0.2 && m.y + m.h > y0 - 0.2;
      });
      if (busy) continue;
      const m: Module = { type: "board", u, v, y: y0, w: s, d: 0.03, h: s, yaw: side < 0 ? Math.PI / 2 : -Math.PI / 2, solid: false, variant: 0 };
      const F = new Frame(m);
      F.box(g.paint, 0, -0.03, -0.005, s + 0.06, s + 0.06, 0.025, rgba(C.dark));
      F.panel(g.atlas, atlasUV(cells[n]!), -s / 2, s / 2, 0, s, 0.009);
      n++;
      v -= s + 0.4;
    }
  }
}
