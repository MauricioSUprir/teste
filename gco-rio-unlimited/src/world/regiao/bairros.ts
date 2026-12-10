import { createRng } from "../../core/math";
import type { PostoSpec } from "../orla/variedade";
import { DISTRICTS, type DistrictSpec, LARGOS, districtY } from "./plano";
import { type RegionNetwork, roadFramer } from "./rede";
import { spans } from "./rotas";

/**
 * Lotes dos bairros novos (função pura): prédios em fila ao longo das ruas,
 * de frente para a calçada, sem invadir nenhuma via nem outro lote.
 *
 * - Centro Antigo: sobrados coloniais colados uns nos outros, igreja de
 *   frente para a praça do largo (o miolo do largo fica livre para a praça).
 * - Jardim do Alto: casas soltas, recuadas, com jardim na frente.
 * - Cais Velho: armazéns e escritórios do porto; o lado do mar da Rua do Cais
 *   fica livre para o pátio de contêineres, os guindastes e o cais.
 * - Distrito Industrial (v0.13.0): galpões, fábricas com chaminé e depósitos
 *   de contêineres; o posto de estrada e a borracharia na entrada pela via.
 * - Vila Aurora: casas em volta do largo da capela, com a padaria.
 * - Sítios do Vale: casas de sítio com horta e cerca, ao longo da estrada.
 * - Lagoa das Garças: só o parque (montado à parte), sem lotes.
 */

export type LotKind = "sobrado" | "igreja" | "casa" | "armazem" | "escritorio" | "galpao" | "fabrica" | "deposito" | "sitio" | CivicKind | SiteKind;

/**
 * Lugares com nome, postos um a um (v0.13.0): padaria, borracharia e posto de
 * estrada; na v0.17.0, as lojas de balcão (compra pela calçada).
 */
export type SiteKind = "padaria" | "borracharia" | "posto" | "balcao";

/** O que a loja de balcão vende (v0.17.0). A lotérica faz saque e depósito. */
export type BalcaoShop = "bar" | "lanchonete" | "mercado" | "farmacia" | "loterica" | "tiro";

/** Prédios públicos (v0.11.0): montados à parte, em buildCivico.ts. */
export type CivicKind = "hospital" | "delegacia" | "presidio";

/** Onde o jogador aparece quando sai de um prédio público (alta do hospital, fiança). */
export interface CivicExit {
  x: number;
  z: number;
  /** Altura do piso ali. */
  y: number;
  /** Para onde olha: de costas para a porta, de frente para a rua. */
  yaw: number;
}

export interface Lot {
  id: number;
  /** Bairro novo, ou "cidade" para os lotes da cidade em grade (variedade.ts). */
  district: DistrictSpec["id"] | "cidade";
  kind: LotKind;
  /** Centro da planta. */
  x: number;
  z: number;
  /** Para onde a fachada olha (yaw do Babylon: frente = (sin, cos)). */
  yaw: number;
  /** Frente (largura) e fundo (m). */
  w: number;
  d: number;
  /** Piso da entrada: altura da calçada em frente. */
  y: number;
  /** Altura do chão do bairro no centro do lote (o prédio desce até abaixo dele). */
  ground: number;
  floors: number;
  /** Índice de cor (cada tipo tem a sua paleta). */
  color: number;
  seed: number;
  /** Só nos prédios públicos: nome e o ponto de saída na frente da porta. */
  civic?: { name: string; exit: CivicExit; yard: number };
  /** Só nos lugares com nome (padaria, borracharia, posto, balcão): o nome no letreiro e, no balcão, o que vende. */
  site?: { name: string; shop?: BalcaoShop };
}

interface KindRule {
  w: [number, number];
  d: [number, number];
  /** Recuo da calçada até a fachada. */
  setback: number;
  /** Espaço entre um lote e o seguinte. */
  gap: [number, number];
  floors: [number, number];
  colors: number;
}

type RowKind = Exclude<LotKind, "igreja" | CivicKind | SiteKind>;

