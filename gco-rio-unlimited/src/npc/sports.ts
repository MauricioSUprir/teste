import { createRng, type Rng } from "../core/math";
import type { CourtSpec } from "../world/orla/layout";

/**
 * Esportes de praia (v0.23.0): vôlei de dupla e pelada de 3 contra 3 nas
 * quadras da areia. Simulação pura (sem motor gráfico): cada partida decide
 * os lances com um sorteio próprio, move os jogadores até onde a bola vai
 * chegar e diz onde a bola está a cada instante. Quem desenha só copia as
 * posições para os bonecos e a bola.
 *
 * Tudo em coordenadas do mundo. A quadra é comprida em x (ao longo da praia):
 * o time 0 fica do lado de x menor e o time 1 do lado de x maior.
 */

export type SportAction = "saque" | "toque" | "cortada" | "chute" | "defesa";

export interface SportPlayer {
  x: number;
  z: number;
  /** Para onde olha (mesmo ângulo do yaw dos bonecos: atan2(dx, dz)). */
  face: number;
  /** Velocidade no último passo (m/s), para escolher a animação. */
  speed: number;
  team: 0 | 1;
  /** Goleiro (pelada). */
  keeper: boolean;
  /** Último golpe; `actionId` muda a cada golpe (a animação toca uma vez). */
  action: SportAction | null;
  actionId: number;
  /** Alvo atual e a pressa para chegar nele. */
  tx: number;
  tz: number;
  tspeed: number;
}

export interface SportBall {
  x: number;
  y: number;
  z: number;
}

export type SportEventKind = "toque" | "ponto" | "passe" | "chute" | "gol" | "defesa" | "fora" | "roubada";

export interface SportEvent {
  t: number;
  kind: SportEventKind;
  /** Quem fez o lance (−1 quando não é de ninguém, ex.: ponto). */
  player: number;
  team: 0 | 1;
  x: number;
  y: number;
  z: number;
}

export interface SportMatch {
  readonly kind: CourtSpec["kind"];
  readonly court: CourtSpec;
  readonly players: SportPlayer[];
  readonly ball: SportBall;
  readonly score: [number, number];
  /** Tempo de jogo (s). */
  readonly t: number;
  /** Lances contados desde o começo (testes e depuração). */
  readonly stats: Record<SportEventKind, number>;
  onEvent: ((e: SportEvent) => void) | null;
  /** Avança o jogo (em passos fixos de SPORT_DT). */
  step(dt: number): void;
}

/** Passo fixo da simulação (s). */
export const SPORT_DT = 1 / 30;
/** Ninguém corre mais que isto (m/s). */
export const SPORT_MAX_SPEED = 6.4;
/** Altura da rede de vôlei (topo, m). */
export const NET_TOP = 2.35;
export const BALL_R = 0.11;
/** Golzinho da pelada: meia largura e altura (m). */
export const GOAL_HALF = 2;
export const GOAL_H = 1.6;

/** Time 0 e 1 para −1 e +1 (lado da quadra de cada um). */
const side = (team: 0 | 1): number => (team === 0 ? -1 : 1);
const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

interface Flight {
  x0: number;
  y0: number;
  z0: number;
  x1: number;
  y1: number;
  z1: number;
  t0: number;
  dur: number;
  apex: number;
}

/** Bola no ar: reta em x/z e curva de segundo grau em y que passa perto de `apex`. */
function flightAt(f: Flight, t: number, out: SportBall): void {
  const s = clamp((t - f.t0) / f.dur, 0, 1);
  out.x = f.x0 + (f.x1 - f.x0) * s;
  out.z = f.z0 + (f.z1 - f.z0) * s;
  const yc = 2 * f.apex - (f.y0 + f.y1) / 2;
  out.y = Math.max(BALL_R, (1 - s) * (1 - s) * f.y0 + 2 * s * (1 - s) * yc + s * s * f.y1);
}

function newStats(): Record<SportEventKind, number> {
  return { toque: 0, ponto: 0, passe: 0, chute: 0, gol: 0, defesa: 0, fora: 0, roubada: 0 };
}

