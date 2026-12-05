import { createRng, smoothstep } from "../../core/math";
import { ORLA_HALF_LENGTH, type OrlaLayout } from "../orla/layout";

/**
 * Comunidades nos morros: o morro começa onde as ruas acabam e sobe com casas
 * coladas umas nas outras, ruas que acompanham a encosta, ladeiras em
 * diagonal ligando uma rua à outra e becos (escadarias) subindo reto entre as
 * casas. Tudo aqui é dado puro e determinístico; a montagem das malhas fica
 * em buildFavela.
 *
 * Coordenadas locais: `u` = distância do pé do morro, morro acima (0 na borda
 * de baixo) e `z` igual ao do mundo. As duas primeiras comunidades encostam
 * nas laterais da cidade (pé em x = ±300); as da v0.22.0 ficam nos morros
 * entre elas e os bairros, com o pé numa estrada de acesso própria.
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
export const MAX_GRADE: Record<FavelaPathKind, number> = { entrada: 0.1, rua: 0.12, ladeira: 0.14, beco: 0.42 };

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
  /** Soleira de concreto da porta até o caminho (comprimento em m; 0 = sem). */
  step: number;
  /**
   * Balanço: do primeiro andar para cima a casa avança `over` metros por cima
   * do caminho (o térreo fica no alinhamento). 0 = sem balanço.
   */
  over: number;
  /** Casa pintada só na frente: laterais e fundo no tijolo cru. */
  rawSides: boolean;
  /** Cobertura: laje aberta, laje com mureta ou telhado de fibrocimento. */
  roof: FavelaRoof;
  /** Primeira fila, com a porta no caminho (false = casa do miolo do quarteirão). */
  front: boolean;
}

export type FavelaRoof = "laje" | "mureta" | "telha";

export interface FavelaSide {
  /** −1 = oeste, 1 = leste (lado do mundo). */
  side: -1 | 1;
  name: string;
  /** Onde fica e para que lado sobe (ver COMMUNITIES). */
  spec: CommunitySpec;
  paths: FavelaPath[];
  houses: FavelaHouse[];
}

/** Uma comunidade: onde fica, para que lado o morro sobe e por onde se entra. */
export interface CommunitySpec {
  name: string;
  /** Nome curto (malhas, testes). */
  tag: string;
  /** Lado do mundo: −1 oeste, 1 leste. */
  side: -1 | 1;
  /** x do pé do morro (u = 0) e para que lado de x o morro sobe. */
  foot: number;
  dir: -1 | 1;
  /** Fundo (m, morro acima) e faixa em z. */
  u1: number;
  z0: number;
  z1: number;
  /** Quanto a encosta sobe do pé ao alto (m). */
  rise: number;
  /** As três ruas de nível, de baixo para cima. */
  streets: readonly [string, string, string];
  /**
   * Entradas: `null` = as ruas da cidade continuam morro adentro (pé na
   * cidade, altura 0); senão os z das entradas, que saem da estrada de
   * acesso que passa no pé do morro (altura dela).
   */
  entries: readonly number[] | null;
  /** Rampa máxima própria de algum tipo de caminho (senão a de sempre). */
  grade?: Partial<Record<FavelaPathKind, number>>;
}

/**
 * As comunidades. As duas primeiras são as de sempre (v0.8.0), sem mudança
 * nenhuma. A v0.22.0 acrescenta duas nos morros do lado de fora: o Morro do
 * Guindaste, entre o Cais Velho e o Morro do Sabiá, e o Morro do Sino, entre
 * a Pedra Alta e o Centro Antigo. Elas são um pouco menores (200 × 220 m)
 * para pesar menos no celular.
 */
