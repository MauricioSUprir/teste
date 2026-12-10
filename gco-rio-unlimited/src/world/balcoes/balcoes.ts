import { AVENUE_NAME, type OrlaLayout } from "../orla/layout";
import { KINDS, type PlaceSpec, type ShopItem, doorWorld } from "../places/places";
import type { BalcaoShop, Lot } from "../regiao/bairros";
import { DISTRICTS, LARGOS, districtY } from "../regiao/plano";
import type { PolePoint } from "../regiao/postes";
import type { RegionNetwork } from "../regiao/rede";

/**
 * Comércio de balcão (v0.17.0). Função pura: a partir dos lotes dos bairros,
 * da orla e da rede de ruas, diz onde ficam
 *
 * - as lojas de balcão dos bairros novos (bar, lanchonete, mercadinho,
 *   farmácia, lotérica e caça e pesca): compra pela calçada, com o atendente
 *   atrás do balcão; a lotérica faz saque e depósito;
 * - os caixas eletrônicos 24h: na fachada das lotéricas e dos mercadinhos e
 *   em cabines na calçada da avenida da orla;
 * - os ambulantes com carrinho: no calçadão da orla e nas praças do Centro
 *   Antigo e da Vila Aurora.
 *
 * Todo balcão (menos o caixa eletrônico) pode ser assaltado como as lojas:
 * mira no atendente até ele entregar o dinheiro. Nomes fictícios.
 */

export type CounterKind = BalcaoShop | "ambulante" | "atm";

/** Ponto com altura e para onde olha (yaw do Babylon: frente = (sin, cos)). */
export interface CounterSpot {
  x: number;
  y: number;
  z: number;
  yaw: number;
}

export interface Counter {
  id: string;
  name: string;
  kind: CounterKind;
  /** Como o aviso chama o lugar ("bar", "carrinho de pipoca", "caixa eletrônico"). */
  label: string;
  district: string;
  /** Onde o jogador fica para comprar (no chão da calçada). */
  x: number;
  y: number;
  z: number;
  /** Raio do aviso (m). */
  radius: number;
  /** O objeto do balcão (carrinho, cabine do caixa): centro no chão e a frente, virada para quem compra. */
  at: CounterSpot;
  /** Atendente (null no caixa eletrônico). */
  clerk: CounterSpot | null;
  /** Clientes parados no balcão (de pé, conversando). */
  customers: CounterSpot[];
  items: readonly ShopItem[];
  /** Abre o painel do banco (saque e depósito): lotérica e caixa eletrônico. */
  bank: boolean;
  /** Ambulante: o tipo do carrinho. */
  cart?: CartType;
}

/** Medidas da loja de balcão no referencial do lote (frente em +z, na fachada). */
export const BALCAO = {
  /** Fundo da parte aberta, atrás da fachada (m). */
  room: 3.4,
  /** Largura dos pilares de cada lado da abertura. */
  pier: 1.4,
  /** Altura da abertura (até a verga). */
  openH: 3.0,
  /** Balcão: recuo da frente em relação à fachada, profundidade e altura. */
  counterIn: 0.08,
  counterD: 0.62,
  counterH: 1.12,
  /** Atendente: distância atrás da fachada. */
  clerkIn: 1.3,
  /** Quem compra: distância na frente da fachada (na calçada). */
  serviceOut: 0.8,
} as const;

/** Altura do piso da calçada da orla (e do calçadão). */
const ORLA_Y = 0.15;

/** Ponto do lote (lx, lz) no mundo. */
export function lotPoint(l: Lot, lx: number, lz: number): [number, number] {
  const c = Math.cos(l.yaw);
  const s = Math.sin(l.yaw);
  return [l.x + c * lx + s * lz, l.z - s * lx + c * lz];
}

const LABEL: Record<BalcaoShop, string> = {
  bar: "bar",
  lanchonete: "lanchonete",
  mercado: "mercadinho",
  farmacia: "farmácia",
  loterica: "lotérica",
  tiro: "loja de caça e pesca",
};

/** O que cada loja de balcão vende (as mesmas coisas das lojas da cidade). */
function shopItems(shop: BalcaoShop): readonly ShopItem[] {
  return shop === "loterica" ? [] : KINDS[shop].items;
}

