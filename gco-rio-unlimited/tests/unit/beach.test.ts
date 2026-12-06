import { describe, expect, it } from "vitest";
import { createRng } from "../../src/core/math";
import { BEACH_ZONES, type BeachActivity, pickActivityBalanced, pickBeachSpot } from "../../src/npc/beach";
import { beachChairs, createOrlaLayout } from "../../src/world/orla/layout";
import { COAST_ROCKS, coastRockAt } from "../../src/world/orla/coastRocks";

const layout = createOrlaLayout(2026);
const chairs = beachChairs(layout.umbrellas);

describe("praia: quem faz o quê e onde", () => {
  it("cada atividade nasce no lugar dela, longe o bastante do jogador", () => {
    const rng = createRng(3);
    const player = { x: 10, z: -30 };
    const inside = (z: number, [a, b]: readonly [number, number]) => z >= Math.min(a, b) - 1e-9 && z <= Math.max(a, b) + 1e-9;
    let n = 0;
    for (let i = 0; i < 600; i++) {
      const s = pickBeachSpot(rng, layout.umbrellas, chairs, new Set(), player, 22, 80);
      if (!s) continue;
      n++;
      const d = Math.hypot(s.x - player.x, s.z - player.z);
      expect(d).toBeGreaterThanOrEqual(22);
      expect(d).toBeLessThanOrEqual(80);
      if (s.activity === "caminhada") expect(inside(s.z, BEACH_ZONES.walk)).toBe(true);
      if (s.activity === "agua") expect(inside(s.z, BEACH_ZONES.water)).toBe(true);
      if (s.activity === "nadando") expect(inside(s.z, BEACH_ZONES.swim)).toBe(true);
      if (s.activity === "ajoelhado") expect(inside(s.z, BEACH_ZONES.wetEdge)).toBe(true);
      if (s.activity === "cadeira") expect(s.chair).toBeGreaterThanOrEqual(0);
    }
    expect(n).toBeGreaterThan(500);
  });

  it("nas pontas da praia, ninguém nasce dentro das pedras", () => {
    const rng = createRng(7);
    for (const r of COAST_ROCKS) {
      const player = { x: r.x - Math.sign(r.x) * 60, z: -40 };
      let n = 0;
      for (let i = 0; i < 400; i++) {
        const s = pickBeachSpot(rng, layout.umbrellas, chairs, new Set(), player, 10, 80);
        if (!s) continue;
        n++;
        expect(coastRockAt(s.x, s.z), `${s.activity} (${s.x.toFixed(1)}, ${s.z.toFixed(1)})`).toBeNull();
      }
      expect(n).toBeGreaterThan(200);
    }
  });

  it("com pouca gente, a praia tem variedade (sorteio equilibrado)", () => {
    for (let seed = 1; seed <= 30; seed++) {
      const rng = createRng(seed);
      const counts: Partial<Record<BeachActivity, number>> = {};
      for (let i = 0; i < 7; i++) {
        const a = pickActivityBalanced(rng, counts);
        counts[a] = (counts[a] ?? 0) + 1;
      }
      // 7 pessoas (perfil Baixo): pelo menos 5 atividades diferentes, nenhuma com mais de 3
      expect(Object.keys(counts).length).toBeGreaterThanOrEqual(5);
      expect(Math.max(...Object.values(counts))).toBeLessThanOrEqual(3);
    }
  });

  it("a praia vazia começa pela canga e ninguém repete antes de todos aparecerem", () => {
    for (let seed = 1; seed <= 20; seed++) {
      const rng = createRng(seed);
      expect(pickActivityBalanced(rng, {})).toBe("deitado");
      const counts: Partial<Record<BeachActivity, number>> = {};
      for (let i = 0; i < 6; i++) {
        const a = pickActivityBalanced(rng, counts);
        counts[a] = (counts[a] ?? 0) + 1;
      }
      // 6 pessoas: 6 atividades diferentes, a canga entre elas
      expect(Object.keys(counts)).toHaveLength(6);
      expect(counts.deitado).toBe(1);
    }
  });

  it("o que já sobra quase não sai mais", () => {
    const rng = createRng(9);
    let walk = 0;
    for (let i = 0; i < 1000; i++) if (pickActivityBalanced(rng, { caminhada: 4, deitado: 1 }) === "caminhada") walk++;
    expect(walk).toBeLessThan(20);
  });
});
