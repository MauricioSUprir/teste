import { describe, expect, it } from "vitest";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { ORLA_HALF_LENGTH, createOrlaLayout } from "../../src/world/orla/layout";
import { ACCESS_ROAD_OFFSET, COMMUNITIES, FAVELA, MAX_GRADE, type FavelaPathKind, createFavelaLayout } from "../../src/world/favela/layout";
import { Geo } from "../../src/world/favela/geo";
import { createRegion } from "../../src/world/regiao/regiao";
import { addFavelaWalkways, buildRoadGraph, reachableWalk } from "../../src/world/roads";

const layout = createOrlaLayout(2026);
// o relevo em volta é o da região (com as estradas), como no jogo
const region = createRegion(layout);
const hill = region.height;
const fav = createFavelaLayout(layout, hill);
const L = ORLA_HALF_LENGTH;

describe("comunidades: layout", () => {
  it("é determinístico e tem casas e caminhos em todas as comunidades", () => {
    const again = createFavelaLayout(layout, hill);
    expect(fav.sides).toHaveLength(COMMUNITIES.length);
    expect(fav.sides.map((s) => s.name)).toEqual(["Morro do Sabiá", "Comunidade da Pedra Alta", "Morro do Guindaste", "Morro do Sino"]);
    for (let s = 0; s < fav.sides.length; s++) {
      expect(fav.sides[s]!.houses.length).toBeGreaterThan(s < 2 ? 850 : 550);
      expect(again.sides[s]!.houses.length).toBe(fav.sides[s]!.houses.length);
      expect(again.sides[s]!.houses[17]).toEqual(fav.sides[s]!.houses[17]);
      const kinds = new Set(fav.sides[s]!.paths.map((p) => p.kind));
      for (const k of ["entrada", "rua", "ladeira", "beco"]) expect(kinds.has(k as FavelaPathKind)).toBe(true);
    }
  });

  it("as entradas continuam as ruas da cidade (ou a estrada de acesso) na altura do asfalto", () => {
    for (const side of fav.sides) {
      const entradas = side.paths.filter((p) => p.kind === "entrada");
      expect(entradas.length).toBeGreaterThanOrEqual(3);
      for (const p of entradas) {
        const [x, z] = p.pts[0]!;
        if (side.spec.entries === null) {
          expect(Math.abs(Math.abs(x) - L)).toBeLessThan(1e-6);
          expect(p.heights[0]).toBe(0);
          // a rua da cidade passa por ali
          expect(layout.rows.some((r) => z > r.street[0] && z < r.street[1])).toBe(true);
        } else {
          // começa em cima da beira do asfalto da estrada de acesso, na altura dela
          const road = region.net.roadAt(x, z, 12)!;
          expect(road).not.toBeNull();
          expect(road.d).toBeGreaterThan(ACCESS_ROAD_OFFSET - 2);
          expect(road.d).toBeLessThan(ACCESS_ROAD_OFFSET - 0.5);
          expect(Math.abs(p.heights[0]! - road.y)).toBeLessThan(0.05);
        }
      }
    }
  });

  it("comunidades novas: estrada de acesso no pé, longe das outras comunidades e dos bairros", () => {
    for (let i = 2; i < fav.sides.length; i++) {
      const c = fav.sides[i]!.spec;
      const r = fav.rects[i]!;
      // longe das outras (≥ 40 m) e dentro da grade do relevo (bordas na grade de 10 m)
      fav.rects.forEach((o, k) => {
        if (k === i) return;
        const gap = Math.max(o.x0 - r.x1, r.x0 - o.x1, o.z0 - r.z1, r.z0 - o.z1);
        expect(gap).toBeGreaterThanOrEqual(40);
      });
      for (const v of [r.x0, r.x1]) expect(Math.abs(((v + 850) / 10) % 1)).toBeLessThan(1e-9);
      for (const v of [r.z0, r.z1]) expect(Math.abs(((v + 4) / 10) % 1)).toBeLessThan(1e-9);
      expect(region.terrain.districtAt((r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2, 0)).toBeNull();
      // a estrada passa no pé do morro em toda a faixa
      for (let z = c.z0; z <= c.z1; z += 10) {
        const road = region.net.roadAt(c.foot - c.dir * ACCESS_ROAD_OFFSET, z, 3);
        expect(road).not.toBeNull();
      }
      // o relevo da região fica protegido (sem corte de estrada) dentro dela
      expect(region.terrain.protectedAt((r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2)).toBe(true);
      // sem paredão no alto: da última rua até 20 m além da borda o morro sobe menos de 45%
      for (let z = c.z0 + 30; z <= c.z1 - 30; z += 10) {
        const a = fav.height(c.foot + c.dir * (c.u1 - 45), z);
        const b = fav.height(c.foot + c.dir * (c.u1 + 20), z);
        expect(Math.abs(b - a) / 65).toBeLessThan(0.45);
      }
    }
  });

  it("rampas dentro do limite de cada tipo de caminho", () => {
    expect(MAX_GRADE).toEqual({ entrada: 0.1, rua: 0.12, ladeira: 0.14, beco: 0.42 });
    for (const side of fav.sides) {
      // nas comunidades novas a ladeira pode ir a 16%
      const max = { ...MAX_GRADE, ...side.spec.grade };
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

  it("casas coladas mas sem uma entrar na outra; balanço só na frente e acima da cabeça", () => {
    type Box = { x: number; z: number; hw: number; hd: number; c: number; s: number };
    const corners = (b: Box) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, k]) => [b.x + a! * b.hw * b.c + k! * b.hd * b.s, b.z - a! * b.hw * b.s + k! * b.hd * b.c] as const);
    const overlaps = (p: Box, q: Box, tol: number) => {
      for (const b of [p, q]) {
        for (const [ax, az] of [[b.c, -b.s], [b.s, b.c]] as const) {
          const proj = (o: Box) => corners(o).map(([x, z]) => x * ax + z * az);
          const pa = proj(p);
          const qa = proj(q);
          if (Math.max(...pa) - tol <= Math.min(...qa) || Math.max(...qa) - tol <= Math.min(...pa)) return false;
        }
      }
      return true;
    };
    for (const side of fav.sides) {
      const boxes: Box[] = side.houses.map((h) => ({ x: h.x, z: h.z, hw: h.w / 2, hd: h.d / 2, c: Math.cos(h.yaw), s: Math.sin(h.yaw) }));
      const cell = new Map<string, number[]>();
      boxes.forEach((b, i) => {
        const k = `${Math.floor(b.x / 16)},${Math.floor(b.z / 16)}`;
        cell.set(k, [...(cell.get(k) ?? []), i]);
      });
      let touching = 0;
      let close = 0;
      boxes.forEach((b, i) => {
        const cx = Math.floor(b.x / 16);
        const cz = Math.floor(b.z / 16);
        let near = false;
        let nearish = false;
        for (let a = cx - 1; a <= cx + 1; a++)
          for (let k = cz - 1; k <= cz + 1; k++)
            for (const j of cell.get(`${a},${k}`) ?? []) {
              if (j === i) continue;
              // 5 cm de folga: encostar pode, invadir não
              expect(overlaps(b, boxes[j]!, 0.05)).toBe(false);
              if (overlaps({ ...b, hw: b.hw + 0.3, hd: b.hd + 0.3 }, boxes[j]!, 0)) near = true;
              if (overlaps({ ...b, hw: b.hw + 1.8, hd: b.hd + 1.8 }, boxes[j]!, 0)) nearish = true;
            }
        if (near) touching++;
        if (nearish) close++;
      });
      // a maioria encosta no vizinho; o resto tem no máximo uma passagem estreita
      // do lado (nada de caixinha solta no barro)
      expect(touching / boxes.length).toBeGreaterThan(0.7);
      expect(close / boxes.length).toBeGreaterThan(0.97);
      const fronts = side.houses.filter((h) => h.front);
      expect(fronts.length).toBeGreaterThan(300);
      for (const h of side.houses) {
        if (h.over > 0) {
          expect(h.front).toBe(true);
          expect(h.over).toBeLessThanOrEqual(1.1);
          // o balanço começa no primeiro andar: passa por cima de quem anda no
          // caminho, com mais de 2,4 m livres em toda a frente da casa
          expect(h.top - h.door).toBeGreaterThan(2 * FAVELA.floor - 0.01);
          for (const a of [-1, -0.5, 0, 0.5, 1]) {
            const lx = (a * h.w) / 2;
            const lz = h.d / 2 + h.over * 0.8;
            const p = fav.pathAt(h.x + lx * Math.cos(h.yaw) + lz * Math.sin(h.yaw), h.z - lx * Math.sin(h.yaw) + lz * Math.cos(h.yaw));
            if (p) expect(h.door + FAVELA.floor - p.h).toBeGreaterThan(2.4);
          }
        }
        if (h.front) {
          // a porta dá no caminho
          const dx = h.x + Math.sin(h.yaw) * (h.d / 2 + h.step + 0.2);
          const dz = h.z + Math.cos(h.yaw) * (h.d / 2 + h.step + 0.2);
          expect(fav.pathAt(dx, dz, 0.3)).not.toBeNull();
        }
      }
    }
  });

  it("relevo igual ao dos morros na borda de fora e na frente/fundo", () => {
    const xs = [-L - FAVELA.u1, L + FAVELA.u1];
    for (const x of xs) for (let z = FAVELA.z0; z <= FAVELA.z1; z += 13) expect(fav.height(x, z)).toBeCloseTo(hill(x, z), 6);
    for (const z of [FAVELA.z0, FAVELA.z1]) for (let u = 0; u <= FAVELA.u1; u += 11) expect(fav.height(L + u, z)).toBeCloseTo(hill(L + u, z), 6);
    // comunidades novas: o mesmo no alto e nas laterais
    for (let i = 2; i < fav.sides.length; i++) {
      const c = fav.sides[i]!.spec;
      const top = c.foot + c.dir * c.u1;
      for (let z = c.z0; z <= c.z1; z += 13) expect(fav.height(top, z)).toBeCloseTo(hill(top, z), 6);
      for (const z of [c.z0, c.z1]) for (let u = 0; u <= c.u1; u += 11) expect(fav.height(c.foot + c.dir * u, z)).toBeCloseTo(hill(c.foot + c.dir * u, z), 6);
    }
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
    const inSide = (si: number) => hillNodes.filter((n) => fav.which(n.x, n.z) === si);
    // quase todos os nós das comunidades da cidade são alcançáveis a partir dela
    const cityHill = [...inSide(0), ...inSide(1)];
    expect(cityHill.filter((n) => reach.has(n.id)).length / cityHill.length).toBeGreaterThan(0.97);
    // nas comunidades novas (pé na estrada, sem calçada) a rede é dela: tudo
    // se alcança de dentro dela
    for (let si = 2; si < fav.sides.length; si++) {
      const nodes = inSide(si);
      expect(nodes.length).toBeGreaterThan(150);
      // (o primeiro nó é o começo da primeira rua de nível)
      const own = reachableWalk(g, nodes[0]!.id);
      expect(nodes.filter((n) => own.has(n.id)).length / nodes.length).toBeGreaterThan(0.97);
    }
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
