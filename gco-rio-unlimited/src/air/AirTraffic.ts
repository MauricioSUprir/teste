import type { Scene } from "@babylonjs/core/scene";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import { AEROPORTO } from "../world/regiao/aeroporto";
import { Aircraft } from "./AircraftSystem";
import type { Livery } from "./planeModel";
import { type Route, type RoutePoint, poseAt } from "./route";
import { AI_FLEET, AI_GATES, apHoldRoute, apLandingRoute, apTakeoffRoute, apTaxiOutRoute, onApRunway, runwayClearS } from "./routeAeroporto";

/**
 * Aviões da IA do aeroporto grande: cada um tem um portão e roda o ciclo
 * portão → taxi → ponto de espera → decolagem e circuito → pouso → portão,
 * andando nos trilhos de `routeAeroporto.ts`.
 *
 * Regras de tráfego (simples, como uma torre):
 * - um de cada vez na pista: quem decola espera no ponto de espera, quem
 *   chega ao portão Q dá uma volta de espera sobre o mar;
 * - quem está no ar tem preferência: ninguém sai do ponto de espera com
 *   avião pousando, esperando no ar ou chegando ao portão Q;
 * - ninguém usa a pista com o jogador nela (a pé, de carro ou de avião);
 * - no chão, quem tem outro avião logo à frente para e espera.
 */
export type TrafficPhase = "portao" | "taxi" | "espera-pista" | "decolagem" | "espera-ar" | "pouso";

/** Pinturas dos aviões da IA (faixa e filete). */
const LIVERIES: Livery[] = [
  { stripe: [0.55, 0.06, 0.08, 1], accent: [0.9, 0.9, 0.92, 1] },
  { stripe: [0.08, 0.36, 0.2, 1], accent: [0.95, 0.78, 0.2, 1] },
  { stripe: [0.16, 0.16, 0.2, 1], accent: [0.92, 0.42, 0.08, 1] },
];

/** Tempo no portão entre um voo e outro (s). */
const TURNAROUND = { min: 70, max: 160 } as const;
/** Distância à frente (m) e meia-abertura do cone (rad) em que um avião no chão para por causa de outro. */
const AHEAD = 42;
const AHEAD_COS = Math.cos(0.6);
/** Antes do fim da decolagem (m): perto do portão Q, quem decola já conta como chegando. */
const ARRIVING = 900;

interface Legs {
  out: Route;
  takeoff: Route;
  landing: Route;
}

class AiPlane {
  phase: TrafficPhase = "portao";
  route: Route | null = null;
  s = 0;
  /** Até onde (m) da rota atual a pista está sendo usada. */
  clearS = 0;
  /** Tempo restante no portão (s). */
  wait = 0;
  blocked = false;
  pose: RoutePoint;

  constructor(
    readonly a: Aircraft,
    readonly index: number,
    readonly legs: Legs,
  ) {
    this.pose = legs.out.pts[0]!;
  }

  /** No trecho da rota que usa a pista (ou chegando nela). */
  get usingRunway(): boolean {
    return (this.phase === "decolagem" || this.phase === "pouso") && this.s < this.clearS;
  }
}

export interface TrafficInfo {
  id: string;
  /** Modelo (albatroz, fragata). */
  model: string;
  /** Vaga do portão deste avião. */
  gateX: number;
  gateZ: number;
  phase: TrafficPhase;
  x: number;
  y: number;
  z: number;
  yaw: number;
  v: number;
  s: number;
  length: number;
  gear: number;
  onGround: boolean;
  blocked: boolean;
}

export class AirTraffic {
  readonly planes: AiPlane[] = [];
  /** Multiplica a velocidade do ciclo (testes). */
  timeScale = 1;
  private readonly hold: Route;
  private time = 0;
  private seed = 7;

