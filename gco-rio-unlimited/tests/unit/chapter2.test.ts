import { describe, expect, it } from "vitest";
import { CHAPTER_1, CHAPTER_2, CHAPTER_3, CHAPTER_4, CHAPTERS, CONTACTS, HIDEOUT, MISSIONS, withTopics } from "../../src/story/book";
import { CONTACTS as CH1_CONTACTS, MISSIONS as CH1_MISSIONS } from "../../src/story/chapter1";
import { CH2_MISSIONS, CH2_TOPICS } from "../../src/story/chapter2";
import { CH3_MISSIONS } from "../../src/story/chapter3";
import { CH4_MISSIONS } from "../../src/story/chapter4";
import { type Beat, DialogueRun, beatTexts, test } from "../../src/story/dialogue";
import { MissionRun, STORY_VERSION, StoryProgress, type Point, type TargetRef, type WorldView } from "../../src/story/missions";
import { boatSpecById } from "../../src/sea/boat";
import { vehicleSpecById } from "../../src/vehicles/specs";
import { createOrlaLayout } from "../../src/world/orla/layout";
import { createRegion } from "../../src/world/regiao/regiao";
import { DEPOSITOS, SITIOS, createDistrictLots, lotNames, sitioHouse } from "../../src/world/regiao/bairros";

const byId = (id: string) => MISSIONS.find((m) => m.id === id)!;
const kinds = (id: string) => byId(id).steps.map((s) => s.kind);

function view(over: Partial<WorldView> = {}): WorldView {
  return { player: { x: 0, z: 0 }, vehicle: null, speed: 0, wanted: 0, down: null, talking: false, interacted: false, dead: [], robbed: null, left: () => 0, arrived: [], stopped: [], hour: 12, ...over };
}

/** Termina a conversa do passo atual. */
function talk(run: MissionRun): ReturnType<MissionRun["update"]> {
  run.update(0.1, view({ talking: true }));
  return run.update(0.3, view());
}

/** Lugares de mentira: cada alvo num ponto conhecido; os carros podem sumir (fugiu). */
function world() {
  const cars = new Map<string, Point | null>([
    ["bau", { x: -696, z: 745 }],
    ["arraia", { x: -446, z: -112 }],
    ["cavala", { x: 260, z: -330 }],
  ]);
  const lote = (t: Extract<TargetRef, { kind: "lote" }>): Point => ({ x: 1000 + t.dx, z: 2000 + t.dz + (t.name.length % 7) * 100 });
  const where = (t: TargetRef): Point | null => {
    switch (t.kind) {
      case "contato":
        return { x: -1131, z: 458 };
      case "carro":
        return cars.get(t.id) ?? null;
      case "ponto":
        return { x: t.x, z: t.z };
      case "lote":
        return lote(t);
      default:
        return null;
    }
  };
  return { cars, where, lote };
}

