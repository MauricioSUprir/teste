import { describe, expect, it } from "vitest";
import { MissionRun, STORY_VERSION, StoryProgress, type MissionDef, type Point, type TargetRef, type WorldView, formatTimer, inHours, lineDuration } from "../../src/story/missions";
import { CHAPTER_1, CONTACTS, MISSIONS, PROLOGUE } from "../../src/story/book";
import { MISSIONS as CH1_MISSIONS } from "../../src/story/chapter1";
import { type Beat, beatTexts, test } from "../../src/story/dialogue";
import { vehicleSpecById } from "../../src/vehicles/specs";
import { AIRCRAFT_SPECS } from "../../src/air/flight";
import { boatSpecById } from "../../src/sea/boat";

const SPOTS: Record<string, Point> = {
  zelia: { x: 21.8, z: -0.8 },
  cacao: { x: 160, z: 100 },
  vando: { x: -1131, z: 458 },
  borracharia: { x: -1128, z: 455 },
  ivone: { x: 123.6, z: 1.6 },
  lanches: { x: 16, z: 41 },
  mercado: { x: 271, z: 180 },
  carro: { x: 20, z: 120 },
};
const where = (t: TargetRef): Point | null => {
  switch (t.kind) {
    case "contato":
      return SPOTS[t.id] ?? null;
    case "lugar":
      return t.place === "mercado" ? SPOTS.mercado! : t.place === "lanchonete" ? SPOTS.lanches! : SPOTS.cacao!;
    case "carro":
      return SPOTS.carro!;
    case "quiosque":
      return t.name === "Quiosque Pôr do Sol" ? SPOTS.ivone! : SPOTS.zelia!;
    case "lote":
      return SPOTS.borracharia!;
    case "ponto":
      return { x: t.x, z: t.z };
  }
};
/** Condição de passo com estas marcas (como o jogo faz com as marcas da história). */
const flags = (...f: string[]) => (c: string | readonly string[]) => test(c, { flags: new Set(f), money: () => 0 });

function view(over: Partial<WorldView> = {}): WorldView {
  return { player: { x: 0, z: 0 }, vehicle: null, speed: 0, wanted: 0, down: null, talking: false, interacted: false, dead: [], robbed: null, left: () => 0, arrived: [], stopped: [], hour: 12, ...over };
}

/** Termina a conversa do passo atual. */
function talk(run: MissionRun): ReturnType<MissionRun["update"]> {
  run.update(0.1, view({ talking: true }));
  return run.update(0.3, view());
}

const byId = (id: string) => MISSIONS.find((m) => m.id === id)!;
const kinds = (run: MissionRun) => run.def.steps.map((s) => s.kind);

