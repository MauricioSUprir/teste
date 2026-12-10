import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { TransformNode } from "@babylonjs/core/Meshes/transformNode";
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
import { type Look, type LookContext, randomLook } from "../characters/looks";
import { WEAPONS } from "../combat/ballistics";
import type { CombatSystem, Target } from "../combat/CombatSystem";
import type { BloodFx } from "../combat/blood";
import type { InstancedMesh } from "@babylonjs/core/Meshes/instancedMesh";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import { buildPistol, dropPistol, placePistol } from "../player/PlayerCombat";
import { PEOPLE_SHORE_Z, seaSurfaceAt, waterDepthAt } from "../world/orla/sea";
import { beachChairs, sandHeightAt } from "../world/orla/layout";
import type { Scene } from "@babylonjs/core/scene";
import type { Observer } from "@babylonjs/core/Misc/observable";
import { type BeachActivity, type BeachSpot, pickActivityBalanced, pickBeachSpot } from "./beach";
import { type TowelSpot, Towels } from "./towels";
import { blockPlayer, separate } from "./crowd";
import { HOLDUP } from "../city/streetRules";
import type { SportMatch } from "./sports";

/** atendente e cliente: ficam dentro de uma loja (não andam pela rua). */
/** "contato": pessoa da história, parada num lugar fixo (ver src/story). */
/** "esporte": jogador de vôlei ou de pelada na areia (v0.23.0, ver BeachSports). */
export type PersonRole = "pedestre" | "banhista" | "policial" | "atendente" | "cliente" | "contato" | "faccao" | "esporte";

/**
 * Membro de facção (v0.21.0): fica no posto do ponto, de arma na mão; com a
 * raiva ligada (`aggro`), atira no jogador sem largar o ponto (no máximo
 * `leash` metros do posto).
 */
export interface FactionPost {
  x: number;
  z: number;
  yaw: number;
  armed: boolean;
  aggro: boolean;
  leash: number;
  /** Dano de cada tiro. */
  damage: number;
}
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
  scene: Scene;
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
  /**
   * Corpo físico do carro em que o jogador está (ou `null` a pé): quem mira no
   * jogador dentro de um carro vê o carro, e acertar a lataria vale.
   */
  playerVehicleBody?(): unknown;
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
  /** Tira o jogador de dentro de quem não sai do lugar (contato, atendente, gente na canga). */
  nudgePlayer?(dx: number, dz: number): void;
}

const CLIPS_COMMON = ["Idle_Loop", "Idle_Talking_Loop", "Walk_Loop", "Walk_Formal_Loop", "Jog_Fwd_Loop", "Sprint_Loop", "Hit_Chest", "Hit_Head", "Death01", "Crouch_Idle_Loop", "Dance_Loop"];
/** Golpes de quem revida (só a parte de cima do corpo: dá para socar andando). */
const UPPER_CIVIL = ["Punch_Jab", "Punch_Cross"];
const CLIPS_BASE = [...CLIPS_COMMON, ...UPPER_CIVIL];
/** Banhistas: sentar, levantar, ajoelhar na areia e nadar. */
const CLIPS_BEACH = [...CLIPS_BASE, "Sitting_Idle_Loop", "Sitting_Talking_Loop", "Sitting_Exit", "Fixing_Kneeling", "Swim_Idle_Loop", "Swim_Fwd_Loop"];
/** Parado de arma na mão, mirando e atirando (policiais, facções e o assaltante da v0.36.0). */
const CLIPS_PISTOL = ["Pistol_Idle_Loop", "Pistol_Aim_Neutral", "Pistol_Shoot"];
const CLIPS_POLICE = [...CLIPS_COMMON, ...CLIPS_PISTOL];
const UPPER_POLICE = ["Pistol_Aim_Neutral", "Pistol_Shoot"];
/** Contato da história: estende a mão para entregar algo (gesto "entrega" da conversa). */
const UPPER_CONTACT = [...UPPER_CIVIL, "Interact"];
const UPPER_ALL = [...UPPER_POLICE, ...UPPER_CONTACT];
/** Gesto de cabeça da conversa ("sim", "não"): duração (s). */
const NOD_TIME = 0.95;
/** Chute na pelada (perna direita para trás e para a frente): duração (s). */
const KICK_TIME = 0.42;
/** Sentido do giro da coxa que leva a perna para a frente (conferido na foto). */
const KICK_SIGN = 1;
/** Dano do soco de quem revida (o do jogador é 14). */
const NPC_PUNCH = { ...WEAPONS.punhos, damage: 7, range: 1.25 };
/** Alturas (acima dos pés do alvo) em que quem atira procura o alvo: o peito, depois os ombros (por cima de uma cerca ou mureta). */
const SIGHT_HEIGHTS = [1.2, 1.45] as const;

const HEIGHT = 1.78;
const RADIUS = 0.3;
/**
 * Deitado de costas na toalha: a pose é o fim da queda (Death01), com os pés na
 * raiz e o corpo para trás; `feet` marca o meio do corpo (onde fica a toalha).
 */
const LIE_CLIP = "Death01";
const LIE_HALF = 0.62;
/** Levantar da toalha: a queda tocada de trás para frente, nesta velocidade. */
const LIE_RISE_SPEED = 1.9;
/** Sentado na cadeira de praia: a animação senta numa cadeira mais alta; desce a raiz. */
const SIT_DROP = -0.12;
/**
 * Na animação de sentado o quadril fica 0,41 m atrás dos pés: os pés vão para
 * a frente da cadeira para o quadril cair no assento (e não atrás do encosto).
 */
const SIT_FORWARD = 0.33;
/** Quem senta encosta: inclina para trás (rad; a cadeira deita 0,35). */
const SIT_LEAN = -0.27;
/**
 * Sentado reto (banqueta e cadeira das lojas, sem inclinar para trás): medido no
 * jogo, o quadril fica 0,33 m atrás dos pés num corpo de 1,75 m e 0,55 m acima
 * da raiz. Os pés vão para a frente só isso, para o quadril cair no meio do
 * assento, e a raiz sobe até o quadril ficar ~0,1 m acima dele.
 */
const SIT_IN_FORWARD = 0.33 / 1.75;
const ANIM_SEAT_IN_H = 0.45;
/** Nadando: pés abaixo da linha d'água (parado em pé na água / dando braçadas). */
const NPC_SWIM_DRAFT = { idle: 1.26, stroke: 1.12 } as const;
/** Ajoelhado: tempo de ficar de pé antes de correr (s). */
const RISE_TIME = 0.35;

