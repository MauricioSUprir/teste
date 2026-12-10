import { describe, expect, it } from "vitest";
import { Lobby } from "../../src/net/lobby";
import { FLAG, type NetState, PROTOCOL, type ServerMessage, parseClient } from "../../src/net/protocol";
import { CREDIT_MS, PVP_RULES, carTouches, checkHit, checkRunOver, clampDamage, creditKill, killText, runOverDamage } from "../../src/net/pvp";
import { createRng } from "../../src/core/math";

const st = (x: number, z: number, o: Partial<NetState> = {}): NetState => ({ x, y: 0, z, yaw: 0, sp: 0, vy: 0, f: FLAG.grounded, o: 0, hp: 100, v: null, ...o });
const car = (x: number, z: number, k: "carro" | "moto" | "barco" = "carro") => ({ k, id: "faisca", c: [1, 0, 0] as [number, number, number], x, y: 0, z, yaw: 0, pitch: 0, roll: 0, sp: 12, st: 0 });

describe("online PvP: regras", () => {
  it("golpe vale a pé contra a pé, de pé, perto e com o tiro ligado", () => {
    expect(checkHit(true, st(0, 0), st(0, 30), "pistola")).toBeNull();
    expect(checkHit(false, st(0, 0), st(0, 30), "pistola")).toBe("desligado");
    expect(checkHit(true, null, st(0, 30), "pistola")).toBe("sem-estado");
    expect(checkHit(true, st(0, 0), st(0, 30, { f: FLAG.dead }), "pistola")).toBe("caido");
    expect(checkHit(true, st(0, 0, { hp: 0 }), st(0, 30), "pistola")).toBe("caido");
    expect(checkHit(true, st(0, 0), st(0, 30, { v: car(0, 30) }), "pistola")).toBe("veiculo");
    expect(checkHit(true, st(0, 0, { v: car(0, 0) }), st(0, 30), "pistola")).toBe("veiculo");
    // pistola: 75 m de alcance + folga da rede; soco: encostado + folga
    expect(checkHit(true, st(0, 0), st(0, PVP_RULES.pistola.reach + 1), "pistola")).toBe("longe");
    expect(checkHit(true, st(0, 0), st(0, 3), "punhos")).toBeNull();
    expect(checkHit(true, st(0, 0), st(0, 30), "punhos")).toBe("longe");
  });

  it("dano: inteiro, até o máximo da arma (tiro na cabeça de perto: 102; soco: 14)", () => {
    expect(clampDamage("pistola", 34.4)).toBe(34);
    expect(clampDamage("pistola", 999)).toBe(102);
    expect(clampDamage("punhos", 50)).toBe(14);
    expect(clampDamage("punhos", -5)).toBe(0);
    expect(clampDamage("pistola", Number.NaN)).toBe(0);
  });

  it("quem derrubou: só quem acertou há pouco (10 s); atropelamento só com o outro num carro ou moto perto", () => {
    const hit = { at: 1000, weapon: "pistola" as const };
    expect(creditKill(hit, 1000 + CREDIT_MS)).toBe("pistola");
    expect(creditKill(hit, 1001 + CREDIT_MS)).toBeNull();
    expect(creditKill(undefined, 2000)).toBeNull();
    expect(creditKill({ at: 1000, weapon: "carro" }, 2000)).toBe("carro");
    expect(checkRunOver(true, st(0, 0, { v: car(0, 3) }), st(0, 5))).toBe(true);
    expect(checkRunOver(true, st(0, 0, { v: car(0, 3, "moto") }), st(0, 5))).toBe(true);
    expect(checkRunOver(false, st(0, 0, { v: car(0, 3) }), st(0, 5))).toBe(false); // tiro desligado
    expect(checkRunOver(true, st(0, 0, { v: car(0, 60) }), st(0, 5))).toBe(false); // longe
    expect(checkRunOver(true, st(0, 0, { v: car(0, 3, "barco") }), st(0, 5))).toBe(false);
    expect(checkRunOver(true, st(0, 0), st(0, 5))).toBe(false); // a pé não atropela
  });

  it("atropelamento: a mesma conta dos pedestres, só passando de 3 m/s, e só encostando no carro", () => {
    expect(runOverDamage(2)).toBe(0);
    expect(runOverDamage(-5)).toBe(70); // de ré também
    expect(runOverDamage(12)).toBe(200);
    const c = { x: 0, y: 0, z: 0, yaw: 0, halfLength: 2.2, halfWidth: 0.9 };
    expect(carTouches(c, { x: 0, y: 0, z: 2.3 })).toBe(true); // na frente
    expect(carTouches(c, { x: 1.1, y: 0, z: 0 })).toBe(true); // do lado
    expect(carTouches(c, { x: 1.5, y: 0, z: 0 })).toBe(false);
    expect(carTouches(c, { x: 0, y: 6, z: 0 })).toBe(false); // embaixo do viaduto não conta
    expect(carTouches({ ...c, yaw: Math.PI / 2 }, { x: 2.3, y: 0, z: 0 })).toBe(true); // virado para o leste
  });

  it("aviso de quem derrubou quem, do ponto de vista de quem lê", () => {
    const ana = { id: 1, name: "Ana" };
    const beto = { id: 2, name: "Beto" };
    expect(killText(beto, ana, "pistola", 1)).toBe("Você derrubou Beto a tiro");
    expect(killText(beto, ana, "punhos", 2)).toBe("Ana derrubou você no soco");
    expect(killText(beto, ana, "carro", 3)).toBe("Ana derrubou Beto com o carro");
    expect(killText(beto, null, null, 2)).toBe("Você caiu");
    expect(killText(beto, null, null, 1)).toBe("Beto caiu");
  });

  it("mensagens novas conferidas: arma conhecida, alvo inteiro, dano número", () => {
    expect(parseClient(JSON.stringify({ t: "golpe", alvo: 3, arma: "pistola", dano: 34, cabeca: true }))).toEqual({ t: "golpe", alvo: 3, arma: "pistola", dano: 34, cabeca: true });
    expect(parseClient(JSON.stringify({ t: "golpe", alvo: 3, arma: "bazuca", dano: 34 }))).toBeNull();
    expect(parseClient(JSON.stringify({ t: "golpe", alvo: "3", arma: "punhos", dano: 14 }))).toBeNull();
    expect(parseClient(JSON.stringify({ t: "golpe", alvo: 3, arma: "punhos", dano: "14" }))).toBeNull();
    expect(parseClient(JSON.stringify({ t: "golpe", alvo: 3, arma: "carro", dano: 14 }))).toBeNull(); // atropelamento quem vê é o atropelado
    expect(parseClient(JSON.stringify({ t: "caiu", por: 2, arma: "carro" }))).toEqual({ t: "caiu", por: 2, arma: "carro" });
    expect(parseClient(JSON.stringify({ t: "caiu", por: "x", arma: "carro" }))).toEqual({ t: "caiu", por: null, arma: null });
    expect(parseClient(JSON.stringify({ t: "pvp", on: false }))).toEqual({ t: "pvp", on: false });
    expect(parseClient(JSON.stringify({ t: "pvp", on: "nao" }))).toBeNull();
  });
});

