import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { createRng } from "../core/math";
import type { Lane, RoadEdge, RoadGraph } from "../world/roads";
import type { Vehicle } from "../vehicles/Vehicle";
import type { VehicleSystem } from "../vehicles/VehicleSystem";
import { CAR_SPECS, CITY_CAR_WEIGHTS, CITY_MOTO_WEIGHTS, VAN, pickWeighted } from "../vehicles/specs";
import { chooseChaseEdge, distanceField, incomingEdges } from "../police/pursuit";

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
/** Carro da história: para a esta distância do destino e começa a frear a esta. */
const GOAL_STOP = 7;
const GOAL_NEAR = 30;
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

export interface TrafficCar {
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
  /** Velocidade mínima de cruzeiro (m/s): a viatura acompanha o jogador em fuga. */
  minCruise: number;
  /** Carro da história com destino (v0.34.0): vai pelas ruas até lá e para (não some longe do jogador). */
  goal?: DriveGoal;
}

/** Destino de um carro da história: o caminho pelas ruas é calculado uma vez. */
export interface DriveGoal {
  at: XZ;
  dist: Float64Array | null;
  direct: Map<number, number>;
  /** Menor distância até o destino até agora (passou do ponto mais perto: para). */
  best: number;
  /** Pediram para parar onde está (freia; chega quando parar). */
  halt: boolean;
  arrived: boolean;
}

/** Ponto de uma faixa (para encaixar um carro de volta na rua ou montar um bloqueio). */
export interface LaneSpot {
  edge: RoadEdge;
  lane: number;
  s: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
}

const DENSITY: Record<string, number> = { low: 5, medium: 9, high: 14, ultra: 18, cinematic: 18 };
/** Fração das motos no trânsito (v0.12.0). */
const MOTO_TRAFFIC = 0.25;
/** Cores de capacete dos pilotos do trânsito. */
const HELMETS: ReadonlyArray<[number, number, number]> = [
  [0.9, 0.9, 0.88],
  [0.05, 0.05, 0.06],
  [0.7, 0.05, 0.05],
  [0.1, 0.25, 0.6],
  [0.85, 0.7, 0.1],
];

export class TrafficSystem {
  readonly cars: TrafficCar[] = [];
  private readonly locks = new Map<number, Vehicle>();
  private spawnPts: Array<{ edge: RoadEdge; s: number; x: number; y: number; z: number }> | null = null;
  private readonly rng = createRng(1357);
  /** Carros que entraram no trânsito (a van entra de oito em oito). */
  private carCount = 0;
  private spawnTimer = 0;
  enabled = true;
  /** Rota das viaturas: comprimento de cada rua, ruas que chegam em cada nó e distância de cada nó até o jogador. */
  private lens: Float64Array | null = null;
  private incoming: number[][] | null = null;
  private chaseDist: Float64Array | null = null;
  /** Rua onde está o alvo das viaturas: distância até ele andando por ela (e pela mão contrária). */
  private readonly chaseDirect = new Map<number, number>();
  private chaseTimer = 0;
  private laneSpots: LaneSpot[] | null = null;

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
  add(edge: RoadEdge, s: number, spec: number, color: number, chase: (() => XZ) | null = null, speedMul = 1, laneIndex?: number): TrafficCar {
    const lane = laneIndex ?? (edge.lanes.length > 1 ? this.rng.int(0, edge.lanes.length - 1) : 0);
    const seg = laneSegment(this.graph, edge, lane);
    s = Math.max(0, Math.min(seg.len, s));
    const p = sample(seg.path, s);
    const v = this.vehicles.spawn(spec, color, new Vector3(p.x, p.y, p.z), p.yaw);
    return this.attach(v, edge, lane, s, Math.min(edge.speed * 0.6, vmaxAt(seg.path, s)), chase, speedMul);
  }

  /** Uma moto do trânsito (0 Faísca, 1 Ventania), com piloto de capacete. */
  addMoto(edge: RoadEdge, s: number, index: number, color: number): TrafficCar {
    const lane = edge.lanes.length > 1 ? this.rng.int(0, edge.lanes.length - 1) : 0;
    const seg = laneSegment(this.graph, edge, lane);
    s = Math.max(0, Math.min(seg.len, s));
    const p = sample(seg.path, s);
    const v = this.vehicles.spawnMoto(index, color, new Vector3(p.x, p.y, p.z), p.yaw);
    v.moto?.setRider(true, HELMETS[this.rng.int(0, HELMETS.length - 1)]!);
    return this.attach(v, edge, lane, s, Math.min(edge.speed * 0.6, vmaxAt(seg.path, s)), null, 1);
  }