/** Uma pessoa da cidade (pedestre, banhista ou policial). */
export class Person implements Target {
  readonly kind: "pessoa" | "policial";
  readonly feet = new Vector3();
  private readonly standHeight: number;
  /** Banhista: o que está fazendo (null para quem não é da praia). */
  activity: BeachActivity | null = null;
  /** Cadeira de praia ocupada (índice), ou −1. */
  chair = -1;
  /** Deitado na toalha (corpo na horizontal). */
  lying = false;
  /** Pose de lazer: altura extra da raiz e inclinação para trás (rad). */
  private poseLift = 0;
  private posePitch = 0;
  /** Levantando para fugir (s que faltam). */
  private rising = 0;
  /** Caminhada na beira: vai e volta entre estes x; nadando: de onde não se afasta. */
  private walkRange: readonly [number, number] | null = null;
  private homeX = 0;
  /** Caminhada e nado: para que lado vai (1 = +x, −1 = −x, 0 = parado). */
  private dir = 0;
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
  groundY = 0.15;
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
  /** Dentro de uma loja: não sai do lugar; com medo, se abaixa (ou fica encolhido na cadeira). */
  inside = false;
  /**
   * Gente da história esperando o jogador numa missão (turma "parado", ex.: o
   * Vando sentado no fundo da borracharia): não foge do barulho de tiro ou de
   * briga em volta. Se for ela a apanhar, reage como qualquer um.
   */
  steady = false;
  /** Tiros dados por esta pessoa (armados: polícia, facções e gente da história). */
  shotsFired = 0;
  private homeYaw = 0;
  /** Segundos que ainda fica abaixado de medo. */
  cower = 0;
  private seated = false;
  private idleClip = "Idle_Loop";
  /**
   * Turma da história que parte para cima do jogador: não desiste da briga
   * por distância e volta a brigar quando o jogador sai do carro. Foge, como
   * qualquer um, se o jogador sacar a arma ou se apanhar muito.
   */
  hostile = false;
  /** Membro de facção: posto no ponto e se está atirando (v0.21.0). */
  faction: FactionPost | null = null;
  /** Andando até um ponto (turma chegando para cobrar), depois fica parado olhando para `yaw`. */
  private goal: { x: number; z: number; yaw: number; speed: number } | null = null;
  /**
   * Jogando na quadra (v0.23.0): a partida diz onde ele está; com susto ou
   * apanhando sai do jogo e vira banhista (foge igual).
   */
  sport: { match: SportMatch; index: number } | null = null;
  private sportAct = 0;
  /** Chute em andamento (s desde o começo), ou −1. */
  private kickT = -1;
  /**
   * Crime na rua (v0.25.0): ladrão, vítima ou brigão; na v0.36.0, também o
   * assaltante que aborda o jogador. O ladrão não revida quem bate nele
   * (larga a bolsa e foge).
   */
  street: "ladrao" | "vitima" | "brigao" | "assaltante" | "dono" | null = null;
  /**
   * Assaltante abordando o jogador (v0.36.0): o StreetEvents decide a fase e
   * isto é o corpo. "chegar": anda até o jogador e, de perto, puxa a arma;
   * "ameacar": para a uns 2 m e aponta; "atirar": atira, como os armados das
   * facções. `null` quando não está abordando (fugindo, é um pedestre).
   */
  holdup: {
    mode: "chegar" | "ameacar" | "atirar";
    damage: number;
    /** Roubo de carro (v0.37.0): vai até este ponto (a porta do motorista) em vez de ir até o jogador. */
    goto?: { x: number; z: number };
    /** E aponta para cá (o motorista no carro). */
    aim?: { x: number; z: number };
  } | null = null;
  /** Briga com outra pessoa (não com o jogador): o outro brigão. */
  foe: Person | null = null;
  /** Policial correndo atrás de um ladrão (com o alerta do jogador zerado). */
  pursue: Person | null = null;

  constructor(
    readonly id: string,
    readonly role: PersonRole,
    readonly char: Character,
    rnd: () => number,
  ) {
    this.kind = role === "policial" ? "policial" : "pessoa";
    this.standHeight = HEIGHT * char.look.height;
    this.health = role === "policial" ? 120 : 100;
    this.walkSpeed = 1.15 + rnd() * 0.4;
    this.offset = (rnd() - 0.5) * 1.2;
    this.temper = rnd();
    const names = role === "policial" || role === "faccao" ? UPPER_POLICE : role === "contato" || role === "esporte" ? UPPER_CONTACT : UPPER_CIVIL;
    // pedestre criado armado (o assaltante): mira e tiro na parte de cima também
    const upper = upperGroupsFor(char, char.animatorGroups.has("Pistol_Aim_Neutral") ? [...new Set([...names, ...UPPER_POLICE])] : names);
    const base = new Map([...char.animatorGroups].filter(([n]) => !UPPER_ALL.includes(n)));
    this.anim = new LayeredAnimator(base, upper);
  }

  /** Altura da cápsula de acerto (deitado: baixa e larga, cobrindo o corpo no chão). */
  get height(): number {
    return this.lying ? 0.45 : this.standHeight;
  }

  get radius(): number {
    return this.lying ? 0.85 : RADIUS;
  }

  /** Começa a atividade de praia sorteada (pose, animação e altura). */
  startBeach(spot: BeachSpot, groundY: number, rnd: () => number): void {
    this.activity = spot.activity;
    this.groundY = groundY;
    this.feet.y = groundY;
    this.homeX = this.feet.x;
    this.timer = rnd() * 6;
    this.state = "parado";
    switch (spot.activity) {
      case "deitado":
        // tomando sol de barriga para cima, parado
        this.lying = true;
        this.anim.hold(LIE_CLIP, 1);
        break;
      case "cadeira":
        this.chair = spot.chair ?? -1;
        this.poseLift = SIT_DROP;
        this.posePitch = SIT_LEAN;
        this.feet.x += Math.sin(this.yaw) * SIT_FORWARD * this.char.look.height;
        this.feet.z += Math.cos(this.yaw) * SIT_FORWARD * this.char.look.height;
        this.anim.play(rnd() < 0.6 ? "Sitting_Idle_Loop" : "Sitting_Talking_Loop", true, 0.85 + rnd() * 0.3);
        break;
      case "ajoelhado":
        this.anim.play("Fixing_Kneeling", true, 0.7 + rnd() * 0.3);
        break;
      case "caminhada":
        this.walkRange = spot.walk ?? [this.feet.x - 20, this.feet.x + 20];
        this.dir = Math.sin(spot.yaw) >= 0 ? 1 : -1;
        this.state = "andar";
        break;
      case "nadando":
        this.anim.play("Swim_Idle_Loop", true, 0.8 + rnd() * 0.3);
        break;
      default:
        this.anim.play(rnd() < 0.5 ? "Idle_Loop" : "Idle_Talking_Loop", true, 0.9 + rnd() * 0.2);
    }
    this.applyTransform(0);
  }

  /**
   * Fica num ponto dentro de uma loja: de pé (atendente, cliente olhando as
   * prateleiras) ou sentado (`seatH` = altura do assento).
   */
  startInside(yaw: number, seatH: number | null, talk: boolean, rnd: () => number): void {
    this.inside = true;
    this.homeYaw = yaw;
    this.yaw = yaw;
    this.state = "parado";
    if (seatH !== null) {
      this.seated = true;
      this.poseLift = seatH - ANIM_SEAT_IN_H;
      // o quadril fica sobre o assento: os pés vão para a frente
      this.feet.x += Math.sin(yaw) * SIT_IN_FORWARD * this.char.look.height;
      this.feet.z += Math.cos(yaw) * SIT_IN_FORWARD * this.char.look.height;
      this.idleClip = talk ? "Sitting_Talking_Loop" : "Sitting_Idle_Loop";
    } else {
      this.idleClip = talk ? "Idle_Talking_Loop" : "Idle_Loop";
    }
    this.anim.play(this.idleClip, true, 0.85 + rnd() * 0.3);
    this.applyTransform(0);
  }

  /** Dentro da loja: parado no lugar; com medo, abaixado; ferido, cambaleia e se abaixa. */
  private updateInside(dt: number): void {
    if (this.state === "atingido") {
      this.timer -= dt;
      if (this.timer <= 0) {
        this.state = "parado";
        this.cower = Math.max(this.cower, 14);
      }
      this.applyTransform(dt);
      return;
    }
    if (this.cower > 0) {
      this.cower -= dt;
      if (!this.seated) this.anim.play("Crouch_Idle_Loop", true, 1);
      if (this.cower <= 0) this.anim.play(this.idleClip);
    } else {
      this.anim.play(this.idleClip);
    }
    this.yaw = dampAngle(this.yaw, this.homeYaw, 5, dt);
    this.applyTransform(dt);
  }

  /** Sai da pose de lazer (levantou da toalha ou da cadeira): fica de pé. */
  private leavePose(): void {
    this.lying = false;
    this.poseLift = 0;
    this.posePitch = 0;
    this.rising = 0;
    if (this.activity === "deitado" || this.activity === "cadeira" || this.activity === "ajoelhado") this.activity = "conversa";
    if (this.chair >= 0) PeopleSystem.current?.releaseChair(this.chair);
    this.chair = -1;
  }

  /** Anda até (x, z) e fica parado lá, virado para `yaw` (passo em m/s). */
  walkTo(x: number, z: number, yaw: number, speed = 1.55): void {
    this.goal = { x, z, yaw, speed };
    this.state = "andar";
  }

  /** Parte para a briga com o jogador (turma hostil da história). */
  provoke(): void {
    if (!this.alive) return;
    this.hostile = true;
    this.goal = null;
    this.leavePose();
    this.fightLeft = Math.max(this.fightLeft, 9999);
    this.punchWait = Math.max(this.punchWait, 0.6);
    this.state = "brigar";
  }

  /** Para de ir até o ponto marcado (volta ao que fazia). */
  clearGoal(): void {
    this.goal = null;
  }

