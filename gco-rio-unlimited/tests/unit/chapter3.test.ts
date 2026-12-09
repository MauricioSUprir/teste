import { describe, expect, it } from "vitest";
import { CHAPTER_3, CONTACTS, MISSIONS } from "../../src/story/book";
import { CH3_MISSIONS, CH3_TOPICS, DEDE_CONTACT } from "../../src/story/chapter3";
import { DialogueRun, beatTexts, test } from "../../src/story/dialogue";
import { MissionRun, STORY_VERSION, StoryProgress, type Point, type TargetRef, type WorldView } from "../../src/story/missions";
import { vehicleSpecById } from "../../src/vehicles/specs";
import { createOrlaLayout } from "../../src/world/orla/layout";
import { createPlaces } from "../../src/world/places/places";
import { createRegion } from "../../src/world/regiao/regiao";
import { createDistrictLots, lotNames } from "../../src/world/regiao/bairros";

const byId = (id: string) => MISSIONS.find((m) => m.id === id)!;

function view(over: Partial<WorldView> = {}): WorldView {
  return { player: { x: 0, z: 0 }, vehicle: null, speed: 0, wanted: 0, down: null, talking: false, interacted: false, dead: [], robbed: null, left: () => 0, arrived: [], stopped: [], hour: 12, ...over };
}

/** Termina a conversa do passo atual (a escolha grava as marcas no meio). */
function talk(run: MissionRun, flags?: Set<string>, set: string[] = []): ReturnType<MissionRun["update"]> {
  run.update(0.1, view({ talking: true }));
  for (const f of set) flags?.add(f);
  return run.update(0.3, view());
}

/** Lugares de mentira: cada alvo num ponto conhecido; os carros andam (`cars`). */
function world() {
  const cars = new Map<string, Point | null>();
  const lote = (t: Extract<TargetRef, { kind: "lote" }>): Point => ({ x: 1000 + t.dx, z: 2000 + t.dz + (t.name.length % 7) * 100 });
  const lugar = (t: Extract<TargetRef, { kind: "lugar" }>): Point => ({ x: -120, z: t.spot === "rua" ? 32 : t.spot === "porta" ? 45 : 52 });
  const where = (t: TargetRef): Point | null => {
    switch (t.kind) {
      case "contato":
        return t.id === "cacao" ? { x: -40, z: 70 } : { x: 900, z: 120 };
      case "carro":
        return cars.get(t.id) ?? null;
      case "ponto":
        return { x: t.x, z: t.z };
      case "lote":
        return lote(t);
      case "lugar":
        return lugar(t);
      default:
        return null;
    }
  };
  return { cars, where, lote, lugar };
}

function run(id: string, flags = new Set<string>()) {
  const w = world();
  const r = new MissionRun(byId(id), w.where, (c) => CONTACTS.find((x) => x.id === c)?.name ?? c, (c) => test(c, { flags, money: () => 0 }));
  return { run: r, w, flags };
}

