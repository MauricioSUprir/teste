import type { Accessory } from "./accessories";
import type { Build } from "./build";
import type { GarmentKind } from "./garments";
import { type Rng, type StyleId, pickStyle, styledLook } from "./styles";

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
  /** Calçado (v0.18.0; sem isto, tênis). */
  shoeKind?: "tenis" | "bota" | "chinelo";
  /** Tipo de corpo (v0.18.0; sem isto, o modelo original, "forte"). */
  build?: Build;
  /** Peças por cima (jaqueta, colete, avental), na ordem em que são vestidas. */
  layers?: Array<{ kind: GarmentKind; color: [number, number, number] }>;
  /** Acessórios (boné, óculos, mochila...). */
  acc?: Accessory[];
  /** Estilo de onde a aparência saiu (só informação). */
  style?: StyleId;
}

export type LookContext = "rua" | "praia" | "policia" | "atendente" | "jogador";

/**
 * Aparência sorteada para uma pessoa da cidade (função pura: mesma semente,
 * mesma pessoa). Primeiro o corpo, depois um dos 15 estilos que cabem no lugar
 * (rua, praia, policial, atendente; ver styles.ts). O protagonista tem
 * aparência fixa.
 */
export function randomLook(rng: Rng, ctx: LookContext): Look {
  if (ctx === "jogador") {
    return { body: "m", skin: 2, hair: "Hair_SimpleParted", hairColor: 0, beard: false, top: "camiseta", bottom: "calca", shoes: true, topColor: [0.0, 0.56, 0.4], bottomColor: [0.12, 0.18, 0.3], shoeColor: [0.95, 0.95, 0.94], height: 0.98 };
  }
  const body = rng.chance(0.5) ? "m" : "f";
  return styledLook(rng, pickStyle(rng, ctx, body), body);
}
