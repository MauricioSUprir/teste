import { hideBoost } from "../city/homeRules";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import { CreatePlane } from "@babylonjs/core/Meshes/Builders/planeBuilder";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { DynamicTexture } from "@babylonjs/core/Materials/Textures/dynamicTexture";
import type { Scene } from "@babylonjs/core/scene";
import { PhysicsRaycastResult } from "@babylonjs/core/Physics/physicsRaycastResult";
import { PhysicsMotionType } from "@babylonjs/core/Physics/v2/IPhysicsEnginePlugin";
import type { PhysicsEngine } from "@babylonjs/core/Physics/v2/physicsEngine";
import { MASK } from "../physics/Physics";
import { profileAt } from "../vehicles/specs";
import type { DriveInput, Vehicle } from "../vehicles/Vehicle";
import type { VehicleSystem } from "../vehicles/VehicleSystem";
import type { LaneSpot, TrafficCar, TrafficSystem } from "../traffic/Traffic";
import type { PeopleSystem, Person } from "../npc/People";
import type { Wanted } from "./Wanted";
import { DEPLOY_RANGE, PURSUIT_IN, PursuitDriver, STOP_SPEED, type XZ, catchUp, pursuitLost, shouldDeploy } from "./pursuit";

/**
 * Modo de cada viatura:
 * - `rota`: anda pelas ruas (trânsito) pelo caminho mais curto até o jogador;
 * - `perseguir`: perto e com o jogador à vista, dirigida pela física, como o carro dele;
 * - `parando`: freando para os policiais descerem;
 * - `parada`: policiais a pé;
 * - `perdida`: desistiu (parada até sair da vista);
 * - `bloqueio`: atravessada na rua à frente do jogador (alerta 3 ou mais).
 */
export type PoliceMode = "rota" | "perseguir" | "parando" | "parada" | "perdida" | "bloqueio";

interface PoliceCar {
  v: Vehicle;
  mode: PoliceMode;
  officers: Person[];
  lights: [Mesh, Mesh];
  /** Carro do trânsito (modo rota). */
  tc: TrafficCar | null;
  driver: PursuitDriver;
  pilot: DriveInput;
  /** Segundos sem ver o jogador / virada. */
  unseen: number;
  flipped: number;
  /** Para onde o motorista mira (depuração). */
  aim: XZ;
  /** Espera (s) até tentar de novo voltar para as ruas. */
  retry: number;
  /** Última vez que olhou: via o jogador? (null = não olhou) — depuração. */
  los: boolean | null;
}

export interface PoliceContext {
  playerPos(): Vector3;
  siren(at: Vector3 | null): void;
  /** Carro do jogador (null a pé). */
  playerCar(): Vehicle | null;
  physics: PhysicsEngine;
  /** Câmera: posição e direção (as viaturas somem só fora da vista). */
  camera(): { pos: Vector3; dir: Vector3 };
  /** Policial encostado no carro parado do jogador: avança a prisão. */
  arrestProgress(amount: number): void;
  toast(message: string): void;
}

/** Viaturas por nível de alerta (limitado pelo perfil de qualidade). */
const MAX_CARS: Record<string, number> = { low: 2, medium: 3, high: 4, ultra: 5, cinematic: 5 };
/** Velocidade da viatura na rota, em relação à via (a polícia corre mais que o trânsito). */
const ROUTE_SPEED = 1.75;
/** Distância (m) em que a viatura perseguindo volta para as ruas. */
const BACK_TO_ROUTE = 90;

/**
 * Polícia: viaturas que perseguem pelas ruas e, perto do jogador, dirigindo
 * de verdade (fechando, encostando na traseira, desviando de parede);
 * policiais descem quando o jogador para ou sai do carro; bloqueio na rua a
 * partir do alerta 3; giroflex e sirene; decide se o jogador está sendo
 * visto (para o alerta esfriar só quando ele despista).
 */
