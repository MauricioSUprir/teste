import type { P2 } from "./spline";

/**
 * Plano da região em volta da cidade (dados puros): bairros novos, estradas,
 * via expressa e rotatória. A cidade da orla e as comunidades continuam como
 * estão; tudo aqui fica em volta delas.
 *
 * Eixos como no resto do mundo: X ao longo da praia, Z do mar para o morro.
 *
 *            Jardim do Alto (casas)
 *                   │
 *   via expressa ── rotatória ── via expressa
 *     │                 │                  │
 *   Cais Velho   estrada do mirante   Centro Antigo
 *   (porto)      (curvas fechadas)    (sobrados, praça)
 *     │                 │                  │
 *   estrada do costão ─ cidade da orla ─ estrada da Pedra do Farol
 */

export interface DistrictSpec {
  id: "porto" | "centro" | "jardim";
  name: string;
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  /** Altura do chão no lado do mar (z0) e no fundo (z1): o bairro é um plano. */
  y0: number;
  y1: number;
  /** Faixa (m) em que o morro em volta desce até o bairro. */
  margin: number;
}

export const DISTRICTS: readonly DistrictSpec[] = [
  { id: "porto", name: "Cais Velho", x0: -1320, x1: -820, z0: -40, z1: 400, y0: 2.5, y1: 2.5, margin: 80 },
  { id: "centro", name: "Centro Antigo", x0: 820, x1: 1320, z0: -40, z1: 450, y0: 3, y1: 15, margin: 80 },
  { id: "jardim", name: "Jardim do Alto", x0: -250, x1: 250, z0: 905, z1: 1095, y0: 46, y1: 54, margin: 70 },
];

export const districtY = (d: DistrictSpec, z: number): number => d.y0 + ((d.y1 - d.y0) * (z - d.z0)) / (d.z1 - d.z0);

/** Limites da área jogável (paredes invisíveis por fora). */
export const MAP_LIMITS = { x0: -1350, x1: 1350, z1: 1150 } as const;

/** Onde o mar encontra a terra fora da praia (pontos x, z da linha d'água). */
export const COAST_WEST: readonly P2[] = [
  [-412, -60], [-460, -92], [-530, -122], [-600, -96], [-660, -58], [-720, -66], [-780, -48], [-815, -40],
  [-1325, -40], [-1380, -62], [-1460, -110], [-1600, -150], [-1800, -170],
];
export const COAST_EAST: readonly P2[] = [
  [412, -60], [470, -100], [540, -150], [610, -176], [690, -158], [740, -86], [785, -50], [815, -40],
  [1325, -40], [1380, -66], [1470, -116], [1600, -150], [1800, -170],
];

/** Pedra do Farol: domo de granito na ponta leste (marco da paisagem). */
export const PEDRA_DO_FAROL = { x: 640, z: -92, r: 112, h: 128 } as const;

export type RoadClass = "estrada" | "expressa" | "rua" | "anel";

/** Seção de cada tipo de via (m). Faixas por sentido; o anel é mão única. */
export const ROAD_CLASS: Readonly<Record<RoadClass, { lanes: number; laneW: number; median: number; shoulder: number; sidewalk: number; speed: number; maxGrade: number }>> = {
  estrada: { lanes: 1, laneW: 3.5, median: 0, shoulder: 1.4, sidewalk: 0, speed: 50, maxGrade: 0.085 },
  expressa: { lanes: 2, laneW: 3.5, median: 2.6, shoulder: 1.6, sidewalk: 0, speed: 80, maxGrade: 0.06 },
  rua: { lanes: 1, laneW: 3.4, median: 0, shoulder: 0.5, sidewalk: 3, speed: 40, maxGrade: 0.1 },
  anel: { lanes: 1, laneW: 5.5, median: 0, shoulder: 1, sidewalk: 0, speed: 30, maxGrade: 0.06 },
};

/** Meia largura do asfalto (sem calçada). */
export function roadHalfWidth(cls: RoadClass): number {
  const c = ROAD_CLASS[cls];
  const lanes = cls === "anel" ? c.laneW : 2 * c.lanes * c.laneW;
  return (lanes + c.median) / 2 + c.shoulder;
}

/** Ponta de uma via: solta, presa num nó da cidade (altura 0) ou encostada noutra via. */
export type RoadEnd = { city: true } | { on: string } | null;

export interface RoadPlan {
  id: string;
  name: string;
  cls: RoadClass;
  /** Pontos de controle (curva suave passa por eles). */
  ctrl: readonly P2[];
  /** Anel fechado (o último ponto liga no primeiro). */
  closed?: boolean;
  /** Mão única no sentido dos pontos. */
  oneWay?: boolean;
  start?: RoadEnd;
  end?: RoadEnd;
  /** Bairro a que a rua pertence (altura do plano do bairro, com calçadas). */
  district?: DistrictSpec["id"];
  /** Rampa máxima própria (senão a do tipo). */
  maxGrade?: number;
  /** Largura extra no começo (m de cada lado), afinando em `taper` m: saída da avenida. */
  flare?: { extra: number; taper: number };
}

