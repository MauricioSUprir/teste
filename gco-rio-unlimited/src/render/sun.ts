import { clamp, smoothstep } from "../core/math";

const DEG = Math.PI / 180;
// Orientação fictícia da orla: o sol nasce numa ponta da praia (+X), passa
// sobre o mar ao meio-dia (as fachadas da orla ficam iluminadas o dia todo)
// e se põe atrás do morro da outra ponta (-X), como o pôr do sol do Arpoador.
const SUNRISE_AZIMUTH = Math.atan2(-0.25, 1);
const MAX_ELEVATION = 65 * DEG;

export interface SunState {
  /** Vetor unitário que aponta do sol para a cena. */
  direction: { x: number; y: number; z: number };
  /** Elevação em radianos (negativa à noite). */
  elevation: number;
  /** 0 = noite, 1 = dia pleno. */
  dayFactor: number;
}

/** Posição do sol para uma hora do dia (0-24). Função pura. */
export function sunForHour(hour: number): SunState {
  const theta = (Math.PI * (hour - 6)) / 12;
  const elevation = Math.sin(theta) * MAX_ELEVATION;
  const azimuth = SUNRISE_AZIMUTH - clamp(theta, -0.3, Math.PI + 0.3);
  const ce = Math.cos(elevation);
  return {
    direction: { x: -ce * Math.cos(azimuth), y: -Math.sin(elevation), z: -ce * Math.sin(azimuth) },
    elevation,
    dayFactor: smoothstep(-6 * DEG, 12 * DEG, elevation),
  };
}
