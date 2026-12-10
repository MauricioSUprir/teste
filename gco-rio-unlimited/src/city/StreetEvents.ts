import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { EventBus } from "../core/EventBus";
import type { GameEvents } from "../core/events";
import { createRng } from "../core/math";
import { styledLook } from "../characters/styles";
import type { Person, PeopleSystem } from "../npc/People";
import type { Vehicle } from "../vehicles/Vehicle";
import type { Look } from "../characters/looks";
import {
  CARJACK,
  HOLDUP,
  STREET,
  type Carjack,
  type CarjackEvent,
  type Holdup,
  type HoldupEvent,
  type StreetFight,
  type StreetKind,
  type Robbery,
  type RobberyEvent,
  announce,
  canHoldup,
  canStart,
  copComes,
  demandAmount,
  dropsLoot,
  fightStep,
  firstDelay,
  hitIsCrime,
  holdupDrops,
  holdupHurtIsCrime,
  holdupOver,
  holdupStep,
  holdupText,
  lootAmount,
  newFight,
  newHoldup,
  newRobbery,
  nextGap,
  pickKind,
  pickPair,
  pickVictim,
  robberyOver,
  robberyStep,
  robberyText,
  selfDefense,
  canMug,
  carjackDefense,
  carjackDone,
  carjackHurtIsCrime,
  carjackOver,
  carjackReward,
  carjackStep,
  carjackText,
  newCarjack,
} from "./streetRules";

/** O trânsito, para o roubo de carro (v0.37.0). */
export interface StreetCars {
  /** Um carro do trânsito para render: andando numa rua a `min`–`max` m do jogador, inteiro, sem polícia nem história. */
  pick(min: number, max: number): Vehicle | null;
  /** Freia e para onde está (o motorista foi rendido). */
  stop(v: Vehicle): void;
  /** Sai dirigindo para um ponto de rua a `min`–`max` m do jogador (o ladrão ao volante), no ritmo `speedMul`. */
  flee(v: Vehicle, min: number, max: number, speedMul: number): boolean;
  /** "indo", "chegou" ou "parou" (largou o volante: batida, fogo, puxaram para fora). */
  state(v: Vehicle): "indo" | "chegou" | "parou";
  /** Volta ao trânsito comum (o dono pegou de volta, ou o ladrão seguiu viagem). */
  resume(v: Vehicle): void;
  /** Larga o carro onde está, solto na física (ninguém ao volante): dá para entrar nele. */
  park(v: Vehicle): void;
  /** O jogador está dirigindo este carro. */
  playerIn(v: Vehicle): boolean;
  /** Tira o jogador do carro (o dono pegou de volta). */
  playerOut(): void;
}

/** O que os crimes na rua precisam do resto do jogo. */
export interface StreetHost {
  hour(): number;
  /** Onde está o jogador (a pé: os pés; dirigindo: o carro). */
  playerPos(): Vector3;
  playerSpeed(): number;
  wanted(): number;
  /** Dentro de loja ou casa. */
  inside(): boolean;
  /** Caído, sendo levado, em conversa, com cena da história ou pilotando. */
  busy(): boolean;
  toast(message: string): void;
  dropMoney(at: Vector3, amount: number): void;
  /** Dinheiro na carteira do jogador (v0.36.0, abordagem). */
  money(): number;
  /** Tira da carteira (entregou ao assaltante). */
  takeMoney(amount: number): void;
  /** A pé (fora de carro, moto, barco ou avião). */
  onFoot(): boolean;
  /** Jogador caído, morto, preso ou sendo levado. */
  playerDown(): boolean;
  /** Põe na carteira (recompensa do dono do carro, v0.37.0). */
  giveMoney(amount: number): void;
  cars: StreetCars;
}

interface CarjackRun {
  c: Carjack;
  car: Vehicle;
  name: string;
  /** O ladrão a pé (null enquanto dirige). */
  thief: Person | null;
  thiefLook: Look;
  /** O dono fora do carro (null enquanto está dentro). */
  owner: Person | null;
  /** O carro parou de andar sozinho (o jogador bateu, tirou o ladrão, pegou fogo). */
  lost: boolean;
  announced: boolean;
}

interface HoldupRun {
  h: Holdup;
  mugger: Person;
}

interface RobberyRun {
  r: Robbery;
  thief: Person;
  victim: Person;
  cop: Person | null;
  /** O aviso já apareceu (o jogador estava perto quando começou). */
  announced: boolean;
  /** Tempo desde que acabou (preso: depois de um tempo os dois vão embora). */
  after: number;
  /** Quanto tempo fica marcado depois de acabar (bater no ladrão segue sem ser crime). */
  linger: number;
}

interface FightRun {
  f: StreetFight;
  a: Person;
  b: Person;
  /** Indo um até o outro (antes de encarar). */
  meeting: boolean;
  t: number;
  announced: boolean;
}

/** Último acontecimento (testes e fotos). */
export interface StreetLog {
  kind: StreetKind;
  event: string;
  t: number;
  /** Onde (o dinheiro que caiu, a prisão). */
  x?: number;
  z?: number;
}

/**
 * Crimes na rua (v0.25.0): de tempos em tempos, perto do jogador, um
 * trombadinha rouba um pedestre e foge (às vezes com um policial correndo
 * atrás) ou dois pedestres saem no soco. Usa as pessoas que já estão na
 * calçada (ninguém aparece do nada, menos o policial, que chega correndo de
 * longe).
 */