describe("missões: dados da história", () => {
  it("todo passo tem o que precisa e os ids batem", () => {
    const contacts = new Set(CONTACTS.map((c) => c.id));
    for (const m of MISSIONS) {
      expect(contacts.has(m.giver), m.id).toBe(true);
      for (const r of m.requires) expect(MISSIONS.some((x) => x.id === r), `${m.id} requer ${r}`).toBe(true);
      for (const s of m.steps) {
        for (const g of s.spawn ?? []) expect(!!m.groups?.[g] || !!m.vehicles?.[g], `${m.id}: ${g}`).toBe(true);
        if (s.kind === "expulsar") expect(["hostil", "armado"]).toContain(m.groups?.[s.group]?.behavior);
        if (s.kind === "entrar" || s.kind === "levar" || s.kind === "alcancar" || s.kind === "seguir") expect(m.vehicles?.[s.vehicle], `${m.id}: ${s.vehicle}`).toBeTruthy();
        for (const id of s.halt ?? []) expect(m.vehicles?.[id], `${m.id}: ${id}`).toBeTruthy();
        // carro que sai para um destino precisa ter motorista (drive) e já estar em cena
        for (const id of s.go ?? []) expect(m.vehicles?.[id]?.drive, `${m.id}: go ${id}`).toBeTruthy();
        if (s.kind === "seguir") expect(m.vehicles?.[s.vehicle]?.drive, `${m.id}: seguir ${s.vehicle}`).toBeTruthy();
        if (s.kind === "conversa") expect(s.beats.length).toBeGreaterThan(0);
      }
      // o modelo existe (carro, moto, barco ou avião): sem isso a moto da missão nascia como outro carro
      for (const [id, v] of Object.entries(m.vehicles ?? {})) {
        const spec = v.boat ? boatSpecById(v.spec) : v.plane ? AIRCRAFT_SPECS.find((a) => a.id === v.spec) : vehicleSpecById(v.spec);
        expect(spec, `${m.id}: ${id} (${v.spec})`).toBeTruthy();
      }
      expect(m.reward).toBeGreaterThan(0);
    }
  });

  it("capítulo 1 \"Dívida\": cinco missões em ordem, com o Vando, o Cação e a Dona Zélia", () => {
    expect(CH1_MISSIONS.map((m) => m.id)).toEqual(["primeiro-dia", "desmanche", "entrega-no-morro", "taxa-de-protecao", "primeiro-assalto"]);
    expect(MISSIONS.filter((m) => m.chapter === CHAPTER_1)).toEqual(CH1_MISSIONS);
    expect(CHAPTER_1).toBe("Capítulo 1: Dívida");
    expect(CONTACTS.map((c) => c.id)).toEqual(["zelia", "anibal", "cacao", "vando", "dede", "lia"]);
    // o Vando fica na borracharia do Distrito Industrial
    expect(CONTACTS.find((c) => c.id === "vando")!.at).toMatchObject({ kind: "lote", name: "Borracharia do Zeca" });
    // cada missão pede a anterior
    CH1_MISSIONS.forEach((m, i) => expect(m.requires).toEqual(i ? [CH1_MISSIONS[i - 1]!.id] : []));
  });

  it("condições, conversas e lugares dos passos apontam para coisas que existem", () => {
    // marcas que as conversas do capítulo gravam
    const set = new Set<string>();
    const scan = (beats: readonly Beat[]): void => {
      for (const b of beats) {
        if ("set" in b) b.set.forEach((f) => set.add(f));
        if ("choose" in b) for (const o of b.choose) {
          o.set?.forEach((f) => set.add(f));
          scan(o.then ?? []);
        }
        if ("if" in b) {
          scan(b.then);
          scan(b.else ?? []);
        }
      }
    };
    for (const m of MISSIONS) for (const s of m.steps) if (s.kind === "conversa") scan(s.beats);
    const names = new Set(CONTACTS.map((c) => c.name));
    for (const m of MISSIONS) {
      const members = new Set(Object.values(m.groups ?? {}).flatMap((g) => g.members.map((x) => x.name)));
      for (const s of m.steps) {
        for (const c of s.when === undefined ? [] : typeof s.when === "string" ? [s.when] : s.when) {
          expect(set.has(c.replace(/^!/, "")), `${m.id}: condição ${c}`).toBe(true);
        }
        if (s.kind === "conversa" && s.with) expect(names.has(s.with) || members.has(s.with), `${m.id}: conversa com ${s.with}`).toBe(true);
        for (const g of s.leave ?? []) expect(m.groups?.[g], `${m.id}: ${g} vai embora`).toBeTruthy();
        if (s.kind === "assaltar") expect(["mercado", "padaria", "lanchonete", "farmacia", "roupas", "banco", "bar"]).toContain(s.target.place);
      }
      for (const g of Object.values(m.groups ?? {})) if (g.replaces) expect(CONTACTS.some((c) => c.id === g.replaces)).toBe(true);
      for (const id of m.scrap ?? []) expect(m.vehicles?.[id], `${m.id}: ${id}`).toBeTruthy();
    }
  });

  it("as falas não chamam o protagonista pelo nome nem marcam o gênero dele", () => {
    const lines = [
      ...MISSIONS.flatMap((m) => m.steps.flatMap((s) => [...(s.say ?? []), ...(s.kind === "conversa" ? beatTexts(s.beats) : [{ text: s.objective }])])),
      ...CONTACTS.flatMap((c) => beatTexts(c.talk)),
      ...PROLOGUE,
    ];
    const text = lines.map((l) => l.text).join("\n").toLowerCase();
    const words = ["rafa", "duda", "téo", "sozinho", "sozinha", "cansado", "cansada", "obrigado", "obrigada", "meu filho", "minha filha", "rapaz,", "moça", "tranquilo", "tranquila", "descalço", "descalça", "louco", "louca", "pronto", "pronta", "querido", "querida", "ajudante novo", "folgado", "folgada", "esperto,", "esperta,", "sem ser visto", "sem ser vista", "encostado", "encostada"];
    for (const w of words) expect(text, w).not.toContain(w);
  });
});

