/**
 * Online (v0.28.0), fase 1 "cidade com amigos": junta o cliente (rede), os
 * outros jogadores (3D) e o chat. A cada tique manda o estado deste jogador;
 * a cada quadro desenha os outros. Quem não é o dono da sala segue a hora e
 * o clima do dono. Cada um continua com o próprio jogo (dinheiro, missões,
 * polícia, pedestres e trânsito são de cada um).
 */
import type { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { type ClientDeps, type ClientStatus, OnlineClient } from "./OnlineClient.ts";
import { ServerClock } from "./interp.ts";
import { type RemoteHost, RemotePlayers } from "./RemotePlayers.ts";
import { MAX_PLAYERS, type NetState, PLAYER_COLORS, TICK_HZ } from "./protocol.ts";

export interface OnlineHost extends RemoteHost {
  /** Estado deste jogador agora (null: ainda não dá, ex.: carregando). */
  netState(): NetState | null;
  /** De onde a câmera olha (os de longe somem). */
  eye(): Vector3;
  /** Hora e clima do dono da sala. */
  applyWorld(hour: number, weather: string): void;
  /** Saiu da sala: volta o clima das configurações. */
  restoreWorld(): void;
  toast(message: string): void;
  /** Algo mudou (status, sala, lista): a tela do online se atualiza. */
  changed(): void;
  chat(line: ChatLine): void;
}

export interface ChatLine {
  name: string;
  text: string;
  color: string;
  mine: boolean;
}

export interface RosterEntry {
  id: number;
  name: string;
  color: string;
  host: boolean;
  me: boolean;
}

/** Endereço padrão do servidor (o serviço gratuito no Render). */
export const DEFAULT_ONLINE_URL = "wss://gco-rio-online.onrender.com";

/** De quanto em quanto (s) a hora e o clima do dono são conferidos. */
const WORLD_EVERY = 1;

export class Online {
  readonly client: OnlineClient;
  readonly remotes: RemotePlayers;
  readonly chatLog: ChatLine[] = [];
  /** Último erro (a tela mostra). */
  lastError = "";
  private readonly clock = new ServerClock();
  private sendIn = 0;
  private worldIn = 0;
  private wasInRoom = false;

  constructor(
    private readonly host: OnlineHost,
    readonly url: string,
    deps?: ClientDeps,
  ) {
    this.remotes = new RemotePlayers(host);
    this.client = new OnlineClient(
      url,
      {
        status: (s) => this.onStatus(s),
        room: (_code, you, players) => {
          this.remotes.clear();
          for (const p of players) if (p.id !== you) this.remotes.add(p);
          this.lastError = "";
          host.changed();
        },
        joined: (p) => {
          this.remotes.add(p);
          host.toast(`${p.name} entrou na sala`);
          host.changed();
        },
        left: (id, name, hostId) => {
          this.remotes.remove(id);
          for (const r of this.remotes.players.values()) r.info.host = r.info.id === hostId;
          host.toast(hostId === this.client.you ? `${name} saiu da sala. Agora a sala é sua (a hora e o clima são os seus).` : `${name} saiu da sala`);
          host.changed();
        },
        frame: (at, states) => {
          this.clock.observe(at, performance.now());
          const me = this.client.you;
          if (me !== null) delete states[String(me)];
          this.remotes.frame(at, states);
        },
        chat: (id, name, text) => {
          const mine = id === this.client.you;
          const slot = mine ? (this.client.players.get(id)?.slot ?? 0) : (this.remotes.players.get(id)?.info.slot ?? 0);
          const line: ChatLine = { name, text, color: PLAYER_COLORS[slot % PLAYER_COLORS.length]!, mine };
          this.chatLog.push(line);
          if (this.chatLog.length > 40) this.chatLog.splice(0, this.chatLog.length - 40);
          host.chat(line);
        },
        error: (_code, message) => {
          this.lastError = message;
          host.toast(message);
          host.changed();
        },
      },
      deps,
    );
  }

  get status(): ClientStatus {
    return this.client.status;
  }

  get inRoom(): boolean {
    return this.client.status === "na-sala";
  }

  get code(): string | null {
    return this.client.code;
  }

  get isHost(): boolean {
    return this.client.isHost;
  }

  /** Quem está na sala, pela vaga (cor). */
  roster(): RosterEntry[] {
    return [...this.client.players.values()]
      .sort((a, b) => a.slot - b.slot)
      .map((p) => ({ id: p.id, name: p.name, color: PLAYER_COLORS[p.slot % PLAYER_COLORS.length]!, host: p.host, me: p.id === this.client.you }));
  }

  get full(): string {
    return `${this.client.players.size}/${MAX_PLAYERS}`;
  }

  /** Conecta (acordando o servidor, se precisar) e cria uma sala ou entra na do código. */
  start(name: string, code: string | null): void {
    this.lastError = "";
    this.client.start(name, code ? { t: "entrar", code } : { t: "criar" });
  }

  say(text: string): boolean {
    return this.client.chat(text);
  }

  leave(): void {
    this.client.leave();
  }

  close(): void {
    this.client.close();
  }

  update(dt: number): void {
    if (!this.inRoom) return;
    const now = performance.now();
    this.remotes.update(dt, this.clock.ready ? this.clock.renderTime(now) : Number.NEGATIVE_INFINITY, this.host.eye());
    this.sendIn -= dt;
    if (this.sendIn <= 0) {
      this.sendIn = Math.max(0, this.sendIn + 1 / TICK_HZ);
      const s = this.host.netState();
      if (s) this.client.sendState(s);
    }
    // relógio e clima da sala: os do dono
    this.worldIn -= dt;
    if (this.worldIn <= 0 && !this.isHost) {
      this.worldIn = WORLD_EVERY;
      const owner = [...this.remotes.players.values()].find((p) => p.info.host);
      const s = owner?.buffer.latest?.s;
      if (s && s.h !== undefined && s.w !== undefined) this.host.applyWorld(s.h, s.w);
    }
  }

  /** Pilotos de moto: depois da animação do quadro. */
  poseRiders(): void {
    if (this.inRoom) this.remotes.poseRiders();
  }

  /** Pontos dos outros no mapa. */
  markers(): Array<{ x: number; z: number; color: string; name: string }> {
    if (!this.inRoom) return [];
    const out: Array<{ x: number; z: number; color: string; name: string }> = [];
    for (const p of this.remotes.players.values()) {
      const m = p.mapPosition();
      if (m) out.push({ ...m, color: p.color, name: p.info.name });
    }
    return out;
  }

  private onStatus(s: ClientStatus): void {
    if (s !== "na-sala" && this.wasInRoom) {
      // saiu da sala (ou a conexão caiu): os outros somem e o clima volta
      this.remotes.clear();
      this.host.restoreWorld();
    }
    this.wasInRoom = s === "na-sala";
    this.host.changed();
  }
}