/** Lojas de balcão dos bairros (lotes "balcao") e o caixa 24h na fachada das lotéricas e mercadinhos. */
export function districtCounters(lots: readonly Lot[]): Counter[] {
  const out: Counter[] = [];
  for (const l of lots) {
    const shop = l.site?.shop;
    if (l.kind !== "balcao" || !shop) continue;
    const hd = l.d / 2;
    const hw = l.w / 2;
    const id = `balcao-${slug(l.site!.name)}`;
    const [sx, sz] = lotPoint(l, 0, hd + BALCAO.serviceOut);
    const [cx, cz] = lotPoint(l, 0, hd - BALCAO.clerkIn);
    const [ax, az] = lotPoint(l, 0, hd - BALCAO.counterIn - BALCAO.counterD / 2);
    const customers: CounterSpot[] = [];
    // no bar e na lanchonete, alguém encostado no balcão, do lado de fora
    if (shop === "bar" || shop === "lanchonete") {
      const side = l.seed % 2 ? 1 : -1;
      const [qx, qz] = lotPoint(l, side * 1.9, hd + 0.5);
      customers.push({ x: qx, y: l.y, z: qz, yaw: l.yaw + Math.PI });
    }
    out.push({
      id,
      name: l.site!.name,
      kind: shop,
      label: LABEL[shop],
      district: l.district,
      x: sx,
      y: l.y,
      z: sz,
      radius: 1.8,
      at: { x: ax, y: l.y, z: az, yaw: l.yaw },
      clerk: { x: cx, y: l.y, z: cz, yaw: l.yaw },
      customers,
      items: shopItems(shop),
      bank: shop === "loterica",
    });
    if (shop === "loterica" || shop === "mercado") {
      // caixa eletrônico embutido no pilar da esquerda (olhando de fora)
      const lx = -(hw - BALCAO.pier / 2);
      const [px, pz] = lotPoint(l, lx, hd + 0.7);
      const [bx, bz] = lotPoint(l, lx, hd);
      out.push(atm(`${id}-24h`, `Caixa 24h · ${l.site!.name}`, l.district, { x: px, y: l.y, z: pz }, { x: bx, y: l.y, z: bz, yaw: l.yaw }));
    }
  }
  return out;
}

function atm(id: string, name: string, district: string, p: { x: number; y: number; z: number }, at: CounterSpot): Counter {
  return { id, name, kind: "atm", label: "caixa eletrônico", district, ...p, radius: 1.3, at, clerk: null, customers: [], items: [], bank: true };
}

/** Quantas cabines de caixa eletrônico ficam na calçada da avenida da orla. */
export const ORLA_ATMS = 4;

/**
 * Cabines de caixa eletrônico na calçada da avenida da orla, encostadas nos
 * prédios da primeira fileira, longe das portas das lojas e das esquinas.
 */
export function orlaAtms(layout: OrlaLayout, places: readonly PlaceSpec[]): Counter[] {
  const s = layout.strips;
  const wallZ = s.sidewalkCity[1];
  const doors = places.map((p) => doorWorld(p, 0.5));
  const cands: number[] = [];
  for (const b of layout.blocks) {
    if (b.row !== 0) continue;
    for (const x of [b.x0 + 4, b.x1 - 4, (b.x0 + b.x1) / 2]) {
      if (doors.some((d) => Math.abs(d.z - wallZ) < 6 && Math.abs(d.x - x) < 5)) continue;
      cands.push(x);
    }
  }
  cands.sort((a, b) => a - b);
  const out: Counter[] = [];
  if (!cands.length) return out;
  // espalhadas ao longo da avenida
  for (let i = 0; i < ORLA_ATMS; i++) {
    const want = layout.bounds.x0 + ((i + 0.5) / ORLA_ATMS) * (layout.bounds.x1 - layout.bounds.x0);
    let best = cands[0]!;
    for (const x of cands) if (Math.abs(x - want) < Math.abs(best - want)) best = x;
    if (out.some((c) => Math.abs(c.at.x - best) < 20)) continue;
    // o nome diz a esquina mais perto (são quatro na mesma avenida)
    let street = "";
    let sd = Infinity;
    layout.crossStreets.forEach((st, k) => {
      const d = Math.abs((st.x0 + st.x1) / 2 - best);
      if (d < sd) {
        sd = d;
        street = layout.crossStreetNames[k] ?? "";
      }
    });
    out.push(atm(`atm-orla-${i + 1}`, `Caixa 24h · ${AVENUE_NAME}${street ? `, perto da ${street}` : ` nº ${i + 1}`}`, "orla", { x: best, y: ORLA_Y, z: wallZ - 1.55 }, { x: best, y: ORLA_Y, z: wallZ - 0.45, yaw: Math.PI }));
  }
  return out;
}

// ------------------------------------------------------------- ambulantes

export type CartType = "pipoca" | "milho" | "churrasquinho" | "cachorro-quente" | "acai" | "mate";

