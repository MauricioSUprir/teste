import { describe, expect, it } from "vitest";
import { HeatWatch, heatText, sirenColor, starsLabel } from "../../src/net/heat.ts";
import { FLAG, cleanState } from "../../src/net/protocol.ts";
import { lerpState } from "../../src/net/interp.ts";

const free = { dead: false, busted: false };

describe("online: polícia online (estrelas de cada um)", () => {
  it("avisa quando a polícia começa, quando sobe e quando acaba", () => {
    expect(heatText("Ana", 0, { stars: 1, ...free })).toBe("A polícia está atrás de Ana (1 estrela)");
    expect(heatText("Ana", 0, { stars: 3, ...free })).toBe("A polícia está atrás de Ana (3 estrelas)");
    expect(heatText("Ana", 2, { stars: 4, ...free })).toBe("Ana agora tem 4 estrelas");
    expect(heatText("Ana", 3, { stars: 0, ...free })).toBe("Ana despistou a polícia");
    expect(heatText("Ana", 3, { stars: 0, dead: false, busted: true })).toBe("A polícia pegou Ana");
    // caiu: o aviso de queda já sai pelo tiro entre jogadores
    expect(heatText("Ana", 3, { stars: 0, dead: true, busted: false })).toBeNull();
    // baixou sem zerar, ou não mudou: sem aviso
    expect(heatText("Ana", 4, { stars: 2, ...free })).toBeNull();
    expect(heatText("Ana", 2, { stars: 2, ...free })).toBeNull();
    expect(heatText("Ana", 0, { stars: 0, ...free })).toBeNull();
    // fora da faixa: 0 a 5
    expect(heatText("Ana", 0, { stars: 9, ...free })).toBe("A polícia está atrás de Ana (5 estrelas)");
  });

  it("estrelas no nome e pisca de sirene no mapa", () => {
    expect(starsLabel(0)).toBe("");
    expect(starsLabel(3)).toBe("★★★");
    expect(starsLabel(7)).toBe("★★★★★");
    expect(starsLabel(-1)).toBe("");
    expect(sirenColor(0, 1)).toBeNull();
    const colors = new Set<string>();
    for (let t = 0; t < 2; t += 0.05) colors.add(sirenColor(2, t)!);
    expect([...colors].sort()).toEqual(["#3b7dff", "#ff3b3b"]);
    // mais estrelas, pisca mais rápido
    const flips = (n: number) => {
      let c = 0;
      let last = sirenColor(n, 0);
      for (let t = 0; t < 4; t += 0.01) {
        const k = sirenColor(n, t);
        if (k !== last) c++;
        last = k;
      }
      return c;
    };
    expect(flips(5)).toBeGreaterThan(flips(1));
  });

  it("HeatWatch: a primeira amostra não avisa; depois avisa cada mudança", () => {
    const w = new HeatWatch();
    expect(w.observe(1, "Ana", 2, free)).toBeNull();
    expect(w.stars(1)).toBe(2);
    expect(w.observe(1, "Ana", 2, free)).toBeNull();
    expect(w.observe(1, "Ana", 3, free)).toBe("Ana agora tem 3 estrelas");
    expect(w.observe(1, "Ana", 0, free)).toBe("Ana despistou a polícia");
    expect(w.observe(1, "Ana", 1, free)).toBe("A polícia está atrás de Ana (1 estrela)");
    expect(w.stars(2)).toBe(0);
  });

  it("HeatWatch: pego pela polícia, as estrelas só zeram na saída da delegacia", () => {
    const w = new HeatWatch();
    w.observe(1, "Ana", 0, free);
    expect(w.observe(1, "Ana", 2, free)).toBe("A polícia está atrás de Ana (2 estrelas)");
    // pego: o bit sobe com as estrelas ainda lá
    expect(w.observe(1, "Ana", 2, { dead: false, busted: true })).toBeNull();
    // saiu da delegacia: estrelas zeram e o bit some no mesmo estado
    expect(w.observe(1, "Ana", 0, free)).toBe("A polícia pegou Ana");
    // a próxima perseguição começa limpa
    w.observe(1, "Ana", 1, free);
    expect(w.observe(1, "Ana", 0, free)).toBe("Ana despistou a polícia");
  });

  it("HeatWatch: caiu com estrelas, sem aviso da polícia (o tiro entre jogadores já avisa)", () => {
    const w = new HeatWatch();
    w.observe(1, "Ana", 3, free);
    w.observe(1, "Ana", 3, { dead: true, busted: false });
    expect(w.observe(1, "Ana", 0, free)).toBeNull();
  });

  it("HeatWatch: cada um tem o seu e quem sai é esquecido", () => {
    const w = new HeatWatch();
    w.observe(1, "Ana", 0, free);
    w.observe(2, "Beto", 0, free);
    expect(w.observe(2, "Beto", 4, free)).toBe("A polícia está atrás de Beto (4 estrelas)");
    expect(w.stars(1)).toBe(0);
    w.forget(2);
    // voltou: a primeira amostra de novo não avisa
    expect(w.observe(2, "Beto", 4, free)).toBeNull();
    w.clear();
    expect(w.stars(2)).toBe(0);
  });

  it("protocolo: estrelas e o bit de pego passam pelo servidor e pela interpolação", () => {
    const base = { x: 1, y: 2, z: 3, yaw: 0, sp: 0, vy: 0, f: FLAG.grounded | FLAG.busted, o: 0, hp: 100, v: null };
    const s = cleanState({ ...base, e: 3.4 })!;
    expect(s.e).toBe(3);
    expect(s.f & FLAG.busted).toBe(FLAG.busted);
    expect(cleanState({ ...base, e: 12 })!.e).toBe(5);
    expect(cleanState({ ...base, e: -2 })!.e).toBe(0);
    expect(cleanState({ ...base, e: "muito" })!.e).toBeUndefined();
    expect(cleanState({ ...base, f: 999 })!.f).toBe(127);
    const a = cleanState({ ...base, e: 1 })!;
    const b = cleanState({ ...base, x: 5, e: 2 })!;
    expect(lerpState(a, b, 0.5).e).toBe(2);
    expect(lerpState(a, b, 0.5).x).toBe(3);
  });
});
