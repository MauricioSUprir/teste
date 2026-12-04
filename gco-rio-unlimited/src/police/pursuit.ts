/**
 * Perseguição de carro (v0.9.3): lógica pura, testável sem motor gráfico.
 *
 * - Rota pelas ruas: distância de cada cruzamento até o jogador (Dijkstra ao
 *   contrário) e a escolha da próxima rua pelo caminho mais curto.
 * - Motorista da viatura: com o jogador à vista e perto, a viatura é dirigida
 *   pela mesma física do carro do jogador; aqui sai o volante, o acelerador e
 *   o freio de mão a cada quadro.
 * - Regras de quando os policiais descem e de quando a viatura desiste.
 *
 * Convenções: yaw 0 = +z; frente = (sen yaw, cos yaw); yaw cresce virando
 * para a direita; volante + = direita.
 */
import type { RoadEdge, RoadGraph } from "../world/roads";

export interface XZ {
  x: number;
  z: number;
}

const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

// ------------------------------------------------------------ rota pelas ruas

/** Arestas que chegam em cada nó (índices de `g.edges`). */
export function incomingEdges(g: RoadGraph): number[][] {
  const inc: number[][] = g.nodes.map(() => []);
  g.edges.forEach((e, i) => inc[e.to]!.push(i));
  return inc;
}

/** Fila de prioridade mínima (heap binário) para o Dijkstra. */
class MinHeap {
  private readonly k: number[] = [];
  private readonly v: number[] = [];
  get size(): number {
    return this.k.length;
  }
  push(key: number, val: number): void {
    const k = this.k;
    const v = this.v;
    let i = k.length;
    k.push(key);
    v.push(val);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (k[p]! <= key) break;
      k[i] = k[p]!;
      v[i] = v[p]!;
      i = p;
    }
    k[i] = key;
    v[i] = val;
  }
  /** Tira o menor: [chave, valor]. */
  pop(out: [number, number]): void {
    const k = this.k;
    const v = this.v;
    out[0] = k[0]!;
    out[1] = v[0]!;
    const lk = k.pop()!;
    const lv = v.pop()!;
    const n = k.length;
    if (!n) return;
    let i = 0;
    for (;;) {
      const l = 2 * i + 1;
      if (l >= n) break;
      const r = l + 1;
      const c = r < n && k[r]! < k[l]! ? r : l;
      if (k[c]! >= lk) break;
      k[i] = k[c]!;
      v[i] = v[c]!;
      i = c;
    }
    k[i] = lk;
    v[i] = lv;
  }
}

/**
 * Distância pelas ruas (m) de cada nó até o alvo. Os nós mais perto do alvo
 * (em linha reta) entram com a distância reta até ele; daí o Dijkstra anda
 * nas arestas ao contrário. `lens[i]` é o comprimento da aresta i.
 * Nó sem caminho até o alvo fica com Infinity.
 */
export function distanceField(g: RoadGraph, incoming: readonly number[][], lens: ArrayLike<number>, target: XZ, seeds = 4, start?: ReadonlyArray<readonly [number, number]>): Float64Array {
  const n = g.nodes.length;
  const dist = new Float64Array(n).fill(Infinity);
  // os `seeds` nós mais perto do alvo (ou os pontos de partida dados: [distância, nó])
  const near: Array<readonly [number, number]> = start ? [...start] : [];
  for (let i = 0; i < n && !start; i++) {
    const p = g.nodes[i]!;
    const d = Math.hypot(p.x - target.x, p.z - target.z);
    if (near.length < seeds || d < near[near.length - 1]![0]) {
      near.push([d, i]);
      near.sort((a, b) => a[0] - b[0]);
      if (near.length > seeds) near.pop();
    }
  }
  const heap = new MinHeap();
  for (const [d, i] of near) {
    if (d < dist[i]!) {
      dist[i] = d;
      heap.push(d, i);
    }
  }
  const top: [number, number] = [0, 0];
  while (heap.size) {
    heap.pop(top);
    const [d, node] = top;
    if (d > dist[node]!) continue;
    for (const ei of incoming[node]!) {
      const e = g.edges[ei]!;
      const nd = d + lens[ei]!;
      if (nd < dist[e.from]!) {
        dist[e.from] = nd;
        heap.push(nd, e.from);
      }
    }
  }
  return dist;
}

/**
 * Próxima rua da viatura no cruzamento: a que leva ao alvo pelo caminho mais
 * curto (comprimento da rua + distância do fim dela até o alvo). Rua sem
 * caminho só se não houver outra. `direct` dá a distância até o alvo andando
 * pela própria rua (o alvo está no meio dela).
 */
export function chooseChaseEdge(out: readonly RoadEdge[], dist: ArrayLike<number>, lens: ArrayLike<number>, direct?: ReadonlyMap<number, number>): RoadEdge | null {
  let best: RoadEdge | null = null;
  let bd = Infinity;
  for (const e of out) {
    const d = direct?.get(e.id) ?? lens[e.id]! + dist[e.to]!;
    if (best === null || d < bd) {
      best = e;
      bd = d;
    }
  }
  return best;
}

