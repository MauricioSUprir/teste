import type { QualityLevel } from "../render/quality";
import { clamp } from "./math";

export type RendererPref = "auto" | "webgl2" | "webgpu";
/**
 * Efeitos de imagem (pós-processamento): completos (brilho, nitidez, cor,
 * antisserrilhado...), simples (só cor e antisserrilhado) ou desligados.
 */
export type PostFxMode = "completo" | "simples" | "desligado";
export const POSTFX_VALUES: readonly PostFxMode[] = ["completo", "simples", "desligado"];

/** Preferências do jogador (separadas do progresso do jogo). */
export interface Settings {
  version: 1;
  quality: QualityLevel | "auto";
  renderScale: number; // 0.5 a 1.0, multiplicador sobre o perfil
  dynamicResolution: boolean;
  renderer: RendererPref;
  mouseSensitivity: number; // 0.2 a 3.0
  invertY: boolean;
  volume: number; // 0 a 1
  showFps: boolean;
  cameraMode: "third" | "first";
  /** Toca o vídeo de abertura ao iniciar. */
  showIntro: boolean;
  /** Minutos reais por dia de jogo (0 = hora parada). */
  dayMinutes: 0 | 24 | 48 | 96;
  /** Clima: automático ou fixo. */
  weather: "auto" | "limpo" | "nublado" | "chuva" | "tempestade";
  /** Efeitos de imagem. O vigia da imagem baixa sozinho se o aparelho não desenhar a cena com eles. */
  postFx: PostFxMode;
  /** Vibração no celular e no controle ao bater e ao ser atingido (v0.12.1). */
  vibration: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  version: 1,
  quality: "auto",
  renderScale: 1,
  dynamicResolution: true,
  renderer: "auto",
  mouseSensitivity: 1,
  invertY: false,
  volume: 0.8,
  showFps: false,
  cameraMode: "third",
  showIntro: true,
  dayMinutes: 24,
  weather: "auto",
  postFx: "completo",
  vibration: true,
};

const QUALITY_VALUES = ["auto", "low", "medium", "high", "ultra", "cinematic"] as const;
const RENDERER_VALUES = ["auto", "webgl2", "webgpu"] as const;

/** Mescla dados salvos (possivelmente antigos ou corrompidos) com os padrões. */
export function sanitizeSettings(raw: unknown): Settings {
  const s = { ...DEFAULT_SETTINGS };
  if (!raw || typeof raw !== "object") return s;
  const r = raw as Record<string, unknown>;
  if (QUALITY_VALUES.includes(r.quality as never)) s.quality = r.quality as Settings["quality"];
  if (RENDERER_VALUES.includes(r.renderer as never)) s.renderer = r.renderer as RendererPref;
  if (typeof r.renderScale === "number" && Number.isFinite(r.renderScale)) s.renderScale = clamp(r.renderScale, 0.5, 1);
  if (typeof r.mouseSensitivity === "number" && Number.isFinite(r.mouseSensitivity))
    s.mouseSensitivity = clamp(r.mouseSensitivity, 0.2, 3);
  if (typeof r.volume === "number" && Number.isFinite(r.volume)) s.volume = clamp(r.volume, 0, 1);
  if (typeof r.dynamicResolution === "boolean") s.dynamicResolution = r.dynamicResolution;
  if (typeof r.invertY === "boolean") s.invertY = r.invertY;
  if (typeof r.showFps === "boolean") s.showFps = r.showFps;
  if (r.cameraMode === "first" || r.cameraMode === "third") s.cameraMode = r.cameraMode;
  if (typeof r.showIntro === "boolean") s.showIntro = r.showIntro;
  if (r.dayMinutes === 0 || r.dayMinutes === 24 || r.dayMinutes === 48 || r.dayMinutes === 96) s.dayMinutes = r.dayMinutes;
  if (["auto", "limpo", "nublado", "chuva", "tempestade"].includes(r.weather as string)) s.weather = r.weather as Settings["weather"];
  if (POSTFX_VALUES.includes(r.postFx as PostFxMode)) s.postFx = r.postFx as PostFxMode;
  if (typeof r.vibration === "boolean") s.vibration = r.vibration;
  return s;
}
