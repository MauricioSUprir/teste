import { describe, expect, it } from "vitest";
import { createOrlaLayout } from "../../src/world/orla/layout";
import { createRegion } from "../../src/world/regiao/regiao";
import { addRegionRoads } from "../../src/world/regiao/rotas";
import { buildRoadGraph } from "../../src/world/roads";
import { RoutePlanner, lineLength, sliceLine } from "../../src/world/route";
import { DEST_MOVED, Guide, type GuideDest, OFF_ROUTE, REPLAN_EVERY, formatDistance, nearestOnLine, trimLine } from "../../src/world/guide";
import { DISTRICTS } from "../../src/world/regiao/plano";

const layout = createOrlaLayout(2026);
const g = buildRoadGraph(layout);
addRegionRoads(g, createRegion(layout).net);
const planner = new RoutePlanner(g);

const centro = DISTRICTS.find((d) => d.id === "centro")!;
const dest = (x: number, z: number, kind: GuideDest["kind"] = "destino"): GuideDest => ({ x, z, y: 0, kind, label: "teste" });

describe("guia: o que falta da rota", () => {
  it("ponto mais perto e corte da linha", () => {
    const l = [
      { x: 0, z: 0 },
      { x: 10, z: 0 },
      { x: 10, z: 10 },
    ];
    const n = nearestOnLine(l, { x: 4, z: 2 });
    expect(n.seg).toBe(0);
    expect(n.d).toBeCloseTo(2, 6);
    const t = trimLine(l, { x: 11, z: 6 });
    expect(t[0]).toEqual({ x: 11, z: 6 });
    expect(t[1]).toEqual({ x: 10, z: 6 });
    expect(t[t.length - 1]).toEqual({ x: 10, z: 10 });
    expect(lineLength(t)).toBeCloseTo(5, 6);
  });

  it("andando pela rota, a distância que falta só diminui e a rota não é refeita a cada passo", () => {
    const guide = new Guide(planner);
    const to = dest((centro.x0 + centro.x1) / 2, (centro.z0 + centro.z1) / 2);
    let me = { x: -24, z: 5 };
    const first = guide.update(0.1, me, to)!;
    expect(first).not.toBeNull();
    const plans0 = guide.plans;
    let last = first.remaining;
    // anda 5 m pelo traço a cada passo (menos que o tempo de refazer)
    for (let k = 0; k < 20; k++) {
      const v = guide.update(0.1, me, to)!;
      expect(v.remaining).toBeLessThanOrEqual(last + 0.01);
      last = v.remaining;
      const s = sliceLine(v.pts, 0, 5);
      me = s[s.length - 1]!;
    }
    expect(last).toBeLessThan(first.remaining - 60);
    // 20 passos de 0,1 s: nada mudou, então a rota não foi refeita
    expect(guide.plans).toBe(plans0);
  });

  it("refaz a rota quando o jogador sai dela, quando o destino muda e de tempos em tempos", () => {
    const guide = new Guide(planner);
    const to = dest((centro.x0 + centro.x1) / 2, (centro.z0 + centro.z1) / 2);
    guide.update(0.1, { x: -24, z: 5 }, to);
    const p0 = guide.plans;
    // saiu da rota
    guide.update(0.1, { x: -24, z: 5 + OFF_ROUTE + 30 }, to);
    expect(guide.plans).toBe(p0 + 1);
    // destino andou
    guide.update(0.1, { x: -24, z: 5 + OFF_ROUTE + 30 }, dest(to.x + DEST_MOVED + 2, to.z));
    expect(guide.plans).toBe(p0 + 2);
    // tempo
    guide.update(REPLAN_EVERY + 0.1, { x: -24, z: 5 + OFF_ROUTE + 30 }, dest(to.x + DEST_MOVED + 2, to.z));
    expect(guide.plans).toBe(p0 + 3);
  });

  it("sem destino, nada a mostrar", () => {
    const guide = new Guide(planner);
    expect(guide.update(0.1, { x: 0, z: 0 }, null)).toBeNull();
  });

  it("a rota começa no jogador e termina no destino", () => {
    const guide = new Guide(planner);
    const me = { x: 30, z: 40 };
    const to = dest(-600, 300);
    const v = guide.update(0.1, me, to)!;
    expect(v.pts[0]).toEqual(me);
    const end = v.pts[v.pts.length - 1]!;
    expect(Math.hypot(end.x - to.x, end.z - to.z)).toBeLessThan(0.6);
    expect(v.remaining).toBeGreaterThan(Math.hypot(to.x - me.x, to.z - me.z) - 0.01);
  });

  it("distância escrita do jeito da tela", () => {
    expect(formatDistance(83)).toBe("85 m");
    expect(formatDistance(2)).toBe("0 m");
    expect(formatDistance(1234)).toBe("1,2 km");
  });
});
