import { describe, expect, it } from "vitest";
import { ShaderStore } from "@babylonjs/core/Engines/shaderStore";
import { WAVE_MAIN, seaOffsetAt } from "../../src/render/weatherMaterials";
import { SAND_PROFILE, sandHeightAt, sandHeightGlsl } from "../../src/world/orla/layout";
import { WATER_Y } from "../../src/world/orla/sea";
import { patchSsrFloorOnly } from "../../src/render/ssrPatch";
import { SHORE_SHIFT } from "../../src/world/orla/praia";

/** Maior altura de onda num ponto ao longo de 60 s. */
function peak(x: number, z: number, wind: number): number {
  let m = 0;
  for (let t = 0; t < 60; t += 0.1) m = Math.max(m, Math.abs(seaOffsetAt(x, z, t, wind).dy));
  return m;
}

describe("ondas do mar (mesma conta do shader)", () => {
  it("mar aberto tem ondas maiores que a beira da praia", () => {
    expect(peak(0, -200, 0.25)).toBeGreaterThan(peak(0, -52 + SHORE_SHIFT, 0.25) * 4);
  });
  it("vento forte (ressaca) levanta o mar; altura fica dentro do limite", () => {
    const calm = peak(30, -220, 0.25);
    const storm = peak(30, -220, 1);
    expect(storm).toBeGreaterThan(calm * 1.6);
    expect(storm).toBeLessThan(1.3);
  });
  it("vai e vem: a linha d'água anda alguns metros na areia, sem sair da faixa molhada", () => {
    // onde a água encontra a areia em cada instante (busca de 1 cm em 1 cm)
    const shoreline = (x: number, t: number, wind: number) => {
      let z = -40 + SHORE_SHIFT;
      while (z > -90 + SHORE_SHIFT && WATER_Y + seaOffsetAt(x, z, t, wind).dy < sandHeightAt(z)) z -= 0.01;
      return z;
    };
    for (const wind of [0.1, 0.5, 1]) {
      let lo = 0;
      let hi = -100;
      for (let t = 0; t < 40; t += 0.25) {
        const z = shoreline(12, t, wind);
        lo = Math.min(lo, z);
        hi = Math.max(hi, z);
      }
      expect(hi - lo).toBeGreaterThan(2);
      // ressaca (vento 1) chega a ~13 m; mar calmo, 5 a 7 m
      expect(hi - lo).toBeLessThan(wind < 0.6 ? 9 : 14);
      // a areia molhada vai de -43,5 (começa) a -48,5 (toda escura), 30 m mais longe na praia maior
      expect(hi).toBeLessThan(-43.5 + SHORE_SHIFT);
      expect(lo).toBeGreaterThan(-62 + SHORE_SHIFT);
    }
  });
  it("o shader amansa as ondas no mesmo lugar que a CPU (praia maior: 30 m mais longe)", () => {
    expect(WAVE_MAIN).toContain(`smoothstep(${(-130 + SHORE_SHIFT).toFixed(1)},${(-56 + SHORE_SHIFT).toFixed(1)},gcoP.y)`);
    expect(WAVE_MAIN).toContain(`gcoP-vec2(0.0,${SHORE_SHIFT.toFixed(1)})`);
    expect(WAVE_MAIN).not.toContain("smoothstep(-130.0,-56.0");
  });
  it("o shader usa o mesmo perfil de areia da física", () => {
    const glsl = sandHeightGlsl();
    for (const v of Object.values(SAND_PROFILE)) expect(glsl).toContain(Math.abs(v).toFixed(4));
    // reproduz a função GLSL em JS e compara ponto a ponto
    const js = glsl
      .replace("float gcoSandH(float z)", "(z)=>")
      .replace(/pow\(/g, "Math.pow(")
      .replace(/(\d)\.0\b/g, "$1");
    const fn = new Function(`return ${js}`)() as (z: number) => number;
    for (let z = 5; z > -120; z -= 0.7) expect(fn(z)).toBeCloseTo(sandHeightAt(z), 4);
  });
});

describe("reflexos em tela só no chão", () => {
  it("ajusta os três shaders do Babylon, uma vez só", () => {
    expect(patchSsrFloorOnly()).toBe(true);
    const keys = ["screenSpaceReflection2PixelShader", "screenSpaceReflection2BlurPixelShader", "screenSpaceReflection2BlurCombinerPixelShader"];
    for (const k of keys) expect(ShaderStore.ShadersStore[k].split("/*gco*/").length - 1).toBe(1);
    expect(patchSsrFloorOnly()).toBe(true);
    for (const k of keys) expect(ShaderStore.ShadersStore[k].split("/*gco*/").length - 1).toBe(1);
  });
});
