/**
 * Facções fictícias das comunidades (v0.21.0): quem manda em cada ponto, como
 * os membros reagem ao jogador, o que se ganha tomando um ponto e quando a
 * facção rival tenta retomar. Funções puras (testes sem motor gráfico); o
 * jogo em si fica em Factions.ts.
 *
 * Os nomes são inventados: os Tubarões (do Vando, para quem o protagonista
 * trabalha) mandam no Morro do Sabiá; os Carcarás, rivais, na Comunidade da
 * Pedra Alta e no Morro do Sino (v0.22.0); as Jararacas, outra facção rival
 * (v0.22.0), no Morro do Guindaste, ao lado do Cais Velho.
 */

export type FactionId = "tubaroes" | "carcaras" | "jararacas";

export interface Faction {
  id: FactionId;
  /** Nome curto ("Tubarões") e com artigo ("os Tubarões"). */
  name: string;
  the: string;
  /** Cor da facção (roupa, pichação, ícone do mapa): RGB de 0 a 1 e CSS. */
  color: [number, number, number];
  css: string;
  /** Pichação na mureta do ponto. */
  tag: string;
  /** Aliada (o protagonista trabalha para ela) ou rival. */
  relation: "aliada" | "rival";
  /** Chefe (só para os textos). */
  boss: string;
  /** Falas do olheiro: o aviso para ir embora (rival) ou o cumprimento (aliada). */
  lines: readonly string[];
}

export const FACTIONS: Record<FactionId, Faction> = {
  tubaroes: {
    id: "tubaroes",
    name: "Tubarões",
    the: "os Tubarões",
    color: [0.12, 0.42, 0.86],
    css: "#3d8fe8",
    tag: "TUBARÕES",
    relation: "aliada",
    boss: "Vando Tubarão",
    lines: ["«Fala, cria do Vando. Tá tranquilo aqui.»", "«Tubarão na área. Pode passar.»", "«Qualquer coisa, grita. A gente segura aqui.»"],
  },
  carcaras: {
    id: "carcaras",
    name: "Carcarás",
    the: "os Carcarás",
    color: [0.9, 0.42, 0.1],
    css: "#ff8a3d",
    tag: "CARCARÁS",
    relation: "rival",
    boss: "Joca Carcará",
    lines: ["«Ô, tá perdido? Aqui é Carcará. Meia-volta!»", "«Mão longe da cintura e vaza daqui, parceiro.»", "«Cria do Vando aqui não sobe. Último aviso.»"],
  },
  jararacas: {
    id: "jararacas",
    name: "Jararacas",
    the: "as Jararacas",
    color: [0.58, 0.26, 0.86],
    css: "#b26cf0",
    tag: "JARARACAS",
    relation: "rival",
    boss: "Cida Jararaca",
    lines: ["«Morro da Cida, parceiro. Volta por onde veio.»", "«Aqui quem pica é jararaca. Dá meia-volta.»", "«Gente do Vando no Guindaste? Último aviso.»"],
  },
};

/**
 * Facção da casa de cada comunidade (índice em COMMUNITIES): Sabiá, Pedra
 * Alta, Guindaste e Sino.
 */
export const HOME_FACTION: readonly FactionId[] = ["tubaroes", "carcaras", "jararacas", "carcaras"];
/** A facção do jogador (o ponto tomado passa para ela). */
export const PLAYER_FACTION: FactionId = "tubaroes";

/** Distâncias e tempos do comportamento (metros e segundos de jogo). */
export const FACTION_RULES = {
  /** Os membros entram em cena com o jogador a esta distância e saem além da outra. */
  spawnIn: 85,
  spawnOut: 120,
  /** Rival: a esta distância (a pé) vem o aviso para ir embora. */
  warn: 24,
  /** Rival: chegou mais perto que isto e ficou `closeTime` s: abrem fogo. */
  close: 11,
  closeTime: 3.5,
  /** Rival: arma na mão a esta distância, à vista deles: abrem fogo. */
  armed: 26,
  /** Tiro do jogador a esta distância do ponto: abrem fogo (rival) ou ficam de olho. */
  shot: 45,
  /** De carro, passar devagar perto do ponto rival também conta como provocação. */
  carClose: 9,
  /** Sem ver o jogador este tempo (ou com ele longe), a raiva passa e voltam ao posto. */
  calmAfter: 20,
  /** Um ponto atacado chama os outros pontos da mesma facção até esta distância. */
  backup: 90,
  /** Tempo de jogo (s) até a facção rival tentar retomar um ponto tomado. */
  retakeAfter: 15 * 60,
  /** Na retomada o jogador precisa estar longe (não acontece na frente dele). */
  retakeFar: 160,
  /** Vida dos membros (um pedestre tem 100, um policial 120). */
  health: 110,
  /** Dano do tiro deles (o policial tira 11). */
  damage: 9,
} as const;

/** Estado da reação de um ponto rival ao jogador. */
export interface RivalWatch {
  /** Já avisou para ir embora nesta aproximação. */
  warned: boolean;
  /** Tempo que o jogador está perto demais. */
  closeFor: number;
  /** Abriram fogo. */
  aggro: boolean;
  /** Tempo sem ver o jogador com a raiva ligada. */
  unseen: number;
}

export const freshWatch = (): RivalWatch => ({ warned: false, closeFor: 0, aggro: false, unseen: 0 });

export interface WatchInput {
  /** Distância do jogador ao ponto. */
  dist: number;
  /** A pé (fora de carro, moto e avião). */
  onFoot: boolean;
  /** Com a arma na mão. */
  armed: boolean;
  /** Algum membro vê o jogador. */
  seen: boolean;
  /** Velocidade do carro do jogador (m/s), se dirigindo. */
  carSpeed: number;
  /** Rival (reage a quem chega) ou aliado (só reage a ataque). */
  rival: boolean;
  dt: number;
}

