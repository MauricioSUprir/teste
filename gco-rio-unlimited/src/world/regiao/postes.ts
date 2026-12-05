import type { RegionNetwork, RegionRoad } from "./rede";
import { roadFramer } from "./rede";

/**
 * Postes de luz das vias novas (v0.9.1). Função pura: as ruas dos bairros
 * ganham postes junto ao meio-fio, alternando os lados; a via expressa ganha
 * postes nos dois acostamentos, intercalados; a rotatória, só na borda de
 * fora. As estradas de serra (costões e mirante) continuam sem luz, como
 * estradas de morro de verdade.
 *
 * O braço do poste aponta para a pista; a luz cai 2 m à frente do poste.
 */

export interface PolePoint {
  x: number;
  /** Altura do pé do poste (calçada ou acostamento). */
  y: number;
  z: number;
  /** Altura do asfalto ali (onde a luz cai). */
  ground: number;
  /** Para onde o braço aponta (yaw do Babylon: frente = (sin, cos)). */
  rotY: number;
  road: string;
}

/** Espaço entre postes ao longo da via (m) e afastamento do pé além do asfalto. */
const RULES: Partial<Record<RegionRoad["plan"]["cls"], { gap: number; off: number; sides: "alterna" | "fora" }>> = {
  rua: { gap: 30, off: 0.55, sides: "alterna" },
  expressa: { gap: 38, off: 1.1, sides: "alterna" },
  anel: { gap: 22, off: 1.1, sides: "fora" },
};
/** Sem poste perto dos cruzamentos (o braço ficaria sobre a outra via). */
const JUNCTION_CLEAR = 14;

export function createRoadLights(net: RegionNetwork): PolePoint[] {
  const out: PolePoint[] = [];
  for (const road of net.roads) {
    const rule = RULES[road.plan.cls];
    if (!rule) continue;
    const L = road.s[road.s.length - 1]!;
    const at = roadFramer(road);
    // centro do anel (para saber qual lado é o de fora)
    let cx = 0;
    let cz = 0;
    for (const p of road.pts) {
      cx += p[0] / road.pts.length;
      cz += p[1] / road.pts.length;
    }
    const n = Math.max(1, Math.floor(L / rule.gap));
    const step = L / n;
    const ends = road.closed ? n : n + 1;
    for (let k = 0; k < ends; k++) {
      const s = road.closed ? k * step : Math.min(L, k * step);
      // nas pontas abertas, recua um pouco para não ficar no encontro com outra via
      if (!road.closed && (s < 6 || s > L - 6)) continue;
      const f = at(s);
      const nx = -f.tz;
      const nz = f.tx;
      let side: 1 | -1 = k % 2 === 0 ? 1 : -1;
      if (rule.sides === "fora") side = (f.x + nx - cx) ** 2 + (f.z + nz - cz) ** 2 > (f.x - nx - cx) ** 2 + (f.z - nz - cz) ** 2 ? 1 : -1;
      const d = road.hw + rule.off;
      const x = f.x + nx * d * side;
      const z = f.z + nz * d * side;
      if (net.junctions.some((j) => Math.hypot(j.x - x, j.z - z) < Math.max(JUNCTION_CLEAR, j.trim + 6))) continue;
      // fora do asfalto e da calçada de qualquer outra via
      const q = net.roadAt(x, z, 40);
      if (!q || net.roads[q.r] !== road) continue;
      out.push({ x, y: f.y + (road.sidewalk > 0 ? 0.15 : 0), ground: f.y, z, rotY: Math.atan2(-nx * side, -nz * side), road: road.plan.id });
    }
  }
  return out;
}
