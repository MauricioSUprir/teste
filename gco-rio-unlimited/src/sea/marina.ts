import { ARRAIA, type BoatSpec, GAROUPA, SIRI } from "./boat";

/**
 * Onde ficam os barcos (v0.24.0). Dados puros.
 *
 * - **Marina do Cais**, na ponta leste do cais de pedra do Cais Velho: um
 *   píer de madeira sai do cais (z = −41,5) mar adentro, com dedos dos dois
 *   lados e os barcos amarrados entre eles. Chega-se de carro pela Rua do
 *   Trapiche e pela Avenida do Cais.
 * - **Colônia de pescadores**, na ponta oeste da praia, ao lado da pedra
 *   da ponta: botes fundeados no raso, dá para ir andando com água pela
 *   cintura.
 * - **Barcos da IA**: um barco de pesca arrastando rede devagar e uma lancha
 *   passeando, cada um numa volta fixa ao largo, longe da praia.
 */

/** Píer da marina: passarela central saindo do cais, mar adentro (−z). */
export const PIER = {
  x: -872,
  /** Do cais (z0) até a ponta (z1). */
  z0: -41.5,
  z1: -118,
  /** Largura da passarela e altura do piso (m, o cais fica a ~2,5 m). */
  width: 3.2,
  deckY: 1.1,
  /** Rampa do cais até o piso do píer (m ao longo de z). */
  ramp: 14,
  /** Dedos (passarelas curtas) dos dois lados, a cada `fingerStep` m. */
  fingerStep: 14,
  fingerLength: 9,
  fingerWidth: 1.4,
} as const;

/** Cabeço de amarração e a vaga de um barco. */
export interface BoatSpot {
  id: string;
  spec: BoatSpec;
  x: number;
  z: number;
  yaw: number;
  /** Cor do casco (r, g, b de 0 a 1). */
  hull: [number, number, number];
  /** Onde fica: na marina (amarrado no píer) ou fundeado na praia. */
  place: "marina" | "colonia";
}

const HULLS: Array<[number, number, number]> = [
  [0.95, 0.95, 0.93],
  [0.78, 0.12, 0.1],
  [0.1, 0.24, 0.48],
  [0.96, 0.78, 0.2],
  [0.15, 0.45, 0.32],
];

/** Dedos do píer: z de cada um (do cais para a ponta). */
export function fingerZs(): number[] {
  const out: number[] = [];
  for (let z = PIER.z0 - PIER.ramp - 6; z > PIER.z1 + 4; z -= PIER.fingerStep) out.push(z);
  return out;
}

/**
 * Vagas da marina: entre os dedos, dos dois lados da passarela, de proa para
 * o cais (como se atraca de verdade, de ré não; aqui o barco entra de frente
 * e sai de ré). Barco grande ocupa a vaga de fora (mais funda).
 */
export function marinaSpots(): BoatSpot[] {
  const zs = fingerZs();
  const specs: BoatSpec[] = [ARRAIA, SIRI, ARRAIA, GAROUPA, SIRI, ARRAIA];
  const spots: BoatSpot[] = [];
  let k = 0;
  for (let i = 0; i + 1 < zs.length && k < specs.length; i++) {
    const zMid = (zs[i]! + zs[i + 1]!) / 2;
    for (const side of [-1, 1]) {
      if (k >= specs.length) break;
      const spec = specs[k]!;
      // a proa fica junto da passarela; o barco se estende para fora do píer
      const x = PIER.x + side * (PIER.width / 2 + 0.9 + spec.length / 2);
      spots.push({ id: `marina-${k}`, spec, x, z: zMid, yaw: side < 0 ? Math.PI / 2 : -Math.PI / 2, hull: HULLS[k % HULLS.length]!, place: "marina" });
      k++;
    }
  }
  return spots;
}

/**
 * Botes da colônia de pescadores (ponta oeste da praia), fundeados de proa
 * para o mar, logo a leste da pedra da ponta (ela vai até x ≈ −444 na linha
 * d'água; antes a colônia ficava em x = −478, dentro dela).
 */