function newPlayer(team: 0 | 1, x: number, z: number, keeper = false): SportPlayer {
  return { x, z, face: team === 0 ? Math.PI / 2 : -Math.PI / 2, speed: 0, team, keeper, action: null, actionId: 0, tx: x, tz: z, tspeed: 0 };
}

abstract class BaseMatch implements SportMatch {
  abstract readonly kind: CourtSpec["kind"];
  readonly players: SportPlayer[] = [];
  readonly ball: SportBall = { x: 0, y: BALL_R, z: 0 };
  readonly score: [number, number] = [0, 0];
  readonly stats = newStats();
  onEvent: ((e: SportEvent) => void) | null = null;
  protected time = 0;
  private acc = 0;
  protected readonly rng: Rng;

  constructor(
    readonly court: CourtSpec,
    seed: number,
  ) {
    this.rng = createRng(seed);
  }

  get t(): number {
    return this.time;
  }

  step(dt: number): void {
    this.acc += Math.min(dt, 0.5);
    while (this.acc >= SPORT_DT) {
      this.acc -= SPORT_DT;
      this.time += SPORT_DT;
      this.tick();
      this.aim();
      this.move(SPORT_DT);
    }
  }

  /** Lances: começa e termina voos, conta pontos. */
  protected abstract tick(): void;
  /** Escolhe o alvo de cada jogador. */
  protected abstract aim(): void;

  private move(dt: number): void {
    for (const p of this.players) {
      const dx = p.tx - p.x;
      const dz = p.tz - p.z;
      const d = Math.hypot(dx, dz);
      const v = Math.min(p.tspeed, SPORT_MAX_SPEED, d / dt);
      if (d > 1e-4 && v > 0) {
        p.x += (dx / d) * v * dt;
        p.z += (dz / d) * v * dt;
      }
      p.speed = d > 1e-4 ? v : 0;
      // correndo, olha para onde vai; devagar ou parado, olha a bola
      p.face = p.speed > 2.4 ? Math.atan2(dx, dz) : Math.atan2(this.ball.x - p.x, this.ball.z - p.z);
    }
  }

  protected go(i: number, x: number, z: number, speed: number): void {
    const p = this.players[i]!;
    p.tx = x;
    p.tz = z;
    p.tspeed = speed;
  }

  protected act(i: number, a: SportAction): void {
    const p = this.players[i]!;
    p.action = a;
    p.actionId++;
  }

  protected emit(kind: SportEventKind, player: number, team: 0 | 1): void {
    this.stats[kind]++;
    this.onEvent?.({ t: this.time, kind, player, team, x: this.ball.x, y: this.ball.y, z: this.ball.z });
  }
}

// ---------------------------------------------------------------- vôlei

type VolleyNext = { kind: "passe" | "levantada" | "ataque"; player: number } | { kind: "chao"; winner: 0 | 1 } | { kind: "devolve" };

/**
 * Vôlei de dupla: saque, passe, levantada e ataque. Quem recebe passa para o
 * parceiro, que levanta de volta para quem passou atacar. O ataque às vezes
 * vira ponto (cai na areia), cada vez mais à medida que a troca de bola se
 * alonga; quem ganha o ponto saca o próximo (os dois da dupla se revezam).
 */
class Volley extends BaseMatch {
  readonly kind = "volei" as const;
  private phase: "saque" | "voo" | "pausa" = "saque";
  private phaseEnd = 1.5;
  private flight: Flight | null = null;
  private next: VolleyNext = { kind: "devolve" };
  private server = 0;
  private serveSpot = { x: 0, z: 0 };
  private attacks = 0;
  private serves = [0, 0];
  private servingTeam: 0 | 1 = 0;