export class StreetEvents {
  /** Liga o sorteio automático (no jogo, sim; nos testes de ponta a ponta, só quando o teste pede). */
  auto: boolean;
  /** Tempo até o próximo sorteio (s). */
  timer: number;
  private rob: RobberyRun | null = null;
  private fight: FightRun | null = null;
  private hold: HoldupRun | null = null;
  private jack: CarjackRun | null = null;
  private jackHit = false;
  private thiefHit = false;
  private muggerHit = false;
  private paid = false;
  /** Quando foi a última abordagem (relógio daqui, s). */
  private lastHoldup = -Infinity;
  private clock = 0;
  private readonly rng = createRng(7071);
  readonly log: StreetLog[] = [];

  constructor(
    private readonly people: PeopleSystem,
    private readonly host: StreetHost,
    bus: EventBus<GameEvents>,
    auto: boolean,
  ) {
    this.auto = auto;
    this.timer = firstDelay(this.rng.next);
    bus.on("combat:hurt", ({ id, byPlayer }) => {
      if (byPlayer && this.rob && id === this.rob.thief.id) this.thiefHit = true;
      if (byPlayer && this.hold && id === this.hold.mugger.id) this.muggerHit = true;
      if (byPlayer && this.jack?.thief && id === this.jack.thief.id) this.jackHit = true;
    });
  }

  /** Tem algo acontecendo agora. */
  get active(): boolean {
    return !!this.rob || !!this.fight || !!this.hold || !!this.jack;
  }

  private note(kind: StreetKind, event: string, at?: Vector3): void {
    this.log.push({ kind, event, t: this.clock, ...(at ? { x: at.x, z: at.z } : {}) });
    if (this.log.length > 30) this.log.shift();
  }

  update(dt: number): void {
    this.clock += dt;
    if (this.rob) this.updateRobbery(dt, this.rob);
    if (this.fight) this.updateFight(dt, this.fight);
    if (this.hold) this.updateHoldup(dt, this.hold);
    if (this.jack) this.updateCarjack(dt, this.jack);
    if (!this.auto) return;
    this.timer -= dt;
    if (this.timer > 0) return;
    const ok = canStart({
      wanted: this.host.wanted(),
      speed: this.host.playerSpeed(),
      inside: this.host.inside(),
      busy: this.host.busy(),
      active: this.active,
    });
    const hour = this.host.hour();
    // sem ninguém por perto: tenta de novo daqui a pouco
    const holdupOk = canHoldup({ money: this.host.money(), onFoot: this.host.onFoot(), speed: this.host.playerSpeed(), sinceLast: this.clock - this.lastHoldup });
    const carOk = ok && !!this.host.cars.pick(CARJACK.carMin, CARJACK.carMax);
    if (!ok || !this.start(pickKind(this.rng.next, hour, holdupOk, carOk))) {
      this.timer = 6;
      return;
    }
    this.timer = nextGap(this.rng.next, hour);
  }

  /** Pedestres que podem virar vítima, ladrão ou brigão. */
  private candidates(): Person[] {
    return this.people.people.filter((p) => p.role === "pedestre" && p.alive && p.state === "andar" && !p.inside && !p.hostile && p.street === null);
  }

  /** Começa um acontecimento perto do jogador (devolve se conseguiu). `copForce`: com ou sem policial (testes). */
  start(kind: StreetKind, copForce?: boolean): boolean {
    if (this.active) return false;
    if (kind === "abordagem") return this.startHoldup();
    if (kind === "carro") return this.startCarjack();
    const cands = this.candidates();
    const player = this.host.playerPos();
    const pair = pickPair(
      cands.map((p) => ({ id: p.id, x: p.feet.x, z: p.feet.z })),
      player,
      this.rng.next,
    );
    let a: Person;
    let b: Person;
    if (pair) {
      a = cands.find((p) => p.id === pair.a.id)!;
      b = cands.find((p) => p.id === pair.b.id)!;
    } else {
      // ninguém perto da vítima: o outro vem de outra calçada ali perto
      const v = pickVictim(
        cands.map((p) => ({ id: p.id, x: p.feet.x, z: p.feet.z })),
        player,
        this.rng.next,
      );
      if (!v) return false;
      a = cands.find((p) => p.id === v.id)!;
      const spot =
        kind === "assalto"
          ? this.sidewalkPoint(a.feet, STREET.arriveMin, STREET.arriveMax, player)
          : this.sidewalkPoint(a.feet, STREET.arriveFightMin, STREET.arriveFightMax, player);
      if (!spot) return false;
      b = this.people.spawn("pedestre", new Vector3(spot.x, spot.y, spot.z), Math.atan2(a.feet.x - spot.x, a.feet.z - spot.z));
      b.from = spot.from;
      b.to = spot.to;
    }
    const near = Math.hypot(a.feet.x - player.x, a.feet.z - player.z) < STREET.far;
    if (kind === "assalto") {
      const thief = b;
      const victim = a;
      thief.street = "ladrao";
      victim.street = "vitima";
      const run: RobberyRun = { r: newRobbery(lootAmount(this.rng.next)), thief, victim, cop: null, announced: false, after: 0, linger: 15 };
      // o ladrão chega correndo; a vítima segue andando até ele chegar
      thief.walkTo(victim.feet.x, victim.feet.z, Math.atan2(victim.feet.x - thief.feet.x, victim.feet.z - thief.feet.z), 4.2);
      if (copForce ?? copComes(this.rng.next, this.host.hour())) run.cop = this.spawnCop(victim.feet, player, thief.feet);
      // o policial vem andando pela calçada, de patrulha, para o lado da vítima
      if (run.cop) {
        const c = run.cop;
        const d = Math.hypot(victim.feet.x - c.feet.x, victim.feet.z - c.feet.z) || 1;
        const k = Math.max(0, (d - 12) / d);
        c.walkTo(c.feet.x + (victim.feet.x - c.feet.x) * k, c.feet.z + (victim.feet.z - c.feet.z) * k, Math.atan2(victim.feet.x - c.feet.x, victim.feet.z - c.feet.z), 1.4);
      }
      this.rob = run;
      run.announced = near;
    } else {
      a.street = "brigao";
      b.street = "brigao";
      // um vai tirar satisfação com o outro; o outro para e espera
      a.walkTo(a.feet.x, a.feet.z, Math.atan2(b.feet.x - a.feet.x, b.feet.z - a.feet.z), 1);
      this.fight = { f: newFight(), a, b, meeting: true, t: 0, announced: false };
    }
    this.note(kind, "comecou");
    return true;
  }

