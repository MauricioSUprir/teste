import { describe, expect, it } from "vitest";
import { MovingSource, distanceCutoff, distanceGain, dopplerCents, panFor } from "../../src/audio/vehicleAudio";

describe("som dos veículos: posição de quem ouve", () => {
  it("lado esquerdo/direito pela direção da câmera", () => {
    // olhando para +z (yaw 0): +x fica à direita
    expect(panFor({ x: 0, z: 0, yaw: 0 }, 10, 0)).toBeGreaterThan(0.8);
    expect(panFor({ x: 0, z: 0, yaw: 0 }, -10, 0)).toBeLessThan(-0.8);
    expect(Math.abs(panFor({ x: 0, z: 0, yaw: 0 }, 0, 10))).toBeLessThan(1e-9);
    // virado para +x (yaw π/2): o que está em −z fica à direita
    expect(panFor({ x: 0, z: 0, yaw: Math.PI / 2 }, 0, -10)).toBeGreaterThan(0.8);
    // em cima de quem ouve: no meio
    expect(panFor({ x: 3, z: 3, yaw: 1 }, 3.1, 3)).toBe(0);
  });

  it("Doppler: tom sobe chegando e cai indo embora (80 km/h ≈ 1 semitom)", () => {
    expect(dopplerCents(0)).toBeCloseTo(0, 9);
    const near = dopplerCents(-22);
    const far = dopplerCents(22);
    expect(near).toBeGreaterThan(90);
    expect(far).toBeLessThan(-90);
    expect(near).toBeLessThan(130);
    // limitado mesmo com velocidade absurda (teleporte, quadro longo)
    expect(dopplerCents(-1000)).toBeLessThanOrEqual(320);
  });

  it("mais longe: mais baixo e mais abafado", () => {
    expect(distanceGain(0, 10)).toBe(1);
    expect(distanceGain(10, 10)).toBeCloseTo(0.5, 9);
    expect(distanceGain(100, 10)).toBeLessThan(distanceGain(30, 10));
    expect(distanceCutoff(5)).toBeGreaterThan(distanceCutoff(50));
    expect(distanceCutoff(200)).toBeGreaterThan(300);
  });

  it("velocidade radial a partir da distância (suavizada)", () => {
    const s = new MovingSource();
    let r = 0;
    // aproximando a 20 m/s, 30 quadros por segundo
    for (let i = 0; i < 60; i++) r = s.track(100 - i * (20 / 30), 1 / 30);
    expect(r).toBeCloseTo(-20, 0);
    s.reset();
    expect(s.track(5, 1 / 30)).toBe(0);
  });
});
