import { createRng, smoothstep } from "../../core/math";
import { ORLA_HALF_LENGTH, type OrlaLayout } from "../orla/layout";

/**
 * Comunidades nas laterais da cidade: o morro começa onde as ruas acabam e
 * sobe com casas coladas umas nas outras, ruas que acompanham a encosta,
 * ladeiras em diagonal ligando uma rua à outra e becos (escadarias) subindo
 * reto entre as casas. Tudo aqui é dado puro e determinístico; a montagem das
 * malhas fica em buildFavela.
 *
 * Coordenadas locais: `u` = distância para fora da cidade (0 na borda,
 * x = ±300) e `z` igual ao do mundo.
 */
export const FAVELA = {
  /** Faixa ocupada (relevo próprio, casas, ruas): u de 0 a 220, z de 96 a 356. */
  u1: 220,
  z0: 96,
  z1: 356,
  /** Faixa em que o relevo da comunidade passa para o do morro em volta. */
  blend: 34,
  /** Limite da área jogável dentro dela (paredes invisíveis). */
  playU: 212,
  playZ0: 100,
  playZ1: 352,
  /** Altura de um andar das casas. */
  floor: 2.8,
  /**
   * Quanto o terreno afunda sob os caminhos: o piso deles é uma malha própria
   * (rampa lisa, escadaria), um pouco acima do chão, com uma borda que desce
   * até a terra.
   */
  sink: 0.35,
} as const;

export type FavelaPathKind = "entrada" | "rua" | "ladeira" | "beco";
const PATH_WIDTH: Record<FavelaPathKind, number> = { entrada: 8, rua: 6.5, ladeira: 6, beco: 2.6 };
/** Rampa máxima de cada tipo de caminho (beco é escadaria: pode ser íngreme). */
const MAX_GRADE: Record<FavelaPathKind, number> = { entrada: 0.1, rua: 0.12, ladeira: 0.14, beco: 0.42 };

export interface FavelaPath {
  kind: FavelaPathKind;
  name: string;
  width: number;
  /** Pontos do eixo (mundo) e a altura do piso em cada um. */
  pts: Array<readonly [number, number]>;
  heights: number[];
}

export interface FavelaHouse {
  x: number;
  z: number;
  w: number;
  d: number;
  /** Para onde a frente (porta) olha. */
  yaw: number;
  /** Fundo da caixa (abaixo do chão mais baixo do terreno) e o topo da laje. */
  base: number;
  top: number;
  /** Chão na frente da porta. */
  door: number;
  brick: boolean;
  color: number;
  /** Puxadinho de tijolo em cima (um andar a mais, menor). */
  extra: { w: number; d: number; dx: number; dz: number } | null;
  tank: boolean;
  /** Degrau/calçadinha de concreto da porta até o caminho (comprimento em m; 0 = sem). */
  step: number;
}

export interface FavelaSide {
  /** −1 = oeste, 1 = leste. */
  side: -1 | 1;
  name: string;
  paths: FavelaPath[];
  houses: FavelaHouse[];
}

export interface FavelaLayout {
  sides: FavelaSide[];
  /** Relevo do mundo todo (morros + comunidades com as ruas recortadas). */
  height(x: number, z: number): number;
  /**
   * Onde se pisa: o piso do caminho (se o ponto está nele) ou o terreno. É a
   * altura das malhas de colisão, sem as bordas.
   */
  surface(x: number, z: number): number;
  /** Caminho em que o ponto está (com folga `margin` além da borda), ou null. */
  pathAt(x: number, z: number, margin?: number): { side: number; path: number; h: number; edge: number } | null;
  /** Há casa ou caminho a menos de `margin` metros? (para árvores e objetos soltos) */
  occupied(x: number, z: number, margin: number): boolean;
  /** Está numa comunidade (com o relevo próprio)? */
  inside(x: number, z: number): boolean;
  /** Retângulos (mundo) do relevo detalhado de cada lado. */
  rects: Array<{ x0: number; x1: number; z0: number; z1: number }>;
}

