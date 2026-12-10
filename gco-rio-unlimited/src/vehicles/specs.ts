/**
 * Modelos de carro e de moto fictícios da cidade. Medidas em metros, massa em
 * kg, potência em watts. Os nomes são próprios do jogo (nenhuma marca real).
 */
export type BodyType = "hatch" | "sedan" | "suv" | "van" | "picape" | "esportivo" | "perua";
export type MotoStyle = "rua" | "esporte" | "scooter" | "trilha";

/** O que motor, câmbio e suspensão precisam saber de qualquer veículo. */
export interface DriveSpec {
  mass: number;
  power: number;
  /** Velocidade máxima (m/s). */
  topSpeed: number;
  drive: "front" | "all" | "rear";
}

/** Medidas comuns a carros e motos. */
interface BaseSpec extends DriveSpec {
  id: string;
  /** Nome do modelo mostrado no jogo. */
  name: string;
  length: number;
  width: number;
  height: number;
  wheelbase: number;
  wheelRadius: number;
  wheelWidth: number;
  /** Altura da carroceria (ou do quadro) em relação ao chão (vão livre). */
  clearance: number;
}

export interface CarSpec extends BaseSpec {
  kind: "car";
  body: BodyType;
  /** Distância entre os centros das rodas de um mesmo eixo. */
  track: number;
  drive: "front" | "all";
  /** Perfil vertical da carroceria (alturas em m ao longo do comprimento, de trás para a frente). */
  profile: {
    /** Linha de cintura / tampa do porta-malas / capô: pares [t, y]. */
    belt: Array<[number, number]>;
    /** Teto do habitáculo: pares [t, y]; fora deste intervalo não há vidro. */
    roof: Array<[number, number]>;
    /** Trecho do teto pintado (entre o vidro traseiro e o para-brisa). */
    roofPanel: [number, number];
  };
  /** Quanto o habitáculo estreita para cima (m de recuo por m de altura). Padrão 0,3 (carro); van quase reta. */
  tumble?: number;
  /**
   * Janelas das laterais (trechos de t com vidro; o resto é lataria pintada) e
   * a altura delas acima da linha de cintura (m; acima disso, lataria até o
   * teto). Sem isso: vidro do começo ao fim do habitáculo, com a coluna B.
   */
  windows?: { spans: Array<[number, number]>; height: number };
  /** Caixa de colisão do habitáculo: comprimento (fração do carro) e deslocamento para a frente (fração). Padrão [0,42; −0,04]. */
  cabin?: [number, number];
  /**
   * Caçamba aberta (picape, v0.19.0): de `t0` a `t1` a carroceria não tem
   * tampa; as paredes têm `wall` m de espessura e o assoalho fica na altura
   * `floor` (m do chão).
   */
  bed?: { t0: number; t1: number; floor: number; wall: number };
  /** Colunas pretas a mais nos vidros das laterais (t de cada uma), além da coluna do meio. */
  pillars?: number[];
}

/** Moto (v0.12.0): duas rodas no meio, tração atrás; `width` é a largura do guidão. */
export interface MotoSpec extends BaseSpec {
  kind: "moto";
  style: MotoStyle;
  drive: "rear";
  /** Altura do banco (onde o piloto senta). */
  seatHeight: number;
  /** Ponto do banco onde o piloto senta (z, no espaço da moto). */
  seatZ: number;
}

export type VehicleSpec = CarSpec | MotoSpec;

export const isMoto = (s: VehicleSpec): s is MotoSpec => s.kind === "moto";