  constructor(court: CourtSpec, seed: number) {
    super(court, seed);
    for (const team of [0, 1] as const) for (const k of [0, 1]) {
      const b = this.base(team, k);
      this.players.push(newPlayer(team, b.x, b.z));
    }
    this.prepareServe(0);
    this.phase = "saque";
    this.phaseEnd = 1.5;
    this.players[this.server]!.x = this.serveSpot.x;
    this.players[this.server]!.z = this.serveSpot.z;
    this.ball.x = this.serveSpot.x;
    this.ball.y = 1.25;
    this.ball.z = this.serveSpot.z;
  }

  /** Lugar de espera de cada um: fundo da quadra, um de cada lado. */
  private base(team: 0 | 1, slot: number): { x: number; z: number } {
    const c = this.court;
    return { x: c.x + side(team) * c.hw * 0.6, z: c.z + (slot ? 1 : -1) * c.hd * 0.5 };
  }

  private slotOf(i: number): number {
    return i % 2;
  }

  private partner(i: number): number {
    return i % 2 ? i - 1 : i + 1;
  }

  /** Quem da dupla pega a bola que cai em `z` (cada um cuida de uma metade). */
  private receiverAt(team: 0 | 1, z: number): number {
    return team * 2 + (z >= this.court.z ? 1 : 0);
  }

  /** Quem saca e de onde (a dupla se reveza no saque). */
  private prepareServe(team: 0 | 1): void {
    const c = this.court;
    this.servingTeam = team;
    this.server = team * 2 + (this.serves[team]! % 2);
    this.serves[team]!++;
    this.serveSpot = { x: c.x + side(team) * (c.hw + 1), z: c.z + this.rng.range(-c.hd * 0.5, c.hd * 0.5) };
    this.attacks = 0;
  }

  private launch(from: number, x1: number, y1: number, z1: number, dur: number, apex: number, next: VolleyNext): void {
    const b = this.ball;
    this.flight = { x0: b.x, y0: b.y, z0: b.z, x1, y1, z1, t0: this.time, dur, apex };
    this.next = next;
    this.phase = "voo";
    this.phaseEnd = this.time + dur;
    if (from >= 0) this.emit("toque", from, this.players[from]!.team);
  }

  protected tick(): void {
    const c = this.court;
    const b = this.ball;
    if (this.phase === "voo" && this.flight) flightAt(this.flight, this.time, b);
    if (this.phase === "saque") {
      // segura a bola na mão, no caminho até o fundo da quadra
      const s = this.players[this.server]!;
      b.x = s.x + Math.sin(s.face) * 0.3;
      b.z = s.z + Math.cos(s.face) * 0.3;
      b.y = 1.25;
    }
    if (this.time < this.phaseEnd) return;
    if (this.phase === "pausa") {
      // jogam a bola de volta para quem vai sacar (por cima da rede)
      this.launch(-1, this.serveSpot.x, 1.25, this.serveSpot.z, 1.4, 4.5, { kind: "devolve" });
      return;
    }
    if (this.phase === "saque") {
      const recv: 0 | 1 = this.servingTeam === 0 ? 1 : 0;
      const ace = this.rng.chance(0.08);
      const x1 = c.x + side(recv) * this.rng.range(c.hw * 0.4, c.hw * 0.8);
      const z1 = c.z + this.rng.range(-c.hd * 0.75, c.hd * 0.75);
      b.y = 2.3;
      this.act(this.server, "saque");
      this.launch(this.server, x1, ace ? BALL_R : 0.9, z1, 1.75, 5.2, ace ? { kind: "chao", winner: this.servingTeam } : { kind: "passe", player: this.receiverAt(recv, z1) });
      return;
    }
    // fim do voo
    const n = this.next;
    if (n.kind === "chao") {
      this.score[n.winner]++;
      this.emit("ponto", -1, n.winner);
      this.prepareServe(n.winner);
      this.phase = "pausa";
      this.phaseEnd = this.time + 1.0;
      this.flight = null;
      return;
    }
    if (n.kind === "devolve") {
      this.phase = "saque";
      this.phaseEnd = this.time + 1.0;
      this.flight = null;
      return;
    }
    const p = this.players[n.player]!;
    const team = p.team;
    if (n.kind === "passe") {
      this.act(n.player, "toque");
      this.launch(n.player, c.x + side(team) * 1.6, 2.3, c.z + this.rng.range(-1.2, 1.2), 1.45, 4.6, { kind: "levantada", player: this.partner(n.player) });
      return;
    }
    if (n.kind === "levantada") {
      this.act(n.player, "toque");
      this.launch(n.player, c.x + side(team) * 1.1, 2.85, c.z + this.rng.range(-c.hd * 0.55, c.hd * 0.55), 1.35, 4.3, { kind: "ataque", player: this.partner(n.player) });
      return;
    }
    // ataque: a bola vai para o outro lado; às vezes ninguém pega
    this.attacks++;
    const def: 0 | 1 = team === 0 ? 1 : 0;
    const kill = this.attacks >= 6 || this.rng.chance(Math.min(0.85, 0.15 + 0.12 * this.attacks));
    const slot = this.rng.chance(0.5) ? 1 : 0;
    const bz = this.base(def, slot).z;
    const x1 = c.x + side(def) * this.rng.range(c.hw * 0.38, c.hw * 0.78);
    const z1 = kill ? c.z + this.rng.range(-c.hd * 0.9, c.hd * 0.9) : clamp(bz + this.rng.range(-1.5, 1.5), c.z - c.hd * 0.9, c.z + c.hd * 0.9);
    this.act(n.player, "cortada");
    this.launch(n.player, x1, kill ? BALL_R : 0.9, z1, 0.85, 3.2, kill ? { kind: "chao", winner: team } : { kind: "passe", player: def * 2 + slot });
  }

