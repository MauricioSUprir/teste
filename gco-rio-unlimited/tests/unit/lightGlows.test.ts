import { describe, expect, it } from "vitest";
import { CONE_SIDES, CONE_TOP, type GlowPoint, coneData, glowRanges, haloData } from "../../src/render/lightGlows";

const lamp = (over: Partial<GlowPoint> = {}): GlowPoint => ({
  x: 10, y: 7.7, z: -4, dx: 0, dy: -1, dz: 0, r: 1, g: 0.8, b: 0.56, halo: 1.5, cone: 7.5, coneRadius: 4, ...over,
});

describe("brilho no ar dos postes (halo e facho)", () => {
  it("halo: 4 cantos no centro da lâmpada, com o raio na cor", () => {
    const d = haloData([lamp(), lamp({ x: 30 })]);
    expect(d.positions.length).toBe(2 * 4 * 3);
    expect(d.indices.length).toBe(2 * 6);
    for (let v = 0; v < 4; v++) {
      expect(d.positions.slice(v * 3, v * 3 + 3)).toEqual([10, 7.7, -4]);
      expect(d.colors[v * 4 + 3]).toBe(1.5);
    }
    expect(d.uvs.slice(0, 8)).toEqual([-1, -1, 1, -1, 1, 1, -1, 1]);
  });

  it("cone: anel fino na lâmpada, largo no chão, na direção do facho", () => {
    const d = coneData([lamp()]);
    const S = CONE_SIDES;
    expect(d.positions.length).toBe(2 * S * 3);
    expect(d.indices.length).toBe(S * 6);
    for (let s = 0; s < S; s++) {
      const top = d.positions.slice(s * 3, s * 3 + 3);
      const bot = d.positions.slice((S + s) * 3, (S + s) * 3 + 3);
      expect(Math.hypot(top[0]! - 10, top[2]! + 4)).toBeCloseTo(CONE_TOP, 5);
      expect(top[1]).toBeCloseTo(7.7, 5);
      expect(Math.hypot(bot[0]! - 10, bot[2]! + 4)).toBeCloseTo(4, 5);
      expect(bot[1]).toBeCloseTo(0.2, 5);
      // em cima uv 0, embaixo 1
      expect(d.uvs[s * 2]).toBe(0);
      expect(d.uvs[(S + s) * 2]).toBe(1);
    }
  });

  it("cone inclinado: o centro de baixo fica a `cone` metros no facho", () => {
    const k = 1 / Math.hypot(0.22, 1);
    const d = coneData([lamp({ dx: 0.22 * k, dy: -k, dz: 0 })]);
    const S = CONE_SIDES;
    let cx = 0;
    let cy = 0;
    for (let s = 0; s < S; s++) {
      cx += d.positions[(S + s) * 3]! / S;
      cy += d.positions[(S + s) * 3 + 1]! / S;
    }
    expect(cx).toBeCloseTo(10 + 7.5 * 0.22 * k, 4);
    expect(cy).toBeCloseTo(7.7 - 7.5 * k, 4);
  });

  it("normais do cone apontam para fora e para cima (contra o facho)", () => {
    const d = coneData([lamp()]);
    for (let v = 0; v < CONE_SIDES * 2; v++) {
      const [px, , pz] = d.positions.slice(v * 3, v * 3 + 3);
      const [nx, ny, nz] = d.normals.slice(v * 3, v * 3 + 3);
      expect(Math.hypot(nx!, ny!, nz!)).toBeCloseTo(1, 5);
      expect(nx! * (px! - 10) + nz! * (pz! + 4)).toBeGreaterThan(0);
      expect(ny).toBeGreaterThan(0);
    }
  });

  it("sem facho (cone 0) não gera cone; halo continua", () => {
    expect(coneData([lamp({ cone: 0 })]).positions.length).toBe(0);
    expect(haloData([lamp({ cone: 0 })]).positions.length).toBe(12);
  });

  it("distâncias: facho mais curto no Baixo, halo até onde se vê", () => {
    expect(glowRanges("low", 450)).toEqual({ halo: 450, cone: 70 });
    expect(glowRanges("high", 1000).cone).toBeGreaterThan(glowRanges("medium", 700).cone);
    expect(glowRanges("ultra", 1400).halo).toBe(900);
  });
});
