/**
 * Circuito dos aviões da IA no Aeroporto Internacional Baía Serena (dados
 * puros, sem Babylon). Usa o mesmo construtor de rotas da pista provisória
 * (retas e arcos, com velocidade e altura de cada trecho).
 *
 * Tudo na pista 09 (rumo leste), com o vento do mar:
 *
 *   portão ─(pushback)─ pista de táxi do pátio (z 300, rumo oeste)
 *         ─ entrada oeste do pátio ─ pista de táxi paralela (z 190, rumo oeste)
 *         ─ ligação da cabeceira 09 ─ PONTO DE ESPERA (antes da pista)
 *   ponto de espera ─ entra na pista ─ corrida ─ decola rumo leste ─ sobe
 *         ─ curva de 180° à direita, por cima do mar ─ perna do vento (rumo
 *           oeste, sobre o mar) ─ PORTÃO Q (começo da curva base)
 *   portão Q ─ curva base de 180° à direita descendo ─ reta final pela
 *         planície do oeste ─ toque ─ freada ─ sai na ligação do meio
 *         ─ cruza a paralela ─ faixa de entrada do pátio (z 250, rumo leste)
 *         ─ entra de nariz no portão
 *
 * Quem sai usa a faixa do pátio de z 300 (rumo oeste) e quem chega a de z 250
 * (rumo leste): os dois nunca se encontram de frente.
 */
import { AEROPORTO } from "../world/regiao/aeroporto";
import { ALBATROZ, type AircraftSpec, FRAGATA } from "./flight";
import { AI_SPEED, type Route, RouteBuilder } from "./route";

const A = AEROPORTO;
const R = A.runway;
const FLOOR = A.floor;
const N = 0;
const S = Math.PI;
const W = -Math.PI / 2;

/** Rampa de planeio da reta final (tangente de 3,5°). */
export const AP_GLIDE = Math.tan((3.5 * Math.PI) / 180);
/** Toque na pista: 150 m depois da cabeceira 09. */
export const AP_TOUCHDOWN_X = R.x0 + 150;
/** Raio das curvas grandes do circuito (a asa fica em ~40° a 70 m/s). */
export const AP_TURN = 550;
/** Onde a reta final começa (e a curva base acaba), no eixo da pista. */
export const AP_FINAL_X = -4000;
/** Perna do vento: sobre o mar, duas curvas de raio AP_TURN ao sul da pista. */
export const AP_DOWNWIND_Z = R.z - 2 * AP_TURN;
/** Portão Q do pouso: começo da curva base (rumo oeste), já na rampa de planeio. */
export const AP_GATE = {
  x: AP_FINAL_X,
  z: AP_DOWNWIND_Z,
  yaw: W,
  y: FLOOR + (Math.PI * AP_TURN + (AP_TOUCHDOWN_X - AP_FINAL_X)) * AP_GLIDE,
} as const;
/** Ponto de espera na ligação da cabeceira 09 (rumo sul, fora da pista). */
export const AP_HOLD_SHORT = { x: R.x0, z: R.z + R.w / 2 + R.shoulder + 22, yaw: S } as const;
/** Ligação pela qual quem pousa sai da pista. */
export const AP_EXIT_X = A.links[2]!;
/** Faixas do pátio: saída (rumo oeste) e chegada (rumo leste). */
export const AP_LANE_OUT = A.taxilane.z;
export const AP_LANE_IN = 250;

/** Aviões da IA, um por portão: dois aviões de linha e um jatinho executivo no meio. */
export const AI_FLEET: readonly AircraftSpec[] = [FRAGATA, ALBATROZ, FRAGATA];

/** Vagas dos portões usadas pela IA: o nariz de cada avião na linha de parada, virado para o terminal. */
export const AI_GATES: ReadonlyArray<{ x: number; z: number; yaw: number }> = [2, 3, 5].map((i, k) => ({
  x: A.gates[i]!,
  z: A.gateNoseZ - (AI_FLEET[k]!.length - AI_FLEET[k]!.tail),
  yaw: N,
}));

const T = { ...AI_SPEED, taxi: 10, turn: 5, push: 1.6 } as const;
const gnd = (v: number, power = 0.22) => ({ v, y: null, gear: 1, power });

