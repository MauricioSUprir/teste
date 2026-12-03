import { describe, expect, it } from "vitest";
import { ShaderStore } from "@babylonjs/core/Engines/shaderStore";
import { seaOffsetAt } from "../../src/render/weatherMaterials";
import { patchSsrFloorOnly } from "../../src/render/ssrPatch";

/** Maior altura de onda num ponto ao longo de 60 s. */
function peak(x: number, z: number, wind: number): number {
  let m = 0;
  for (let t = 0; t < 60; t += 0.1) m = Math.max(m, Math.abs(seaOffsetAt(x, z, t, wind).dy));
  return m;
}

describe("ondas do mar (mesma conta do shader)", () => {
  it("mar aberto tem ondas maiores que a beira da praia", () => {
    expect(peak(0, -200, 0.25)).toBeGreaterThan(peak(0, -52, 0.25) * 4);
  });
  it("vento forte (ressaca) levanta o mar; altura fica dentro do limite", () => {
    const calm = peak(30, -220, 0.25);
    const storm = peak(30, -220, 1);
    expect(storm).toBeGreaterThan(calm * 1.6);
    expect(storm).toBeLessThan(1.3);
  });
  it("na arrebentação a onda não passa da faixa de espuma (que fica 6 cm acima)", () => {
    expect(peak(0, -52, 1)).toBeLessThan(0.06);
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
