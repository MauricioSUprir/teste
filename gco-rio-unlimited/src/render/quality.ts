import type { GpuClass } from "../platform/capabilities";

export type QualityLevel = "low" | "medium" | "high" | "ultra" | "cinematic";
export const QUALITY_LEVELS: readonly QualityLevel[] = ["low", "medium", "high", "ultra", "cinematic"];

export interface QualityProfile {
  level: QualityLevel;
  label: string;
  /** Teto de densidade de pixels (celulares têm DPR 2-3; renderizar tudo custa caro). */
  maxPixelRatio: number;
  /** Escala mínima permitida à resolução dinâmica. */
  minRenderScale: number;
  shadowMapSize: number;
  shadowCascades: number;
  shadowDistance: number;
  viewDistance: number;
  envProbeSize: number;
  fxaa: boolean;
  bloom: boolean;
  ssao: boolean;
  sharpen: boolean;
  /** Força da nitidez (padrão 0,15). */
  sharpenAmount?: number;
  /** Fração dos objetos decorativos (palmeiras extras, bancos etc.). */
  propDensity: number;
  targetFps: number;
}

export const PROFILES: Record<QualityLevel, QualityProfile> = {
  low: {
    level: "low", label: "Baixo", maxPixelRatio: 1, minRenderScale: 0.5,
    shadowMapSize: 1024, shadowCascades: 1, shadowDistance: 60, viewDistance: 450,
    envProbeSize: 64, fxaa: true, bloom: false, ssao: false, sharpen: false, propDensity: 0.5, targetFps: 30,
  },
  medium: {
    level: "medium", label: "Médio", maxPixelRatio: 1.25, minRenderScale: 0.6,
    shadowMapSize: 1024, shadowCascades: 2, shadowDistance: 110, viewDistance: 700,
    envProbeSize: 128, fxaa: true, bloom: true, ssao: false, sharpen: false, propDensity: 0.75, targetFps: 45,
  },
  high: {
    level: "high", label: "Alto", maxPixelRatio: 1.5, minRenderScale: 0.7,
    shadowMapSize: 2048, shadowCascades: 3, shadowDistance: 180, viewDistance: 1000,
    envProbeSize: 128, fxaa: true, bloom: true, ssao: true, sharpen: true, propDensity: 1, targetFps: 60,
  },
  ultra: {
    level: "ultra", label: "Ultra", maxPixelRatio: 2, minRenderScale: 0.75,
    shadowMapSize: 4096, shadowCascades: 4, shadowDistance: 260, viewDistance: 1400,
    envProbeSize: 256, fxaa: true, bloom: true, ssao: true, sharpen: true, propDensity: 1, targetFps: 60,
  },
  cinematic: {
    level: "cinematic", label: "Cinematográfico", maxPixelRatio: 2, minRenderScale: 1,
    shadowMapSize: 4096, shadowCascades: 4, shadowDistance: 320, viewDistance: 1600,
    envProbeSize: 256, fxaa: true, bloom: true, ssao: true, sharpen: true, propDensity: 1, targetFps: 30,
  },
};

/** Escolhe o perfil inicial a partir do aparelho. O jogador pode trocar depois. */
export function pickDefaultQuality(info: {
  isMobile: boolean;
  gpuClass: GpuClass;
  deviceMemoryGB: number | null;
  gpuRenderer?: string;
}): QualityLevel {
  if (info.gpuClass === "software") return "low";
  if (info.isMobile || info.gpuClass === "mobile") {
    // iPhone/iPad não informam a memória, mas a GPU deles aguenta o Médio
    if (info.gpuRenderer && /apple gpu/i.test(info.gpuRenderer)) return "medium";
    return info.deviceMemoryGB !== null && info.deviceMemoryGB >= 8 ? "medium" : "low";
  }
  if (info.gpuClass === "dedicated") return "high";
  return "medium";
}

/**
 * Perfil usado de fato no aparelho. No celular, o que mais ocupa memória de
 * vídeo fica no máximo igual ao Alto: no Ultra as sombras são 4 mapas de
 * 4096 × 4096 (uns 270 MB) e o reflexo do céu é maior, e o iPhone fecha a
 * página por falta de memória (o Safari mostra "um problema ocorreu
 * repetidamente"). O resto do Ultra continua valendo.
 */
export function profileFor(level: QualityLevel, isMobile: boolean): QualityProfile {
  const p = PROFILES[level];
  if (!isMobile) return p;
  const h = PROFILES.high;
  return {
    ...p,
    shadowMapSize: Math.min(p.shadowMapSize, h.shadowMapSize),
    shadowCascades: Math.min(p.shadowCascades, h.shadowCascades),
    shadowDistance: Math.min(p.shadowDistance, h.shadowDistance),
    viewDistance: Math.min(p.viewDistance, h.viewDistance),
    envProbeSize: Math.min(p.envProbeSize, h.envProbeSize),
    minRenderScale: Math.min(p.minRenderScale, h.minRenderScale),
  };
}

/** No celular, este nível usa os limites de memória do Alto (ver profileFor). */
export function cappedOnMobile(level: QualityLevel): boolean {
  return level === "ultra" || level === "cinematic";
}

/**
 * Densidade mínima de pixels no celular, por perfil. As telas de celular têm
 * DPR 2 a 3: renderizar a 1 pixel por ponto (como no computador) deixa a
 * imagem ampliada 2-3 vezes, borrada. Aqui o celular renderiza pelo menos
 * 1,5 pixel por ponto (2 no Alto).
 */
const MOBILE_PIXEL_RATIO: Record<QualityLevel, number> = { low: 1.5, medium: 1.75, high: 2, ultra: 2, cinematic: 2 };

/** Teto de densidade de pixels usado de fato (o aparelho pode ter menos). */
export function pixelRatioCap(p: QualityProfile, isMobile: boolean): number {
  return isMobile ? Math.max(p.maxPixelRatio, MOBILE_PIXEL_RATIO[p.level]) : p.maxPixelRatio;
}

/**
 * Até onde a resolução dinâmica pode baixar. No celular o limite é mais alto:
 * abaixo de 75% a tela pequena e densa fica visivelmente borrada.
 */
export function minRenderScaleFor(p: QualityProfile, isMobile: boolean): number {
  return isMobile ? Math.max(p.minRenderScale, 0.75) : p.minRenderScale;
}