const RULES: Record<RowKind, KindRule> = {
  sobrado: { w: [7, 11], d: [12, 16], setback: 0, gap: [0, 0], floors: [2, 3], colors: 9 },
  casa: { w: [10, 14], d: [10, 13], setback: 5, gap: [3, 7], floors: [1, 2], colors: 8 },
  armazem: { w: [26, 40], d: [20, 28], setback: 3, gap: [4, 9], floors: [1, 1], colors: 5 },
  escritorio: { w: [12, 16], d: [11, 14], setback: 2, gap: [3, 5], floors: [2, 3], colors: 5 },
  // Distrito Industrial: galpão de chapa com sheds, fábrica com chaminé, pátio de contêineres
  galpao: { w: [30, 46], d: [24, 34], setback: 5, gap: [3, 8], floors: [1, 1], colors: 6 },
  fabrica: { w: [38, 52], d: [28, 38], setback: 6, gap: [4, 9], floors: [1, 1], colors: 5 },
  deposito: { w: [40, 56], d: [30, 40], setback: 2, gap: [3, 8], floors: [1, 1], colors: 4 },
  // Sítios do Vale: casa com varanda no meio de um terreno cercado (horta atrás)
  sitio: { w: [28, 42], d: [24, 36], setback: 4, gap: [8, 18], floors: [1, 1], colors: 6 },
};

/** Recuo (m) entre a calçada e a fachada de cada tipo de lote em fila (0 nos outros). */
export function setbackOf(kind: LotKind): number {
  return kind in RULES ? RULES[kind as RowKind].setback : (SITE_PLANS.find((p) => p.kind === kind)?.setback ?? 0);
}

/**
 * Posto de estrada de um lote dos bairros novos, no formato dos postos da
 * cidade (o mesmo desenho, abastecimento e ícone no mapa). O lote é alinhado
 * com os eixos; a cobertura fica do lado leste (de onde vem quem sai da via).
 */
export function postoFromLot(l: Lot, index: number): PostoSpec {
  const facing: -1 | 1 = Math.cos(l.yaw) >= 0 ? 1 : -1;
  return {
    id: `posto-regiao-${index}`,
    name: l.site?.name ?? "Posto",
    rect: { x0: l.x - l.w / 2, x1: l.x + l.w / 2, z0: l.z - l.d / 2, z1: l.z + l.d / 2 },
    facing,
    corner: 1,
    row: "comercial",
    level: { y: l.y, base: Math.min(l.y, l.ground) - 1.5 },
  };
}

/** Tipo de prédio de cada lote comum, por bairro (null: o bairro não tem lotes em fila). */
function rowKind(district: DistrictSpec["id"], rng: { chance(p: number): boolean; next(): number }): RowKind | null {
  switch (district) {
    case "centro":
      return "sobrado";
    case "jardim":
    case "vila":
      return "casa";
    case "porto":
      return rng.chance(0.22) ? "escritorio" : "armazem";
    case "industria": {
      const r = rng.next();
      return r < 0.22 ? "fabrica" : r < 0.4 ? "deposito" : "galpao";
    }
    case "sitios":
      return "sitio";
    case "lagoa":
    case "aero":
    case "aeroporto":
      return null;
  }
}

/** Lojas de balcão dos bairros novos (v0.17.0). Nomes fictícios. */
const BALCOES: ReadonlyArray<{ name: string; shop: BalcaoShop; district: DistrictSpec["id"]; road: string; near: readonly [number, number]; floors: number; w?: number }> = [
  // Centro Antigo
  { name: "Bar do Arlindo", shop: "bar", district: "centro", road: "comercio", near: [1040, 100], floors: 2 },
  { name: "Lotérica Trevo da Sorte", shop: "loterica", district: "centro", road: "comercio", near: [1075, 140], floors: 2 },
  { name: "Drogaria Santa Luzia", shop: "farmacia", district: "centro", road: "direita", near: [895, 150], floors: 2 },
  { name: "Lanchonete Matriz", shop: "lanchonete", district: "centro", road: "matriz-o", near: [960, 205], floors: 2 },
  // Cais Velho
  { name: "Lanchonete do Estivador", shop: "lanchonete", district: "porto", road: "cais", near: [-980, 85], floors: 1, w: 10 },
  { name: "Mercadinho Maré Alta", shop: "mercado", district: "porto", road: "estiva", near: [-1045, 280], floors: 1, w: 10 },
  { name: "Caça e Pesca Arpão", shop: "tiro", district: "porto", road: "trapiche", near: [-865, 140], floors: 1, w: 10 },
  // Jardim do Alto
  { name: "Mercadinho do Alto", shop: "mercado", district: "jardim", road: "ipes", near: [60, 925], floors: 2 },
  { name: "Farmácia Bem-Estar", shop: "farmacia", district: "jardim", road: "acacias", near: [-60, 1075], floors: 2 },
  // Vila Aurora
  { name: "Bar da Praça", shop: "bar", district: "vila", road: "cruzeiro", near: [-330, 705], floors: 2 },
  { name: "Lotérica Aurora", shop: "loterica", district: "vila", road: "hortensias", near: [-420, 565], floors: 2 },
  // Distrito Industrial
  { name: "Lanchonete Turno da Noite", shop: "lanchonete", district: "industria", road: "industrial", near: [-1165, 452], floors: 1, w: 10 },
];

