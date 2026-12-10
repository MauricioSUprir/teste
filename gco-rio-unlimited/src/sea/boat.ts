/**
 * Barcos (v0.24.0): física em funções puras, testáveis sem motor gráfico.
 *
 * O barco anda no plano da água (x, z) com velocidade para a frente (`u`) e
 * de lado (`v`). Ao virar, o casco gira e a velocidade demora a acompanhar:
 * o barco escorrega de lado na curva, mais a lancha (casco liso, planando)
 * que o barco de pesca (quilha funda). O leme só funciona com água passando
 * (ou com o motor empurrando, no motor de popa). Na altura, o casco segue a
 * superfície das ondas (proa, popa e os dois lados) e a lancha levanta o
 * bico ao acelerar. Água rasa freia; areia ou pedra param o barco (batida).
 */

export type BoatKind = "lancha" | "pesca" | "bote";

export interface BoatSpec {
  id: string;
  name: string;
  kind: BoatKind;
  /** Comprimento, boca (largura) e calado (m). */
  length: number;
  beam: number;
  draft: number;
  /** Velocidade máxima à frente e de ré (m/s). */
  top: number;
  reverse: number;
  /** Aceleração com o motor no máximo, parado (m/s²). */
  accel: number;
  /** Giro máximo com o leme todo (rad/s), na velocidade de cruzeiro. */
  turnRate: number;
  /** Quanto a água segura o casco de lado (1/s): alto = escorrega pouco. */
  grip: number;
  /** Bico levantado ao planar (rad, no pico) e a velocidade do pico (m/s). */
  trim: number;
  trimAt: number;
  /** Quanto o casco inclina para dentro da curva (rad por (m/s · rad/s)). */
  lean: number;
  /** Convés acima da linha d'água (m): onde o piloto fica. */
  deck: number;
  /** Lugar do piloto (x para a direita, z para a frente, a partir do centro). */
  helm: [number, number];
  /** Distância para o "Pilotar" aparecer (m). */
  reach: number;
}

export const ARRAIA: BoatSpec = {
  id: "arraia",
  name: "Lancha Arraia 26",
  kind: "lancha",
  length: 7.8,
  beam: 2.6,
  draft: 0.55,
  top: 21,
  reverse: 3.5,
  accel: 4.2,
  turnRate: 0.78,
  grip: 1.6,
  trim: 0.085,
  trimAt: 7,
  lean: 0.012,
  deck: 0.55,
  helm: [0.45, -0.6],
  reach: 5.5,
};

export const GAROUPA: BoatSpec = {
  id: "garoupa",
  name: "Barco Garoupa",
  kind: "pesca",
  length: 9.4,
  beam: 3.2,
  draft: 1.1,
  top: 8.5,
  reverse: 2.2,
  accel: 1.3,
  turnRate: 0.34,
  grip: 3.6,
  trim: 0.02,
  trimAt: 6,
  lean: 0.004,
  deck: 0.75,
  helm: [0, -2.2],
  reach: 6.5,
};

export const SIRI: BoatSpec = {
  id: "siri",
  name: "Bote Siri",
  kind: "bote",
  length: 4.4,
  beam: 1.7,
  draft: 0.3,
  top: 11,
  reverse: 2.5,
  accel: 3,
  turnRate: 1.15,
  grip: 2.6,
  trim: 0.06,
  trimAt: 5,
  lean: 0.01,
  deck: 0.3,
  helm: [0, -1.6],
  reach: 4,
};

export const BOAT_SPECS: readonly BoatSpec[] = [ARRAIA, GAROUPA, SIRI];
export const boatSpecById = (id: string): BoatSpec | undefined => BOAT_SPECS.find((s) => s.id === id);

