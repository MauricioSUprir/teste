import { type Rng, createRng } from "../../core/math";
import type { BuildingSpec, OrlaLayout, RowKind } from "../orla/layout";

/**
 * Estabelecimentos onde se entra (lojas, bancos, bares, garagens, oficinas).
 * Função pura e determinística: escolhe os prédios, mede a sala do térreo,
 * põe a porta, os móveis, as luminárias e o ponto de atendimento. Não depende
 * do motor gráfico (testável em Node).
 *
 * Coordenadas locais da sala: `u` ao longo da fachada e `v` da vitrine para o
 * fundo (metros). A conversão para o mundo é uma rotação (0 ou 180°), nunca um
 * espelho, então as peças não viram do avesso.
 */

export type PlaceKind = "padaria" | "lanchonete" | "mercado" | "farmacia" | "roupas" | "banco" | "tiro" | "bar" | "garagem" | "oficina" | "imovel";
export type FloorKind = "ladrilho" | "ceramica" | "porcelanato" | "madeira" | "cimento";
export type RGB = readonly [number, number, number];

/** Algo à venda. Os efeitos somam na vida, no colete e na munição do jogador. */
export interface ShopItem {
  id: string;
  name: string;
  price: number;
  health?: number;
  armor?: number;
  ammo?: number;
  /** Índice da roupa (loja de roupas). */
  outfit?: number;
}

export type ModuleType =
  | "counter"
  | "display"
  | "backCounter"
  | "shelfWall"
  | "gondola"
  | "fridge"
  | "table"
  | "chair"
  | "stool"
  | "rack"
  | "fitting"
  | "mirror"
  | "bankCounter"
  | "atm"
  | "queue"
  | "bench"
  | "vault"
  | "plant"
  | "board"
  | "tv"
  | "bottles"
  | "toolboard"
  | "tires"
  | "workbench"
  | "lift"
  | "drum"
  | "register"
  | "griddle"
  | "gunCase"
  | "targets"
  | "boxes"
  | "coffee"
  // imóvel (v0.20.0)
  | "bed"
  | "sofa"
  | "wardrobe"
  | "stove"
  | "curtain"
  | "rug";

/** Um móvel ou objeto da sala, em coordenadas locais. */
export interface Module {
  type: ModuleType;
  /** Centro da base. */
  u: number;
  v: number;
  /** Altura da base (0 = piso). */
  y: number;
  /** Largura (x local da peça), profundidade (z local) e altura. */
  w: number;
  d: number;
  h: number;
  /** Giro local: com 0 o +z da peça aponta para o fundo (+v). */
  yaw: number;
  /** Bloqueia a passagem (vira caixa de colisão). */
  solid: boolean;
  /** Variação (tipo de produto, cor...). */
  variant: number;
}

export interface Spot {
  u: number;
  v: number;
  /** Para onde a pessoa olha (giro local). */
  yaw: number;
}

export interface PlaceSpec {
  id: string;
  kind: PlaceKind;
  name: string;
  /** Rótulo curto do tipo ("Padaria"). */
  label: string;
  buildingId: string;
  row: number;
  facing: -1 | 1;
  /** Z da fachada e extremos X da loja (o trecho da fachada que ela ocupa). */
  facadeZ: number;
  x0: number;
  x1: number;
  /** Lote do prédio inteiro (o resto do térreo continua fechado). */
  building: { x0: number; x1: number; z0: number; z1: number };
  /** Largura da loja e profundidade do prédio. */
  width: number;
  depth: number;
  /** Altura do térreo (o teto da sala fica logo abaixo). */
  groundHeight: number;
  floorY: number;
  room: { u0: number; u1: number; v0: number; v1: number; h: number };
  door: { u: number; w: number; h: number; rollUp: boolean };
  floor: FloorKind;
  wall: RGB;
  accent: RGB;
  lamp: { style: "painel" | "pendente" | "tubo"; color: RGB; spots: Array<{ u: number; v: number }> };
  modules: Module[];
  /** Onde o cliente para para comprar (e de onde o jogador interage). */
  service: Spot | null;
  /** Onde fica o atendente. */
  clerk: Spot | null;
  /** Lugar do carro (garagem/oficina). */
  carSpot: { u: number; v: number; w: number; d: number } | null;
  /** Clientes: pontos para onde andam ou onde sentam. */
  browse: Spot[];
  seats: Spot[];
  items: ShopItem[];
  vehicle: boolean;
  seed: number;
  /** Imóvel à venda (v0.20.0): preço e onde ficam a cama e o armário. */
  home?: { price: number; tier: 0 | 1 | 2; bed: Spot; stash: Spot };
}

interface KindInfo {
  label: string;
  names: string[];
  floor: FloorKind;
  wall: RGB;
  accent: RGB;
  depth: [number, number];
  minWidth: number;
  /** Largura típica da loja (frente). */
  width: [number, number];
  door: number;
  vehicle: boolean;
  lamp: PlaceSpec["lamp"]["style"];
  lampColor: RGB;
  items: ShopItem[];
}

const WARM: RGB = [1.0, 0.86, 0.66];
const NEUTRAL: RGB = [1.0, 0.97, 0.92];
const COOL: RGB = [0.9, 0.96, 1.0];