export class PoliceSystem {
  readonly cars: PoliceCar[] = [];
  seen = false;
  /** O jogador está escondido num imóvel dele? (v0.20.0) */
  hideAtHome: () => boolean = () => false;
  /** Fuga pelo mar (v0.24.0): quantas vezes mais rápido o alerta some (1 = normal). */
  escapeBoost: () => number = () => 1;
  /** O helicóptero da polícia está vendo o jogador (v0.26.0). */
  airSees: () => boolean = () => false;
  private spawnTimer = 0;
  private blockTimer = 8;
  private flash = 0;
  /** Segundos com o carro do jogador parado. */
  private stoppedFor = 0;
  private warned = 0;
  private readonly mats: { bar: PBRMaterial; red: StandardMaterial; blue: StandardMaterial; stripe: PBRMaterial; word: StandardMaterial };
  private readonly ray = new PhysicsRaycastResult();
  private readonly ra = new Vector3();
  private readonly rb = new Vector3();

  constructor(
    private readonly scene: Scene,
    private readonly vehicles: VehicleSystem,
    private readonly traffic: TrafficSystem,
    private readonly people: PeopleSystem,
    private readonly wanted: Wanted,
    private readonly profile: string,
    private readonly ctx: PoliceContext,
  ) {
    const bar = new PBRMaterial("viatura-barra", scene);
    bar.albedoColor = new Color3(0.05, 0.05, 0.06);
    bar.roughness = 0.4;
    const lamp = (name: string, c: Color3) => {
      const m = new StandardMaterial(name, scene);
      m.disableLighting = true;
      m.emissiveColor = c;
      return m;
    };
    const stripe = new PBRMaterial("viatura-faixa", scene);
    stripe.albedoColor = Color3.FromHexString("#00B8C8");
    stripe.roughness = 0.35;
    stripe.metallic = 0.2;
    const tex = new DynamicTexture("viatura-texto", { width: 512, height: 128 }, scene, true);
    const g = tex.getContext() as CanvasRenderingContext2D;
    g.clearRect(0, 0, 512, 128);
    g.fillStyle = "#0b2a4a";
    g.font = "bold 92px Arial, sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText("POLÍCIA", 256, 68);
    tex.hasAlpha = true;
    tex.update();
    const word = new StandardMaterial("viatura-palavra", scene);
    word.diffuseTexture = tex;
    word.useAlphaFromDiffuseTexture = true;
    word.backFaceCulling = false;
    this.mats = { bar, red: lamp("giroflex-vermelho", new Color3(1, 0.05, 0.05)), blue: lamp("giroflex-azul", new Color3(0.1, 0.3, 1)), stripe, word };
  }

  /** Pinta a viatura: faixas, nome nas portas e giroflex no teto. */
  private livery(v: Vehicle): [Mesh, Mesh] {
    const s = v.spec;
    if (s.kind !== "car") throw new Error("a viatura é sempre um carro");
    const roof = profileAt(s.profile.roof, (s.profile.roofPanel[0] + s.profile.roofPanel[1]) / 2);
    const scene = this.scene;
    const part = (w: number, h: number, d: number, x: number, y: number, z: number, m: PBRMaterial | StandardMaterial) => {
      const b = CreateBox("viatura-peca", { width: w, height: h, depth: d }, scene);
      b.parent = v.root;
      b.position.set(x, y, z);
      b.material = m;
      b.isPickable = false;
      return b;
    };
    part(1.05, 0.09, 0.26, 0, roof + 0.05, -0.15, this.mats.bar);
    const red = part(0.42, 0.08, 0.2, -0.27, roof + 0.12, -0.15, this.mats.red);
    const blue = part(0.42, 0.08, 0.2, 0.27, roof + 0.12, -0.15, this.mats.blue);
    const beltY = profileAt(s.profile.belt, 0.5);
    for (const side of [-1, 1]) {
      part(0.012, 0.13, s.length * 0.72, side * (s.width / 2 - 0.005), beltY - 0.3, 0, this.mats.stripe);
      const w = CreatePlane("viatura-nome", { width: 0.95, height: 0.24 }, scene);
      w.parent = v.root;
      w.position.set(side * (s.width / 2 + 0.002), beltY - 0.12, 0.15);
      w.rotation.y = side * Math.PI / 2 * -1;
      w.material = this.mats.word;
      w.isPickable = false;
    }
    return [red, blue];
  }

