import type { DriveSpec } from "./specs";

/**
 * Física do carro em funções puras (testáveis sem motor gráfico): suspensão,
 * pneus, motor, câmbio e direção. O Vehicle aplica as forças no Havok.
 */

export const G = 9.81;

/** Frequência natural da suspensão (Hz) e fator de amortecimento. */
const SUSPENSION_HZ = 1.55;
const DAMPING_RATIO = 0.42;

export interface SuspensionParams {
  /** Rigidez por roda (N/m). */
  k: number;
  /** Amortecimento por roda (N·s/m). */
  c: number;
  /** Compressão em repouso (m). */
  rest: number;
  /** Curso livre acima do centro da roda em repouso (m). */
  travel: number;
  /** Rigidez das barras estabilizadoras por eixo (N/m). */
  antiRoll: number;
}

/** Suspensão de cada roda; `wheels` é 4 no carro e 2 na moto (cada roda leva metade do peso). */
export function suspensionFor(spec: Pick<DriveSpec, "mass">, wheels = 4): SuspensionParams {
  const m = spec.mass / wheels;
  const w = 2 * Math.PI * SUSPENSION_HZ;
  const k = m * w * w;
  const c = 2 * DAMPING_RATIO * Math.sqrt(k * m);
  return { k, c, rest: (m * G) / k, travel: 0.2, antiRoll: k * 1.35 };
}

/** Força da mola + amortecedor (só empurra; nunca puxa o carro para o chão). */
export function suspensionForce(compression: number, compressionSpeed: number, p: SuspensionParams): number {
  if (compression <= 0) return 0;
  let f = p.k * compression + p.c * compressionSpeed;
  // batente: endurece no fim do curso
  const over = compression - (p.travel + p.rest);
  if (over > 0) f += p.k * 6 * over;
  return Math.max(0, f);
}

export interface TireInput {
  /** Velocidade do ponto de contato ao longo da roda (m/s, + para a frente). */
  vLong: number;
  /** Velocidade lateral do ponto de contato (m/s, + para a direita da roda). */
  vLat: number;
  /** Carga vertical na roda (N). */
  fz: number;
  /** Força de tração pedida pelo motor nesta roda (N, com sinal). */
  drive: number;
  /** Força máxima de freio nesta roda (N, ≥ 0). */
  brake: number;
  /** Atrito do piso (asfalto ~1, areia ~0.6). */
  mu: number;
  /** Freio de mão puxado (só nas traseiras): trava a roda e reduz a aderência lateral. */
  locked?: boolean;
}

/** Ângulo de deriva em que o pneu dá a aderência máxima (rad). */
export const PEAK_SLIP = 0.11;

/**
 * Forças do pneu no plano do chão: longitudinal (fx, + para a frente) e
 * lateral (fy, + para a direita), limitadas pelo círculo de atrito.
 */
export function tireForces(t: TireInput): { fx: number; fy: number } {
  if (t.fz <= 0) return { fx: 0, fy: 0 };
  const mu = t.mu * (t.locked ? 0.62 : 1);
  const maxF = mu * t.fz;
  // lateral: proporcional à deriva (vLat / vLong) até o pico, depois satura
  const ref = Math.max(Math.abs(t.vLong), 2.5);
  const cornering = maxF / (PEAK_SLIP * ref);
  let fy = -t.vLat * cornering;
  if (t.locked) fy *= 0.55;
  fy = Math.max(-maxF, Math.min(maxF, fy));
  // longitudinal: tração + freio (o freio cresce até o máximo acima de 0.6 m/s, sem tremer parado)
  let fx = t.drive;
  if (t.brake > 0) fx += -Math.max(-1, Math.min(1, t.vLong / 0.6)) * t.brake;
  if (t.locked) fx = -Math.max(-1, Math.min(1, t.vLong / 0.4)) * maxF * 0.85;
  // resistência ao rolamento
  fx += -Math.sign(t.vLong) * Math.min(Math.abs(t.vLong) * 40, t.fz * 0.014);
  const total = Math.hypot(fx, fy);
  if (total > maxF) {
    const s = maxF / total;
    fx *= s;
    fy *= s;
  }
  return { fx, fy };
}

/** Fração do peso que as rodas com tração conseguem usar para acelerar. */
const TRACTION: Record<DriveSpec["drive"], number> = { front: 0.62, all: 0.95, rear: 0.75 };

/**
 * Força total de tração pedida ao motor (N), limitada pela potência e pela
 * velocidade máxima. `powerMul`/`topMul` reforçam o motor (viatura perseguindo).
 */
export function engineForce(spec: DriveSpec, throttle: number, speed: number, powerMul = 1, topMul = 1): number {
  if (throttle <= 0) return 0;
  const v = Math.abs(speed);
  // tração: 4x4 usa o peso todo; a roda de trás da moto leva a maior parte do peso ao acelerar
  const maxTraction = spec.mass * G * TRACTION[spec.drive];
  const byPower = (spec.power * 0.86 * powerMul) / Math.max(v, 4);
  const taper = Math.max(0, Math.min(1, (spec.topSpeed * topMul - v) / 3));
  return throttle * Math.min(maxTraction, byPower) * taper;
}

/** Força de ré (N): fraca e limitada a ~30 km/h. */
export function reverseForce(spec: Pick<DriveSpec, "mass">, amount: number, speed: number): number {
  const taper = Math.max(0, Math.min(1, (8.5 - Math.abs(speed)) / 2));
  return -amount * spec.mass * G * 0.32 * taper;
}

/** Arrasto do ar (N, oposto ao movimento). */
export const dragForce = (speed: number, cdA = 0.68): number => -0.5 * 1.2 * cdA * speed * Math.abs(speed);

/** Esterço máximo das rodas dianteiras (rad): 33° parado, ~13° a 50 km/h, ~6° a 160 km/h. */
export function maxSteer(speed: number): number {
  return 0.58 / (1 + Math.abs(speed) / 9);
}

const GEAR_TOP_SPEED = [0, 0.22, 0.38, 0.56, 0.76, 1.0]; // fração da velocidade máxima em cada marcha

/** Marcha e rotação simuladas (para o painel e o som do motor). */
export function gearAndRpm(spec: Pick<DriveSpec, "topSpeed">, speed: number): { gear: number; rpm: number } {
  const v = Math.abs(speed);
  if (speed < -0.3) return { gear: -1, rpm: 900 + (v / 8.5) * 4200 };
  const frac = v / spec.topSpeed;
  let gear = 1;
  while (gear < GEAR_TOP_SPEED.length - 1 && frac > GEAR_TOP_SPEED[gear]! * 0.92) gear++;
  const lo = GEAR_TOP_SPEED[gear - 1]!;
  const hi = GEAR_TOP_SPEED[gear]!;
  const within = Math.max(0, Math.min(1, (frac - lo * 0.8) / (hi - lo * 0.8)));
  return { gear, rpm: 850 + within * 5400 };
}
