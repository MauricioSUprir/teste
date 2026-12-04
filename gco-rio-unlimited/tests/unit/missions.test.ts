import { describe, expect, it } from "vitest";
import { MissionRun, StoryProgress, type MissionDef, type Point, type TargetRef, type WorldView, formatTimer, lineDuration } from "../../src/story/missions";
import { CONTACTS, MISSIONS, PROLOGUE } from "../../src/story/chapter1";
import { beatTexts } from "../../src/story/dialogue";

const SPOTS: Record<string, Point> = { zelia: { x: 21.8, z: -3.4 }, banco: { x: -121, z: 35 }, carro: { x: 20, z: 120 }, bar: { x: 107, z: 334 }, quiosque: { x: 19.5, z: 16 } };
const where = (t: TargetRef): Point | null => {
  if (t.kind === "contato") return SPOTS[t.id] ?? null;
  if (t.kind === "lugar") return t.place === "banco" ? SPOTS.banco! : SPOTS.bar!;
  if (t.kind === "carro") return SPOTS.carro!;
  if (t.kind === "quiosque") return t.dz > 10 ? SPOTS.quiosque! : SPOTS.zelia!;
  return { x: t.x, z: t.z };
};

function view(over: Partial<WorldView> = {}): WorldView {
  return { player: { x: 0, z: 0 }, vehicle: null, speed: 0, wanted: 0, down: null, talking: false, interacted: false, dead: [], left: () => 0, ...over };
}

const byId = (id: string) => MISSIONS.find((m) => m.id === id)!;

describe("missões: dados do capítulo 1", () => {
  it("todo passo tem o que precisa e os ids batem", () => {
    const contacts = new Set(CONTACTS.map((c) => c.id));
    for (const m of MISSIONS) {
      expect(contacts.has(m.giver), m.id).toBe(true);
      for (const r of m.requires) expect(MISSIONS.some((x) => x.id === r), `${m.id} requer ${r}`).toBe(true);
      for (const s of m.steps) {
        for (const g of s.spawn ?? []) expect(!!m.groups?.[g] || !!m.vehicles?.[g], `${m.id}: ${g}`).toBe(true);
        if (s.kind === "expulsar") expect(m.groups?.[s.group]?.behavior).toBe("hostil");
        if (s.kind === "entrar" || s.kind === "levar") expect(m.vehicles?.[s.vehicle]).toBeTruthy();
        if (s.kind === "conversa") expect(s.beats.length).toBeGreaterThan(0);
      }
      expect(m.reward).toBeGreaterThan(0);
    }
  });

  it("as falas não chamam o protagonista pelo nome nem marcam o gênero dele", () => {
    const lines = [
      ...MISSIONS.flatMap((m) => m.steps.flatMap((s) => [...(s.say ?? []), ...(s.kind === "conversa" ? beatTexts(s.beats) : [])])),
      ...CONTACTS.flatMap((c) => beatTexts(c.talk)),
      ...PROLOGUE,
    ];
    const text = lines.map((l) => l.text).join("\n").toLowerCase();
    const words = ["rafa", "duda", "téo", "sozinho", "sozinha", "cansado", "cansada", "obrigado", "obrigada", "meu filho", "minha filha", "rapaz,", "moça", "tranquilo", "tranquila", "descalço", "descalça", "louco", "louca", "pronto", "pronta", "querido", "querida", "ajudante novo", "folgado", "folgada", "esperto,", "esperta,"];
    for (const w of words) expect(text, w).not.toContain(w);
  });
});

