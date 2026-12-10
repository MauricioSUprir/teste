/**
 * Modelo de voo simplificado (arcade), só com contas: sem Babylon e sem física
 * do Havok. O avião anda pelo nariz; o motor empurra, o ar freia (cresce com o
 * quadrado da velocidade) e a asa segura o peso quando há velocidade. Abaixo da
 * velocidade de estol a asa não segura mais: o avião afunda e o nariz cai.
 *
 * Eixos do mundo: X ao longo da praia, Y para cima, Z do mar para o morro.
 * Rumo (`yaw`) como no resto do jogo: a frente é (sen yaw, cos yaw); aumentar o
 * rumo vira para a direita. `pitch` positivo levanta o nariz; `roll` positivo
 * abaixa a asa direita (curva para a direita).
 *
 * A posição (x, y, z) é a do ponto embaixo das rodas do trem principal: no
 * chão, com o trem baixado, y é a altura do chão.
 */

export const G = 9.81;

export interface AircraftSpec {
  id: string;
  name: string;
  /** jato: turbinas (som de turbina); monomotor e turboelice: hélice; linha: avião de linha (turbinas). */
  kind: "jato" | "monomotor" | "turboelice" | "linha";
  /** Comprimento, envergadura e altura (m). */
  length: number;
  span: number;
  height: number;
  /** Altura da barriga acima do fundo das rodas (m): sem o trem, é ela que bate no chão. */
  belly: number;
  /** Do trem principal até a cauda (m): limita quanto o nariz sobe no chão. */
  tail: number;
  /** Altura da parte de baixo da cauda com o avião no chão (m). */
  tailHeight: number;
  /** Velocidade de estol (m/s), asa nivelada. */
  stall: number;
  /** Empuxo do motor a toda (m/s² de aceleração). */
  thrust: number;
  /** Velocidade máxima em voo nivelado (m/s): define o arrasto. */
  vmax: number;
  /** Rotação máxima (rad/s): arfagem (nariz), rolagem (asas), leme. */
  pitchRate: number;
  rollRate: number;
  yawRate: number;
  /** Tempo (s) para o motor acompanhar o manete. */
  spool: number;
  /** Trem fixo (não recolhe). */
  fixedGear?: boolean;
  /** Caixa de colisão da fuselagem e da asa no chão: largura, altura e centro (altura). */
  hitbox: { w: number; h: number; cy: number };
  /** Distância (m) de onde dá para entrar no avião. */
  reach: number;
  /** Porta por onde o piloto desce: lado (m, negativo = esquerda) e frente (m, a partir do trem principal). */
  door: readonly [number, number];
}

/** Albatroz 7: jatinho executivo fictício (dois motores na cauda). */
export const ALBATROZ: AircraftSpec = {
  id: "albatroz",
  name: "Albatroz 7",
  kind: "jato",
  length: 16.2,
  span: 15.4,
  height: 4.7,
  belly: 1.25,
  tail: 9.2,
  tailHeight: 1.9,
  stall: 52,
  thrust: 4.6,
  vmax: 132,
  pitchRate: 0.62,
  rollRate: 1.5,
  yawRate: 0.22,
  spool: 1.6,
  hitbox: { w: 1.9, h: 2.0, cy: 2.3 },
  reach: 7.5,
  door: [-2.6, 3.6],
};

/** Bem-te-vi 4: monomotor de asa alta fictício, quatro lugares, trem fixo. */
export const BEMTEVI: AircraftSpec = {
  id: "bemtevi",
  name: "Bem-te-vi 4",
  kind: "monomotor",
  length: 8.3,
  span: 11,
  height: 2.7,
  belly: 0.55,
  tail: 4.7,
  tailHeight: 0.95,
  stall: 26,
  thrust: 2.7,
  vmax: 64,
  pitchRate: 0.85,
  rollRate: 1.7,
  yawRate: 0.32,
  spool: 0.8,
  fixedGear: true,
  hitbox: { w: 1.1, h: 1.25, cy: 1.17 },
  reach: 5,
  door: [-1.7, 0.9],
};

