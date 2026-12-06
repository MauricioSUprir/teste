/**
 * Online (v0.28.0), fase 1 "cidade com amigos": junta o cliente (rede), os
 * outros jogadores (3D) e o chat. A cada tique manda o estado deste jogador;
 * a cada quadro desenha os outros. Quem não é o dono da sala segue a hora e
 * o clima do dono. Cada um continua com o próprio jogo (dinheiro, missões,
 * polícia, pedestres e trânsito são de cada um).
 */
import type { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Vehicle } from "../vehicles/Vehicle";
import { type ClientDeps, type ClientStatus, OnlineClient } from "./OnlineClient.ts";
import { HEIST_WAIT_MS, type HeistSplit, crewNear, heistKind, heistNews } from "./heist.ts";
import { HeatWatch } from "./heat.ts";
import { ServerClock } from "./interp.ts";
import { type RemoteHost, RemotePlayers } from "./RemotePlayers.ts";
import { CREDIT_MS, RUN_OVER_COOLDOWN, carTouches, killText, runOverDamage } from "./pvp.ts";
import { RIDE_REACH, RIDE_REFUSAL_TEXT, RideWatch, canRide, rideHolds } from "./ride.ts";
import { FLAG, type HeistKind, type HitWeapon, MAX_PLAYERS, type NetState, PLAYER_COLORS, type PvpWeapon, TICK_HZ } from "./protocol.ts";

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
  /**
   * PvP (v0.30.0): outro jogador acertou este (tiro, soco ou carro). O jogo
   * aplica (colete, vida, sangue) e diz se aplicou (no veículo, caído ou numa
   * cena, não).
   */
  hurt(damage: number, from: { x: number; y: number; z: number }, weapon: PvpWeapon, head: boolean): boolean;
  /** Pés deste jogador, se está a pé e de pé (para ver se o carro de um amigo passou por cima). */
  footing(): { x: number; y: number; z: number } | null;
  /** Carona (v0.32.0): o carro que este jogador dirige agora (não a moto), ou null. */
  drivenCar(): { x: number; z: number } | null;
  /** Assalto em grupo (v0.33.0): põe dinheiro na carteira deste jogador. */
  addMoney(amount: number): void;
  /** Assalto em grupo: este jogador estava na turma de um assalto (a polícia vem atrás). */
  joinCrime(kind: HeistKind): void;
}

/** Um amigo no mapa. */
export interface FriendMarker {
  x: number;
  z: number;
  color: string;
  name: string;
  /** Estrelas da polícia (0 a 5). */
  wanted: number;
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
  abates: number;
  quedas: number;
  /** Estrelas da polícia (0 a 5). */
  wanted: number;
  /** De carona com quem (nome), ou null. */
  ride: string | null;
}

/** Endereço padrão do servidor (o serviço gratuito no Render). */
export const DEFAULT_ONLINE_URL = "wss://gco-rio-online.onrender.com";

/** De quanto em quanto (s) a hora e o clima do dono são conferidos. */
const WORLD_EVERY = 1;
/** Folga (m) em volta do carro de um amigo para contar o atropelamento (o corpo do jogador é empurrado pelo carro antes de encostar). */
const RUN_OVER_MARGIN = 0.75;

export class Online {
  readonly client: OnlineClient;
  readonly remotes: RemotePlayers;
  readonly chatLog: ChatLine[] = [];
  /** Último erro (a tela mostra). */
  lastError = "";
  /** Quem derrubou quem (os últimos 20 avisos). */
  readonly feed: string[] = [];
  /** Último golpe de outro jogador neste (quem derrubou, se cair logo depois). */
  lastHit: { id: number; weapon: PvpWeapon; at: number } | null = null;
  /** Golpes mandados e recebidos (testes e diagnóstico). */
  readonly hits = { sent: 0, taken: 0 };
  /** Estrelas de cada amigo (polícia online, v0.31.0). */
  readonly heat = new HeatWatch();
  /** Quem vai de carona com quem (v0.32.0). */
  readonly rides = new RideWatch();
  /** Este jogador de carona: no carro de quem. */
  ride: { id: number; name: string } | null = null;
  /** Assalto em grupo (v0.33.0): o que este jogador levou, esperando a divisão do servidor. */
  private heistWait: { total: number; at: number } | null = null;
  /** Última divisão que chegou (testes e diagnóstico): quanto entrou na carteira deste jogador. */
  lastSplit: (HeistSplit & { gain: number; text: string }) | null = null;
  private readonly clock = new ServerClock();
  private sendIn = 0;
  private worldIn = 0;
  private wasInRoom = false;

