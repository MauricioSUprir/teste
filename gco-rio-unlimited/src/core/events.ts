import type { Settings } from "./settings";

export type CameraMode = "third" | "first";

/** Catálogo de eventos do jogo. Todo evento novo é declarado aqui. */
export interface GameEvents {
  "game:state": { state: GameState };
  "game:ready": Record<string, never>;
  "camera:mode": { mode: CameraMode };
  "interaction:focus": { prompt: string | null };
  "interaction:performed": { id: string; message: string };
  "settings:changed": { settings: Settings };
  "time:changed": { hour: number };
  "ui:toast": { message: string };
  /** Dirigindo: nome do carro, velocidade e marcha (null = a pé). */
  "vehicle:state": { driving: false } | { driving: true; name: string; kmh: number; gear: number; rpm: number };
}

export type GameState = "loading" | "title" | "playing" | "paused" | "benchmark";