export const CAR_SPECS: readonly CarSpec[] = [
  {
    kind: "car",
    id: "brisa",
    name: "Brisa",
    body: "hatch",
    length: 3.92,
    width: 1.72,
    height: 1.48,
    wheelbase: 2.5,
    track: 1.47,
    wheelRadius: 0.3,
    wheelWidth: 0.19,
    clearance: 0.16,
    mass: 1050,
    power: 63_000,
    topSpeed: 46,
    drive: "front",
    profile: {
      belt: [[0, 0.62], [0.025, 0.8], [0.06, 0.9], [0.12, 0.93], [0.6, 0.95], [0.68, 0.92], [0.9, 0.84], [0.975, 0.72], [1, 0.52]],
      roof: [[0.05, 0.9], [0.1, 1.34], [0.2, 1.46], [0.55, 1.47], [0.62, 1.43], [0.76, 0.93]],
      roofPanel: [0.11, 0.58],
    },
  },
  {
    kind: "car",
    id: "sereno",
    name: "Sereno",
    body: "sedan",
    length: 4.55,
    width: 1.78,
    height: 1.46,
    wheelbase: 2.68,
    track: 1.52,
    wheelRadius: 0.32,
    wheelWidth: 0.21,
    clearance: 0.15,
    mass: 1250,
    power: 100_000,
    topSpeed: 55,
    drive: "front",
    profile: {
      belt: [[0, 0.6], [0.025, 0.78], [0.07, 0.9], [0.2, 0.94], [0.62, 0.96], [0.7, 0.92], [0.92, 0.83], [0.978, 0.7], [1, 0.52]],
      roof: [[0.2, 0.94], [0.3, 1.36], [0.38, 1.44], [0.58, 1.45], [0.63, 1.4], [0.74, 0.96]],
      roofPanel: [0.32, 0.6],
    },
  },
  {
    kind: "car",
    id: "trilha",
    name: "Trilha",
    body: "suv",
    length: 4.38,
    width: 1.84,
    height: 1.68,
    wheelbase: 2.64,
    track: 1.58,
    wheelRadius: 0.36,
    wheelWidth: 0.23,
    clearance: 0.22,
    mass: 1480,
    power: 118_000,
    topSpeed: 50,
    drive: "all",
    profile: {
      belt: [[0, 0.74], [0.02, 0.9], [0.05, 1.02], [0.12, 1.06], [0.62, 1.08], [0.7, 1.05], [0.9, 0.98], [0.975, 0.86], [1, 0.62]],
      roof: [[0.03, 1.02], [0.06, 1.58], [0.12, 1.66], [0.58, 1.68], [0.64, 1.62], [0.76, 1.06]],
      roofPanel: [0.07, 0.6],
    },
  },
  {
    // van de passageiros (a "lotação"): alta, frente curta, quatro janelas de cada lado
    kind: "car",
    id: "mutirao",
    name: "Mutirão",
    body: "van",
    length: 5.25,
    width: 1.96,
    height: 2.3,
    wheelbase: 3.25,
    track: 1.7,
    wheelRadius: 0.35,
    wheelWidth: 0.22,
    clearance: 0.2,
    mass: 2150,
    power: 110_000,
    topSpeed: 41,
    drive: "front",
    profile: {
      belt: [[0, 0.74], [0.015, 1.04], [0.035, 1.12], [0.78, 1.14], [0.84, 1.1], [0.9, 1.02], [0.96, 0.94], [0.99, 0.8], [1, 0.6]],
      roof: [[0.012, 1.13], [0.026, 2.2], [0.05, 2.29], [0.72, 2.3], [0.77, 2.2], [0.865, 1.13]],
      roofPanel: [0.03, 0.75],
    },
    tumble: 0.05,
    windows: { spans: [[0.07, 0.25], [0.28, 0.45], [0.48, 0.63], [0.67, 0.86]], height: 0.72 },
    cabin: [0.84, -0.02],
  },
  {
    // ambulância: a mesma van, fechada atrás (só as janelas da cabine); faixa, letreiro e giroflex em `ambulance.ts`
    kind: "car",
    id: "socorro",
    name: "Socorro",
    body: "van",
    length: 5.25,
    width: 1.96,
    height: 2.3,
    wheelbase: 3.25,
    track: 1.7,
    wheelRadius: 0.35,
    wheelWidth: 0.22,
    clearance: 0.2,
    mass: 2350,
    power: 120_000,
    topSpeed: 42,
    drive: "front",
    profile: {
      belt: [[0, 0.74], [0.015, 1.04], [0.035, 1.12], [0.78, 1.14], [0.84, 1.1], [0.9, 1.02], [0.96, 0.94], [0.99, 0.8], [1, 0.6]],
      roof: [[0.012, 1.13], [0.026, 2.2], [0.05, 2.29], [0.72, 2.3], [0.77, 2.2], [0.865, 1.13]],
      roofPanel: [0, 0.75],
    },
    tumble: 0.05,
    windows: { spans: [[0.67, 0.86]], height: 0.72 },
    cabin: [0.84, -0.02],
  },
  {
    // picape de cabine dupla com caçamba aberta (v0.19.0)
    kind: "car",
    id: "cacamba",
    name: "Caçamba",
    body: "picape",
    length: 5.2,
    width: 1.88,
    height: 1.82,
    wheelbase: 3.1,
    track: 1.6,
    wheelRadius: 0.37,
    wheelWidth: 0.24,
    clearance: 0.24,
    mass: 1900,
    power: 135_000,
    topSpeed: 47,
    drive: "all",
    profile: {
      belt: [[0, 0.78], [0.012, 1.02], [0.03, 1.08], [0.6, 1.1], [0.7, 1.08], [0.9, 1.02], [0.975, 0.9], [1, 0.66]],
      roof: [[0.385, 1.1], [0.392, 1.74], [0.42, 1.81], [0.62, 1.82], [0.67, 1.74], [0.78, 1.08]],
      roofPanel: [0.4, 0.64],
    },
    bed: { t0: 0.045, t1: 0.375, floor: 0.8, wall: 0.05 },
    cabin: [0.38, 0.08],
  },
  {
    // esportivo baixo de dois lugares (v0.19.0): raro na rua, o mais rápido da cidade
    kind: "car",
    id: "relampago",
    name: "Relâmpago",
    body: "esportivo",
    length: 4.46,
    width: 1.92,
    height: 1.22,
    wheelbase: 2.62,
    track: 1.64,
    wheelRadius: 0.34,
    wheelWidth: 0.27,
    clearance: 0.11,
    mass: 1380,
    power: 300_000,
    topSpeed: 75,
    drive: "all",
    profile: {
      belt: [[0, 0.6], [0.025, 0.76], [0.07, 0.84], [0.28, 0.86], [0.55, 0.83], [0.72, 0.76], [0.92, 0.64], [0.985, 0.54], [1, 0.42]],
      roof: [[0.1, 0.85], [0.24, 1.1], [0.36, 1.2], [0.48, 1.22], [0.54, 1.18], [0.7, 0.8]],
      roofPanel: [0.33, 0.51],
    },
    tumble: 0.42,
    cabin: [0.34, 0.0],
  },
  {
    // perua (station wagon) de família (v0.19.0): o teto vai até a traseira
    kind: "car",
    id: "viajante",
    name: "Viajante",
    body: "perua",
    length: 4.62,
    width: 1.76,
    height: 1.5,
    wheelbase: 2.68,
    track: 1.5,
    wheelRadius: 0.31,
    wheelWidth: 0.2,
    clearance: 0.15,
    mass: 1320,
    power: 96_000,
    topSpeed: 52,
    drive: "front",
    profile: {
      belt: [[0, 0.6], [0.02, 0.8], [0.05, 0.9], [0.12, 0.93], [0.62, 0.95], [0.7, 0.92], [0.92, 0.83], [0.978, 0.7], [1, 0.52]],
      roof: [[0.025, 0.9], [0.05, 1.38], [0.1, 1.48], [0.58, 1.5], [0.63, 1.44], [0.75, 0.95]],
      roofPanel: [0.06, 0.6],
    },
    pillars: [0.2],
  },
  {
    // caminhão baú (v0.27.0): só aparece em missão (não entra no sorteio da rua); baú alto e fechado atrás, cabine curta na frente
    kind: "car",
    id: "bau",
    name: "Baú",
    body: "van",
    length: 7.4,
    width: 2.3,
    height: 3.3,
    wheelbase: 4.4,
    track: 1.9,
    wheelRadius: 0.5,
    wheelWidth: 0.3,
    clearance: 0.32,
    mass: 6500,
    power: 190_000,
    topSpeed: 30,
    drive: "all",
    profile: {
      belt: [[0, 0.95], [0.01, 1.2], [0.72, 1.22], [0.74, 1.4], [0.94, 1.42], [0.985, 1.25], [1, 0.95]],
      roof: [[0.005, 1.2], [0.012, 3.25], [0.7, 3.3], [0.712, 2.72], [0.86, 2.75], [0.93, 1.45]],
      roofPanel: [0, 0.865],
    },
    tumble: 0.02,
    windows: { spans: [[0.76, 0.84]], height: 0.85 },
    cabin: [0.95, -0.01],
  },
  {
    // carro-forte (v0.34.0): só em missão; caixa blindada alta e inteiriça, frente curta, janelinhas só na cabine
    kind: "car",
    id: "forte",
    name: "Forte",
    body: "van",
    length: 6.1,
    width: 2.2,
    height: 2.65,
    wheelbase: 3.7,
    track: 1.86,
    wheelRadius: 0.44,
    wheelWidth: 0.28,
    clearance: 0.3,
    mass: 5600,
    power: 185_000,
    topSpeed: 33,
    drive: "all",
    profile: {
      belt: [[0, 0.82], [0.012, 1.14], [0.03, 1.2], [0.8, 1.22], [0.86, 1.16], [0.92, 1.06], [0.97, 0.98], [0.99, 0.85], [1, 0.68]],
      roof: [[0.008, 1.2], [0.02, 2.55], [0.05, 2.62], [0.76, 2.65], [0.8, 2.5], [0.88, 1.22]],
      roofPanel: [0.02, 0.78],
    },
    tumble: 0.02,
    windows: { spans: [[0.78, 0.87]], height: 0.5 },
    cabin: [0.86, -0.02],
  },
];