export const KINDS: Readonly<Record<PlaceKind, KindInfo>> = {
  padaria: {
    label: "Padaria",
    names: ["Padaria Pão da Maré", "Panificadora Estrela do Mar", "Padaria Flor do Morro"],
    floor: "ladrilho",
    wall: [0.95, 0.9, 0.78],
    accent: [0.55, 0.32, 0.16],
    depth: [7.5, 10],
    minWidth: 8.5,
    width: [8.5, 10],
    door: 1.8,
    vehicle: false,
    lamp: "painel",
    lampColor: WARM,
    items: [
      { id: "pao-cafe", name: "Pão na chapa e café", price: 8, health: 20 },
      { id: "sonho", name: "Sonho de creme", price: 6, health: 12 },
      { id: "misto", name: "Misto-quente e suco", price: 15, health: 35 },
      { id: "bolo", name: "Fatia de bolo de fubá", price: 7, health: 15 },
    ],
  },
  lanchonete: {
    label: "Lanchonete",
    names: ["Lanches do Calçadão", "Lanchonete Ponto Certo", "Sucos & Lanches Tucano"],
    floor: "ceramica",
    wall: [0.97, 0.93, 0.84],
    accent: [0.85, 0.2, 0.12],
    depth: [7.5, 10],
    minWidth: 8.5,
    width: [8.5, 11],
    door: 1.8,
    vehicle: false,
    lamp: "painel",
    lampColor: NEUTRAL,
    items: [
      { id: "x-salada", name: "X-salada e refrigerante", price: 22, health: 45 },
      { id: "pastel", name: "Pastel de carne", price: 9, health: 18 },
      { id: "acai", name: "Açaí na tigela", price: 16, health: 30 },
      { id: "suco", name: "Suco de laranja", price: 7, health: 10 },
    ],
  },
  mercado: {
    label: "Mercado",
    names: ["Mercado Sol Nascente", "Mercadinho Bom Dia"],
    floor: "porcelanato",
    wall: [0.93, 0.94, 0.92],
    accent: [0.1, 0.5, 0.3],
    depth: [10, 14],
    minWidth: 11,
    width: [11, 14.5],
    door: 1.8,
    vehicle: false,
    lamp: "tubo",
    lampColor: NEUTRAL,
    items: [
      { id: "agua", name: "Água mineral", price: 3, health: 6 },
      { id: "biscoito", name: "Biscoito e refrigerante", price: 9, health: 15 },
      { id: "sanduiche", name: "Sanduíche natural", price: 12, health: 25 },
      { id: "frutas", name: "Cesta de frutas", price: 18, health: 35 },
    ],
  },
  farmacia: {
    label: "Farmácia",
    names: ["Drogaria Saúde do Mar", "Farmácia Bem Viver"],
    floor: "porcelanato",
    wall: [0.95, 0.97, 0.96],
    accent: [0.05, 0.55, 0.35],
    depth: [8, 11],
    minWidth: 8.5,
    width: [8.5, 10],
    door: 1.8,
    vehicle: false,
    lamp: "painel",
    lampColor: COOL,
    items: [
      { id: "curativo", name: "Curativo e antisséptico", price: 15, health: 25 },
      { id: "vitamina", name: "Vitamina C efervescente", price: 10, health: 10 },
      { id: "kit", name: "Kit de primeiros socorros", price: 60, health: 100 },
    ],
  },
  roupas: {
    label: "Loja de roupas",
    names: ["Moda Areia Fina", "Boutique Maré Cheia"],
    floor: "madeira",
    wall: [0.93, 0.9, 0.88],
    accent: [0.15, 0.15, 0.17],
    depth: [8, 11],
    minWidth: 9,
    width: [9, 11.5],
    door: 1.8,
    vehicle: false,
    lamp: "painel",
    lampColor: NEUTRAL,
    items: [
      { id: "roupa-1", name: "Camiseta branca e bermuda jeans", price: 90, outfit: 1 },
      { id: "roupa-2", name: "Regata amarela e bermuda", price: 80, outfit: 2 },
      { id: "roupa-3", name: "Camisa manga longa e calça escura", price: 150, outfit: 3 },
      { id: "roupa-4", name: "Conjunto esportivo vermelho", price: 120, outfit: 4 },
      { id: "roupa-0", name: "Roupa de sempre (verde)", price: 40, outfit: 0 },
    ],
  },
  banco: {
    label: "Banco",
    names: ["Banco Maré Alta", "Banco Gaivota", "Banco Maré Alta"],
    floor: "porcelanato",
    wall: [0.9, 0.91, 0.93],
    accent: [0.1, 0.22, 0.45],
    depth: [10, 13],
    minWidth: 10,
    width: [10.5, 13.5],
    door: 1.8,
    vehicle: false,
    lamp: "painel",
    lampColor: NEUTRAL,
    items: [],
  },
  tiro: {
    label: "Clube de tiro",
    names: ["Clube de Tiro Alvo Certo"],
    floor: "cimento",
    wall: [0.72, 0.74, 0.72],
    accent: [0.75, 0.45, 0.1],
    depth: [8, 10],
    minWidth: 9,
    width: [9, 10.5],
    door: 1.6,
    vehicle: false,
    lamp: "tubo",
    lampColor: NEUTRAL,
    items: [
      { id: "municao", name: "Munição (2 pentes)", price: 45, ammo: 24 },
      { id: "caixa", name: "Caixa de munição (6 pentes)", price: 120, ammo: 72 },
      { id: "colete", name: "Colete", price: 180, armor: 100 },
    ],
  },
  bar: {
    label: "Bar",
    names: ["Boteco Pé na Areia", "Bar do Mirante", "Boteco Saideira"],
    floor: "ladrilho",
    wall: [0.88, 0.62, 0.38],
    accent: [0.35, 0.18, 0.08],
    depth: [8, 11],
    minWidth: 9,
    width: [9, 11],
    door: 1.8,
    vehicle: false,
    lamp: "pendente",
    lampColor: WARM,
    items: [
      { id: "refri", name: "Refrigerante", price: 6, health: 8 },
      { id: "coco", name: "Água de coco", price: 7, health: 10 },
      { id: "caldinho", name: "Caldinho de feijão", price: 12, health: 22 },
      { id: "batata", name: "Porção de batata frita", price: 25, health: 40 },
    ],
  },
  garagem: {
    label: "Garagem",
    names: ["Sua garagem", "Sua garagem"],
    floor: "cimento",
    wall: [0.82, 0.82, 0.8],
    accent: [0.2, 0.2, 0.22],
    depth: [7.5, 9],
    minWidth: 8,
    width: [7.4, 8],
    door: 3.0,
    vehicle: true,
    lamp: "tubo",
    lampColor: COOL,
    items: [],
  },
  oficina: {
    label: "Oficina",
    names: ["Auto Mecânica Pistão", "Oficina e Pintura Faísca"],
    floor: "cimento",
    wall: [0.8, 0.8, 0.76],
    accent: [0.85, 0.65, 0.1],
    depth: [9, 12],
    minWidth: 10,
    width: [10, 11.5],
    door: 3.4,
    vehicle: true,
    lamp: "tubo",
    lampColor: COOL,
    items: [{ id: "pintura", name: "Pintura nova (cor sorteada)", price: 120 }],
  },
  imovel: {
    label: "Imóvel",
    names: ["Quitinete da Ladeira", "Apartamento do Jardim", "Loft da Orla"],
    floor: "madeira",
    wall: [0.93, 0.88, 0.8],
    accent: [0.24, 0.32, 0.3],
    depth: [7.5, 9.5],
    minWidth: 7.6,
    width: [7.4, 8.6],
    door: 1.2,
    vehicle: false,
    lamp: "pendente",
    lampColor: WARM,
    items: [],
  },
};

