import type { Accessory, AccessoryKind } from "./accessories";
import type { Build } from "./build";
import type { GarmentKind } from "./garments";
import type { Look } from "./looks";
import type { RGB } from "./shapes";

/**
 * Os 15 estilos de gente da cidade (v0.18.0). Cada estilo sorteia o tipo de
 * corpo, as roupas (com camadas por cima: jaqueta, colete, avental), o calçado
 * e os acessórios. Quem aparece onde depende do papel: na rua, a mistura de
 * todos; na praia, roupa de banho e saída de praia; policial e atendente com
 * o uniforme deles. Funções puras: mesma semente, mesma pessoa.
 */
export type StyleId =
  | "praia"
  | "saida-praia"
  | "casual"
  | "esporte"
  | "social"
  | "executivo"
  | "operario"
  | "entregador"
  | "estudante"
  | "idoso"
  | "idosa"
  | "vestido"
  | "rua"
  | "atendente"
  | "policia";

export const STYLE_IDS: readonly StyleId[] = ["praia", "saida-praia", "casual", "esporte", "social", "executivo", "operario", "entregador", "estudante", "idoso", "idosa", "vestido", "rua", "atendente", "policia"];

/** Nome de cada estilo (documentação e testes). */
export const STYLE_NAMES: Record<StyleId, string> = {
  praia: "Praia",
  "saida-praia": "Saída de praia",
  casual: "Casual",
  esporte: "Esporte",
  social: "Social",
  executivo: "Executivo",
  operario: "Operário",
  entregador: "Entregador",
  estudante: "Estudante",
  idoso: "Idoso",
  idosa: "Idosa",
  vestido: "Vestido",
  rua: "Moda de rua",
  atendente: "Atendente",
  policia: "Policial",
};

export interface Rng {
  next(): number;
  int(a: number, b: number): number;
  pick<T>(items: readonly T[]): T;
  chance(p: number): boolean;
  range(a: number, b: number): number;
}

/** Quem pode usar o estilo (corpo masculino, feminino ou os dois). */
export const STYLE_BODIES: Record<StyleId, ReadonlyArray<"m" | "f">> = {
  praia: ["m", "f"],
  "saida-praia": ["m", "f"],
  casual: ["m", "f"],
  esporte: ["m", "f"],
  social: ["m", "f"],
  executivo: ["m", "f"],
  operario: ["m", "f"],
  entregador: ["m", "f"],
  estudante: ["m", "f"],
  idoso: ["m"],
  idosa: ["f"],
  vestido: ["f"],
  rua: ["m", "f"],
  atendente: ["m", "f"],
  policia: ["m", "f"],
};

/** Peso de cada estilo por lugar (a soma não precisa dar 100). */
export const STYLE_WEIGHTS: Record<"rua" | "praia" | "policia" | "atendente", Partial<Record<StyleId, number>>> = {
  rua: { casual: 26, rua: 12, social: 8, estudante: 8, vestido: 8, esporte: 7, executivo: 6, idoso: 6, idosa: 6, operario: 5, entregador: 5, "saida-praia": 3 },
  praia: { praia: 80, "saida-praia": 20 },
  policia: { policia: 1 },
  atendente: { atendente: 1 },
};

