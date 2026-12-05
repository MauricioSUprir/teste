import { describe, expect, it } from "vitest";
import { CLUTTER_OFFSETS, type ClutterPole, streetClutter } from "../../src/world/orla/clutter";

const poles = (n: number, over: Partial<ClutterPole> = {}): ClutterPole[] =>
  Array.from({ length: n }, (_, i) => ({ x: i * 30, y: 3.15, z: 10, ground: 3, rotY: 0, ...over }));

describe("miudezas da calçada (lixeira, sacos, bueiro)", () => {
  it("o mesmo sorteio dá sempre as mesmas miudezas", () => {
    expect(streetClutter(poles(40), 7)).toEqual(streetClutter(poles(40), 7));
  });

  it("acostamento (sem calçada): nada", () => {
    const c = streetClutter(poles(40, { y: 3 }), 7);
    expect(c.bins.length + c.bags.length + c.drains.length).toBe(0);
  });

  it("muitos postes ganham alguma coisa, mas não todos", () => {
    const c = streetClutter(poles(200), 7);
    expect(c.drains.length).toBeGreaterThan(100);
    expect(c.drains.length).toBeLessThan(200);
    expect(c.bins.length).toBeGreaterThan(70);
    expect(c.bins.length).toBeLessThan(150);
    expect(c.bags.length).toBeGreaterThan(60);
  });

  it("bueiro no asfalto à frente do poste; lixeira na calçada, ao lado", () => {
    // braço apontando para +z (rotY 0): a rua fica em +z, a calçada corre em x
    const c = streetClutter(poles(200), 3);
    for (const d of c.drains) {
      expect(d.z).toBeCloseTo(10 + CLUTTER_OFFSETS.drain, 6);
      expect(d.y).toBeCloseTo(3.012, 6);
    }
    for (const b of c.bins) {
      expect(b.z).toBeCloseTo(10, 6);
      expect(Math.abs(b.x - Math.round(b.x / 30) * 30)).toBeCloseTo(CLUTTER_OFFSETS.bin, 6);
      expect(b.y).toBe(3.15);
    }
    // sacos na calçada (atrás do poste, longe da rua)
    for (const s of c.bags) {
      expect(s.z).toBeLessThan(10);
      expect(s.y).toBe(3.15);
      expect(s.scale).toBeGreaterThanOrEqual(0.75);
      expect(s.scale).toBeLessThanOrEqual(1.25);
    }
  });

  it("um poste sem calçada no meio não muda o sorteio dos outros", () => {
    const a = poles(10);
    const b = a.map((p, i) => (i === 4 ? { ...p, y: p.ground } : p));
    const ca = streetClutter(a, 11);
    const cb = streetClutter(b, 11);
    const far = (it: { x: number }) => Math.abs(it.x - 120) > 5;
    expect(cb.bins.filter(far)).toEqual(ca.bins.filter(far));
    expect(cb.drains.filter(far)).toEqual(ca.drains.filter(far));
  });
});