  /** Rota das viaturas: onde o jogador (ou o carro dele) vai estar daqui a pouco. */
  private readonly target = (): XZ & { y: number } => {
    const t = this.ctx.playerPos();
    const car = this.ctx.playerCar();
    if (!car) return { x: t.x, y: t.y, z: t.z };
    const v = car.body.getLinearVelocity();
    return { x: t.x + v.x * 1.5, y: t.y, z: t.z + v.z * 1.5 };
  };

  private newCar(v: Vehicle, mode: PoliceMode, tc: TrafficCar | null): PoliceCar {
    const c: PoliceCar = {
      v,
      mode,
      officers: [],
      lights: this.livery(v),
      tc,
      driver: new PursuitDriver(),
      pilot: { throttle: 0, steer: 0, handbrake: false },
      unseen: 0,
      flipped: 0,
      aim: { x: 0, z: 0 },
      retry: 0,
      los: null,
    };
    this.cars.push(c);
    return c;
  }

  private spawnChaser(): void {
    const q = this.traffic.spawnPoint(70, 160);
    if (!q) return;
    const tc = this.traffic.add(q.edge, q.s, 1, 1, this.target, ROUTE_SPEED);
    this.newCar(tc.v, "rota", tc);
  }

  /** Câmera vê o ponto? (as viaturas só aparecem e somem fora da vista) */
  private inView(p: Vector3): boolean {
    const cam = this.ctx.camera();
    const dx = p.x - cam.pos.x;
    const dy = p.y + 1 - cam.pos.y;
    const dz = p.z - cam.pos.z;
    const d = Math.hypot(dx, dy, dz);
    if (d > 220) return false;
    if (d < 6) return true;
    return (dx * cam.dir.x + dy * cam.dir.y + dz * cam.dir.z) / d > 0.45;
  }

  /** Bateu em algo do cenário (parado)? Carros e pessoas não tapam a vista nem são parede. */
  private hitScenery(): boolean {
    return this.ray.hasHit && (!this.ray.body || this.ray.body.getMotionType() === PhysicsMotionType.STATIC);
  }

  /** Nada do cenário entre a viatura e o jogador. */
  private lineOfSight(from: Vector3, to: Vector3): boolean {
    this.ra.set(from.x, from.y + 1.4, from.z);
    this.rb.set(to.x, to.y + 1.1, to.z);
    this.ctx.physics.raycastToRef(this.ra, this.rb, this.ray, { collideWith: MASK.world });
    const blocked = this.hitScenery();
    this.lastBlock = blocked ? (this.ray.body?.transformNode?.name ?? "?") : "";
    return !blocked;
  }
  /** O que tapou a vista da última vez (depuração). */
  private lastBlock = "";

  /** Espaço livre (m) à frente da viatura numa direção (ângulo em relação à frente). */
  private whisker(v: Vehicle, angle: number, len: number): number {
    const yaw = v.yaw + angle;
    const half = v.spec.length / 2;
    this.ra.set(v.position.x, v.position.y + 0.8, v.position.z);
    this.rb.set(this.ra.x + Math.sin(yaw) * (len + half), this.ra.y, this.ra.z + Math.cos(yaw) * (len + half));
    this.ctx.physics.raycastToRef(this.ra, this.rb, this.ray, { collideWith: MASK.world, ignoreBody: v.body });
    // chão e rampa (subida da rua) não contam como parede; o carro do jogador é o alvo, não obstáculo
    if (!this.ray.hasHit || this.ray.hitNormalWorld.y > 0.7) return Infinity;
    const hit = this.ray.body;
    if (hit && hit.getMotionType() !== PhysicsMotionType.STATIC && (hit === this.ctx.playerCar()?.body || !this.vehicles.vehicles.some((o) => o.body === hit))) return Infinity;
    return Math.max(0, Vector3.Distance(this.ra, this.ray.hitPointWorld) - half);
  }

