/**
 * Rotas dos aviões da IA (dados puros, sem Babylon): caminhos feitos de retas
 * e arcos, como uma tartaruga que anda e vira, com a velocidade e a altura de
 * cada trecho. Os aviões da IA andam nesses trilhos: o jogo só avança a
 * distância percorrida e lê a pose (posição, rumo, nariz, asa, trem).
 *
 * Pista provisória (plano.ts, AERO): os aviões decolam e pousam rumo ao oeste
 * (a serra fica a oeste e ao norte). Na decolagem viram para o sul logo depois
 * de sair do chão, descem a serra pelo oeste, dão a volta pelo mar, sobem pelo
 * leste até o portão (Q), e do Q fazem a curva base descendo na rampa de
 * planeio até a pista. Se a pista estiver ocupada no Q, dão uma volta inteira
 * de espera no mesmo círculo da base e tentam de novo.
 *
 * Rumo como no resto do jogo: frente = (sen yaw, cos yaw); yaw maior vira para
 * a direita. A posição é a do ponto embaixo das rodas do trem principal.
 */
import { AERO } from "../world/regiao/plano";
import { G } from "./flight";

export interface RoutePoint {
  s: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  roll: number;
  /** Velocidade (m/s) nesse ponto, já com as acelerações e freadas. */
  v: number;
  /** No chão (rodas na pista ou no pátio). */
  ground: boolean;
  /** Trem de pouso (0 recolhido, 1 baixado). */
  gear: number;
  /** Força do motor (0 a 1), para o som e o brilho da turbina. */
  power: number;
}

export interface Route {
  name: string;
  pts: RoutePoint[];
  length: number;
}

/** Distância entre os pontos da rota (m). */
export const ROUTE_STEP = 2;
/** Rampa de planeio da aproximação (tangente: ~5,5°, um pouco mais íngreme por causa do morro na curva base). */
export const GLIDE = 0.0963;
/** Velocidades da IA (m/s): saída do chão, subida, cruzeiro, aproximação, toque. */
export const AI_SPEED = { taxi: 7, turn: 5, backtaxi: 14, liftoff: 62, climb: 66, cruise: 70, approach: 64, touchdown: 60 } as const;
/** Banco máximo nas curvas (rad). */
const MAX_BANK = 0.75;

interface SegOpts {
  /** Velocidade no fim do trecho (no começo vale a do fim do anterior). */
  v: number;
  /** Altura no fim do trecho; `null` = no chão (piso da pista). */
  y: number | null;
  gear?: number;
  power?: number;
  /** Arredonda a altura no fim (arredondamento do pouso). */
  flare?: boolean;
  /** Levanta o nariz nos últimos metros (rotação da decolagem). */
  rotate?: boolean;
  /** De ré (empurrado pelo trator): anda para trás, sem mudar o nariz de lado. */
  reverse?: boolean;
}

interface Seg extends SegOpts {
  kind: "line" | "arc";
  /** Comprimento, raio e lado (1 direita, −1 esquerda) do arco. */
  len: number;
  r: number;
  dir: number;
  /** Pose no começo. */
  x0: number;
  z0: number;
  h0: number;
}

/** Monta um caminho de retas e arcos; cada trecho termina com a velocidade e a altura pedidas. */
export class RouteBuilder {
  private segs: Seg[] = [];
  x: number;
  z: number;
  h: number;

  constructor(
    readonly name: string,
    x: number,
    z: number,
    yaw: number,
    private readonly startV: number,
    private readonly startY: number | null,
    /** Piso da pista (altura das rodas no chão). */
    private readonly floor: number = AERO.floor,
  ) {
    this.x = x;
    this.z = z;
    this.h = yaw;
  }

  /** Reta de `len` m. */
  line(len: number, o: SegOpts): this {
    if (len <= 0) return this;
    this.segs.push({ ...o, kind: "line", len, r: 0, dir: 0, x0: this.x, z0: this.z, h0: this.h });
    this.x += Math.sin(this.h) * len;
    this.z += Math.cos(this.h) * len;
    return this;
  }

  /** Ré em linha reta de `len` m (o nariz continua para onde estava). */
  back(len: number, o: SegOpts): this {
    if (len <= 0) return this;
    this.segs.push({ ...o, reverse: true, kind: "line", len, r: 0, dir: 0, x0: this.x, z0: this.z, h0: this.h });
    this.x -= Math.sin(this.h) * len;
    this.z -= Math.cos(this.h) * len;
    return this;
  }