export interface BoatState {
  x: number;
  z: number;
  /** Para onde a proa aponta (mesmo ângulo do yaw dos carros: atan2(dx, dz)). */
  yaw: number;
  /** Velocidade para a frente e para a direita (m/s), no referencial do casco. */
  u: number;
  v: number;
  /** Giro (rad/s). */
  r: number;
  /** Altura do casco (linha d'água), bico para cima e deitado para a direita (rad; lado direito baixo > 0). */
  y: number;
  pitch: number;
  roll: number;
  /** Motor (−1 a 1), atrás do manete. */
  engine: number;
  /** Raspando no fundo (água mais rasa que o calado). */
  aground: boolean;
}

export interface BoatInput {
  /** −1 (ré) a 1 (frente). */
  throttle: number;
  /** −1 (esquerda) a 1 (direita). */
  steer: number;
}

export const IDLE: BoatInput = { throttle: 0, steer: 0 };

export interface BoatWorld {
  /** Profundidade da água (m); 0 em terra. */
  depth(x: number, z: number): number;
  /** Altura da superfície da água agora (m). */
  surface(x: number, z: number): number;
  /** Obstáculo duro (píer, cais, pedra acima da água). */
  solid?(x: number, z: number): boolean;
  /** Área navegável (fora dela o barco é empurrado de volta). */
  bounds: { x0: number; x1: number; z0: number; z1: number };
}

export type BoatEvent = { kind: "batida"; speed: number } | { kind: "encalhou" } | { kind: "limite" };

/** Arrasto linear do casco (1/s): o barco solto vai parando aos poucos. */
const LINEAR_DRAG = 0.22;
/** Resposta do motor (1/s) e do giro (1/s). */
const ENGINE_RATE = 1.6;
const TURN_RESPONSE = 2.6;

export function floatingState(x: number, z: number, yaw: number, surfaceY = 0): BoatState {
  return { x, z, yaw, u: 0, v: 0, r: 0, y: surfaceY, pitch: 0, roll: 0, engine: 0, aground: false };
}

/** Vetor da proa (x, z). */
export const bow = (yaw: number): { x: number; z: number } => ({ x: Math.sin(yaw), z: Math.cos(yaw) });
/** Vetor para a direita do casco (x, z). */
export const starboard = (yaw: number): { x: number; z: number } => ({ x: Math.cos(yaw), z: -Math.sin(yaw) });

/** Velocidade no chão (m/s), em qualquer direção. */
export const boatSpeed = (s: BoatState): number => Math.hypot(s.u, s.v);

/** Aceleração do motor (m/s²): no máximo empurra até a velocidade de topo contra o arrasto. */
export function thrustAccel(spec: BoatSpec, engine: number, u: number): number {
  if (engine >= 0) return engine * (spec.accel + LINEAR_DRAG * spec.top);
  // ré: fraca e só até a velocidade de ré
  const taper = Math.max(0, Math.min(1, (spec.reverse + u) / 1.2));
  return engine * spec.accel * 0.55 * taper;
}

/** Arrasto da água no sentido do casco (m/s², oposto ao movimento). */
export function hullDrag(spec: BoatSpec, u: number): number {
  const q = u / spec.top;
  return Math.sign(u) * spec.accel * q * q + LINEAR_DRAG * u;
}

/**
 * Quanto o leme vira o barco (0 a 1): precisa de água passando; o motor de
 * popa da lancha e do bote vira o próprio empurrão, então vira um pouco
 * parado com o motor ligado.
 */
export function rudderAuthority(spec: BoatSpec, u: number, engine: number): number {
  const flow = Math.min(1, Math.abs(u) / (spec.top * 0.3));
  const outboard = spec.kind === "pesca" ? 0 : Math.abs(engine) * 0.45;
  return Math.min(1, flow + outboard);
}

/** Bico levantado pela velocidade (lancha planando): sobe até o pico e baixa um pouco no topo. */
export function planingTrim(spec: BoatSpec, u: number): number {
  if (u <= 0) return 0;
  const k = u / spec.trimAt;
  return spec.trim * (k < 1 ? k : 0.55 + 0.45 / k);
}

