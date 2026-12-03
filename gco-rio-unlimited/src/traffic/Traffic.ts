import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { createRng } from "../core/math";
import type { Lane, RoadEdge, RoadGraph } from "../world/roads";
import type { Vehicle } from "../vehicles/Vehicle";
import type { VehicleSystem } from "../vehicles/VehicleSystem";

/**
 * Trânsito: carros da IA andando pela rede viária. Cada carro segue a faixa
 * (mão à direita), faz curvas suaves nos cruzamentos (um carro por vez em
 * cada cruzamento) e controla a velocidade pelo que tem à frente: outro
 * carro, o carro do jogador, pedestres e o próprio jogador. Buzina quando fica
 * parado por causa do jogador. Nas vias da região as faixas são curvas, com
 * subida e descida: o carro acompanha a altura e a inclinação do asfalto e
 * reduz antes das curvas fechadas.
 */

/** Ponto no chão; `y` é a altura do asfalto (0 na cidade). */
export type XZ = { x: number; z: number; y?: number };

/** Recuo das faixas no cruzamento (onde começa a curva). */
const TRIM = 7.5;
const ACCEL = 2.4;
const BRAKE = 6.5;
/** Velocidade nas curvas dos cruzamentos (m/s). */
const TURN_SPEED = 5.5;
/** Diferença de altura acima da qual o que está à frente está noutro nível (viaduto, cotovelo de cima). */
const OTHER_LEVEL = 2.2;

/** Caminho com distâncias acumuladas e, nas faixas da região, a velocidade máxima de cada ponto. */
export interface Path {
  pts: XZ[];
  cum: number[];
  len: number;
  vmax: number[] | null;
}

export function makePath(pts: XZ[], vmax: number[] | null = null): Path {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1]! + Math.hypot(pts[i]!.x - pts[i - 1]!.x, pts[i]!.z - pts[i - 1]!.z));
  return { pts, cum, len: Math.max(0.5, cum[cum.length - 1]!), vmax };
}

export interface LaneSeg {
  a: XZ;
  b: XZ;
  /** Direção no começo e no fim. */
  dir: XZ;
  dirB: XZ;
  len: number;
  path: Path;
}

const curved = new WeakMap<Lane, LaneSeg>();
const unit = (p: XZ, q: XZ): XZ => {
  const l = Math.hypot(q.x - p.x, q.z - p.z) || 1;
  return { x: (q.x - p.x) / l, z: (q.z - p.z) / l };
};

/** Faixa de uma aresta: reta recuada nos cruzamentos (cidade) ou curva (região). Função pura. */
export function laneSegment(g: RoadGraph, e: RoadEdge, lane: number): LaneSeg {
  const l = e.lanes[Math.min(lane, e.lanes.length - 1)]!;
  if (l.pts) {
    let seg = curved.get(l);
    if (!seg) {
      const p = l.pts;
      const n = p.length;
      const path = makePath(p, l.vmax ?? null);
      seg = { a: p[0]!, b: p[n - 1]!, dir: unit(p[0]!, p[1] ?? p[0]!), dirB: unit(p[Math.max(0, n - 2)]!, p[n - 1]!), len: path.len, path };
      curved.set(l, seg);
    }
    return seg;
  }
  const dx = l.b[0] - l.a[0];
  const dz = l.b[1] - l.a[1];
  const len = Math.hypot(dx, dz) || 1;
  const dir = { x: dx / len, z: dz / len };
  const t0 = g.nodes[e.from]!.kind === "cruzamento" ? TRIM : 0;
  const t1 = g.nodes[e.to]!.kind === "cruzamento" ? TRIM : 0;
  const a = { x: l.a[0] + dir.x * t0, z: l.a[1] + dir.z * t0 };
  const b = { x: l.b[0] - dir.x * t1, z: l.b[1] - dir.z * t1 };
  const path = makePath([a, b]);
  return { a, b, dir, dirB: dir, len: Math.max(0.5, len - t0 - t1), path };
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
    // retas quase paralelas cruzam longe: limita o ponto de controle
    const far = Math.hypot(p1.x - p0.x, p1.z - p0.z);
    if (Math.abs(t) > far * 2) c = { x: (p0.x + p1.x) / 2, z: (p0.z + p1.z) / 2 };
  }
  const y0 = p0.y ?? 0;
  const y1 = p1.y ?? 0;
  const out: XZ[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const u = 1 - t;
    const q: XZ = { x: u * u * p0.x + 2 * u * t * c.x + t * t * p1.x, z: u * u * p0.z + 2 * u * t * c.z + t * t * p1.z };
    if (i === 0) out.push(p0);
    else {
      if (p0.y !== undefined || p1.y !== undefined) q.y = y0 + (y1 - y0) * t;
      out.push(q);
    }
  }
  return out;
}

/** Comprimento de uma linha poligonal. */
export const pathLength = (p: XZ[]): number => p.slice(1).reduce((s, q, i) => s + Math.hypot(q.x - p[i]!.x, q.z - p[i]!.z), 0);

