/**
 * Diálogos da história (v0.10.0): falas com gesto, narração, escolhas de
 * resposta, condições e marcas que o jogo lembra. Lógica pura (sem motor
 * gráfico, testável em Node): o jogo (Story.ts) mostra o que está aqui, conta
 * o tempo e devolve as escolhas do jogador.
 */

/** Gesto de quem fala (além de gesticular enquanto fala). */
export type Gesture = "sim" | "nao" | "entrega";

/** Fala de alguém. "Você" é o protagonista. */
export interface SayBeat {
  who: string;
  text: string;
  g?: Gesture;
}

/** Narração (sem quem fale): aparece no meio da tela, com a câmera aberta. */
export interface NarrBeat {
  narr: string;
}

/**
 * Condição: uma marca ("pagou-taxa"), uma marca negada ("!pagou-taxa"), ou
 * dinheiro ("$200" = ter pelo menos R$ 200). Numa lista, todas valem.
 * Marcas que começam com "_" valem só durante a conversa (ex.: assunto já
 * perguntado); "feito:<missão>" marca uma missão concluída.
 */
export type Cond = string | readonly string[];

/** Efeito no jogo. */
export interface Effect {
  /** Dinheiro do jogador (+ ganha, − paga). */
  money?: number;
  /** Vida do jogador (+ cura). */
  health?: number;
  /** Membros de uma turma da missão que vão embora sem brigar. */
  leave?: { group: string; count: number };
  /** Alguém chama a polícia: o alerta sobe para pelo menos isto. */
  alert?: number;
}

export interface Option {
  /** Texto da opção na tela. */
  text: string;
  /** O que o protagonista fala ao escolher (padrão: o próprio texto). */
  line?: string;
  /** Opção que é uma ação, não uma fala (ex.: "[Pagar R$ 200]"). */
  quiet?: boolean;
  /** Só aparece se a condição valer. */
  if?: Cond;
  /** Marcas gravadas ao escolher. */
  set?: readonly string[];
  effect?: Effect;
  then?: readonly Beat[];
  /** Numa conversa de assuntos (escolha com `loop`), esta opção encerra. */
  end?: boolean;
}

/**
 * Escolha de resposta. Com `loop`, é uma conversa de assuntos: depois de
 * cada assunto as opções voltam (sem o que já foi perguntado, se a opção
 * marca e esconde a si mesma), até o jogador escolher uma opção `end`.
 */
export interface ChoiceBeat {
  choose: readonly Option[];
  loop?: boolean;
}

export interface IfBeat {
  if: Cond;
  then: readonly Beat[];
  else?: readonly Beat[];
}

export interface SetBeat {
  set: readonly string[];
}

export interface EffectBeat {
  effect: Effect;
}

export type Beat = SayBeat | NarrBeat | ChoiceBeat | IfBeat | SetBeat | EffectBeat;

/** O que está na tela agora. */
export type DialogueView =
  | { kind: "fala"; who: string; text: string; g?: Gesture }
  | { kind: "narracao"; text: string }
  | { kind: "escolha"; options: string[] }
  | { kind: "fim" };

/** Marcas: só o que o diálogo precisa de um conjunto. */
export interface FlagSet {
  has(f: string): boolean;
  add(f: string): unknown;
}

/** O que o diálogo enxerga do jogo. */
export interface DialogueContext {
  /** Marcas da história (gravadas no aparelho). */
  flags: FlagSet;
  money(): number;
  /** Aplica um efeito no jogo. */
  apply(e: Effect): void;
}

export const PLAYER = "Você";

/** A condição vale agora? */
export function test(cond: Cond | undefined, ctx: Pick<DialogueContext, "flags" | "money">): boolean {
  if (cond === undefined) return true;
  const list = typeof cond === "string" ? [cond] : cond;
  for (const c of list) {
    if (c.startsWith("$")) {
      if (ctx.money() < Number(c.slice(1))) return false;
    } else if (c.startsWith("!")) {
      if (ctx.flags.has(c.slice(1))) return false;
    } else if (!ctx.flags.has(c)) return false;
  }
  return true;
}

interface Frame {
  beats: readonly Beat[];
  i: number;
}

/** Um diálogo em andamento. */
export class DialogueRun {
  private readonly stack: Frame[] = [];
  /** Marcas "_" (só desta conversa). */
  private readonly local = new Set<string>();
  private readonly flags: FlagSet;
  private pending: { beat: ChoiceBeat; visible: Option[]; frame: Frame } | null = null;
  view: DialogueView;
  /** Quantas escolhas o jogador já fez nesta conversa. */
  choices = 0;

  constructor(
    beats: readonly Beat[],
    private readonly ctx: DialogueContext,
  ) {
    const local = this.local;
    this.flags = {
      has: (f) => (f.startsWith("_") ? local.has(f) : ctx.flags.has(f)),
      add: (f) => (f.startsWith("_") ? local.add(f) : ctx.flags.add(f)),
    };
    this.stack.push({ beats, i: 0 });
    this.view = this.settle();
  }