/** Carrinhos: o que vendem, a cor e como o aviso chama. */
export const CARTS: Readonly<Record<CartType, { label: string; color: readonly [number, number, number]; items: readonly ShopItem[] }>> = {
  pipoca: {
    label: "carrinho de pipoca",
    color: [0.82, 0.14, 0.12],
    items: [
      { id: "pipoca-doce", name: "Pipoca doce", price: 6, health: 8 },
      { id: "pipoca-salgada", name: "Pipoca salgada com bacon", price: 8, health: 12 },
    ],
  },
  milho: {
    label: "carrinho de milho",
    color: [0.95, 0.76, 0.16],
    items: [
      { id: "milho", name: "Milho cozido na manteiga", price: 8, health: 14 },
      { id: "pamonha", name: "Pamonha", price: 10, health: 18 },
    ],
  },
  churrasquinho: {
    label: "churrasquinho",
    color: [0.3, 0.3, 0.32],
    items: [
      { id: "espeto-carne", name: "Espetinho de carne", price: 12, health: 20 },
      { id: "espeto-frango", name: "Espetinho de frango", price: 10, health: 16 },
      { id: "pao-alho", name: "Pão de alho", price: 7, health: 10 },
    ],
  },
  "cachorro-quente": {
    label: "carrinho de cachorro-quente",
    color: [0.16, 0.38, 0.7],
    items: [
      { id: "dogao", name: "Cachorro-quente completo", price: 14, health: 24 },
      { id: "refri-lata", name: "Refrigerante em lata", price: 6, health: 6 },
    ],
  },
  acai: {
    label: "carrinho de açaí",
    color: [0.42, 0.16, 0.5],
    items: [
      { id: "acai-copo", name: "Açaí de 300 ml", price: 15, health: 22 },
      { id: "picole", name: "Picolé de fruta", price: 5, health: 6 },
    ],
  },
  mate: {
    label: "barraca de mate",
    color: [0.96, 0.62, 0.12],
    items: [
      { id: "mate", name: "Mate gelado com limão", price: 7, health: 8 },
      { id: "polvilho", name: "Biscoito de polvilho", price: 6, health: 8 },
    ],
  },
};

/** Ambulantes do calçadão (x ao longo da orla) e das praças. Nomes fictícios. */
const ORLA_CARTS: ReadonlyArray<{ x: number; cart: CartType; name: string }> = [
  { x: -248, cart: "pipoca", name: "Pipoca do Tião" },
  { x: -168, cart: "mate", name: "Mate do Seu Lino" },
  { x: -74, cart: "milho", name: "Milho da Dona Cida" },
  { x: 22, cart: "churrasquinho", name: "Espetinho do Baixinho" },
  { x: 118, cart: "cachorro-quente", name: "Dogão do Calçadão" },
  { x: 214, cart: "acai", name: "Açaí Tropical" },
];
const LARGO_CARTS: Readonly<Record<string, ReadonlyArray<{ cart: CartType; name: string }>>> = {
  centro: [
    { cart: "pipoca", name: "Pipoca da Matriz" },
    { cart: "cachorro-quente", name: "Dogão da Matriz" },
  ],
  vila: [
    { cart: "milho", name: "Milho da Praça" },
    { cart: "churrasquinho", name: "Espetinho da Aurora" },
  ],
};

/** Carrinho: o ambulante atrás, o carrinho no meio e quem compra na frente (distâncias do ambulante). */
const CART_AT = 0.95;
const CART_SERVICE = 2.1;

function cartCounter(id: string, name: string, cart: CartType, district: string, vx: number, vy: number, vz: number, yaw: number): Counter {
  const fx = Math.sin(yaw);
  const fz = Math.cos(yaw);
  return {
    id,
    name,
    kind: "ambulante",
    label: CARTS[cart].label,
    district,
    x: vx + fx * CART_SERVICE,
    y: vy,
    z: vz + fz * CART_SERVICE,
    radius: 1.7,
    // a frente do carrinho olha para quem compra (o contrário do ambulante)
    at: { x: vx + fx * CART_AT, y: vy, z: vz + fz * CART_AT, yaw: yaw + Math.PI },
    clerk: { x: vx, y: vy, z: vz, yaw },
    customers: [],
    items: CARTS[cart].items,
    bank: false,
    cart,
  };
}

/**
 * Ambulantes: no calçadão, de costas para a areia (longe dos bancos), e nas
 * praças dos largos, de frente para a rua em volta (longe da igreja, do
 * coreto e dos postes).
 */
