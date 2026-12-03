import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import type { PhysicsEngine } from "@babylonjs/core/Physics/v2/physicsEngine";
import { PhysicsRaycastResult } from "@babylonjs/core/Physics/physicsRaycastResult";
import type { EventBus } from "../core/EventBus";
import type { GameEvents } from "../core/events";
import { createRng, dampAngle } from "../core/math";
import { MASK } from "../physics/Physics";
import type { RoadGraph } from "../world/roads";
import type { OrlaLayout } from "../world/orla/layout";
import type { Character, CharacterLibrary } from "../characters/CharacterLibrary";
import { LayeredAnimator, upperGroupsFor } from "../characters/layers";
import { type LookContext, randomLook } from "../characters/looks";
import { WEAPONS } from "../combat/ballistics";
import type { CombatSystem, Target } from "../combat/CombatSystem";
import type { BloodFx } from "../combat/blood";
import type { InstancedMesh } from "@babylonjs/core/Meshes/instancedMesh";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import { buildPistol, dropPistol, placePistol } from "../player/PlayerCombat";

export type PersonRole = "pedestre" | "banhista" | "policial";
type State = "andar" | "esperar" | "parado" | "fugir" | "atingido" | "morto" | "policia" | "brigar";

export interface MovingCar {
  pos: Vector3;
  yaw: number;
  speed: number;
  halfLength: number;
  halfWidth: number;
  byPlayer: boolean;
}

/** O que o sistema de pessoas precisa saber do resto do jogo. */
export interface PeopleContext {
  graph: RoadGraph;
  layout: OrlaLayout;
  physics: PhysicsEngine;
  combat: CombatSystem;
  /** Sangue: rastro de quem anda ferido e poça debaixo de quem morreu. */
  blood: BloodFx;
  bus: EventBus<GameEvents>;
  lib: CharacterLibrary;
  addShadow(m: AbstractMesh): void;
  playerFeet(): Vector3;
  playerDriving(): boolean;
  /** Jogador está armado (pistola na mão). */
  playerArmed(): boolean;
  movingCars(): MovingCar[];
  wantedLevel(): number;
  /** Jogador vivo (quem briga com ele para quando ele cai). */
  playerAlive(): boolean;
  /** Dinheiro que cai de quem morreu pela mão do jogador. */
  dropMoney(at: Vector3, amount: number): void;
  /** Um policial encostou no jogador desarmado: progresso da prisão (0 a 1). */
  arrestProgress(amount: number): void;
}

const CLIPS_COMMON = ["Idle_Loop", "Idle_Talking_Loop", "Walk_Loop", "Walk_Formal_Loop", "Jog_Fwd_Loop", "Sprint_Loop", "Hit_Chest", "Hit_Head", "Death01", "Crouch_Idle_Loop", "Dance_Loop"];
/** Golpes de quem revida (só a parte de cima do corpo: dá para socar andando). */
const UPPER_CIVIL = ["Punch_Jab", "Punch_Cross"];
const CLIPS_BASE = [...CLIPS_COMMON, ...UPPER_CIVIL];
const CLIPS_POLICE = [...CLIPS_COMMON, "Pistol_Idle_Loop", "Pistol_Aim_Neutral", "Pistol_Shoot"];
const UPPER_POLICE = ["Pistol_Aim_Neutral", "Pistol_Shoot"];
const UPPER_ALL = [...UPPER_POLICE, ...UPPER_CIVIL];
/** Dano do soco de quem revida (o do jogador é 14). */
const NPC_PUNCH = { ...WEAPONS.punhos, damage: 7, range: 1.25 };

const HEIGHT = 1.78;
const RADIUS = 0.3;

