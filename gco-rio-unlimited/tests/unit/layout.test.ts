import { describe, expect, it } from "vitest";
import { buildingHeight, createOrlaLayout, pointInRect, rectsOverlap } from "../../src/world/orla/layout";

describe("layout da orla", () => {
  const L = createOrlaLayout(2026);

  it("é determinístico para a mesma semente e muda com outra", () => {
    expect(createOrlaLayout(2026)).toEqual(L);
    expect(createOrlaLayout(7).buildings.map((b) => b.floors)).not.toEqual(L.buildings.map((b) => b.floors));
  });

  it("faixas paralelas à praia são contíguas e em ordem", () => {
    const s = L.strips;
    expect(s.calcadao[0]).toBe(s.sandStart);
    expect(s.roadSea[0]).toBe(s.calcadao[1]);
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

  it("prédios da orla têm altura típica (8 a 13 andares) e ocupam a frente toda do quarteirão", () => {
    for (const b of L.buildings.filter((x) => x.facing === -1)) {
      expect(b.floors).toBeGreaterThanOrEqual(8);
      expect(b.floors).toBeLessThanOrEqual(13);
      expect(buildingHeight(b)).toBeLessThan(45);
    }
    for (const block of L.blocks) {
      const front = L.buildings.filter((b) => b.facing === -1 && b.rect.x0 >= block.x0 && b.rect.x1 <= block.x1);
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
    expect(L.kiosks.length).toBe(L.blocks.length);
    for (const k of L.kiosks) {
      expect(k.z).toBeLessThan(0);
      expect(k.z).toBeGreaterThan(L.strips.waterEdge + 30);
    }
  });
});