export interface SitePlan {
  kind: SiteKind;
  name: string;
  district: DistrictSpec["id"];
  road: string;
  near: readonly [number, number];
  w: number;
  d: number;
  setback: number;
  floors: number;
  /** Só nas lojas de balcão: o que vende. */
  shop?: BalcaoShop;
}

/**
 * Lugares com nome nos bairros novos (v0.13.0). Nomes fictícios. O posto de
 * estrada fica numa rua reta de leste a oeste: o posto da cidade é montado
 * alinhado com os eixos, e o lote dele também fica.
 */
export const SITE_PLANS: readonly SitePlan[] = [
  { kind: "posto", name: "Posto Gaivota", district: "industria", road: "industrial", near: [-1092, 446], w: 34, d: 30, setback: 0, floors: 1 },
  { kind: "borracharia", name: "Borracharia do Zeca", district: "industria", road: "industrial", near: [-1130, 452], w: 11, d: 13, setback: 3, floors: 1 },
  { kind: "padaria", name: "Padaria Aurora", district: "vila", road: "aurora", near: [-292, 650], w: 13, d: 12, setback: 0, floors: 2 },
  // lojas de balcão (v0.17.0): compra pela calçada, com atendente atrás do balcão
  ...BALCOES.map((b) => ({ kind: "balcao" as const, name: b.name, district: b.district, road: b.road, near: b.near, w: b.w ?? 9, d: 10, setback: 0, floors: b.floors, shop: b.shop })),
];

/** Folga mínima até a beira da calçada de qualquer via (m). */
const ROAD_CLEAR = 0.3;
/** Distância livre dos encontros, além do recuo do asfalto (esquinas). */
const CORNER = 2;

export interface CivicPlan {
  kind: CivicKind;
  name: string;
  /** Via da frente. */
  road: string;
  /** Centro aproximado do prédio: escolhe o trecho da via e o lado dela. */
  near: readonly [number, number];
  /** Frente (largura) e fundo do prédio (m). */
  w: number;
  d: number;
  /** Pátio entre a calçada e a fachada (entrada, ambulância, viaturas). */
  setback: number;
  floors: number;
}

/**
 * Hospitais, delegacias e o presídio dos bairros novos (v0.11.0). Nomes
 * fictícios. A cidade da orla ganha o seu hospital e a sua delegacia em
 * variedade.ts.
 */
export const CIVIC_PLANS: readonly CivicPlan[] = [
  // Cais Velho: o presídio antigo do porto, uma delegacia e um hospital
  { kind: "presidio", name: "Presídio do Cais Velho", road: "armazens", near: [-1150, 250], w: 92, d: 78, setback: 7, floors: 3 },
  { kind: "delegacia", name: "Delegacia do Porto", road: "estiva", near: [-1035, 132], w: 22, d: 17, setback: 5, floors: 2 },
  { kind: "hospital", name: "Hospital do Cais", road: "trapiche", near: [-905, 258], w: 34, d: 22, setback: 6, floors: 4 },
  // Centro Antigo
  { kind: "hospital", name: "Hospital do Centro Antigo", road: "flores", near: [992, 375], w: 40, d: 24, setback: 6, floors: 5 },
  { kind: "delegacia", name: "Delegacia Central", road: "beira-mar", near: [985, 70], w: 22, d: 16, setback: 5, floors: 3 },
  // Jardim do Alto
  { kind: "hospital", name: "Pronto-Socorro do Alto", road: "ipes", near: [-130, 975], w: 30, d: 20, setback: 6, floors: 3 },
  { kind: "delegacia", name: "Delegacia do Jardim", road: "acacias", near: [120, 1015], w: 20, d: 15, setback: 5, floors: 2 },
];

