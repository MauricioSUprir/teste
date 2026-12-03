import { describe, expect, it } from "vitest";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { ORLA_HALF_LENGTH, createHillHeight, createOrlaLayout } from "../../src/world/orla/layout";
import { FAVELA, type FavelaPathKind, createFavelaLayout } from "../../src/world/favela/layout";
import { Geo } from "../../src/world/favela/geo";
import { addFavelaWalkways, buildRoadGraph, reachableWalk } from "../../src/world/roads";

const layout = createOrlaLayout(2026);
const hill = createHillHeight(layout.seed, layout.cityEnd);
const fav = createFavelaLayout(layout, hill);
const L = ORLA_HALF_LENGTH;

describe("comunidades: layout", () => {
  it("é determinístico e tem casas e caminhos dos dois lados", () => {
    const again = createFavelaLayout(layout, hill);
    expect(fav.sides).toHaveLength(2);
    for (let s = 0; s < 2; s++) {
      expect(fav.sides[s]!.houses.length).toBeGreaterThan(300);
      expect(again.sides[s]!.houses.length).toBe(fav.sides[s]!.houses.length);
      expect(again.sides[s]!.houses[17]).toEqual(fav.sides[s]!.houses[17]);
      const kinds = new Set(fav.sides[s]!.paths.map((p) => p.kind));
      for (const k of ["entrada", "rua", "ladeira", "beco"]) expect(kinds.has(k as FavelaPathKind)).toBe(true);
    }
  });

  it("as entradas continuam as ruas da cidade na altura do asfalto", () => {
    for (const side of fav.sides) {
      const entradas = side.paths.filter((p) => p.kind === "entrada");
      expect(entradas.length).toBeGreaterThanOrEqual(3);
      for (const p of entradas) {
        expect(Math.abs(Math.abs(p.pts[0]![0]) - L)).toBeLessThan(1e-6);
        expect(p.heights[0]).toBe(0);
        // a rua da cidade passa por ali
        expect(layout.rows.some((r) => p.pts[0]![1] > r.street[0] && p.pts[0]![1] < r.street[1])).toBe(true);
      }
    }
  });

  it("rampas dentro do limite de cada tipo de caminho", () => {
    const max: Record<FavelaPathKind, number> = { entrada: 0.1, rua: 0.12, ladeira: 0.14, beco: 0.42 };
    for (const side of fav.sides) {
      for (const p of side.paths) {
        for (let i = 1; i < p.pts.length; i++) {
          const len = Math.hypot(p.pts[i]![0] - p.pts[i - 1]![0], p.pts[i]![1] - p.pts[i - 1]![1]);
          expect(Math.abs(p.heights[i]! - p.heights[i - 1]!) / len).toBeLessThanOrEqual(max[p.kind] + 0.02);
        }
      }
    }
  });

  it("caminhos se encontram na mesma altura (sem degrau grande)", () => {
    let checked = 0;
    for (const side of fav.sides) {
      for (const p of side.paths) {
        if (p.kind === "rua") continue;
        for (const end of [p.pts.length - 1, ...(p.kind === "entrada" ? [] : [0])]) {
          const [x, z] = p.pts[end]!;
          const on = fav.pathAt(x, z);
          if (!on || side.paths[on.path] === p) continue;
          expect(Math.abs(on.h - p.heights[end]!)).toBeLessThan(0.3);
          checked++;
        }
      }
    }
    expect(checked).toBeGreaterThan(20);
  });

  it("nenhuma casa em cima de caminho", () => {
    for (const side of fav.sides) {
      for (const h of side.houses) {
        const c = Math.cos(h.yaw);
        const s = Math.sin(h.yaw);
        for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0]] as const) {
          const x = h.x + a * (h.w / 2) * c + b * (h.d / 2) * s;
          const z = h.z - a * (h.w / 2) * s + b * (h.d / 2) * c;
          expect(fav.pathAt(x, z, -0.05)).toBeNull();
        }
        // a caixa começa abaixo do chão e a laje fica acima da porta
        expect(h.base).toBeLessThan(fav.height(h.x, h.z));
        expect(h.top - h.door).toBeGreaterThan(FAVELA.floor);
      }
    }
  });

  it("relevo igual ao dos morros na borda de fora e na frente/fundo", () => {
    const xs = [-L - FAVELA.u1, L + FAVELA.u1];
    for (const x of xs) for (let z = FAVELA.z0; z <= FAVELA.z1; z += 13) expect(fav.height(x, z)).toBeCloseTo(hill(x, z), 6);
    for (const z of [FAVELA.z0, FAVELA.z1]) for (let u = 0; u <= FAVELA.u1; u += 11) expect(fav.height(L + u, z)).toBeCloseTo(hill(L + u, z), 6);
    // fora das comunidades é o morro de sempre
    expect(fav.height(0, 600)).toBe(hill(0, 600));
  });

  it("onde se pisa: o piso do caminho fica acima do terreno afundado", () => {
    const rua = fav.sides[0]!.paths.find((p) => p.kind === "rua")!;
    const [x, z] = rua.pts[10]!;
    const on = fav.pathAt(x, z)!;
    expect(on).not.toBeNull();
    expect(fav.surface(x, z)).toBeCloseTo(on.h, 5);
    expect(fav.height(x, z)).toBeLessThan(on.h - 0.2);
    expect(fav.occupied(x, z, 0)).toBe(true);
  });
});