  constructor(scene: Scene, count = AI_GATES.length) {
    this.hold = apHoldRoute();
    for (let i = 0; i < Math.min(count, AI_GATES.length); i++) {
      const g = AI_GATES[i]!;
      const a = new Aircraft(scene, { spec: AI_FLEET[i]!, x: g.x, z: g.z, yaw: g.yaw }, AEROPORTO.floor, LIVERIES[i % LIVERIES.length]);
      const legs = { out: apTaxiOutRoute(g, i), takeoff: apTakeoffRoute(i), landing: apLandingRoute(g, i) };
      this.planes.push(new AiPlane(a, i, legs));
    }
    // começo espalhado: um no circuito, um saindo logo e um no portão
    const [p0, p1, p2] = this.planes;
    if (p0) this.start(p0, "decolagem", p0.legs.takeoff, 1500);
    if (p1) p1.wait = 20;
    if (p2) p2.wait = 150;
    for (const p of this.planes) this.place(p, 0);
  }

  get shadowCasters(): Mesh[] {
    return this.planes.flatMap((p) => p.a.model.meshes);
  }

  /**
   * Avança o ciclo. `playerOnRunway`: o jogador (a pé, de carro ou de avião)
   * está na pista ou perto dela, baixo.
   */
  update(dt: number, playerOnRunway: boolean): void {
    const step = dt * this.timeScale;
    this.time += dt;
    // quem está parado por causa de outro (no chão)
    for (const p of this.planes) p.blocked = this.blockedOnGround(p);
    for (const p of this.planes) {
      if (p.phase === "portao") {
        p.wait -= step;
        if (p.wait <= 0) this.start(p, "taxi", p.legs.out, 0);
      } else if (p.phase === "espera-pista") {
        if (this.canDepart(p, playerOnRunway)) this.start(p, "decolagem", p.legs.takeoff, 0);
      } else if (p.route && !p.blocked) {
        // no ar ninguém para; a rota diz a velocidade (com um mínimo para sair do lugar)
        p.s += Math.max(p.pose.v, 1.5) * step;
        if (p.s >= p.route.length) this.finish(p, playerOnRunway);
      }
      this.place(p, dt);
    }
  }

  /** Estado de cada avião (testes e depuração). */
  info(): TrafficInfo[] {
    return this.planes.map((p) => ({
      id: p.a.id,
      model: p.a.spec.id,
      gateX: p.legs.out.pts[0]!.x,
      gateZ: p.legs.out.pts[0]!.z,
      phase: p.phase,
      x: p.pose.x,
      y: p.pose.y,
      z: p.pose.z,
      yaw: p.pose.yaw,
      v: p.phase === "portao" || p.phase === "espera-pista" || p.blocked ? 0 : p.pose.v,
      s: p.s,
      length: p.route?.length ?? 0,
      gear: p.pose.gear,
      onGround: p.pose.ground,
      blocked: p.blocked,
    }));
  }

  /** O mais perto de (x, y, z) com o motor ligado: distância e força do motor (para o som). */
  nearest(x: number, y: number, z: number): { d: number; power: number } | null {
    let best: { d: number; power: number } | null = null;
    for (const p of this.planes) {
      if (p.phase === "portao") continue;
      const d = Math.hypot(p.pose.x - x, p.pose.y - y, p.pose.z - z);
      if (!best || d < best.d) best = { d, power: p.phase === "espera-pista" || p.blocked ? 0.12 : p.pose.power };
    }
    return best;
  }

  /** Leva o avião `i` para uma fase (testes). */
  force(i: number, phase: TrafficPhase, s = 0): boolean {
    const p = this.planes[i];
    if (!p) return false;
    const route = phase === "taxi" ? p.legs.out : phase === "decolagem" ? p.legs.takeoff : phase === "pouso" ? p.legs.landing : phase === "espera-ar" ? this.hold : null;
    if (route) this.start(p, phase, route, s);
    else {
      p.phase = phase;
      p.route = null;
      p.s = 0;
      p.wait = phase === "portao" ? 1e9 : 0;
      p.pose = phase === "portao" ? p.legs.out.pts[0]! : p.legs.out.pts[p.legs.out.pts.length - 1]!;
    }
    this.place(p, 0);
    return true;
  }

  private start(p: AiPlane, phase: TrafficPhase, route: Route, s: number): void {
    p.phase = phase;
    p.route = route;
    p.s = s;
    p.clearS = phase === "decolagem" || phase === "pouso" ? runwayClearS(route) : 0;
    p.pose = poseAt(route, s);
  }

