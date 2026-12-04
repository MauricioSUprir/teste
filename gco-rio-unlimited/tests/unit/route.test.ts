import { describe, expect, it } from "vitest";
import { createOrlaLayout } from "../../src/world/orla/layout";
import { createRegion } from "../../src/world/regiao/regiao";
import { addRegionRoads } from "../../src/world/regiao/rotas";
import { buildRoadGraph, reachableFrom } from "../../src/world/roads";
import { DIRECT_RANGE, RoutePlanner, lineLength, sliceLine } from "../../src/world/route";
import { DISTRICTS } from "../../src/world/regiao/plano";

const layout = createOrlaLayout(2026);
const g = buildRoadGraph(layout);
addRegionRoads(g, createRegion(layout).net);
const planner = new RoutePlanner(g);

/** Sorteio repetível. */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Cada trecho da rota passa por cima de uma rua (meio do trecho a menos de `tol` m do eixo). */
function onRoads(pts: ReadonlyArray<{ x: number; z: number }>, from: number, to: number, tol = 1.5): number {
  let worst = 0;
  for (let i = from; i < to; i++) {
    const a = pts[i]!;
    const b = pts[i + 1]!;
    for (const t of [0.25, 0.5, 0.75]) {
      const s = planner.snap({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t }, 50);
      worst = Math.max(worst, s ? s.d : Infinity);
    }
  }
  expect(worst).toBeLessThan(tol);
  return worst;
}

describe("guia da missão: rota pelas ruas", () => {
  it("o ponto da rua mais perto é o mesmo de uma busca em todas as ruas", () => {
    const r = rng(7);
    for (let k = 0; k < 60; k++) {
      const p = { x: -1300 + r() * 2600, z: -40 + r() * 1150 };
      const fast = planner.snap(p, 2000)!;
      let best = Infinity;
      for (let e = 0; e < g.edges.length; e++) best = Math.min(best, planner.snapEdge(e, p).d);
      expect(fast.d).toBeCloseTo(best, 6);
    }
  });

  it("pedaço de uma linha: começo, fim e comprimento certos", () => {
    const l = [
      { x: 0, z: 0 },
      { x: 10, z: 0 },
      { x: 10, z: 10 },
    ];
    const s = sliceLine(l, 5, 15);
    expect(s[0]).toEqual({ x: 5, z: 0 });
    expect(s[s.length - 1]).toEqual({ x: 10, z: 5 });
    expect(lineLength(s)).toBeCloseTo(10, 6);
  });

  it("perto do alvo, a rota é a reta", () => {
    const r = planner.route({ x: 0, z: 10 }, { x: 20, z: 25 })!;
    expect(r.pts.length).toBe(2);
    expect(r.length).toBeLessThan(DIRECT_RANGE);
  });

  it("entre cruzamentos sorteados: sai do jogador, chega no alvo e vai sempre por cima das ruas", () => {
    const vila = DISTRICTS.find((d) => d.id === "vila")!;
    const r = rng(2026);
    const nodes = g.nodes.filter((n) => n.kind !== "borda");
    let tried = 0;
    for (let k = 0; k < 40; k++) {
      const a = nodes[Math.floor(r() * nodes.length)]!;
      const b = nodes[Math.floor(r() * nodes.length)]!;
      if (Math.hypot(a.x - b.x, a.z - b.z) < 150 || !reachableFrom(g, a.id).has(b.id)) continue;
      const from = { x: a.x + 2, z: a.z + 1 };
      const to = { x: b.x - 1, z: b.z + 2 };
      const route = planner.route(from, to);
      expect(route, `${a.id} → ${b.id}`).not.toBeNull();
      const pts = route!.pts;
      expect(pts[0]).toEqual(from);
      expect(pts[pts.length - 1]).toEqual(to);
      const straight = Math.hypot(to.x - from.x, to.z - from.z);
      expect(route!.length).toBeGreaterThanOrEqual(straight - 0.01);
      // a Vila Aurora fica no alto da crista e só tem a saída pelo alto do
      // Mirante: de lá até o vale do outro lado (lagoa, sítios) a estrada dá a volta
      const ridge = [a, b].some((n) => n.x > vila.x0 && n.x < vila.x1 && n.z > vila.z0 && n.z < vila.z1);
      expect(route!.length).toBeLessThan(straight * (ridge ? 6 : 4) + 200);
      // tirando os pedacinhos fora da rua (começo e fim), é tudo rua
      onRoads(pts, 1, pts.length - 2);
      tried++;
    }
    expect(tried).toBeGreaterThan(15);
    // (muitas buscas de rua: com a máquina ocupada passa dos 5 s padrão)
  }, 30_000);

  it("na serra, a rota acompanha as curvas da estrada (bem mais longa que a reta)", () => {
    const mirante = g.edges.filter((e) => /Mirante/.test(e.name));
    expect(mirante.length).toBeGreaterThan(0);
    // ponto mais alto do Mirante
    let top = { x: 0, z: 0 };
    for (const e of mirante) for (const p of e.center ?? []) if (p.z > top.z) top = { x: p.x, z: p.z };
    const from = { x: -24, z: 5 };
    const route = planner.route(from, top)!;
    expect(route).not.toBeNull();
    expect(route.length).toBeGreaterThan(Math.hypot(top.x - from.x, top.z - from.z) * 1.2);
    onRoads(route.pts, 1, route.pts.length - 2);
  });

  it("até o Centro Antigo, a rota não corta caminho por fora das ruas", () => {
    const c = DISTRICTS.find((d) => d.id === "centro")!;
    const to = { x: (c.x0 + c.x1) / 2, z: (c.z0 + c.z1) / 2 };
    const route = planner.route({ x: -24, z: 5 }, to)!;
    expect(route).not.toBeNull();
    onRoads(route.pts, 1, route.pts.length - 2);
    expect(route.offEnd).toBeLessThan(60);
  });

  it("alvo na areia: o fim é uma reta curta fora da rua até ele", () => {
    const to = { x: 120, z: -40 };
    const route = planner.route({ x: -150, z: 60 }, to)!;
    expect(route).not.toBeNull();
    expect(route.offEnd).toBeGreaterThan(5);
    expect(route.pts[route.pts.length - 1]).toEqual(to);
  });
});