  get done(): boolean {
    return this.view.kind === "fim";
  }

  /** Passa a fala (ou narração) atual. Numa escolha não faz nada. */
  next(): DialogueView {
    if (this.view.kind === "fala" || this.view.kind === "narracao") this.view = this.settle();
    return this.view;
  }

  /** Escolhe a opção `k` (0 = primeira visível). Fora de uma escolha, não faz nada. */
  choose(k: number): DialogueView {
    const p = this.pending;
    const o = p?.visible[k];
    if (!p || !o) return this.view;
    this.pending = null;
    this.choices++;
    for (const f of o.set ?? []) this.flags.add(f);
    if (o.effect) this.ctx.apply(o.effect);
    // conversa de assuntos: a escolha volta depois do assunto (a menos que encerre)
    if (!p.beat.loop || o.end) p.frame.i++;
    const said: Beat[] = o.quiet ? [] : [{ who: PLAYER, text: o.line ?? o.text }];
    this.stack.push({ beats: [...said, ...(o.then ?? [])], i: 0 });
    this.view = this.settle();
    return this.view;
  }

  /**
   * Opção que "pular a conversa" escolhe: numa conversa de assuntos, a que
   * encerra; nas outras, a primeira.
   */
  defaultChoice(): number {
    const p = this.pending;
    if (!p) return -1;
    if (p.beat.loop) {
      const end = p.visible.findIndex((o) => o.end);
      if (end >= 0) return end;
    }
    return 0;
  }

  /** Vai até o fim com as escolhas padrão (testes e "pular"). */
  skipAll(): void {
    for (let guard = 0; guard < 2000 && !this.done; guard++) {
      if (this.view.kind === "escolha") this.choose(this.defaultChoice());
      else this.next();
    }
  }

  /** O que as condições enxergam (marcas desta conversa incluídas). */
  private get view$(): Pick<DialogueContext, "flags" | "money"> {
    return { flags: this.flags, money: () => this.ctx.money() };
  }

  private settle(): DialogueView {
    for (let guard = 0; guard < 10000; guard++) {
      const f = this.stack[this.stack.length - 1];
      if (!f) return { kind: "fim" };
      const b = f.beats[f.i];
      if (!b) {
        this.stack.pop();
        continue;
      }
      if ("who" in b) {
        f.i++;
        return b.g ? { kind: "fala", who: b.who, text: b.text, g: b.g } : { kind: "fala", who: b.who, text: b.text };
      }
      if ("narr" in b) {
        f.i++;
        return { kind: "narracao", text: b.narr };
      }
      if ("choose" in b) {
        const visible = b.choose.filter((o) => test(o.if, this.view$));
        if (!visible.length) {
          f.i++;
          continue;
        }
        this.pending = { beat: b, visible, frame: f };
        return { kind: "escolha", options: visible.map((o) => o.text) };
      }
      f.i++;
      if ("if" in b) {
        const branch = test(b.if, this.view$) ? b.then : b.else;
        if (branch?.length) this.stack.push({ beats: branch, i: 0 });
      } else if ("set" in b) {
        for (const x of b.set) this.flags.add(x);
      } else if ("effect" in b) {
        this.ctx.apply(b.effect);
      }
    }
    return { kind: "fim" };
  }
}

// ------------------------------------------------------------ texto aos poucos

/** Letras por segundo do texto que aparece aos poucos. */
export const REVEAL_CPS = 45;

/** Pausa depois de cada letra (s): pontuação segura um pouco, como na fala. */
function charTime(ch: string): number {
  const base = 1 / REVEAL_CPS;
  if (".!?…".includes(ch)) return base + 0.22;
  if (",;:".includes(ch)) return base + 0.09;
  return base;
}

/** Quantas letras do texto já apareceram depois de `t` segundos. */
export function revealCount(text: string, t: number): number {
  let acc = 0;
  for (let i = 0; i < text.length; i++) {
    acc += charTime(text[i]!);
    if (acc > t) return i;
  }
  return text.length;
}

/** Tempo até o texto aparecer inteiro (s). */
export function revealTime(text: string): number {
  let acc = 0;
  for (const ch of text) acc += charTime(ch);
  return acc;
}

/**
 * Quanto tempo a fala fica na tela depois de aparecer inteira (s), para dar
 * tempo de ler com calma. Narração fica um pouco mais.
 */
export function holdTime(text: string, narration = false): number {
  const read = Math.min(8, Math.max(1.6, 0.9 + text.length * 0.045));
  return narration ? read + 0.8 : read;
}

// ------------------------------------------------------------ câmera da conversa

export interface V3 {
  x: number;
  y: number;
  z: number;
}

/** Posição da câmera, para onde olha e o campo de visão vertical (rad). */
export interface Shot {
  pos: V3;
  target: V3;
  fov: number;
}

/** Altura dos olhos e do rosto acima dos pés (m). */
export const EYE = 1.62;
const FACE = 1.52;

