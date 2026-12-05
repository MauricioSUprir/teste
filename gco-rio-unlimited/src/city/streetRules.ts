/**
 * Crimes na rua (v0.25.0, "mapa mais vivo"): regras puras (sem motor
 * gráfico) do que o jogador encontra andando pela cidade. Um trombadinha
 * rouba alguém na calçada e foge correndo, às vezes com um policial atrás, e
 * dois pedestres se estranham e saem no soco.
 *
 * O jogador escolhe: derrubar o ladrão e ficar com o que ele levou, ou deixar
 * para lá. Bater no ladrão não é crime; entrar na briga dos outros, é.
 */

export type StreetKind = "assalto" | "briga";

export const STREET = {
  /** Primeiro acontecimento depois que a cidade liga (s, sorteado entre os dois). */
  firstDelay: [30, 60] as const,
  /** Intervalo entre dois acontecimentos (s): à noite a rua é mais perigosa. */
  gapDay: [70, 130] as const,
  gapNight: [40, 80] as const,
  /** Distância do jogador até a vítima (m): perto o bastante para ver, longe o bastante para não ser em cima dele. */
  near: 16,
  far: 55,
  /** Distância entre a vítima e o ladrão (ou o outro brigão) quando começa (m). */
  pairMin: 5,
  pairMax: 20,
  /**
   * Sem ninguém perto da vítima, o outro (ladrão ou brigão) chega de outra
   * calçada, a esta distância dela (m). Pouca gente na rua (perfil Baixo)
   * quase nunca põe dois pedestres perto um do outro.
   */
  arriveMin: 10,
  arriveMax: 22,
  /** Na briga, o outro vem andando (não correndo): chega de mais perto (m). */
  arriveFightMin: 6,
  arriveFightMax: 12,
  /** O que o ladrão leva (R$, sorteado entre os dois). */
  loot: [40, 180] as const,
  /** Chance de um policial aparecer correndo atrás do ladrão, de dia e à noite. */
  copChanceDay: 0.6,
  copChanceNight: 0.35,
  /** De onde o policial aparece (m da vítima): vem andando de patrulha até uns 12 m dela. */
  copMin: 18,
  copMax: 32,
  /** O policial encostou no ladrão: preso (m). */
  catchDist: 1.3,
  /** O ladrão encostou na vítima: rouba (m). */
  grabDist: 1.1,
  /** Tempo puxando a bolsa (s). */
  grabTime: 0.7,
  /** O ladrão desiste se não chegar na vítima neste tempo (s). */
  approachMax: 20,
  /** O ladrão escapou: longe do jogador (m) ou fugindo há muito tempo (s). */
  escapeDist: 110,
  fleeMax: 70,
  /** Com o policial atrás: escapa só bem mais longe do jogador (m) ou deixando o policial para trás (m). */
  escapeDistChased: 170,
  copLose: 35,
  /** Encarada antes do primeiro soco (s). */
  stareTime: 2.5,
  /** Briga que não termina sozinha acaba aqui (s). */
  fightMax: 45,
  /** Com o jogador longe assim, a briga acaba (m). */
  fightLeave: 120,
  /** Abaixo desta vida, quem briga desiste e foge (a do Person é 30). */
  fightGiveUp: 30,
  /** Velocidade do jogador acima da qual nada começa (dirigindo rápido, ninguém veria). */
  maxPlayerSpeed: 8,
} as const;

/** Noite: das 19 h às 6 h. */
export const isNight = (hour: number): boolean => hour >= 19 || hour < 6;

const between = (rnd: () => number, [a, b]: readonly [number, number]): number => a + rnd() * (b - a);

/** Quanto tempo até o próximo acontecimento (s). */
export function nextGap(rnd: () => number, hour: number): number {
  return between(rnd, isNight(hour) ? STREET.gapNight : STREET.gapDay);
}

/** Primeiro acontecimento depois que a cidade liga (s). */
export function firstDelay(rnd: () => number): number {
  return between(rnd, STREET.firstDelay);
}

/** Assalto ou briga: à noite há mais assalto. */
export function pickKind(rnd: () => number, hour: number): StreetKind {
  return rnd() < (isNight(hour) ? 0.7 : 0.6) ? "assalto" : "briga";
}

/** O que o ladrão leva (R$, inteiro). */
export function lootAmount(rnd: () => number): number {
  return Math.round(between(rnd, STREET.loot));
}

/** Um policial vem atrás do ladrão? */
export function copComes(rnd: () => number, hour: number): boolean {
  return rnd() < (isNight(hour) ? STREET.copChanceNight : STREET.copChanceDay);
}

