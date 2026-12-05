import { describe, expect, it } from "vitest";
import { Lobby } from "../../src/net/lobby";
import { type ClientDeps, OnlineClient, type OnlineListener, type SocketLike, healthUrl } from "../../src/net/OnlineClient";
import { HOLD_LIMIT, INTERP_DELAY, ServerClock, SnapshotBuffer, lerpAngle, lerpState } from "../../src/net/interp";
import { FLAG, type NetState, type ServerMessage } from "../../src/net/protocol";
import { createRng } from "../../src/core/math";

const st = (x: number, z: number, extra: Partial<NetState> = {}): NetState => ({ x, y: 0, z, yaw: 0, sp: 0, vy: 0, f: FLAG.grounded, o: 0, hp: 100, v: null, ...extra });

describe("online: interpolação", () => {
  it("ângulo pelo caminho mais curto (passando por ±π)", () => {
    expect(lerpAngle(3, -3, 0.5)).toBeCloseTo(Math.PI, 2);
    expect(lerpAngle(0.2, 0.6, 0.5)).toBeCloseTo(0.4, 6);
  });

  it("meio do caminho entre dois estados; teleporte longo pula direto", () => {
    const m = lerpState(st(0, 0), st(10, 20), 0.5);
    expect(m.x).toBeCloseTo(5);
    expect(m.z).toBeCloseTo(10);
    const j = lerpState(st(0, 0), st(500, 0), 0.4);
    expect(j.x).toBe(0);
    expect(lerpState(st(0, 0), st(500, 0), 0.6).x).toBe(500);
  });

  it("veículo: mesmo carro interpola; trocou de veículo vale o mais perto no tempo", () => {
    const car = (x: number) => ({ k: "carro" as const, id: "faisca", c: [1, 0, 0] as [number, number, number], x, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, sp: 10, st: 0 });
    expect(lerpState(st(0, 0, { v: car(0) }), st(4, 0, { v: car(4) }), 0.25).v?.x).toBeCloseTo(1);
    expect(lerpState(st(0, 0, { v: null }), st(1, 0, { v: car(1) }), 0.3).v).toBeNull();
    expect(lerpState(st(0, 0, { v: null }), st(1, 0, { v: car(1) }), 0.7).v?.id).toBe("faisca");
  });

  it("buffer: ignora repetido e fora de ordem; antes do primeiro e depois do último fica parado", () => {
    const b = new SnapshotBuffer();
    expect(b.sample(0)).toBeNull();
    b.push(1000, st(0, 0));
    b.push(1100, st(10, 0));
    b.push(1050, st(99, 0)); // atrasado: fora
    b.push(1100, st(99, 0)); // repetido: fora
    b.push(1200, st(20, 0));
    expect(b.size).toBe(3);
    expect(b.sample(900)?.x).toBe(0);
    expect(b.sample(1050)?.x).toBeCloseTo(5);
    expect(b.sample(1150)?.x).toBeCloseTo(15);
    expect(b.sample(5000)?.x).toBe(20);
    for (let i = 0; i < 100; i++) b.push(2000 + i * 100, st(i, 0));
    expect(b.size).toBeLessThanOrEqual(24);
  });

  it("relógio: desenha um pouco atrás do servidor, segue o quadro mais rápido e aceita rede mais lenta", () => {
    const c = new ServerClock();
    expect(c.ready).toBe(false);
    c.observe(10_000, 50_080); // chegou 80 ms depois (mais a diferença dos relógios)
    c.observe(10_100, 50_150); // este chegou mais rápido: o relógio segue ele
    expect(c.renderTime(50_150)).toBe(10_100 - INTERP_DELAY);
    c.observe(10_200, 50_400); // atrasado: não mexe
    expect(c.renderTime(50_400)).toBeCloseTo(10_350 - INTERP_DELAY, 0);
    c.observe(20_000, 61_000); // rede bem mais lenta de vez (+950 ms): aceita
    expect(c.renderTime(61_000)).toBe(20_000 - INTERP_DELAY);
    expect(HOLD_LIMIT).toBeGreaterThan(INTERP_DELAY);
  });
});

