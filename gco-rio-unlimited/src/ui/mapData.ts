/**
 * O que o minimapa e o mapa grande desenham e não muda durante o jogo: ruas,
 * becos das comunidades, litoral e nomes dos lugares. Montado uma vez.
 */
import { COLONIA, PIER } from "../sea/marina";
import type { Game } from "../core/Game";
import { AEROPORTO } from "../world/regiao/aeroporto";
import { AERO, COAST_EAST, COAST_WEST, DISTRICTS, MAP_LIMITS, PEDRA_DO_FAROL, lagoaAt } from "../world/regiao/plano";
import { PRAIA } from "../world/orla/praia";

export type P = readonly [number, number];

export interface MapRoad {
  /** Largura de referência (m). */
  w: number;
  pts: P[];
  box: [number, number, number, number];
}

export interface MapLabel {
  x: number;
  z: number;
  text: string;
  /** "bairro" (grande), "comunidade", "via" (só de perto), "marco". */
  kind: "bairro" | "comunidade" | "via" | "marco";
}

export interface MapGeometry {
  roads: MapRoad[];
  /** Becos, ladeiras e ruas das comunidades. */
  paths: Array<{ w: number; pts: P[] }>;
  /** Contorno do mar (polígono). */
  sea: P[];
  /** Lagos (polígonos): a Lagoa das Garças. */
  lakes: P[][];
  /** Faixa de areia da praia: x0, x1, z da calçada (0) e da linha d'água. */
  beach: { x0: number; x1: number; z0: number; z1: number };
  /** Retângulos dos bairros e das comunidades (fundo um pouco mais claro). */
  areas: Array<{ x0: number; x1: number; z0: number; z1: number; tint: string }>;
  labels: MapLabel[];
  /** Pedras grandes (círculos). */
  rocks: Array<{ x: number; z: number; r: number }>;
  limits: { x0: number; x1: number; z0: number; z1: number };
}

const box = (pts: readonly P[]): [number, number, number, number] => [
  Math.min(...pts.map((p) => p[0])),
  Math.min(...pts.map((p) => p[1])),
  Math.max(...pts.map((p) => p[0])),
  Math.max(...pts.map((p) => p[1])),
];

/** Meia largura da orla (as ruas da cidade antiga vão de −L a L). */
const ORLA_HALF = PRAIA.half - 8;

