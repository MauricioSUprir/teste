/**
 * Crimes na rua (v0.25.0, "mapa mais vivo"): regras puras (sem motor
 * gráfico) do que o jogador encontra andando pela cidade. Um trombadinha
 * rouba alguém na calçada e foge correndo, às vezes com um policial atrás, e
 * dois pedestres se estranham e saem no soco.
 *
 * O jogador escolhe: derrubar o ladrão e ficar com o que ele levou, ou deixar
 * para lá. Bater no ladrão não é crime; entrar na briga dos outros, é.
 *
 * v0.36.0: às vezes a vítima é o jogador ("abordagem"). Um assaltante chega
 * andando, puxa a arma e manda passar o dinheiro: entregar custa o que ele
 * pede; reagir contra quem está apontando a arma é legítima defesa.
 *
 * v0.37.0: roubo de carro ("carro"). Um ladrão armado rende um motorista do
 * trânsito, tira ele do carro e foge dirigindo. Batendo no carro roubado (ou
 * estragando ele), o ladrão larga o carro e foge a pé; levar o carro de volta
 * até o dono rende uma recompensa.
 */

export type StreetKind = "assalto" | "briga" | "abordagem" | "carro";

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

/**
 * Assalto, briga, (com `holdupOk`) o jogador abordado ou (com `carOk`, com
 * um carro do trânsito perto) um roubo de carro: à noite há mais assalto.
 * Sem os dois, o sorteio é o mesmo de antes da v0.36.0.
 */