  /**
   * Policial a pé, numa calçada a 18–32 m da vítima, do lado mais longe do
   * jogador e do outro lado do ladrão (vindo do mesmo lado, prendia antes de
   * haver perseguição).
   */
  private spawnCop(at: Vector3, player: Vector3, thief: Vector3): Person | null {
    const best = this.sidewalkPoint(at, STREET.copMin, STREET.copMax, player, thief);
    if (!best) return null;
    const cop = this.people.spawn("policial", new Vector3(best.x, best.y, best.z), Math.atan2(at.x - best.x, at.z - best.z));
    cop.from = best.from;
    cop.to = best.to;
    return cop;
  }

  /**
   * Ponto de calçada a `min`–`max` m de `at`, do lado mais longe do jogador
   * (de onde alguém chega sem aparecer na frente dele) e, com `avoid`, longe
   * também deste ponto.
   */
  private sidewalkPoint(at: Vector3, min: number, max: number, player: Vector3, avoid?: Vector3): { x: number; y: number; z: number; from: number; to: number } | null {
    const g = this.people.ctx.graph;
    let best: { x: number; z: number; y: number; from: number; to: number } | null = null;
    let bestScore = -Infinity;
    // pontos ao longo das calçadas (os nós ficam só nas esquinas, longe uns dos outros)
    for (const e of g.walkEdges) {
      if (e.crossing) continue;
      const a = g.walkNodes[e.a]!;
      const b = g.walkNodes[e.b]!;
      if (Math.min(Math.hypot(a.x - at.x, a.z - at.z), Math.hypot(b.x - at.x, b.z - at.z)) > max + 80) continue;
      for (let k = 0; k <= 8; k++) {
        const t = k / 8;
        const x = a.x + (b.x - a.x) * t;
        const z = a.z + (b.z - a.z) * t;
        const d = Math.hypot(x - at.x, z - at.z);
        if (d < min || d > max) continue;
        // longe do jogador: não aparece do nada na frente dele
        const score = Math.hypot(x - player.x, z - player.z) + (avoid ? 1.5 * Math.hypot(x - avoid.x, z - avoid.z) : 0) + this.rng.next() * 6;
        if (score > bestScore) {
          bestScore = score;
          const ya = a.y ?? 0.15;
          best = { x, z, y: ya + ((b.y ?? 0.15) - ya) * t, from: e.a, to: e.b };
        }
      }
    }
    return best;
  }

  /** A pessoa ainda está em cena (quem fica longe do jogador some). */
  private here(p: Person): boolean {
    return this.people.people.includes(p);
  }

  private updateRobbery(dt: number, run: RobberyRun): void {
    const { r, thief, victim, cop } = run;
    const player = this.host.playerPos();
    // com alerta, o policial cuida do jogador (larga o que estava fazendo)
    if (cop?.alive && this.host.wanted() > 0) {
      cop.clearGoal();
      cop.pursue = null;
    }
    // alguém sumiu de cena (ficou longe do jogador): acaba sem aviso
    if (!this.here(thief) || !this.here(victim)) {
      if (!robberyOver(r)) this.note("assalto", "sumiu");
      this.endRobbery();
      return;
    }
    if (robberyOver(r)) {
      run.after += dt;
      // preso: fica agachado um tempo e depois vai embora com o policial
      if (r.phase === "preso" && run.after > 14 && run.after - dt <= 14 && cop?.alive && thief.alive && this.host.wanted() === 0) {
        const ax = thief.feet.x - player.x;
        const az = thief.feet.z - player.z;
        const l = Math.hypot(ax, az) || 1;
        const tx = thief.feet.x + (ax / l) * 60;
        const tz = thief.feet.z + (az / l) * 60;
        const yaw = Math.atan2(ax, az);
        thief.walkTo(tx, tz, yaw, 1.3);
        cop.walkTo(tx - Math.cos(yaw) * 0.9, tz + Math.sin(yaw) * 0.9, yaw, 1.3);
      }
      if (run.after > run.linger) this.endRobbery();
      return;
    }
    // assustado (tiro perto) antes de roubar: desiste
    const hit = this.thiefHit || (r.phase !== "fugindo" && thief.state === "fugir");
    this.thiefHit = false;
    const before = r.phase;
    const ev = robberyStep(r, {
      dt,
      thiefToVictim: Math.hypot(thief.feet.x - victim.feet.x, thief.feet.z - victim.feet.z),
      thiefToPlayer: Math.hypot(thief.feet.x - player.x, thief.feet.z - player.z),
      copToThief: cop && cop.alive && cop.pursue === thief ? Math.hypot(cop.feet.x - thief.feet.x, cop.feet.z - thief.feet.z) : null,
      thiefHit: hit,
      thiefAlive: thief.alive,
      victimAlive: victim.alive,
    });
    // chegou na vítima: para de correr e puxa a bolsa
    if (before === "chegando" && r.phase === "roubando") {
      thief.clearGoal();
      thief.walkTo(thief.feet.x, thief.feet.z, Math.atan2(victim.feet.x - thief.feet.x, victim.feet.z - thief.feet.z), 1);
      thief.anim.playUpper("Punch_Jab", false, 1.1, () => thief.anim.playUpper(null), true);
      victim.shove(thief.feet);
    }
    // a vítima segue andando até o ladrão chegar: a corrida mira onde ela está
    if (r.phase === "chegando" && thief.alive && thief.state !== "atingido") {
      thief.walkTo(victim.feet.x, victim.feet.z, Math.atan2(victim.feet.x - thief.feet.x, victim.feet.z - thief.feet.z), 4.2);
    }
    if (ev) this.onRobbery(ev, run);
  }

