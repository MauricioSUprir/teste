import { describe, expect, it } from "vitest";
import { createOrlaLayout, pointInRect } from "../../src/world/orla/layout";
import { buildRoadGraph } from "../../src/world/roads";
import { laneSegment, pathLength, pointAt, turnCurve } from "../../src/traffic/Traffic";
import { Wanted } from "../../src/police/Wanted";

describe("trânsito (geometria das faixas e curvas)", () => {
  const layout = createOrlaLayout(2026);
  const g = buildRoadGraph(layout);

  it("faixas recuadas nos cruzamentos e curvas sem entrar nos quarteirões", () => {
    let curves = 0;
    for (const e of g.edges) {
      const seg = laneSegment(g, e, 0);
      expect(seg.len).toBeGreaterThan(0.4);
      for (const nextId of g.outgoing[e.to]!) {
        const n = g.edges[nextId]!;
        if (n.to === e.from) continue;
        const to = laneSegment(g, n, 0);
        const curve = turnCurve(seg.b, seg.dir, to.a, to.dir);
        expect(curve[0]).toEqual(seg.b);
        expect(curve.at(-1)!.x).toBeCloseTo(to.a.x, 6);
        expect(pathLength(curve)).toBeLessThan(40);
        for (const p of curve) expect(layout.blocks.some((b) => pointInRect(p.x, p.z, { x0: b.x0 + 0.3, x1: b.x1 - 0.3, z0: b.z0 + 0.3, z1: b.z1 - 0.3 }))).toBe(false);
        curves++;
      }
    }
    expect(curves).toBeGreaterThan(50);
  });

  it("ponto ao longo do caminho e direção", () => {
    const p = pointAt([{ x: 0, z: 0 }, { x: 10, z: 0 }, { x: 10, z: 10 }], 15);
    expect(p.x).toBeCloseTo(10);
    expect(p.z).toBeCloseTo(5);
    expect(p.yaw).toBeCloseTo(0); // indo para +Z
  });
});

describe("nível de alerta da polícia", () => {
  it("sobe com os crimes, sobe mais com mortes de policiais e some quando o jogador some", () => {
    const w = new Wanted();
    w.crime("tiro", true);
    expect(w.level).toBe(1);
    w.crime("tiro", false);
    expect(w.level).toBe(1);
    w.crime("matar", true);
    expect(w.level).toBe(2);
    w.crime("matar_policial", true);
    expect(w.level).toBeGreaterThanOrEqual(3);
    for (let i = 0; i < 10; i++) w.crime("matar_policial", true);
    expect(w.level).toBe(5);
    // visto: não esfria
    for (let t = 0; t < 100; t++) w.update(1, true);
    expect(w.level).toBe(5);
    // escondido tempo suficiente: zera
    for (let t = 0; t < 200; t++) w.update(1, false);
    expect(w.level).toBe(0);
  });
  it("crime sem testemunha não chama a polícia", () => {
    const w = new Wanted();
    w.crime("agressao", false);
    expect(w.level).toBe(0);
  });
});
