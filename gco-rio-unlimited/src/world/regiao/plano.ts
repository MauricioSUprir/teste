import { AEROPORTO, airportDistance } from "./aeroporto";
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
 *
 * No oeste e no meio (v0.13.0): o Distrito Industrial colado no Cais Velho
 * (a via expressa passa por dentro dele), a Lagoa das Garças com o parque no
 * vale da via, os Sítios do Vale entre a lagoa e o Jardim do Alto, e a Vila
 * Aurora no alto da crista, com saída no alto da Estrada do Mirante.
 */

export interface DistrictSpec {
  id: "porto" | "centro" | "jardim" | "industria" | "lagoa" | "sitios" | "vila" | "aero" | "aeroporto";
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
  // ---- oeste e meio (v0.13.0) ----
  { id: "industria", name: "Distrito Industrial", x0: -1320, x1: -970, z0: 420, z1: 640, y0: 3.6, y1: 16.8, margin: 80 },
  { id: "lagoa", name: "Lagoa das Garças", x0: -850, x1: -515, z0: 806, z1: 962, y0: 39, y1: 39, margin: 60 },
  { id: "sitios", name: "Sítios do Vale", x0: -505, x1: -262, z0: 838, z1: 935, y0: 39.3, y1: 44.7, margin: 60 },
  { id: "vila", name: "Vila Aurora", x0: -510, x1: -200, z0: 550, z1: 722, y0: 86, y1: 86, margin: 70 },
  // aeroclube (v0.15.0, era a pista provisória): vale aplainado no noroeste, na altura do fundo do Jardim do Alto
  { id: "aero", name: "Aeroclube Serra-Mar", x0: -1300, x1: -330, z0: 1040, z1: 1130, y0: 52.5, y1: 52.5, margin: 70 },
  // aeroporto internacional (v0.15.0): planície do litoral oeste, no nível do mar (aeroporto.ts)
  {
    id: "aeroporto",
    name: AEROPORTO.name,
    x0: AEROPORTO.area.x0,
    x1: AEROPORTO.area.x1,
    z0: AEROPORTO.area.z0,
    z1: AEROPORTO.area.z1,
    y0: AEROPORTO.area.y,
    y1: AEROPORTO.area.y,
    margin: AEROPORTO.area.margin,
  },
];

/**
 * Lagoa das Garças (v0.13.0): elipse de água no meio do parque, com a pista
 * de caminhada em volta e a Avenida da Lagoa por fora. `water` é a altura da
 * superfície; o fundo desce até `depth` m abaixo dela.
 */
export const LAGOA = { x: -682, z: 884, rx: 112, rz: 40, water: 38.35, depth: 3.2, shore: 0.25 } as const;

/** Distância "elíptica" até o centro da lagoa (1 = margem da água). */
export const lagoaE = (x: number, z: number): number => Math.hypot((x - LAGOA.x) / LAGOA.rx, (z - LAGOA.z) / LAGOA.rz);

/**
 * Distância aproximada (m) até a margem da lagoa, positiva fora e negativa
 * dentro: (e − 1) / |∇e|. Boa perto da margem, onde ela é usada (barranco,
 * borda de pedra e até onde vai a água).
 */
export function lagoaDist(x: number, z: number): number {
  const dx = x - LAGOA.x;
  const dz = z - LAGOA.z;
  const e = Math.hypot(dx / LAGOA.rx, dz / LAGOA.rz);
  if (e < 1e-6) return -LAGOA.rz;
  const g = Math.hypot(dx / (LAGOA.rx * LAGOA.rx), dz / (LAGOA.rz * LAGOA.rz)) / e;
  return (e - 1) / g;
}

/** Ponto a `d` m da margem (para fora), no ângulo `a` da elipse (o mesmo parâmetro de `lagoaE`). */
export function lagoaAt(a: number, d: number): [number, number] {
  const c = Math.cos(a);
  const s = Math.sin(a);
  const nx = c / LAGOA.rx;
  const nz = s / LAGOA.rz;
  const l = Math.hypot(nx, nz);
  return [LAGOA.x + LAGOA.rx * c + (d * nx) / l, LAGOA.z + LAGOA.rz * s + (d * nz) / l];
}

/** Largura (m) do barranco gramado: da beira da água ao plano do parque. */
export const LAGOA_BANK = 6;
/**
 * Borda de pedra: de `d0` (dentro da água) a `d1` m da margem; tampo `top` m
 * acima da água. Por dentro ela desce em rampa até o fundo (de `d0` a
 * `ramp`, ~15°): quem sai da água sobe andando. Com degraus (testados com
 * 35 cm e com dois de 17 cm) o boneco ficava preso na beira; a rampa não prende.
 */