/** Servidor de mentira: as salas de verdade, ligadas aos clientes por soquetes falsos. */
function harness() {
  const lobby = new Lobby({ rand: createRng(3).next, maxConnections: 50, maxRooms: 10 });
  let now = 1000;
  const sockets: Array<FakeSocket> = [];
  class FakeSocket implements SocketLike {
    readyState = 0;
    onopen: ((ev: unknown) => void) | null = null;
    onmessage: ((ev: { data: unknown }) => void) | null = null;
    onclose: ((ev: { code: number; reason: string }) => void) | null = null;
    onerror: ((ev: unknown) => void) | null = null;
    id: number | null = null;
    sent: string[] = [];
    constructor(readonly url: string) {
      sockets.push(this);
    }
    accept(): void {
      this.id = lobby.connect((m: ServerMessage) => this.onmessage?.({ data: JSON.stringify(m) }), () => this.drop(), now);
      this.readyState = 1;
      this.onopen?.({});
    }
    send(data: string): void {
      this.sent.push(data);
      if (this.id !== null) lobby.receive(this.id, data, now);
    }
    close(): void {
      this.drop();
    }
    drop(): void {
      if (this.readyState === 3) return;
      this.readyState = 3;
      if (this.id !== null) lobby.disconnect(this.id);
      this.onclose?.({ code: 1000, reason: "" });
    }
  }
  const deps: ClientDeps = { socket: (url) => new FakeSocket(url), health: null, wait: async () => {} };
  const make = () => {
    const log: string[] = [];
    const frames: Array<Record<string, NetState>> = [];
    const errors: string[] = [];
    const listener: OnlineListener = {
      status: (s) => log.push(`status:${s}`),
      room: (code, _you, players) => log.push(`sala:${code}:${players.map((p) => p.name).join(",")}`),
      joined: (p) => log.push(`entrou:${p.name}`),
      left: (_id, name) => log.push(`saiu:${name}`),
      chat: (_id, name, text) => log.push(`chat:${name}:${text}`),
      hit: (from, weapon, damage, head) => log.push(`golpe:${from}:${weapon}:${damage}:${head}`),
      kill: (id, by, weapon) => log.push(`abate:${id}:${by}:${weapon}`),
      rules: (pvp) => log.push(`regras:${pvp}`),
      frame: (_at, states) => frames.push(states),
      error: (code) => errors.push(code),
    };
    const client = new OnlineClient("wss://exemplo.invalid", listener, deps);
    return { client, log, frames, errors };
  };
  return { lobby, sockets, make, tick: (ms = 100) => lobby.tick((now += ms)) };
}

