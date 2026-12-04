import { type Rng, createRng } from "../../core/math";
import type { Lot } from "../regiao/bairros";
import { type BlockSpec, type BuildingSpec, type OrlaLayout, ORLA_HALF_LENGTH, type Rect, type RowKind } from "./layout";

/**
 * Variedade dos prédios da cidade (v0.9.1). Função pura e determinística,
 * aplicada depois de escolher as lojas (places/): os prédios das lojas,
 * bancos e oficinas ficam exatamente como estavam.
 *
 * O resto dos lotes deixa de ser só "prédio com loja embaixo":
 * - torre comercial (16 a 21 andares, vidro ou concreto) na fileira comercial;
 * - casario de sobrados coloniais (2 ou 3 andares) colados entre os prédios;
 * - galpões com portão de enrolar nas ruas de trás da fileira comercial;
 * - postos de gasolina nas esquinas com rua transversal (dois lotes juntos);
 * - uma igreja de bairro na fileira residencial;
 * - prédios recuados com jardim e mureta na fileira residencial;
 * - casas soltas com quintal, muro e telhado de quatro águas na encosta.
 *
 * Cada lote continua ocupando a mesma frente de quarteirão (nada sobra nem se
 * sobrepõe); só muda o que é construído nele.
 */

export type CityLotKind = "sobrado" | "casa" | "galpao" | "igreja";

/** Lote montado com os construtores dos bairros (sobrado, casa, galpão, igreja). */
export interface CityLot {
  id: string;
  kind: CityLotKind;
  /** O lote inteiro na frente do quarteirão. */
  rect: Rect;
  /** -1 = fachada para o mar (Z−), +1 = para os fundos (Z+). */
  facing: -1 | 1;
  row: RowKind;
  floors: number;
  color: number;
  seed: number;
}

export interface PostoSpec {
  id: string;
  name: string;
  rect: Rect;
  facing: -1 | 1;
  /** Lado da rua transversal: −1 = x0, +1 = x1. */
  corner: -1 | 1;
  row: RowKind;
  /**
   * Só nos postos dos bairros novos (v0.13.0): piso na altura da calçada da
   * frente, sobre uma base que desce até `base` (o terreno em ladeira fica
   * embaixo), e mureta também do lado da cobertura (lá não há rua transversal).
   */
  level?: { y: number; base: number };
}

export type VarietyKind = "torre" | "jardim" | CityLotKind | "posto" | "hospital" | "delegacia";

/** Hospital ou delegacia da cidade (v0.11.0): um ou dois lotes juntos. */
export interface CityCivic {
  id: string;
  kind: "hospital" | "delegacia";
  name: string;
  rect: Rect;
  facing: -1 | 1;
  row: RowKind;
}

export interface CityVariety {
  /** Prédios comuns que continuam (alguns viraram torre ou ganharam jardim). */
  buildings: BuildingSpec[];
  lots: CityLot[];
  postos: PostoSpec[];
  civic: CityCivic[];
  counts: Record<VarietyKind, number>;
}

/** Prédios públicos da cidade: perto de onde ficavam o hospital e a delegacia antes (v0.10). */
export const CITY_CIVIC = [
  { kind: "hospital", name: "Hospital da Orla", near: [-40, 131], pair: true, w: [28, 46], d: 20 },
  { kind: "delegacia", name: "Delegacia da Orla", near: [150, 206], pair: false, w: [14, 26], d: 15 },
] as const;

/** Nomes fictícios das bandeiras dos postos. */
export const POSTO_NAMES = ["Auto Posto Brisa", "Posto Farol", "Posto Gaivota"] as const;

/** Recuo da casa até o muro da frente (o quintal). */
export const CASA_SETBACK = 5;
/** Espaço da escadaria na frente da igreja. */
export const IGREJA_ADRO = 2.2;

interface Side {
  block: BlockSpec;
  facing: -1 | 1;
  items: BuildingSpec[];
}