/** Garça 10: bimotor turboélice executivo fictício, asa baixa, cauda em T, trem que recolhe. */
export const GARCA: AircraftSpec = {
  id: "garca",
  name: "Garça 10",
  kind: "turboelice",
  length: 13.4,
  span: 16.6,
  height: 4.4,
  belly: 0.78,
  tail: 8.2,
  tailHeight: 1.6,
  stall: 36,
  thrust: 3.3,
  vmax: 92,
  pitchRate: 0.72,
  rollRate: 1.5,
  yawRate: 0.26,
  spool: 1.2,
  hitbox: { w: 1.6, h: 1.6, cy: 1.6 },
  reach: 6.5,
  door: [-2.0, -2.4],
};

/**
 * Fragata 190: avião de linha fictício (corredor único, dois motores embaixo
 * das asas). A barriga que bate primeiro sem o trem é a dos motores.
 */
export const FRAGATA: AircraftSpec = {
  id: "fragata",
  name: "Fragata 190",
  kind: "linha",
  length: 35.4,
  span: 34.2,
  height: 11.8,
  belly: 0.6,
  tail: 19,
  tailHeight: 3.7,
  stall: 54,
  thrust: 3.1,
  vmax: 142,
  pitchRate: 0.42,
  rollRate: 0.85,
  yawRate: 0.15,
  spool: 2.8,
  hitbox: { w: 3.9, h: 3.9, cy: 3.5 },
  // (de perto da porta da frente até a asa: o trem principal fica 12 m atrás da porta)
  reach: 16,
  door: [-3.2, 12.6],
};

export const AIRCRAFT_SPECS: readonly AircraftSpec[] = [ALBATROZ, BEMTEVI, GARCA, FRAGATA];
export const aircraftSpecById = (id: string): AircraftSpec | undefined => AIRCRAFT_SPECS.find((s) => s.id === id);

export interface FlightState {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  roll: number;
  /** Velocidade ao longo do nariz (m/s). */
  speed: number;
  /** Velocidade vertical a mais (m/s, negativa = afundando) quando a asa não segura o peso. */
  sink: number;
  /** Posição do manete (0 a 1). */
  throttle: number;
  /** Rotação do motor (0 a 1): segue o manete com atraso. */
  engine: number;
  /** Trem de pouso: 1 baixado, 0 recolhido (no meio, descendo ou subindo). */
  gear: number;
  onGround: boolean;
  /** Tempo no ar (s) desde a decolagem. */
  airTime: number;
  /** Motivo da batida (o avião parou de voar), ou null. */
  crashed: string | null;
}

export interface FlightInput {
  /** −1 a 1: reduz ou aumenta o manete (segurando). */
  throttle: number;
  /** −1 a 1: + levanta o nariz. */
  pitch: number;
  /** −1 a 1: + inclina para a direita (no chão, vira a roda do nariz). */
  roll: number;
  /** −1 a 1: leme, + para a direita. */
  yaw: number;
  /** Freio das rodas no chão; no ar, freio aerodinâmico. */
  brake: boolean;
  /**
   * Ajuda do celular (v0.33.1): segurando para subir, o nariz para num ângulo
   * de subida e só sobe enquanto sobra velocidade; o avião sobe sem estolar.
   */
  assist?: boolean;
}

export const NO_INPUT: FlightInput = { throttle: 0, pitch: 0, roll: 0, yaw: 0, brake: false };

/** Área de voo: fora dela o avião vira sozinho de volta (e não passa do teto). */
export interface FlightBounds {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  ceiling: number;
}

export interface FlightWorld {
  /** Altura do chão em (x, z). */
  ground(x: number, z: number): number;
  /** Há água (mar ou lagoa) em (x, z)? Encostar nela é batida. */
  water(x: number, z: number): boolean;
  bounds: FlightBounds;
}

