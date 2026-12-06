/**
 * Online (v0.28.0): o que o jogo e o servidor trocam, e as regras que os dois
 * conferem (nomes, códigos de sala, limites). Puro: sem motor gráfico e sem
 * rede. O servidor (server/index.mjs) roda este arquivo direto no Node, por
 * isso aqui só entra TypeScript que o Node sabe apagar (sem enum, sem
 * namespace) e nenhuma importação.
 */

/** Muda quando o formato das mensagens muda: jogo e servidor precisam da mesma (2: tiro e soco entre jogadores, v0.30.0; 3: assalto em grupo, v0.33.0). */
export const PROTOCOL = 3;
/** Jogadores numa sala. */
export const MAX_PLAYERS = 8;
/** Quantas vezes por segundo o jogo manda a posição e o servidor manda a de todos. */
export const TICK_HZ = 10;
/** Maior mensagem aceita (bytes). */
export const MAX_MESSAGE = 4096;
export const NAME_MAX = 16;
export const CHAT_MAX = 140;
/** Letras do código da sala: sem O, 0, I, 1 e L (que se confundem). */
export const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const CODE_LENGTH = 5;
/** Metade do tamanho do mundo (m): posições fora disso são cortadas. */
export const WORLD_HALF = 6000;
/** Cores dos jogadores na sala (nome em cima e ponto no mapa), pela vaga. */
export const PLAYER_COLORS = ["#ffcf3a", "#3ad1ff", "#ff5f8a", "#7dff6a", "#c08bff", "#ff9a3a", "#5affd2", "#ffffff"] as const;

/** Tipos de lugar de um assalto em grupo (v0.33.0): o máximo do caixa muda com o tipo (ver heist.ts). */
export type HeistKind = "banco" | "loterica" | "tiro" | "ambulante" | "loja";
export const HEIST_KINDS: readonly HeistKind[] = ["banco", "loterica", "tiro", "ambulante", "loja"];

export type VehicleKind = "carro" | "moto" | "barco" | "aviao";
export const VEHICLE_KINDS: readonly VehicleKind[] = ["carro", "moto", "barco", "aviao"];

/** O veículo em que o jogador está (pose do veículo, não do corpo). */
export interface NetVehicle {
  k: VehicleKind;
  /** Modelo (id da ficha: "trilha", "faisca", "arraia"…). */
  id: string;
  /** Cor da lataria ou do casco (0 a 1). */
  c: [number, number, number];
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  roll: number;
  /** Velocidade (m/s, para rodas e animação) e esterço (rad). */
  sp: number;
  st: number;
}

/** Armas entre jogadores (v0.30.0): o atropelamento quem vê é quem foi atropelado. */
export type PvpWeapon = "pistola" | "punhos" | "carro";
export const PVP_WEAPONS: readonly PvpWeapon[] = ["pistola", "punhos", "carro"];
/** Armas que quem atira avisa ao servidor. */
export type HitWeapon = "pistola" | "punhos";
export const HIT_WEAPONS: readonly HitWeapon[] = ["pistola", "punhos"];

/** Bits de `f` no estado do jogador (`busted`: pego pela polícia, indo para a delegacia, v0.31.0). */
export const FLAG = { grounded: 1, crouched: 2, swimming: 4, armed: 8, aiming: 16, dead: 32, busted: 64 } as const;

/** Estado de um jogador, mandado a cada tique. */
export interface NetState {
  /** Pés do jogador. */
  x: number;
  y: number;
  z: number;
  yaw: number;
  /** Velocidade no chão (m/s) e vertical (pulo). */
  sp: number;
  vy: number;
  /** FLAG somados. */
  f: number;
  /** Roupa (índice da loja). */
  o: number;
  /** Vida (0 a 100). */
  hp: number;
  /** Veículo, ou null a pé. */
  v: NetVehicle | null;
  /** Estrelas da polícia deste jogador (0 a 5; v0.31.0). */
  e?: number;
  /** De carona no carro deste jogador (número dele na sala; v0.32.0). */
  c?: number;
  /** Hora do dia (0 a 24) e clima de quem manda o relógio da sala (o dono). */
  h?: number;
  w?: string;
}

