import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import { PhysicsBody } from "@babylonjs/core/Physics/v2/physicsBody";
import { PhysicsMotionType } from "@babylonjs/core/Physics/v2/IPhysicsEnginePlugin";
import { PhysicsShapeBox } from "@babylonjs/core/Physics/v2/physicsShape";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";
import { MASK } from "../physics/Physics";
import { type BoatEvent, type BoatInput, type BoatSpec, type BoatState, type BoatWorld, IDLE, bow, floatingState, stepBoat } from "./boat";
import { type BoatModel, buildBoat } from "./boatModel";
import { AI_ARRIVE, type AiBoatRoute, type BoatSpot, steerToward } from "./marina";

let nextId = 1;

/** Um barco: estado da física, modelo 3D e caixa de colisão (o jogador e os carros não atravessam). */
export class Boat {
  readonly id = `barco-${nextId++}`;
  readonly spec: BoatSpec;
  /** Cor do casco (o online manda para os outros jogadores). */
  readonly hullColor: [number, number, number];
  readonly model: BoatModel;
  readonly body: PhysicsBody;
  state: BoatState;
  input: BoatInput = IDLE;
  /** Casco (100 = inteiro). Batidas fortes estragam; em 0 o barco afunda e volta para a vaga. */
  hull = 100;
  sunkFor = -1;
  /** Barco da história que foge (v0.27.0): batida não estraga o casco. */
  tough = false;

  constructor(
    scene: Scene,
    readonly home: BoatSpot | null,
    spec: BoatSpec,
    hullColor: [number, number, number],
    x: number,
    z: number,
    yaw: number,
    /** Volta fixa da IA (não dá para pilotar); null num barco que o jogador pode pegar. */
    public route: AiBoatRoute | null = null,
  ) {
    this.spec = spec;
    this.hullColor = hullColor;
    this.state = floatingState(x, z, yaw);
    this.model = buildBoat(scene, spec, hullColor);
    this.model.root.rotationQuaternion = Quaternion.Identity();
    const shape = new PhysicsShapeBox(new Vector3(0, spec.deck * 0.5, 0), Quaternion.Identity(), new Vector3(spec.beam * 0.92, spec.deck + spec.draft + 0.5, spec.length * 0.94), scene);
    shape.filterMembershipMask = MASK.vehicle;
    this.body = new PhysicsBody(this.model.root, PhysicsMotionType.ANIMATED, false, scene);
    this.body.shape = shape;
    this.body.disablePreStep = false;
    this.sync();
  }

  get position(): Vector3 {
    return this.model.root.position;
  }

  get sunk(): boolean {
    return this.hull <= 0;
  }

  /** Copia o estado da física para o modelo. */
  sync(): void {
    const s = this.state;
    const r = this.model.root;
    r.position.set(s.x, s.y, s.z);
    Quaternion.RotationYawPitchRollToRef(s.yaw, -s.pitch, -s.roll, r.rotationQuaternion!);
  }

  /** Volta inteiro para a vaga (depois de afundar). */
  reset(surfaceY: number): void {
    const h = this.home;
    if (!h) return;
    this.state = floatingState(h.x, h.z, h.yaw, surfaceY);
    this.hull = 100;
    this.sunkFor = -1;
    this.input = IDLE;
    this.model.setVisible(true);
    this.sync();
  }
}

/** Batida acima disto (m/s) estraga o casco. */
const DAMAGE_FROM = 3;
/** Depois de afundar, volta para a vaga (s), se o jogador estiver longe. */
const RESPAWN_AFTER = 30;
const RESPAWN_FAR = 150;
/** Barcos da IA só andam com o jogador até esta distância (m); longe, ficam parados (barato). */
const AI_ACTIVE = 900;

/**
 * Os barcos (v0.24.0): os da marina e da colônia, que o jogador pilota, e os
 * da IA, que fazem voltas fixas ao largo. Passo da física do barco pilotado,
 * batidas, casco que estraga e volta à vaga.
 */
export class BoatSystem {
  readonly boats: Boat[] = [];
  readonly aiBoats: Boat[] = [];
  driven: Boat | null = null;
  private time = 0;
  private readonly aiTarget = new Map<Boat, number>();
  /** Batida (som, vibração, aviso) e afundou. */
  onHit: (b: Boat, speed: number) => void = () => {};
  onSink: (b: Boat) => void = () => {};
  onEvent: (b: Boat, e: BoatEvent) => void = () => {};
  /** Barco posto ou tirado durante o jogo (os da história): o jogo põe e tira o "Pilotar" e a sombra. */
  onAdded: (b: Boat) => void = () => {};
  onRemoved: (b: Boat) => void = () => {};
  /** Barcos que fogem e já chegaram ao fim do caminho (escaparam). */
  private readonly escapedSet = new Set<Boat>();

