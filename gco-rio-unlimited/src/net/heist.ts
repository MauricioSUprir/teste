/**
 * Online (v0.33.0), fase 5 "crime em grupo": um assalto com amigos por perto
 * divide o dinheiro entre todos, e a polícia vai atrás de todos. Quem assalta
 * acha a turma no próprio jogo (amigos a até 60 m, de pé, a pé ou num
 * veículo: quem espera no carro da fuga também conta) e avisa o servidor com
 * o valor e a turma. O servidor confere (o valor dentro do máximo do lugar,
 * um assalto a cada 10 s, cada amigo de pé e perto no último estado que ele
 * tem) e manda a divisão para a sala: cada um põe a sua parte na carteira, e
 * quem assaltou fica com o que sobra da conta. Puro: o servidor roda este
 * arquivo direto no Node (sem enum e só com importação com extensão .ts).
 */
import { FLAG, type HeistKind, type NetState } from "./protocol.ts";

export { HEIST_KINDS, type HeistKind } from "./protocol.ts";

/** Maior valor de um assalto, por tipo de lugar (o maior que o caixa entrega; ver `robberyLoot`). */
export const HEIST_MAX: Readonly<Record<HeistKind, number>> = {
  banco: 2600,
  loterica: 1200,
  tiro: 650,
  ambulante: 150,
  loja: 380,
};

/** Amigos a até esta distância (m) de quem assalta entram na divisão (no jogo de quem assalta). */
export const HEIST_REACH = 60;
/**
 * No servidor, a folga é maior: o estado de cada um chega com até meio
 * segundo de atraso, e quem espera no carro pode estar andando.
 */
export const HEIST_SERVER_REACH = 90;
/** Um assalto em grupo a cada tanto (ms), por jogador (o assalto leva 3,5 s e a loja fecha depois). */
export const HEIST_COOLDOWN_MS = 10_000;
/** Sem resposta do servidor nesse tempo (ms), quem assaltou fica com tudo. */
export const HEIST_WAIT_MS = 6000;
/** Tamanho máximo do nome do lugar. */
export const PLACE_MAX = 40;

/** O tipo de lugar do assalto (o tipo da loja ou do balcão): banco, lotérica, loja de tiro, ambulante ou loja. */
export function heistKind(kind: string): HeistKind {
  return kind === "banco" || kind === "loterica" || kind === "tiro" || kind === "ambulante" ? kind : "loja";
}

/** O valor que vale: inteiro, de 0 ao máximo do lugar. */
export function clampLoot(kind: HeistKind, value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(HEIST_MAX[kind], Math.round(value)));
}

/** Nome do lugar sem caractere de controle e curto (vazio: null). */
export function cleanPlace(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const s = raw.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();
  return s ? [...s].slice(0, PLACE_MAX).join("") : null;
}

/**
 * Divide `total` entre `n` (quem assaltou e a turma): a parte de cada amigo
 * em dezenas de reais (como o dinheiro do caixa) e quem assaltou fica com a
 * dele mais o que sobra da conta.
 */
export function splitLoot(total: number, n: number): { each: number; lead: number } {
  const k = Math.max(1, Math.floor(n));
  const each = k === 1 ? total : Math.floor(total / k / 10) * 10;
  return { each, lead: total - each * (k - 1) };
}

/** Caído (hospital) ou pego pela polícia: não entra na divisão. */
function out(s: NetState): boolean {
  return (s.f & FLAG.dead) !== 0 || (s.f & FLAG.busted) !== 0 || s.hp <= 0;
}

/**
 * A turma de quem assalta, no jogo dele: amigos de pé a até `reach` metros
 * (a pé ou num veículo). Devolve os números em ordem.
 */
export function crewNear(robber: { x: number; z: number }, friends: Iterable<{ id: number; s: NetState | null }>, reach = HEIST_REACH): number[] {
  const ids: number[] = [];
  for (const f of friends) {
    if (!f.s || out(f.s)) continue;
    if (Math.hypot(f.s.x - robber.x, f.s.z - robber.z) <= reach) ids.push(f.id);
  }
  return ids.sort((a, b) => a - b);
}

/** No servidor: o amigo entra na divisão (os dois com estado, quem assaltou de pé, o amigo de pé e perto)? */
export function inCrew(robber: NetState | null, partner: NetState | null): boolean {
  if (!robber || !partner || out(robber) || out(partner)) return false;
  return Math.hypot(partner.x - robber.x, partner.z - robber.z) <= HEIST_SERVER_REACH;
}

/** R$ com ponto de milhar (sem depender do Intl do Node). */
export function brl(n: number): string {
  return `R$ ${String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ".")}`;
}

/** "Ana", "Ana e Beto", "Ana, Beto e Caio". */
export function joinNames(names: readonly string[]): string {
  if (names.length <= 1) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} e ${names[names.length - 1]}`;
}

/** A divisão que chega do servidor. */
export interface HeistSplit {
  by: number;
  place: string;
  kind: HeistKind;
  total: number;
  each: number;
  ids: readonly number[];
}

/**
 * O aviso de uma divisão para quem lê (`me`), e quanto entra na carteira dele.
 * Quem assaltou fica com a parte dele mais o que sobra; cada amigo da turma,
 * com a parte dele; quem não estava, só fica sabendo.
 */
export function heistNews(split: HeistSplit, me: number | null, nameOf: (id: number) => string): { text: string; gain: number; crew: boolean } {
  const n = split.ids.length;
  const { lead } = splitLoot(split.total, n);
  const each = n > 1 ? split.each : split.total;
  if (split.by === me) {
    if (n <= 1) return { text: `Ninguém da sala estava perto: os ${brl(split.total)} são todos seus`, gain: split.total, crew: false };
    const others = joinNames(split.ids.filter((id) => id !== me).map(nameOf));
    return { text: `Assalto em grupo com ${others}: ${brl(split.total)} divididos por ${n}. Sua parte: ${brl(lead)}`, gain: lead, crew: true };
  }
  const robber = nameOf(split.by);
  if (me !== null && split.ids.includes(me)) return { text: `${robber} assaltou ${split.place} com você. Sua parte: ${brl(each)}. A polícia está atrás de você também`, gain: each, crew: true };
  const names = joinNames([split.by, ...split.ids.filter((id) => id !== split.by)].map(nameOf));
  return { text: `${names} ${n > 1 ? "assaltaram" : "assaltou"} ${split.place}`, gain: 0, crew: false };
}
