import type { Settings } from "./settings";

export type CameraMode = "third" | "first";

/** Catálogo de eventos do jogo. Todo evento novo é declarado aqui. */
export interface GameEvents {
  "game:state": { state: GameState };
  "game:ready": Record<string, never>;
  /** Pessoas (corpos, roupas e animações) carregadas. */
  "characters:ready": Record<string, never>;
  "camera:mode": { mode: CameraMode };
  "interaction:focus": { prompt: string | null };
  "interaction:performed": { id: string; message: string };
  "settings:changed": { settings: Settings };
  "time:changed": { hour: number; weather?: string };
  "ui:toast": { message: string };
  /** Online (v0.28.0): conexão, sala ou lista de jogadores mudou. */
  "online:changed": Record<string, never>;
  /** Online: mensagem nova no chat da sala. */
  "online:chat": { name: string; text: string; color: string; mine: boolean };
  /** Mapa grande aberto ou fechado (o jogo fica parado enquanto está aberto). */
  "ui:map": { open: boolean };
  /** A cena 3D não aparece com nenhuma configuração (o vigia da imagem desistiu). */
  "render:failed": { report: string };
  /** Painel de balcão (loja, banco): título, linha de saldo, opções e a escolhida. */
  "ui:panel": { open: false } | { open: true; title: string; subtitle: string; options: Array<{ label: string; detail: string; dim: boolean }>; selected: number };
  /** Disparo de arma de fogo (pedestres fogem; a polícia ouve). */
  "combat:shot": { x: number; y: number; z: number; byPlayer: boolean };
  "combat:melee": { x: number; y: number; z: number; byPlayer: boolean };
  /** Alguém foi ferido ou morreu. */
  "combat:hurt": { id: string; kind: "pessoa" | "policial" | "jogador"; byPlayer: boolean; dead: boolean; weapon: string; x: number; y: number; z: number };
  /** Uma loja foi assaltada pelo jogador (o caixa foi entregue). */
  "commerce:robbed": { id: string; name: string; kind: string; loot: number };
  /** Nível de alerta da polícia (0 a 5). */
  "wanted:changed": { level: number; seen: boolean };
  "player:status": { health: number; armor: number; money: number; weapon: string; ammo: number; reserve: number; aiming: boolean };
  /** Jogador hospitalizado ou preso. */
  "player:down": { reason: "hospital" | "preso"; cost: number; place?: string; kind?: "hospital" | "delegacia" | "presidio" };
  /** Missão: objetivo na tela (null some). `timer` em segundos, se o passo tem tempo. */
  "story:objective": { title: string; text: string; timer: number | null } | null;
  /** Legenda de uma fala (null some). `skip`: fala de conversa, E/Usar passa para a próxima. */
  "story:line": { who: string; text: string; skip: boolean } | null;
  /**
   * Conversa da história (null some): fala de alguém, narração ou escolha de
   * resposta. A fala aparece aos poucos: "story:reveal" diz quantas letras.
   */
  "story:talk":
    | { kind: "fala"; who: string; text: string; voce: boolean }
    | { kind: "narracao"; text: string; abertura: boolean }
    | { kind: "escolha"; options: string[]; selected: number }
    | null;
  /** Letras da fala ou narração atual que já apareceram. */
  "story:reveal": number;
  /** Cena de conversa ou abertura: faixas de cinema e HUD escondido. */
  "story:cinema": boolean;
  /** Faixa grande no meio da tela: missão começou, terminou, falhou ou capítulo concluído. */
  "story:banner": { kind: "inicio" | "concluida" | "falhou" | "capitulo"; title: string; detail: string } | null;
  /** Dirigindo: nome do carro, velocidade e marcha (null = a pé). */
  /** Painel do carro. `fuel` de 0 a 1; `health` (lataria e motor) de 0 a 100. */
  "vehicle:state": { driving: false } | { driving: true; name: string; kmh: number; gear: number; rpm: number; fuel: number; health: number; gearText?: string; boat?: boolean };
}

export type GameState = "loading" | "title" | "playing" | "paused" | "benchmark";
