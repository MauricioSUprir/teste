import { AVENUE_NAME, ORLA_HALF_LENGTH, type OrlaLayout, PARALLEL_AXIS_SHIFT, PARKING_OFFSET, STREET_SIDEWALK } from "./orla/layout";
import type { FavelaLayout } from "./favela/layout";
import { MIRANTE_GATE } from "./regiao/plano";

/**
 * Rede viária da cidade como grafo, derivada do layout (função pura).
 *
 * - Ruas: nós nos cruzamentos e nas pontas; arestas dirigidas com as faixas de
 *   cada sentido. Mão à direita, como no Brasil.
 * - Calçadas: nós nas esquinas dos quarteirões; arestas ao longo das calçadas
 *   e nas faixas de pedestres.
 *
 * Usada pelo trânsito (carros com IA), pelos pedestres e pelo minimapa.
 * Eixos como no layout: X ao longo da praia, Z do mar para o morro.
 */

export type XZ = readonly [number, number];

export interface RoadNode {
  id: number;
  x: number;
  z: number;
  /** Altura do asfalto (vias da região; na cidade é 0). */
  y?: number;
  /**
   * "borda": ponta de rua no limite do mapa (o trânsito entra e sai por ali);
   * "passagem": uma via da região continua na outra (sem curva nem espera).
   */
  kind: "cruzamento" | "borda" | "passagem";
}

/** Ponto de uma faixa curva, com a altura do asfalto. */
export interface LanePoint {
  x: number;
  z: number;
  y: number;
}

export interface Lane {
  a: XZ;
  b: XZ;
  /** Faixa curva (vias da região): pontos a cada ~3 m, já recuados nos encontros. */
  pts?: LanePoint[];
  /** Velocidade máxima em cada ponto de `pts` (m/s): curva fechada e freada antes dela. */
  vmax?: number[];
}

export interface RoadEdge {
  id: number;
  from: number;
  to: number;
  name: string;
  /** Velocidade máxima (m/s). */
  speed: number;
  /** Faixas no sentido from → to, da direita (mais lenta) para a esquerda. */
  lanes: Lane[];
  /** Via da região (índice em `region.net.roads`); ausente nas ruas da cidade. */
  road?: number;
  /** Eixo da via, de `from` a `to` (vias da região; nas ruas da cidade é a reta entre os nós). */
  center?: LanePoint[];
}

export interface WalkNode {
  id: number;
  x: number;
  z: number;
  /** Altura do piso (só nos morros; na cidade é a calçada). */
  y?: number;
}

export interface WalkEdge {
  a: number;
  b: number;
  /** Trecho que atravessa a rua (o pedestre olha e espera o trânsito). */
  crossing: boolean;
}

export interface RoadGraph {
  nodes: RoadNode[];
  edges: RoadEdge[];
  /** Arestas que saem de cada nó. */
  outgoing: number[][];
  walkNodes: WalkNode[];
  walkEdges: WalkEdge[];
  /** Vizinhos de cada nó de calçada (índices de walkEdges). */
  walkAdjacent: number[][];
}

const AVENUE_SPEED = 60 / 3.6;
const STREET_SPEED = 40 / 3.6;
/** Distância do centro da faixa à linha central numa rua de mão dupla de 8 m. */
const LANE_OFFSET = 2;

/** Vetor "à direita" de quem segue na direção (dx, dz) (Babylon: mão esquerda, Y para cima). */
export const rightOf = (dx: number, dz: number): XZ => [dz, -dx];

