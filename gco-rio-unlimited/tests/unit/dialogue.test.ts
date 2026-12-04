import { describe, expect, it } from "vitest";
import {
  type Beat,
  type DialogueContext,
  DialogueRun,
  type Effect,
  type V3,
  PLAYER,
  holdTime,
  mixShot,
  overShoulder,
  revealCount,
  revealTime,
  sideOf,
  twoShot,
  wideShot,
} from "../../src/story/dialogue";
import { CONTACTS, MISSIONS } from "../../src/story/chapter1";

function ctx(money = 0, flags: string[] = []): DialogueContext & { flags: Set<string>; effects: Effect[]; cash: number } {
  const c = {
    flags: new Set(flags),
    effects: [] as Effect[],
    cash: money,
    money: () => c.cash,
    apply: (e: Effect) => {
      c.effects.push(e);
      c.cash += e.money ?? 0;
    },
  };
  return c;
}

/** Lê o diálogo até a próxima escolha (ou o fim), devolvendo as falas. */
function readUntilChoice(run: DialogueRun): string[] {
  const out: string[] = [];
  for (let i = 0; i < 200 && (run.view.kind === "fala" || run.view.kind === "narracao"); i++) {
    const v = run.view;
    out.push(v.kind === "fala" ? `${v.who}: ${v.text}` : `* ${v.text}`);
    run.next();
  }
  return out;
}

describe("diálogos: andamento", () => {
  it("falas e narração em ordem, depois o fim", () => {
    const run = new DialogueRun([{ narr: "Manhã." }, { who: "A", text: "Oi.", g: "sim" }, { who: PLAYER, text: "Olá." }], ctx());
    expect(run.view).toEqual({ kind: "narracao", text: "Manhã." });
    expect(run.next()).toEqual({ kind: "fala", who: "A", text: "Oi.", g: "sim" });
    expect(run.next()).toEqual({ kind: "fala", who: PLAYER, text: "Olá." });
    expect(run.next()).toEqual({ kind: "fim" });
    expect(run.done).toBe(true);
    expect(run.next()).toEqual({ kind: "fim" });
  });

  it("escolha: o protagonista fala a opção, a resposta vem, marca e efeito valem", () => {
    const beats: Beat[] = [
      { who: "A", text: "E aí?" },
      {
        choose: [
          { text: "Bem.", then: [{ who: "A", text: "Que bom." }] },
          { text: "Mal.", line: "Mal, pra falar a verdade.", set: ["triste"], effect: { health: 5 }, then: [{ who: "A", text: "Poxa." }] },
          { text: "[Ir embora]", quiet: true },
        ],
      },
      { who: "A", text: "Tchau." },
    ];
    const c = ctx();
    const run = new DialogueRun(beats, c);
    expect(readUntilChoice(run)).toEqual(["A: E aí?"]);
    expect(run.view).toEqual({ kind: "escolha", options: ["Bem.", "Mal.", "[Ir embora]"] });
    // passar a fala não pula a escolha
    expect(run.next().kind).toBe("escolha");
    run.choose(1);
    expect(readUntilChoice(run)).toEqual([`${PLAYER}: Mal, pra falar a verdade.`, "A: Poxa.", "A: Tchau."]);
    expect(c.flags.has("triste")).toBe(true);
    expect(c.effects).toEqual([{ health: 5 }]);
    expect(run.choices).toBe(1);
    // opção de ação: sem fala do protagonista
    const run2 = new DialogueRun(beats, ctx());
    readUntilChoice(run2);
    run2.choose(2);
    expect(readUntilChoice(run2)).toEqual(["A: Tchau."]);
    // índice fora da lista não faz nada
    const run3 = new DialogueRun(beats, ctx());
    readUntilChoice(run3);
    expect(run3.choose(7).kind).toBe("escolha");
  });

  it("condições: marca, marca negada, dinheiro e se/senão", () => {
    const beats: Beat[] = [
      { if: "amigo", then: [{ who: "A", text: "Fala, amizade!" }], else: [{ who: "A", text: "Pois não?" }] },
      {
        choose: [
          { text: "Comprar (R$ 50)", if: "$50", effect: { money: -50 } },
          { text: "Pedir fiado", if: ["amigo", "!caloteiro"] },
          { text: "Nada" },
        ],
      },
    ];
    const pobre = new DialogueRun(beats, ctx(10));
    expect(readUntilChoice(pobre)).toEqual(["A: Pois não?"]);
    expect(pobre.view).toEqual({ kind: "escolha", options: ["Nada"] });
    const rico = new DialogueRun(beats, ctx(80, ["amigo"]));
    expect(readUntilChoice(rico)).toEqual(["A: Fala, amizade!"]);
    expect(rico.view).toEqual({ kind: "escolha", options: ["Comprar (R$ 50)", "Pedir fiado", "Nada"] });
    const marcado = new DialogueRun(beats, ctx(80, ["amigo", "caloteiro"]));
    readUntilChoice(marcado);
    expect(marcado.view).toEqual({ kind: "escolha", options: ["Comprar (R$ 50)", "Nada"] });
    // escolha sem opção visível é pulada
    const vazia = new DialogueRun([{ choose: [{ text: "x", if: "nunca" }] }, { who: "A", text: "Fim." }], ctx());
    expect(vazia.view).toEqual({ kind: "fala", who: "A", text: "Fim." });
  });

  it("conversa de assuntos: volta às opções sem o já perguntado, até a despedida", () => {
    const beats: Beat[] = [
      {
        loop: true,
        choose: [
          { text: "Tempo?", if: "!_tempo", set: ["_tempo"], then: [{ who: "A", text: "Sol." }] },
          { text: "Preço?", if: "!_preco", set: ["_preco"], then: [{ who: "A", text: "Sete." }] },
          { text: "Tchau.", end: true, then: [{ who: "A", text: "Até." }] },
        ],
      },
    ];
    const c = ctx();
    const run = new DialogueRun(beats, c);
    expect(run.defaultChoice()).toBe(2);
    run.choose(0);
    expect(readUntilChoice(run)).toEqual([`${PLAYER}: Tempo?`, "A: Sol."]);
    expect(run.view).toEqual({ kind: "escolha", options: ["Preço?", "Tchau."] });
    run.choose(0);
    readUntilChoice(run);
    expect(run.view).toEqual({ kind: "escolha", options: ["Tchau."] });
    run.choose(0);
    expect(readUntilChoice(run)).toEqual([`${PLAYER}: Tchau.`, "A: Até."]);
    expect(run.done).toBe(true);
    // marcas "_" valem só durante a conversa: não vão para as marcas gravadas
    expect(c.flags.size).toBe(0);
    expect(new DialogueRun(beats, c).view).toEqual({ kind: "escolha", options: ["Tempo?", "Preço?", "Tchau."] });
  });
});