describe("missões: andamento", () => {
  it("Primeiro dia: Zélia, Cação, Toninho, Ivone, Lanches, o carro do Cação e o Vando", () => {
    const run = new MissionRun(byId("primeiro-dia"), where);
    expect(kinds(run)).toEqual(["conversa", "ir", "conversa", "conversa", "ir", "conversa", "interagir", "entrar", "ir", "conversa"]);
    expect(talk(run)).toEqual({ type: "step", index: 1 });
    expect(run.objective(view()).text).toMatch(/Cação.*Pé na Areia/);
    // de carro não conta: o passo pede a pé
    expect(run.update(0.1, view({ player: SPOTS.cacao, vehicle: "outro" }))).toBeNull();
    expect(run.update(0.1, view({ player: SPOTS.cacao }))).toEqual({ type: "step", index: 2 });
    expect(talk(run)).toEqual({ type: "step", index: 3 });
    expect(talk(run)).toEqual({ type: "step", index: 4 });
    expect(run.objective(view()).text).toMatch(/Ivone/);
    expect(run.update(0.1, view({ player: SPOTS.ivone }))).toEqual({ type: "step", index: 5 });
    expect(talk(run)).toEqual({ type: "step", index: 6 });
    expect(run.update(0.1, view({ interacted: true }))).toEqual({ type: "step", index: 7 });
    expect(run.objective(view()).target).toEqual({ kind: "carro", id: "sereno" });
    expect(run.update(0.1, view({ vehicle: "sereno" }))).toEqual({ type: "step", index: 8 });
    expect(run.objective(view()).text).toMatch(/Vando.*Borracharia do Zeca/);
    // chegou de carro: ainda falta descer e ir até ele
    expect(run.update(0.1, view({ player: SPOTS.vando, vehicle: "sereno" }))).toBeNull();
    expect(run.update(0.1, view({ player: SPOTS.vando }))).toEqual({ type: "step", index: 9 });
    expect(talk(run)).toEqual({ type: "done" });
    expect(run.update(0.3, view())).toBeNull();
  });

  it("Desmanche: roubar dispara o alarme; entrega só sem polícia, dentro da borracharia, e o carro some", () => {
    const def = byId("desmanche");
    expect(def.scrap).toEqual(["alvo"]);
    const run = new MissionRun(def, where);
    expect(talk(run)).toEqual({ type: "step", index: 1 });
    expect(run.update(0.1, view({ vehicle: "alvo" }))).toEqual({ type: "step", index: 2 });
    expect(run.step.alert).toBe(1);
    // com a polícia atrás: o objetivo manda despistar e o marcador some
    expect(run.objective(view({ vehicle: "alvo", wanted: 1 }))).toEqual({ text: "Despiste a polícia antes da entrega", target: null });
    expect(run.update(0.1, view({ vehicle: "alvo", wanted: 1, player: SPOTS.borracharia }))).toBeNull();
    expect(run.objective(view({ vehicle: "alvo" })).target).toMatchObject({ kind: "lote", name: "Borracharia do Zeca" });
    expect(run.update(0.1, view({ vehicle: "alvo", player: SPOTS.borracharia }))).toEqual({ type: "step", index: 3 });
    expect(run.step.kind).toBe("sair");
    expect(run.update(0.1, view({ vehicle: "alvo" }))).toBeNull();
    expect(run.update(0.1, view())).toEqual({ type: "step", index: 4 });
    expect(talk(run)).toEqual({ type: "done" });
  });

  it("o carro da missão destruído (ou sumido) faz a missão falhar", () => {
    let gone = false;
    const run = new MissionRun(byId("desmanche"), (t) => (t.kind === "carro" && gone ? null : where(t)));
    talk(run);
    expect(run.update(1, view())).toBeNull();
    gone = true;
    expect(run.update(1, view())).toEqual({ type: "fail", reason: "Você perdeu o Sereno azul" });
  });

  it("Entrega no morro: moto do Zeca, blitz na entrada (alerta 2), despistar e a laje do Bigode", () => {
    const run = new MissionRun(byId("entrega-no-morro"), where);
    expect(kinds(run)).toEqual(["conversa", "entrar", "ir", "despistar", "ir", "conversa"]);
    expect(run.def.vehicles!.faisca!.spec).toBe("faisca");
    talk(run);
    expect(run.update(0.1, view({ vehicle: "faisca" }))).toEqual({ type: "step", index: 2 });
    // qualquer veículo serve para chegar ao morro
    expect(run.update(0.1, view({ vehicle: "outro", player: { x: -305, z: 200 } }))).toEqual({ type: "step", index: 3 });
    expect(run.step.alert).toBe(2);
    expect(run.update(0.1, view({ wanted: 2 }))).toBeNull();
    expect(run.update(0.1, view({ wanted: 0 }))).toEqual({ type: "step", index: 4 });
    expect(run.update(0.1, view({ player: { x: -446, z: 222 }, vehicle: "faisca" }))).toBeNull();
    expect(run.update(0.1, view({ player: { x: -446, z: 222 } }))).toEqual({ type: "step", index: 5 });
    expect(talk(run)).toEqual({ type: "done" });
  });

  it("Taxa de proteção: a escolha muda o resto da missão", () => {
    const steps = (f: string[]) => {
      const run = new MissionRun(byId("taxa-de-protecao"), where, (c) => c, flags(...f));
      const out: string[] = [run.step.kind];
      for (let guard = 0; guard < 20 && !run.finished; guard++) {
        const s = run.step;
        const e = run.update(0.4, view({ interacted: true, wanted: 0, player: where(s.kind === "ir" ? s.target : { kind: "ponto", x: 0, z: 0 })! }));
        if (e?.type === "step") out.push(run.step.kind + (run.step.alert ? `!${run.step.alert}` : ""));
        if (e?.type === "fail") throw new Error(e.reason);
      }
      expect(run.finished).toBe(true);
      return out;
    };
    // quebrar o quiosque: quebra, alguém chama a polícia, despista e volta ao Cação
    expect(steps(["quebrou-quiosque"])).toEqual(["conversa", "ir", "conversa", "interagir", "despistar!1", "ir", "conversa"]);
    // avisar a Zélia: vai até ela antes de voltar ao Cação
    expect(steps(["avisou-zelia"])).toEqual(["conversa", "ir", "conversa", "ir", "conversa", "ir", "conversa"]);
    // pagar do bolso: volta direto ao Cação
    expect(steps(["pagou-por-ivone"])).toEqual(["conversa", "ir", "conversa", "ir", "conversa"]);
  });

  it("Primeiro assalto: só vale o caixa do Mercado Sol Nascente; quem apertou o Toninho foge com alerta 3", () => {
    for (const apertou of [true, false]) {
      const run = new MissionRun(byId("primeiro-assalto"), where, (c) => c, flags(...(apertou ? ["apertou-toninho"] : ["aliviou-toninho"])));
      talk(run);
      expect(run.update(0.1, view({ player: SPOTS.mercado }))).toEqual({ type: "step", index: 2 });
      expect(run.step.kind).toBe("assaltar");
      expect(run.update(0.1, view({ robbed: "Lanches do Calçadão" }))).toBeNull();
      const e = run.update(0.1, view({ robbed: "Mercado Sol Nascente", wanted: 2 }));
      expect(e).toEqual({ type: "step", index: apertou ? 3 : 4 });
      expect(run.step.kind).toBe("entrar");
      expect(run.step.alert ?? 0).toBe(apertou ? 3 : 0);
      expect(run.step.leave).toEqual(["cacao"]);
      run.update(0.1, view({ vehicle: "fuga", wanted: 3 }));
      expect(run.step.kind).toBe("despistar");
      run.update(0.1, view({ vehicle: "fuga", wanted: 0 }));
      expect(run.step).toMatchObject({ kind: "levar", clean: true });
      run.update(0.1, view({ vehicle: "fuga", player: SPOTS.borracharia }));
      run.update(0.1, view());
      expect(talk(run)).toEqual({ type: "done" });
    }
  });

  it("falhas: contato protegido morto, preso e desistência", () => {
    const run = new MissionRun(byId("taxa-de-protecao"), where, (c) => CONTACTS.find((x) => x.id === c)!.name);
    expect(run.update(0.5, view({ dead: ["zelia"] }))).toEqual({ type: "fail", reason: "Dona Zélia morreu" });
    const down = new MissionRun(byId("primeiro-assalto"), where);
    expect(down.update(0.1, view({ down: "preso" }))).toEqual({ type: "fail", reason: "Você foi preso" });
    const quit = new MissionRun(byId("desmanche"), where);
    expect(quit.abort()).toEqual({ type: "fail", reason: "Você desistiu da missão" });
  });

  it("passo com prazo: o relógio conta só nele e a missão falha quando acaba", () => {
    const def: MissionDef = {
      id: "x",
      title: "x",
      chapter: "c",
      giver: "zelia",
      reward: 1,
      requires: [],
      protect: [],
      vehicles: { v: { name: "o carro", spec: "brisa", color: [1, 1, 1], near: { kind: "ponto", x: 0, z: 0 } } },
      steps: [
        { kind: "entrar", objective: "e", vehicle: "v" },
        { kind: "levar", objective: "l", vehicle: "v", target: { kind: "ponto", x: 50, z: 0 }, radius: 5, limit: 30 },
      ],
    };
    const run = new MissionRun(def, where);
    expect(run.timeLeft).toBeNull();
    run.update(0.1, view({ vehicle: "v" }));
    expect(run.timeLeft).toBe(30);
    expect(run.objective(view({ vehicle: null })).text).toBe("Volte para o carro");
    expect(run.update(29, view({ vehicle: "v" }))).toBeNull();
    expect(run.update(1.5, view({ vehicle: "v" }))).toEqual({ type: "fail", reason: "O tempo acabou" });
  });

  it("um passo 'ir' sem lugar conhecido ainda não termina", () => {
    const def: MissionDef = { id: "x", title: "x", chapter: "c", giver: "zelia", reward: 1, requires: [], protect: [], steps: [{ kind: "ir", objective: "o", target: { kind: "contato", id: "ninguem" }, radius: 99 }] };
    expect(new MissionRun(def, where).update(1, view())).toBeNull();
  });
});

