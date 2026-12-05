/**
 * Salas do online (v0.28.0): quem está em qual sala, a vaga e a cor de cada
 * um, o dono da sala, o último estado de cada jogador e o chat. Não sabe
 * nada de rede: o servidor entrega o texto que chegou e a função de mandar
 * para cada jogador. Puro (o servidor roda este arquivo direto no Node).
 */
import { ERROR_TEXT, type ErrorCode, MAX_PLAYERS, PROTOCOL, type NetState, type PlayerInfo, RateLimit, type ServerMessage, cleanChat, cleanName, makeCode, normalizeCode, parseClient } from "./protocol.ts";

export interface LobbyOptions {
  /** Sorteio de 0 a 1 (para os códigos). */
  rand: () => number;
  /** Conexões ao mesmo tempo, no servidor inteiro. */
  maxConnections: number;
  maxRooms: number;
}

interface Member {
  id: number;
  send: (msg: ServerMessage) => void;
  close: () => void;
  name: string | null;
  room: Room | null;
  slot: number;
  joinedAt: number;
  state: NetState | null;
  msgs: RateLimit;
  chat: RateLimit;
  /** Mensagens recusadas por excesso (muitas: a conexão cai). */
  dropped: number;
}

interface Room {
  code: string;
  members: Member[];
  host: Member;
}

/** Mensagens por segundo de cada jogador (o estado vem 10 vezes por segundo). */
const MSG_RATE = 30;
const MSG_BURST = 60;
const CHAT_RATE = 1;
const CHAT_BURST = 3;
/** Mensagens recusadas por excesso até a conexão cair. */
const DROP_LIMIT = 300;

export class Lobby {
  private readonly opts: LobbyOptions;
  private readonly members = new Map<number, Member>();
  private readonly rooms = new Map<string, Room>();
  private seq = 1;

  constructor(opts: LobbyOptions) {
    this.opts = opts;
  }

  get connections(): number {
    return this.members.size;
  }

  get roomCount(): number {
    return this.rooms.size;
  }

  /** Quem está em cada sala (para o /saude e os testes). */
  summary(): { code: string; players: string[] }[] {
    return [...this.rooms.values()].map((r) => ({ code: r.code, players: r.members.map((m) => m.name ?? "?") }));
  }

  /** Conexão nova: devolve o número dela, ou null (servidor cheio: avisa e fecha). */
  connect(send: (msg: ServerMessage) => void, close: () => void, now: number): number | null {
    if (this.members.size >= this.opts.maxConnections) {
      send(this.error("lotado"));
      close();
      return null;
    }
    const id = this.seq++;
    this.members.set(id, { id, send, close, name: null, room: null, slot: -1, joinedAt: now, state: null, msgs: new RateLimit(MSG_RATE, MSG_BURST, now), chat: new RateLimit(CHAT_RATE, CHAT_BURST, now), dropped: 0 });
    return id;
  }

  /** Uma mensagem (texto) chegou da conexão `id`. */
  receive(id: number, text: string, now: number): void {
    const m = this.members.get(id);
    if (!m) return;
    if (!m.msgs.take(now)) {
      if (++m.dropped > DROP_LIMIT) {
        m.send(this.error("devagar"));
        this.disconnect(id);
        m.close();
      }
      return;
    }
    const msg = parseClient(text);
    if (!msg) {
      m.send(this.error("mensagem"));
      return;
    }
    if (msg.t !== "ola" && m.name === null) {
      m.send(this.error("nome"));
      return;
    }
    switch (msg.t) {
      case "ola": {
        if (msg.p !== PROTOCOL) return m.send(this.error("versao"));
        const name = cleanName(msg.name);
        if (!name) return m.send(this.error("nome"));
        m.name = name;
        // dentro da sala, o nome novo vale da próxima vez que entrar
        if (!m.room) m.send({ t: "pronto", id });
        return;
      }
      case "criar": {
        if (m.room) return m.send(this.error("ja-na-sala"));
        if (this.rooms.size >= this.opts.maxRooms) return m.send(this.error("lotado"));
        let code = makeCode(this.opts.rand);
        for (let i = 0; i < 50 && this.rooms.has(code); i++) code = makeCode(this.opts.rand);
        if (this.rooms.has(code)) return m.send(this.error("lotado"));
        const room: Room = { code, members: [], host: m };
        this.rooms.set(code, room);
        this.join(m, room, now);
        return;
      }
      case "entrar": {
        if (m.room) return m.send(this.error("ja-na-sala"));
        const code = normalizeCode(msg.code);
        const room = code ? this.rooms.get(code) : undefined;
        if (!room) return m.send(this.error("sala-nao-existe"));
        if (room.members.length >= MAX_PLAYERS) return m.send(this.error("sala-cheia"));
        this.join(m, room, now);
        return;
      }
      case "estado": {
        if (!m.room) return m.send(this.error("fora-da-sala"));
        const s = msg.s;
        // o relógio e o clima da sala são os do dono
        if (m.room.host !== m) {
          delete s.h;
          delete s.w;
        }
        m.state = s;
        return;
      }
      case "chat": {
        if (!m.room) return m.send(this.error("fora-da-sala"));
        if (!m.chat.take(now)) return m.send(this.error("devagar"));
        const text = cleanChat(msg.text);
        if (!text) return;
        for (const o of m.room.members) o.send({ t: "chat", id: m.id, name: m.name ?? "?", text });
        return;
      }
      case "sair":
        this.leave(m);
        return;
    }
  }

  /** A conexão caiu (ou foi fechada). */
  disconnect(id: number): void {
    const m = this.members.get(id);
    if (!m) return;
    this.leave(m);
    this.members.delete(id);
  }

  /** Tique do servidor: cada sala recebe o último estado de todos. */
  tick(now: number): void {
    for (const room of this.rooms.values()) {
      const states: Record<string, NetState> = {};
      let any = false;
      for (const m of room.members) {
        if (!m.state) continue;
        states[m.id] = m.state;
        any = true;
      }
      if (!any) continue;
      const msg: ServerMessage = { t: "quadro", at: now, states };
      for (const m of room.members) m.send(msg);
    }
  }

  private info(m: Member, room: Room): PlayerInfo {
    return { id: m.id, name: m.name ?? "?", slot: m.slot, host: room.host === m };
  }

  private join(m: Member, room: Room, now: number): void {
    const used = new Set(room.members.map((x) => x.slot));
    let slot = 0;
    while (used.has(slot)) slot++;
    m.slot = slot;
    m.room = room;
    m.joinedAt = now;
    m.state = null;
    room.members.push(m);
    m.send({ t: "sala", code: room.code, you: m.id, players: room.members.map((x) => this.info(x, room)) });
    const info = this.info(m, room);
    for (const o of room.members) if (o !== m) o.send({ t: "entrou", player: info });
  }

  private leave(m: Member): void {
    const room = m.room;
    if (!room) return;
    room.members = room.members.filter((x) => x !== m);
    m.room = null;
    m.slot = -1;
    m.state = null;
    if (!room.members.length) {
      this.rooms.delete(room.code);
      return;
    }
    // o dono saiu: passa para quem está há mais tempo
    if (room.host === m) room.host = room.members.reduce((a, b) => (b.joinedAt < a.joinedAt ? b : a));
    for (const o of room.members) o.send({ t: "saiu", id: m.id, host: room.host.id });
  }

  private error(code: ErrorCode): ServerMessage {
    return { t: "erro", code, message: ERROR_TEXT[code] };
  }
}