// ---- cores ----
const TOPS: readonly RGB[] = [
  [0.92, 0.92, 0.9], [0.08, 0.09, 0.1], [0.75, 0.12, 0.12], [0.1, 0.35, 0.7], [0.05, 0.52, 0.4], [0.95, 0.72, 0.1],
  [0.95, 0.45, 0.55], [0.35, 0.36, 0.38], [0.0, 0.65, 0.72], [0.55, 0.32, 0.6], [0.92, 0.86, 0.7], [0.2, 0.55, 0.2],
];
const BOTTOMS: readonly RGB[] = [
  [0.1, 0.16, 0.3], [0.16, 0.24, 0.42], [0.07, 0.07, 0.08], [0.55, 0.5, 0.4], [0.3, 0.32, 0.34], [0.84, 0.82, 0.76],
  [0.32, 0.22, 0.14], [0.12, 0.3, 0.42],
];
const JEANS: readonly RGB[] = [[0.1, 0.16, 0.3], [0.16, 0.24, 0.42], [0.12, 0.3, 0.42], [0.22, 0.3, 0.44]];
const SHOES: readonly RGB[] = [[0.95, 0.95, 0.94], [0.06, 0.06, 0.07], [0.5, 0.5, 0.52], [0.7, 0.15, 0.12]];
const DARK_SHOES: readonly RGB[] = [[0.06, 0.06, 0.07], [0.24, 0.14, 0.08], [0.12, 0.08, 0.06]];
const SOCIAL_SHIRT: readonly RGB[] = [[0.95, 0.95, 0.93], [0.62, 0.76, 0.9], [0.9, 0.74, 0.76], [0.8, 0.8, 0.82], [0.92, 0.88, 0.76]];
const SUIT: readonly RGB[] = [[0.08, 0.1, 0.18], [0.16, 0.17, 0.19], [0.06, 0.06, 0.07], [0.36, 0.3, 0.24], [0.26, 0.28, 0.32]];
const BRIGHT: readonly RGB[] = [[0.95, 0.35, 0.3], [0.98, 0.78, 0.18], [0.1, 0.62, 0.66], [0.92, 0.5, 0.62], [0.55, 0.38, 0.78], [0.2, 0.62, 0.3], [0.95, 0.95, 0.93], [0.95, 0.55, 0.15]];
const PASTEL: readonly RGB[] = [[0.78, 0.86, 0.94], [0.94, 0.82, 0.84], [0.86, 0.9, 0.78], [0.9, 0.86, 0.94], [0.95, 0.9, 0.78]];
const SPORT: readonly RGB[] = [[0.95, 0.85, 0.1], [0.1, 0.45, 0.85], [0.95, 0.3, 0.1], [0.08, 0.09, 0.1], [0.95, 0.95, 0.94], [0.1, 0.7, 0.45]];
const CAP: readonly RGB[] = [[0.08, 0.09, 0.1], [0.92, 0.92, 0.9], [0.75, 0.12, 0.12], [0.1, 0.3, 0.65], [0.05, 0.45, 0.35], [0.95, 0.7, 0.1]];
const STRAW: RGB = [0.86, 0.76, 0.52];
const GOLD: RGB = [0.88, 0.7, 0.26];
const SILVER: RGB = [0.78, 0.78, 0.8];
const DARK: RGB = [0.05, 0.05, 0.06];
const BAGS: readonly RGB[] = [[0.08, 0.09, 0.1], [0.36, 0.2, 0.1], [0.62, 0.42, 0.24], [0.75, 0.12, 0.12], [0.12, 0.2, 0.38], [0.85, 0.82, 0.75]];
const DELIVERY: readonly RGB[] = [[0.86, 0.14, 0.12], [0.95, 0.5, 0.08], [0.12, 0.6, 0.3], [0.95, 0.8, 0.1]];
const APRON: readonly RGB[] = [[0.95, 0.95, 0.93], [0.08, 0.09, 0.1], [0.62, 0.12, 0.12], [0.1, 0.4, 0.28], [0.4, 0.26, 0.14], [0.1, 0.22, 0.45]];
const UNIFORM: readonly RGB[] = [[0.95, 0.95, 0.93], [0.08, 0.09, 0.1], [0.75, 0.12, 0.12], [0.1, 0.35, 0.7], [0.05, 0.52, 0.4], [0.95, 0.72, 0.1]];
const HARDHAT: readonly RGB[] = [[0.98, 0.78, 0.08], [0.95, 0.95, 0.93], [0.95, 0.45, 0.08], [0.1, 0.35, 0.75]];
const VEST: readonly RGB[] = [[0.98, 0.45, 0.06], [0.82, 0.92, 0.1], [0.98, 0.62, 0.08]];
const REFLECT: RGB = [0.86, 0.88, 0.86];

const HAIR_M = ["Hair_Buzzed", "Hair_SimpleParted", "Hair_Buzzed", "Hair_SimpleParted", "Hair_Long", null];
const HAIR_F = ["Hair_Long", "Hair_Buns", "Hair_BuzzedFemale", "Hair_Long", "Hair_Buns"];

/** Sorteio com pesos. */
export function weighted<T extends string>(rng: Rng, w: Partial<Record<T, number>>): T {
  const entries = Object.entries(w) as Array<[T, number]>;
  const total = entries.reduce((s, [, v]) => s + v, 0);
  let x = rng.next() * total;
  for (const [k, v] of entries) {
    x -= v;
    if (x < 0) return k;
  }
  return entries[entries.length - 1]![0];
}

