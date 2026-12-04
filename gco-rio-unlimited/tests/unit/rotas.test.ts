import { describe, expect, it } from "vitest";
import { createOrlaLayout } from "../../src/world/orla/layout";
import { createRegion } from "../../src/world/regiao/regiao";
import { MIRANTE_GATE } from "../../src/world/regiao/plano";
import { addRegionRoads, addRegionWalkways, laneOffsets, spans } from "../../src/world/regiao/rotas";
import { addFavelaWalkways, buildRoadGraph, parkingSpots, reachableFrom, reachableWalk } from "../../src/world/roads";
import { createFavelaLayout } from "../../src/world/favela/layout";
import { laneSegment, makePath, pathLength, sample, turnCurve, vmaxAt } from "../../src/traffic/Traffic";

describe("vias da região no grafo do trânsito e dos pedestres", () => {
  const layout = createOrlaLayout(2026);
  const region = createRegion(layout);
  const net = region.net;
  const g = buildRoadGraph(layout);
  const cityNodes = g.nodes.length;
  const cityEdges = g.edges.length;
  addFavelaWalkways(g, createFavelaLayout(layout, region.height));
  const cityWalk = g.walkNodes.length;
  addRegionRoads(g, net);
  addRegionWalkways(g, net);
  const regionEdges = g.edges.filter((e) => e.road !== undefined);

  it("cada aresta da região tem o eixo da via, de um encontro ao outro (guia da missão)", () => {
    for (const e of regionEdges) {
      const c = e.center!;
      expect(c.length, e.name).toBeGreaterThan(1);
      const a = g.nodes[e.from]!;
      const b = g.nodes[e.to]!;
      expect(Math.hypot(c[0]!.x - a.x, c[0]!.z - a.z), e.name).toBeLessThan(3);
      expect(Math.hypot(c[c.length - 1]!.x - b.x, c[c.length - 1]!.z - b.z), e.name).toBeLessThan(3);
      // o eixo acompanha a faixa (mesmo comprimento, tirando o recuo nos encontros)
      let len = 0;
      for (let i = 1; i < c.length; i++) len += Math.hypot(c[i]!.x - c[i - 1]!.x, c[i]!.z - c[i - 1]!.z);
      const lane = laneSegment(g, e, 0).len;
      expect(len, e.name).toBeGreaterThan(lane - 2);
      expect(len, e.name).toBeLessThan(lane * 1.25 + 40);
    }
  });

  it("cada via vira arestas nos dois sentidos (a rotatória, os largos e a lagoa, só num)", () => {
    expect(g.nodes.length).toBeGreaterThan(cityNodes + 30);
    expect(regionEdges.length).toBeGreaterThan(60);
    net.roads.forEach((road, r) => {
      const edges = regionEdges.filter((e) => e.road === r);
      expect(edges.length, road.plan.id).toBeGreaterThan(0);
      for (const e of edges) expect(e.lanes.length).toBe(laneOffsets(road).length);
      // mão única: uma aresta por trecho entre encontros; mão dupla: duas
      expect(edges.length, road.plan.id).toBe(spans(road).length * (road.plan.oneWay ? 1 : 2));
      if (road.plan.oneWay && spans(road).length > 2) expect(edges.every((e) => !edges.some((o) => o.from === e.to && o.to === e.from))).toBe(true);
    });
    // a Estrada do Mirante continua a transversal de x = 71: o cruzamento com a última rua ganha uma saída
    const gate = g.nodes.find((n) => Math.abs(n.x - 71) < 0.5 && Math.abs(n.z - 335.6) < 0.5)!;
    expect(gate.id).toBeLessThan(cityNodes);
    expect(g.edges.length).toBe(cityEdges + regionEdges.length);
    expect(g.outgoing[gate.id]!.length).toBe(4);
    // as pontas da avenida viram cruzamentos com as estradas do litoral
    for (const x of [-298, 298]) expect(g.nodes.find((n) => n.x === x && Math.abs(n.z - 22.1) < 0.2)!.kind).toBe("cruzamento");
  });

  it("dá para ir de carro da avenida a qualquer ponto da região e voltar", () => {
    const from = reachableFrom(g, 0);
    for (const n of g.nodes) {
      if (!g.outgoing[n.id]!.length) continue;
      expect(from.has(n.id), `nó ${n.id} (${n.x.toFixed(0)}, ${n.z.toFixed(0)})`).toBe(true);
      if (n.id >= cityNodes) expect(reachableFrom(g, n.id).has(0), `volta do nó ${n.id}`).toBe(true);
    }
  });

  it("faixas em cima do asfalto, na altura dele, com pontos a cada ~3 m", () => {
    for (const e of regionEdges) {
      const road = net.roads[e.road!]!;
      for (const lane of e.lanes) {
        const pts = lane.pts!;
        expect(pts.length).toBeGreaterThan(1);
        for (let i = 0; i < pts.length; i++) {
          const p = pts[i]!;
          if (i) expect(Math.hypot(p.x - pts[i - 1]!.x, p.z - pts[i - 1]!.z)).toBeLessThan(3.6);
          const q = net.roadAt(p.x, p.z, 30)!;
          expect(q, `${road.plan.id} sem asfalto em (${p.x.toFixed(1)}, ${p.z.toFixed(1)})`).not.toBeNull();
          const hit = net.roads[q.r]!;
          expect(q.d, road.plan.id).toBeLessThan(hit.hw);
          expect(Math.abs(p.y - q.y), road.plan.id).toBeLessThan(0.35);
        }
      }
    }
  });

  it("velocidade máxima: devagar nos cotovelos do Mirante, rápido na via expressa", () => {
    const mirante = net.roads.findIndex((r) => r.plan.id === "mirante");
    const via = net.roads.findIndex((r) => r.plan.id === "via-oeste");
    const vm = regionEdges.filter((e) => e.road === mirante).flatMap((e) => e.lanes.flatMap((l) => l.vmax!));
    const ve = regionEdges.filter((e) => e.road === via).flatMap((e) => e.lanes.flatMap((l) => l.vmax!));
    expect(Math.min(...vm)).toBeLessThan(8); // ~25 km/h no cotovelo
    expect(Math.max(...vm)).toBeGreaterThan(12);
    expect(Math.max(...ve)).toBeCloseTo(80 / 3.6, 1);
    // nunca pede mais freada do que o carro tem
    for (const e of regionEdges) {
      for (const l of e.lanes) {
        const p = makePath(l.pts!, l.vmax!);
        for (let s = 0; s + 3 < p.len; s += 3) expect(vmaxAt(p, s) ** 2 - vmaxAt(p, s + 3) ** 2).toBeLessThan(2 * 2.4 * 3 + 0.5);
      }
    }
  });

  it("curvas nos encontros da região ligam as faixas sem dar volta", () => {
    let n = 0;
    for (const e of regionEdges) {
      const node = g.nodes[e.to]!;
      if (node.kind === "passagem") continue;
      const seg = laneSegment(g, e, 0);
      for (const id of g.outgoing[e.to]!) {
        const next = g.edges[id]!;
        if (next.to === e.from) continue;
        const to = laneSegment(g, next, 0);
        const c = turnCurve(seg.b, seg.dirB, to.a, to.dir);
        expect(pathLength(c)).toBeLessThan(70);
        expect(c.at(-1)!.x).toBeCloseTo(to.a.x, 6);
        // a altura vai da faixa que chega até a que sai
        expect(sample(makePath(c), 0).y).toBeCloseTo(seg.b.y ?? 0, 6);
        n++;
      }
    }
    expect(n).toBeGreaterThan(80);
  });

  it("nenhuma vaga de estacionamento na saída do Mirante", () => {
    const last = layout.rows.at(-1)!;
    const z = (last.street[0] + last.street[1]) / 2;
    for (const p of parkingSpots(layout)) {
      if (Math.abs(p.z - z) > 8) continue;
      expect(p.x < MIRANTE_GATE.x0 - 7 || p.x > MIRANTE_GATE.x1 + 7).toBe(true);
    }
  });

  it("calçadas dos bairros: na altura do meio-fio e ligadas entre si em cada bairro", () => {
    const added = g.walkNodes.slice(cityWalk);
    expect(added.length).toBeGreaterThan(400);
    for (const w of added) {
      const q = net.roadAt(w.x, w.z, 30)!;
      const road = net.roads[q.r]!;
      // perto de uma estrada (onde a rua começa), o eixo mais perto é o dela
      if (road.sidewalk <= 0) continue;
      expect(q.d).toBeGreaterThan(road.hw - 0.2);
      expect(Math.abs(w.y! - (q.y + 0.15))).toBeLessThan(0.4);
    }
    for (const district of ["porto", "centro", "jardim"]) {
      const ids = added.filter((w) => {
        const q = net.roadAt(w.x, w.z, 30)!;
        return net.roads[q.r]!.plan.district === district;
      });
      expect(ids.length, district).toBeGreaterThan(40);
      const seen = reachableWalk(g, ids[0]!.id);
      const reached = ids.filter((w) => seen.has(w.id)).length;
      expect(reached / ids.length, district).toBeGreaterThan(0.97);
    }
  });
});
