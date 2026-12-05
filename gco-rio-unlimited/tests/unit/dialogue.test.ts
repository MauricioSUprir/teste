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
import { CHAPTER_1, CONTACTS, MISSIONS } from "../../src/story/book";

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

describe("diálogos: capítulos 1 e 2", () => {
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
      // a primeira conversa de cada missão tem pelo menos uma escolha; no capítulo 1, abre com narração
      if (m.chapter === CHAPTER_1) expect("narr" in first.beats[0]!, m.id).toBe(true);
      expect(first.beats.some((b) => "choose" in b), m.id).toBe(true);
    }
  });

  /** Conversa `n` (contando só as conversas) de uma missão. */
  const convo = (id: string, n: number): readonly Beat[] => {
    const list = MISSIONS.find((m) => m.id === id)!.steps.filter((x) => x.kind === "conversa");
    const st = list[n]!;
    if (st.kind !== "conversa") throw new Error("esperava conversa");
    return st.beats;
  };

  it("Primeiro dia: apertar ou aliviar o Toninho fica marcado e o Vando cobra a diferença", () => {
    const toninho = convo("primeiro-dia", 2);
    const press = ctx();
    const r1 = new DialogueRun(toninho, press);
    readUntilChoice(r1);
    expect(r1.view).toEqual({ kind: "escolha", options: ["Metade não serve. Paga tudo agora.", "Paga a metade. O resto eu explico pro Vando."] });
    r1.choose(0);
    r1.skipAll();
    expect([...press.flags]).toEqual(["apertou-toninho"]);
    const ease = ctx();
    const r2 = new DialogueRun(toninho, ease);
    readUntilChoice(r2);
    r2.choose(1);
    r2.skipAll();
    expect([...ease.flags]).toEqual(["aliviou-toninho"]);
    // no fim da missão o Vando sabe o que aconteceu
    const vando = convo("primeiro-dia", 4);
    expect(readUntilChoice(new DialogueRun(vando, ctx(0, ["aliviou-toninho"]))).join("\n")).toMatch(/faltando a metade do Toninho/);
    expect(readUntilChoice(new DialogueRun(vando, ctx(0, ["apertou-toninho"]))).join("\n")).toMatch(/Tudo certinho/);
  });

  it("Taxa de proteção: quebrar, pagar R$ 300 (só com dinheiro) ou avisar a Zélia", () => {
    const ivone = convo("taxa-de-protecao", 1);
    const at = (money: number) => {
      const run = new DialogueRun(ivone, ctx(money));
      readUntilChoice(run);
      return run.view;
    };
    expect(at(100)).toEqual({ kind: "escolha", options: ["[Quebrar o quiosque]", "Espera aqui. Vou falar com a Dona Zélia."] });
    expect(at(300)).toEqual({ kind: "escolha", options: ["[Quebrar o quiosque]", "[Pagar a taxa dela: R$ 300]", "Espera aqui. Vou falar com a Dona Zélia."] });
    const smash = ctx(500);
    const r1 = new DialogueRun(ivone, smash);
    readUntilChoice(r1);
    r1.choose(0);
    r1.skipAll();
    expect(smash.flags.has("quebrou-quiosque")).toBe(true);
    expect(smash.effects).toEqual([{ leave: { group: "ivone", count: 1 } }]);
    const pay = ctx(500);
    const r2 = new DialogueRun(ivone, pay);
    readUntilChoice(r2);
    r2.choose(1);
    r2.skipAll();
    expect(pay.cash).toBe(200);
    expect(pay.flags.has("pagou-por-ivone")).toBe(true);
    // o Cação reage a cada escolha
    const end = convo("taxa-de-protecao", 3);
    expect(readUntilChoice(new DialogueRun(end, ctx(0, ["quebrou-quiosque"])))[0]).toMatch(/gritaria/);
    expect(readUntilChoice(new DialogueRun(end, ctx(0, ["pagou-por-ivone"])))[0]).toMatch(/Assim, do nada/);
    expect(readUntilChoice(new DialogueRun(end, ctx(0, ["avisou-zelia"])))[0]).toMatch(/Achei que ela ia dar trabalho/);
  });

  it("conversa com a Dona Zélia muda com o que o protagonista fez", () => {
    const zelia = CONTACTS.find((c) => c.id === "zelia")!;
    const first = (f: string[]) => readUntilChoice(new DialogueRun(zelia.talk, ctx(0, f)))[0];
    expect(first([])).toMatch(/sombra/);
    expect(first(["feito:primeiro-assalto"])).toMatch(/Soube do mercado/);
    // quem quebrou o quiosque da comadre dela é recebido friamente
    expect(first(["feito:primeiro-assalto", "quebrou-quiosque"])).toBe("Dona Zélia: Ah. É você.");
    const after = new DialogueRun(zelia.talk, ctx(0, ["feito:primeiro-dia"]));
    readUntilChoice(after);
    expect(after.view.kind === "escolha" && after.view.options).toContain("Quanto falta da dívida?");
  });

  it("os outros contatos: o Cação desconfia de quem avisou a Zélia; o Vando e o Aníbal conversam", () => {
    const cacao = CONTACTS.find((c) => c.id === "cacao")!;
    const run = new DialogueRun(cacao.talk, ctx(0, ["avisou-zelia"]));
    readUntilChoice(run);
    run.choose(1);
    expect(readUntilChoice(run).join("\n")).toMatch(/Confio desconfiando/);
    for (const id of ["vando", "anibal"]) {
      const r = new DialogueRun(CONTACTS.find((c) => c.id === id)!.talk, ctx());
      readUntilChoice(r);
      expect(r.view.kind, id).toBe("escolha");
    }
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