describe("história: capítulos juntos", () => {
  it("capítulos em ordem; as missões de cada capítulo vêm antes das do seguinte", () => {
    expect(CHAPTERS.map((c) => c.title)).toEqual([CHAPTER_1, CHAPTER_2, CHAPTER_3, CHAPTER_4]);
    expect(CHAPTER_2).toBe("Capítulo 2: Cais Velho");
    expect(MISSIONS.slice(0, CH1_MISSIONS.length)).toEqual(CH1_MISSIONS);
    expect(MISSIONS.slice(CH1_MISSIONS.length, CH1_MISSIONS.length + CH2_MISSIONS.length)).toEqual(CH2_MISSIONS);
    const n12 = CH1_MISSIONS.length + CH2_MISSIONS.length;
    expect(MISSIONS.slice(n12, n12 + CH3_MISSIONS.length)).toEqual(CH3_MISSIONS);
    expect(MISSIONS.slice(n12 + CH3_MISSIONS.length)).toEqual(CH4_MISSIONS);
    for (const c of CHAPTERS) expect(c.end.length).toBeGreaterThan(20);
    // o fim de cada capítulo anuncia o próximo; o do 4 é o fim da história
    expect(CHAPTERS[0]!.end).toMatch(/capítulo 2/);
    expect(CHAPTERS[1]!.end).toMatch(/capítulo 3/);
    expect(CHAPTERS[2]!.end).toMatch(/capítulo 4/);
    expect(CHAPTERS[3]!.end).toMatch(/^Fim da história/);
  });

  it("assuntos novos entram nas conversas antes do \"até mais\", sem mexer no resto", () => {
    const talk: Beat[] = [
      { who: "A", text: "Oi" },
      { choose: [{ text: "um" }, { text: "dois" }, { text: "tchau", end: true }], loop: true },
    ];
    const out = withTopics(talk, [{ text: "novo" }]);
    expect(out[0]).toBe(talk[0]);
    const ch = out[1] as Extract<Beat, { choose: unknown }>;
    expect(ch.choose.map((o) => o.text)).toEqual(["um", "dois", "novo", "tchau"]);
    // a lista original não muda; sem assunto novo, é a mesma lista
    expect((talk[1] as Extract<Beat, { choose: unknown }>).choose).toHaveLength(3);
    expect(withTopics(talk, [])).toBe(talk);
    // os contatos são os mesmos, com os assuntos do capítulo 2
    // o Dedé (capítulo 3) entra no fim da lista
    expect(CONTACTS.map((c) => c.id)).toEqual([...CH1_CONTACTS.map((c) => c.id), "dede", "lia"]);
    for (const [id, extra] of Object.entries(CH2_TOPICS)) {
      const c = CONTACTS.find((x) => x.id === id)!;
      expect(c, id).toBeTruthy();
      const texts = beatTexts(c.talk).map((l) => l.text);
      for (const o of extra) for (const l of beatTexts(o.then ?? [])) expect(texts, `${id}: ${o.text}`).toContain(l.text);
    }
  });

  it("assuntos do capítulo 2 só aparecem depois da missão certa, e uma vez", () => {
    const ids = new Set(MISSIONS.map((m) => m.id));
    for (const [id, extra] of Object.entries(CH2_TOPICS)) {
      for (const o of extra) {
        const conds = typeof o.if === "string" ? [o.if] : (o.if ?? []);
        const done = conds.find((c) => c.startsWith("feito:"));
        expect(done && ids.has(done.slice(6)), `${id}: ${o.text}`).toBe(true);
        // marca temporária (com "_"): uma vez por conversa
        expect(o.set?.every((f) => f.startsWith("_")), `${id}: ${o.text}`).toBe(true);
      }
    }
    // o Vando: antes do armazém, sem o assunto "depois do porto"; depois, com
    const vando = CONTACTS.find((c) => c.id === "vando")!;
    const options = (flags: string[]) => {
      const run = new DialogueRun(vando.talk, { flags: new Set(flags), money: () => 0, apply: () => {} });
      for (let i = 0; i < 60 && (run.view.kind === "fala" || run.view.kind === "narracao"); i++) run.next();
      return run.view.kind === "escolha" ? run.view.options : [];
    };
    const base = ["feito:primeiro-dia", "feito:primeiro-assalto"];
    expect(options(base)).not.toContain("O que tem depois do porto?");
    expect(options([...base, "feito:armazem"])).toContain("O que tem depois do porto?");
    expect(options([...base, "feito:armazem", "feito:recado"])).toContain("E o Moreira?");
  });
});