export type FlightEvent = { kind: "decolou" } | { kind: "pousou"; vy: number } | { kind: "batida"; reason: string } | { kind: "limite" };

/** Avião parado no chão em (x, z), virado para `yaw`. */
export function parkedState(x: number, y: number, z: number, yaw: number): FlightState {
  return { x, y, z, yaw, pitch: 0, roll: 0, speed: 0, sink: 0, throttle: 0, engine: 0, gear: 1, onGround: true, airTime: 0, crashed: null };
}

/** Frente do avião (vetor unitário). */
export function forward(yaw: number, pitch: number): { x: number; y: number; z: number } {
  const c = Math.cos(pitch);
  return { x: Math.sin(yaw) * c, y: Math.sin(pitch), z: Math.cos(yaw) * c };
}

/** Velocidade vertical (m/s) do avião. */
export const verticalSpeed = (s: FlightState): number => s.speed * Math.sin(s.pitch) + s.sink;

/** Quanto a asa segura do peso (0 a 1). */
export function liftFactor(s: FlightState, spec: AircraftSpec): number {
  const q = (s.speed / spec.stall) ** 2;
  return Math.max(0, Math.min(1, q * Math.cos(s.roll)));
}

/** Acima do chão (m), medido no fundo das rodas. */
export const heightAbove = (s: FlightState, w: FlightWorld): number => s.y - w.ground(s.x, s.z);

/** Em estol: no ar e devagar demais para a asa segurar. */
export const isStalled = (s: FlightState, spec: AircraftSpec): boolean => !s.onGround && !s.crashed && s.speed < spec.stall * 0.97;

/** Maior ângulo do nariz no chão antes de a cauda raspar. */
export const maxGroundPitch = (spec: AircraftSpec): number => Math.asin(Math.min(0.9, (spec.tailHeight - 0.15) / spec.tail));

/** Arrasto do ar (m/s²) na velocidade `v`. */
export function drag(v: number, spec: AircraftSpec, gear: number, brake: boolean): number {
  const k = spec.thrust / (spec.vmax * spec.vmax);
  return k * v * v * (1 + 0.25 * gear) * (brake ? 2.2 : 1);
}

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const MAX_ROLL = 1.3;
const MAX_PITCH = 1.0;
/** Ajuda do celular: o maior ângulo de subida (rad, ~17°) e a velocidade mínima, em vezes a de estol. */
const ASSIST_CLIMB = 0.3;
const ASSIST_SPEED = 1.2;
/** Limites para pousar: velocidade vertical, inclinação das asas, nariz para baixo, velocidade. */
export const LANDING = { vy: -6, roll: 0.35, pitch: -0.12, speed: 2.1 } as const;
/** Rampa do chão (subida por metro) que o avião não aguenta: bate. */
const STEEP = 0.2;

function slope(w: FlightWorld, x: number, z: number): number {
  const d = 3;
  const gx = (w.ground(x + d, z) - w.ground(x - d, z)) / (2 * d);
  const gz = (w.ground(x, z + d) - w.ground(x, z - d)) / (2 * d);
  return Math.hypot(gx, gz);
}

/**
 * Um passo de `dt` segundos. Muda `s` e devolve o que aconteceu (decolou,
 * pousou, bateu, saiu da área de voo).
 */
export function stepFlight(s: FlightState, input: FlightInput, spec: AircraftSpec, w: FlightWorld, dt: number): FlightEvent[] {
  const out: FlightEvent[] = [];
  if (s.crashed) return out;

  // motor: o manete muda segurando a tecla; a rotação acompanha com atraso
  s.throttle = clamp(s.throttle + input.throttle * dt * 0.8, 0, 1);
  s.engine += (s.throttle - s.engine) * Math.min(1, dt / spec.spool);

  const eff = clamp(s.speed / spec.stall, 0, 1);
  const brakeAir = input.brake && !s.onGround;

  // velocidade ao longo do nariz
  let acc = spec.thrust * s.engine - drag(s.speed, spec, s.gear, brakeAir) - G * Math.sin(s.pitch);
  if (s.onGround) acc -= (s.speed > 0.05 ? 0.25 : 0) + (input.brake ? 5.5 : 0);
  s.speed = Math.max(0, s.speed + acc * dt);

  if (s.onGround) groundStep(s, input, spec, w, dt, out);
  else airStep(s, input, spec, w, dt, eff, out);
  return out;
}