describe("missões: andamento", () => {
  it("Primeiro dia: conversa, banco, depósito, saída, volta e fim", () => {
    const run = new MissionRun(byId("primeiro-dia"), where);
    expect(run.step.kind).toBe("conversa");
    expect(run.update(0.1, view({ talking: true }))).toBeNull();
    expect(run.update(0.5, view({ talking: false }))).toEqual({ type: "step", index: 1 });
    expect(run.objective(view()).text).toMatch(/Banco Maré Alta/);
    // de carro não conta: o passo pede a pé
    expect(run.update(0.1, view({ player: SPOTS.banco, vehicle: "qualquer" }))).toBeNull();
    expect(run.update(0.1, view({ player: SPOTS.banco }))).toEqual({ type: "step", index: 2 });
    expect(run.update(0.1, view({ player: SPOTS.banco }))).toBeNull();
    expect(run.update(0.1, view({ interacted: true }))).toEqual({ type: "step", index: 3 });
    expect(run.update(0.1, view({ player: SPOTS.banco }))).toEqual({ type: "step", index: 4 });
    expect(run.update(0.1, view({ player: SPOTS.zelia }))).toEqual({ type: "step", index: 5 });
    run.update(0.1, view({ talking: true }));
    expect(run.update(0.3, view())).toEqual({ type: "done" });
    expect(run.update(0.3, view())).toBeNull();
  });

  it("Entrega no morro: tempo só no trajeto, volta para o carro e falha quando o tempo acaba", () => {
    const run = new MissionRun(byId("entrega-no-morro"), where);
    run.update(0.5, view());
    expect(run.step.kind).toBe("entrar");
    expect(run.timeLeft).toBeNull();
    expect(run.objective(view()).target).toEqual({ kind: "carro", id: "trilha" });
    expect(run.update(0.1, view({ vehicle: "trilha" }))).toEqual({ type: "step", index: 2 });
    expect(run.timeLeft).toBe(150);
    // fora do carro: objetivo vira voltar para ele
    expect(run.objective(view({ vehicle: null })).text).toBe("Volte para o Trilha da Dona Zélia");
    expect(run.objective(view({ vehicle: "trilha" })).text).toMatch(/Boteco Saideira/);
    // chegou rápido demais (ainda andando): não conta
    expect(run.update(1, view({ vehicle: "trilha", player: SPOTS.bar, speed: 9 }))).toBeNull();
    expect(run.update(1, view({ vehicle: "trilha", player: SPOTS.bar, speed: 1 }))).toEqual({ type: "step", index: 3 });
    expect(run.timeLeft).toBeNull();

    const late = new MissionRun(byId("entrega-no-morro"), where);
    late.update(0.5, view());
    late.update(0.1, view({ vehicle: "trilha" }));
    expect(late.update(149, view({ vehicle: "trilha" }))).toBeNull();
    expect(late.update(1.5, view({ vehicle: "trilha" }))).toEqual({ type: "fail", reason: "O tempo acabou" });
  });

  it("Taxa de proteção: expulsar a turma, despistar a polícia e falhas", () => {
    let left = 3;
    const run = new MissionRun(byId("taxa-de-protecao"), where, (c) => CONTACTS.find((x) => x.id === c)!.name);
    run.update(0.5, view());
    expect(run.step.kind).toBe("expulsar");
    expect(run.groupSize("tubaroes")).toBe(3);
    expect(run.update(0.5, view({ left: () => left }))).toBeNull();
    left = 0;
    expect(run.update(0.5, view({ left: () => left, wanted: 2 }))).toEqual({ type: "step", index: 2 });
    expect(run.update(0.5, view({ wanted: 1 }))).toBeNull();
    expect(run.update(0.5, view({ wanted: 0 }))).toEqual({ type: "step", index: 3 });
    expect(run.update(0.5, view({ dead: ["zelia"] }))).toEqual({ type: "fail", reason: "Dona Zélia morreu" });

    const down = new MissionRun(byId("taxa-de-protecao"), where);
    expect(down.update(0.1, view({ down: "preso" }))).toEqual({ type: "fail", reason: "Você foi preso" });
    const quit = new MissionRun(byId("taxa-de-protecao"), where);
    expect(quit.abort()).toEqual({ type: "fail", reason: "Você desistiu da missão" });
  });

  it("um passo 'ir' sem lugar conhecido ainda não termina", () => {
    const def: MissionDef = { id: "x", title: "x", chapter: "c", giver: "zelia", reward: 1, requires: [], protect: [], steps: [{ kind: "ir", objective: "o", target: { kind: "contato", id: "ninguem" }, radius: 99 }] };
    expect(new MissionRun(def, where).update(1, view())).toBeNull();
  });
});

describe("missões: progresso gravado", () => {
  it("libera uma missão por vez, recompensa uma vez e ignora lixo gravado", () => {
    const p = StoryProgress.load({ done: ["primeiro-dia", 7, "inexistente"] }, MISSIONS);
    expect([...p.done]).toEqual(["primeiro-dia"]);
    expect(p.available(MISSIONS).map((m) => m.id)).toEqual(["entrega-no-morro"]);
    expect(p.complete("entrega-no-morro")).toBe(true);
    expect(p.complete("entrega-no-morro")).toBe(false);
    expect(p.available(MISSIONS).map((m) => m.id)).toEqual(["taxa-de-protecao"]);
    expect(p.chapterDone(MISSIONS, MISSIONS[0]!.chapter)).toBe(false);
    p.complete("taxa-de-protecao");
    expect(p.chapterDone(MISSIONS, MISSIONS[0]!.chapter)).toBe(true);
    expect(p.available(MISSIONS)).toEqual([]);
    expect(StoryProgress.load(null, MISSIONS).available(MISSIONS).map((m) => m.id)).toEqual(["primeiro-dia"]);
    expect(StoryProgress.load({ done: "x" }, MISSIONS).done.size).toBe(0);
    expect(JSON.parse(JSON.stringify(p))).toEqual({
      done: ["primeiro-dia", "entrega-no-morro", "taxa-de-protecao"],
      flags: ["feito:primeiro-dia", "feito:entrega-no-morro", "feito:taxa-de-protecao"],
      prologue: true,
    });
  });

  it("marcas e abertura: grava, lê, aceita o formato antigo e zera num jogo novo", () => {
    // formato antigo (até a v0.9.1): quem já tinha missão feita não vê a abertura
    const old = StoryProgress.load({ done: ["primeiro-dia"] }, MISSIONS);
    expect(old.prologue).toBe(true);
    expect(old.flags.has("feito:primeiro-dia")).toBe(true);
    const fresh = StoryProgress.load(null, MISSIONS);
    expect(fresh.prologue).toBe(false);
    const p = StoryProgress.load({ done: [], flags: ["pagou-taxa", 3, "_temporaria", "x".repeat(90)], prologue: true }, MISSIONS);
    expect([...p.flags]).toEqual(["pagou-taxa"]);
    expect(p.prologue).toBe(true);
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
