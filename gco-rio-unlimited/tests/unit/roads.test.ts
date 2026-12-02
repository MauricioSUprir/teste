import { describe, expect, it } from "vitest";
import { createOrlaLayout, pointInRect } from "../../src/world/orla/layout";
import { buildRoadGraph, reachableFrom, rightOf } from "../../src/world/roads";

describe("rede viária", () => {
  const layout = createOrlaLayout(2026);
  const g = buildRoadGraph(layout);

  it("mão à direita: o vetor da direita de quem vai para +Z é +X", () => {
    expect(rightOf(0, 1)).toEqual([1, -0]);
    expect(rightOf(1, 0)).toEqual([0, -1]);
  });

  it("cruzamentos: avenida + uma linha de nós por rua paralela", () => {
    const crossings = g.nodes.filter((n) => n.kind === "cruzamento").length;
    expect(crossings).toBe(layout.crossStreets.length * (layout.rows.length + 1));
    expect(g.edges.length).toBeGreaterThan(60);
  });

  it("de qualquer cruzamento dá para chegar a qualquer outro (sem becos sem saída)", () => {
    const inner = g.nodes.filter((n) => n.kind === "cruzamento").map((n) => n.id);
    for (const start of inner) {
      const r = reachableFrom(g, start);
      for (const n of inner) expect(r.has(n)).toBe(true);
    }
  });

  it("faixas ficam no asfalto: fora dos quarteirões, dentro do mapa, à direita do sentido", () => {
    for (const e of g.edges) {
      const from = g.nodes[e.from]!;
      const to = g.nodes[e.to]!;
      const dx = Math.sign(to.x - from.x);
      const dz = Math.sign(to.z - from.z);
      for (const lane of e.lanes) {
        for (const t of [0.1, 0.5, 0.9]) {
          const x = lane.a[0] + (lane.b[0] - lane.a[0]) * t;
          const z = lane.a[1] + (lane.b[1] - lane.a[1]) * t;
          expect(layout.blocks.some((b) => pointInRect(x, z, b))).toBe(false);
          expect(Math.abs(x)).toBeLessThanOrEqual(300);
          expect(z).toBeGreaterThan(layout.strips.roadSea[0]);
          expect(z).toBeLessThan(layout.cityEnd);
        }
        // a faixa fica do lado direito da linha entre os nós
        const [rx, rz] = rightOf(dx, dz);
        const side = (lane.a[0] - from.x) * rx + (lane.a[1] - from.z) * rz;
        expect(side).toBeGreaterThan(0.5);
      }
    }
  });

  it("calçadas: todas ligadas entre si, fora dos quarteirões, com travessias marcadas", () => {
    const seen = new Set([0]);
    const stack = [0];
    while (stack.length) {
      const n = stack.pop()!;
      for (const ei of g.walkAdjacent[n]!) {
        const e = g.walkEdges[ei]!;
        const o = e.a === n ? e.b : e.a;
        if (!seen.has(o)) {
          seen.add(o);
          stack.push(o);
        }
      }
    }
    expect(seen.size).toBe(g.walkNodes.length);
    for (const w of g.walkNodes) expect(layout.blocks.some((b) => pointInRect(w.x, w.z, { x0: b.x0 + 0.5, x1: b.x1 - 0.5, z0: b.z0 + 0.5, z1: b.z1 - 0.5 }))).toBe(false);
    expect(g.walkEdges.filter((e) => e.crossing).length).toBeGreaterThan(20);
    // trechos ao longo da calçada são retos (só X ou só Z)
    for (const e of g.walkEdges) {
      const a = g.walkNodes[e.a]!;
      const b = g.walkNodes[e.b]!;
      expect(Math.abs(a.x - b.x) < 1e-6 || Math.abs(a.z - b.z) < 1e-6).toBe(true);
    }
  });
});
