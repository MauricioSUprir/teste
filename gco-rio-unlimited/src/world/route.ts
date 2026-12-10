/**
 * Guia da missão (v0.10.1): rota pelas ruas até um alvo. Lógica pura (sem
 * motor gráfico), testada em Node.
 *
 * O alvo e o jogador são "encaixados" na rua mais perto (o ponto do eixo da
 * via mais próximo). Daí a distância de cada cruzamento até o alvo sai do
 * mesmo Dijkstra ao contrário da perseguição (`distanceField`), e a rota é
 * montada andando do jogador, em cada cruzamento, pela rua que leva ao alvo
 * pelo caminho mais curto. O traço segue o eixo das vias (curvas incluídas).
 *
 * Fora da rua (praia, becos da comunidade, mata), o começo e o fim da rota
 * são retas até o ponto da rua mais perto: `offStart` e `offEnd` dizem o
 * tamanho desses trechos, que a tela desenha tracejados.
 */
import type { RoadGraph } from "./roads";
import { distanceField, incomingEdges } from "../police/pursuit";

export interface XZ {
  x: number;
  z: number;
}

/** Ponto da rua mais perto de um lugar. */
export interface RoadSnap {
  /** Aresta (índice em `graph.edges`). */
  edge: number;
  /** Distância (m) do começo da aresta até o ponto, pelo eixo. */
  along: number;
  /** O ponto, no eixo da via. */
  pt: XZ;
  /** Distância (m) do lugar até o ponto. */
  d: number;
}

export interface Route {
  /** Traço da rota, do jogador ao alvo. */
  pts: XZ[];
  /** Comprimento total (m). */
  length: number;
  /** Trecho reto do começo, fora da rua (m). */
  offStart: number;
  /** Trecho reto do fim, fora da rua (m). */
  offEnd: number;
}

/** Abaixo disso (m, em linha reta) a rota é só a reta até o alvo. */
export const DIRECT_RANGE = 35;

const dist = (a: XZ, b: XZ): number => Math.hypot(a.x - b.x, a.z - b.z);

/** Comprimento de uma linha de pontos. */
export function lineLength(pts: readonly XZ[]): number {
  let l = 0;
  for (let i = 1; i < pts.length; i++) l += dist(pts[i - 1]!, pts[i]!);
  return l;
}

/** Pedaço de uma linha de pontos entre as distâncias `s0` e `s1` (s0 ≤ s1) do começo. */
export function sliceLine(pts: readonly XZ[], s0: number, s1: number): XZ[] {
  const out: XZ[] = [];
  let s = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]!;
    const b = pts[i]!;
    const l = dist(a, b);
    const e = s + l;
    if (e >= s0 && s <= s1 && l > 0) {
      const t0 = Math.max(0, (s0 - s) / l);
      const t1 = Math.min(1, (s1 - s) / l);
      if (!out.length) out.push({ x: a.x + (b.x - a.x) * t0, z: a.z + (b.z - a.z) * t0 });
      out.push({ x: a.x + (b.x - a.x) * t1, z: a.z + (b.z - a.z) * t1 });
    }
    s = e;
    if (s > s1) break;
  }
  if (!out.length && pts.length) out.push({ ...pts[pts.length - 1]! });
  return out;
}

/** Junta `b` no fim de `a`, sem repetir o ponto da emenda. */
function append(a: XZ[], b: readonly XZ[]): void {
  for (const p of b) {
    const last = a[a.length - 1];
    if (last && dist(last, p) < 0.05) continue;
    a.push({ x: p.x, z: p.z });
  }
}

export class RoutePlanner {
  /** Eixo de cada aresta, de `from` a `to`. */
  readonly lines: XZ[][];
  /** Comprimento de cada aresta pelo eixo (m). */
  readonly lens: Float64Array;
  private readonly incoming: number[][];
  /** Aresta no sentido contrário (mesma rua), ou -1. */
  private readonly reverse: Int32Array;
  /** Grade de busca: célula → arestas que passam por ela. */
  private readonly grid = new Map<number, number[]>();
  private static readonly CELL = 40;

