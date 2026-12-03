import type { GarmentKind } from "./garments";

/** Aparência de um personagem: corpo, pele, cabelo, roupas e altura. */
export interface Look {
  body: "m" | "f";
  /** Índice do tom de pele (0 claro … 5 escuro). */
  skin: number;
  hair: string | null;
  hairColor: number;
  beard: boolean;
  top: GarmentKind | null;
  bottom: GarmentKind | null;
  shoes: boolean;
  topColor: [number, number, number];
  bottomColor: [number, number, number];
  shoeColor: [number, number, number];
  /** Escala da altura (1 = modelo original). */
  height: number;
}

export type LookContext = "rua" | "praia" | "policia" | "jogador";

interface Rng {
  next(): number;
  int(a: number, b: number): number;
  pick<T>(items: readonly T[]): T;
  chance(p: number): boolean;
  range(a: number, b: number): number;
}

const TOPS: ReadonlyArray<[number, number, number]> = [
  [0.92, 0.92, 0.9], [0.08, 0.09, 0.1], [0.75, 0.12, 0.12], [0.1, 0.35, 0.7], [0.05, 0.52, 0.4], [0.95, 0.72, 0.1],
  [0.95, 0.45, 0.55], [0.35, 0.36, 0.38], [0.0, 0.65, 0.72], [0.55, 0.32, 0.6], [0.92, 0.86, 0.7], [0.2, 0.55, 0.2],
];
const BOTTOMS: ReadonlyArray<[number, number, number]> = [
  [0.1, 0.16, 0.3], [0.16, 0.24, 0.42], [0.07, 0.07, 0.08], [0.55, 0.5, 0.4], [0.3, 0.32, 0.34], [0.84, 0.82, 0.76],
  [0.32, 0.22, 0.14], [0.12, 0.3, 0.42],
];
const SHOES: ReadonlyArray<[number, number, number]> = [[0.95, 0.95, 0.94], [0.06, 0.06, 0.07], [0.5, 0.5, 0.52], [0.7, 0.15, 0.12]];

const HAIR_M = ["Hair_Buzzed", "Hair_SimpleParted", "Hair_Buzzed", "Hair_SimpleParted", "Hair_Long", null];
const HAIR_F = ["Hair_Long", "Hair_Buns", "Hair_BuzzedFemale", "Hair_Long", "Hair_Buns"];

/**
 * Aparência sorteada para uma pessoa da cidade (função pura: mesma semente,
 * mesma pessoa). Na rua: roupa de rua; na praia: roupa de banho (sem roupas
 * por cima); policial: uniforme azul-marinho.
 */
export function randomLook(rng: Rng, ctx: LookContext): Look {
  const body = rng.chance(0.5) ? "m" : "f";
  const skin = rng.int(0, 5);
  const hair = body === "m" ? rng.pick(HAIR_M) : rng.pick(HAIR_F);
  const hairColor = skin >= 3 ? rng.pick([0, 0, 1, 5]) : rng.int(0, 4);
  const beard = body === "m" && rng.chance(0.3);
  const height = body === "m" ? rng.range(0.93, 1.02) : rng.range(0.92, 1.0);
  if (ctx === "praia") {
    return { body, skin, hair, hairColor, beard, top: null, bottom: rng.chance(0.4) ? (body === "m" ? "bermuda" : "short") : null, shoes: false, topColor: [1, 1, 1], bottomColor: rng.pick(BOTTOMS), shoeColor: [1, 1, 1], height };
  }
  if (ctx === "policia") {
    const navy: [number, number, number] = [0.06, 0.1, 0.22];
    return { body, skin, hair: body === "m" ? "Hair_Buzzed" : "Hair_Buns", hairColor, beard: false, top: "manga-longa", bottom: "calca", shoes: true, topColor: [0.12, 0.2, 0.36], bottomColor: navy, shoeColor: [0.04, 0.04, 0.05], height };
  }
  if (ctx === "jogador") {
    return { body: "m", skin: 2, hair: "Hair_SimpleParted", hairColor: 0, beard: false, top: "camiseta", bottom: "calca", shoes: true, topColor: [0.0, 0.56, 0.4], bottomColor: [0.12, 0.18, 0.3], shoeColor: [0.95, 0.95, 0.94], height: 0.98 };
  }
  const top: GarmentKind = body === "m" ? rng.pick(["camiseta", "camiseta", "regata", "manga-longa"] as const) : rng.pick(["camiseta", "regata", "regata", "manga-longa"] as const);
  const bottom: GarmentKind = body === "m" ? rng.pick(["bermuda", "bermuda", "calca"] as const) : rng.pick(["short", "calca", "bermuda"] as const);
  return { body, skin, hair, hairColor, beard, top, bottom, shoes: rng.chance(0.85), topColor: rng.pick(TOPS), bottomColor: rng.pick(BOTTOMS), shoeColor: rng.pick(SHOES), height };
}
