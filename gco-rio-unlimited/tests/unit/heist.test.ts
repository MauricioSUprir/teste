import { describe, expect, it } from "vitest";
import { robberyLoot } from "../../src/city/commerceRules";
import { createRng } from "../../src/core/math";
import { HEIST_COOLDOWN_MS, HEIST_KINDS, HEIST_MAX, HEIST_REACH, HEIST_SERVER_REACH, brl, clampLoot, cleanPlace, crewNear, heistKind, heistNews, inCrew, joinNames, splitLoot } from "../../src/net/heist";
import { Lobby } from "../../src/net/lobby";
import { FLAG, type NetState, PROTOCOL, type ServerMessage, parseClient } from "../../src/net/protocol";

const st = (x: number, z: number, o: Partial<NetState> = {}): NetState => ({ x, y: 0, z, yaw: 0, sp: 0, vy: 0, f: FLAG.grounded, o: 0, hp: 100, v: null, ...o });

describe("online: assalto em grupo (regras)", () => {
  it("o máximo de cada lugar cobre o que o caixa entrega", () => {
    for (const kind of ["banco", "loterica", "tiro", "ambulante", "padaria", "farmacia", "mercado", ""]) {
      const k = heistKind(kind);
      expect(HEIST_KINDS).toContain(k);
      expect(robberyLoot(kind, () => 0.9999)).toBeLessThanOrEqual(HEIST_MAX[k]);
      expect(robberyLoot(kind, () => 0)).toBeGreaterThan(0);
    }
    expect(heistKind("padaria")).toBe("loja");
    expect(heistKind("banco")).toBe("banco");
    expect(clampLoot("ambulante", 99999)).toBe(150);
    expect(clampLoot("banco", 1234.4)).toBe(1234);
    expect(clampLoot("banco", -5)).toBe(0);
    expect(clampLoot("banco", Number.NaN)).toBe(0);
  });

  it("divide em dezenas e quem assaltou fica com o que sobra", () => {
    expect(splitLoot(1000, 1)).toEqual({ each: 1000, lead: 1000 });
    expect(splitLoot(1000, 2)).toEqual({ each: 500, lead: 500 });
    expect(splitLoot(1000, 3)).toEqual({ each: 330, lead: 340 });
    expect(splitLoot(150, 4)).toEqual({ each: 30, lead: 60 });
    for (let n = 1; n <= 8; n++) {
      const { each, lead } = splitLoot(2590, n);
      expect(each * (n - 1) + lead).toBe(2590);
      expect(lead).toBeGreaterThanOrEqual(each);
    }
  });

  it("a turma: amigos de pé a até 60 m, a pé ou no carro; caído e preso não", () => {
    const friends = [
      { id: 5, s: st(10, 0) },
      { id: 3, s: st(0, HEIST_REACH - 1, { v: { k: "carro", id: "sedan", c: [1, 0, 0], x: 0, y: 0, z: HEIST_REACH - 1, yaw: 0, pitch: 0, roll: 0, sp: 0, st: 0 } }) },
      { id: 4, s: st(0, HEIST_REACH + 1) },
      { id: 6, s: st(1, 1, { f: FLAG.dead, hp: 0 }) },
      { id: 7, s: st(1, 1, { f: FLAG.grounded | FLAG.busted }) },
      { id: 8, s: null },
    ];
    expect(crewNear({ x: 0, z: 0 }, friends)).toEqual([3, 5]);
    expect(crewNear({ x: 0, z: 0 }, [])).toEqual([]);
    // no servidor, a folga é maior; quem assaltou também tem de estar de pé
    expect(inCrew(st(0, 0), st(0, HEIST_SERVER_REACH - 1))).toBe(true);
    expect(inCrew(st(0, 0), st(0, HEIST_SERVER_REACH + 1))).toBe(false);
    expect(inCrew(st(0, 0, { f: FLAG.dead, hp: 0 }), st(0, 1))).toBe(false);
    expect(inCrew(st(0, 0), st(0, 1, { f: FLAG.busted }))).toBe(false);
    expect(inCrew(null, st(0, 1))).toBe(false);
    expect(inCrew(st(0, 0), null)).toBe(false);
  });

  it("textos e quanto entra na carteira de cada um", () => {
    expect(brl(1234567)).toBe("R$ 1.234.567");
    expect(brl(90)).toBe("R$ 90");
    expect(joinNames(["Ana"])).toBe("Ana");
    expect(joinNames(["Ana", "Beto"])).toBe("Ana e Beto");
    expect(joinNames(["Ana", "Beto", "Caio"])).toBe("Ana, Beto e Caio");
    expect(cleanPlace("  Lotérica\n Sorte  Grande ")).toBe("Lotérica Sorte Grande");
    expect(cleanPlace("x".repeat(90))).toHaveLength(40);
    expect(cleanPlace("   ")).toBeNull();
    expect(cleanPlace(3)).toBeNull();
    const names: Record<number, string> = { 1: "Ana", 2: "Beto", 3: "Caio", 4: "Duda" };
    const nameOf = (id: number) => names[id] ?? "?";
    const split = { by: 1, place: "Lotérica Sorte Grande", kind: "loterica" as const, total: 1000, each: 330, ids: [1, 2, 3] };
    // quem assaltou
    expect(heistNews(split, 1, nameOf)).toEqual({ text: "Assalto em grupo com Beto e Caio: R$ 1.000 divididos por 3. Sua parte: R$ 340", gain: 340, crew: true });
    // a turma
    expect(heistNews(split, 2, nameOf)).toEqual({ text: "Ana assaltou Lotérica Sorte Grande com você. Sua parte: R$ 330. A polícia está atrás de você também", gain: 330, crew: true });
    // quem não estava
    expect(heistNews(split, 4, nameOf)).toEqual({ text: "Ana, Beto e Caio assaltaram Lotérica Sorte Grande", gain: 0, crew: false });
    // ninguém da turma valeu: tudo para quem assaltou
    expect(heistNews({ ...split, each: 1000, ids: [1] }, 1, nameOf)).toEqual({ text: "Ninguém da sala estava perto: os R$ 1.000 são todos seus", gain: 1000, crew: false });
  });
});