export function vendorCounters(layout: OrlaLayout, net: RegionNetwork, lots: readonly Lot[], poles: readonly PolePoint[]): Counter[] {
  const out: Counter[] = [];
  const s = layout.strips;
  ORLA_CARTS.forEach((c, i) => {
    let x = c.x;
    // longe dos bancos do calçadão
    for (const b of layout.benches) if (Math.abs(b.x - x) < 5) x = b.x + (x >= b.x ? 5 : -5);
    out.push(cartCounter(`ambulante-orla-${i + 1}`, c.name, c.cart, "orla", x, ORLA_Y, s.calcadao[0] + 1.0, 0));
  });
  for (const g of LARGOS) {
    const list = LARGO_CARTS[g.district];
    const road = net.roads.find((r) => r.plan.id === g.road);
    const D = DISTRICTS.find((d) => d.id === g.district);
    if (!list || !road || !D) continue;
    const igreja = lots.find((l) => l.kind === "igreja" && l.district === g.district);
    const n = road.pts.length;
    let cx = 0;
    let cz = 0;
    for (const [x, z] of road.pts) {
      cx += x / n;
      cz += z / n;
    }
    const coreto = g.district === "vila" ? ([cx - 22, cz - 4] as const) : null;
    const cands: Array<{ x: number; z: number; yaw: number }> = [];
    for (let i = 0; i < n; i++) {
      const [x, z] = road.pts[i]!;
      const [px, pz] = road.pts[(i - 1 + n) % n]!;
      const [qx, qz] = road.pts[(i + 1) % n]!;
      let nx = qz - pz;
      let nz = -(qx - px);
      const L = Math.hypot(nx, nz) || 1;
      nx /= L;
      nz /= L;
      if (nx * (cx - x) + nz * (cz - z) < 0) {
        nx = -nx;
        nz = -nz;
      }
      // o ambulante fica 3 m para dentro da calçada da praça, olhando para a rua;
      // quem compra fica logo depois da calçada (longe da boca das ruas que chegam no largo)
      const off = road.hw + road.sidewalk + 3;
      const vx = x + nx * off;
      const vz = z + nz * off;
      if (net.clearance(vx, vz) < 2.6) continue;
      const fx = x + nx * (off - CART_SERVICE);
      const fz = z + nz * (off - CART_SERVICE);
      if (net.clearance(fx, fz) < 0.6) continue;
      if (igreja && insideRect(igreja, vx, vz, 6, 16)) continue;
      if (coreto && Math.hypot(vx - coreto[0], vz - coreto[1]) < 10) continue;
      // bancos da praça da vila (elipse de 28 × 19 m em volta do centro)
      const e = Math.hypot((vx - cx) / 28, (vz - cz) / 19);
      if (g.district === "vila" && Math.abs(e - 1) < 0.16) continue;
      if (poles.some((p) => Math.hypot(p.x - vx, p.z - vz) < 4 || Math.hypot(p.x - fx, p.z - fz) < 3)) continue;
      cands.push({ x: vx, z: vz, yaw: Math.atan2(-nx, -nz) });
    }
    if (!cands.length) continue;
    // o primeiro o mais longe da igreja; o segundo o mais longe do primeiro
    const ref = igreja ? [igreja.x, igreja.z] : [cx, cz];
    const pick: Array<{ x: number; z: number; yaw: number }> = [];
    pick.push(cands.reduce((a, b) => (Math.hypot(b.x - ref[0]!, b.z - ref[1]!) > Math.hypot(a.x - ref[0]!, a.z - ref[1]!) ? b : a)));
    if (list.length > 1) pick.push(cands.reduce((a, b) => (Math.hypot(b.x - pick[0]!.x, b.z - pick[0]!.z) > Math.hypot(a.x - pick[0]!.x, a.z - pick[0]!.z) ? b : a)));
    pick.forEach((p, k) => {
      const c = list[k]!;
      out.push(cartCounter(`ambulante-${g.district}-${k + 1}`, c.name, c.cart, g.district, p.x, districtY(D, p.z) + 0.13, p.z, p.yaw));
    });
  }
  return out;
}

/** Ponto dentro do retângulo do lote, com folga na lateral e na frente (adro). */
function insideRect(l: Lot, x: number, z: number, side: number, front: number): boolean {
  const f = (x - l.x) * Math.sin(l.yaw) + (z - l.z) * Math.cos(l.yaw);
  const r = (x - l.x) * Math.cos(l.yaw) - (z - l.z) * Math.sin(l.yaw);
  return Math.abs(r) < l.w / 2 + side && f > -l.d / 2 - side && f < l.d / 2 + front;
}

/** Todos os balcões: lojas e caixas dos bairros, caixas da orla e ambulantes. */
export function createCounters(layout: OrlaLayout, net: RegionNetwork, lots: readonly Lot[], places: readonly PlaceSpec[], poles: readonly PolePoint[]): Counter[] {
  return [...districtCounters(lots), ...orlaAtms(layout, places), ...vendorCounters(layout, net, lots, poles)];
}

/** Lugares onde não cabe árvore nem banco (carrinhos e quem compra neles). */
export function counterKeepClear(counters: readonly Counter[]): Array<{ x: number; z: number; r: number }> {
  return counters.filter((c) => c.kind === "ambulante").flatMap((c) => [
    { x: c.at.x, z: c.at.z, r: 3.2 },
    { x: c.x, z: c.z, r: 2.2 },
  ]);
}

function slug(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}
