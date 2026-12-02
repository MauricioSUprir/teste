import { describe, expect, it, vi } from "vitest";
import { EventBus } from "../../src/core/EventBus";
import { clamp, createRng, damp, dampAngle, wrapAngle } from "../../src/core/math";
import { DEFAULT_SETTINGS, sanitizeSettings } from "../../src/core/settings";

describe("EventBus", () => {
  interface Ev {
    ping: { n: number };
    other: { s: string };
  }

  it("entrega o evento aos inscritos e permite cancelar", () => {
    const bus = new EventBus<Ev>();
    const h = vi.fn();
    const off = bus.on("ping", h);
    bus.emit("ping", { n: 1 });
    off();
    bus.emit("ping", { n: 2 });
    expect(h).toHaveBeenCalledTimes(1);
    expect(h).toHaveBeenCalledWith({ n: 1 });
  });

  it("tolera desinscrição durante a emissão", () => {
    const bus = new EventBus<Ev>();
    const calls: string[] = [];
    const offA = bus.on("ping", () => {
      calls.push("a");
      offA();
    });
    bus.on("ping", () => calls.push("b"));
    bus.emit("ping", { n: 0 });
    bus.emit("ping", { n: 0 });
    expect(calls).toEqual(["a", "b", "b"]);
  });
});

describe("math", () => {
  it("clamp e damp", () => {
    expect(clamp(5, 0, 1)).toBe(1);
    expect(clamp(-5, 0, 1)).toBe(0);
    expect(damp(0, 10, 1000, 1)).toBeCloseTo(10, 5);
    expect(damp(0, 10, 0, 1)).toBe(0);
  });

  it("wrapAngle e dampAngle seguem o caminho mais curto", () => {
    expect(wrapAngle(3 * Math.PI)).toBeCloseTo(Math.PI, 6);
    expect(wrapAngle(-Math.PI / 2)).toBeCloseTo(-Math.PI / 2, 6);
    // de 170° para -170°: deve passar por 180°, não por 0°
    const a = dampAngle((170 * Math.PI) / 180, (-170 * Math.PI) / 180, 5, 0.05);
    expect(a).toBeGreaterThan((170 * Math.PI) / 180);
  });

  it("RNG é determinístico para a mesma semente", () => {
    const a = createRng(42);
    const b = createRng(42);
    const seqA = Array.from({ length: 5 }, () => a.next());
    const seqB = Array.from({ length: 5 }, () => b.next());
    expect(seqA).toEqual(seqB);
    for (const v of seqA) expect(v).toBeGreaterThanOrEqual(0), expect(v).toBeLessThan(1);
    const r = createRng(1);
    for (let i = 0; i < 100; i++) {
      const n = r.int(3, 5);
      expect(n).toBeGreaterThanOrEqual(3);
      expect(n).toBeLessThanOrEqual(5);
    }
  });
});

describe("settings", () => {
  it("dados ausentes ou corrompidos viram padrão", () => {
    expect(sanitizeSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(sanitizeSettings("lixo")).toEqual(DEFAULT_SETTINGS);
    expect(sanitizeSettings({ quality: "ultra-mega", volume: "alto" })).toEqual(DEFAULT_SETTINGS);
  });

  it("valores válidos são mantidos e limitados", () => {
    const s = sanitizeSettings({ quality: "high", volume: 7, renderScale: 0.1, invertY: true, cameraMode: "first" });
    expect(s.quality).toBe("high");
    expect(s.volume).toBe(1);
    expect(s.renderScale).toBe(0.5);
    expect(s.invertY).toBe(true);
    expect(s.cameraMode).toBe("first");
  });
});

describe("assetUrl (selo de versão para cache longo)", async () => {
  const { assetUrl } = await import("../../src/core/assets");
  const { createHash } = await import("node:crypto");
  const { readFileSync } = await import("node:fs");

  it("carimba arquivos de public/ com o hash do conteúdo", () => {
    const file = "textures/1k/areia_diff.webp";
    const hash = createHash("sha256").update(readFileSync(`public/${file}`)).digest("hex").slice(0, 10);
    expect(assetUrl(file)).toBe(`./${file}?v=${hash}`);
    expect(assetUrl(`./${file}`)).toBe(`./${file}?v=${hash}`);
  });

  it("cobre vídeo de abertura e logo", () => {
    expect(assetUrl("intro/abertura-720.mp4")).toMatch(/^\.\/intro\/abertura-720\.mp4\?v=[0-9a-f]{10}$/);
    expect(assetUrl("marca/gco-logo.webp")).toMatch(/\?v=[0-9a-f]{10}$/);
  });

  it("deixa sem selo o que não está em public/", () => {
    expect(assetUrl("textures/1k/nao-existe.webp")).toBe("./textures/1k/nao-existe.webp");
  });
});
