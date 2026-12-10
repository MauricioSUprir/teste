import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { CreateCapsule } from "@babylonjs/core/Meshes/Builders/capsuleBuilder";
import { CreateSphere } from "@babylonjs/core/Meshes/Builders/sphereBuilder";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";
import { clamp, damp, dampAngle } from "../core/math";

export interface AvatarPose {
  speed: number;
  grounded: boolean;
  crouched: boolean;
  verticalSpeed: number;
  /** Nadando (o corpo de cápsulas só boia; o corpo com esqueleto nada). */
  swimming?: boolean;
}

/**
 * Corpo PROVISÓRIO do protagonista: bonecos de cápsulas com animação
 * procedural (passada, braços, agachar, pulo). Será substituído por um modelo
 * com esqueleto e animações reais quando o protagonista for aprovado.
 */
export class Avatar {
  readonly root: TransformNode;
  readonly meshes: Mesh[] = [];
  private readonly hips: TransformNode;
  private readonly torso: TransformNode;
  private readonly legs: Array<{ hip: TransformNode; knee: TransformNode }> = [];
  private readonly arms: Array<{ shoulder: TransformNode; elbow: TransformNode }> = [];
  private phase = 0;
  private time = 0;
  private visible = true;
  yaw = 0;

  constructor(scene: Scene) {
    const mat = (name: string, c: Color3, r = 0.7) => {
      const m = new PBRMaterial(name, scene);
      m.albedoColor = c;
      m.metallic = 0;
      m.roughness = r;
      return m;
    };
    const skin = mat("pele", new Color3(0.56, 0.38, 0.27), 0.6);
    const shirt = mat("camisa", Color3.FromHexString("#39B879"), 0.8);
    const shorts = mat("bermuda", new Color3(0.08, 0.1, 0.12), 0.85);
    const shoe = mat("tenis", new Color3(0.92, 0.92, 0.9), 0.6);
    const hair = mat("cabelo", new Color3(0.05, 0.04, 0.035), 0.75);

    const node = (name: string, parent: TransformNode, x: number, y: number, z: number) => {
      const n = new TransformNode(name, scene);
      n.parent = parent;
      n.position.set(x, y, z);
      return n;
    };
    const add = (m: Mesh, parent: TransformNode, y: number, material: PBRMaterial, z = 0) => {
      m.parent = parent;
      m.position.set(0, y, z);
      m.material = material;
      m.isPickable = false;
      this.meshes.push(m);
      return m;
    };

    this.root = new TransformNode("protagonista", scene);
    this.hips = node("quadril", this.root, 0, 0.95, 0);
    this.torso = node("tronco", this.hips, 0, 0.02, 0);
    add(CreateCapsule("torso", { height: 0.62, radius: 0.17, tessellation: 12 }, scene), this.torso, 0.31, shirt);
    add(CreateCapsule("pescoco", { height: 0.16, radius: 0.055, tessellation: 8 }, scene), this.torso, 0.64, skin);
    const head = node("cabeca", this.torso, 0, 0.8, 0);
    add(CreateSphere("cabeca", { diameter: 0.24, segments: 12 }, scene), head, 0, skin);
    const hairMesh = add(CreateSphere("cabelo", { diameter: 0.255, segments: 12, slice: 0.55 }, scene), head, 0.012, hair, -0.008);
    hairMesh.rotation.x = 0.15;

    for (const side of [-1, 1]) {
      const shoulder = node(`ombro${side}`, this.torso, side * 0.23, 0.56, 0);
      add(CreateCapsule("braco", { height: 0.32, radius: 0.052, tessellation: 8 }, scene), shoulder, -0.15, skin);
      const elbow = node(`cotovelo${side}`, shoulder, 0, -0.3, 0);
      add(CreateCapsule("antebraco", { height: 0.3, radius: 0.045, tessellation: 8 }, scene), elbow, -0.14, skin);
      add(CreateSphere("mao", { diameter: 0.09, segments: 6 }, scene), elbow, -0.31, skin);
      this.arms.push({ shoulder, elbow });

      const hip = node(`perna${side}`, this.hips, side * 0.1, -0.02, 0);
      add(CreateCapsule("coxa", { height: 0.48, radius: 0.08, tessellation: 10 }, scene), hip, -0.22, shorts);
      const knee = node(`joelho${side}`, hip, 0, -0.45, 0);
      add(CreateCapsule("canela", { height: 0.46, radius: 0.058, tessellation: 8 }, scene), knee, -0.22, skin);
      add(CreateBox("pe", { width: 0.1, height: 0.07, depth: 0.25 }, scene), knee, -0.47, shoe, 0.05);
      this.legs.push({ hip, knee });
    }
  }

