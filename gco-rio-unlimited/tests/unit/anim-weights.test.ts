import { describe, expect, it } from "vitest";
import type { AnimationGroup } from "@babylonjs/core/Animations/animationGroup";
import { LayeredAnimator } from "../../src/characters/layers";
import { Animator } from "../../src/characters/Animator";

/** Grupo de animação de mentira: só o que os animadores usam. */
function fakeGroup(): AnimationGroup {
  const g = {
    weight: 0,
    speedRatio: 1,
    from: 0,
    to: 1,
    isPlaying: false,
    mask: null as unknown,
    targetedAnimations: [],
    onAnimationGroupEndObservable: { clear() {}, addOnce() {} },
    start() {
      g.isPlaying = true;
    },
    stop() {
      g.isPlaying = false;
    },
    syncWithMask() {},
    dispose() {},
  };
  return g as unknown as AnimationGroup;
}

describe("mistura de animações (sem tremor)", () => {
  it("camadas: o clipe ativo sobe até 1 e fica parado em 1 a cada quadro", () => {
    const idle = fakeGroup();
    const death = fakeGroup();
    const a = new LayeredAnimator(new Map([["Idle", idle], ["Death", death]]), new Map());
    a.play("Idle");
    for (let i = 0; i < 20; i++) a.update(1 / 30);
    a.play("Death", false);
    const seen: number[] = [];
    for (let i = 0; i < 40; i++) {
      a.update(1 / 30);
      seen.push(death.weight);
    }
    // depois de chegar em 1, nunca mais sai de 1 (antes oscilava 1 ↔ 0,81)
    const first = seen.indexOf(1);
    expect(first).toBeGreaterThan(0);
    expect(seen.slice(first).every((w) => w === 1)).toBe(true);
    expect(idle.weight).toBe(0);
  });

  it("quadro com dt = 0 logo depois de começar não para o clipe (pose \"T\")", () => {
    const idle = fakeGroup();
    const a = new LayeredAnimator(new Map([["Idle", idle]]), new Map());
    a.play("Idle");
    a.update(0);
    a.play("Idle");
    for (let i = 0; i < 10; i++) a.update(1 / 30);
    expect(idle.isPlaying).toBe(true);
    expect(idle.weight).toBe(1);
  });

  it("animador simples: o mesmo vale com quadros lentos (celular)", () => {
    const walk = fakeGroup();
    const a = new Animator(new Map([["Walk", walk]]));
    a.play("Walk", { fade: 0.2 });
    const seen: number[] = [];
    for (let i = 0; i < 30; i++) {
      a.update(1 / 20);
      seen.push(walk.weight);
    }
    const first = seen.indexOf(1);
    expect(seen.slice(first).every((w) => w === 1)).toBe(true);
  });
});
