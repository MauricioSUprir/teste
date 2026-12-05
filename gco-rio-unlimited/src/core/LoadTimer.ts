/**
 * Cronômetro de carregamento: registra quanto cada fase levou. Os tempos
 * aparecem no relatório "Meu aparelho" para medir em aparelhos reais.
 */
export class LoadTimer {
  readonly phases: Array<{ name: string; ms: number }> = [];
  private readonly start = performance.now();
  private last = this.start;

  /** Fecha a fase atual com o nome dado. */
  mark(name: string): void {
    const now = performance.now();
    this.phases.push({ name, ms: now - this.last });
    this.last = now;
  }

  /** Mede uma função síncrona como fase própria. */
  measure<T>(name: string, fn: () => T): T {
    const t0 = performance.now();
    const r = fn();
    this.phases.push({ name, ms: performance.now() - t0 });
    this.last = performance.now();
    return r;
  }

  get totalMs(): number {
    return this.last - this.start;
  }

  summary(): string {
    const parts = this.phases.map((p) => `${p.name} ${(p.ms / 1000).toFixed(1)}s`);
    return `${(this.totalMs / 1000).toFixed(1)} s (${parts.join(", ")})`;
  }
}