  /** Sai do trânsito e passa a dirigir pela física. */
  private startPursuit(c: PoliceCar): void {
    const v = c.v;
    const speed = c.tc ? c.tc.speed : v.speed;
    if (c.tc) this.traffic.release(v);
    c.tc = null;
    v.ai = true;
    const wasDynamic = v.dynamic;
    c.pilot.throttle = 0;
    c.pilot.steer = 0;
    c.pilot.handbrake = false;
    v.pilot = c.pilot;
    v.setDynamic(true);
    // vinha andando pela rua: a física continua da mesma velocidade
    if (!wasDynamic) v.setForwardSpeed(speed);
    v.setLights(this.vehicles.headlightsOn);
    c.mode = "perseguir";
    c.driver = new PursuitDriver();
    c.unseen = 0;
    c.flipped = 0;
  }

  /** Volta para as ruas (encaixa na faixa mais perto, na mesma direção). Falso se não der. */
  private backToRoute(c: PoliceCar, chase: boolean): boolean {
    const v = c.v;
    // procurar a faixa custa: no máximo duas vezes por segundo
    c.retry = 0.5;
    if (v.upY < 0.8) return false;
    // longe da vista pode encaixar de mais longe (ninguém vê o pulo)
    const spot: LaneSpot | null = this.traffic.nearestLane(v.position.x, v.position.y, v.position.z, v.yaw, this.inView(v.position) ? 2.5 : 10);
    if (!spot) return false;
    v.pilot = null;
    c.tc = this.traffic.adopt(v, spot, chase ? this.target : null, chase ? ROUTE_SPEED : 1);
    c.mode = "rota";
    return true;
  }

  /** Viatura desistiu: para onde está (vira um carro parado comum até sair da vista). */
  private lose(c: PoliceCar): void {
    c.mode = "perdida";
    c.v.pilot = null;
    c.v.ai = false;
    c.v.setLights(false);
  }

  /** Para a viatura perto do jogador e desce os policiais. */
  private deploy(c: PoliceCar): void {
    if (c.tc) this.traffic.release(c.v);
    c.tc = null;
    c.v.pilot = null;
    c.v.ai = false;
    c.mode = "parada";
    const yaw = c.v.yaw;
    const right = new Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
    const n = this.profile === "low" ? 1 : 2;
    for (let i = 0; i < n; i++) {
      const side = i === 0 ? -1 : 1;
      const at = c.v.position.add(right.scale(side * (c.v.spec.width / 2 + 0.7)));
      c.officers.push(this.people.spawn("policial", new Vector3(at.x, at.y + 0.05, at.z), yaw));
    }
  }

  /**
   * Bloqueio: duas viaturas atravessadas na rua à frente do jogador, com
   * policiais do lado. Dá para passar empurrando (os carros são da física) ou
   * pela contramão.
   */
  private roadblock(car: Vehicle): boolean {
    const vel = car.body.getLinearVelocity();
    const sp = Math.hypot(vel.x, vel.z);
    if (sp < 1) return false;
    const dir = { x: vel.x / sp, z: vel.z / sp };
    const spot = this.traffic.roadAhead(car.position, dir, 130, 230);
    if (!spot || this.inView(new Vector3(spot.x, spot.y, spot.z)) && Math.hypot(spot.x - car.position.x, spot.z - car.position.z) < 150) return false;
    const c = this.traffic.lanesCenter(spot);
    const right = { x: Math.cos(spot.yaw), z: -Math.sin(spot.yaw) };
    const fwd = { x: Math.sin(spot.yaw), z: Math.cos(spot.yaw) };
    const len = this.vehicles.masters[1]!.spec.length;
    // dois carros de lado, nariz com nariz, um pouco tortos, cobrindo as faixas
    const off = Math.max(len / 2 + 0.3, c.width / 4 + 0.6);
    for (const side of [-1, 1]) {
      const at = new Vector3(c.x + right.x * side * off, c.y, c.z + right.z * side * off);
      const yaw = spot.yaw + side * (Math.PI / 2 - 0.22);
      const v = this.vehicles.spawn(1, 1, at, yaw);
      const pc = this.newCar(v, "bloqueio", null);
      // policial atrás do carro, olhando para quem vem
      const o = new Vector3(at.x + fwd.x * 2.6, c.y + 0.05, at.z + fwd.z * 2.6);
      if (this.profile !== "low" || side < 0) pc.officers.push(this.people.spawn("policial", o, spot.yaw + Math.PI));
    }
    return true;
  }