/** Sala com Ana (dona), Beto e Caio, os três a pé perto um do outro. */
function room() {
  const lobby = new Lobby({ rand: createRng(5).next, maxConnections: 20, maxRooms: 5 });
  const mk = (name: string) => {
    const got: ServerMessage[] = [];
    const id = lobby.connect((m) => got.push(m), () => {}, 0)!;
    const say = (m: unknown, t = 0) => lobby.receive(id, JSON.stringify(m), t);
    say({ t: "ola", p: PROTOCOL, name });
    return { id, got, say, last: <T extends ServerMessage["t"]>(t: T) => [...got].reverse().find((m) => m.t === t) as Extract<ServerMessage, { t: T }> | undefined, all: <T extends ServerMessage["t"]>(t: T) => got.filter((m) => m.t === t) as Extract<ServerMessage, { t: T }>[] };
  };
  const a = mk("Ana");
  const b = mk("Beto");
  const c = mk("Caio");
  a.say({ t: "criar" });
  const code = a.last("sala")!.code;
  b.say({ t: "entrar", code });
  c.say({ t: "entrar", code });
  a.say({ t: "estado", s: st(0, 0) });
  b.say({ t: "estado", s: st(0, 10) });
  c.say({ t: "estado", s: st(5, 0) });
  return { lobby, a, b, c };
}

