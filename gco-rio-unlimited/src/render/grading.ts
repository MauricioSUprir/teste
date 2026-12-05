/**
 * Cor por bairro (passe visual, v0.29.0): cada lugar puxa a gradação de cor
 * da imagem para um lado, como um filme muda de tom entre cenários. O porto é
 * frio e esverdeado, a indústria apagada, o Centro Antigo quente (pedra e
 * luz amarela). A orla e o resto da cidade ficam com a cor de sempre.
 *
 * Puro: só números. Os valores são desvios somados à curva de cor padrão
 * (PostFx), e a passagem de um bairro para outro é gradual (a borda de cada
 * bairro esmaece por `fade` metros).
 */

/** Desvio da gradação de cor. Unidades das ColorCurves do Babylon. */
export interface Grade {
  /** Saturação geral (−100 a 100), somada à padrão. */
  saturation: number;
  /** Tom das sombras (graus) e quanto puxa para ele (0 a 100). */
  shadowsHue: number;
  shadowsDensity: number;
  /** Tom das luzes (graus) e quanto puxa para ele. */
  highlightsHue: number;
  highlightsDensity: number;
}

/** A cor padrão (orla, cidade, morros): sombras um pouco frias, luzes mornas. */
export const BASE_GRADE: Grade = { saturation: 0, shadowsHue: 205, shadowsDensity: 14, highlightsHue: 35, highlightsDensity: 18 };

export interface GradeArea {
  id: string;
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  /** Faixa (m) fora da área em que o tom vai sumindo. */
  fade: number;
  grade: Grade;
}

/** Áreas com tom próprio (as caixas são as dos bairros em `regiao/plano.ts`). */
export const GRADE_AREAS: readonly GradeArea[] = [
  // porto: frio, sombra verde-azulada (água parada, ferrugem, contêiner)
  { id: "porto", x0: -1320, x1: -820, z0: -40, z1: 400, fade: 120, grade: { saturation: -10, shadowsHue: 180, shadowsDensity: 26, highlightsHue: 50, highlightsDensity: 12 } },
  // indústria: apagada, quase sem cor, sombra esverdeada
  { id: "industria", x0: -1320, x1: -970, z0: 420, z1: 640, fade: 100, grade: { saturation: -22, shadowsHue: 150, shadowsDensity: 22, highlightsHue: 45, highlightsDensity: 8 } },
  // Centro Antigo: quente, luz amarela e sombras cor de pedra
  { id: "centro", x0: 820, x1: 1320, z0: -40, z1: 450, fade: 120, grade: { saturation: 4, shadowsHue: 30, shadowsDensity: 12, highlightsHue: 38, highlightsDensity: 30 } },
];

/** Quanto o ponto está dentro da área: 1 dentro, cai a 0 a `fade` metros da borda. */
export function areaWeight(a: GradeArea, x: number, z: number): number {
  const dx = Math.max(a.x0 - x, 0, x - a.x1);
  const dz = Math.max(a.z0 - z, 0, z - a.z1);
  const d = Math.hypot(dx, dz);
  if (d >= a.fade) return 0;
  const t = 1 - d / a.fade;
  return t * t * (3 - 2 * t);
}

/** Mistura de dois tons (ângulos pelo caminho mais curto). */
function mixHue(a: number, b: number, t: number): number {
  let d = (((b - a) % 360) + 540) % 360 - 180;
  if (d === -180) d = 180;
  return (((a + d * t) % 360) + 360) % 360;
}

export function mixGrade(a: Grade, b: Grade, t: number): Grade {
  const k = Math.min(1, Math.max(0, t));
  return {
    saturation: a.saturation + (b.saturation - a.saturation) * k,
    shadowsHue: mixHue(a.shadowsHue, b.shadowsHue, k),
    shadowsDensity: a.shadowsDensity + (b.shadowsDensity - a.shadowsDensity) * k,
    highlightsHue: mixHue(a.highlightsHue, b.highlightsHue, k),
    highlightsDensity: a.highlightsDensity + (b.highlightsDensity - a.highlightsDensity) * k,
  };
}

/** A gradação de cor no ponto (x, z): a padrão puxada pela área mais forte ali. */
export function gradeAt(x: number, z: number, areas: readonly GradeArea[] = GRADE_AREAS): Grade {
  let best: GradeArea | null = null;
  let w = 0;
  for (const a of areas) {
    const k = areaWeight(a, x, z);
    if (k > w) {
      w = k;
      best = a;
    }
  }
  return best ? mixGrade(BASE_GRADE, best.grade, w) : { ...BASE_GRADE };
}