export interface PlayerInfo {
  id: number;
  name: string;
  /** Vaga na sala (0 a MAX_PLAYERS − 1): dá a cor. */
  slot: number;
  /** Dono da sala (quem criou, ou o mais antigo depois que ele sai): o relógio e o clima são os dele. */
  host: boolean;
  /** Quantos jogadores derrubou e quantas vezes caiu nesta sala (v0.30.0). */
  abates: number;
  quedas: number;
}

/** Abates e quedas de cada um na sala, pelo número do jogador. */
export type Placar = Record<string, [number, number]>;

/** Jogo → servidor. */
export type ClientMessage =
  | { t: "ola"; p: number; name: string }
  | { t: "criar" }
  | { t: "entrar"; code: string }
  | { t: "estado"; s: NetState }
  | { t: "chat"; text: string }
  /** Acertou o jogador `alvo` (tiro ou soco), com o dano já contado (cabeça, distância). */
  | { t: "golpe"; alvo: number; arma: HitWeapon; dano: number; cabeca: boolean }
  /** O carro ou a moto do jogador `por` passou por cima deste (quem foi atropelado avisa). */
  | { t: "atropelado"; por: number }
  /** Este jogador caiu (foi para o hospital); `por`: quem derrubou, se foi outro jogador. */
  | { t: "caiu"; por: number | null; arma: PvpWeapon | null }
  /** Dono da sala liga ou desliga o tiro entre jogadores. */
  | { t: "pvp"; on: boolean }
  /** Assalto em grupo (v0.33.0): este jogador assaltou `lugar` e levou `valor`; `parceiros`, os amigos perto (no jogo dele). */
  | { t: "assalto"; lugar: string; tipo: HeistKind; valor: number; parceiros: number[] }
  | { t: "sair" };

/** Servidor → jogo. */
export type ServerMessage =
  | { t: "pronto"; id: number }
  | { t: "sala"; code: string; you: number; players: PlayerInfo[]; pvp: boolean }
  | { t: "entrou"; player: PlayerInfo }
  | { t: "saiu"; id: number; host: number | null }
  | { t: "quadro"; at: number; states: Record<string, NetState> }
  | { t: "chat"; id: number; name: string; text: string }
  /** Só para quem levou: de quem, a arma, o dano e de onde veio (o último lugar de quem atacou). */
  | { t: "golpe"; de: number; arma: HitWeapon; dano: number; cabeca: boolean; x: number; y: number; z: number }
  /** Para a sala: `id` caiu; `por` derrubou (ou null: caiu sozinho). */
  | { t: "abate"; id: number; por: number | null; arma: PvpWeapon | null; placar: Placar }
  /** Para a sala: o tiro entre jogadores foi ligado ou desligado (por quem). */
  | { t: "regras"; pvp: boolean; por: number }
  /**
   * Assalto em grupo (v0.33.0), para a sala (ou só para quem assaltou, se
   * ninguém da turma valeu): `por` assaltou `lugar`; `ids`, quem divide (quem
   * assaltou primeiro); `cada`, a parte de cada amigo (quem assaltou fica com
   * o que sobra de `total`).
   */
  | { t: "divisao"; por: number; lugar: string; tipo: HeistKind; total: number; cada: number; ids: number[] }
  | { t: "erro"; code: ErrorCode; message: string };

export type ErrorCode = "versao" | "nome" | "sala-nao-existe" | "sala-cheia" | "ja-na-sala" | "fora-da-sala" | "mensagem" | "devagar" | "lotado" | "so-dono";

/** Mensagens de erro em português (o servidor manda estas). */
export const ERROR_TEXT: Readonly<Record<ErrorCode, string>> = {
  versao: "Seu jogo está numa versão diferente do servidor. Recarregue a página.",
  nome: "Escolha um nome de 2 a 16 letras.",
  "sala-nao-existe": "Não existe sala com esse código.",
  "sala-cheia": "A sala está cheia (8 jogadores).",
  "ja-na-sala": "Você já está numa sala.",
  "fora-da-sala": "Entre numa sala primeiro.",
  mensagem: "Mensagem inválida.",
  devagar: "Mensagens demais: espere um pouco.",
  lotado: "O servidor está cheio agora. Tente de novo daqui a pouco.",
  "so-dono": "Só quem comanda a sala muda isso.",
};

// ------------------------------------------------------------ conferências

