import type { ShopItem } from "../world/places/places";
import type { Look } from "../characters/looks";

/**
 * Regras do comércio (funções puras, testáveis sem motor gráfico): compra nas
 * lojas, conta no banco com rendimento, assalto e roupas do protagonista.
 */

/** O que uma compra pode mudar no jogador. */
export interface Wallet {
  money: number;
  health: number;
  armor: number;
  /** Munição de reserva (fora do pente). */
  reserve: number;
  /** Roupa vestida (índice em OUTFITS). */
  outfit: number;
}

export const MAX_HEALTH = 100;
export const MAX_ARMOR = 100;
/** Munição que dá para carregar fora do pente. */
export const MAX_RESERVE = 240;

export interface Result {
  ok: boolean;
  message: string;
}

export const brl = (n: number): string => `R$ ${Math.round(n).toLocaleString("pt-BR")}`;

/** Por que este item não ajudaria agora (ou null se ajuda). */
export function uselessReason(w: Wallet, item: ShopItem): string | null {
  if (item.outfit !== undefined) return w.outfit === item.outfit ? "Você já está com essa roupa" : null;
  const helps =
    (!!item.health && w.health < MAX_HEALTH) || (!!item.armor && w.armor < MAX_ARMOR) || (!!item.ammo && w.reserve < MAX_RESERVE);
  if (helps) return null;
  if (item.ammo) return "Você não consegue carregar mais munição";
  if (item.armor) return "Seu colete já está inteiro";
  if (item.health) return "Você já está com a vida cheia";
  return null;
}

/** Compra o item: muda a carteira se der certo. */
export function buy(w: Wallet, item: ShopItem): Result {
  if (w.money < item.price) return { ok: false, message: `Dinheiro insuficiente: faltam ${brl(item.price - w.money)}` };
  const useless = uselessReason(w, item);
  if (useless) return { ok: false, message: useless };
  w.money -= item.price;
  if (item.health) w.health = Math.min(MAX_HEALTH, w.health + item.health);
  if (item.armor) w.armor = Math.min(MAX_ARMOR, w.armor + item.armor);
  if (item.ammo) w.reserve = Math.min(MAX_RESERVE, w.reserve + item.ammo);
  if (item.outfit !== undefined) w.outfit = item.outfit;
  return { ok: true, message: `${item.name}: −${brl(item.price)}` };
}

// ---- banco ----

export interface BankAccount {
  balance: number;
}

/** Rendimento por dia de jogo, e o máximo que rende num dia. */
export const BANK_RATE = 0.01;
export const BANK_DAILY_CAP = 250;

/** Move `amount` da mão para a conta (ou o que houver na mão). */
export function deposit(w: { money: number }, acc: BankAccount, amount: number): Result {
  const v = Math.floor(Math.min(amount, w.money));
  if (v <= 0) return { ok: false, message: "Você não tem dinheiro na mão para depositar" };
  w.money -= v;
  acc.balance += v;
  return { ok: true, message: `Depositou ${brl(v)}. Na conta: ${brl(acc.balance)}` };
}

/** Move `amount` da conta para a mão (ou o que houver na conta). */
export function withdraw(w: { money: number }, acc: BankAccount, amount: number): Result {
  const v = Math.floor(Math.min(amount, acc.balance));
  if (v <= 0) return { ok: false, message: "Sua conta está vazia" };
  acc.balance -= v;
  w.money += v;
  return { ok: true, message: `Sacou ${brl(v)}. Na conta: ${brl(acc.balance)}` };
}

/** Rendimento de `days` dias de jogo (juros compostos, com teto por dia). Devolve quanto rendeu. */
export function accrue(acc: BankAccount, days: number): number {
  let gained = 0;
  for (let i = 0; i < Math.max(0, Math.floor(days)); i++) {
    const g = Math.min(BANK_DAILY_CAP, Math.floor(acc.balance * BANK_RATE));
    acc.balance += g;
    gained += g;
  }
  return gained;
}

/**
 * Conta os dias de jogo pela volta do relógio: a hora caiu de perto da
 * meia-noite para perto de zero. Devolve quantos dias viraram (0 ou 1).
 */
export function dayTurned(prevHour: number, hour: number): number {
  return prevHour > 20 && hour < 4 ? 1 : 0;
}

