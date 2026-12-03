/**
 * Missões: tipos dos dados e a lógica pura (sem motor gráfico, testável em
 * Node). O jogo (Story.ts) põe as coisas no mundo e informa o que aconteceu a
 * cada quadro; aqui só se decide quando um passo termina, quando a missão
 * falha e o que mostrar como objetivo.
 */
import type { Look } from "../characters/looks";
import type { PlaceKind } from "../world/places/places";

export interface Point {
  x: number;
  z: number;
}

/** Fala de uma legenda. */
export interface Line {
  who: string;
  text: string;
}

/**
 * Lugar do mundo. As lojas e os quiosques são gerados pelo mapa: os dados
 * apontam para eles pelo nome, e o jogo acha a posição.
 */
export type TargetRef =
  | { kind: "ponto"; x: number; z: number }
  | { kind: "quiosque"; name: string; dx: number; dz: number }
  | { kind: "contato"; id: string }
  | { kind: "lugar"; place: PlaceKind; name: string; row?: number; spot: "porta" | "balcao" | "rua" }
  | { kind: "carro"; id: string };

/** Pessoa da história (fica num lugar fixo, com aparência fixa). */
export interface ContactDef {
  id: string;
  name: string;
  look: Look;
  at: TargetRef;
  /** Para onde olha (rad; 0 = +z, para o lado da cidade). "rua": de costas para a porta do lugar. */
  yaw: number | "rua";
  /** O que diz quando não tem missão para dar (uma das falas, em rodízio). */
  idle: Line[];
}

/** Membro de uma turma que aparece numa missão. */
export interface MemberDef {
  name: string;
  look: Look;
  /** Onde aparece e até onde anda antes de parar (relativo ao alvo da turma). */
  from: Point;
  to: Point;
}

export interface GroupDef {
  /** Referência dos pontos `from`/`to` dos membros. */
  at: TargetRef;
  members: MemberDef[];
  /** Fugir: sai correndo ao aparecer (o olheiro). Hostil: parte para a briga quando o passo "expulsar" começa. */
  behavior: "fugir" | "hostil";
}

export interface VehicleDef {
  /** Nome com artigo ("o Trilha da Dona Zélia"). */
  name: string;
  /** Modelo (id de CAR_SPECS) e cor (RGB 0–1). */
  spec: string;
  color: [number, number, number];
  /** Estaciona na vaga livre mais perto deste ponto. */
  near: TargetRef;
}

interface StepBase {
  /** Falas que começam junto com o passo (não seguram o passo). */
  say?: Line[];
  /** Turmas e carros que aparecem quando o passo começa. */
  spawn?: string[];
}

export type StepDef = StepBase &
  (
    | { kind: "conversa"; lines: Line[] }
    | { kind: "ir"; objective: string; target: TargetRef; radius: number; onFoot?: boolean }
    | { kind: "interagir"; objective: string; target: TargetRef; prompt: string }
    | { kind: "entrar"; objective: string; vehicle: string }
    | { kind: "levar"; objective: string; vehicle: string; target: TargetRef; radius: number; limit?: number }
    | { kind: "expulsar"; objective: string; group: string }
    | { kind: "despistar"; objective: string }
  );

export interface MissionDef {
  id: string;
  title: string;
  chapter: string;
  /** Quem dá a missão (contato). */
  giver: string;
  reward: number;
  requires: string[];
  steps: StepDef[];
  /** Contatos que não podem morrer durante a missão. */
  protect: string[];
  groups?: Record<string, GroupDef>;
  vehicles?: Record<string, VehicleDef>;
}

/** O que o jogo informa a cada quadro. */
export interface WorldView {
  player: Point;
  /** Carro em que o jogador está: o id do carro da missão, "outro" para qualquer outro, ou null (a pé). */
  vehicle: string | null;
  /** Velocidade do carro dirigido (m/s). */
  speed: number;
  wanted: number;
  down: "hospital" | "preso" | null;
  /** Ainda há falas de uma conversa na tela. */
  talking: boolean;
  /** O jogador já fez a interação deste passo. */
  interacted: boolean;
  /** Contatos mortos. */
  dead: readonly string[];
  /** Quantos de uma turma ainda não foram expulsos. */
  left(group: string): number;
}

export type RunEvent = { type: "step"; index: number } | { type: "done" } | { type: "fail"; reason: string };

export const dist = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.z - b.z);

/**
 * Uma missão em andamento. `where` acha a posição de um lugar (o jogo
 * responde; null se ainda não existe, ex.: um carro que não apareceu).
 */
export class MissionRun {
  index = 0;
  /** Segundos no passo atual. */
  stepTime = 0;
  /** Tempo que falta (passo com limite), ou null. */
  timeLeft: number | null = null;
  finished = false;

  constructor(
    readonly def: MissionDef,
    private readonly where: (t: TargetRef) => Point | null,
    private readonly names: (contact: string) => string = (c) => c,
  ) {
    this.enterStep();
  }

  get step(): StepDef {
    return this.def.steps[this.index]!;
  }

