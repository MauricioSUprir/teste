import {
  PhysicsCharacterController,
  CharacterSupportedState,
  type CharacterSurfaceInfo,
} from "@babylonjs/core/Physics/v2/characterController";
import { Vector3, Quaternion } from "@babylonjs/core/Maths/math.vector";
import type { Scene } from "@babylonjs/core/scene";
import type { PhysicsEngine } from "@babylonjs/core/Physics/v2/physicsEngine";
import { GRAVITY, MASK, PhysicsRaycastResult, raycast } from "../physics/Physics";
import type { Vec2 } from "../platform/input/bindings";

export interface MoveIntent {
  move: Vec2; // x = lateral, y = frente (-1..1)
  sprint: boolean;
  jump: boolean;
  crouchToggle: boolean;
  walkToggle: boolean;
  yaw: number; // direção da câmera (radianos)
}

export const SPEED = { walk: 1.7, run: 4.3, sprint: 7.2, crouch: 1.5, air: 0.35, swim: 1.6, swimFast: 2.7 } as const;
/** Água a partir desta profundidade (m): o pé sai do chão e o jogador nada. */
export const SWIM_DEPTH = 1.3;
/**
 * Nadando, os pés ficam esta distância abaixo da superfície. Boiando parado o
 * corpo fica em pé (cabeça e ombros fora d'água); dando braçadas ele deita, e
 * o corpo sobe até as costas ficarem na linha d'água.
 */
export const SWIM_DRAFT = { idle: 1.26, stroke: 1.12 } as const;

/** O que o controlador precisa saber da água: profundidade e superfície num ponto. */
export interface WaterQuery {
  depth(x: number, z: number): number;
  surface(x: number, z: number): number;
}
const STAND_HEIGHT = 1.8;
const CROUCH_HEIGHT = 1.2;
const RADIUS = 0.32;
const JUMP_HEIGHT = 1.05;
const UP = new Vector3(0, 1, 0);
const DOWN = new Vector3(0, -1, 0);

/**
 * Movimento do protagonista sobre o controlador de personagem do Havok:
 * andar, correr, sprint, pular, agachar, rampas e degraus.
 */
export class PlayerController {
  readonly cc: PhysicsCharacterController;
  crouched = false;
  walking = false;
  grounded = false;
  sprinting = false;
  /** Direção do último deslocamento (para o avatar se virar). */
  heading = 0;
  /** Nadando (água funda). */
  swimming = false;
  /** Profundidade da água onde o jogador está (0 em terra). */
  waterDepth = 0;
  /** Mar (ligado pelo jogo depois de montar o mundo). */
  water: WaterQuery | null = null;
  private readonly orientation = new Quaternion();
  private readonly forward = new Vector3();
  private readonly desired = new Vector3();
  private readonly gravity = GRAVITY.clone();
  /** Após o pulo, ignora o apoio no chão por alguns instantes (senão o chão "segura" o salto). */
  private airLock = 0;
  private readonly physics: PhysicsEngine;
  private readonly ray = new PhysicsRaycastResult();

  constructor(scene: Scene, feet: Vector3, heading = 0) {
    this.cc = new PhysicsCharacterController(this.centerFromFeet(feet, STAND_HEIGHT), { capsuleHeight: STAND_HEIGHT, capsuleRadius: RADIUS }, scene);
    this.cc.maxSlopeCosine = Math.cos((50 * Math.PI) / 180);
    this.cc.maxStepHeight = 0.42;
    this.cc.shape.filterMembershipMask = MASK.character;
    this.physics = scene.getPhysicsEngine() as PhysicsEngine;
    this.heading = heading;
  }

  get height(): number {
    return this.crouched ? CROUCH_HEIGHT : STAND_HEIGHT;
  }

  get feet(): Vector3 {
    const p = this.cc.getPosition();
    return new Vector3(p.x, p.y - this.height / 2, p.z);
  }

  get horizontalSpeed(): number {
    const v = this.cc.getVelocity();
    return Math.hypot(v.x, v.z);
  }

  get verticalSpeed(): number {
    return this.cc.getVelocity().y;
  }

  /**
   * Dirigindo: o corpo do personagem fica parado onde ele entrou no carro.
   * Sem isto, ele vira um poste invisível em que os outros carros batem.
   * Sai de toda colisão (grupo vazio): as peças do carro são filhas de um
   * contêiner e não herdam o grupo dele, então filtrar só o "colide com" não
   * bastava.
   */
  setDriving(on: boolean): void {
    if (on === this.driving) return;
    this.driving = on;
    this.cc.shape.filterMembershipMask = on ? 0 : MASK.character;
  }
  private driving = false;

  /** Desloca o jogador no chão (tirar de dentro de uma pessoa que não sai do lugar). */
  nudge(dx: number, dz: number): void {
    const c = this.cc.getPosition();
    this.cc.setPosition(new Vector3(c.x + dx, c.y, c.z + dz));
  }

