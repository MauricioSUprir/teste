import { AnimationGroupMask, AnimationGroupMaskMode } from "@babylonjs/core/Animations/animationGroupMask";
import type { AnimationGroup } from "@babylonjs/core/Animations/animationGroup";
import type { Character } from "./CharacterLibrary";

/** Ossos do tronco para cima (camada de mirar, atirar, recarregar e socar). */
export function upperBodyBones(): string[] {
  const out = ["spine_01", "spine_02", "spine_03", "neck_01", "Head"];
  for (const s of ["l", "r"]) {
    out.push(`clavicle_${s}`, `upperarm_${s}`, `lowerarm_${s}`, `hand_${s}`);
    for (const f of ["index", "middle", "pinky", "ring", "thumb"]) for (let i = 1; i <= 3; i++) out.push(`${f}_0${i}_${s}`);
  }
  return out;
}

/**
 * Duas camadas de animação num personagem: a base (corpo inteiro: parado,
 * andar, correr...) e a de cima (tronco e braços: mirar, atirar, socar). Com a
 * camada de cima ativa, a base deixa de mexer no tronco (máscara).
 */
export class LayeredAnimator {
  private base: string | null = null;
  private upper: string | null = null;
  private readonly baseW = new Map<string, number>();
  private readonly upperW = new Map<string, number>();
  private upperAmount = 0;
  private readonly baseMasks = new Map<string, AnimationGroupMask>();
  private onceEnd: (() => void) | null = null;
  fade = 0.18;

  constructor(
    private readonly baseGroups: Map<string, AnimationGroup>,
    private readonly upperGroups: Map<string, AnimationGroup>,
  ) {
    const nodes = (g: AnimationGroup) => g.targetedAnimations.map((t) => (t.target as { name: string }).name);
    const upperNames = new Set(upperBodyBones());
    for (const [name, g] of baseGroups) {
      g.weight = 0;
      const upperTargets = nodes(g).filter((n) => upperNames.has(n.slice(n.indexOf(":") + 1)));
      const mask = new AnimationGroupMask(upperTargets, AnimationGroupMaskMode.Exclude);
      mask.disabled = true;
      g.mask = mask;
      this.baseMasks.set(name, mask);
    }
    for (const g of upperGroups.values()) {
      g.weight = 0;
      const upperTargets = nodes(g).filter((n) => upperNames.has(n.slice(n.indexOf(":") + 1)));
      g.mask = new AnimationGroupMask(upperTargets, AnimationGroupMaskMode.Include);
    }
  }

  get current(): string | null {
    return this.base;
  }

  get currentUpper(): string | null {
    return this.upper;
  }

  /** Peso do clipe base atual (0 = pose de repouso, 1 = só o clipe); para testes. */
  get baseWeight(): number {
    return this.base ? (this.baseW.get(this.base) ?? 0) : 0;
  }

  /** Camada base (corpo inteiro). */
  play(name: string, loop = true, speed = 1, onEnd?: () => void): void {
    const g = this.baseGroups.get(name);
    if (!g) return;
    g.speedRatio = speed;
    if (this.base === name) return;
    g.onAnimationGroupEndObservable.clear();
    if (!loop && onEnd) g.onAnimationGroupEndObservable.addOnce(() => this.base === name && onEnd());
    g.start(loop, speed, g.from, g.to);
    g.syncWithMask(true);
    if (!this.baseW.has(name)) this.baseW.set(name, 0);
    this.base = name;
  }

  /**
   * Camada base parada num ponto do clipe (0 = começo, 1 = fim): para poses que
   * não têm animação própria (deitado na areia = fim da queda).
   */
  hold(name: string, at: number): void {
    const g = this.baseGroups.get(name);
    if (!g) return;
    // repete um único quadro (o último da queda é parado): ir até o quadro com
    // a animação pausada não segura a pose quando o peso ainda está subindo
    const f = Math.max(g.from + 1, g.from + (g.to - g.from) * at);
    if (g.isStarted) g.stop();
    g.onAnimationGroupEndObservable.clear();
    g.start(true, 1, f - 1, f);
    g.syncWithMask(true);
    if (!this.baseW.has(name)) this.baseW.set(name, 0);
    this.base = name;
  }

