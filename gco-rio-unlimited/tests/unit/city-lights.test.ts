import { describe, expect, it } from "vitest";
import { cullLights, lightBudget } from "../../src/world/orla/lightCull";
import { createOrlaLayout } from "../../src/world/orla/layout";

describe("orçamento de luzes da cidade", () => {
  it("no Baixo não há luz por poste; perfis maiores acendem mais e mais longe", () => {
    expect(lightBudget("low")).toBeNull();
    const m = lightBudget("medium")!;
    const h = lightBudget("high")!;
    const u = lightBudget("ultra")!;
    expect(m.cap).toBeLessThan(h.cap);
    expect(h.cap).toBeLessThan(u.cap);
    expect(m.radius).toBeLessThan(h.radius);
    expect(h.radius).toBeLessThan(u.radius);
    expect(lightBudget("cinematic")).toEqual(u);
  });
});

describe("escolha das luzes acesas perto da câmera", () => {
  const budget = { radius: 100, cap: 3, fade: 20 };

  it("acende as próximas inteiras, apaga as de fora do raio, com degradê na borda", () => {
    const xs = [0, 10, 85, 150];
    const zs = [0, 0, 0, 0];
    const out = new Float32Array(4);
    const lit = cullLights(xs, zs, 0, 0, budget, out);
    expect(lit).toBe(3);
    expect(out[0]).toBe(1);
    expect(out[1]).toBe(1);
    expect(out[2]).toBeCloseTo(0.75, 5); // 15 m antes do limite, degradê de 20 m
    expect(out[3]).toBe(0);
  });

  it("com luzes demais, só as mais próximas ficam acesas (e o limite encolhe sem saltos)", () => {
    const xs = [5, 10, 20, 30, 40, 50];
    const zs = new Array(6).fill(0);
    const out = new Float32Array(6);
    const lit = cullLights(xs, zs, 0, 0, budget, out);
    expect(lit).toBeLessThanOrEqual(budget.cap);
    // a primeira que fica de fora (30 m) tem peso zero; antes dela, degradê
    expect(out[3]).toBe(0);
    expect(out[4]).toBe(0);
    expect(out[0]).toBe(1);
    expect(out[2]).toBeCloseTo(0.5, 5);
    for (let i = 1; i < 6; i++) expect(out[i]!).toBeLessThanOrEqual(out[i - 1]!);
  });

  it("na orla de verdade, nenhum ponto da avenida fica sem poste aceso por perto", () => {
    const layout = createOrlaLayout();
    const xs = layout.streetLights.map((l) => l.x);
    const zs = layout.streetLights.map((l) => l.z);
    const out = new Float32Array(xs.length);
    const b = lightBudget("medium")!;
    for (let x = -280; x <= 280; x += 20) {
      const lit = cullLights(xs, zs, x, layout.strips.sidewalkCity[0], b, out);
      expect(lit).toBeGreaterThanOrEqual(4);
      expect(lit).toBeLessThanOrEqual(b.cap);
    }
  });
});