/** Imóveis à venda (v0.20.0): do mais barato (no morro) ao mais caro (de frente para o mar). */
export const HOME_PRICES: readonly [number, number, number] = [1500, 6000, 18000];

/** Quantos de cada tipo, em que fileiras e para que lado a fachada pode olhar. */
const PLAN: ReadonlyArray<{ kind: PlaceKind; rows: RowKind[]; facing: -1 | 1 | 0; near?: [number, number] }> = [
  // perto de onde o jogador começa (orla, de frente para o mar)
  { kind: "lanchonete", rows: ["orla"], facing: -1, near: [-80, 30] },
  { kind: "banco", rows: ["orla"], facing: -1, near: [-140, 60] },
  { kind: "padaria", rows: ["orla"], facing: -1 },
  { kind: "farmacia", rows: ["orla"], facing: -1 },
  { kind: "roupas", rows: ["orla"], facing: -1 },
  { kind: "bar", rows: ["orla"], facing: 1 },
  { kind: "lanchonete", rows: ["comercial"], facing: 0 },
  { kind: "mercado", rows: ["comercial"], facing: 0 },
  { kind: "banco", rows: ["comercial"], facing: 0 },
  { kind: "roupas", rows: ["comercial"], facing: 0 },
  { kind: "tiro", rows: ["comercial", "residencial"], facing: 0 },
  { kind: "farmacia", rows: ["comercial", "residencial"], facing: 0 },
  { kind: "padaria", rows: ["residencial"], facing: 0 },
  { kind: "mercado", rows: ["residencial"], facing: 0 },
  { kind: "bar", rows: ["residencial"], facing: 0 },
  { kind: "banco", rows: ["residencial"], facing: 0 },
  { kind: "lanchonete", rows: ["encosta", "residencial"], facing: 0 },
  { kind: "padaria", rows: ["encosta"], facing: 0 },
  { kind: "bar", rows: ["encosta"], facing: 0 },
  // carros: só fachadas viradas para a calçada sem vagas (lado sul da rua)
  { kind: "garagem", rows: ["orla", "comercial"], facing: 1, near: [-120, 40] },
  { kind: "garagem", rows: ["residencial", "encosta"], facing: 1 },
  { kind: "oficina", rows: ["comercial", "residencial"], facing: 1 },
  { kind: "oficina", rows: ["residencial", "encosta"], facing: 1 },
  // imóveis à venda (v0.20.0), no fim da lista: as lojas de antes continuam nos mesmos prédios
  { kind: "imovel", rows: ["encosta"], facing: 0 },
  { kind: "imovel", rows: ["residencial"], facing: 0 },
  { kind: "imovel", rows: ["orla"], facing: -1 },
];

export const FLOOR_Y = 0.16;
const WALL = 0.2;
const GLASS = 0.16;
const MIN_GAP = 34;

/** Local (u, v) → mundo (x, z). */
export function toWorld(p: Pick<PlaceSpec, "facing" | "x0" | "x1" | "facadeZ">, u: number, v: number): [number, number] {
  return p.facing === -1 ? [p.x0 + u, p.facadeZ + v] : [p.x1 - u, p.facadeZ - v];
}

/** Mundo (x, z) → local (u, v). */
export function toLocal(p: Pick<PlaceSpec, "facing" | "x0" | "x1" | "facadeZ">, x: number, z: number): [number, number] {
  return p.facing === -1 ? [x - p.x0, z - p.facadeZ] : [p.x1 - x, p.facadeZ - z];
}

/** Giro local → giro no mundo (convenção do Babylon: +z aponta para (sen, cos)). */
export function worldYaw(p: Pick<PlaceSpec, "facing">, localYaw: number): number {
  return p.facing === -1 ? localYaw : localYaw + Math.PI;
}

/** O ponto do mundo está dentro da sala (com folga opcional)? */
export function insideRoom(p: PlaceSpec, x: number, z: number, margin = 0): boolean {
  const [u, v] = toLocal(p, x, z);
  const r = p.room;
  return u >= r.u0 + margin && u <= r.u1 - margin && v >= r.v0 + margin && v <= r.v1 - margin;
}

/** Retângulo ocupado por uma peça (no plano local). */
export function footprint(m: Pick<Module, "u" | "v" | "w" | "d" | "yaw">): { u0: number; u1: number; v0: number; v1: number } {
  const c = Math.abs(Math.cos(m.yaw));
  const s = Math.abs(Math.sin(m.yaw));
  const hu = (m.w * c + m.d * s) / 2;
  const hv = (m.w * s + m.d * c) / 2;
  return { u0: m.u - hu, u1: m.u + hu, v0: m.v - hv, v1: m.v + hv };
}

function isCorner(layout: OrlaLayout, b: BuildingSpec): boolean {
  const block = layout.blocks.find((bl) => b.rect.x0 >= bl.x0 - 0.01 && b.rect.x1 <= bl.x1 + 0.01 && b.rect.z0 >= bl.z0 - 0.01 && b.rect.z1 <= bl.z1 + 0.01);
  if (!block) return true;
  return Math.abs(b.rect.x0 - block.x0) < 0.01 || Math.abs(b.rect.x1 - block.x1) < 0.01;
}

