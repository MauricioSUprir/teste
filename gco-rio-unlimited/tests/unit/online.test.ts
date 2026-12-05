import { describe, expect, it } from "vitest";
import { Lobby } from "../../src/net/lobby";
import { CODE_ALPHABET, CODE_LENGTH, FLAG, MAX_PLAYERS, PROTOCOL, RateLimit, type ServerMessage, WORLD_HALF, cleanChat, cleanName, cleanState, makeCode, normalizeCode, originAllowed, parseClient } from "../../src/net/protocol";
import { createRng } from "../../src/core/math";

describe("online: protocolo", () => {
  it("nome: tira caracteres de controle e invisíveis, junta espaços, 2 a 16 letras", () => {
    expect(cleanName("  Zé   da\tOrla ")).toBe("Zé da Orla");
    expect(cleanName("a")).toBeNull();
    expect(cleanName("​​x")).toBeNull();
    expect(cleanName(42)).toBeNull();
    expect([...(cleanName("abcdefghijklmnopqrstuvwxyz") ?? "")].length).toBe(16);
    expect(cleanName("<b>oi</b>")).toBe("<b>oi</b>"); // o jogo mostra como texto, nunca como HTML
  });

  it("chat: até 140 letras, sem quebra de linha; vazio não vale", () => {
    expect(cleanChat("bora\nassaltar")).toBe("bora assaltar");
    expect(cleanChat("   ")).toBeNull();
    expect([...(cleanChat("x".repeat(500)) ?? "")].length).toBe(140);
  });

  it("código da sala: 5 letras sem as que se confundem; o digitado vira maiúsculo", () => {
    const rng = createRng(7).next;
    for (let i = 0; i < 200; i++) {
      const c = makeCode(rng);
      expect(c).toHaveLength(CODE_LENGTH);
      for (const ch of c) expect(CODE_ALPHABET).toContain(ch);
      expect(normalizeCode(c.toLowerCase())).toBe(c);
    }
    expect(normalizeCode(" ab-c2d ")).toBe("ABC2D"); // traço e espaços saem
    expect(normalizeCode("abc2d")).toBe("ABC2D");
    expect(normalizeCode("ABC0D")).toBeNull(); // 0 não existe nos códigos
    expect(normalizeCode("ABCD")).toBeNull();
    for (const ch of "O0I1L") expect(CODE_ALPHABET).not.toContain(ch);
  });

  it("estado: números conferidos, posição dentro do mundo, ângulos voltam para ±π, o resto vira o padrão", () => {
    const s = cleanState({ x: 1e9, y: Number.NaN, z: -3.14159, yaw: 7, sp: -3, vy: 2, f: FLAG.grounded | FLAG.armed, o: 3, hp: 250, v: null, extra: "lixo" });
    expect(s).toEqual({ x: WORLD_HALF, y: 0, z: -3.14, yaw: expect.closeTo(7 - 2 * Math.PI, 3), sp: 0, vy: 2, f: 9, o: 3, hp: 100, v: null });
    expect(cleanState("x")).toBeNull();
  });

  it("veículo: só os tipos conhecidos, modelo só com letras e números, cor de 0 a 1", () => {
    const s = cleanState({ x: 0, y: 0, z: 0, v: { k: "carro", id: "trilha<script>", c: [2, -1, 0.5], x: 1, y: 0, z: 2, yaw: 0, pitch: 0, roll: 0, sp: 10, st: 5 } });
    expect(s?.v).toEqual({ k: "carro", id: "trilhascript", c: [1, 0, 0.5], x: 1, y: 0, z: 2, yaw: 0, pitch: 0, roll: 0, sp: 10, st: 1.2 });
    expect(cleanState({ v: { k: "tanque", id: "x" } })?.v).toBeNull();
    expect(cleanState({ v: { k: "moto", id: "" } })?.v).toBeNull();
  });

  it("hora e clima só no formato certo", () => {
    expect(cleanState({ h: 25.5, w: "chuva" })).toMatchObject({ h: 1.5, w: "chuva" });
    expect(cleanState({ h: "meio-dia", w: "<b>" })).not.toHaveProperty("h");
    expect(cleanState({ w: "<b>" })).not.toHaveProperty("w");
  });

  it("mensagens: só as conhecidas, JSON válido e até 4 KB", () => {
    expect(parseClient('{"t":"criar"}')).toEqual({ t: "criar" });
    expect(parseClient('{"t":"entrar","code":"ABCDE"}')).toEqual({ t: "entrar", code: "ABCDE" });
    expect(parseClient("{oi")).toBeNull();
    expect(parseClient('{"t":"apagar-tudo"}')).toBeNull();
    expect(parseClient(JSON.stringify({ t: "chat", text: "x".repeat(5000) }))).toBeNull();
  });

  it("limite de mensagens: rajada até a folga, depois na velocidade combinada", () => {
    const r = new RateLimit(10, 5, 0);
    let ok = 0;
    for (let i = 0; i < 20; i++) if (r.take(0)) ok++;
    expect(ok).toBe(5);
    expect(r.take(50)).toBe(false); // meio fichinha
    expect(r.take(100)).toBe(true); // 0,1 s depois: mais uma
  });

  it("origens: o site do jogo e as máquinas locais; outros sites não", () => {
    const allow = ["https://gco-rio-unlimited.onrender.com"];
    expect(originAllowed("https://gco-rio-unlimited.onrender.com", allow)).toBe(true);
    expect(originAllowed("http://localhost:4400", allow)).toBe(true);
    expect(originAllowed("http://127.0.0.1:5173", allow)).toBe(true);
    expect(originAllowed("https://site-qualquer.com", allow)).toBe(false);
    expect(originAllowed("http://localhost.site-qualquer.com", allow)).toBe(false);
    expect(originAllowed(undefined, allow)).toBe(true);
  });
});

