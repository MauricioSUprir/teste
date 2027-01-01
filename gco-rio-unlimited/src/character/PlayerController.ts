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

export const SPEED = { walk: 1.7, run: 4.3, sprint: 7.2, crouch: 1.5, air: 0.35 } as const;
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

  teleport(feet: Vector3, heading?: number): void {
    this.cc.setPosition(this.centerFromFeet(feet, this.height));
    this.cc.setVelocity(Vector3.Zero());
    if (heading !== undefined) this.heading = heading;
  }

  fixedStep(dt: number, intent: MoveIntent): void {
    if (intent.walkToggle) this.walking = !this.walking;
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
    this.cc.shape.filterMembershipMask = MASK.character;
  }

  private centerFromFeet(feet: Vector3, height: number): Vector3 {
    return new Vector3(feet.x, feet.y + height / 2 + 0.02, feet.z);
  }
}
