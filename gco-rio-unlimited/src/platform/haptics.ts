/**
 * Vibração (v0.12.1): no controle de videogame (Gamepad API) e no celular
 * (navigator.vibrate), quando o jogador bate o carro ou a moto e quando é
 * atingido (soco, tiro, queda, explosão).
 *
 * - Vibra o aparelho que o jogador está usando: o controle, se foi ele o
 *   último a ser mexido; senão o celular, se o aparelho for de toque.
 * - Controle: efeito "dual-rumble" (motor forte e fraco, Chrome, Edge e
 *   Safari); no Firefox, o `pulse` do primeiro atuador. Controle ou navegador
 *   sem vibração: nada acontece.
 * - Celular: o navegador só deixa vibrar depois de um toque na página (o
 *   "Jogar" já conta). O Safari do iPhone não tem vibração para sites.
 * - Um pulso mais fraco que chega enquanto outro ainda vibra é ignorado (as
 *   duas pontas de uma batida e o dano que vem junto não viram três vibrações).
 */

export interface Pulse {
  /** Motor forte (grave) e fraco (agudo), de 0 a 1. */
  strong: number;
  weak: number;
  /** Duração (ms). */
  ms: number;
}

export type HapticEvent =
  /** Batida do carro ou da moto que o jogador dirige: tranco em m/s. */
  | { kind: "batida"; jolt: number }
  /** O jogador foi atingido: pontos de dano (antes do colete). */
  | { kind: "dano"; amount: number };

/** Tranco (m/s) abaixo do qual a batida não vibra (raspar, subir na calçada). */
export const JOLT_MIN = 3.5;

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

/** Pulso para um acontecimento (função pura): mais forte e mais longo quanto maior a pancada. */
export function pulseFor(e: HapticEvent): Pulse | null {
  if (e.kind === "batida") {
    if (!(e.jolt >= JOLT_MIN)) return null;
    const k = clamp01((e.jolt - 3) / 12);
    return { strong: 0.35 + 0.65 * k, weak: 0.5 + 0.5 * k, ms: Math.round(90 + 260 * k) };
  }
  if (!(e.amount > 0)) return null;
  const k = clamp01(e.amount / 40);
  return { strong: 0.2 + 0.8 * k, weak: 0.6 + 0.4 * k, ms: Math.round(70 + 230 * k) };
}

export type HapticTarget = "controle" | "celular";

/** Em qual aparelho vibrar (função pura). */
export function hapticTarget(lastDevice: "keyboard" | "gamepad" | "touch", padConnected: boolean, isTouch: boolean): HapticTarget | null {
  if (lastDevice === "gamepad" && padConnected) return "controle";
  if (isTouch && lastDevice !== "gamepad") return "celular";
  return null;
}

/** Vibração em andamento: até quando (ms) e com que força. */
export interface Playing {
  until: number;
  strong: number;
}

/** Toca o pulso agora? Só se não houver outro, mais forte, ainda vibrando. */
export function shouldPlay(now: number, playing: Playing | null, p: Pulse): boolean {
  return !playing || now >= playing.until || p.strong > playing.strong + 0.05;
}

interface PadActuator {
  playEffect?: (type: string, params: Record<string, number>) => Promise<unknown>;
  pulse?: (value: number, duration: number) => Promise<unknown>;
}
type PadWithHaptics = Gamepad & { vibrationActuator?: PadActuator | null; hapticActuators?: readonly PadActuator[] };

export interface HapticLogEntry extends Pulse {
  to: HapticTarget;
  kind: HapticEvent["kind"];
  /** O aparelho aceitou o comando (o navegador tem a função). */
  sent: boolean;
}

export class Haptics {
  enabled = true;
  /** Últimos pulsos tocados (testes e diagnóstico). */
  readonly log: HapticLogEntry[] = [];
  private playing: Playing | null = null;

  constructor(
    private readonly lastDevice: () => "keyboard" | "gamepad" | "touch",
    private readonly isTouch: boolean,
    private readonly now: () => number = () => performance.now(),
  ) {}

  play(e: HapticEvent): void {
    if (!this.enabled) return;
    const p = pulseFor(e);
    if (!p) return;
    const pad = connectedPad();
    const to = hapticTarget(this.lastDevice(), !!pad, this.isTouch);
    if (!to) return;
    const t = this.now();
    if (!shouldPlay(t, this.playing, p)) return;
    this.playing = { until: t + p.ms, strong: p.strong };
    const sent = to === "controle" ? rumble(pad!, p) : buzz(p);
    this.log.push({ ...p, to, kind: e.kind, sent });
    if (this.log.length > 30) this.log.shift();
  }

  /** Para a vibração (pausa, menu). */
  stop(): void {
    this.playing = null;
    const pad = connectedPad() as PadWithHaptics | null;
    try {
      (pad?.vibrationActuator as { reset?: () => Promise<unknown> } | null | undefined)?.reset?.()?.catch(() => {});
    } catch {
      /* controle sem vibração */
    }
    try {
      if (this.isTouch) navigator.vibrate?.(0);
    } catch {
      /* navegador sem vibração */
    }
  }
}

function connectedPad(): Gamepad | null {
  try {
    const pads = navigator.getGamepads?.() ?? [];
    return [...pads].find((p): p is Gamepad => !!p && p.connected) ?? null;
  } catch {
    return null;
  }
}

function rumble(pad: Gamepad, p: Pulse): boolean {
  const h = pad as PadWithHaptics;
  try {
    const act = h.vibrationActuator;
    if (act?.playEffect) {
      act.playEffect("dual-rumble", { startDelay: 0, duration: p.ms, strongMagnitude: p.strong, weakMagnitude: p.weak })?.catch?.(() => {});
      return true;
    }
    const first = h.hapticActuators?.[0];
    if (first?.pulse) {
      first.pulse(Math.max(p.strong, p.weak), p.ms)?.catch?.(() => {});
      return true;
    }
  } catch {
    /* controle sem vibração */
  }
  return false;
}

function buzz(p: Pulse): boolean {
  try {
    if (typeof navigator.vibrate !== "function") return false;
    // o celular não tem força: pulsos fracos ficam mais curtos
    return navigator.vibrate(Math.max(40, Math.round(p.ms * (0.6 + 0.4 * p.strong))));
  } catch {
    return false;
  }
}