describe("diálogos: capítulo 1", () => {
  const conversations: { name: string; beats: readonly Beat[] }[] = [
    ...MISSIONS.flatMap((m) => m.steps.flatMap((s, i) => (s.kind === "conversa" ? [{ name: `${m.id} passo ${i}`, beats: s.beats }] : []))),
    ...CONTACTS.map((c) => ({ name: `conversa com ${c.name}`, beats: c.talk })),
  ];

  it("toda conversa termina, pulando ou escolhendo sempre a primeira ou a última opção", () => {
    for (const { name, beats } of conversations) {
      for (const pick of ["padrao", "primeira", "ultima"] as const) {
        for (const money of [0, 1000]) {
          const run = new DialogueRun(beats, ctx(money));
          let n = 0;
          for (; n < 500 && !run.done; n++) {
            if (run.view.kind !== "escolha") run.next();
            else {
              const k = run.view.options.length;
              run.choose(pick === "padrao" ? run.defaultChoice() : pick === "primeira" ? 0 : k - 1);
            }
          }
          expect(run.done, `${name} (${pick}, R$ ${money})`).toBe(true);
        }
      }
    }
  });

  it("missões com escolha e introdução: falas mais longas que antes", () => {
    for (const m of MISSIONS) {
      const first = m.steps[0]!;
      expect(first.kind).toBe("conversa");
      if (first.kind !== "conversa") continue;
      // a primeira conversa de cada missão abre com narração e tem pelo menos uma escolha
      expect("narr" in first.beats[0]!, m.id).toBe(true);
      expect(first.beats.some((b) => "choose" in b), m.id).toBe(true);
    }
  });

  it("Taxa de proteção: conversar faz um Tubarão desistir; pagar exige R$ 200 e manda os três embora", () => {
    const m3 = MISSIONS.find((m) => m.id === "taxa-de-protecao")!;
    const start = m3.steps[0]!;
    if (start.kind !== "conversa") throw new Error("esperava conversa");
    const options = (money: number) => {
      const run = new DialogueRun(start.beats, ctx(money));
      readUntilChoice(run);
      return run;
    };
    expect(options(150).view).toEqual({ kind: "escolha", options: ["Vaza, Cação. Aqui ninguém paga mais nada.", "Calma. Ninguém precisa se machucar."] });
    const talk = ctx(500);
    const r1 = new DialogueRun(start.beats, talk);
    readUntilChoice(r1);
    r1.choose(1);
    r1.skipAll();
    expect(talk.effects).toEqual([{ leave: { group: "tubaroes", count: 1 } }]);
    expect(talk.flags.has("conversou-com-cacao")).toBe(true);
    const pay = ctx(500);
    const r2 = new DialogueRun(start.beats, pay);
    readUntilChoice(r2);
    expect(r2.view.kind === "escolha" && r2.view.options.length).toBe(3);
    r2.choose(2);
    r2.skipAll();
    expect(pay.cash).toBe(300);
    expect(pay.effects[0]).toEqual({ money: -200, leave: { group: "tubaroes", count: 3 } });
    // a promessa da primeira missão volta na terceira
    const promised = new DialogueRun(start.beats, ctx(0, ["prometeu-resolver"]));
    expect(readUntilChoice(promised).some((l) => /Você disse que resolvia/.test(l))).toBe(true);
    // e o fim da missão muda se pagou
    const end = m3.steps[m3.steps.length - 1]!;
    if (end.kind !== "conversa") throw new Error("esperava conversa");
    expect(readUntilChoice(new DialogueRun(end.beats, ctx(0, ["pagou-taxa"])))[0]).toMatch(/Você pagou/);
    expect(readUntilChoice(new DialogueRun(end.beats, ctx(0)))[0]).toMatch(/cara do Cação/);
  });

  it("conversa com a Dona Zélia muda depois do capítulo", () => {
    const zelia = CONTACTS.find((c) => c.id === "zelia")!;
    const before = new DialogueRun(zelia.talk, ctx());
    const after = new DialogueRun(zelia.talk, ctx(0, ["feito:taxa-de-protecao"]));
    expect(readUntilChoice(before)).not.toEqual(readUntilChoice(after));
    expect(after.view.kind).toBe("escolha");
  });
});