  /**
   * Ré fazendo curva: o nariz gira `deg` graus para a direita (dir 1) ou para a
   * esquerda (−1) enquanto a cauda vai para o outro lado (o pushback do portão).
   */
  backArc(r: number, deg: number, dir: 1 | -1, o: SegOpts): this {
    const a = (deg * Math.PI) / 180;
    this.segs.push({ ...o, reverse: true, kind: "arc", len: r * a, r, dir, x0: this.x, z0: this.z, h0: this.h });
    const p = arcPoint(this.x, this.z, this.h, r, -dir, -a);
    this.x = p.x;
    this.z = p.z;
    this.h = p.h;
    return this;
  }

  /** Reta até a coordenada `x` ou `z` (o rumo tem de apontar para ela). */
  lineTo(axis: "x" | "z", value: number, o: SegOpts): this {
    const f = axis === "x" ? Math.sin(this.h) : Math.cos(this.h);
    const cur = axis === "x" ? this.x : this.z;
    if (Math.abs(f) < 1e-6) throw new Error(`${this.name}: reta paralela ao eixo ${axis}`);
    return this.line((value - cur) / f, o);
  }

  /** Arco de raio `r` por `deg` graus, para a direita (dir 1) ou para a esquerda (−1). */
  arc(r: number, deg: number, dir: 1 | -1, o: SegOpts): this {
    const a = (deg * Math.PI) / 180;
    this.segs.push({ ...o, kind: "arc", len: r * a, r, dir, x0: this.x, z0: this.z, h0: this.h });
    const p = arcPoint(this.x, this.z, this.h, r, dir, a);
    this.x = p.x;
    this.z = p.z;
    this.h = p.h;
    return this;
  }

  /** Amostra a rota: pontos a cada ROUTE_STEP m, com velocidade, altura, nariz e asa. */
  build(): Route {
    const floor = this.floor;
    const raw: Array<{ s: number; x: number; z: number; h: number; k: number; v: number; y: number; ground: boolean; gear: number; power: number; rot: number }> = [];
    let s0 = 0;
    let v0 = this.startV;
    let y0 = this.startY ?? floor;
    let g0 = this.segs[0]?.gear ?? 1;
    for (const sg of this.segs) {
      const n = Math.max(1, Math.round(sg.len / ROUTE_STEP));
      const y1 = sg.y ?? floor;
      const gear1 = sg.gear ?? g0;
      for (let i = raw.length ? 1 : 0; i <= n; i++) {
        const t = i / n;
        const d = sg.len * t;
        const back = sg.reverse ? -1 : 1;
        const p =
          sg.kind === "line"
            ? { x: sg.x0 + back * Math.sin(sg.h0) * d, z: sg.z0 + back * Math.cos(sg.h0) * d, h: sg.h0 }
            : arcPoint(sg.x0, sg.z0, sg.h0, sg.r, back * sg.dir, (back * d) / sg.r);
        // aceleração constante dentro do trecho: v² muda em linha reta
        const v = Math.sqrt(Math.max(0, v0 * v0 + (sg.v * sg.v - v0 * v0) * t));
        let y = y0 + (y1 - y0) * t;
        if (sg.flare) y = y0 + (y1 - y0) * (1 - hermite(1 - t, 0.25));
        // rotação: o nariz sobe nos últimos 120 m da corrida
        const rot = sg.rotate ? Math.max(0, Math.min(1, (d - (sg.len - 120)) / 120)) : 0;
        raw.push({ s: s0 + d, x: p.x, z: p.z, h: p.h, k: sg.kind === "arc" ? sg.dir / sg.r : 0, v, y, ground: sg.y === null && (y0 <= floor + 1e-6 || t === 1), gear: g0 + (gear1 - g0) * smooth(t), power: sg.power ?? 0.5, rot });
      }
      s0 += sg.len;
      v0 = sg.v;
      y0 = y1;
      g0 = gear1;
    }
    // inclinação da trajetória (vista de lado), suavizada em ±10 m
    const pts: RoutePoint[] = raw.map((p, i) => {
      const a = raw[Math.max(0, i - 5)]!;
      const b = raw[Math.min(raw.length - 1, i + 5)]!;
      const gamma = b.s > a.s ? Math.atan2(b.y - a.y, b.s - a.s) : 0;
      // ângulo de ataque: maior devagar (no ar); no chão, só a rotação
      const aoa = p.ground ? 0 : Math.min(0.12, 0.045 * (AI_SPEED.approach / Math.max(30, p.v)) ** 2);
      const pitch = p.ground ? 0.12 * p.rot : gamma + aoa;
      const roll = p.ground ? 0 : Math.max(-MAX_BANK, Math.min(MAX_BANK, Math.atan((p.v * p.v * p.k) / G)));
      return { s: p.s, x: p.x, y: p.y, z: p.z, yaw: p.h, pitch, roll, v: p.v, ground: p.ground, gear: p.gear, power: p.power };
    });
    // asa e nariz sem trancos onde a curva começa ou acaba (média em ±20 m)
    const smoothed = pts.map((p, i) => {
      let r = 0;
      let q = 0;
      let n = 0;
      for (let j = Math.max(0, i - 10); j <= Math.min(pts.length - 1, i + 10); j++) {
        r += pts[j]!.roll;
        q += pts[j]!.pitch;
        n++;
      }
      return { ...p, roll: r / n, pitch: p.ground ? p.pitch : q / n };
    });
    return { name: this.name, pts: smoothed, length: s0 };
  }
}