  private onRobbery(ev: RobberyEvent, run: RobberyRun): void {
    const { r, thief, victim, cop } = run;
    const player = this.host.playerPos();
    // a bolsa voa uns 2,5 m para longe de quem bateu (no pé do jogador, ele pegava sem nem ver o aviso)
    const away = Math.hypot(thief.feet.x - player.x, thief.feet.z - player.z) || 1;
    const toss =
      ev === "largou"
        ? new Vector3(thief.feet.x + ((thief.feet.x - player.x) / away) * 2.5, thief.feet.y, thief.feet.z + ((thief.feet.z - player.z) / away) * 2.5)
        : thief.feet.clone();
    this.note("assalto", ev, toss);
    switch (ev) {
      case "roubou":
        // o policial viu: larga a patrulha e corre atrás; o ladrão foge dele
        if (cop?.alive && this.host.wanted() === 0) {
          thief.runFrom(cop.feet, STREET.fleeMax + 10);
          cop.clearGoal();
          cop.pursue = thief;
        } else thief.runFrom(victim.feet, STREET.fleeMax + 10);
        if (run.announced) this.host.toast(announce("assalto"));
        break;
      case "largou":
        // apanhou: larga a bolsa e foge do jogador, sem ela
        this.host.dropMoney(toss, r.loot);
        thief.runFrom(player, 30);
        if (cop) cop.pursue = null;
        break;
      case "morto":
        if (dropsLoot(r, ev)) this.host.dropMoney(thief.feet.clone(), r.loot);
        if (cop) cop.pursue = null;
        break;
      case "pego":
        thief.surrender(40);
        run.linger = 40;
        if (cop) {
          cop.pursue = null;
          cop.walkTo(cop.feet.x, cop.feet.z, Math.atan2(thief.feet.x - cop.feet.x, thief.feet.z - cop.feet.z), 1);
        }
        break;
      case "escapou":
        if (cop) cop.pursue = null;
        break;
      case "desistiu":
        thief.clearGoal();
        if (thief.alive && thief.state !== "fugir" && thief.state !== "atingido") thief.runFrom(player, 12);
        break;
    }
    const text = ev === "morto" && !dropsLoot(r, ev) ? null : robberyText(ev, r.loot);
    // só avisa quem viu começar; "largou" é sempre obra do jogador
    if (text && (run.announced || ev === "largou")) this.host.toast(text);
  }

  /** Solta os participantes (voltam a ser gente comum); o policial e o ladrão preso, longe da vista, saem de cena. */
  private endRobbery(): void {
    const run = this.rob;
    if (!run) return;
    this.rob = null;
    const player = this.host.playerPos();
    const far = (p: Person) => Math.hypot(p.feet.x - player.x, p.feet.z - player.z) > 35;
    for (const p of [run.thief, run.victim]) {
      p.street = null;
      if (this.here(p)) p.clearGoal();
    }
    if (run.r.phase === "preso" && run.thief.alive && this.here(run.thief) && far(run.thief)) this.people.despawn(run.thief);
    const cop = run.cop;
    if (cop && this.here(cop)) {
      cop.pursue = null;
      cop.clearGoal();
      if (cop.alive && far(cop) && this.host.wanted() === 0) this.people.despawn(cop);
    }
  }

  private updateFight(dt: number, run: FightRun): void {
    const { a, b } = run;
    const player = this.host.playerPos();
    run.t += dt;
    if (!this.here(a) || !this.here(b)) {
      this.note("briga", "sumiu");
      this.endFight(run);
      return;
    }
    if (run.meeting) {
      // assustou (tiro, o jogador bateu) antes de começar: desfeita
      if (!a.alive || !b.alive || a.state === "fugir" || b.state === "fugir" || a.state === "atingido" || b.state === "atingido") {
        this.note("briga", "desfeita");
        this.endFight(run);
        return;
      }
      // o segundo vai até o primeiro; perto, os dois param e se encaram
      // (o alvo fica a 1,5 m e quem anda para a até 0,3 m antes: chega a 1,8 m)
      const d = Math.hypot(a.feet.x - b.feet.x, a.feet.z - b.feet.z);
      if (d > 2.0 && run.t < 20) {
        const k = 1.5 / (d || 1);
        b.walkTo(a.feet.x + (b.feet.x - a.feet.x) * k, a.feet.z + (b.feet.z - a.feet.z) * k, Math.atan2(a.feet.x - b.feet.x, a.feet.z - b.feet.z), 2.4);
        return;
      }
      run.meeting = false;
      a.walkTo(a.feet.x, a.feet.z, Math.atan2(b.feet.x - a.feet.x, b.feet.z - a.feet.z), 1);
      b.walkTo(b.feet.x, b.feet.z, Math.atan2(a.feet.x - b.feet.x, a.feet.z - b.feet.z), 1);
      a.setTalking(true);
      b.setTalking(true);
      run.announced = Math.hypot(a.feet.x - player.x, a.feet.z - player.z) < STREET.far;
    }
    const ev = fightStep(run.f, {
      dt,
      aHealth: a.health,
      bHealth: b.health,
      aAlive: a.alive,
      bAlive: b.alive,
      // saiu da briga: fugiu (de tiro), foi brigar com o jogador ou não está mais encarando
      aOut: run.f.phase === "brigando" ? a.foe !== b : a.state === "fugir",
      bOut: run.f.phase === "brigando" ? b.foe !== a : b.state === "fugir",
      playerDist: Math.hypot(a.feet.x - player.x, a.feet.z - player.z),
    });
    if (ev === "comecou") {
      a.setTalking(false);
      b.setTalking(false);
      a.fightWith(b);
      b.fightWith(a);
      if (run.announced) this.host.toast(announce("briga"));
      this.note("briga", "comecou-soco");
    } else if (ev === "acabou") {
      this.note("briga", run.f.winner ? `acabou-${run.f.winner}` : "acabou");
      // quem perdeu sai correndo do outro na hora (no meio do tranco do último soco, só fugia depois, e às vezes nem fugia)
      const w = run.f.winner;
      if (w) {
        const loser = w === "a" ? b : a;
        const winner = w === "a" ? a : b;
        if (loser.alive && loser.state !== "fugir") loser.runFrom(winner.feet, 25);
      }
      this.endFight(run);
    }
  }