  /** Põe um carro que já existe para andar na faixa (a IA passa a mover o carro). */
  private attach(v: Vehicle, edge: RoadEdge, lane: number, s: number, speed: number, chase: (() => XZ) | null, speedMul: number): TrafficCar {
    const seg = laneSegment(this.graph, edge, lane);
    v.ai = true;
    v.pilot = null;
    v.setDynamic(false);
    v.setLights(this.vehicles.headlightsOn);
    const car: TrafficCar = { v, edge, lane, path: seg.path, s, pitch: 0, turning: false, speed, steer: 0, lock: -1, waited: 0, blockedByPlayer: 0, honkCooldown: 0, chase, speedMul, minCruise: 0 };
    this.cars.push(car);
    return car;
  }

  /** Pontos de todas as faixas, a cada 4 m (feito uma vez, na primeira vez que precisa). */
  private spots(): LaneSpot[] {
    if (this.laneSpots) return this.laneSpots;
    const out: LaneSpot[] = [];
    for (const e of this.graph.edges) {
      for (let lane = 0; lane < e.lanes.length; lane++) {
        const seg = laneSegment(this.graph, e, lane);
        const n = Math.max(1, Math.round(seg.len / 4));
        for (let i = 0; i <= n; i++) {
          const s = (i * seg.len) / n;
          const q = sample(seg.path, s);
          out.push({ edge: e, lane, s, x: q.x, y: q.y, z: q.z, yaw: q.yaw });
        }
      }
    }
    return (this.laneSpots = out);
  }

  /**
   * Faixa mais perto de (x, z) indo na direção `yaw` (até 50° de diferença),
   * a no máximo `radius` metros. Null se não houver.
   */
  nearestLane(x: number, y: number, z: number, yaw: number | null, radius: number): LaneSpot | null {
    let best: LaneSpot | null = null;
    let bd = radius;
    for (const q of this.spots()) {
      const d = Math.hypot(q.x - x, q.z - z);
      if (d >= bd || Math.abs(q.y - y) > OTHER_LEVEL) continue;
      if (yaw !== null && Math.cos(q.yaw - yaw) < 0.64) continue;
      bd = d;
      best = q;
    }
    return best;
  }

  /**
   * Devolve à rua um carro que estava solto na física (viatura que perdeu o
   * jogador de vista): encaixa na faixa mais perto, na mesma direção.
   */
  adopt(v: Vehicle, spot: LaneSpot, chase: (() => XZ) | null, speedMul: number): TrafficCar {
    const seg = laneSegment(this.graph, spot.edge, spot.lane);
    return this.attach(v, spot.edge, spot.lane, spot.s, Math.max(0, Math.min(v.speed, vmaxAt(seg.path, spot.s))), chase, speedMul);
  }

  /**
   * Ponto de rua à frente de quem vai de `from` na direção `dir` (vetor
   * unitário), entre `min` e `max` metros, numa faixa no mesmo sentido: onde a
   * polícia monta um bloqueio. Prefere o mais perto da linha reta à frente.
   */
  roadAhead(from: XZ, dir: XZ, min: number, max: number): LaneSpot | null {
    let best: LaneSpot | null = null;
    let bs = Infinity;
    const heading = Math.atan2(dir.x, dir.z);
    for (const q of this.spots()) {
      if (q.lane !== 0) continue;
      const dx = q.x - from.x;
      const dz = q.z - from.z;
      const d = Math.hypot(dx, dz);
      if (d < min || d > max) continue;
      const along = (dx * dir.x + dz * dir.z) / d;
      if (along < 0.93 || Math.cos(q.yaw - heading) < 0.8) continue;
      // longe dos cruzamentos (a curva do cruzamento não é faixa)
      const len = laneSegment(this.graph, q.edge, 0).len;
      if (q.s < 12 || len - q.s < 12) continue;
      const side = Math.abs(dx * dir.z - dz * dir.x);
      if (side < bs) {
        bs = side;
        best = q;
      }
    }
    return best;
  }

