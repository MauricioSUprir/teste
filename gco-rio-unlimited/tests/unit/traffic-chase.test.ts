import { describe, expect, it } from "vitest";
import { createOrlaLayout } from "../../src/world/orla/layout";
import { createRegion } from "../../src/world/regiao/regiao";
import { addRegionRoads } from "../../src/world/regiao/rotas";
import { buildRoadGraph } from "../../src/world/roads";
import { TrafficSystem, laneSegment, sample } from "../../src/traffic/Traffic";
import type { VehicleSystem } from "../../src/vehicles/VehicleSystem";

/** Trânsito só com o mapa (as funções de faixa não usam os carros). */
function traffic() {
  const layout = createOrlaLayout(2026);
  const g = buildRoadGraph(layout);
  addRegionRoads(g, createRegion(layout).net);
  const t = new TrafficSystem(g, {} as VehicleSystem, "low", { playerPos: () => ({ x: 0, y: 0, z: 0 }) as never, obstacles: () => [], horn: () => {} });
  return { g, t };
}

describe("viaturas: encaixe na rua e bloqueio", () => {
  const { g, t } = traffic();

  it("viatura solta perto de uma faixa encaixa nela, no mesmo sentido", () => {
    let tried = 0;
    for (let i = 0; i < g.edges.length; i += 9) {
      const e = g.edges[i]!;
      const seg = laneSegment(g, e, 0);
      if (seg.len < 20) continue;
      const q = sample(seg.path, seg.len / 2);
      // um pouco fora da faixa e torta 20°
      const spot = t.nearestLane(q.x + 1.2, q.y, q.z - 0.8, q.yaw + 0.35, 6);
      expect(spot).not.toBeNull();
      expect(Math.hypot(spot!.x - q.x, spot!.z - q.z)).toBeLessThan(6);
      expect(Math.cos(spot!.yaw - q.yaw)).toBeGreaterThan(0.6);
      // na contramão não encaixa nesta faixa
      const back = t.nearestLane(q.x, q.y, q.z, q.yaw + Math.PI, 2);
      if (back) expect(Math.cos(back.yaw - q.yaw)).toBeLessThan(0);
      tried++;
    }
    expect(tried).toBeGreaterThan(8);
  });

  it("bloqueio: rua à frente de quem vem, na mesma direção, longe do cruzamento", () => {
    let found = 0;
    let long = 0;
    for (const e of g.edges) {
      const seg = laneSegment(g, e, 0);
      if (seg.len < 120) continue;
      const a = sample(seg.path, 5);
      const dir = { x: Math.sin(a.yaw), z: Math.cos(a.yaw) };
      // só as ruas que seguem retas à frente (o anel da lagoa e as curvas
      // da Subida da Aurora não têm onde parar uma viatura atravessada à vista)
      let straight = false;
      for (let s = 65; s <= Math.min(seg.len - 12, 180); s += 5) {
        const q = sample(seg.path, s);
        const d = Math.hypot(q.x - a.x, q.z - a.z);
        if (d >= 60 && ((q.x - a.x) * dir.x + (q.z - a.z) * dir.z) / d >= 0.93 && Math.cos(q.yaw - a.yaw) >= 0.8) straight = true;
      }
      if (!straight) continue;
      long++;
      const spot = t.roadAhead(a, dir, 60, 180);
      if (!spot) continue;
      found++;
      const d = Math.hypot(spot.x - a.x, spot.z - a.z);
      expect(d).toBeGreaterThanOrEqual(60);
      expect(d).toBeLessThanOrEqual(180);
      expect(Math.cos(spot.yaw - a.yaw)).toBeGreaterThan(0.8);
      expect(spot.lane).toBe(0);
      expect(spot.s).toBeGreaterThanOrEqual(12);
      // o centro das faixas fica a meio caminho entre a primeira e a última faixa
      const c = t.lanesCenter(spot);
      expect(c.width).toBeGreaterThan(3);
      expect(Math.hypot(c.x - spot.x, c.z - spot.z)).toBeLessThan(c.width);
    }
    // toda rua longa tem onde montar o bloqueio
    expect(found).toBe(long);
    expect(found).toBeGreaterThan(20);
    // na avenida da orla (indo para -X), o bloqueio fica na mesma avenida
    const av = t.roadAhead({ x: 150, z: 27.6 }, { x: -1, z: 0 }, 130, 230)!;
    expect(av).not.toBeNull();
    expect(Math.abs(av.z - 27.6)).toBeLessThan(5);
    expect(av.x).toBeLessThan(20);
  });
});