/** Ponto e direção a uma distância `s` ao longo da linha. */
export function pointAt(p: XZ[], s: number): { x: number; z: number; y: number; yaw: number } {
  return sample(makePath(p), s);
}

/** Ponto, altura e direção a uma distância `s` ao longo do caminho (busca binária). */
export function sample(path: Path, s: number): { x: number; z: number; y: number; yaw: number } {
  const { pts, cum } = path;
  const n = pts.length;
  if (n < 2) {
    const q = pts[0]!;
    return { x: q.x, z: q.z, y: q.y ?? 0, yaw: 0 };
  }
  let lo = 0;
  let hi = n - 1;
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (cum[m]! <= s) lo = m;
    else hi = m;
  }
  const a = pts[lo]!;
  const b = pts[hi]!;
  const l = cum[hi]! - cum[lo]!;
  const t = l > 1e-6 ? Math.max(0, Math.min(1, (s - cum[lo]!) / l)) : 0;
  const ya = a.y ?? 0;
  const yb = b.y ?? 0;
  return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, y: ya + (yb - ya) * t, yaw: Math.atan2(b.x - a.x, b.z - a.z) };
}

/** Velocidade máxima do caminho em `s` (Infinity se não houver limite de curva). */
export function vmaxAt(path: Path, s: number): number {
  const v = path.vmax;
  if (!v) return Infinity;
  const { cum } = path;
  let lo = 0;
  let hi = cum.length - 1;
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (cum[m]! <= s) lo = m;
    else hi = m;
  }
  const l = cum[hi]! - cum[lo]!;
  const t = l > 1e-6 ? Math.max(0, Math.min(1, (s - cum[lo]!) / l)) : 0;
  return v[lo]! + (v[hi]! - v[lo]!) * t;
}

export interface Obstacle {
  x: number;
  z: number;
  /** Altura (pé/chão); fora do nível do carro não atrapalha. */
  y?: number;
  /** Só conta se estiver no nível do asfalto (pedestre na calçada não faz o carro parar). */
  onRoad?: boolean;
  /** Folga extra de parada (m): meio comprimento do obstáculo + distância de segurança. */
  gap: number;
  isPlayer: boolean;
}

