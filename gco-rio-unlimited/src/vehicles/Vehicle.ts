import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import type { InstancedMesh } from "@babylonjs/core/Meshes/instancedMesh";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import { Color4 } from "@babylonjs/core/Maths/math.color";
import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import { PhysicsBody } from "@babylonjs/core/Physics/v2/physicsBody";
import { PhysicsShapeBox, PhysicsShapeContainer } from "@babylonjs/core/Physics/v2/physicsShape";
import { PhysicsMotionType } from "@babylonjs/core/Physics/v2/IPhysicsEnginePlugin";
import { PhysicsRaycastResult } from "@babylonjs/core/Physics/physicsRaycastResult";
import type { PhysicsEngine } from "@babylonjs/core/Physics/v2/physicsEngine";
import type { Scene } from "@babylonjs/core/scene";
import { MASK } from "../physics/Physics";
import { profileAt, type CarSpec } from "./specs";
import { type CarMasters, wheelMounts } from "./carModel";
import {
  type SuspensionParams,
  dragForce,
  engineForce,
  gearAndRpm,
  PEAK_SLIP,
  maxSteer,
  reverseForce,
  suspensionFor,
  suspensionForce,
  tireForces,
} from "./dynamics";

export interface DriveInput {
  /** -1 (freio/ré) a 1 (acelerar). */
  throttle: number;
  /** -1 (esquerda) a 1 (direita). */
  steer: number;
  handbrake: boolean;
}

const NO_INPUT: Readonly<DriveInput> = { throttle: 0, steer: 0, handbrake: false };

interface Wheel {
  mount: Vector3; // espaço do carro, no topo do curso da suspensão
  front: boolean;
  left: boolean;
  steerNode: TransformNode;
  spinNode: TransformNode;
  compression: number;
  contact: boolean;
  fz: number;
  spin: number;
  spinSpeed: number;
  /** Distância do centro da roda abaixo do ponto de fixação (visual). */
  drop: number;
  /** Ponto de fixação no mundo, no último passo. */
  from: Vector3;
}


/**
 * Um carro: corpo rígido no Havok sustentado por quatro "rodas de raio"
 * (suspensão por raios), com pneus, motor, freios, freio de mão e direção.
 *
 * Parado e longe do jogador, o carro fica "estacionado" (corpo cinemático, sem
 * custo de simulação); perto do carro do jogador ou dirigido, vira dinâmico.
 */
export class Vehicle {
  readonly root: TransformNode;
  readonly body: PhysicsBody;
  readonly spec: CarSpec;
  readonly wheels: Wheel[] = [];
  readonly susp: SuspensionParams;
  readonly input: DriveInput = { throttle: 0, steer: 0, handbrake: false };
  /** Velocidade ao longo do carro (m/s, + para a frente). */
  speed = 0;
  steerAngle = 0;
  /** Aderência do asfalto (1 seco; menor com a pista molhada). */
  static roadGrip = 1;
  braking = false;
  reversing = false;
  dynamic = false;
  driven = false;
  /** Dirigido pela IA (trânsito ou polícia): a física não acorda o carro. */
  ai = false;
  /**
   * Motorista da IA dirigindo pela física (viatura perseguindo): comandos como
   * os do jogador. Com ele, o carro fica sempre simulado.
   */
  pilot: DriveInput | null = null;
  /** Reforço do motor (potência e velocidade máxima), usado pela viatura. */
  power = 1;
  top = 1;
  /** Quanto o teto aponta para cima (1 de pé, 0 de lado, negativo virado). */
  upY = 1;
  gear = 1;
  rpm = 850;
  /** pneus escorregando (0 a 1): cantada de pneu e marcas */
  skid = 0;
  /** Só para testes: desliga as forças dos pneus / registra as forças de cada roda. */
  debugNoTires = false;
  debugEnabled = false;
  /** Diagnóstico do último passo (testes): ponto e forças de cada roda. */
  readonly debug: Array<{ at: number[]; fx: number; fy: number; fz: number; vLat: number; vLong: number }> = [];
  private readonly cgY: number;
  private readonly massProps: { mass: number; centerOfMass: Vector3; inertia: Vector3; inertiaOrientation: Quaternion };
  private readonly mountY: number;
  private readonly instances: InstancedMesh[] = [];
  private readonly headGlow: InstancedMesh;
  private readonly tailGlow: InstancedMesh;
  private readonly ray = new PhysicsRaycastResult();
  // temporários
  private readonly tmpV = new Vector3();
  private readonly tmpW = new Vector3();
  private readonly fwd = new Vector3();
  private readonly right = new Vector3();
  private readonly up = new Vector3();
  private readonly com = new Vector3();

