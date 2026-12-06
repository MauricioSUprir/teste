/**
 * Online (v0.28.0): a conversa do jogo com o servidor. Acorda o servidor (no
 * plano gratuito do Render ele dorme sem ninguém e leva até um minuto para
 * ligar), abre a conexão, se apresenta, cria ou entra numa sala, manda o
 * estado do jogador e o chat e repassa o que chega. Não sabe nada de 3D.
 */
import { type ErrorCode, type HeistKind, type HitWeapon, type NetState, type Placar, type PlayerInfo, PROTOCOL, type PvpWeapon, type ServerMessage, cleanChat, cleanName, normalizeCode, parseServer } from "./protocol.ts";

/** O pedaço do WebSocket do navegador que o cliente usa (nos testes, um falso). */
export interface SocketLike {
  readonly readyState: number;
  send(data: string): void;
  close(code?: number, reason?: string): void;
  onopen: ((ev: unknown) => void) | null;
  onmessage: ((ev: { data: unknown }) => void) | null;
  onclose: ((ev: { code: number; reason: string }) => void) | null;
  onerror: ((ev: unknown) => void) | null;
}

/** Desligado; acordando o servidor; conectando; conectado (sem sala); numa sala. */
export type ClientStatus = "desligado" | "acordando" | "conectando" | "pronto" | "na-sala";

export interface OnlineListener {
  status?(s: ClientStatus): void;
  room?(code: string, you: number, players: PlayerInfo[]): void;
  joined?(p: PlayerInfo): void;
  left?(id: number, name: string, host: number | null): void;
  frame?(at: number, states: Record<string, NetState>): void;
  chat?(id: number, name: string, text: string): void;
  /** PvP (v0.30.0): este jogador levou um golpe de outro (de onde veio: o último lugar de quem atacou). */
  hit?(from: number, weapon: HitWeapon, damage: number, head: boolean, at: { x: number; y: number; z: number }): void;
  /** Alguém da sala caiu (`by`: quem derrubou, ou null). */
  kill?(id: number, by: number | null, weapon: PvpWeapon | null): void;
  /** O tiro entre jogadores foi ligado ou desligado. */
  rules?(pvp: boolean, by: number): void;
  /** Assalto em grupo (v0.33.0): a divisão do dinheiro (quem divide e a parte de cada amigo). */
  split?(by: number, place: string, kind: HeistKind, total: number, each: number, ids: number[]): void;
  error?(code: ErrorCode | "rede", message: string): void;
}

export interface ClientDeps {
  /** Abre a conexão (no navegador, new WebSocket). */
  socket: (url: string) => SocketLike;
  /** Confere se o servidor está de pé (acorda o servidor que dorme); null nos testes. */
  health: ((url: string) => Promise<boolean>) | null;
  /** Espera (ms); nos testes, na hora. */
  wait: (ms: number) => Promise<void>;
}

/** Tempo máximo esperando o servidor acordar (ms). */
const WAKE_LIMIT = 100_000;
const WAKE_RETRY = 3000;
const OPEN = 1;

/** Endereço da conferência de saúde (http) a partir do endereço do WebSocket. */
export function healthUrl(wsUrl: string): string {
  const u = wsUrl.replace(/^ws(s?):\/\//i, "http$1://").replace(/\/+$/, "");
  return `${u}/saude`;
}

export const browserDeps = (): ClientDeps => ({
  socket: (url) => new WebSocket(url) as unknown as SocketLike,
  health: async (url) => {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), 20_000);
    try {
      const r = await fetch(url, { cache: "no-store", signal: ctl.signal });
      return r.ok;
    } catch {
      return false;
    } finally {
      clearTimeout(t);
    }
  },
  wait: (ms) => new Promise((r) => setTimeout(r, ms)),
});

export class OnlineClient {
  status: ClientStatus = "desligado";
  /** Sala atual e o número deste jogador nela. */
  code: string | null = null;
  you: number | null = null;
  readonly players = new Map<number, PlayerInfo>();
  name = "";
  /** Tiro, soco e atropelamento entre jogadores ligados na sala. */
  pvp = true;
  private ws: SocketLike | null = null;
  /** O que fazer quando a conexão ficar pronta. */
  private pending: { t: "criar" } | { t: "entrar"; code: string } | null = null;
  /** Número da tentativa (uma conexão velha que termina depois não mexe em nada). */
  private attempt = 0;