  private enterStep(): void {
    this.stepTime = 0;
    const s = this.step;
    this.timeLeft = s.kind === "levar" && s.limit ? s.limit : null;
  }

  /** Objetivo na tela e o lugar do marcador. */
  objective(w: Pick<WorldView, "vehicle">): { text: string; target: TargetRef | null } {
    const s = this.step;
    switch (s.kind) {
      case "conversa":
        return { text: "", target: null };
      case "levar":
        if (w.vehicle !== s.vehicle) {
          const name = this.def.vehicles?.[s.vehicle]?.name ?? "o carro";
          return { text: `Volte para ${name}`, target: { kind: "carro", id: s.vehicle } };
        }
        return { text: s.objective, target: s.target };
      case "entrar":
        return { text: s.objective, target: { kind: "carro", id: s.vehicle } };
      case "ir":
      case "interagir":
        return { text: s.objective, target: s.target };
      case "expulsar":
        return { text: s.objective, target: null };
      case "despistar":
        return { text: s.objective, target: null };
    }
  }

  /** Total de uma turma (para "expulsos: 1/3"). */
  groupSize(group: string): number {
    return this.def.groups?.[group]?.members.length ?? 0;
  }

  private failReason(w: WorldView): string | null {
    if (w.down === "hospital") return "Você foi parar no hospital";
    if (w.down === "preso") return "Você foi preso";
    for (const c of this.def.protect) if (w.dead.includes(c)) return `${this.names(c)} morreu`;
    if (this.timeLeft !== null && this.timeLeft <= 0) return "O tempo acabou";
    return null;
  }

  private stepDone(w: WorldView): boolean {
    const s = this.step;
    switch (s.kind) {
      case "conversa":
        return this.stepTime > 0.2 && !w.talking;
      case "ir": {
        const t = this.where(s.target);
        return !!t && dist(w.player, t) <= s.radius && (!s.onFoot || w.vehicle === null);
      }
      case "interagir":
        return w.interacted;
      case "entrar":
        return w.vehicle === s.vehicle;
      case "levar": {
        const t = this.where(s.target);
        return !!t && w.vehicle === s.vehicle && dist(w.player, t) <= s.radius && Math.abs(w.speed) < 4;
      }
      case "expulsar":
        return this.stepTime > 0.3 && w.left(s.group) === 0;
      case "despistar":
        return w.wanted === 0;
    }
  }

  /** Um quadro: devolve o que mudou (passo novo, missão concluída ou falhou). */
  update(dt: number, w: WorldView): RunEvent | null {
    if (this.finished) return null;
    this.stepTime += dt;
    if (this.timeLeft !== null) this.timeLeft = Math.max(0, this.timeLeft - dt);
    const reason = this.failReason(w);
    if (reason) {
      this.finished = true;
      return { type: "fail", reason };
    }
    if (!this.stepDone(w)) return null;
    if (this.index + 1 >= this.def.steps.length) {
      this.finished = true;
      return { type: "done" };
    }
    this.index++;
    this.enterStep();
    return { type: "step", index: this.index };
  }

  /** Desistir (tela de pausa). */
  abort(): RunEvent {
    this.finished = true;
    return { type: "fail", reason: "Você desistiu da missão" };
  }
}

/** Missões concluídas (gravadas no aparelho). */
export class StoryProgress {
  readonly done = new Set<string>();

  static load(raw: unknown, missions: readonly MissionDef[]): StoryProgress {
    const p = new StoryProgress();
    const ids = new Set(missions.map((m) => m.id));
    const list = raw && typeof raw === "object" && Array.isArray((raw as { done?: unknown }).done) ? (raw as { done: unknown[] }).done : [];
    for (const id of list) if (typeof id === "string" && ids.has(id)) p.done.add(id);
    return p;
  }

  /** Próxima missão disponível de cada contato (a primeira que falta, na ordem dos dados). */
  available(missions: readonly MissionDef[]): MissionDef[] {
    const out: MissionDef[] = [];
    const givers = new Set<string>();
    for (const m of missions) {
      if (this.done.has(m.id) || givers.has(m.giver)) continue;
      if (!m.requires.every((r) => this.done.has(r))) continue;
      givers.add(m.giver);
      out.push(m);
    }
    return out;
  }

  /** Marca como concluída; devolve false se já estava (a recompensa só vem uma vez). */
  complete(id: string): boolean {
    if (this.done.has(id)) return false;
    this.done.add(id);
    return true;
  }

  /** Todas as missões de um capítulo concluídas. */
  chapterDone(missions: readonly MissionDef[], chapter: string): boolean {
    const of = missions.filter((m) => m.chapter === chapter);
    return of.length > 0 && of.every((m) => this.done.has(m.id));
  }

  toJSON(): { done: string[] } {
    return { done: [...this.done] };
  }
}

/** Quanto tempo uma fala fica na tela (s): dá para ler com calma. */
export function lineDuration(text: string): number {
  return Math.min(9, Math.max(2.4, 1.1 + text.length * 0.058));
}

/** Tempo no formato do relógio da missão (2:05). */
export function formatTimer(s: number): string {
  const t = Math.max(0, Math.ceil(s));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
}