function smooth(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

/** Curva de Hermite de 0 a 1 com inclinação `m0` no começo e 1 no fim (arredondamento do pouso). */
function hermite(t: number, m0: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return (t3 - 2 * t2 + t) * m0 + (-2 * t3 + 3 * t2) + (t3 - t2);
}

/** Ponto do arco depois de girar `a` rad (raio r, para a direita dir = 1). */
export function arcPoint(x: number, z: number, h: number, r: number, dir: number, a: number): { x: number; z: number; h: number } {
  // direita do rumo h: (cos h, −sen h)
  const rx = Math.cos(h);
  const rz = -Math.sin(h);
  const cx = x + dir * r * rx;
  const cz = z + dir * r * rz;
  const h1 = h + dir * a;
  return { x: cx - dir * r * Math.cos(h1), z: cz + dir * r * Math.sin(h1), h: h1 };
}

/** Pose da rota na distância `s` (interpolada entre os pontos). */
export function poseAt(route: Route, s: number): RoutePoint {
  const pts = route.pts;
  if (s <= 0) return pts[0]!;
  if (s >= route.length) return pts[pts.length - 1]!;
  // os pontos são quase igualmente espaçados: começa pelo palpite e ajusta
  let i = Math.min(pts.length - 2, Math.max(0, Math.floor((s / route.length) * (pts.length - 1))));
  while (i > 0 && pts[i]!.s > s) i--;
  while (i < pts.length - 2 && pts[i + 1]!.s < s) i++;
  const a = pts[i]!;
  const b = pts[i + 1]!;
  const t = b.s > a.s ? (s - a.s) / (b.s - a.s) : 0;
  const lerp = (p: number, q: number) => p + (q - p) * t;
  let dyaw = b.yaw - a.yaw;
  if (dyaw > Math.PI) dyaw -= 2 * Math.PI;
  if (dyaw < -Math.PI) dyaw += 2 * Math.PI;
  return {
    s,
    x: lerp(a.x, b.x),
    y: lerp(a.y, b.y),
    z: lerp(a.z, b.z),
    yaw: a.yaw + dyaw * t,
    pitch: lerp(a.pitch, b.pitch),
    roll: lerp(a.roll, b.roll),
    v: lerp(a.v, b.v),
    ground: t < 0.5 ? a.ground : b.ground,
    gear: lerp(a.gear, b.gear),
    power: lerp(a.power, b.power),
  };
}

// ------------------------------------------------------------- o circuito

const R = AERO.runway;
const W = -Math.PI / 2;
const N = 0;
/** Portão da aproximação: onde a curva base começa, rumo norte. */
/** Ponto de toque na pista (rumo oeste), 140 m depois da cabeceira 27. */
export const TOUCHDOWN_X = -500;
export const GATE = { x: 600, z: R.z - 600, yaw: N, y: AERO.floor + (-TOUCHDOWN_X + 600 * (Math.PI / 2)) * GLIDE } as const;

/** Saída da vaga `stand` até o portão Q: taxiar, alinhar, decolar rumo oeste, virar para o sul e dar a volta pelo mar. */
export function departureRoute(stand: { x: number; z: number }, index: number): Route {
  const t = AI_SPEED;
  const b = new RouteBuilder(`saida-${index}`, stand.x, stand.z, W, 0, null);
  const gnd = (v: number, power = 0.2) => ({ v, y: null, gear: 1, power });
  // sai da vaga pela direita (rumo norte) e entra na pista virando à esquerda (rumo oeste)
  b.line(4, gnd(t.taxi))
    .arc(14, 90, 1, gnd(t.turn))
    .lineTo("z", R.z - 14, gnd(t.turn))
    .arc(14, 90, -1, gnd(t.turn));
  // corrida de decolagem
  b.line(440, { v: t.liftoff, y: null, gear: 1, power: 1, rotate: true });
  const floor = AERO.floor;
  // sobe reto 130 m (~10°) e vira para o sul subindo mais forte (~12°): a serra está perto
  let y = floor + 130 * Math.tan((10 * Math.PI) / 180);
  b.line(130, { v: t.climb, y, gear: 1, power: 1 });
  y += 550 * (Math.PI / 2) * Math.tan((12 * Math.PI) / 180);
  b.arc(550, 90, -1, { v: t.climb, y, gear: 0, power: 0.95 });
  // desce para o sul pelo lado de fora da serra, até o mar
  b.lineTo("z", -100, { v: t.cruise, y: y + 10, power: 0.7 });
  b.arc(600, 90, -1, { v: t.cruise, y: y, power: 0.6 });
  b.lineTo("x", 0, { v: t.cruise, y: y - 10, power: 0.6 });
  b.arc(600, 90, -1, { v: t.cruise, y: y - 20, power: 0.55 });
  // sobe pelo leste (passa por cima da Pedra do Farol) até o portão
  b.lineTo("z", GATE.z, { v: t.approach, y: GATE.y, power: 0.4 });
  return b.build();
}

/** Do portão Q até a vaga: curva base descendo, reta final, toque, freada, retorno na pista e taxi de volta. */
export function landingRoute(stand: { x: number; z: number }, index: number): Route {
  const t = AI_SPEED;
  const floor = AERO.floor;
  const b = new RouteBuilder(`pouso-${index}`, GATE.x, GATE.z, GATE.yaw, t.approach, GATE.y);
  // curva base (esquerda, 90°, raio 600) na rampa de planeio; termina alinhado com a pista
  b.arc(600, 90, -1, { v: t.approach, y: floor + (0 - TOUCHDOWN_X) * GLIDE, gear: 1, power: 0.3 });
  // reta final com o arredondamento no fim
  b.line(-TOUCHDOWN_X - 120, { v: t.approach, y: floor + 120 * GLIDE, gear: 1, power: 0.3 });
  b.line(120, { v: t.touchdown, y: null, gear: 1, power: 0.15, flare: true });
  // freada na pista
  b.line(390, { v: 15, y: null, gear: 1, power: 0.1 });
  // vai para o lado norte da pista e dá a volta (raio 11), depois volta ao eixo
  b.arc(20, 45, 1, { v: 8, y: null, power: 0.2 })
    .arc(20, 45, -1, { v: t.turn, y: null, power: 0.2 })
    .arc(11, 180, -1, { v: t.turn, y: null, power: 0.25 });
  // de volta ao eixo (rumo leste): S para o norte
  const dz = R.z - b.z;
  const th = Math.acos(1 - Math.abs(dz) / (2 * 20));
  const deg = (th * 180) / Math.PI;
  b.arc(20, deg, -1, { v: t.turn, y: null, power: 0.2 }).arc(20, deg, 1, { v: 10, y: null, power: 0.2 });
  // taxi de volta para o leste e entra na vaga: direita (sul), direita (oeste)
  b.lineTo("x", stand.x + 4, { v: t.backtaxi, y: null, power: 0.25 });
  return finishStand(b, stand);
}

/** Termina a rota entrando na vaga (rumo oeste) a partir da pista (rumo leste, x = vaga + 4). */
function finishStand(b: RouteBuilder, stand: { x: number; z: number }): Route {
  const t = AI_SPEED;
  b.arc(14, 90, 1, { v: t.turn, y: null, power: 0.2 })
    .lineTo("z", stand.z + 14, { v: t.turn, y: null, power: 0.2 })
    .arc(14, 90, 1, { v: t.turn, y: null, power: 0.2 })
    .lineTo("x", stand.x, { v: 0, y: null, power: 0.05 });
  return b.build();
}

/** Volta de espera: um círculo inteiro a partir do portão, na altura do portão. */
export function holdRoute(): Route {
  const b = new RouteBuilder("espera", GATE.x, GATE.z, GATE.yaw, AI_SPEED.approach, GATE.y);
  b.arc(600, 360, -1, { v: AI_SPEED.approach, y: GATE.y, gear: 0, power: 0.45 });
  return b.build();
}

/** Retângulo da pista (com folga) que precisa estar livre para pousar ou decolar. */
export function onRunway(x: number, z: number, pad = 8): boolean {
  return x >= R.x0 - pad && x <= R.x1 + pad && Math.abs(z - R.z) <= R.w / 2 + pad;
}