/** Uma pessoa da cidade (pedestre, banhista ou policial). */
export class Person implements Target {
  readonly kind: "pessoa" | "policial";
  readonly feet = new Vector3();
  readonly height: number;
  readonly radius = RADIUS;
  health: number;
  alive = true;
  state: State = "andar";
  yaw = 0;
  /** Nós do grafo de calçadas: de onde veio e para onde vai. */
  from = -1;
  to = -1;
  private offset = 0;
  private timer = 0;
  private waitLeft = 0;
  private groundY = 0.15;
  private groundTimer = 0;
  private fleeFrom: Vector3 | null = null;
  private shotCooldown = 1;
  readonly walkSpeed: number;
  readonly anim: LayeredAnimator;
  /** Morto há quanto tempo (para sumir com o corpo). */
  deadFor = 0;
  /** Pistola na mão (só policiais). */
  gun: InstancedMesh | null = null;
  /** Policial: andando atrás do jogador (com folga, para não ficar alternando parado/andando). */
  private chasing = false;
  private sprinting = false;
  /** Quanto tempo ainda sangra (s) e quando cai o próximo pingo. */
  private bleeding = 0;
  private dripTimer = 0;
  /** Briga: tempo até desistir, espera até o próximo soco e o golpe em andamento. */
  private fightLeft = 0;
  private punchWait = 0;
  private punchHit = -1;
  private punchSide = 0;
  /** Temperamento: chance de revidar um soco em vez de fugir. */
  readonly temper: number;

  constructor(
    readonly id: string,
    readonly role: PersonRole,
    readonly char: Character,
    rnd: () => number,
  ) {
    this.kind = role === "policial" ? "policial" : "pessoa";
    this.height = HEIGHT * char.look.height;
    this.health = role === "policial" ? 120 : 100;
    this.walkSpeed = 1.15 + rnd() * 0.4;
    this.offset = (rnd() - 0.5) * 1.2;
    this.temper = rnd();
    const upper = upperGroupsFor(char, role === "policial" ? UPPER_POLICE : UPPER_CIVIL);
    const base = new Map([...char.animatorGroups].filter(([n]) => !UPPER_ALL.includes(n)));
    this.anim = new LayeredAnimator(base, upper);
  }

  damage(amount: number, from: Vector3, info: { head: boolean; byPlayer: boolean; weapon: string }): void {
    if (!this.alive) return;
    this.health -= amount;
    const people = PeopleSystem.current;
    // ferido sangra por um tempo (mais tempo quanto pior o ferimento)
    if (info.weapon !== "carro" || amount > 20) this.bleeding = Math.min(40, this.bleeding + amount * (info.weapon === "punhos" ? 0.15 : 0.6));
    if (this.health <= 0) {
      this.alive = false;
      this.state = "morto";
      this.anim.playUpper(null);
      this.anim.play("Death01", false);
      // cai de costas para quem atirou
      this.yaw = Math.atan2(from.x - this.feet.x, from.z - this.feet.z);
      // a arma cai da mão
      if (this.gun) {
        this.gun.isVisible = true;
        dropPistol(this.gun as unknown as Mesh, this.groundY, this.yaw);
      }
      people?.onDeath(this, info.byPlayer, info.weapon);
      return;
    }
    people?.onHurt(this, info.byPlayer, info.weapon, from);
    if (this.role !== "policial") {
      // socado pelo jogador desarmado: quem tem sangue quente revida
      const fight = info.byPlayer && info.weapon === "punhos" && !!people && !people.ctx.playerArmed() && this.health > 30 && (this.state === "brigar" || this.temper < 0.62);
      if (fight) {
        this.fightLeft = Math.max(this.fightLeft, 22);
        this.punchWait = Math.max(this.punchWait, 0.45);
      }
      this.state = "atingido";
      this.timer = fight ? 0.42 : 0.6;
      this.anim.playUpper(null);
      this.punchHit = -1;
      this.anim.play(info.head ? "Hit_Head" : "Hit_Chest", false, 1.3);
      this.fleeFrom = from.clone();
    }
  }

  /** Começa a fugir do perigo em `p`. */
  scare(p: Vector3): void {
    if (!this.alive || this.role === "policial") return;
    if (this.state === "atingido") return;
    // brigando não foge do barulho da própria briga (só de tiro: ver alarm)
    if (this.state === "brigar" && !PeopleSystem.current?.gunfire) return;
    this.fightLeft = 0;
    this.fleeFrom = p.clone();
    this.state = "fugir";
    this.timer = 8 + Math.random() * 6;
  }

  get position(): Vector3 {
    return this.char.root.position;
  }

