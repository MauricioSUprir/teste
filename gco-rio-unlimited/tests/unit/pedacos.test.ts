import { describe, expect, it } from "vitest";
import { ChunkCuller, FOG_CUT_FACTOR, boxDistance, cellGroups, chunkLevel, detailRanges } from "../../src/world/pedacos";
import { PROFILES, QUALITY_LEVELS } from "../../src/render/quality";

class Fake {
  on = true;
  calls = 0;
  setEnabled(v: boolean): void {
    this.on = v;
    this.calls++;
  }
}

describe("pedaços do mapa (v0.9.1)", () => {
  it("distância até o retângulo no chão", () => {
    const b = { x0: 0, x1: 10, z0: 0, z1: 20 };
    expect(boxDistance(b, 5, 5)).toBe(0);
    expect(boxDistance(b, -3, 5)).toBe(3);
    expect(boxDistance(b, 13, 24)).toBeCloseTo(5);
  });

  it("nível pela distância, com folga na fronteira (não pisca)", () => {
    // longe o bastante: muda
    expect(chunkLevel(50, 100, 300, 0)).toBe(0);
    expect(chunkLevel(120, 100, 300, 0)).toBe(1);
    expect(chunkLevel(400, 100, 300, 1)).toBe(2);
    // logo depois do limite: fica como estava
    expect(chunkLevel(103, 100, 300, 0)).toBe(0);
    expect(chunkLevel(97, 100, 300, 1)).toBe(1);
    expect(chunkLevel(305, 100, 300, 1)).toBe(1);
    expect(chunkLevel(295, 100, 300, 2)).toBe(2);
    // de escondido direto para perto (teleporte)
    expect(chunkLevel(10, 100, 300, 2)).toBe(0);
  });

  it("distâncias por perfil: névoa só no Baixo, e o Baixo é o mais curto", () => {
    const low = detailRanges("low", PROFILES.low.viewDistance);
    expect(low.fogCut).toBeCloseTo(PROFILES.low.viewDistance * FOG_CUT_FACTOR);
    // com a névoa EXP2 de densidade 1,15/alcance, no corte sobra menos de 0,2% da cor
    expect(Math.exp(-((1.15 * FOG_CUT_FACTOR) ** 2))).toBeLessThan(0.002);
    for (const q of QUALITY_LEVELS) {
      const r = detailRanges(q, PROFILES[q].viewDistance);
      if (q !== "low") expect(r.fogCut).toBe(Infinity);
      expect(r.treeNear).toBeLessThan(r.trunkFar);
      expect(r.trunkFar).toBeLessThanOrEqual(r.fogCut);
      expect(r.smallFar).toBeLessThanOrEqual(r.fogCut);
      expect(r.treeNear).toBeGreaterThanOrEqual(low.treeNear);
    }
  });

  it("agrupa por célula da grade, sem perder nem repetir pontos", () => {
    const xs = [1, 5, 250, 260, -10, 199];
    const zs = [1, 2, 3, 4, 5, 6];
    const g = cellGroups(xs, zs, 200);
    expect(g.map((c) => c.items)).toEqual([[0, 1, 5], [2, 3], [4]]);
    expect(g[0]!.box).toEqual({ x0: 1, x1: 199, z0: 1, z1: 6 });
    const all = g.flatMap((c) => c.items).sort((a, b) => a - b);
    expect(all).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it("liga a versão completa perto, a simples longe e nada além do limite", () => {
    const c = new ChunkCuller();
    const full = new Fake();
    const simple = new Fake();
    const trunk = new Fake();
    c.add({ x0: 0, x1: 10, z0: 0, z1: 10 }, { full: [full], simple: [simple] }, 500, 100);
    c.add({ x0: 0, x1: 10, z0: 0, z1: 10 }, { both: [trunk] }, 200);
    c.update(5, 5);
    expect([full.on, simple.on, trunk.on]).toEqual([true, false, true]);
    c.update(5, 260);
    expect([full.on, simple.on, trunk.on]).toEqual([false, true, false]);
    expect(c.stats()).toEqual({ chunks: 2, full: 0, simple: 1, hidden: 1 });
    c.update(5, 800);
    expect([full.on, simple.on, trunk.on]).toEqual([false, false, false]);
    // sem mudança de nível, não mexe nas malhas
    const before = full.calls;
    c.update(5, 820);
    expect(full.calls).toBe(before);
    c.update(5, 5);
    expect([full.on, simple.on, trunk.on]).toEqual([true, false, true]);
  });

  it("pedaço que nunca muda (sem limite) não entra na lista", () => {
    const c = new ChunkCuller();
    c.add({ x0: 0, x1: 1, z0: 0, z1: 1 }, { both: [new Fake()] }, Infinity);
    expect(c.count).toBe(0);
  });
});