  constructor(
    private readonly scene: Scene,
    readonly world: BoatWorld,
    spots: readonly BoatSpot[],
    routes: readonly AiBoatRoute[],
  ) {
    for (const s of spots) {
      const b = new Boat(scene, s, s.spec, s.hull, s.x, s.z, s.yaw);
      b.state.y = world.surface(s.x, s.z);
      b.sync();
      this.boats.push(b);
    }
    for (const r of routes) {
      const [x, z] = r.points[0]!;
      const [nx, nz] = r.points[1]!;
      const b = new Boat(scene, null, r.spec, r.hull, x, z, Math.atan2(nx - x, nz - z), r);
      this.aiBoats.push(b);
      this.aiTarget.set(b, 1);
    }
  }

  get all(): Boat[] {
    return [...this.boats, ...this.aiBoats];
  }

  get shadowCasters(): Mesh[] {
    return this.all.flatMap((b) => b.model.meshes);
  }

  enter(b: Boat): void {
    if (b.sunk || b.route) return;
    this.driven = b;
  }

  /**
   * Põe um barco na água durante o jogo (v0.27.0, os da história): com
   * `route`, é da IA (não dá para pilotar); sem, fica solto para o jogador.
   */
  add(spec: BoatSpec, hull: [number, number, number], x: number, z: number, yaw: number, route: AiBoatRoute | null = null): Boat {
    const b = new Boat(this.scene, null, spec, hull, x, z, yaw, route);
    b.state.y = this.world.surface(x, z);
    b.sync();
    if (route) {
      this.aiBoats.push(b);
      this.aiTarget.set(b, Math.min(1, route.points.length - 1));
    } else {
      this.boats.push(b);
    }
    this.onAdded(b);
    return b;
  }

  /** Tira um barco do jogo (não o pilotado). */
  remove(b: Boat): void {
    if (b === this.driven) return;
    const drop = (list: Boat[]) => {
      const i = list.indexOf(b);
      if (i >= 0) list.splice(i, 1);
    };
    drop(this.boats);
    drop(this.aiBoats);
    this.aiTarget.delete(b);
    this.worlds.delete(b);
    this.escapedSet.delete(b);
    this.onRemoved(b);
    b.body.dispose();
    b.model.dispose();
  }

  /**
   * Para um barco da IA (alcançado): ele sai da volta fixa e fica solto na
   * água, e o jogador pode passar para ele.
   */
  halt(b: Boat): void {
    const i = this.aiBoats.indexOf(b);
    if (i < 0) return;
    this.aiBoats.splice(i, 1);
    this.aiTarget.delete(b);
    b.route = null;
    b.input = IDLE;
    this.boats.push(b);
  }

  /** O barco que foge chegou ao fim do caminho. */
  escaped(b: Boat): boolean {
    return this.escapedSet.has(b);
  }

  /**
   * Barco solto parado ao lado deste (casco a casco, até `gap` m), para
   * passar de um para o outro sem descer na água.
   */
  alongside(b: Boat, gap: number): Boat | null {
    let best: Boat | null = null;
    let bd = gap;
    for (const o of this.boats) {
      if (o === b || o.sunk || o.route || Math.abs(o.state.u) > 3) continue;
      const d = Math.hypot(o.state.x - b.state.x, o.state.z - b.state.z) - (o.spec.beam + b.spec.beam) / 2;
      if (d < bd) {
        bd = d;
        best = o;
      }
    }
    return best;
  }

  exit(): void {
    if (this.driven) this.driven.input = IDLE;
    this.driven = null;
  }

  /** Passo fixo do barco pilotado. */
  fixedStep(dt: number, input: BoatInput): void {
    const b = this.driven;
    if (!b) return;
    b.input = input;
    this.stepOne(b, input, dt);
  }

  /** Mundo de cada barco: o do jogo mais os outros barcos como obstáculo (um não atravessa o outro). */
  private readonly worlds = new Map<Boat, BoatWorld>();
  private worldFor(b: Boat): BoatWorld {
    let w = this.worlds.get(b);
    if (!w) {
      const base = this.world;
      w = { ...base, solid: (x, z) => (base.solid?.(x, z) ?? false) || this.hitsBoat(x, z, b) };
      this.worlds.set(b, w);
    }
    return w;
  }

