/**
 * Guia (v0.10.1): para onde o jogador está indo e por onde. Lógica pura,
 * testada em Node; a tela desenha o que sai daqui (traço no minimapa e no
 * mapa grande, marcador com a distância).
 *
 * O destino é, nesta ordem: o ponto que o jogador marcou no mapa, o alvo da
 * missão em andamento, ou o contato com missão mais perto. A rota pelas ruas
 * (`RoutePlanner`) é refeita quando o destino muda, quando o jogador sai dela
 * ou de tempos em tempos; entre uma e outra, só se corta o pedaço que ficou
 * para trás.
 */
import { type Route, type RoutePlanner, type XZ, lineLength } from "./route";

export type GuideKind = "destino" | "alvo" | "contato";

export interface GuideDest extends XZ {
  /** Altura do marcador na tela (chão do alvo). */
  y: number;
  kind: GuideKind;
  /** Nome curto que aparece no marcador. */
  label: string;
}

export interface GuideView {
  dest: GuideDest;
  /** O que falta da rota, do jogador ao destino. */
  pts: XZ[];
  /** Quanto falta (m), pelo caminho. */
  remaining: number;
  /** Fim fora da rua (m): a tela desenha tracejado. */
  offEnd: number;
}

/** O jogador se afastou da rota mais que isto (m): refaz. */
export const OFF_ROUTE = 14;
/** O destino andou mais que isto (m): refaz. */
export const DEST_MOVED = 8;
/** De quanto em quanto tempo (s) a rota é refeita mesmo sem motivo (o atalho pode ter mudado). */
export const REPLAN_EVERY = 4;
/** Chegou no ponto marcado: ele some. */
export const WAYPOINT_REACHED = 12;

const dist = (a: XZ, b: XZ): number => Math.hypot(a.x - b.x, a.z - b.z);

/** Ponto da linha mais perto de `p`: índice do trecho, fração e distância. */
export function nearestOnLine(pts: readonly XZ[], p: XZ): { seg: number; t: number; d: number; pt: XZ } {
  let best = { seg: 0, t: 0, d: Infinity, pt: pts[0] ?? p };
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]!;
    const b = pts[i]!;
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const len2 = dx * dx + dz * dz;
    const t = len2 > 0 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / len2)) : 0;
    const q = { x: a.x + dx * t, z: a.z + dz * t };
    const d = dist(p, q);
    if (d < best.d) best = { seg: i - 1, t, d, pt: q };
  }
  if (pts.length === 1) best.d = dist(p, pts[0]!);
  return best;
}

/** O que falta da linha a partir do ponto dela mais perto de `p` (começando em `p`). */
export function trimLine(pts: readonly XZ[], p: XZ): XZ[] {
  if (pts.length < 2) return [{ ...p }, ...pts.map((q) => ({ ...q }))];
  const n = nearestOnLine(pts, p);
  const out: XZ[] = [{ x: p.x, z: p.z }];
  if (n.d > 0.5) out.push(n.pt);
  for (let i = n.seg + 1; i < pts.length; i++) out.push({ ...pts[i]! });
  return out;
}

export class Guide {
  private route: Route | null = null;
  private routeDest: XZ | null = null;
  private age = Infinity;
  /** Quantas vezes a rota foi calculada (testes e diagnóstico). */
  plans = 0;

  constructor(private readonly planner: RoutePlanner) {}

  /** Esquece a rota (o destino sumiu). */
  clear(): void {
    this.route = null;
    this.routeDest = null;
    this.age = Infinity;
  }

  /**
   * Um passo: `me` é onde o jogador está, `dest` o destino (ou null).
   * Devolve o que desenhar, ou null sem destino ou sem caminho.
   */
  update(dt: number, me: XZ, dest: GuideDest | null): GuideView | null {
    if (!dest) {
      this.clear();
      return null;
    }
    this.age += dt;
    const moved = !this.routeDest || dist(this.routeDest, dest) > DEST_MOVED;
    const off = !this.route || nearestOnLine(this.route.pts, me).d > OFF_ROUTE;
    if (moved || off || this.age > REPLAN_EVERY) {
      this.route = this.planner.route(me, dest);
      this.routeDest = { x: dest.x, z: dest.z };
      this.age = 0;
      this.plans++;
    }
    if (!this.route) return null;
    const pts = trimLine(this.route.pts, me);
    // o alvo pode ter andado um pouco desde a última rota: o fim acompanha
    const last = pts[pts.length - 1]!;
    if (dist(last, dest) > 0.5) pts.push({ x: dest.x, z: dest.z });
    return { dest, pts, remaining: lineLength(pts), offEnd: Math.min(this.route.offEnd, lineLength(pts)) };
  }
}

/** Distância para o marcador: "85 m", "1,2 km". */
export function formatDistance(m: number): string {
  if (m < 1000) return `${Math.max(0, Math.round(m / 5) * 5)} m`;
  return `${(m / 1000).toFixed(1).replace(".", ",")} km`;
}