describe("diálogos: texto aos poucos", () => {
  it("aparece em ordem, segura na pontuação e completa no tempo total", () => {
    const t = "Oi, tudo bem? Sim.";
    let last = 0;
    for (let s = 0; s <= revealTime(t) + 0.1; s += 0.01) {
      const n = revealCount(t, s);
      expect(n).toBeGreaterThanOrEqual(last);
      last = n;
    }
    expect(revealCount(t, 0)).toBe(0);
    expect(revealCount(t, revealTime(t))).toBe(t.length);
    // a vírgula e a interrogação seguram mais que uma letra
    expect(revealTime("a,b")).toBeGreaterThan(revealTime("abc"));
    expect(revealTime("a?b")).toBeGreaterThan(revealTime("a,b"));
    // uma fala de 80 letras aparece em menos de 2,5 s e fica uns 4 s para ler
    const long = "x".repeat(80);
    expect(revealTime(long)).toBeLessThan(2.5);
    expect(holdTime(long)).toBeCloseTo(4.5, 1);
    expect(holdTime("Oi")).toBe(1.6);
    expect(holdTime("x".repeat(400))).toBe(8);
    expect(holdTime("Oi", true)).toBeGreaterThan(holdTime("Oi"));
  });
});

describe("diálogos: câmera da conversa", () => {
  const p: V3 = { x: 0, y: 0, z: 0 };
  const n: V3 = { x: 0, y: 0, z: 2 };
  const dist = (a: V3, b: V3) => Math.hypot(a.x - b.x, a.z - b.z);

  it("por cima do ombro de quem ouve, do lado escolhido, olhando o rosto de quem fala", () => {
    for (const side of [1, -1] as const) {
      // contato fala: câmera atrás do jogador
      const a = overShoulder(n, p, p, n, side);
      expect(sideOf(p, n, a.pos)).toBe(side);
      expect(dist(a.pos, p)).toBeLessThan(dist(a.pos, n));
      expect(a.pos.z).toBeLessThan(p.z);
      expect(dist(a.target, n)).toBeLessThan(0.2);
      expect(a.target.y).toBeGreaterThan(1.3);
      expect(a.fov).toBeGreaterThan(0.3);
      expect(a.fov).toBeLessThan(0.8);
      // jogador fala: câmera atrás do contato, do MESMO lado da linha (regra dos 180°)
      const b = overShoulder(p, n, p, n, side);
      expect(sideOf(p, n, b.pos)).toBe(side);
      expect(dist(b.pos, n)).toBeLessThan(dist(b.pos, p));
    }
    // lado da linha: com o jogador olhando para +z, x positivo fica à direita (+1)
    expect(sideOf(p, n, { x: 3, y: 0, z: 1 })).toBe(1);
    expect(sideOf(p, n, { x: -3, y: 0, z: 1 })).toBe(-1);
  });

  it("os dois de lado e o plano aberto ficam do lado escolhido o tempo todo", () => {
    for (const side of [1, -1] as const) {
      const two = twoShot(p, n, side);
      expect(sideOf(p, n, two.pos)).toBe(side);
      expect(dist(two.pos, { x: 0, y: 0, z: 1 })).toBeGreaterThan(2.5);
      for (let t = 0; t <= 20; t += 2) {
        const w = wideShot(p, n, side, t);
        expect(sideOf(p, n, w.pos), `t=${t}`).toBe(side);
        expect(w.pos.y).toBeGreaterThan(3);
      }
    }
    // o plano aberto gira devagar
    expect(dist(wideShot(p, n, 1, 0).pos, wideShot(p, n, 1, 10).pos)).toBeGreaterThan(1);
  });

  it("mistura de enquadramentos", () => {
    const a = twoShot(p, n, 1);
    const b = overShoulder(n, p, p, n, 1);
    expect(mixShot(a, b, 0)).toEqual(a);
    expect(mixShot(a, b, 1).pos.x).toBeCloseTo(b.pos.x);
    expect(mixShot(a, b, 0.5).fov).toBeCloseTo((a.fov + b.fov) / 2);
  });
});