export const COLONIA = { x: -416, z: -96, name: "Colônia de Pescadores" } as const;

export function coloniaSpots(): BoatSpot[] {
  return [
    { id: "colonia-0", spec: SIRI, x: COLONIA.x - 8, z: COLONIA.z - 2, yaw: Math.PI - 0.2, hull: [0.2, 0.55, 0.78], place: "colonia" },
    { id: "colonia-1", spec: SIRI, x: COLONIA.x + 6, z: COLONIA.z - 4, yaw: Math.PI + 0.15, hull: [0.96, 0.78, 0.2], place: "colonia" },
    // o barco de pesca fica de lado, fora da frente dos botes (saindo reto, o bote não bate nele)
    { id: "colonia-2", spec: GAROUPA, x: COLONIA.x + 16, z: COLONIA.z - 30, yaw: Math.PI + 0.4, hull: [0.95, 0.95, 0.93], place: "colonia" },
  ];
}

export const BOAT_SPOTS = (): BoatSpot[] => [...marinaSpots(), ...coloniaSpots()];

/** Volta fixa de um barco da IA (pontos x, z, na ordem) e a velocidade pedida (0 a 1 do motor). */
export interface AiBoatRoute {
  id: string;
  spec: BoatSpec;
  hull: [number, number, number];
  points: Array<[number, number]>;
  throttle: number;
  /** Caminho de ida (v0.27.0, o barco que foge): não volta ao começo; para no último ponto. */
  once?: boolean;
  /** Não diminui perto do jogador (quem foge). */
  bold?: boolean;
}

export const AI_BOAT_ROUTES: readonly AiBoatRoute[] = [
  // barco de pesca arrastando rede, devagar, ao largo da praia
  { id: "ia-pesca", spec: GAROUPA, hull: [0.78, 0.12, 0.1], throttle: 0.45, points: [[-600, -420], [200, -460], [700, -420], [200, -380]] },
  // lancha passeando: sai da frente da marina, passa pela praia e volta
  { id: "ia-lancha", spec: ARRAIA, hull: [0.95, 0.95, 0.93], throttle: 0.7, points: [[-900, -200], [-300, -260], [450, -300], [-200, -330]] },
];

/** Quanto o barco da IA mira à frente do ponto (m): chega perto, troca de alvo. */
export const AI_ARRIVE = 40;

/** Leme para ir de (x, z, yaw) até o alvo (−1 a 1). */
export function steerToward(x: number, z: number, yaw: number, tx: number, tz: number): number {
  const want = Math.atan2(tx - x, tz - z);
  let d = want - yaw;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return Math.max(-1, Math.min(1, d * 1.6));
}

/** No barco, em água mais funda que isto (m), a polícia perde o rastro mais rápido. */
export const SEA_ESCAPE_DEPTH = 4;
/** Quantas vezes mais rápido o alerta some no barco ao largo, sem a polícia ver. */
export const SEA_ESCAPE_BOOST = 2.5;

/**
 * Fuga pelo mar (v0.24.0): pilotando um barco longe da costa (água funda) e
 * fora da vista da polícia, o alerta some mais rápido (a polícia não tem
 * barco; a polícia aérea vem depois). Perto da areia não vale.
 */
export function seaEscapeBoost(onBoat: boolean, depth: number, seen: boolean): number {
  return onBoat && !seen && depth > SEA_ESCAPE_DEPTH ? SEA_ESCAPE_BOOST : 1;
}

/** Píer e cais: onde o barco não passa (a passarela, os dedos e o cais de pedra). */
export function pierSolid(x: number, z: number): boolean {
  const P = PIER;
  const hw = P.width / 2;
  if (z <= P.z0 && z >= P.z1 - 0.3 && Math.abs(x - P.x) <= hw + 0.3) return true;
  for (const fz of fingerZs()) {
    if (Math.abs(z - fz) <= P.fingerWidth / 2 + 0.3 && Math.abs(x - P.x) <= hw + P.fingerLength + 0.2) return true;
  }
  return false;
}
