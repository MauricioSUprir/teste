import { createRng, smoothstep } from "../../core/math";
import type { FavelaLayout } from "../favela/layout";
import type { Region } from "../regiao/regiao";
import { AIRFIELD_CLEAR, MAP_LIMITS, airfieldDistance, airfieldDriveDistance } from "../regiao/plano";
import { createNoise2, fbm } from "../regiao/ruido";
import { ORLA_HALF_LENGTH, type OrlaLayout } from "./layout";

/** Uma árvore da mata dos morros. */
export interface ForestSpot {
  x: number;
  y: number;
  z: number;
  /** Escala (1 = árvore de uns 12 m). */
  s: number;
  /** Escala vertical extra (árvores mais altas ou mais baixas). */
  sy: number;
  rot: number;
  color: [number, number, number];
  /** Tronco com colisão (dentro da área jogável). */
  solid: boolean;
}

/**
 * Quanto de mata há em (x, z): 0 é clareira ou pasto aberto, 1 é mata
 * fechada. Manchas grandes (centenas de metros) que deixam o morro com
 * matas densas, bordas e campos limpos, em vez de árvores espalhadas por
 * igual. Função pura.
 */
export function forestCover(noise: (x: number, z: number) => number, x: number, z: number): number {
  const n = fbm(noise, x / 380, z / 380, 3);
  return smoothstep(-0.14, 0.2, n);
}

/** Distância a mais da mata em volta do aeródromo (borda irregular, m). */
function airfieldEdge(noise: (x: number, z: number) => number, x: number, z: number): number {
  return AIRFIELD_CLEAR + noise(x / 60 + 31.7, z / 60 - 12.3) * 22;
}

/**
 * Onde ficam as árvores da mata (v0.15.0). Mesmas regras de antes (fora da
 * cidade da orla, das comunidades baixas, dos bairros e das estradas, pouca
 * árvore no paredão de pedra), mais:
 * - clareiras e pastos: a densidade segue manchas de ruído (`forestCover`);
 *   no pasto sobra uma ou outra árvore isolada;
 * - folga maior em volta dos bairros e das estradas (beira de estrada roçada);
 * - nada de mata perto do aeródromo (grama aparada até ~110 m da pista);
 * - espécies de cor: ipê-amarelo, ipê-rosa, quaresmeira e embaúba.
 */
export function forestSpots(layout: OrlaLayout, fav: FavelaLayout, region: Region, count: number): ForestSpot[] {
  const rng = createRng(layout.seed + 9);
  const noise = createNoise2(layout.seed + 77);
  const height = fav.height;
  const A = MAP_LIMITS;
  const out: ForestSpot[] = [];
  for (let tries = 0; tries < count * 7 && out.length < count; tries++) {
    const x = rng.range(A.x0 + 10, A.x1 - 10);
    const z = rng.range(-60, A.z1 + 250);
    const roll = rng.next();
    // a cidade da orla tem as árvores de calçada; a praia, as palmeiras
    if (Math.abs(x) < ORLA_HALF_LENGTH + 2 && z < layout.cityEnd + 4) continue;
    const y = height(x, z);
    if (y < 1.5) continue;
    // aeródromo: área limpa
    if (airfieldDistance(x, z) < airfieldEdge(noise, x, z) || airfieldDriveDistance(x, z) < 16) continue;
    // mata fechada, borda ou pasto (no pasto, só árvore isolada)
    const cover = forestCover(noise, x, z);
    if (roll > Math.max(0.035, cover)) continue;
    if (region.terrain.districtAt(x, z, 14)) continue;
    const q = region.net.roadAt(x, z, 30);
    if (q && q.d < region.net.roads[q.r]!.hw + region.net.roads[q.r]!.sidewalk + 7) continue;
    // na comunidade só no alto, longe das casas e dos becos (com tronco sólido)
    const inFavela = fav.inside(x, z);
    if (inFavela && (Math.abs(x) - ORLA_HALF_LENGTH < 186 || fav.occupied(x, z, 3))) continue;
    // inclinação aproximada: pouca árvore no paredão de pedra
    const slope = Math.abs(height(x + 4, z) - y) + Math.abs(height(x, z + 4) - y);
    if (slope > 6 && rng.chance(0.75)) continue;
    // mata fechada tem árvores maiores; no pasto, menores
    const s = rng.range(0.72, 1.12) + cover * rng.range(0, 0.38);
    const g = rng.pick(FOREST_GREENS);
    const k = rng.range(0.85, 1.15);
    const t = forestTint(rng.next(), g);
    out.push({
      x,
      y: y - 0.4,
      z,
      s,
      sy: rng.range(0.85, 1.2),
      rot: rng.range(0, Math.PI * 2),
      color: [t[0] * k, t[1] * k, t[2] * k],
      // tronco sólido dentro da área jogável (dá para bater o carro); além do limite é só paisagem
      solid: z < A.z1,
    });
  }
  return out;
}

/** Cor de cada árvore da mata (multiplica a sombra da copa). */
export const FOREST_GREENS: ReadonlyArray<readonly [number, number, number]> = [
  [0.17, 0.33, 0.12],
  [0.21, 0.39, 0.15],
  [0.13, 0.28, 0.1],
  [0.25, 0.38, 0.14],
  [0.29, 0.42, 0.19],
  [0.2, 0.35, 0.18],
];

/**
 * Espécies que dão cor ao morro: ipê-amarelo, ipê-rosa, quaresmeira (roxa)
 * e embaúba (copa prateada). `r` é um número sorteado de 0 a 1.
 */
export function forestTint(r: number, green: readonly [number, number, number]): [number, number, number] {
  if (r < 0.025) return [0.86, 0.68, 0.12];
  if (r < 0.04) return [0.78, 0.36, 0.52];
  if (r < 0.07) return [0.46, 0.26, 0.6];
  if (r < 0.11) return [0.42, 0.5, 0.44];
  return [green[0], green[1], green[2]];
}