const flat = (a: V3, b: V3): { ux: number; uz: number; d: number } => {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const d = Math.hypot(dx, dz) || 1e-6;
  return { ux: dx / d, uz: dz / d, d };
};

/**
 * Lado da linha entre o jogador (`p`) e quem conversa com ele (`n`) onde
 * está o ponto `cam`: +1 à direita de quem olha de p para n, −1 à esquerda.
 * A câmera fica sempre do mesmo lado durante a conversa (regra dos 180°):
 * quem está à esquerda na tela continua à esquerda.
 */
export function sideOf(p: V3, n: V3, cam: V3): 1 | -1 {
  const { ux, uz } = flat(p, n);
  // direita de quem olha para (ux, uz): (uz, −ux)
  const s = (cam.x - p.x) * uz - (cam.z - p.z) * ux;
  return s >= 0 ? 1 : -1;
}

/** Campo de visão que enquadra `h` metros de altura a `d` metros. */
function fovFor(h: number, d: number): number {
  return Math.min(0.95, Math.max(0.32, 2 * Math.atan(h / 2 / Math.max(0.5, d))));
}

/**
 * Por cima do ombro de quem ouve, olhando para quem fala. `side` é o lado da
 * linha jogador → contato (fixo na conversa); `p` e `n` são os pés dos dois.
 */
export function overShoulder(speaker: V3, listener: V3, p: V3, n: V3, side: 1 | -1): Shot {
  const { ux, uz } = flat(listener, speaker);
  const line = flat(p, n);
  const rx = line.uz * side;
  const rz = -line.ux * side;
  const pos = { x: listener.x - ux * 0.95 + rx * 0.62, y: listener.y + EYE + 0.06, z: listener.z - uz * 0.95 + rz * 0.62 };
  const target = { x: speaker.x - rx * 0.12, y: speaker.y + FACE - 0.08, z: speaker.z - rz * 0.12 };
  const d = Math.hypot(target.x - pos.x, target.y - pos.y, target.z - pos.z);
  return { pos, target, fov: fovFor(1.5, d) };
}

/** Os dois de lado, na altura dos olhos (abre e fecha a conversa). */
export function twoShot(p: V3, n: V3, side: 1 | -1): Shot {
  const { ux, uz, d } = flat(p, n);
  const rx = uz * side;
  const rz = -ux * side;
  const mx = (p.x + n.x) / 2;
  const mz = (p.z + n.z) / 2;
  const my = (p.y + n.y) / 2;
  const back = d * 0.75 + 2.4;
  const pos = { x: mx + rx * back, y: my + EYE - 0.1, z: mz + rz * back };
  const target = { x: mx, y: my + 1.2, z: mz };
  return { pos, target, fov: fovFor(Math.max(2.1, d * 0.62 + 1.3), back) };
}

/**
 * Plano aberto e alto (narração antes da missão): a câmera gira devagar em
 * volta do lugar enquanto o texto aparece. `t` em segundos.
 */
export function wideShot(p: V3, n: V3, side: 1 | -1, t: number): Shot {
  const { ux, uz } = flat(p, n);
  const mx = (p.x + n.x) / 2;
  const mz = (p.z + n.z) / 2;
  const my = (p.y + n.y) / 2;
  // começa a 35° da linha, do lado escolhido, e gira 1,6°/s
  const a0 = Math.atan2(-ux * side, uz * side) - 0.6 * side;
  const a = a0 + t * 0.028 * side;
  const r = 8.5;
  const pos = { x: mx + Math.cos(a) * r, y: my + 4.2, z: mz + Math.sin(a) * r };
  const target = { x: mx, y: my + 1.1, z: mz };
  return { pos, target, fov: 0.78 };
}

/** Mistura de dois enquadramentos (0 = a, 1 = b), com campo de visão junto. */
export function mixShot(a: Shot, b: Shot, k: number): Shot {
  const l = (x: number, y: number) => x + (y - x) * k;
  const lv = (u: V3, v: V3) => ({ x: l(u.x, v.x), y: l(u.y, v.y), z: l(u.z, v.z) });
  return { pos: lv(a.pos, b.pos), target: lv(a.target, b.target), fov: l(a.fov, b.fov) };
}

/** Todas as falas de um diálogo (com as das opções e de todos os ramos), para conferir nos testes. */
export function beatTexts(beats: readonly Beat[]): { who: string; text: string }[] {
  const out: { who: string; text: string }[] = [];
  const walk = (list: readonly Beat[]) => {
    for (const b of list) {
      if ("who" in b) out.push({ who: b.who, text: b.text });
      else if ("narr" in b) out.push({ who: "", text: b.narr });
      else if ("choose" in b)
        for (const o of b.choose) {
          out.push({ who: PLAYER, text: o.line ?? o.text });
          walk(o.then ?? []);
        }
      else if ("if" in b) {
        walk(b.then);
        walk(b.else ?? []);
      }
    }
  };
  walk(beats);
  return out;
}
