import { describe, expect, it } from "vitest";
import { ORLA_HALF_LENGTH, createHillHeight, createOrlaLayout } from "../../src/world/orla/layout";
import { FAVELA } from "../../src/world/favela/layout";
import { createRegionTerrain } from "../../src/world/regiao/terreno";
import { buildRegionNetwork } from "../../src/world/regiao/rede";
import { DISTRICTS, ROAD_CLASS, ROAD_PLANS, districtY } from "../../src/world/regiao/plano";
import { curveRadii, sampleAt } from "../../src/world/regiao/spline";

const layout = createOrlaLayout(2026);
const hill = createHillHeight(layout.seed, layout.cityEnd);
const terrain = createRegionTerrain(hill, layout.seed);
const net = buildRegionNetwork(terrain);
const L = ORLA_HALF_LENGTH;

describe("relevo da região", () => {
  it("nas comunidades o relevo é o morro antigo, sem mudança", () => {
    for (const sx of [-1, 1]) {
      for (let u = 0; u <= FAVELA.u1; u += 10) {
        for (let z = FAVELA.z0; z <= FAVELA.z1; z += 10) {
          const x = sx * (L + u);
          expect(net.height(x, z)).toBeCloseTo(hill(x, z), 6);
        }
      }
    }
  });

  it("as faixas protegidas batem com as comunidades e a cidade", () => {
    expect(terrain.protectedAt(-L - FAVELA.u1 + 0.1, FAVELA.z0 + 0.1)).toBe(true);
    expect(terrain.protectedAt(L + FAVELA.u1 - 0.1, FAVELA.z1 - 0.1)).toBe(true);
    expect(terrain.protectedAt(0, layout.cityEnd - 0.1)).toBe(true);
    expect(terrain.protectedAt(L + FAVELA.u1 + 1, 200)).toBe(false);
    expect(terrain.protectedAt(0, layout.cityEnd + 1)).toBe(false);
  });

  it("o porto e o centro ficam na beira do mar; longe da costa é mar fundo", () => {
    const porto = DISTRICTS.find((d) => d.id === "porto")!;
    const centro = DISTRICTS.find((d) => d.id === "centro")!;
    expect(terrain.natural(-1000, -30)).toBeGreaterThan(1.5);
    expect(terrain.natural(-1000, -60)).toBeLessThan(-8);
    expect(terrain.natural(1100, -60)).toBeLessThan(-8);
    expect(terrain.natural(-1000, 200)).toBeCloseTo(porto.y0 - 0.35, 3);
    expect(terrain.natural(1100, 300)).toBeCloseTo(districtY(centro, 300) - 0.35, 3);
  });
});

