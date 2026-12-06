/**
 * Onde o jogador reaparece depois do hospital ou da delegacia (v0.10.1).
 *
 * Até a v0.10.0 os pontos eram fixos e tinham sido escolhidos antes de o mapa
 * mudar: o do hospital ficava 6 m dentro de um prédio, e o da delegacia, 1,4 m
 * dentro de outro. O jogador voltava preso numa parede. Agora o ponto é o
 * lugar de calçada da cidade mais perto do desejado, longe de qualquer prédio.
 *
 * Função pura, testada em Node.
 */
import type { Rect } from "../world/orla/layout";
import type { RoadGraph } from "../world/roads";

export interface Spot {
  x: number;
  z: number;
  /** Para onde o jogador olha ao reaparecer (ao longo da calçada). */
  yaw: number;
}

/** Folga mínima (m) até a parede de um prédio. */
export const WALL_CLEARANCE = 1.5;

/** Distância (m) de um ponto até um retângulo (0 dentro dele). */
export function rectDistance(r: Rect, x: number, z: number): number {
  const dx = Math.max(r.x0 - x, 0, x - r.x1);
  const dz = Math.max(r.z0 - z, 0, z - r.z1);
  return Math.hypot(dx, dz);
}

/**
 * Ponto de calçada da cidade (fora dos morros e das estradas da região) mais
 * perto de (x, z), a pelo menos `WALL_CLEARANCE` m de todos os `blocked`
 * (prédios e outros obstáculos). Procura ao longo das calçadas, a cada 2 m.
 */
export function safeSpot(g: RoadGraph, blocked: readonly Rect[], x: number, z: number): Spot {
  let best: Spot | null = null;
  let bd = Infinity;
  for (const e of g.walkEdges) {
    if (e.crossing) continue;
    const a = g.walkNodes[e.a]!;
    const b = g.walkNodes[e.b]!;
    // só a calçada da cidade (nos morros e nas estradas os nós têm altura própria)
    if (a.y !== undefined || b.y !== undefined) continue;
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    const n = Math.max(1, Math.ceil(len / 2));
    const yaw = Math.atan2(b.x - a.x, b.z - a.z);
    for (let i = 0; i <= n; i++) {
      const px = a.x + ((b.x - a.x) * i) / n;
      const pz = a.z + ((b.z - a.z) * i) / n;
      const d = Math.hypot(px - x, pz - z);
      if (d >= bd) continue;
      if (blocked.some((r) => rectDistance(r, px, pz) < WALL_CLEARANCE)) continue;
      bd = d;
      best = { x: px, z: pz, yaw };
    }
  }
  if (!best) throw new Error(`nenhuma calçada livre perto de (${x}, ${z})`);
  return best;
}