  /** Altura do chão sob a pessoa (raio na física, de vez em quando). */
  updateGround(dt: number, physics: PhysicsEngine, ray: PhysicsRaycastResult): void {
    this.groundTimer -= dt;
    if (this.groundTimer > 0) return;
    this.groundTimer = 0.25 + Math.random() * 0.1;
    const from = new Vector3(this.feet.x, this.feet.y + 1.2, this.feet.z);
    physics.raycastToRef(from, from.add(new Vector3(0, -4, 0)), ray, { collideWith: MASK.world });
    if (ray.hasHit) this.groundY = ray.hitPointWorld.y;
  }

  /** Move os pés em direção a um ponto; devolve a distância que faltava. */
  stepToward(tx: number, tz: number, speed: number, dt: number): number {
    const dx = tx - this.feet.x;
    const dz = tz - this.feet.z;
    const d = Math.hypot(dx, dz);
    if (d > 1e-3) {
      const s = Math.min(d, speed * dt);
      this.feet.x += (dx / d) * s;
      this.feet.z += (dz / d) * s;
      this.yaw = dampAngle(this.yaw, Math.atan2(dx, dz), 8, dt);
    }
    return d;
  }

  applyTransform(dt: number): void {
    this.feet.y += (this.groundY - this.feet.y) * Math.min(1, dt * 12);
    this.char.root.position.copyFrom(this.feet);
    this.char.root.rotation.y = this.yaw;
    this.anim.update(dt);
  }

  dispose(): void {
    PeopleSystem.current?.ctx.blood.endPool(this.id);
    this.gun?.dispose();
    this.anim.dispose();
    this.char.dispose();
  }

  // ---- comportamento ----

  update(dt: number, sys: PeopleSystem): void {
    if (this.state === "morto") {
      this.deadFor += dt;
      this.applyTransform(dt);
      // terminou de cair: a poça começa debaixo do tronco
      if (this.deadFor > 0.9 && !this.pooled) {
        this.pooled = true;
        const hips = this.char.nodes.get("pelvis");
        const head = this.char.nodes.get("Head");
        let x = this.feet.x - Math.sin(this.yaw) * 0.8;
        let z = this.feet.z - Math.cos(this.yaw) * 0.8;
        if (hips && head) {
          hips.computeWorldMatrix(true);
          head.computeWorldMatrix(true);
          const a = hips.getAbsolutePosition();
          const b = head.getAbsolutePosition();
          x = a.x + (b.x - a.x) * 0.55;
          z = a.z + (b.z - a.z) * 0.55;
        }
        if (this.bleeding > 0 || this.health < -10) sys.ctx.blood.pool(this.id, x, this.groundY, z);
      }
      return;
    }
    this.shotCooldown -= dt;
    // ferido: pinga sangue no chão enquanto anda
    if (this.bleeding > 0) {
      this.bleeding -= dt;
      this.dripTimer -= dt;
      if (this.dripTimer <= 0) {
        this.dripTimer = 0.25 + Math.random() * 0.45;
        sys.ctx.blood.drip(this.feet.x, this.groundY, this.feet.z);
      }
    }
    if (this.role !== "policial" && this.fightLeft > 0) {
      // levou o soco: cambaleia um instante e volta para a briga
      if (this.state === "atingido") {
        this.timer -= dt;
        if (this.timer <= 0) this.state = "brigar";
        this.applyTransform(dt);
        return;
      }
      if (this.updateFight(dt, sys)) return;
    }
    if (this.role === "policial") return this.updatePolice(dt, sys);
    if (this.role === "banhista") return this.updateBather(dt, sys);
    this.updatePedestrian(dt, sys);
  }

  /** Já começou a poça de sangue (depois de cair morto). */
  private pooled = false;

