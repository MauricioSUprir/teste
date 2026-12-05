import type { Lane, LanePoint, RoadGraph } from "../roads";
import { ROAD_CLASS } from "./plano";
import { type RegionNetwork, type RegionRoad, type RoadStop, roadFramer } from "./rede";

/**
 * Vias da região no grafo da cidade (função pura sobre o grafo): cada encontro
 * vira um nó (os presos na cidade usam o nó da avenida ou da rua), e cada
 * trecho de via entre dois encontros vira arestas com faixas curvas, com a
 * altura do asfalto e a velocidade máxima de cada ponto. As ruas dos bairros
 * ganham calçadas na rede de pedestres.
 */

/** Aceleração lateral aceita nas curvas e freada antes delas (m/s²). */
export const CURVE_LAT_ACCEL = 2.6;
const CURVE_DECEL = 2.4;
/** Velocidade ao chegar num cruzamento (m/s); na curva o trânsito anda a 5,5. */
const JUNCTION_SPEED = 6;
/** Distância entre os pontos de uma faixa (m). */
const LANE_STEP = 3;
/** Distância entre os nós de uma calçada (m). */
const WALK_STEP = 12;
/** Afunilamento onde uma via passa direto para outra mais estreita (m), igual ao asfalto. */
const TAPER = 40;
/** Altura do piso da calçada sobre o asfalto (meio-fio). */
const CURB = 0.15;

const smooth = (t: number) => {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
};

/** Distância de cada faixa ao eixo (sentido da via), da direita (mais lenta) para a esquerda. */
export function laneOffsets(road: RegionRoad): number[] {
  const c = ROAD_CLASS[road.plan.cls];
  if (road.plan.cls === "anel") return [0];
  if (road.plan.oneWay) {
    const n = 2 * c.lanes;
    return Array.from({ length: n }, (_, k) => (c.lanes - k - 0.5) * c.laneW);
  }
  return Array.from({ length: c.lanes }, (_, k) => c.median / 2 + (c.lanes - 1 - k + 0.5) * c.laneW);
}

/** Velocidade máxima em cada ponto: raio da curva, chegada no encontro e freada antes (função pura). */
export function speedProfile(pts: readonly LanePoint[], top: number, end: number | null): number[] {
  const n = pts.length;
  const v = pts.map((b, i) => {
    const a = pts[Math.max(0, i - 2)]!;
    const c = pts[Math.min(n - 1, i + 2)]!;
    const ab = Math.hypot(b.x - a.x, b.z - a.z);
    const bc = Math.hypot(c.x - b.x, c.z - b.z);
    const ca = Math.hypot(a.x - c.x, a.z - c.z);
    const cross = Math.abs((b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x));
    const r = cross < 1e-6 ? Infinity : (ab * bc * ca) / (2 * cross);
    return Math.min(top, Math.sqrt(CURVE_LAT_ACCEL * r));
  });
  if (end !== null && n) v[n - 1] = Math.min(v[n - 1]!, end);
  for (let i = n - 2; i >= 0; i--) {
    const ds = Math.hypot(pts[i + 1]!.x - pts[i]!.x, pts[i + 1]!.z - pts[i]!.z);
    v[i] = Math.min(v[i]!, Math.sqrt(v[i + 1]! ** 2 + 2 * CURVE_DECEL * ds));
  }
  return v;
}

export interface Span {
  a: RoadStop;
  b: RoadStop;
  /** s do fim (numa via fechada pode passar do comprimento). */
  sb: number;
}

/** Trechos entre encontros consecutivos de uma via. */
export function spans(road: RegionRoad): Span[] {
  const L = road.s[road.s.length - 1]!;
  const stops = [...road.stops].sort((p, q) => p.s - q.s).filter((st, i, arr) => i === 0 || st.s - arr[i - 1]!.s > 0.5);
  const out: Span[] = [];
  if (road.closed) {
    stops.forEach((a, i) => {
      const b = stops[(i + 1) % stops.length]!;
      out.push({ a, b, sb: i + 1 < stops.length ? b.s : b.s + L });
    });
  } else {
    for (let i = 0; i + 1 < stops.length; i++) out.push({ a: stops[i]!, b: stops[i + 1]!, sb: stops[i + 1]!.s });
  }
  return out;
}