export const FAVELA_NAMES = ["Morro do Sabiá", "Comunidade da Pedra Alta"] as const;
export const FAVELA_COLORS = 10;

/** Encosta da comunidade antes de recortar as ruas (u, z locais). */
function slope(rngSeed: number) {
  const rng = createRng(rngSeed);
  const bumps = Array.from({ length: 18 }, () => ({ u: rng.range(40, 215), z: rng.range(90, 360), h: rng.range(-2.6, 3.2), r: rng.range(18, 42) }));
  return (u: number, z: number): number => {
    let b = 0;
    for (const p of bumps) b += p.h * Math.exp(-((u - p.u) ** 2 + (z - p.z) ** 2) / (p.r * p.r));
    const ripple = 0.9 * Math.sin(u / 13 + z / 21) + 0.6 * Math.sin(z / 9.5 - u / 17);
    return 27 * smoothstep(20, 205, u) + (b + ripple) * smoothstep(14, 46, u);
  };
}

/** Índice espacial simples dos trechos dos caminhos (para achar o mais perto). */
class SegmentGrid {
  private readonly cells = new Map<string, number[]>();
  readonly segs: Array<{ ax: number; az: number; bx: number; bz: number; ha: number; hb: number; hw: number; path: number }> = [];
  constructor(private readonly cell = 16) {}

  add(path: FavelaPath, index: number): void {
    for (let i = 0; i + 1 < path.pts.length; i++) {
      const [ax, az] = path.pts[i]!;
      const [bx, bz] = path.pts[i + 1]!;
      const id = this.segs.length;
      this.segs.push({ ax, az, bx, bz, ha: path.heights[i]!, hb: path.heights[i + 1]!, hw: path.width / 2, path: index });
      const r = path.width / 2 + 8;
      for (let cx = Math.floor((Math.min(ax, bx) - r) / this.cell); cx <= Math.floor((Math.max(ax, bx) + r) / this.cell); cx++) {
        for (let cz = Math.floor((Math.min(az, bz) - r) / this.cell); cz <= Math.floor((Math.max(az, bz) + r) / this.cell); cz++) {
          const k = `${cx},${cz}`;
          const list = this.cells.get(k);
          if (list) list.push(id);
          else this.cells.set(k, [id]);
        }
      }
    }
  }

  /** Trecho mais perto (medido a partir da borda do caminho): distância ao eixo, meia largura e altura do piso. */
  nearest(x: number, z: number): { d: number; hw: number; h: number; edge: number; path: number } | null {
    const list = this.cells.get(`${Math.floor(x / this.cell)},${Math.floor(z / this.cell)}`);
    if (!list) return null;
    let best: { d: number; hw: number; h: number; edge: number; path: number } | null = null;
    for (const id of list) {
      const s = this.segs[id]!;
      const dx = s.bx - s.ax;
      const dz = s.bz - s.az;
      const L2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((x - s.ax) * dx + (z - s.az) * dz) / L2));
      const d = Math.hypot(x - (s.ax + dx * t), z - (s.az + dz * t));
      const edge = d - s.hw;
      if (!best || edge < best.edge) best = { d, hw: s.hw, h: s.ha + (s.hb - s.ha) * t, edge, path: s.path };
    }
    return best;
  }
}

/**
 * Cria as duas comunidades. `hill` é o relevo dos morros em volta (o mesmo que
 * já cobre o fundo da cidade); dentro das comunidades ele dá lugar à encosta
 * com as ruas, e nas bordas os dois se misturam.
 */
