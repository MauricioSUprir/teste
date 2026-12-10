import { FLOOR_Y, type PlaceSpec, toWorld, worldYaw } from "./places";

/**
 * Medidas da fachada de cada estabelecimento e as caixas de colisão (funções
 * puras, sem motor gráfico). A geometria (interiorGeo) e a colisão usam as
 * mesmas medidas, então o que se vê é o que bloqueia.
 */

export interface FrontSpec {
  /** Altura do topo do vidro (acima fica a faixa do letreiro). */
  topGlass: number;
  /** Altura do rodapé de granito sob o vidro (0 nas portas de carro). */
  sill: number;
  /** Bordas da porta (u). */
  dl: number;
  dr: number;
  /** Altura da faixa do letreiro (topGlass até o fim do térreo). */
  band: number;
  /** Montantes verticais (u) nos vãos de vidro. */
  mullions: number[];
  /** Fundo da sala (u da parede do fundo + espessura). */
  back: number;
}

export const FRONT_DEPTH = 0.16;
export const BACK_WALL = 0.1;

export function frontSpec(p: PlaceSpec): FrontSpec {
  const r = p.room;
  const dl = p.door.u - p.door.w / 2;
  const dr = p.door.u + p.door.w / 2;
  const topGlass = p.vehicle ? p.door.h + 0.25 : Math.min(r.h - 0.3, p.door.h + 0.55);
  const mullions: number[] = [];
  if (!p.vehicle) {
    for (const [a, b] of [[r.u0, dl], [dr, r.u1]] as const) {
      const n = Math.max(1, Math.round((b - a) / 1.9));
      for (let i = 1; i < n; i++) mullions.push(a + ((b - a) * i) / n);
    }
  }
  return { topGlass, sill: p.vehicle ? 0 : 0.32, dl, dr, band: p.groundHeight - topGlass, mullions, back: r.v1 + BACK_WALL };
}

export interface ColliderBox {
  center: [number, number, number];
  size: [number, number, number];
  yaw: number;
}

/** Caixa alinhada à sala (u0..u1, y0..y1, v0..v1) em coordenadas do mundo. */
export function localBox(p: PlaceSpec, u0: number, u1: number, y0: number, y1: number, v0: number, v1: number): ColliderBox {
  const [ax, az] = toWorld(p, u0, v0);
  const [bx, bz] = toWorld(p, u1, v1);
  return {
    center: [(ax + bx) / 2, (y0 + y1) / 2, (az + bz) / 2],
    size: [Math.abs(bx - ax), y1 - y0, Math.abs(bz - az)],
    yaw: 0,
  };
}

/**
 * Colisão do estabelecimento: piso, paredes, vitrine (menos a porta) e as
 * peças sólidas. O teto e o resto do prédio ficam com `groundPieces`.
 */
export function placeColliders(p: PlaceSpec): ColliderBox[] {
  const r = p.room;
  const f = frontSpec(p);
  const out: ColliderBox[] = [];
  const add = (b: ColliderBox) => {
    if (b.size[0] > 0.01 && b.size[1] > 0.01 && b.size[2] > 0.01) out.push(b);
  };
  // piso (a calçada termina na fachada; dentro o chão fica 1 cm acima)
  add(localBox(p, 0, p.width, FLOOR_Y - 0.5, FLOOR_Y, 0, f.back));
  // paredes laterais e do fundo
  add(localBox(p, 0, r.u0, 0, r.h, 0, f.back));
  add(localBox(p, r.u1, p.width, 0, r.h, 0, f.back));
  add(localBox(p, r.u0, r.u1, 0, r.h, r.v1, f.back));
  // vitrine: dos dois lados da porta e acima dela
  add(localBox(p, r.u0, f.dl, 0, r.h, 0, FRONT_DEPTH));
  add(localBox(p, f.dr, r.u1, 0, r.h, 0, FRONT_DEPTH));
  add(localBox(p, f.dl, f.dr, p.door.h, r.h, 0, FRONT_DEPTH));
  // peças sólidas (balcões, gôndolas, geladeiras...)
  for (const m of p.modules) {
    if (!m.solid) continue;
    const [x, z] = toWorld(p, m.u, m.v);
    const y0 = FLOOR_Y + m.y;
    add({ center: [x, y0 + m.h / 2, z], size: [m.w, m.h, m.d], yaw: worldYaw(p, m.yaw) });
  }
  return out;
}

/**
 * O térreo do prédio sem a sala: os trechos dos lados, o pedaço atrás da sala
 * e o bloco de cima (do teto da sala para o alto). Retângulos no mundo.
 */
export interface GroundPiece {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  y0: number;
  y1: number;
  /** Aparece (caixa com a textura de lojas fechadas) ou só bloqueia. */
  visible: boolean;
}

export function groundPieces(p: PlaceSpec, topY: number): GroundPiece[] {
  const b = p.building;
  const f = frontSpec(p);
  const gH = p.groundHeight;
  const pieces: GroundPiece[] = [];
  if (p.x0 - b.x0 > 0.01) pieces.push({ x0: b.x0, x1: p.x0, z0: b.z0, z1: b.z1, y0: 0, y1: gH, visible: true });
  if (b.x1 - p.x1 > 0.01) pieces.push({ x0: p.x1, x1: b.x1, z0: b.z0, z1: b.z1, y0: 0, y1: gH, visible: true });
  // atrás da sala (a sala começa na fachada e vai até f.back)
  if (p.depth - f.back > 0.01) {
    const z0 = p.facing === -1 ? p.facadeZ + f.back : b.z0;
    const z1 = p.facing === -1 ? b.z1 : p.facadeZ - f.back;
    pieces.push({ x0: p.x0, x1: p.x1, z0, z1, y0: 0, y1: gH, visible: true });
  }
  // do teto da sala até o topo do prédio: só colisão (o corpo do prédio já aparece)
  pieces.push({ x0: b.x0, x1: b.x1, z0: b.z0, z1: b.z1, y0: p.room.h, y1: topY, visible: false });
  return pieces;
}