/** Situação do jogador: só começa algo com ele calmo, a pé (ou devagar) e na rua. */
export interface StreetSituation {
  wanted: number;
  /** Velocidade do jogador (m/s; no carro, a do carro). */
  speed: number;
  /** Dentro de loja, casa ou no hospital/delegacia. */
  inside: boolean;
  /** Caído, sendo levado, em conversa ou com cena da história rodando. */
  busy: boolean;
  /** Já tem um acontecimento em andamento. */
  active: boolean;
}

export function canStart(s: StreetSituation): boolean {
  return s.wanted === 0 && !s.inside && !s.busy && !s.active && s.speed <= STREET.maxPlayerSpeed;
}

/** Pedestre que pode virar vítima ou ladrão: andando pela calçada, fora das lojas. */
export interface StreetCandidate {
  id: string;
  x: number;
  z: number;
}

/**
 * Escolhe a vítima (a uma distância boa do jogador) e o outro (ladrão ou
 * brigão) perto dela. Devolve null se ninguém serve.
 */
export function pickPair(cands: readonly StreetCandidate[], player: { x: number; z: number }, rnd: () => number): { a: StreetCandidate; b: StreetCandidate } | null {
  const victims = cands.filter((c) => {
    const d = Math.hypot(c.x - player.x, c.z - player.z);
    return d >= STREET.near && d <= STREET.far;
  });
  // começa de um ponto sorteado e dá a volta: todos têm a mesma chance
  const start = Math.floor(rnd() * victims.length);
  for (let k = 0; k < victims.length; k++) {
    const a = victims[(start + k) % victims.length]!;
    const others = cands.filter((c) => {
      if (c.id === a.id) return false;
      const d = Math.hypot(c.x - a.x, c.z - a.z);
      // o outro também não pode estar em cima do jogador
      return d >= STREET.pairMin && d <= STREET.pairMax && Math.hypot(c.x - player.x, c.z - player.z) >= STREET.near * 0.6;
    });
    if (others.length) return { a, b: others[Math.floor(rnd() * others.length)]! };
  }
  return null;
}

/**
 * Só a vítima (a uma distância boa do jogador), quando ninguém está perto
 * dela: o outro chega de outra calçada. Devolve null se ninguém serve.
 */
export function pickVictim(cands: readonly StreetCandidate[], player: { x: number; z: number }, rnd: () => number): StreetCandidate | null {
  const victims = cands.filter((c) => {
    const d = Math.hypot(c.x - player.x, c.z - player.z);
    return d >= STREET.near && d <= STREET.far;
  });
  return victims.length ? victims[Math.floor(rnd() * victims.length)]! : null;
}

// ---- assalto ----

export type RobberyPhase = "chegando" | "roubando" | "fugindo" | "preso" | "largou" | "escapou" | "morto" | "desistiu";

export interface Robbery {
  phase: RobberyPhase;
  /** Tempo na fase atual (s). */
  t: number;
  loot: number;
  /** Já levou a bolsa (o dinheiro está com ele). */
  robbed: boolean;
}

export interface RobberyInput {
  dt: number;
  thiefToVictim: number;
  thiefToPlayer: number;
  /** Distância do policial até o ladrão, ou null sem policial (ou policial fora de ação). */
  copToThief: number | null;
  /** O jogador acertou o ladrão neste quadro (soco, chute, tiro ou carro). */
  thiefHit: boolean;
  thiefAlive: boolean;
  victimAlive: boolean;
}

/** O que mudou neste quadro (o jogo mostra o aviso e mexe nas pessoas). */
export type RobberyEvent = "roubou" | "pego" | "largou" | "escapou" | "morto" | "desistiu";

export function newRobbery(loot: number): Robbery {
  return { phase: "chegando", t: 0, loot, robbed: false };
}

/** Acabou (não muda mais). */
export function robberyOver(r: Robbery): boolean {
  return r.phase !== "chegando" && r.phase !== "roubando" && r.phase !== "fugindo";
}

/**
 * Um passo do assalto. Chegando: o ladrão corre até a vítima; encostou,
 * puxa a bolsa e foge. Fugindo: apanhou do jogador, larga a bolsa; o policial
 * encostou, preso; longe do jogador ou muito tempo correndo, escapou. Morto
 * em qualquer fase: o que ele levou fica no chão.
 */
