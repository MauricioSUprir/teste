/**
 * Linhas curvas das estradas (funções puras): curva suave passando pelos
 * pontos de controle, reamostragem a passo fixo, direção, raio de curva e
 * busca rápida do ponto mais perto (grade de baldes).
 *
 * Eixos como no resto do mundo: X ao longo da praia, Z do mar para o morro.
 */

export type P2 = readonly [number, number];

/**
 * Curva Catmull-Rom (centrípeta) pelos pontos, amostrada a cada `step` metros.
 * Fechada: o último ponto liga no primeiro e a linha devolvida termina onde começa.
 */
export function smoothLine(
  ctrl: readonly P2[],
  step = 4,
  closed = false,
): P2[] {
  if (ctrl.length < 2) return ctrl.slice();
  const pts: P2[] = [];
  const n = ctrl.length;
  const P = closed
    ? [ctrl[n - 1]!, ...ctrl, ctrl[0]!, ctrl[1]!]
    : [extend(ctrl[0]!, ctrl[1]!), ...ctrl, extend(ctrl[n - 1]!, ctrl[n - 2]!)];
  for (let i = 1; i + 2 < P.length; i++) {
    const p0 = P[i - 1]!;
    const p1 = P[i]!;
    const p2 = P[i + 1]!;
    const p3 = P[i + 2]!;
    const len = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
    const k = Math.max(2, Math.ceil(len / (step / 2)));
    for (let j = 0; j < k; j++) pts.push(centripetal(p0, p1, p2, p3, j / k));
  }
  pts.push(closed ? ctrl[0]! : ctrl[n - 1]!);
  return resample(pts, step);
}

const extend = (a: P2, b: P2): P2 => [2 * a[0] - b[0], 2 * a[1] - b[1]];

function centripetal(p0: P2, p1: P2, p2: P2, p3: P2, u: number): P2 {
  const t = (a: P2, b: P2) =>
    Math.max(1e-4, Math.sqrt(Math.hypot(b[0] - a[0], b[1] - a[1])));
  const t0 = 0;
  const t1 = t0 + t(p0, p1);
  const t2 = t1 + t(p1, p2);
  const t3 = t2 + t(p2, p3);
  const tt = t1 + (t2 - t1) * u;
  const lerp = (a: P2, b: P2, ta: number, tb: number): P2 => {
    const w = (tt - ta) / (tb - ta);
    return [a[0] + (b[0] - a[0]) * w, a[1] + (b[1] - a[1]) * w];
  };
  const a1 = lerp(p0, p1, t0, t1);
  const a2 = lerp(p1, p2, t1, t2);
  const a3 = lerp(p2, p3, t2, t3);
  const b1 = lerp(a1, a2, t0, t2);
  const b2 = lerp(a2, a3, t1, t3);
  return lerp(b1, b2, t1, t2);
}

/** Pontos igualmente espaçados ao longo da linha (o último é a ponta). */
export function resample(pts: readonly P2[], step: number): P2[] {
  const total = lineLength(pts);
  const n = Math.max(1, Math.round(total / step));
  const out: P2[] = [];
  for (let i = 0; i <= n; i++) out.push(pointAtLength(pts, (total * i) / n));
  return out;
}

export function lineLength(pts: readonly P2[]): number {
  let s = 0;
  for (let i = 1; i < pts.length; i++)
    s += Math.hypot(pts[i]![0] - pts[i - 1]![0], pts[i]![1] - pts[i - 1]![1]);
  return s;
}

/** Ponto a uma distância `s` do começo. */
export function pointAtLength(pts: readonly P2[], s: number): P2 {
  let rest = Math.max(0, s);
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]!;
    const b = pts[i]!;
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (rest <= l || i === pts.length - 1) {
      const t = l > 1e-9 ? Math.min(1, rest / l) : 0;
      return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    }
    rest -= l;
  }
  return pts[pts.length - 1]!;
}