  /** Sai no soco com outra pessoa (briga na calçada, v0.25.0). */
  fightWith(foe: Person): void {
    if (!this.alive) return;
    this.goal = null;
    this.leavePose();
    this.foe = foe;
    this.fightLeft = Math.max(this.fightLeft, 60);
    this.punchWait = Math.max(this.punchWait, 0.3 + Math.random() * 0.6);
    this.state = "brigar";
  }

  /** Foge de `from` pelas calçadas por `seconds` (ladrão com a bolsa). */
  runFrom(from: Vector3, seconds: number): void {
    if (!this.alive) return;
    this.fightLeft = 0;
    this.foe = null;
    this.goal = null;
    // recomeça pela calçada mais perto (a corrida até a vítima tirou ele da rota)
    this.from = -1;
    this.to = -1;
    this.state = "parado";
    this.scare(from);
    this.timer = seconds;
  }

  /** Levou um tranco (bolsa puxada): cambaleia e depois foge de `from`. */
  shove(from: Vector3): void {
    if (!this.alive || this.inside) return;
    this.goal = null;
    this.leavePose();
    this.fightLeft = 0;
    this.state = "atingido";
    this.timer = 0.6;
    this.anim.playUpper(null);
    this.anim.play("Hit_Chest", false, 1.2);
    this.fleeFrom = from.clone();
  }

  /** Rendido pela polícia: fica agachado no lugar por `seconds`. */
  surrender(seconds: number): void {
    if (!this.alive) return;
    this.goal = null;
    this.fightLeft = 0;
    this.foe = null;
    this.fleeFrom = null;
    this.state = "parado";
    this.timer = seconds;
    this.anim.playUpper(null);
    this.anim.play("Crouch_Idle_Loop");
  }

  /** Larga a briga (missão acabou): vai embora correndo. */
  calmDown(from: Vector3): void {
    this.hostile = false;
    this.goal = null;
    if (!this.alive) return;
    this.fightLeft = 0;
    this.anim.playUpper(null);
    this.state = "parado";
    this.scare(from);
  }

  /** Pessoa parada (contato da história): fala gesticulando ou fica quieta. */
  setTalking(on: boolean): void {
    if (this.seated) return;
    this.idleClip = on ? "Idle_Talking_Loop" : "Idle_Loop";
  }

  /** Gesto de cabeça em andamento (conversa da história). */
  private nod: "sim" | "nao" | null = null;
  private nodT = 0;

  get gesturing(): boolean {
    return this.nod !== null || this.kickT >= 0;
  }

  /**
   * Gesto da conversa: "sim" balança a cabeça, "nao" nega, "entrega" estende
   * a mão (só contatos da história têm esse clipe).
   */
  gesture(g: "sim" | "nao" | "entrega"): void {
    if (!this.alive) return;
    if (g === "entrega") {
      if (this.role === "contato") this.anim.playUpper("Interact", false, 1, () => this.anim.playUpper(null), true);
      return;
    }
    this.nod = g;
    this.nodT = 0;
  }

