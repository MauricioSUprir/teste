import { afterEach, describe, expect, it, vi } from "vitest";
import { Haptics, JOLT_MIN, hapticTarget, pulseFor, shouldPlay } from "../../src/platform/haptics";

describe("vibração: força de cada pancada (v0.12.1)", () => {
  it("batida leve não vibra; batida forte vibra mais forte e por mais tempo", () => {
    expect(pulseFor({ kind: "batida", jolt: 2 })).toBeNull();
    expect(pulseFor({ kind: "batida", jolt: JOLT_MIN - 0.01 })).toBeNull();
    const leve = pulseFor({ kind: "batida", jolt: 5 })!;
    const forte = pulseFor({ kind: "batida", jolt: 14 })!;
    expect(forte.strong).toBeGreaterThan(leve.strong);
    expect(forte.ms).toBeGreaterThan(leve.ms);
    const enorme = pulseFor({ kind: "batida", jolt: 80 })!;
    expect(enorme.strong).toBe(1);
    expect(enorme.ms).toBeLessThanOrEqual(350);
  });

  it("dano: soco vibra menos que tiro, que vibra menos que explosão; dano zero não vibra", () => {
    expect(pulseFor({ kind: "dano", amount: 0 })).toBeNull();
    const soco = pulseFor({ kind: "dano", amount: 7 })!;
    const tiro = pulseFor({ kind: "dano", amount: 18 })!;
    const explosao = pulseFor({ kind: "dano", amount: 500 })!;
    expect(tiro.strong).toBeGreaterThan(soco.strong);
    expect(explosao.strong).toBeGreaterThan(tiro.strong);
    for (const p of [soco, tiro, explosao]) {
      expect(p.strong).toBeGreaterThanOrEqual(0);
      expect(p.strong).toBeLessThanOrEqual(1);
      expect(p.weak).toBeLessThanOrEqual(1);
      expect(p.ms).toBeGreaterThanOrEqual(70);
    }
  });
});

describe("vibração: em qual aparelho", () => {
  it("controle, se foi o último a ser mexido; celular de toque; teclado não vibra", () => {
    expect(hapticTarget("gamepad", true, false)).toBe("controle");
    expect(hapticTarget("gamepad", true, true)).toBe("controle"); // celular com controle Bluetooth
    expect(hapticTarget("touch", true, true)).toBe("celular");
    expect(hapticTarget("keyboard", false, true)).toBe("celular"); // celular antes do primeiro toque nos botões
    expect(hapticTarget("keyboard", true, false)).toBeNull(); // PC no teclado: o controle parado não vibra
    expect(hapticTarget("gamepad", false, false)).toBeNull(); // controle desconectado
  });

  it("um pulso mais fraco durante outro mais forte é ignorado; um mais forte passa por cima", () => {
    const playing = { until: 1000, strong: 0.8 };
    expect(shouldPlay(900, playing, { strong: 0.5, weak: 1, ms: 100 })).toBe(false);
    expect(shouldPlay(900, playing, { strong: 1, weak: 1, ms: 100 })).toBe(true);
    expect(shouldPlay(1000, playing, { strong: 0.2, weak: 1, ms: 100 })).toBe(true);
    expect(shouldPlay(0, null, { strong: 0.2, weak: 1, ms: 100 })).toBe(true);
  });
});

describe("vibração: comandos mandados ao navegador", () => {
  afterEach(() => vi.unstubAllGlobals());

  const fakePad = () => {
    const effects: Array<{ type: string; p: Record<string, number> }> = [];
    const pad = {
      connected: true,
      vibrationActuator: { playEffect: (type: string, p: Record<string, number>) => (effects.push({ type, p }), Promise.resolve("complete")) },
    };
    return { pad, effects };
  };

  it("no controle: efeito dual-rumble com motor forte, fraco e duração", () => {
    const { pad, effects } = fakePad();
    vi.stubGlobal("navigator", { getGamepads: () => [null, pad] });
    let t = 0;
    const h = new Haptics(() => "gamepad", false, () => t);
    h.play({ kind: "batida", jolt: 12 });
    expect(effects).toHaveLength(1);
    expect(effects[0]!.type).toBe("dual-rumble");
    expect(effects[0]!.p.strongMagnitude).toBeGreaterThan(0.6);
    expect(effects[0]!.p.duration).toBeGreaterThan(200);
    // o dano da mesma batida, mais fraco, chega junto: não vibra de novo
    h.play({ kind: "dano", amount: 5 });
    expect(effects).toHaveLength(1);
    t = 1000;
    h.play({ kind: "dano", amount: 5 });
    expect(effects).toHaveLength(2);
    expect(h.log.map((e) => e.to)).toEqual(["controle", "controle"]);
  });

  it("controle do Firefox (hapticActuators.pulse)", () => {
    const pulses: number[][] = [];
    const pad = { connected: true, hapticActuators: [{ pulse: (v: number, ms: number) => (pulses.push([v, ms]), Promise.resolve(true)) }] };
    vi.stubGlobal("navigator", { getGamepads: () => [pad] });
    new Haptics(() => "gamepad", false, () => 0).play({ kind: "dano", amount: 20 });
    expect(pulses).toHaveLength(1);
    expect(pulses[0]![0]).toBeGreaterThan(0);
  });

  it("no celular: navigator.vibrate com a duração; desligado nas configurações, não vibra", () => {
    const calls: unknown[] = [];
    vi.stubGlobal("navigator", { getGamepads: () => [], vibrate: (p: unknown) => (calls.push(p), true) });
    let t = 0;
    const h = new Haptics(() => "touch", true, () => t);
    h.play({ kind: "dano", amount: 18 });
    expect(calls).toHaveLength(1);
    expect(calls[0]).toBeGreaterThanOrEqual(40);
    h.enabled = false;
    t = 5000;
    h.play({ kind: "dano", amount: 18 });
    expect(calls).toHaveLength(1);
  });

  it("navegador sem vibração (Safari do iPhone): não quebra e registra que não mandou", () => {
    vi.stubGlobal("navigator", { getGamepads: () => [] });
    const h = new Haptics(() => "touch", true, () => 0);
    expect(() => h.play({ kind: "batida", jolt: 10 })).not.toThrow();
    expect(h.log[0]?.sent).toBe(false);
  });
});
