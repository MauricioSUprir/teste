import { TERRAIN_GRID } from "../favela/terrain";

/**
 * Grade fina da malha do relevo da região (ver buildRelief): vértices a cada
 * `TERRAIN_GRID.step` (10 m) de `x0` a `x1` e de `z0` a `z1`.
 */
export const RELIEF_FINE = { x0: -1400, x1: 1400, z0: TERRAIN_GRID.z0 - 340, z1: 1200 } as const;

/**
 * Altura da malha do relevo (o chão que se vê e que a física usa) num ponto
 * da grade fina. Os vértices têm a altura do relevo (`height`) e cada quadrado
 * vira dois triângulos com a diagonal (x1, z0)–(x0, z1), como em buildRelief.
 * Entre os vértices a malha não é o relevo: num vale ela passa por cima dele,
 * num morro por baixo (até algumas dezenas de centímetros nos 10 m).
 * Não vale perto da lagoa, onde a malha é mais fina (2,5 m).
 */
export function reliefMeshHeight(height: (x: number, z: number) => number, x: number, z: number): number {
  const s = TERRAIN_GRID.step;
  const i = Math.floor((x - RELIEF_FINE.x0) / s);
  const k = Math.floor((z - RELIEF_FINE.z0) / s);
  const x0 = RELIEF_FINE.x0 + i * s;
  const z0 = RELIEF_FINE.z0 + k * s;
  const u = (x - x0) / s;
  const w = (z - z0) / s;
  const h1 = height(x0 + s, z0);
  const h2 = height(x0, z0 + s);
  if (u + w <= 1) {
    const h0 = height(x0, z0);
    return h0 + u * (h1 - h0) + w * (h2 - h0);
  }
  const h3 = height(x0 + s, z0 + s);
  return h3 + (1 - u) * (h2 - h3) + (1 - w) * (h1 - h3);
}
