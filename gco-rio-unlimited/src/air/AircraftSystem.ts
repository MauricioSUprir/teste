import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import { PhysicsBody } from "@babylonjs/core/Physics/v2/physicsBody";
import { PhysicsMotionType } from "@babylonjs/core/Physics/v2/IPhysicsEnginePlugin";
import { PhysicsShapeBox } from "@babylonjs/core/Physics/v2/physicsShape";
import type { PhysicsEngine } from "@babylonjs/core/Physics/v2/physicsEngine";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";
import { MASK } from "../physics/Physics";
import { type AircraftSpec, type FlightEvent, type FlightInput, type FlightState, type FlightWorld, NO_INPUT, forward, parkedState, stepFlight, verticalSpeed } from "./flight";
import { type Livery, type PlaneModel, buildPlane } from "./planeModel";

/** Vaga de um avião pilotável (onde ele fica e para onde volta depois de destruído). */
export interface AircraftSpot {
  spec: AircraftSpec;
  x: number;
  z: number;
  yaw: number;
}

/** Depois de destruído, o avião volta para a vaga (s), se o jogador estiver longe dela. */
const RESPAWN_AFTER = 25;
const RESPAWN_FAR = 120;

let nextId = 1;

/** Um avião pilotável: estado do voo, modelo 3D e caixa de colisão. */
export class Aircraft {
  readonly id = `aviao-${nextId++}`;
  readonly spec: AircraftSpec;
  readonly home: AircraftSpot;
  readonly model: PlaneModel;
  readonly body: PhysicsBody;
  state: FlightState;
  /** Tempo (s) desde a batida (para voltar à vaga). */
  wreckTime = 0;
  /** Último comando usado (som e testes). */
  input: FlightInput = NO_INPUT;

  constructor(scene: Scene, spot: AircraftSpot, floorY: number, livery?: Livery) {
    this.spec = spot.spec;
    this.home = spot;
    this.state = parkedState(spot.x, floorY, spot.z, spot.yaw);
    this.model = buildPlane(scene, spot.spec, livery);
    const root = this.model.root;
    root.rotationQuaternion = Quaternion.Identity();
    this.sync();
    // caixa da fuselagem e da asa: o jogador e os carros não atravessam o avião parado
    // (do nariz até a cauda, sem as pontas afinadas)
    const s = spot.spec;
    const hb = s.hitbox;
    const nose = s.length - s.tail;
    const shape = new PhysicsShapeBox(new Vector3(0, hb.cy, (nose - s.tail) / 2), Quaternion.Identity(), new Vector3(hb.w, hb.h, s.length * 0.96), scene);
    shape.filterMembershipMask = MASK.vehicle;
    this.body = new PhysicsBody(root, PhysicsMotionType.ANIMATED, false, scene);
    this.body.shape = shape;
    this.body.disablePreStep = false;
  }

  get position(): Vector3 {
    return this.model.root.position;
  }

  get crashed(): boolean {
    return this.state.crashed !== null;
  }

  /** Altura acima do chão/água (m). */
  altitude(w: FlightWorld): number {
    return this.state.y - w.ground(this.state.x, this.state.z);
  }

  /** Copia o estado do voo para o modelo. */
  sync(): void {
    const s = this.state;
    const r = this.model.root;
    r.position.set(s.x, s.y, s.z);
    Quaternion.RotationYawPitchRollToRef(s.yaw, -s.pitch, -s.roll, r.rotationQuaternion!);
  }

  /** Ponta do nariz no mundo (para ver se bateu em algo). */
  nose(): Vector3 {
    const f = forward(this.state.yaw, this.state.pitch);
    const ahead = this.spec.length - this.spec.tail;
    const up = this.spec.belly + 0.9;
    return new Vector3(this.state.x + f.x * ahead, this.state.y + up + f.y * ahead, this.state.z + f.z * ahead);
  }

  /** Destruído: some (e a caixa de colisão vai junto para longe). */
  hide(): void {
    this.model.setVisible(false);
    this.model.root.position.y = -1000;
  }