/** Direção (unitária) em cada ponto: média dos trechos vizinhos. */
export function tangents(pts: readonly P2[]): P2[] {
  return pts.map((_, i) => {
    const a = pts[Math.max(0, i - 1)]!;
    const b = pts[Math.min(pts.length - 1, i + 1)]!;
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const l = Math.hypot(dx, dz) || 1;
    return [dx / l, dz / l] as P2;
  });
}

/** "À direita" de quem anda na direção (dx, dz): mesma convenção das ruas da cidade. */
export const rightOf = (d: P2): P2 => [d[1], -d[0]];

/** Raio de curva (m) em cada ponto, pelo círculo que passa pelos vizinhos a `span` pontos. */
export function curveRadii(pts: readonly P2[], span = 2): number[] {
  return pts.map((_, i) => {
    const a = pts[i - span];
    const b = pts[i];
    const c = pts[i + span];
    if (!a || !b || !c) return Infinity;
    const ab = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const bc = Math.hypot(c[0] - b[0], c[1] - b[1]);
    const ca = Math.hypot(a[0] - c[0], a[1] - c[1]);
    const cross = Math.abs(
      (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]),
    );
    return cross < 1e-9 ? Infinity : (ab * bc * ca) / (2 * cross);
  });
}

/** Linha com distância acumulada e busca do ponto mais perto (baldes de `cell` m). */
export class LineIndex {
  readonly s: number[] = [0];
  private readonly buckets = new Map<string, number[]>();
  constructor(
    readonly pts: readonly P2[],
    private readonly cell = 24,
  ) {
    for (let i = 1; i < pts.length; i++)
      this.s.push(
        this.s[i - 1]! +
          Math.hypot(pts[i]![0] - pts[i - 1]![0], pts[i]![1] - pts[i - 1]![1]),
      );
    for (let i = 0; i + 1 < pts.length; i++) {
      const a = pts[i]!;
      const b = pts[i + 1]!;
      const x0 = Math.floor(Math.min(a[0], b[0]) / cell);
      const x1 = Math.floor(Math.max(a[0], b[0]) / cell);
      const z0 = Math.floor(Math.min(a[1], b[1]) / cell);
      const z1 = Math.floor(Math.max(a[1], b[1]) / cell);
      for (let x = x0; x <= x1; x++)
        for (let z = z0; z <= z1; z++) {
          const k = `${x},${z}`;
          const l = this.buckets.get(k);
          if (l) l.push(i);
          else this.buckets.set(k, [i]);
        }
    }
  }

  get length(): number {
    return this.s[this.s.length - 1]!;
  }

  /**
   * Ponto da linha mais perto de (x, z), procurando até `reach` metros.
   * Devolve a distância, a posição ao longo da linha (s) e o lado (+ = direita).
   */
  nearest(
    x: number,
    z: number,
    reach: number,
  ): { d: number; s: number; side: number } | null {
    const c = this.cell;
    const r = Math.ceil(reach / c);
    const cx = Math.floor(x / c);
    const cz = Math.floor(z / c);
    let best: { d: number; s: number; side: number } | null = null;
    const seen = new Set<number>();
    for (let i = cx - r; i <= cx + r; i++) {
      for (let k = cz - r; k <= cz + r; k++) {
        const list = this.buckets.get(`${i},${k}`);
        if (!list) continue;
        for (const seg of list) {
          if (seen.has(seg)) continue;
          seen.add(seg);
          const a = this.pts[seg]!;
          const b = this.pts[seg + 1]!;
          const dx = b[0] - a[0];
          const dz = b[1] - a[1];
          const l2 = dx * dx + dz * dz || 1;
          const t = Math.max(
            0,
            Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / l2),
          );
          const px = a[0] + dx * t;
          const pz = a[1] + dz * t;
          const d = Math.hypot(x - px, z - pz);
          if (d <= reach && (!best || d < best.d)) {
            // lado: produto com a direita do trecho
            const side = (x - px) * dz - (z - pz) * dx;
            best = {
              d,
              s: this.s[seg]! + Math.sqrt(l2) * t,
              side: side >= 0 ? 1 : -1,
            };
          }
        }
      }
    }
    return best;
  }
}

