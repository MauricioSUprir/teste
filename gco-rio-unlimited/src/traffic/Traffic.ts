import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { createRng } from "../core/math";
import type { RoadEdge, RoadGraph } from "../world/roads";
import type { Vehicle } from "../vehicles/Vehicle";
import type { VehicleSystem } from "../vehicles/VehicleSystem";

/**
 * Trânsito: carros da IA andando pela rede viária. Cada carro segue a faixa
 * (mão à direita), faz curvas suaves nos cruzamentos (um carro por vez em
 * cada cruzamento) e controla a velocidade pelo que tem à frente: outro
 * carro, o carro do jogador, pedestres e o próprio jogador. Buzina quando fica
 * parado por causa do jogador.
 */

export type XZ = { x: number; z: number };

/** Recuo das faixas no cruzamento (onde começa a curva). */
const TRIM = 7.5;
const ACCEL = 2.4;
const BRAKE = 6.5;

/** Trecho reto da faixa, recuado nos cruzamentos (função pura). */
export function laneSegment(g: RoadGraph, e: RoadEdge, lane: number): { a: XZ; b: XZ; dir: XZ; len: number } {
  const l = e.lanes[Math.min(lane, e.lanes.length - 1)]!;
  const dx = l.b[0] - l.a[0];
  const dz = l.b[1] - l.a[1];
  const len = Math.hypot(dx, dz) || 1;
  const dir = { x: dx / len, z: dz / len };
  const t0 = g.nodes[e.from]!.kind === "cruzamento" ? TRIM : 0;
  const t1 = g.nodes[e.to]!.kind === "cruzamento" ? TRIM : 0;
  const a = { x: l.a[0] + dir.x * t0, z: l.a[1] + dir.z * t0 };
  const b = { x: l.b[0] - dir.x * t1, z: l.b[1] - dir.z * t1 };
  return { a, b, dir, len: Math.max(0.5, len - t0 - t1) };
}

/** Curva do cruzamento: Bézier quadrática entre o fim de uma faixa e o começo da outra (função pura). */
export function turnCurve(p0: XZ, d0: XZ, p1: XZ, d1: XZ, steps = 10): XZ[] {
  // ponto de controle: cruzamento das duas retas; se forem paralelas, o meio
  const cross = d0.x * d1.z - d0.z * d1.x;
  let c: XZ;
  if (Math.abs(cross) < 1e-3) c = { x: (p0.x + p1.x) / 2, z: (p0.z + p1.z) / 2 };
  else {
    const t = ((p1.x - p0.x) * d1.z - (p1.z - p0.z) * d1.x) / cross;
    c = { x: p0.x + d0.x * t, z: p0.z + d0.z * t };
  }
  const out: XZ[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const u = 1 - t;
    out.push({ x: u * u * p0.x + 2 * u * t * c.x + t * t * p1.x, z: u * u * p0.z + 2 * u * t * c.z + t * t * p1.z });
  }
  return out;
}

/** Comprimento de uma linha poligonal. */
export const pathLength = (p: XZ[]): number => p.slice(1).reduce((s, q, i) => s + Math.hypot(q.x - p[i]!.x, q.z - p[i]!.z), 0);

/** Ponto e direção a uma distância `s` ao longo da linha. */
export function pointAt(p: XZ[], s: number): { x: number; z: number; yaw: number } {
  let rest = s;
  for (let i = 0; i + 1 < p.length; i++) {
    const a = p[i]!;
    const b = p[i + 1]!;
    const l = Math.hypot(b.x - a.x, b.z - a.z);
    if (rest <= l || i === p.length - 2) {
      const t = l > 1e-6 ? Math.min(1, rest / l) : 0;
      return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, yaw: Math.atan2(b.x - a.x, b.z - a.z) };
    }
    rest -= l;
  }
  const last = p[p.length - 1]!;
  return { x: last.x, z: last.z, yaw: 0 };
}

export interface Obstacle {
  x: number;
  z: number;
  /** Folga extra de parada (m): meio comprimento do obstáculo + distância de segurança. */
  gap: number;
  isPlayer: boolean;
}

interface TrafficCar {
  v: Vehicle;
  edge: RoadEdge;
  lane: number;
  path: XZ[];
  pathLen: number;
  s: number;
  turning: boolean;
  speed: number;
  steer: number;
  /** Nó (cruzamento) que este carro está atravessando. */
  lock: number;
  waited: number;
  blockedByPlayer: number;
  honkCooldown: number;
  /** Perseguição (polícia): escolhe as ruas que levam ao alvo. */
  chase: (() => XZ) | null;
  speedMul: number;
}