const width = (r: Rect) => r.x1 - r.x0;
const depthOf = (r: Rect) => r.z1 - r.z0;
const cx = (r: Rect) => (r.x0 + r.x1) / 2;

function shuffle<T>(items: T[], rng: Rng): T[] {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(rng.next() * (i + 1));
    [items[i], items[j]] = [items[j]!, items[i]!];
  }
  return items;
}

/** Sorteia até `n` itens com pelo menos `gap` metros (em X) entre eles. */
function spread<T>(items: T[], n: number, gap: number, at: (t: T) => number, rng: Rng): T[] {
  const out: T[] = [];
  for (const t of shuffle([...items], rng)) {
    if (out.length >= n) break;
    if (out.every((o) => Math.abs(at(o) - at(t)) >= gap)) out.push(t);
  }
  return out;
}

export function diversifyCity(layout: OrlaLayout, reserved: ReadonlySet<string>): CityVariety {
  const rng = createRng(layout.seed + 313);
  const L = ORLA_HALF_LENGTH;
  const inBlock = (b: BuildingSpec, bl: BlockSpec) => b.rect.x0 >= bl.x0 - 0.01 && b.rect.x1 <= bl.x1 + 0.01 && b.rect.z0 >= bl.z0 - 0.01 && b.rect.z1 <= bl.z1 + 0.01;
  const sides: Side[] = [];
  for (const block of layout.blocks) {
    for (const facing of [-1, 1] as const) {
      const items = layout.buildings.filter((b) => b.facing === facing && inBlock(b, block)).sort((a, b) => a.rect.x0 - b.rect.x0);
      if (items.length) sides.push({ block, facing, items });
    }
  }
  const used = new Set<string>(reserved);
  /** Prédios que deram lugar a um lote novo (sobrado, casa, galpão, igreja, posto). */
  const gone = new Set<string>();
  const free = (b: BuildingSpec | undefined): b is BuildingSpec => !!b && !used.has(b.id);
  /** Esquina com rua transversal (as pontas da cidade não têm rua). */
  const streetCorner = (s: Side, b: BuildingSpec): -1 | 1 | 0 => {
    if (Math.abs(b.rect.x0 - s.block.x0) < 0.01 && s.block.x0 > -L + 1) return -1;
    if (Math.abs(b.rect.x1 - s.block.x1) < 0.01 && s.block.x1 < L - 1) return 1;
    return 0;
  };
  const isCorner = (s: Side, b: BuildingSpec) => Math.abs(b.rect.x0 - s.block.x0) < 0.01 || Math.abs(b.rect.x1 - s.block.x1) < 0.01;
  const merge = (a: BuildingSpec, b: BuildingSpec, facing: -1 | 1): Rect => {
    const d = Math.max(depthOf(a.rect), depthOf(b.rect));
    const x0 = Math.min(a.rect.x0, b.rect.x0);
    const x1 = Math.max(a.rect.x1, b.rect.x1);
    return facing === -1 ? { x0, x1, z0: a.rect.z0, z1: a.rect.z0 + d } : { x0, x1, z0: a.rect.z1 - d, z1: a.rect.z1 };
  };

  const lots: CityLot[] = [];
  const postos: PostoSpec[] = [];
  const changed = new Map<string, BuildingSpec>();
  const counts: Record<VarietyKind, number> = { torre: 0, jardim: 0, sobrado: 0, casa: 0, galpao: 0, igreja: 0, posto: 0, hospital: 0, delegacia: 0 };
  const addLot = (kind: CityLotKind, rect: Rect, s: Side, floors: number, color: number) => {
    lots.push({ id: `${kind}-${lots.length}`, kind, rect, facing: s.facing, row: s.block.kind, floors, color, seed: rng.int(1, 1e9) });
    counts[kind]++;
  };

  // ---- postos de gasolina: esquina com rua transversal + o lote vizinho ----
  const postoCands: Array<{ s: Side; a: BuildingSpec; b: BuildingSpec; corner: -1 | 1 }> = [];
  for (const s of sides) {
    if (s.block.kind !== "comercial" && s.block.kind !== "residencial") continue;
    for (const [a, b] of [
      [s.items[0], s.items[1]],
      [s.items.at(-1), s.items.at(-2)],
    ] as const) {
      if (!free(a) || !free(b)) continue;
      const corner = streetCorner(s, a);
      if (!corner) continue;
      const w = width(a.rect) + width(b.rect);
      if (w < 24 || w > 40 || Math.max(depthOf(a.rect), depthOf(b.rect)) < 18) continue;
      postoCands.push({ s, a, b, corner });
    }
  }
  for (const c of spread(postoCands, 3, 160, (c) => cx(c.a.rect) + c.s.block.z0 * 0.5, rng)) {
    for (const b of [c.a, c.b]) {
      used.add(b.id);
      gone.add(b.id);
    }
    postos.push({ id: `posto-${postos.length}`, name: POSTO_NAMES[postos.length % POSTO_NAMES.length]!, rect: merge(c.a, c.b, c.s.facing), facing: c.s.facing, corner: c.corner, row: c.s.block.kind });
    counts.posto++;
  }

  // ---- igreja de bairro (residencial, lote largo e fundo, fora da esquina) ----
  const igrejaCands = sides
    .filter((s) => s.block.kind === "residencial")
    .flatMap((s) => s.items.filter((b) => free(b) && !isCorner(s, b) && width(b.rect) >= 16 && depthOf(b.rect) >= 20).map((b) => ({ s, b })));
  for (const c of spread(igrejaCands, 1, 0, (c) => cx(c.b.rect), rng)) {
    used.add(c.b.id);
    gone.add(c.b.id);
    addLot("igreja", { ...c.b.rect }, c.s, 2, 0);
  }

  // ---- torres comerciais ----
  const torreCands = sides
    .filter((s) => s.block.kind === "comercial")
    .flatMap((s) => s.items.filter((b) => free(b) && !isCorner(s, b) && width(b.rect) >= 15 && depthOf(b.rect) >= 20));
  for (const b of spread(torreCands, 3, 140, (b) => cx(b.rect), rng)) {
    used.add(b.id);
    const glass = rng.chance(0.6);
    const floors = rng.int(16, 21);
    changed.set(b.id, {
      ...b,
      floors,
      style: glass ? "glass" : "modern",
      balconies: false,
      setbackFloors: rng.int(1, 3),
      groundFloorHeight: b.pilotis ? 4.8 : 4.6,
      floorHeight: 3.1,
    });
    counts.torre++;
  }

  // ---- galpões nas ruas de trás da fileira comercial (dois lotes juntos) ----
  const galpaoCands: Array<{ s: Side; a: BuildingSpec; b: BuildingSpec }> = [];
  for (const s of sides) {
    if (s.block.kind !== "comercial" || s.facing !== 1) continue;
    for (let i = 0; i + 1 < s.items.length; i++) {
      const a = s.items[i]!;
      const b = s.items[i + 1]!;
      if (!free(a) || !free(b)) continue;
      const w = width(a.rect) + width(b.rect);
      if (w >= 24 && w <= 40 && Math.max(depthOf(a.rect), depthOf(b.rect)) >= 18) galpaoCands.push({ s, a, b });
    }
  }
  for (const c of spread(galpaoCands, 3, 90, (c) => cx(c.a.rect), rng)) {
    if (!free(c.a) || !free(c.b)) continue;
    for (const b of [c.a, c.b]) {
      used.add(b.id);
      gone.add(b.id);
    }
    addLot("galpao", merge(c.a, c.b, c.s.facing), c.s, 1, rng.int(0, 4));
  }

  // ---- casario de sobrados na fileira comercial: cada lote vira dois sobrados ----
  const sobradoCands = sides
    .filter((s) => s.block.kind === "comercial")
    .flatMap((s) => s.items.filter((b) => free(b) && width(b.rect) >= 12 && width(b.rect) <= 23).map((b) => ({ s, b })));
  for (const c of spread(sobradoCands, 6, 40, (c) => cx(c.b.rect) + c.s.facing * 7, rng)) {
    const run = [c.b];
    // às vezes o vizinho também vira casario (fileira de quatro sobrados)
    const next = c.s.items[c.s.items.indexOf(c.b) + 1];
    if (free(next) && width(next.rect) >= 12 && width(next.rect) <= 23 && rng.chance(0.6)) run.push(next);
    for (const b of run) {
      used.add(b.id);
      gone.add(b.id);
      const half = (b.rect.x0 + b.rect.x1) / 2;
      addLot("sobrado", { ...b.rect, x1: half }, c.s, rng.int(2, 3), rng.int(0, 8));
      addLot("sobrado", { ...b.rect, x0: half }, c.s, rng.int(2, 3), rng.int(0, 8));
    }
  }

  // ---- encosta: casas com quintal e sobrados entre os prédios baixos ----
  for (const s of sides) {
    if (s.block.kind !== "encosta") continue;
    for (const b of s.items) {
      if (!free(b)) continue;
      const roll = rng.next();
      if (roll < 0.34 && width(b.rect) >= 9.5 && depthOf(b.rect) >= 13) {
        used.add(b.id);
        gone.add(b.id);
        addLot("casa", { ...b.rect }, s, rng.chance(0.55) ? 2 : 1, rng.int(0, 7));
      } else if (roll < 0.52 && width(b.rect) <= 13) {
        used.add(b.id);
        gone.add(b.id);
        addLot("sobrado", { ...b.rect }, s, rng.int(2, 3), rng.int(0, 8));
      }
    }
  }

  // ---- residencial: prédios recuados com jardim na frente ----
  for (const s of sides) {
    if (s.block.kind !== "residencial") continue;
    for (const b of s.items) {
      if (!free(b) || depthOf(b.rect) < 15 || !rng.chance(0.4)) continue;
      used.add(b.id);
      const yard = Math.min(rng.range(4, 6.5), depthOf(b.rect) - 10);
      changed.set(b.id, { ...b, frontYard: yard, pilotis: true, shopSign: -1, groundFloorHeight: 4.6, balconies: b.style !== "glass" });
      counts.jardim++;
    }
  }

  // ---- prédios públicos (v0.11.0): por último, com o que sobrou livre (o resto da cidade fica igual) ----
  const civic: CityCivic[] = [];
  for (const c of CITY_CIVIC) {
    let best: { s: Side; run: BuildingSpec[]; rect: Rect; dist: number } | null = null;
    for (const s of sides) {
      if (s.block.kind !== "comercial" && s.block.kind !== "residencial") continue;
      for (let i = 0; i < s.items.length; i++) {
        const run = c.pair ? [s.items[i], s.items[i + 1]] : [s.items[i]];
        if (!run.every((b) => free(b) && !changed.has(b.id))) continue;
        const bs = run as BuildingSpec[];
        const rect = bs.length === 2 ? merge(bs[0]!, bs[1]!, s.facing) : { ...bs[0]!.rect };
        if (width(rect) < c.w[0] || width(rect) > c.w[1] || depthOf(rect) < c.d) continue;
        const dist = Math.hypot(cx(rect) - c.near[0], (rect.z0 + rect.z1) / 2 - c.near[1]);
        if (!best || dist < best.dist) best = { s, run: bs, rect, dist };
      }
    }
    if (!best) continue;
    for (const b of best.run) {
      used.add(b.id);
      gone.add(b.id);
    }
    civic.push({ id: `${c.kind}-cidade`, kind: c.kind, name: c.name, rect: best.rect, facing: best.s.facing, row: best.s.block.kind });
    counts[c.kind]++;
  }

  const buildings = layout.buildings.filter((b) => !gone.has(b.id)).map((b) => changed.get(b.id) ?? b);
  return { buildings, lots, postos, civic, counts };
}