export function mapGeometry(game: Game): MapGeometry {
  // ruas da cidade (as arestas da região são desenhadas pela linha de cada via)
  const city = game.graph.edges
    .filter((e) => e.road === undefined)
    .map((e) => {
      const a = game.graph.nodes[e.from]!;
      const b = game.graph.nodes[e.to]!;
      const pts: P[] = [
        [a.x, a.z],
        [b.x, b.z],
      ];
      return { w: 5, pts, box: box(pts) };
    });
  const width = { estrada: 6, expressa: 9, rua: 5, anel: 6 } as const;
  const labels: MapLabel[] = [];
  const region = game.orla.region.net.roads.map((r) => {
    const pts = r.pts.filter((_, i) => i % 2 === 0 || i === r.pts.length - 1).map((p): P => [p[0], p[1]]);
    // nome das estradas e da via expressa no meio delas (aparece de perto)
    if (r.plan.cls !== "rua") {
      const mid = pts[Math.floor(pts.length / 2)]!;
      labels.push({ x: mid[0], z: mid[1], text: r.plan.name, kind: "via" });
    }
    return { w: width[r.plan.cls], pts, box: box(pts) };
  });
  const pw = { entrada: 4.5, rua: 4, ladeira: 3.5, beco: 1.8 } as const;
  const fav = game.orla.favela;
  const paths = fav.sides.flatMap((sd) => sd.paths.map((p) => ({ w: pw[p.kind], pts: p.pts.map((q): P => [q[0], q[1]]) })));
  const areas: MapGeometry["areas"] = [];
  for (const d of DISTRICTS) {
    areas.push({ x0: d.x0, x1: d.x1, z0: d.z0, z1: d.z1, tint: "rgba(232,213,174,0.07)" });
    labels.push({ x: (d.x0 + d.x1) / 2, z: (d.z0 + d.z1) / 2, text: d.name, kind: "bairro" });
  }
  // aeródromo (v0.15.0): pista, pátio e o acesso de carro (ficam fora da rede de ruas)
  const R = AERO.runway;
  const runway: P[] = [
    [R.x0, R.z],
    [R.x1, R.z],
  ];
  const drive: P[] = AERO.drive.map((q): P => [q[0], q[1]]);
  const aero: MapRoad[] = [
    { w: R.w, pts: runway, box: box(runway) },
    { w: AERO.driveWidth, pts: drive, box: box(drive) },
  ];
  areas.push({ x0: AERO.apron.x0, x1: AERO.apron.x1, z0: AERO.apron.z0, z1: AERO.apron.z1, tint: "rgba(200,200,196,0.35)" });
  // aeroporto internacional: pista de 1,8 km, pista de táxi com as ligações, pátio e terminal
  const AR = AEROPORTO.runway;
  const AT = AEROPORTO.taxiway;
  const lines: P[][] = [
    [
      [AR.x0, AR.z],
      [AR.x1, AR.z],
    ],
    [
      [AT.x0, AT.z],
      [AT.x1, AT.z],
    ],
    ...AEROPORTO.links.map((x): P[] => [
      [x, AR.z],
      [x, AT.z],
    ]),
  ];
  lines.forEach((pts, i) => aero.push({ w: i === 0 ? AR.w : AT.w, pts, box: box(pts) }));
  const AA = AEROPORTO.apron;
  const TT = AEROPORTO.terminal;
  areas.push({ x0: AA.x0, x1: AA.x1, z0: AA.z0, z1: AA.z1, tint: "rgba(200,200,196,0.35)" });
  areas.push({ x0: TT.x0, x1: TT.x1, z0: TT.z0, z1: TT.z1, tint: "rgba(236,236,232,0.75)" });
  labels.push({ x: (TT.x0 + TT.x1) / 2, z: TT.z1 + 18, text: "Terminal", kind: "marco" });
  // estacionamento, hangares, quartel dos bombeiros e torre
  const PK = AEROPORTO.parking;
  areas.push({ x0: PK.x0, x1: PK.x1, z0: PK.z0, z1: PK.z1, tint: "rgba(120,124,130,0.35)" });
  for (const h of AEROPORTO.hangars) areas.push({ x0: h.x0, x1: h.x1, z0: h.z0, z1: h.z1, tint: "rgba(214,222,232,0.7)" });
  const FB = AEROPORTO.fire;
  areas.push({ x0: FB.x0, x1: FB.x1, z0: FB.z0, z1: FB.z1, tint: "rgba(222,96,84,0.6)" });
  const TW = AEROPORTO.tower;
  areas.push({ x0: TW.x - 14, x1: TW.x + 14, z0: TW.z - 12, z1: TW.z + 12, tint: "rgba(236,236,232,0.75)" });
  labels.push({ x: (PK.x0 + PK.x1) / 2, z: (PK.z0 + PK.z1) / 2, text: "Estacionamento", kind: "marco" });
  labels.push({ x: (AEROPORTO.hangars[0]!.x0 + AEROPORTO.hangars[AEROPORTO.hangars.length - 1]!.x1) / 2, z: AEROPORTO.hangars[0]!.z1 + 14, text: "Hangares", kind: "marco" });
  labels.push({ x: (FB.x0 + FB.x1) / 2, z: FB.z1 + 14, text: "Bombeiros", kind: "marco" });
  labels.push({ x: TW.x, z: TW.z + 22, text: "Torre", kind: "marco" });
  for (const sd of fav.sides) {
    const all = sd.paths.flatMap((p) => p.pts);
    if (!all.length) continue;
    const [x0, z0, x1, z1] = box(all.map((q): P => [q[0], q[1]]));
    areas.push({ x0, x1, z0, z1, tint: "rgba(242,139,48,0.08)" });
    labels.push({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, text: sd.name, kind: "comunidade" });
  }
  labels.push({ x: 0, z: 70, text: "Orla", kind: "bairro" });
  labels.push({ x: 0, z: game.layout.strips.waterEdge / 2, text: "Praia", kind: "marco" });
  labels.push({ x: PEDRA_DO_FAROL.x, z: PEDRA_DO_FAROL.z, text: "Pedra do Farol", kind: "marco" });
  // barcos (v0.24.0)
  labels.push({ x: PIER.x, z: PIER.z1 - 12, text: "Marina do Cais", kind: "marco" });
  labels.push({ x: COLONIA.x, z: COLONIA.z - 22, text: COLONIA.name, kind: "marco" });
  // quadras da areia (v0.23.0): só aparecem de perto, como os nomes das ruas
  for (const c of game.layout.courts) labels.push({ x: c.x, z: c.z, text: c.kind === "volei" ? "Vôlei" : "Pelada", kind: "via" });
  const w = game.layout.strips.waterEdge;
  const sea: P[] = [...[...COAST_WEST].reverse(), [-ORLA_HALF, w], [ORLA_HALF, w], ...COAST_EAST, [1800, -4000], [-1800, -4000]];
  return {
    roads: [...city, ...region, ...aero],
    paths,
    sea,
    lakes: game.orla.region.net.roads.some((r) => r.plan.id === "lagoa") ? [Array.from({ length: 48 }, (_, i): P => lagoaAt((i / 48) * Math.PI * 2, 0))] : [],
    beach: { x0: -ORLA_HALF, x1: ORLA_HALF, z0: 0, z1: w },
    areas,
    labels,
    rocks: [{ x: PEDRA_DO_FAROL.x, z: PEDRA_DO_FAROL.z, r: PEDRA_DO_FAROL.r * 0.8 }],
    // o mar vai até onde os barcos andam (v0.24.0: a volta do barco de pesca passa de −450)
    limits: { x0: MAP_LIMITS.x0 - 40, x1: MAP_LIMITS.x1 + 40, z0: -520, z1: MAP_LIMITS.z1 + 30 },
  };
}