const CONTROL = /[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g;

/** Nome de jogador: sem caracteres de controle nem invisíveis, espaços juntados, 2 a 16 letras; senão null. */
export function cleanName(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const s = raw.replace(/\s+/g, " ").replace(CONTROL, "").replace(/ +/g, " ").trim();
  const chars = [...s];
  if (chars.length < 2) return null;
  return chars.slice(0, NAME_MAX).join("").trim();
}

/** Texto do chat: sem caracteres de controle, até 140 letras; vazio vira null. */
export function cleanChat(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const s = raw.replace(CONTROL, " ").replace(/\s+/g, " ").trim();
  if (!s) return null;
  return [...s].slice(0, CHAT_MAX).join("");
}

/** Código digitado: em maiúsculas, sem espaços nem hífen. Null se não for um código possível. */
export function normalizeCode(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const s = raw.toUpperCase().replace(/[\s-]/g, "");
  if (s.length !== CODE_LENGTH) return null;
  for (const ch of s) if (!CODE_ALPHABET.includes(ch)) return null;
  return s;
}

/** Código novo de sala, com um sorteio de 0 a 1 (Math.random no servidor; um gerador fixo nos testes). */
export function makeCode(rand: () => number): string {
  let s = "";
  for (let i = 0; i < CODE_LENGTH; i++) s += CODE_ALPHABET[Math.floor(rand() * CODE_ALPHABET.length) % CODE_ALPHABET.length];
  return s;
}

const num = (v: unknown, lo: number, hi: number, def = 0): number => {
  if (typeof v !== "number" || !Number.isFinite(v)) return def;
  return Math.min(hi, Math.max(lo, v));
};
const angle = (v: unknown): number => {
  const a = num(v, -1e4, 1e4);
  return Math.atan2(Math.sin(a), Math.cos(a));
};
/** Arredonda para mandar menos texto (posição em cm, ângulos em milirradianos). */
const r2 = (v: number): number => Math.round(v * 100) / 100;
const r3 = (v: number): number => Math.round(v * 1000) / 1000;

function cleanVehicle(raw: unknown): NetVehicle | null {
  if (!raw || typeof raw !== "object") return null;
  const v = raw as Record<string, unknown>;
  const k = VEHICLE_KINDS.find((x) => x === v.k);
  if (!k) return null;
  const id = typeof v.id === "string" ? v.id.replace(/[^a-z0-9-]/gi, "").slice(0, 24) : "";
  if (!id) return null;
  const c = Array.isArray(v.c) ? v.c : [];
  return {
    k,
    id,
    c: [r3(num(c[0], 0, 1, 0.5)), r3(num(c[1], 0, 1, 0.5)), r3(num(c[2], 0, 1, 0.5))],
    x: r2(num(v.x, -WORLD_HALF, WORLD_HALF)),
    y: r2(num(v.y, -50, 3000)),
    z: r2(num(v.z, -WORLD_HALF, WORLD_HALF)),
    yaw: r3(angle(v.yaw)),
    pitch: r3(angle(v.pitch)),
    roll: r3(angle(v.roll)),
    sp: r2(num(v.sp, -200, 400)),
    st: r3(num(v.st, -1.2, 1.2)),
  };
}

/** Estado vindo do jogo, conferido: números no lugar, dentro do mundo; o que não for do formato vira o padrão. Null se não for um objeto. */
export function cleanState(raw: unknown): NetState | null {
  if (!raw || typeof raw !== "object") return null;
  const s = raw as Record<string, unknown>;
  const out: NetState = {
    x: r2(num(s.x, -WORLD_HALF, WORLD_HALF)),
    y: r2(num(s.y, -50, 3000)),
    z: r2(num(s.z, -WORLD_HALF, WORLD_HALF)),
    yaw: r3(angle(s.yaw)),
    sp: r2(num(s.sp, 0, 400)),
    vy: r2(num(s.vy, -100, 100)),
    f: Math.round(num(s.f, 0, 127)),
    o: Math.round(num(s.o, 0, 31)),
    hp: Math.round(num(s.hp, 0, 100, 100)),
    v: cleanVehicle(s.v),
  };
  if (typeof s.e === "number" && Number.isFinite(s.e)) out.e = Math.round(num(s.e, 0, 5));
  if (typeof s.c === "number" && Number.isInteger(s.c) && s.c > 0 && s.c < 2 ** 31) out.c = s.c;
  if (typeof s.h === "number" && Number.isFinite(s.h)) out.h = r2(((s.h % 24) + 24) % 24);
  if (typeof s.w === "string" && /^[a-z-]{1,16}$/.test(s.w)) out.w = s.w;
  return out;
}

/** Lê uma mensagem do jogo (texto JSON); null se não der para entender. */
export function parseClient(text: string): ClientMessage | null {
  if (text.length > MAX_MESSAGE) return null;
  let m: unknown;
  try {
    m = JSON.parse(text);
  } catch {
    return null;
  }
  if (!m || typeof m !== "object") return null;
  const o = m as Record<string, unknown>;
  switch (o.t) {
    case "ola":
      return { t: "ola", p: typeof o.p === "number" ? o.p : -1, name: typeof o.name === "string" ? o.name : "" };
    case "criar":
      return { t: "criar" };
    case "entrar":
      return { t: "entrar", code: typeof o.code === "string" ? o.code : "" };
    case "estado": {
      const s = cleanState(o.s);
      return s ? { t: "estado", s } : null;
    }
    case "chat":
      return { t: "chat", text: typeof o.text === "string" ? o.text : "" };
    case "golpe": {
      const arma = HIT_WEAPONS.find((w) => w === o.arma);
      if (!arma || typeof o.alvo !== "number" || !Number.isInteger(o.alvo) || typeof o.dano !== "number" || !Number.isFinite(o.dano)) return null;
      return { t: "golpe", alvo: o.alvo, arma, dano: o.dano, cabeca: o.cabeca === true };
    }
    case "atropelado":
      return typeof o.por === "number" && Number.isInteger(o.por) ? { t: "atropelado", por: o.por } : null;
    case "caiu": {
      const por = typeof o.por === "number" && Number.isInteger(o.por) ? o.por : null;
      const arma = por === null ? null : (PVP_WEAPONS.find((w) => w === o.arma) ?? null);
      return { t: "caiu", por, arma };
    }
    case "pvp":
      return typeof o.on === "boolean" ? { t: "pvp", on: o.on } : null;
    case "assalto": {
      const tipo = HEIST_KINDS.find((k) => k === o.tipo);
      if (!tipo || typeof o.lugar !== "string" || typeof o.valor !== "number" || !Number.isFinite(o.valor) || !Array.isArray(o.parceiros) || o.parceiros.length > MAX_PLAYERS) return null;
      const parceiros = o.parceiros.filter((x): x is number => typeof x === "number" && Number.isInteger(x));
      if (parceiros.length !== o.parceiros.length) return null;
      return { t: "assalto", lugar: o.lugar, tipo, valor: o.valor, parceiros: [...new Set(parceiros)] };
    }
    case "sair":
      return { t: "sair" };
    default:
      return null;
  }
}

/** Lê uma mensagem do servidor; null se não der para entender. */
export function parseServer(text: string): ServerMessage | null {
  let m: unknown;
  try {
    m = JSON.parse(text);
  } catch {
    return null;
  }
  if (!m || typeof m !== "object" || typeof (m as { t?: unknown }).t !== "string") return null;
  return m as ServerMessage;
}

/**
 * Balde de fichas: quantas mensagens por segundo alguém pode mandar (com uma
 * folga para rajadas). Cada mensagem gasta uma ficha; sem ficha, é recusada.
 */
export class RateLimit {
  private readonly perSecond: number;
  private readonly burst: number;
  private tokens: number;
  private last: number;

  constructor(perSecond: number, burst: number, now: number) {
    this.perSecond = perSecond;
    this.burst = burst;
    this.tokens = burst;
    this.last = now;
  }

  take(now: number): boolean {
    this.tokens = Math.min(this.burst, this.tokens + ((now - this.last) / 1000) * this.perSecond);
    this.last = now;
    if (this.tokens < 1) return false;
    this.tokens -= 1;
    return true;
  }
}

/** Origem do navegador permitida (o site do jogo e as máquinas locais); sem origem (fora do navegador) também. */
export function originAllowed(origin: string | undefined, allowed: readonly string[]): boolean {
  if (!origin) return true;
  if (/^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(origin)) return true;
  return allowed.includes(origin);
}
