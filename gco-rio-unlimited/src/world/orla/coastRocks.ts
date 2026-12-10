import { PRAIA, SHORE_SHIFT } from "./praia";

/**
 * Pedras das pontas da praia (dados puros). Cada uma é uma esfera achatada
 * (diâmetro 1 escalado por sx, sy, sz) deformada por `rockNoise`: o desenho
 * (`nature.ts`) e a colisão dos barcos usam a mesma conta, então o barco bate
 * onde a pedra aparece.
 *
 * Até a v0.24.0 as pedras não tinham colisão nenhuma: o jogador e os barcos
 * passavam por dentro delas.
 */
export interface CoastRock {
  name: string;
  x: number;
  y: number;
  z: number;
  sx: number;
  sy: number;
  sz: number;
}

// nas pontas da areia (|x| = PRAIA.half): até a v0.23.0 a conta partia da
// orla antiga (ORLA_HALF_LENGTH + 96 + PRAIA.half − 420 …), dá no mesmo
const H = PRAIA.half;

export const COAST_ROCKS: readonly CoastRock[] = [
  { name: "pedra-ponta", x: H - 24, y: -12, z: -62 + SHORE_SHIFT, sx: 120, sy: 46, sz: 120 },
  { name: "pedra-ponta-2", x: H - 60, y: -6, z: -102 + SHORE_SHIFT, sx: 42, sy: 26, sz: 50 },
  { name: "morro-ponta-pedra", x: -H + 30, y: -10, z: -70 + SHORE_SHIFT, sx: 96, sy: 40, sz: 90 },
];

/** Semente da deformação de cada pedra (a mesma de sempre: depende do centro). */
export const rockSeed = (r: CoastRock): number => r.x * 0.13 + r.z * 0.07;

/**
 * Deformação da esfera unitária (raio 0,5) no ponto (x, y, z): o vértice vai
 * para (x·(1+n), y·(1+0,6·n), z·(1+n)). Rocha irregular em vez de bolha lisa.
 */
export function rockNoise(x: number, y: number, z: number, seed: number): number {
  return (
    0.16 * Math.sin(x * 9 + seed) * Math.cos(z * 7 - seed) +
    0.08 * Math.sin(y * 17 + x * 11 + seed * 2) +
    0.05 * Math.cos(z * 23 - y * 13) +
    (y > 0.15 ? 0.06 * Math.sin(x * 31 + z * 29) : 0)
  );
}

const BINS = 180;
/** Nível em que o barco encosta na pedra (a água parada fica em −0,42 m). */
const WATERLINE = -0.4;
const outlines = new Map<CoastRock, Float64Array>();

/**
 * Contorno da pedra na linha d'água: para cada direção (em coordenadas
 * normalizadas, x/sx e z/sz), o raio até onde a pedra deformada corta o nível
 * da água. Varre a latitude de baixo para cima e fica com o maior raio que
 * ainda está acima da água.
 */
function outline(r: CoastRock): Float64Array {
  let o = outlines.get(r);
  if (o) return o;
  o = new Float64Array(BINS);
  const seed = rockSeed(r);
  for (let b = 0; b < BINS; b++) {
    const phi = (b / BINS) * Math.PI * 2;
    const cp = Math.cos(phi);
    const sp = Math.sin(phi);
    let best = 0;
    for (let i = 0; i <= 240; i++) {
      const lat = -Math.PI / 2 + (i / 240) * Math.PI;
      const y = 0.5 * Math.sin(lat);
      const c = 0.5 * Math.cos(lat);
      const x = c * cp;
      const z = c * sp;
      const n = rockNoise(x, y, z, seed);
      const wy = y * (1 + 0.6 * n) * r.sy + r.y;
      if (wy >= WATERLINE) best = Math.max(best, c * (1 + n));
    }
    o[b] = best;
  }
  outlines.set(r, o);
  return o;
}

/** (x, z) está dentro do contorno da pedra `r` na linha d'água (`pad` em metros: folga para fora)? */
export function inRock(r: CoastRock, x: number, z: number, pad = 0): boolean {
  const u = (x - r.x) / r.sx;
  const w = (z - r.z) / r.sz;
  if (Math.abs(u) > 0.75 || Math.abs(w) > 0.75) return false;
  const o = outline(r);
  let a = Math.atan2(w, u) / (Math.PI * 2);
  if (a < 0) a += 1;
  const f = a * BINS;
  const i0 = Math.floor(f) % BINS;
  const i1 = (i0 + 1) % BINS;
  const t = f - Math.floor(f);
  const rho = o[i0]! * (1 - t) + o[i1]! * t;
  // folga em metros convertida para a escala da direção (no centro, a menor)
  const d = Math.hypot(u, w);
  const scale = d > 1e-9 ? Math.hypot(u * r.sx, w * r.sz) / d : Math.min(r.sx, r.sz);
  return d < rho + pad / scale;
}

/** A pedra em (x, z) na linha d'água, se houver (`pad` em metros: folga para fora). */
export function coastRockAt(x: number, z: number, pad = 0): CoastRock | null {
  for (const r of COAST_ROCKS) if (inRock(r, x, z, pad)) return r;
  return null;
}