export function buildRoadGraph(layout: OrlaLayout): RoadGraph {
  const s = layout.strips;
  const L = ORLA_HALF_LENGTH;
  const nodes: RoadNode[] = [];
  const edges: RoadEdge[] = [];
  const node = (x: number, z: number, kind: RoadNode["kind"]): number => {
    nodes.push({ id: nodes.length, x, z, kind });
    return nodes.length - 1;
  };
  const crossX = layout.crossStreets.map((c) => (c.x0 + c.x1) / 2);
  const edgeEnds = [-L + 2, L - 2];

  // ---- avenida da orla: duas pistas de mão única separadas pelo canteiro ----
  const avenueZ = (s.median[0] + s.median[1]) / 2;
  const avenueXs = [edgeEnds[0]!, ...crossX, edgeEnds[1]!];
  const avenueNodes = avenueXs.map((x, i) => node(x, avenueZ, i === 0 || i === avenueXs.length - 1 ? "borda" : "cruzamento"));
  const seaLanes = [s.roadSea[0] + 1.9, s.roadSea[1] - 1.9]; // +X: direita = lado do mar
  const cityLanes = [s.roadCity[1] - 1.9, s.roadCity[0] + 1.9]; // -X: direita = lado da cidade
  for (let i = 0; i + 1 < avenueNodes.length; i++) {
    const x0 = avenueXs[i]!;
    const x1 = avenueXs[i + 1]!;
    edges.push({ id: edges.length, from: avenueNodes[i]!, to: avenueNodes[i + 1]!, name: AVENUE_NAME, speed: AVENUE_SPEED, lanes: seaLanes.map((z) => ({ a: [x0, z], b: [x1, z] })) });
    edges.push({ id: edges.length, from: avenueNodes[i + 1]!, to: avenueNodes[i]!, name: AVENUE_NAME, speed: AVENUE_SPEED, lanes: cityLanes.map((z) => ({ a: [x1, z], b: [x0, z] })) });
  }

  // ---- ruas paralelas (uma por fileira) ----
  /** Mão dupla com uma faixa por sentido; `offsets` = distância da faixa ao eixo [ida, volta]. */
  const twoWay = (from: number, to: number, name: string, speed: number, offsets: [number, number] = [LANE_OFFSET, LANE_OFFSET]) => {
    for (const [p, q, off] of [[from, to, offsets[0]], [to, from, offsets[1]]] as const) {
      const a = nodes[p]!;
      const b = nodes[q]!;
      const len = Math.hypot(b.x - a.x, b.z - a.z);
      const [rx, rz] = rightOf((b.x - a.x) / len, (b.z - a.z) / len);
      edges.push({
        id: edges.length,
        from: p,
        to: q,
        name,
        speed,
        lanes: [{ a: [a.x + rx * off, a.z + rz * off], b: [b.x + rx * off, b.z + rz * off] }],
      });
    }
  };
  const gridNode: number[][] = []; // [fileira][transversal]
  for (const row of layout.rows) {
    const z = (row.street[0] + row.street[1]) / 2;
    const xs = [edgeEnds[0]!, ...crossX, edgeEnds[1]!];
    const ids = xs.map((x, i) => node(x, z, i === 0 || i === xs.length - 1 ? "borda" : "cruzamento"));
    // vagas do lado norte: as pistas ficam a 1,6 m (sentido +X, lado sul) e
    // 0,6 m (sentido -X) do meio da rua, com o eixo pintado entre elas
    const [toEast, toWest] = [-PARALLEL_AXIS_SHIFT + 1.1, PARALLEL_AXIS_SHIFT + 1.1];
    for (let i = 0; i + 1 < ids.length; i++) twoWay(ids[i]!, ids[i + 1]!, row.streetName, STREET_SPEED, [toEast, toWest]);
    gridNode.push(ids.slice(1, -1));
  }

  // ---- ruas transversais: da avenida até a última rua paralela ----
  crossX.forEach((_, ci) => {
    const name = layout.crossStreetNames[ci]!;
    twoWay(avenueNodes[ci + 1]!, gridNode[0]![ci]!, name, STREET_SPEED);
    for (let r = 0; r + 1 < gridNode.length; r++) twoWay(gridNode[r]![ci]!, gridNode[r + 1]![ci]!, name, STREET_SPEED);
  });

  const outgoing: number[][] = nodes.map(() => []);
  for (const e of edges) outgoing[e.from]!.push(e.id);

  const walk = buildWalkways(layout);
  return { nodes, edges, outgoing, ...walk };
}