  /**
   * Briga com o jogador: corre até ele, soca de perto e apanha de volta.
   * Desiste (e foge) se o jogador sacar a arma, se estiver muito ferido, se o
   * jogador se afastar ou entrar num carro. Devolve false quando a briga acaba.
   */
  private updateFight(dt: number, sys: PeopleSystem): boolean {
    const ctx = sys.ctx;
    const p = ctx.playerFeet();
    const dx = p.x - this.feet.x;
    const dz = p.z - this.feet.z;
    const dist = Math.hypot(dx, dz);
    this.fightLeft -= dt;
    if (ctx.playerArmed() || this.health < 30) {
      this.fightLeft = 0;
      this.anim.playUpper(null);
      this.scare(p);
      return false;
    }
    if (this.fightLeft <= 0 || dist > 24 || ctx.playerDriving() || !ctx.playerAlive()) {
      this.fightLeft = 0;
      this.anim.playUpper(null);
      this.state = "parado";
      this.timer = 2 + Math.random() * 2;
      this.anim.play("Idle_Loop");
      return false;
    }
    this.state = "brigar";
    const face = Math.atan2(dx, dz);
    const reach = 0.95;
    if (dist > reach + 0.15) {
      // vai para cima (correndo se estiver longe)
      const run = dist > 4;
      this.stepToward(p.x - (dx / dist) * reach, p.z - (dz / dist) * reach, run ? 4.4 : 2.2, dt);
      this.anim.play(run ? "Sprint_Loop" : "Jog_Fwd_Loop", true, run ? 0.95 : 0.8);
    } else {
      this.yaw = dampAngle(this.yaw, face, 12, dt);
      this.anim.play("Idle_Loop", true, 1.4);
    }
    // soco: a animação começa e o golpe acerta no meio dela
    this.punchWait -= dt;
    if (this.punchHit >= 0) {
      this.punchHit -= dt;
      if (this.punchHit < 0) ctx.combat.punch(this.feet, this.yaw, NPC_PUNCH, { byPlayer: false, shooterId: this.id });
    } else if (this.punchWait <= 0 && dist < reach + 0.45) {
      this.punchSide = 1 - this.punchSide;
      this.anim.playUpper(this.punchSide ? "Punch_Cross" : "Punch_Jab", false, 1.25, () => this.anim.playUpper(null), true);
      this.punchHit = 0.22;
      this.punchWait = 0.75 + Math.random() * 0.7;
    }
    this.applyTransform(dt);
    return true;
  }

  private updateBather(dt: number, sys: PeopleSystem): void {
    if (this.state === "atingido") {
      this.timer -= dt;
      if (this.timer <= 0) this.state = "fugir";
    } else if (this.state === "fugir") {
      this.timer -= dt;
      const away = this.awayFrom(this.fleeFrom ?? sys.ctx.playerFeet());
      this.stepToward(this.feet.x + away.x * 5, this.feet.z + away.z * 5, 5, dt);
      this.anim.play("Sprint_Loop", true, 1);
      if (this.timer <= 0) this.state = "parado";
    } else {
      // na areia: parado, conversando ou dançando
      this.timer -= dt;
      if (this.timer <= 0) {
        this.timer = 6 + Math.random() * 10;
        const r = Math.random();
        this.anim.play(r < 0.45 ? "Idle_Loop" : r < 0.85 ? "Idle_Talking_Loop" : "Dance_Loop", true, 0.9 + Math.random() * 0.2);
      }
    }
    this.applyTransform(dt);
  }

  private updatePedestrian(dt: number, sys: PeopleSystem): void {
    const g = sys.ctx.graph;
    if (this.state === "atingido") {
      this.timer -= dt;
      this.applyTransform(dt);
      if (this.timer <= 0) this.scare(this.fleeFrom ?? this.feet);
      return;
    }
    if (this.state === "parado") {
      this.timer -= dt;
      if (this.timer <= 0) this.state = "andar";
      this.applyTransform(dt);
      return;
    }
    const fleeing = this.state === "fugir";
    if (fleeing) {
      this.timer -= dt;
      if (this.timer <= 0) {
        this.state = "andar";
        this.fleeFrom = null;
      }
    }
    if (this.to < 0) this.pickNext(sys);
    const a = g.walkNodes[this.from]!;
    const b = g.walkNodes[this.to]!;
    // anda pela direita da calçada (desvio lateral constante)
    const ex = b.x - a.x;
    const ez = b.z - a.z;
    const el = Math.hypot(ex, ez) || 1;
    const crossing = sys.isCrossing(this.from, this.to);
    const lat = crossing ? this.offset * 0.5 : this.offset;
    const tx = b.x + (ez / el) * lat;
    const tz = b.z - (ex / el) * lat;
    if (this.state === "esperar") {
      this.waitLeft -= dt;
      this.timer -= dt;
      if (this.timer <= 0) {
        this.timer = 0.4;
        if (sys.crossingIsSafe(this.from, this.to) || this.waitLeft <= 0) this.state = "andar";
      }
      this.anim.play("Idle_Loop");
      this.applyTransform(dt);
      return;
    }
    const speed = fleeing ? 5.0 : this.walkSpeed;
    const left = this.stepToward(tx, tz, speed, dt);
    this.avoidPlayer(sys, dt);
    this.anim.play(fleeing ? "Sprint_Loop" : "Walk_Loop", true, fleeing ? 0.95 : this.walkSpeed / 1.25);
    if (left < 0.35) {
      this.from = this.to;
      this.to = -1;
      this.pickNext(sys);
      // às vezes para um pouco (olha a vitrine, conversa)
      if (!fleeing && Math.random() < 0.05) {
        this.state = "parado";
        this.timer = 3 + Math.random() * 6;
        this.anim.play(Math.random() < 0.5 ? "Idle_Loop" : "Idle_Talking_Loop");
      }
    }
    this.applyTransform(dt);
  }

