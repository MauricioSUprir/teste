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
import { profileAt, type VehicleSpec } from "./specs";
import { type CarMasters, wheelMounts } from "./carModel";
import { type MotoMasters, MotoRig, motoWheelMounts } from "./motoModel";
import { KICKSTAND_LEAN, MOTO_TANK, RIDER_MASS, bikeRpm, bikeSteer, fallsOnImpact, leanFor, leanStep, motoSoundRpm, uprightAccel } from "./bike";
import { type CarCondition, type CarState, TANK, applyImpact, burnFuel, carState, enginePower, newCondition } from "./condition";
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
/** Mudança de velocidade num passo (m/s) a partir da qual o passo conta como parte de uma batida. */
const JOLT_STEP = 0.9;
/** Uma batida termina depois deste tempo sem trancos (s); os trancos de uma batida somam. */
const JOLT_GAP = 0.08;
/** Cor da lataria queimada (carro que explodiu). */
const SCORCHED: readonly [number, number, number] = [0.07, 0.065, 0.06];

interface Wheel {
  mount: Vector3; // espaço do carro, no topo do curso da suspensão
  front: boolean;
  left: boolean;
  /** Nós visuais da roda do carro (na moto, quem mexe nas rodas é o MotoRig). */
  steerNode: TransformNode | null;
  spinNode: TransformNode | null;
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
 * A moto (v0.12.0) é o mesmo veículo com duas rodas no meio: o corpo fica de
 * pé por um torque de equilíbrio, os pneus empurram na altura do centro de
 * massa e a inclinação nas curvas é desenhada (moto e piloto deitam juntos).
 * Numa batida forte ela cai de lado.
 *
 * Parado e longe do jogador, o carro fica "estacionado" (corpo cinemático, sem
 * custo de simulação); perto do carro do jogador ou dirigido, vira dinâmico.
 */
export class Vehicle {
  readonly root: TransformNode;
  readonly body: PhysicsBody;
  readonly spec: VehicleSpec;
  /** Nós da moto (null nos carros). */
  readonly moto: MotoRig | null = null;
  /** Moto caída de lado (batida forte): sem equilíbrio nem motor até alguém levantar. */
  fallen = false;
  /** A moto caiu (o jogo joga o piloto longe). */
  onFall: ((v: Vehicle, jolt: number) => void) | null = null;
  /** Inclinação da moto nas curvas (rad, + para a direita). */
  lean = 0;
  private lastYaw = 0;
  private hasYaw = false;
  /** Pai das peças da carroceria (o nó do carro, ou o nó que deita na moto). */
  private readonly visualRoot: TransformNode;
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
   * De outro jogador do online (v0.28.0): só repete a posição que chega pela
   * rede. Não dá para entrar nem estragar (cada um cuida do próprio carro).
   */
  remote = false;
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
  /** Lataria, motor e gasolina (v0.11.1). */
  readonly cond: CarCondition;
  /** Estado visível: inteiro, amassado, soltando fumaça, pegando fogo ou destruído. */
  state: CarState = "inteiro";
  /** Tranco da última batida (m/s), para testes e para o som. */
  lastImpact = 0;
  /** O jogador estragou este carro (tiro ou batida): quem a explosão ferir conta como crime dele. */
  byPlayer = false;
  /** Avisos para quem cuida do carro (som, efeitos, painel): batida e troca de estado. */
  onHit: ((v: Vehicle, jolt: number) => void) | null = null;
  onState: ((v: Vehicle, from: CarState) => void) | null = null;
  /** O tanque acabou com o jogador dirigindo (o painel avisa uma vez). */
  onEmpty: ((v: Vehicle) => void) | null = null;
  private readonly prevLin = new Vector3();
  private hasPrev = false;
  private hitSum = 0;
  private hitGap = 0;
  private readonly masters: CarMasters | MotoMasters;
  /** Só para testes: desliga as forças dos pneus / registra as forças de cada roda. */
  debugNoTires = false;
  debugEnabled = false;
  /** Diagnóstico (testes): trancos por passo acima de 0,3 m/s (x, y, z). */
  readonly joltLog: number[][] = [];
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
    masters: CarMasters | MotoMasters,
    color: readonly [number, number, number],
    position: Vector3,
    yaw: number,
    /** Fração do tanque com gasolina (os carros parados na rua vêm com um pouco menos). */
    fuel = 1,
  ) {
    const spec = masters.spec;
    this.spec = spec;
    this.masters = masters;
    this.paintColor = [color[0], color[1], color[2]];
    const isMoto = spec.kind === "moto";
    this.cond = newCondition(spec.kind === "moto" ? MOTO_TANK[spec.style] : TANK[spec.body], fuel);
    this.susp = isMoto ? suspensionFor({ mass: spec.mass + RIDER_MASS }, 2) : suspensionFor(spec);
    this.root = new TransformNode(`${isMoto ? "moto" : "carro"}-${id}`, scene);
    this.root.position.copyFrom(position);
    this.root.rotationQuaternion = Quaternion.RotationYawPitchRoll(yaw, 0, 0);
    if ("geo" in masters) {
      this.moto = new MotoRig(id, scene, masters, this.root);
      this.instances.push(...this.moto.instances);
    }
    this.visualRoot = this.moto?.lean ?? this.root;

    // ---- visual: instâncias das peças do modelo ----
    for (const m of masters.body) {
      const inst = m.createInstance(`${m.name}-${id}`);
      inst.parent = this.visualRoot;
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
    if (spec.kind === "moto") {
      for (const base of motoWheelMounts(spec)) {
        this.wheels.push({
          mount: new Vector3(0, this.mountY, base.z),
          front: base.z > 0,
          left: false,
          steerNode: null,
          spinNode: null,
          compression: this.susp.rest,
          contact: true,
          fz: ((spec.mass + RIDER_MASS) * 9.81) / 2,
          spin: 0,
          spinSpeed: 0,
          drop: this.susp.travel,
          from: new Vector3(),
        });
      }
    }
    for (const [i, base] of (spec.kind === "car" ? wheelMounts(spec) : []).entries()) {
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

    const container = new PhysicsShapeContainer(scene);
    let m: number;
    let w: number;
    let h: number;
    const l = spec.length;
    if (spec.kind === "moto") {
      // ---- física da moto: quadro estreito + guidão (caída, ela apoia no guidão e na pedaleira) ----
      const frameH = spec.seatHeight + 0.06 - spec.clearance;
      container.addChild(
        new PhysicsShapeBox(Vector3.Zero(), Quaternion.Identity(), new Vector3(0.36, frameH, spec.length * 0.9), scene),
        new Vector3(0, spec.clearance + frameH / 2, -0.02),
      );
      const g = (masters as MotoMasters).geo;
      container.addChild(
        new PhysicsShapeBox(Vector3.Zero(), Quaternion.Identity(), new Vector3(spec.width, 0.1, 0.16), scene),
        new Vector3(0, g.head.y + 0.02, g.head.z - 0.08),
      );
      this.cgY = 0.62;
      m = spec.mass + RIDER_MASS;
      [w, h] = [0.5, 1.2];
    } else {
      // ---- física: caixa da carroceria + caixa do habitáculo ----
      const belt = profileAt(spec.profile.belt, 0.5);
      const roof = profileAt(spec.profile.roof, 0.4);
      const lowH = belt - spec.clearance - 0.06;
      container.addChild(
        new PhysicsShapeBox(Vector3.Zero(), Quaternion.Identity(), new Vector3(spec.width * 0.96, lowH, spec.length * 0.96), scene),
        new Vector3(0, spec.clearance + 0.06 + lowH / 2, 0),
      );
      const [cabLen, cabOff] = spec.cabin ?? [0.42, -0.04];
      container.addChild(
        new PhysicsShapeBox(Vector3.Zero(), Quaternion.Identity(), new Vector3(spec.width * 0.8, (roof - belt) * 0.9, spec.length * cabLen), scene),
        new Vector3(0, belt + ((roof - belt) * 0.9) / 2, spec.length * cabOff),
      );
      this.cgY = spec.clearance + 0.36;
      m = spec.mass;
      [w, h] = [spec.width, 1.1];
    }
    container.filterMembershipMask = MASK.vehicle;
    this.body = new PhysicsBody(this.root, PhysicsMotionType.ANIMATED, false, scene);
    this.body.shape = container;
    this.massProps = {
      mass: m,
      centerOfMass: new Vector3(0, this.cgY, isMoto ? 0 : 0.06),
      // caixa equivalente (um pouco abaixo da caixa cheia: massa concentrada no
      // meio). O Havok recebe a inércia POR UNIDADE DE MASSA (sem multiplicar por m).
      inertia: new Vector3((h * h + l * l) / 12, (w * w + l * l) / 12, (w * w + h * h) / 12).scale(0.8),
      inertiaOrientation: Quaternion.Identity(),
    };
    this.body.setMassProperties(this.massProps);
    this.body.setLinearDamping(0.02);
    this.body.setAngularDamping(0.12);
    this.body.disablePreStep = false;
    // moto parada no descanso lateral
    if (this.moto) this.lean = KICKSTAND_LEAN;
    this.updateWheelVisuals(0);
  }

  get isMoto(): boolean {
    return this.moto !== null;
  }

  /** Rotação para o som do motor (a moto usa outra escala). */
  get soundRpm(): number {
    const s = this.spec;
    return s.kind === "moto" ? motoSoundRpm(gearAndRpm(s, this.speed).rpm, s.style) : this.rpm;
  }

  private glow(master: Mesh): InstancedMesh {
    const g = master.createInstance(`${master.name}-${this.id}`);
    g.parent = this.visualRoot;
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
    this.applyPaintColor();
  }

  private applyPaintColor(): void {
    const c = this.cond.wrecked ? SCORCHED : this.paintColor;
    if (this.paintInst) this.paintInst.instancedBuffers.color = new Color4(c[0], c[1], c[2], 1);
  }

  /** Batida (ou tiro) vinda de fora: estraga a lataria como um tranco de `jolt` m/s. */
  damage(jolt: number): void {
    if (this.remote) return;
    this.lastImpact = jolt;
    applyImpact(this.cond, jolt);
    this.onHit?.(this, jolt);
    this.syncState();
    // batida forte derruba a moto
    if (this.moto && !this.fallen && fallsOnImpact(jolt)) this.fall(jolt);
  }

  /** A moto cai de lado (para o lado em que estava deitando, ou para a esquerda). */
  fall(jolt = 0): void {
    if (!this.moto || this.fallen) return;
    this.fallen = true;
    const side = this.lean > 0.05 ? 1 : -1;
    if (this.dynamic && Math.abs(this.lean) > 0.02) {
      // a inclinação era só visual (o corpo físico fica de pé): passa para o
      // corpo, para a moto não "endireitar" num quadro antes de tombar
      const q = this.root.rotationQuaternion!;
      this.root.rotationQuaternion = q.multiply(Quaternion.RotationAxis(Vector3.Forward(), -this.lean));
      this.body.disablePreStep = false;
      this.poseSteps = 2;
    }
    this.lean = 0;
    if (this.dynamic) {
      // empurrão de rolagem para o lado da queda (a gravidade termina de deitar)
      const ang = this.body.getAngularVelocity();
      const fwd = new Vector3(0, 0, 1).applyRotationQuaternionInPlace(this.root.rotationQuaternion!);
      this.body.setAngularVelocity(ang.subtract(fwd.scale(side * 3.2)));
    }
    this.onFall?.(this, jolt);
  }

  /** Levanta a moto caída (alguém vai subir nela). */
  raise(): void {
    if (!this.fallen) return;
    this.fallen = false;
    this.unflip();
  }

  /** Tira pontos da lataria direto (tiros). */
  hurt(points: number): void {
    if (this.cond.wrecked || this.cond.health <= 0) return;
    this.cond.health = Math.max(0, this.cond.health - points);
    this.syncState();
  }

  /** Confere o estado depois de mexer na condição (batida, fogo, explosão, conserto) e troca o visual. */
  syncState(): void {
    const next = carState(this.cond);
    if (next === this.state) return;
    const from = this.state;
    this.state = next;
    this.refreshLook();
    this.onState?.(this, from);
  }

  /** Lataria amassada (a partir de "amassado") e queimada (destruído); luzes apagadas no destruído. */
  private refreshLook(): void {
    const dented = this.state !== "inteiro";
    const want = dented ? this.masters.paintDent : this.masters.paint;
    if (this.paintInst && this.paintInst.sourceMesh !== want) {
      const old = this.paintInst;
      const inst = want.createInstance(`${want.name}-${this.id}`);
      inst.parent = this.visualRoot;
      inst.isPickable = false;
      this.instances[this.instances.indexOf(old)] = inst;
      old.dispose();
      this.paintInst = inst;
    }
    this.applyPaintColor();
    if (this.cond.wrecked) {
      this.headGlow.setEnabled(false);
      this.tailGlow.setEnabled(false);
    }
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
    // pose recém-mudada (desvirar, teleporte) ainda indo para a física: não corta
    this.body.disablePreStep = on && this.poseSteps === 0;
    this.body.setMotionType(on ? PhysicsMotionType.DYNAMIC : PhysicsMotionType.ANIMATED);
    this.hasPrev = false;
    if (!on) {
      // corpo cinemático segue andando com a velocidade que tinha (atravessa
      // o chão): estacionado, fica onde está (v0.35.0: o carro-forte afundava
      // no asfalto depois que o jogador descia, no balanço da suspensão)
      this.body.setLinearVelocity(Vector3.Zero());
      this.body.setAngularVelocity(Vector3.Zero());
      this.speed = 0;
    }
    if (on) {
      // o Havok não guarda massa e inércia ao passar de cinemático para dinâmico
      this.body.setMassProperties(this.massProps);
      this.body.setLinearVelocity(Vector3.Zero());
      this.body.setAngularVelocity(Vector3.Zero());
    }
  }

  /** A IA largou o carro (pegando fogo): a física assume com a velocidade que ele tinha (segue no embalo). */
  letGo(): void {
    if (this.dynamic) return;
    const sp = this.speed;
    this.setDynamic(true);
    if (Math.abs(sp) > 0.3) this.setForwardSpeed(sp);
  }

  /** Põe o carro (já dinâmico) andando para a frente a `speed` m/s (a IA passa o volante para a física). */
  setForwardSpeed(speed: number): void {
    const f = new Vector3(0, 0, 1).applyRotationQuaternionInPlace(this.root.rotationQuaternion!);
    this.body.setLinearVelocity(f.scaleInPlace(speed));
    this.speed = speed;
    this.hasPrev = false;
  }

  /** Luzes do carro dirigido: faróis à noite e lanternas mais fortes ao frear. */
  setLights(headlights: boolean): void {
    // carro com alguém dirigindo (jogador ou trânsito) acende os faróis à noite
    const occupied = (this.driven || this.ai || !!this.pilot) && !this.cond.wrecked;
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
    this.hasPrev = false;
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
    this.hasPrev = false;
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
    const moto = this.moto !== null;
    if (moto) this.balance(ang, dt);
    if (this.driven && this.up.y < 0.35 && lin.length() < 2.5) {
      this.flippedFor += dt;
      if (this.flippedFor > 2.5) this.unflip();
    } else this.flippedFor = 0;
    body.getObjectCenterWorldToRef(this.com);
    this.speed = Vector3.Dot(lin, this.fwd);
    this.measureJolt(lin, dt);

    // ---- comandos: acelerar, frear, ré ----
    const ctl = this.driven || !!this.pilot;
    const inp = this.driven ? this.input : (this.pilot ?? NO_INPUT);
    // gasolina: só o carro do jogador gasta (o trânsito e a polícia andam sempre)
    if (this.driven && burnFuel(this.cond, Math.max(0, inp.throttle), this.rpm, dt)) this.onEmpty?.(this);
    // moto caída: motor desliga
    const motor = this.fallen ? 0 : enginePower(this.cond, !this.driven);
    let drive = 0;
    let brake = 0;
    this.braking = false;
    if (inp.throttle > 0.05) {
      if (this.speed < -0.8) {
        brake = inp.throttle; // indo de ré e acelerou: freia primeiro
        this.braking = true;
      } else drive = engineForce(this.spec, inp.throttle, this.speed, this.power, this.top) * motor;
      this.reversing = false;
    } else if (inp.throttle < -0.05) {
      if (this.speed > 0.8 && !this.reversing) {
        brake = -inp.throttle;
        this.braking = true;
      } else {
        this.reversing = true;
        drive = reverseForce(this.spec, -inp.throttle, this.speed) * motor;
      }
    } else if (!ctl || Math.abs(this.speed) < 0.4) {
      brake = ctl ? 0.25 : 1; // carro sem motorista: freio de estacionamento
    } else if (motor === 0) {
      brake = 0.02; // motor morto (sem gasolina, fogo): anda no embalo
    } else {
      brake = 0.06; // freio motor: sem acelerar, o carro perde velocidade aos poucos
    }
    const target = inp.steer * (moto ? bikeSteer(this.speed, this.spec.wheelbase) : maxSteer(this.speed));
    const rate = Math.abs(target) < Math.abs(this.steerAngle) ? 3.2 : 2.2;
    this.steerAngle += Math.max(-rate * dt, Math.min(rate * dt, target - this.steerAngle));
    const geo = gearAndRpm(this.spec, this.speed);
    this.gear = geo.gear;
    this.rpm = moto ? bikeRpm(geo.rpm) : geo.rpm;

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
    for (const [a, b] of moto ? [] : ([[0, 1], [2, 3]] as const)) {
      const wa = this.wheels[a]!;
      const wb = this.wheels[b]!;
      const f = (wa.compression - wb.compression) * this.susp.antiRoll;
      if (wa.contact) wa.fz = Math.max(0, wa.fz + f);
      if (wb.contact) wb.fz = Math.max(0, wb.fz - f);
    }

    // ---- pneus ----
    const isDrivenWheel = (w: Wheel) => (this.spec.drive === "all" ? true : this.spec.drive === "rear" ? !w.front : w.front);
    const driven = this.wheels.filter((w) => isDrivenWheel(w) && w.contact);
    const drivePerWheel = driven.length ? drive / driven.length : 0;
    const brakeMax = this.massProps.mass * 9.81 * 0.95;
    // divisão do freio por roda: carro 30% em cada da frente e 20% em cada de trás; moto 60/40
    const brakeShare = (w: Wheel) => (moto ? (w.front ? 0.6 : 0.4) : w.front ? 0.3 : 0.2);
    let slip = 0;
    for (const w of this.wheels) {
      // centro da roda: abaixo do ponto de fixação, no fim do raio
      const p = w.from.subtract(this.up.scale(w.drop));
      if (!w.contact) {
        w.spinSpeed *= 0.99;
        if (ctl && isDrivenWheel(w)) w.spinSpeed += drive * dt * 0.02;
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
      const isDriven = isDrivenWheel(w);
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
        brake: brake * brakeMax * brakeShare(w),
        mu: Vehicle.roadGrip,
        locked,
      });
      // forças: suspensão no ponto da roda; pneus um pouco acima do chão
      // (perto do centro de rolagem), para a carroceria não tombar fácil.
      // Na moto, na altura do centro de massa: ela não tomba para fora na curva
      // (em pé, quem segura é o equilíbrio; a inclinação é desenhada)
      const contact = p.add(this.up.scale(-this.spec.wheelRadius));
      body.applyForce(this.up.scale(w.fz), contact);
      const tireAt = contact.add(this.up.scale(this.cgY * (moto ? 1 : 0.72)));
      if (!this.debugNoTires) body.applyForce(wf.scale(fx).addInPlace(wr.scale(fy)), tireAt);
      if (this.debugEnabled) this.debug[this.wheels.indexOf(w)] = { at: tireAt.asArray(), fx, fy, fz: w.fz, vLat, vLong };
      w.spinSpeed = locked ? 0 : vLong / this.spec.wheelRadius + (isDriven && drivePerWheel > 0 && Math.abs(vLong) < 3 ? drivePerWheel * 0.0004 : 0);
    }
    this.skid += (Math.min(1, Math.max(0, slip)) - this.skid) * Math.min(1, dt * 12);
    // ar
    body.applyForce(this.fwd.scale(dragForce(this.speed, moto ? 0.5 : 0.68)), this.com);
    // moto: inclinação desenhada a partir da curva que ela está fazendo
    if (moto) {
      const parked = !ctl && Math.abs(this.speed) < 0.5;
      const want = this.fallen ? 0 : parked ? KICKSTAND_LEAN : leanFor(this.speed, Vector3.Dot(ang, this.up));
      this.lean = leanStep(this.lean, want, dt);
    }
  }

  /**
   * Equilíbrio da moto: segura o corpo de pé (rolagem ~0) mexendo direto na
   * velocidade de rotação em volta do eixo da moto. Desliga com a moto caída.
   */
  private balance(ang: Vector3, dt: number): void {
    if (this.fallen) return;
    // rolagem: + com o topo indo para a direita (o eixo "direita" desce)
    const roll = Math.asin(Math.max(-1, Math.min(1, -this.right.y)));
    // d(rolagem)/dt = −ω·frente (ver notas no teste do equilíbrio)
    const rollRate = -Vector3.Dot(ang, this.fwd);
    if (Math.abs(roll) > 1.1) {
      // passou do ponto (atropelada de lado, por exemplo): cai
      this.fall();
      return;
    }
    const dw = uprightAccel(roll, rollRate) * dt;
    this.body.setAngularVelocity(ang.subtract(this.fwd.scale(dw)));
  }

  /**
   * Batidas: a mudança de velocidade entre dois passos. Num passo normal ela é
   * pequena (frear forte muda uns 0,15 m/s); numa batida, vários m/s em poucos
   * passos. Os trancos seguidos somam numa batida só.
   */
  private measureJolt(lin: Vector3, dt: number): void {
    if (this.hasPrev && this.poseSteps === 0) {
      const dv = Math.hypot(lin.x - this.prevLin.x, lin.y - this.prevLin.y, lin.z - this.prevLin.z);
      if (this.debugEnabled && dv > 0.3) this.joltLog.push([Math.round((lin.x - this.prevLin.x) * 100) / 100, Math.round((lin.y - this.prevLin.y) * 100) / 100, Math.round((lin.z - this.prevLin.z) * 100) / 100]);
      if (dv > JOLT_STEP) {
        this.hitSum += dv;
        this.hitGap = JOLT_GAP;
      } else if (this.hitGap > 0) {
        this.hitGap -= dt;
        if (this.hitGap <= 0) {
          const jolt = this.hitSum;
          this.hitSum = 0;
          this.damage(jolt);
        }
      }
    }
    this.prevLin.copyFrom(lin);
    this.hasPrev = true;
  }

  /**
   * Pose controlada pela IA (corpo cinemático segue o nó): posição no chão,
   * direção, e rodas girando/esterçando conforme a velocidade.
   */
  setKinematicPose(x: number, z: number, yaw: number, speed: number, steer: number, dt: number, y = 0, pitch = 0): void {
    this.root.position.set(x, y, z);
    this.root.rotationQuaternion = Quaternion.RotationYawPitchRoll(yaw, pitch, 0);
    if (this.moto && dt > 0) {
      // moto do trânsito: deita conforme a curva (velocidade de giro medida entre quadros)
      let dy = yaw - this.lastYaw;
      dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      const rate = this.hasYaw ? dy / dt : 0;
      this.lastYaw = yaw;
      this.hasYaw = true;
      this.lean = leanStep(this.lean, leanFor(speed, rate), dt, 3);
    }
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
    if (this.moto && !this.dynamic && !this.ai && !this.fallen && this.lean !== KICKSTAND_LEAN) {
      // estacionou (a física desliga logo que para): termina de apoiar no descanso
      this.lean = leanStep(this.lean, KICKSTAND_LEAN, dt);
      if (Math.abs(this.lean - KICKSTAND_LEAN) < 2e-3) this.lean = KICKSTAND_LEAN;
      this.updateWheelVisuals(0);
      return;
    }
    if (!this.dynamic && !this.driven) return;
    this.updateWheelVisuals(dt);
  }

  private updateWheelVisuals(dt: number): void {
    if (this.moto) {
      const [f, r] = this.wheels as [Wheel, Wheel];
      for (const w of this.wheels) w.spin += w.spinSpeed * dt;
      const limit = this.susp.travel + this.susp.rest;
      // quanto cada roda desceu em relação ao repouso (o garfo e a balança acompanham)
      this.moto.pose(this.lean, this.steerAngle, Math.min(f.drop, limit) - this.susp.travel, Math.min(r.drop, limit) - this.susp.travel);
      this.moto.spin(f.spin, r.spin);
      return;
    }
    for (const w of this.wheels) {
      w.spin += w.spinSpeed * dt;
      if (!w.steerNode || !w.spinNode) continue;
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