/** Carros comuns de passeio (os três primeiros): estacionados e no trânsito. A van entra de vez em quando; a ambulância só nos hospitais. */
export const CITY_CARS = 3;
export const VAN = 3;
export const AMBULANCE = 4;
export const PICAPE = 5;
export const ESPORTIVO = 6;
export const PERUA = 7;
/** Caminhão baú: só em missão (fora do sorteio da rua e das vagas). */
export const BAU = 8;
/** Carro-forte (v0.34.0): só em missão, como o baú. */
export const FORTE = 9;

/**
 * Carros de passeio da cidade (índice em CAR_SPECS e peso no sorteio): os
 * três de sempre, a picape e a perua; o esportivo é raro. A van entra à
 * parte (uma vaga em cada sete, um carro em cada oito do trânsito).
 */
export const CITY_CAR_WEIGHTS: ReadonlyArray<readonly [number, number]> = [
  [0, 22],
  [1, 22],
  [2, 16],
  [PICAPE, 15],
  [PERUA, 15],
  [ESPORTIVO, 5],
];

/** Motos da cidade: a Faísca é a mais comum, depois a scooter; a esportiva e a de trilha, menos. */
export const CITY_MOTO_WEIGHTS: ReadonlyArray<readonly [number, number]> = [
  [0, 45],
  [2, 25],
  [1, 15],
  [3, 15],
];