  private pickNext(sys: PeopleSystem): void {
    const g = sys.ctx.graph;
    const adj = g.walkAdjacent[this.from]!;
    const options = adj
      .map((ei) => g.walkEdges[ei]!)
      .map((e) => ({ next: e.a === this.from ? e.b : e.a, crossing: e.crossing }))
      .filter((o) => o.next !== this.prevNode || adj.length === 1);
    let choice = options[0];
    if (this.state === "fugir" && this.fleeFrom) {
      // fugindo: o vizinho que mais afasta do perigo
      const f = this.fleeFrom;
      choice = options.reduce((best, o) => {
        const n = g.walkNodes[o.next]!;
        const bn = g.walkNodes[best!.next]!;
        return Math.hypot(n.x - f.x, n.z - f.z) > Math.hypot(bn.x - f.x, bn.z - f.z) ? o : best;
      }, options[0]);
    } else {
      const calm = options.filter((o) => !o.crossing);
      const pool = calm.length && Math.random() < 0.7 ? calm : options;
      choice = pool[Math.floor(Math.random() * pool.length)];
    }
    if (!choice) return;
    this.prevNode = this.from;
    this.to = choice.next;
    if (choice.crossing && this.state !== "fugir" && !sys.crossingIsSafe(this.from, this.to)) {
      this.state = "esperar";
      this.waitLeft = 10;
      this.timer = 0.4;
    }
  }
  private prevNode = -1;

