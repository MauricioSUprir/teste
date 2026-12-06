import type { QualityLevel } from "../../render/quality";

/** Quantas luzes da cidade podem ficar acesas de verdade ao mesmo tempo, e até onde. */
export interface LightBudget {
  /** Distância máxima da câmera (m) para uma luz ficar acesa. */
  radius: number;
  /** Máximo de luzes acesas juntas (as mais próximas). */
  cap: number;
  /** Largura (m) do degradê na borda: a luz acende e apaga aos poucos. */
  fade: number;
}

/**
 * Orçamento de luzes reais por perfil. No Baixo não há luz por poste: fica
 * só o brilho pintado no chão (custa quase nada).
 */
export function lightBudget(level: QualityLevel): LightBudget | null {
  switch (level) {
    case "low":
      return null;
    case "medium":
      return { radius: 90, cap: 32, fade: 22 };
    case "high":
      return { radius: 150, cap: 72, fade: 30 };
    default:
      return { radius: 210, cap: 120, fade: 36 };
  }
}

/**
 * Escolhe quais luzes ficam acesas perto da câmera. Escreve em `out` o peso
 * de cada uma (0 = apagada, 1 = inteira): só as `cap` mais próximas dentro
 * de `radius`, com degradê de `fade` metros antes do limite, para nenhuma
 * luz surgir ou sumir de repente. Devolve quantas ficaram com peso > 0.
 */
export function cullLights(
  xs: ArrayLike<number>,
  zs: ArrayLike<number>,
  cx: number,
  cz: number,
  budget: LightBudget,
  out: Float32Array,
): number {
  const n = xs.length;
  const dist = new Float32Array(n);
  const near: number[] = [];
  for (let i = 0; i < n; i++) {
    const d = Math.hypot(xs[i]! - cx, zs[i]! - cz);
    dist[i] = d;
    if (d < budget.radius) near.push(i);
  }
  // com luzes demais por perto, o limite encolhe até a primeira que ficou de fora
  let limit = budget.radius;
  if (near.length > budget.cap) {
    near.sort((a, b) => dist[a]! - dist[b]!);
    limit = dist[near[budget.cap]!]!;
  }
  let lit = 0;
  for (let i = 0; i < n; i++) {
    const w = Math.min(1, Math.max(0, (limit - dist[i]!) / budget.fade));
    out[i] = w;
    if (w > 0) lit++;
  }
  return lit;
}