describe("missões: motor do capítulo 3 (v0.34.0)", () => {
  /** O carro com motorista anda: `at` muda e o `where` de "carro" acompanha. */
  function moving(steps: MissionDef["steps"]) {
    const at = { x: 0, z: 0 };
    const def: MissionDef = {
      id: "x",
      title: "x",
      chapter: "c",
      giver: "zelia",
      reward: 1,
      requires: [],
      protect: [],
      vehicles: { neide: { name: "o sedã preto", spec: "brisa", color: [0, 0, 0], near: { kind: "ponto", x: 0, z: 0 }, drive: { to: { kind: "ponto", x: 500, z: 0 }, driver: "a contadora" } } },
      steps,
    };
    const run = new MissionRun(def, (t) => (t.kind === "carro" ? (t.id === "neide" ? at : null) : where(t)));
    return { run, at };
  }
  const seguir = { kind: "seguir" as const, objective: "Siga o sedã sem que ela perceba", vehicle: "neide", near: 15, far: 90, notice: 4 };

  it("seguir: termina quando o carro chega; a dica muda com a distância", () => {
    const { run, at } = moving([{ ...seguir, go: ["neide"] }]);
    expect(run.step.go).toEqual(["neide"]);
    at.x = 100;
    expect(run.objective(view({ player: { x: 20, z: 0 } })).text).toBe("Siga o sedã sem que ela perceba (chegue mais perto)");
    expect(run.objective(view({ player: { x: 60, z: 0 } })).text).toBe("Siga o sedã sem que ela perceba");
    expect(run.objective(view({ player: { x: 95, z: 0 } })).text).toBe("Siga o sedã sem que ela perceba (perto demais: afaste-se)");
    expect(run.update(1, view({ player: { x: 60, z: 0 } }))).toBeNull();
    at.x = 500;
    // chegou: mesmo longe (o carro parou), o passo termina
    expect(run.update(0.1, view({ player: { x: 380, z: 0 }, arrived: ["neide"] }))).toEqual({ type: "done" });
  });

  it("seguir: longe demais perde de vista; colado por 4 s ela percebe; parar o carro ou tomar o volante também", () => {
    const a = moving([seguir]);
    a.at.x = 100;
    expect(a.run.update(1, view({ player: { x: 9, z: 0 } }))).toEqual({ type: "fail", reason: "Você perdeu o sedã preto de vista" });

    const b = moving([seguir]);
    b.at.x = 100;
    for (let i = 0; i < 3; i++) expect(b.run.update(1, view({ player: { x: 90, z: 0 } }))).toBeNull();
    // afastou um pouco: o tempo colado zera
    expect(b.run.update(1, view({ player: { x: 70, z: 0 } }))).toBeNull();
    for (let i = 0; i < 4; i++) expect(b.run.update(1, view({ player: { x: 90, z: 0 } }))).toBeNull();
    expect(b.run.update(0.1, view({ player: { x: 90, z: 0 } }))).toEqual({ type: "fail", reason: "A contadora viu você na cola" });

    const c = moving([seguir]);
    expect(c.run.update(1, view({ player: { x: 40, z: 0 }, stopped: ["neide"] }))).toEqual({ type: "fail", reason: "A contadora percebeu você" });
    const d = moving([seguir]);
    expect(d.run.update(1, view({ player: { x: 0, z: 0 }, vehicle: "neide" }))).toEqual({ type: "fail", reason: "A contadora percebeu você" });
    const e = moving([seguir]);
    e.run.update(1, view({ player: { x: 40, z: 0 } }));
    // sumiu de vez (fora da cidade): perdeu
    const gone = new MissionRun({ ...e.run.def }, () => null);
    expect(gone.update(1, view())).toEqual({ type: "fail", reason: "Você perdeu o sedã preto" });
  });

  it("alcançar um carro com motorista: se ele chega aonde ia, fugiu", () => {
    const { run, at } = moving([{ kind: "alcancar", objective: "Alcance o gerente", vehicle: "neide", radius: 8, hold: 2 }]);
    at.x = 50;
    expect(run.update(1, view({ player: { x: 0, z: 0 } }))).toBeNull();
    expect(run.update(1, view({ player: { x: 0, z: 0 }, arrived: ["neide"] }))).toEqual({ type: "fail", reason: "O sedã preto fugiu" });
  });

  it("ficar: conta só dentro do raio, pausa fora (não zera) e mostra os segundos que faltam", () => {
    const { run } = moving([{ kind: "ficar", objective: "Segure a porta do cofre", target: { kind: "ponto", x: 10, z: 0 }, radius: 4, hold: 20 }]);
    expect(run.objective(view()).text).toBe("Segure a porta do cofre: 20 s");
    expect(run.update(8, view({ player: { x: 9, z: 0 } }))).toBeNull();
    expect(run.objective(view()).text).toBe("Segure a porta do cofre: 12 s");
    // saiu do raio: o tempo para, mas o que já passou fica
    expect(run.update(30, view({ player: { x: 30, z: 0 } }))).toBeNull();
    expect(run.objective(view()).text).toBe("Segure a porta do cofre: 12 s");
    expect(run.update(11.9, view({ player: { x: 10, z: 1 } }))).toBeNull();
    expect(run.update(0.2, view({ player: { x: 10, z: 1 } }))).toEqual({ type: "done" });
  });

  it("ir com horário: só vale chegando no horário (que pode passar da meia-noite)", () => {
    expect(inHours(1, [0, 4])).toBe(true);
    expect(inHours(4, [0, 4])).toBe(false);
    expect(inHours(23.5, [22, 3])).toBe(true);
    expect(inHours(2.9, [22, 3])).toBe(true);
    expect(inHours(12, [22, 3])).toBe(false);
    const { run } = moving([{ kind: "ir", objective: "Chegue ao banco de madrugada", target: { kind: "ponto", x: 0, z: 0 }, radius: 10, hours: [0, 4] }]);
    expect(run.objective(view({ hour: 15 })).text).toBe("Chegue ao banco de madrugada (só das 0h às 4h)");
    expect(run.objective(view({ hour: 2 })).text).toBe("Chegue ao banco de madrugada");
    expect(run.update(1, view({ hour: 15 }))).toBeNull();
    expect(run.update(1, view({ hour: 0.5 }))).toEqual({ type: "done" });
  });
});

