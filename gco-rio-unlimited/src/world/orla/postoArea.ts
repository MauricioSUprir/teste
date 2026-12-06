import type { PostoSpec } from "./variedade";

/** Retângulo no chão (centro, largura em X, fundo em Z). */
export interface CanopyRect {
  cx: number;
  cz: number;
  w: number;
  d: number;
}

/**
 * Cobertura das bombas de um posto (v0.11.1): o mesmo retângulo que
 * `buildPostos` desenha, junto da esquina e da calçada da rua principal.
 * Lógica pura (sem Babylon), usada pelo desenho e para abastecer.
 */
export function canopyRect(p: Pick<PostoSpec, "rect" | "facing" | "corner">): CanopyRect {
  const { x0, x1, z0, z1 } = p.rect;
  const w = Math.min((x1 - x0) * 0.55, 16);
  const d = Math.min((z1 - z0) * 0.6, 11);
  const cornerX = p.corner === -1 ? x0 : x1;
  const line = p.facing === -1 ? z0 : z1;
  return { cx: cornerX - p.corner * (2.2 + w / 2), cz: line - p.facing * (1.6 + d / 2), w, d };
}

/** O ponto (x, z) está embaixo da cobertura (com `margin` m de folga em volta)? */
export function underCanopy(p: Pick<PostoSpec, "rect" | "facing" | "corner">, x: number, z: number, margin = 0.5): boolean {
  const c = canopyRect(p);
  return Math.abs(x - c.cx) <= c.w / 2 + margin && Math.abs(z - c.cz) <= c.d / 2 + margin;
}

/** O posto com (x, z) embaixo da cobertura, ou null. */
export function postoAt<T extends Pick<PostoSpec, "rect" | "facing" | "corner">>(postos: readonly T[], x: number, z: number): T | null {
  for (const p of postos) if (underCanopy(p, x, z)) return p;
  return null;
}