  private finish(p: AiPlane, playerOnRunway: boolean): void {
    if (p.phase === "taxi") {
      p.phase = "espera-pista";
      p.route = null;
      p.pose = p.legs.out.pts[p.legs.out.pts.length - 1]!;
    } else if (p.phase === "decolagem" || p.phase === "espera-ar") {
      if (this.canLand(p, playerOnRunway)) this.start(p, "pouso", p.legs.landing, 0);
      else this.start(p, "espera-ar", this.hold, 0);
    } else if (p.phase === "pouso") {
      p.phase = "portao";
      p.route = null;
      p.pose = p.legs.landing.pts[p.legs.landing.pts.length - 1]!;
      p.wait = TURNAROUND.min + this.rand() * (TURNAROUND.max - TURNAROUND.min);
    }
  }

  /** Pode entrar na pista e decolar? */
  private canDepart(p: AiPlane, playerOnRunway: boolean): boolean {
    if (playerOnRunway) return false;
    for (const o of this.planes) {
      if (o === p) continue;
      if (o.usingRunway || o.phase === "espera-ar") return false;
      // chegando ao portão Q: o pouso dele vem antes
      if (o.phase === "decolagem" && o.route && o.s > o.route.length - ARRIVING) return false;
    }
    return true;
  }

  /** Pode começar o pouso no portão Q? */
  private canLand(p: AiPlane, playerOnRunway: boolean): boolean {
    if (playerOnRunway) return false;
    return !this.planes.some((o) => o !== p && o.usingRunway);
  }

  /** No chão, com outro avião logo à frente (no sentido em que anda): espera. */
  private blockedOnGround(p: AiPlane): boolean {
    if (!p.route || !p.pose.ground || p.phase === "portao" || p.phase === "espera-pista") return false;
    // sentido do movimento: para onde a rota vai nos próximos metros (de ré, para trás)
    const next = poseAt(p.route, p.s + 3);
    let dx = next.x - p.pose.x;
    let dz = next.z - p.pose.z;
    const l = Math.hypot(dx, dz);
    if (l < 1e-6) return false;
    dx /= l;
    dz /= l;
    for (const o of this.planes) {
      if (o === p || !o.pose.ground) continue;
      const ox = o.pose.x - p.pose.x;
      const oz = o.pose.z - p.pose.z;
      const d = Math.hypot(ox, oz);
      if (d > AHEAD || d < 1e-6) continue;
      if ((ox * dx + oz * dz) / d < AHEAD_COS) continue;
      // os dois se vendo de frente: o de número menor passa
      if (o.route && o.pose.ground && o.index > p.index && this.sees(o, p)) continue;
      return true;
    }
    return false;
  }

  private sees(o: AiPlane, p: AiPlane): boolean {
    if (!o.route) return false;
    const next = poseAt(o.route, o.s + 3);
    const dx = next.x - o.pose.x;
    const dz = next.z - o.pose.z;
    const l = Math.hypot(dx, dz) || 1;
    const px = p.pose.x - o.pose.x;
    const pz = p.pose.z - o.pose.z;
    const d = Math.hypot(px, pz) || 1;
    return d <= AHEAD && (px * dx + pz * dz) / (d * l) >= AHEAD_COS;
  }

  /** Copia a pose da rota para o avião (modelo, caixa de colisão, luzes). */
  private place(p: AiPlane, dt: number): void {
    if (p.route) p.pose = poseAt(p.route, p.s);
    const s = p.a.state;
    const q = p.pose;
    s.x = q.x;
    s.y = q.y;
    s.z = q.z;
    s.yaw = q.yaw;
    s.pitch = q.pitch;
    s.roll = q.roll;
    s.speed = p.phase === "portao" || p.phase === "espera-pista" || p.blocked ? 0 : q.v;
    s.gear = q.gear;
    s.onGround = q.ground;
    s.engine = p.phase === "portao" ? 0 : Math.max(0.12, q.power);
    s.throttle = s.engine;
    p.a.sync();
    p.a.model.update(dt, s, this.time);
  }

  private rand(): number {
    this.seed = (this.seed * 1664525 + 1013904223) >>> 0;
    return this.seed / 4294967296;
  }
}

/** Jogador na pista ou perto dela, baixo (a IA não usa a pista). */
export function playerNearRunway(x: number, y: number, z: number): boolean {
  return onApRunway(x, z, 40) && y < AEROPORTO.floor + 60;
}