/** Um jogador de mentira: guarda o que o servidor mandou. */
function peer(lobby: Lobby, now = 0) {
  const got: ServerMessage[] = [];
  let closed = false;
  const id = lobby.connect((m) => got.push(m), () => (closed = true), now)!;
  return {
    id,
    got,
    get closed() {
      return closed;
    },
    say: (m: unknown, t = now) => lobby.receive(id, JSON.stringify(m), t),
    last: <T extends ServerMessage["t"]>(t: T) => [...got].reverse().find((m) => m.t === t) as Extract<ServerMessage, { t: T }> | undefined,
  };
}
const hello = (p: ReturnType<typeof peer>, name: string) => p.say({ t: "ola", p: PROTOCOL, name });
const newLobby = (o: Partial<{ maxConnections: number; maxRooms: number }> = {}) => new Lobby({ rand: createRng(3).next, maxConnections: o.maxConnections ?? 100, maxRooms: o.maxRooms ?? 10 });

describe("online: salas", () => {
  it("olá: versão e nome conferidos; sem nome não dá para criar sala", () => {
    const lobby = newLobby();
    const a = peer(lobby);
    a.say({ t: "criar" });
    expect(a.last("erro")?.code).toBe("nome");
    a.say({ t: "ola", p: PROTOCOL + 1, name: "Zé" });
    expect(a.last("erro")?.code).toBe("versao");
    a.say({ t: "ola", p: PROTOCOL, name: "x" });
    expect(a.last("erro")?.code).toBe("nome");
    hello(a, "Zé");
    expect(a.last("pronto")).toEqual({ t: "pronto", id: a.id });
  });

  it("criar: sala com código, o criador é o dono na vaga 0; outro entra com o código (em minúsculas também)", () => {
    const lobby = newLobby();
    const a = peer(lobby);
    const b = peer(lobby);
    hello(a, "Ana");
    hello(b, "Beto");
    a.say({ t: "criar" });
    const sala = a.last("sala")!;
    expect(sala.code).toMatch(/^[A-Z2-9]{5}$/);
    expect(sala.players).toEqual([{ id: a.id, name: "Ana", slot: 0, host: true, abates: 0, quedas: 0 }]);
    expect(sala.pvp).toBe(true); // tiro entre jogadores começa ligado
    b.say({ t: "entrar", code: sala.code.toLowerCase() });
    expect(b.last("sala")?.players.map((p) => [p.name, p.slot, p.host])).toEqual([
      ["Ana", 0, true],
      ["Beto", 1, false],
    ]);
    expect(a.last("entrou")?.player).toEqual({ id: b.id, name: "Beto", slot: 1, host: false, abates: 0, quedas: 0 });
    expect(lobby.summary()).toEqual([{ code: sala.code, players: ["Ana", "Beto"] }]);
  });

  it("código errado, sala cheia (8), já na sala", () => {
    const lobby = newLobby();
    const a = peer(lobby);
    hello(a, "Ana");
    a.say({ t: "criar" });
    const code = a.last("sala")!.code;
    const x = peer(lobby);
    hello(x, "Xis");
    x.say({ t: "entrar", code: "ZZZZZ" });
    expect(x.last("erro")?.code).toBe("sala-nao-existe");
    for (let i = 1; i < MAX_PLAYERS; i++) {
      const p = peer(lobby);
      hello(p, `Jogador ${i}`);
      p.say({ t: "entrar", code });
      expect(p.last("sala")?.players).toHaveLength(i + 1);
    }
    x.say({ t: "entrar", code });
    expect(x.last("erro")?.code).toBe("sala-cheia");
    a.say({ t: "criar" });
    expect(a.last("erro")?.code).toBe("ja-na-sala");
  });

  it("estado: cada tique a sala recebe o de todos; fora da sala não vale; hora e clima só os do dono", () => {
    const lobby = newLobby();
    const a = peer(lobby);
    const b = peer(lobby);
    hello(a, "Ana");
    hello(b, "Beto");
    b.say({ t: "estado", s: { x: 1, y: 0, z: 2 } });
    expect(b.last("erro")?.code).toBe("fora-da-sala");
    a.say({ t: "criar" });
    b.say({ t: "entrar", code: a.last("sala")!.code });
    a.say({ t: "estado", s: { x: 10, y: 0.5, z: -4, yaw: 1, h: 21.5, w: "chuva" } });
    b.say({ t: "estado", s: { x: 12, y: 0.5, z: -4, h: 9, w: "limpo" } });
    lobby.tick(1000);
    const q = b.last("quadro")!;
    expect(q.at).toBe(1000);
    expect(q.states[a.id]).toMatchObject({ x: 10, z: -4, h: 21.5, w: "chuva" });
    expect(q.states[b.id]).toMatchObject({ x: 12 });
    expect(q.states[b.id]).not.toHaveProperty("h");
    expect(a.last("quadro")).toEqual(q);
  });

  it("chat: vai para a sala inteira (com o nome), limpo e com limite de velocidade", () => {
    const lobby = newLobby();
    const a = peer(lobby);
    const b = peer(lobby);
    hello(a, "Ana");
    hello(b, "Beto");
    a.say({ t: "criar" });
    b.say({ t: "entrar", code: a.last("sala")!.code });
    a.say({ t: "chat", text: "  bora\n no banco " });
    expect(b.last("chat")).toEqual({ t: "chat", id: a.id, name: "Ana", text: "bora no banco" });
    expect(a.last("chat")?.text).toBe("bora no banco");
    a.say({ t: "chat", text: "1" });
    a.say({ t: "chat", text: "2" });
    a.say({ t: "chat", text: "3" });
    expect(a.last("erro")?.code).toBe("devagar");
    a.say({ t: "chat", text: "depois" }, 5000);
    expect(b.last("chat")?.text).toBe("depois");
  });

  it("sair: os outros ficam sabendo; o dono sai e passa para o mais antigo; a sala vazia some", () => {
    const lobby = newLobby();
    const [a, b, c] = [peer(lobby), peer(lobby), peer(lobby)];
    hello(a, "Ana");
    hello(b, "Beto");
    hello(c, "Caio");
    a.say({ t: "criar" }, 0);
    const code = a.last("sala")!.code;
    b.say({ t: "entrar", code }, 10);
    c.say({ t: "entrar", code }, 20);
    a.say({ t: "sair" }, 30);
    expect(b.last("saiu")).toEqual({ t: "saiu", id: a.id, host: b.id });
    expect(c.last("saiu")?.host).toBe(b.id);
    // a vaga 0 ficou livre: quem entra pega ela
    const d = peer(lobby);
    hello(d, "Davi");
    d.say({ t: "entrar", code }, 40);
    expect(d.last("sala")?.players.find((p) => p.id === d.id)?.slot).toBe(0);
    lobby.disconnect(b.id);
    lobby.disconnect(c.id);
    lobby.disconnect(d.id);
    expect(lobby.roomCount).toBe(0);
  });

  it("servidor cheio: a conexão nova recebe o aviso e é fechada; mensagens demais derrubam a conexão", () => {
    const lobby = newLobby({ maxConnections: 2 });
    peer(lobby);
    peer(lobby);
    const got: ServerMessage[] = [];
    let closed = false;
    expect(lobby.connect((m) => got.push(m), () => (closed = true), 0)).toBeNull();
    expect(got[0]).toMatchObject({ t: "erro", code: "lotado" });
    expect(closed).toBe(true);
    const lobby2 = newLobby();
    const x = peer(lobby2);
    for (let i = 0; i < 400; i++) x.say({ t: "ola", p: PROTOCOL, name: "Xis" }, 0);
    expect(x.closed).toBe(true);
    expect(lobby2.connections).toBe(0);
  });
});