  constructor(
    private readonly host: OnlineHost,
    readonly url: string,
    deps?: ClientDeps,
  ) {
    this.remotes = new RemotePlayers({
      ...host,
      combat: () => host.combat?.() ?? null,
      claim: host.claim ? (v) => host.claim!(v) : undefined,
      hitFriend: (id, weapon, damage, head) => this.hitFriend(id, weapon, damage, head),
      rideCar: (id) => this.carOf(id),
    });
    this.client = new OnlineClient(
      url,
      {
        status: (s) => this.onStatus(s),
        room: (_code, you, players) => {
          this.remotes.clear();
          this.heat.clear();
          this.rides.clear();
          this.remotes.pvp = this.client.pvp;
          for (const p of players) if (p.id !== you) this.remotes.add(p);
          this.lastError = "";
          this.lastHit = null;
          this.feed.length = 0;
          host.changed();
        },
        joined: (p) => {
          this.remotes.add(p);
          host.toast(`${p.name} entrou na sala`);
          host.changed();
        },
        left: (id, name, hostId) => {
          this.remotes.remove(id);
          this.heat.forget(id);
          this.rides.forget(id);
          for (const r of this.remotes.players.values()) r.info.host = r.info.id === hostId;
          host.toast(hostId === this.client.you ? `${name} saiu da sala. Agora a sala é sua (a hora e o clima são os seus).` : `${name} saiu da sala`);
          host.changed();
        },
        frame: (at, states) => {
          this.clock.observe(at, performance.now());
          const me = this.client.you;
          if (me !== null) delete states[String(me)];
          this.remotes.frame(at, states);
          this.watchHeat(states);
          this.watchRides(states);
        },
        chat: (id, name, text) => {
          const mine = id === this.client.you;
          const slot = mine ? (this.client.players.get(id)?.slot ?? 0) : (this.remotes.players.get(id)?.info.slot ?? 0);
          const line: ChatLine = { name, text, color: PLAYER_COLORS[slot % PLAYER_COLORS.length]!, mine };
          this.chatLog.push(line);
          if (this.chatLog.length > 40) this.chatLog.splice(0, this.chatLog.length - 40);
          host.chat(line);
        },
        hit: (from, weapon, damage, head, at) => {
          if (!this.remotes.players.has(from)) return;
          this.takeHit(from, weapon, () => host.hurt(damage, at, weapon, head));
        },
        kill: (id, by, weapon) => {
          const me = this.client.you;
          const who = (pid: number) => ({ id: pid, name: this.client.players.get(pid)?.name ?? "?" });
          const text = killText(who(id), by === null ? null : who(by), weapon, me);
          this.feed.push(text);
          if (this.feed.length > 20) this.feed.splice(0, this.feed.length - 20);
          host.toast(text);
          host.changed();
        },
        split: (by, place, kind, total, each, ids) => this.onSplit({ by, place, kind, total, each, ids }),
        rules: (pvp, by) => {
          this.remotes.pvp = pvp;
          const name = by === this.client.you ? "Você" : (this.client.players.get(by)?.name ?? "O dono da sala");
          host.toast(`${name} ${pvp ? "ligou" : "desligou"} o tiro entre jogadores`);
          host.changed();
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

  /** Tiro, soco e atropelamento entre jogadores ligados na sala. */
  get pvp(): boolean {
    return this.client.pvp;
  }

  /** Dono da sala: liga ou desliga o tiro entre jogadores. */
  setPvp(on: boolean): void {
    if (this.isHost) this.client.setPvp(on);
  }

  /** Este jogador acertou um amigo: o servidor confere e o jogo dele aplica. */
  private hitFriend(id: number, weapon: HitWeapon, damage: number, head: boolean): void {
    if (!this.inRoom || !this.pvp) return;
    this.hits.sent++;
    this.client.hit(id, weapon, damage, head);
  }

  /** Este jogador caiu (hospital): avisa a sala, com quem derrubou se outro jogador acertou há pouco. */
  down(): void {
    if (!this.inRoom) return;
    const h = this.lastHit;
    const by = h && performance.now() - h.at <= CREDIT_MS && this.remotes.players.has(h.id) ? h : null;
    this.client.down(by?.id ?? null, by?.weapon ?? null);
    this.lastHit = null;
  }

  /**
   * Polícia online: as estrelas de cada amigo chegam no estado dele. Quando a
   * polícia começa, aperta ou larga alguém, a sala inteira fica sabendo.
   */
  private watchHeat(states: Record<string, NetState>): void {
    for (const [key, s] of Object.entries(states)) {
      const id = Number(key);
      const p = this.remotes.players.get(id);
      if (!p) continue;
      const text = this.heat.observe(id, p.info.name, s.e ?? 0, { dead: (s.f & FLAG.dead) !== 0 || s.hp <= 0, busted: (s.f & FLAG.busted) !== 0 });
      if (!text) continue;
      this.feed.push(text);
      if (this.feed.length > 20) this.feed.splice(0, this.feed.length - 20);
      this.host.toast(text);
      this.host.changed();
    }
  }

  /**
   * Carona: quem subiu e quem desceu de qual carro. Vale só com o carro de
   * quem dirige perto de onde quem vai de carona diz estar.
   */
  private watchRides(states: Record<string, NetState>): void {
    const me = this.client.you;
    for (const [key, s] of Object.entries(states)) {
      const id = Number(key);
      const p = this.remotes.players.get(id);
      if (!p) continue;
      let driver: { id: number; name: string } | null = null;
      if (s.c !== undefined) {
        const d = states[String(s.c)]?.v;
        const car = s.c === me ? this.host.drivenCar() : d && d.k === "carro" ? d : this.carOf(s.c);
        if (rideHolds(s, car)) driver = { id: s.c, name: this.client.players.get(s.c)?.name ?? "?" };
      }
      const text = this.rides.observe({ id, name: p.info.name }, driver, me);
      if (!text) continue;
      this.feed.push(text);
      if (this.feed.length > 20) this.feed.splice(0, this.feed.length - 20);
      this.host.toast(text);
      this.host.changed();
    }
  }

  /** Onde está agora o carro de um jogador da sala (este ou um amigo), ou null. */
  private carOf(id: number): { x: number; z: number } | null {
    if (id === this.client.you) return this.host.drivenCar();
    const v = this.remotes.players.get(id)?.shown?.v;
    return v && v.k === "carro" ? { x: v.x, z: v.z } : null;
  }

  /** O carro de amigo mais perto dos pés (para pedir carona), ou null. */
  rideOffer(feet: { x: number; y: number; z: number }): { id: number; name: string; x: number; y: number; z: number } | null {
    if (!this.inRoom || this.ride) return null;
    let best: { id: number; name: string; x: number; y: number; z: number } | null = null;
    let bd = RIDE_REACH;
    for (const p of this.remotes.players.values()) {
      const car = p.car;
      if (!car || car.isMoto || p.shown?.v?.k !== "carro") continue;
      const pos = car.position;
      const d = Math.hypot(pos.x - feet.x, pos.z - feet.z);
      if (d <= bd) {
        bd = d;
        best = { id: p.info.id, name: p.info.name, x: pos.x, y: pos.y, z: pos.z };
      }
    }
    return best;
  }

  /** Pede carona no carro de um amigo: null se subiu, ou o motivo de não dar. */
  askRide(id: number, feet: { x: number; z: number }): string | null {
    if (!this.inRoom) return RIDE_REFUSAL_TEXT.ocupado;
    const p = this.remotes.players.get(id);
    const me = this.client.you;
    const others = this.rides.riders(id).filter((r) => r !== me).length;
    const why = canRide(p?.shown ?? null, feet, others);
    if (why) return RIDE_REFUSAL_TEXT[why];
    this.ride = { id, name: p!.info.name };
    return null;
  }

  /** O carro em que este jogador vai de carona (como chega aqui), ou null (desceu, o amigo saiu do carro ou da sala). */
  rideCar(): Vehicle | null {
    if (!this.ride || !this.inRoom) return null;
    const p = this.remotes.players.get(this.ride.id);
    const car = p?.car;
    return car && !car.isMoto && p.shown?.v?.k === "carro" ? car : null;
  }

  endRide(): void {
    this.ride = null;
  }

  /** De carona com quem (nome), para a lista da sala. */
  private rideName(id: number): string | null {
    if (id === this.client.you) return this.ride?.name ?? null;
    const d = this.rides.driverOf(id);
    return d === null ? null : d === this.client.you ? "você" : (this.client.players.get(d)?.name ?? null);
  }

  /** Quem está na sala, pela vaga (cor). */
  roster(): RosterEntry[] {
    return [...this.client.players.values()]
      .sort((a, b) => a.slot - b.slot)
      .map((p) => ({ id: p.id, name: p.name, color: PLAYER_COLORS[p.slot % PLAYER_COLORS.length]!, host: p.host, me: p.id === this.client.you, abates: p.abates ?? 0, quedas: p.quedas ?? 0, wanted: p.id === this.client.you ? (this.host.netState()?.e ?? 0) : this.heat.stars(p.id), ride: this.rideName(p.id) }));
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
    if (this.heistWait && now - this.heistWait.at > HEIST_WAIT_MS) this.settleHeist("A divisão não chegou: o dinheiro do assalto ficou todo com você");
    this.remotes.update(dt, this.clock.ready ? this.clock.renderTime(now) : Number.NEGATIVE_INFINITY, this.host.eye());
    this.runOvers();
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

  /**
   * O carro ou a moto de um amigo passou por cima deste jogador (quem foi
   * atropelado é quem vê). Confere o caminho do carro desde o quadro
   * anterior, não só onde ele está agora: com o jogo lento (ou o carro
   * rápido), o carro anda metros de um quadro para o outro.
   */
  private runOvers(): void {
    const feet = this.host.footing();
    for (const p of this.remotes.players.values()) {
      const car = p.car;
      const v = p.shown?.v;
      const pos = car?.position;
      const prev = p.carPath;
      p.carPath = car && pos ? { x: pos.x, y: pos.y, z: pos.z, yaw: car.yaw } : null;
      if (!feet || !this.pvp || !car || !pos || !v || p.runOverWait > 0) continue;
      const damage = runOverDamage(v.sp);
      if (damage <= 0) continue;
      const box = { halfLength: car.spec.length / 2 + RUN_OVER_MARGIN, halfWidth: car.spec.width / 2 + RUN_OVER_MARGIN };
      // um salto grande (teleporte) não é caminho: vale só onde está
      const from = prev && Math.hypot(pos.x - prev.x, pos.z - prev.z) < 60 ? prev : p.carPath!;
      const steps = Math.min(40, Math.ceil(Math.hypot(pos.x - from.x, pos.z - from.z) / 0.8));
      let hit = false;
      for (let i = 0; i <= steps && !hit; i++) {
        const k = steps ? i / steps : 1;
        hit = carTouches({ x: from.x + (pos.x - from.x) * k, y: from.y + (pos.y - from.y) * k, z: from.z + (pos.z - from.z) * k, yaw: k < 0.5 ? from.yaw : car.yaw, ...box }, feet);
      }
      if (!hit) continue;
      p.runOverWait = RUN_OVER_COOLDOWN;
      // avisa antes de aplicar: se cair agora, o servidor já sabe quem foi
      this.client.runOver(p.info.id);
      this.takeHit(p.info.id, "carro", () => this.host.hurt(damage, { x: pos.x, y: pos.y, z: pos.z }, "carro", false));
    }
  }

  /**
   * Aplica um golpe de outro jogador. Quem acertou fica guardado antes do
   * dano: se este golpe derruba, o aviso de queda sai na mesma hora (dentro
   * do dano) e já leva o nome certo. Não aplicou (no carro, numa cena): volta
   * o que estava.
   */
  private takeHit(from: number, weapon: PvpWeapon, apply: () => boolean): void {
    const before = this.lastHit;
    this.lastHit = { id: from, weapon, at: performance.now() };
    if (apply()) this.hits.taken++;
    else if (this.lastHit?.id === from) this.lastHit = before;
  }

  /**
   * Assalto em grupo: este jogador assaltou um lugar e levou `loot`. Com
   * amigos de pé a até 60 m (a pé ou num veículo), o servidor divide e cada
   * um põe a sua parte na carteira (true: o dinheiro não cai no balcão).
   * Sozinho, fora da sala ou com outra divisão no meio: false.
   */
  shareLoot(loot: number, kind: string, place: string): boolean {
    if (!this.inRoom || this.heistWait || loot <= 0) return false;
    const me = this.host.netState();
    if (!me) return false;
    const friends = [...this.remotes.players.values()].map((p) => ({ id: p.info.id, s: p.buffer.latest?.s ?? null }));
    const crew = crewNear(me, friends);
    if (!crew.length || !this.client.heist(place, heistKind(kind), loot, crew)) return false;
    this.heistWait = { total: loot, at: performance.now() };
    return true;
  }

  /** A divisão chegou: cada um põe a sua parte na carteira; a turma ganha a polícia atrás. */
  private onSplit(split: HeistSplit): void {
    const me = this.client.you;
    const nameOf = (id: number) => (id === me ? "você" : (this.client.players.get(id)?.name ?? "?"));
    const news = heistNews(split, me, nameOf);
    if (split.by === me) {
      // a resposta do servidor a este assalto (o valor é o que ele aceitou)
      if (!this.heistWait) return;
      this.heistWait = null;
    } else if (news.crew) this.host.joinCrime(split.kind);
    if (news.gain > 0) this.host.addMoney(news.gain);
    this.lastSplit = { ...split, gain: news.gain, text: news.text };
    this.feed.push(news.text);
    if (this.feed.length > 20) this.feed.splice(0, this.feed.length - 20);
    this.host.toast(news.text);
    this.host.changed();
  }

  /** Sem resposta do servidor (ou saiu da sala): quem assaltou fica com tudo. */
  private settleHeist(why: string): void {
    const w = this.heistWait;
    if (!w) return;
    this.heistWait = null;
    this.host.addMoney(w.total);
    this.host.toast(why);
  }

  /** Pilotos de moto: depois da animação do quadro. */
  poseRiders(): void {
    if (this.inRoom) this.remotes.poseRiders();
  }

  /** Pontos dos outros no mapa (com as estrelas: quem a polícia está caçando pisca). */
  markers(): FriendMarker[] {
    if (!this.inRoom) return [];
    const out: FriendMarker[] = [];
    for (const p of this.remotes.players.values()) {
      const m = p.mapPosition();
      if (m) out.push({ ...m, color: p.color, name: p.info.name, wanted: this.heat.stars(p.info.id) });
    }
    return out;
  }

  private onStatus(s: ClientStatus): void {
    if (s !== "na-sala" && this.wasInRoom) {
      // saiu da sala (ou a conexão caiu): os outros somem e o clima volta
      this.settleHeist("Fora da sala: o dinheiro do assalto ficou todo com você");
      this.remotes.clear();
      this.host.restoreWorld();
    }
    this.wasInRoom = s === "na-sala";
    this.host.changed();
  }
}