describe("online: cliente", () => {
  it("endereço da conferência de saúde a partir do WebSocket", () => {
    expect(healthUrl("wss://gco-rio-online.onrender.com")).toBe("https://gco-rio-online.onrender.com/saude");
    expect(healthUrl("ws://localhost:8787/")).toBe("http://localhost:8787/saude");
  });

  it("criar, entrar pelo código, ver o outro, chat e sair (com o dono passando adiante)", async () => {
    const h = harness();
    const a = h.make();
    const b = h.make();
    a.client.start("Ana", { t: "criar" });
    await Promise.resolve();
    h.sockets[0]!.accept();
    expect(a.client.status).toBe("na-sala");
    const code = a.client.code!;
    expect(code).toMatch(/^[A-Z2-9]{5}$/);
    expect(a.client.isHost).toBe(true);

    b.client.start("Beto", { t: "entrar", code: code.toLowerCase() });
    await Promise.resolve();
    h.sockets[1]!.accept();
    expect(b.client.status).toBe("na-sala");
    expect(b.log).toContain(`sala:${code}:Ana,Beto`);
    expect(a.log).toContain("entrou:Beto");
    expect(b.client.isHost).toBe(false);

    a.client.sendState(st(5, 6, { h: 21.5, w: "chuva" }));
    b.client.sendState(st(7, 8, { h: 3, w: "limpo" }));
    h.tick();
    const fa = b.frames.at(-1)!;
    expect(fa[String(a.client.you)]?.x).toBe(5);
    expect(fa[String(a.client.you)]?.h).toBe(21.5); // o relógio da sala é o do dono
    expect(fa[String(b.client.you)]?.h).toBeUndefined();

    expect(b.client.chat("  bora pro píer ")).toBe(true);
    expect(a.log).toContain("chat:Beto:bora pro píer");
    expect(b.client.chat("   ")).toBe(false);

    a.client.close();
    expect(a.client.status).toBe("desligado");
    expect(b.log).toContain("saiu:Ana");
    expect(b.client.isHost).toBe(true);
    expect(a.errors).toEqual([]); // fechar de propósito não é erro
  });

  it("erros: nome curto e código impossível nem conectam; sala que não existe avisa; conexão que cai avisa", async () => {
    const h = harness();
    const a = h.make();
    a.client.start("A", { t: "criar" });
    a.client.start("Ana", { t: "entrar", code: "0000" });
    expect(a.errors).toEqual(["nome", "sala-nao-existe"]);
    expect(h.sockets).toHaveLength(0);
    a.client.start("Ana", { t: "entrar", code: "ZZZZZ" });
    await Promise.resolve();
    h.sockets[0]!.accept();
    expect(a.errors).toContain("sala-nao-existe");
    expect(a.client.status).toBe("pronto");
    // continua conectado: cria uma sala sem abrir outra conexão
    a.client.start("Ana", { t: "criar" });
    expect(a.client.status).toBe("na-sala");
    expect(h.sockets).toHaveLength(1);
    h.sockets[0]!.drop();
    expect(a.client.status).toBe("desligado");
    expect(a.errors.at(-1)).toBe("rede");
  });

  it("sair da sala volta a ficar só conectado; o estado fora da sala não é mandado", async () => {
    const h = harness();
    const a = h.make();
    a.client.start("Ana", { t: "criar" });
    await Promise.resolve();
    h.sockets[0]!.accept();
    a.client.leave();
    expect(a.client.status).toBe("pronto");
    expect(h.lobby.roomCount).toBe(0);
    const before = h.sockets[0]!.sent.length;
    a.client.sendState(st(1, 1));
    expect(h.sockets[0]!.sent.length).toBe(before);
  });

  it("acordando o servidor: confere a saúde até responder, depois conecta", async () => {
    const tries: string[] = [];
    let n = 0;
    const sockets: string[] = [];
    const deps: ClientDeps = {
      socket: (url) => {
        sockets.push(url);
        return { readyState: 0, send() {}, close() {}, onopen: null, onmessage: null, onclose: null, onerror: null };
      },
      health: async (url) => {
        tries.push(url);
        return ++n >= 3;
      },
      wait: async () => {},
    };
    const seen: string[] = [];
    const c = new OnlineClient("wss://gco-rio-online.onrender.com", { status: (s) => seen.push(s) }, deps);
    c.start("Ana", { t: "criar" });
    for (let i = 0; i < 20; i++) await Promise.resolve();
    expect(tries).toEqual(Array(3).fill("https://gco-rio-online.onrender.com/saude"));
    expect(seen).toEqual(["acordando", "conectando"]);
    expect(sockets).toEqual(["wss://gco-rio-online.onrender.com"]);
  });
});

describe("online: cliente no PvP", () => {
  it("golpe vai para o servidor e chega em quem levou; queda com crédito, placar e tiro desligado pelo dono", async () => {
    const h = harness();
    const a = h.make();
    const b = h.make();
    a.client.start("Ana", { t: "criar" });
    await Promise.resolve();
    h.sockets[0]!.accept();
    b.client.start("Beto", { t: "entrar", code: a.client.code! });
    await Promise.resolve();
    h.sockets[1]!.accept();
    expect(b.client.pvp).toBe(true);
    a.client.sendState(st(0, 0));
    b.client.sendState(st(0, 20));
    const ib = b.client.you!;
    const ia = a.client.you!;
    a.client.hit(ib, "pistola", 33.6, true);
    expect(b.log).toContain(`golpe:${ia}:pistola:34:true`);
    a.client.hit(ia, "pistola", 34, false); // em si mesmo: nem manda
    expect(a.log.filter((l) => l.startsWith("golpe"))).toEqual([]);
    b.client.down(ia, "pistola");
    expect(a.log).toContain(`abate:${ib}:${ia}:pistola`);
    expect(a.client.players.get(ia)).toMatchObject({ abates: 1, quedas: 0 });
    expect(a.client.players.get(ib)).toMatchObject({ abates: 0, quedas: 1 });
    // só o dono muda a regra
    b.client.setPvp(false);
    expect(b.errors).toContain("so-dono");
    a.client.setPvp(false);
    expect(b.log).toContain("regras:false");
    expect(b.client.pvp).toBe(false);
    expect(a.client.pvp).toBe(false);
    // desligado: o cliente nem manda
    const sent = h.sockets[0]!.sent.length;
    a.client.hit(ib, "pistola", 34, false);
    expect(h.sockets[0]!.sent.length).toBe(sent);
  });
});