/**
 * Um passo da física do barco. Devolve o que aconteceu (batida, encalhou,
 * limite) para o jogo tocar som, mostrar aviso e estragar o casco.
 */
export function stepBoat(s: BoatState, input: BoatInput, spec: BoatSpec, w: BoatWorld, dt: number): BoatEvent[] {
  const ev: BoatEvent[] = [];
  const throttle = Math.max(-1, Math.min(1, input.throttle));
  const steer = Math.max(-1, Math.min(1, input.steer));
  s.engine += (throttle - s.engine) * Math.min(1, dt * ENGINE_RATE);
  if (Math.abs(s.engine) < 1e-4 && throttle === 0) s.engine = 0;

  // água rasa: o casco raspa no fundo e freia forte. Indo para a frente conta
  // a proa; dando ré, a popa (que ficou na água mais funda): dá para sair de ré
  const f0 = bow(s.yaw);
  const reach = spec.length * 0.45;
  const reversing = s.engine < 0 && s.u <= 0.1;
  const depthHere = w.depth(s.x, s.z);
  const depthEnd = reversing ? w.depth(s.x - f0.x * reach, s.z - f0.z * reach) : w.depth(s.x + f0.x * reach, s.z + f0.z * reach);
  const scrape = Math.max(0, Math.min(1, (spec.draft - Math.min(depthHere, depthEnd)) / spec.draft));
  const wasAground = s.aground;
  s.aground = scrape > 0.05;

  // ao longo do casco: motor contra arrasto; raspando, o fundo segura
  let du = thrustAccel(spec, s.engine, s.u) - hullDrag(spec, s.u);
  if (scrape > 0) {
    du -= Math.sign(s.u) * Math.min(Math.abs(s.u) / dt, (reversing ? 1.5 : 9) * scrape);
    if (!reversing && s.engine > 0) du -= thrustAccel(spec, s.engine, s.u) * scrape;
  }
  s.u += du * dt;

  // leme: o giro vai até o pedido (no sentido da marcha; de ré o barco vira ao contrário)
  const dir = s.u >= -0.2 ? 1 : -1;
  const want = steer * spec.turnRate * rudderAuthority(spec, s.u, s.engine) * dir * (1 - scrape * 0.8);
  s.r += (want - s.r) * Math.min(1, dt * TURN_RESPONSE);
  const dYaw = s.r * dt;

  // o casco gira, a velocidade fica: no referencial novo aparece o escorregão de lado
  const c = Math.cos(dYaw);
  const sn = Math.sin(dYaw);
  const u = s.u * c - s.v * sn;
  const v = s.u * sn + s.v * c;
  s.u = u;
  s.v = v * Math.exp(-spec.grip * (1 + scrape * 4) * dt);
  s.yaw += dYaw;
  if (s.yaw > Math.PI) s.yaw -= Math.PI * 2;
  else if (s.yaw < -Math.PI) s.yaw += Math.PI * 2;

  // anda; terra ou obstáculo na frente: volta e para (batida)
  const f = bow(s.yaw);
  const rt = starboard(s.yaw);
  const vx = f.x * s.u + rt.x * s.v;
  const vz = f.z * s.u + rt.z * s.v;
  const nx = s.x + vx * dt;
  const nz = s.z + vz * dt;
  const half = spec.length * 0.5;
  const ahead = Math.sign(s.u || 1);
  const px = nx + f.x * half * ahead;
  const pz = nz + f.z * half * ahead;
  const hard = (w.solid?.(px, pz) ?? false) || (w.solid?.(nx, nz) ?? false);
  // o meio do casco só segura se for para o mais raso: com a onda baixando ele
  // pode ficar no seco, e de ré (para o fundo) o barco tem de conseguir sair
  const midDepth = w.depth(nx, nz);
  const sand = w.depth(px, pz) <= 0.02 || (midDepth <= 0.02 && midDepth < w.depth(s.x, s.z));
  if (hard) {
    // píer, cais, outro barco: quica um pouco para trás e perde quase tudo
    const speed = Math.hypot(vx, vz);
    if (speed > 0.6) ev.push({ kind: "batida", speed });
    s.u = -s.u * 0.18;
    s.v *= 0.3;
    s.r *= 0.3;
  } else if (sand) {
    // areia (ou fundo de pedra raso): a proa enterra na beira e o barco fica
    // encalhado, sem quicar. A areia amortece: só uma chegada rápida conta
    // como batida, e mais fraca.
    const speed = Math.hypot(vx, vz);
    if (speed > 5) ev.push({ kind: "batida", speed: speed * 0.5 });
    if (speed > 0.6) ev.push({ kind: "encalhou" });
    s.u = 0;
    s.v *= 0.3;
    s.r *= 0.3;
    s.aground = true;
  } else {
    s.x = nx;
    s.z = nz;
  }

  // limite da área navegável: o mar empurra de volta para dentro
  const B = w.bounds;
  const out = s.x < B.x0 || s.x > B.x1 || s.z < B.z0 || s.z > B.z1;
  if (out) {
    s.x = Math.max(B.x0, Math.min(B.x1, s.x));
    s.z = Math.max(B.z0, Math.min(B.z1, s.z));
    s.u *= 0.5;
    ev.push({ kind: "limite" });
  }
  if (s.aground && !wasAground && Math.abs(s.u) < 1.5 && !ev.some((e) => e.kind === "encalhou")) ev.push({ kind: "encalhou" });

  floatOnWaves(s, spec, w, dt);
  return ev;
}