describe("missões: motor do capítulo 4 (v0.35.0)", () => {
  function plane(steps: MissionDef["steps"]) {
    const at: { x: number; z: number } | null = { x: 0, z: 0 };
    const state = { at: at as { x: number; z: number } | null };
    const def: MissionDef = {
      id: "x",
      title: "x",
      chapter: "c",
      giver: "zelia",
      reward: 1,
      requires: [],
      protect: [],
      vehicles: { garca: { name: "o bimotor da Lia", spec: "garca", color: [1, 1, 1], near: { kind: "ponto", x: 0, z: 0 }, plane: true } },
      steps,
    };
    const run = new MissionRun(def, (t) => (t.kind === "carro" ? state.at : where(t)));
    return { run, state };
  }
  const voar = { kind: "voar" as const, objective: "Voe para o sul, por cima do mar", vehicle: "garca", target: { kind: "ponto" as const, x: 0, z: -2000 }, radius: 300, alt: 80 };

  it("voar: só vale pilotando o avião da missão, perto do alvo e alto o bastante", () => {
    const { run, state } = plane([{ kind: "entrar", objective: "Entre no bimotor", vehicle: "garca" }, voar]);
    expect(run.update(1, view({ vehicle: "garca" }))).toEqual({ type: "step", index: 1 });
    // fora do avião, o objetivo manda voltar para ele
    expect(run.objective(view({ vehicle: null }))).toEqual({ text: "Volte para o bimotor da Lia", target: { kind: "carro", id: "garca" } });
    expect(run.objective(view({ vehicle: "garca" }))).toEqual({ text: "Voe para o sul, por cima do mar", target: voar.target });
    state.at = { x: 0, z: -1900 };
    // perto do alvo, mas baixo demais
    expect(run.update(1, view({ vehicle: "garca", player: { x: 0, z: -1900 }, altitude: 40 }))).toBeNull();
    // alto, mas noutro avião
    expect(run.update(1, view({ vehicle: "outro", player: { x: 0, z: -1900 }, altitude: 200 }))).toBeNull();
    // alto e longe
    expect(run.update(1, view({ vehicle: "garca", player: { x: 0, z: -1000 }, altitude: 200 }))).toBeNull();
    expect(run.update(1, view({ vehicle: "garca", player: { x: 0, z: -1900 }, altitude: 120 }))).toEqual({ type: "done" });
  });

  it("voar: o avião caiu (sumiu da missão) e o jogador está fora dele: perdeu o avião", () => {
    const { run, state } = plane([voar]);
    expect(run.update(1, view({ vehicle: "garca", altitude: 30 }))).toBeNull();
    state.at = null;
    expect(run.update(1, view({ vehicle: null }))).toEqual({ type: "fail", reason: "Você perdeu o bimotor da Lia" });
  });

  it("avião e viatura nos dados do veículo da missão", () => {
    const { run } = plane([voar]);
    expect(run.def.vehicles!.garca!.plane).toBe(true);
    const viatura: MissionDef["vehicles"] = { v: { name: "a viatura", spec: "sereno", color: [1, 1, 1], near: { kind: "ponto", x: 0, z: 0 }, police: true, drive: { to: { kind: "ponto", x: 9, z: 9 } } } };
    expect(viatura!.v!.police).toBe(true);
  });
});