/** Arco de círculo (pontos de controle de uma curva fechada, o "cotovelo"). */
export function arc(cx: number, cz: number, r: number, a0: number, a1: number, n: number): P2[] {
  const out: P2[] = [];
  for (let i = 0; i <= n; i++) {
    const a = a0 + ((a1 - a0) * i) / n;
    out.push([cx + r * Math.cos(a), cz + r * Math.sin(a)]);
  }
  return out;
}

const D = Math.PI / 180;

/** Passagem na calçada do fim da cidade por onde sai a Estrada do Mirante (x = 71, 9,8 m de asfalto). */
export const MIRANTE_GATE = { x0: 65.5, x1: 76.5 } as const;

/** Centro e raio da rotatória do alto. */
export const ROTATORIA = { x: 0, z: 842, r: 24 } as const;
const R = ROTATORIA;

export const ROAD_PLANS: readonly RoadPlan[] = [
  // ---- estradas do litoral, saindo das pontas da avenida da orla ----
  {
    id: "costao-oeste",
    name: "Estrada do Costão",
    cls: "estrada",
    start: { city: true },
    end: { on: "cais" },
    flare: { extra: 4.5, taper: 45 },
    ctrl: [[-298, 22.1], [-326, 22.6], [-362, 34], [-404, 50], [-456, 58], [-516, 56], [-566, 46], [-614, 30], [-664, 8], [-712, 4], [-754, 22], [-796, 52], [-842, 72]],
  },
  {
    id: "costao-leste",
    name: "Estrada da Pedra do Farol",
    cls: "estrada",
    start: { city: true },
    end: { on: "beira-mar" },
    flare: { extra: 4.5, taper: 45 },
    ctrl: [[298, 22.1], [326, 22.6], [362, 34], [404, 50], [456, 58], [516, 60], [572, 64], [626, 64], [676, 58], [722, 48], [762, 40], [800, 46], [842, 58]],
  },

  // ---- estrada do mirante: sobe o morro atrás da cidade em zigue-zague ----
  {
    id: "mirante",
    name: "Estrada do Mirante",
    cls: "estrada",
    start: { city: true },
    end: { on: "rotatoria" },
    maxGrade: 0.11,
    ctrl: [
      // sai da cidade e vai até o pé da encosta
      [71, 335.6], [71, 352], [68, 376], [54, 412], [30, 442], [-10, 462], [-70, 472], [-120, 476],
      // três cotovelos subindo a encosta (raio de 18 m)
      ...arc(-146, 494, 18, -90 * D, -270 * D, 6),
      [-110, 514], [-40, 526], [30, 538], [78, 546],
      ...arc(100, 564, 18, -90 * D, 90 * D, 6),
      [66, 584], [0, 592], [-70, 598], [-118, 604],
      ...arc(-140, 622, 18, -90 * D, -270 * D, 6),
      [-104, 641], [-40, 646], [10, 646],
      // mirante no alto; desce em curvas largas até a rotatória
      [60, 650], [118, 666], [170, 696], [204, 736], [196, 776], [150, 798], [84, 804], [30, 808], [0, 818],
    ],
  },

  // ---- rotatória do alto e a via expressa ----
  {
    id: "rotatoria",
    name: "Rotatória do Alto",
    cls: "anel",
    closed: true,
    oneWay: true,
    ctrl: arc(R.x, R.z, R.r, -90 * D, 260 * D, 35),
  },
  {
    id: "via-oeste",
    name: "Via Expressa Serra-Mar",
    cls: "expressa",
    start: { on: "estiva" },
    end: { on: "rotatoria" },
    ctrl: [[-1060, 392], [-1058, 450], [-1036, 520], [-980, 596], [-890, 668], [-770, 728], [-630, 774], [-480, 806], [-330, 826], [-190, 838], [-90, 842], [-24, 842]],
  },
  {
    id: "via-leste",
    name: "Via Expressa Serra-Mar",
    cls: "expressa",
    start: { on: "rotatoria" },
    end: { on: "convento" },
    ctrl: [[24, 842], [90, 842], [190, 836], [330, 818], [480, 786], [630, 736], [770, 670], [890, 594], [980, 520], [1040, 464], [1060, 446]],
  },
  {
    id: "jardim-acesso",
    name: "Rua do Jardim",
    cls: "rua",
    start: { on: "rotatoria" },
    end: { on: "acacias" },
    ctrl: [[0, 866], [4, 900], [0, 940], [-8, 1000], [-4, 1060]],
  },

  // ---- Cais Velho (porto): grade com o terminal de contêineres na frente ----
  { id: "cais", name: "Avenida do Cais", cls: "rua", district: "porto", ctrl: [[-1240, 72], [-1060, 72], [-842, 72]] },
  { id: "gruas", name: "Rua das Gruas", cls: "rua", district: "porto", start: { on: "cais" }, end: { on: "alfandega" }, ctrl: [[-1240, 72], [-1240, 196], [-1240, 318]] },
  { id: "trapiche", name: "Rua do Trapiche", cls: "rua", district: "porto", start: { on: "cais" }, end: { on: "alfandega" }, ctrl: [[-880, 72], [-880, 196], [-880, 318]] },
  { id: "armazens", name: "Rua dos Armazéns", cls: "rua", district: "porto", start: { on: "gruas" }, end: { on: "trapiche" }, ctrl: [[-1240, 196], [-1060, 196], [-880, 196]] },
  { id: "alfandega", name: "Rua da Alfândega", cls: "rua", district: "porto", start: { on: "gruas" }, end: { on: "trapiche" }, ctrl: [[-1240, 318], [-1150, 322], [-1060, 318], [-970, 314], [-880, 318]] },
  { id: "estiva", name: "Rua da Estiva", cls: "rua", district: "porto", start: { on: "cais" }, ctrl: [[-1060, 72], [-1060, 196], [-1060, 318], [-1060, 392]] },

  // ---- Centro Antigo: ruas tortas em volta do largo da igreja ----
  { id: "beira-mar", name: "Avenida Beira-Mar", cls: "rua", district: "centro", end: { on: "rosario" }, ctrl: [[842, 58], [900, 48], [1000, 42], [1100, 42], [1214, 47]] },
  { id: "direita", name: "Rua Direita", cls: "rua", district: "centro", start: { on: "beira-mar" }, end: { on: "flores" }, ctrl: [[912, 46], [926, 120], [912, 200], [930, 270], [926, 334]] },
  { id: "rosario", name: "Rua do Rosário", cls: "rua", district: "centro", start: { on: "beira-mar" }, end: { on: "flores" }, ctrl: [[1214, 47], [1196, 130], [1214, 210], [1196, 280], [1184, 336]] },
  {
    id: "largo",
    name: "Largo da Matriz",
    cls: "rua",
    district: "centro",
    closed: true,
    oneWay: true,
    // praça de 64 × 48 m no meio (ver CENTRO_PRACA); calçadas por fora e por dentro
    ctrl: [[1060, 186], [1092, 188], [1104, 200], [1106, 220], [1104, 240], [1092, 252], [1060, 254], [1028, 252], [1016, 240], [1014, 220], [1016, 200], [1028, 188]],
  },
  { id: "matriz-o", name: "Rua da Matriz", cls: "rua", district: "centro", start: { on: "direita" }, end: { on: "largo" }, ctrl: [[916, 214], [960, 218], [1014, 220]] },
  { id: "matriz-l", name: "Rua da Matriz", cls: "rua", district: "centro", start: { on: "largo" }, end: { on: "rosario" }, ctrl: [[1106, 220], [1150, 216], [1210, 212]] },
  { id: "comercio", name: "Rua do Comércio", cls: "rua", district: "centro", start: { on: "beira-mar" }, end: { on: "largo" }, ctrl: [[1062, 42], [1056, 110], [1060, 186]] },
  { id: "flores", name: "Rua das Flores", cls: "rua", district: "centro", start: { on: "direita" }, end: { on: "rosario" }, ctrl: [[926, 334], [990, 346], [1060, 350], [1130, 340], [1184, 336]] },
  { id: "convento", name: "Ladeira do Convento", cls: "rua", district: "centro", start: { on: "largo" }, ctrl: [[1060, 254], [1064, 300], [1056, 350], [1062, 410], [1060, 446]] },

  // ---- Jardim do Alto: casas, ruas em curva ----
  { id: "ipes", name: "Rua dos Ipês", cls: "rua", district: "jardim", ctrl: [[-226, 958], [-120, 948], [0, 940], [120, 952], [224, 972]] },
  { id: "acacias", name: "Rua das Acácias", cls: "rua", district: "jardim", ctrl: [[-214, 1052], [-110, 1040], [-4, 1060], [100, 1036], [212, 1046]] },
  { id: "trav-oeste", name: "Travessa das Pitangueiras", cls: "rua", district: "jardim", start: { on: "ipes" }, end: { on: "acacias" }, ctrl: [[-226, 958], [-240, 1004], [-214, 1052]] },
  { id: "trav-leste", name: "Travessa dos Coqueiros", cls: "rua", district: "jardim", start: { on: "ipes" }, end: { on: "acacias" }, ctrl: [[224, 972], [238, 1010], [212, 1046]] },
];

/** Praça do Centro Antigo (dentro do Largo da Matriz) e a igreja no fundo dela. */
export const CENTRO_PRACA = { x: 1060, z: 220, w: 64, d: 46 } as const;