/** Escolhe os prédios e monta todos os estabelecimentos da cidade. */
export function createPlaces(layout: OrlaLayout): PlaceSpec[] {
  const rng = createRng(layout.seed + 77);
  const rowKind = (i: number) => layout.rows[i]!.kind;
  const rowOf = (b: BuildingSpec) => layout.rows.findIndex((r) => b.rect.z0 >= r.blocks[0] - 0.01 && b.rect.z1 <= r.blocks[1] + 0.01);
  const candidates = layout.buildings.filter((b) => !b.pilotis && !isCorner(layout, b));
  const used = new Set<string>();
  const places: PlaceSpec[] = [];
  const nameUse = new Map<PlaceKind, number>();
  for (const plan of PLAN) {
    const info = KINDS[plan.kind];
    const ok = candidates.filter((b) => {
      if (used.has(b.id)) return false;
      const row = rowOf(b);
      if (row < 0 || !plan.rows.includes(rowKind(row))) return false;
      if (plan.facing !== 0 && b.facing !== plan.facing) return false;
      const w = b.rect.x1 - b.rect.x0;
      const d = b.rect.z1 - b.rect.z0;
      if (w < info.minWidth || d < info.depth[0] + 0.6) return false;
      if (plan.near) {
        const cx = (b.rect.x0 + b.rect.x1) / 2;
        if (cx < plan.near[0] || cx > plan.near[1]) return false;
      }
      return true;
    });
    if (!ok.length) continue;
    // o mais longe dos já escolhidos (e um pouco de sorteio para não ficar em fila)
    const center = (b: BuildingSpec) => [(b.rect.x0 + b.rect.x1) / 2, (b.rect.z0 + b.rect.z1) / 2] as const;
    let best: BuildingSpec | null = null;
    let bestScore = -Infinity;
    for (const b of ok) {
      const [cx, cz] = center(b);
      let dMin = 400;
      let dSame = 400;
      for (const p of places) {
        const dd = Math.hypot((p.x0 + p.x1) / 2 - cx, p.facadeZ - cz);
        dMin = Math.min(dMin, dd);
        if (p.kind === plan.kind) dSame = Math.min(dSame, dd);
      }
      const score = Math.min(dMin, MIN_GAP * 2) + Math.min(dSame, 250) * 0.4 + rng.next() * 12;
      if (score > bestScore) {
        bestScore = score;
        best = b;
      }
    }
    const b = best!;
    used.add(b.id);
    const n = nameUse.get(plan.kind) ?? 0;
    nameUse.set(plan.kind, n + 1);
    places.push(makePlace(layout, b, rowOf(b), plan.kind, info.names[n % info.names.length]!, places.length, rng));
  }
  return places;
}

function makePlace(layout: OrlaLayout, b: BuildingSpec, row: number, kind: PlaceKind, name: string, index: number, rng: Rng): PlaceSpec {
  const info = KINDS[kind];
  const bw = b.rect.x1 - b.rect.x0;
  const depth = b.rect.z1 - b.rect.z0;
  // a loja ocupa um trecho da fachada (a largura típica do tipo); o resto do térreo fica como era
  const width = Math.min(bw, rng.range(info.width[0], info.width[1]));
  const start = bw - width < 1.5 ? 0 : rng.range(0, bw - width);
  const ux0 = b.rect.x0 + start;
  const ux1 = ux0 + width;
  const roomDepth = Math.min(depth - 0.4, rng.range(info.depth[0], info.depth[1]));
  const h = b.groundFloorHeight - 0.1;
  const room = { u0: WALL, u1: width - WALL, v0: GLASS, v1: roomDepth - WALL / 2, h };
  const doorW = info.door;
  const W = room.u1 - room.u0;
  const doorU = room.u0 + W / 2 + (info.vehicle ? 0 : rng.range(-0.15, 0.15) * Math.max(0, W - 7));
  const p: PlaceSpec = {
    id: `loja-${index}`,
    kind,
    name,
    label: info.label,
    buildingId: b.id,
    row,
    facing: b.facing,
    facadeZ: b.facing === -1 ? b.rect.z0 : b.rect.z1,
    x0: ux0,
    x1: ux1,
    building: { ...b.rect },
    width,
    depth,
    groundHeight: b.groundFloorHeight,
    floorY: FLOOR_Y,
    room,
    door: { u: doorU, w: doorW, h: info.vehicle ? Math.min(2.7, h - 0.5) : 2.5, rollUp: info.vehicle },
    floor: info.floor,
    wall: info.wall,
    accent: info.accent,
    lamp: { style: info.lamp, color: info.lampColor, spots: [] },
    modules: [],
    service: null,
    clerk: null,
    carSpot: null,
    browse: [],
    seats: [],
    items: info.items,
    vehicle: info.vehicle,
    seed: layout.seed * 31 + index * 101,
  };
  if (kind === "imovel") {
    const tier = (KINDS.imovel.names.indexOf(name) % 3) as 0 | 1 | 2;
    p.home = { price: HOME_PRICES[tier], tier, bed: { u: 0, v: 0, yaw: 0 }, stash: { u: 0, v: 0, yaw: 0 } };
  }
  furnish(p, rng);
  return p;
}

// ---------------------------------------------------------------------------
// Mobília

/** Ajudante de mobília: só aceita peças dentro da sala e fora das áreas livres. */
class Furnisher {
  readonly clear: Array<{ u0: number; u1: number; v0: number; v1: number }> = [];
  constructor(
    readonly p: PlaceSpec,
    readonly rng: Rng,
  ) {}

  get r() {
    return this.p.room;
  }

  /** Área que precisa ficar livre (passagem, lugar do carro...). */
  keep(u0: number, u1: number, v0: number, v1: number): void {
    this.clear.push({ u0, u1, v0, v1 });
  }

  fits(m: Pick<Module, "u" | "v" | "w" | "d" | "yaw">, ignoreSolids = false): boolean {
    const f = footprint(m);
    const r = this.r;
    const eps = 0.02;
    if (f.u0 < r.u0 - eps || f.u1 > r.u1 + eps || f.v0 < r.v0 - eps || f.v1 > r.v1 + eps) return false;
    const hit = (a: typeof f) => f.u0 < a.u1 - eps && a.u0 < f.u1 - eps && f.v0 < a.v1 - eps && a.v0 < f.v1 - eps;
    if (this.clear.some(hit)) return false;
    if (!ignoreSolids && this.p.modules.some((o) => o.y < 0.5 && hit(footprint(o)))) return false;
    return true;
  }

  add(type: ModuleType, u: number, v: number, w: number, d: number, h: number, yaw = 0, o: { y?: number; solid?: boolean; variant?: number; force?: boolean } = {}): Module | null {
    const m: Module = { type, u, v, y: o.y ?? 0, w, d, h, yaw, solid: o.solid ?? true, variant: o.variant ?? 0 };
    if (!o.force && !this.fits(m, (o.y ?? 0) >= 0.5)) return null;
    this.p.modules.push(m);
    return m;
  }