  teleport(feet: Vector3, heading?: number): void {
    this.cc.setPosition(this.centerFromFeet(feet, this.height));
    this.cc.setVelocity(Vector3.Zero());
    if (heading !== undefined) this.heading = heading;
    // posto em pé acima da água (no píer, saindo do barco em que subiu
    // nadando, v0.24.0): para de nadar; dentro da água, o próximo passo decide
    if (this.swimming && this.water && feet.y > this.water.surface(feet.x, feet.z) + 0.25) this.swimming = false;
  }

  fixedStep(dt: number, intent: MoveIntent): void {
    if (intent.walkToggle) this.walking = !this.walking;
    const c0 = this.cc.getPosition();
    let depth = this.water ? this.water.depth(c0.x, c0.z) : 0;
    // em pé numa estrutura acima da água (píer da marina, beira do cais, v0.24.0):
    // seco. Caindo dela, assim que o pé chega na água, nada.
    if (depth > 0 && !this.swimming && c0.y - this.height / 2 > this.water!.surface(c0.x, c0.z) + 0.25) depth = 0;
    this.waterDepth = depth;
    // com folga: entra nadando a 1,3 m e só volta a andar abaixo de 1,1 m
    let swim = this.swimming ? this.waterDepth > SWIM_DEPTH - 0.2 : this.waterDepth > SWIM_DEPTH;
    // no raso, com o pé já encostado no fundo, volta a andar: nadando ele não
    // sobe a rampa do fundo (na lagoa ficava preso a ~9 m da beira)
    if (swim && this.swimming && this.water && this.waterDepth < SWIM_DEPTH) {
      const bottom = this.water.surface(c0.x, c0.z) - this.waterDepth;
      if (c0.y - this.height / 2 - bottom < 0.25) swim = false;
    }
    if (swim !== this.swimming) {
      this.swimming = swim;
      if (swim) this.setCrouched(false);
    }
    if (this.swimming) return this.swimStep(dt, intent);
    if (intent.crouchToggle) this.setCrouched(!this.crouched);

    const support = this.cc.checkSupport(dt, DOWN);
    if (this.airLock > 0) {
      this.airLock -= dt;
      support.supportedState = CharacterSupportedState.UNSUPPORTED;
    }
    this.grounded = support.supportedState === CharacterSupportedState.SUPPORTED;

    Quaternion.FromEulerAnglesToRef(0, intent.yaw, 0, this.orientation);
    this.forward.set(0, 0, 1).applyRotationQuaternionInPlace(this.orientation);

    const mag = Math.min(1, Math.hypot(intent.move.x, intent.move.y));
    this.sprinting = intent.sprint && !this.crouched && mag > 0.1;
    let speed: number = SPEED.run;
    if (this.crouched) speed = SPEED.crouch;
    else if (this.sprinting) speed = SPEED.sprint;
    else if (this.walking || mag < 0.55) speed = this.walking ? SPEED.walk : SPEED.walk + (SPEED.run - SPEED.walk) * Math.max(0, (mag - 0.2) / 0.35);
    // água pela canela, joelho, cintura: cada vez mais devagar (e sem sprint)
    if (this.waterDepth > 0.25) {
      const wade = Math.min(1, (this.waterDepth - 0.25) / (SWIM_DEPTH - 0.25));
      speed = Math.min(speed, SPEED.run) * (1 - 0.5 * wade);
      this.sprinting = false;
    }
    const scale = mag > 1e-3 ? speed / mag : 0;
    this.desired.set(intent.move.x * scale, 0, intent.move.y * scale).applyRotationQuaternionInPlace(this.orientation);
    if (mag > 0.1) this.heading = Math.atan2(this.desired.x, this.desired.z);

    let jump = intent.jump;
    if (jump && this.crouched) {
      this.setCrouched(false); // pular estando agachado: só levanta
      jump = false;
    }
    const doJump = jump && this.grounded;
    if (doJump) {
      this.airLock = 0.18;
      this.grounded = false;
      support.supportedState = CharacterSupportedState.UNSUPPORTED;
    }
    const velocity = this.nextVelocity(dt, support, doJump);
    this.cc.setVelocity(velocity);
    this.cc.integrate(dt, support, this.gravity);
    if (this.grounded && this.airLock <= 0) this.snapToGround();
  }