  private endFight(run: FightRun): void {
    for (const p of [run.a, run.b]) {
      p.street = null;
      if (!this.here(p)) continue;
      p.setTalking(false);
      p.clearGoal();
    }
    this.fight = null;
  }

  // ---- abordagem ao jogador (v0.36.0) ----

  /**
   * Um assaltante vem até o jogador: um pedestre que já está a 12–34 m ou,
   * sem ninguém, alguém que chega de uma calçada a 12–24 m, do lado mais
   * longe da vista. Precisa de dinheiro na carteira e do jogador a pé.
   */
  private startHoldup(): boolean {
    const money = this.host.money();
    if (!this.host.onFoot() || money < HOLDUP.minMoney) return false;
    const player = this.host.playerPos();
    const near = this.candidates().filter((p) => {
      const d = Math.hypot(p.feet.x - player.x, p.feet.z - player.z);
      return d >= HOLDUP.spawnMin && d <= HOLDUP.spawnMax + 10 && canMug(p.char.look.style);
    });
    // o assaltante precisa das animações de arma (pedestre comum não tem):
    // um pedestre perto dá lugar a um igual a ele, armado, no mesmo ponto
    let mugger: Person;
    if (near.length) {
      const old = near[Math.floor(this.rng.next() * near.length)]!;
      mugger = this.people.spawn("pedestre", old.feet.clone(), old.yaw, undefined, old.char.look, true);
      mugger.from = old.from;
      mugger.to = old.to;
      this.people.despawn(old);
    } else {
      const spot = this.sidewalkPoint(player, HOLDUP.spawnMin, HOLDUP.spawnMax, player);
      if (!spot) return false;
      // ninguém com jeito de assaltante por perto: chega um, de moda de rua
      mugger = this.people.spawn("pedestre", new Vector3(spot.x, spot.y, spot.z), Math.atan2(player.x - spot.x, player.z - spot.z), undefined, styledLook(this.rng, "rua"), true);
      mugger.from = spot.from;
      mugger.to = spot.to;
    }
    mugger.clearGoal();
    mugger.street = "assaltante";
    mugger.holdup = { mode: "chegar", damage: HOLDUP.damage };
    this.hold = { h: newHoldup(demandAmount(this.rng.next, money)), mugger };
    this.lastHoldup = this.clock;
    this.muggerHit = false;
    this.paid = false;
    this.note("abordagem", "comecou");
    return true;
  }

  private updateHoldup(dt: number, run: HoldupRun): void {
    const { h, mugger } = run;
    if (!this.here(mugger)) {
      if (!holdupOver(h)) this.note("abordagem", "sumiu");
      this.endHoldup();
      return;
    }
    if (holdupOver(h)) {
      // h.t conta desde o fim (a folga da legítima defesa usa)
      h.t += dt;
      if (h.t > 8) this.endHoldup();
      return;
    }
    const player = this.host.playerPos();
    const ev = holdupStep(h, {
      dt,
      dist: Math.hypot(mugger.feet.x - player.x, mugger.feet.z - player.z),
      paid: this.paid,
      hit: this.muggerHit,
      health: mugger.health,
      alive: mugger.alive,
      playerDown: this.host.playerDown(),
    });
    this.paid = false;
    this.muggerHit = false;
    // o corpo segue a fase
    if (mugger.holdup) {
      if (h.phase === "chegando") mugger.holdup.mode = "chegar";
      else if (h.phase === "ameacando") mugger.holdup.mode = "ameacar";
      else if (h.phase === "atirando") mugger.holdup.mode = "atirar";
    }
    if (ev) this.onHoldup(ev, run);
  }

  private onHoldup(ev: HoldupEvent, run: HoldupRun): void {
    const { h, mugger } = run;
    const player = this.host.playerPos();
    // o dinheiro voa uns 2,5 m para longe de quem bateu (como a bolsa do ladrão)
    const away = Math.hypot(mugger.feet.x - player.x, mugger.feet.z - player.z) || 1;
    const toss =
      ev === "largou"
        ? new Vector3(mugger.feet.x + ((mugger.feet.x - player.x) / away) * 2.5, mugger.feet.y, mugger.feet.z + ((mugger.feet.z - player.z) / away) * 2.5)
        : mugger.feet.clone();
    switch (ev) {
      case "levou": {
        // pega o que pediu (ou o que sobrou na carteira) e foge
        const took = Math.min(h.demand, Math.floor(this.host.money()));
        h.demand = took;
        this.host.takeMoney(took);
        mugger.endHoldup();
        mugger.runFrom(player, HOLDUP.fleeMax + 10);
        break;
      }
      case "largou":
        this.host.dropMoney(toss, h.demand);
        mugger.runFrom(player, 30);
        break;
      case "morto":
        if (holdupDrops(h, ev)) this.host.dropMoney(mugger.feet.clone(), h.demand);
        break;
      case "desistiu":
        mugger.endHoldup();
        if (mugger.alive) mugger.runFrom(player, 15);
        break;
      default:
        break;
    }
    this.note("abordagem", ev, toss);
    const text = holdupText(ev, h);
    if (ev === "abordou") this.host.toast(announce("abordagem"));
    if (text) this.host.toast(text);
  }