  protected aim(): void {
    const n = this.next;
    for (let i = 0; i < this.players.length; i++) {
      const p = this.players[i]!;
      const b = this.base(p.team, this.slotOf(i));
      const serving = this.phase === "saque" || this.phase === "pausa" || n.kind === "devolve";
      if (this.phase === "voo" && this.flight && "player" in n && n.player === i) this.go(i, this.flight.x1, this.flight.z1, SPORT_MAX_SPEED);
      else if (this.phase === "voo" && this.flight && n.kind === "chao" && i === this.receiverAt(p.team, this.flight.z1) && Math.sign(this.flight.x1 - this.court.x) === side(p.team))
        // bola que vai cair (ace ou ataque): quem devia pegar ainda tenta
        this.go(i, this.flight.x1, this.flight.z1, SPORT_MAX_SPEED * 0.8);
      else if (serving && i === this.server) this.go(i, this.serveSpot.x, this.serveSpot.z, 3);
      else this.go(i, b.x, b.z, serving ? 1.4 : 3.2);
    }
  }
}

// ---------------------------------------------------------------- pelada

type SoccerNext =
  | { kind: "recebe"; player: number; stolen: boolean }
  | { kind: "gol"; team: 0 | 1 }
  | { kind: "defesa"; keeper: number }
  | { kind: "fora"; keeper: number };

/**
 * Pelada de 3 contra 3 (um goleiro e dois na linha). Quem está com a bola
 * conduz para o gol, toca para o companheiro (às vezes o passe é roubado) ou
 * chuta de perto: gol, defesa do goleiro ou para fora. Depois do gol a saída
 * é do time que tomou; na defesa e no tiro de meta o goleiro repõe.
 */
class Soccer extends BaseMatch {
  readonly kind = "futebol" as const;
  private phase: "conduz" | "voo" | "segura" | "pausa" = "pausa";
  private phaseEnd = 1.2;
  private carrier = 1;
  private dribble = { x: 0, z: 0 };
  private flight: Flight | null = null;
  private next: SoccerNext = { kind: "recebe", player: 1, stolen: false };
  /** Depois da pausa: saída do meio (time) ou reposição do goleiro. */
  private restart: { kind: "saida"; team: 0 | 1 } | { kind: "goleiro"; keeper: number } = { kind: "saida", team: 0 };