/** Valor amostrado a cada ponto da linha, lido numa distância `s` qualquer. */
export function sampleAt(
  s: readonly number[],
  values: readonly number[],
  at: number,
): number {
  if (at <= 0) return values[0]!;
  const n = s.length;
  if (at >= s[n - 1]!) return values[n - 1]!;
  let lo = 0;
  let hi = n - 1;
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (s[m]! <= at) lo = m;
    else hi = m;
  }
  const t = (at - s[lo]!) / (s[hi]! - s[lo]! || 1);
  return values[lo]! + (values[hi]! - values[lo]!) * t;
}

/**
 * Perfil de altura de uma estrada: segue o relevo suavizado (média móvel de
 * `window` metros), com pontos presos (cruzamentos, pontas) e a rampa
 * limitada a `maxGrade` (ex.: 0,1 = 10%). Corta e aterra o morro onde precisa.
 */
export function roadProfile(
  ground: readonly number[],
  s: readonly number[],
  opts: {
    window: number;
    maxGrade: number;
    pins?: ReadonlyArray<{ i: number; y: number }>;
    min?: number;
  },
): number[] {
  const n = ground.length;
  const out = new Array<number>(n);
  // média móvel por distância (janela simétrica)
  let lo = 0;
  let hi = 0;
  let sum = 0;
  for (let i = 0; i < n; i++) {
    while (hi < n && s[hi]! <= s[i]! + opts.window / 2) sum += ground[hi++]!;
    while (s[lo]! < s[i]! - opts.window / 2) sum -= ground[lo++]!;
    out[i] = sum / (hi - lo);
  }
  if (opts.min !== undefined)
    for (let i = 0; i < n; i++) out[i] = Math.max(opts.min, out[i]!);
  const pinned = new Uint8Array(n);
  // perto de um ponto preso o perfil vai até ele em rampa suave (sem degrau)
  for (const p of opts.pins ?? []) {
    out[p.i] = p.y;
    pinned[p.i] = 1;
  }
  // rampa máxima: relaxa a partir dos pontos presos (várias passadas)
  const relax = () => {
    for (let pass = 0; pass < 200; pass++) {
      let changed = false;
      for (let i = 1; i < n; i++) {
        const lim = (s[i]! - s[i - 1]!) * opts.maxGrade;
        if (pinned[i]) continue;
        if (out[i]! > out[i - 1]! + lim) {
          out[i] = out[i - 1]! + lim;
          changed = true;
        } else if (out[i]! < out[i - 1]! - lim) {
          out[i] = out[i - 1]! - lim;
          changed = true;
        }
      }
      for (let i = n - 2; i >= 0; i--) {
        const lim = (s[i + 1]! - s[i]!) * opts.maxGrade;
        if (pinned[i]) continue;
        if (out[i]! > out[i + 1]! + lim) {
          out[i] = out[i + 1]! + lim;
          changed = true;
        } else if (out[i]! < out[i + 1]! - lim) {
          out[i] = out[i + 1]! - lim;
          changed = true;
        }
      }
      if (!changed) break;
    }
  };
  relax();
  // suaviza as quebras de rampa (sem mexer nos pontos presos)
  for (let pass = 0; pass < 6; pass++) {
    const prev = out.slice();
    for (let i = 1; i + 1 < n; i++)
      if (!pinned[i]) out[i] = (prev[i - 1]! + 2 * prev[i]! + prev[i + 1]!) / 4;
  }
  // com pontos a espaços diferentes (o ponto exato de cada encontro) a média
  // pode passar da rampa máxima perto de um ponto preso: relaxa de novo
  relax();
  return out;
}
