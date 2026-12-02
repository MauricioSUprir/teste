import { describe, expect, it } from "vitest";
import { BUILDING_STYLES, buildingHeight, createHillHeight, createOrlaLayout, pointInRect, rectsOverlap, sandHeightAt } from "../../src/world/orla/layout";

describe("layout da orla", () => {
  const L = createOrlaLayout(2026);

  it("é determinístico para a mesma semente e muda com outra", () => {
    expect(createOrlaLayout(2026)).toEqual(L);
    expect(createOrlaLayout(7).buildings.map((b) => b.floors)).not.toEqual(L.buildings.map((b) => b.floors));
  });

  it("faixas paralelas à praia são contíguas e em ordem", () => {
    const s = L.strips;
    expect(s.calcadao[0]).toBe(s.sandStart);
    expect(s.bikeLane[0]).toBe(s.calcadao[1]);
    expect(s.roadSea[0]).toBe(s.bikeLane[1]);
    expect(s.median[0]).toBe(s.roadSea[1]);
    expect(s.roadCity[0]).toBe(s.median[1]);
    expect(s.sidewalkCity[0]).toBe(s.roadCity[1]);
    expect(s.blocks[0]).toBe(s.sidewalkCity[1]);
    expect(s.backStreet[0]).toBe(s.blocks[1]);
  });

  it("prédios não se sobrepõem e ficam dentro dos quarteirões", () => {
    expect(L.buildings.length).toBeGreaterThan(40);
    for (let i = 0; i < L.buildings.length; i++) {
      const a = L.buildings[i]!;
      expect(L.blocks.some((b) => a.rect.x0 >= b.x0 - 1e-6 && a.rect.x1 <= b.x1 + 1e-6 && a.rect.z0 >= b.z0 - 1e-6 && a.rect.z1 <= b.z1 + 1e-6)).toBe(true);
      for (let j = i + 1; j < L.buildings.length; j++) expect(rectsOverlap(a.rect, L.buildings[j]!.rect)).toBe(false);
    }
  });

  const rowOf = (b: { rect: { z0: number } }) => L.rows.find((r) => b.rect.z0 >= r.blocks[0] - 1e-6 && b.rect.z0 <= r.blocks[1])!;

  it("prédios da orla têm altura típica (8 a 13 andares) e ocupam a frente toda do quarteirão", () => {
    for (const b of L.buildings.filter((x) => x.facing === -1 && rowOf(x).kind === "orla")) {
      expect(b.floors).toBeGreaterThanOrEqual(8);
      expect(b.floors).toBeLessThanOrEqual(13);
      expect(buildingHeight(b)).toBeLessThan(45);
    }
    for (const block of L.blocks) {
      const front = L.buildings.filter((b) => b.facing === -1 && b.rect.x0 >= block.x0 && b.rect.x1 <= block.x1 && b.rect.z0 >= block.z0 && b.rect.z1 <= block.z1);
      const covered = front.reduce((s, b) => s + (b.rect.x1 - b.rect.x0), 0);
      expect(covered).toBeCloseTo(block.x1 - block.x0, 3);
    }
  });

  it("ruas transversais não cortam quarteirões", () => {
    for (const st of L.crossStreets) for (const b of L.blocks) expect(rectsOverlap(st, b)).toBe(false);
  });

  it("o ponto inicial está no calçadão, fora de prédios", () => {
    const { x, z } = L.spawn;
    expect(z).toBeGreaterThanOrEqual(L.strips.calcadao[0]);
    expect(z).toBeLessThanOrEqual(L.strips.calcadao[1]);
    expect(L.buildings.some((b) => pointInRect(x, z, b.rect))).toBe(false);
  });

  it("quiosques ficam na areia, perto do calçadão", () => {
    expect(L.kiosks.length).toBe(L.blocks.filter((b) => b.row === 0).length);
    for (const k of L.kiosks) {
      expect(k.z).toBeLessThan(0);
      expect(k.z).toBeGreaterThan(L.strips.waterEdge + 30);
    }
  });

  it("guarda-sóis ficam na areia, sem encostar nos quiosques nem uns nos outros", () => {
    expect(L.umbrellas.length).toBeGreaterThan(30);
    for (const u of L.umbrellas) {
      expect(u.z).toBeLessThan(-5);
      expect(u.z).toBeGreaterThan(L.strips.waterEdge + 10);
      for (const k of L.kiosks) expect(Math.hypot(u.x - k.x, u.z - k.z)).toBeGreaterThanOrEqual(6);
    }
    for (let i = 0; i < L.umbrellas.length; i++)
      for (let j = i + 1; j < L.umbrellas.length; j++)
        expect(Math.hypot(L.umbrellas[i]!.x - L.umbrellas[j]!.x, L.umbrellas[i]!.z - L.umbrellas[j]!.z)).toBeGreaterThanOrEqual(3.2);
  });

  it("árvores de calçada não caem na pista nem dentro de prédios", () => {
    expect(L.sidewalkTrees.length).toBeGreaterThan(20);
    for (const t of L.sidewalkTrees) {
      expect(L.buildings.some((b) => pointInRect(t.x, t.z, b.rect))).toBe(false);
      const onAvenue = t.z >= L.strips.sidewalkCity[0] && t.z <= L.strips.sidewalkCity[1];
      const onCrossSidewalk = L.crossStreets.some((s) => (t.x >= s.x0 && t.x <= s.x0 + 3) || (t.x >= s.x1 - 3 && t.x <= s.x1));
      const onStreetSidewalk = L.rows.some((r) => (t.z >= r.street[0] && t.z <= r.street[0] + 3) || (t.z >= r.street[1] - 3 && t.z <= r.street[1]));
      expect(onAvenue || onCrossSidewalk || onStreetSidewalk).toBe(true);
    }
  });

  it("estilos, letreiros e recuos são válidos", () => {
    for (const b of L.buildings) {
      expect(BUILDING_STYLES).toContain(b.style);
      expect(b.setbackFloors).toBeLessThan(b.floors);
      if (b.pilotis) expect(b.shopSign).toBe(-1);
    }
    expect(new Set(L.buildings.map((b) => b.style)).size).toBeGreaterThanOrEqual(4);
  });

  it("relevo: areia desce até o mar e o morro começa plano atrás da cidade", () => {
    expect(sandHeightAt(5)).toBeCloseTo(0.15);
    expect(sandHeightAt(-10)).toBeGreaterThan(sandHeightAt(-50));
    expect(sandHeightAt(-60)).toBeLessThan(-0.42); // abaixo do nível da água
    const hill = createHillHeight(L.seed, L.cityEnd);
    expect(Math.abs(hill(0, L.cityEnd + 2))).toBeLessThan(0.5);
    expect(hill(0, L.cityEnd + 300)).toBeGreaterThan(20);
    // laterais da cidade também têm morro; dentro dela o terreno fica abaixo do chão
    expect(hill(-300 - 220, 150)).toBeGreaterThan(15);
    expect(hill(300 + 220, 250)).toBeGreaterThan(15);
    for (const [x, z] of [[0, 100], [-250, 300], [250, 50]] as const) expect(hill(x, z)).toBeLessThan(0);
  });

  it("bairro em grade: fileiras contíguas atrás da orla, cidade bem maior que a orla", () => {
    expect(L.rows.length).toBe(4);
    expect(L.rows[0]!.street).toEqual(L.strips.backStreet);
    for (let i = 1; i < L.rows.length; i++) {
      expect(L.rows[i]!.blocks[0]).toBe(L.rows[i - 1]!.street[1]);
      expect(L.rows[i]!.street[0]).toBe(L.rows[i]!.blocks[1]);
      expect(L.rows[i]!.street[1] - L.rows[i]!.street[0]).toBe(14);
    }
    expect(L.cityEnd).toBe(L.rows.at(-1)!.street[1]);
    expect(L.cityEnd - L.strips.backStreet[1]).toBeGreaterThan(200);
    expect(L.bounds.z1).toBe(L.cityEnd);
    expect(L.blocks.length).toBe(L.rows.length * L.blocks.filter((b) => b.row === 0).length);
    for (const st of L.crossStreets) expect(st.z1).toBe(L.cityEnd);
    expect(new Set(L.rows.map((r) => r.streetName)).size).toBe(L.rows.length);
    expect(L.crossStreetNames.length).toBe(L.crossStreets.length);
  });

  it("o bairro fica mais baixo subindo para o morro e todo quarteirão tem prédios nas duas frentes", () => {
    const maxFloors = (kind: string) => Math.max(...L.buildings.filter((b) => rowOf(b).kind === kind).map((b) => b.floors));
    expect(maxFloors("orla")).toBeGreaterThan(maxFloors("residencial"));
    expect(maxFloors("residencial")).toBeGreaterThan(maxFloors("encosta"));
    expect(maxFloors("encosta")).toBeLessThanOrEqual(4);
    for (const block of L.blocks) {
      for (const facing of [-1, 1]) {
        const side = L.buildings.filter((b) => b.facing === facing && b.rect.x0 >= block.x0 && b.rect.x1 <= block.x1 && b.rect.z0 >= block.z0 && b.rect.z1 <= block.z1);
        expect(side.reduce((s, b) => s + (b.rect.x1 - b.rect.x0), 0)).toBeCloseTo(block.x1 - block.x0, 3);
        // sobra pátio no miolo do quarteirão
        for (const b of side) expect(b.rect.z1 - b.rect.z0).toBeLessThanOrEqual((block.z1 - block.z0 - 6) / 2 + 1e-6);
      }
    }
  });

  it("postes e faixas de pedestres ficam fora dos prédios e dentro das ruas", () => {
    for (const p of L.streetLights) expect(L.buildings.some((b) => pointInRect(p.x, p.z, b.rect))).toBe(false);
    for (const p of L.streetLights) expect(L.blocks.some((b) => pointInRect(p.x, p.z, b))).toBe(false);
    for (const r of L.crosswalkStripes) {
      const cx = (r.x0 + r.x1) / 2;
      const cz = (r.z0 + r.z1) / 2;
      expect(L.blocks.some((b) => pointInRect(cx, cz, b))).toBe(false);
    }
  });
});
