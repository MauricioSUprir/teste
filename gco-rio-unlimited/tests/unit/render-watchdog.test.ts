import { describe, expect, it } from "vitest";
import {
  RenderWatchdog,
  WATCH_BLANK_TO_ACT,
  WATCH_FOR_S,
  WATCH_GRACE_S,
  WATCH_OK_TO_CONFIRM,
  WATCH_SAMPLE_S,
  describeSetup,
  fallbackPlan,
  pixelsLookBlank,
  type RenderSetup,
} from "../../src/render/RenderWatchdog";
import { sanitizeSettings } from "../../src/core/settings";

const px = (...rgba: number[]) => new Uint8Array(rgba);

describe("pixelsLookBlank", () => {
  it("transparente ou preto absoluto em tudo = vazio", () => {
    expect(pixelsLookBlank(px(0, 0, 0, 0, 0, 0, 0, 0))).toBe(true);
    expect(pixelsLookBlank(px(0, 0, 0, 255, 0, 0, 0, 255))).toBe(true);
    // cor do fundo da página aparecendo através da tela transparente
    expect(pixelsLookBlank(px(12, 20, 15, 0, 3, 1, 2, 0))).toBe(true);
  });
  it("qualquer pixel de cena (mesmo escuro, de noite) = não vazio", () => {
    expect(pixelsLookBlank(px(0, 0, 0, 255, 1, 2, 3, 255))).toBe(false);
    expect(pixelsLookBlank(px(140, 180, 220, 255, 0, 0, 0, 0))).toBe(false);
  });
  it("leitura que falhou (valor inicial 7) não conta como vazia", () => {
    expect(pixelsLookBlank(new Uint8Array(400).fill(7))).toBe(false);
    expect(pixelsLookBlank(new Uint8Array(0))).toBe(false);
  });
});

describe("fallbackPlan", () => {
  const s = (quality: RenderSetup["quality"], postFx: RenderSetup["postFx"]): RenderSetup => ({ quality, postFx });
  it("Médio completo: simples, sem efeitos, Baixo simples, Baixo sem efeitos", () => {
    expect(fallbackPlan(s("medium", "completo"))).toEqual([s("medium", "simples"), s("medium", "desligado"), s("low", "simples"), s("low", "desligado")]);
  });
  it("Baixo completo: só tira efeitos", () => {
    expect(fallbackPlan(s("low", "completo"))).toEqual([s("low", "simples"), s("low", "desligado")]);
  });
  it("nunca liga mais efeitos do que o jogador tinha", () => {
    expect(fallbackPlan(s("medium", "desligado"))).toEqual([s("low", "desligado")]);
    expect(fallbackPlan(s("low", "desligado"))).toEqual([]);
  });
  it("descrição simples para o aviso", () => {
    expect(describeSetup(s("low", "simples"))).toBe("qualidade Baixo, efeitos de imagem simples");
  });
});

/** Roda o vigia em quadros de 0,1 s; `blank(setup)` diz se a imagem fica vazia com aquela configuração. */
function simulate(start: RenderSetup, blank: (s: RenderSetup) => boolean, seconds: number) {
  const log: string[] = [];
  let cur = start;
  const w = new RenderWatchdog({
    apply: (s, n) => {
      cur = s;
      log.push(`tenta ${n}: ${describeSetup(s)}`);
    },
    recovered: (s) => log.push(`voltou: ${describeSetup(s)}`),
    gaveUp: () => log.push("desistiu"),
  });
  w.start(start);
  for (let t = 0; t < seconds; t += 0.1) w.frame(0.1, () => blank(cur));
  return { log, w };
}

describe("RenderWatchdog", () => {
  const medium: RenderSetup = { quality: "medium", postFx: "completo" };

  it("imagem normal: não mexe em nada e para de ler pixels", () => {
    const { log, w } = simulate(medium, () => false, 60);
    expect(log).toEqual([]);
    expect(w.watching).toBe(false);
    expect(w.samples).toBeLessThan(15);
  });

  it("espera os efeitos compilarem: vazio só no começo não conta", () => {
    let t = 0;
    const w = new RenderWatchdog({ apply: () => expect.fail("não devia mudar"), recovered: () => undefined, gaveUp: () => expect.fail("não devia desistir") });
    w.start(medium);
    for (; t < 30; t += 0.1) w.frame(0.1, () => t < WATCH_GRACE_S + 1);
  });

  it("efeito completo que o aparelho não desenha: passa para os efeitos simples e avisa", () => {
    const { log } = simulate(medium, (s) => s.postFx === "completo", 60);
    expect(log).toEqual(["tenta 1: qualidade Médio, efeitos de imagem simples", "voltou: qualidade Médio, efeitos de imagem simples"]);
  });

  it("nenhum efeito funciona no Médio, mas o Baixo sem efeitos sim", () => {
    const { log } = simulate(medium, (s) => !(s.quality === "low" && s.postFx === "desligado"), 120);
    expect(log.at(-1)).toBe("voltou: qualidade Baixo, efeitos de imagem desligados");
    expect(log.filter((l) => l.startsWith("tenta"))).toHaveLength(4);
  });

  it("nada funciona: desiste uma vez só e para", () => {
    const { log, w } = simulate(medium, () => true, 200);
    expect(log.at(-1)).toBe("desistiu");
    expect(log.filter((l) => l === "desistiu")).toHaveLength(1);
    expect(w.gaveUp).toBe(true);
  });

  it("age depois de ~3 s de imagem vazia (fora a espera inicial)", () => {
    const acted: number[] = [];
    let t = 0;
    const w = new RenderWatchdog({ apply: () => acted.push(t), recovered: () => undefined, gaveUp: () => undefined });
    w.start(medium);
    for (; t < 20 && acted.length === 0; t += 0.1) w.frame(0.1, () => true);
    const expected = WATCH_GRACE_S + (WATCH_BLANK_TO_ACT - 1) * WATCH_SAMPLE_S;
    expect(acted[0]).toBeGreaterThan(expected - 0.3);
    expect(acted[0]).toBeLessThan(expected + 0.7);
    expect(WATCH_OK_TO_CONFIRM).toBeGreaterThan(1);
    expect(WATCH_FOR_S).toBeGreaterThan(expected);
  });

  it("mudança feita pelo jogador recomeça a vigia a partir da nova configuração", () => {
    let cur: RenderSetup = { quality: "low", postFx: "completo" };
    const log: string[] = [];
    const w = new RenderWatchdog({ apply: (s) => { cur = s; log.push(describeSetup(s)); }, recovered: () => undefined, gaveUp: () => undefined });
    w.start(cur);
    for (let t = 0; t < 30; t += 0.1) w.frame(0.1, () => false);
    expect(w.watching).toBe(false);
    cur = { quality: "high", postFx: "completo" };
    w.changed(cur);
    expect(w.watching).toBe(true);
    for (let t = 0; t < 30; t += 0.1) w.frame(0.1, () => cur.quality === "high" && cur.postFx === "completo");
    expect(log).toEqual(["qualidade Alto, efeitos de imagem simples"]);
  });
});

describe("configuração dos efeitos de imagem", () => {
  it("padrão completo; valores inválidos voltam ao padrão", () => {
    expect(sanitizeSettings({}).postFx).toBe("completo");
    expect(sanitizeSettings({ postFx: "simples" }).postFx).toBe("simples");
    expect(sanitizeSettings({ postFx: true }).postFx).toBe("completo");
  });
});