/** Sala com Ana (dona), Beto e Caio: Ana e Beto perto, Caio longe. */
function room() {
  const lobby = new Lobby({ rand: createRng(7).next, maxConnections: 20, maxRooms: 5 });
  const mk = (name: string) => {
    const got: ServerMessage[] = [];
    const id = lobby.connect((m) => got.push(m), () => {}, 0)!;
    const say = (m: unknown, t = 0) => lobby.receive(id, JSON.stringify(m), t);
    say({ t: "ola", p: PROTOCOL, name });
    return { id, got, say, all: () => got.filter((m) => m.t === "divisao") as Extract<ServerMessage, { t: "divisao" }>[] };
  };
  const a = mk("Ana");
  const b = mk("Beto");
  const c = mk("Caio");
  a.say({ t: "criar" });
  const code = (a.got.find((m) => m.t === "sala") as Extract<ServerMessage, { t: "sala" }>).code;
  b.say({ t: "entrar", code });
  c.say({ t: "entrar", code });
  a.say({ t: "estado", s: st(0, 0) });
  b.say({ t: "estado", s: st(20, 0) });
  c.say({ t: "estado", s: st(500, 0) });
  return { a, b, c };
}

describe("online: assalto em grupo (servidor)", () => {
  it("protocolo: a mensagem do assalto é conferida", () => {
    expect(parseClient(JSON.stringify({ t: "assalto", lugar: "Banco", tipo: "banco", valor: 2000, parceiros: [2, 2, 3] }))).toEqual({ t: "assalto", lugar: "Banco", tipo: "banco", valor: 2000, parceiros: [2, 3] });
    expect(parseClient(JSON.stringify({ t: "assalto", lugar: "Banco", tipo: "cassino", valor: 2000, parceiros: [] }))).toBeNull();
    expect(parseClient(JSON.stringify({ t: "assalto", lugar: "Banco", tipo: "banco", valor: "2000", parceiros: [] }))).toBeNull();
    expect(parseClient(JSON.stringify({ t: "assalto", lugar: "Banco", tipo: "banco", valor: 2000, parceiros: [1.5] }))).toBeNull();
    expect(parseClient(JSON.stringify({ t: "assalto", lugar: "Banco", tipo: "banco", valor: 2000, parceiros: Array.from({ length: 9 }, (_, i) => i) }))).toBeNull();
    expect(parseClient(JSON.stringify({ t: "assalto", lugar: 3, tipo: "banco", valor: 2000, parceiros: [] }))).toBeNull();
  });

  it("divide com quem está perto e avisa a sala inteira", () => {
    const { a, b, c } = room();
    a.say({ t: "assalto", lugar: "Lotérica Sorte Grande", tipo: "loterica", valor: 1000, parceiros: [b.id, c.id] }, 1000);
    const expected = { t: "divisao", por: a.id, lugar: "Lotérica Sorte Grande", tipo: "loterica", total: 1000, cada: 500, ids: [a.id, b.id] };
    // Caio estava longe: fica fora da divisão, mas fica sabendo
    expect(a.all()).toEqual([expected]);
    expect(b.all()).toEqual([expected]);
    expect(c.all()).toEqual([expected]);
  });

  it("valor cortado no máximo do lugar, um assalto em grupo a cada 10 s, e sem turma só quem assaltou fica sabendo", () => {
    const { a, b, c } = room();
    a.say({ t: "assalto", lugar: "Banca", tipo: "ambulante", valor: 99999, parceiros: [b.id] }, 1000);
    expect(b.all()[0]).toMatchObject({ total: 150, cada: 70, ids: [a.id, b.id] });
    // logo depois: tudo para quem assaltou, e só ele recebe a resposta
    a.say({ t: "assalto", lugar: "Banco", tipo: "banco", valor: 2000, parceiros: [b.id] }, 1000 + HEIST_COOLDOWN_MS - 1);
    expect(a.all()[1]).toMatchObject({ total: 2000, cada: 2000, ids: [a.id] });
    expect(b.all()).toHaveLength(1);
    // depois do tempo, vale de novo
    a.say({ t: "assalto", lugar: "Banco", tipo: "banco", valor: 2000, parceiros: [b.id] }, 1000 + HEIST_COOLDOWN_MS + 1);
    expect(b.all()[1]).toMatchObject({ total: 2000, cada: 1000, ids: [a.id, b.id] });
    // só gente longe na lista: sem turma, a resposta vai só para quem assaltou
    c.say({ t: "assalto", lugar: "Loja", tipo: "loja", valor: 300, parceiros: [a.id] }, 50_000);
    expect(c.all().at(-1)).toMatchObject({ por: c.id, total: 300, ids: [c.id] });
    expect(a.all().filter((m) => m.por === c.id)).toHaveLength(0);
    // quem não está na sala (ou se lista) não entra
    b.say({ t: "assalto", lugar: "Loja", tipo: "loja", valor: 300, parceiros: [b.id, 999] }, 60_000);
    expect(b.all().at(-1)).toMatchObject({ por: b.id, ids: [b.id] });
    // valor zero não gera divisão
    const n = a.all().length;
    a.say({ t: "assalto", lugar: "Loja", tipo: "loja", valor: 0, parceiros: [b.id] }, 90_000);
    expect(a.all()).toHaveLength(n);
  });

  it("caído não divide e não recebe", () => {
    const { a, b } = room();
    b.say({ t: "estado", s: st(20, 0, { f: FLAG.dead, hp: 0 }) });
    a.say({ t: "assalto", lugar: "Loja", tipo: "loja", valor: 300, parceiros: [b.id] }, 1000);
    expect(a.all()[0]).toMatchObject({ ids: [a.id], total: 300 });
    expect(b.all()).toHaveLength(0);
  });
});