describe("capítulo 3 \"Centro Antigo\": dados", () => {
  it("cinco missões em ordem: Dona Zélia, Cação e três do Dedé, uma pedindo a outra", () => {
    expect(CHAPTER_3).toBe("Capítulo 3: Centro Antigo");
    expect(CH3_MISSIONS.map((m) => [m.id, m.giver, m.requires])).toEqual([
      ["a-contadora", "zelia", ["esconderijo"]],
      ["a-planta", "cacao", ["a-contadora"]],
      ["carro-forte", "dede", ["a-planta"]],
      ["a-equipe", "dede", ["carro-forte"]],
      ["mare-alta", "dede", ["a-equipe"]],
    ]);
    expect(CH3_MISSIONS.every((m) => m.chapter === CHAPTER_3 && m.reward > 0)).toBe(true);
    // o assalto ao banco é o maior pagamento dos capítulos 1 a 3
    const max = Math.max(...MISSIONS.slice(0, MISSIONS.indexOf(byId("mare-alta"))).map((m) => m.reward));
    expect(byId("mare-alta").reward).toBeGreaterThan(max);
  });

  it("o Dedé é contato novo, no Centro Antigo, com assuntos que dependem da história", () => {
    // o primeiro contato depois dos do capítulo 1 (a Lia, do capítulo 4, vem depois)
    expect(CONTACTS.map((c) => c.id).slice(4, 5)).toEqual(["dede"]);
    expect(DEDE_CONTACT.at).toMatchObject({ kind: "lote", name: "Lanchonete Matriz" });
    const dede = CONTACTS.find((c) => c.id === "dede")!;
    const options = (flags: string[]) => {
      const r = new DialogueRun(dede.talk, { flags: new Set(flags), money: () => 0, apply: () => {} });
      for (let i = 0; i < 20 && (r.view.kind === "fala" || r.view.kind === "narracao"); i++) r.next();
      return r.view.kind === "escolha" ? r.view.options : [];
    };
    expect(options([])).not.toContain("E o cofre do Maré Alta?");
    expect(options(["feito:a-planta"])).toContain("E o cofre do Maré Alta?");
    expect(options(["feito:a-planta", "feito:mare-alta"])).not.toContain("E o cofre do Maré Alta?");
    expect(options(["feito:a-planta", "feito:mare-alta"])).toContain("E agora?");
    expect(options([]).at(-1)).toBe("Até mais.");
  });

  it("assuntos do capítulo 3 só depois da missão certa, uma vez por conversa, e entram nas conversas", () => {
    const ids = new Set(MISSIONS.map((m) => m.id));
    for (const [id, extra] of Object.entries(CH3_TOPICS)) {
      const c = CONTACTS.find((x) => x.id === id);
      expect(c, id).toBeTruthy();
      const texts = beatTexts(c!.talk).map((l) => l.text);
      for (const o of extra) {
        const conds = typeof o.if === "string" ? [o.if] : (o.if ?? []);
        const done = conds.find((x) => x.startsWith("feito:"));
        expect(done && ids.has(done.slice(6)), `${id}: ${o.text}`).toBe(true);
        expect(o.set?.every((f) => f.startsWith("_")), `${id}: ${o.text}`).toBe(true);
        for (const l of beatTexts(o.then ?? [])) expect(texts, `${id}: ${o.text}`).toContain(l.text);
      }
    }
  });

  it("os lugares existem no mapa, uma vez só: lotérica, padaria, depósito, lanchonete, sítio e o Banco Maré Alta da orla", () => {
    const layout = createOrlaLayout(2026);
    const region = createRegion(layout);
    const names = [...lotNames(createDistrictLots(region.net, layout.seed)).values()];
    const cited = new Set<string>();
    const scan = (t: TargetRef | undefined) => t?.kind === "lote" && cited.add(t.name);
    for (const m of CH3_MISSIONS) {
      for (const s of m.steps) if ("target" in s) scan(s.target as TargetRef);
      for (const g of Object.values(m.groups ?? {})) scan(g.at);
      for (const v of Object.values(m.vehicles ?? {})) {
        scan(v.near);
        scan(v.drive?.to);
      }
    }
    scan(DEDE_CONTACT.at);
    expect([...cited].sort()).toEqual(["Lanchonete Matriz", "Logística Maré Alta", "Lotérica Trevo da Sorte", "Padaria Aurora", "Sítio do Durval"]);
    for (const n of cited) expect(names.filter((x) => x === n), n).toHaveLength(1);
    // o banco: há dois Maré Alta na orla; a história usa o da primeira fileira
    const bancos = createPlaces(layout).filter((p) => p.kind === "banco" && p.name === "Banco Maré Alta");
    expect(bancos.length).toBeGreaterThan(1);
    expect(bancos.filter((p) => p.row === 0)).toHaveLength(1);
  });

  it("o carro-forte existe, é pesado e grande; os carros com motorista têm para onde ir", () => {
    const forte = vehicleSpecById("forte")!;
    expect(forte.kind).toBe("car");
    for (const id of ["brisa", "sereno", "mutirao"]) {
      const s = vehicleSpecById(id)!;
      expect(forte.mass).toBeGreaterThan(s.mass);
      expect(forte.length).toBeGreaterThan(s.length);
    }
    expect(forte.wheelbase / 2 + forte.wheelRadius).toBeLessThan(forte.length / 2);
    for (const m of CH3_MISSIONS) {
      for (const [id, v] of Object.entries(m.vehicles ?? {})) {
        expect(vehicleSpecById(v.spec), `${m.id}: ${id}`).toBeTruthy();
        // na vaga certa e virado para a rua
        expect(v.exact, `${m.id}: ${id}`).toBeTruthy();
      }
      for (const s of m.steps) for (const id of s.go ?? []) expect(m.vehicles?.[id]?.drive, `${m.id}: go ${id}`).toBeTruthy();
    }
    // a Contadora vai à padaria; o gerente sobe para casa, longe do banco
    const neide = byId("a-contadora").vehicles!.neide!;
    const otavio = byId("a-planta").vehicles!.otavio!;
    const d = (a: TargetRef, b: TargetRef) => (a.kind === "ponto" && b.kind === "ponto" ? Math.hypot(a.x - b.x, a.z - b.z) : NaN);
    expect(d(neide.near, neide.drive!.to)).toBeGreaterThan(800);
    expect(d(otavio.near, otavio.drive!.to)).toBeGreaterThan(600);
  });
});