/** Ponto dentro de um polígono (par-ímpar). */
function inside(poly: ReadonlyArray<readonly [number, number]>, x: number, z: number): boolean {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i]!;
    const [xj, zj] = poly[j]!;
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
}

/** Cantos de um lote (retângulo girado). */
export function lotCorners(l: Pick<Lot, "x" | "z" | "yaw" | "w" | "d">): Array<[number, number]> {
  const fx = Math.sin(l.yaw);
  const fz = Math.cos(l.yaw);
  // direita de quem olha para a frente: (fz, -fx)
  const rx = fz;
  const rz = -fx;
  const hw = l.w / 2;
  const hd = l.d / 2;
  return [
    [l.x + fx * hd + rx * hw, l.z + fz * hd + rz * hw],
    [l.x + fx * hd - rx * hw, l.z + fz * hd - rz * hw],
    [l.x - fx * hd - rx * hw, l.z - fz * hd - rz * hw],
    [l.x - fx * hd + rx * hw, l.z - fz * hd + rz * hw],
  ];
}

/** Dois retângulos girados se sobrepõem (eixos separadores), com folga `tol` para encostar. */
export function lotsOverlap(a: Lot, b: Lot, tol = 0.05): boolean {
  if (Math.hypot(a.x - b.x, a.z - b.z) > (Math.hypot(a.w, a.d) + Math.hypot(b.w, b.d)) / 2) return false;
  const ca = lotCorners(a);
  const cb = lotCorners(b);
  for (const yaw of [a.yaw, b.yaw]) {
    for (const [ax, az] of [
      [Math.sin(yaw), Math.cos(yaw)],
      [Math.cos(yaw), -Math.sin(yaw)],
    ] as const) {
      const pa = ca.map(([x, z]) => x * ax + z * az);
      const pb = cb.map(([x, z]) => x * ax + z * az);
      if (Math.max(...pa) - tol <= Math.min(...pb) || Math.max(...pb) - tol <= Math.min(...pa)) return false;
    }
  }
  return true;
}

/** Planta do prédio público com o pátio da frente (os outros lotes não entram nele). */
export function withYard(l: Lot): Lot {
  const y = l.civic?.yard ?? 0;
  if (!y) return l;
  return { ...l, x: l.x + Math.sin(l.yaw) * (y / 2), z: l.z + Math.cos(l.yaw) * (y / 2), d: l.d + y };
}