  private endHoldup(): void {
    const run = this.hold;
    if (!run) return;
    this.hold = null;
    const m = run.mugger;
    m.street = null;
    if (m.holdup) m.endHoldup();
    if (this.here(m)) m.clearGoal();
  }

  // ---- roubo de carro (v0.37.0) ----

  /** A porta do motorista do carro (do lado de onde o motorista do trânsito desce). */
  private door(v: Vehicle): { x: number; z: number } {
    const k = v.spec.width / 2 + 0.7;
    return { x: v.position.x + Math.cos(v.yaw) * k, z: v.position.z - Math.sin(v.yaw) * k };
  }

  /**
   * Um ladrão armado rende o motorista de um carro do trânsito a 18–60 m do
   * jogador: o carro para e o ladrão chega de uma calçada a 7–14 m dele, com
   * roupa de rua.
   */
  private startCarjack(): boolean {
    const car = this.host.cars.pick(CARJACK.carMin, CARJACK.carMax);
    if (!car) return false;
    const player = this.host.playerPos();
    const spot = this.sidewalkPoint(car.position, CARJACK.thiefMin, CARJACK.thiefMax, player);
    if (!spot) return false;
    this.host.cars.stop(car);
    const look = styledLook(this.rng, "rua");
    const at = new Vector3(spot.x, spot.y, spot.z);
    const thief = this.people.spawn("pedestre", at, Math.atan2(car.position.x - spot.x, car.position.z - spot.z), undefined, look, true);
    thief.from = spot.from;
    thief.to = spot.to;
    thief.clearGoal();
    thief.street = "assaltante";
    thief.holdup = { mode: "chegar", damage: 0, goto: this.door(car), aim: { x: car.position.x, z: car.position.z } };
    const near = Math.hypot(car.position.x - player.x, car.position.z - player.z) < STREET.far + 10;
    this.jack = { c: newCarjack(carjackReward(this.rng.next)), car, name: car.spec.name, thief, thiefLook: look, owner: null, lost: false, announced: near };
    this.jackHit = false;
    this.note("carro", "comecou", car.position);
    return true;
  }

  private updateCarjack(dt: number, run: CarjackRun): void {
    const { c, car } = run;
    const player = this.host.playerPos();
    // o ladrão a pé sumiu de cena (ficou longe do jogador)
    if (run.thief && !this.here(run.thief) && !carjackOver(c)) {
      this.note("carro", "sumiu");
      if (!c.ownerOut) this.host.cars.resume(car);
      this.endCarjack();
      return;
    }
    if (run.owner && !this.here(run.owner)) run.owner = null;
    const state = this.host.cars.state(car);
    // parou de andar sozinho: batida, fogo, alguém tirou quem dirigia (ou o jogador tomou o carro parado)
    if (state === "parou" && !run.lost && !c.loose) run.lost = true;
    const thief = run.thief;
    if (thief?.holdup) {
      const d = this.door(car);
      thief.holdup.goto = d;
      thief.holdup.aim = { x: car.position.x, z: car.position.z };
      thief.holdup.mode = c.phase === "chegando" ? "chegar" : "ameacar";
    }
    const owner = run.owner;
    const ev = carjackStep(c, {
      dt,
      thiefToDoor: thief ? Math.hypot(thief.feet.x - this.door(car).x, thief.feet.z - this.door(car).z) : 99,
      thiefAlive: c.phase === "fugindo" ? true : !!thief && thief.alive,
      // apanhou, ou alguém tomou o carro antes de ele entrar
      thiefHit: this.jackHit || (run.lost && (c.phase === "chegando" || c.phase === "rendendo" || c.phase === "entrando")),
      carLost: run.lost,
      carBroken: car.state !== "inteiro" && car.state !== "amassado",
      carArrived: state === "chegou",
      carToPlayer: Math.hypot(car.position.x - player.x, car.position.z - player.z),
      ownerAlive: c.ownerOut ? !!owner && owner.alive : true,
      ownerToPlayer: owner ? Math.hypot(owner.feet.x - player.x, owner.feet.z - player.z) : 0,
      carToOwner: owner ? Math.hypot(car.position.x - owner.feet.x, car.position.z - owner.feet.z) : 99,
      carSpeed: Math.abs(car.speed),
      playerDriving: this.host.cars.playerIn(car),
    });
    this.jackHit = false;
    if (ev) this.onCarjack(ev, run);
    if (this.jack === run && carjackDone(c)) this.endCarjack();
  }