  private avoidPlayer(sys: PeopleSystem, dt: number): void {
    const p = sys.ctx.playerFeet();
    const dx = this.feet.x - p.x;
    const dz = this.feet.z - p.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.75 && d > 1e-3) {
      const push = (0.75 - d) * 4 * dt;
      this.feet.x += (dx / d) * push;
      this.feet.z += (dz / d) * push;
    }
  }

  private awayFrom(p: Vector3): { x: number; z: number } {
    const dx = this.feet.x - p.x;
    const dz = this.feet.z - p.z;
    const d = Math.hypot(dx, dz) || 1;
    return { x: dx / d, z: dz / d };
  }

  private updatePolice(dt: number, sys: PeopleSystem): void {
    const p = sys.ctx.playerFeet();
    const dx = p.x - this.feet.x;
    const dz = p.z - this.feet.z;
    const dist = Math.hypot(dx, dz);
    const level = sys.ctx.wantedLevel();
    const hostile = level >= 2 || (level >= 1 && sys.ctx.playerArmed());
    if (level === 0) {
      // patrulha calma: fica perto da viatura
      this.anim.playUpper(null);
      this.anim.play("Idle_Loop");
      this.chasing = false;
      this.applyTransform(dt);
      this.holdGun(false, 0, 0);
      return;
    }
    const face = Math.atan2(dx, dz);
    // limites com folga: sem ela, perto do limite o policial alternava entre
    // correr e parar a cada quadro (e o corpo tremia)
    const stopAt = hostile ? 14 : 1.4;
    this.chasing = this.chasing ? dist > stopAt : dist > stopAt + (hostile ? 4 : 0.9);
    this.sprinting = this.sprinting ? dist > 21 : dist > 28;
    const aiming = hostile && dist < 30;
    if (this.chasing) {
      this.stepToward(p.x, p.z, this.sprinting ? 4.6 : 3.0, dt);
      this.anim.play(this.sprinting ? "Sprint_Loop" : "Jog_Fwd_Loop", true, 1);
    } else {
      this.yaw = dampAngle(this.yaw, face, 10, dt);
      this.anim.play(hostile ? "Pistol_Idle_Loop" : "Idle_Loop");
    }
    if (aiming) {
      if (this.anim.currentUpper !== "Pistol_Shoot") this.anim.playUpper("Pistol_Aim_Neutral");
      if (this.shotCooldown <= 0 && sys.canSee(this, p)) {
        this.shotCooldown = 0.9 + Math.random() * 0.6;
        sys.policeShoot(this, p, dist);
      }
    } else {
      this.anim.playUpper(null);
    }
    // sem arma na mão e com alerta baixo: o policial encosta e prende
    if (!hostile && dist < 1.8 && !sys.ctx.playerDriving()) sys.ctx.arrestProgress(dt / 2.2);
    this.applyTransform(dt);
    // arma na mão com alerta alto; apontada para o jogador quando mira
    const rel = Math.atan2(Math.sin(face - this.yaw), Math.cos(face - this.yaw));
    const pitch = -Math.atan2(0.3, Math.max(1, dist));
    this.holdGun(hostile, aiming ? rel : 0, pitch, aiming);
  }

  private holdGun(on: boolean, relYaw: number, pitch: number, aiming = false): void {
    if (!on) {
      if (this.gun) this.gun.isVisible = false;
      return;
    }
    if (!this.gun) this.gun = PeopleSystem.current?.newGun(this.id) ?? null;
    const hand = this.char.nodes.get("hand_r");
    if (!this.gun || !hand) return;
    this.gun.isVisible = true;
    placePistol(this.gun as unknown as Mesh, this.char.root, hand, relYaw, pitch, aiming);
  }
}

/** Quantas pessoas ao mesmo tempo, por perfil de qualidade. */
const POPULATION: Record<string, { street: number; beach: number }> = {
  low: { street: 8, beach: 3 },
  medium: { street: 14, beach: 5 },
  high: { street: 22, beach: 7 },
  ultra: { street: 30, beach: 9 },
  cinematic: { street: 30, beach: 9 },
};

/**
 * População da cidade em volta do jogador: pedestres nas calçadas, banhistas
 * na areia e os policiais (criados pela polícia). Cuida também das reações:
 * fugir de tiros, ser atropelado, cair morto e sumir depois de um tempo.
 */
export class PeopleSystem {
  static current: PeopleSystem | null = null;
  readonly people: Person[] = [];
  private readonly ray = new PhysicsRaycastResult();
  private spawnTimer = 0;
  private seq = 0;
  private readonly rng = createRng(777);
  private readonly crossingSet = new Set<string>();
  enabled = true;
  /** O alarme em andamento é de tiro (aí até quem está brigando foge). */
  gunfire = false;

  constructor(
    readonly ctx: PeopleContext,
    private readonly profile: string,
  ) {
    PeopleSystem.current = this;
    for (const e of ctx.graph.walkEdges) if (e.crossing) this.crossingSet.add(`${Math.min(e.a, e.b)}-${Math.max(e.a, e.b)}`);
    ctx.bus.on("combat:shot", ({ x, y, z }) => {
      this.gunfire = true;
      this.alarm(new Vector3(x, y, z), 42);
      this.gunfire = false;
    });
    ctx.bus.on("combat:melee", ({ x, y, z }) => this.alarm(new Vector3(x, y, z), 10));
  }

  isCrossing(a: number, b: number): boolean {
    return this.crossingSet.has(`${Math.min(a, b)}-${Math.max(a, b)}`);
  }