const DENSITY: Record<string, number> = { low: 5, medium: 9, high: 14, ultra: 18, cinematic: 18 };

export class TrafficSystem {
  readonly cars: TrafficCar[] = [];
  private readonly locks = new Map<number, Vehicle>();
  private readonly rng = createRng(1357);
  private spawnTimer = 0;
  enabled = true;

  constructor(
    private readonly graph: RoadGraph,
    private readonly vehicles: VehicleSystem,
    private readonly profile: string,
    private readonly ctx: {
      playerPos(): Vector3;
      obstacles(): Obstacle[];
      horn(distance: number): void;
    },
  ) {}

  /** Coloca um carro da IA numa aresta (usado também pela polícia). */
  add(edge: RoadEdge, s: number, spec: number, color: number, chase: (() => XZ) | null = null, speedMul = 1): TrafficCar {
    const lane = edge.lanes.length > 1 ? this.rng.int(0, edge.lanes.length - 1) : 0;
    const seg = laneSegment(this.graph, edge, lane);
    const path = [seg.a, seg.b];
    const p = pointAt(path, s);
    const v = this.vehicles.spawn(spec, color, new Vector3(p.x, 0, p.z), p.yaw);
    v.ai = true;
    v.setLights(this.vehicles.headlightsOn);
    const car: TrafficCar = { v, edge, lane, path, pathLen: seg.len, s, turning: false, speed: edge.speed * 0.6, steer: 0, lock: -1, waited: 0, blockedByPlayer: 0, honkCooldown: 0, chase, speedMul };
    this.cars.push(car);
    return car;
  }

  /** O jogador tomou o carro (ou bateu nele): a IA larga o volante. */
  release(v: Vehicle): void {
    const i = this.cars.findIndex((c) => c.v === v);
    if (i < 0) return;
    const c = this.cars[i]!;
    if (c.lock >= 0 && this.locks.get(c.lock) === v) this.locks.delete(c.lock);
    this.cars.splice(i, 1);
    v.ai = false;
    if (!v.driven) v.setLights(false);
  }

  isTraffic(v: Vehicle): boolean {
    return this.cars.some((c) => c.v === v);
  }

  private spawnOne(): void {
    const p = this.ctx.playerPos();
    for (let tries = 0; tries < 10; tries++) {
      const e = this.graph.edges[this.rng.int(0, this.graph.edges.length - 1)]!;
      const seg = laneSegment(this.graph, e, 0);
      const s = this.rng.range(0, seg.len);
      const x = seg.a.x + seg.dir.x * s;
      const z = seg.a.z + seg.dir.z * s;
      const d = Math.hypot(x - p.x, z - p.z);
      if (d < 60 || d > 150) continue;
      if (this.cars.some((c) => Vector3.Distance(c.v.position, new Vector3(x, 0, z)) < 14)) continue;
      this.add(e, s, this.rng.int(0, 2), this.rng.int(0, 7));
      return;
    }
  }

  /** Próxima aresta ao chegar no fim da faixa (nunca dá meia-volta se houver opção). */
  private nextEdge(c: TrafficCar): RoadEdge | null {
    const out = this.graph.outgoing[c.edge.to]!.map((i) => this.graph.edges[i]!).filter((e) => e.to !== c.edge.from);
    if (!out.length) return null;
    if (c.chase) {
      const t = c.chase();
      return out.reduce((best, e) => {
        const n = this.graph.nodes[e.to]!;
        const b = this.graph.nodes[best.to]!;
        return Math.hypot(n.x - t.x, n.z - t.z) < Math.hypot(b.x - t.x, b.z - t.z) ? e : best;
      });
    }
    // segue reto com mais frequência que vira
    const straight = out.find((e) => {
      const a = this.graph.nodes[c.edge.from]!;
      const m = this.graph.nodes[c.edge.to]!;
      const n = this.graph.nodes[e.to]!;
      return Math.abs((m.x - a.x) * (n.z - m.z) - (m.z - a.z) * (n.x - m.x)) < 1;
    });
    if (straight && this.rng.chance(0.55)) return straight;
    return out[this.rng.int(0, out.length - 1)]!;
  }

