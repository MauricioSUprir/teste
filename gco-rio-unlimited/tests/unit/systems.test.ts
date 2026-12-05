import { describe, expect, it } from "vitest";
import { applyDeadzone, combineMove, keyboardMove } from "../../src/platform/input/bindings";
import { classifyGpu } from "../../src/platform/capabilities";
import { PROFILES, QUALITY_LEVELS, minRenderScaleFor, pickDefaultQuality, pixelRatioCap } from "../../src/render/quality";
import { DynamicResolution } from "../../src/render/DynamicResolution";
import { sunForHour } from "../../src/render/sun";
import { type Interactable, pickInteractable } from "../../src/interaction/Interaction";
import { FrameStats } from "../../src/debug/FrameStats";

describe("entrada", () => {
  it("zona morta zera e reescala", () => {
    expect(applyDeadzone({ x: 0.1, y: 0 }, 0.2)).toEqual({ x: 0, y: 0 });
    const v = applyDeadzone({ x: 1, y: 0 }, 0.2);
    expect(v.x).toBeCloseTo(1);
    const half = applyDeadzone({ x: 0.6, y: 0 }, 0.2);
    expect(half.x).toBeCloseTo(0.5);
  });

  it("diagonal no teclado não fica mais rápida", () => {
    const m = keyboardMove(["KeyW", "KeyD"]);
    expect(Math.hypot(m.x, m.y)).toBeCloseTo(1);
    expect(keyboardMove(["KeyW", "ArrowUp"])).toEqual({ x: 0, y: 1 });
    expect(keyboardMove(["KeyW", "KeyS"])).toEqual({ x: 0, y: 0 });
  });

  it("combinação de fontes é limitada ao círculo unitário", () => {
    const m = combineMove({ x: 1, y: 0 }, { x: 1, y: 1 });
    expect(Math.hypot(m.x, m.y)).toBeCloseTo(1);
  });
});

describe("aparelho e qualidade", () => {
  it("classifica GPUs comuns", () => {
    expect(classifyGpu("ANGLE (NVIDIA, NVIDIA GeForce GTX 1650 Direct3D11)")).toBe("dedicated");
    expect(classifyGpu("ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11)")).toBe("integrated");
    expect(classifyGpu("Adreno (TM) 610")).toBe("mobile");
    expect(classifyGpu("Mali-G57 MC2")).toBe("mobile");
    expect(classifyGpu("ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)))")).toBe("software");
    expect(classifyGpu("")).toBe("unknown");
  });

  it("escolhe o perfil inicial pelo aparelho", () => {
    expect(pickDefaultQuality({ isMobile: true, gpuClass: "mobile", deviceMemoryGB: 4 })).toBe("low");
    expect(pickDefaultQuality({ isMobile: true, gpuClass: "mobile", deviceMemoryGB: 8 })).toBe("medium");
    expect(pickDefaultQuality({ isMobile: false, gpuClass: "integrated", deviceMemoryGB: 8 })).toBe("medium");
    expect(pickDefaultQuality({ isMobile: false, gpuClass: "dedicated", deviceMemoryGB: 16 })).toBe("high");
    expect(pickDefaultQuality({ isMobile: false, gpuClass: "software", deviceMemoryGB: null })).toBe("low");
  });

  it("iPhone (sem informar memória) fica no Médio", () => {
    expect(pickDefaultQuality({ isMobile: true, gpuClass: "mobile", deviceMemoryGB: null, gpuRenderer: "Apple GPU" })).toBe("medium");
    expect(pickDefaultQuality({ isMobile: true, gpuClass: "mobile", deviceMemoryGB: null, gpuRenderer: "Mali-G57" })).toBe("low");
  });

  it("celular renderiza com densidade suficiente para a tela não ficar borrada", () => {
    for (const l of QUALITY_LEVELS) {
      const p = PROFILES[l];
      expect(pixelRatioCap(p, false)).toBe(p.maxPixelRatio);
      expect(pixelRatioCap(p, true)).toBeGreaterThanOrEqual(1.5);
      // pior caso (resolução dinâmica no mínimo) ainda acima de 1 pixel por ponto
      expect(pixelRatioCap(p, true) * minRenderScaleFor(p, true)).toBeGreaterThan(1.1);
      expect(minRenderScaleFor(p, false)).toBe(p.minRenderScale);
    }
  });

  it("perfis crescem em custo do Baixo ao Ultra", () => {
    const order = QUALITY_LEVELS.slice(0, 4).map((l) => PROFILES[l]);
    for (let i = 1; i < order.length; i++) {
      expect(order[i]!.shadowMapSize).toBeGreaterThanOrEqual(order[i - 1]!.shadowMapSize);
      expect(order[i]!.viewDistance).toBeGreaterThan(order[i - 1]!.viewDistance);
      expect(order[i]!.shadowCascades).toBeGreaterThanOrEqual(order[i - 1]!.shadowCascades);
    }
  });

  it("resolução dinâmica reduz com quadros lentos e volta com folga", () => {
    const d = new DynamicResolution(60, 0.6, 1);
    for (let i = 0; i < 400; i++) d.update(40, 1 / 25);
    expect(d.scale).toBeCloseTo(0.6);
    for (let i = 0; i < 1500; i++) d.update(8, 1 / 120); // sobe devagar: 1 passo a cada 0,75 s
    expect(d.scale).toBeCloseTo(1);
  });
});