/** Quarteirão que contém o retângulo (ou undefined). */
export function blockOfRect(layout: OrlaLayout, r: Rect): BlockSpec | undefined {
  return layout.blocks.find((bl) => r.x0 >= bl.x0 - 0.01 && r.x1 <= bl.x1 + 0.01 && r.z0 >= bl.z0 - 0.01 && r.z1 <= bl.z1 + 0.01);
}

/** Área ocupada de verdade pela construção do lote (a casa e a igreja ficam recuadas). */
export function lotFootprint(l: CityLot): { x: number; z: number; w: number; d: number; yaw: number } {
  const w = width(l.rect);
  const d = depthOf(l.rect);
  const front = l.facing === -1 ? l.rect.z0 : l.rect.z1;
  const yaw = l.facing === -1 ? Math.PI : 0;
  const x = cx(l.rect);
  if (l.kind === "casa") {
    // muros laterais na divisa (0,9 m além da casa) e muro da frente na calçada
    const dd = d - CASA_SETBACK - 0.6;
    return { x, z: front - l.facing * (CASA_SETBACK + dd / 2), w: w - 2.2, d: dd, yaw };
  }
  if (l.kind === "igreja") {
    const dd = d - IGREJA_ADRO;
    return { x, z: front - l.facing * (IGREJA_ADRO + dd / 2), w: Math.min(w - 1, 19), d: dd, yaw };
  }
  return { x, z: (l.rect.z0 + l.rect.z1) / 2, w, d, yaw };
}

