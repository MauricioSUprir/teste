import { describe, expect, it } from "vitest";
import { type CrowdBody, PERSON_RADIUS, PERSONAL_GAP, PLAYER_RADIUS, blockPlayer, pushWeight, separate } from "../../src/npc/crowd";

function body(x: number, z: number, o: Partial<CrowdBody> = {}): CrowdBody {
  return { feet: { x, y: 0, z }, yaw: 0, alive: true, lying: false, inside: false, role: "pedestre", activity: null, state: "andar", ...o };
}

const gap = (a: CrowdBody, b: CrowdBody): number => Math.hypot(a.feet.x - b.feet.x, a.feet.z - b.feet.z);
const MIN = PERSON_RADIUS * 2 + PERSONAL_GAP;

/** Anda `p` para a frente (yaw) a `v` m/s. */
function walk(p: CrowdBody, v: number, dt: number): void {
  p.feet.x += Math.sin(p.yaw) * v * dt;
  p.feet.z += Math.cos(p.yaw) * v * dt;
}

describe("ninguém atravessa ninguém", () => {
  it("quem cede e quem não cede", () => {
    expect(pushWeight(body(0, 0))).toBe(1);
    expect(pushWeight(body(0, 0, { role: "contato" }))).toBe(0);
    expect(pushWeight(body(0, 0, { role: "atendente" }))).toBe(0);
    expect(pushWeight(body(0, 0, { role: "banhista", activity: "cadeira" }))).toBe(0);
    expect(pushWeight(body(0, 0, { role: "banhista", activity: "caminhada" }))).toBe(1);
    expect(pushWeight(body(0, 0, { alive: false }))).toBeNull();
    expect(pushWeight(body(0, 0, { lying: true }))).toBeNull();
    expect(pushWeight(body(0, 0, { inside: true }))).toBeNull();
  });

  it("duas pessoas no mesmo ponto saem dele, cada uma para um lado", () => {
    const a = body(5, 5, { state: "parado" });
    const b = body(5, 5, { state: "parado" });
    separate([a, b], 1 / 60);
    expect(gap(a, b)).toBeCloseTo(MIN, 5);
  });

  it("quem não sai do lugar fica; quem encostou é que sai", () => {
    const z = body(0, 0, { role: "contato", state: "parado" });
    const p = body(0.2, 0, { state: "parado" });
    separate([z, p], 1 / 60);
    expect(z.feet).toEqual({ x: 0, y: 0, z: 0 });
    expect(gap(z, p)).toBeCloseTo(MIN, 5);
  });

  it("morto, deitado ou lá dentro não ocupa lugar; em andares diferentes ninguém se encosta", () => {
    const a = body(0, 0, { state: "parado" });
    const dead = body(0.1, 0, { alive: false });
    const up = body(0, 0.1, { state: "parado" });
    up.feet.y = 3;
    separate([a, dead, up], 1 / 60);
    expect(a.feet).toEqual({ x: 0, y: 0, z: 0 });
    expect(dead.feet.x).toBe(0.1);
    expect(up.feet.z).toBe(0.1);
  });

  it("dois andando de frente um para o outro desviam, cada um pela sua direita, e nunca se atravessam", () => {
    const dt = 1 / 60;
    const a = body(0, -4, { yaw: 0 });
    const b = body(0.05, 4, { yaw: Math.PI });
    let closest = Infinity;
    for (let i = 0; i < 6 * 60; i++) {
      walk(a, 1.3, dt);
      walk(b, 1.3, dt);
      separate([a, b], dt);
      closest = Math.min(closest, gap(a, b));
    }
    expect(closest).toBeGreaterThan(MIN - 0.02);
    // passaram um pelo outro
    expect(a.feet.z).toBeGreaterThan(3);
    expect(b.feet.z).toBeLessThan(-3);
    // a olha para +z: direita é +x; b olha para −z: direita é −x
    expect(a.feet.x).toBeGreaterThan(b.feet.x);
  });

  it("uma multidão parada no mesmo canto se espalha até ninguém se encostar", () => {
    const crowd: CrowdBody[] = [];
    for (let i = 0; i < 12; i++) crowd.push(body(Math.sin(i * 7.1) * 0.3, Math.cos(i * 3.3) * 0.3, { state: "parado", yaw: i }));
    for (let k = 0; k < 200; k++) separate(crowd, 1 / 60);
    let worst = Infinity;
    for (let i = 0; i < crowd.length; i++) for (let j = i + 1; j < crowd.length; j++) worst = Math.min(worst, gap(crowd[i]!, crowd[j]!));
    expect(worst).toBeGreaterThan(MIN - 0.03);
  });

  it("o jogador empurra quem anda e é barrado por quem não sai do lugar", () => {
    const walker = body(0.3, 0);
    const c = blockPlayer([walker], { x: 0, y: 0, z: 0 });
    expect(c).toEqual({ x: 0, z: 0 });
    expect(walker.feet.x).toBeCloseTo(PERSON_RADIUS + PLAYER_RADIUS, 5);

    const zelia = body(0.3, 0, { role: "contato", state: "parado" });
    const pc = blockPlayer([zelia], { x: 0, y: 0, z: 0 });
    expect(zelia.feet.x).toBe(0.3);
    expect(pc.x).toBeCloseTo(-(PERSON_RADIUS + PLAYER_RADIUS - 0.3), 5);
    expect(pc.z).toBeCloseTo(0, 5);
  });

  it("jogador andando contra quem não sai do lugar não passa por dentro", () => {
    const zelia = body(0, 2, { role: "contato", state: "parado" });
    const pl = { x: 0.1, y: 0, z: 0 };
    for (let i = 0; i < 4 * 60; i++) {
      pl.z += 1.5 / 60;
      const c = blockPlayer([zelia], pl);
      pl.x += c.x;
      pl.z += c.z;
      expect(Math.hypot(pl.x - zelia.feet.x, pl.z - zelia.feet.z)).toBeGreaterThan(PERSON_RADIUS + PLAYER_RADIUS - 1e-6);
    }
  });
});