/** Calçadas: anel em volta de cada quarteirão e faixas de pedestres entre os anéis. */
function buildWalkways(layout: OrlaLayout): Pick<RoadGraph, "walkNodes" | "walkEdges" | "walkAdjacent"> {
  const s = layout.strips;
  const L = ORLA_HALF_LENGTH;
  const walkNodes: WalkNode[] = [];
  const walkEdges: WalkEdge[] = [];
  const key = new Map<string, number>();
  const wnode = (x: number, z: number): number => {
    const k = `${x.toFixed(2)},${z.toFixed(2)}`;
    let id = key.get(k);
    if (id === undefined) {
      id = walkNodes.length;
      walkNodes.push({ id, x, z });
      key.set(k, id);
    }
    return id;
  };
  const link = (a: number, b: number, crossing = false) => {
    if (a !== b) walkEdges.push({ a, b, crossing });
  };
  const half = STREET_SIDEWALK / 2;
  const avenueWalkZ = (s.sidewalkCity[0] + s.sidewalkCity[1]) / 2;

  // esquinas de cada quarteirão, no meio da calçada; quarteirões na borda do
  // mapa não têm calçada do lado de fora
  const corners = new Map<string, { sw: number; se: number; nw: number; ne: number }>();
  for (const b of layout.blocks) {
    const west = b.x0 > -L + 1 ? b.x0 - half : b.x0 + half;
    const east = b.x1 < L - 1 ? b.x1 + half : b.x1 - half;
    const south = b.row === 0 ? avenueWalkZ : b.z0 - half;
    const north = b.z1 + half;
    const c = { sw: wnode(west, south), se: wnode(east, south), nw: wnode(west, north), ne: wnode(east, north) };
    corners.set(`${b.row}:${b.x0}`, c);
    link(c.sw, c.se);
    link(c.nw, c.ne);
    if (b.x0 > -L + 1) link(c.sw, c.nw);
    if (b.x1 < L - 1) link(c.se, c.ne);
  }
  // faixas: atravessando as transversais (entre quarteirões vizinhos da mesma
  // fileira) e as ruas paralelas (entre fileiras)
  const spans = [...new Set(layout.blocks.map((b) => b.x0))].sort((a, b) => a - b);
  for (const row of layout.rows) {
    for (let i = 0; i + 1 < spans.length; i++) {
      const a = corners.get(`${row.index}:${spans[i]}`)!;
      const b = corners.get(`${row.index}:${spans[i + 1]}`)!;
      link(a.ne, b.nw, true);
      if (row.index > 0) link(a.se, b.sw, true); // na fileira da orla, a calçada da avenida é ligada abaixo
    }
    const next = layout.rows[row.index + 1];
    if (!next) continue;
    for (const x0 of spans) {
      const a = corners.get(`${row.index}:${x0}`)!;
      const b = corners.get(`${next.index}:${x0}`)!;
      link(a.nw, b.sw, true);
      link(a.ne, b.se, true);
    }
  }
  // calçadão: caminho ao longo da praia, ligado à calçada da avenida pelas
  // faixas de pedestres na boca de cada transversal
  const calZ = (s.calcadao[0] + s.calcadao[1]) / 2;
  const calXs = [-L + 4, ...layout.crossStreets.map((c) => (c.x0 + c.x1) / 2), L - 4];
  const cal = calXs.map((x) => wnode(x, calZ));
  for (let i = 0; i + 1 < cal.length; i++) link(cal[i]!, cal[i + 1]!);
  layout.crossStreets.forEach((c, i) => {
    const x = (c.x0 + c.x1) / 2;
    const av = wnode(x, avenueWalkZ);
    // o ponto da faixa na calçada da avenida liga às esquinas vizinhas
    const left = corners.get(`0:${spans[i]}`)!;
    const right = corners.get(`0:${spans[i + 1]}`)!;
    link(left.se, av, true);
    link(av, right.sw, true);
    link(cal[i + 1]!, av, true);
  });

  const walkAdjacent: number[][] = walkNodes.map(() => []);
  walkEdges.forEach((e, i) => {
    walkAdjacent[e.a]!.push(i);
    walkAdjacent[e.b]!.push(i);
  });
  return { walkNodes, walkEdges, walkAdjacent };
}

/**
 * Caminhos das comunidades na rede de pedestres: um nó a cada ponto do eixo
 * (com a altura do piso), pontas ligadas ao caminho em que chegam e as
 * entradas ligadas às calçadas da cidade.
 */