describe("estradas da região", () => {
  it("rampa de cada via dentro do limite do tipo", () => {
    for (const r of net.roads) {
      const max = r.plan.maxGrade ?? ROAD_CLASS[r.plan.cls].maxGrade;
      for (let i = 1; i < r.pts.length; i++) {
        const g = Math.abs(r.y[i]! - r.y[i - 1]!) / (r.s[i]! - r.s[i - 1]!);
        expect(g, `${r.plan.id} em s=${r.s[i]!.toFixed(0)}`).toBeLessThanOrEqual(max + 0.005);
      }
    }
  });

  it("curvas: cotovelos do mirante com raio de pelo menos 14 m; via expressa sem curva fechada", () => {
    const min = (id: string) => Math.min(...curveRadii(net.roads.find((r) => r.plan.id === id)!.pts, 2));
    expect(min("mirante")).toBeGreaterThan(14);
    expect(min("mirante")).toBeLessThan(25); // tem curva fechada de verdade
    expect(min("costao-oeste")).toBeGreaterThan(30);
    expect(min("costao-leste")).toBeGreaterThan(30);
    expect(min("via-oeste")).toBeGreaterThan(120);
    expect(min("via-leste")).toBeGreaterThan(120);
    // estrada comprida: a via expressa passa de 2 km somando os dois lados
    const len = (id: string) => net.roads.find((r) => r.plan.id === id)!.s.at(-1)!;
    expect(len("via-oeste") + len("via-leste")).toBeGreaterThan(2200);
    expect(len("mirante")).toBeGreaterThan(1200);
  });

  it("ligações com a cidade ficam na altura do asfalto (0 m)", () => {
    const city = net.junctions.filter((j) => j.city);
    expect(city).toHaveLength(3);
    for (const j of city) expect(j.y).toBe(0);
    const pts = city.map((j) => [Math.round(j.x), Math.round(j.z)]).sort((a, b) => a[0]! - b[0]!);
    expect(pts).toEqual([[-298, 22], [71, 336], [298, 22]]);
  });

  it("vias só se tocam nos encontros (e uma via não encosta nela mesma)", () => {
    const roads = net.roads;
    for (let a = 0; a < roads.length; a++) {
      const A = roads[a]!;
      for (let b = a; b < roads.length; b++) {
        const B = roads[b]!;
        const gap = A.hw + A.sidewalk + B.hw + B.sidewalk;
        for (let i = 0; i < A.pts.length; i += 2) {
          for (let k = b === a ? i + 1 : 0; k < B.pts.length; k += 2) {
            if (a === b && Math.abs(A.s[i]! - B.s[k]!) < 90) continue;
            const [ax, az] = A.pts[i]!;
            const [bx, bz] = B.pts[k]!;
            if (Math.hypot(ax - bx, az - bz) >= gap) continue;
            // perto: precisa ser na volta de um encontro comum
            const shared = net.junctions.some(
              (j) => j.members.some((m) => m.r === a) && j.members.some((m) => m.r === b) && Math.hypot(j.x - ax, j.z - az) < gap + 30,
            );
            expect(shared, `${A.plan.id} s=${A.s[i]!.toFixed(0)} encosta em ${B.plan.id} s=${B.s[k]!.toFixed(0)}`).toBe(true);
          }
        }
      }
    }
  });

  it("ruas dos bairros ficam dentro do bairro, na altura do plano dele", () => {
    for (const r of net.roads.filter((r) => r.district)) {
      const d = r.district!;
      r.pts.forEach(([x, z], i) => {
        expect(x >= d.x0 && x <= d.x1 && z >= d.z0 && z <= d.z1, `${r.plan.id} (${x.toFixed(0)}, ${z.toFixed(0)}) fora de ${d.name}`).toBe(true);
        expect(r.y[i]).toBeCloseTo(districtY(d, z), 6);
      });
    }
  });

  it("relevo acompanha a via: no asfalto fica logo abaixo; nos encontros todas as vias têm a mesma altura", () => {
    for (const r of net.roads) {
      for (let i = 0; i < r.pts.length; i += 5) {
        const [x, z] = r.pts[i]!;
        if (terrain.protectedAt(x, z)) continue;
        const h = net.height(x, z);
        expect(h, `${r.plan.id} s=${r.s[i]!.toFixed(0)}`).toBeLessThanOrEqual(r.y[i]! - 0.2);
        expect(h).toBeGreaterThan(r.y[i]! - 0.6);
      }
    }
    for (const j of net.junctions) {
      for (const m of j.members) {
        const r = net.roads[m.r]!;
        expect(sampleAt(r.s, r.y, m.s), `${r.plan.id} no encontro ${j.id}`).toBeCloseTo(j.y, 1);
      }
    }
  });

  it("toda via do plano existe na rede, com nome", () => {
    expect(net.roads).toHaveLength(ROAD_PLANS.length);
    for (const r of net.roads) expect(r.plan.name.length).toBeGreaterThan(3);
    // rotatória: um encontro para cada braço (mirante, duas vias, jardim)
    const ring = net.roads.findIndex((r) => r.plan.cls === "anel");
    expect(net.junctions.filter((j) => j.members.some((m) => m.r === ring))).toHaveLength(4);
  });
});