describe("capítulo 2 \"Cais Velho\": dados", () => {
  it("cinco missões, com quem dá cada uma e o que cada uma pede antes", () => {
    expect(CH2_MISSIONS.map((m) => [m.id, m.giver, m.requires])).toEqual([
      ["carga-na-serra", "vando", ["primeiro-assalto"]],
      ["mare-cheia", "cacao", ["primeiro-assalto"]],
      ["armazem", "vando", ["carga-na-serra", "mare-cheia"]],
      ["recado", "zelia", ["armazem"]],
      ["esconderijo", "zelia", ["recado"]],
    ]);
    expect(CH2_MISSIONS.every((m) => m.chapter === CHAPTER_2 && m.reward > 0)).toBe(true);
    expect(HIDEOUT.mission).toBe("esconderijo");
  });

  it("o caminhão baú existe e é o maior e mais pesado dos carros; a lancha da fuga é um barco de verdade", () => {
    const bau = vehicleSpecById("bau");
    expect(bau?.kind).toBe("car");
    for (const id of ["brisa", "sereno", "mutirao", "cacamba"]) {
      const s = vehicleSpecById(id)!;
      expect(bau!.length).toBeGreaterThan(s.length);
      expect(bau!.mass).toBeGreaterThan(s.mass);
    }
    // as rodas cabem no comprimento (entre-eixos + raio dentro do carro)
    expect(bau!.wheelbase / 2 + bau!.wheelRadius).toBeLessThan(bau!.length / 2);
    for (const m of CH2_MISSIONS) {
      for (const [id, v] of Object.entries(m.vehicles ?? {})) {
        if (v.boat) expect(boatSpecById(v.spec), `${m.id}: ${id}`).toBeTruthy();
        else expect(vehicleSpecById(v.spec), `${m.id}: ${id}`).toBeTruthy();
        if (v.flee) {
          expect(v.boat).toBe(true);
          expect(v.flee.points.length).toBeGreaterThan(1);
          expect(v.flee.throttle).toBeGreaterThan(0);
          // vem em direção ao porto (de leste para oeste), longe da costa (z bem negativo)
          for (let i = 1; i < v.flee.points.length; i++) expect(v.flee.points[i]![0]).toBeLessThan(v.flee.points[i - 1]![0]);
          for (const [, z] of v.flee.points) expect(z).toBeLessThan(-150);
        }
      }
    }
  });

  it("passos: alcançar e parar apontam para a lancha que foge; turmas armadas só de quem atira", () => {
    for (const m of CH2_MISSIONS) {
      for (const s of m.steps) {
        if (s.kind === "alcancar") {
          expect(m.vehicles?.[s.vehicle]?.flee, `${m.id}`).toBeTruthy();
          expect(s.radius).toBeGreaterThan(5);
          expect(s.hold).toBeGreaterThan(0);
        }
        for (const id of s.halt ?? []) expect(m.vehicles?.[id]?.flee, `${m.id}: halt ${id}`).toBeTruthy();
        if (s.kind === "expulsar") expect(["hostil", "armado"]).toContain(m.groups?.[s.group]?.behavior);
      }
    }
    expect(kinds("mare-cheia")).toEqual(["conversa", "ir", "entrar", "alcancar", "entrar", "levar", "sair", "ir", "conversa"]);
    // os do Cais (escolta, pátio e capangas) atiram; o Moreira e o Cação, não
    expect(byId("carga-na-serra").groups!.escolta!.behavior).toBe("armado");
    expect(byId("armazem").groups!.patio!.members).toHaveLength(6);
    expect(byId("armazem").groups!.patio!.behavior).toBe("armado");
    expect(byId("recado").groups!.capangas!.behavior).toBe("armado");
    expect(byId("recado").groups!.moreira!.behavior).toBe("parado");
    expect(byId("mare-cheia").groups!.cacao!.replaces).toBe("cacao");
  });

  it("os lugares por nome existem no mapa: borracharia, depósito e o Sítio do Durval, com a porteira e a varanda certas", () => {
    const layout = createOrlaLayout(2026);
    const region = createRegion(layout);
    const lots = createDistrictLots(region.net, layout.seed);
    const names = lotNames(lots);
    const byName = (n: string) => [...names].filter(([, v]) => v === n).map(([l]) => l);
    // todo lote citado no capítulo 2 existe, e só uma vez
    const cited = new Set<string>();
    const scan = (t: TargetRef | undefined) => t?.kind === "lote" && cited.add(t.name);
    for (const m of CH2_MISSIONS) {
      for (const s of m.steps) if ("target" in s) scan(s.target as TargetRef);
      for (const g of Object.values(m.groups ?? {})) scan(g.at);
    }
    scan(HIDEOUT.rede.at);
    scan(HIDEOUT.bau.at);
    expect([...cited].sort()).toEqual(["Armazéns Gerais Oeste", "Borracharia do Zeca", "Sítio do Durval"]);
    for (const n of cited) expect(byName(n), n).toHaveLength(1);
    // nomes dos depósitos e dos sítios saem das listas
    for (const [l, n] of names) {
      if (l.kind === "deposito") expect(DEPOSITOS).toContain(n);
      if (l.kind === "sitio") expect(SITIOS).toContain(n);
    }
    // o Sítio do Durval: a porteira e a porta na frente da casa; a rede e o baú na varanda, dentro da largura da casa
    const durval = byName("Sítio do Durval")[0]!;
    const h = sitioHouse(durval);
    const porteira = byId("esconderijo").steps.find((s) => s.kind === "ir")!;
    const porta = byId("esconderijo").steps.find((s) => s.kind === "interagir")!;
    const at = (t: TargetRef) => t as Extract<TargetRef, { kind: "lote" }>;
    const pt = at((porteira as { target: TargetRef }).target);
    expect(Math.abs(pt.dx - h.gate)).toBeLessThan(0.15);
    expect(pt.dz).toBeGreaterThan(0);
    const frontDz = h.front - durval.d / 2;
    const varanda = [frontDz, frontDz + 2.6];
    for (const t of [at((porta as { target: TargetRef }).target), at(HIDEOUT.rede.at), at(HIDEOUT.bau.at)]) {
      expect(t.dz, `${t.dx}`).toBeGreaterThan(varanda[0]!);
      expect(t.dz, `${t.dx}`).toBeLessThan(varanda[1]!);
      expect(t.dx).toBeGreaterThan(h.hx - h.w / 2 + 0.3);
      expect(t.dx).toBeLessThan(h.hx + h.w / 2 - 0.3);
    }
    // a rede e o baú longe um do outro (não disputam o mesmo botão)
    expect(Math.abs(HIDEOUT.rede.at.kind === "lote" && HIDEOUT.bau.at.kind === "lote" ? HIDEOUT.rede.at.dx - HIDEOUT.bau.at.dx : 0)).toBeGreaterThan(4);
    // a mesma conta da montagem 3D: três números do sorteio do lote
    expect(sitioHouse(durval)).toEqual(h);
  });
});

