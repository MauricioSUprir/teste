import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { PhysicsEngine } from "@babylonjs/core/Physics/v2/physicsEngine";
import { PhysicsRaycastResult } from "@babylonjs/core/Physics/physicsRaycastResult";
import type { PhysicsBody } from "@babylonjs/core/Physics/v2/physicsBody";
import type { EventBus } from "../core/EventBus";
import type { GameEvents } from "../core/events";
import { MASK } from "../physics/Physics";
import type { AmbientAudio } from "../audio/AmbientAudio";
import { type WeaponSpec, damageAt, isHeadshot, rayCapsule, spreadDir } from "./ballistics";
import type { CombatEffects } from "./effects";

/** "amigo": outro jogador do online (v0.30.0). */
export type TargetKind = "pessoa" | "policial" | "jogador" | "amigo";

/** Algo que pode levar tiro ou soco (pessoa, policial, jogador). */
export interface Target {
  readonly id: string;
  readonly kind: TargetKind;
  /** Pés (origem da cápsula). */
  readonly feet: Vector3;
  readonly height: number;
  readonly radius: number;
  readonly alive: boolean;
  damage(amount: number, from: Vector3, info: { head: boolean; byPlayer: boolean; weapon: WeaponSpec["id"] | "carro" | "explosao" }): void;
}

export interface ShotResult {
  target: Target | null;
  point: Vector3;
  distance: number;
  head: boolean;
}

/**
 * Tiros e golpes: acha o alvo (cápsulas das pessoas contra o cenário e os
 * carros), aplica o dano, mostra os efeitos, toca o som e avisa a cidade
 * (pedestres fogem, a polícia fica sabendo).
 */
export class CombatSystem {
  readonly targets = new Map<string, Target>();
  private readonly ray = new PhysicsRaycastResult();
  /** Bala que acertou um corpo do cenário ou um carro (a cidade estraga a lataria). */
  onBodyHit: ((body: PhysicsBody, point: Vector3, byPlayer: boolean) => void) | null = null;

  constructor(
    private readonly physics: PhysicsEngine,
    private readonly effects: CombatEffects,
    private readonly audio: AmbientAudio,
    private readonly bus: EventBus<GameEvents>,
    private readonly listener: () => Vector3,
  ) {}

  add(t: Target): void {
    this.targets.set(t.id, t);
  }

  remove(id: string): void {
    this.targets.delete(id);
  }

  /** Disparo de arma de fogo a partir de `origin` na direção `dir` (normalizada). */
  fire(origin: Vector3, dir: Vector3, w: WeaponSpec, opts: { byPlayer: boolean; shooterId: string; spread: number; rnd: () => number; muzzle?: Vector3 }): ShotResult {
    const d = spreadDir(dir, opts.spread, opts.rnd(), opts.rnd());
    const aim = new Vector3(d.x, d.y, d.z);
    const end = origin.add(aim.scale(w.range));
    this.physics.raycastToRef(origin, end, this.ray, { collideWith: MASK.world | MASK.vehicle });
    let best = this.ray.hasHit ? Vector3.Distance(origin, this.ray.hitPointWorld) : w.range;
    let target: Target | null = null;
    for (const t of this.targets.values()) {
      if (!t.alive || t.id === opts.shooterId) continue;
      const hit = rayCapsule(origin, aim, t.feet, t.height, t.radius, best);
      if (hit !== null && hit < best) {
        best = hit;
        target = t;
      }
    }
    const point = origin.add(aim.scale(best));
    const head = !!target && isHeadshot(point.y, target.feet.y, target.height);
    if (target) target.damage(damageAt(w, best, head), origin, { head, byPlayer: opts.byPlayer, weapon: w.id });
    this.effects.shot(opts.muzzle ?? origin, point);
    if (target) this.effects.blood.wound(point, aim, target.feet.y, head ? 1.25 : 1);
    else if (this.ray.hasHit) {
      this.effects.impact(point);
      if (this.ray.body) this.onBodyHit?.(this.ray.body, point, opts.byPlayer);
    }
    this.audio.gunshot(Vector3.Distance(this.listener(), origin));
    this.bus.emit("combat:shot", { x: origin.x, y: origin.y, z: origin.z, byPlayer: opts.byPlayer });
    return { target, point, distance: best, head };
  }

  /** Soco: o alvo mais próximo à frente, dentro do alcance. */
  punch(feet: Vector3, yaw: number, w: WeaponSpec, opts: { byPlayer: boolean; shooterId: string }): Target | null {
    const fx = Math.sin(yaw);
    const fz = Math.cos(yaw);
    let best: Target | null = null;
    let bd = w.range + 0.4;
    for (const t of this.targets.values()) {
      if (!t.alive || t.id === opts.shooterId) continue;
      const dx = t.feet.x - feet.x;
      const dz = t.feet.z - feet.z;
      const dist = Math.hypot(dx, dz);
      if (dist > bd || Math.abs(t.feet.y - feet.y) > 1) continue;
      if (dist > 0.2 && (dx * fx + dz * fz) / dist < 0.5) continue;
      bd = dist;
      best = t;
    }
    if (best) {
      best.damage(w.damage, feet, { head: false, byPlayer: opts.byPlayer, weapon: w.id });
      // um pouco de sangue (nariz, boca) na direção do golpe
      const at = best.feet.add(new Vector3(0, best.height * 0.88, 0));
      this.effects.blood.punch(at, new Vector3(fx, 0, fz), best.feet.y);
      this.audio.punch();
      this.bus.emit("combat:melee", { x: feet.x, y: feet.y, z: feet.z, byPlayer: opts.byPlayer });
    }
    return best;
  }
}
