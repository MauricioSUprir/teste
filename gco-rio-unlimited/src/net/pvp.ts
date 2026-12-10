/**
 * Online (v0.30.0), fase 2 "PvP": as regras de tiro, soco e atropelamento
 * entre jogadores. Quem atira acha o alvo no próprio jogo e avisa o
 * servidor; o servidor confere com o último estado dos dois (sala com tiro
 * ligado, os dois a pé e de pé, perto o bastante, dano dentro do máximo da
 * arma) e repassa só para quem levou. Quem levou aplica no próprio jogo
 * (colete, vida, hospital) e, se cair, conta quem derrubou: o servidor só
 * dá o crédito a quem acertou há pouco (ou ao carro que estava encostado).
 * Puro: o servidor roda este arquivo direto no Node (sem enum e só com
 * importação de tipos com extensão .ts).
 */
import { FLAG, type HitWeapon, type NetState, type PvpWeapon } from "./protocol.ts";

export { HIT_WEAPONS, type HitWeapon, PVP_WEAPONS, type PvpWeapon } from "./protocol.ts";

/**
 * Por arma: o maior dano de um golpe e a maior distância aceita entre os dois
 * no servidor (o alcance da arma mais uma folga: o estado que o servidor tem
 * de cada um chega com até meio segundo de atraso).
 */
export const PVP_RULES: Readonly<Record<PvpWeapon, { maxDamage: number; reach: number }>> = {
  // pistola: 34 de dano, 3× na cabeça; alcance 75 m
  pistola: { maxDamage: 102, reach: 95 },
  // soco: 14 de dano; alcance 1,5 m (dois correndo um para o outro andam uns metros em meio segundo)
  punhos: { maxDamage: 14, reach: 7 },
  // carro: até 200 (como num pedestre a mais de 7 m/s); o carro anda uns 15 m até o aviso chegar
  carro: { maxDamage: 200, reach: 30 },
};

/** Golpes por segundo que um jogador pode mandar (a pistola dá 4,5 por segundo), com folga. */
export const HIT_RATE = 8;
/** Tempo (ms) em que um golpe ainda dá o crédito por derrubar. */
export const CREDIT_MS = 10_000;
/** Depois de um atropelamento, o mesmo carro só machuca de novo depois disto (s). */
export const RUN_OVER_COOLDOWN = 1.2;
/** Velocidade mínima (m/s) do carro de outro jogador para machucar. */
export const RUN_OVER_MIN_SPEED = 3;

const DEAD = FLAG.dead;

export type HitRefusal = "desligado" | "sem-estado" | "caido" | "veiculo" | "longe";

/** Golpe de `attacker` em `victim` com a arma: null se vale, ou por que não vale. */
export function checkHit(pvp: boolean, attacker: NetState | null, victim: NetState | null, weapon: HitWeapon): HitRefusal | null {
  if (!pvp) return "desligado";
  if (!attacker || !victim) return "sem-estado";
  if (attacker.f & DEAD || victim.f & DEAD || attacker.hp <= 0 || victim.hp <= 0) return "caido";
  // a pé contra a pé: no veículo, as balas acertam o veículo (e o carro do outro aqui é só imagem);
  // de carona (v0.32.0) também conta como no veículo
  if (attacker.v || victim.v || attacker.c !== undefined || victim.c !== undefined) return "veiculo";
  const d = Math.hypot(attacker.x - victim.x, attacker.y - victim.y, attacker.z - victim.z);
  if (d > PVP_RULES[weapon].reach) return "longe";
  return null;
}

/** Dano aceito: inteiro, de 1 até o máximo da arma. */
export function clampDamage(weapon: PvpWeapon, damage: number): number {
  if (!Number.isFinite(damage)) return 0;
  return Math.max(0, Math.min(PVP_RULES[weapon].maxDamage, Math.round(damage)));
}

/**
 * Quem derrubou: o que o jogador caído diz só vale se o servidor viu, há
 * pouco, um golpe daquele jogador nele (tiro, soco, ou o atropelamento que ele
 * avisou na hora). Devolve a arma que vale, ou null (caiu sozinho: polícia,
 * queda, explosão).
 */
export function creditKill(lastHit: { at: number; weapon: PvpWeapon } | undefined, now: number): PvpWeapon | null {
  if (!lastHit || now - lastHit.at > CREDIT_MS) return null;
  return lastHit.weapon;
}

/** Atropelamento avisado por quem foi atropelado: vale se o outro estava num carro ou moto perto. */
export function checkRunOver(pvp: boolean, driver: NetState | null, victim: NetState | null): boolean {
  const v = driver?.v;
  if (!pvp || !v || (v.k !== "carro" && v.k !== "moto") || !victim || victim.v || victim.c !== undefined) return false;
  return Math.hypot(v.x - victim.x, v.z - victim.z) <= PVP_RULES.carro.reach;
}

/** Dano do carro de outro jogador em quem está a pé (a mesma conta dos pedestres). */
export function runOverDamage(speed: number): number {
  const s = Math.abs(speed);
  if (s < RUN_OVER_MIN_SPEED) return 0;
  return s > 7 ? 200 : Math.round(s * 14);
}

/**
 * O carro (centro, direção, meio comprimento e meia largura) encosta em quem
 * está a pé em `feet`? Mesma caixa dos atropelamentos de pedestres, com a
 * altura conferida (embaixo do viaduto não conta).
 */
export function carTouches(car: { x: number; y: number; z: number; yaw: number; halfLength: number; halfWidth: number }, feet: { x: number; y: number; z: number }): boolean {
  const dx = feet.x - car.x;
  const dz = feet.z - car.z;
  if (Math.abs(feet.y - car.y) > 2.5) return false;
  const fx = Math.sin(car.yaw);
  const fz = Math.cos(car.yaw);
  const along = dx * fx + dz * fz;
  const side = dx * fz - dz * fx;
  return Math.abs(along) < car.halfLength + 0.3 && Math.abs(side) < car.halfWidth + 0.3;
}

/** Texto de quem derrubou quem, do ponto de vista de quem lê (`me`). */
export function killText(victim: { id: number; name: string }, killer: { id: number; name: string } | null, weapon: PvpWeapon | null, me: number | null): string {
  const how = weapon === "pistola" ? " a tiro" : weapon === "punhos" ? " no soco" : weapon === "carro" ? " com o carro" : "";
  if (!killer) return victim.id === me ? "Você caiu" : `${victim.name} caiu`;
  if (killer.id === me) return `Você derrubou ${victim.name}${how}`;
  if (victim.id === me) return `${killer.name} derrubou você${how}`;
  return `${killer.name} derrubou ${victim.name}${how}`;
}