export const LAGOA_BORDA = { d0: -0.25, d1: 3.4, top: 0.1, ramp: -1.6 } as const;
/** Até onde a água da lagoa chega (m além da margem): fica embaixo da borda de pedra. */
export const LAGOA_EDGE = 0.5;

/** Nível da água da lagoa em (x, z), ou −∞ fora dela. */
export function lagoaSurfaceAt(x: number, z: number): number {
  return lagoaDist(x, z) < LAGOA_EDGE ? LAGOA.water : -Infinity;
}

/** Profundidade da lagoa em (x, z) sobre o chão dado (0 fora dela). */
export function lagoaDepthAt(x: number, z: number, ground: (x: number, z: number) => number): number {
  return lagoaDist(x, z) < LAGOA_EDGE ? Math.max(0, LAGOA.water - ground(x, z)) : 0;
}

export const LAGOA_PISTA = { e0: 1.1, e1: 1.15 } as const;

export const districtY = (d: DistrictSpec, z: number): number => d.y0 + ((d.y1 - d.y0) * (z - d.z0)) / (d.z1 - d.z0);

/** Limites da área jogável (paredes invisíveis por fora). */
/**
 * Aeródromo Serra-Mar (v0.15.0): pista provisória de 920 × 30 m num vale
 * aplainado no noroeste, com pátio e hangar na ponta leste. A serra fica a
 * oeste e ao norte: os aviões da IA decolam e pousam rumo ao oeste (cabeceira
 * 27) e viram para o sul logo depois de sair do chão.
 */
export const AERO = {
  /** Piso da pista e do pátio (o chão do bairro fica 0,35 abaixo do plano; o piso, 4 cm acima do chão). */
  floor: 52.5 - 0.35 + 0.04,
  runway: { x0: -1280, x1: -360, z: 1092, w: 30 },
  /** Área de giro na cabeceira oeste: a pista alarga para os aviões darem a volta. */
  pad: { x0: -1280, x1: -1244, w: 50 },
  apron: { x0: -515, x1: -340, z0: 1044, z1: 1077 },
  /** Hangar aberto para o leste, na ponta oeste do pátio. */
  hangar: { x0: -515, x1: -482, z0: 1046, z1: 1074 },
  /** Vaga do jatinho do jogador (nariz para a pista, rumo norte). */
  playerStand: { x: -362, z: 1062, yaw: 0 },
  /** Vagas dos aviões da IA (nariz para o oeste, saem pela direita e entram pela esquerda). */
  aiStands: [
    { x: -400, z: 1062, yaw: -Math.PI / 2 },
    { x: -450, z: 1062, yaw: -Math.PI / 2 },
  ],
  /** Acesso de carro: da ponta oeste da Rua das Acácias até o pátio (desvia da casa da esquina). */
  drive: [
    [-214, 1055],
    [-228, 1063],
    [-256, 1068],
    [-300, 1068],
    [-342, 1064],
  ] as ReadonlyArray<P2>,
  driveWidth: 8,
} as const;

/** Ponto dentro da pista (com a área de giro) ou do pátio, com folga `pad` m. */
export function onAirfield(x: number, z: number, pad = 0): boolean {
  const R = AERO.runway;
  const hw = (x <= AERO.pad.x1 ? AERO.pad.w : R.w) / 2 + pad;
  if (x >= R.x0 - pad && x <= R.x1 + pad && Math.abs(z - R.z) <= hw) return true;
  const A = AERO.apron;
  return x >= A.x0 - pad && x <= A.x1 + pad && z >= A.z0 - pad && z <= A.z1 + pad;
}

/**
 * Distância (m) até a pista (com a área de giro) e o pátio do aeródromo. Em
 * volta dele a mata é cortada (grama aparada, área limpa como num aeroporto de
 * verdade).
 */
export function airfieldDistance(x: number, z: number): number {
  const R = AERO.runway;
  const A = AERO.apron;
  const rect = (x0: number, x1: number, z0: number, z1: number) => Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1));
  return Math.min(rect(R.x0, R.x1, R.z - AERO.pad.w / 2, R.z + AERO.pad.w / 2), rect(A.x0, A.x1, A.z0, A.z1), airportDistance(x, z));
}

/** Distância (m) até o eixo do acesso de carro do aeródromo. */
export function airfieldDriveDistance(x: number, z: number): number {
  const P = AERO.drive;
  let d = Infinity;
  for (let i = 0; i + 1 < P.length; i++) {
    const [ax, az] = P[i]!;
    const [bx, bz] = P[i + 1]!;
    const vx = bx - ax;
    const vz = bz - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz)));
    d = Math.min(d, Math.hypot(x - ax - vx * t, z - az - vz * t));
  }
  return d;
}

