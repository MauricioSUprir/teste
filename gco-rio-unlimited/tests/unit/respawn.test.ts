import { describe, expect, it } from "vitest";
import { createOrlaLayout } from "../../src/world/orla/layout";
import { createRegion } from "../../src/world/regiao/regiao";
import { addRegionRoads, addRegionWalkways } from "../../src/world/regiao/rotas";
import { addFavelaWalkways, buildRoadGraph } from "../../src/world/roads";
import { createFavelaLayout } from "../../src/world/favela/layout";
import { WALL_CLEARANCE, rectDistance, safeSpot } from "../../src/city/respawn";

describe("hospital e delegacia: o jogador volta na calçada, fora dos prédios", () => {
  const layout = createOrlaLayout(2026);
  const region = createRegion(layout);
  const g = buildRoadGraph(layout);
  addFavelaWalkways(g, createFavelaLayout(layout, region.height));
  addRegionRoads(g, region.net);
  addRegionWalkways(g, region.net);
  const blocked = layout.buildings.map((b) => b.rect);
  const inside = (x: number, z: number) => blocked.filter((r) => rectDistance(r, x, z) === 0).length;

  it("os pontos antigos caíam dentro de prédios (o defeito)", () => {
    expect(inside(-40, 131)).toBeGreaterThan(0);
    expect(inside(150, 206)).toBeGreaterThan(0);
  });

  for (const [name, x, z] of [
    ["hospital", -40, 131],
    ["delegacia", 150, 206],
  ] as const) {
    it(`${name}: calçada livre perto do ponto de antes`, () => {
      const s = safeSpot(g, blocked, x, z);
      expect(Math.min(...blocked.map((r) => rectDistance(r, s.x, s.z)))).toBeGreaterThanOrEqual(WALL_CLEARANCE);
      expect(Math.hypot(s.x - x, s.z - z)).toBeLessThan(40);
      // na rede de calçadas da cidade
      const onWalk = g.walkEdges.some((e) => {
        const a = g.walkNodes[e.a]!;
        const b = g.walkNodes[e.b]!;
        if (a.y !== undefined || b.y !== undefined) return false;
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const t = Math.max(0, Math.min(1, ((s.x - a.x) * dx + (s.z - a.z) * dz) / (dx * dx + dz * dz || 1)));
        return Math.hypot(a.x + dx * t - s.x, a.z + dz * t - s.z) < 0.01;
      });
      expect(onWalk).toBe(true);
      expect(Number.isFinite(s.yaw)).toBe(true);
    });
  }
});
