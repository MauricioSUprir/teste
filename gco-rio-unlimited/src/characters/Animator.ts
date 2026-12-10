import type { AnimationGroup } from "@babylonjs/core/Animations/animationGroup";

export interface PlayOptions {
  loop?: boolean;
  /** Tempo de transição (s). */
  fade?: number;
  speed?: number;
  /** Recomeça mesmo se já estiver tocando. */
  restart?: boolean;
}

/**
 * Toca as animações de um personagem com transição suave (pesos cruzados).
 * Um clipe por vez na camada base; a transição mistura o anterior com o novo.
 */
export class Animator {
  current: string | null = null;
  private readonly weights = new Map<string, number>();
  private fadeTime = 0.2;

  constructor(private readonly groups: Map<string, AnimationGroup>) {
    for (const g of groups.values()) g.weight = 0;
  }

  has(name: string): boolean {
    return this.groups.has(name);
  }

  play(name: string, opts: PlayOptions = {}, onEnd?: () => void): void {
    const g = this.groups.get(name);
    if (!g) return;
    this.fadeTime = opts.fade ?? 0.2;
    g.speedRatio = opts.speed ?? 1;
    if (this.current === name && !opts.restart) return;
    const loop = opts.loop ?? true;
    g.onAnimationGroupEndObservable.clear();
    if (!loop && onEnd) {
      g.onAnimationGroupEndObservable.addOnce(() => {
        if (this.current === name) onEnd();
      });
    }
    g.start(loop, g.speedRatio, g.from, g.to);
    if (!this.weights.has(name)) this.weights.set(name, 0);
    g.weight = this.weights.get(name)!;
    this.current = name;
  }

  setSpeed(speed: number): void {
    const g = this.current ? this.groups.get(this.current) : undefined;
    if (g) g.speedRatio = speed;
  }

  update(dt: number): void {
    const rate = this.fadeTime > 0 ? dt / this.fadeTime : 1;
    for (const [name, w] of this.weights) {
      const g = this.groups.get(name)!;
      const target = name === this.current ? 1 : 0;
      // anda até o alvo e para nele (o clipe ativo não pode oscilar entre quadros)
      const nw = w < target ? Math.min(target, w + rate) : Math.max(target, w - rate);
      this.weights.set(name, nw);
      g.weight = nw;
      if (nw === 0 && target === 0) {
        g.stop();
        this.weights.delete(name);
      }
    }
  }

  stopAll(): void {
    for (const g of this.groups.values()) g.stop();
    this.weights.clear();
    this.current = null;
  }

  dispose(): void {
    for (const g of this.groups.values()) g.dispose();
  }
}