export function pickKind(rnd: () => number, hour: number, holdupOk = false, carOk = false): StreetKind {
  if (holdupOk && rnd() < (isNight(hour) ? HOLDUP.chanceNight : HOLDUP.chanceDay)) return "abordagem";
  if (carOk && rnd() < (isNight(hour) ? CARJACK.chanceNight : CARJACK.chanceDay)) return "carro";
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

/** Aviso quando começa perto do jogador (na abordagem, quando ele puxa a arma). */
export function announce(kind: StreetKind): string {
  if (kind === "abordagem") return "Assalto! Entregue o dinheiro ou reaja";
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

// ---- abordagem: o jogador é a vítima (v0.36.0) ----

export const HOLDUP = {
  /** Chance de o acontecimento sorteado ser uma abordagem ao jogador, de dia e à noite. */
  chanceDay: 0.08,
  chanceNight: 0.22,
  /** Tempo mínimo entre duas abordagens (s). */
  cooldown: 300,
  /** Com menos que isto na carteira, ninguém aborda (R$). */
  minMoney: 50,
  /** O que ele pede (R$, sorteado entre os dois; nunca mais que o jogador tem). */
  demand: [80, 300] as const,
  /** Só aborda quem está a pé e devagar (m/s). */
  maxPlayerSpeed: 2.5,
  /** De onde ele vem (m do jogador). */
  spawnMin: 12,
  spawnMax: 24,
  /** Puxa a arma a esta distância (m). */
  drawDist: 7,
  /** Para e aponta a esta distância (m). */
  threatDist: 2.6,
  /** Desiste se não chegar neste tempo (s) ou se o jogador ficar longe assim (m). */
  approachMax: 25,
  lostDist: 45,
  /** Tempo para entregar antes de ele atirar (s). */
  holdTime: 8,
  /** Afastou-se assim dele durante a ameaça (m): ele atira. */
  runDist: 9,
  /** Atirando: desiste depois deste tempo (s) ou com o jogador longe assim (m). */
  aggroMax: 10,
  giveUpDist: 35,
  /** Ferido abaixo desta vida, ele foge em vez de atirar (a do Person é 100). */
  fleeHealth: 50,
  /** Com o dinheiro: escapou correndo este tempo (s) ou longe assim do jogador (m). */
  fleeMax: 40,
  escapeDist: 110,
  /** Dano de cada tiro dele. */
  damage: 11,
  /**
   * Folga da legítima defesa (s): logo depois que a ameaça acaba (ele foge
   * ferido ou cai), o tiro que já saiu ainda não é crime. Passada a folga,
   * atirar nele é crime como em qualquer pessoa.
   */
  grace: 1.5,
} as const;

/**
 * Quem pode ser o assaltante, pelo jeito de vestir (os estilos de
 * `characters/styles.ts`): moda de rua, casual, esporte e estudante. Idosos,
 * vestido, social, executivo, praia e uniformes ficam de fora.
 */
export const MUGGER_STYLES: readonly string[] = ["rua", "casual", "esporte", "estudante"];

/** Este pedestre pode virar o assaltante (pelo estilo da roupa)? */
export function canMug(style: string | undefined): boolean {
  return !!style && MUGGER_STYLES.includes(style);
}

/** Pode haver uma abordagem agora? A pé, devagar, com dinheiro e sem outra recente. */
export function canHoldup(s: { money: number; onFoot: boolean; speed: number; sinceLast: number }): boolean {
  return s.onFoot && s.money >= HOLDUP.minMoney && s.speed <= HOLDUP.maxPlayerSpeed && s.sinceLast >= HOLDUP.cooldown;
}

/** O que ele pede (R$, inteiro, até o que o jogador tem). */
export function demandAmount(rnd: () => number, money: number): number {
  return Math.max(0, Math.min(Math.floor(money), Math.round(between(rnd, HOLDUP.demand))));
}

export type HoldupPhase = "chegando" | "ameacando" | "atirando" | "levou" | "largou" | "escapou" | "desistiu" | "morto";

export interface Holdup {
  phase: HoldupPhase;
  /** Tempo na fase atual (s); depois do fim, tempo desde o fim. */
  t: number;
  demand: number;
  /** O jogador entregou (o dinheiro está com ele). */
  robbed: boolean;
  /** Ele chegou a apontar a arma para o jogador (perto, ameaçando ou atirando). */
  armed: boolean;
}

export interface HoldupInput {
  dt: number;
  /** Distância entre o assaltante e o jogador (m; no carro, o carro). */
  dist: number;
  /** O jogador entregou o dinheiro neste quadro. */
  paid: boolean;
  /** O jogador acertou o assaltante neste quadro (soco, chute, tiro ou carro). */
  hit: boolean;
  /** Vida do assaltante. */
  health: number;
  alive: boolean;
  /** Jogador caído (morto, preso) ou levado. */
  playerDown: boolean;
}

/** O que mudou neste quadro (o jogo mostra o aviso e mexe no assaltante). */
export type HoldupEvent = "abordou" | "atirou" | "reagiu" | "levou" | "largou" | "escapou" | "desistiu" | "morto";

export function newHoldup(demand: number): Holdup {
  return { phase: "chegando", t: 0, demand, robbed: false, armed: false };
}

/** Acabou (não muda mais). */
export function holdupOver(h: Holdup): boolean {
  return h.phase === "largou" || h.phase === "escapou" || h.phase === "desistiu" || h.phase === "morto";
}

/**
 * Um passo da abordagem. Chegando: anda até o jogador e, perto, aponta a arma.
 * Ameaçando: entregou, ele foge com o dinheiro; não entregou a tempo ou se
 * afastou, ele atira; reagiu, ele atira (ou foge, se já está ferido). Atirando:
 * desiste com o tempo ou com o jogador longe. Com o dinheiro: apanhou, larga;
 * longe ou muito tempo correndo, escapou. Morto em qualquer fase: o que ele
 * levou fica no chão.
 */
export function holdupStep(h: Holdup, i: HoldupInput): HoldupEvent | null {
  h.t += i.dt;
  if (holdupOver(h)) return null;
  const to = (phase: HoldupPhase, ev: HoldupEvent | null): HoldupEvent | null => {
    h.phase = phase;
    h.t = 0;
    if (phase === "ameacando" || phase === "atirando") h.armed = true;
    return ev;
  };
  // a arma sai da cintura a poucos metros (o corpo aponta junto)
  if (h.phase === "chegando" && i.dist < HOLDUP.drawDist) h.armed = true;
  if (!i.alive) return to("morto", "morto");
  // apanhou: ainda inteiro, atira de volta; ferido, foge
  const react = (): HoldupEvent | null => (i.health >= HOLDUP.fleeHealth ? to("atirando", "reagiu") : to("desistiu", "desistiu"));
  switch (h.phase) {
    case "chegando":
      if (i.hit) return react();
      if (i.playerDown || i.dist > HOLDUP.lostDist || h.t > HOLDUP.approachMax) return to("desistiu", "desistiu");
      if (i.dist < HOLDUP.threatDist) return to("ameacando", "abordou");
      return null;
    case "ameacando":
      if (i.paid) {
        h.robbed = true;
        return to("levou", "levou");
      }
      if (i.hit) return react();
      if (i.playerDown) return to("desistiu", "desistiu");
      if (h.t >= HOLDUP.holdTime || i.dist > HOLDUP.runDist) return to("atirando", "atirou");
      return null;
    case "atirando":
      if (i.hit && i.health < HOLDUP.fleeHealth) return to("desistiu", "desistiu");
      if (i.playerDown || i.dist > HOLDUP.giveUpDist || h.t > HOLDUP.aggroMax) return to("desistiu", "desistiu");
      return null;
    case "levou":
      if (i.hit) return to("largou", "largou");
      if (h.t > HOLDUP.fleeMax || i.dist > HOLDUP.escapeDist) return to("escapou", "escapou");
      return null;
    default:
      return null;
  }
}

/** O dinheiro do jogador cai no chão (largou ou morreu com ele). */
export function holdupDrops(h: Holdup, ev: HoldupEvent): boolean {
  return h.robbed && (ev === "largou" || ev === "morto");
}

/**
 * Arma apontada para o jogador (já sacada chegando, ameaçando ou atirando):
 * reagir é legítima defesa. Vale ainda por `HOLDUP.grace` depois que a
 * ameaça acaba (ele foge ferido ou cai), para o tiro que já estava saindo.
 */
export function selfDefense(h: Holdup | null): boolean {
  if (!h || !h.armed) return false;
  if (h.phase === "chegando" || h.phase === "ameacando" || h.phase === "atirando") return true;
  return (h.phase === "desistiu" || h.phase === "morto") && h.t < HOLDUP.grace;
}

/**
 * Ferir ou matar o assaltante é crime? Com a arma apontada (e logo depois,
 * na folga), não: legítima defesa. Fugindo com o dinheiro, como o ladrão:
 * ferir não é, matar é. Antes de ele puxar a arma, é (era um pedestre
 * qualquer); fugindo sem nada, passada a folga, também.
 */
export function holdupHurtIsCrime(h: Holdup | null, dead: boolean): boolean {
  if (!h) return true;
  if (selfDefense(h)) return false;
  if (h.robbed && (h.phase === "levou" || h.phase === "largou")) return dead;
  return true;
}

/** Fala dele ao apontar a arma. */
export function holdupThreat(demand: number): string {
  return `Assaltante: "Perdeu! Passa R$ ${demand}, rápido!"`;
}

/** Aviso do que aconteceu (null: nada a dizer). */
export function holdupText(ev: HoldupEvent, h: Holdup): string | null {
  switch (ev) {
    case "abordou":
      return holdupThreat(h.demand);
    case "levou":
      return `Você entregou R$ ${h.demand}. O assaltante fugiu com o dinheiro`;
    case "atirou":
      return "O assaltante atirou!";
    case "reagiu":
      return "Você reagiu: o assaltante abriu fogo";
    case "largou":
      return `O assaltante largou o dinheiro: R$ ${h.demand} no chão`;
    case "morto":
      return h.robbed ? `O assaltante caiu: R$ ${h.demand} no chão` : "O assaltante caiu";
    case "escapou":
      return "O assaltante sumiu com o seu dinheiro";
    case "desistiu":
      return "O assaltante desistiu e fugiu";
  }
}

// ---- roubo de carro na rua (v0.37.0) ----

export const CARJACK = {
  /** Chance de o acontecimento sorteado ser um roubo de carro (com um carro do trânsito perto), de dia e à noite. */
  chanceDay: 0.18,
  chanceNight: 0.3,
  /** Distância do jogador até o carro rendido (m). */
  carMin: 18,
  carMax: 60,
  /** De onde o ladrão chega (m do carro, numa calçada). */
  thiefMin: 7,
  thiefMax: 14,
  /** Na porta do motorista (m): saca a arma e rende. */
  doorDist: 1.5,
  /** Desiste se não chegar na porta neste tempo (s). */
  approachMax: 20,
  /** Arma apontada para o motorista até ele descer (s). */
  aimTime: 2.5,
  /** O motorista desce e o ladrão entra (s). */
  enterTime: 1.2,
  /** Para onde ele foge dirigindo (m do carro, sorteado). */
  goalMin: 320,
  goalMax: 600,
  /** Ritmo da fuga (vezes o do trânsito). */
  fleeSpeed: 1.35,
  /** Escapou: longe do jogador (m) ou dirigindo há muito tempo (s). */
  escapeDist: 230,
  fleeMax: 100,
  /** O dono espera o carro de volta por este tempo (s) e enquanto o jogador estiver a até esta distância (m). */
  ownerWait: 180,
  ownerLeave: 260,
  /** Devolver: o carro parado (m/s) a até esta distância do dono (m). */
  returnDist: 9,
  returnSpeed: 1.5,
  /** Recompensa do dono (R$, sorteada entre os dois). */
  reward: [120, 350] as const,
  /** Depois que o ladrão armado desiste, ferir ainda é defesa por este tempo (s), como na abordagem. */
  grace: 1.5,
} as const;

export type CarjackPhase = "chegando" | "rendendo" | "entrando" | "fugindo" | "largou" | "escapou" | "morto" | "desistiu";

export interface Carjack {
  phase: CarjackPhase;
  /** Tempo na fase atual (s); depois do fim, tempo desde o fim. */
  t: number;
  /** Já sacou a arma para o motorista. */
  armed: boolean;
  /** O motorista já desceu do carro. */
  ownerOut: boolean;
  /** O carro ficou sem o ladrão com o dono fora dele: dá para devolver. */
  loose: boolean;
  /** Tempo desde que o carro ficou solto (s). */
  looseT: number;
  /** O dono pegou o carro de volta. */
  returned: boolean;
  /** O jogador dirigiu o carro depois que ele ficou solto: levar de volta ao dono rende a recompensa. */
  carried: boolean;
  /** O dono desistiu de esperar (ou morreu): o carro fica com quem estiver. */
  ownerGone: boolean;
  /** O que o dono paga por ter o carro de volta (R$). */
  reward: number;
}

export interface CarjackInput {
  dt: number;
  /** Do ladrão (a pé) até a porta do motorista (m). */
  thiefToDoor: number;
  /** O ladrão está vivo (dirigindo, sempre). */
  thiefAlive: boolean;
  /** O jogador acertou o ladrão neste quadro (ou ele se assustou com tiro). */
  thiefHit: boolean;
  /** O ladrão perdeu o carro neste quadro: bateram nele (a IA largou o volante), puxaram ele para fora ou o carro pegou fogo. */
  carLost: boolean;
  /** O carro está soltando fumaça ou pior: assim ele não vai longe e larga. */
  carBroken: boolean;
  /** O carro chegou aonde ele ia. */
  carArrived: boolean;
  carToPlayer: number;
  ownerAlive: boolean;
  ownerToPlayer: number;
  /** Do carro até o dono (m) e a velocidade do carro (m/s): para devolver. */
  carToOwner: number;
  carSpeed: number;
  /** O jogador está dirigindo o carro. */
  playerDriving: boolean;
}

/**
 * O que mudou neste quadro: "rendeu" (sacou a arma na porta), "desceu" (o
 * motorista saiu), "levou" (saiu dirigindo), "largou" (perdeu o carro e fugiu
 * a pé), "escapou", "morto", "desistiu", "devolveu" (o jogador levou o carro
 * de volta e o dono pagou), "pegou" (o carro ficou parado perto do dono e ele
 * pegou de volta, sem recompensa) e "dono-foi" (o dono desistiu do carro).
 */
export type CarjackEvent = "rendeu" | "desceu" | "levou" | "largou" | "escapou" | "morto" | "desistiu" | "devolveu" | "pegou" | "dono-foi";

export function newCarjack(reward: number): Carjack {
  return { phase: "chegando", t: 0, armed: false, ownerOut: false, loose: false, looseT: 0, returned: false, carried: false, ownerGone: false, reward };
}

/** O que o dono paga (R$, inteiro). */
export function carjackReward(rnd: () => number): number {
  return Math.round(between(rnd, CARJACK.reward));
}

/** A parte do ladrão acabou (não muda mais). */
export function carjackOver(c: Carjack): boolean {
  return c.phase !== "chegando" && c.phase !== "rendendo" && c.phase !== "entrando" && c.phase !== "fugindo";
}

/** Tudo acabou: o ladrão terminou e não há carro esperando para ser devolvido. */
export function carjackDone(c: Carjack): boolean {
  return carjackOver(c) && (!c.loose || c.returned || c.ownerGone);
}

/**
 * Um passo do roubo de carro. Chegando: o ladrão anda até a porta do
 * motorista; lá saca a arma e rende. Rendendo: o motorista desce. Entrando:
 * o ladrão entra e sai dirigindo. Fugindo: bateram no carro, puxaram ele
 * para fora ou o carro estragou, ele larga e foge a pé; chegou aonde ia, ficou
 * longe do jogador ou dirigiu muito tempo, escapou com o carro. Apanhou antes
 * de entrar, desiste. Com o carro solto e o dono fora dele, o carro parado
 * perto do dono volta para ele: com recompensa se o jogador dirigiu o carro
 * até ali, sem recompensa se ele só ficou ali (largado do lado do dono). O
 * dono desiste se esperar muito, se o jogador for para longe ou se morrer.
 */
export function carjackStep(c: Carjack, i: CarjackInput): CarjackEvent | null {
  if (c.loose) c.looseT += i.dt;
  if (c.loose && i.playerDriving) c.carried = true;
  if (c.loose && !c.returned && !c.ownerGone && (c.phase !== "entrando" && c.phase !== "fugindo")) {
    if (!i.ownerAlive || c.looseT > CARJACK.ownerWait || i.ownerToPlayer > CARJACK.ownerLeave) {
      c.ownerGone = true;
      return "dono-foi";
    }
    if (i.carToOwner < CARJACK.returnDist && i.carSpeed < CARJACK.returnSpeed) {
      c.returned = true;
      return c.carried ? "devolveu" : "pegou";
    }
  }
  c.t += i.dt;
  if (carjackOver(c)) return null;
  const to = (phase: CarjackPhase, ev: CarjackEvent): CarjackEvent => {
    c.phase = phase;
    c.t = 0;
    return ev;
  };
  if (!i.thiefAlive) {
    if (c.ownerOut) c.loose = true;
    return to("morto", "morto");
  }
  switch (c.phase) {
    case "chegando":
      if (i.thiefHit || !i.ownerAlive || c.t > CARJACK.approachMax) return to("desistiu", "desistiu");
      if (i.thiefToDoor < CARJACK.doorDist) {
        c.armed = true;
        return to("rendendo", "rendeu");
      }
      return null;
    case "rendendo":
      if (i.thiefHit || !i.ownerAlive) return to("desistiu", "desistiu");
      if (c.t >= CARJACK.aimTime) {
        c.ownerOut = true;
        return to("entrando", "desceu");
      }
      return null;
    case "entrando":
      // apanhou com o motorista já fora: o carro fica ali, com o dono do lado
      if (i.thiefHit) {
        c.loose = true;
        return to("desistiu", "desistiu");
      }
      if (c.t >= CARJACK.enterTime) return to("fugindo", "levou");
      return null;
    case "fugindo":
      if (i.carLost || i.carBroken) {
        c.loose = true;
        return to("largou", "largou");
      }
      if (i.carArrived || c.t > CARJACK.fleeMax || i.carToPlayer > CARJACK.escapeDist) {
        c.ownerGone = true;
        return to("escapou", "escapou");
      }
      return null;
    default:
      return null;
  }
}

/**
 * Atirar agora é defesa de quem está sendo rendido? Com a arma apontada para
 * o motorista e por uma folga curta depois que o ladrão desiste.
 */
export function carjackDefense(c: Carjack | null): boolean {
  if (!c || !c.armed) return false;
  if (c.phase === "rendendo" || c.phase === "entrando") return true;
  return c.phase === "desistiu" && c.t < CARJACK.grace;
}

/**
 * Ferir (`dead`: matar) o ladrão agora é crime? Antes de sacar a arma, sim
 * (é só alguém andando). Rendendo o motorista (e na folga depois que desiste),
 * não, nem matar. Fugindo a pé depois de roubar o carro, vale a regra do
 * ladrão da v0.25.0: ferir não é crime, matar é.
 */
export function carjackHurtIsCrime(c: Carjack | null, dead: boolean): boolean {
  if (!c || !c.armed) return true;
  if (carjackDefense(c)) return false;
  if (c.phase === "largou") return dead;
  return true;
}

/** Aviso de cada passo (null: nada a dizer). */
export function carjackText(ev: CarjackEvent, c: Carjack, car: string): string | null {
  switch (ev) {
    case "rendeu":
      return `Roubo de carro! Um ladrão armado está rendendo o motorista do ${car}`;
    case "levou":
      return `O ladrão fugiu com o ${car}. Bata no carro para ele largar`;
    case "largou":
      return `O ladrão largou o ${car} e fugiu a pé. Leve o carro de volta ao dono`;
    case "devolveu":
      return `O dono pegou o ${car} de volta: R$ ${c.reward} de recompensa`;
    case "pegou":
      return `O dono pegou o ${car} de volta`;
    case "escapou":
      return `O ladrão sumiu com o ${car}`;
    case "desistiu":
      return c.armed ? "O ladrão desistiu e fugiu" : null;
    case "morto":
      return c.armed ? "O ladrão caiu" : null;
    case "dono-foi":
      return c.loose ? `O dono do ${car} desistiu de esperar` : null;
    default:
      return null;
  }
}
