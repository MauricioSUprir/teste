import { G } from "./dynamics";
import type { MotoStyle } from "./specs";

/**
 * Física da moto em funções puras (testáveis sem motor gráfico).
 *
 * O corpo da moto no Havok fica sempre de pé (um torque de equilíbrio segura
 * a rolagem) e os pneus empurram na altura do centro de massa, então ela não
 * tomba sozinha numa curva. A inclinação é a de uma moto de verdade em
 * equilíbrio: tan(inclinação) = aceleração lateral / gravidade, e é só visual
 * (moto e piloto deitam juntos). Numa batida forte o equilíbrio desliga, a moto
 * cai de lado e o piloto é jogado longe.
 */

/** Inclinação máxima (rad): ~46°, perto do limite do pneu no asfalto seco. */
export const MAX_LEAN = 0.8;
/** Tranco (m/s) a partir do qual a moto cai e o piloto é jogado: bater num muro a ~25 km/h. */
export const FALL_JOLT = 6.5;
/** Moto parada no descanso lateral: tombada um pouco para a esquerda (rad, negativo = esquerda). */
export const KICKSTAND_LEAN = -0.16;
/** Litros no tanque de cada estilo. */
export const MOTO_TANK = { rua: 12, esporte: 15, scooter: 7, trilha: 9 } as const;
/** Peso do piloto somado ao da moto na física (kg). */
export const RIDER_MASS = 75;
/** Aceleração lateral máxima com o guidão todo virado (m/s²): ~0,85 g, deitando ~40°. */
export const BIKE_LAT = 0.85 * G;

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/**
 * Inclinação de equilíbrio numa curva (rad, + para a direita): a moto deita
 * até a gravidade compensar a força da curva, tan(θ) = v·ω / g.
 * `yawRate` positivo é virando para a direita.
 */
export function leanFor(speed: number, yawRate: number): number {
  // devagar (manobrando) quase não deita: a conta daria ângulos grandes com o guidão todo virado
  const lat = Math.abs(speed) < 1 ? 0 : speed * yawRate;
  return clamp(Math.atan(lat / G), -MAX_LEAN, MAX_LEAN);
}

/** A moto deita e levanta com um pequeno atraso (~0,25 s), como o piloto jogando o corpo. */
export function leanStep(current: number, target: number, dt: number, rate = 4.5): number {
  return current + (target - current) * Math.min(1, dt * rate);
}

/**
 * Esterço máximo do guidão (rad): ~34° parado e manobrando; andando, só o
 * que a curva aguenta sem o pneu escorregar (a moto na rua vira deitando, com
 * o guidão quase reto): ~4° a 50 km/h, menos de 1° a 150 km/h.
 */
export function bikeSteer(speed: number, wheelbase = 1.35): number {
  const v = Math.abs(speed);
  const byHand = 0.6 / (1 + v / 6);
  if (v < 1) return byHand;
  return Math.min(byHand, Math.atan((BIKE_LAT * wheelbase) / (v * v)));
}

/**
 * Torque de equilíbrio (por unidade de inércia de rolagem) que mantém o
 * corpo da moto de pé: mola e amortecedor na rolagem (ζ ≈ 0,9, ~1,2 Hz).
 * `roll` em rad (+ tombando para a direita), `rollRate` em rad/s.
 */
export function uprightAccel(roll: number, rollRate: number): number {
  return -(60 * roll + 14 * rollRate);
}

/** A batida derruba a moto? */
export function fallsOnImpact(jolt: number): boolean {
  return jolt >= FALL_JOLT;
}

/** Dano no piloto jogado da moto (pontos de vida): ~18 a 25 km/h num muro, ~66 a 55 km/h, até 90. */
export function riderFallDamage(jolt: number): number {
  return clamp((jolt - 4) * 6, 5, 90);
}

/** Rotação do motor da moto (rpm) a partir da do carro: gira mais alto (1.100 a 10.000). */
export function bikeRpm(carRpm: number): number {
  return 1100 + ((carRpm - 850) / 5400) * 8900;
}

/**
 * Rotação "do som" (o sintetizador de motor é de 4 cilindros): a Faísca, de
 * um cilindro, ronca grave e pipocado; a Ventania, de quatro, grita alto.
 * Recebe a rotação simulada do carro (850 a 6.250).
 */
export function motoSoundRpm(carRpm: number, style: MotoStyle): number {
  if (style === "rua") return 650 + (carRpm - 850) * 0.55;
  // scooter (Cometa): motorzinho com câmbio automático, zumbido mais agudo e constante
  if (style === "scooter") return 820 + (carRpm - 850) * 0.62;
  // trilha (Poeira): um cilindro grande, grave mas solto
  if (style === "trilha") return 700 + (carRpm - 850) * 0.7;
  return 900 + (carRpm - 850) * 1.1;
}