export function createDistrictLots(net: RegionNetwork, seed: number): Lot[] {
  const lots: Lot[] = [];
  const rng = createRng(seed + 707);
  // praças dos largos (o miolo fica livre, só a igreja entra)
  const praças = LARGOS.map((g) => ({ g, road: net.roads.find((r) => r.plan.id === g.road) })).filter((q) => q.road);

  const fits = (l: Lot, d: DistrictSpec): boolean => {
    // a fachada encosta na calçada: o teste de folga usa a planta 0,5 m para dentro
    const cs = lotCorners({ ...l, w: l.w - 1, d: l.d - 1 });
    const pts: Array<[number, number]> = [...cs, [l.x, l.z]];
    for (let i = 0; i < 4; i++) {
      const [ax, az] = cs[i]!;
      const [bx, bz] = cs[(i + 1) % 4]!;
      for (const t of [0.25, 0.5, 0.75]) pts.push([ax + (bx - ax) * t, az + (bz - az) * t]);
    }
    for (const [x, z] of pts) {
      if (x < d.x0 + 4 || x > d.x1 - 4 || z < d.z0 + 4 || z > d.z1 - 4) return false;
      if (net.clearance(x, z) < ROAD_CLEAR) return false;
      if (l.kind !== "igreja" && praças.some((q) => q.g.district === d.id && inside(q.road!.pts, x, z))) return false;
    }
    // sobrados são colados: nas curvas os fundos podem se encostar um pouco
    return !lots.some((o) => lotsOverlap(l, withYard(o), l.kind === "sobrado" && o.kind === "sobrado" ? 0.8 : 0.05));
  };

  const make = (d: DistrictSpec, kind: LotKind, x: number, z: number, yaw: number, w: number, dd: number, y: number, floors: number, color: number): Lot => ({
    id: lots.length,
    district: d.id,
    kind,
    x,
    z,
    yaw,
    w,
    d: dd,
    y,
    ground: districtY(d, Math.min(d.z1, Math.max(d.z0, z))) - 0.35,
    floors,
    color,
    seed: rng.int(0, 1e6),
  });

  // ---- igreja no meio da praça de cada largo, de frente para a rua que sobe do mar (ou do sul) ----
  for (const { g, road: largo } of praças) {
    const d = DISTRICTS.find((q) => q.id === g.district)!;
    const xs = largo!.pts.map((p) => p[0]);
    const zs = largo!.pts.map((p) => p[1]);
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
    const cz = (Math.min(...zs) + Math.max(...zs)) / 2;
    const y = largo!.y.reduce((a, b) => a + b, 0) / largo!.y.length + 0.15;
    // um pouco para o fundo: o adro fica na frente
    const l = make(d, "igreja", cx, cz + g.church.back, Math.PI, g.church.w, g.church.d, y, 2, 0);
    if (fits(l, d)) lots.push(l);
  }

  // ---- prédios públicos: antes dos lotes comuns (que se ajeitam em volta) ----
  const crng = createRng(seed + 911);
  for (const c of CIVIC_PLANS) {
    const road = net.roads.find((r) => r.plan.id === c.road);
    const d = road?.district;
    if (!road || !d) continue;
    // ponto da via mais perto do centro pedido, e o lado da via em que ele fica
    let sBest = 0;
    let dBest = Infinity;
    road.pts.forEach((q, i) => {
      const dd = Math.hypot(q[0] - c.near[0], q[1] - c.near[1]);
      if (dd < dBest) {
        dBest = dd;
        sBest = road.s[i]!;
      }
    });
    const p = roadFramer(road)(sBest);
    let nx = p.tz;
    let nz = -p.tx;
    if (nx * (c.near[0] - p.x) + nz * (c.near[1] - p.z) < 0) {
      nx = -nx;
      nz = -nz;
    }
    const yaw = Math.atan2(-nx, -nz);
    const off = road.hw + road.sidewalk + c.setback + c.d / 2;
    const ex = road.hw + road.sidewalk + c.setback * 0.5;
    const y = p.y + 0.15;
    const l: Lot = {
      id: lots.length,
      district: d.id,
      kind: c.kind,
      x: p.x + nx * off,
      z: p.z + nz * off,
      yaw,
      w: c.w,
      d: c.d,
      y,
      ground: districtY(d, Math.min(d.z1, Math.max(d.z0, p.z + nz * off))) - 0.35,
      floors: c.floors,
      color: 0,
      seed: crng.int(0, 1e6),
      civic: { name: c.name, exit: { x: p.x + nx * ex, z: p.z + nz * ex, y, yaw }, yard: c.setback },
    };
    // o pátio da frente também precisa estar livre (testa o prédio esticado até a calçada)
    if (fits(withYard(l), d)) lots.push(l);
  }

  // ---- lugares com nome (padaria, borracharia, posto de estrada) ----
  const srng = createRng(seed + 913);
  for (const c of SITE_PLANS) {
    const road = net.roads.find((r) => r.plan.id === c.road);
    const d = road?.district;
    if (!road || !d || d.id !== c.district) continue;
    let sBest = 0;
    let dBest = Infinity;
    road.pts.forEach((q, i) => {
      const dd = Math.hypot(q[0] - c.near[0], q[1] - c.near[1]);
      if (dd < dBest) {
        dBest = dd;
        sBest = road.s[i]!;
      }
    });
    const p = roadFramer(road)(sBest);
    let nx = p.tz;
    let nz = -p.tx;
    if (nx * (c.near[0] - p.x) + nz * (c.near[1] - p.z) < 0) {
      nx = -nx;
      nz = -nz;
    }
    // o posto fica alinhado com os eixos (a rua dele é reta de leste a oeste)
    if (c.kind === "posto") {
      nx = 0;
      nz = Math.sign(nz) || 1;
    }
    const off = road.hw + road.sidewalk + c.setback + c.d / 2;
    const l = make(d, c.kind, p.x + nx * off, p.z + nz * off, Math.atan2(-nx, -nz), c.w, c.d, p.y + 0.15, c.floors, srng.int(0, 7));
    l.site = c.shop ? { name: c.name, shop: c.shop } : { name: c.name };
    if (fits(l, d)) lots.push(l);
  }

  // ---- lotes ao longo das ruas de cada bairro ----
  net.roads.forEach((road) => {
    const d = road.district;
    // ruas com calçada; nos sítios, a estrada (sem calçada) também
    if (!d || (road.sidewalk <= 0 && d.id !== "sitios")) return;
    const f = roadFramer(road);
    const L = road.s[road.s.length - 1]!;
    for (const sp of spans(road)) {
      const ja = net.junctions[sp.a.j]!;
      const jb = net.junctions[sp.b.j]!;
      const s0 = sp.a.s + ja.trim + CORNER;
      const s1 = sp.sb - jb.trim - CORNER;
      for (const side of [1, -1]) {
        let s = s0 + (d.id === "centro" ? 0 : rng.range(0, 4));
        while (s < s1 - 6) {
          const kind = rowKind(d.id, rng);
          if (!kind) break;
          const rule = RULES[kind];
          const w = Math.min(rng.range(rule.w[0], rule.w[1]), s1 - s);
          if (w < rule.w[0] * 0.8) break;
          const dd = rng.range(rule.d[0], rule.d[1]);
          const mid = s + w / 2;
          const p = f(road.closed ? ((mid % L) + L) % L : mid);
          const nx = p.tz * side;
          const nz = -p.tx * side;
          const off = road.hw + road.sidewalk + rule.setback + dd / 2;
          // do lado do mar da Rua do Cais fica o pátio do porto; da Beira-Mar, a orla
          const seaSide = (road.plan.id === "cais" || road.plan.id === "beira-mar") && nz < 0;
          const floors = rng.int(rule.floors[0], rule.floors[1]);
          const l = make(d, kind, p.x + nx * off, p.z + nz * off, Math.atan2(-nx, -nz), w, dd, p.y + 0.15, floors, rng.int(0, rule.colors - 1));
          if (!seaSide && fits(l, d)) {
            lots.push(l);
            s += w + rng.range(rule.gap[0], rule.gap[1]);
          } else {
            s += d.id === "centro" ? 1 : 3;
          }
        }
      }
    }
  });
  return lots;
}