  /**
   * Aplica o gesto de cabeça por cima da animação (chamado depois que as
   * animações do quadro foram calculadas). O giro é pensado no mundo (para os
   * lados no "sim", em pé no "não") e levado para o espaço do pescoço.
   */
  applyGesture(): void {
    if (this.kickT >= 0) this.applyKick();
    const g = this.nod;
    const head = this.char.nodes.get("Head");
    const neck = head?.parent as TransformNode | null | undefined;
    if (!g || !head || !neck || !head.rotationQuaternion) return;
    const t = this.nodT;
    const env = Math.sin(Math.min(1, t / NOD_TIME) * Math.PI);
    const yes = g === "sim";
    const angle = (yes ? 0.2 : 0.3) * env * Math.sin(t * Math.PI * 2 * (yes ? 2.1 : 2.5));
    const axis = yes ? new Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw)) : new Vector3(0, 1, 0);
    neck.computeWorldMatrix(true);
    const local = axis.applyRotationQuaternion(Quaternion.Inverse(neck.absoluteRotationQuaternion));
    head.rotationQuaternion = Quaternion.RotationAxis(local.normalize(), angle).multiply(head.rotationQuaternion);
  }

  /** Fração do chute em andamento (0 a 1; −1 = nenhum). Testes. */
  get kickPhase(): number {
    return this.kickT < 0 ? -1 : this.kickT / KICK_TIME;
  }

  /** Chuta (pelada): a perna direita vai para trás e chuta para a frente. */
  kick(): void {
    if (this.alive) this.kickT = 0;
  }

  /** Por cima da animação, como o gesto de cabeça: gira a coxa em volta do eixo de lado a lado. */
  private applyKick(): void {
    const thigh = this.char.nodes.get("thigh_r");
    const hip = thigh?.parent as TransformNode | null | undefined;
    if (!thigh || !hip || !thigh.rotationQuaternion) return;
    const t = this.kickT / KICK_TIME;
    // recua (até −0,5 rad), chuta (até +1 rad) e volta
    const swing = t < 0.35 ? -0.5 * Math.sin((t / 0.35) * (Math.PI / 2)) : t < 0.6 ? -0.5 + 1.5 * ((t - 0.35) / 0.25) : 1 - (t - 0.6) / 0.4;
    const axis = new Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    hip.computeWorldMatrix(true);
    const local = axis.applyRotationQuaternion(Quaternion.Inverse(hip.absoluteRotationQuaternion));
    thigh.rotationQuaternion = Quaternion.RotationAxis(local.normalize(), KICK_SIGN * swing).multiply(thigh.rotationQuaternion);
  }

  /** Pessoa parada: vira para este lado (ex.: para quem chega para conversar). */
  faceTo(yaw: number): void {
    this.homeYaw = yaw;
  }

  damage(amount: number, from: Vector3, info: { head: boolean; byPlayer: boolean; weapon: string }): void {
    if (!this.alive) return;
    this.health -= amount;
    // deitado na toalha: morto fica como está; ferido levanta e foge (ver
    // scare). De resto, quem apanha sai da pose de lazer.
    const lying = this.lying;
    const stayDown = lying && this.health <= 0;
    if (!lying) this.leavePose();
    const people = PeopleSystem.current;
    // ferido sangra por um tempo (mais tempo quanto pior o ferimento)
    if (info.weapon !== "carro" || amount > 20) this.bleeding = Math.min(40, this.bleeding + amount * (info.weapon === "punhos" ? 0.15 : 0.6));
    if (this.health <= 0) {
      this.alive = false;
      this.state = "morto";
      this.anim.playUpper(null);
      if (stayDown) {
        // já está caído: fica na pose
      } else {
        this.anim.play("Death01", false);
        // cai de costas para quem atirou
        this.yaw = Math.atan2(from.x - this.feet.x, from.z - this.feet.z);
      }
      // a arma cai da mão
      if (this.gun) {
        this.gun.isVisible = true;
        dropPistol(this.gun as unknown as Mesh, this.groundY, this.yaw);
      }
      people?.onDeath(this, info.byPlayer, info.weapon);
      return;
    }
    people?.onHurt(this, info.byPlayer, info.weapon, from);
    if (lying) {
      this.state = "parado";
      this.scare(from);
      return;
    }
    if (this.role !== "policial" && this.role !== "faccao") {
      // socado pelo jogador desarmado: quem tem sangue quente revida
      const fight =
        !this.inside &&
        this.street !== "ladrao" &&
        !this.holdup &&
        info.byPlayer &&
        info.weapon === "punhos" &&
        !!people &&
        !people.ctx.playerArmed() &&
        this.health > this.fleeHealth &&
        (this.hostile || this.state === "brigar" || this.temper < 0.62);
      // apanhou do jogador no meio de uma briga de rua: larga o outro (briga com o jogador ou foge)
      if (info.byPlayer) this.foe = null;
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
    if (!this.alive || this.role === "policial" || this.role === "faccao") return;
    // o assaltante com a arma na mão não foge do barulho (nem do próprio tiro)
    if (this.holdup) return;
    if (this.inside) {
      // dentro da loja não tem para onde correr: se abaixa atrás do balcão
      this.cower = Math.max(this.cower, 10 + Math.random() * 6);
      return;
    }
    if (this.state === "atingido") return;
    // brigando não foge do barulho da própria briga (só de tiro: ver alarm)
    if (this.state === "brigar" && !PeopleSystem.current?.gunfire) return;
    this.fightLeft = 0;
    // larga a briga de rua (o outro vê e para)
    this.foe = null;
    // quem foge da briga não volta: a turma da história desiste de vez
    this.hostile = false;
    this.goal = null;
    this.fleeFrom = p.clone();
    // na toalha, na cadeira ou ajoelhado: primeiro levanta
    if (this.state !== "fugir" && this.rising <= 0) {
      if (this.lying) {
        // a queda de trás para frente; os pés ficam onde estão (na raiz)
        const k = LIE_HALF * this.char.look.height;
        this.feet.x += Math.sin(this.yaw) * k;
        this.feet.z += Math.cos(this.yaw) * k;
        this.lying = false;
        this.rising = this.anim.reverse(LIE_CLIP, LIE_RISE_SPEED);
      } else if (this.activity === "cadeira") {
        this.rising = this.anim.duration("Sitting_Exit") / 1.6;
        this.anim.play("Sitting_Exit", false, 1.6);
      } else if (this.activity === "ajoelhado") {
        this.rising = RISE_TIME;
        this.anim.play("Idle_Loop");
      }
    }
    this.state = "fugir";
    this.timer = 8 + Math.random() * 6;
  }

  get position(): Vector3 {
    return this.char.root.position;
  }

  /** Altura do chão sob a pessoa (raio na física, de vez em quando). */
  updateGround(dt: number, physics: PhysicsEngine, ray: PhysicsRaycastResult): void {
    // nadando, a altura vem do mar (ver floatOnSea); morto, o corpo boia
    if (this.activity === "nadando") {
      if (!this.alive) this.groundY = seaSurfaceAt(this.feet.x, this.feet.z) - 0.22;
      return;
    }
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
      // ninguém sai andando mar adentro (quem já está lá dentro pode voltar)
      this.feet.z = Math.max(Math.min(PEOPLE_SHORE_Z, this.feet.z), this.feet.z + (dz / d) * s);
      this.yaw = dampAngle(this.yaw, Math.atan2(dx, dz), 8, dt);
    }
    return d;
  }

  applyTransform(dt: number): void {
    this.feet.y += (this.groundY - this.feet.y) * Math.min(1, dt * 12);
    const root = this.char.root;
    if (this.lying) {
      // deitado: o meio do corpo em `feet`; a raiz (pés) fica do outro lado
      const k = LIE_HALF * this.char.look.height;
      root.position.set(this.feet.x + Math.sin(this.yaw) * k, this.feet.y + this.poseLift, this.feet.z + Math.cos(this.yaw) * k);
    } else {
      root.position.set(this.feet.x, this.feet.y + this.poseLift, this.feet.z);
    }
    root.rotation.y = this.yaw;
    root.rotation.x = this.posePitch;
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
    if (this.kickT >= 0) {
      this.kickT += dt;
      if (this.kickT >= KICK_TIME) this.kickT = -1;
    }
    if (this.nod) {
      this.nodT += dt;
      if (this.nodT >= NOD_TIME) this.nod = null;
    }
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
        // debaixo d'água não há poça (o sangue some no mar)
        if ((this.bleeding > 0 || this.health < -10) && waterDepthAt(x, z) < 0.25) sys.ctx.blood.pool(this.id, x, this.groundY, z);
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
    if (this.inside) return this.updateInside(dt);
    if (this.holdup && this.state !== "fugir") return this.updateHoldup(dt, sys, this.holdup);
    // turma da história: volta para a briga quando o jogador sai do carro ou chega perto de novo
    if (this.hostile && this.fightLeft <= 0 && this.state !== "fugir" && this.state !== "atingido") {
      const p = sys.ctx.playerFeet();
      if (!sys.ctx.playerDriving() && sys.ctx.playerAlive() && Math.hypot(p.x - this.feet.x, p.z - this.feet.z) < 60) this.fightLeft = 9999;
    }
    if (this.goal && this.fightLeft <= 0 && this.state !== "fugir" && this.state !== "atingido") return this.updateGoal(dt);
    if (this.role === "faccao") return this.updateFaction(dt, sys);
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
    if (this.role === "esporte") return this.updateSport(dt, sys);
    this.updatePedestrian(dt, sys);
  }

  /**
   * Jogador na quadra: posição, direção e golpes vêm da partida; a animação
   * de andar/correr segue a velocidade. Fora do jogo (susto, pancada, partida
   * parada), é um banhista como os outros.
   */
  private updateSport(dt: number, sys: PeopleSystem): void {
    const s = this.sport;
    if (!s || this.state === "fugir" || this.state === "atingido") return this.updateBather(dt, sys);
    const p = s.match.players[s.index]!;
    this.feet.x = p.x;
    this.feet.z = p.z;
    this.groundY = sandHeightAt(p.z);
    this.yaw = dampAngle(this.yaw, p.face, 10, dt);
    const v = p.speed;
    if (v < 0.3) this.anim.play("Idle_Loop");
    else if (v < 2.4) this.anim.play("Walk_Loop", true, v / 1.3);
    else if (v < 5) this.anim.play("Jog_Fwd_Loop", true, v / 3.6);
    else this.anim.play("Sprint_Loop", true, v / 6.4);
    if (p.actionId !== this.sportAct) {
      this.sportAct = p.actionId;
      if (p.action === "chute") this.kick();
      else if (p.action === "cortada" || p.action === "saque") this.anim.playUpper("Punch_Cross", false, 1.5, () => this.anim.playUpper(null), true);
      else this.anim.playUpper("Interact", false, 1.7, () => this.anim.playUpper(null), true);
    }
    this.applyTransform(dt);
  }

  /** Já começou a poça de sangue (depois de cair morto). */
  private pooled = false;

  /** Abaixo disto foge da briga (a turma da história desiste antes: 3 socos). */
  private get fleeHealth(): number {
    return this.hostile ? 60 : 30;
  }

  /** Anda até o ponto marcado e fica lá, parado. */
  private updateGoal(dt: number): void {
    const g = this.goal!;
    const left = Math.hypot(g.x - this.feet.x, g.z - this.feet.z);
    if (left > 0.3) {
      this.state = "andar";
      this.stepToward(g.x, g.z, g.speed, dt);
      // devagar anda; o ladrão chegando corre
      if (g.speed > 3.4) this.anim.play("Sprint_Loop", true, g.speed / 5);
      else if (g.speed > 2.2) this.anim.play("Jog_Fwd_Loop", true, g.speed / 3);
      else this.anim.play("Walk_Loop", true, g.speed / 1.25);
    } else {
      this.state = "parado";
      this.yaw = dampAngle(this.yaw, g.yaw, 5, dt);
      // quem espera numa missão fala gesticulando (setTalking)
      this.anim.play(this.idleClip === "Idle_Talking_Loop" ? "Idle_Talking_Loop" : "Idle_Loop");
    }
    this.applyTransform(dt);
  }

  /**
   * Briga com o jogador: corre até ele, soca de perto e apanha de volta.
   * Desiste (e foge) se o jogador sacar a arma, se estiver muito ferido, se o
   * jogador se afastar ou entrar num carro. Devolve false quando a briga acaba.
   */
  private updateFight(dt: number, sys: PeopleSystem): boolean {
    const ctx = sys.ctx;
    const foe = this.foe;
    if (foe) return this.updateStreetFight(dt, sys, foe);
    const p = ctx.playerFeet();
    const dx = p.x - this.feet.x;
    const dz = p.z - this.feet.z;
    const dist = Math.hypot(dx, dz);
    this.fightLeft -= dt;
    if (ctx.playerArmed() || this.health < this.fleeHealth) {
      this.fightLeft = 0;
      this.anim.playUpper(null);
      // sai da briga antes: scare() ignora quem está em "brigar" (barulho da
      // própria briga) e a pessoa ficaria parada nesse estado para sempre
      this.state = "parado";
      this.scare(p);
      return false;
    }
    // fugiu nadando: ninguém vai atrás dentro d'água; a turma da história persegue mais longe
    if (this.fightLeft <= 0 || dist > (this.hostile ? 70 : 24) || ctx.playerDriving() || !ctx.playerAlive() || p.z < PEOPLE_SHORE_Z - 3) {
      this.fightLeft = 0;
      this.anim.playUpper(null);
      this.state = "parado";
      this.timer = 2 + Math.random() * 2;
      this.anim.play("Idle_Loop");
      return false;
    }
    this.state = "brigar";
    // a turma é de três: cada um bate com menos pressa, senão o jogador não tem chance
    this.brawl(dt, sys, p.x, p.z, dist, this.hostile ? [1.4, 1.0] : [0.75, 0.7]);
    return true;
  }

  /** Vai para cima de (tx, tz) e soca de perto; `pace` = espera mínima e sorteada entre socos (s). */
  private brawl(dt: number, sys: PeopleSystem, tx: number, tz: number, dist: number, pace: readonly [number, number]): void {
    const dx = tx - this.feet.x;
    const dz = tz - this.feet.z;
    const face = Math.atan2(dx, dz);
    const reach = 0.95;
    if (dist > reach + 0.15) {
      // vai para cima (correndo se estiver longe)
      const run = dist > 4;
      this.stepToward(tx - (dx / dist) * reach, tz - (dz / dist) * reach, run ? 4.4 : 2.2, dt);
      this.anim.play(run ? "Sprint_Loop" : "Jog_Fwd_Loop", true, run ? 0.95 : 0.8);
    } else {
      this.yaw = dampAngle(this.yaw, face, 12, dt);
      this.anim.play("Idle_Loop", true, 1.4);
    }
    // soco: a animação começa e o golpe acerta no meio dela
    this.punchWait -= dt;
    if (this.punchHit >= 0) {
      this.punchHit -= dt;
      if (this.punchHit < 0) sys.ctx.combat.punch(this.feet, this.yaw, NPC_PUNCH, { byPlayer: false, shooterId: this.id });
    } else if (this.punchWait <= 0 && dist < reach + 0.45) {
      this.punchSide = 1 - this.punchSide;
      this.anim.playUpper(this.punchSide ? "Punch_Cross" : "Punch_Jab", false, 1.25, () => this.anim.playUpper(null), true);
      this.punchHit = 0.22;
      this.punchWait = pace[0] + Math.random() * pace[1];
    }
    this.applyTransform(dt);
  }

  /**
   * Briga na calçada com outra pessoa (v0.25.0). Acaba quando um dos dois
   * cai, desiste (vida baixa: foge do outro), sai da briga ou o tempo passa.
   * Devolve false quando a briga acaba.
   */
  private updateStreetFight(dt: number, sys: PeopleSystem, foe: Person): boolean {
    this.fightLeft -= dt;
    const dist = Math.hypot(foe.feet.x - this.feet.x, foe.feet.z - this.feet.z);
    const stop = (): false => {
      this.foe = null;
      this.fightLeft = 0;
      this.anim.playUpper(null);
      return false;
    };
    if (this.health < this.fleeHealth) {
      // apanhou demais: foge do outro
      stop();
      this.state = "parado";
      this.scare(foe.feet);
      return false;
    }
    // o outro caiu, fugiu, foi brigar com o jogador ou ficou longe: acabou
    if (!foe.alive || foe.foe !== this || this.fightLeft <= 0 || dist > 24) {
      stop();
      this.state = "parado";
      this.timer = 2 + Math.random() * 2;
      this.anim.play("Idle_Loop");
      return false;
    }
    this.state = "brigar";
    this.brawl(dt, sys, foe.feet.x, foe.feet.z, dist, [0.9, 0.9]);
    return true;
  }

  /**
   * Banhista: fica na sua atividade (toalha, cadeira, roda de conversa, areia,
   * caminhada, água, nado). Com susto, levanta e corre para o lado da cidade;
   * quem está nadando volta nadando para a praia.
   */
  private updateBather(dt: number, sys: PeopleSystem): void {
    const deep = waterDepthAt(this.feet.x, this.feet.z);
    // nadador que chegou no raso fica de pé
    if (this.activity === "nadando" && deep < 1.05) {
      this.activity = "agua";
      this.groundTimer = 0;
      if (this.state !== "fugir") this.anim.play("Idle_Loop");
    }
    if (this.activity === "nadando") this.floatOnSea();
    if (this.state === "atingido") {
      this.timer -= dt;
      if (this.timer <= 0) this.scare(this.fleeFrom ?? this.feet);
      this.applyTransform(dt);
      return;
    }
    if (this.state === "fugir") {
      this.fleeBeach(dt, sys, deep);
      return;
    }
    this.timer -= dt;
    const rnd = Math.random;
    switch (this.activity) {
      case "cadeira":
        if (this.timer <= 0) {
          this.timer = 8 + rnd() * 14;
          this.anim.play(rnd() < 0.55 ? "Sitting_Idle_Loop" : "Sitting_Talking_Loop", true, 0.85 + rnd() * 0.3);
        }
        break;
      case "caminhada": {
        // vai e volta na areia molhada; às vezes para e olha o mar
        if (this.waitLeft > 0) {
          this.waitLeft -= dt;
          this.yaw = dampAngle(this.yaw, Math.PI, 2, dt);
          this.anim.play("Idle_Loop");
          break;
        }
        const [x0, x1] = this.walkRange ?? [this.feet.x - 20, this.feet.x + 20];
        const tx = this.dir >= 0 ? x1 : x0;
        const left = this.stepToward(tx, this.feet.z, this.walkSpeed * 0.85, dt);
        this.avoidPlayer(sys, dt);
        this.anim.play("Walk_Loop", true, (this.walkSpeed * 0.85) / 1.25);
        if (left < 0.5) {
          this.dir = this.dir >= 0 ? -1 : 1;
          if (rnd() < 0.35) this.waitLeft = 3 + rnd() * 5;
        }
        break;
      }
      case "nadando": {
        // boia parado ou dá umas braçadas ao longo da praia, sem se afastar muito
        if (this.timer <= 0) {
          this.timer = 5 + rnd() * 8;
          this.dir = rnd() < 0.45 ? 0 : this.feet.x > this.homeX + 15 ? -1 : this.feet.x < this.homeX - 15 ? 1 : rnd() < 0.5 ? -1 : 1;
          this.anim.play(this.dir ? "Swim_Fwd_Loop" : "Swim_Idle_Loop", true, this.dir ? 0.8 : 0.9);
        }
        if (this.dir) this.stepToward(this.feet.x + this.dir * 3, this.feet.z, 0.7, dt);
        break;
      }
      case "agua":
      case "conversa":
        if (this.timer <= 0) {
          this.timer = 6 + rnd() * 10;
          const r = rnd();
          const dance = this.activity === "conversa" && r > 0.88;
          this.anim.play(dance ? "Dance_Loop" : r < 0.45 ? "Idle_Loop" : "Idle_Talking_Loop", true, 0.9 + rnd() * 0.2);
        }
        break;
      default:
        // deitado e ajoelhado: só a animação
        break;
    }
    this.applyTransform(dt);
  }

  /** Nadando: os pés na profundidade certa abaixo da superfície (sobe e desce com as ondas). */
  private floatOnSea(): void {
    const stroke = this.anim.current === "Swim_Fwd_Loop" ? 1 : 0;
    const draft = NPC_SWIM_DRAFT.idle + (NPC_SWIM_DRAFT.stroke - NPC_SWIM_DRAFT.idle) * stroke;
    this.groundY = seaSurfaceAt(this.feet.x, this.feet.z) - draft * this.char.look.height;
  }

  /** Fuga na praia: levanta, corre para o lado da cidade; nadando, volta para a areia. */
  private fleeBeach(dt: number, sys: PeopleSystem, deep: number): void {
    if (this.rising > 0) {
      this.rising -= dt;
      // da cadeira: a raiz sobe junto (a animação já levanta o corpo)
      if (this.activity === "cadeira") {
        const k = Math.max(0, Math.min(1, this.rising / 0.5));
        this.posePitch = SIT_LEAN * k;
        this.poseLift = SIT_DROP * k;
      }
      if (this.rising <= 0) this.leavePose();
      this.applyTransform(dt);
      return;
    }
    this.timer -= dt;
    if (this.activity === "nadando") {
      this.stepToward(this.feet.x, this.feet.z + 4, 1.5, dt);
      this.anim.play("Swim_Fwd_Loop", true, 1.1);
    } else {
      const away = this.awayFrom(this.fleeFrom ?? sys.ctx.playerFeet());
      let ax = away.x;
      let az = away.z;
      // na areia, fugir é para o lado da cidade (ou ao longo da praia), nunca para o mar
      if (this.feet.z < -8 && az < 0.3) {
        az = 0.3 + Math.abs(az) * 0.5;
        const l = Math.hypot(ax, az);
        ax /= l;
        az /= l;
      }
      const wading = deep > 0.35;
      this.stepToward(this.feet.x + ax * 5, this.feet.z + az * 5, wading ? 2.2 : 5, dt);
      this.anim.play(wading ? "Jog_Fwd_Loop" : "Sprint_Loop", true, wading ? 0.8 : 1);
    }
    if (this.timer <= 0) {
      this.state = "parado";
      this.fleeFrom = null;
      if (this.activity !== "nadando") this.activity = "conversa";
      this.timer = 4 + Math.random() * 6;
      this.anim.play("Idle_Loop");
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
    // quem apareceu fora das calçadas (motorista tirado do carro, gente da
    // história) começa pelo ponto de calçada mais perto
    if (this.from < 0) {
      this.from = sys.nearestWalkNode(this.feet.x, this.feet.z);
      this.to = -1;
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
    // com alerta, o jogador tem a vez; sem alerta, vai atrás do ladrão (v0.25.0)
    if (level > 0) this.pursue = null;
    const thief = this.pursue;
    if (thief && level === 0) {
      if (!thief.alive) {
        this.pursue = null;
      } else {
        const tx = thief.feet.x - this.feet.x;
        const tz = thief.feet.z - this.feet.z;
        const td = Math.hypot(tx, tz);
        // correndo atrás (o ladrão foge a 5 m/s): só reduz encostando nele, senão nunca alcança;
        // rendido (parado), chega andando
        const running = thief.state === "fugir";
        if (td > 1.0) {
          // mais rápido que o ladrão e em linha reta (ele vai pelas calçadas): pega se não ficar muito para trás
          const speed = running ? 6.2 : td > 6 ? 4.6 : 2.0;
          this.stepToward(thief.feet.x, thief.feet.z, speed, dt);
          this.anim.play(speed > 4 ? "Sprint_Loop" : "Jog_Fwd_Loop", true, speed > 4 ? speed / 5.4 : 0.8);
        } else {
          this.yaw = dampAngle(this.yaw, Math.atan2(tx, tz), 8, dt);
          this.anim.play("Idle_Loop");
        }
        this.anim.playUpper(null);
        this.chasing = false;
        this.applyTransform(dt);
        this.holdGun(false, 0, 0);
        return;
      }
    }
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
      const sight = this.shotCooldown <= 0 ? sys.sightHeight(this, p) : null;
      if (sight !== null) {
        this.shotCooldown = 0.9 + Math.random() * 0.6;
        sys.policeShoot(this, p, dist, sight);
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

  /**
   * Membro de facção (v0.21.0). Calmo: no posto, de arma na mão, de olho em
   * quem chega perto. Com raiva: avança até ter o jogador a uns 16 m (sem se
   * afastar do posto mais que `leash`), mira e atira quando vê.
   */
  private updateFaction(dt: number, sys: PeopleSystem): void {
    const f = this.faction;
    if (!f) {
      this.applyTransform(dt);
      return;
    }
    const p = sys.ctx.playerFeet();
    const dx = p.x - this.feet.x;
    const dz = p.z - this.feet.z;
    const dist = Math.hypot(dx, dz);
    const face = Math.atan2(dx, dz);
    const home = Math.hypot(f.x - this.feet.x, f.z - this.feet.z);
    const aggro = f.aggro && f.armed && sys.ctx.playerAlive();
    if (aggro) {
      const want = dist > 16 && home < f.leash;
      this.chasing = this.chasing ? want : want && dist > 19;
      if (this.chasing) {
        this.stepToward(p.x, p.z, 3.1, dt);
        this.anim.play("Jog_Fwd_Loop", true, 1);
      } else {
        this.yaw = dampAngle(this.yaw, face, 10, dt);
        this.anim.play("Pistol_Idle_Loop");
      }
      const aiming = dist < 34;
      if (aiming) {
        if (this.anim.currentUpper !== "Pistol_Shoot") this.anim.playUpper("Pistol_Aim_Neutral");
        const sight = this.shotCooldown <= 0 ? sys.sightHeight(this, p) : null;
        if (sight !== null) {
          this.shotCooldown = 0.85 + Math.random() * 0.75;
          sys.armedShoot(this, p, dist, f.damage, sight);
        }
      } else {
        this.anim.playUpper(null);
      }
      this.applyTransform(dt);
      const rel = Math.atan2(Math.sin(face - this.yaw), Math.cos(face - this.yaw));
      this.holdGun(true, aiming ? rel : 0, -Math.atan2(0.3, Math.max(1, dist)), aiming);
      return;
    }
    this.chasing = false;
    this.anim.playUpper(null);
    if (home > 0.7) {
      // volta para o posto andando
      this.stepToward(f.x, f.z, 1.7, dt);
      this.anim.play("Walk_Loop", true, 1);
    } else {
      // no posto: vira para quem chega perto, senão para o lado de sempre
      const look = dist < 14 && sys.ctx.playerAlive() ? face : f.yaw;
      this.yaw = dampAngle(this.yaw, look, 3, dt);
      // calmo: em pé, à vontade, com a pistola baixada na mão
      this.anim.play("Idle_Loop");
    }
    this.applyTransform(dt);
    this.holdGun(f.armed, 0, 0);
  }

  /** Assaltante (v0.36.0): ver `holdup`. */
  private updateHoldup(dt: number, sys: PeopleSystem, h: NonNullable<Person["holdup"]>): void {
    // roubo de carro: anda até a porta (`goto`) e aponta para o motorista (`aim`)
    const p = h.goto ?? sys.ctx.playerFeet();
    const dx = p.x - this.feet.x;
    const dz = p.z - this.feet.z;
    const dist = Math.hypot(dx, dz);
    const look = h.aim ?? p;
    const ax = look.x - this.feet.x;
    const az = look.z - this.feet.z;
    const face = Math.atan2(ax, az);
    // de perto (ou já ameaçando), a arma aparece na mão
    const drawn = h.mode !== "chegar" || dist < HOLDUP.drawDist;
    let aiming = false;
    if (this.state === "atingido") {
      // levou o soco ou o tiro: cambaleia um instante e volta
      this.timer -= dt;
      if (this.timer <= 0) this.state = "andar";
    } else if (h.mode === "atirar") {
      aiming = dist < 30 && sys.ctx.playerAlive();
      // chega até uns 8 m e atira dali
      this.chasing = this.chasing ? dist > 8 : dist > 11;
      if (this.chasing) {
        this.stepToward(p.x, p.z, 3.1, dt);
        this.anim.play("Jog_Fwd_Loop", true, 1);
      } else {
        this.yaw = dampAngle(this.yaw, face, 10, dt);
        this.anim.play("Pistol_Idle_Loop");
      }
      if (aiming) {
        if (this.anim.currentUpper !== "Pistol_Shoot") this.anim.playUpper("Pistol_Aim_Neutral");
        // só atira no jogador (no roubo de carro ele não atira)
        const pf = sys.ctx.playerFeet();
        const sight = this.shotCooldown <= 0 ? sys.sightHeight(this, pf) : null;
        if (sight !== null) {
          this.shotCooldown = 0.8 + Math.random() * 0.6;
          sys.armedShoot(this, pf, dist, h.damage, sight);
        }
      } else this.anim.playUpper(null);
    } else {
      // chegando: anda (de perto, apressa o passo); ameaçando: fica a uns 2 m, de frente
      // (na porta do carro, chega até ela)
      const stop = h.goto ? 0.3 : h.mode === "ameacar" ? 2.4 : 2.1;
      if (dist > stop) {
        const fast = h.mode === "ameacar" || dist < HOLDUP.drawDist;
        this.stepToward(p.x, p.z, fast ? 2.6 : 1.7, dt);
        this.anim.play(fast ? "Jog_Fwd_Loop" : "Walk_Loop", true, 1);
      } else {
        this.yaw = dampAngle(this.yaw, face, 10, dt);
        this.anim.play(drawn ? "Pistol_Idle_Loop" : "Idle_Loop");
      }
      aiming = drawn;
      if (aiming) {
        if (this.anim.currentUpper !== "Pistol_Shoot") this.anim.playUpper("Pistol_Aim_Neutral");
      } else this.anim.playUpper(null);
    }
    this.applyTransform(dt);
    const rel = Math.atan2(Math.sin(face - this.yaw), Math.cos(face - this.yaw));
    this.holdGun(drawn, aiming ? rel : 0, -Math.atan2(0.3, Math.max(1, h.aim ? Math.hypot(ax, az) : dist)), aiming);
  }

  /** Larga a abordagem (fugiu, desistiu): guarda a arma e volta a ser pedestre. */
  endHoldup(): void {
    this.holdup = null;
    this.chasing = false;
    this.anim.playUpper(null);
    if (this.gun && this.alive) this.gun.isVisible = false;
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
// Na praia, metade da gente da rua dá lugar aos banhistas (o total, que é o
// que pesa, fica igual).
const POPULATION: Record<string, { street: number; beach: number }> = {
  low: { street: 8, beach: 7 },
  medium: { street: 14, beach: 11 },
  high: { street: 22, beach: 15 },
  ultra: { street: 30, beach: 19 },
  cinematic: { street: 30, beach: 19 },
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
  /** Cadeiras de praia do cenário e quais estão ocupadas. */
  private readonly chairs: ReturnType<typeof beachChairs>;
  private readonly nearEdges: number[] = [];
  private readonly chairTaken = new Set<number>();
  /** Toalhas na areia (ficam lá mesmo se o dono levantar e sair correndo). */
  private readonly towels: Towels;
  private readonly towelSpots = new Map<string, TowelSpot>();

  constructor(
    readonly ctx: PeopleContext,
    private readonly profile: string,
  ) {
    PeopleSystem.current = this;
    this.chairs = beachChairs(ctx.layout.umbrellas);
    this.towels = new Towels(ctx.scene);
    for (const e of ctx.graph.walkEdges) if (e.crossing) this.crossingSet.add(`${Math.min(e.a, e.b)}-${Math.max(e.a, e.b)}`);
    ctx.bus.on("combat:shot", ({ x, y, z }) => {
      this.gunfire = true;
      this.alarm(new Vector3(x, y, z), 42);
      this.gunfire = false;
    });
    ctx.bus.on("combat:melee", ({ x, y, z }) => this.alarm(new Vector3(x, y, z), 10));
    // gestos de cabeça da conversa vão por cima da animação já calculada no quadro
    this.gestureObs = ctx.scene.onAfterAnimationsObservable.add(() => {
      for (const p of this.people) if (p.gesturing) p.applyGesture();
    });
  }
  private readonly gestureObs: Observer<Scene> | null;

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

  /** Ponto da rede de calçadas mais perto de (x, z). */
  nearestWalkNode(x: number, z: number): number {
    const nodes = this.ctx.graph.walkNodes;
    let best = 0;
    let bd = Infinity;
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i]!;
      const d = (n.x - x) ** 2 + (n.z - z) ** 2;
      if (d < bd && this.ctx.graph.walkAdjacent[i]!.length) {
        bd = d;
        best = i;
      }
    }
    return best;
  }

  /** Tiro ou briga: quem estiver perto foge. */
  alarm(p: Vector3, radius: number): void {
    for (const person of this.people) {
      if (person.steady) continue;
      if (Vector3.Distance(person.feet, p) < radius) person.scare(p);
    }
  }

  /**
   * Altura (acima dos pés de `to`) em que `from` vê quem está em `to`: o peito
   * ou, com o peito atrás de uma cerca, mureta ou capô, os ombros; `null` se
   * não vê. Antes (até a v0.35.0) só o peito contava: quem ficava atrás de uma
   * cerca baixa, com a cabeça de fora, era invisível para quem atira.
   *
   * Com o jogador dentro de um carro, `to` é o carro, e a linha de visão bate
   * na lataria dele uns 0,8 m antes do ponto mirado: até a v0.35.0 isso
   * contava como "não vê", e ninguém a pé (polícia, facções, gente da
   * história) atirava em quem estava de carro. Agora bater no carro do
   * jogador é ver o jogador (o tiro acerta a lataria).
   */
  sightHeight(from: Person, to: Vector3): number | null {
    const eye = from.feet.add(new Vector3(0, 1.6, 0));
    const own = this.ctx.playerVehicleBody?.() ?? null;
    for (const h of SIGHT_HEIGHTS) {
      const target = to.add(new Vector3(0, h, 0));
      this.ctx.physics.raycastToRef(eye, target, this.ray, { collideWith: MASK.world | MASK.vehicle });
      if (!this.ray.hasHit || Vector3.Distance(eye, this.ray.hitPointWorld) > Vector3.Distance(eye, target) - 0.6) return h;
      if (own && this.ray.body === own) return h;
    }
    return null;
  }

  canSee(from: Person, to: Vector3): boolean {
    return this.sightHeight(from, to) !== null;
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

  policeShoot(cop: Person, target: Vector3, dist: number, sight: number = SIGHT_HEIGHTS[0]): void {
    this.armedShoot(cop, target, dist, 11, sight);
  }

  /** Tiro de pistola de quem está armado (policial ou membro de facção), na altura em que vê o alvo (`sightHeight`). */
  armedShoot(cop: Person, target: Vector3, dist: number, damage: number, sight: number = SIGHT_HEIGHTS[0]): void {
    const muzzle = cop.feet.add(new Vector3(Math.sin(cop.yaw) * 0.45, 1.42 * cop.char.look.height, Math.cos(cop.yaw) * 0.45));
    const aim = target.add(new Vector3(0, sight - 0.05, 0)).subtract(muzzle).normalize();
    // pontaria piora com a distância
    const spread = 0.03 + dist * 0.0028;
    cop.shotsFired++;
    cop.anim.playUpper("Pistol_Shoot", false, 1.4, () => cop.anim.playUpper("Pistol_Aim_Neutral"), true);
    this.ctx.combat.fire(muzzle, aim, { ...WEAPONS.pistola, damage }, { byPlayer: false, shooterId: cop.id, spread, rnd: () => this.rng.next(), muzzle });
  }

  onHurt(p: Person, byPlayer: boolean, weapon: string, from: Vector3): void {
    this.ctx.bus.emit("combat:hurt", { id: p.id, kind: p.kind, byPlayer, dead: false, weapon, x: p.feet.x, y: p.feet.y, z: p.feet.z });
    this.alarm(from, 14);
  }

  onDeath(p: Person, byPlayer: boolean, weapon: string): void {
    this.ctx.bus.emit("combat:hurt", { id: p.id, kind: p.kind, byPlayer, dead: true, weapon, x: p.feet.x, y: p.feet.y, z: p.feet.z });
    this.ctx.combat.remove(p.id);
    this.alarm(p.feet, 25);
    if (byPlayer) this.ctx.dropMoney(p.feet.clone(), p.role === "policial" ? 60 : p.role === "faccao" ? 25 + Math.floor(Math.random() * 40) : 8 + Math.floor(Math.random() * 35));
  }

  /**
   * Cria uma pessoa (cara, roupas e animações) num ponto. `armed`: com as
   * animações de pistola (parado de arma, mirar, atirar), para quem não é
   * policial nem de facção e vai sacar uma arma (o assaltante).
   */
  spawn(role: PersonRole, at: Vector3, yaw: number, look?: LookContext, fixed?: Look, armed = false): Person {
    const id = `${role === "policial" ? "pm" : role === "contato" ? "h" : role === "faccao" ? "f" : "p"}${this.seq++}`;
    const ctx: LookContext = look ?? (role === "banhista" || role === "esporte" ? "praia" : role === "policial" ? "policia" : role === "atendente" ? "atendente" : "rua");
    const roleClips =
      role === "policial" || role === "faccao" ? CLIPS_POLICE : role === "contato" || role === "esporte" ? [...CLIPS_BEACH, "Interact"] : role === "banhista" || role === "cliente" || role === "atendente" ? CLIPS_BEACH : CLIPS_BASE;
    const clips = armed ? [...new Set([...roleClips, ...CLIPS_PISTOL])] : roleClips;
    const char = this.ctx.lib.create(id, fixed ?? randomLook(createRng(9000 + this.seq * 31), ctx), clips);
    const person = new Person(id, role, char, () => this.rng.next());
    person.feet.copyFrom(at);
    person.groundY = at.y;
    person.yaw = yaw;
    for (const m of char.meshes) this.ctx.addShadow(m);
    person.anim.play("Idle_Loop");
    person.applyTransform(0);
    this.people.push(person);
    this.ctx.combat.add(person);
    return person;
  }

  /**
   * Pedestre numa calçada a 30–95 m do jogador. O sorteio é só entre as
   * calçadas perto (a rede inteira, com as comunidades, tem milhares de
   * trechos: sortear entre todos quase sempre caía longe e a cidade ficava
   * vazia). Devolve se conseguiu.
   */
  private spawnPedestrian(): boolean {
    const g = this.ctx.graph;
    const p = this.ctx.playerFeet();
    const near = this.nearEdges;
    near.length = 0;
    for (let i = 0; i < g.walkEdges.length; i++) {
      const e = g.walkEdges[i]!;
      if (e.crossing) continue;
      const a = g.walkNodes[e.a]!;
      const b = g.walkNodes[e.b]!;
      // pelo menos uma ponta perto o bastante (trechos têm poucas dezenas de metros)
      const da = Math.hypot(a.x - p.x, a.z - p.z);
      const db = Math.hypot(b.x - p.x, b.z - p.z);
      if (Math.min(da, db) < 110 && Math.max(da, db) > 20) near.push(i);
    }
    if (!near.length) return false;
    for (let tries = 0; tries < 12; tries++) {
      const e = g.walkEdges[near[this.rng.int(0, near.length - 1)]!]!;
      const a = g.walkNodes[e.a]!;
      const b = g.walkNodes[e.b]!;
      const t = this.rng.next();
      const x = a.x + (b.x - a.x) * t;
      const z = a.z + (b.z - a.z) * t;
      const d = Math.hypot(x - p.x, z - p.z);
      if (d < 30 || d > 95) continue;
      // nos morros o piso sobe: a altura vem dos nós do caminho
      const ya = a.y ?? 0.15;
      const y = ya + ((b.y ?? 0.15) - ya) * t;
      const fwd = this.rng.chance(0.5);
      const person = this.spawn("pedestre", new Vector3(x, y, z), 0);
      person.from = fwd ? e.a : e.b;
      person.to = fwd ? e.b : e.a;
      return true;
    }
    return false;
  }

  /** Tira uma pessoa de cena (ex.: atendente de uma loja que ficou longe). */
  despawn(person: Person): void {
    const i = this.people.indexOf(person);
    if (i < 0) return;
    this.ctx.combat.remove(person.id);
    person.dispose();
    this.people.splice(i, 1);
  }

  releaseChair(i: number): void {
    this.chairTaken.delete(i);
  }

  /** Banhista (às vezes em dupla) num lugar da praia a 22–80 m do jogador. */
  private spawnBather(room: number): void {
    const p = this.ctx.playerFeet();
    // o que está faltando na praia; se não couber aqui (ex.: longe do mar para nadar), sorteio livre
    const counts: Partial<Record<BeachActivity, number>> = {};
    for (const q of this.people) if (q.role === "banhista" && q.activity) counts[q.activity] = (counts[q.activity] ?? 0) + 1;
    const want = pickActivityBalanced(this.rng, counts);
    const spot =
      pickBeachSpot(this.rng, this.ctx.layout.umbrellas, this.chairs, this.chairTaken, p, 22, 80, want) ??
      pickBeachSpot(this.rng, this.ctx.layout.umbrellas, this.chairs, this.chairTaken, p, 22, 80);
    if (!spot || this.blocked(spot.x, spot.z)) return;
    this.spawnAt(spot, spot.x, spot.z, spot.yaw);
    const q = spot.partner;
    if (q && room > 1 && !this.blocked(q.x, q.z)) this.spawnAt(spot, q.x, q.z, q.yaw);
  }

  /** Lugar da areia ocupado por quiosque, posto de salvamento ou quadra. */
  private blocked(x: number, z: number): boolean {
    const L = this.ctx.layout;
    return (
      L.kiosks.some((k) => Math.hypot(k.x - x, k.z - z) < 4.2) ||
      L.lifeguardPosts.some((p) => Math.hypot(p.x - x, p.z - z) < 2.6) ||
      // quadras (com folga para quem corre atrás da bola)
      L.courts.some((c) => Math.abs(x - c.x) < c.hw + 2.5 && Math.abs(z - c.z) < c.hd + 2.5)
    );
  }

  private spawnAt(spot: BeachSpot, x: number, z: number, yaw: number): void {
    // altura da areia pelo perfil (um raio poderia bater num guarda-sol ou cadeira)
    const y = spot.activity === "nadando" ? seaSurfaceAt(x, z) - NPC_SWIM_DRAFT.idle : sandHeightAt(z);
    const person = this.spawn("banhista", new Vector3(x, y, z), yaw);
    person.startBeach(spot, y, () => this.rng.next());
    if (person.chair >= 0) this.chairTaken.add(person.chair);
    if (person.lying) {
      this.towelSpots.set(person.id, { x, y: y + 0.025, z, yaw, color: this.rng.int(0, 7) });
      this.towels.set([...this.towelSpots.values()]);
    }
  }

  /** Testes: põe um banhista fazendo `activity` a 6–30 m do jogador. Devolve o id. */
  spawnBatherDoing(activity: BeachActivity): string | null {
    const p = this.ctx.playerFeet();
    for (let i = 0; i < 20; i++) {
      const spot = pickBeachSpot(this.rng, this.ctx.layout.umbrellas, this.chairs, this.chairTaken, p, 6, 30, activity);
      if (!spot || this.blocked(spot.x, spot.z)) continue;
      const before = this.seq;
      this.spawnAt(spot, spot.x, spot.z, spot.yaw);
      return this.people.find((q) => q.id === `p${before}`)?.id ?? null;
    }
    return null;
  }

  /** Banhistas por atividade, toalhas e cadeiras ocupadas (testes e depuração). */
  beachStats(): { bathers: number; byActivity: Record<string, number>; towels: number; chairs: number } {
    const byActivity: Record<string, number> = {};
    let bathers = 0;
    for (const p of this.people) {
      if (p.role !== "banhista" || !p.alive) continue;
      bathers++;
      const k = p.activity ?? "?";
      byActivity[k] = (byActivity[k] ?? 0) + 1;
    }
    return { bathers, byActivity, towels: this.towels.count, chairs: this.chairTaken.size };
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
    // ninguém atravessa ninguém (v0.10.1): separa quem se encostou e tira o
    // jogador de dentro das pessoas antes de cada uma andar
    this.separate(dt);
    if (!this.ctx.playerDriving()) this.blockPlayer(p);
    for (const person of this.people) {
      person.updateGround(dt, this.ctx.physics, this.ray);
      person.update(dt, this);
    }
    // sai de cena: longe demais, ou morto há tempo
    for (let i = this.people.length - 1; i >= 0; i--) {
      const person = this.people[i]!;
      const d = Vector3.Distance(person.feet, p);
      // polícia e quem está num crime de rua (ladrão correndo, v0.25.0) vão mais longe antes de sumir
      // o dono do carro roubado (v0.37.0) espera o carro voltar onde estiver
      const far = person.street === "dono" ? false : person.role === "policial" || person.street ? d > 180 : d > 125;
      if (far || person.deadFor > 40) {
        this.ctx.combat.remove(person.id);
        if (person.chair >= 0) this.chairTaken.delete(person.chair);
        if (this.towelSpots.delete(person.id)) this.towels.set([...this.towelSpots.values()]);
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
    // na areia ou no mar: metade da rua, praia cheia; no calçadão e perto: praia com menos gente
    const onBeach = p.z < 0;
    const streetWant = onBeach ? Math.ceil(pop.street / 2) : pop.street;
    const beachWant = p.z > 60 ? 0 : onBeach ? pop.beach : Math.ceil(pop.beach * 0.6);
    // se não houver calçada por perto (no mar, no alto do morro), a praia não espera a rua
    const spawned = street < streetWant && this.spawnPedestrian();
    if (!spawned && beach < beachWant) this.spawnBather(beachWant - beach);
  }

  /** Pessoas de pé não se sobrepõem (`crowd.separate`). */
  separate(dt: number): void {
    separate(this.people, dt);
  }

  /** Jogador a pé contra as pessoas (`crowd.blockPlayer`). */
  blockPlayer(pf: Vector3): void {
    const c = blockPlayer(this.people, pf);
    if (c.x !== 0 || c.z !== 0) this.ctx.nudgePlayer?.(c.x, c.z);
  }

  dispose(): void {
    this.gestureObs?.remove();
    this.towels.dispose();
    for (const p of this.people) p.dispose();
    this.people.length = 0;
  }
}