  /** Dá para atravessar? Nenhum carro andando perto da faixa vindo nela. */
  crossingIsSafe(a: number, b: number): boolean {
    const g = this.ctx.graph;
    const na = g.walkNodes[a]!;
    const nb = g.walkNodes[b]!;
    const mx = (na.x + nb.x) / 2;
    const mz = (na.z + nb.z) / 2;
    for (const c of this.ctx.movingCars()) {
      if (Math.abs(c.speed) < 1) continue;
      const dx = mx - c.pos.x;
      const dz = mz - c.pos.z;
      const d = Math.hypot(dx, dz);
      if (d > 22) continue;
      const fx = Math.sin(c.yaw) * Math.sign(c.speed);
      const fz = Math.cos(c.yaw) * Math.sign(c.speed);
      if ((dx * fx + dz * fz) / (d || 1) > 0.2 || d < 6) return false;
    }
    return true;
  }

  /** Tiro ou briga: quem estiver perto foge. */
  alarm(p: Vector3, radius: number): void {
    for (const person of this.people) {
      if (Vector3.Distance(person.feet, p) < radius) person.scare(p);
    }
  }

  canSee(from: Person, to: Vector3): boolean {
    const eye = from.feet.add(new Vector3(0, 1.6, 0));
    const target = to.add(new Vector3(0, 1.2, 0));
    this.ctx.physics.raycastToRef(eye, target, this.ray, { collideWith: MASK.world | MASK.vehicle });
    return !this.ray.hasHit || Vector3.Distance(eye, this.ray.hitPointWorld) > Vector3.Distance(eye, target) - 0.6;
  }

  private gunTemplate: Mesh | null = null;

  /** Pistola de um policial (cópia leve do mesmo modelo). */
  newGun(id: string): InstancedMesh | null {
    if (!this.gunTemplate) {
      const any = this.people[0]?.char.root;
      if (!any) return null;
      this.gunTemplate = buildPistol(any.getScene());
      this.gunTemplate.isVisible = false;
    }
    const g = this.gunTemplate.createInstance(`pistola-${id}`);
    this.ctx.addShadow(g);
    return g;
  }

  policeShoot(cop: Person, target: Vector3, dist: number): void {
    const muzzle = cop.feet.add(new Vector3(Math.sin(cop.yaw) * 0.45, 1.42 * cop.char.look.height, Math.cos(cop.yaw) * 0.45));
    const aim = target.add(new Vector3(0, 1.15, 0)).subtract(muzzle).normalize();
    // pontaria piora com a distância
    const spread = 0.03 + dist * 0.0028;
    cop.anim.playUpper("Pistol_Shoot", false, 1.4, () => cop.anim.playUpper("Pistol_Aim_Neutral"), true);
    this.ctx.combat.fire(muzzle, aim, { ...WEAPONS.pistola, damage: 11 }, { byPlayer: false, shooterId: cop.id, spread, rnd: () => this.rng.next(), muzzle });
  }

  onHurt(p: Person, byPlayer: boolean, weapon: string, from: Vector3): void {
    this.ctx.bus.emit("combat:hurt", { id: p.id, kind: p.kind, byPlayer, dead: false, weapon, x: p.feet.x, z: p.feet.z });
    this.alarm(from, 14);
  }

  onDeath(p: Person, byPlayer: boolean, weapon: string): void {
    this.ctx.bus.emit("combat:hurt", { id: p.id, kind: p.kind, byPlayer, dead: true, weapon, x: p.feet.x, z: p.feet.z });
    this.ctx.combat.remove(p.id);
    this.alarm(p.feet, 25);
    if (byPlayer) this.ctx.dropMoney(p.feet.clone(), p.role === "policial" ? 60 : 8 + Math.floor(Math.random() * 35));
  }

  /** Cria uma pessoa (cara, roupas e animações) num ponto. */
  spawn(role: PersonRole, at: Vector3, yaw: number, look?: LookContext): Person {
    const id = `${role === "policial" ? "pm" : "p"}${this.seq++}`;
    const ctx: LookContext = look ?? (role === "banhista" ? "praia" : role === "policial" ? "policia" : "rua");
    const char = this.ctx.lib.create(id, randomLook(createRng(9000 + this.seq * 31), ctx), role === "policial" ? CLIPS_POLICE : CLIPS_BASE);
    const person = new Person(id, role, char, () => this.rng.next());
    person.feet.copyFrom(at);
    person.yaw = yaw;
    for (const m of char.meshes) this.ctx.addShadow(m);
    person.anim.play("Idle_Loop");
    person.applyTransform(0);
    this.people.push(person);
    this.ctx.combat.add(person);
    return person;
  }