describe("sol", () => {
  it("meio-dia alto, noite abaixo do horizonte", () => {
    expect(sunForHour(12).elevation).toBeGreaterThan(1);
    expect(sunForHour(12).dayFactor).toBeCloseTo(1);
    expect(sunForHour(0).elevation).toBeLessThan(0);
    expect(sunForHour(0).dayFactor).toBe(0);
    const d = sunForHour(9).direction;
    expect(Math.hypot(d.x, d.y, d.z)).toBeCloseTo(1);
    expect(d.y).toBeLessThan(0); // de dia a luz vem de cima
  });

  it("o sol passa sobre o mar (ilumina as fachadas da orla) e se põe na ponta -X", () => {
    // luz com componente Z positiva = vem do mar em direção à cidade
    for (const h of [10, 12, 15]) expect(sunForHour(h).direction.z).toBeGreaterThan(0);
    expect(sunForHour(17.5).direction.x).toBeGreaterThan(0.8); // luz indo para +X: sol baixo em -X
    expect(sunForHour(6.5).direction.x).toBeLessThan(-0.8); // amanhecer em +X
  });
});

describe("interação", () => {
  const item = (id: string, x: number, z: number, prompt: string | null = "usar"): Interactable => ({
    id,
    position: { x, y: 0, z },
    radius: 3,
    getPrompt: () => prompt,
    interact: () => "ok",
  });

  it("escolhe o mais próximo à frente, dentro do raio", () => {
    const list = [item("longe", 0, 2.9), item("perto", 0, 1.5), item("atras", 0, -1)];
    expect(pickInteractable(list, { x: 0, y: 0, z: 0 }, { x: 0, z: 1 })?.id).toBe("perto");
  });

  it("ignora o que está fora do raio, atrás ou indisponível", () => {
    expect(pickInteractable([item("a", 0, 5)], { x: 0, y: 0, z: 0 }, { x: 0, z: 1 })).toBeNull();
    expect(pickInteractable([item("a", 0, -2)], { x: 0, y: 0, z: 0 }, { x: 0, z: 1 })).toBeNull();
    expect(pickInteractable([item("a", 0, 1, null)], { x: 0, y: 0, z: 0 }, { x: 0, z: 1 })).toBeNull();
  });

  it("prioridade ganha de um alvo comum no mesmo lugar (fala da missão no balcão)", () => {
    const missao: Interactable = { ...item("missao", 0, 1.6), priority: 1 };
    expect(pickInteractable([item("balcao", 0, 1.2), missao], { x: 0, y: 0, z: 0 }, { x: 0, z: 1 })?.id).toBe("missao");
    // fora do raio a prioridade não vale
    expect(pickInteractable([{ ...item("missao", 0, 5), priority: 3 }], { x: 0, y: 0, z: 0 }, { x: 0, z: 1 })).toBeNull();
  });
});

describe("estatísticas de quadro", () => {
  it("calcula média, p95 e 1% piores", () => {
    const s = new FrameStats(100);
    for (let i = 0; i < 99; i++) s.push(10);
    s.push(100);
    const r = s.summary();
    expect(r.frames).toBe(100);
    expect(r.avgFps).toBeCloseTo(1000 / 10.9, 1);
    expect(r.p95Ms).toBe(10);
    expect(r.low1Fps).toBeCloseTo(10);
  });
});