  constructor(
    readonly id: string,
    scene: Scene,
    masters: CarMasters,
    color: readonly [number, number, number],
    position: Vector3,
    yaw: number,
  ) {
    const spec = masters.spec;
    this.spec = spec;
    this.paintColor = [color[0], color[1], color[2]];
    this.susp = suspensionFor(spec);
    this.root = new TransformNode(`carro-${id}`, scene);
    this.root.position.copyFrom(position);
    this.root.rotationQuaternion = Quaternion.RotationYawPitchRoll(yaw, 0, 0);

    // ---- visual: instâncias das peças do modelo ----
    for (const m of masters.body) {
      const inst = m.createInstance(`${m.name}-${id}`);
      inst.parent = this.root;
      inst.isPickable = false;
      if (m === masters.paint) {
        inst.instancedBuffers.color = new Color4(color[0], color[1], color[2], 1);
        this.paintInst = inst;
      }
      this.instances.push(inst);
    }
    this.headGlow = this.glow(masters.headGlow);
    this.tailGlow = this.glow(masters.tailGlow);

    this.mountY = spec.wheelRadius + this.susp.travel;
    for (const [i, base] of wheelMounts(spec).entries()) {
      const left = base.x < 0;
      const steerNode = new TransformNode(`roda-${id}-${i}`, scene);
      steerNode.parent = this.root;
      steerNode.position.set(base.x, spec.wheelRadius, base.z);
      const side = new TransformNode(`roda-lado-${id}-${i}`, scene);
      side.parent = steerNode;
      if (left) side.rotation.y = Math.PI; // a face do aro sempre para fora
      const spinNode = new TransformNode(`roda-giro-${id}-${i}`, scene);
      spinNode.parent = side;
      for (const m of [masters.tire, masters.rim]) {
        const inst = m.createInstance(`${m.name}-${id}-${i}`);
        inst.parent = spinNode;
        inst.isPickable = false;
        this.instances.push(inst);
      }
      this.wheels.push({
        mount: new Vector3(base.x, this.mountY, base.z),
        front: base.z > 0,
        left,
        steerNode,
        spinNode,
        compression: this.susp.rest,
        contact: true,
        fz: (spec.mass * 9.81) / 4,
        spin: 0,
        spinSpeed: 0,
        drop: this.susp.travel,
        from: new Vector3(),
      });
    }

    // ---- física: caixa da carroceria + caixa do habitáculo ----
    const belt = profileAt(spec.profile.belt, 0.5);
    const roof = profileAt(spec.profile.roof, 0.4);
    const container = new PhysicsShapeContainer(scene);
    const lowH = belt - spec.clearance - 0.06;
    container.addChild(
      new PhysicsShapeBox(Vector3.Zero(), Quaternion.Identity(), new Vector3(spec.width * 0.96, lowH, spec.length * 0.96), scene),
      new Vector3(0, spec.clearance + 0.06 + lowH / 2, 0),
    );
    container.addChild(
      new PhysicsShapeBox(Vector3.Zero(), Quaternion.Identity(), new Vector3(spec.width * 0.8, (roof - belt) * 0.9, spec.length * 0.42), scene),
      new Vector3(0, belt + ((roof - belt) * 0.9) / 2, -spec.length * 0.04),
    );
    container.filterMembershipMask = MASK.vehicle;
    this.body = new PhysicsBody(this.root, PhysicsMotionType.ANIMATED, false, scene);
    this.body.shape = container;
    this.cgY = spec.clearance + 0.36;
    const m = spec.mass;
    const [w, h, l] = [spec.width, 1.1, spec.length];
    this.massProps = {
      mass: m,
      centerOfMass: new Vector3(0, this.cgY, 0.06),
      // caixa equivalente (um pouco abaixo da caixa cheia: massa concentrada no
      // meio). O Havok recebe a inércia POR UNIDADE DE MASSA (sem multiplicar por m).
      inertia: new Vector3((h * h + l * l) / 12, (w * w + l * l) / 12, (w * w + h * h) / 12).scale(0.8),
      inertiaOrientation: Quaternion.Identity(),
    };
    this.body.setMassProperties(this.massProps);
    this.body.setLinearDamping(0.02);
    this.body.setAngularDamping(0.12);
    this.body.disablePreStep = false;
    this.updateWheelVisuals(0);
  }

