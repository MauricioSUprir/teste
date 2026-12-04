import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { PROFILES, QUALITY_LEVELS, profileFor } from "../../src/render/quality";
import { downgradeAfterCrash, lastSessionCrashed, sessionClosed, sessionForget, sessionOpen } from "../../src/platform/crashGuard";

/** Memória de vídeo aproximada das sombras (MB): mapas de profundidade de 4 bytes por cascata. */
const shadowMB = (size: number, cascades: number) => (size * size * 4 * cascades) / 1024 / 1024;

describe("qualidade no celular", () => {
  it("Ultra e Cinematográfico no celular não passam da memória de sombra e reflexo do Alto", () => {
    const high = PROFILES.high;
    for (const l of QUALITY_LEVELS) {
      const p = profileFor(l, true);
      expect(p.level).toBe(l);
      expect(p.shadowMapSize).toBeLessThanOrEqual(high.shadowMapSize);
      expect(p.shadowCascades).toBeLessThanOrEqual(high.shadowCascades);
      expect(p.envProbeSize).toBeLessThanOrEqual(high.envProbeSize);
      expect(p.viewDistance).toBeLessThanOrEqual(high.viewDistance);
      expect(shadowMB(p.shadowMapSize, p.shadowCascades)).toBeLessThanOrEqual(48);
    }
    // o Ultra sem limite gastava 256 MB só de sombra
    expect(shadowMB(PROFILES.ultra.shadowMapSize, PROFILES.ultra.shadowCascades)).toBe(256);
  });

  it("no computador o perfil não muda", () => {
    for (const l of QUALITY_LEVELS) expect(profileFor(l, false)).toBe(PROFILES[l]);
    // e os níveis até o Alto também não mudam no celular
    for (const l of ["low", "medium", "high"] as const) expect(profileFor(l, true)).toEqual(PROFILES[l]);
  });
});

describe("página que fecha sozinha", () => {
  let data: Map<string, string>;
  beforeEach(() => {
    data = new Map();
    (globalThis as { localStorage?: unknown }).localStorage = {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
    };
  });
  afterEach(() => {
    delete (globalThis as { localStorage?: unknown }).localStorage;
  });

  it("sessão aberta que não fechou conta como queda; fechada normal, não", () => {
    expect(lastSessionCrashed()).toBeNull();
    sessionOpen("ultra", "completo");
    expect(lastSessionCrashed()).toEqual({ level: "ultra", postFx: "completo" });
    sessionClosed();
    expect(lastSessionCrashed()).toBeNull();
    sessionOpen("high", "simples");
    expect(lastSessionCrashed()).toEqual({ level: "high", postFx: "simples" });
    sessionForget();
    expect(lastSessionCrashed()).toBeNull();
    // dado estragado não derruba nada
    data.set("gco.sessao", JSON.stringify({ open: true, level: "absurdo" }));
    expect(lastSessionCrashed()).toBeNull();
    data.set("gco.sessao", "{");
    expect(lastSessionCrashed()).toBeNull();
  });

  it("depois de cair, desce para a qualidade automática do aparelho ou um nível abaixo", () => {
    // iPhone (automático = Médio) caiu no Ultra: volta para o automático
    expect(downgradeAfterCrash("ultra", "completo", "medium")).toEqual({ quality: "auto", postFx: "completo", level: "medium" });
    expect(downgradeAfterCrash("cinematic", "completo", "medium")).toEqual({ quality: "auto", postFx: "completo", level: "medium" });
    // caiu no próprio automático: um nível abaixo, fixo
    expect(downgradeAfterCrash("medium", "completo", "medium")).toEqual({ quality: "low", postFx: "completo", level: "low" });
    // computador (automático = Alto) caiu no Cinematográfico: volta para o automático (Alto)
    expect(downgradeAfterCrash("cinematic", "completo", "high")).toEqual({ quality: "auto", postFx: "completo", level: "high" });
    // computador fraco (automático = Baixo) caiu no Médio: Baixo automático
    expect(downgradeAfterCrash("medium", "completo", "low")).toEqual({ quality: "auto", postFx: "completo", level: "low" });
    // no Baixo, os efeitos de imagem ficam mais leves até desligar
    expect(downgradeAfterCrash("low", "completo", "medium")).toEqual({ quality: "low", postFx: "simples", level: "low" });
    expect(downgradeAfterCrash("low", "simples", "medium")).toEqual({ quality: "low", postFx: "desligado", level: "low" });
    expect(downgradeAfterCrash("low", "desligado", "medium")).toBeNull();
  });

  it("quedas seguidas chegam ao mais leve em poucas tentativas", () => {
    let level: (typeof QUALITY_LEVELS)[number] = "cinematic";
    let fx: "completo" | "simples" | "desligado" = "completo";
    let tries = 0;
    for (; tries < 10; tries++) {
      const d = downgradeAfterCrash(level, fx, "medium");
      if (!d) break;
      level = d.level;
      fx = d.postFx;
    }
    expect(level).toBe("low");
    expect(fx).toBe("desligado");
    expect(tries).toBeLessThanOrEqual(4);
  });
});