  /** O ponto (x, z) está dentro do casco de outro barco? */
  hitsBoat(x: number, z: number, self: Boat | null): boolean {
    for (const o of this.boats.concat(this.aiBoats)) {
      if (o === self || o.sunk) continue;
      const dx = x - o.state.x;
      const dz = z - o.state.z;
      if (Math.abs(dx) > 14 || Math.abs(dz) > 14) continue;
      const f = bow(o.state.yaw);
      const along = dx * f.x + dz * f.z;
      const side = dx * f.z - dz * f.x;
      if (Math.abs(along) < o.spec.length / 2 && Math.abs(side) < o.spec.beam / 2) return true;
    }
    return false;
  }

  private stepOne(b: Boat, input: BoatInput, dt: number): void {
    for (const e of stepBoat(b.state, input, b.spec, this.worldFor(b), dt)) {
      this.onEvent(b, e);
      if (e.kind !== "batida") continue;
      this.onHit(b, e.speed);
      if (e.speed > DAMAGE_FROM && !b.tough) {
        b.hull = Math.max(0, b.hull - (e.speed - DAMAGE_FROM) * (b.spec.kind === "pesca" ? 3 : 5));
        if (b.sunk) this.sink(b);
      }
    }
    b.sync();
  }

  /**
   * Online (v0.28.0): um amigo da sala pegou este barco (os barcos parados são
   * os mesmos em todos os jogos). Ele some daqui e volta para a vaga depois,
   * como depois de afundar. O pilotado e os da IA ficam.
   */
  take(b: Boat): void {
    if (b === this.driven || b.route || b.sunk || !b.home) return;
    b.hull = 0;
    this.sink(b);
  }

  private sink(b: Boat): void {
    b.sunkFor = 0;
    if (b === this.driven) this.onSink(b);
    b.model.setVisible(false);
    b.model.root.position.y = -1000;
  }

  /** A cada quadro: barcos parados balançando, barcos da IA andando, esteira e volta à vaga. */
  update(dt: number, player: Vector3): void {
    this.time += dt;
    for (const b of this.boats) {
      if (b.sunk) {
        b.sunkFor += dt;
        if (b.sunkFor > RESPAWN_AFTER && b.home && Math.hypot(player.x - b.home.x, player.z - b.home.z) > RESPAWN_FAR) b.reset(this.world.surface(b.home.x, b.home.z));
        continue;
      }
      // solto (sem piloto): segue a física com o motor parado (vai parando e balança na onda)
      if (b !== this.driven) {
        const far = Math.hypot(player.x - b.state.x, player.z - b.state.z) > 400;
        if (!far) this.stepOne(b, IDLE, dt);
      }
      b.model.update(dt, b.state, this.time);
    }
    for (const b of this.aiBoats) {
      const r = b.route!;
      if (Math.hypot(player.x - b.state.x, player.z - b.state.z) > AI_ACTIVE) continue;
      let k = this.aiTarget.get(b) ?? 1;
      const [tx, tz] = r.points[k]!;
      if (!this.escapedSet.has(b) && Math.hypot(tx - b.state.x, tz - b.state.z) < AI_ARRIVE) {
        // caminho de ida (quem foge): no último ponto, escapou e para
        if (r.once && k === r.points.length - 1) this.escapedSet.add(b);
        else k = (k + 1) % r.points.length;
        this.aiTarget.set(b, k);
      }
      const [ax, az] = r.points[k]!;
      // devagar ao passar perto do jogador na água (não atropela quem nada); quem foge não diminui
      const near = !r.bold && Math.hypot(player.x - b.state.x, player.z - b.state.z) < 25;
      const throttle = this.escapedSet.has(b) ? 0 : near ? 0.1 : r.throttle;
      b.input = { throttle, steer: steerToward(b.state.x, b.state.z, b.state.yaw, ax, az) };
      this.stepOne(b, b.input, Math.min(dt, 0.05));
      b.model.update(dt, b.state, this.time);
    }
  }

  /** Barco mais perto de um ponto (para entrar), sem os da IA nem os afundados. */
  nearest(p: Vector3, max: number): Boat | null {
    let best: Boat | null = null;
    let bd = max;
    for (const b of this.boats) {
      if (b.sunk) continue;
      const d = Math.hypot(p.x - b.state.x, p.z - b.state.z) - b.spec.length / 2;
      if (d < bd) {
        bd = d;
        best = b;
      }
    }
    return best;
  }
}