export function addFavelaWalkways(g: RoadGraph, fav: FavelaLayout): void {
  const L = ORLA_HALF_LENGTH;
  const link = (a: number, b: number) => {
    if (a !== b) g.walkEdges.push({ a, b, crossing: false });
  };
  // calçadas da cidade na borda do mapa (onde as entradas começam)
  const cityEdge = g.walkNodes.filter((n) => Math.abs(Math.abs(n.x) - L) < 3);
  for (const side of fav.sides) {
    const ids: number[][] = side.paths.map((p) =>
      p.pts.map(([x, z], i) => {
        const id = g.walkNodes.length;
        g.walkNodes.push({ id, x, z, y: p.heights[i]! + 0.06 });
        return id;
      }),
    );
    ids.forEach((list) => {
      for (let i = 0; i + 1 < list.length; i++) link(list[i]!, list[i + 1]!);
    });
    side.paths.forEach((p, pi) => {
      const list = ids[pi]!;
      for (const end of [list[0]!, list[list.length - 1]!]) {
        const e = g.walkNodes[end]!;
        // nó mais perto de outro caminho
        let best = -1;
        let bd = 6;
        ids.forEach((other, oi) => {
          if (oi === pi) return;
          for (const id of other) {
            const n = g.walkNodes[id]!;
            const d = Math.hypot(n.x - e.x, n.z - e.z);
            if (d < bd) {
              bd = d;
              best = id;
            }
          }
        });
        if (best >= 0) link(end, best);
      }
      if (p.kind === "entrada") {
        const s = g.walkNodes[list[0]!]!;
        for (const c of cityEdge) if (Math.sign(c.x) === Math.sign(s.x) && Math.hypot(c.x - s.x, c.z - s.z) < 10) link(list[0]!, c.id);
      }
    });
  }
  g.walkAdjacent.length = 0;
  for (let i = 0; i < g.walkNodes.length; i++) g.walkAdjacent.push([]);
  g.walkEdges.forEach((e, i) => {
    g.walkAdjacent[e.a]!.push(i);
    g.walkAdjacent[e.b]!.push(i);
  });
}

export interface ParkingSpot {
  x: number;
  z: number;
  /** Direção do carro estacionado (sentido do trânsito daquele lado). */
  yaw: number;
}

/** Vagas junto à calçada norte das ruas paralelas, longe dos cruzamentos. */
export function parkingSpots(layout: OrlaLayout): ParkingSpot[] {
  const L = ORLA_HALF_LENGTH;
  const out: ParkingSpot[] = [];
  for (const row of layout.rows) {
    const z = (row.street[0] + row.street[1]) / 2 + PARKING_OFFSET;
    for (let x = -L + 8; x < L - 8; x += 6.4) {
      if (layout.crossStreets.some((c) => x > c.x0 - 7 && x < c.x1 + 7)) continue;
      // saída da Estrada do Mirante (na última rua)
      if (row.index === layout.rows.length - 1 && x > MIRANTE_GATE.x0 - 9 && x < MIRANTE_GATE.x1 + 9) continue;
      out.push({ x, z, yaw: -Math.PI / 2 });
    }
  }
  return out;
}

/** Nós alcançáveis a partir de um nó seguindo as arestas dirigidas. */
export function reachableFrom(g: RoadGraph, start: number): Set<number> {
  const seen = new Set([start]);
  const stack = [start];
  while (stack.length) {
    const n = stack.pop()!;
    for (const e of g.outgoing[n]!) {
      const to = g.edges[e]!.to;
      if (!seen.has(to)) {
        seen.add(to);
        stack.push(to);
      }
    }
  }
  return seen;
}

/** Nós de calçada alcançáveis a pé a partir de `start`. */
export function reachableWalk(g: RoadGraph, start: number): Set<number> {
  const seen = new Set([start]);
  const stack = [start];
  while (stack.length) {
    const n = stack.pop()!;
    for (const ei of g.walkAdjacent[n]!) {
      const e = g.walkEdges[ei]!;
      const to = e.a === n ? e.b : e.a;
      if (!seen.has(to)) {
        seen.add(to);
        stack.push(to);
      }
    }
  }
  return seen;
}