  /** Centro das faixas de uma rua no ponto `spot` (todas no mesmo sentido). */
  lanesCenter(spot: LaneSpot): XZ & { y: number; width: number } {
    let x = 0;
    let z = 0;
    const n = spot.edge.lanes.length;
    const f = spot.s / laneSegment(this.graph, spot.edge, spot.lane).len;
    for (let l = 0; l < n; l++) {
      const seg = laneSegment(this.graph, spot.edge, l);
      const q = sample(seg.path, f * seg.len);
      x += q.x / n;
      z += q.z / n;
    }
    return { x, z, y: spot.y, width: n * 3.4 };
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

  /** Testes: uma moto do trânsito numa rua a esta distância do jogador. */
  spawnMotoNear(min: number, max: number, index = 0): Vehicle | null {
    const q = this.spawnPoint(min, max);
    return q ? this.addMoto(q.edge, q.s, index, this.rng.int(0, 6)).v : null;
  }

  private spawnOne(): void {
    const q = this.spawnPoint(60, 150);
    if (!q) return;
    // uma em cada quatro é moto (a Faísca, de entrega, é a mais comum; scooter e trilha aparecem também)
    if (this.rng.next() < MOTO_TRAFFIC) this.addMoto(q.edge, q.s, pickWeighted(CITY_MOTO_WEIGHTS, this.rng.next()), this.rng.int(0, 6));
    else {
      // de cada oito carros, um é a van (a lotação; a primeira já é o 2º carro), e
      // se nenhuma van estiver rodando, o próximo carro é van (no perfil Baixo há
      // poucos carros e a conta de oito podia deixar a cidade sem lotação);
      // os outros, sorteados com peso (esportivo é raro)
      const model = pickWeighted(CITY_CAR_WEIGHTS, this.rng.next());
      const n = ++this.carCount;
      const noVan = n > 1 && !this.cars.some((c) => c.v.spec.id === CAR_SPECS[VAN]!.id);
      this.add(q.edge, q.s, n % 8 === 2 || noVan ? VAN : model, this.rng.int(0, 7));
    }
  }

  /** Próxima aresta ao chegar no fim da faixa (nunca dá meia-volta se houver opção). */
  private nextEdge(c: TrafficCar): RoadEdge | null {
    const out = this.graph.outgoing[c.edge.to]!.map((i) => this.graph.edges[i]!).filter((e) => e.to !== c.edge.from);
    if (!out.length) return null;
    if (c.chase) {
      // viatura: a rua do caminho mais curto até o jogador (pelas ruas, não em linha reta)
      const dist = this.chaseField(c.chase());
      return chooseChaseEdge(out, dist, this.lens!, this.chaseDirect) ?? out[0]!;
    }
    if (c.goal) {
      // carro da história: o caminho mais curto até o destino (fixo, calculado uma vez)
      c.goal.dist ??= this.fieldTo(c.goal.at, c.goal.direct);
      return chooseChaseEdge(out, c.goal.dist, this.lens!, c.goal.direct) ?? out[0]!;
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

  /** Distância de cada cruzamento até o alvo das viaturas, refeita a cada meio segundo. */
  private chaseField(target: XZ): Float64Array {
    if (!this.chaseDist || this.chaseTimer <= 0) {
      this.chaseDist = this.fieldTo(target, this.chaseDirect);
      this.chaseTimer = 0.5;
    }
    return this.chaseDist;
  }

  /** Distância de cada cruzamento até `target` pelas ruas; `direct` recebe as ruas onde o alvo está. */
  private fieldTo(target: XZ, direct: Map<number, number>): Float64Array {
    if (!this.lens) {
      this.lens = Float64Array.from(this.graph.edges, (e) => laneSegment(this.graph, e, 0).len);
      this.incoming = incomingEdges(this.graph);
    }
    // alvo numa rua: vai até ele por ela, nos dois sentidos (não até o
    // cruzamento mais perto, que pode ser de uma rua paralela)
    direct.clear();
    const on = this.nearestLane(target.x, target.y ?? 0, target.z, null, 14);
    let start: Array<[number, number]> | undefined;
    if (on) {
      const e = on.edge;
      const f = on.s / laneSegment(this.graph, e, on.lane).len;
      const along = f * this.lens[e.id]!;
      start = [[along, e.from]];
      direct.set(e.id, along);
      const rev = this.graph.outgoing[e.to]!.map((i) => this.graph.edges[i]!).find((r) => r.to === e.from && r.road === e.road);
      if (rev) {
        const back = (1 - f) * this.lens[rev.id]!;
        start.push([back, rev.from]);
        direct.set(rev.id, back);
      }
    }
    return distanceField(this.graph, this.incoming!, this.lens, target, 4, start);
  }

  /**
   * Carro da história (v0.34.0): o carro parado `v` entra na rua mais perto e
   * vai até `goal` pelo caminho mais curto, no ritmo do trânsito; lá ele freia
   * e para. Null se não há rua a até 30 m do carro ou a até 40 m do destino.
   */
  drive(v: Vehicle, goal: XZ, speedMul = 1): TrafficCar | null {
    const p = v.position;
    const spot = this.nearestLane(p.x, p.y, p.z, v.yaw, 30) ?? this.nearestLane(p.x, p.y, p.z, null, 30);
    // o destino vai para a rua mais perto dele, na mesma altura (`y`: o chão ali); sem rua a até 40 m, não sai
    const end = this.nearestLane(goal.x, goal.y ?? 0, goal.z, null, 40);
    if (!spot || !end) return null;
    const c = this.adopt(v, spot, null, speedMul);
    c.goal = { at: { x: end.x, y: end.y, z: end.z }, dist: null, direct: new Map(), best: Infinity, halt: false, arrived: false };
    return c;
  }

  /** Carro da história: freia e para onde está (conta como "chegou" quando parar). */
  haltDrive(v: Vehicle): void {
    const c = this.cars.find((t) => t.v === v);
    if (c?.goal) c.goal.halt = true;
  }

  /**
   * Testes: leva o carro da história para uma faixa a uns `back` metros do
   * destino, virada para ele. O resto do caminho e a freada são os de sempre.
   */
  warpDrive(v: Vehicle, back = 40): boolean {
    const c = this.cars.find((t) => t.v === v);
    if (!c?.goal) return false;
    const g = c.goal.at;
    let best: LaneSpot | null = null;
    let bs = Infinity;
    for (const q of this.spots()) {
      const d = Math.hypot(q.x - g.x, q.z - g.z);
      if (Math.abs(q.y - (g.y ?? q.y)) > OTHER_LEVEL || d < back * 0.6 || d > back * 1.6) continue;
      const score = Math.abs(d - back) - 20 * Math.cos(q.yaw - Math.atan2(g.x - q.x, g.z - q.z));
      if (score < bs) [bs, best] = [score, q];
    }
    if (!best) return false;
    if (c.lock >= 0 && this.locks.get(c.lock) === v) this.locks.delete(c.lock);
    c.lock = -1;
    c.edge = best.edge;
    c.lane = best.lane;
    c.path = laneSegment(this.graph, best.edge, best.lane).path;
    c.s = best.s;
    c.speed = Math.min(c.speed, 6);
    c.turning = false;
    c.goal.best = Infinity;
    return true;
  }

  /** Carro da história: "indo", "chegou" (parado no destino) ou "parou" (largou o volante: batida, roubo). */
  driveState(v: Vehicle): "indo" | "chegou" | "parou" {
    const c = this.cars.find((t) => t.v === v);
    if (!c?.goal) return "parou";
    return c.goal.arrived ? "chegou" : "indo";
  }

  update(dt: number): void {
    const player = this.ctx.playerPos();
    const obstacles = this.ctx.obstacles();
    this.chaseTimer -= dt;
    for (let i = this.cars.length - 1; i >= 0; i--) {
      const c = this.cars[i]!;
      const pos = c.v.position;
      const far = !c.goal && Vector3.Distance(pos, player) > (c.chase ? 260 : 190);
      if (far) {
        this.dropCar(i);
        continue;
      }
      // ---- velocidade desejada: a da via, menos nas curvas fechadas (a polícia arrisca mais) ----
      let cruise = c.turning ? TURN_SPEED * c.speedMul : Math.max(c.edge.speed * 0.82 * c.speedMul, c.minCruise);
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
      if (c.goal) {
        // chegando: freia até parar perto do destino (ou logo depois do ponto mais perto dele)
        const g = c.goal;
        const d = Math.hypot(pos.x - g.at.x, pos.z - g.at.z);
        g.best = Math.min(g.best, d);
        if (g.arrived || g.halt || d < GOAL_STOP || (d < GOAL_NEAR && d > g.best + 1.5)) {
          target = 0;
          if (c.speed < 0.3) g.arrived = true;
        } else if (d < GOAL_NEAR) target = Math.min(target, Math.max(2.5, Math.sqrt(2 * BRAKE * 0.5 * (d - GOAL_STOP))));
      }
      if (gap < Infinity) target = Math.min(target, Math.sqrt(Math.max(0, 2 * BRAKE * 0.6 * Math.max(0, gap - 0.5))));
      if (gap < 0.6) target = 0;
      c.speed += Math.max(-BRAKE * dt, Math.min((c.chase ? ACCEL * 2.2 : ACCEL) * dt, target - c.speed));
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
            if (c.goal) {
              // carro da história não some: para ali mesmo (sem caminho até o destino)
              c.goal.arrived = true;
              c.s = c.path.len - 0.01;
              c.speed = 0;
            } else this.dropCar(i);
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

  /** Testes: tira os carros civis a até `r` m de (x, z) (as viaturas ficam); quantos tirou. */
  clearNear(x: number, z: number, r: number): number {
    let n = 0;
    for (let i = this.cars.length - 1; i >= 0; i--) {
      const c = this.cars[i]!;
      if (c.chase || Math.hypot(c.v.position.x - x, c.v.position.z - z) >= r) continue;
      this.dropCar(i);
      n++;
    }
    return n;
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
