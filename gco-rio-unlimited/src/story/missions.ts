/**
 * Missões: tipos dos dados e a lógica pura (sem motor gráfico, testável em
 * Node). O jogo (Story.ts) põe as coisas no mundo e informa o que aconteceu a
 * cada quadro; aqui só se decide quando um passo termina, quando a missão
 * falha e o que mostrar como objetivo.
 */
import type { Look } from "../characters/looks";
import type { PlaceKind } from "../world/places/places";
import type { Beat, Cond } from "./dialogue";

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
  | { kind: "carro"; id: string }
  /**
   * Lugar com nome dos bairros novos (a borracharia, o posto…): `dx` ao longo
   * da fachada, `dz` para fora dela (negativo = para dentro do galpão), em
   * metros a partir do meio da frente.
   */
  | { kind: "lote"; name: string; dx: number; dz: number };

/** Lugar de uma loja (para o passo de assalto). */
export type PlaceRef = Extract<TargetRef, { kind: "lugar" }>;

/** Pessoa da história (fica num lugar fixo, com aparência fixa). */
export interface ContactDef {
  id: string;
  name: string;
  look: Look;
  at: TargetRef;
  /** Para onde olha (rad; 0 = +z, para o lado da cidade). "rua": de costas para a porta do lugar. */
  yaw: number | "rua";
  /**
   * Conversa quando não tem missão para dar: em geral uma escolha de
   * assuntos (`loop`), que muda conforme a história anda (condições).
   */
  talk: readonly Beat[];
  /**
   * Foi embora de vez (v0.35.0): com a condição valendo (marcas das escolhas
   * e "feito:<missão>"), não aparece mais no lugar de sempre.
   */
  gone?: Cond;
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
  /**
   * Fugir: sai correndo ao aparecer (o olheiro). Hostil: parte para a briga
   * quando o passo "expulsar" começa. Parado: anda até o lugar e espera ali
   * (quem conversa com o jogador numa missão). Armado (v0.27.0): de pistola,
   * de guarda no lugar (`to`); abre fogo quando o passo "expulsar" começa ou
   * quando o jogador ataca um deles, e não foge: expulsar é derrubar todos.
   */
  behavior: "fugir" | "hostil" | "parado" | "armado";
  /**
   * Contato que é esta mesma pessoa: enquanto a turma está em cena, ele some
   * do lugar de sempre (não aparecem dois iguais).
   */
  replaces?: string;
  /**
   * Quem desce do carro de `at` (v0.35.0): só aparece quando o carro termina
   * de frear, e `from`/`to` contam no sentido do carro (x para a direita, z
   * para a frente), do lado da porta. Sem isto os pontos são nos eixos do mundo.
   */
  fromCar?: boolean;
}

export interface VehicleDef {
  /** Nome com artigo ("o Trilha da Dona Zélia"). */
  name: string;
  /** Modelo (id de CAR_SPECS) e cor (RGB 0–1). */
  spec: string;
  color: [number, number, number];
  /** Estaciona na vaga livre mais perto deste ponto. */
  near: TargetRef;
  /**
   * Fica exatamente em `near` (sem procurar vaga), virado para `yaw` (rad;
   * num lote, a partir da direção da fachada). Para lugares sem vaga de rua.
   */
  exact?: { yaw: number };
  /**
   * Barco (v0.27.0): `spec` é o id do barco (arraia, siri, garoupa), e ele
   * fica exatamente em `near` (um ponto na água), virado para `exact.yaw`.
   */
  boat?: boolean;
  /**
   * Barco da IA que foge pelos pontos (não dá para pilotar enquanto foge); no
   * último ponto, escapou. Um passo com `halt` para o barco, e aí dá para
   * passar para ele.
   */
  flee?: { points: Array<[number, number]>; throttle: number };
  /**
   * Carro com motorista da história (v0.34.0): fica parado na vaga até um
   * passo mandar sair (`go`); aí vai pelas ruas, como o trânsito, até `to`, e
   * para lá ("chegou"). `speed` multiplica a velocidade do trânsito;
   * `driver`: quem dirige, com artigo ("a Contadora"), para os avisos.
   */
  drive?: { to: TargetRef; speed?: number; driver?: string };
  /** Viatura (v0.35.0): o carro com as cores e o giroflex da polícia. */
  police?: boolean;
  /**
   * Avião (v0.35.0): `spec` é o id do avião (garca, bemtevi...). A missão usa
   * o avião desse modelo parado mais perto de `near` (não cria outro).
   */
  plane?: boolean;
}

