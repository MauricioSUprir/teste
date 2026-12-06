/**
 * Salas do online (v0.28.0): quem está em qual sala, a vaga e a cor de cada
 * um, o dono da sala, o último estado de cada jogador e o chat. Na v0.30.0,
 * tiro e soco entre jogadores (conferidos em pvp.ts), quem derrubou quem e o
 * placar. Não sabe
 * nada de rede: o servidor entrega o texto que chegou e a função de mandar
 * para cada jogador. Puro (o servidor roda este arquivo direto no Node).
 */
import { ERROR_TEXT, type ErrorCode, FLAG, MAX_PLAYERS, PROTOCOL, type NetState, type Placar, type PlayerInfo, type PvpWeapon, RateLimit, type ServerMessage, cleanChat, cleanName, makeCode, normalizeCode, parseClient } from "./protocol.ts";
import { HEIST_COOLDOWN_MS, clampLoot, cleanPlace, inCrew, splitLoot } from "./heist.ts";
import { HIT_RATE, checkHit, checkRunOver, clampDamage, creditKill } from "./pvp.ts";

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
  /** Golpes (tiro, soco) por segundo em outros jogadores (v0.30.0). */
  hits: RateLimit;
  /** Mensagens recusadas por excesso (muitas: a conexão cai). */
  dropped: number;
  /** PvP (v0.30.0): abates e quedas nesta sala, caído (até um estado de pé chegar) e o último golpe de cada um que acertou. */
  abates: number;
  quedas: number;
  down: boolean;
  hitBy: Map<number, { at: number; weapon: PvpWeapon }>;
  /** Último assalto em grupo aceito (v0.33.0). */
  heistAt: number;
}

interface Room {
  code: string;
  members: Member[];
  host: Member;
  /** Tiro, soco e atropelamento entre jogadores (o dono liga e desliga). */
  pvp: boolean;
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
    this.members.set(id, {
      id,
      send,
      close,
      name: null,
      room: null,
      slot: -1,
      joinedAt: now,
      state: null,
      msgs: new RateLimit(MSG_RATE, MSG_BURST, now),
      chat: new RateLimit(CHAT_RATE, CHAT_BURST, now),
      hits: new RateLimit(HIT_RATE, HIT_RATE, now),
      dropped: 0,
      abates: 0,
      quedas: 0,
      down: false,
      hitBy: new Map(),
      heistAt: Number.NEGATIVE_INFINITY,
    });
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
        const room: Room = { code, members: [], host: m, pvp: true };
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
        // de pé de novo (voltou do hospital): pode cair outra vez
        if (m.down && !(s.f & FLAG.dead) && s.hp > 0) m.down = false;
        return;
      }
      case "golpe": {
        const room = m.room;
        if (!room) return m.send(this.error("fora-da-sala"));
        const t = room.members.find((x) => x.id === msg.alvo);
        if (!t || t === m || t.down || m.down) return;
        if (!m.hits.take(now)) return;
        if (checkHit(room.pvp, m.state, t.state, msg.arma) !== null) return;
        const dano = clampDamage(msg.arma, msg.dano);
        if (dano <= 0) return;
        t.hitBy.set(m.id, { at: now, weapon: msg.arma });
        const from = m.state!;
        t.send({ t: "golpe", de: m.id, arma: msg.arma, dano, cabeca: msg.cabeca, x: from.x, y: from.y, z: from.z });
        return;
      }
      case "atropelado": {
        const room = m.room;
        if (!room) return m.send(this.error("fora-da-sala"));
        const k = room.members.find((x) => x.id === msg.por);
        if (!k || k === m || m.down || !m.hits.take(now)) return;
        if (checkRunOver(room.pvp, k.state, m.state)) m.hitBy.set(k.id, { at: now, weapon: "carro" });
        return;
      }
      case "caiu": {
        const room = m.room;
        if (!room) return m.send(this.error("fora-da-sala"));
        if (m.down) return;
        m.down = true;
        m.quedas++;
        let por: Member | null = null;
        let arma: PvpWeapon | null = null;
        const k = msg.por === null ? undefined : room.members.find((x) => x.id === msg.por);
        if (k && k !== m && room.pvp) {
          arma = creditKill(m.hitBy.get(k.id), now);
          if (arma) {
            por = k;
            k.abates++;
          }
        }
        m.hitBy.clear();
        const placar: Placar = {};
        for (const x of room.members) placar[x.id] = [x.abates, x.quedas];
        for (const o of room.members) o.send({ t: "abate", id: m.id, por: por?.id ?? null, arma, placar });
        return;
      }
      case "pvp": {
        const room = m.room;
        if (!room) return m.send(this.error("fora-da-sala"));
        if (room.host !== m) return m.send(this.error("so-dono"));
        if (room.pvp === msg.on) return;
        room.pvp = msg.on;
        for (const o of room.members) o.send({ t: "regras", pvp: room.pvp, por: m.id });
        return;
      }
      case "assalto": {
        const room = m.room;
        if (!room) return m.send(this.error("fora-da-sala"));
        const total = clampLoot(msg.tipo, msg.valor);
        if (total <= 0) return;
        const lugar = cleanPlace(msg.lugar) ?? "um lugar";
        // um assalto em grupo a cada tanto; fora disso (ou caído), quem assaltou fica com tudo
        const ok = !m.down && now - m.heistAt >= HEIST_COOLDOWN_MS;
        const crew = ok ? room.members.filter((x) => x !== m && !x.down && msg.parceiros.includes(x.id) && inCrew(m.state, x.state)) : [];
        if (crew.length) m.heistAt = now;
        const ids = [m.id, ...crew.map((x) => x.id)];
        const out: ServerMessage = { t: "divisao", por: m.id, lugar, tipo: msg.tipo, total, cada: splitLoot(total, ids.length).each, ids };
        if (!crew.length) return m.send(out);
        for (const o of room.members) o.send(out);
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
    return { id: m.id, name: m.name ?? "?", slot: m.slot, host: room.host === m, abates: m.abates, quedas: m.quedas };
  }

  private join(m: Member, room: Room, now: number): void {
    const used = new Set(room.members.map((x) => x.slot));
    let slot = 0;
    while (used.has(slot)) slot++;
    m.slot = slot;
    m.room = room;
    m.joinedAt = now;
    m.state = null;
    // placar novo a cada sala
    m.abates = 0;
    m.quedas = 0;
    m.down = false;
    m.hitBy.clear();
    room.members.push(m);
    m.send({ t: "sala", code: room.code, you: m.id, players: room.members.map((x) => this.info(x, room)), pvp: room.pvp });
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
    for (const o of room.members) o.hitBy.delete(m.id);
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