describe("online PvP: servidor", () => {
  it("golpe conferido vai só para quem levou, com de quem, a arma, o dano e de onde veio", () => {
    const { a, b, c } = room();
    a.say({ t: "golpe", alvo: b.id, arma: "pistola", dano: 34, cabeca: false }, 100);
    expect(b.last("golpe")).toEqual({ t: "golpe", de: a.id, arma: "pistola", dano: 34, cabeca: false, x: 0, y: 0, z: 0 });
    expect(a.last("golpe")).toBeUndefined();
    expect(c.last("golpe")).toBeUndefined();
    // soco a 10 m não vale
    a.say({ t: "golpe", alvo: b.id, arma: "punhos", dano: 14, cabeca: false }, 400);
    expect(b.all("golpe")).toHaveLength(1);
    // encostado vale, e o dano acima do máximo da arma é cortado
    c.say({ t: "estado", s: st(0, 9) });
    c.say({ t: "golpe", alvo: b.id, arma: "punhos", dano: 999, cabeca: false }, 500);
    expect(b.last("golpe")).toMatchObject({ de: c.id, arma: "punhos", dano: 14 });
  });

  it("não vale: em si mesmo, de fora da sala, no carro, caído, longe, depressa demais", () => {
    const { lobby, a, b } = room();
    a.say({ t: "golpe", alvo: a.id, arma: "pistola", dano: 34, cabeca: false });
    expect(a.last("golpe")).toBeUndefined();
    const x = (() => {
      const got: ServerMessage[] = [];
      const id = lobby.connect((m) => got.push(m), () => {}, 0)!;
      lobby.receive(id, JSON.stringify({ t: "ola", p: PROTOCOL, name: "Xis" }), 0);
      lobby.receive(id, JSON.stringify({ t: "golpe", alvo: b.id, arma: "pistola", dano: 34, cabeca: false }), 0);
      return got;
    })();
    expect(x.at(-1)).toMatchObject({ t: "erro", code: "fora-da-sala" });
    b.say({ t: "estado", s: st(0, 10, { v: car(0, 10) }) });
    a.say({ t: "golpe", alvo: b.id, arma: "pistola", dano: 34, cabeca: false }, 100);
    b.say({ t: "estado", s: st(0, 200) });
    a.say({ t: "golpe", alvo: b.id, arma: "pistola", dano: 34, cabeca: false }, 200);
    expect(b.all("golpe")).toHaveLength(0);
    b.say({ t: "estado", s: st(0, 10) });
    // rajada: 8 de uma vez passam, o resto espera
    for (let i = 0; i < 20; i++) a.say({ t: "golpe", alvo: b.id, arma: "pistola", dano: 1, cabeca: false }, 1000);
    expect(b.all("golpe")).toHaveLength(8);
  });

  it("caiu: a sala inteira fica sabendo quem derrubou, com o placar; sem golpe recente, caiu sozinho", () => {
    const { a, b, c } = room();
    a.say({ t: "golpe", alvo: b.id, arma: "pistola", dano: 34, cabeca: true }, 1000);
    b.say({ t: "caiu", por: a.id, arma: "pistola" }, 3000);
    const ab = c.last("abate")!;
    expect(ab).toEqual({ t: "abate", id: b.id, por: a.id, arma: "pistola", placar: { [a.id]: [1, 0], [b.id]: [0, 1], [c.id]: [0, 0] } });
    expect(a.last("abate")).toEqual(ab);
    // caído não cai de novo até voltar de pé, e não leva golpe
    b.say({ t: "caiu", por: a.id, arma: "pistola" }, 3100);
    expect(c.all("abate")).toHaveLength(1);
    a.say({ t: "golpe", alvo: b.id, arma: "pistola", dano: 34, cabeca: false }, 3200);
    expect(b.all("golpe")).toHaveLength(1);
    b.say({ t: "estado", s: st(0, 10, { f: FLAG.dead, hp: 0 }) }, 3300);
    b.say({ t: "caiu", por: null, arma: null }, 3400);
    expect(c.all("abate")).toHaveLength(1);
    // de pé de novo (hospital): diz que foi o Caio, que nunca acertou: não vale
    b.say({ t: "estado", s: st(0, 10) }, 9000);
    b.say({ t: "caiu", por: c.id, arma: "pistola" }, 9100);
    expect(c.last("abate")).toMatchObject({ id: b.id, por: null, arma: null });
    expect(c.last("abate")!.placar[b.id]).toEqual([0, 2]);
    expect(c.last("abate")!.placar[c.id]).toEqual([0, 0]);
  });

  it("golpe velho (mais de 10 s) não dá o crédito; atropelamento vale avisado na hora, com o outro num carro perto", () => {
    const { a, b, c } = room();
    a.say({ t: "golpe", alvo: b.id, arma: "pistola", dano: 34, cabeca: false }, 1000);
    b.say({ t: "caiu", por: a.id, arma: "pistola" }, 1000 + CREDIT_MS + 1);
    expect(c.last("abate")).toMatchObject({ por: null });
    b.say({ t: "estado", s: st(0, 10) }, 20_000);
    // dizer que foi atropelado pela Ana, que está a pé: não vale
    b.say({ t: "atropelado", por: a.id }, 20_000);
    c.say({ t: "estado", s: st(0, 12, { v: car(0, 12) }) }, 20_000);
    b.say({ t: "atropelado", por: c.id }, 20_050);
    b.say({ t: "caiu", por: c.id, arma: "carro" }, 20_100);
    expect(a.last("abate")).toMatchObject({ id: b.id, por: c.id, arma: "carro" });
    expect(a.last("abate")!.placar[c.id]).toEqual([1, 0]);
    // sem o aviso de atropelamento, "foi o carro" não vale
    b.say({ t: "estado", s: st(0, 10) }, 30_000);
    b.say({ t: "caiu", por: a.id, arma: "carro" }, 30_100);
    expect(a.last("abate")).toMatchObject({ id: b.id, por: null });
  });

  it("tiro entre jogadores: só o dono desliga; desligado, golpe e crédito não valem; placar zera na sala nova", () => {
    const { a, b, c } = room();
    b.say({ t: "pvp", on: false });
    expect(b.last("erro")?.code).toBe("so-dono");
    a.say({ t: "pvp", on: false });
    expect(c.last("regras")).toEqual({ t: "regras", pvp: false, por: a.id });
    a.say({ t: "golpe", alvo: b.id, arma: "pistola", dano: 34, cabeca: false }, 100);
    expect(b.all("golpe")).toHaveLength(0);
    a.say({ t: "pvp", on: true });
    expect(b.last("regras")?.pvp).toBe(true);
    a.say({ t: "golpe", alvo: b.id, arma: "pistola", dano: 34, cabeca: false }, 200);
    a.say({ t: "pvp", on: false });
    b.say({ t: "caiu", por: a.id, arma: "pistola" }, 300);
    expect(c.last("abate")).toMatchObject({ por: null });
    // quem entra numa sala nova começa do zero (e vê a regra da sala)
    b.say({ t: "sair" });
    b.say({ t: "criar" });
    const sala = b.last("sala")!;
    expect(sala.pvp).toBe(true);
    expect(sala.players[0]).toMatchObject({ abates: 0, quedas: 0 });
  });
});