  constructor(
    readonly url: string,
    private readonly listener: OnlineListener,
    private readonly deps: ClientDeps = browserDeps(),
  ) {}

  get hostId(): number | null {
    for (const p of this.players.values()) if (p.host) return p.id;
    return null;
  }

  get isHost(): boolean {
    return this.you !== null && this.hostId === this.you;
  }

  /** Conecta com o nome dado e, conectado, cria uma sala ou entra na do código. */
  start(name: string, then: { t: "criar" } | { t: "entrar"; code: string }): void {
    const clean = cleanName(name);
    if (!clean) {
      this.listener.error?.("nome", "Escolha um nome de 2 a 16 letras.");
      return;
    }
    if (then.t === "entrar" && !normalizeCode(then.code)) {
      this.listener.error?.("sala-nao-existe", "O código tem 5 letras e números (ex.: K7M2P).");
      return;
    }
    this.name = clean;
    this.pending = then;
    if (this.status === "pronto") {
      // já conectado (saiu de uma sala): só manda o pedido
      this.send({ t: "ola", p: PROTOCOL, name: clean });
      this.flush();
      return;
    }
    if (this.status !== "desligado") return;
    void this.open();
  }

  private async open(): Promise<void> {
    const n = ++this.attempt;
    if (this.deps.health) {
      this.setStatus("acordando");
      const started = Date.now();
      let up = false;
      while (!up && Date.now() - started < WAKE_LIMIT) {
        up = await this.deps.health(healthUrl(this.url));
        if (n !== this.attempt) return;
        if (!up) await this.deps.wait(WAKE_RETRY);
        if (n !== this.attempt) return;
      }
      if (!up) {
        this.fail("O servidor do online não respondeu. Tente de novo daqui a pouco.");
        return;
      }
    }
    this.setStatus("conectando");
    let ws: SocketLike;
    try {
      ws = this.deps.socket(this.url);
    } catch {
      this.fail("Não deu para conectar ao servidor do online.");
      return;
    }
    this.ws = ws;
    ws.onopen = () => {
      if (n !== this.attempt) return;
      this.send({ t: "ola", p: PROTOCOL, name: this.name });
    };
    ws.onmessage = (ev) => {
      if (n !== this.attempt || typeof ev.data !== "string") return;
      const msg = parseServer(ev.data);
      if (msg) this.receive(msg);
    };
    ws.onclose = () => {
      if (n !== this.attempt) return;
      const was = this.status;
      this.reset();
      if (was !== "desligado") this.listener.error?.("rede", was === "na-sala" ? "A conexão com o servidor caiu. Entre na sala de novo pelo menu Online." : "Não deu para conectar ao servidor do online.");
    };
    ws.onerror = () => {
      // o navegador sempre manda o close depois: o aviso sai lá
    };
  }

  private receive(msg: ServerMessage): void {
    switch (msg.t) {
      case "pronto":
        if (this.status !== "na-sala") this.setStatus("pronto");
        this.flush();
        return;
      case "sala":
        this.code = msg.code;
        this.you = msg.you;
        this.players.clear();
        for (const p of msg.players) this.players.set(p.id, p);
        this.pvp = msg.pvp !== false;
        this.setStatus("na-sala");
        this.listener.room?.(msg.code, msg.you, msg.players);
        return;
      case "entrou":
        this.players.set(msg.player.id, msg.player);
        this.listener.joined?.(msg.player);
        return;
      case "saiu": {
        const name = this.players.get(msg.id)?.name ?? "?";
        this.players.delete(msg.id);
        for (const p of this.players.values()) p.host = p.id === msg.host;
        this.listener.left?.(msg.id, name, msg.host);
        return;
      }
      case "quadro":
        if (this.status === "na-sala") this.listener.frame?.(msg.at, msg.states);
        return;
      case "chat":
        this.listener.chat?.(msg.id, msg.name, msg.text);
        return;
      case "golpe":
        if (this.status === "na-sala") this.listener.hit?.(msg.de, msg.arma, msg.dano, msg.cabeca, { x: msg.x, y: msg.y, z: msg.z });
        return;
      case "abate":
        this.applyScore(msg.placar);
        this.listener.kill?.(msg.id, msg.por, msg.arma);
        return;
      case "regras":
        this.pvp = msg.pvp;
        this.listener.rules?.(msg.pvp, msg.por);
        return;
      case "divisao":
        if (this.status === "na-sala" && Array.isArray(msg.ids)) this.listener.split?.(msg.por, msg.lugar, msg.tipo, msg.total, msg.cada, msg.ids);
        return;
      case "erro":
        this.listener.error?.(msg.code, msg.message);
        return;
    }
  }

