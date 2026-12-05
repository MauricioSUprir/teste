/**
 * Estado do carro (v0.11.1): lataria e motor (0 a 100) e gasolina. Funções
 * puras, testadas em Node; o Vehicle mede as batidas e chama estas regras.
 *
 * - Batida: o que conta é a mudança brusca de velocidade entre dois passos da
 *   física (o tranco). Até 3,5 m/s (13 km/h) não estraga nada; acima disso o
 *   estrago cresce mais que a velocidade (bater a 60 km/h é bem pior que duas
 *   batidas a 30).
 * - Estados: inteiro, amassado, soltando fumaça, pegando fogo e destruído.
 *   Pegando fogo, o carro explode alguns segundos depois (dá tempo de sair).
 * - Gasolina: gasta mais acelerando e em giro alto; o tanque cheio dura uns
 *   20 a 25 minutos de jogo dirigindo pela cidade. Sem gasolina, o motor
 *   morre e o carro só anda no embalo.
 */

export type CarState = "inteiro" | "amassado" | "fumaca" | "fogo" | "destruido";

export interface CarCondition {
  /** Lataria e motor: 100 novo, 0 pegando fogo. */
  health: number;
  /** Litros no tanque. */
  fuel: number;
  /** Tamanho do tanque (L). */
  tank: number;
  /** Segundos pegando fogo (explode em FIRE_SECONDS). */
  burning: number;
  /** Explodiu: não anda mais. */
  wrecked: boolean;
}

/**
 * Tranco (m/s) abaixo do qual a batida não estraga. Na v0.12.1 a lataria
 * ficou mais forte, a pedido do proprietário (antes: 3 m/s e 1,1; uma batida
 * a 100 km/h num carro parado tirava uns 31 pontos, agora uns 20).
 */
export const IMPACT_FREE = 3.5;
/** Quanto estraga por (m/s acima do limite)^1,5. */
export const IMPACT_SCALE = 0.8;
/** Pontos de lataria que cada bala tira (v0.11.1: 3,5; o carro pegava fogo com 29 tiros, agora com 40). */
export const BULLET_DAMAGE = 2.5;
/** Segundos entre pegar fogo e explodir. */
export const FIRE_SECONDS = 8;
/** Abaixo destes pontos o carro solta fumaça / fica amassado. */
export const SMOKE_BELOW = 35;
export const DENT_BELOW = 70;
/** Preço da gasolina (R$ por litro) nos postos da cidade. */
export const FUEL_PRICE = 6.2;
/** Oficina: R$ por ponto de lataria consertado (mínimo MIN_REPAIR). */
export const REPAIR_PER_POINT = 4;
export const MIN_REPAIR = 60;
/** Tanque (L) por tipo de carroceria. */
export const TANK = { hatch: 45, sedan: 50, suv: 60, van: 75, picape: 76, esportivo: 64, perua: 52 } as const;

export function newCondition(tank = 45, fuelFraction = 1): CarCondition {
  return { health: 100, fuel: tank * Math.max(0, Math.min(1, fuelFraction)), tank, burning: 0, wrecked: false };
}

export function carState(c: CarCondition): CarState {
  if (c.wrecked) return "destruido";
  if (c.health <= 0) return "fogo";
  if (c.health < SMOKE_BELOW) return "fumaca";
  if (c.health < DENT_BELOW) return "amassado";
  return "inteiro";
}

/** Pontos que uma batida com este tranco (m/s) tira da lataria. */
export function impactDamage(jolt: number): number {
  const over = jolt - IMPACT_FREE;
  return over > 0 ? IMPACT_SCALE * over ** 1.5 : 0;
}

/**
 * Aplica uma batida. Devolve o estado depois dela (para tocar o som, soltar
 * peças, avisar). Carro já pegando fogo ou destruído não muda.
 */
export function applyImpact(c: CarCondition, jolt: number): CarState {
  if (c.wrecked) return "destruido";
  const d = impactDamage(jolt);
  if (d > 0 && c.health > 0) c.health = Math.max(0, c.health - d);
  return carState(c);
}

/**
 * Passo de tempo do fogo: pegando fogo, conta até explodir. Devolve true no
 * passo em que explode.
 */
export function burnStep(c: CarCondition, dt: number): boolean {
  if (c.wrecked || c.health > 0) return false;
  c.burning += dt;
  if (c.burning >= FIRE_SECONDS) {
    c.wrecked = true;
    return true;
  }
  return false;
}

/**
 * Quanto do motor sobra (multiplica a força): cai com a fumaça, zero no fogo e
 * sem gasolina. `ignoreFuel`: carros da IA (trânsito, polícia) não gastam.
 */
export function enginePower(c: CarCondition, ignoreFuel = false): number {
  if (c.wrecked || c.health <= 0 || (c.fuel <= 0 && !ignoreFuel)) return 0;
  if (c.health >= SMOKE_BELOW) return 1;
  // soltando fumaça: de 100% (35 pontos) a 55% (perto de pegar fogo)
  return 0.55 + 0.45 * (c.health / SMOKE_BELOW);
}

/**
 * Litros gastos em `dt` segundos. Parado em marcha lenta gasta pouco; o gasto
 * cresce com o acelerador e com o giro. Ajustado para o jogo (não é o consumo
 * de um carro de verdade): uns 4 L por minuto acelerando forte.
 */
export function fuelUse(throttle: number, rpm: number, dt: number): number {
  const idle = 0.006; // L/s em marcha lenta
  const load = Math.max(0, Math.min(1, Math.abs(throttle)));
  const rev = Math.max(0, Math.min(1, (rpm - 850) / 5650));
  return (idle + load * (0.04 + 0.03 * rev)) * dt;
}

/** Gasta gasolina; devolve true se o tanque acabou neste passo. */
export function burnFuel(c: CarCondition, throttle: number, rpm: number, dt: number): boolean {
  if (c.fuel <= 0) return false;
  c.fuel = Math.max(0, c.fuel - fuelUse(throttle, rpm, dt));
  return c.fuel === 0;
}

/** Quanto falta para encher (L) e quanto custa (R$, arredondado para cima). */
export function refuelQuote(c: CarCondition): { liters: number; price: number } {
  const liters = Math.max(0, c.tank - c.fuel);
  return { liters, price: Math.ceil(liters * FUEL_PRICE) };
}

/**
 * Abastece com o dinheiro que tem: enche o tanque ou põe o que dá. Devolve
 * litros postos e quanto pagou (nunca mais do que `money`).
 */
export function refuel(c: CarCondition, money: number): { liters: number; paid: number } {
  const q = refuelQuote(c);
  if (q.liters < 0.05 || money <= 0) return { liters: 0, paid: 0 };
  if (money >= q.price) {
    c.fuel = c.tank;
    return { liters: q.liters, paid: q.price };
  }
  const liters = Math.floor((money / FUEL_PRICE) * 10) / 10;
  c.fuel = Math.min(c.tank, c.fuel + liters);
  return { liters, paid: Math.min(money, Math.ceil(liters * FUEL_PRICE)) };
}

/** Preço do conserto na oficina (0 = nada a consertar; null = destruído, sem conserto). */
export function repairPrice(c: CarCondition): number | null {
  if (c.wrecked) return null;
  const missing = 100 - c.health;
  if (missing < 0.5) return 0;
  return Math.max(MIN_REPAIR, Math.ceil(missing * REPAIR_PER_POINT));
}

/** Conserta tudo (lataria, motor, fogo apagado). */
export function repair(c: CarCondition): void {
  c.health = 100;
  c.burning = 0;
  c.wrecked = false;
}