  private glow(master: Mesh): InstancedMesh {
    const g = master.createInstance(`${master.name}-${this.id}`);
    g.parent = this.root;
    g.isPickable = false;
    g.setEnabled(false);
    return g;
  }

  get position(): Vector3 {
    return this.root.position;
  }

  /** Cor da pintura (a oficina troca; a garagem guarda). */
  get color(): [number, number, number] {
    return [...this.paintColor];
  }

  setColor(c: readonly [number, number, number]): void {
    this.paintColor = [c[0], c[1], c[2]];
    if (this.paintInst) this.paintInst.instancedBuffers.color = new Color4(c[0], c[1], c[2], 1);
  }
  private paintInst: InstancedMesh | null = null;
  private paintColor: [number, number, number];

  /** Direção do carro no plano (yaw, rad). */
  get yaw(): number {
    const q = this.root.rotationQuaternion!;
    const f = new Vector3(0, 0, 1).applyRotationQuaternionInPlace(q);
    return Math.atan2(f.x, f.z);
  }

  get kmh(): number {
    return Math.abs(this.speed) * 3.6;
  }

  /** Liga a simulação (dirigido ou perto do carro do jogador) ou estaciona. */
  setDynamic(on: boolean): void {
    if (on === this.dynamic) return;
    this.dynamic = on;
    this.body.disablePreStep = on;
    this.body.setMotionType(on ? PhysicsMotionType.DYNAMIC : PhysicsMotionType.ANIMATED);
    if (on) {
      // o Havok não guarda massa e inércia ao passar de cinemático para dinâmico
      this.body.setMassProperties(this.massProps);
      this.body.setLinearVelocity(Vector3.Zero());
      this.body.setAngularVelocity(Vector3.Zero());
    }
  }

  /** Põe o carro (já dinâmico) andando para a frente a `speed` m/s (a IA passa o volante para a física). */
  setForwardSpeed(speed: number): void {
    const f = new Vector3(0, 0, 1).applyRotationQuaternionInPlace(this.root.rotationQuaternion!);
    this.body.setLinearVelocity(f.scaleInPlace(speed));
    this.speed = speed;
  }

  /** Luzes do carro dirigido: faróis à noite e lanternas mais fortes ao frear. */
  setLights(headlights: boolean): void {
    // carro com alguém dirigindo (jogador ou trânsito) acende os faróis à noite
    const occupied = this.driven || this.ai || !!this.pilot;
    this.headGlow.setEnabled(occupied && headlights);
    this.tailGlow.setEnabled(occupied && (headlights || this.braking));
  }

  /** Tempo de cabeça para baixo (ou de lado) parado: depois de um tempo o carro se desvira. */
  private flippedFor = 0;

  /** Coloca o carro de pé, no mesmo lugar e direção, um pouco acima do chão. */
  private unflip(): void {
    const yaw = this.yaw;
    this.root.position.y += 0.6;
    this.root.rotationQuaternion = Quaternion.RotationYawPitchRoll(yaw, 0, 0);
    this.body.disablePreStep = false;
    this.body.setLinearVelocity(Vector3.Zero());
    this.body.setAngularVelocity(Vector3.Zero());
    // o nó manda a nova pose para a física no próximo passo; depois a física volta a mandar
    this.poseSteps = 2;
    this.flippedFor = 0;
  }
  private poseSteps = 0;

  /** Leva o carro, parado, para outro ponto (testes). */
  /** Leva o carro parado para (x, z); `y` é a altura do chão ali (padrão: rua da cidade). */
  teleport(x: number, z: number, yaw: number, y = 0): void {
    this.root.position.set(x, y + 0.3, z);
    this.root.rotationQuaternion = Quaternion.RotationYawPitchRoll(yaw, 0, 0);
    this.speed = 0;
    this.body.disablePreStep = false;
    this.body.setLinearVelocity(Vector3.Zero());
    this.body.setAngularVelocity(Vector3.Zero());
    this.poseSteps = 2;
  }