interface StepBase {
  /** Falas que começam junto com o passo (não seguram o passo). */
  say?: Line[];
  /** Turmas e carros que aparecem quando o passo começa. */
  spawn?: string[];
  /**
   * Passo que só acontece se a condição valer (marcas das escolhas, como nas
   * conversas): é assim que uma escolha muda o resto da missão.
   */
  when?: Cond;
  /** A polícia é chamada quando o passo começa: alerta sobe para pelo menos isto. */
  alert?: number;
  /** Turmas que vão embora andando quando o passo começa. */
  leave?: string[];
  /** Barcos que fogem e carros com motorista que param quando o passo começa (foram alcançados). */
  halt?: string[];
  /** Carros com motorista (`drive`) que saem para o destino quando o passo começa (v0.34.0). */
  go?: string[];
  /**
   * Turmas armadas que abrem fogo quando o passo começa (v0.35.0), sem ser
   * preciso expulsar: a blitz que atira em quem fura o bloqueio.
   */
  fire?: string[];
}

export type StepDef = StepBase &
  (
    /** Conversa; `with`: com quem (nome de um contato ou de um membro de turma em cena; padrão: o contato mais perto). */
    | { kind: "conversa"; beats: readonly Beat[]; with?: string }
    /**
     * `hours` (v0.34.0): só vale chegando nesse horário do relógio do jogo
     * ([das, até], pode passar da meia-noite: [23, 4]); fora dele, o objetivo
     * diz para esperar.
     */
    | { kind: "ir"; objective: string; target: TargetRef; radius: number; onFoot?: boolean; hours?: [number, number] }
    | { kind: "interagir"; objective: string; target: TargetRef; prompt: string }
    | { kind: "entrar"; objective: string; vehicle: string }
    | {
        kind: "levar";
        objective: string;
        vehicle: string;
        target: TargetRef;
        radius: number;
        limit?: number;
        /** Só vale chegar sem a polícia atrás (alerta zerado). */
        clean?: boolean;
      }
    | { kind: "expulsar"; objective: string; group: string }
    | { kind: "despistar"; objective: string }
    /** Assaltar a loja (o assalto de sempre: mirar no atendente até ele entregar o caixa). */
    | { kind: "assaltar"; objective: string; target: PlaceRef }
    /** Descer do carro. */
    | { kind: "sair"; objective: string }
    /**
     * Alcançar um veículo que foge (v0.27.0): ficar a até `radius` m dele por
     * `hold` s seguidos. Se ele chega ao fim do caminho, a missão falha.
     */
    | { kind: "alcancar"; objective: string; vehicle: string; radius: number; hold: number }
    /**
     * Seguir um carro com motorista sem ser visto (v0.34.0): o passo termina
     * quando ele chega aonde ia. Mais longe que `far` m, perdeu de vista;
     * mais perto que `near` m por `notice` s seguidos, quem dirige percebe.
     * As duas coisas fazem a missão falhar.
     */
    | { kind: "seguir"; objective: string; vehicle: string; near: number; far: number; notice: number }
    /**
     * Ficar perto de um lugar por `hold` s (v0.34.0): de vigia enquanto alguém
     * trabalha. Sair de perto pausa a conta (não zera).
     */
    | { kind: "ficar"; objective: string; target: TargetRef; radius: number; hold: number }
    /**
     * Voar (v0.35.0): pilotando o avião da missão, passar a até `radius` m do
     * alvo, a pelo menos `alt` m do chão ou do mar. Se o avião cai ou some, falha.
     */
    | { kind: "voar"; objective: string; vehicle: string; target: TargetRef; radius: number; alt: number }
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
  /** Carros da missão que saem do jogo no fim (desmontados no desmanche). */
  scrap?: string[];
  /**
   * Contatos fora do lugar de sempre durante a missão (v0.35.0): o Dedé
   * preso, por exemplo. Voltam quando a missão acaba.
   */
  away?: string[];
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
  /** Nome da loja assaltada durante este passo (ou null). */
  robbed: string | null;
  /** Quantos de uma turma ainda não foram expulsos. */
  left(group: string): number;
  /** Carros com motorista da missão que já chegaram aonde iam (v0.34.0). */
  arrived: readonly string[];
  /** Carros com motorista que pararam antes de chegar (batida, motorista tirado do carro). */
  stopped: readonly string[];
  /** Hora do relógio do jogo (0 a 24). */
  hour: number;
  /** Pilotando um avião: altura acima do chão ou do mar (m); senão 0 (v0.35.0). */
  altitude?: number;
}