/** Largura da faixa limpa em volta do aeródromo (m), sem contar o acesso. */
export const AIRFIELD_CLEAR = 110;

/** Área jogável: no oeste vai até depois do aeroporto internacional (v0.15.0). */
export const MAP_LIMITS = { x0: -3560, x1: 1350, z1: 1150 } as const;

/** Onde o mar encontra a terra fora da praia (pontos x, z da linha d'água). */
export const COAST_WEST: readonly P2[] = [
  // a praia vai até |x| = 520 e a beira até z = -88 (v0.23.0): a costa começa lá
  [-512, -90], [-545, -124], [-600, -96], [-660, -58], [-720, -66], [-780, -48], [-815, -40],
  // depois do Cais Velho, a costa segue reta pela planície do aeroporto (v0.15.0)
  [-1325, -40], [-1400, -50], [-1500, -60], [-1700, -64], [-2300, -68], [-2900, -66], [-3500, -64], [-3800, -70], [-4300, -100], [-5000, -150],
];
export const COAST_EAST: readonly P2[] = [
  [512, -90], [528, -126], [545, -152], [610, -176], [690, -158], [740, -86], [785, -50], [815, -40],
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

/** Pontos de uma elipse fechada (anel de rua), começando embaixo (z mínimo) e girando no sentido anti-horário visto de cima. */
export function ellipse(cx: number, cz: number, rx: number, rz: number, n: number): P2[] {
  const out: P2[] = [];
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + (2 * Math.PI * i) / n;
    out.push([Math.round((cx + rx * Math.cos(a)) * 10) / 10, Math.round((cz + rz * Math.sin(a)) * 10) / 10]);
  }
  return out;
}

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

  // ---- Distrito Industrial (v0.13.0): galpões e fábricas; a via expressa passa por dentro ----
  { id: "industrial", name: "Avenida da Indústria", cls: "rua", district: "industria", end: { on: "via-oeste" }, ctrl: [[-1300, 470], [-1180, 470], [-1052, 470]] },
  { id: "caldeiras", name: "Rua das Caldeiras", cls: "rua", district: "industria", end: { on: "via-oeste" }, ctrl: [[-1300, 592], [-1150, 592], [-1064, 598], [-1012, 610], [-982, 596]] },
  { id: "fundicao", name: "Rua da Fundição", cls: "rua", district: "industria", start: { on: "industrial" }, end: { on: "caldeiras" }, ctrl: [[-1300, 470], [-1300, 531], [-1300, 592]] },
  { id: "gasometro", name: "Rua do Gasômetro", cls: "rua", district: "industria", start: { on: "industrial" }, end: { on: "caldeiras" }, ctrl: [[-1150, 470], [-1150, 531], [-1150, 592]] },
  // sai da Rua da Alfândega (Cais Velho) e sobe até a Avenida da Indústria
  // aeroporto internacional (v0.15.0): sai da ponta oeste da Avenida da Indústria e passa em frente ao terminal
  {
    id: "aeroporto",
    name: "Avenida do Aeroporto",
    cls: "rua",
    start: { on: "industrial" },
    ctrl: [[-1300, 470], [-1360, 476], [-1440, 492], [-1540, AEROPORTO.avenueZ], [-1700, AEROPORTO.avenueZ], [-1900, AEROPORTO.avenueZ], [-2100, AEROPORTO.avenueZ], [-2300, AEROPORTO.avenueZ], [-2500, AEROPORTO.avenueZ], [-2700, AEROPORTO.avenueZ], [-2860, AEROPORTO.avenueZ]],
  },
  { id: "aeroporto-servico", name: "Acesso de Serviço", cls: "rua", start: { on: "aeroporto" }, ctrl: [...AEROPORTO.serviceRoad] },
  { id: "usina", name: "Rua da Usina", cls: "rua", start: { on: "alfandega" }, end: { on: "industrial" }, ctrl: [[-1150, 322], [-1150, 396], [-1150, 470]] },

  // ---- Lagoa das Garças: avenida em volta do parque, mão única ----
  { id: "lagoa", name: "Avenida da Lagoa", cls: "rua", district: "lagoa", closed: true, oneWay: true, ctrl: ellipse(LAGOA.x, LAGOA.z, LAGOA.rx + 30, LAGOA.rz + 30, 16) },
  { id: "lagoa-acesso", name: "Acesso da Lagoa", cls: "rua", start: { on: "via-oeste" }, end: { on: "lagoa" }, ctrl: [[-682, 758], [-682, 786], [-682, 814]] },

  // ---- Sítios do Vale: estrada no fundo do vale, entre a lagoa e o Jardim do Alto ----
  { id: "sitios", name: "Estrada dos Sítios", cls: "estrada", district: "sitios", ctrl: [[-500, 884], [-440, 879], [-380, 887], [-320, 881], [-268, 886]] },
  { id: "sitios-lagoa", name: "Estrada dos Sítios", cls: "estrada", start: { on: "lagoa" }, end: { on: "sitios" }, ctrl: [[-540, 884], [-520, 884], [-500, 884]] },
  { id: "sitios-jardim", name: "Subida do Jardim", cls: "estrada", start: { on: "sitios" }, end: { on: "ipes" }, ctrl: [[-268, 886], [-256, 914], [-240, 940], [-226, 958]] },
  { id: "sitios-acesso", name: "Acesso dos Sítios", cls: "estrada", start: { on: "via-oeste" }, end: { on: "sitios" }, ctrl: [[-400, 817], [-400, 850], [-400, 883]] },

  // ---- Vila Aurora: no alto da crista, quadras em volta do largo da capela ----
  { id: "hortensias", name: "Rua das Hortênsias", cls: "rua", district: "vila", ctrl: [[-492, 580], [-356, 580], [-220, 580]] },
  { id: "cruzeiro", name: "Rua do Cruzeiro", cls: "rua", district: "vila", ctrl: [[-492, 692], [-356, 692], [-220, 692]] },
  { id: "poco", name: "Rua do Poço", cls: "rua", district: "vila", start: { on: "hortensias" }, end: { on: "cruzeiro" }, ctrl: [[-492, 580], [-492, 636], [-492, 692]] },
  { id: "sol", name: "Rua do Sol", cls: "rua", district: "vila", start: { on: "hortensias" }, end: { on: "cruzeiro" }, ctrl: [[-220, 580], [-220, 636], [-220, 692]] },
  {
    id: "largo-aurora",
    name: "Largo da Aurora",
    cls: "rua",
    district: "vila",
    closed: true,
    oneWay: true,
    ctrl: [[-356, 606], [-328, 607], [-318, 616], [-316, 636], [-318, 656], [-328, 665], [-356, 666], [-384, 665], [-394, 656], [-396, 636], [-394, 616], [-384, 607]],
  },
  { id: "aurora", name: "Rua da Aurora", cls: "rua", district: "vila", start: { on: "largo-aurora" }, end: { on: "sol" }, ctrl: [[-316, 636], [-268, 636], [-220, 636]] },
  { id: "capela", name: "Rua da Capela", cls: "rua", district: "vila", start: { on: "poco" }, end: { on: "largo-aurora" }, ctrl: [[-492, 636], [-444, 636], [-396, 636]] },
  { id: "forno", name: "Travessa do Forno", cls: "rua", district: "vila", start: { on: "largo-aurora" }, end: { on: "cruzeiro" }, ctrl: [[-356, 666], [-356, 679], [-356, 692]] },
  { id: "bica", name: "Travessa da Bica", cls: "rua", district: "vila", start: { on: "hortensias" }, end: { on: "largo-aurora" }, ctrl: [[-356, 580], [-356, 593], [-356, 606]] },
  // sai do alto da Estrada do Mirante (perto do mirante) e entra na vila pela Rua do Sol
  { id: "subida-aurora", name: "Subida da Aurora", cls: "rua", start: { on: "mirante" }, end: { on: "sol" }, ctrl: [[-72, 645], [-82, 668], [-116, 684], [-162, 680], [-192, 652], [-220, 636]] },

  // ---- comunidades novas (v0.22.0): estrada no pé de cada morro, saindo da estrada do litoral ----
  // o eixo fica a 6 m da borda da comunidade (favela/layout.ts, ACCESS_ROAD_OFFSET): as entradas saem da beira do asfalto
  { id: "guindaste", name: "Estrada do Guindaste", cls: "estrada", start: { on: "costao-oeste" }, ctrl: [[-796, 52], [-796, 90], [-796, 150], [-796, 220], [-796, 290], [-796, 342]] },
  { id: "sino", name: "Estrada do Sino", cls: "estrada", start: { on: "costao-leste" }, ctrl: [[800, 46], [797, 72], [796, 100], [796, 160], [796, 230], [796, 290], [796, 342]] },
];

/** Praças com igreja no meio do largo: o largo (rua fechada em volta) e o bairro. */
export const LARGOS: ReadonlyArray<{ road: string; district: DistrictSpec["id"]; church: { w: number; d: number; back: number } }> = [
  { road: "largo", district: "centro", church: { w: 18, d: 26, back: 6 } },
  { road: "largo-aurora", district: "vila", church: { w: 15, d: 21, back: 9 } },
];

/** Praça do Centro Antigo (dentro do Largo da Matriz) e a igreja no fundo dela. */
export const CENTRO_PRACA = { x: 1060, z: 220, w: 64, d: 46 } as const;