  /** Toca o clipe de trás para frente (levantar desfazendo a queda). Devolve a duração (s). */
  reverse(name: string, speed: number): number {
    const g = this.baseGroups.get(name);
    if (!g) return 0;
    if (g.isStarted) g.stop();
    g.onAnimationGroupEndObservable.clear();
    g.start(false, speed, g.to, g.from);
    g.syncWithMask(true);
    if (!this.baseW.has(name)) this.baseW.set(name, 0);
    this.base = name;
    return this.duration(name) / speed;
  }

  /** Duração do clipe a velocidade 1 (s). */
  duration(name: string): number {
    const g = this.baseGroups.get(name) ?? this.upperGroups.get(name);
    if (!g) return 0;
    return (g.to - g.from) / (g.targetedAnimations[0]?.animation.framePerSecond ?? 30);
  }

  setSpeed(speed: number): void {
    const g = this.base ? this.baseGroups.get(this.base) : undefined;
    if (g) g.speedRatio = speed;
  }

  /** Camada de cima: `null` desliga. Clipes sem repetição chamam `onEnd` ao terminar. */
  playUpper(name: string | null, loop = true, speed = 1, onEnd?: () => void, restart = false): void {
    if (name === null) {
      this.upper = null;
      return;
    }
    const g = this.upperGroups.get(name);
    if (!g) return;
    if (this.upper === name && !restart) return;
    g.onAnimationGroupEndObservable.clear();
    this.onceEnd = onEnd ?? null;
    if (!loop) {
      g.onAnimationGroupEndObservable.addOnce(() => {
        if (this.upper === name) {
          const cb = this.onceEnd;
          this.onceEnd = null;
          cb?.();
        }
      });
    }
    g.start(loop, speed, g.from, g.to);
    if (!this.upperW.has(name)) this.upperW.set(name, 0);
    this.upper = name;
  }

  update(dt: number): void {
    const rate = dt / this.fade;
    // percorre todos os grupos (não só os do mapa): o clipe ativo sempre volta
    // a peso 1, e os outros descem até parar
    const step = (weights: Map<string, number>, groups: Map<string, AnimationGroup>, active: string | null) => {
      for (const [name, g] of groups) {
        const w = weights.get(name) ?? 0;
        const target = name === active ? 1 : 0;
        if (target === 0 && w === 0) {
          if (g.isPlaying) g.stop();
          continue;
        }
        // anda até o alvo e para nele (sem isso, o clipe ativo já em 1 descia e
        // voltava a cada quadro, e o boneco tremia misturado com a pose de repouso)
        const nw = w < target ? Math.min(target, w + rate) : Math.max(target, w - rate);
        if (g.weight !== nw) g.weight = nw;
        // só para quem está saindo: o clipe ativo com peso ainda 0 (primeiro
        // quadro, dt = 0) continuava parado e o boneco ficava em pose "T"
        if (nw === 0 && target === 0) {
          g.stop();
          weights.delete(name);
        } else weights.set(name, nw);
      }
    };
    step(this.baseW, this.baseGroups, this.base);
    step(this.upperW, this.upperGroups, this.upper);
    // com a camada de cima tocando, a base não mexe no tronco. A máscara só
    // vale depois de syncWithMask(): sem isso o tronco da base continuaria
    // pausado ao desligar a máscara (braços em "T").
    this.upperAmount = this.upper ? 1 : 0;
    const exclude = this.upperAmount > 0 && [...this.upperW.values()].some((w) => w > 0.5);
    for (const [name, m] of this.baseMasks) {
      if (m.disabled === !exclude) continue;
      m.disabled = !exclude;
      this.baseGroups.get(name)!.syncWithMask(true);
    }
  }

  dispose(): void {
    for (const g of [...this.baseGroups.values(), ...this.upperGroups.values()]) g.dispose();
  }
}

/** Clona os grupos da camada de cima (instâncias separadas, com máscara própria). */
export function upperGroupsFor(c: Character, names: readonly string[]): Map<string, AnimationGroup> {
  const out = new Map<string, AnimationGroup>();
  for (const n of names) {
    const src = c.animatorGroups.get(n);
    if (src) out.set(n, src.clone(`${src.name}-cima`, (t) => t));
  }
  return out;
}