  /** Testes: põe uma viatura na rua perto de (x, z), andando na direção `yaw`. */
  spawnChaserAt(x: number, z: number, yaw: number): boolean {
    const spot = this.traffic.nearestLane(x, 0, z, yaw, 12);
    if (!spot) return false;
    // na faixa pedida (a mais perto do ponto), não numa sorteada
    const tc = this.traffic.add(spot.edge, spot.s, 1, 1, this.target, ROUTE_SPEED, spot.lane);
    this.newCar(tc.v, "rota", tc);
    return true;
  }

  /**
   * Viatura parada na frente de uma delegacia (v0.11.0): pintada, com o
   * giroflex aceso e parado, sem policial. Dá para entrar e sair com ela.
   */
  parked(at: Vector3, yaw: number): Vehicle {
    const v = this.vehicles.spawn(1, 1, at, yaw);
    this.livery(v);
    return v;
  }

  /** Viatura da história (v0.35.0): um carro qualquer ganha as faixas, o nome e o giroflex. */
  paint(v: Vehicle): void {
    this.livery(v);
  }

  /** Testes: tira todas as viaturas. */
  clear(): void {
    for (let i = this.cars.length - 1; i >= 0; i--) this.drop(i);
  }

  /** Testes: monta um bloqueio agora, se houver rua à frente do carro do jogador. */
  tryRoadblock(): boolean {
    const car = this.ctx.playerCar();
    return !!car && this.roadblock(car);
  }

  /** Viaturas que a IA está dirigindo pela física (para o som do motor). */
  get drivingCars(): Vehicle[] {
    return this.cars.filter((c) => c.mode === "perseguir" || c.mode === "parando").map((c) => c.v);
  }

  /** Estado das viaturas (testes). */
  debug(): Array<{ id: string; mode: PoliceMode; d: number; speed: number; officers: number; dynamic: boolean; aim: XZ; unseen: number; los: boolean | null; block: string; x: number; z: number }> {
    const p = this.ctx.playerPos();
    return this.cars.map((c) => ({
      id: c.v.id,
      mode: c.mode,
      d: Math.hypot(c.v.position.x - p.x, c.v.position.z - p.z),
      speed: c.tc ? c.tc.speed : c.v.speed,
      officers: c.officers.length,
      dynamic: c.v.dynamic,
      aim: c.aim,
      unseen: c.unseen,
      los: c.los,
      block: this.lastBlock,
      x: c.v.position.x,
      z: c.v.position.z,
    }));
  }

  private drop(i: number): void {
    const c = this.cars[i]!;
    if (c.tc) this.traffic.release(c.v);
    c.v.pilot = null;
    this.vehicles.remove(c.v);
    this.cars.splice(i, 1);
  }