describe("missões: progresso gravado", () => {
  it("libera uma missão por vez, recompensa uma vez e ignora lixo gravado", () => {
    const p = StoryProgress.load({ v: STORY_VERSION, done: ["primeiro-dia", 7, "inexistente"] }, CH1_MISSIONS);
    expect([...p.done]).toEqual(["primeiro-dia"]);
    expect(p.available(CH1_MISSIONS).map((m) => m.id)).toEqual(["desmanche"]);
    expect(p.complete("desmanche")).toBe(true);
    expect(p.complete("desmanche")).toBe(false);
    expect(p.available(CH1_MISSIONS).map((m) => m.id)).toEqual(["entrega-no-morro"]);
    p.complete("entrega-no-morro");
    // a quarta é do Cação
    expect(p.available(CH1_MISSIONS).map((m) => [m.id, m.giver])).toEqual([["taxa-de-protecao", "cacao"]]);
    p.complete("taxa-de-protecao");
    expect(p.chapterDone(CH1_MISSIONS, CHAPTER_1)).toBe(false);
    p.complete("primeiro-assalto");
    expect(p.chapterDone(CH1_MISSIONS, CHAPTER_1)).toBe(true);
    expect(p.available(CH1_MISSIONS)).toEqual([]);
    expect(StoryProgress.load(null, CH1_MISSIONS).available(CH1_MISSIONS).map((m) => m.id)).toEqual(["primeiro-dia"]);
    expect(StoryProgress.load({ v: STORY_VERSION, done: "x" }, CH1_MISSIONS).done.size).toBe(0);
    const ids = CH1_MISSIONS.map((m) => m.id);
    expect(JSON.parse(JSON.stringify(p))).toEqual({ v: STORY_VERSION, done: ids, flags: ids.map((id) => `feito:${id}`), prologue: false });
  });

  it("marcas e abertura: grava, lê, deixa de lado a história antiga e zera num jogo novo", () => {
    // gravado antes da v0.14.0 (sem versão, história antiga): recomeça, com a abertura nova
    for (const old of [{ done: ["primeiro-dia"] }, { done: ["primeiro-dia", "entrega-no-morro"], flags: ["pagou-taxa"], prologue: true }]) {
      const p = StoryProgress.load(old, MISSIONS);
      expect(p.done.size + p.flags.size).toBe(0);
      expect(p.prologue).toBe(false);
    }
    const fresh = StoryProgress.load(null, MISSIONS);
    expect(fresh.prologue).toBe(false);
    const p = StoryProgress.load({ v: STORY_VERSION, done: [], flags: ["apertou-toninho", 3, "_temporaria", "x".repeat(90)], prologue: true }, MISSIONS);
    expect([...p.flags]).toEqual(["apertou-toninho"]);
    expect(p.prologue).toBe(true);
    const again = StoryProgress.load(JSON.parse(JSON.stringify(p)), MISSIONS);
    expect([...again.flags]).toEqual(["apertou-toninho"]);
    expect(again.prologue).toBe(true);
    p.complete("primeiro-dia");
    p.reset();
    expect(p.done.size + p.flags.size).toBe(0);
    expect(p.prologue).toBe(false);
  });

  it("tempo de leitura das falas e relógio", () => {
    expect(lineDuration("Oi")).toBe(2.4);
    expect(lineDuration("x".repeat(400))).toBe(9);
    expect(lineDuration("x".repeat(80))).toBeCloseTo(5.74, 2);
    expect(formatTimer(150)).toBe("2:30");
    expect(formatTimer(4.2)).toBe("0:05");
    expect(formatTimer(-3)).toBe("0:00");
  });
});