// ------------------------------------------------------------ motorista da viatura

export interface PursuitSense {
  /** Viatura: posição, direção e velocidade (m/s, + para a frente). */
  pos: XZ;
  yaw: number;
  speed: number;
  /** Carro do jogador: posição, velocidade (m/s) e direção. */
  target: XZ;
  targetVel: XZ;
  targetYaw: number;
  /** Espaço livre (m) à frente: em diagonal à esquerda, reto e em diagonal à direita (Infinity = livre). */
  left: number;
  center: number;
  right: number;
  /** Velocidade máxima da viatura (m/s). */
  maxSpeed: number;
}

export interface PursuitCommand {
  throttle: number;
  steer: number;
  handbrake: boolean;
  /** Para onde a viatura mira (testes e depuração). */
  aim: XZ;
}

/** Distância (m) em que a viatura parte para encostar na traseira do jogador. */
export const RAM_RANGE = 14;
/** Com o jogador parando, a viatura para a esta distância dele (centro a centro, m): uns 2,5 m entre os para-choques. */
export const STOP_GAP = 7;
/** Jogador freando com mais que isto (m/s²): a viatura atrás dele freia junto. */
export const YIELD_DECEL = 3.5;
/** Depois que ele solta o freio, a viatura ainda espera este tempo (s) para voltar a acelerar. */
export const YIELD_TIME = 1;
/** Até esta distância atrás do jogador (m) a viatura freia junto. */
export const YIELD_RANGE = 45;

/**
 * Motorista da viatura: mira onde o carro do jogador vai estar (um pouco à
 * frente dele), encosta na quina traseira para rodar o carro, desvia de
 * parede pelo lado mais livre, freia para curvas fechadas e, se travar
 * (parede ou carro na frente), dá ré virando o volante ao contrário.
 */
export class PursuitDriver {
  /** Segundos acelerando sem sair do lugar. */
  stuck = 0;
  /** Segundos que ainda faltam da manobra de ré. */
  reversing = 0;
  /** Lado da quina traseira que a viatura tenta encostar (+1 direita do jogador, −1 esquerda). */
  private side: 1 | -1 = 1;
  /** Velocidade do jogador na leitura anterior (m/s). */
  private lastTSpeed = Number.NaN;
  /** Aceleração do jogador, suavizada (m/s²; negativa = freando). */
  private tAcc = 0;
  /** Segundos que a viatura ainda freia junto com o jogador. */
  private yieldFor = 0;