/** Sorteio com pesos a partir de um número de 0 a 1 (um só número do gerador, como antes). */
export function pickWeighted(table: ReadonlyArray<readonly [number, number]>, u: number): number {
  const total = table.reduce((s, [, w]) => s + w, 0);
  let x = Math.min(0.999999, Math.max(0, u)) * total;
  for (const [i, w] of table) {
    if (x < w) return i;
    x -= w;
  }
  return table[table.length - 1]![0];
}

/**
 * Motos: a Faísca é a moto pequena de entrega e de trabalho (a mais comum na
 * rua); a Ventania é a esportiva, rápida e pesada. A massa é a da moto sem o
 * piloto (a física soma o piloto).
 */
export const MOTO_SPECS: readonly MotoSpec[] = [
  {
    kind: "moto",
    id: "faisca",
    name: "Faísca",
    style: "rua",
    length: 2.02,
    width: 0.74,
    height: 1.08,
    wheelbase: 1.3,
    wheelRadius: 0.3,
    wheelWidth: 0.09,
    clearance: 0.17,
    mass: 140,
    power: 10_000,
    topSpeed: 31,
    drive: "rear",
    seatHeight: 0.8,
    seatZ: -0.36,
  },
  {
    kind: "moto",
    id: "ventania",
    name: "Ventania",
    style: "esporte",
    length: 2.08,
    width: 0.7,
    height: 1.12,
    wheelbase: 1.4,
    wheelRadius: 0.31,
    wheelWidth: 0.15,
    clearance: 0.14,
    mass: 175,
    power: 28_000,
    topSpeed: 44,
    drive: "rear",
    seatHeight: 0.83,
    seatZ: -0.34,
  },
  {
    // scooter (v0.19.0): rodas pequenas, assoalho para os pés e escudo na frente das pernas
    kind: "moto",
    id: "cometa",
    name: "Cometa",
    style: "scooter",
    length: 1.86,
    width: 0.7,
    height: 1.16,
    wheelbase: 1.3,
    wheelRadius: 0.23,
    wheelWidth: 0.11,
    clearance: 0.13,
    mass: 118,
    power: 7_500,
    topSpeed: 27,
    drive: "rear",
    seatHeight: 0.78,
    seatZ: -0.3,
  },
  {
    // moto de trilha (v0.19.0): alta, suspensão longa, para-lamas altos e pneus de cravo
    kind: "moto",
    id: "poeira",
    name: "Poeira",
    style: "trilha",
    length: 2.12,
    width: 0.82,
    height: 1.24,
    wheelbase: 1.44,
    wheelRadius: 0.35,
    wheelWidth: 0.11,
    clearance: 0.3,
    mass: 128,
    power: 19_000,
    topSpeed: 37,
    drive: "rear",
    seatHeight: 0.92,
    seatZ: -0.3,
  },
];