  /**
   * Nado: sem gravidade, o corpo boia com o peito na linha d'água e acompanha
   * as ondas (a superfície vem da mesma conta do shader do mar). A água freia
   * (o nadador não para nem arranca de uma vez).
   */
  private swimStep(dt: number, intent: MoveIntent): void {
    this.grounded = false;
    this.airLock = 0;
    Quaternion.FromEulerAnglesToRef(0, intent.yaw, 0, this.orientation);
    this.forward.set(0, 0, 1).applyRotationQuaternionInPlace(this.orientation);
    const mag = Math.min(1, Math.hypot(intent.move.x, intent.move.y));
    this.sprinting = intent.sprint && mag > 0.1;
    const speed = this.sprinting ? SPEED.swimFast : SPEED.swim;
    const scale = mag > 1e-3 ? (speed * Math.min(1, mag * 1.4)) / mag : 0;
    this.desired.set(intent.move.x * scale, 0, intent.move.y * scale).applyRotationQuaternionInPlace(this.orientation);
    if (mag > 0.1) this.heading = Math.atan2(this.desired.x, this.desired.z);
    const c = this.cc.getPosition();
    const feetY = c.y - this.height / 2;
    const cur = this.cc.getVelocity();
    const stroke = Math.min(1, Math.max(0, (Math.hypot(cur.x, cur.z) - 0.3) / 1));
    const surface = this.water!.surface(c.x, c.z);
    // chegando no raso (entre 1,1 e 1,3 m) o pé já toca o fundo: o corpo sobe
    // com o fundo em vez de ser empurrado contra ele (na lagoa ficava preso
    // na rampa do fundo, sem conseguir sair nadando)
    const bottom = surface - this.waterDepth;
    const target = Math.max(surface - (SWIM_DRAFT.idle + (SWIM_DRAFT.stroke - SWIM_DRAFT.idle) * stroke), bottom + 0.05);
    const k = Math.min(1, dt * 2.2);
    const vx = cur.x + (this.desired.x - cur.x) * k;
    const vz = cur.z + (this.desired.z - cur.z) * k;
    // mola até a linha d'água: sobe com a onda, desce no vale
    const vy = Math.max(-2.5, Math.min(2.5, (target - feetY) * 4));
    const support = this.cc.checkSupport(dt, DOWN);
    support.supportedState = CharacterSupportedState.UNSUPPORTED;
    this.cc.setVelocity(new Vector3(vx, vy, vz));
    this.cc.integrate(dt, support, Vector3.ZeroReadOnly);
  }

  /**
   * O detector de apoio do controlador tem folga de alguns centímetros; sem
   * este ajuste o personagem pousa e fica pairando. Vários raios sob a sola
   * usam o ponto mais alto, para não afundar na quina de um meio-fio.
   */
  private snapToGround(): void {
    const c = this.cc.getPosition();
    const half = this.height / 2;
    let highest = -Infinity;
    const r = RADIUS * 0.7;
    for (const [ox, oz] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]] as const) {
      const from = new Vector3(c.x + ox, c.y, c.z + oz);
      if (raycast(this.physics, from, from.add(new Vector3(0, -(half + 0.4), 0)), this.ray)) {
        highest = Math.max(highest, this.ray.hitPointWorld.y);
      }
    }
    if (!Number.isFinite(highest)) return;
    const gap = c.y - half - highest;
    if (gap > 0.03 && gap < 0.38) this.cc.setPosition(new Vector3(c.x, c.y - gap + 0.015, c.z));
  }

  private nextVelocity(dt: number, support: CharacterSurfaceInfo, jump: boolean): Vector3 {
    const current = this.cc.getVelocity();
    if (jump) {
      const u = Math.sqrt(2 * this.gravity.length() * JUMP_HEIGHT);
      return current.add(UP.scale(u - current.dot(UP)));
    }
    if (!this.grounded) {
      // controle aéreo limitado: mistura a velocidade atual com a desejada
      const horiz = current.multiplyByFloats(1, 0, 1);
      const desiredAir = horiz.scale(1 - SPEED.air).addInPlace(this.desired.scale(SPEED.air));
      const out = this.cc.calculateMovement(dt, this.forward, UP, current, Vector3.ZeroReadOnly, desiredAir, UP);
      out.addInPlace(UP.scale(-out.dot(UP)));
      out.addInPlace(UP.scale(current.dot(UP)));
      out.addInPlace(this.gravity.scale(dt));
      return out;
    }
    let out = this.cc.calculateMovement(dt, this.forward, support.averageSurfaceNormal, current, support.averageSurfaceVelocity, this.desired, UP);
    // reprojeta no plano horizontal para não "decolar" ao subir rampas
    out.subtractInPlace(support.averageSurfaceVelocity);
    if (out.dot(UP) > 1e-3) {
      const len = out.length();
      out.normalizeFromLength(len);
      const horiz = len / support.averageSurfaceNormal.dot(UP);
      out = support.averageSurfaceNormal.cross(out).cross(UP).scale(horiz);
    }
    out.addInPlace(support.averageSurfaceVelocity);
    return out;
  }

  private setCrouched(value: boolean): void {
    if (value === this.crouched) return;
    this.crouched = value;
    this.cc.setShapeOptions({ capsuleHeight: this.height, capsuleRadius: RADIUS }, true);
    this.cc.shape.filterMembershipMask = this.driving ? 0 : MASK.character;
  }

  private centerFromFeet(feet: Vector3, height: number): Vector3 {
    return new Vector3(feet.x, feet.y + height / 2 + 0.02, feet.z);
  }
}