  update(dt: number, s: PursuitSense): PursuitCommand {
    const dx = s.target.x - s.pos.x;
    const dz = s.target.z - s.pos.z;
    const d = Math.hypot(dx, dz);
    const tSpeed = Math.hypot(s.targetVel.x, s.targetVel.z);
    // o jogador freando forte: por um tempo a viatura atrás dele não acelera e
    // freia junto. Antes ela seguia querendo "a velocidade dele + 4 m/s" até ele
    // cair abaixo de 5 m/s, batia na traseira e empurrava o carro freado
    // (CI: carro a 13 km/h depois de 2 minutos segurando S)
    if (Number.isFinite(this.lastTSpeed) && dt > 0) {
      const a = (tSpeed - this.lastTSpeed) / dt;
      this.tAcc += (a - this.tAcc) * Math.min(1, dt * 6);
    }
    this.lastTSpeed = tSpeed;
    this.yieldFor = this.tAcc < -YIELD_DECEL ? YIELD_TIME : Math.max(0, this.yieldFor - dt);
    // onde o jogador vai estar: à frente dele, mais quanto mais longe
    const lead = clamp(d / Math.max(8, Math.abs(s.speed)), 0, 1.2);
    let aim = { x: s.target.x + s.targetVel.x * lead, z: s.target.z + s.targetVel.z * lead };
    if (d < RAM_RANGE && tSpeed > 5) {
      // perto: encosta na quina traseira, do lado em que a viatura já está
      const fx = Math.sin(s.targetYaw);
      const fz = Math.cos(s.targetYaw);
      const rx = Math.cos(s.targetYaw);
      const rz = -Math.sin(s.targetYaw);
      const lat = (s.pos.x - s.target.x) * rx + (s.pos.z - s.target.z) * rz;
      if (Math.abs(lat) > 0.4) this.side = lat > 0 ? 1 : -1;
      aim = { x: s.target.x - fx * 1.4 + rx * this.side * 1.1 + s.targetVel.x * 0.25, z: s.target.z - fz * 1.4 + rz * this.side * 1.1 + s.targetVel.z * 0.25 };
    }
    const err = wrap(Math.atan2(aim.x - s.pos.x, aim.z - s.pos.z) - s.yaw);

    // travou: ré com o volante ao contrário por um tempo
    if (this.reversing > 0) {
      this.reversing -= dt;
      return { throttle: -1, steer: err > 0 ? -1 : 1, handbrake: false, aim };
    }

    let steer = clamp(err * 2.2, -1, 1);
    // parede à frente: vira para o lado mais livre
    const brakeDist = Math.max(4, Math.abs(s.speed) * 0.9 + 3);
    if (s.center < brakeDist) {
      const away = s.right > s.left ? 1 : -1;
      steer = clamp(steer + away * (1 - s.center / brakeDist) * 1.4, -1, 1);
    } else {
      if (s.left < brakeDist * 0.6) steer = clamp(steer + 0.5, -1, 1);
      if (s.right < brakeDist * 0.6) steer = clamp(steer - 0.5, -1, 1);
    }

    // velocidade desejada
    let want = s.maxSpeed;
    const turn = Math.abs(err);
    if (turn > 0.5) want = Math.min(want, 30 / (1 + (turn - 0.5) * 4));
    if (s.center < brakeDist) want = Math.min(want, Math.max(4, s.center * 0.8));
    // perto: acompanha o jogador um pouco mais rápido que ele (para encostar);
    // com ele parado, chega devagar
    if (d < 30) want = Math.min(want, tSpeed + 4 + d * 0.35);
    // jogador parando: a viatura para atrás dele, sem encostar. Antes ela queria
    // sempre "a velocidade dele + 4 m/s" e ficava empurrando o carro freado; acima
    // de 2,5 m/s o jogador nunca contava como parado e os policiais não desciam
    const stopping = d < 30 && tSpeed < 5;
    if (stopping) want = Math.min(want, Math.max(0, (d - STOP_GAP) * 0.7));
    // freando junto: só quando está atrás dele, na mesma faixa
    const tfx = Math.sin(s.targetYaw);
    const tfz = Math.cos(s.targetYaw);
    const behind = dx * tfx + dz * tfz;
    const across = Math.abs(dx * tfz - dz * tfx);
    const yielding = !stopping && this.yieldFor > 0 && behind > 0 && behind < YIELD_RANGE && across < 3;
    if (yielding) want = Math.min(want, Math.max(0, tSpeed - 1));
    let throttle = s.speed < want - 1 ? 1 : s.speed > want + 2 ? -1 : 0.35;
    if (stopping) throttle = s.speed > want + 0.8 ? -1 : s.speed < want - 1 ? 1 : 0;
    else if (yielding) throttle = s.speed > want + 0.3 ? -1 : 0;
    // jogador atrás e perto, a viatura quase parada: manobra de ré
    if (turn > 2.2 && d < 18 && Math.abs(s.speed) < 4) {
      this.reversing = 1.1;
      return { throttle: -1, steer: err > 0 ? -1 : 1, handbrake: false, aim };
    }
    // acelerando sem sair do lugar: travou
    if (throttle > 0.5 && Math.abs(s.speed) < 1.2) this.stuck += dt;
    else this.stuck = Math.max(0, this.stuck - dt * 2);
    if (this.stuck > 1.3) {
      this.stuck = 0;
      this.reversing = 1.3;
      throttle = -1;
      steer = err > 0 ? -1 : 1;
    }
    // curva muito fechada em alta: freio de mão para a traseira escorregar
    const handbrake = turn > 1.3 && s.speed > 12;
    return { throttle, steer, handbrake, aim };
  }
}

/**
 * Força extra do motor da viatura (multiplica potência e velocidade máxima):
 * longe do jogador ela força mais para alcançar; perto, fica igual a um carro
 * comum (o jogador consegue fugir dirigindo bem).
 */
export function catchUp(d: number): { power: number; top: number } {
  const k = clamp((d - 25) / 90, 0, 1);
  return { power: 1.15 + k * 0.4, top: 1.02 + k * 0.12 };
}

// ------------------------------------------------------------ regras

/** Jogador "parou o carro": devagar por este tempo (s), os policiais descem. */
export const STOP_TIME = 1.5;
/** Velocidade (m/s) abaixo da qual o carro do jogador conta como parado. */
export const STOP_SPEED = 2.5;
/** Distância (m) em que a viatura para e os policiais descem. */
export const DEPLOY_RANGE = 22;

/**
 * Os policiais descem? A pé, quando a viatura chega perto. Dirigindo, só se o
 * jogador parou (há `stoppedFor` segundos) perto da viatura.
 */
export function shouldDeploy(d: number, driving: boolean, stoppedFor: number): boolean {
  if (d > DEPLOY_RANGE) return false;
  return !driving || stoppedFor >= STOP_TIME;
}

/** Distância (m) em que a viatura sai da rota pelas ruas e passa a perseguir dirigindo. */
export const PURSUIT_IN = 60;

/**
 * A viatura que persegue desistiu? Longe demais, ou sem ver o jogador por
 * muito tempo, ou virada/presa. (Ela só some fora da vista da câmera.)
 */
export function pursuitLost(d: number, unseenFor: number, flippedFor: number): boolean {
  return d > 150 || (d > 70 && unseenFor > 7) || unseenFor > 18 || flippedFor > 3;
}