  constructor(court: CourtSpec, seed: number) {
    super(court, seed);
    for (const team of [0, 1] as const) {
      const d = this.dir(team);
      this.players.push(newPlayer(team, this.goalX(team) + d * 0.9, court.z, true));
      this.players.push(newPlayer(team, court.x - d * 3, court.z - 3));
      this.players.push(newPlayer(team, court.x - d * 3, court.z + 3));
    }
    this.ball.x = court.x;
    this.ball.z = court.z;
  }

  /** Para que lado o time ataca (+1 = x maior). */
  private dir(team: 0 | 1): number {
    return team === 0 ? 1 : -1;
  }

  /** Linha do gol que o time defende. */
  private goalX(team: 0 | 1): number {
    return this.court.x - this.dir(team) * this.court.hw;
  }

  private keeperOf(team: 0 | 1): number {
    return team * 3;
  }

  private fielders(team: 0 | 1): [number, number] {
    return [team * 3 + 1, team * 3 + 2];
  }

  private clampIn(x: number, z: number, m = 1): { x: number; z: number } {
    const c = this.court;
    return { x: clamp(x, c.x - c.hw + m, c.x + c.hw - m), z: clamp(z, c.z - c.hd + m, c.z + c.hd - m) };
  }

  private startDribble(i: number): void {
    const p = this.players[i]!;
    const d = this.dir(p.team);
    const c = this.court;
    this.carrier = i;
    this.phase = "conduz";
    this.phaseEnd = this.time + this.rng.range(1.0, 2.4);
    const lim = c.x + d * (c.hw - 3);
    const tx = d > 0 ? Math.min(p.x + d * this.rng.range(4, 7), lim) : Math.max(p.x + d * this.rng.range(4, 7), lim);
    this.dribble = this.clampIn(tx, p.z + this.rng.range(-3, 3), 1.5);
  }

  private holdBall(i: number): void {
    this.carrier = i;
    this.phase = "segura";
    this.phaseEnd = this.time + 1.2;
  }

  private kick(from: number, x1: number, y1: number, z1: number, speed: number, apex: number, next: SoccerNext): void {
    const b = this.ball;
    const dist = Math.hypot(x1 - b.x, z1 - b.z);
    const dur = clamp(dist / speed, 0.3, 1.8);
    this.flight = { x0: b.x, y0: b.y, z0: b.z, x1, y1, z1, t0: this.time, dur, apex };
    this.next = next;
    this.phase = "voo";
    this.phaseEnd = this.time + dur;
    this.act(from, this.players[from]!.keeper && this.phase === "voo" && b.y > 0.5 ? "toque" : "chute");
  }

  /** Toca para `to`: rasteiro ou por cima, às vezes um adversário rouba no caminho. */
  private pass(from: number, to: number): void {
    const b = this.ball;
    const r = this.players[to]!;
    const d = this.dir(r.team);
    const end = this.clampIn(r.x + d * this.rng.range(1, 3), r.z + this.rng.range(-1.5, 1.5), 1);
    const lob = this.rng.chance(0.3);
    const speed = lob ? 8 : 10.5;
    const apex = lob ? 1.9 : BALL_R;
    // adversário perto da linha do passe e com tempo de chegar: rouba às vezes
    const opp: 0 | 1 = r.team === 0 ? 1 : 0;
    let best = -1;
    let bestT = 0;
    let bestD = Infinity;
    const lx = end.x - b.x;
    const lz = end.z - b.z;
    const len2 = lx * lx + lz * lz || 1;
    for (const j of this.fielders(opp)) {
      const o = this.players[j]!;
      const s = clamp(((o.x - b.x) * lx + (o.z - b.z) * lz) / len2, 0.15, 0.9);
      const px = b.x + lx * s;
      const pz = b.z + lz * s;
      const dd = Math.hypot(o.x - px, o.z - pz);
      const tReach = (Math.sqrt(len2) * s) / speed;
      if (dd < bestD && dd < SPORT_MAX_SPEED * tReach * 0.75 && dd < 2.4) {
        best = j;
        bestT = s;
        bestD = dd;
      }
    }
    this.emit("passe", from, this.players[from]!.team);
    if (best >= 0 && !lob && this.rng.chance(0.35)) {
      this.kick(from, b.x + lx * bestT, BALL_R, b.z + lz * bestT, speed, apex, { kind: "recebe", player: best, stolen: true });
      return;
    }
    this.kick(from, end.x, lob ? 0.5 : BALL_R, end.z, speed, apex, { kind: "recebe", player: to, stolen: false });
  }

