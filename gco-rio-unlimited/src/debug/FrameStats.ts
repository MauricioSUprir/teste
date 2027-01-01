/** Estatísticas de tempo de quadro (janela deslizante). Lógica pura. */
export class FrameStats {
  private readonly samples: Float64Array;
  private count = 0;
  private index = 0;

  constructor(capacity = 600) {
    this.samples = new Float64Array(capacity);
  }

  push(frameMs: number): void {
    if (!Number.isFinite(frameMs) || frameMs <= 0) return;
    this.samples[this.index] = frameMs;
    this.index = (this.index + 1) % this.samples.length;
    this.count = Math.min(this.count + 1, this.samples.length);
  }

  reset(): void {
    this.count = 0;
    this.index = 0;
  }

  get size(): number {
    return this.count;
  }

  summary(): { avgFps: number; p95Ms: number; low1Fps: number; frames: number } {
    if (this.count === 0) return { avgFps: 0, p95Ms: 0, low1Fps: 0, frames: 0 };
    const arr = Array.from(this.samples.subarray(0, this.count)).sort((a, b) => a - b);
    const total = arr.reduce((s, v) => s + v, 0);
    const p95 = arr[Math.min(arr.length - 1, Math.floor(arr.length * 0.95))]!;
    // "1% low": média do 1% de quadros mais lentos
    const worst = arr.slice(Math.floor(arr.length * 0.99));
    const worstAvg = worst.reduce((s, v) => s + v, 0) / worst.length;
    return {
      avgFps: 1000 / (total / arr.length),
      p95Ms: p95,
      low1Fps: 1000 / worstAvg,
      frames: arr.length,
    };
  }
}
