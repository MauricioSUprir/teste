import { describe, expect, it } from "vitest";
import { AIRCRAFT_SPECS } from "../../src/air/flight";
import { CHAPTER_4, CHAPTERS, CONTACTS, MISSIONS } from "../../src/story/book";
import { CH4_MISSIONS, CH4_POINTS, CH4_TOPICS, LIA_CONTACT } from "../../src/story/chapter4";
import { DialogueRun, test } from "../../src/story/dialogue";
import { MissionRun, STORY_VERSION, StoryProgress, type Point, type StepDef, type TargetRef, type WorldView } from "../../src/story/missions";
import { vehicleSpecById } from "../../src/vehicles/specs";
import { SEA_START_Z, setSeabed, waterDepthAt } from "../../src/world/orla/sea";
import { createOrlaLayout } from "../../src/world/orla/layout";
import { AEROPORTO } from "../../src/world/regiao/aeroporto";
import { createDistrictLots, lotNames } from "../../src/world/regiao/bairros";
import { createRegion } from "../../src/world/regiao/regiao";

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

/** Lugares de mentira: cada alvo num ponto conhecido; os carros e o avião andam (`cars`). */
function world() {
  const cars = new Map<string, Point | null>();
  const lote = (t: Extract<TargetRef, { kind: "lote" }>): Point => ({ x: 1000 + t.dx, z: 2000 + t.dz + (t.name.length % 7) * 100 });
  const where = (t: TargetRef): Point | null => {
    switch (t.kind) {
      case "contato":
        return t.id === "zelia" ? { x: 30, z: 40 } : t.id === "lia" ? { x: -1712, z: 226 } : { x: 900, z: 120 };
      case "carro":
        return cars.has(t.id) ? cars.get(t.id)! : null;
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

function run(id: string, flags = new Set<string>(), money = 0) {
  const w = world();
  const r = new MissionRun(byId(id), w.where, (c) => CONTACTS.find((x) => x.id === c)?.name ?? c, (c) => test(c, { flags, money: () => money }));
  return { run: r, w, flags };
}

const at = (p: Point | null, dx = 0, dz = 0): Point => ({ x: p!.x + dx, z: p!.z + dz });

describe("capítulo 4 \"A serra e o aeroporto\": dados", () => {
  it("cinco missões em ordem, cada uma pedindo a anterior, e o fim da história", () => {
    expect(CHAPTER_4).toBe("Capítulo 4: A serra e o aeroporto");
    expect(CH4_MISSIONS.map((m) => [m.id, m.giver, m.requires])).toEqual([
      ["a-piloto", "dede", ["mare-alta"]],
      ["transferencia", "zelia", ["a-piloto"]],
      ["cerco", "cacao", ["transferencia"]],
      ["a-serra", "dede", ["cerco"]],
      ["o-voo", "lia", ["a-serra"]],
    ]);
    expect(CH4_MISSIONS.every((m) => m.chapter === CHAPTER_4 && m.reward > 0)).toBe(true);
    // o voo leva o resto do Maré Alta: o maior pagamento da história
    const max = Math.max(...MISSIONS.filter((m) => m.id !== "o-voo").map((m) => m.reward));
    expect(byId("o-voo").reward).toBeGreaterThan(max);
    expect(CHAPTERS.at(-1)).toMatchObject({ title: CHAPTER_4 });
    expect(CHAPTERS.at(-1)!.end).toMatch(/^Fim da história/);
    // 20 missões no livro (o teste da abertura conta "de 20")
    expect(MISSIONS).toHaveLength(20);
  });

  it("os veículos existem: viatura pintada, caminhonete, o Garça da Lia é o avião da vaga do hangar 2", () => {
    for (const m of CH4_MISSIONS) {
      for (const [id, v] of Object.entries(m.vehicles ?? {})) {
        if (v.plane) expect(AIRCRAFT_SPECS.find((a) => a.id === v.spec), `${m.id}: ${id}`).toBeTruthy();
        else expect(vehicleSpecById(v.spec), `${m.id}: ${id}`).toBeTruthy();
      }
    }
    expect(byId("transferencia").vehicles!.viatura).toMatchObject({ police: true, drive: { driver: "os policiais" } });
    expect(byId("a-serra").vehicles!["blitz-1"]).toMatchObject({ police: true, exact: {} });
    const garca = byId("o-voo").vehicles!.garca!;
    expect(garca).toMatchObject({ plane: true, spec: "garca" });
    expect(garca.near).toEqual({ kind: "ponto", x: AEROPORTO.twinStand.x, z: AEROPORTO.twinStand.z });
  });

  it("a Lia é contato novo, do lado do Garça, e vai embora no fim; o Vando só sai no final em que o protagonista fica", () => {
    expect(CONTACTS.at(-1)!.id).toBe("lia");
    expect(LIA_CONTACT.at).toEqual(CH4_POINTS.LIA_SPOT);
    const lia = CH4_POINTS.LIA_SPOT as Extract<TargetRef, { kind: "ponto" }>;
    // no pátio, fora do hangar 2 e da asa do avião (16,6 m de envergadura)
    const A = AEROPORTO.apron;
    expect(lia.x > A.x0 && lia.x < A.x1 && lia.z > A.z0 && lia.z < A.z1).toBe(true);
    for (const h of AEROPORTO.hangars) expect(lia.x > h.x0 && lia.x < h.x1 && lia.z > h.z0 && lia.z < h.z1).toBe(false);
    const garca = AIRCRAFT_SPECS.find((a) => a.id === "garca")!;
    expect(Math.abs(lia.x - AEROPORTO.twinStand.x)).toBeGreaterThan(garca.span / 2 + 3);
    expect(Math.hypot(lia.x - AEROPORTO.twinStand.x, lia.z - AEROPORTO.twinStand.z)).toBeLessThan(25);
    // o portão de serviço: na rua dele, do lado de fora da cancela
    const p = CH4_POINTS.PORTAO as Extract<TargetRef, { kind: "ponto" }>;
    expect(p.x).toBe(AEROPORTO.serviceGate.x);
    expect(p.z).toBeGreaterThan(AEROPORTO.serviceGate.z);
    expect(p.z).toBeLessThan(AEROPORTO.serviceRoad[0]![1]);
    const flags = (f: string[]) => ({ flags: new Set(f), money: () => 0 });
    const vando = CONTACTS.find((c) => c.id === "vando")!;
    expect(test(LIA_CONTACT.gone, flags([]))).toBe(false);
    expect(test(LIA_CONTACT.gone, flags(["feito:o-voo"]))).toBe(true);
    expect(test(vando.gone, flags(["feito:o-voo", "final-sumir"]))).toBe(false);
    expect(test(vando.gone, flags(["feito:o-voo", "final-dividir"]))).toBe(false);
    expect(test(vando.gone, flags(["feito:o-voo", "final-ficar"]))).toBe(true);
    // ninguém mais vai embora
    expect(CONTACTS.filter((c) => c.gone).map((c) => c.id).sort()).toEqual(["lia", "vando"]);
  });

  it("assuntos do capítulo 4 aparecem nas conversas conforme a história anda", () => {
    const options = (id: string, f: string[]) => {
      const c = CONTACTS.find((x) => x.id === id)!;
      const r = new DialogueRun(c.talk, { flags: new Set(f), money: () => 0, apply: () => {} });
      for (let i = 0; i < 20 && (r.view.kind === "fala" || r.view.kind === "narracao"); i++) r.next();
      return r.view.kind === "escolha" ? r.view.options : [];
    };
    expect(options("zelia", ["feito:o-voo", "final-dividir"])).toContain("Achou uma mochila na areia?");
    expect(options("zelia", ["feito:o-voo", "final-sumir"])).not.toContain("Achou uma mochila na areia?");
    expect(options("zelia", ["feito:o-voo", "final-ficar"])).toContain("Como está a orla?");
    expect(options("lia", [])).not.toContain("Como você foi parar na mão do Vando?");
    expect(options("lia", ["feito:a-piloto"])).toContain("Como você foi parar na mão do Vando?");
    expect(options("dede", ["feito:transferencia"])).toContain("E o Brandão?");
    // cada assunto tem quem o use
    for (const id of Object.keys(CH4_TOPICS)) expect(CONTACTS.some((c) => c.id === id), id).toBe(true);
  });
});

describe("capítulo 4: no mapa de verdade", () => {
  const layout = createOrlaLayout(2026);
  const region = createRegion(layout);
  const names = lotNames(createDistrictLots(region.net, layout.seed));
  const byName = (n: string) => [...names].filter(([, v]) => v === n);

  it("todo lote citado existe, e só uma vez (o presídio e a delegacia têm nome de lote)", () => {
    const cited = new Set<string>();
    const scan = (t: TargetRef | undefined) => t?.kind === "lote" && cited.add(t.name);
    for (const m of CH4_MISSIONS) {
      for (const s of m.steps) if ("target" in s) scan(s.target as TargetRef);
      for (const g of Object.values(m.groups ?? {})) scan(g.at);
      for (const v of Object.values(m.vehicles ?? {})) {
        scan(v.near);
        if (v.drive) scan(v.drive.to);
      }
    }
    expect([...cited].sort()).toEqual(["Borracharia do Zeca", "Delegacia Central", "Lanchonete Matriz", "Presídio do Cais Velho", "Sítio do Durval"]);
    for (const n of cited) expect(byName(n), n).toHaveLength(1);
  });

  it("a blitz fica atravessada na Via Expressa Serra-Mar, na descida da serra", () => {
    const b = CH4_POINTS.BLITZ as Extract<TargetRef, { kind: "ponto" }>;
    const hit = region.net.roadAt(b.x, b.z, 30)!;
    expect(hit).toBeTruthy();
    const road = region.net.roads[hit.r]!;
    expect(road.plan.id).toBe("via-oeste");
    expect(hit.d).toBeLessThan(2.5);
    // as duas viaturas em cima do asfalto, uma de cada lado do eixo
    for (const side of [-1, 1] as const) {
      const c = CH4_POINTS.blitzCar(side) as Extract<TargetRef, { kind: "ponto" }>;
      const h = region.net.roadAt(c.x, c.z, 30)!;
      expect(h.r).toBe(hit.r);
      expect(h.d).toBeLessThan(road.hw - 1);
    }
    // a direção da blitz segue a via (diferença de rumo pequena)
    const i = road.s.findIndex((s) => s >= hit.s);
    const [x0, z0] = road.pts[Math.max(0, i - 1)]!;
    const [x1, z1] = road.pts[Math.min(road.pts.length - 1, i + 1)]!;
    const yaw = Math.atan2(x1 - x0, z1 - z0);
    const diff = Math.abs(((CH4_POINTS.BLITZ_YAW - yaw + 3 * Math.PI) % (2 * Math.PI)) - Math.PI);
    expect(Math.min(diff, Math.PI - diff)).toBeLessThan(0.25);
  });

  it("o voo termina sobre o mar aberto: o círculo inteiro de cada passo \"voar\" para o mar fica sobre a água", () => {
    for (const p of [CH4_POINTS.MAR_SUL, CH4_POINTS.MAR_ORLA] as Array<Extract<TargetRef, { kind: "ponto" }>>) expect(p.z).toBeLessThan(SEA_START_Z - 200);
    // antes (até a v0.35.0) só o centro era conferido; com ele em z = -300, o
    // círculo de 320 m chegava à costa (z ≈ -70) e o voo terminava em cima da areia
    setSeabed(region.height);
    const seaSteps = byId("o-voo").steps.filter(
      (s): s is Extract<StepDef, { kind: "voar" }> => s.kind === "voar" && (s.target === CH4_POINTS.MAR_SUL || s.target === CH4_POINTS.MAR_ORLA),
    );
    expect(seaSteps).toHaveLength(2);
    for (const s of seaSteps) {
      const c = s.target as Extract<TargetRef, { kind: "ponto" }>;
      const dry: string[] = [];
      for (let a = 0; a < 360; a += 5) {
        for (const r of [0, s.radius / 2, s.radius, s.radius + 40]) {
          const x = c.x + r * Math.sin((a * Math.PI) / 180);
          const z = c.z + r * Math.cos((a * Math.PI) / 180);
          if (!(waterDepthAt(x, z) > 0.3)) dry.push(`(${x.toFixed(0)}, ${z.toFixed(0)})`);
        }
      }
      expect(dry, `${s.objective}: pontos em terra`).toEqual([]);
    }
  });
});

describe("capítulo 4: andamento", () => {
  it("libera as missões na ordem, depois do Maré Alta", () => {
    const before = MISSIONS.slice(0, MISSIONS.indexOf(byId("a-piloto"))).map((m) => m.id);
    const p = StoryProgress.load({ v: STORY_VERSION, done: before }, MISSIONS);
    expect(p.chapterDone(MISSIONS, CHAPTER_4)).toBe(false);
    for (const m of CH4_MISSIONS) {
      expect(p.available(MISSIONS).map((x) => [x.id, x.giver])).toEqual([[m.id, m.giver]]);
      p.complete(m.id);
    }
    expect(p.chapterDone(MISSIONS, CHAPTER_4)).toBe(true);
    expect(p.available(MISSIONS)).toEqual([]);
  });

  it("A piloto: portão de serviço, cobradores em cima da Lia, conversa com escolha (pagar só com dinheiro)", () => {
    const { run: r } = run("a-piloto");
    talk(r);
    expect(r.update(0.1, view({ player: { x: -1702, z: 430 }, vehicle: "outro" }))).toEqual({ type: "step", index: 2 });
    expect(r.step.spawn).toEqual(["cobradores"]);
    expect(r.update(0.1, view({ player: { x: -1712, z: 240 } }))).toEqual({ type: "step", index: 3 });
    expect(r.step).toMatchObject({ kind: "expulsar", group: "cobradores" });
    expect(r.update(0.4, view({ left: () => 2 }))).toBeNull();
    expect(r.update(0.1, view({ left: () => 0 }))).toEqual({ type: "step", index: 4 });
    // a Lia morreu na briga: falha
    const { run: r2 } = run("a-piloto");
    talk(r2);
    r2.update(0.1, view({ player: { x: -1702, z: 430 } }));
    expect(r2.update(0.6, view({ dead: ["lia"] }))).toMatchObject({ type: "fail" });
    expect(r.update(0.1, view({ player: { x: -1712, z: 228 } }))).toEqual({ type: "step", index: 5 });
    expect(talk(r)).toEqual({ type: "done" });
    // pagar a dívida da Lia só aparece com R$ 5.000 no bolso
    const lia = byId("a-piloto").steps[5] as Extract<StepDef, { kind: "conversa" }>;
    const opts = (money: number) => {
      const d = new DialogueRun(lia.beats, { flags: new Set(), money: () => money, apply: () => {} });
      for (let i = 0; i < 30 && d.view.kind !== "escolha"; i++) d.next();
      return d.view.kind === "escolha" ? d.view.options : [];
    };
    expect(opts(100)).toHaveLength(1);
    expect(opts(6000)[0]).toMatch(/Pagar R\$ 5\.000/);
  });

  it("Transferência: o Dedé sai do lugar; alcançar a viatura, derrubar a escolta, soltar, despistar, sítio", () => {
    const def = byId("transferencia");
    expect(def.away).toEqual(["dede"]);
    const { run: r, w } = run("transferencia");
    talk(r);
    expect(r.step.spawn).toEqual(["viatura"]);
    r.update(0.1, view({ player: w.lote({ kind: "lote", name: "Delegacia Central", dx: 0, dz: 10 }), vehicle: "outro" }));
    expect(r.step).toMatchObject({ kind: "alcancar", vehicle: "viatura", go: ["viatura"] });
    // chegou ao presídio: fugiu
    const { run: r2, w: w2 } = run("transferencia");
    talk(r2);
    r2.update(0.1, view({ player: w2.lote({ kind: "lote", name: "Delegacia Central", dx: 0, dz: 10 }) }));
    w2.cars.set("viatura", { x: -1150, z: 260 });
    expect(r2.update(0.6, view({ arrived: ["viatura"] }))).toEqual({ type: "fail", reason: "A viatura do Dedé fugiu" });
    w.cars.set("viatura", { x: 400, z: 300 });
    r.update(1.5, view({ player: { x: 404, z: 300 }, vehicle: "outro" }));
    expect(r.update(1.6, view({ player: { x: 404, z: 300 }, vehicle: "outro" }))).toEqual({ type: "step", index: 3 });
    expect(r.step).toMatchObject({ kind: "expulsar", group: "escolta", halt: ["viatura"], spawn: ["escolta"], alert: 3 });
    expect(def.groups!.escolta!.behavior).toBe("armado");
    expect(r.update(0.4, view({ left: () => 0 }))).toEqual({ type: "step", index: 4 });
    expect(r.step).toMatchObject({ kind: "interagir", prompt: "Soltar o Dedé", spawn: ["dede-solto"] });
    expect(r.update(0.1, view({ interacted: true }))).toEqual({ type: "step", index: 5 });
    expect(r.step).toMatchObject({ kind: "despistar", leave: ["dede-solto"] });
    expect(r.update(0.1, view({ wanted: 3 }))).toBeNull();
    expect(r.update(0.1, view({ wanted: 0 }))).toEqual({ type: "step", index: 6 });
    expect(r.update(0.1, view({ player: w.lote({ kind: "lote", name: "Sítio do Durval", dx: -3.3, dz: 1.5 }) }))).toEqual({ type: "step", index: 7 });
    expect(r.update(0.1, view({ player: w.lote({ kind: "lote", name: "Sítio do Durval", dx: -5.5, dz: -2.6 }) }))).toEqual({ type: "step", index: 8 });
    expect(talk(r)).toEqual({ type: "done" });
  });

  it("Cerco e A serra: tirar os malotes do sítio; furar a blitz e chegar ao aeroporto sem polícia atrás", () => {
    expect(byId("cerco").steps.map((s) => s.kind)).toEqual(["conversa", "ir", "expulsar", "interagir", "entrar", "levar", "sair", "ir", "conversa"]);
    expect(byId("cerco").groups!.cerco!.members).toHaveLength(5);
    const { run: r } = run("a-serra");
    talk(r);
    expect(r.update(0.1, view({ vehicle: "caminhonete" }))).toEqual({ type: "step", index: 2 });
    expect(r.step).toMatchObject({ kind: "levar", spawn: ["blitz", "blitz-1", "blitz-2"] });
    const b = CH4_POINTS.BLITZ as Extract<TargetRef, { kind: "ponto" }>;
    expect(r.update(0.1, view({ player: { x: b.x + 10, z: b.z }, vehicle: "caminhonete" }))).toEqual({ type: "step", index: 3 });
    // a blitz abre fogo e a polícia vem (alerta 3); no portão, só sem polícia atrás
    expect(r.step).toMatchObject({ kind: "levar", clean: true, alert: 3, fire: ["blitz"] });
    expect(r.update(0.1, view({ player: { x: -1702, z: 430 }, vehicle: "caminhonete", wanted: 3 }))).toBeNull();
    expect(r.update(0.1, view({ player: { x: -1702, z: 430 }, vehicle: "caminhonete" }))).toEqual({ type: "step", index: 4 });
    expect(r.update(0.1, view({ player: { x: -1702, z: 430 } }))).toEqual({ type: "step", index: 5 });
    expect(r.update(0.1, view({ player: { x: -1712, z: 228 } }))).toEqual({ type: "step", index: 6 });
    expect(talk(r)).toEqual({ type: "done" });
  });

  it("O voo, sumir: subir no Garça e voar alto até o mar; cair com o avião falha", () => {
    const { run: r, w, flags } = run("o-voo");
    expect(talk(r, flags, ["final-sumir"])).toEqual({ type: "step", index: 1 });
    expect(r.step).toMatchObject({ kind: "entrar", vehicle: "garca" });
    w.cars.set("garca", { x: -1695, z: 222 });
    expect(r.update(0.1, view({ vehicle: "garca" }))).toEqual({ type: "step", index: 2 });
    expect(r.step).toMatchObject({ kind: "voar", alt: 80 });
    const mar = CH4_POINTS.MAR_SUL as Extract<TargetRef, { kind: "ponto" }>;
    // perto do alvo, mas baixo demais
    expect(r.update(0.1, view({ player: at(mar, 100), vehicle: "garca", altitude: 40 }))).toBeNull();
    expect(r.update(0.1, view({ player: at(mar, 100), vehicle: "garca", altitude: 120 }))).toEqual({ type: "done" });
    // o avião caiu (sumiu de cena): falha
    const { run: r2, w: w2, flags: f2 } = run("o-voo");
    talk(r2, f2, ["final-sumir"]);
    w2.cars.set("garca", { x: -1695, z: 222 });
    r2.update(0.1, view({ vehicle: "garca" }));
    w2.cars.set("garca", null);
    expect(r2.update(0.6, view({ vehicle: null }))).toMatchObject({ type: "fail" });
  });

  it("O voo, dividir: passar baixo sobre o quiosque da Dona Zélia e depois o mar", () => {
    const { run: r, w, flags } = run("o-voo");
    talk(r, flags, ["final-dividir"]);
    w.cars.set("garca", { x: -1695, z: 222 });
    r.update(0.1, view({ vehicle: "garca" }));
    expect(r.step).toMatchObject({ kind: "voar", target: { kind: "contato", id: "zelia" }, alt: 15 });
    // de outro avião não vale
    expect(r.update(0.1, view({ player: { x: 30, z: 40 }, vehicle: "outro", altitude: 40 }))).toBeNull();
    expect(r.update(0.1, view({ player: { x: 30, z: 40 }, vehicle: "garca", altitude: 40 }))).toMatchObject({ type: "step" });
    expect(r.step).toMatchObject({ kind: "voar", alt: 60 });
    const mar = CH4_POINTS.MAR_ORLA as Extract<TargetRef, { kind: "ponto" }>;
    expect(r.update(0.1, view({ player: at(mar), vehicle: "garca", altitude: 90 }))).toEqual({ type: "done" });
  });

  it("O voo, ficar: a borracharia, os seguranças, o Vando e a cadeira dele", () => {
    const { run: r, w, flags } = run("o-voo");
    talk(r, flags, ["final-ficar"]);
    expect(r.step).toMatchObject({ kind: "ir", spawn: ["guardas", "vando-final"] });
    expect(r.update(0.1, view({ player: w.lote({ kind: "lote", name: "Borracharia do Zeca", dx: 0, dz: 10 }), vehicle: "outro" }))).toMatchObject({ type: "step" });
    expect(r.step).toMatchObject({ kind: "expulsar", group: "guardas" });
    expect(r.update(0.4, view({ left: () => 0 }))).toMatchObject({ type: "step" });
    expect(r.update(0.1, view({ player: w.lote({ kind: "lote", name: "Borracharia do Zeca", dx: -3.2, dz: -3 }) }))).toMatchObject({ type: "step" });
    talk(r);
    expect(r.step).toMatchObject({ kind: "interagir", leave: ["vando-final"] });
    r.update(0.1, view({ interacted: true }));
    expect(talk(r)).toEqual({ type: "done" });
  });
});