function groundStep(s: FlightState, input: FlightInput, spec: AircraftSpec, w: FlightWorld, dt: number, out: FlightEvent[]): void {
  // roda do nariz: vira bem devagar, pouco em alta velocidade, nada parado
  const steer = clamp(input.roll + input.yaw, -1, 1);
  const rate = (0.75 / (1 + s.speed / 9)) * clamp(s.speed / 2.5, 0, 1);
  s.yaw += steer * rate * dt;
  s.roll += (0 - s.roll) * Math.min(1, dt * 6);
  s.gear = 1;
  s.sink = 0;

  // nariz: só levanta com velocidade (o profundor precisa de vento)
  const maxP = maxGroundPitch(spec);
  const canRotate = s.speed > spec.stall * 0.82;
  if (input.pitch > 0.05 && canRotate) s.pitch += input.pitch * spec.pitchRate * 0.7 * dt;
  else s.pitch -= Math.min(s.pitch, 0.35 * dt);
  s.pitch = clamp(s.pitch, 0, maxP);

  const f = forward(s.yaw, 0);
  const nx = s.x + f.x * s.speed * dt;
  const nz = s.z + f.z * s.speed * dt;
  const gHere = w.ground(s.x, s.z);
  const gNext = w.ground(nx, nz);
  const step = s.speed * dt;
  // barranco ou água à frente
  if (step > 1e-4) {
    const rise = (gNext - gHere) / step;
    if (rise > STEEP) {
      if (s.speed > 10) return crash(s, "bateu no barranco", out);
      s.speed = 0;
      return;
    }
  }
  if (w.water(nx, nz) && s.speed > 1) return crash(s, "caiu na água", out);
  s.x = nx;
  s.z = nz;

  // decola: a asa segura e o nariz está para cima
  const lift = liftFactor(s, spec);
  if (lift >= 1 && s.pitch > 0.035) {
    s.onGround = false;
    s.airTime = 0;
    s.y = gNext + 0.05;
    out.push({ kind: "decolou" });
    return;
  }
  // o chão some embaixo (fim do platô): o avião fica no ar
  if (gNext < gHere - 1.5 && s.speed > 15) {
    s.onGround = false;
    s.airTime = 0;
    s.y = gHere;
    return;
  }
  s.y = gNext;
}