  private onCarjack(ev: CarjackEvent, run: CarjackRun): void {
    const { c, car } = run;
    const player = this.host.playerPos();
    const d = this.door(car);
    switch (ev) {
      case "rendeu":
        run.announced ||= Math.hypot(car.position.x - player.x, car.position.z - player.z) < STREET.far + 10;
        break;
      case "desceu": {
        // o motorista desce com as mãos para cima e se afasta uns metros do carro
        const at = new Vector3(d.x, car.position.y, d.z);
        const owner = this.people.spawn("pedestre", at, car.yaw + Math.PI / 2);
        owner.street = "dono";
        const ax = d.x - car.position.x;
        const az = d.z - car.position.z;
        const l = Math.hypot(ax, az) || 1;
        owner.walkTo(d.x + (ax / l) * 3.5, d.z + (az / l) * 3.5, Math.atan2(-ax, -az), 2.2);
        run.owner = owner;
        break;
      }
      case "levou":
        // o ladrão entra e sai dirigindo
        if (run.thief) {
          this.people.despawn(run.thief);
          run.thief = null;
        }
        if (!this.host.cars.flee(car, CARJACK.goalMin, CARJACK.goalMax, CARJACK.fleeSpeed)) this.host.cars.resume(car);
        break;
      case "largou": {
        // perdeu o carro (ou estragou): larga o volante e foge a pé
        if (!this.host.cars.playerIn(car)) this.host.cars.park(car);
        const at = new Vector3(d.x, car.position.y + 0.1, d.z);
        const t = this.people.spawn("pedestre", at, car.yaw, undefined, run.thiefLook, false);
        t.street = "ladrao";
        t.runFrom(player, 40);
        run.thief = t;
        break;
      }
      case "desistiu":
        if (run.thief) {
          run.thief.endHoldup();
          if (run.thief.alive) run.thief.runFrom(player, 15);
        }
        // o motorista ainda estava dentro: segue viagem; já fora, o carro fica
        // ali, estacionado, sem ninguém (o dono do lado pega de volta)
        if (!c.ownerOut && !run.lost) this.host.cars.resume(car);
        else if (c.ownerOut && !this.host.cars.playerIn(car)) this.host.cars.park(car);
        break;
      case "morto":
        if (!c.ownerOut && !run.lost) this.host.cars.resume(car);
        else if (c.ownerOut && !this.host.cars.playerIn(car)) this.host.cars.park(car);
        break;
      case "escapou":
        this.host.cars.resume(car);
        break;
      case "dono-foi":
        // ninguém vem buscar: o carro fica estacionado onde está (nunca parado na faixa como carro do trânsito)
        if (!this.host.cars.playerIn(car)) this.host.cars.park(car);
        break;
      case "devolveu":
      case "pegou":
        // o dono entra e vai embora no carro (quem estava dirigindo desce antes);
        // paga só a quem trouxe o carro de volta
        if (this.host.cars.playerIn(car)) this.host.cars.playerOut();
        if (ev === "devolveu") this.host.giveMoney(c.reward);
        if (run.owner && this.here(run.owner)) this.people.despawn(run.owner);
        run.owner = null;
        this.host.cars.resume(car);
        break;
      default:
        break;
    }
    this.note("carro", ev, ev === "devolveu" || ev === "pegou" || ev === "escapou" ? car.position : undefined);
    const text = carjackText(ev, c, run.name);
    // o começo só avisa quem está perto; depois, o que o jogador fez sempre aparece
    if (text && (run.announced || ev === "largou" || ev === "devolveu")) this.host.toast(text);
  }

  private endCarjack(): void {
    const run = this.jack;
    if (!run) return;
    this.jack = null;
    for (const p of [run.thief, run.owner]) {
      if (!p) continue;
      if (p.holdup) p.endHoldup();
      p.street = null;
      if (this.here(p)) p.clearGoal();
    }
  }

  /** É o carro roubado, com o ladrão ao volante (o botão de usar vira "Tirar o ladrão"). */
  stolen(v: Vehicle): boolean {
    return !!this.jack && this.jack.car === v && this.jack.c.phase === "fugindo";
  }

  /** O carro está sendo rendido agora (o ladrão na porta): ninguém mais tira o motorista dele. */
  jacking(v: Vehicle): boolean {
    const j = this.jack;
    return !!j && j.car === v && (j.c.phase === "chegando" || j.c.phase === "rendendo" || j.c.phase === "entrando");
  }

  /** O jogador puxa o ladrão para fora do carro roubado (não é crime): ele foge a pé. */
  pullThief(v: Vehicle): boolean {
    if (!this.stolen(v)) return false;
    this.jack!.lost = true;
    return true;
  }

  private jackDebug(): ReturnType<StreetEvents["debug"]>["carjack"] {
    const j = this.jack;
    if (!j) return null;
    return {
      phase: j.c.phase,
      car: j.name,
      carId: j.car.id,
      carState: this.host.cars.state(j.car),
      thief: j.thief?.id ?? null,
      owner: j.owner?.id ?? null,
      loose: j.c.loose,
      returned: j.c.returned,
      ownerGone: j.c.ownerGone,
      reward: j.c.reward,
      carToOwner: j.owner ? Math.hypot(j.car.position.x - j.owner.feet.x, j.car.position.z - j.owner.feet.z) : null,
      mode: j.thief?.holdup?.mode ?? null,
      gun: !!j.thief?.gun?.isVisible,
    };
  }

  /** O que aparece no botão de usar: entregar o dinheiro (só com a arma apontada). */
  holdupPrompt(): { at: Vector3; text: string } | null {
    const run = this.hold;
    if (!run || run.h.phase !== "ameacando" || !run.mugger.alive) return null;
    const amount = Math.min(run.h.demand, Math.floor(this.host.money()));
    return { at: run.mugger.feet, text: `Entregar R$ ${amount} ao assaltante` };
  }

  /** O jogador entrega o dinheiro (vale no próximo quadro). */
  pay(): boolean {
    if (!this.holdupPrompt()) return false;
    this.paid = true;
    return true;
  }