/** Divide as ruas retas da cidade que passam por (x, z) e devolve o nó novo (ou -1). */
function splitCityStreet(g: RoadGraph, x: number, z: number): number {
  let mid = -1;
  const count = g.edges.length;
  for (let i = 0; i < count; i++) {
    const e = g.edges[i]!;
    const A = g.nodes[e.from]!;
    const B = g.nodes[e.to]!;
    if (e.road !== undefined || Math.abs(A.z - z) > 1 || Math.abs(B.z - z) > 1) continue;
    if (x <= Math.min(A.x, B.x) + 1 || x >= Math.max(A.x, B.x) - 1) continue;
    if (mid < 0) {
      mid = g.nodes.length;
      g.nodes.push({ id: mid, x, z, kind: "cruzamento" });
    }
    const cut = (l: Lane): [Lane, Lane] => {
      const t = (x - l.a[0]) / (l.b[0] - l.a[0]);
      const p = [x, l.a[1] + (l.b[1] - l.a[1]) * t] as const;
      return [
        { a: l.a, b: p },
        { a: p, b: l.b },
      ];
    };
    const parts = e.lanes.map(cut);
    g.edges.push({ ...e, id: g.edges.length, from: mid, lanes: parts.map((p) => p[1]) });
    e.to = mid;
    e.lanes = parts.map((p) => p[0]);
  }
  return mid;
}

/** Liga as vias da região ao grafo da cidade (trânsito, polícia e minimapa). */
export function addRegionRoads(g: RoadGraph, net: RegionNetwork): void {
  const nodeOf: number[] = [];
  for (const j of net.junctions) {
    if (j.city) {
      let id = g.nodes.findIndex((n) => Math.hypot(n.x - j.x, n.z - j.z) < 3);
      if (id < 0) id = splitCityStreet(g, j.x, j.z);
      if (id < 0) throw new Error(`encontro ${j.id} não chega em nenhuma rua da cidade`);
      g.nodes[id]!.kind = "cruzamento";
      nodeOf[j.id] = id;
    } else {
      nodeOf[j.id] = g.nodes.length;
      g.nodes.push({ id: g.nodes.length, x: j.x, z: j.z, y: j.y, kind: j.kind === "passagem" ? "passagem" : "cruzamento" });
    }
  }

  net.roads.forEach((road, r) => {
    const L = road.s[road.s.length - 1]!;
    const frame = roadFramer(road);
    const speed = ROAD_CLASS[road.plan.cls].speed / 3.6;
    const offsets = laneOffsets(road);
    // onde a via passa direto para uma mais estreita, as faixas se juntam na faixa da outra
    const tapers: Array<{ s: number; to: number }> = [];
    for (const st of road.stops) {
      const j = net.junctions[st.j]!;
      if (j.kind !== "passagem") continue;
      for (const m of j.members) {
        if (m.r === r) continue;
        const to = laneOffsets(net.roads[m.r]!)[0]!;
        if (to < offsets[0]! - 0.3) tapers.push({ s: st.s, to });
      }
    }
    const offsetAt = (base: number, s: number): number => {
      let off = base;
      for (const t of tapers) {
        const d = Math.abs(s - t.s);
        if (d < TAPER) off += (t.to - base) * (1 - smooth(d / TAPER));
      }
      return off;
    };
    // direção suavizada (diferença central): sem quinas onde a linha do eixo dobra
    const at = (s: number) => {
      const f = frame(s);
      const lo = road.closed ? s - 1.5 : Math.max(0, s - 1.5);
      const hi = road.closed ? s + 1.5 : Math.min(L, s + 1.5);
      const p = frame(lo);
      const q = frame(hi);
      const l = Math.hypot(q.x - p.x, q.z - p.z) || 1;
      return { x: f.x, z: f.z, y: f.y, tx: (q.x - p.x) / l, tz: (q.z - p.z) / l };
    };
    const lane = (s0: number, s1: number, base: number, end: number | null): Lane => {
      const dir = Math.sign(s1 - s0) || 1;
      const n = Math.max(1, Math.ceil(Math.abs(s1 - s0) / LANE_STEP));
      const pts: LanePoint[] = [];
      for (let i = 0; i <= n; i++) {
        const s = s0 + ((s1 - s0) * i) / n;
        const f = at(s);
        const sn = road.closed ? ((s % L) + L) % L : s;
        const off = offsetAt(base, sn) * dir;
        pts.push({ x: f.x + f.tz * off, z: f.z - f.tx * off, y: f.y });
      }
      const first = pts[0]!;
      const last = pts[pts.length - 1]!;
      return { a: [first.x, first.z], b: [last.x, last.z], pts, vmax: speedProfile(pts, speed, end) };
    };
    for (const sp of spans(road)) {
      const ja = net.junctions[sp.a.j]!;
      const jb = net.junctions[sp.b.j]!;
      let s0 = sp.a.s + ja.trim;
      let s1 = sp.sb - jb.trim;
      if (s1 - s0 < 2) {
        const m = (sp.a.s + sp.sb) / 2;
        s0 = m - 1;
        s1 = m + 1;
      }
      const from = nodeOf[sp.a.j]!;
      const to = nodeOf[sp.b.j]!;
      const endB = jb.kind === "passagem" ? null : JUNCTION_SPEED;
      const endA = ja.kind === "passagem" ? null : JUNCTION_SPEED;
      // eixo da via (guia da missão e minimapa): do encontro de saída ao de chegada
      const n = Math.max(1, Math.ceil((sp.sb - sp.a.s) / LANE_STEP));
      const center: LanePoint[] = [];
      for (let i = 0; i <= n; i++) {
        const f = frame(sp.a.s + ((sp.sb - sp.a.s) * i) / n);
        center.push({ x: f.x, z: f.z, y: f.y });
      }
      g.edges.push({ id: g.edges.length, from, to, name: road.plan.name, speed, road: r, center, lanes: offsets.map((o) => lane(s0, s1, o, endB)) });
      if (!road.plan.oneWay) {
        g.edges.push({ id: g.edges.length, from: to, to: from, name: road.plan.name, speed, road: r, center: [...center].reverse(), lanes: offsets.map((o) => lane(s1, s0, o, endA)) });
      }
    }
  });

  g.outgoing.length = 0;
  for (let i = 0; i < g.nodes.length; i++) g.outgoing.push([]);
  for (const e of g.edges) g.outgoing[e.from]!.push(e.id);
}