  /** Um passo de física (antes do passo do Havok). */
  fixedStep(dt: number, physics: PhysicsEngine): void {
    if (!this.dynamic) return;
    const body = this.body;
    if (this.poseSteps > 0 && --this.poseSteps === 0) body.disablePreStep = true;
    this.root.computeWorldMatrix(true);
    const q = this.root.rotationQuaternion!;
    this.fwd.set(0, 0, 1).applyRotationQuaternionInPlace(q);
    this.right.set(1, 0, 0).applyRotationQuaternionInPlace(q);
    this.up.set(0, 1, 0).applyRotationQuaternionInPlace(q);
    const lin = body.getLinearVelocity();
    const ang = body.getAngularVelocity();
    this.upY = this.up.y;
    if (this.driven && this.up.y < 0.35 && lin.length() < 2.5) {
      this.flippedFor += dt;
      if (this.flippedFor > 2.5) this.unflip();
    } else this.flippedFor = 0;
    body.getObjectCenterWorldToRef(this.com);
    this.speed = Vector3.Dot(lin, this.fwd);

    // ---- comandos: acelerar, frear, ré ----
    const ctl = this.driven || !!this.pilot;
    const inp = this.driven ? this.input : (this.pilot ?? NO_INPUT);
    let drive = 0;
    let brake = 0;
    this.braking = false;
    if (inp.throttle > 0.05) {
      if (this.speed < -0.8) {
        brake = inp.throttle; // indo de ré e acelerou: freia primeiro
        this.braking = true;
      } else drive = engineForce(this.spec, inp.throttle, this.speed, this.power, this.top);
      this.reversing = false;
    } else if (inp.throttle < -0.05) {
      if (this.speed > 0.8 && !this.reversing) {
        brake = -inp.throttle;
        this.braking = true;
      } else {
        this.reversing = true;
        drive = reverseForce(this.spec, -inp.throttle, this.speed);
      }
    } else if (!ctl || Math.abs(this.speed) < 0.4) {
      brake = ctl ? 0.25 : 1; // carro sem motorista: freio de estacionamento
    } else {
      brake = 0.06; // freio motor: sem acelerar, o carro perde velocidade aos poucos
    }
    const target = inp.steer * maxSteer(this.speed);
    const rate = Math.abs(target) < Math.abs(this.steerAngle) ? 3.2 : 2.2;
    this.steerAngle += Math.max(-rate * dt, Math.min(rate * dt, target - this.steerAngle));
    const geo = gearAndRpm(this.spec, this.speed);
    this.gear = geo.gear;
    this.rpm = geo.rpm;

    // ---- suspensão: um raio por roda ----
    const maxLen = this.mountY + this.susp.rest + 0.05;
    for (const w of this.wheels) {
      const from = Vector3.TransformCoordinatesToRef(w.mount, this.root.getWorldMatrix(), w.from);
      const to = from.add(this.up.scale(-maxLen));
      physics.raycastToRef(from, to, this.ray, { collideWith: MASK.world });
      const prev = w.compression;
      if (this.ray.hasHit) {
        const dist = Vector3.Distance(from, this.ray.hitPointWorld);
        w.compression = this.mountY + this.susp.rest - dist;
        w.contact = w.compression > 0;
        w.drop = Math.max(0, dist - this.spec.wheelRadius);
      } else {
        w.compression = 0;
        w.contact = false;
        w.drop = this.susp.travel + this.susp.rest;
      }
      const comprSpeed = (w.compression - prev) / dt;
      w.fz = w.contact ? suspensionForce(w.compression, comprSpeed, this.susp) : 0;
    }
    // barras estabilizadoras: seguram a rolagem da carroceria nas curvas
    for (const [a, b] of [[0, 1], [2, 3]] as const) {
      const wa = this.wheels[a]!;
      const wb = this.wheels[b]!;
      const f = (wa.compression - wb.compression) * this.susp.antiRoll;
      if (wa.contact) wa.fz = Math.max(0, wa.fz + f);
      if (wb.contact) wb.fz = Math.max(0, wb.fz - f);
    }

    // ---- pneus ----
    const driven = this.wheels.filter((w) => (this.spec.drive === "all" ? true : w.front) && w.contact);
    const drivePerWheel = driven.length ? drive / driven.length : 0;
    const brakeMax = this.spec.mass * 9.81 * 0.95;
    let slip = 0;
    for (const w of this.wheels) {
      // centro da roda: abaixo do ponto de fixação, no fim do raio
      const p = w.from.subtract(this.up.scale(w.drop));
      if (!w.contact) {
        w.spinSpeed *= 0.99;
        if (ctl && (this.spec.drive === "all" || w.front)) w.spinSpeed += drive * dt * 0.02;
        continue;
      }
      // direção da roda
      const steer = w.front ? this.steerAngle : 0;
      const cs = Math.cos(steer);
      const sn = Math.sin(steer);
      const wf = this.tmpV.copyFrom(this.fwd).scaleInPlace(cs).addInPlace(this.right.scale(sn));
      const wr = this.tmpW.copyFrom(this.right).scaleInPlace(cs).subtractInPlace(this.fwd.scale(sn));
      // velocidade do ponto de contato: v + ω × r
      const rel = p.subtract(this.com);
      const vp = lin.add(Vector3.Cross(ang, rel));
      const vLong = Vector3.Dot(vp, wf);
      const vLat = Vector3.Dot(vp, wr);
      const isDriven = this.spec.drive === "all" || w.front;
      const locked = inp.handbrake && !w.front;
      // derrapagem lateral, roda travada arrastando ou patinando na arrancada
      // (0 a 1; o pneu só canta perto do limite de aderência)
      const lat = Math.abs(vLat) > 0.8 ? (Math.abs(vLat) / (PEAK_SLIP * Math.max(Math.abs(vLong), 2.5)) - 0.85) * 2 : 0;
      const spin = isDriven && Math.abs(vLong) < 5 && Math.abs(drivePerWheel) > Vehicle.roadGrip * w.fz * 0.97 ? 0.6 : 0;
      slip = Math.max(slip, lat, locked && Math.abs(vLong) > 1.5 ? 0.8 : 0, spin);
      const { fx, fy } = tireForces({
        vLong,
        vLat,
        fz: w.fz,
        drive: isDriven ? drivePerWheel : 0,
        brake: brake * brakeMax * (w.front ? 0.3 : 0.2),
        mu: Vehicle.roadGrip,
        locked,
      });
      // forças: suspensão no ponto da roda; pneus um pouco acima do chão
      // (perto do centro de rolagem), para a carroceria não tombar fácil
      const contact = p.add(this.up.scale(-this.spec.wheelRadius));
      body.applyForce(this.up.scale(w.fz), contact);
      const tireAt = contact.add(this.up.scale(this.cgY * 0.72));
      if (!this.debugNoTires) body.applyForce(wf.scale(fx).addInPlace(wr.scale(fy)), tireAt);
      if (this.debugEnabled) this.debug[this.wheels.indexOf(w)] = { at: tireAt.asArray(), fx, fy, fz: w.fz, vLat, vLong };
      w.spinSpeed = locked ? 0 : vLong / this.spec.wheelRadius + (isDriven && drivePerWheel > 0 && Math.abs(vLong) < 3 ? drivePerWheel * 0.0004 : 0);
    }
    this.skid += (Math.min(1, Math.max(0, slip)) - this.skid) * Math.min(1, dt * 12);
    // ar
    body.applyForce(this.fwd.scale(dragForce(this.speed)), this.com);
  }

