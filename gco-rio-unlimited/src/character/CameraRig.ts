import { FreeCamera } from "@babylonjs/core/Cameras/freeCamera";
import { Camera } from "@babylonjs/core/Cameras/camera";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Scene } from "@babylonjs/core/scene";
import type { PhysicsEngine } from "@babylonjs/core/Physics/v2/physicsEngine";
import { PhysicsRaycastResult, raycast } from "../physics/Physics";
import { clamp, damp, lerp, smoothstep } from "../core/math";
import type { CameraMode } from "../core/events";
import type { Vec2 } from "../platform/input/bindings";

export interface CameraTarget {
  feet: Vector3;
  eyeHeight: number;
  sprinting: boolean;
}

const TP_DISTANCE = 3.9;
const TP_SHOULDER = 0.5;
const TP_PITCH = { min: -0.85, max: 1.2 };
const FP_PITCH = { min: -1.45, max: 1.45 };
const BLEND_TIME = 0.35;

/**
 * Câmera em terceira e primeira pessoa com transição suave. Em terceira
 * pessoa, um raio físico impede que a câmera atravesse paredes.
 */
export class CameraRig {
  readonly camera: FreeCamera;
  mode: CameraMode;
  yaw: number;
  pitch = 0.16;
  private blend: number;
  private distance = TP_DISTANCE;
  private readonly pivot = new Vector3();
  private pivotInit = false;
  private readonly ray = new PhysicsRaycastResult();
  private fov = 0.9;

  /** Motor de física para o raio anticolisão (definido quando a física termina de carregar). */
  physics: PhysicsEngine | null = null;

  constructor(scene: Scene, mode: CameraMode, yaw: number) {
    this.camera = new FreeCamera("camera", new Vector3(0, 2, -5), scene);
    this.camera.inputs.clear();
    this.camera.rotationQuaternion = null as never;
    this.camera.minZ = 0.08;
    this.mode = mode;
    this.yaw = yaw;
    this.blend = mode === "first" ? 1 : 0;
    scene.activeCamera = this.camera;
  }

  toggle(): CameraMode {
    this.mode = this.mode === "third" ? "first" : "third";
    return this.mode;
  }

  /** Mistura 0 = terceira pessoa, 1 = primeira pessoa (com suavização). */
  get firstPersonAmount(): number {
    return smoothstep(0, 1, this.blend);
  }

  update(dt: number, look: Vec2, t: CameraTarget): void {
    this.yaw += look.x;
    const lim = this.mode === "first" ? FP_PITCH : TP_PITCH;
    this.pitch = clamp(this.pitch + look.y, lim.min, lim.max);

    const goal = this.mode === "first" ? 1 : 0;
    const step = dt / BLEND_TIME;
    this.blend = goal > this.blend ? Math.min(goal, this.blend + step) : Math.max(goal, this.blend - step);
    const e = this.firstPersonAmount;

    const cp = Math.cos(this.pitch);
    const fwd = new Vector3(Math.sin(this.yaw) * cp, -Math.sin(this.pitch), Math.cos(this.yaw) * cp);
    const right = new Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));

    // pivô suavizado (evita tremores de degraus e do passo fixo da física)
    const eye = t.feet.add(new Vector3(0, t.eyeHeight, 0));
    const tpPivotTarget = t.feet.add(new Vector3(0, t.eyeHeight - 0.12, 0));
    if (!this.pivotInit) {
      this.pivot.copyFrom(tpPivotTarget);
      this.pivotInit = true;
    }
    this.pivot.x = damp(this.pivot.x, tpPivotTarget.x, 25, dt);
    this.pivot.z = damp(this.pivot.z, tpPivotTarget.z, 25, dt);
    this.pivot.y = damp(this.pivot.y, tpPivotTarget.y, 12, dt);

    // celular em pé (retrato): campo de visão fixo na horizontal e câmera mais afastada
    const portrait = this.camera.getEngine().getAspectRatio(this.camera) < 1;
    this.camera.fovMode = portrait ? Camera.FOVMODE_HORIZONTAL_FIXED : Camera.FOVMODE_VERTICAL_FIXED;
    const baseDistance = portrait ? TP_DISTANCE * 1.25 : TP_DISTANCE;
    const shoulder = this.pivot.add(right.scale(portrait ? 0 : TP_SHOULDER));
    const wanted = shoulder.subtract(fwd.scale(baseDistance));
    let allowed = baseDistance;
    if (e < 0.99 && this.physics && raycast(this.physics, shoulder, wanted, this.ray)) {
      allowed = Math.max(0.35, Vector3.Distance(shoulder, this.ray.hitPointWorld) - 0.25);
    }
    this.distance = allowed < this.distance ? allowed : damp(this.distance, allowed, 4, dt);
    const tpPos = shoulder.subtract(fwd.scale(this.distance));
    const fpPos = eye.add(new Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw)).scale(0.1));

    this.camera.position.copyFrom(Vector3.Lerp(tpPos, fpPos, e));
    this.camera.rotation.set(this.pitch, this.yaw, 0);
    const targetFov = (portrait ? lerp(1.2, 1.3, e) : lerp(0.88, 1.02, e)) + (t.sprinting ? 0.07 : 0);
    this.fov = damp(this.fov, targetFov, 6, dt);
    this.camera.fov = this.fov;
    // plano próximo o mais distante possível: melhora a precisão de profundidade
    this.camera.minZ = lerp(0.25, 0.08, e);
  }
}