  /** Prateleira encostada numa parede ("left" = u0, "right" = u1, "back" = v1), de `a` até `b`. */
  wallShelf(side: "left" | "right" | "back", a: number, b: number, depth: number, h: number, variant: number, type: ModuleType = "shelfWall"): Module | null {
    const r = this.r;
    const len = b - a;
    if (len < 0.8) return null;
    if (side === "back") return this.add(type, (a + b) / 2, r.v1 - depth / 2, len, depth, h, Math.PI, { variant });
    if (side === "left") return this.add(type, r.u0 + depth / 2, (a + b) / 2, len, depth, h, Math.PI / 2, { variant });
    return this.add(type, r.u1 - depth / 2, (a + b) / 2, len, depth, h, -Math.PI / 2, { variant });
  }

  /** Mesa com cadeiras (2 ou 4) e os lugares de sentar. */
  table(u: number, v: number, chairs: 2 | 4): boolean {
    const span = chairs === 4 ? 1.9 : 1.0;
    if (!this.fits({ u, v, w: span, d: 1.9, yaw: 0 })) return false;
    this.add("table", u, v, 0.75, 0.75, 0.76, 0, { force: true });
    const seat = (du: number, dv: number, yaw: number) => {
      this.add("chair", u + du, v + dv, 0.44, 0.44, 0.9, yaw, { force: true, solid: false });
      this.p.seats.push({ u: u + du, v: v + dv, yaw });
    };
    seat(0, -0.62, 0);
    seat(0, 0.62, Math.PI);
    if (chairs === 4) {
      seat(-0.62, 0, Math.PI / 2);
      seat(0.62, 0, -Math.PI / 2);
    }
    return true;
  }

  lamps(spacing: number): void {
    const r = this.r;
    const nu = Math.max(1, Math.round((r.u1 - r.u0) / spacing));
    const nv = Math.max(1, Math.round((r.v1 - r.v0) / spacing));
    for (let i = 0; i < nu; i++) {
      for (let j = 0; j < nv; j++) {
        this.p.lamp.spots.push({ u: r.u0 + ((i + 0.5) / nu) * (r.u1 - r.u0), v: r.v0 + ((j + 0.5) / nv) * (r.v1 - r.v0) });
      }
    }
  }
}