  /** Volta inteiro para a vaga. */
  reset(floorY: number): void {
    this.state = parkedState(this.home.x, floorY, this.home.z, this.home.yaw);
    this.wreckTime = 0;
    this.input = NO_INPUT;
    this.model.setVisible(true);
    this.sync();
  }
}

/**
 * Os aviões pilotáveis do aeroporto: passo do voo do avião pilotado, colisão
 * com prédios (raio do nariz entre dois passos), destroços e volta à vaga.
 */
export class AircraftSystem {
  readonly planes: Aircraft[] = [];
  driven: Aircraft | null = null;
  private time = 0;
  /** Chamado quando um avião bate (explosão, dano no jogador). */
  onCrash: (a: Aircraft, reason: string) => void = () => {};

  constructor(
    scene: Scene,
    private readonly physics: PhysicsEngine,
    readonly world: FlightWorld,
    spots: readonly AircraftSpot[],
    private readonly floorY: number,
    /** Pontos de batida que não contam (paredes invisíveis do limite do mapa, feitas para quem anda e dirige). */
    private readonly ignoreHit: (p: Vector3) => boolean = () => false,
  ) {
    for (const s of spots) this.planes.push(new Aircraft(scene, s, floorY));
  }

  get shadowCasters(): Mesh[] {
    return this.planes.flatMap((p) => p.model.meshes);
  }

  /**
   * Online (v0.28.0): um amigo da sala pegou este avião (os parados são os
   * mesmos em todos os jogos). Ele some daqui e volta para a vaga depois,
   * como um destroço. O pilotado fica.
   */
  take(a: Aircraft): void {
    if (a === this.driven || a.crashed) return;
    a.state.crashed = "levado";
    a.state.engine = 0;
    a.state.throttle = 0;
    a.hide();
  }

  /**
   * História (v0.35.0): o avião de que a missão precisa foi largado longe da
   * vaga ou caiu; volta inteiro para a vaga na hora (os destroços só voltam
   * sozinhos com o jogador longe da vaga, e ele está lá, na missão). O que um
   * amigo do online levou não volta: o avião dele continua no ar.
   */
  bringHome(a: Aircraft): boolean {
    if (a === this.driven || a.state.crashed === "levado") return false;
    a.reset(this.floorY);
    return true;
  }

  enter(a: Aircraft): void {
    if (a.crashed) return;
    this.driven = a;
  }

  exit(): void {
    if (this.driven) this.driven.input = NO_INPUT;
    this.driven = null;
  }

  /** Passo fixo do avião pilotado. Devolve os eventos do voo. */
  fixedStep(dt: number, input: FlightInput): FlightEvent[] {
    const a = this.driven;
    if (!a || a.crashed) return [];
    a.input = input;
    const before = a.nose();
    const ev = stepFlight(a.state, input, a.spec, this.world, dt);
    if (!a.state.crashed && a.state.speed > 4) {
      // prédios, torre, hangares, cerca: o nariz passou por dentro de algo?
      const after = a.nose();
      const hit = this.physics.raycast(before, after, { collideWith: MASK.world });
      if (hit.hasHit && !this.ignoreHit(hit.hitPointWorld)) {
        a.state.crashed = "bateu num prédio";
        a.state.engine = 0;
        a.state.throttle = 0;
        ev.push({ kind: "batida", reason: a.state.crashed });
      }
    }
    a.sync();
    for (const e of ev) if (e.kind === "batida") this.onCrash(a, e.reason);
    return ev;
  }

  /** A cada quadro: hélice, luzes, destroços que voltam para a vaga. */
  update(dt: number, playerPos: Vector3): void {
    this.time += dt;
    for (const a of this.planes) {
      a.model.update(dt, a.state, this.time);
      if (!a.crashed || a === this.driven) continue;
      a.wreckTime += dt;
      const far = Vector3.Distance(playerPos, new Vector3(a.home.x, this.floorY, a.home.z)) > RESPAWN_FAR;
      if (a.wreckTime > RESPAWN_AFTER && far) a.reset(this.floorY);
    }
  }

  /** Velocidade vertical do avião pilotado (m/s), para o painel. */
  climb(): number {
    return this.driven ? verticalSpeed(this.driven.state) : 0;
  }
}