/** Nomes nos portões dos depósitos de contêineres (o letreiro de cada um sai do `seed`). */
export const DEPOSITOS = ["Transportes Cais Velho", "Logística Maré Alta", "Armazéns Gerais Oeste", "Contêineres Estiva"] as const;

/** Nomes dos sítios do Vale, na ordem dos lotes (v0.27.0: a história acha o sítio pelo nome). */
export const SITIOS = ["Sítio Boa Vista", "Sítio Três Irmãos", "Sítio Santa Clara", "Sítio do Durval", "Sítio Recanto", "Sítio Pé de Serra", "Sítio Água Limpa", "Sítio Bela Vista"] as const;

/** Nome no portão de um depósito de contêineres. */
export function depositoName(l: Pick<Lot, "seed">): string {
  return DEPOSITOS[l.seed % DEPOSITOS.length]!;
}

/**
 * Nome de um lote para a história (v0.27.0): o do letreiro dos lugares com
 * nome, o dos prédios públicos (v0.35.0: delegacias, hospitais e o
 * presídio), o do portão dos depósitos e o dos sítios (pela ordem dos lotes
 * de sítio). Os outros lotes não têm nome.
 */
export function lotNames(lots: readonly Lot[]): Map<Lot, string> {
  const out = new Map<Lot, string>();
  let sitio = 0;
  for (const l of lots) {
    if (l.site) out.set(l, l.site.name);
    else if (l.civic) out.set(l, l.civic.name);
    else if (l.kind === "deposito") out.set(l, depositoName(l));
    else if (l.kind === "sitio") {
      const n = SITIOS[sitio++];
      if (n) out.set(l, n);
    }
  }
  return out;
}

