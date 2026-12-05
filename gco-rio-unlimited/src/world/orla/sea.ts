import { WEATHER_UNIFORMS, seaOffsetAt } from "../../render/weatherMaterials";
import { sandHeightAt } from "./layout";
import { PRAIA, SHORE_SHIFT } from "./praia";

/** Nível do mar parado (m). */
export const WATER_Y = -0.42;
/** Onde a malha do mar começa (o mar não chega mais perto que isso da orla). */
export const SEA_START_Z = -40;
/** Até onde dá para nadar mar adentro (m, coordenada z). */
export const SEA_LIMIT_Z = -330 + SHORE_SHIFT;
/** Pessoas da cidade não entram além daqui (água pela cintura). */
/** Pedestres não passam daqui para o fundo (água pela canela). */
export const PEOPLE_SHORE_Z = -61 + SHORE_SHIFT;

/**
 * Altura da superfície do mar num ponto, agora: a mesma soma de ondas do
 * shader (ver seaOffsetAt), com o mesmo relógio e o mesmo vento. É o que faz
 * quem nada subir e descer com as ondas que aparecem na tela.
 */
export function seaSurfaceAt(x: number, z: number): number {
  if (z > SEA_START_Z) return -Infinity;
  return WATER_Y + seaOffsetAt(x, z, WEATHER_UNIFORMS.time, WEATHER_UNIFORMS.wind).dy;
}

/** Areia da praia: |x| até aqui. Fora dela o fundo é o relevo da região (costões, cais). */
const SAND_HALF = PRAIA.half;
let seabed: ((x: number, z: number) => number) | null = null;

/** Liga o fundo do mar fora da praia ao relevo da região (chamado ao montar o mundo). */
export function setSeabed(fn: (x: number, z: number) => number): void {
  seabed = fn;
}

/** Profundidade da água sobre o fundo (0 fora do mar). */
export function waterDepthAt(x: number, z: number): number {
  if (z > SEA_START_Z) return 0;
  const floor = seabed && Math.abs(x) > SAND_HALF ? seabed(x, z) : sandHeightAt(z);
  return Math.max(0, seaSurfaceAt(x, z) - floor);
}