function airStep(s: FlightState, input: FlightInput, spec: AircraftSpec, w: FlightWorld, dt: number, eff: number, out: FlightEvent[]): void {
  s.airTime += dt;

  // asas: inclinam com o comando; soltas, voltam sozinhas ao nível (ajuda para o celular)
  if (Math.abs(input.roll) > 0.05) s.roll += input.roll * spec.rollRate * eff * dt;
  else s.roll -= Math.sign(s.roll) * Math.min(Math.abs(s.roll), 0.55 * eff * dt);
  s.roll = clamp(s.roll, -MAX_ROLL, MAX_ROLL);

  // nariz
  let pitchIn = input.pitch;
  if (input.assist && pitchIn > 0) {
    // celular: subir sem estolar. Acima do ângulo de subida o nariz não sobe mais;
    // com pouca velocidade de sobra o nariz desce um pouco para o avião ganhar velocidade
    const spare = clamp((s.speed - spec.stall * ASSIST_SPEED) / (spec.stall * 0.2), 0, 1);
    pitchIn *= spare;
    if (s.pitch > ASSIST_CLIMB) pitchIn = Math.min(pitchIn, 0);
    if (spare <= 0 && s.pitch > 0.02) s.pitch -= 0.25 * dt;
    else if (s.pitch > ASSIST_CLIMB) s.pitch -= Math.min(s.pitch - ASSIST_CLIMB, 0.3 * dt);
  }
  s.pitch += pitchIn * spec.pitchRate * eff * dt;
  const stalled = s.speed < spec.stall;
  if (stalled) s.pitch -= ((spec.stall - s.speed) / spec.stall) * 0.9 * dt;
  s.pitch = clamp(s.pitch, -MAX_PITCH, MAX_PITCH);

  // curva: o avião inclinado vira para o lado da asa baixa (curva coordenada)
  s.yaw += ((G * Math.tan(s.roll)) / Math.max(s.speed, 25)) * eff * dt + input.yaw * spec.yawRate * eff * dt;

  // asa: segura o peso até onde dá; o que falta vira afundamento
  const lift = liftFactor(s, spec);
  s.sink += (-G * (1 - lift) - 0.7 * s.sink) * dt;

  // trem automático: sobe longe do chão, desce perto dele (e devagar)
  const agl = s.y - w.ground(s.x, s.z);
  const vy = verticalSpeed(s);
  let gearWant: number | null = null;
  if (agl < 80 && (vy < -1 || s.speed < spec.stall * 1.5)) gearWant = 1;
  else if (agl > 25 && s.airTime > 1.5) gearWant = 0;
  if (spec.fixedGear) gearWant = null;
  if (gearWant !== null) s.gear = clamp(s.gear + Math.sign(gearWant - s.gear) * dt * 0.9, 0, 1);

  // área de voo: fora dela, vira de volta para o meio; no teto, abaixa o nariz
  const b = w.bounds;
  const out_ = s.x < b.x0 || s.x > b.x1 || s.z < b.z0 || s.z > b.z1;
  if (out_) {
    const want = Math.atan2((b.x0 + b.x1) / 2 - s.x, (b.z0 + b.z1) / 2 - s.z);
    let d = want - s.yaw;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    s.yaw += clamp(d, -0.5 * dt, 0.5 * dt);
    s.roll += (clamp(d, -0.6, 0.6) - s.roll) * Math.min(1, dt * 1.5);
    out.push({ kind: "limite" });
  }
  if (s.y > b.ceiling && s.pitch > -0.05) {
    s.pitch -= 0.4 * dt;
    if (!out_) out.push({ kind: "limite" });
  }

  // anda
  const f = forward(s.yaw, s.pitch);
  s.x += f.x * s.speed * dt;
  s.z += f.z * s.speed * dt;
  s.y += (f.y * s.speed + s.sink) * dt;

  // encostou no chão (ou na água)?
  const ground = w.ground(s.x, s.z);
  const bottom = s.gear > 0.95 ? s.y : s.y + spec.belly;
  if (bottom > ground) return;
  if (w.water(s.x, s.z)) return crash(s, "caiu na água", out);
  if (s.gear < 0.95) return crash(s, "pousou sem o trem de pouso", out);
  const vyNow = verticalSpeed(s);
  if (vyNow < LANDING.vy) return crash(s, "pouso duro demais", out);
  if (Math.abs(s.roll) > LANDING.roll) return crash(s, "a asa bateu no chão", out);
  if (s.pitch < LANDING.pitch) return crash(s, "bateu de bico", out);
  if (s.speed > spec.stall * LANDING.speed) return crash(s, "rápido demais para pousar", out);
  if (slope(w, s.x, s.z) > STEEP * 0.6) return crash(s, "o chão é torto demais para pousar", out);
  s.y = ground;
  s.onGround = true;
  s.sink = 0;
  s.speed *= Math.cos(s.pitch);
  s.pitch = clamp(s.pitch, 0, maxGroundPitch(spec));
  s.roll = 0;
  if (s.airTime > 1) out.push({ kind: "pousou", vy: vyNow });
}

function crash(s: FlightState, reason: string, out: FlightEvent[]): void {
  s.crashed = reason;
  s.engine = 0;
  s.throttle = 0;
  out.push({ kind: "batida", reason });
}