  /**
   * Pose controlada pela IA (corpo cinemático segue o nó): posição no chão,
   * direção, e rodas girando/esterçando conforme a velocidade.
   */
  setKinematicPose(x: number, z: number, yaw: number, speed: number, steer: number, dt: number, y = 0, pitch = 0): void {
    this.root.position.set(x, y, z);
    this.root.rotationQuaternion = Quaternion.RotationYawPitchRoll(yaw, pitch, 0);
    this.speed = speed;
    this.steerAngle = steer;
    for (const w of this.wheels) {
      w.spinSpeed = speed / this.spec.wheelRadius;
      w.drop = this.susp.travel;
      w.compression = this.susp.rest;
    }
    this.updateWheelVisuals(dt);
  }

  /** Atualiza rodas (esterço, giro, suspensão) e luzes. Chamado a cada quadro. */
  update(dt: number): void {
    if (!this.dynamic && !this.driven) return;
    this.updateWheelVisuals(dt);
  }

  private updateWheelVisuals(dt: number): void {
    for (const w of this.wheels) {
      w.spin += w.spinSpeed * dt;
      w.steerNode.position.y = this.mountY - Math.min(w.drop, this.susp.travel + this.susp.rest);
      w.steerNode.rotation.y = w.front ? this.steerAngle : 0;
      w.spinNode.rotation.x = w.left ? -w.spin : w.spin;
    }
  }

  dispose(): void {
    for (const i of this.instances) i.dispose();
    this.body.dispose();
    this.root.dispose();
  }
}