  update(dt: number): void {
    const p = this.ctx.playerPos();
    const level = this.wanted.level;
    const car = this.ctx.playerCar();
    const driving = !!car;
    this.stoppedFor = driving && Math.abs(car.speed) < STOP_SPEED ? this.stoppedFor + dt : 0;
    const vel = car ? car.body.getLinearVelocity() : null;
    this.flash += dt;
    const on = Math.floor(this.flash * 5) % 2 === 0;
    let sirenDist = Infinity;
    let sirenAt: Vector3 | null = null;
    this.seen = false;
    let arrest = 0;
    for (let i = this.cars.length - 1; i >= 0; i--) {
      const c = this.cars[i]!;
      const v = c.v;
      // o jogador pegou a viatura (ou o trânsito tirou o carro da cidade)
      if (v.driven || !this.vehicles.vehicles.includes(v)) {
        if (v.driven) {
          v.pilot = null;
          if (c.tc) this.traffic.release(v);
          this.cars.splice(i, 1);
        } else this.cars.splice(i, 1);
        continue;
      }
      // viatura pegando fogo ou destruída: os policiais largam (fica como cenário, sem giroflex)
      if (v.state === "fogo" || v.state === "destruido") {
        v.pilot = null;
        if (c.tc) this.traffic.release(v);
        v.letGo();
        c.lights[0].isVisible = false;
        c.lights[1].isVisible = false;
        this.cars.splice(i, 1);
        continue;
      }
      const d = Math.hypot(v.position.x - p.x, v.position.z - p.z);
      // giroflex piscando (alternado)
      c.lights[0].isVisible = level > 0 ? on : true;
      c.lights[1].isVisible = level > 0 ? !on : true;
      if (level > 0 && d < sirenDist) {
        sirenDist = d;
        sirenAt = v.position;
      }
      switch (c.mode) {
        case "rota": {
          // a viatura bateu e saiu do trânsito: já está na física, persegue dali
          if (!c.tc || !this.traffic.cars.includes(c.tc)) {
            c.tc = null;
            if (level > 0) this.startPursuit(c);
            else this.lose(c);
            break;
          }
          // acompanha a fuga: nunca mais devagar que o jogador
          const sp = car ? Math.abs(car.speed) : 0;
          c.tc.minCruise = level > 0 ? Math.min(50, sp * 1.12 + 7) : 0;
          if (level > 0 && shouldDeploy(d, driving, this.stoppedFor)) this.deploy(c);
          else if (level > 0 && driving && d < PURSUIT_IN && (c.los = this.lineOfSight(v.position, p))) this.startPursuit(c);
          if (d < 38) this.seen = true;
          break;
        }
        case "perseguir": {
          c.retry -= dt;
          if (level === 0) {
            // alerta zerou: volta a rodar pela rua, sem perseguir
            if (c.retry <= 0 && !this.backToRoute(c, false)) this.lose(c);
            break;
          }
          const see = d < 150 && this.lineOfSight(v.position, p);
          c.los = see;
          c.unseen = see ? 0 : c.unseen + dt;
          if (see && d < 70) this.seen = true;
          c.flipped = v.upY < 0.4 ? c.flipped + dt : 0;
          const fast = Math.abs(v.speed);
          const reach = Math.max(12, fast * 1.6);
          const cmd = c.driver.update(dt, {
            pos: { x: v.position.x, z: v.position.z },
            yaw: v.yaw,
            speed: v.speed,
            target: { x: p.x, z: p.z },
            targetVel: vel ? { x: vel.x, z: vel.z } : { x: 0, z: 0 },
            targetYaw: car ? car.yaw : 0,
            left: this.whisker(v, -0.45, reach * 0.8),
            center: this.whisker(v, 0, reach),
            right: this.whisker(v, 0.45, reach * 0.8),
            maxSpeed: v.spec.topSpeed * v.top,
          });
          c.aim = cmd.aim;
          c.pilot.throttle = cmd.throttle;
          c.pilot.steer = cmd.steer;
          c.pilot.handbrake = cmd.handbrake;
          const boost = catchUp(d);
          v.power = boost.power;
          v.top = boost.top;
          v.setLights(this.vehicles.headlightsOn);
          if (shouldDeploy(d, driving, this.stoppedFor)) c.mode = "parando";
          else if (c.retry <= 0 && (d > BACK_TO_ROUTE || c.unseen > 4 || pursuitLost(d, c.unseen, c.flipped))) {
            // longe ou sem ver: volta para as ruas; se nem isso der (virada, fora da rua), desiste
            if (!this.backToRoute(c, true) && pursuitLost(d, c.unseen, c.flipped)) this.lose(c);
          }
          break;
        }
        case "parando": {
          // freia e desce; se o jogador arrancar de novo, volta a perseguir
          // (freio só acima de 1,5 m/s: mais devagar, o pedal de freio vira ré)
          c.pilot.throttle = v.speed > 1.5 ? -1 : 0;
          c.pilot.steer = 0;
          c.pilot.handbrake = false;
          v.setLights(this.vehicles.headlightsOn);
          if (driving && this.stoppedFor === 0 && d > DEPLOY_RANGE + 6) c.mode = "perseguir";
          else if (Math.abs(v.speed) < 1.6) this.deploy(c);
          if (d < 38) this.seen = true;
          break;
        }
        default:
          if (d < 38) this.seen = true;
      }
      // policiais encostados no carro parado do jogador: abrem a porta e prendem
      if (car && this.stoppedFor > 0.5) {
        const hostile = level >= 2;
        for (const o of c.officers) {
          if (!o.alive) continue;
          const od = Math.hypot(o.feet.x - car.position.x, o.feet.z - car.position.z);
          if (od < (hostile ? 15 : car.spec.length / 2 + 1.6)) arrest += dt / (hostile ? 4 : 2.5);
        }
      }
      // viatura que saiu do caso: some longe ou fora da vista
      const gone =
        d > 260 ||
        (c.mode === "bloqueio" && (level === 0 || d > 230) && !this.inView(v.position)) ||
        (c.mode === "perdida" && (d > 60 || level === 0) && !this.inView(v.position)) ||
        (c.mode !== "bloqueio" && c.mode !== "perseguir" && (d > 170 || (level === 0 && d > 90)) && !this.inView(v.position));
      if (gone) this.drop(i);
    }
    if (arrest > 0 && level > 0) {
      // dá uns segundos para o jogador arrancar e escapar
      this.ctx.arrestProgress(Math.min(arrest, dt * 0.55));
      this.warned -= dt;
      if (this.warned <= 0) {
        this.warned = 8;
        this.ctx.toast("Polícia: desce do carro com a mão na cabeça!");
      }
    }
    for (const person of this.people.people) {
      if (person.role !== "policial" || !person.alive) continue;
      if (Vector3.Distance(person.feet, p) < 55 && this.people.canSee(person, p)) {
        this.seen = true;
        break;
      }
    }
    // o helicóptero vendo de cima também conta (v0.26.0)
    if (!this.seen && this.airSees()) this.seen = true;
    // escondido num imóvel seu (v0.20.0), longe da vista: a polícia perde o rastro mais rápido
    this.wanted.update(dt * hideBoost(this.hideAtHome(), this.seen) * (this.seen ? 1 : this.escapeBoost()), this.seen);
    this.ctx.siren(level > 0 && sirenDist < 200 ? sirenAt : null);
    if (level === 0) return;
    // bloqueio na rua à frente (alerta 3+), com o jogador correndo de carro
    this.blockTimer -= dt;
    if (level >= 3 && car && Math.abs(car.speed) > 12 && this.blockTimer <= 0 && !this.cars.some((c) => c.mode === "bloqueio")) {
      this.blockTimer = this.roadblock(car) ? 35 : 2;
    }
    this.spawnTimer -= dt;
    if (this.spawnTimer > 0) return;
    this.spawnTimer = 3;
    const active = this.cars.filter((c) => c.mode === "rota" || c.mode === "perseguir" || c.mode === "parando" || (c.mode === "parada" && Math.hypot(c.v.position.x - p.x, c.v.position.z - p.z) < 70)).length;
    if (active < Math.min(level, MAX_CARS[this.profile] ?? 3)) this.spawnChaser();
  }
}