  constructor(private readonly g: RoadGraph) {
    this.lines = g.edges.map((e) => {
      if (e.center && e.center.length > 1) return e.center.map((p) => ({ x: p.x, z: p.z }));
      const a = g.nodes[e.from]!;
      const b = g.nodes[e.to]!;
      return [
        { x: a.x, z: a.z },
        { x: b.x, z: b.z },
      ];
    });
    this.lens = Float64Array.from(this.lines, (l) => Math.max(0.01, lineLength(l)));
    this.incoming = incomingEdges(g);
    this.reverse = new Int32Array(g.edges.length).fill(-1);
    g.edges.forEach((e, i) => {
      const back = g.outgoing[e.to]?.find((j) => {
        const o = g.edges[j]!;
        return o.to === e.from && o.road === e.road && Math.abs(this.lens[j]! - this.lens[i]!) < 1;
      });
      if (back !== undefined) this.reverse[i] = back;
    });
    // grade: cada segmento entra nas células que a caixa dele toca
    const C = RoutePlanner.CELL;
    this.lines.forEach((l, ei) => {
      const seen = new Set<number>();
      for (let i = 1; i < l.length; i++) {
        const a = l[i - 1]!;
        const b = l[i]!;
        const x0 = Math.floor(Math.min(a.x, b.x) / C);
        const x1 = Math.floor(Math.max(a.x, b.x) / C);
        const z0 = Math.floor(Math.min(a.z, b.z) / C);
        const z1 = Math.floor(Math.max(a.z, b.z) / C);
        for (let cx = x0; cx <= x1; cx++)
          for (let cz = z0; cz <= z1; cz++) {
            const k = RoutePlanner.key(cx, cz);
            if (seen.has(k)) continue;
            seen.add(k);
            const list = this.grid.get(k);
            if (list) list.push(ei);
            else this.grid.set(k, [ei]);
          }
      }
    });
  }

  private static key(cx: number, cz: number): number {
    return (cx + 1000) * 4096 + (cz + 1000);
  }