/** Do portão ao ponto de espera: pushback, pátio, paralela e ligação da cabeceira. */
export function apTaxiOutRoute(gate: { x: number; z: number }, index: number): Route {
  const b = new RouteBuilder(`ap-saida-${index}`, gate.x, gate.z, N, 0, null, FLOOR);
  const r = 30;
  // empurrado para trás até a faixa de saída, nariz girando para o oeste
  b.back(gate.z - (AP_LANE_OUT + r), gnd(T.push, 0.12)).backArc(r, 90, -1, gnd(T.push, 0.12));
  // pela faixa de saída até a entrada oeste do pátio e desce até a paralela
  const entry = A.taxilane.entries[0]!;
  b.lineTo("x", entry + 14, gnd(T.taxi))
    .arc(14, 90, -1, gnd(T.turn))
    .lineTo("z", A.taxiway.z + 14, gnd(T.taxi))
    .arc(14, 90, 1, gnd(T.turn));
  // paralela até a cabeceira, ligação até o ponto de espera
  b.lineTo("x", R.x0 + 14, gnd(T.taxi))
    .arc(14, 90, -1, gnd(T.turn))
    .lineTo("z", AP_HOLD_SHORT.z, gnd(0, 0.15));
  return b.build();
}

/** Do ponto de espera ao portão Q: entra na pista, decola rumo leste, curva sobre o mar e perna do vento. */
export function apTakeoffRoute(index: number): Route {
  const b = new RouteBuilder(`ap-decolagem-${index}`, AP_HOLD_SHORT.x, AP_HOLD_SHORT.z, AP_HOLD_SHORT.yaw, 0, null, FLOOR);
  b.lineTo("z", R.z + 14, gnd(T.turn, 0.3)).arc(14, 90, -1, gnd(T.turn, 0.3));
  // corrida e rotação
  b.line(440, { v: T.liftoff, y: null, gear: 1, power: 1, rotate: true });
  // sobe reto (~8°) recolhendo o trem e faz a curva de 180° à direita por cima do mar
  b.line(500, { v: T.climb, y: FLOOR + 500 * Math.tan((8 * Math.PI) / 180), gear: 0, power: 1 });
  b.arc(AP_TURN, 180, 1, { v: T.cruise, y: FLOOR + 240, gear: 0, power: 0.85 });
  // perna do vento rumo oeste, descendo até a altura do portão Q
  b.lineTo("x", AP_GATE.x, { v: T.approach, y: AP_GATE.y, gear: 0, power: 0.45 });
  return b.build();
}

/** Do portão Q até a vaga: curva base, reta final, toque, freada, saída pela ligação e entrada de nariz no portão. */
export function apLandingRoute(gate: { x: number; z: number }, index: number): Route {
  const b = new RouteBuilder(`ap-pouso-${index}`, AP_GATE.x, AP_GATE.z, AP_GATE.yaw, T.approach, AP_GATE.y, FLOOR);
  const toTd = AP_TOUCHDOWN_X - AP_FINAL_X;
  // curva base (180° à direita) na rampa, trem baixando
  b.arc(AP_TURN, 180, 1, { v: T.approach, y: FLOOR + toTd * AP_GLIDE, gear: 1, power: 0.3 });
  // reta final e arredondamento
  b.line(toTd - 120, { v: T.approach, y: FLOOR + 120 * AP_GLIDE, gear: 1, power: 0.3 });
  b.line(120, { v: T.touchdown, y: null, gear: 1, power: 0.15, flare: true });
  // freada até a ligação do meio e sai para o norte
  b.lineTo("x", AP_EXIT_X - 20, { v: 7, y: null, gear: 1, power: 0.1 });
  b.arc(20, 90, -1, gnd(6, 0.2));
  // cruza a paralela e entra no pátio pela faixa de chegada (rumo leste)
  b.lineTo("z", AP_LANE_IN - 20, gnd(T.taxi)).arc(20, 90, 1, gnd(T.turn));
  // até o portão e entra de nariz
  b.lineTo("x", gate.x - 30, gnd(T.taxi)).arc(30, 90, -1, gnd(4)).lineTo("z", gate.z, gnd(0, 0.05));
  return b.build();
}

/** Volta de espera: círculo à esquerda (sobre o mar) a partir do portão Q, na altura dele. */
export function apHoldRoute(): Route {
  const b = new RouteBuilder("ap-espera", AP_GATE.x, AP_GATE.z, AP_GATE.yaw, T.approach, AP_GATE.y, FLOOR);
  b.arc(AP_TURN, 360, -1, { v: T.approach, y: AP_GATE.y, gear: 0, power: 0.45 });
  return b.build();
}

/** Ponto em cima da pista (com folga). */
export function onApRunway(x: number, z: number, pad = 8): boolean {
  return x >= R.x0 - pad && x <= R.x1 + pad && Math.abs(z - R.z) <= R.w / 2 + pad;
}

/** Distância percorrida na rota até sair da pista (pouso: fim da curva de saída; decolagem: passou do fim da pista ou 60 m de altura). */
export function runwayClearS(route: Route): number {
  let last = 0;
  for (const p of route.pts) if (onApRunway(p.x, p.z, 0) && p.y < FLOOR + 60) last = p.s;
  return last;
}

