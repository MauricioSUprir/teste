import type { V3 } from "./geo";

/**
 * Grade do relevo: a malha grossa (10 m) cobre os morros todos; as
 * comunidades têm uma malha fina (2,5 m) própria, alinhada à grossa, cujas
 * bordas repetem a grossa (sem frestas nem degraus de luz na emenda).
 */
export const TERRAIN_GRID = { x0: -850, z0: -4, step: 10, fine: 2.5, width: 1700 } as const;

/** Normal do relevo por diferenças centrais (mesma regra nas duas malhas). */
export function terrainNormal(height: (x: number, z: number) => number, x: number, z: number, step: number): V3 {
  const dx = (height(x + step, z) - height(x - step, z)) / (2 * step);
  const dz = (height(x, z + step) - height(x, z - step)) / (2 * step);
  const l = Math.hypot(dx, 1, dz);
  return [-dx / l, 1 / l, -dz / l];
}