describe("comunidades: pedestres", () => {
  it("a rede de calçadas chega às comunidades pelas entradas", () => {
    const g = buildRoadGraph(layout);
    const before = g.walkNodes.length;
    addFavelaWalkways(g, fav);
    expect(g.walkNodes.length).toBeGreaterThan(before + 300);
    expect(g.walkAdjacent).toHaveLength(g.walkNodes.length);
    const reach = reachableWalk(g, 0);
    const hillNodes = g.walkNodes.filter((n) => n.y !== undefined);
    const reached = hillNodes.filter((n) => reach.has(n.id)).length;
    // quase todos os nós dos morros são alcançáveis a partir da cidade
    expect(reached / hillNodes.length).toBeGreaterThan(0.97);
    // o nó do morro tem a altura do piso
    const high = hillNodes.reduce((a, b) => ((b.y ?? 0) > (a.y ?? 0) ? b : a));
    expect(high.y!).toBeGreaterThan(15);
  });
});

describe("geometria mesclada", () => {
  it("quadrilátero na ordem do Babylon (face visível do lado da normal)", () => {
    const g = new Geo();
    g.quad([-1, -1, 0], [1, -1, 0], [1, 1, 0], [-1, 1, 0], [0, 0, -1], [0, 0, 1, 0, 1, 1, 0, 1]);
    // mesma ordem do plano padrão do Babylon (normal −z)
    expect(g.indices).toEqual([0, 1, 2, 0, 2, 3]);
  });

  it("caixas, prismas e barras com normais coerentes com a ordem dos triângulos", () => {
    const g = new Geo();
    g.box(3, 0, -2, 2, 3, 1.5, 0.7, undefined, { bottom: true });
    g.prism(0, 0, 0, 0.5, 1, 10, undefined, true, 0.6);
    g.beam([0, 0, 0], [2, 1, 0.5], 0.1);
    const computed: number[] = [];
    VertexData.ComputeNormals(g.positions, g.indices, computed);
    // normais calculadas pelo Babylon (pela ordem dos vértices) batem com as dadas
    for (let i = 0; i < g.normals.length; i += 3) {
      const dot = g.normals[i]! * computed[i]! + g.normals[i + 1]! * computed[i + 1]! + g.normals[i + 2]! * computed[i + 2]!;
      expect(dot).toBeGreaterThan(0.5);
    }
  });
});
