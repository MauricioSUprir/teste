import { type BankAccount, MAX_ARMOR, MAX_RESERVE, type Result, brl } from "./commerceRules";

/**
 * Imóveis e esconderijos (v0.20.0), em funções puras: comprar (dinheiro na mão
 * e, se faltar, o banco), o armário do esconderijo (munição e colete guardados
 * ficam a salvo de prisão e morte), dormir e a polícia perdendo o rastro mais
 * rápido com o jogador escondido em casa.
 */

/** O que fica guardado no armário dos esconderijos (um armário só, em qualquer casa sua). */
export interface Stash {
  /** Balas guardadas. */
  ammo: number;
  /** Pontos de colete guardados (um colete: até 100). */
  armor: number;
}

/** Quanto cabe no armário. */
export const STASH_MAX_AMMO = 720;
export const STASH_MAX_ARMOR = MAX_ARMOR;
/** Horas que passam ao dormir. */
export const SLEEP_HOURS = 8;
/** Dentro de casa, sem a polícia ver, o alerta some esta quantidade de vezes mais rápido. */
export const HIDE_BOOST = 4;

export const emptyStash = (): Stash => ({ ammo: 0, armor: 0 });

/** Lê o armário gravado, descartando valores estranhos. */
export function loadStash(raw: unknown): Stash {
  const o = (raw ?? {}) as Partial<Stash>;
  const n = (v: unknown, max: number) => (typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.min(max, Math.floor(v))) : 0);
  return { ammo: n(o.ammo, STASH_MAX_AMMO), armor: n(o.armor, STASH_MAX_ARMOR) };
}

/**
 * Paga o imóvel: primeiro o dinheiro na mão, o que faltar sai do banco.
 * Sem os dois juntos darem o preço, nada muda.
 */
export function payHome(w: { money: number }, acc: BankAccount, price: number, name: string): Result & { cash: number; bank: number } {
  const cashNow = Math.max(0, Math.floor(w.money));
  const bankNow = Math.max(0, Math.floor(acc.balance));
  if (cashNow + bankNow < price) return { ok: false, message: `Faltam ${brl(price - cashNow - bankNow)} (somando a mão e o banco)`, cash: 0, bank: 0 };
  const cash = Math.min(cashNow, price);
  const bank = price - cash;
  w.money -= cash;
  acc.balance -= bank;
  const how = bank > 0 ? (cash > 0 ? ` (${brl(cash)} na mão e ${brl(bank)} do banco)` : " (do banco)") : "";
  return { ok: true, message: `Comprou: ${name}, −${brl(price)}${how}`, cash, bank };
}

/** Guarda toda a munição de reserva (o que couber). */
export function stashAmmo(w: { reserve: number }, st: Stash): Result {
  const v = Math.min(w.reserve, STASH_MAX_AMMO - st.ammo);
  if (w.reserve <= 0) return { ok: false, message: "Você não tem munição de reserva para guardar" };
  if (v <= 0) return { ok: false, message: "O armário está cheio de munição" };
  w.reserve -= v;
  st.ammo += v;
  return { ok: true, message: `Guardou ${v} balas. No armário: ${st.ammo}` };
}

/** Pega a munição guardada (até o máximo que dá para carregar). */
export function takeAmmo(w: { reserve: number }, st: Stash): Result {
  const v = Math.min(st.ammo, MAX_RESERVE - w.reserve);
  if (st.ammo <= 0) return { ok: false, message: "Não tem munição no armário" };
  if (v <= 0) return { ok: false, message: "Você não consegue carregar mais munição" };
  w.reserve += v;
  st.ammo -= v;
  return { ok: true, message: `Pegou ${v} balas. No armário: ${st.ammo}` };
}

/** Tira o colete e guarda (o que couber no armário). */
export function stashArmor(w: { armor: number }, st: Stash): Result {
  const have = Math.floor(w.armor);
  const v = Math.min(have, STASH_MAX_ARMOR - st.armor);
  if (have <= 0) return { ok: false, message: "Você não está de colete" };
  if (v <= 0) return { ok: false, message: "Já tem um colete inteiro no armário" };
  w.armor -= v;
  st.armor += v;
  return { ok: true, message: `Colete guardado (${st.armor}/${STASH_MAX_ARMOR})` };
}

/** Veste o colete guardado (completa o que está no corpo). */
export function wearArmor(w: { armor: number }, st: Stash): Result {
  const v = Math.min(st.armor, MAX_ARMOR - Math.floor(w.armor));
  if (st.armor <= 0) return { ok: false, message: "Não tem colete no armário" };
  if (v <= 0) return { ok: false, message: "Seu colete já está inteiro" };
  w.armor += v;
  st.armor -= v;
  return { ok: true, message: `Vestiu o colete: ${Math.round(w.armor)}/${MAX_ARMOR}` };
}

/** Pode dormir agora? (null = pode; senão, o motivo) */
export function sleepBlocked(wantedLevel: number): string | null {
  return wantedLevel > 0 ? "Com a polícia atrás de você não dá para dormir. Espere ela perder o seu rastro." : null;
}

/** Hora depois de dormir `hours` a partir de `hour` (0 a 24). */
export function wakeHour(hour: number, hours = SLEEP_HOURS): number {
  return (((hour + hours) % 24) + 24) % 24;
}

/** Quanto mais rápido o alerta some: em casa e longe da vista da polícia, HIDE_BOOST. */
export function hideBoost(inOwnHome: boolean, seen: boolean): number {
  return inOwnHome && !seen ? HIDE_BOOST : 1;
}