export function robberyStep(r: Robbery, i: RobberyInput): RobberyEvent | null {
  if (robberyOver(r)) return null;
  r.t += i.dt;
  const to = (phase: RobberyPhase, ev: RobberyEvent | null): RobberyEvent | null => {
    r.phase = phase;
    r.t = 0;
    return ev;
  };
  if (!i.thiefAlive) return to("morto", "morto");
  switch (r.phase) {
    case "chegando":
      // apanhou antes de roubar, a vítima morreu ou não chegou: desiste e vai embora
      if (i.thiefHit || !i.victimAlive || r.t > STREET.approachMax) return to("desistiu", "desistiu");
      if (i.thiefToVictim < STREET.grabDist) return to("roubando", null);
      return null;
    case "roubando":
      if (i.thiefHit) return to("desistiu", "desistiu");
      if (r.t >= STREET.grabTime) {
        r.robbed = true;
        return to("fugindo", "roubou");
      }
      return null;
    case "fugindo":
      if (i.thiefHit) return to("largou", "largou");
      if (i.copToThief !== null && i.copToThief < STREET.catchDist) return to("preso", "pego");
      if (r.t > STREET.fleeMax) return to("escapou", "escapou");
      if (i.copToThief === null ? i.thiefToPlayer > STREET.escapeDist : i.thiefToPlayer > STREET.escapeDistChased || i.copToThief > STREET.copLose)
        return to("escapou", "escapou");
      return null;
    default:
      return null;
  }
}

/** O dinheiro roubado cai no chão (ladrão largou ou morreu com ele). */
export function dropsLoot(r: Robbery, ev: RobberyEvent): boolean {
  return r.robbed && (ev === "largou" || ev === "morto");
}

/**
 * Bater neste participante é crime? No ladrão que acabou de roubar, não
 * ("pega ladrão"); antes de roubar, na vítima e em quem briga, é.
 */
export function hitIsCrime(role: "ladrao" | "vitima" | "brigao", r: Robbery | null): boolean {
  if (role !== "ladrao" || !r) return true;
  return !(r.robbed && (r.phase === "fugindo" || r.phase === "largou"));
}

// ---- briga ----

export type FightPhase = "encarando" | "brigando" | "acabou";

export interface StreetFight {
  phase: FightPhase;
  t: number;
  /** Quem ganhou: "a", "b" ou null (ninguém: separaram, o jogador entrou ou foi embora). */
  winner: "a" | "b" | null;
}

export interface FightInput {
  dt: number;
  aHealth: number;
  bHealth: number;
  aAlive: boolean;
  bAlive: boolean;
  /** Algum dos dois saiu da briga (fugiu do barulho de tiro, foi brigar com o jogador). */
  aOut: boolean;
  bOut: boolean;
  playerDist: number;
}

export type FightEvent = "comecou" | "acabou";

export function newFight(): StreetFight {
  return { phase: "encarando", t: 0, winner: null };
}

/** Um passo da briga: encara, troca soco, e acaba quando um desiste (vida baixa), cai, sai ou o tempo passa. */
export function fightStep(f: StreetFight, i: FightInput): FightEvent | null {
  if (f.phase === "acabou") return null;
  f.t += i.dt;
  const end = (winner: "a" | "b" | null): FightEvent => {
    f.phase = "acabou";
    f.t = 0;
    f.winner = winner;
    return "acabou";
  };
  const aDown = !i.aAlive || i.aHealth < STREET.fightGiveUp;
  const bDown = !i.bAlive || i.bHealth < STREET.fightGiveUp;
  if (aDown || bDown) return end(aDown && bDown ? null : aDown ? "b" : "a");
  if (i.aOut || i.bOut || i.playerDist > STREET.fightLeave) return end(null);
  if (f.phase === "encarando") {
    if (f.t >= STREET.stareTime) {
      f.phase = "brigando";
      f.t = 0;
      return "comecou";
    }
    return null;
  }
  if (f.t > STREET.fightMax) return end(null);
  return null;
}

// ---- avisos ----

/** Aviso quando começa perto do jogador. */
export function announce(kind: StreetKind): string {
  return kind === "assalto" ? "Pega ladrão! Um trombadinha roubou alguém na calçada" : "Briga na calçada";
}

/** Aviso do fim do assalto (null: nada a dizer). */
export function robberyText(ev: RobberyEvent, loot: number): string | null {
  switch (ev) {
    case "pego":
      return "A polícia pegou o ladrão";
    case "largou":
      return `O ladrão largou a bolsa: R$ ${loot} no chão`;
    case "morto":
      return `O ladrão caiu: R$ ${loot} no chão`;
    case "escapou":
      return "O ladrão fugiu";
    default:
      return null;
  }
}