export const COMMUNITIES: readonly CommunitySpec[] = [
  { name: "Morro do Sabiá", tag: "oeste", side: -1, foot: -ORLA_HALF_LENGTH, dir: -1, u1: 220, z0: 96, z1: 356, rise: 27, streets: ["Rua da Caixa d'Água", "Rua do Mirante", "Rua da Mangueira"], entries: null },
  { name: "Comunidade da Pedra Alta", tag: "leste", side: 1, foot: ORLA_HALF_LENGTH, dir: 1, u1: 220, z0: 96, z1: 356, rise: 27, streets: ["Rua Alto da Pedra", "Rua das Laranjeiras", "Rua do Cruzeiro"], entries: null },
  // o pé delas sobe junto com a estrada: as ladeiras podem ser um pouco mais íngremes (16%)
  { name: "Morro do Guindaste", tag: "guindaste", side: -1, foot: -790, dir: 1, u1: 200, z0: 106, z1: 326, rise: 26, streets: ["Rua da Âncora", "Rua do Apito", "Rua da Corda"], entries: [146, 216, 286], grade: { ladeira: 0.16 } },
  { name: "Morro do Sino", tag: "sino", side: 1, foot: 790, dir: -1, u1: 200, z0: 106, z1: 326, rise: 26, streets: ["Rua do Badalo", "Rua da Romaria", "Rua das Velas"], entries: [146, 216, 286], grade: { ladeira: 0.16 } },
];

/** Estrada de acesso no pé das comunidades novas: o eixo fica a 6 m da borda (a beira do asfalto a 1,1 m dela). */
export const ACCESS_ROAD_OFFSET = 6;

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
  /** Tem casa ali (planta do térreo ou o balanço dos andares de cima), com folga `margin`. */
  houseAt(x: number, z: number, margin: number): boolean;
  /** Está numa comunidade (com o relevo próprio)? */
  inside(x: number, z: number): boolean;
  /** Índice da comunidade em que o ponto está (−1 fora de todas). */
  which(x: number, z: number): number;
  /** u local (distância do pé, morro acima) de x na comunidade `si`. */
  uOf(si: number, x: number): number;
  /** Retângulos (mundo) do relevo detalhado de cada comunidade. */
  rects: Array<{ x0: number; x1: number; z0: number; z1: number }>;
}

export const FAVELA_NAMES = COMMUNITIES.map((c) => c.name);
export const FAVELA_COLORS = 12;

/** Encosta da comunidade antes de recortar as ruas (u, z locais), sem a altura do pé. */
function slope(rngSeed: number, c: CommunitySpec) {
  const rng = createRng(rngSeed);
  const bumps = Array.from({ length: 18 }, () => ({ u: rng.range(40, c.u1 - 5), z: rng.range(c.z0 - 6, c.z1 + 4), h: rng.range(-2.6, 3.2), r: rng.range(18, 42) }));
  return (u: number, z: number): number => {
    let b = 0;
    for (const p of bumps) b += p.h * Math.exp(-((u - p.u) ** 2 + (z - p.z) ** 2) / (p.r * p.r));
    const ripple = 0.9 * Math.sin(u / 13 + z / 21) + 0.6 * Math.sin(z / 9.5 - u / 17);
    return c.rise * smoothstep(20, c.u1 - 15, u) + (b + ripple) * smoothstep(14, 46, u);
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
  nearest(x: number, z: number): { d: number; hw: number; h: number; edge: number; path: number; seg: number } | null {
    const list = this.cells.get(`${Math.floor(x / this.cell)},${Math.floor(z / this.cell)}`);
    if (!list) return null;
    let best: { d: number; hw: number; h: number; edge: number; path: number; seg: number } | null = null;
    for (const id of list) {
      const s = this.segs[id]!;
      const dx = s.bx - s.ax;
      const dz = s.bz - s.az;
      const L2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((x - s.ax) * dx + (z - s.az) * dz) / L2));
      const d = Math.hypot(x - (s.ax + dx * t), z - (s.az + dz * t));
      const edge = d - s.hw;
      if (!best || edge < best.edge) best = { d, hw: s.hw, h: s.ha + (s.hb - s.ha) * t, edge, path: s.path, seg: id };
    }
    return best;
  }
}

/**
 * Cria as comunidades. `hill` é o relevo em volta (o da região, com as
 * estradas); dentro das comunidades ele dá lugar à encosta com as ruas, e nas
 * bordas os dois se misturam.
 */
