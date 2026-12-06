import { describe, expect, it } from "vitest";
import { createOrlaLayout } from "../../src/world/orla/layout";
import { createRegion } from "../../src/world/regiao/regiao";
import { createDistrictLots, lotCorners } from "../../src/world/regiao/bairros";
import { createRoadLights } from "../../src/world/regiao/postes";
import { PATIO } from "../../src/world/regiao/buildBairros";

/** Ponto dentro de um quadrilátero convexo (cantos em ordem). */
function insideQuad(c: Array<[number, number]>, x: number, z: number): boolean {
  let sign = 0;
  for (let i = 0; i < c.length; i++) {
    const [ax, az] = c[i]!;
    const [bx, bz] = c[(i + 1) % c.length]!;
    const cr = (bx - ax) * (z - az) - (bz - az) * (x - ax);
    if (Math.abs(cr) < 1e-9) continue;
    const s = Math.sign(cr);
    if (sign && s !== sign) return false;
    sign = s;
  }
  return true;
}

describe("postes de luz das vias novas (v0.9.1)", () => {
  const layout = createOrlaLayout(2026);
  const region = createRegion(layout);
  const net = region.net;
  const poles = createRoadLights(net);
  const lots = createDistrictLots(net, layout.seed);
  const byRoad = (id: string) => poles.filter((p) => p.road === id);

  it("ruas dos três bairros e a via expressa têm postes; estradas de serra não", () => {
    expect(poles.length).toBeGreaterThan(120);
    for (const id of ["cais", "armazens", "beira-mar", "direita", "ipes", "acacias", "via-oeste", "via-leste"]) expect(byRoad(id).length, id).toBeGreaterThan(3);
    for (const id of ["costao-oeste", "costao-leste", "mirante"]) expect(byRoad(id).length, id).toBe(0);
  });

  it("o pé fica fora do asfalto de qualquer via e o braço aponta para a pista", () => {
    for (const p of poles) {
      const q = net.roadAt(p.x, p.z, 40)!;
      const road = net.roads[q.r]!;
      expect(road.plan.id).toBe(p.road);
      expect(q.d).toBeGreaterThan(road.hw + 0.3);
      expect(q.d).toBeLessThan(road.hw + 1.6);
      // 2 m à frente do poste, na direção do braço, fica mais perto do eixo
      const ahead = net.roadAt(p.x + Math.sin(p.rotY) * 2, p.z + Math.cos(p.rotY) * 2, 40)!;
      expect(ahead.d).toBeLessThan(q.d - 1.5);
      // na altura da via (calçada 15 cm acima do asfalto nas ruas)
      expect(Math.abs(p.ground - q.y)).toBeLessThan(0.6);
      expect(p.y - p.ground).toBeGreaterThanOrEqual(0);
      expect(p.y - p.ground).toBeLessThanOrEqual(0.15 + 1e-9);
    }
  });

  it("nenhum poste dentro de prédio dos bairros, do pátio do porto ou perto de cruzamento", () => {
    for (const p of poles) {
      for (const l of lots) {
        if (Math.abs(l.x - p.x) > 40 || Math.abs(l.z - p.z) > 40) continue;
        expect(insideQuad(lotCorners({ ...l, w: l.w + 0.4, d: l.d + 0.4 }), p.x, p.z), `${p.road} em ${l.kind} ${l.id}`).toBe(false);
      }
      expect(p.x > PATIO.x0 && p.x < PATIO.x1 && p.z > PATIO.z0 && p.z < PATIO.z1 - 0.1).toBe(false);
      for (const j of net.junctions) expect(Math.hypot(j.x - p.x, j.z - p.z)).toBeGreaterThanOrEqual(13.9);
    }
  });

  it("espaçamento regular: postes da mesma via a mais de 15 m um do outro", () => {
    for (const id of new Set(poles.map((p) => p.road))) {
      const ps = byRoad(id);
      for (let i = 0; i < ps.length; i++)
        for (let j = i + 1; j < ps.length; j++) expect(Math.hypot(ps[i]!.x - ps[j]!.x, ps[i]!.z - ps[j]!.z), id).toBeGreaterThan(15);
    }
  });

  it("é determinístico", () => {
    expect(JSON.stringify(createRoadLights(net))).toBe(JSON.stringify(poles));
  });
});