  private spawnPedestrian(): void {
    const g = this.ctx.graph;
    const p = this.ctx.playerFeet();
    for (let tries = 0; tries < 12; tries++) {
      const e = g.walkEdges[this.rng.int(0, g.walkEdges.length - 1)]!;
      if (e.crossing) continue;
      const a = g.walkNodes[e.a]!;
      const b = g.walkNodes[e.b]!;
      const t = this.rng.next();
      const x = a.x + (b.x - a.x) * t;
      const z = a.z + (b.z - a.z) * t;
      const d = Math.hypot(x - p.x, z - p.z);
      if (d < 30 || d > 95) continue;
      const fwd = this.rng.chance(0.5);
      const person = this.spawn("pedestre", new Vector3(x, 0.15, z), 0);
      person.from = fwd ? e.a : e.b;
      person.to = fwd ? e.b : e.a;
      return;
    }
  }

  private spawnBather(): void {
    const p = this.ctx.playerFeet();
    const ums = this.ctx.layout.umbrellas;
    for (let tries = 0; tries < 10; tries++) {
      const u = ums[this.rng.int(0, ums.length - 1)]!;
      const x = u.x + this.rng.range(-2.5, 2.5);
      const z = u.z + this.rng.range(-2.5, 2.5);
      const d = Math.hypot(x - p.x, z - p.z);
      if (d < 25 || d > 85) continue;
      this.spawn("banhista", new Vector3(x, 0, z), this.rng.range(0, Math.PI * 2));
      return;
    }
  }

  /** Mantém a população perto do jogador e atualiza todos. */
  update(dt: number): void {
    const p = this.ctx.playerFeet();
    // atropelamentos
    for (const c of this.ctx.movingCars()) {
      const sp = Math.abs(c.speed);
      if (sp < 2.5) continue;
      const fx = Math.sin(c.yaw);
      const fz = Math.cos(c.yaw);
      for (const person of this.people) {
        if (!person.alive) continue;
        const dx = person.feet.x - c.pos.x;
        const dz = person.feet.z - c.pos.z;
        if (Math.abs(dx) > 4 || Math.abs(dz) > 4) continue;
        const along = dx * fx + dz * fz;
        const side = dx * fz - dz * fx;
        if (Math.abs(along) < c.halfLength + 0.25 && Math.abs(side) < c.halfWidth + 0.25) {
          person.feet.x += fx * Math.sign(c.speed) * 1.2;
          person.feet.z += fz * Math.sign(c.speed) * 1.2;
          person.damage(sp > 7 ? 200 : sp * 14, c.pos, { head: false, byPlayer: c.byPlayer, weapon: "carro" });
        }
      }
    }
    for (const person of this.people) {
      person.updateGround(dt, this.ctx.physics, this.ray);
      person.update(dt, this);
    }
    // sai de cena: longe demais, ou morto há tempo
    for (let i = this.people.length - 1; i >= 0; i--) {
      const person = this.people[i]!;
      const d = Vector3.Distance(person.feet, p);
      const far = person.role === "policial" ? d > 180 : d > 125;
      if (far || person.deadFor > 40) {
        this.ctx.combat.remove(person.id);
        person.dispose();
        this.people.splice(i, 1);
      }
    }
    if (!this.enabled) return;
    // nasce no máximo uma pessoa a cada 0,35 s (não pesa num quadro só)
    this.spawnTimer -= dt;
    if (this.spawnTimer > 0) return;
    this.spawnTimer = 0.35;
    const pop = POPULATION[this.profile] ?? POPULATION.medium!;
    const street = this.people.filter((x) => x.role === "pedestre").length;
    const beach = this.people.filter((x) => x.role === "banhista").length;
    if (street < pop.street) this.spawnPedestrian();
    else if (beach < pop.beach && p.z < 60) this.spawnBather();
  }

  dispose(): void {
    for (const p of this.people) p.dispose();
    this.people.length = 0;
  }
}


