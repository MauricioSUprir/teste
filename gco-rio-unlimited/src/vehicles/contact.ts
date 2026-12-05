/** Um veículo visto de cima: centro, direção (yaw) e medidas (m). */
export interface Footprint {
  position: { x: number; z: number };
  yaw: number;
  spec: { length: number; width: number };
}

/**
 * Dois veículos encostando (v0.12.0): o centro de `b`, no referencial de `a`,
 * mais a meia-medida de `b` projetada nos eixos de `a` (caixas orientadas,
 * com 15 cm de folga). Serve para a moto, que é estreita: passar do lado,
 * na outra faixa, não conta como batida.
 */
export function touching(a: Footprint, b: Footprint): boolean {
  const dx = b.position.x - a.position.x;
  const dz = b.position.z - a.position.z;
  const fx = Math.sin(a.yaw);
  const fz = Math.cos(a.yaw);
  const along = Math.abs(dx * fx + dz * fz);
  const side = Math.abs(dx * fz - dz * fx);
  const rel = b.yaw - a.yaw;
  const c = Math.abs(Math.cos(rel));
  const sn = Math.abs(Math.sin(rel));
  const extAlong = (c * b.spec.length + sn * b.spec.width) / 2;
  const extSide = (sn * b.spec.length + c * b.spec.width) / 2;
  return along < a.spec.length / 2 + extAlong + 0.15 && side < a.spec.width / 2 + extSide + 0.15;
}