describe("capítulo 3: andamento", () => {
  it("libera as missões na ordem, depois do esconderijo do capítulo 2", () => {
    const before = MISSIONS.slice(0, MISSIONS.indexOf(byId("a-contadora"))).map((m) => m.id);
    const p = StoryProgress.load({ v: STORY_VERSION, done: before }, MISSIONS);
    expect(p.chapterDone(MISSIONS, CHAPTER_3)).toBe(false);
    for (const m of CH3_MISSIONS) {
      expect(p.available(MISSIONS).map((x) => [x.id, x.giver])).toEqual([[m.id, m.giver]]);
      p.complete(m.id);
    }
    expect(p.chapterDone(MISSIONS, CHAPTER_3)).toBe(true);
    // depois do Maré Alta, só o começo do capítulo 4
    expect(p.available(MISSIONS).map((m) => m.id)).toEqual(["a-piloto"]);
  });

  it("A Contadora: esperar na lotérica, seguir o sedã de longe, ouvir a conversa na padaria", () => {
    const { run: r, w } = run("a-contadora");
    expect(r.step.kind).toBe("conversa");
    talk(r);
    expect(r.step.kind).toBe("ir");
    expect(r.step.spawn).toEqual(["neide"]);
    const loterica = w.lote({ kind: "lote", name: "Lotérica Trevo da Sorte", dx: 0, dz: 0 });
    // de carro vale: o sedã sai daqui
    expect(r.update(0.1, view({ player: loterica, vehicle: "outro" }))).toEqual({ type: "step", index: 2 });
    expect(r.step.kind).toBe("seguir");
    expect(r.step.go).toEqual(["neide"]);
    w.cars.set("neide", { x: loterica.x + 60, z: loterica.z });
    expect(r.objective(view({ player: { x: loterica.x + 50, z: loterica.z } })).text).toMatch(/perto demais/);
    expect(r.objective(view({ player: { x: loterica.x, z: loterica.z } })).text).not.toMatch(/\(/);
    // colado por 5 s, ela percebe
    const { run: r2, w: w2 } = run("a-contadora");
    talk(r2);
    r2.update(0.1, view({ player: loterica }));
    w2.cars.set("neide", { x: loterica.x + 60, z: loterica.z });
    expect(r2.update(5.1, view({ player: { x: loterica.x + 55, z: loterica.z } }))).toBeNull();
    expect(r2.update(0.1, view({ player: { x: loterica.x + 55, z: loterica.z } }))).toEqual({ type: "fail", reason: "A Contadora viu você na cola" });
    // chegou na padaria: o passo termina e ela desce para conversar
    expect(r.update(0.1, view({ player: { x: loterica.x, z: loterica.z }, arrived: ["neide"] }))).toEqual({ type: "step", index: 3 });
    expect(r.step).toMatchObject({ kind: "ir", onFoot: true, spawn: ["conversa"] });
    const escuta = w.lote({ kind: "lote", name: "Padaria Aurora", dx: 6, dz: 1.5 });
    expect(r.update(0.1, view({ player: escuta, vehicle: "outro" }))).toBeNull();
    expect(r.update(0.1, view({ player: escuta }))).toEqual({ type: "step", index: 4 });
    expect(r.update(0.1, view({ interacted: true }))).toEqual({ type: "step", index: 5 });
    expect(talk(r)).toEqual({ type: "done" });
  });

  it("A planta: o sedã do gerente sai do banco; encostar, parar, pegar a pasta, despistar e levar ao Dedé", () => {
    const { run: r, w } = run("a-planta");
    talk(r);
    expect(r.step.spawn).toEqual(["otavio"]);
    expect(r.update(0.1, view({ player: w.lugar({ kind: "lugar", place: "banco", name: "Banco Maré Alta", row: 0, spot: "rua" }), vehicle: "outro" }))).toEqual({ type: "step", index: 2 });
    expect(r.step).toMatchObject({ kind: "alcancar", vehicle: "otavio", go: ["otavio"] });
    w.cars.set("otavio", { x: 0, z: 300 });
    // chegou em casa antes: fugiu
    const { run: r2, w: w2 } = run("a-planta");
    talk(r2);
    r2.update(0.1, view({ player: { x: -120, z: 32 }, vehicle: "outro" }));
    w2.cars.set("otavio", { x: 57, z: 942 });
    expect(r2.update(0.6, view({ arrived: ["otavio"] }))).toEqual({ type: "fail", reason: "O sedã do gerente fugiu" });
    // encostou por 2 s: ele para, desce correndo e a polícia vem
    expect(r.update(1, view({ player: { x: 3, z: 300 }, vehicle: "outro" }))).toBeNull();
    expect(r.update(1.1, view({ player: { x: 3, z: 300 }, vehicle: "outro" }))).toEqual({ type: "step", index: 3 });
    expect(r.step).toMatchObject({ kind: "interagir", halt: ["otavio"], spawn: ["otavio-foge"], alert: 2, target: { kind: "carro", id: "otavio" } });
    expect(r.update(0.1, view({ interacted: true }))).toEqual({ type: "step", index: 4 });
    talk(r);
    expect(r.step.kind).toBe("despistar");
    expect(r.update(0.1, view({ wanted: 2 }))).toBeNull();
    expect(r.update(0.1, view({ wanted: 0 }))).toEqual({ type: "step", index: 6 });
    // o Dedé: a pé
    expect(r.update(0.1, view({ player: { x: 900, z: 120 }, vehicle: "outro" }))).toBeNull();
    expect(r.update(0.1, view({ player: { x: 900, z: 120 } }))).toEqual({ type: "step", index: 7 });
    expect(talk(r)).toEqual({ type: "done" });
  });

  it("Carro-forte: vigilantes armados no pátio, uniformes, carro-forte com polícia, sítio sem polícia atrás", () => {
    const m = byId("carro-forte");
    expect(m.groups!.vigias!.behavior).toBe("armado");
    expect(m.groups!.vigias!.members).toHaveLength(4);
    expect(m.vehicles!.forte!.spec).toBe("forte");
    expect(m.scrap).toEqual(["forte"]);
    expect(m.steps.map((s) => s.kind)).toEqual(["conversa", "ir", "expulsar", "interagir", "entrar", "levar", "sair", "conversa"]);
    const { run: r, w } = run("carro-forte");
    talk(r);
    expect(r.step.spawn).toEqual(["vigias", "forte"]);
    r.update(0.1, view({ player: w.lote({ kind: "lote", name: "Logística Maré Alta", dx: 0, dz: 4 }) }));
    expect(r.step.kind).toBe("expulsar");
    r.update(0.5, view({ left: () => 0 }));
    expect(r.step.kind).toBe("interagir");
    r.update(0.1, view({ interacted: true }));
    expect(r.step).toMatchObject({ kind: "entrar", vehicle: "forte", alert: 2 });
    r.update(0.1, view({ vehicle: "forte" }));
    const porteira = w.lote({ kind: "lote", name: "Sítio do Durval", dx: -3.3, dz: 1.5 });
    // com a polícia atrás não conta
    expect(r.update(0.1, view({ player: porteira, vehicle: "forte", wanted: 2 }))).toBeNull();
    expect(r.update(0.1, view({ player: porteira, vehicle: "forte" }))).toEqual({ type: "step", index: 6 });
    r.update(0.1, view({ player: porteira }));
    expect(talk(r)).toEqual({ type: "done" });
  });

  it("A equipe: o Cação, o Russo (só com o acordo do capítulo 2) ou ninguém; e o jeito, que muda o plano", () => {
    const m = byId("a-equipe");
    const choice = m.steps[0]!.kind === "conversa" ? m.steps[0]!.beats.find((b) => "choose" in b) : undefined;
    const russo = choice && "choose" in choice ? choice.choose.find((o) => o.set?.includes("equipe-russo")) : undefined;
    expect(russo?.if).toBe("acordo-moreira");
    for (const [team, extra] of [
      ["equipe-cacao", ["ir", "conversa"]],
      ["equipe-russo", ["ir", "conversa"]],
      ["equipe-sozinho", []],
    ] as const) {
      const flags = new Set<string>();
      const { run: r, w } = run("a-equipe", flags);
      const seen: string[] = [];
      expect(talk(r, flags, [team, "jeito-silencioso"])?.type).toBe("step");
      for (let i = 0; i < extra.length; i++) {
        seen.push(r.step.kind);
        if (r.step.kind === "ir") r.update(0.1, view({ player: w.where(r.step.target)! }));
        else talk(r);
      }
      expect(seen, team).toEqual(extra);
      // o sítio: o Dedé na varanda, a planta na mesa
      expect(r.step).toMatchObject({ kind: "ir", spawn: ["dede-sitio"], leave: ["russo"] });
      r.update(0.1, view({ player: w.where(r.step.kind === "ir" ? r.step.target : { kind: "contato", id: "x" })! }));
      expect(r.step.kind).toBe("interagir");
      r.update(0.1, view({ interacted: true }));
      expect(talk(r)).toEqual({ type: "done" });
    }
  });

  it("Maré Alta em silêncio: carro-forte até o banco, só de madrugada, 40 s de vigia, malotes e sítio", () => {
    const flags = new Set(["jeito-silencioso", "equipe-cacao"]);
    const { run: r, w } = run("mare-alta", flags);
    talk(r);
    expect(r.step).toMatchObject({ kind: "ir", spawn: ["forte-sitio"] });
    r.update(0.1, view({ player: { x: -367, z: 881.6 } }));
    r.update(0.1, view({ vehicle: "forte-sitio" }));
    expect(r.step).toMatchObject({ kind: "levar", vehicle: "forte-sitio" });
    const rua = w.lugar({ kind: "lugar", place: "banco", name: "Banco Maré Alta", row: 0, spot: "rua" });
    r.update(0.1, view({ player: rua, vehicle: "forte-sitio" }));
    expect(r.step.kind).toBe("sair");
    r.update(0.1, view({ player: rua }));
    // a porta do banco: de dia não vale
    const porta = w.lugar({ kind: "lugar", place: "banco", name: "Banco Maré Alta", row: 0, spot: "porta" });
    expect(r.objective(view({ hour: 15 })).text).toMatch(/só das 0h às 5h/);
    expect(r.update(0.1, view({ player: porta, hour: 15 }))).toBeNull();
    expect(r.update(0.1, view({ player: porta, hour: 2 }))?.type).toBe("step");
    expect(r.step).toMatchObject({ kind: "ficar", hold: 40 });
    const cofre = w.lugar({ kind: "lugar", place: "banco", name: "Banco Maré Alta", row: 0, spot: "balcao" });
    expect(r.update(39, view({ player: cofre, hour: 2 }))).toBeNull();
    expect(r.update(1.1, view({ player: cofre, hour: 2 }))?.type).toBe("step");
    expect(r.step).toMatchObject({ kind: "interagir", alert: 2 });
    r.update(0.1, view({ interacted: true }));
    r.update(0.1, view({ vehicle: "forte-sitio" }));
    expect(r.step).toMatchObject({ kind: "levar", clean: true, spawn: ["dede-sitio"] });
    const porteira = w.lote({ kind: "lote", name: "Sítio do Durval", dx: -3.3, dz: 1.5 });
    expect(r.update(0.1, view({ player: porteira, vehicle: "forte-sitio", wanted: 2 }))).toBeNull();
    r.update(0.1, view({ player: porteira, vehicle: "forte-sitio" }));
    expect(r.step.kind).toBe("sair");
    r.update(0.1, view({ player: porteira }));
    r.update(0.1, view({ player: w.lote({ kind: "lote", name: "Sítio do Durval", dx: -5.5, dz: -2.6 }) }));
    expect(r.step.kind).toBe("conversa");
    expect(talk(r)).toEqual({ type: "done" });
  });

  it("Maré Alta na marra: o carro-forte já está na porta, render o caixa, segurar 30 s com a polícia, fugir", () => {
    const flags = new Set(["jeito-marra", "equipe-sozinho"]);
    const { run: r, w } = run("mare-alta", flags);
    talk(r);
    expect(r.step).toMatchObject({ kind: "ir", onFoot: true, spawn: ["forte-banco", "dede-cofre"] });
    expect(r.step.kind === "ir" && r.step.hours).toBeFalsy();
    const porta = w.lugar({ kind: "lugar", place: "banco", name: "Banco Maré Alta", row: 0, spot: "porta" });
    r.update(0.1, view({ player: porta }));
    expect(r.step).toMatchObject({ kind: "assaltar", target: { place: "banco", spot: "balcao", row: 0 } });
    r.update(0.1, view({ robbed: "Banco Maré Alta" }));
    expect(r.step).toMatchObject({ kind: "ficar", hold: 30, alert: 4 });
    const cofre = w.lugar({ kind: "lugar", place: "banco", name: "Banco Maré Alta", row: 0, spot: "balcao" });
    r.update(30.1, view({ player: cofre, wanted: 4 }));
    expect(r.step.kind).toBe("interagir");
    r.update(0.1, view({ interacted: true }));
    expect(r.step).toMatchObject({ kind: "entrar", vehicle: "forte-banco" });
    r.update(0.1, view({ vehicle: "forte-banco" }));
    expect(r.step).toMatchObject({ kind: "levar", vehicle: "forte-banco", clean: true });
  });

  it("o fim do capítulo prepara o 4: o Vando e o Brandão vão saber, e um avião vai para o aeroporto", () => {
    const end = byId("mare-alta").steps.at(-1)!;
    const lines = end.kind === "conversa" ? beatTexts(end.beats).map((l) => l.text).join("\n") : "";
    expect(lines).toMatch(/Vando/);
    expect(lines).toMatch(/Brandão/);
    expect(lines).toMatch(/aeroporto/);
  });
});