interface TrafficCar {
  v: Vehicle;
  edge: RoadEdge;
  lane: number;
  path: Path;
  s: number;
  pitch: number;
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
  private spawnPts: Array<{ edge: RoadEdge; s: number; x: number; y: number; z: number }> | null = null;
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
      horn(at: Vector3): void;
      /** Para onde a câmera olha (os carros novos aparecem fora da vista, se der). */
      viewYaw?(): number;
    },
  ) {}

  /** Coloca um carro da IA numa aresta (usado também pela polícia). */
  add(edge: RoadEdge, s: number, spec: number, color: number, chase: (() => XZ) | null = null, speedMul = 1): TrafficCar {
    const lane = edge.lanes.length > 1 ? this.rng.int(0, edge.lanes.length - 1) : 0;
    const seg = laneSegment(this.graph, edge, lane);
    s = Math.max(0, Math.min(seg.len, s));
    const p = sample(seg.path, s);
    const v = this.vehicles.spawn(spec, color, new Vector3(p.x, p.y, p.z), p.yaw);
    v.ai = true;
    v.setLights(this.vehicles.headlightsOn);
    const speed = Math.min(edge.speed * 0.6, vmaxAt(seg.path, s));
    const car: TrafficCar = { v, edge, lane, path: seg.path, s, pitch: 0, turning: false, speed, steer: 0, lock: -1, waited: 0, blockedByPlayer: 0, honkCooldown: 0, chase, speedMul };
    this.cars.push(car);
    return car;
  }

  /**
   * Ponto de faixa (aresta e distância) entre `min` e `max` metros do jogador,
   * sorteado entre os que existem ali (a rede inteira tem dezenas de km: sortear
   * entre todos quase sempre cairia longe). Null se não houver nenhum.
   */
  spawnPoint(min: number, max: number): { edge: RoadEdge; s: number; x: number; y: number; z: number } | null {
    if (!this.spawnPts) {
      this.spawnPts = [];
      for (const e of this.graph.edges) {
        const seg = laneSegment(this.graph, e, 0);
        const n = Math.max(1, Math.floor(seg.len / 18));
        for (let i = 0; i < n; i++) {
          const s = ((i + 0.5) * seg.len) / n;
          const q = sample(seg.path, s);
          this.spawnPts.push({ edge: e, s, x: q.x, y: q.y, z: q.z });
        }
      }
    }
    const p = this.ctx.playerPos();
    const near = this.spawnPts.filter((q) => {
      const d = Math.hypot(q.x - p.x, q.z - p.z);
      return d >= min && d <= max;
    });
    // longe das casas da cidade a vista é aberta: prefere nascer fora do campo de visão
    const yaw = this.ctx.viewYaw?.();
    const hidden =
      yaw === undefined
        ? near
        : near.filter((q) => {
            const dx = q.x - p.x;
            const dz = q.z - p.z;
            const d = Math.hypot(dx, dz) || 1;
            return (dx * Math.sin(yaw) + dz * Math.cos(yaw)) / d < 0.3 || d > 125;
          });
    const pool = hidden.length ? hidden : near;
    for (let tries = 0; tries < 6 && pool.length; tries++) {
      const q = pool[this.rng.int(0, pool.length - 1)]!;
      if (this.cars.some((c) => Math.hypot(c.v.position.x - q.x, c.v.position.z - q.z) < 14 && Math.abs(c.v.position.y - q.y) < OTHER_LEVEL)) continue;
      return q;
    }
    return null;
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
    const q = this.spawnPoint(60, 150);
    if (q) this.add(q.edge, q.s, this.rng.int(0, 2), this.rng.int(0, 7));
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
    // segue na mesma via (ou reto, na cidade) com mais frequência que vira
    const same = c.edge.road !== undefined ? out.find((e) => e.road === c.edge.road) : undefined;
    const straight = same ?? out.find((e) => {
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
      // ---- velocidade desejada: a da via, menos nas curvas fechadas (a polícia arrisca mais) ----
      let cruise = (c.turning ? TURN_SPEED : c.edge.speed * 0.82) * c.speedMul;
      if (!c.turning) cruise = Math.min(cruise, vmaxAt(c.path, c.s) * (c.chase ? 1.35 : 1));
      const fwd = { x: Math.sin(c.v.yaw), z: Math.cos(c.v.yaw) };
      let gap = Infinity;
      let byPlayer = false;
      const check = (o: Obstacle) => {
        if (o.y !== undefined && (Math.abs(o.y - pos.y) > OTHER_LEVEL || (o.onRoad && o.y - pos.y > 0.1))) return;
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
      for (const other of this.cars) if (other !== c) check({ x: other.v.position.x, z: other.v.position.z, y: other.v.position.y, gap: other.v.spec.length / 2 + c.v.spec.length / 2 + 2, isPlayer: false });
      // cruzamento ocupado por outro carro: espera antes da curva
      const atEnd = !c.turning && c.path.len - c.s < 6;
      if (atEnd && this.graph.nodes[c.edge.to]!.kind === "cruzamento" && !c.chase) {
        const holder = this.locks.get(c.edge.to);
        if (holder && holder !== c.v) {
          c.waited += dt;
          if (c.waited < 6) gap = Math.min(gap, c.path.len - c.s - 1);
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
          this.ctx.horn(pos);
          c.honkCooldown = 4;
        }
      } else c.blockedByPlayer = 0;
      // ---- avança no caminho ----
      c.s += c.speed * dt;
      if (c.s >= c.path.len) {
        c.s -= c.path.len;
        if (c.turning) {
          // terminou a curva: entra na faixa e solta o cruzamento
          if (c.lock >= 0 && this.locks.get(c.lock) === c.v) this.locks.delete(c.lock);
          c.lock = -1;
          c.turning = false;
          c.path = laneSegment(this.graph, c.edge, c.lane).path;
        } else {
          const node = this.graph.nodes[c.edge.to]!;
          const next = this.nextEdge(c);
          if (!next || node.kind === "borda") {
            this.dropCar(i);
            continue;
          }
          const from = laneSegment(this.graph, c.edge, c.lane);
          const lane = next.lanes.length > 1 ? Math.min(c.lane, next.lanes.length - 1) : 0;
          const to = laneSegment(this.graph, next, lane);
          c.edge = next;
          c.lane = lane;
          if (node.kind === "passagem") {
            // uma via continua na outra: segue direto, sem curva nem espera
            c.path = to.path;
          } else {
            c.path = makePath(turnCurve(from.b, from.dirB, to.a, to.dir));
            c.turning = true;
            c.waited = 0;
            c.lock = node.id;
            this.locks.set(c.lock, c.v);
          }
        }
      }
      const p = sample(c.path, c.s);
      // esterço visual: diferença entre a direção atual e a do caminho um pouco à frente
      const ahead = sample(c.path, Math.min(c.path.len, c.s + 2));
      let dy = ahead.yaw - p.yaw;
      dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      c.steer += (Math.max(-0.5, Math.min(0.5, dy * 2.5)) - c.steer) * Math.min(1, dt * 6);
      // inclinação da subida/descida (positivo = nariz para baixo, como no Babylon)
      const back = sample(c.path, Math.max(0, c.s - 1.5));
      const run = Math.hypot(ahead.x - back.x, ahead.z - back.z);
      const pitch = run > 0.5 ? -Math.atan2(ahead.y - back.y, run) : c.pitch;
      c.pitch += (pitch - c.pitch) * Math.min(1, dt * 8);
      c.v.setKinematicPose(p.x, p.z, p.yaw, c.speed, c.steer, dt, p.y, c.pitch);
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