/**
 * Casa do sítio (v0.27.0): largura, fundo e onde fica no lote (`hx` ao longo
 * da frente; a fachada fica em `front`, medido do centro do lote para a
 * frente). A montagem 3D e a história usam a mesma conta: `r` é o sorteio
 * do lote (os três primeiros números dele).
 */
export function sitioHouse(l: Pick<Lot, "seed" | "w" | "d">, r = createRng(l.seed)): { w: number; dd: number; hx: number; front: number; gate: number } {
  const hw = l.w / 2;
  const w = r.range(10, 12.5);
  const dd = r.range(8, 9);
  const hx = r.range(-hw * 0.25, hw * 0.25);
  const front = l.d / 2 - 4.2;
  const gate = Math.max(-hw + 3, Math.min(hw - 3, hx));
  return { w, dd, hx, front, gate };
}

/** Pátios de concreto (v0.35.0): lado máximo do quadrado da malha (m) e altura da laje acima do chão (m). */
export const YARD_CELL = 2;
export const YARD_LIFT = 0.15;

/**
 * Retângulo do pátio de concreto no sistema do lote (x para a direita, z para
 * a frente, a rua), ou null nos tipos sem pátio: nos galpões e fábricas, só a
 * frente (entre a fachada e a calçada); nos depósitos e na borracharia, o lote
 * inteiro até a calçada.
 */
export function yardRect(l: Pick<Lot, "kind" | "w" | "d">): { x0: number; x1: number; z0: number; z1: number } | null {
  const hw = l.w / 2;
  const hd = l.d / 2;
  switch (l.kind) {
    case "galpao":
    case "fabrica":
      return { x0: -hw, x1: hw, z0: hd, z1: hd + setbackOf(l.kind) };
    case "deposito":
    case "borracharia":
      return { x0: -hw, x1: hw, z0: -hd, z1: hd + setbackOf(l.kind) };
    default:
      return null;
  }
}

/**
 * Pontos (no sistema do lote) da malha do concreto de um pátio: `nx` × `nz`
 * quadrados de até `cell` m. Cada vértice fica `YARD_LIFT` acima do relevo
 * (ver buildOeste): o concreto acompanha o chão, que perto da rua fica plano
 * na altura dela e mais para dentro sobe ou desce com o bairro.
 */
export function yardGrid(r: { x0: number; x1: number; z0: number; z1: number }, cell = YARD_CELL): { nx: number; nz: number; lx: (i: number) => number; lz: (k: number) => number } {
  const nx = Math.max(1, Math.ceil((r.x1 - r.x0) / cell - 1e-9));
  const nz = Math.max(1, Math.ceil((r.z1 - r.z0) / cell - 1e-9));
  return { nx, nz, lx: (i) => r.x0 + ((r.x1 - r.x0) * i) / nx, lz: (k) => r.z0 + ((r.z1 - r.z0) * k) / nz };
}

/**
 * Trechos da colisão de uma cerca no chão inclinado (v0.35.0). `ys` é o chão
 * em pontos igualmente espaçados ao longo da cerca; devolve pares [início,
 * fim] de índices, cada um uma caixa de colisão. Um trecho fecha quando o
 * chão dele varia mais que `tol` (mas tem pelo menos um vão). Antes era uma
 * caixa só para o lado inteiro, do ponto mais baixo até a altura da cerca
 * acima do mais alto: na ladeira, uma parede invisível bem mais alta que a
 * cerca, que barrava a visão e os tiros (o cerco do Sítio do Durval).
 */
export function fenceRuns(ys: readonly number[], tol = 0.15): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  if (ys.length < 2) return out;
  let start = 0;
  let lo = ys[0];
  let hi = ys[0];
  for (let i = 1; i < ys.length; i++) {
    const y = ys[i];
    if (i - start > 1 && Math.max(hi, y) - Math.min(lo, y) > tol) {
      out.push([start, i - 1]);
      start = i - 1;
      lo = Math.min(ys[start], y);
      hi = Math.max(ys[start], y);
    } else {
      lo = Math.min(lo, y);
      hi = Math.max(hi, y);
    }
  }
  out.push([start, ys.length - 1]);
  return out;
}