/** Letra e cor de cada tipo de estabelecimento (minimapa e mapa grande). */
export const PLACE_ICON: Record<string, [string, string]> = {
  banco: ["$", "#f2c14e"],
  garagem: ["G", "#5aa9f0"],
  oficina: ["O", "#f28b30"],
  tiro: ["T", "#e5533d"],
  farmacia: ["+", "#39b879"],
  roupas: ["R", "#c99bff"],
  padaria: ["P", "#e8d5ae"],
  lanchonete: ["L", "#e8d5ae"],
  bar: ["B", "#e8d5ae"],
  mercado: ["M", "#e8d5ae"],
  hospital: ["H", "#ff6b6b"],
  delegacia: ["D", "#6f9bff"],
  presidio: ["#", "#b8b8b8"],
  posto: ["C", "#9be15d"],
  loterica: ["$", "#5fd068"],
  atm: ["24", "#7fc8ff"],
  ambulante: ["A", "#ffb347"],
  imovel: ["V", "#d8d2c4"],
  esconderijo: ["E", "#7ee08a"],
  barcos: ["Ba", "#4fd1e8"],
  // pontos de facção (v0.21.0), na cor de quem manda neles
  "faccao-tubaroes": ["F", "#3d8fe8"],
  "faccao-carcaras": ["F", "#ff8a3d"],
  "faccao-jararacas": ["F", "#b26cf0"],
};

/** Nome de cada tipo, para a legenda do mapa grande. */
export const PLACE_NAME: Record<string, string> = {
  banco: "Banco",
  garagem: "Garagem",
  oficina: "Oficina",
  tiro: "Clube de tiro, caça e pesca",
  farmacia: "Farmácia",
  roupas: "Roupas",
  padaria: "Padaria",
  lanchonete: "Lanchonete",
  bar: "Bar",
  mercado: "Mercado",
  hospital: "Hospital",
  delegacia: "Delegacia",
  presidio: "Presídio",
  posto: "Posto (combustível)",
  loterica: "Lotérica (saque e depósito)",
  atm: "Caixa eletrônico 24h",
  ambulante: "Ambulante",
  imovel: "Imóvel à venda (vira esconderijo)",
  esconderijo: "Seu esconderijo",
  barcos: "Barcos (marina e colônia)",
  "faccao-tubaroes": "Ponto dos Tubarões (aliados)",
  "faccao-carcaras": "Ponto dos Carcarás (rivais)",
  "faccao-jararacas": "Ponto das Jararacas (rivais)",
};

/** Cor do traço do guia para cada tipo de destino. */
export const GUIDE_COLOR = { destino: "#ff4fa3", alvo: "#ffd12e", contato: "#ffd12e" } as const;