  update(dt: number): void {
    const player = this.ctx.playerPos();
    const obstacles = this.ctx.obstacles();
    for (let i = this.cars.length - 1; i >= 0; i--) {
      const c = this.cars[i]!;
      const pos = c.v.position;
      const far = Vector3.Distance(pos, player) > (c.chase ? 260 : 190);
      if (far) {
        this.dropCar(i);
        continue;
      }
      // ---- velocidade desejada ----
      const cruise = (c.turning ? 5.5 : c.edge.speed * 0.82) * c.speedMul;
      const fwd = { x: Math.sin(c.v.yaw), z: Math.cos(c.v.yaw) };
      let gap = Infinity;
      let byPlayer = false;
      const check = (o: Obstacle) => {
        const dx = o.x - pos.x;
        const dz = o.z - pos.z;
        const along = dx * fwd.x + dz * fwd.z;
        if (along <= 0 || along > 30) return;
        const side = Math.abs(dx * fwd.z - dz * fwd.x);
        if (side > 1.7) return;
        const g = along - o.gap;
        if (g < gap) {
          gap = g;
          byPlayer = o.isPlayer;
        }
      };
      for (const o of obstacles) check(o);
      for (const other of this.cars) if (other !== c) check({ x: other.v.position.x, z: other.v.position.z, gap: other.v.spec.length / 2 + c.v.spec.length / 2 + 2, isPlayer: false });
      // cruzamento ocupado por outro carro: espera antes da curva
      const atEnd = !c.turning && c.pathLen - c.s < 6;
      if (atEnd && this.graph.nodes[c.edge.to]!.kind === "cruzamento" && !c.chase) {
        const holder = this.locks.get(c.edge.to);
        if (holder && holder !== c.v) {
          c.waited += dt;
          if (c.waited < 6) gap = Math.min(gap, c.pathLen - c.s - 1);
        }
      }
      let target = cruise;
      if (gap < Infinity) target = Math.min(target, Math.sqrt(Math.max(0, 2 * BRAKE * 0.6 * Math.max(0, gap - 0.5))));
      if (gap < 0.6) target = 0;
      c.speed += Math.max(-BRAKE * dt, Math.min(ACCEL * dt, target - c.speed));
      // buzina se o jogador estiver no caminho
      c.honkCooldown -= dt;
      if (byPlayer && c.speed < 0.5) {
        c.blockedByPlayer += dt;
        if (c.blockedByPlayer > 2.5 && c.honkCooldown <= 0) {
          this.ctx.horn(Vector3.Distance(pos, player));
          c.honkCooldown = 4;
        }
      } else c.blockedByPlayer = 0;
      // ---- avança no caminho ----
      c.s += c.speed * dt;
      if (c.s >= c.pathLen) {
        c.s -= c.pathLen;
        if (c.turning) {
          // terminou a curva: entra na faixa reta e solta o cruzamento
          if (c.lock >= 0 && this.locks.get(c.lock) === c.v) this.locks.delete(c.lock);
          c.lock = -1;
          c.turning = false;
          const seg = laneSegment(this.graph, c.edge, c.lane);
          c.path = [seg.a, seg.b];
          c.pathLen = seg.len;
        } else {
          const next = this.nextEdge(c);
          if (!next || this.graph.nodes[c.edge.to]!.kind === "borda") {
            this.dropCar(i);
            continue;
          }
          const from = laneSegment(this.graph, c.edge, c.lane);
          const lane = next.lanes.length > 1 ? Math.min(c.lane, next.lanes.length - 1) : 0;
          const to = laneSegment(this.graph, next, lane);
          c.path = turnCurve(from.b, from.dir, to.a, to.dir);
          c.pathLen = Math.max(0.5, pathLength(c.path));
          c.turning = true;
          c.waited = 0;
          c.lock = c.edge.to;
          this.locks.set(c.lock, c.v);
          c.edge = next;
          c.lane = lane;
        }
      }
      const p = pointAt(c.path, c.s);
      // esterço visual: diferença entre a direção atual e a do caminho um pouco à frente
      const ahead = pointAt(c.path, Math.min(c.pathLen, c.s + 2));
      let dy = ahead.yaw - p.yaw;
      dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      c.steer += (Math.max(-0.5, Math.min(0.5, dy * 2.5)) - c.steer) * Math.min(1, dt * 6);
      c.v.setKinematicPose(p.x, p.z, p.yaw, c.speed, c.steer, dt);
    }
    if (!this.enabled) return;
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      this.spawnTimer = 0.6;
      const civil = this.cars.filter((c) => !c.chase).length;
      if (civil < (DENSITY[this.profile] ?? 9)) this.spawnOne();
    }
  }

  private dropCar(i: number): void {
    const c = this.cars[i]!;
    if (c.lock >= 0 && this.locks.get(c.lock) === c.v) this.locks.delete(c.lock);
    this.cars.splice(i, 1);
    this.vehicles.remove(c.v);
  }

  /** Carros da IA como obstáculos/posições (para pedestres e atropelamentos). */
  get all(): Vehicle[] {
    return this.cars.map((c) => c.v);
  }
}
