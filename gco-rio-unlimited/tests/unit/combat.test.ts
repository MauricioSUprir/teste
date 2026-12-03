import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { describe, expect, it } from "vitest";
import { WEAPONS, damageAt, isHeadshot, rayCapsule, spreadDir } from "../../src/combat/ballistics";

describe("balística (tiro contra pessoas)", () => {
  const feet = { x: 0, y: 0, z: 10 };
  it("acerta uma pessoa à frente e erra quem está ao lado", () => {
    const t = rayCapsule({ x: 0, y: 1.4, z: 0 }, { x: 0, y: 0, z: 1 }, feet, 1.8, 0.3, 50);
    expect(t).not.toBeNull();
    expect(t!).toBeCloseTo(9.7, 1);
    expect(rayCapsule({ x: 1, y: 1.4, z: 0 }, { x: 0, y: 0, z: 1 }, feet, 1.8, 0.3, 50)).toBeNull();
  });
  it("não acerta acima da cabeça nem além do alcance", () => {
    expect(rayCapsule({ x: 0, y: 2.3, z: 0 }, { x: 0, y: 0, z: 1 }, feet, 1.8, 0.3, 50)).toBeNull();
    expect(rayCapsule({ x: 0, y: 1.4, z: 0 }, { x: 0, y: 0, z: 1 }, feet, 1.8, 0.3, 5)).toBeNull();
  });
  it("acerta de cima para baixo (tiro inclinado) e não acerta quem está atrás de quem atira", () => {
    const d = { x: 0, y: -0.1, z: 1 };
    const l = Math.hypot(d.x, d.y, d.z);
    expect(rayCapsule({ x: 0, y: 2, z: 0 }, { x: 0, y: d.y / l, z: 1 / l }, feet, 1.8, 0.3, 50)).not.toBeNull();
    expect(rayCapsule({ x: 0, y: 1.4, z: 0 }, { x: 0, y: 0, z: -1 }, feet, 1.8, 0.3, 50)).toBeNull();
  });
  it("cabeça vale mais; pistola perde força longe", () => {
    expect(isHeadshot(1.7, 0, 1.8)).toBe(true);
    expect(isHeadshot(1.2, 0, 1.8)).toBe(false);
    expect(damageAt(WEAPONS.pistola, 10, true)).toBeGreaterThan(damageAt(WEAPONS.pistola, 10, false) * 2.5);
    expect(damageAt(WEAPONS.pistola, 80, false)).toBeLessThan(damageAt(WEAPONS.pistola, 10, false));
  });
  it("erro de mira fica dentro do cone", () => {
    for (const [u, v] of [[0, 0], [0.99, 0.3], [0.5, 0.8]]) {
      const o = spreadDir({ x: 0, y: 0, z: 1 }, 0.05, u!, v!);
      expect(Math.acos(o.z)).toBeLessThanOrEqual(0.0501);
      expect(Math.hypot(o.x, o.y, o.z)).toBeCloseTo(1, 6);
    }
  });
  it("sem erro de mira devolve a mesma direção (inclusive de um Vector3 do Babylon)", () => {
    const d = new Vector3(0.6, 0, 0.8);
    const o = spreadDir(d, 0, 0.5, 0.5);
    expect([o.x, o.y, o.z]).toEqual([0.6, 0, 0.8]);
  });
});