// ---- assalto ----

/** Quanto o assalto rende (sorteado) e quanto tempo a loja fica fechada. */
export function robberyLoot(kind: string, rnd: () => number): number {
  // a lotérica guarda o dinheiro das apostas e das contas; o ambulante, o troco do dia
  const [a, b] = kind === "banco" ? [1200, 2600] : kind === "loterica" ? [500, 1200] : kind === "tiro" ? [300, 650] : kind === "ambulante" ? [40, 150] : [120, 380];
  return Math.round((a + (b - a) * rnd()) / 10) * 10;
}
/** Segundos que o estabelecimento assaltado fica sem vender. */
export const ROBBERY_CLOSED = 240;
/** Segundos de mira no atendente até ele entregar o dinheiro. */
export const ROBBERY_TIME = 3.5;

/**
 * Progresso do assalto: sobe enquanto a pistola aponta para o atendente,
 * cai devagar quando para de apontar.
 */
export function robberyStep(progress: number, aimingAtClerk: boolean, dt: number): number {
  return aimingAtClerk ? Math.min(ROBBERY_TIME, progress + dt) : Math.max(0, progress - dt * 0.5);
}

// ---- roupas ----

type Rgb = [number, number, number];
interface Outfit {
  top: Look["top"];
  bottom: Look["bottom"];
  topColor: Rgb;
  bottomColor: Rgb;
  shoeColor: Rgb;
}

/** Roupas do protagonista (índice = `outfit` dos itens da loja de roupas). */
export const OUTFITS: readonly Outfit[] = [
  { top: "camiseta", bottom: "calca", topColor: [0.0, 0.56, 0.4], bottomColor: [0.12, 0.18, 0.3], shoeColor: [0.95, 0.95, 0.94] },
  { top: "camiseta", bottom: "bermuda", topColor: [0.92, 0.92, 0.9], bottomColor: [0.16, 0.26, 0.46], shoeColor: [0.95, 0.95, 0.94] },
  { top: "regata", bottom: "bermuda", topColor: [0.95, 0.72, 0.1], bottomColor: [0.55, 0.5, 0.4], shoeColor: [0.06, 0.06, 0.07] },
  { top: "manga-longa", bottom: "calca", topColor: [0.56, 0.7, 0.86], bottomColor: [0.07, 0.07, 0.08], shoeColor: [0.06, 0.06, 0.07] },
  { top: "manga-longa", bottom: "calca", topColor: [0.72, 0.1, 0.1], bottomColor: [0.6, 0.08, 0.09], shoeColor: [0.95, 0.95, 0.94] },
];

/** Aparência do protagonista com a roupa `index` (o resto do corpo não muda). */
export function outfitLook(base: Look, index: number): Look {
  const o = OUTFITS[index] ?? OUTFITS[0]!;
  return { ...base, top: o.top, bottom: o.bottom, topColor: [...o.topColor], bottomColor: [...o.bottomColor], shoeColor: [...o.shoeColor] };
}

// ---- oficina ----

/** Preço da pintura e cor nova (diferente da atual). */
export const PAINT_PRICE = 120;
export function newPaint(current: readonly number[], palette: ReadonlyArray<readonly [number, number, number]>, rnd: () => number): [number, number, number] {
  const differs = palette.filter((c) => Math.abs(c[0] - current[0]!) + Math.abs(c[1] - current[1]!) + Math.abs(c[2] - current[2]!) > 0.05);
  const list = differs.length ? differs : palette;
  const c = list[Math.min(list.length - 1, Math.floor(rnd() * list.length))]!;
  return [c[0], c[1], c[2]];
}

// ---- garagem ----

export interface StoredCar {
  spec: string;
  color: [number, number, number];
  /** Gasolina (0 a 1) e lataria (0 a 100) quando foi guardado (v0.11.1; antes disso, tanque cheio e inteiro). */
  fuel?: number;
  health?: number;
}

/** O carro está dentro da vaga (retângulo da garagem, em coordenadas locais)? */
export function insideSpot(u: number, v: number, spot: { u: number; v: number; w: number; d: number }, margin = 0.6): boolean {
  return Math.abs(u - spot.u) <= spot.w / 2 + margin && Math.abs(v - spot.v) <= spot.d / 2 + margin;
}