const BUILD_W: Record<"geral" | "atleta" | "idade" | "pesado" | "escritorio", Partial<Record<Build, number>>> = {
  geral: { forte: 25, medio: 35, magro: 20, gordo: 20 },
  atleta: { forte: 55, magro: 30, medio: 15 },
  idade: { medio: 40, gordo: 40, magro: 20 },
  pesado: { forte: 40, gordo: 35, medio: 25 },
  escritorio: { medio: 50, gordo: 25, magro: 25 },
};

interface Base {
  body: "m" | "f";
  skin: number;
  hair: string | null;
  hairColor: number;
  beard: boolean;
  height: number;
}

/** Aparência no estilo pedido. O corpo pode ser imposto (senão, sorteado entre os permitidos). */
export function styledLook(rng: Rng, style: StyleId, body?: "m" | "f"): Look {
  const bodies = STYLE_BODIES[style];
  const b: "m" | "f" = body && bodies.includes(body) ? body : bodies.length === 1 ? bodies[0]! : rng.chance(0.5) ? "m" : "f";
  const skin = rng.int(0, 5);
  const base: Base = {
    body: b,
    skin,
    hair: b === "m" ? rng.pick(HAIR_M) : rng.pick(HAIR_F),
    hairColor: skin >= 3 ? rng.pick([0, 0, 1, 5]) : rng.int(0, 4),
    beard: b === "m" && rng.chance(0.3),
    height: b === "m" ? rng.range(0.93, 1.02) : rng.range(0.92, 1.0),
  };
  const acc: Accessory[] = [];
  const add = (kind: AccessoryKind, color: RGB) => acc.push({ kind, color });
  const maybe = (p: number, kind: AccessoryKind, color: RGB) => {
    if (rng.chance(p)) add(kind, color);
  };
  const look = (
    top: GarmentKind | null,
    bottom: GarmentKind | null,
    topColor: RGB,
    bottomColor: RGB,
    shoe: "tenis" | "bota" | "chinelo" | null,
    shoeColor: RGB,
    build: Build,
    layers: Array<{ kind: GarmentKind; color: RGB }> = [],
  ): Look => ({
    ...base,
    top,
    bottom,
    shoes: shoe !== null,
    shoeKind: shoe ?? undefined,
    topColor,
    bottomColor,
    shoeColor,
    build,
    layers: layers.length ? layers : undefined,
    acc: acc.length ? acc : undefined,
    style,
  });
  const build = (k: keyof typeof BUILD_W) => weighted<Build>(rng, BUILD_W[k]);
  const f = b === "f";
  switch (style) {
    case "praia": {
      const bottom: GarmentKind | null = rng.chance(0.4) ? (f ? "short" : "bermuda") : null;
      maybe(0.35, "oculos-sol", DARK);
      if (!rng.chance(0.75)) add(rng.chance(0.5) ? "chapeu" : "bone", rng.chance(0.5) ? STRAW : rng.pick(CAP));
      return look(null, bottom, [1, 1, 1], rng.pick(BOTTOMS), rng.chance(0.5) ? "chinelo" : null, rng.pick(BRIGHT), build("geral"));
    }
    case "saida-praia": {
      maybe(0.45, "oculos-sol", DARK);
      maybe(0.25, f ? "chapeu" : "bone", f ? STRAW : rng.pick(CAP));
      if (f) maybe(0.4, "bolsa", rng.pick(BAGS));
      if (f && rng.chance(0.5)) {
        const c = rng.pick(BRIGHT);
        return look("regata", "vestido", c, c, "chinelo", rng.pick(BRIGHT), build("geral"));
      }
      return look("regata", f ? "short" : "bermuda", rng.pick(BRIGHT), rng.pick(BOTTOMS), "chinelo", rng.pick(SHOES), build("geral"));
    }
    case "casual": {
      maybe(0.15, "bone", rng.pick(CAP));
      maybe(0.1, "oculos-sol", DARK);
      maybe(0.08, "mochila", rng.pick(BAGS));
      if (f) maybe(0.2, "bolsa", rng.pick(BAGS));
      const top: GarmentKind = f ? rng.pick(["camiseta", "regata", "regata", "manga-longa"] as const) : rng.pick(["camiseta", "camiseta", "regata", "manga-longa"] as const);
      const bottom: GarmentKind = f ? rng.pick(["short", "calca", "bermuda", "saia"] as const) : rng.pick(["bermuda", "bermuda", "calca"] as const);
      const bc = bottom === "calca" ? rng.pick(JEANS) : rng.pick(BOTTOMS);
      return look(top, bottom, rng.pick(TOPS), bc, rng.chance(0.85) ? "tenis" : "chinelo", rng.pick(SHOES), build("geral"));
    }
    case "esporte": {
      maybe(0.35, "bone", rng.pick(SPORT));
      maybe(0.15, "oculos-sol", DARK);
      return look(rng.pick(["regata", "camiseta"] as const), "short", rng.pick(SPORT), rng.pick([[0.07, 0.07, 0.08], [0.1, 0.16, 0.3], [0.3, 0.32, 0.34]] as const).slice() as RGB, "tenis", rng.pick([[0.95, 0.95, 0.94], [0.95, 0.4, 0.1], [0.1, 0.45, 0.85]] as const).slice() as RGB, build("atleta"));
    }
    case "social": {
      maybe(0.3, "oculos", rng.pick([DARK, SILVER, [0.4, 0.24, 0.12]] as const));
      if (f) maybe(0.45, "bolsa", rng.pick(BAGS));
      const bottom: GarmentKind = f && rng.chance(0.5) ? "saia" : "calca";
      return look("manga-longa", bottom, rng.pick(SOCIAL_SHIRT), rng.pick(SUIT), "tenis", rng.pick(DARK_SHOES), build("escritorio"));
    }
    case "executivo": {
      const suit = rng.pick(SUIT);
      maybe(0.25, "oculos", rng.pick([DARK, SILVER] as const));
      if (f) maybe(0.5, "bolsa", rng.pick(BAGS));
      return look("manga-longa", f && rng.chance(0.4) ? "saia" : "calca", rng.pick(SOCIAL_SHIRT.slice(0, 3)), suit, "tenis", rng.pick(DARK_SHOES), build("escritorio"), [{ kind: "jaqueta", color: suit }]);
    }
    case "operario": {
      const vest = rng.pick(VEST);
      if (rng.chance(0.65)) add("capacete", rng.pick(HARDHAT));
      else maybe(0.4, "bone", rng.pick(CAP));
      add("faixa", REFLECT);
      return look(rng.pick(["camiseta", "manga-longa"] as const), "calca", rng.pick([[0.35, 0.36, 0.38], [0.1, 0.25, 0.5], [0.92, 0.92, 0.9], [0.4, 0.3, 0.2]] as const).slice() as RGB, rng.pick(JEANS), "bota", rng.pick([[0.32, 0.2, 0.1], [0.08, 0.07, 0.06]] as const).slice() as RGB, build("pesado"), [{ kind: "colete", color: vest }]);
    }
    case "entregador": {
      add("mochila-termica", rng.pick(DELIVERY));
      maybe(0.5, "bone", rng.pick(CAP));
      return look(rng.pick(["camiseta", "manga-longa"] as const), rng.pick(["bermuda", "calca"] as const), rng.pick(TOPS), rng.pick(BOTTOMS), "tenis", rng.pick(SHOES), build("geral"));
    }
    case "estudante": {
      add("mochila", rng.pick([...BAGS, ...BRIGHT]));
      maybe(0.3, "oculos", rng.pick([DARK, [0.5, 0.1, 0.12], [0.1, 0.2, 0.45]] as const));
      maybe(0.15, "bone", rng.pick(CAP));
      base.height *= 0.97;
      return look(rng.pick(["camiseta", "camiseta", "manga-longa"] as const), f ? rng.pick(["calca", "saia", "short"] as const) : rng.pick(["calca", "bermuda"] as const), rng.pick(TOPS), rng.pick(JEANS), "tenis", rng.pick(SHOES), build("geral"));
    }
    case "idoso": {
      base.hairColor = 4;
      base.hair = rng.pick(["Hair_SimpleParted", "Hair_Buzzed", null]);
      base.beard = rng.chance(0.45);
      base.height *= 0.97;
      maybe(0.55, "oculos", rng.pick([DARK, SILVER, [0.4, 0.24, 0.12]] as const));
      maybe(0.4, "chapeu", STRAW);
      return look(rng.pick(["camiseta", "manga-longa", "manga-longa"] as const), rng.pick(["calca", "calca", "bermuda"] as const), rng.pick([...PASTEL, [0.92, 0.88, 0.76], [0.55, 0.5, 0.4]] as const).slice() as RGB, rng.pick([[0.55, 0.5, 0.4], [0.3, 0.32, 0.34], [0.84, 0.82, 0.76], [0.32, 0.22, 0.14]] as const).slice() as RGB, rng.chance(0.75) ? "tenis" : "chinelo", rng.pick(DARK_SHOES), build("idade"));
    }
    case "idosa": {
      base.hairColor = 4;
      base.hair = rng.pick(["Hair_Buns", "Hair_BuzzedFemale", "Hair_Buns"]);
      base.height *= 0.96;
      maybe(0.55, "oculos", rng.pick([DARK, SILVER, [0.5, 0.1, 0.12]] as const));
      maybe(0.6, "bolsa", rng.pick(BAGS));
      const c = rng.pick(PASTEL);
      if (rng.chance(0.5)) return look("manga-longa", "vestido", c, c, "tenis", rng.pick(DARK_SHOES), build("idade"));
      return look(rng.pick(["camiseta", "manga-longa"] as const), rng.pick(["saia", "calca"] as const), c, rng.pick([[0.3, 0.32, 0.34], [0.55, 0.5, 0.4], [0.1, 0.16, 0.3]] as const).slice() as RGB, "tenis", rng.pick(DARK_SHOES), build("idade"));
    }
    case "vestido": {
      const c = rng.pick(BRIGHT);
      maybe(0.5, "bolsa", rng.pick(BAGS));
      maybe(0.3, "oculos-sol", DARK);
      return look("regata", "vestido", c, c, rng.chance(0.5) ? "tenis" : "chinelo", rng.pick(SHOES), build("geral"));
    }
    case "rua": {
      if (rng.chance(0.55)) add(rng.pick(["bone-reto", "bone-tras", "bone"] as const), rng.pick(CAP));
      maybe(0.5, "corrente", rng.chance(0.7) ? GOLD : SILVER);
      maybe(0.2, "oculos-sol", DARK);
      return look(rng.pick(["camiseta", "regata", "regata"] as const), f ? rng.pick(["short", "bermuda", "calca"] as const) : rng.pick(["bermuda", "bermuda", "calca"] as const), rng.pick([[0.08, 0.09, 0.1], [0.92, 0.92, 0.9], [0.75, 0.12, 0.12], [0.95, 0.72, 0.1], [0.1, 0.35, 0.7]] as const).slice() as RGB, rng.pick([[0.07, 0.07, 0.08], [0.1, 0.16, 0.3], [0.3, 0.32, 0.34]] as const).slice() as RGB, "tenis", rng.pick(SHOES), build("geral"));
    }
    case "atendente": {
      const shirt = rng.pick(UNIFORM);
      const layers = rng.chance(0.6) ? [{ kind: "avental" as GarmentKind, color: rng.pick(APRON) }] : [];
      maybe(0.15, "oculos", DARK);
      return look(rng.pick(["camiseta", "manga-longa"] as const), "calca", shirt, rng.pick([[0.07, 0.07, 0.08], [0.1, 0.16, 0.3], [0.3, 0.32, 0.34]] as const).slice() as RGB, "tenis", rng.pick(SHOES), build("geral"), layers);
    }
    case "policia": {
      const navy: RGB = [0.06, 0.1, 0.22];
      base.hair = f ? "Hair_Buns" : "Hair_Buzzed";
      base.beard = false;
      add("quepe", navy);
      return look("manga-longa", "calca", [0.12, 0.2, 0.36], navy, "bota", [0.04, 0.04, 0.05], weighted<Build>(rng, { forte: 50, medio: 35, gordo: 15 }), [{ kind: "colete", color: [0.06, 0.06, 0.07] }]);
    }
  }
}

/** Estilo sorteado para o lugar, respeitando o corpo já escolhido. */
export function pickStyle(rng: Rng, ctx: keyof typeof STYLE_WEIGHTS, body: "m" | "f"): StyleId {
  const w: Partial<Record<StyleId, number>> = {};
  for (const [k, v] of Object.entries(STYLE_WEIGHTS[ctx]) as Array<[StyleId, number]>) if (STYLE_BODIES[k].includes(body)) w[k] = v;
  return weighted<StyleId>(rng, w);
}
