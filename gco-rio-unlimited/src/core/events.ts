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
}

export type GameState = "loading" | "title" | "playing" | "paused" | "benchmark";