/**
 * Calçadas das ruas dos bairros na rede de pedestres: dos dois lados, com a
 * altura do piso, interrompidas nos encontros; em cada encontro as pontas são
 * ligadas em volta (as que atravessam o asfalto viram faixa de pedestres).
 */
export function addRegionWalkways(g: RoadGraph, net: RegionNetwork): void {
  const ends = new Map<number, Array<{ id: number; ang: number }>>();
  const link = (a: number, b: number, crossing: boolean) => {
    if (a !== b) g.walkEdges.push({ a, b, crossing });
  };
  net.roads.forEach((road) => {
    if (road.sidewalk <= 0) return;
    const L = road.s[road.s.length - 1]!;
    const frame = roadFramer(road);
    const off = road.hw + road.sidewalk / 2;
    for (const sp of spans(road)) {
      const ja = net.junctions[sp.a.j]!;
      const jb = net.junctions[sp.b.j]!;
      const s0 = sp.a.s + ja.trim;
      const s1 = sp.sb - jb.trim;
      if (s1 - s0 < 4) continue;
      const n = Math.max(1, Math.round((s1 - s0) / WALK_STEP));
      for (const side of [1, -1]) {
        const ids: number[] = [];
        for (let i = 0; i <= n; i++) {
          const s = s0 + ((s1 - s0) * i) / n;
          const f = frame(road.closed ? ((s % L) + L) % L : s);
          const id = g.walkNodes.length;
          g.walkNodes.push({ id, x: f.x + f.tz * off * side, z: f.z - f.tx * off * side, y: f.y + CURB });
          ids.push(id);
        }
        for (let i = 0; i + 1 < ids.length; i++) link(ids[i]!, ids[i + 1]!, false);
        for (const [j, id] of [[ja, ids[0]!], [jb, ids[ids.length - 1]!]] as const) {
          const w = g.walkNodes[id]!;
          const list = ends.get(j.id) ?? [];
          list.push({ id, ang: Math.atan2(w.z - j.z, w.x - j.x) });
          ends.set(j.id, list);
        }
      }
    }
  });
  // em volta de cada encontro: pontas em ordem de ângulo, ligadas às vizinhas
  for (const list of ends.values()) {
    if (list.length < 2) continue;
    list.sort((p, q) => p.ang - q.ang);
    for (let i = 0; i < list.length; i++) {
      const a = list[i]!;
      const b = list[(i + 1) % list.length]!;
      if (list.length === 2 && i === 1) break;
      link(a.id, b.id, true);
    }
  }
  g.walkAdjacent.length = 0;
  for (let i = 0; i < g.walkNodes.length; i++) g.walkAdjacent.push([]);
  g.walkEdges.forEach((e, i) => {
    g.walkAdjacent[e.a]!.push(i);
    g.walkAdjacent[e.b]!.push(i);
  });
}