/** Altura do piso dos quarteirões (laje de 15 cm). */
const BLOCK_TOP = 0.15;

/**
 * Hospital e delegacia da cidade no formato dos lotes dos bairros (para
 * buildCivico). A saída fica na calçada em frente à porta, longe das árvores
 * e dos postes da calçada.
 */
export function cityCivicLots(layout: OrlaLayout, civic: readonly CityCivic[], firstId = 200000): Lot[] {
  const obstacles = [...layout.sidewalkTrees, ...layout.streetLights];
  return civic.map((c, i) => {
    const front = c.facing === -1 ? c.rect.z0 : c.rect.z1;
    const yaw = c.facing === -1 ? Math.PI : 0;
    const ez = front + c.facing * 1.5;
    let ex = cx(c.rect);
    for (const dx of [0, 2.5, -2.5, 5, -5, 7.5, -7.5]) {
      const x = cx(c.rect) + dx;
      if (obstacles.every((o) => Math.hypot(o.x - x, o.z - ez) >= 1.8)) {
        ex = x;
        break;
      }
    }
    return {
      id: firstId + i,
      district: "cidade",
      kind: c.kind,
      x: cx(c.rect),
      z: (c.rect.z0 + c.rect.z1) / 2,
      yaw,
      w: width(c.rect),
      d: depthOf(c.rect),
      y: BLOCK_TOP,
      ground: BLOCK_TOP,
      floors: c.kind === "hospital" ? 6 : 3,
      color: 0,
      seed: 7000 + i,
      civic: { name: c.name, exit: { x: ex, z: ez, y: BLOCK_TOP, yaw }, yard: 0 },
    };
  });
}

/** Lotes da cidade no formato dos bairros, para os mesmos construtores (buildBairros). */
export function cityLotsAsDistrictLots(lots: readonly CityLot[], firstId = 100000): Lot[] {
  return lots.map((l, i) => {
    const f = lotFootprint(l);
    return {
      id: firstId + i,
      district: "cidade",
      kind: l.kind === "galpao" ? "armazem" : l.kind,
      x: f.x,
      z: f.z,
      yaw: f.yaw,
      w: f.w,
      d: f.d,
      y: BLOCK_TOP,
      ground: BLOCK_TOP,
      floors: l.floors,
      color: l.color,
      seed: l.seed,
    };
  });
}