  setVisible(v: boolean): void {
    if (v === this.visible) return;
    this.visible = v;
    for (const m of this.meshes) m.isVisible = v;
  }

  /** Atualiza a pose a partir do estado físico. `targetYaw` = para onde o corpo deve virar. */
  /** Na moto: o boneco de cápsulas só aparece sentado (sem animação). */
  ride(_dt: number): void {
    this.setVisible(true);
  }

  update(dt: number, pose: AvatarPose, targetYaw: number): void {
    this.time += dt;
    this.yaw = dampAngle(this.yaw, targetYaw, pose.speed > 0.3 ? 12 : 6, dt);
    this.root.rotation.y = this.yaw;

    const speed = pose.grounded ? pose.speed : 0;
    const stride = 1.1 + clamp(speed / 7, 0, 1) * 1.3;
    this.phase += (speed / stride) * Math.PI * 2 * dt;
    const amp = clamp(speed / 4.3, 0, 1.15) * (pose.crouched ? 0.45 : 0.62);
    const sin = Math.sin(this.phase);

    let hipY = 0.95 + Math.abs(Math.cos(this.phase)) * 0.035 * amp;
    let lean = clamp(speed / 7.2, 0, 1) * 0.22;
    const breathe = Math.sin(this.time * 1.8) * 0.012;

    const target = { hip: [0, 0], knee: [0, 0], shoulder: [0, 0], elbow: [0, 0] };
    for (let i = 0; i < 2; i++) {
      const s = i === 0 ? sin : -sin;
      target.hip[i] = -s * amp;
      target.knee[i] = Math.max(0, Math.sin(this.phase + (i === 0 ? 0 : Math.PI) - 0.9)) * amp * 1.5 + 0.05;
      target.shoulder[i] = s * amp * 0.9;
      target.elbow[i] = -(0.25 + amp * 0.7);
    }
    if (pose.crouched) {
      hipY = 0.62;
      lean = 0.35;
      for (let i = 0; i < 2; i++) {
        target.hip[i] = target.hip[i]! * 0.6 - 1.05;
        target.knee[i] = 1.6 + target.knee[i]! * 0.3;
        target.elbow[i] = -0.9;
      }
    }
    if (!pose.grounded) {
      const rising = pose.verticalSpeed > 0;
      for (let i = 0; i < 2; i++) {
        target.hip[i] = i === 0 ? -0.55 : 0.15;
        target.knee[i] = i === 0 ? 0.9 : 0.5;
        target.shoulder[i] = rising ? -0.6 : -0.2;
        target.elbow[i] = -0.5;
      }
      lean = 0.05;
    }

    const k = 16;
    this.hips.position.y = damp(this.hips.position.y, hipY, k, dt);
    this.torso.rotation.x = damp(this.torso.rotation.x, lean, 8, dt);
    this.torso.scaling.y = 1 + breathe;
    for (let i = 0; i < 2; i++) {
      const leg = this.legs[i]!;
      const arm = this.arms[i]!;
      leg.hip.rotation.x = damp(leg.hip.rotation.x, target.hip[i]!, k, dt);
      leg.knee.rotation.x = damp(leg.knee.rotation.x, target.knee[i]!, k, dt);
      arm.shoulder.rotation.x = damp(arm.shoulder.rotation.x, target.shoulder[i]!, k, dt);
      arm.shoulder.rotation.z = (i === 0 ? 1 : -1) * 0.08;
      arm.elbow.rotation.x = damp(arm.elbow.rotation.x, target.elbow[i]!, k, dt);
    }
  }
}