describe("capítulo 2: andamento", () => {
  it("libera as missões na ordem: carga e maré (Vando e Cação), armazém, recado e esconderijo", () => {
    const p = StoryProgress.load({ v: STORY_VERSION, done: CH1_MISSIONS.map((m) => m.id) }, MISSIONS);
    expect(p.chapterDone(MISSIONS, CHAPTER_1)).toBe(true);
    expect(p.chapterDone(MISSIONS, CHAPTER_2)).toBe(false);
    expect(p.available(MISSIONS).map((m) => [m.id, m.giver])).toEqual([
      ["carga-na-serra", "vando"],
      ["mare-cheia", "cacao"],
    ]);
    p.complete("carga-na-serra");
    expect(p.available(MISSIONS).map((m) => m.id)).toEqual(["mare-cheia"]);
    p.complete("mare-cheia");
    expect(p.available(MISSIONS).map((m) => m.id)).toEqual(["armazem"]);
    p.complete("armazem");
    expect(p.available(MISSIONS).map((m) => [m.id, m.giver])).toEqual([["recado", "zelia"]]);
    p.complete("recado");
    expect(p.available(MISSIONS).map((m) => m.id)).toEqual(["esconderijo"]);
    p.complete("esconderijo");
    expect(p.chapterDone(MISSIONS, CHAPTER_2)).toBe(true);
    // o capítulo 3 começa com a Dona Zélia
    expect(p.available(MISSIONS).map((m) => [m.id, m.giver])).toEqual([["a-contadora", "zelia"]]);
    // jogo gravado antes do capítulo 2 (só o capítulo 1): continua de onde parou
    const old = StoryProgress.load(JSON.parse(JSON.stringify(StoryProgress.load({ v: STORY_VERSION, done: CH1_MISSIONS.map((m) => m.id) }, CH1_MISSIONS))), MISSIONS);
    expect(old.available(MISSIONS).map((m) => m.id)).toEqual(["carga-na-serra", "mare-cheia"]);
  });

  it("Carga na serra: caminhão na via expressa, escolta armada, entrega sem polícia na frente da borracharia", () => {
    const w = world();
    const run = new MissionRun(byId("carga-na-serra"), w.where);
    expect(run.step.kind).toBe("conversa");
    expect(talk(run)).toEqual({ type: "step", index: 1 });
    expect(run.step.spawn).toEqual(["bau", "escolta"]);
    // a 40 m do caminhão já começa a briga
    expect(run.update(0.1, view({ player: { x: -696.4 + 39, z: 744.9 } }))).toEqual({ type: "step", index: 2 });
    expect(run.update(0.5, view({ left: () => 2 }))).toBeNull();
    expect(run.update(0.1, view({ left: () => 0 }))).toEqual({ type: "step", index: 3 });
    expect(run.update(0.1, view({ vehicle: "bau" }))).toEqual({ type: "step", index: 4 });
    // o passo de levar começa com a polícia atrás (rastreador)
    expect(run.step.alert).toBe(2);
    const dest = w.lote({ kind: "lote", name: "Borracharia do Zeca", dx: 0, dz: 4 });
    expect(run.objective(view({ vehicle: "bau", wanted: 2 })).target).toBeNull();
    expect(run.update(0.1, view({ player: dest, vehicle: "bau", wanted: 2 }))).toBeNull();
    expect(run.update(0.1, view({ player: dest, vehicle: "bau", speed: 6 }))).toBeNull();
    expect(run.update(0.1, view({ player: dest, vehicle: "bau" }))).toEqual({ type: "step", index: 5 });
    expect(run.update(0.1, view())).toEqual({ type: "step", index: 6 });
    expect(talk(run)).toEqual({ type: "done" });
    expect(byId("carga-na-serra").scrap).toEqual(["bau"]);
  });

  it("Maré cheia: alcançar é ficar colado na lancha por 3 s; afastar zera; se ela chega ao fim, fugiu", () => {
    const w = world();
    const run = new MissionRun(byId("mare-cheia"), w.where);
    talk(run);
    expect(run.update(0.1, view({ player: { x: -436, z: -86 } }))).toEqual({ type: "step", index: 2 });
    expect(run.update(0.1, view({ vehicle: "arraia" }))).toEqual({ type: "step", index: 3 });
    expect(run.objective(view()).target).toEqual({ kind: "carro", id: "cavala" });
    const near = (d: number): Point => ({ x: 260 + d, z: -330 });
    // 2 s colado, depois longe: zera
    for (let i = 0; i < 4; i++) expect(run.update(0.5, view({ player: near(10), vehicle: "arraia" }))).toBeNull();
    expect(run.holdTime).toBeCloseTo(2, 5);
    expect(run.update(0.1, view({ player: near(30), vehicle: "arraia" }))).toBeNull();
    expect(run.holdTime).toBe(0);
    for (let i = 0; i < 5; i++) expect(run.update(0.5, view({ player: near(12), vehicle: "arraia" }))).toBeNull();
    expect(run.update(0.5, view({ player: near(12), vehicle: "arraia" }))).toEqual({ type: "step", index: 4 });
    // o passo seguinte para a lancha (halt) e pede para passar para ela
    expect(run.step.kind).toBe("entrar");
    expect(run.step.halt).toEqual(["cavala"]);
    expect(run.update(0.1, view({ vehicle: "cavala" }))).toEqual({ type: "step", index: 5 });
    expect(run.update(0.1, view({ player: { x: -440, z: -100 }, vehicle: "cavala" }))).toEqual({ type: "step", index: 6 });
    expect(run.update(0.1, view({ player: { x: -440, z: -100 } }))).toEqual({ type: "step", index: 7 });
    // a pé até o Cação
    expect(run.update(0.1, view({ player: { x: -436, z: -88 } }))).toEqual({ type: "step", index: 8 });
    expect(talk(run)).toEqual({ type: "done" });

    // a lancha que chega ao porto (sai do jogo) faz a missão falhar
    const w2 = world();
    const run2 = new MissionRun(byId("mare-cheia"), w2.where);
    talk(run2);
    run2.update(0.1, view({ player: { x: -436, z: -86 } }));
    run2.update(0.1, view({ vehicle: "arraia" }));
    expect(run2.step.kind).toBe("alcancar");
    w2.cars.set("cavala", null);
    expect(run2.update(0.6, view({ vehicle: "arraia" }))).toEqual({ type: "fail", reason: "A lancha dos do Cais fugiu" });
  });

  it("Armazém: limpar o pátio, revistar a guarita, despistar e levar o caderno ao Vando", () => {
    const w = world();
    const run = new MissionRun(byId("armazem"), w.where);
    expect(kinds("armazem")).toEqual(["conversa", "ir", "expulsar", "interagir", "conversa", "despistar", "ir", "conversa"]);
    talk(run);
    const portao = w.lote({ kind: "lote", name: "Armazéns Gerais Oeste", dx: 0, dz: 4 });
    expect(run.update(0.1, view({ player: portao, vehicle: "outro" }))).toEqual({ type: "step", index: 2 });
    expect(run.update(0.5, view({ left: () => 6 }))).toBeNull();
    expect(run.update(0.1, view({ left: () => 0 }))).toEqual({ type: "step", index: 3 });
    expect(run.update(0.1, view({ interacted: true }))).toEqual({ type: "step", index: 4 });
    expect(talk(run)).toEqual({ type: "step", index: 5 });
    expect(run.step.alert).toBe(2);
    expect(run.update(0.1, view({ wanted: 2 }))).toBeNull();
    expect(run.update(0.1, view({ wanted: 0 }))).toEqual({ type: "step", index: 6 });
    expect(run.update(0.1, view({ player: { x: -1131, z: 458 } }))).toEqual({ type: "step", index: 7 });
    expect(talk(run)).toEqual({ type: "done" });
  });

  it("Recado: entregar o Moreira (briga com os capangas) ou fazer acordo (todos vão embora)", () => {
    for (const choice of ["entregou-moreira", "acordo-moreira"]) {
      const flags = new Set<string>();
      const w = world();
      const run = new MissionRun(byId("recado"), w.where, (c) => c, (c) => test(c, { flags, money: () => 0 }));
      talk(run);
      // a pé: de carro não conta
      expect(run.update(0.1, view({ player: { x: -682, z: 835 }, vehicle: "outro" }))).toBeNull();
      expect(run.update(0.1, view({ player: { x: -682, z: 835 } }))).toEqual({ type: "step", index: 2 });
      // a escolha da conversa grava a marca antes do fim dela
      run.update(0.1, view({ talking: true }));
      flags.add(choice);
      const next = run.update(0.3, view());
      if (choice === "entregou-moreira") {
        expect(next).toEqual({ type: "step", index: 3 });
        expect(run.step.kind).toBe("expulsar");
        expect(run.step.leave).toEqual(["moreira"]);
        run.update(0.5, view({ left: () => 0 }));
        expect(run.step.kind).toBe("ir");
      } else {
        expect(next).toEqual({ type: "step", index: 6 });
        expect(run.step.leave).toEqual(["moreira", "capangas"]);
      }
      run.update(0.1, view({ player: { x: -1131, z: 458 } }));
      expect(run.step.kind).toBe("conversa");
      expect(talk(run)).toEqual({ type: "done" });
    }
  });

  it("Esconderijo: chave da Dona Zélia, porteira do sítio, abrir a casa", () => {
    const w = world();
    const run = new MissionRun(byId("esconderijo"), w.where);
    talk(run);
    const porteira = w.lote({ kind: "lote", name: "Sítio do Durval", dx: -3.3, dz: 1.5 });
    // de carro vale (é longe)
    expect(run.update(0.1, view({ player: porteira, vehicle: "outro" }))).toEqual({ type: "step", index: 2 });
    expect(run.objective(view()).text).toMatch(/Abra a casa/);
    expect(run.update(0.1, view({ interacted: true }))).toEqual({ type: "step", index: 3 });
    expect(talk(run)).toEqual({ type: "done" });
  });
});