export function createFavelaLayout(orla: OrlaLayout, hill: (x: number, z: number) => number): FavelaLayout {
  const L = ORLA_HALF_LENGTH;
  const sides: FavelaSide[] = [];
  const grids: SegmentGrid[] = [];
  const slopes: Array<(u: number, z: number) => number> = [];
  const Us: Array<(x: number) => number> = [];
  // ruas paralelas da cidade que viram entrada da comunidade (centro de cada uma)
  const streetZ = orla.rows.map((r) => (r.street[0] + r.street[1]) / 2).filter((z) => z > FAVELA.playZ0 + 6 && z < FAVELA.playZ1 - 6);

  COMMUNITIES.forEach((cs, si) => {
    const side = cs.side;
    const seed = orla.seed + 500 + si * 97;
    const rng = createRng(seed);
    const rawSlope = slope(seed, cs);
    // pé na cidade: x = ±(300 + u), chão 0 no pé; pé numa estrada: o chão do
    // pé é o da faixa plana da estrada (o piso dela fica 25 cm acima)
    const city = cs.entries === null;
    const X = city ? (u: number) => side * (L + u) : (u: number) => cs.foot + cs.dir * u;
    const u = city ? (x: number) => side * x - L : (x: number) => cs.dir * (x - cs.foot);
    const footZ = city ? null : footProfile((z) => hill(X(-0.5), z), cs.z0 - 60, cs.z1 + 60);
    const s = footZ ? (uu: number, z: number) => footZ(z) + rawSlope(uu, z) : rawSlope;
    const entryH = (z: number) => (footZ ? footZ(z) + 0.25 : 0);
    slopes.push(s);
    Us.push(u);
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
    const { z0, z1 } = cs;
    const r1: Level = { u: 40, za: z0 + 8, zb: z1 - 6, amp: 3, ph };
    const r2: Level = { u: 94 + rng.range(-4, 4), za: z0 + 16, zb: z1 - 10, amp: 5, ph: ph + 1 };
    const r3: Level = { u: 150 + rng.range(-4, 4), za: z0 + 26, zb: z1 - 18, amp: 5, ph: ph + 2 };
    const names = cs.streets;
    paths.push({ kind: "rua", name: names[0], width: PATH_WIDTH.rua, pts: level(r1), heights: [] });
    paths.push({ kind: "rua", name: names[1], width: PATH_WIDTH.rua, pts: level(r2), heights: [] });
    paths.push({ kind: "rua", name: names[2], width: PATH_WIDTH.rua, pts: level(r3), heights: [] });
    // as pontas de quem liga duas ruas ficam em cima do eixo delas
    const on = (r: Level, z: number): readonly [number, number] => [uAt(r, z), z];
    // entradas: as ruas da cidade (ou a estrada de acesso) continuam morro
    // adentro até a primeira rua; da estrada, a entrada começa em cima da
    // beira do asfalto (1,5 m para fora)
    for (const z of cs.entries ?? streetZ) paths.push({ kind: "entrada", name: "Entrada", width: PATH_WIDTH.entrada, pts: line([city ? 0 : -1.5, z], on(r1, z), 6), heights: [] });
    // ladeiras em zigue-zague: sobem da rua de baixo para a de cima na diagonal
    const flip = side > 0 ? 1 : -1;
    const zA = z0 + 54 + flip * 10;
    const zB = z1 - 60 - flip * 14;
    paths.push({ kind: "ladeira", name: "Ladeira", width: PATH_WIDTH.ladeira, pts: line(on(r1, zA), on(r2, zA + 78), 6, 3, ph), heights: [] });
    paths.push({ kind: "ladeira", name: "Ladeira", width: PATH_WIDTH.ladeira, pts: line(on(r2, zB), on(r3, zB - 96), 6, 3, ph + 1), heights: [] });
    // becos/escadarias retos encosta acima, entre uma rua e outra
    for (let z = z0 + 24 + rng.range(0, 14); z < z1 - 16; z += rng.range(26, 40)) {
      paths.push({ kind: "beco", name: "Beco", width: PATH_WIDTH.beco, pts: line(on(r1, z), on(r2, z + rng.range(-8, 8)), 4, 1.5, z), heights: [] });
    }
    for (let z = z0 + 36 + rng.range(0, 14); z < z1 - 22; z += rng.range(30, 44)) {
      paths.push({ kind: "beco", name: "Beco", width: PATH_WIDTH.beco, pts: line(on(r2, z), on(r3, z + rng.range(-8, 8)), 4, 1.5, z), heights: [] });
    }
    // alguns becos acima da última rua, até o mato
    for (let z = z0 + 44 + rng.range(0, 20); z < z1 - 26; z += rng.range(44, 64)) {
      paths.push({ kind: "beco", name: "Beco", width: PATH_WIDTH.beco, pts: line(on(r3, z), [uAt(r3, z) + rng.range(26, 40), z + rng.range(-6, 6)], 4, 1, z), heights: [] });
    }

    // alturas: o terreno ao longo do eixo, suavizado e com a rampa limitada;
    // ruas primeiro, depois quem se liga nelas (pontas presas nas alturas delas)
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
        // pontas presas: na cidade (altura 0) ou na estrada de acesso, ou na rua em que o caminho chega
        const first = p.pts[0]!;
        const last = p.pts[p.pts.length - 1]!;
        const a = kind === "entrada" ? entryH(first[1]) : heightOn(first[0], first[1]);
        const b = heightOn(last[0], last[1]);
        if (a !== null || b !== null) {
          const da = a === null ? 0 : a - h[0]!;
          const db = b === null ? (a === null ? 0 : da) : b - h[h.length - 1]!;
          h = h.map((v, i) => v + da + (db - da) * (i / Math.max(1, h.length - 1)));
        }
        // rampa máxima: limita para frente e para trás
        const g = cs.grade?.[kind] ?? MAX_GRADE[kind];
        const forward = () => {
          for (let i = 1; i < h.length; i++) {
            const len = Math.hypot(p.pts[i]![0] - p.pts[i - 1]![0], p.pts[i]![1] - p.pts[i - 1]![1]);
            h[i] = Math.max(h[i - 1]! - g * len, Math.min(h[i - 1]! + g * len, h[i]!));
          }
        };
        const backward = () => {
          for (let i = h.length - 2; i >= 0; i--) {
            const len = Math.hypot(p.pts[i + 1]![0] - p.pts[i]![0], p.pts[i + 1]![1] - p.pts[i]![1]);
            h[i] = Math.max(h[i + 1]! - g * len, Math.min(h[i + 1]! + g * len, h[i]!));
          }
        };
        if (city) {
          for (let pass = 0; pass < 2; pass++) {
            forward();
            backward();
            // as pontas presas voltam ao lugar (a rampa cede no meio)
            if (kind === "entrada") h[0] = a!;
          }
        } else {
          // comunidades novas: o pé sobe junto com a estrada e as ladeiras
          // chegam perto da rampa máxima; as duas pontas ficam presas e a
          // rampa se ajusta entre elas (de trás para a frente e depois de
          // frente para trás: cabe sempre que a subida toda couber na rampa)
          for (let pass = 0; pass < 2; pass++) {
            if (a !== null) h[0] = a;
            if (b !== null) h[h.length - 1] = b;
            backward();
            if (a !== null) h[0] = a;
            forward();
          }
        }
        p.heights = h;
        done.push(p);
      }
    }
    paths.forEach((p, i) => grid.add(p, i));
    grids.push(grid);
    sides.push({ side, name: cs.name, spec: cs, paths, houses: [] });
  });

  const rects = COMMUNITIES.map((c) => {
    const a = c.foot;
    const b = c.foot + c.dir * c.u1;
    return { x0: Math.min(a, b), x1: Math.max(a, b), z0: c.z0, z1: c.z1 };
  });
  /** Comunidade em que o ponto está (−1 em nenhuma). */
  const which = (x: number, z: number): number => {
    for (let i = 0; i < rects.length; i++) {
      const r = rects[i]!;
      if (x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1) return i;
    }
    return -1;
  };
  const inside = (x: number, z: number) => which(x, z) >= 0;
  const uOf = (si: number, x: number) => Us[si]!(x);

  /** Encosta com as ruas recortadas (sem a mistura com o morro). */
  const carved = (si: number, x: number, z: number): number => {
    const uu = Us[si]!(x);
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
    const si = which(x, z);
    if (si < 0) return h;
    const c = COMMUNITIES[si]!;
    const uu = Us[si]!(x);
    // mistura com o morro só nas bordas de fora (do lado do pé não: ali é a rua)
    const edge = Math.min(c.u1 - uu, z - c.z0, c.z1 - z);
    const w = smoothstep(0, FAVELA.blend, edge);
    if (w <= 0) return h;
    const k = carved(si, x, z);
    return h + (k - h) * w;
  };

  const pathAt = (x: number, z: number, margin = 0): { side: number; path: number; h: number; edge: number } | null => {
    const si = which(x, z);
    if (si < 0) return null;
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

  // Casas: como numa favela de verdade, coladas umas nas outras e sem recuo.
  // 1) Lotes de frente ao longo de cada caminho (ruas primeiro, becos por
  //    último), com a fachada na borda do caminho.
  // 2) Atrás de cada lote, mais casas enfileiradas morro acima/abaixo (o miolo
  //    do quarteirão), acessadas por passagens estreitas.
  // 3) O que sobrar de buraco recebe casas menores.
  sides.forEach((s, si) => {
    const rng = createRng(orla.seed + 900 + si * 31);
    const grid = grids[si]!;
    const boxes: Rect[] = [];
    const bucket = new Map<string, number[]>();
    const B = 14;
    /** Alguma casa já colocada perto passa no teste? (sem criar listas) */
    const anyNear = (x: number, z: number, test: (r: Rect) => boolean): boolean => {
      const cx = Math.floor(x / B);
      const cz = Math.floor(z / B);
      for (let i = cx - 1; i <= cx + 1; i++) {
        for (let k = cz - 1; k <= cz + 1; k++) {
          const list = bucket.get(`${i},${k}`);
          if (list) for (const id of list) if (test(boxes[id]!)) return true;
        }
      }
      return false;
    };
    const uLocal = Us[si]!;
    const spec = s.spec;
    const playU = spec.u1 - 8;
    const playZ0 = spec.z0 + 4;
    const playZ1 = spec.z1 - 4;
    /** O retângulo cabe: dentro da área, fora dos caminhos e sem invadir outra casa (encostar pode). */
    const fits = (r: Rect): boolean => {
      const cs = corners(r);
      for (const [x, z] of cs) {
        const uu = uLocal(x);
        if (uu < 2 || uu > playU - 1 || z < playZ0 + 0.5 || z > playZ1 - 0.5) return false;
      }
      if (anyNear(r.x, r.z, (o) => overlap(o, r, 0.04))) return false;
      // perímetro amostrado a cada ~1,6 m (o caminho mais estreito tem 2,6 m) e o centro
      for (let e = 0; e < 4; e++) {
        const [ax, az] = cs[e]!;
        const [bx, bz] = cs[(e + 1) % 4]!;
        const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 1.6));
        for (let k = 0; k < n; k++) {
          const t = k / n;
          const q = grid.nearest(ax + (bx - ax) * t, az + (bz - az) * t);
          if (q && q.edge < 0.02) return false;
        }
      }
      const c = grid.nearest(r.x, r.z);
      return !(c && c.edge < 0.02);
    };
    const keep = (r: Rect, house: FavelaHouse) => {
      s.houses.push(house);
      const hk = `${Math.floor(r.x / HB)},${Math.floor(r.z / HB)}`;
      houseBuckets.set(hk, [...(houseBuckets.get(hk) ?? []), house]);
      const id = boxes.length;
      boxes.push(r);
      const k = `${Math.floor(r.x / B)},${Math.floor(r.z / B)}`;
      bucket.set(k, [...(bucket.get(k) ?? []), id]);
    };
    /** Lá no alto a comunidade rareia e vira mato. */
    const thinned = (x: number) => {
      const uu = uLocal(x);
      return uu > spec.u1 - 52 && rng.chance(smoothstep(spec.u1 - 52, spec.u1 - 10, uu) * 0.9);
    };
    const FLOORS: Record<FavelaPathKind | "miolo", number[]> = {
      rua: [2, 2, 3, 3, 3, 4, 4],
      entrada: [2, 3, 3, 3, 4, 4],
      ladeira: [1, 2, 2, 3, 3, 3, 4],
      beco: [1, 2, 2, 2, 3, 3],
      miolo: [1, 1, 2, 2, 2, 3, 3],
    };
    /** Completa a casa: andares, porta, acabamento, cobertura. */
    /** `rise`: quanto o caminho sobe ao longo da fachada acima do piso da porta. */
    const house = (r: Rect, kind: FavelaPathKind | "miolo", doorH: number | null, setback: number, rise = 0): FavelaHouse | null => {
      const w = r.hw * 2;
      const d = r.hd * 2;
      let lo = Infinity;
      let hi = -Infinity;
      for (const [x, z] of corners(r)) {
        const gh = height(x, z);
        lo = Math.min(lo, gh);
        hi = Math.max(hi, gh);
      }
      // porta: no piso do caminho (lote de frente) ou no chão em frente
      const door = doorH ?? height(r.x + r.s * (r.hd + 0.5), r.z + r.c * (r.hd + 0.5));
      // andares contados da porta; se o morro sobe atrás, a casa ganha andares
      // até a laje passar do chão mais alto (a casa "entra" no barranco)
      const floors = rng.pick(FLOORS[kind]);
      const buried = Math.max(0, Math.ceil((hi - door - 0.4) / FAVELA.floor));
      // barranco alto demais atrás (viraria um prédio): o lote não serve
      if (buried > 2 || door - lo > 3 * FAVELA.floor) return null;
      const top = door + (floors + buried) * FAVELA.floor + 0.15;
      const brick = rng.chance(0.5);
      const roofR = rng.next();
      const roof: FavelaRoof = roofR < 0.4 ? "laje" : roofR < 0.7 ? "mureta" : "telha";
      const front = kind !== "miolo";
      // balanço só onde o caminho é quase plano na frente: a laje passa a
      // mais de 2,4 m do chão em toda a fachada (ninguém bate a cabeça)
      const overOk = front && kind !== "entrada" && floors + buried >= 2 && rise < 0.35;
      const over = overOk && rng.chance(kind === "beco" ? 0.3 : 0.5) ? (kind === "beco" ? rng.range(0.35, 0.55) : rng.range(0.6, 1.1)) : 0;
      const extra = roof !== "telha" && rng.chance(0.22) ? { w: w * rng.range(0.5, 0.8), d: d * rng.range(0.5, 0.8), dx: rng.range(-0.2, 0.2) * w, dz: rng.range(-0.25, 0.05) * d } : null;
      return {
        x: r.x,
        z: r.z,
        w,
        d,
        yaw: r.yaw,
        base: Math.min(lo, door) - 0.6,
        top,
        door,
        brick,
        color: rng.int(0, FAVELA_COLORS - 1),
        extra,
        tank: roof === "telha" ? rng.chance(0.25) : rng.chance(0.65),
        step: front ? setback + 0.3 : 0,
        over,
        rawSides: !brick && rng.chance(0.6),
        roof,
        front,
      };
    };

    // 1) lotes de frente
    const fronts: Array<{ r: Rect; kind: FavelaPathKind }> = [];
    const LOT: Record<FavelaPathKind, { w: [number, number]; d: [number, number] }> = {
      rua: { w: [4.2, 7.6], d: [7, 11] },
      entrada: { w: [4.2, 7.6], d: [7, 10.5] },
      ladeira: { w: [4, 7], d: [6.5, 10] },
      beco: { w: [3.6, 6], d: [5, 8.5] },
    };
    for (const kind of ["rua", "entrada", "ladeira", "beco"] as const) {
      for (const p of s.paths) {
        if (p.kind !== kind) continue;
        const hw = p.width / 2;
        const walk = polyline(p);
        for (const sideSign of [-1, 1]) {
          let t = rng.range(0, 2.5);
          while (t < walk.length) {
            const lot = LOT[kind];
            let w = rng.range(lot.w[0], lot.w[1]);
            const tc = t + w / 2;
            if (tc > walk.length - 1) break;
            const at = walk.at(tc);
            // normal do lado escolhido; a frente da casa olha para o caminho
            const nx = at.tz * sideSign;
            const nz = -at.tx * sideSign;
            const yaw = Math.atan2(-nx, -nz);
            const setback = rng.range(0.04, 0.18);
            let placed: Rect | null = null;
            if (!thinned(at.x + nx * (hw + 5))) {
              // piso do caminho na frente da porta
              const h = p.heights;
              const pathH = (tt: number) => {
                const t1 = Math.max(0, Math.min(walk.length, tt));
                const i0 = walk.index(t1);
                return h[i0]! + (h[Math.min(h.length - 1, i0 + 1)]! - h[i0]!) * walk.frac(t1);
              };
              const doorH = pathH(tc);
              for (const [fw, fd] of [[1, 1], [1, 0.68], [0.78, 0.62]] as const) {
                const d = rng.range(lot.d[0], lot.d[1]) * fd;
                const ww = w * fw;
                const off = hw + setback + d / 2;
                const r = rect(at.x + nx * off, at.z + nz * off, ww, d, yaw);
                if (!fits(r)) continue;
                const hs = house(r, kind, doorH, setback, Math.max(pathH(tc - ww / 2), pathH(tc + ww / 2)) - doorH);
                if (!hs) continue;
                placed = r;
                w = ww;
                keep(r, hs);
                break;
              }
            }
            if (placed) {
              fronts.push({ r: placed, kind });
              // casas coladas; de vez em quando uma passagem para o miolo
              t += w + (rng.chance(0.2) ? rng.range(1.1, 1.7) : rng.range(0, 0.1));
            } else t += 1.3;
          }
        }
      }
    }

    // 2) miolo: casas enfileiradas atrás de cada lote de frente
    for (const f of fronts) {
      let prev = f.r;
      for (let row = 0; row < 6; row++) {
        const gap = rng.chance(0.25) ? rng.range(0.9, 1.4) : rng.range(0, 0.08);
        const d = rng.range(4.6, 8.4);
        const w = Math.min(8.5, Math.max(3.6, prev.hw * 2 * rng.range(0.75, 1.2)));
        // atrás = contra a frente (−frente), com um deslize de lado
        const back = prev.hd + gap + d / 2;
        const side = rng.range(-0.7, 0.7);
        const r = rect(prev.x - prev.s * back + prev.c * side, prev.z - prev.c * back - prev.s * side, w, d, prev.yaw + rng.range(-0.03, 0.03));
        if (thinned(r.x) || !fits(r)) break;
        const hs = house(r, "miolo", null, 0);
        if (!hs) break;
        keep(r, hs);
        prev = r;
      }
    }

    // 3) buracos que sobraram: casas menores, alinhadas com o caminho mais perto
    const Xw = spec.entries === null ? (uu: number) => s.side * (L + uu) : (uu: number) => spec.foot + spec.dir * uu;
    for (let gz = playZ0 + 2; gz < playZ1 - 2; gz += 2.8) {
      for (let gu = 4; gu < playU - 3; gu += 2.8) {
        const uu = gu + rng.range(-1, 1);
        const z = gz + rng.range(-1, 1);
        const x = Xw(uu);
        if (thinned(x) || rng.chance(0.08)) continue; // quintal, mato
        // já tem casa aqui (o mais comum: o miolo já foi preenchido)
        if (anyNear(x, z, (o) => Math.abs((x - o.x) * o.c - (z - o.z) * o.s) < o.hw + 1.2 && Math.abs((x - o.x) * o.s + (z - o.z) * o.c) < o.hd + 1.2)) continue;
        const n = grid.nearest(x, z);
        if (n && n.edge < 1) continue;
        let yaw: number;
        if (n) {
          const sg = grid.segs[n.seg]!;
          const tx = sg.bx - sg.ax;
          const tz = sg.bz - sg.az;
          const tl = Math.hypot(tx, tz) || 1;
          // normal do trecho, virada para o caminho
          let nx = tz / tl;
          let nz = -tx / tl;
          const t = Math.max(0, Math.min(1, ((x - sg.ax) * tx + (z - sg.az) * tz) / (tl * tl)));
          if ((sg.ax + tx * t - x) * nx + (sg.az + tz * t - z) * nz < 0) {
            nx = -nx;
            nz = -nz;
          }
          yaw = Math.atan2(nx, nz);
        } else yaw = (spec.entries === null ? s.side : spec.dir) > 0 ? -Math.PI / 2 : Math.PI / 2; // de frente para o pé, morro abaixo
        for (const [w, d] of [[rng.range(5.5, 7.5), rng.range(6, 8)], [rng.range(4.2, 5.5), rng.range(4.6, 6)], [3.6, 4.2]] as const) {
          const r = rect(x, z, w, d, yaw + rng.range(-0.04, 0.04));
          if (!fits(r)) continue;
          const hs = house(r, "miolo", null, 0);
          if (hs) {
            keep(r, hs);
            break;
          }
        }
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

  const houseAt = (x: number, z: number, margin: number): boolean => {
    const cx = Math.floor(x / HB);
    const cz = Math.floor(z / HB);
    for (let i = cx - 1; i <= cx + 1; i++) {
      for (let k = cz - 1; k <= cz + 1; k++) {
        for (const h of houseBuckets.get(`${i},${k}`) ?? []) {
          const c = Math.cos(h.yaw);
          const s = Math.sin(h.yaw);
          const dx = x - h.x;
          const dz = z - h.z;
          const lx = dx * c - dz * s;
          const lz = dx * s + dz * c;
          if (Math.abs(lx) <= h.w / 2 + margin && lz >= -h.d / 2 - margin && lz <= h.d / 2 + h.over + margin) return true;
        }
      }
    }
    return false;
  };

  return { sides, height, surface, pathAt, occupied, houseAt, inside, which, uOf, rects };
}

/**
 * Chão no pé de uma comunidade nova, ao longo de z (lido uma vez a cada 1 m
 * e interpolado: o relevo da região é caro para ler a cada vértice).
 */
function footProfile(at: (z: number) => number, z0: number, z1: number): (z: number) => number {
  const n = Math.ceil(z1 - z0);
  const ys = Float64Array.from({ length: n + 1 }, (_, i) => at(z0 + i));
  return (z: number) => {
    const f = Math.max(0, Math.min(n - 1e-9, z - z0));
    const i = Math.floor(f);
    return ys[i]! + (ys[Math.min(n, i + 1)]! - ys[i]!) * (f - i);
  };
}

/** Retângulo girado de uma casa: centro, meias medidas e a frente em (s, c). */
interface Rect {
  x: number;
  z: number;
  hw: number;
  hd: number;
  yaw: number;
  c: number;
  s: number;
}

function rect(x: number, z: number, w: number, d: number, yaw: number): Rect {
  return { x, z, hw: w / 2, hd: d / 2, yaw, c: Math.cos(yaw), s: Math.sin(yaw) };
}

/** Cantos em volta: o x local vai para (c, −s) e o z local (frente) para (s, c). */
function corners(r: Rect): Array<[number, number]> {
  return ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([a, b]) => [r.x + a * r.hw * r.c + b * r.hd * r.s, r.z - a * r.hw * r.s + b * r.hd * r.c]);
}

/** Os dois retângulos se invadem mais que `tol` metros? (eixos separadores) */
function overlap(a: Rect, b: Rect, tol: number): boolean {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  if (dx * dx + dz * dz > (a.hw + a.hd + b.hw + b.hd) ** 2) return false;
  for (const [ax, az] of [[a.c, -a.s], [a.s, a.c], [b.c, -b.s], [b.s, b.c]] as const) {
    const ra = a.hw * Math.abs(a.c * ax - a.s * az) + a.hd * Math.abs(a.s * ax + a.c * az);
    const rb = b.hw * Math.abs(b.c * ax - b.s * az) + b.hd * Math.abs(b.s * ax + b.c * az);
    if (Math.abs(dx * ax + dz * az) >= ra + rb - tol) return false;
  }
  return true;
}

/** Percorre a polilinha de um caminho pelo comprimento: ponto, direção e trecho. */
function polyline(p: FavelaPath) {
  const cum = [0];
  for (let i = 1; i < p.pts.length; i++) cum.push(cum[i - 1]! + Math.hypot(p.pts[i]![0] - p.pts[i - 1]![0], p.pts[i]![1] - p.pts[i - 1]![1]));
  const length = cum[cum.length - 1]!;
  const index = (t: number): number => {
    let i = 0;
    while (i + 2 < cum.length && cum[i + 1]! < t) i++;
    return i;
  };
  const frac = (t: number): number => {
    const i = index(t);
    return Math.max(0, Math.min(1, (t - cum[i]!) / (cum[i + 1]! - cum[i]! || 1)));
  };
  const point = (t: number): [number, number] => {
    const i = index(t);
    const f = frac(t);
    const [ax, az] = p.pts[i]!;
    const [bx, bz] = p.pts[i + 1]!;
    return [ax + (bx - ax) * f, az + (bz - az) * f];
  };
  const at = (t: number) => {
    const [x, z] = point(t);
    // direção média num trecho de 3 m (suave nas curvas)
    const [ax, az] = point(Math.max(0, t - 1.5));
    const [bx, bz] = point(Math.min(length, t + 1.5));
    const l = Math.hypot(bx - ax, bz - az) || 1;
    return { x, z, tx: (bx - ax) / l, tz: (bz - az) / l };
  };
  return { length, at, index, frac };
}