/**
 * Altura e inclinação do casco: segue a superfície na proa, na popa e nos dois
 * lados (com folga: barco grande sente menos a marola), levanta o bico ao
 * planar e deita para dentro da curva. Encalhado, assenta no fundo.
 */
export function floatOnWaves(s: BoatState, spec: BoatSpec, w: BoatWorld, dt: number): void {
  const f = bow(s.yaw);
  const rt = starboard(s.yaw);
  const L = spec.length * 0.42;
  const B = spec.beam * 0.45;
  const sb = w.surface(s.x + f.x * L, s.z + f.z * L);
  const ss = w.surface(s.x - f.x * L, s.z - f.z * L);
  const sr = w.surface(s.x + rt.x * B, s.z + rt.z * B);
  const sl = w.surface(s.x - rt.x * B, s.z - rt.z * B);
  const mid = (sb + ss + sr + sl) / 4;
  // assentado no fundo quando a água é mais rasa que o calado
  const floor = mid - w.depth(s.x, s.z);
  const lift = s.u > 0 ? planingTrim(spec, s.u) * spec.length * 0.12 : 0;
  // (o fundo do casco fica `draft` abaixo da linha d'água: no raso ele apoia no fundo)
  const targetY = Math.max(mid + lift, floor + spec.draft * 0.9);
  const targetPitch = Math.atan2(sb - ss, 2 * L) + planingTrim(spec, s.u);
  // roll > 0: deitado para a direita (lado direito baixo)
  const targetRoll = -Math.atan2(sr - sl, 2 * B) * 0.8 + s.r * s.u * spec.lean;
  // barco pesado responde devagar à onda
  const k = Math.min(1, dt * (spec.kind === "pesca" ? 2.2 : 4.5));
  s.y += (targetY - s.y) * k;
  s.pitch += (targetPitch - s.pitch) * k;
  s.roll += (Math.max(-0.35, Math.min(0.35, targetRoll)) - s.roll) * k;
}

/** Onde o piloto fica no mundo (x, y, z), em pé no convés. */
export function helmPosition(s: BoatState, spec: BoatSpec): { x: number; y: number; z: number } {
  const f = bow(s.yaw);
  const rt = starboard(s.yaw);
  const [hx, hz] = spec.helm;
  return { x: s.x + rt.x * hx + f.x * hz, y: s.y + spec.deck, z: s.z + rt.z * hx + f.z * hz };
}
