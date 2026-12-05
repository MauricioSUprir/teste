import { describe, expect, it } from "vitest";
import { GROUND_MAP_AREA, sampleGroundGrid } from "../../src/render/grimeMaterials";

describe("mapa de alturas da sujeira (umidade do rodapé)", () => {
  const area = { x0: 0, x1: 60, z0: 0, z1: 30, cell: 6 } as const;

  it("cobre a área com uma célula a cada `cell` metros, nas duas pontas", () => {
    const g = sampleGroundGrid(() => 0, area);
    expect(g.w).toBe(11);
    expect(g.h).toBe(6);
    expect(g.data.length).toBe(11 * 6 * 2);
  });

  it("chão plano: a altura de cada célula e inclinação zero", () => {
    const g = sampleGroundGrid(() => 2.5, area);
    for (let k = 0; k < g.w * g.h; k++) {
      expect(g.data[k * 2]).toBe(2.5);
      expect(g.data[k * 2 + 1]).toBe(0);
    }
  });

  it("rampa: a inclinação é a do relevo (subida por metro)", () => {
    const g = sampleGroundGrid((x) => x * 0.4, area);
    const mid = 3 * g.w + 5;
    expect(g.data[mid * 2]).toBeCloseTo(12, 5);
    expect(g.data[mid * 2 + 1]).toBeCloseTo(0.4, 5);
    // nas bordas a diferença usa só um vizinho: metade
    expect(g.data[(3 * g.w) * 2 + 1]).toBeCloseTo(0.2, 5);
  });

  it("a área do jogo cobre o mapa inteiro, do aeroporto ao Centro Antigo", () => {
    expect(GROUND_MAP_AREA.x0).toBeLessThanOrEqual(-3560);
    expect(GROUND_MAP_AREA.x1).toBeGreaterThanOrEqual(1350);
    expect(GROUND_MAP_AREA.z1).toBeGreaterThanOrEqual(1150);
  });
});
