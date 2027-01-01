import { clamp } from "../core/math";

/**
 * Controlador de resolução dinâmica: reduz a escala de renderização quando o
 * tempo de quadro passa da meta e a aumenta quando sobra folga. Lógica pura,
 * sem dependência do motor.
 */
export class DynamicResolution {
  scale: number;
  private avgMs: number;
  private cooldown = 0;

  constructor(
    public targetFps: number,
    public minScale: number,
    public maxScale: number,
    public step = 0.05,
  ) {
    this.scale = maxScale;
    this.avgMs = 1000 / targetFps;
  }

  /** Retorna true se a escala mudou. */
  update(frameMs: number, dtSeconds: number): boolean {
    this.avgMs += (frameMs - this.avgMs) * 0.05;
    this.cooldown -= dtSeconds;
    if (this.cooldown > 0) return false;
    const target = 1000 / this.targetFps;
    let next = this.scale;
    if (this.avgMs > target * 1.12) next = this.scale - this.step;
    else if (this.avgMs < target * 0.8) next = this.scale + this.step;
    next = clamp(next, this.minScale, this.maxScale);
    if (Math.abs(next - this.scale) < 1e-6) return false;
    this.scale = next;
    this.cooldown = 0.75;
    return true;
  }

  get averageFrameMs(): number {
    return this.avgMs;
  }
}