  private shoot(from: number): void {
    const p = this.players[from]!;
    const def: 0 | 1 = p.team === 0 ? 1 : 0;
    const gx = this.goalX(def);
    const c = this.court;
    const r = this.rng.next();
    const d = this.dir(p.team);
    this.emit("chute", from, p.team);
    if (r < 0.34) {
      // gol: entra no canto, longe do goleiro
      const z = c.z + (this.rng.chance(0.5) ? 1 : -1) * this.rng.range(0.6, GOAL_HALF - 0.35);
      this.kick(from, gx + d * 0.8, this.rng.range(0.2, 1.1), z, 15, 1.3, { kind: "gol", team: p.team });
    } else if (r < 0.68) {
      const z = c.z + this.rng.range(-GOAL_HALF + 0.4, GOAL_HALF - 0.4);
      this.kick(from, gx - d * 0.6, this.rng.range(0.4, 1.2), z, 14, 1.4, { kind: "defesa", keeper: this.keeperOf(def) });
    } else {
      const z = c.z + (this.rng.chance(0.5) ? 1 : -1) * this.rng.range(GOAL_HALF + 0.6, GOAL_HALF + 2.5);
      this.kick(from, gx + d * 2.5, this.rng.range(0.3, 1.8), z, 14, 1.6, { kind: "fora", keeper: this.keeperOf(def) });
    }
  }

  protected tick(): void {
    const b = this.ball;
    const c = this.court;
    if (this.phase === "voo" && this.flight) flightAt(this.flight, this.time, b);
    if (this.phase === "conduz") {
      // a bola vai no pé, meio metro à frente
      const p = this.players[this.carrier]!;
      const a = Math.atan2(this.dribble.x - p.x, this.dribble.z - p.z);
      b.x = p.x + Math.sin(a) * 0.5;
      b.z = p.z + Math.cos(a) * 0.5;
      b.y = BALL_R;
      if (Math.hypot(this.dribble.x - p.x, this.dribble.z - p.z) < 0.4) this.phaseEnd = Math.min(this.phaseEnd, this.time);
    }
    if (this.phase === "segura") {
      const p = this.players[this.carrier]!;
      b.x = p.x + Math.sin(p.face) * 0.35;
      b.z = p.z + Math.cos(p.face) * 0.35;
      b.y = 1.0;
    }
    if (this.time < this.phaseEnd) return;
    switch (this.phase) {
      case "pausa": {
        const r = this.restart;
        if (r.kind === "saida") {
          b.x = c.x;
          b.y = BALL_R;
          b.z = c.z;
          this.startDribble(this.fielders(r.team)[0]);
        } else {
          this.holdBall(r.keeper);
        }
        return;
      }
      case "segura": {
        const k = this.players[this.carrier]!;
        const [a, bb] = this.fielders(k.team);
        this.pass(this.carrier, this.rng.chance(0.5) ? a : bb);
        return;
      }
      case "conduz": {
        const p = this.players[this.carrier]!;
        const toGoal = Math.abs(this.goalX(p.team === 0 ? 1 : 0) - p.x);
        if (toGoal < 12 && this.rng.chance(0.45)) return this.shoot(this.carrier);
        const [a, bb] = this.fielders(p.team);
        return this.pass(this.carrier, this.carrier === a ? bb : a);
      }
      case "voo": {
        const n = this.next;
        this.flight = null;
        if (n.kind === "recebe") {
          if (n.stolen) this.emit("roubada", n.player, this.players[n.player]!.team);
          b.y = BALL_R;
          return this.startDribble(n.player);
        }
        if (n.kind === "gol") {
          this.score[n.team]++;
          this.emit("gol", -1, n.team);
          b.y = BALL_R;
          this.phase = "pausa";
          this.phaseEnd = this.time + 3;
          this.restart = { kind: "saida", team: n.team === 0 ? 1 : 0 };
          return;
        }
        if (n.kind === "defesa") {
          this.act(n.keeper, "defesa");
          this.emit("defesa", n.keeper, this.players[n.keeper]!.team);
          return this.holdBall(n.keeper);
        }
        this.emit("fora", -1, this.players[n.keeper]!.team);
        b.y = BALL_R;
        this.phase = "pausa";
        this.phaseEnd = this.time + 1.6;
        this.restart = { kind: "goleiro", keeper: n.keeper };
      }
    }
  }