/** A hora `h` está no intervalo [das, até] (que pode passar da meia-noite). */
export function inHours(h: number, [from, to]: readonly [number, number]): boolean {
  return from <= to ? h >= from && h < to : h >= from || h < to;
}

const hh = (h: number): string => `${Math.round(h) % 24}h`;

export type RunEvent = { type: "step"; index: number } | { type: "done" } | { type: "fail"; reason: string };

export const dist = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.z - b.z);

/** Primeira letra maiúscula ("o carro" → "O carro"). */
const cap = (t: string): string => `${t.charAt(0).toUpperCase()}${t.slice(1)}`;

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
  /** Passos "alcançar" e "ficar": há quanto tempo o jogador está perto (s). */
  holdTime = 0;
  /** Passo "seguir": há quanto tempo o jogador está perto demais (s). */
  closeTime = 0;
  finished = false;

  constructor(
    readonly def: MissionDef,
    private readonly where: (t: TargetRef) => Point | null,
    private readonly names: (contact: string) => string = (c) => c,
    /** Condição de um passo (`when`): o jogo responde com as marcas da história. */
    private readonly test: (c: Cond) => boolean = () => true,
  ) {
    this.index = this.nextIndex(0);
    this.enterStep();
  }

  /** Primeiro passo a partir de `i` cuja condição vale (o tamanho da lista se não há). */
  private nextIndex(i: number): number {
    const steps = this.def.steps;
    while (i < steps.length && steps[i]!.when !== undefined && !this.test(steps[i]!.when!)) i++;
    return i;
  }

  get step(): StepDef {
    return this.def.steps[this.index]!;
  }

  private enterStep(): void {
    this.stepTime = 0;
    this.holdTime = 0;
    this.closeTime = 0;
    const s = this.def.steps[this.index];
    this.timeLeft = s?.kind === "levar" && s.limit ? s.limit : null;
  }

  /** Objetivo na tela e o lugar do marcador. */
  objective(w: Pick<WorldView, "vehicle" | "wanted"> & Partial<Pick<WorldView, "player" | "hour">>): { text: string; target: TargetRef | null } {
    const s = this.step;
    switch (s.kind) {
      case "conversa":
        return { text: "", target: null };
      case "levar":
        if (w.vehicle !== s.vehicle) {
          const name = this.def.vehicles?.[s.vehicle]?.name ?? "o carro";
          return { text: `Volte para ${name}`, target: { kind: "carro", id: s.vehicle } };
        }
        // com a polícia atrás o marcador some: não é para levar a polícia até lá
        if (s.clean && w.wanted > 0) return { text: "Despiste a polícia antes da entrega", target: null };
        return { text: s.objective, target: s.target };
      case "assaltar":
        return { text: s.objective, target: s.target };
      case "sair":
        return { text: s.objective, target: null };
      case "entrar":
      case "alcancar":
        return { text: s.objective, target: { kind: "carro", id: s.vehicle } };
      case "voar":
        if (w.vehicle !== s.vehicle) {
          const name = this.def.vehicles?.[s.vehicle]?.name ?? "o avião";
          return { text: `Volte para ${name}`, target: { kind: "carro", id: s.vehicle } };
        }
        return { text: s.objective, target: s.target };
      case "seguir": {
        // a dica muda com a distância: chegar mais perto ou se afastar
        const t = this.where({ kind: "carro", id: s.vehicle });
        const d = t && w.player ? dist(w.player, t) : null;
        const hint = d === null ? "" : d > s.far * 0.75 ? " (chegue mais perto)" : d < s.near ? " (perto demais: afaste-se)" : "";
        return { text: `${s.objective}${hint}`, target: { kind: "carro", id: s.vehicle } };
      }
      case "ficar":
        return { text: `${s.objective}: ${Math.max(0, Math.ceil(s.hold - this.holdTime))} s`, target: s.target };
      case "ir":
        if (s.hours && w.hour !== undefined && !inHours(w.hour, s.hours)) {
          return { text: `${s.objective} (só das ${hh(s.hours[0])} às ${hh(s.hours[1])})`, target: s.target };
        }
        return { text: s.objective, target: s.target };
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
    // o carro de que o passo precisa sumiu (destruído ou fora da cidade)
    const s = this.step;
    if ((s.kind === "entrar" || s.kind === "levar" || s.kind === "voar") && this.stepTime > 0.5 && w.vehicle !== s.vehicle && !this.where({ kind: "carro", id: s.vehicle })) {
      return `Você perdeu ${this.def.vehicles?.[s.vehicle]?.name ?? "o carro da missão"}`;
    }
    // quem foge chegou aonde queria
    if (s.kind === "alcancar" && this.stepTime > 0.5 && (!this.where({ kind: "carro", id: s.vehicle }) || w.arrived.includes(s.vehicle))) {
      return `${cap(this.def.vehicles?.[s.vehicle]?.name ?? "o alvo")} fugiu`;
    }
    if (s.kind === "seguir" && this.stepTime > 0.5) {
      const name = this.def.vehicles?.[s.vehicle]?.name ?? "o carro";
      const t = this.where({ kind: "carro", id: s.vehicle });
      const who = cap(this.def.vehicles?.[s.vehicle]?.drive?.driver ?? name);
      if (!t) return `Você perdeu ${name}`;
      // bateu no carro ou tirou quem dirigia: a perseguição deixou de ser segredo
      if (w.stopped.includes(s.vehicle) || w.vehicle === s.vehicle) return `${who} percebeu você`;
      if (!w.arrived.includes(s.vehicle) && dist(w.player, t) > s.far) return `Você perdeu ${name} de vista`;
      if (this.closeTime >= s.notice) return `${who} viu você na cola`;
    }
    return null;
  }

  private stepDone(w: WorldView): boolean {
    const s = this.step;
    switch (s.kind) {
      case "conversa":
        return this.stepTime > 0.2 && !w.talking;
      case "ir": {
        const t = this.where(s.target);
        return !!t && dist(w.player, t) <= s.radius && (!s.onFoot || w.vehicle === null) && (!s.hours || inHours(w.hour, s.hours));
      }
      case "interagir":
        return w.interacted;
      case "entrar":
        return w.vehicle === s.vehicle;
      case "levar": {
        const t = this.where(s.target);
        return !!t && w.vehicle === s.vehicle && dist(w.player, t) <= s.radius && Math.abs(w.speed) < 4 && (!s.clean || w.wanted === 0);
      }
      case "assaltar":
        return w.robbed === s.target.name;
      case "sair":
        return w.vehicle === null;
      case "expulsar":
        return this.stepTime > 0.3 && w.left(s.group) === 0;
      case "despistar":
        return w.wanted === 0;
      case "alcancar":
        return this.holdTime >= s.hold;
      case "seguir":
        return w.arrived.includes(s.vehicle);
      case "ficar":
        return this.holdTime >= s.hold;
      case "voar": {
        const t = this.where(s.target);
        return !!t && w.vehicle === s.vehicle && dist(w.player, t) <= s.radius && (w.altitude ?? 0) >= s.alt;
      }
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
    const s = this.step;
    if (s.kind === "alcancar") {
      const t = this.where({ kind: "carro", id: s.vehicle });
      this.holdTime = t && dist(w.player, t) <= s.radius ? this.holdTime + dt : 0;
    }
    if (s.kind === "ficar") {
      const t = this.where(s.target);
      if (t && dist(w.player, t) <= s.radius) this.holdTime += dt;
    }
    if (s.kind === "seguir") {
      const t = this.where({ kind: "carro", id: s.vehicle });
      this.closeTime = t && !w.arrived.includes(s.vehicle) && dist(w.player, t) < s.near ? this.closeTime + dt : 0;
    }
    if (!this.stepDone(w)) return null;
    const next = this.nextIndex(this.index + 1);
    if (next >= this.def.steps.length) {
      this.finished = true;
      return { type: "done" };
    }
    this.index = next;
    this.enterStep();
    return { type: "step", index: this.index };
  }

  /** Desistir (tela de pausa). */
  abort(): RunEvent {
    this.finished = true;
    return { type: "fail", reason: "Você desistiu da missão" };
  }
}

/**
 * Versão da história gravada. Muda quando a história é reescrita: o que foi
 * gravado com outra versão não vale mais (o jogo recomeça pela abertura nova).
 * 2 = capítulo 1 "Dívida" (v0.14.0, roteiro baseado em crime).
 */
export const STORY_VERSION = 2;

/** Missões concluídas, marcas das escolhas e se a abertura já passou (gravados no aparelho). */
export class StoryProgress {
  readonly done = new Set<string>();
  /** Marcas das escolhas feitas nas conversas (ex.: "pagou-taxa"). */
  readonly flags = new Set<string>();
  /** A abertura da história já foi vista (ou pulada) neste jogo. */
  prologue = false;

  /**
   * Lê o que foi gravado. O que veio de outra versão da história (ou sem
   * versão: até a v0.13.0) é deixado de lado.
   */
  static load(raw: unknown, missions: readonly MissionDef[]): StoryProgress {
    const p = new StoryProgress();
    const ids = new Set(missions.map((m) => m.id));
    const o = raw && typeof raw === "object" ? (raw as { v?: unknown; done?: unknown; flags?: unknown; prologue?: unknown }) : {};
    if (o.v !== STORY_VERSION) return p;
    for (const id of Array.isArray(o.done) ? o.done : []) if (typeof id === "string" && ids.has(id)) p.done.add(id);
    for (const f of Array.isArray(o.flags) ? o.flags : []) if (typeof f === "string" && f.length < 60 && !f.startsWith("_")) p.flags.add(f);
    for (const id of p.done) p.flags.add(`feito:${id}`);
    p.prologue = o.prologue === true;
    return p;
  }

  /** Começa um jogo novo (zera missões, marcas e a abertura). */
  reset(): void {
    this.done.clear();
    this.flags.clear();
    this.prologue = false;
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
    this.flags.add(`feito:${id}`);
    return true;
  }

  /** Todas as missões de um capítulo concluídas. */
  chapterDone(missions: readonly MissionDef[], chapter: string): boolean {
    const of = missions.filter((m) => m.chapter === chapter);
    return of.length > 0 && of.every((m) => this.done.has(m.id));
  }

  toJSON(): { v: number; done: string[]; flags: string[]; prologue: boolean } {
    return { v: STORY_VERSION, done: [...this.done], flags: [...this.flags], prologue: this.prologue };
  }
}

/** Quanto tempo uma fala solta (fora de conversa) fica na tela (s): dá para ler com calma. */
export function lineDuration(text: string): number {
  return Math.min(9, Math.max(2.4, 1.1 + text.length * 0.058));
}

/** Tempo no formato do relógio da missão (2:05). */
export function formatTimer(s: number): string {
  const t = Math.max(0, Math.ceil(s));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
}