/**
 * Um passo da reação de um ponto. Devolve o estado novo e o que aconteceu
 * agora: o aviso para ir embora ou o começo do tiroteio. Aliados só abrem
 * fogo quando atacados (ver `provokeWatch`).
 */
export function stepWatch(s: RivalWatch, i: WatchInput): { s: RivalWatch; warn: boolean; fire: boolean } {
  const R = FACTION_RULES;
  const n: RivalWatch = { ...s };
  let warn = false;
  let fire = false;
  if (n.aggro) {
    n.unseen = i.seen && i.dist < R.spawnIn ? 0 : n.unseen + i.dt;
    if (n.unseen >= R.calmAfter || i.dist > R.spawnOut) {
      // a raiva passa: voltam ao posto e o jogador recebe outro aviso se voltar
      return { s: freshWatch(), warn: false, fire: false };
    }
    return { s: n, warn, fire };
  }
  if (!i.rival) return { s: n, warn, fire };
  // longe: zera o aviso (na próxima aproximação avisam de novo)
  if (i.dist > R.warn * 1.6) {
    n.warned = false;
    n.closeFor = 0;
    return { s: n, warn, fire };
  }
  if (i.onFoot) {
    if (i.dist <= R.warn && !n.warned) {
      n.warned = true;
      warn = true;
    }
    n.closeFor = i.dist <= R.close ? n.closeFor + i.dt : Math.max(0, n.closeFor - i.dt * 0.5);
    if (n.closeFor >= R.closeTime || (i.armed && i.seen && i.dist <= R.armed)) fire = true;
  } else if (i.dist <= R.carClose && i.carSpeed < 4) {
    // de carro parado na boca do ponto: vira alvo
    n.closeFor += i.dt;
    if (n.closeFor >= R.closeTime) fire = true;
  }
  if (fire) {
    n.aggro = true;
    n.unseen = 0;
  }
  return { s: n, warn, fire };
}

/** O jogador atacou (tiro perto, membro ferido): abrem fogo. */
export function provokeWatch(s: RivalWatch): RivalWatch {
  return { ...s, aggro: true, unseen: 0, warned: true };
}

/** Dinheiro no caixa do ponto (R$ 600 a R$ 1.200, muda a cada vez que é tomado). */
export function pointLoot(index: number, times: number): number {
  return 600 + (((index * 37 + times * 53 + 11) % 7) * 100);
}

/** Balas que vêm junto com o caixa. */
export const POINT_AMMO = 30;

/** Quem manda numa comunidade: a facção de todos os pontos dela, ou "disputa". */
export function territory(owners: readonly FactionId[]): FactionId | "disputa" | null {
  if (!owners.length) return null;
  return owners.every((o) => o === owners[0]) ? owners[0]! : "disputa";
}

/** Texto da entrada numa comunidade (`home`: a facção da casa, para dizer quem disputa com os Tubarões). */
export function territoryLine(name: string, owner: FactionId | "disputa" | null, home: FactionId = "carcaras"): string {
  if (!owner) return name;
  if (owner === "disputa") return `${name} · área em disputa entre ${FACTIONS[PLAYER_FACTION].the} e ${FACTIONS[home === PLAYER_FACTION ? "carcaras" : home].the}`;
  const f = FACTIONS[owner];
  return `${name} · área d${f.the} (${f.relation === "aliada" ? "aliados" : "rivais"})`;
}

/** O ponto volta para a facção de origem? (tomado há tempo, com o jogador longe). */
export function shouldRetake(owner: FactionId, home: FactionId, takenAt: number, clock: number, playerDist: number): boolean {
  if (owner === home) return false;
  return clock - takenAt >= FACTION_RULES.retakeAfter && playerDist >= FACTION_RULES.retakeFar;
}

/** Salvo no navegador: dono de cada ponto, quando foi tomado, quantas vezes, e o relógio de jogo. */
export interface SavedFactions {
  owners: Record<string, FactionId>;
  takenAt: Record<string, number>;
  times: Record<string, number>;
  clock: number;
}

/** Limpa o que veio do armazenamento (pontos que não existem mais, valores estranhos). */
export function loadFactions(raw: unknown, ids: readonly string[]): SavedFactions {
  const out: SavedFactions = { owners: {}, takenAt: {}, times: {}, clock: 0 };
  if (!raw || typeof raw !== "object") return out;
  const r = raw as Partial<Record<keyof SavedFactions, unknown>>;
  const num = (v: unknown, max = 1e9): number | null => (typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= max ? v : null);
  out.clock = num(r.clock) ?? 0;
  const rec = (v: unknown): Record<string, unknown> => (v && typeof v === "object" ? (v as Record<string, unknown>) : {});
  for (const id of ids) {
    const o = rec(r.owners)[id];
    if (typeof o === "string" && o in FACTIONS) out.owners[id] = o as FactionId;
    const t = num(rec(r.takenAt)[id]);
    if (t !== null) out.takenAt[id] = Math.min(t, out.clock);
    const k = num(rec(r.times)[id], 1e6);
    if (k !== null) out.times[id] = Math.floor(k);
  }
  return out;
}

/** Falas do olheiro rival dos Carcarás (aviso para ir embora); cada facção tem as suas em `lines`. */
export const RIVAL_WARNINGS = FACTIONS.carcaras.lines;

/** Falas de quem é aliado quando o jogador passa. */
export const ALLY_GREETINGS = FACTIONS.tubaroes.lines;