  protected aim(): void {
    const b = this.ball;
    const c = this.court;
    const n = this.next;
    const inFlight = this.phase === "voo" && this.flight;
    // time com a bola (no ar: o de quem chutou)
    const owner = this.players[this.carrier]!.team;
    // quem do outro time está mais perto da bola aperta
    const opp: 0 | 1 = owner === 0 ? 1 : 0;
    const [o1, o2] = this.fielders(opp);
    const near = (i: number) => Math.hypot(this.players[i]!.x - b.x, this.players[i]!.z - b.z);
    const presser = near(o1) <= near(o2) ? o1 : o2;
    for (let i = 0; i < this.players.length; i++) {
      const p = this.players[i]!;
      const d = this.dir(p.team);
      const gx = this.goalX(p.team);
      if (inFlight && n.kind === "recebe" && n.player === i) {
        this.go(i, this.flight!.x1, this.flight!.z1, SPORT_MAX_SPEED);
        continue;
      }
      if (p.keeper) {
        if (inFlight && n.kind === "defesa" && n.keeper === i) this.go(i, this.flight!.x1, this.flight!.z1, SPORT_MAX_SPEED);
        else if (inFlight && n.kind === "gol" && p.team !== n.team) this.go(i, gx + d * 0.7, c.z - Math.sign(this.flight!.z1 - c.z) * 1.2, SPORT_MAX_SPEED * 0.7);
        else if (this.phase === "segura" && this.carrier === i) this.go(i, gx + d * 1.6, c.z, 1.5);
        else this.go(i, gx + d * 0.9, c.z + clamp((b.z - c.z) * 0.4, -GOAL_HALF + 0.4, GOAL_HALF - 0.4), 3.5);
        continue;
      }
      if (this.phase === "pausa") {
        // volta para o seu lado; na saída, quem vai dar a saída fica no meio
        const r = this.restart;
        const [f1] = this.fielders(p.team);
        if (r.kind === "saida" && r.team === p.team && i === f1) this.go(i, c.x - d * 0.6, c.z, 2.2);
        else this.go(i, c.x - d * (c.hw * 0.3), c.z + (i === f1 ? -3 : 3), 2.2);
        continue;
      }
      if (this.phase === "conduz" && i === this.carrier) {
        this.go(i, this.dribble.x, this.dribble.z, 3.8);
        continue;
      }
      if (p.team === owner) {
        // companheiro: abre do outro lado, um pouco à frente da bola
        const s = this.clampIn(b.x + d * 5, c.z - Math.sign(b.z - c.z || 1) * 4.5, 2.5);
        this.go(i, s.x, s.z, 4.2);
      } else if (i === presser) {
        // aperta quem está com a bola, entre ela e o próprio gol
        const s = this.clampIn(b.x - d * 1.2, b.z, 0.5);
        this.go(i, s.x, s.z, 3.4);
      } else {
        const s = this.clampIn(b.x + (gx - b.x) * 0.5, b.z + (c.z - b.z) * 0.5, 1);
        this.go(i, s.x, s.z, 4);
      }
    }
  }
}

/** Começa uma partida na quadra (mesma semente, mesmo jogo). */
export function createMatch(court: CourtSpec, seed: number): SportMatch {
  return court.kind === "volei" ? new Volley(court, seed) : new Soccer(court, seed);
}