function furnish(p: PlaceSpec, rng: Rng): void {
  const f = new Furnisher(p, rng);
  const r = p.room;
  const W = r.u1 - r.u0;
  const D = r.v1 - r.v0;
  const uc = (r.u0 + r.u1) / 2;
  // passagem da porta até o meio da sala
  const du = p.door.u;
  const half = p.door.w / 2;
  if (!p.vehicle) f.keep(du - half - 0.25, du + half + 0.25, r.v0, r.v0 + 1.6);

  switch (p.kind) {
    case "padaria": {
      const cv = r.v0 + D * 0.56;
      const cw = Math.min(W - 2.6, 5.6);
      f.add("display", uc, cv, cw, 0.8, 1.32, Math.PI, { variant: 0 });
      f.add("register", uc + cw / 2 - 0.45, cv, 0.4, 0.35, 0.3, Math.PI, { y: 1.32, solid: false });
      p.service = { u: uc, v: cv - 0.95, yaw: 0 };
      p.clerk = { u: uc, v: cv + 0.9, yaw: Math.PI };
      f.keep(uc - 1, uc + 1, cv - 1.5, cv - 0.4);
      f.add("backCounter", uc, r.v1 - 0.32, W - 0.6, 0.64, 0.92, Math.PI);
      f.add("shelfWall", uc, r.v1 - 0.2, W - 1.0, 0.4, 0.95, Math.PI, { y: 1.3, solid: false, variant: 1 });
      f.add("coffee", r.u0 + 1.0, r.v1 - 0.32, 0.6, 0.5, 0.6, Math.PI, { y: 0.92, solid: false });
      f.add("fridge", r.u1 - 0.38, r.v0 + 1.5, 1.4, 0.72, 2.0, -Math.PI / 2, { variant: 0 });
      f.add("board", r.u0 + 0.03, cv - 0.2, 1.6, 0.06, 1.0, Math.PI / 2, { y: 1.55, solid: false, variant: 0 });
      for (const tu of [r.u0 + 0.95, r.u0 + 2.6]) f.table(tu, r.v0 + 1.35, 2);
      f.lamps(2.6);
      p.browse.push({ u: uc - 1.2, v: cv - 1.0, yaw: 0 }, { u: r.u1 - 1.3, v: r.v0 + 1.5, yaw: Math.PI / 2 });
      break;
    }
    case "lanchonete": {
      const cv = r.v0 + D * 0.55;
      const cu1 = r.u1 - 1.3;
      const cw = cu1 - r.u0;
      f.add("counter", r.u0 + cw / 2, cv, cw, 0.7, 1.05, Math.PI, { variant: 1 });
      f.add("register", r.u0 + 0.7, cv, 0.4, 0.35, 0.3, Math.PI, { y: 1.05, solid: false });
      const su = Math.min(uc, cu1 - 1.2);
      p.service = { u: su, v: cv - 0.9, yaw: 0 };
      p.clerk = { u: su, v: cv + 0.85, yaw: Math.PI };
      f.keep(su - 0.5, su + 0.5, cv - 1.4, cv - 0.35);
      for (let u = r.u0 + 0.7; u < cu1 - 0.3; u += 0.85) {
        if (Math.abs(u - su) < 0.7) continue;
        f.add("stool", u, cv - 0.72, 0.38, 0.38, 0.75, 0, { solid: false });
        p.seats.push({ u, v: cv - 0.72, yaw: 0 });
      }
      f.add("backCounter", uc - 0.6, r.v1 - 0.32, W - 2.2, 0.64, 0.92, Math.PI);
      f.add("griddle", uc - 1.4, r.v1 - 0.34, 1.1, 0.55, 0.12, Math.PI, { y: 0.92, solid: false });
      f.add("fridge", r.u1 - 0.42, r.v1 - 0.8, 1.4, 0.72, 2.0, -Math.PI / 2, { variant: 1 });
      f.add("board", uc - 0.6, r.v1 - 0.03, Math.min(3.2, W - 3), 0.06, 0.9, Math.PI, { y: 1.65, solid: false, variant: 1 });
      f.table(r.u1 - 1.6, r.v0 + 1.4, 2);
      f.table(r.u0 + 1.2, r.v0 + 1.4, 2);
      f.lamps(2.5);
      p.browse.push({ u: r.u1 - 0.9, v: cv, yaw: Math.PI / 2 });
      break;
    }
    case "mercado": {
      // caixa perto da entrada, gôndolas no meio, prateleiras nas paredes e geladeiras no fundo
      const ku = r.u1 - 1.45;
      f.add("counter", ku, r.v0 + 2.2, 1.7, 0.7, 0.9, -Math.PI / 2, { variant: 2 });
      f.add("register", ku, r.v0 + 1.7, 0.4, 0.35, 0.3, -Math.PI / 2, { y: 0.9, solid: false });
      p.clerk = { u: ku + 0.8, v: r.v0 + 2.2, yaw: -Math.PI / 2 };
      p.service = { u: ku - 0.85, v: r.v0 + 2.0, yaw: Math.PI / 2 };
      f.keep(ku - 1.3, ku - 0.35, r.v0 + 1.2, r.v0 + 3.0);
      f.keep(r.u0, r.u1, r.v0 + 3.2, r.v0 + 4.4);
      f.keep(r.u0, r.u1, r.v1 - 2.3, r.v1 - 0.95);
      const g0 = r.v0 + 4.6;
      const g1 = r.v1 - 2.5;
      const n = Math.max(1, Math.floor((W - 2.4) / 2.5));
      for (let i = 0; i < n; i++) {
        const gu = r.u0 + 1.2 + (i + 0.5) * ((W - 2.4) / n);
        if (g1 - g0 > 1.5) f.add("gondola", gu, (g0 + g1) / 2, g1 - g0, 0.9, 1.7, Math.PI / 2, { variant: 2 + (i % 3) });
        p.browse.push({ u: gu + 1.15, v: (g0 + g1) / 2, yaw: -Math.PI / 2 });
      }
      f.wallShelf("left", r.v0 + 1.8, r.v1 - 1.0, 0.5, 2.0, 5);
      const nf = Math.max(1, Math.floor((W - 1.6) / 0.85));
      for (let i = 0; i < nf; i++) f.add("fridge", r.u0 + 0.9 + i * 0.85 + 0.42, r.v1 - 0.38, 0.84, 0.72, 2.0, Math.PI, { variant: i % 2 });
      f.lamps(2.4);
      break;
    }
    case "farmacia": {
      const cv = r.v0 + D * 0.62;
      const cu1 = r.u1 - 1.3;
      f.add("counter", (r.u0 + cu1) / 2, cv, cu1 - r.u0, 0.7, 1.0, Math.PI, { variant: 3 });
      f.add("register", r.u0 + 0.8, cv, 0.4, 0.35, 0.3, Math.PI, { y: 1.0, solid: false });
      const su = Math.min(uc, cu1 - 1.2);
      p.service = { u: su, v: cv - 0.9, yaw: 0 };
      p.clerk = { u: su, v: cv + 0.85, yaw: Math.PI };
      f.keep(su - 0.6, su + 0.6, cv - 1.4, cv - 0.35);
      f.wallShelf("back", r.u0 + 0.2, r.u1 - 0.2, 0.42, 2.2, 6);
      f.wallShelf("left", r.v0 + 0.9, cv - 0.6, 0.42, 2.0, 6);
      f.wallShelf("right", r.v0 + 0.9, cv - 0.6, 0.42, 2.0, 7);
      if (W >= 8) f.add("gondola", uc, r.v0 + 2.3, 1.8, 0.8, 1.3, 0, { variant: 7 });
      f.lamps(2.4);
      p.browse.push({ u: r.u0 + 1.1, v: r.v0 + 2.0, yaw: -Math.PI / 2 }, { u: r.u1 - 1.1, v: r.v0 + 2.6, yaw: Math.PI / 2 });
      break;
    }
    case "roupas": {
      const cv = r.v1 - 1.6;
      f.add("counter", r.u0 + 1.3, cv, 1.8, 0.65, 1.0, Math.PI, { variant: 4 });
      f.add("register", r.u0 + 0.8, cv, 0.4, 0.35, 0.3, Math.PI, { y: 1.0, solid: false });
      p.service = { u: r.u0 + 1.4, v: cv - 0.9, yaw: 0 };
      p.clerk = { u: r.u0 + 1.4, v: cv + 0.8, yaw: Math.PI };
      f.keep(r.u0 + 0.6, r.u0 + 2.2, cv - 1.4, cv - 0.35);
      f.keep(r.u0 + 0.2, r.u0 + 2.6, cv + 0.32, r.v1);
      f.add("fitting", r.u1 - 0.75, r.v1 - 0.75, 1.3, 1.3, 2.2, Math.PI);
      f.add("mirror", r.u1 - 0.03, r.v0 + D * 0.45, 0.8, 0.05, 1.8, -Math.PI / 2, { y: 0.15, solid: false });
      f.wallShelf("left", r.v0 + 0.8, cv - 1.6, 0.45, 2.1, 8);
      const rv = [r.v0 + 2.4, r.v0 + 4.3];
      for (const v of rv) {
        for (const u of [uc - 1.0, uc + 1.4]) {
          if (f.add("rack", u, v, 1.3, 0.55, 1.55, 0, { variant: rng.int(0, 3) })) p.browse.push({ u, v: v - 0.75, yaw: 0 });
        }
      }
      f.add("plant", r.u0 + 0.4, r.v0 + 0.45, 0.5, 0.5, 1.2, 0);
      f.lamps(2.3);
      break;
    }
    case "banco": {
      const cv = r.v0 + D * 0.6;
      f.add("bankCounter", uc, cv, W, 0.75, 1.1, Math.PI);
      const windows = W >= 11 ? 3 : 2;
      const wins: number[] = [];
      for (let i = 0; i < windows; i++) wins.push(r.u0 + ((i + 0.5) / windows) * W);
      const mid = wins[Math.floor(windows / 2)]!;
      p.service = { u: mid, v: cv - 0.9, yaw: 0 };
      p.clerk = { u: mid, v: cv + 0.8, yaw: Math.PI };
      f.keep(mid - 0.7, mid + 0.7, cv - 1.5, cv - 0.38);
      // fila com postes e fita, caixas eletrônicos e espera
      f.add("queue", mid, cv - 2.3, 0.9, 1.8, 0.95, 0, { solid: false });
      f.add("atm", r.u0 + 0.38, r.v0 + 1.4, 0.75, 0.6, 1.75, Math.PI / 2);
      f.add("atm", r.u0 + 0.38, r.v0 + 2.4, 0.75, 0.6, 1.75, Math.PI / 2);
      f.add("bench", r.u1 - 0.4, r.v0 + 2.2, 1.8, 0.55, 0.85, -Math.PI / 2);
      p.seats.push({ u: r.u1 - 0.6, v: r.v0 + 1.8, yaw: -Math.PI / 2 }, { u: r.u1 - 0.6, v: r.v0 + 2.6, yaw: -Math.PI / 2 });
      f.add("vault", uc, r.v1 - 0.06, 2.0, 0.12, 2.0, Math.PI, { y: 0.2, solid: false });
      f.add("board", r.u1 - 0.03, cv - 1.5, 1.3, 0.05, 0.9, -Math.PI / 2, { y: 1.5, solid: false, variant: 2 });
      f.add("plant", r.u0 + 0.4, cv - 0.8, 0.5, 0.5, 1.3, 0);
      f.add("plant", r.u1 - 0.4, r.v0 + 0.5, 0.5, 0.5, 1.3, 0);
      f.lamps(2.6);
      p.browse.push({ u: r.u0 + 1.15, v: r.v0 + 1.4, yaw: -Math.PI / 2 }, { u: wins[0]!, v: cv - 0.9, yaw: 0 });
      break;
    }
    case "tiro": {
      const cv = r.v0 + D * 0.55;
      const cu1 = r.u1 - 1.3;
      f.add("gunCase", (r.u0 + cu1) / 2, cv, cu1 - r.u0, 0.7, 1.02, Math.PI);
      const su = Math.min(uc, cu1 - 1.2);
      p.service = { u: su, v: cv - 0.9, yaw: 0 };
      p.clerk = { u: su, v: cv + 0.85, yaw: Math.PI };
      f.keep(su - 0.6, su + 0.6, cv - 1.4, cv - 0.35);
      f.add("targets", uc, r.v1 - 0.03, Math.min(W - 1, 4.2), 0.05, 1.4, Math.PI, { y: 1.0, solid: false });
      f.wallShelf("back", r.u0 + 0.3, r.u0 + 2.3, 0.45, 2.0, 9, "boxes");
      f.add("bench", r.u0 + 0.35, r.v0 + 2.0, 1.6, 0.5, 0.48, Math.PI / 2);
      f.add("board", r.u1 - 0.03, r.v0 + 2.0, 1.2, 0.05, 0.9, -Math.PI / 2, { y: 1.4, solid: false, variant: 3 });
      f.lamps(2.5);
      p.browse.push({ u: r.u0 + 1.0, v: r.v0 + 3.0, yaw: Math.PI });
      break;
    }
    case "bar": {
      // balcão ao longo da parede direita, garrafas atrás, mesas do outro lado
      const bu = r.u1 - 1.55;
      const bv0 = r.v0 + 2.2;
      const bv1 = r.v1 - 1.1;
      f.add("counter", bu, (bv0 + bv1) / 2, bv1 - bv0, 0.62, 1.08, -Math.PI / 2, { variant: 5 });
      f.add("bottles", r.u1 - 0.18, (bv0 + bv1) / 2, bv1 - bv0, 0.3, 1.2, -Math.PI / 2, { y: 1.1, solid: false });
      f.add("backCounter", r.u1 - 0.3, (bv0 + bv1) / 2, bv1 - bv0, 0.55, 0.92, -Math.PI / 2);
      const sv = (bv0 + bv1) / 2;
      p.service = { u: bu - 0.85, v: sv, yaw: Math.PI / 2 };
      p.clerk = { u: bu + 0.8, v: sv, yaw: -Math.PI / 2 };
      f.keep(bu - 1.3, bu - 0.3, sv - 0.55, sv + 0.55);
      for (let v = bv0 + 0.4; v < bv1 - 0.2; v += 0.8) {
        if (Math.abs(v - sv) < 0.6) continue;
        f.add("stool", bu - 0.7, v, 0.38, 0.38, 0.75, Math.PI / 2, { solid: false });
        p.seats.push({ u: bu - 0.7, v, yaw: Math.PI / 2 });
      }
      f.add("fridge", r.u0 + 0.4, r.v1 - 0.8, 1.4, 0.72, 2.0, Math.PI / 2, { variant: 1 });
      f.add("tv", r.u0 + 0.05, r.v0 + D * 0.45, 1.3, 0.08, 0.78, Math.PI / 2, { y: 1.9, solid: false });
      const tu = r.u0 + 1.35;
      for (const tv of [r.v0 + 1.6, r.v0 + 3.6, r.v0 + 5.6]) if (tv < r.v1 - 1.6) f.table(tu, tv, W >= 10 ? 4 : 2);
      f.add("board", r.u0 + 0.03, r.v1 - 2.4, 1.0, 0.05, 1.2, Math.PI / 2, { y: 1.4, solid: false, variant: 4 });
      f.lamps(2.2);
      break;
    }
    case "garagem": {
      const cw = 2.7;
      const cd = Math.min(5.4, D - 1.4);
      p.carSpot = { u: uc, v: r.v0 + 0.3 + cd / 2, w: cw, d: cd };
      f.keep(uc - cw / 2 - 0.3, uc + cw / 2 + 0.3, r.v0, r.v1);
      f.add("workbench", r.u0 + 0.35, r.v0 + D * 0.55, 1.8, 0.65, 0.9, Math.PI / 2);
      f.add("toolboard", r.u0 + 0.03, r.v0 + D * 0.55, 1.6, 0.04, 1.0, Math.PI / 2, { y: 1.15, solid: false });
      f.wallShelf("right", r.v0 + 1.0, r.v0 + 3.2, 0.5, 2.1, 10, "boxes");
      f.add("tires", r.u1 - 0.45, r.v1 - 0.6, 0.7, 0.7, 1.0, 0);
      f.add("drum", r.u0 + 0.4, r.v1 - 0.45, 0.6, 0.6, 0.9, 0);
      f.lamps(2.6);
      break;
    }
    case "oficina": {
      const cw = 3.0;
      const cd = Math.min(5.6, D - 2.2);
      p.carSpot = { u: uc, v: r.v0 + 0.6 + cd / 2, w: cw, d: cd };
      f.keep(uc - cw / 2 - 0.2, uc + cw / 2 + 0.2, r.v0, r.v0 + 0.6 + cd);
      // elevador: duas colunas dos lados da vaga
      for (const s of [-1, 1]) f.add("lift", uc + s * (cw / 2 + 0.38), p.carSpot.v, 0.42, 0.55, 3.0, 0, { force: true });
      f.add("workbench", r.u0 + 0.35, r.v0 + D * 0.5, 2.0, 0.65, 0.9, Math.PI / 2);
      f.add("toolboard", r.u0 + 0.03, r.v0 + D * 0.5, 1.8, 0.04, 1.0, Math.PI / 2, { y: 1.15, solid: false });
      f.add("tires", r.u1 - 0.45, r.v0 + 1.2, 0.7, 0.7, 1.2, 0);
      f.add("tires", r.u1 - 0.45, r.v0 + 2.1, 0.7, 0.7, 0.8, 0);
      f.add("drum", r.u1 - 0.4, r.v1 - 0.5, 0.6, 0.6, 0.9, 0);
      f.add("drum", r.u1 - 1.1, r.v1 - 0.45, 0.6, 0.6, 0.9, 0);
      f.add("counter", r.u0 + 1.2, r.v1 - 0.9, 1.6, 0.6, 1.0, Math.PI, { variant: 6 });
      p.service = { u: uc, v: p.carSpot.v + cd / 2 + 0.6, yaw: Math.PI };
      p.clerk = { u: uc + cw / 2 - 0.2, v: p.carSpot.v - cd / 4, yaw: -Math.PI / 2 };
      f.add("board", r.u1 - 0.03, r.v0 + D * 0.55, 1.2, 0.05, 0.9, -Math.PI / 2, { y: 1.5, solid: false, variant: 5 });
      f.lamps(2.6);
      break;
    }
    case "imovel": {
      // um cômodo só: cama e armário de armas no fundo, guarda-roupa e TV num lado,
      // cozinha no outro, sofá no meio; cortinas atrás do vidro
      const tier = p.home!.tier;
      const s = p.door.u > uc ? -1 : 1; // a cama vai para o lado mais longe da porta
      const e = (x: number) => (s < 0 ? r.u0 + x : r.u1 - x); // medida a partir da parede da cama
      const k = (x: number) => (s < 0 ? r.u1 - x : r.u0 + x); // a partir da parede da cozinha
      const faceIn = s < 0 ? Math.PI / 2 : -Math.PI / 2; // de costas para a parede da cama
      const bedW = tier === 0 ? 1.0 : 1.5;
      f.add("bed", e(0.2 + bedW / 2), r.v1 - 1.05, bedW, 2.0, 0.55, Math.PI, { variant: tier });
      p.home!.bed = { u: e(0.2 + bedW + 0.45), v: r.v1 - 1.2, yaw: -faceIn };
      f.keep(Math.min(e(0.25 + bedW), e(1.05 + bedW)), Math.max(e(0.25 + bedW), e(1.05 + bedW)), r.v1 - 1.7, r.v1 - 0.7);
      // armário de armas (o "cofre" do esconderijo) na parede do fundo, ao lado da cama
      const gunU = e(bedW + 1.6);
      f.add("gunCase", gunU, r.v1 - 0.25, 0.9, 0.45, 1.9, Math.PI, { variant: 1 });
      p.home!.stash = { u: gunU, v: r.v1 - 1.0, yaw: 0 };
      f.keep(gunU - 0.45, gunU + 0.45, r.v1 - 1.45, r.v1 - 0.5);
      // guarda-roupa na parede da cama, na frente dela
      f.add("wardrobe", e(0.32), r.v1 - 2.9, 1.3, 0.6, 2.1, faceIn, { variant: tier });
      // cozinha na outra parede: balcão com fogão e pia, e a geladeira
      f.add("stove", k(0.32), r.v1 - 1.1, 1.6, 0.62, 0.92, -faceIn, { variant: tier });
      f.add("fridge", k(0.38), r.v1 - 2.35, 0.8, 0.72, 1.8, -faceIn, { variant: 2 });
      // sala: televisão na parede da cama, sofá de frente para ela e tapete no meio
      const tvV = r.v0 + D * 0.36;
      f.add("tv", e(0.05), tvV, 1.1, 0.08, 0.66, faceIn, { y: 1.0, solid: false, force: true });
      f.add("sofa", e(2.3), tvV, 1.9, 0.85, 0.85, -faceIn, { variant: tier });
      if (tier > 0) f.table(k(1.9), r.v0 + D * 0.46, 2);
      p.seats.length = 0; // casa do jogador: ninguém aparece sentado à mesa
      f.add("plant", k(0.45), r.v0 + 0.6, 0.5, 0.5, 1.2, 0, { variant: 1 });
      f.add("rug", e(1.2), tvV, 1.6, 1.3, 0.01, faceIn, { solid: false, force: true, variant: tier });
      // cortinas atrás da vitrine (de fora não dá para ver quem está dentro)
      const dl = p.door.u - p.door.w / 2;
      const dr = p.door.u + p.door.w / 2;
      for (const [a, b] of [[r.u0, dl - 0.1], [dr + 0.1, r.u1]] as const) {
        if (b - a > 0.4) f.add("curtain", (a + b) / 2, r.v0 + 0.06, b - a, 0.06, 2.4, 0, { solid: false, force: true, variant: tier });
      }
      f.lamps(2.6);
      break;
    }
  }
}

/** Ponto do mundo onde o jogador fica para usar o atendimento. */
export function serviceWorld(p: PlaceSpec): { x: number; z: number } | null {
  if (!p.service) return null;
  const [x, z] = toWorld(p, p.service.u, p.service.v);
  return { x, z };
}

/** Centro da porta, no lado de fora da vitrine. */
export function doorWorld(p: PlaceSpec, out = 0.6): { x: number; z: number } {
  const [x, z] = toWorld(p, p.door.u, -out);
  return { x, z };
}