export function createFavelaLayout(orla: OrlaLayout, hill: (x: number, z: number) => number): FavelaLayout {
  const L = ORLA_HALF_LENGTH;
  const sides: FavelaSide[] = [];
  const grids: SegmentGrid[] = [];
  const slopes: Array<(u: number, z: number) => number> = [];
  // ruas paralelas da cidade que viram entrada da comunidade (centro de cada uma)
  const streetZ = orla.rows.map((r) => (r.street[0] + r.street[1]) / 2).filter((z) => z > FAVELA.playZ0 + 6 && z < FAVELA.playZ1 - 6);

  ([-1, 1] as const).forEach((side, si) => {
    const seed = orla.seed + 500 + si * 97;
    const rng = createRng(seed);
    const s = slope(seed);
    slopes.push(s);
    const X = (u: number) => side * (L + u);
    const paths: FavelaPath[] = [];
    // ruas de nível (acompanham a encosta, com curvas suaves): u em função de z
    type Level = { u: number; za: number; zb: number; amp: number; ph: number };
    const uAt = (r: Level, z: number) => r.u + r.amp * Math.sin(z / 31 + r.ph) + r.amp * 0.4 * Math.sin(z / 13 + r.ph * 2);
    const level = (r: Level) => {
      const pts: Array<readonly [number, number]> = [];
      for (let z = r.za; z <= r.zb + 1e-6; z += 6) pts.push([X(uAt(r, z)), z]);
      return pts;
    };
    const line = (a: readonly [number, number], b: readonly [number, number], step: number, wiggle = 0, ph = 0) => {
      const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / step));
      const out: Array<readonly [number, number]> = [];
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        const w = wiggle * Math.sin(t * Math.PI) * Math.sin(t * 7 + ph);
        out.push([X(a[0] + (b[0] - a[0]) * t + w), a[1] + (b[1] - a[1]) * t + w * 0.4]);
      }
      return out;
    };
    const ph = rng.range(0, 6);
    const r1: Level = { u: 40, za: 104, zb: 350, amp: 3, ph };
    const r2: Level = { u: 94 + rng.range(-4, 4), za: 112, zb: 346, amp: 5, ph: ph + 1 };
    const r3: Level = { u: 150 + rng.range(-4, 4), za: 122, zb: 338, amp: 5, ph: ph + 2 };
    const names = side < 0 ? ["Rua da Caixa d'Água", "Rua do Mirante", "Rua da Mangueira"] : ["Rua Alto da Pedra", "Rua das Laranjeiras", "Rua do Cruzeiro"];
    paths.push({ kind: "rua", name: names[0]!, width: PATH_WIDTH.rua, pts: level(r1), heights: [] });
    paths.push({ kind: "rua", name: names[1]!, width: PATH_WIDTH.rua, pts: level(r2), heights: [] });
    paths.push({ kind: "rua", name: names[2]!, width: PATH_WIDTH.rua, pts: level(r3), heights: [] });
    // as pontas de quem liga duas ruas ficam em cima do eixo delas
    const on = (r: Level, z: number): readonly [number, number] => [uAt(r, z), z];
    // entradas: as ruas da cidade continuam morro adentro até a primeira rua
    for (const z of streetZ) paths.push({ kind: "entrada", name: "Entrada", width: PATH_WIDTH.entrada, pts: line([0, z], on(r1, z), 6), heights: [] });
    // ladeiras em zigue-zague: sobem da rua de baixo para a de cima na diagonal
    const flip = side > 0 ? 1 : -1;
    const zA = 150 + flip * 10;
    const zB = 296 - flip * 14;
    paths.push({ kind: "ladeira", name: "Ladeira", width: PATH_WIDTH.ladeira, pts: line(on(r1, zA), on(r2, zA + 78), 6, 3, ph), heights: [] });
    paths.push({ kind: "ladeira", name: "Ladeira", width: PATH_WIDTH.ladeira, pts: line(on(r2, zB), on(r3, zB - 96), 6, 3, ph + 1), heights: [] });
    // becos/escadarias retos encosta acima, entre uma rua e outra
    for (let z = 120 + rng.range(0, 14); z < 340; z += rng.range(26, 40)) {
      paths.push({ kind: "beco", name: "Beco", width: PATH_WIDTH.beco, pts: line(on(r1, z), on(r2, z + rng.range(-8, 8)), 4, 1.5, z), heights: [] });
    }
    for (let z = 132 + rng.range(0, 14); z < 334; z += rng.range(30, 44)) {
      paths.push({ kind: "beco", name: "Beco", width: PATH_WIDTH.beco, pts: line(on(r2, z), on(r3, z + rng.range(-8, 8)), 4, 1.5, z), heights: [] });
    }
    // alguns becos acima da última rua, até o mato
    for (let z = 140 + rng.range(0, 20); z < 330; z += rng.range(44, 64)) {
      paths.push({ kind: "beco", name: "Beco", width: PATH_WIDTH.beco, pts: line(on(r3, z), [uAt(r3, z) + rng.range(26, 40), z + rng.range(-6, 6)], 4, 1, z), heights: [] });
    }

    // alturas: o terreno ao longo do eixo, suavizado e com a rampa limitada;
    // ruas primeiro, depois quem se liga nelas (pontas presas nas alturas delas)
    const u = (x: number) => side * x - L;
    const grid = new SegmentGrid();
    const done: FavelaPath[] = [];
    const heightOn = (x: number, z: number): number | null => {
      let best: { d: number; h: number } | null = null;
      for (const p of done) {
        for (let i = 0; i + 1 < p.pts.length; i++) {
          const [ax, az] = p.pts[i]!;
          const [bx, bz] = p.pts[i + 1]!;
          const dx = bx - ax;
          const dz = bz - az;
          const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
          const d = Math.hypot(x - (ax + dx * t), z - (az + dz * t));
          if (!best || d < best.d) best = { d, h: p.heights[i]! + (p.heights[i + 1]! - p.heights[i]!) * t };
        }
      }
      return best && best.d < 2 ? best.h : null;
    };
    const order: FavelaPathKind[] = ["rua", "entrada", "ladeira", "beco"];
    for (const kind of order) {
      for (const p of paths.filter((q) => q.kind === kind)) {
        const raw = p.pts.map(([x, z]) => s(u(x), z));
        // média móvel ao longo do caminho
        const win = kind === "beco" ? 1 : 3;
        let h = raw.map((_, i) => {
          let sum = 0;
          let n = 0;
          for (let k = Math.max(0, i - win); k <= Math.min(raw.length - 1, i + win); k++) {
            sum += raw[k]!;
            n++;
          }
          return sum / n;
        });
        // pontas presas: na cidade (altura 0) ou na rua em que o caminho chega
        const first = p.pts[0]!;
        const last = p.pts[p.pts.length - 1]!;
        const a = kind === "entrada" ? 0 : heightOn(first[0], first[1]);
        const b = heightOn(last[0], last[1]);
        if (a !== null || b !== null) {
          const da = a === null ? 0 : a - h[0]!;
          const db = b === null ? (a === null ? 0 : da) : b - h[h.length - 1]!;
          h = h.map((v, i) => v + da + (db - da) * (i / Math.max(1, h.length - 1)));
        }
        // rampa máxima: limita para frente e para trás
        const g = MAX_GRADE[kind];
        for (let pass = 0; pass < 2; pass++) {
          for (let i = 1; i < h.length; i++) {
            const len = Math.hypot(p.pts[i]![0] - p.pts[i - 1]![0], p.pts[i]![1] - p.pts[i - 1]![1]);
            h[i] = Math.max(h[i - 1]! - g * len, Math.min(h[i - 1]! + g * len, h[i]!));
          }
          for (let i = h.length - 2; i >= 0; i--) {
            const len = Math.hypot(p.pts[i + 1]![0] - p.pts[i]![0], p.pts[i + 1]![1] - p.pts[i]![1]);
            h[i] = Math.max(h[i + 1]! - g * len, Math.min(h[i + 1]! + g * len, h[i]!));
          }
          // as pontas presas voltam ao lugar (a rampa cede no meio)
          if (kind === "entrada") h[0] = 0;
        }
        p.heights = h;
        done.push(p);
      }
    }
    paths.forEach((p, i) => grid.add(p, i));
    grids.push(grid);
    sides.push({ side, name: FAVELA_NAMES[si]!, paths, houses: [] });
  });

  const rects = sides.map((s) => (s.side < 0 ? { x0: -L - FAVELA.u1, x1: -L, z0: FAVELA.z0, z1: FAVELA.z1 } : { x0: L, x1: L + FAVELA.u1, z0: FAVELA.z0, z1: FAVELA.z1 }));
  const inside = (x: number, z: number) => Math.abs(x) >= L && Math.abs(x) <= L + FAVELA.u1 && z >= FAVELA.z0 && z <= FAVELA.z1;

  /** Encosta com as ruas recortadas (sem a mistura com o morro). */
  const carved = (si: number, x: number, z: number): number => {
    const uu = Math.abs(x) - L;
    const natural = slopes[si]!(uu, z);
    const n = grids[si]!.nearest(x, z);
    if (!n) return natural;
    // plano na largura do caminho (meio metro a mais) e talude até 6 m além;
    // sob o caminho o chão afunda um pouco (o piso é outra malha, por cima)
    const t = smoothstep(0.5, 6, n.edge);
    return n.h + (natural - n.h) * t - FAVELA.sink * (1 - smoothstep(-0.2, 1.6, n.edge));
  };

  const height = (x: number, z: number): number => {
    const h = hill(x, z);
    if (!inside(x, z)) return h;
    const si = x < 0 ? 0 : 1;
    const uu = Math.abs(x) - L;
    // mistura com o morro só nas bordas de fora (do lado da cidade não: ali é a rua)
    const edge = Math.min(FAVELA.u1 - uu, z - FAVELA.z0, FAVELA.z1 - z);
    const w = smoothstep(0, FAVELA.blend, edge);
    if (w <= 0) return h;
    const c = carved(si, x, z);
    return h + (c - h) * w;
  };

  const pathAt = (x: number, z: number, margin = 0): { side: number; path: number; h: number; edge: number } | null => {
    if (!inside(x, z)) return null;
    const si = x < 0 ? 0 : 1;
    const n = grids[si]!.nearest(x, z);
    return n && n.edge <= margin ? { side: si, path: n.path, h: n.h, edge: n.edge } : null;
  };
  const surface = (x: number, z: number): number => {
    const h = height(x, z);
    const p = pathAt(x, z);
    return p ? Math.max(h, p.h) : h;
  };
  const houseBuckets = new Map<string, FavelaHouse[]>();
  const HB = 16;

  // casas: sorteio em grade com folga, sem ocupar ruas e sem se sobrepor
  sides.forEach((s, si) => {
    const rng = createRng(orla.seed + 900 + si * 31);
    const grid = grids[si]!;
    const placed: Array<{ x: number; z: number; r: number }> = [];
    const bucket = new Map<string, number[]>();
    const B = 12;
    const near = (x: number, z: number) => {
      const out: number[] = [];
      const cx = Math.floor(x / B);
      const cz = Math.floor(z / B);
      for (let i = cx - 1; i <= cx + 1; i++) for (let k = cz - 1; k <= cz + 1; k++) out.push(...(bucket.get(`${i},${k}`) ?? []));
      return out;
    };
    for (let gz = FAVELA.playZ0 + 2; gz < FAVELA.playZ1 - 2; gz += 4.6) {
      for (let gu = 3; gu < FAVELA.playU - 6; gu += 4.6) {
        const uu = gu + rng.range(-1.6, 1.6);
        const z = gz + rng.range(-1.6, 1.6);
        const x = s.side * (L + uu);
        // mais denso perto das ruas, rareando lá em cima (vira mato)
        const n = grid.nearest(x, z);
        const fromPath = n ? n.edge : 99;
        if (uu > 175 && rng.chance(smoothstep(175, 212, uu) * 0.85)) continue;
        if (fromPath > 30 && rng.chance(0.45)) continue;
        const w = rng.range(4, 7.2);
        const d = rng.range(4.4, 7.4);
        const r = Math.hypot(w, d) / 2;
        // não invade caminho (a casa fica com a frente na borda dele)
        if (n && n.edge < r * 0.82 + 0.6) continue;
        if (uu - r < 2 || uu + r > FAVELA.playU - 1 || z - r < FAVELA.playZ0 || z + r > FAVELA.playZ1) continue;
        let clash = false;
        for (const id of near(x, z)) {
          const o = placed[id]!;
          if (Math.hypot(o.x - x, o.z - z) < (o.r + r) * 0.78) {
            clash = true;
            break;
          }
        }
        if (clash) continue;
        // frente virada para o caminho mais perto; longe dele, morro abaixo
        let yaw: number;
        if (n && n.edge < 14) {
          // aponta do centro da casa para o ponto mais perto do caminho
          const toward = nearestPoint(grid, x, z);
          yaw = Math.atan2(toward[0] - x, toward[1] - z);
        } else {
          yaw = s.side > 0 ? -Math.PI / 2 : Math.PI / 2; // de frente para a cidade
        }
        yaw += rng.range(-0.1, 0.1);
        // chão sob os quatro cantos: a caixa começa abaixo do mais baixo
        const c = Math.cos(yaw);
        const sn = Math.sin(yaw);
        let lo = Infinity;
        let hi = -Infinity;
        for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
          const px = x + (a * w * 0.5) * c + (b * d * 0.5) * sn;
          const pz = z - (a * w * 0.5) * sn + (b * d * 0.5) * c;
          const gh = height(px, pz);
          lo = Math.min(lo, gh);
          hi = Math.max(hi, gh);
        }
        // porta: na altura do caminho em frente (com uma calçadinha até ele)
        // ou do terreno, se não há caminho perto
        const fx = x + sn * (d / 2 + 0.6);
        const fz = z + c * (d / 2 + 0.6);
        const nf = grid.nearest(fx, fz);
        const onPath = nf !== null && nf.edge < 1.8;
        const door = onPath ? nf.h : height(fx, fz);
        const step = onPath ? Math.min(2.6, Math.max(0.8, nf.edge + 1.1)) : 0;
        const floors = rng.pick([1, 2, 2, 2, 3, 3, 3, 4]);
        const top = Math.max(hi, door) + floors * FAVELA.floor + 0.2;
        const brick = rng.chance(0.42);
        const extra = rng.chance(0.24) ? { w: w * rng.range(0.5, 0.8), d: d * rng.range(0.5, 0.8), dx: rng.range(-0.2, 0.2) * w, dz: rng.range(-0.2, 0.2) * d } : null;
        const house: FavelaHouse = { x, z, w, d, yaw, base: Math.min(lo, door) - 0.6, top, door, brick, color: rng.int(0, FAVELA_COLORS - 1), extra, tank: rng.chance(0.55), step };
        s.houses.push(house);
        const hk = `${Math.floor(x / HB)},${Math.floor(z / HB)}`;
        houseBuckets.set(hk, [...(houseBuckets.get(hk) ?? []), house]);
        const id = placed.length;
        placed.push({ x, z, r });
        const k = `${Math.floor(x / B)},${Math.floor(z / B)}`;
        bucket.set(k, [...(bucket.get(k) ?? []), id]);
      }
    }
  });

  const occupied = (x: number, z: number, margin: number): boolean => {
    if (pathAt(x, z, margin)) return true;
    const cx = Math.floor(x / HB);
    const cz = Math.floor(z / HB);
    for (let i = cx - 1; i <= cx + 1; i++) {
      for (let k = cz - 1; k <= cz + 1; k++) {
        for (const h of houseBuckets.get(`${i},${k}`) ?? []) {
          if (Math.hypot(h.x - x, h.z - z) < Math.hypot(h.w, h.d) / 2 + margin) return true;
        }
      }
    }
    return false;
  };

  return { sides, height, surface, pathAt, occupied, inside, rects };
}

/** Ponto mais perto do eixo de algum caminho. */
function nearestPoint(grid: SegmentGrid, x: number, z: number): [number, number] {
  let best: [number, number] = [x, z];
  let bd = Infinity;
  for (const s of grid.segs) {
    const dx = s.bx - s.ax;
    const dz = s.bz - s.az;
    const t = Math.max(0, Math.min(1, ((x - s.ax) * dx + (z - s.az) * dz) / (dx * dx + dz * dz || 1)));
    const px = s.ax + dx * t;
    const pz = s.az + dz * t;
    const d = Math.hypot(x - px, z - pz) - s.hw;
    if (d < bd) {
      bd = d;
      best = [px, pz];
    }
  }
  return best;
}
