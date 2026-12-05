import { describe, expect, it } from "vitest";
import { createRng } from "../../src/core/math";
import { Weather, WEATHER_PRESETS, advanceHour, formatClock } from "../../src/world/sky-time";

describe("relógio do jogo", () => {
  it("um dia de 24 min reais: 1 min real = 1 h de jogo; vira a meia-noite", () => {
    expect(advanceHour(9, 60, 24)).toBeCloseTo(10, 6);
    expect(advanceHour(23.5, 60, 24)).toBeCloseTo(0.5, 6);
    expect(advanceHour(9, 600, 0)).toBe(9); // parado
  });
  it("formata o relógio", () => {
    expect(formatClock(7.75)).toBe("07:45");
    expect(formatClock(0)).toBe("00:00");
    expect(formatClock(23.999)).toBe("23:59");
  });
});

describe("clima", () => {
  it("transição suave até o alvo, chão molha com chuva e seca devagar", () => {
    const w = new Weather(createRng(1).next, false, "limpo");
    w.set("chuva");
    for (let t = 0; t < 120; t++) w.update(1);
    expect(w.params.rain).toBeCloseTo(WEATHER_PRESETS.chuva.rain, 1);
    expect(w.params.wet).toBeGreaterThan(0.9);
    w.set("limpo");
    for (let t = 0; t < 60; t++) w.update(1);
    expect(w.params.rain).toBeLessThan(0.05);
    expect(w.params.wet).toBeGreaterThan(0.5); // ainda molhado: seca em minutos
    for (let t = 0; t < 400; t++) w.update(1);
    expect(w.params.wet).toBe(0);
  });
  it("modo automático troca de clima com o tempo e só passa por estados válidos", () => {
    const w = new Weather(createRng(7).next, true, "limpo");
    const seen = new Set<string>();
    for (let t = 0; t < 6 * 3600; t++) {
      w.update(1);
      seen.add(w.kind);
    }
    expect(seen.size).toBeGreaterThanOrEqual(3);
    for (const v of Object.values(w.params)) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1.0001);
    }
  });
});

describe("troca imediata de clima (configurações e testes)", () => {
  it("chuva já começa com o chão molhado; céu limpo, seco", () => {
    const w = new Weather(createRng(3).next, false, "limpo");
    w.set("chuva", true);
    expect(w.params.wet).toBe(1);
    expect(w.params.rain).toBe(WEATHER_PRESETS.chuva.rain);
    w.set("limpo", true);
    expect(w.params.wet).toBe(0);
    expect(w.params.cloud).toBe(WEATHER_PRESETS.limpo.cloud);
  });
});
