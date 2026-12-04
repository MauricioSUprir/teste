import { createRng } from "../../core/math";
import { DISTRICTS, type DistrictSpec, districtY } from "./plano";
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
 */

export type LotKind = "sobrado" | "igreja" | "casa" | "armazem" | "escritorio" | CivicKind;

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

const RULES: Record<Exclude<LotKind, "igreja" | CivicKind>, KindRule> = {
  sobrado: { w: [7, 11], d: [12, 16], setback: 0, gap: [0, 0], floors: [2, 3], colors: 9 },
  casa: { w: [10, 14], d: [10, 13], setback: 5, gap: [3, 7], floors: [1, 2], colors: 8 },
  armazem: { w: [26, 40], d: [20, 28], setback: 3, gap: [4, 9], floors: [1, 1], colors: 5 },
  escritorio: { w: [12, 16], d: [11, 14], setback: 2, gap: [3, 5], floors: [2, 3], colors: 5 },
};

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
  const largo = net.roads.find((r) => r.plan.id === "largo");
  const praça = largo ? largo.pts : null;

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
      if (praça && d.id === "centro" && l.kind !== "igreja" && inside(praça, x, z)) return false;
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

  // ---- igreja matriz no meio da praça do largo, de frente para a Rua do Comércio (que sobe do mar) ----
  if (largo) {
    const d = DISTRICTS.find((q) => q.id === "centro")!;
    const xs = largo.pts.map((p) => p[0]);
    const zs = largo.pts.map((p) => p[1]);
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
    const cz = (Math.min(...zs) + Math.max(...zs)) / 2;
    const y = largo.y.reduce((a, b) => a + b, 0) / largo.y.length + 0.15;
    // um pouco para o fundo: o adro fica na frente
    const l = make(d, "igreja", cx, cz + 6, Math.PI, 18, 26, y, 2, 0);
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

  // ---- lotes ao longo das ruas de cada bairro ----
  net.roads.forEach((road) => {
    const d = road.district;
    if (!d || road.sidewalk <= 0) return;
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
          let kind: Exclude<LotKind, "igreja" | CivicKind>;
          if (d.id === "centro") kind = "sobrado";
          else if (d.id === "jardim") kind = "casa";
          else kind = rng.chance(0.22) ? "escritorio" : "armazem";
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
