import type { P2 } from "./spline";

/**
 * Aeroporto Internacional Baía Serena (v0.15.0): planície do litoral oeste,
 * depois do Cais Velho, no nível do mar. Dados puros (o plano, o relevo, as
 * ruas, o mapa e a montagem em 3D leem daqui).
 *
 * Eixos como no resto do mundo: X ao longo da praia (oeste negativo), Z do mar
 * para o morro.
 *
 *     z ↑   estacionamento        torre
 *           ── Avenida do Aeroporto ──────────────── (vem da Avenida da Indústria)
 *           meio-fio  [ terminal de passageiros ]
 *     bombeiros  ─ pátio com 6 portões ─   hangares
 *           ═══════ pista de táxi (paralela) ═══════
 *           ═══════ pista 09/27, 1800 × 45 m ═══════
 *           ~~~~~~~~~~~~~~~~ mar ~~~~~~~~~~~~~~~~~
 *
 * Os aviões pousam na 09 (vindos do oeste, pela planície baixa) e decolam na
 * 09 rumo ao leste, virando para o mar.
 */
export const AEROPORTO = {
  name: "Aeroporto Internacional Baía Serena",
  /** Plano do bairro: chão em `y` (o piso da pista fica 4 cm acima do chão aplainado). */
  area: { x0: -3520, x1: -1460, z0: -30, z1: 640, y: 3.5, margin: 110 },
  /** Piso da pista, das pistas de táxi e do pátio. */
  floor: 3.5 - 0.35 + 0.04,
  /** Pista 09/27: 1800 × 45 m, com acostamento de 7,5 m de cada lado. */
  runway: { x0: -3400, x1: -1600, z: 70, w: 45, shoulder: 7.5 },
  /** Pista de táxi paralela (ao norte da pista). */
  taxiway: { x0: -3400, x1: -1600, z: 190, w: 23 },
  /** Ligações entre a pista e a pista de táxi (x de cada uma). */
  links: [-3400, -2980, -2520, -2080, -1600] as readonly number[],
  /** Pátio de aeronaves, em frente ao terminal (vai até a frente dos hangares). */
  apron: { x0: -2760, x1: -1620, z0: 200, z1: 396 },
  /** Terminal de passageiros: lado ar (sul, z0) dá no pátio; lado terra (norte, z1) dá no meio-fio. */
  terminal: { x0: -2600, x1: -2200, z0: 396, z1: 466, h: 17 },
  /** Portões com ponte de embarque: x do eixo da vaga (o avião estaciona de nariz para o terminal). */
  gates: [-2575, -2505, -2435, -2365, -2295, -2225] as readonly number[],
  /** Linha onde para o nariz do avião nas vagas dos portões. */
  gateNoseZ: 370,
  /** Torre de controle (lado terra, a leste do terminal). */
  tower: { x: -2110, z: 440, h: 44 },
  /** Hangares de manutenção, abertos para o pátio (sul). */
  hangars: [
    { x0: -1880, x1: -1770, z0: 236, z1: 336 },
    { x0: -1750, x1: -1640, z0: 236, z1: 336 },
  ] as ReadonlyArray<{ x0: number; x1: number; z0: number; z1: number }>,
  /** Quartel dos bombeiros do aeroporto (perto da pista de táxi, a oeste). */
  fire: { x0: -3010, x1: -2930, z0: 226, z1: 268 },
  /** Calçada e área de embarque e desembarque, entre o terminal e a avenida. */
  forecourt: { x0: -2640, x1: -2160, z0: 466, z1: 497 },
  /** Estacionamento (do outro lado da avenida). */
  parking: { x0: -2620, x1: -2180, z0: 514, z1: 610 },
  /** Eixo da Avenida do Aeroporto em frente ao terminal. */
  avenueZ: 505,
  /** Pista de táxi do pátio (atrás das caudas dos aviões nos portões) e as duas entradas dela. */
  taxilane: { x0: -2740, x1: -1920, z: 300, entries: [-2700, -1950] as readonly number[] },
  /** Vaga do jatinho do jogador (no pátio, a leste dos portões, nariz para o sul). */
  playerStand: { x: -2000, z: 352, yaw: Math.PI },
  /** Vaga do avião de linha pilotável (entre os portões e o jatinho, nariz para o sul). */
  linerStand: { x: -2110, z: 362, yaw: Math.PI },
  /** Vaga do bimotor pilotável: na frente do hangar 2, nariz para o sul (para a pista de táxi). */
  twinStand: { x: -1695, z: 222, yaw: Math.PI },
  /**
   * Cerca do lado ar: trechos (linhas quebradas). O terminal fecha o vão do
   * meio; o portão de serviço (cancela) fica entre os dois trechos do leste.
   */
  fence: [
    [
      [-2600, 396],
      [-3500, 396],
      [-3500, -12],
      [-1480, -12],
      [-1480, 396],
      [-1690, 396],
    ],
    [
      [-1714, 396],
      [-2200, 396],
    ],
  ] as ReadonlyArray<ReadonlyArray<P2>>,
  /** Portão de serviço (cancela e guarita) e a rua que leva até ele desde a avenida. */
  serviceGate: { x: -1702, z: 396, w: 24 },
  /** (termina antes da cerca: a faixa plana da rua não chega no pátio) */
  serviceRoad: [
    [-1702, 505],
    [-1702, 460],
    [-1702, 414],
  ] as ReadonlyArray<P2>,
} as const;

/** Comprimento da pista (m). */
export const AEROPORTO_RUNWAY_LENGTH = AEROPORTO.runway.x1 - AEROPORTO.runway.x0;

/** Retângulos pavimentados do lado ar (pista com acostamento, pista de táxi, ligações, pátio). */
export function airsideRects(): Array<{ x0: number; x1: number; z0: number; z1: number }> {
  const R = AEROPORTO.runway;
  const T = AEROPORTO.taxiway;
  const A = AEROPORTO.apron;
  const out = [
    { x0: R.x0, x1: R.x1, z0: R.z - R.w / 2 - R.shoulder, z1: R.z + R.w / 2 + R.shoulder },
    { x0: T.x0 - T.w / 2, x1: T.x1 + T.w / 2, z0: T.z - T.w / 2, z1: T.z + T.w / 2 },
    { x0: A.x0, x1: A.x1, z0: A.z0, z1: A.z1 },
  ];
  for (const x of AEROPORTO.links) out.push({ x0: x - T.w / 2, x1: x + T.w / 2, z0: R.z, z1: T.z });
  return out;
}

/** Ponto em área pavimentada do lado ar (com folga `pad` m). */
export function onAirside(x: number, z: number, pad = 0): boolean {
  return airsideRects().some((r) => x >= r.x0 - pad && x <= r.x1 + pad && z >= r.z0 - pad && z <= r.z1 + pad);
}

/** Distância (m) até a área do aeroporto (0 dentro): a mata fica longe dela. */
export function airportDistance(x: number, z: number): number {
  const a = AEROPORTO.area;
  return Math.hypot(Math.max(a.x0 - x, 0, x - a.x1), Math.max(a.z0 - z, 0, z - a.z1));
}
