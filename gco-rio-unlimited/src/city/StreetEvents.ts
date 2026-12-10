import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { EventBus } from "../core/EventBus";
import type { GameEvents } from "../core/events";
import { createRng } from "../core/math";
import { styledLook } from "../characters/styles";
import type { Person, PeopleSystem } from "../npc/People";
import {
  HOLDUP,
  STREET,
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
} from "./streetRules";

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
    });
  }

  /** Tem algo acontecendo agora. */
  get active(): boolean {
    return !!this.rob || !!this.fight || !!this.hold;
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
    if (!ok || !this.start(pickKind(this.rng.next, hour, holdupOk))) {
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
    return selfDefense(this.hold?.h ?? null);
  }

  /**
   * Ferir (ou matar) esta pessoa agora é crime? O ladrão em fuga e o
   * assaltante seguem as regras deles; os outros, sempre.
   */
  hurtIsCrime(id: string, dead: boolean): boolean {
    if (this.hold && this.hold.mugger.id === id) return holdupHurtIsCrime(this.hold.h, dead);
    return dead || this.hitIsCrime(id);
  }

  /** Acaba o que estiver acontecendo (testes). */
  clear(): void {
    if (this.rob) this.endRobbery();
    if (this.fight) this.endFight(this.fight);
    if (this.hold) this.endHoldup();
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
      log: [...this.log],
      markers: this.markers(),
    };
  }
}