  /** Manda o pedido guardado (criar ou entrar). */
  private flush(): void {
    const p = this.pending;
    if (!p || this.status !== "pronto") return;
    this.pending = null;
    this.send(p);
  }

  /** Estado do jogador (só dentro de uma sala). */
  sendState(s: NetState): void {
    if (this.status === "na-sala") this.send({ t: "estado", s });
  }

  /** Abates e quedas que chegaram com o aviso de quem caiu. */
  private applyScore(placar: Placar): void {
    for (const [id, [k, d]] of Object.entries(placar)) {
      const p = this.players.get(Number(id));
      if (!p) continue;
      p.abates = k;
      p.quedas = d;
    }
  }

  /** PvP: acertou o jogador `target` (o servidor confere e repassa). */
  hit(target: number, weapon: HitWeapon, damage: number, head: boolean): void {
    if (this.status === "na-sala" && this.pvp && target !== this.you) this.send({ t: "golpe", alvo: target, arma: weapon, dano: Math.round(damage), cabeca: head });
  }

  /** PvP: o carro de `by` passou por cima deste jogador (o servidor guarda para o crédito, se cair). */
  runOver(by: number): void {
    if (this.status === "na-sala" && this.pvp && by !== this.you) this.send({ t: "atropelado", por: by });
  }

  /** Este jogador caiu (`by`: quem derrubou, se foi outro jogador). */
  down(by: number | null, weapon: PvpWeapon | null): void {
    if (this.status === "na-sala") this.send({ t: "caiu", por: by, arma: by === null ? null : weapon });
  }

  /** Assalto em grupo: este jogador assaltou um lugar com amigos perto (o servidor confere e divide); false se não deu para mandar. */
  heist(place: string, kind: HeistKind, value: number, partners: number[]): boolean {
    if (this.status !== "na-sala" || !partners.length) return false;
    this.send({ t: "assalto", lugar: place, tipo: kind, valor: Math.round(value), parceiros: partners });
    return true;
  }

  /** Dono da sala: liga ou desliga o tiro entre jogadores. */
  setPvp(on: boolean): void {
    if (this.status === "na-sala") this.send({ t: "pvp", on });
  }

  /** Mensagem no chat; false se não deu para mandar (vazia ou fora da sala). */
  chat(text: string): boolean {
    const t = cleanChat(text);
    if (!t || this.status !== "na-sala") return false;
    this.send({ t: "chat", text: t });
    return true;
  }

  /** Sai da sala (continua conectado). */
  leave(): void {
    if (this.status !== "na-sala") return;
    this.send({ t: "sair" });
    this.code = null;
    this.you = null;
    this.players.clear();
    this.setStatus("pronto");
  }

  /** Sai da sala e desliga. */
  close(): void {
    this.attempt++;
    const ws = this.ws;
    this.reset();
    if (ws && ws.readyState <= OPEN) ws.close(1000, "saiu");
  }

  private fail(message: string): void {
    this.reset();
    this.listener.error?.("rede", message);
  }

  private reset(): void {
    this.ws = null;
    this.pending = null;
    this.code = null;
    this.you = null;
    this.players.clear();
    this.setStatus("desligado");
  }

  private setStatus(s: ClientStatus): void {
    if (s === this.status) return;
    this.status = s;
    this.listener.status?.(s);
  }

  private send(msg: object): void {
    const ws = this.ws;
    if (ws && ws.readyState === OPEN) ws.send(JSON.stringify(msg));
  }
}
