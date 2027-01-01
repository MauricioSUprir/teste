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
}): QualityLevel {
  if (info.gpuClass === "software") return "low";
  if (info.isMobile || info.gpuClass === "mobile") {
    return info.deviceMemoryGB !== null && info.deviceMemoryGB >= 8 ? "medium" : "low";
  }
  if (info.gpuClass === "dedicated") return "high";
  return "medium";
}