  /** Ponto da rua mais perto de `p`, procurando até `reach` metros (null se não houver). */
  snap(p: XZ, reach = 400): RoadSnap | null {
    const C = RoutePlanner.CELL;
    let best = null as RoadSnap | null;
    // anéis de células em volta, até achar algo (e um anel a mais, para o caso da quina)
    const cx = Math.floor(p.x / C);
    const cz = Math.floor(p.z / C);
    const rings = Math.ceil(reach / C);
    const tried = new Set<number>();
    for (let r = 0; r <= rings; r++) {
      for (let dx = -r; dx <= r; dx++)
        for (let dz = -r; dz <= r; dz++) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
          for (const ei of this.grid.get(RoutePlanner.key(cx + dx, cz + dz)) ?? []) {
            if (tried.has(ei)) continue;
            tried.add(ei);
            const s = this.snapEdge(ei, p);
            if (s.d <= reach && (!best || s.d < best.d)) best = s;
          }
        }
      // achou e já olhou um anel além da distância dele: não há nada mais perto
      if (best && best.d < (r - 0.5) * C) break;
    }
    return best;
  }

  /** Ponto do eixo da aresta `ei` mais perto de `p`. */
  snapEdge(ei: number, p: XZ): RoadSnap {
    const l = this.lines[ei]!;
    let bd = Infinity;
    let along = 0;
    let pt: XZ = l[0]!;
    let s = 0;
    for (let i = 1; i < l.length; i++) {
      const a = l[i - 1]!;
      const b = l[i]!;
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const len2 = dx * dx + dz * dz;
      const t = len2 > 0 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / len2)) : 0;
      const q = { x: a.x + dx * t, z: a.z + dz * t };
      const d = dist(p, q);
      const len = Math.sqrt(len2);
      if (d < bd) {
        bd = d;
        along = s + len * t;
        pt = q;
      }
      s += len;
    }
    return { edge: ei, along, pt, d: bd };
  }

  /** O mesmo ponto visto pela aresta do sentido contrário (ou null). */
  private flip(s: RoadSnap): RoadSnap | null {
    const r = this.reverse[s.edge]!;
    if (r < 0) return null;
    return { edge: r, along: Math.max(0, this.lens[r]! - s.along), pt: s.pt, d: s.d };
  }

  /**
   * Rota de `from` até `to`. Perto (menos de `DIRECT_RANGE` m) é a reta.
   * Null se não houver caminho pelas ruas.
   */
  route(from: XZ, to: XZ): Route | null {
    const straight = dist(from, to);
    const direct = (): Route => ({ pts: [{ ...from }, { ...to }], length: straight, offStart: 0, offEnd: straight });
    if (straight < DIRECT_RANGE) return direct();
    const tS = this.snap(to);
    const fS = this.snap(from);
    if (!tS || !fS) return direct();
    // andar até a rua e da rua até o alvo custaria mais que ir reto: vai reto
    if (fS.d + tS.d >= straight) return direct();

    // alvo: chega-se a ele pela aresta dele (desde o começo) ou pela contrária
    const goal = new Map<number, number>([[tS.edge, tS.along]]);
    const tR = this.flip(tS);
    if (tR) goal.set(tR.edge, tR.along);
    const seeds: Array<[number, number]> = [];
    for (const [e, along] of goal) seeds.push([along, this.g.edges[e]!.from]);
    const field = distanceField(this.g, this.incoming, this.lens, to, 4, seeds);

    // saída: segue a aresta do jogador até o fim, ou dá meia-volta pela contrária
    type Start = { snap: RoadSnap; cost: number; direct: boolean };
    const starts: Start[] = [];
    for (const s of [fS, this.flip(fS)]) {
      if (!s) continue;
      const g = goal.get(s.edge);
      if (g !== undefined && g >= s.along) starts.push({ snap: s, cost: g - s.along, direct: true });
      starts.push({ snap: s, cost: this.lens[s.edge]! - s.along + field[this.g.edges[s.edge]!.to]!, direct: false });
    }
    starts.sort((a, b) => a.cost - b.cost);
    const first = starts[0];
    if (!first || !Number.isFinite(first.cost)) return null;

    const pts: XZ[] = [{ ...from }];
    append(pts, [fS.pt]);
    if (first.direct) {
      append(pts, sliceLine(this.lines[first.snap.edge]!, first.snap.along, goal.get(first.snap.edge)!));
    } else {
      append(pts, sliceLine(this.lines[first.snap.edge]!, first.snap.along, this.lens[first.snap.edge]!));
      let node = this.g.edges[first.snap.edge]!.to;
      for (let guard = 0; guard < 2000; guard++) {
        let pick = -1;
        let pd = Infinity;
        let finish = false;
        for (const ei of this.g.outgoing[node] ?? []) {
          const g = goal.get(ei);
          const viaGoal = g !== undefined ? g : Infinity;
          const viaNext = this.lens[ei]! + field[this.g.edges[ei]!.to]!;
          const d = Math.min(viaGoal, viaNext);
          if (d < pd) {
            pd = d;
            pick = ei;
            finish = viaGoal <= viaNext;
          }
        }
        if (pick < 0 || !Number.isFinite(pd)) return null;
        if (finish) {
          append(pts, sliceLine(this.lines[pick]!, 0, goal.get(pick)!));
          break;
        }
        append(pts, this.lines[pick]!);
        node = this.g.edges[pick]!.to;
        if (guard === 1999) return null;
      }
    }
    append(pts, [tS.pt, to]);
    return { pts, length: lineLength(pts), offStart: fS.d, offEnd: tS.d };
  }
}