/** Cores de moto comuns (vermelho, preto, branco, azul, amarelo, verde, prata). */
export const MOTO_COLORS: ReadonlyArray<[number, number, number]> = [
  [0.6, 0.03, 0.03],
  [0.04, 0.04, 0.045],
  [0.9, 0.9, 0.88],
  [0.06, 0.2, 0.55],
  [0.85, 0.62, 0.05],
  [0.1, 0.4, 0.16],
  [0.62, 0.64, 0.66],
];

/** Cores de carro comuns nas ruas (prata, branco, preto, cinza, vermelho, azul, verde, areia). */
export const CAR_COLORS: ReadonlyArray<[number, number, number]> = [
  [0.62, 0.64, 0.66],
  [0.9, 0.9, 0.88],
  [0.04, 0.04, 0.045],
  [0.3, 0.31, 0.33],
  [0.55, 0.04, 0.04],
  [0.05, 0.16, 0.42],
  [0.06, 0.26, 0.18],
  [0.62, 0.55, 0.42],
];

/** Interpolação suave entre pontos de controle [t, y] (Catmull-Rom monotônica simplificada). */
export function profileAt(points: ReadonlyArray<readonly [number, number]>, t: number): number {
  const first = points[0]!;
  const last = points[points.length - 1]!;
  if (t <= first[0]) return first[1];
  if (t >= last[0]) return last[1];
  let i = 0;
  while (i < points.length - 2 && t > points[i + 1]![0]) i++;
  const [t0, y0] = points[i]!;
  const [t1, y1] = points[i + 1]!;
  const u = (t - t0) / (t1 - t0);
  const s = u * u * (3 - 2 * u); // suaviza as quinas entre trechos
  return y0 + (y1 - y0) * (0.35 * u + 0.65 * s);
}

export const specById = (id: string): CarSpec => CAR_SPECS.find((s) => s.id === id) ?? CAR_SPECS[0]!;

/** Qualquer modelo (carro ou moto) pelo id, para a garagem e o salvamento. */
export const vehicleSpecById = (id: string): VehicleSpec | undefined => CAR_SPECS.find((s) => s.id === id) ?? MOTO_SPECS.find((s) => s.id === id);