  /** Arma apontada para o jogador: atirar e ferir agora é legítima defesa. */
  selfDefense(): boolean {
    return selfDefense(this.hold?.h ?? null) || carjackDefense(this.jack?.c ?? null);
  }

  /**
   * Ferir (ou matar) esta pessoa agora é crime? O ladrão em fuga e o
   * assaltante seguem as regras deles; os outros, sempre.
   */
  hurtIsCrime(id: string, dead: boolean): boolean {
    if (this.hold && this.hold.mugger.id === id) return holdupHurtIsCrime(this.hold.h, dead);
    if (this.jack?.thief && this.jack.thief.id === id) return carjackHurtIsCrime(this.jack.c, dead);
    return dead || this.hitIsCrime(id);
  }

  /** Acaba o que estiver acontecendo (testes). */
  clear(): void {
    if (this.rob) this.endRobbery();
    if (this.fight) this.endFight(this.fight);
    if (this.hold) this.endHoldup();
    if (this.jack) {
      // no meio do roubo, o carro ainda está com o ladrão (ou parado para ele): volta a ser um carro qualquer
      const j = this.jack;
      if (!carjackOver(j.c) && !this.host.cars.playerIn(j.car)) this.host.cars.resume(j.car);
      this.endCarjack();
    }
  }

  /**
   * Bater nesta pessoa agora é crime? No ladrão que acabou de roubar, não.
   * (Para a pessoa `id`; quem não está num crime de rua, sempre é.)
   */
  hitIsCrime(id: string): boolean {
    const run = this.rob;
    if (!run || run.thief.id !== id) return true;
    return hitIsCrime("ladrao", run.r);
  }

  /**
   * O soco do jogador em (x, z) foi no ladrão em fuga ou no assaltante
   * (com a arma apontada ou fugindo com o dinheiro): não é agressão.
   */
  meleeOnThief(x: number, z: number): boolean {
    const hold = this.hold;
    if (hold && !holdupHurtIsCrime(hold.h, false) && Math.hypot(hold.mugger.feet.x - x, hold.mugger.feet.z - z) < 2.5) return true;
    const jt = this.jack?.thief;
    if (jt && !carjackHurtIsCrime(this.jack!.c, false) && Math.hypot(jt.feet.x - x, jt.feet.z - z) < 2.5) return true;
    const run = this.rob;
    if (!run || hitIsCrime("ladrao", run.r)) return false;
    return Math.hypot(run.thief.feet.x - x, run.thief.feet.z - z) < 2.5;
  }

  /** Para o minimapa: o ladrão fugindo e a briga. */
  markers(): Array<{ x: number; z: number }> {
    const out: Array<{ x: number; z: number }> = [];
    if (this.rob && this.rob.r.phase === "fugindo" && this.rob.thief.alive) out.push({ x: this.rob.thief.feet.x, z: this.rob.thief.feet.z });
    if (this.fight && !this.fight.meeting) out.push({ x: (this.fight.a.feet.x + this.fight.b.feet.x) / 2, z: (this.fight.a.feet.z + this.fight.b.feet.z) / 2 });
    // o assaltante fugindo com o seu dinheiro
    if (this.hold && this.hold.h.phase === "levou" && this.hold.mugger.alive) out.push({ x: this.hold.mugger.feet.x, z: this.hold.mugger.feet.z });
    // o carro roubado fugindo e, depois, o dono esperando o carro de volta
    const j = this.jack;
    if (j && j.c.phase === "fugindo") out.push({ x: j.car.position.x, z: j.car.position.z });
    if (j && j.c.loose && !j.c.returned && !j.c.ownerGone && j.owner) out.push({ x: j.owner.feet.x, z: j.owner.feet.z });
    return out;
  }

  private holdDebug(): ReturnType<StreetEvents["debug"]>["holdup"] {
    const run = this.hold;
    if (!run) return null;
    const m = run.mugger;
    const p = this.host.playerPos();
    return {
      phase: run.h.phase,
      demand: run.h.demand,
      mugger: m.id,
      mode: m.holdup?.mode ?? null,
      dist: Math.hypot(m.feet.x - p.x, m.feet.z - p.z),
      shots: m.shotsFired,
      health: m.health,
      gun: !!m.gun?.isVisible,
    };
  }

  /** Estado para os testes. */
  debug(): {
    auto: boolean;
    timer: number;
    robbery: null | { phase: string; loot: number; thief: string; victim: string; cop: string | null; copPursuing: boolean };
    fight: null | { phase: string; a: string; b: string; meeting: boolean; winner: string | null };
    holdup: null | { phase: string; demand: number; mugger: string; mode: string | null; dist: number; shots: number; health: number; gun: boolean };
    carjack: null | {
      phase: string;
      car: string;
      carId: string;
      carState: string;
      thief: string | null;
      owner: string | null;
      loose: boolean;
      returned: boolean;
      ownerGone: boolean;
      reward: number;
      carToOwner: number | null;
      mode: string | null;
      gun: boolean;
    };
    log: StreetLog[];
    markers: Array<{ x: number; z: number }>;
  } {
    const r = this.rob;
    const f = this.fight;
    return {
      auto: this.auto,
      timer: this.timer,
      robbery: r ? { phase: r.r.phase, loot: r.r.loot, thief: r.thief.id, victim: r.victim.id, cop: r.cop?.id ?? null, copPursuing: !!r.cop && r.cop.pursue === r.thief } : null,
      fight: f ? { phase: f.f.phase, a: f.a.id, b: f.b.id, meeting: f.meeting, winner: f.f.winner } : null,
      holdup: this.holdDebug(),
      carjack: this.jackDebug(),
      log: [...this.log],
      markers: this.markers(),
    };
  }
}
