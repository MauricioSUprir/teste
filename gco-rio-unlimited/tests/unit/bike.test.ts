import { describe, expect, it } from "vitest";
import { BIKE_LAT, FALL_JOLT, MAX_LEAN, bikeRpm, bikeSteer, fallsOnImpact, leanFor, leanStep, motoSoundRpm, riderFallDamage, uprightAccel } from "../../src/vehicles/bike";

const deg = (r: number) => (r * 180) / Math.PI;

describe("moto: inclinação, guidão, equilíbrio e queda", () => {
  it("reta: não inclina; curva para a direita deita para a direita e vice-versa", () => {
    expect(leanFor(20, 0)).toBe(0);
    // curva de 40 m de raio a 54 km/h: aceleração lateral 5,6 m/s² → ~30°
    const v = 15;
    const w = v / 40;
    expect(deg(leanFor(v, w))).toBeCloseTo(29.8, 0);
    expect(leanFor(v, -w)).toBeCloseTo(-leanFor(v, w), 6);
  });

  it("curva fechada demais: para no limite de ~46°", () => {
    expect(leanFor(20, 1.5)).toBe(MAX_LEAN);
    expect(leanFor(20, -1.5)).toBe(-MAX_LEAN);
    expect(deg(MAX_LEAN)).toBeGreaterThan(44);
    expect(deg(MAX_LEAN)).toBeLessThan(48);
  });

  it("manobrando devagar (guidão todo virado) quase não deita", () => {
    expect(leanFor(0.6, 0.8)).toBe(0);
    expect(Math.abs(deg(leanFor(2, 0.8)))).toBeLessThan(10);
  });

  it("deita e levanta em ~0,25 s, sem passar do ponto", () => {
    let lean = 0;
    const target = 0.5;
    let t = 0;
    let max = 0;
    for (; t < 1; t += 1 / 60) {
      lean = leanStep(lean, target, 1 / 60);
      max = Math.max(max, lean);
      if (lean > target * 0.9) break;
    }
    expect(t).toBeGreaterThan(0.3);
    expect(t).toBeLessThan(0.6);
    expect(max).toBeLessThanOrEqual(target);
  });

  it("guidão: bem virado parado e manobrando, quase reto em alta velocidade", () => {
    expect(deg(bikeSteer(0))).toBeCloseTo(34.4, 0);
    expect(deg(bikeSteer(2))).toBeGreaterThan(20);
    expect(deg(bikeSteer(50 / 3.6))).toBeGreaterThan(3);
    expect(deg(bikeSteer(50 / 3.6))).toBeLessThan(5);
    expect(deg(bikeSteer(150 / 3.6))).toBeLessThan(1);
    expect(bikeSteer(-10)).toBe(bikeSteer(10));
  });

  it("com o guidão todo virado a curva fica no limite do pneu, e a moto deita ~40°, sem passar do máximo", () => {
    for (const kmh of [30, 50, 80, 120]) {
      const v = kmh / 3.6;
      const L = 1.35;
      const yawRate = (v * Math.tan(bikeSteer(v, L))) / L;
      const lat = v * yawRate;
      expect(lat).toBeLessThanOrEqual(BIKE_LAT + 1e-6);
      expect(lat).toBeGreaterThan(BIKE_LAT * 0.97);
      const lean = deg(leanFor(v, yawRate));
      expect(lean).toBeGreaterThan(38);
      expect(lean).toBeLessThan(deg(MAX_LEAN));
    }
  });

  it("equilíbrio: o corpo volta a ficar de pé sem balançar, mesmo com a gravidade puxando para tombar", () => {
    // pêndulo invertido: o centro de massa a 0,6 m do chão puxa a moto para o lado (g/h · sen θ)
    for (const start of [0.3, -0.25]) {
      let roll = start;
      let rate = 0;
      let overshoot = 0;
      const dt = 1 / 60;
      for (let t = 0; t < 2; t += dt) {
        const acc = uprightAccel(roll, rate) + (9.81 / 0.6) * Math.sin(roll);
        rate += acc * dt;
        roll += rate * dt;
        if (Math.sign(roll) !== Math.sign(start)) overshoot = Math.max(overshoot, Math.abs(roll));
      }
      expect(Math.abs(roll)).toBeLessThan(0.01);
      expect(overshoot).toBeLessThan(0.05);
    }
  });

  it("queda: batida forte derruba, esbarrão não; o dano no piloto cresce com o tranco", () => {
    expect(fallsOnImpact(3)).toBe(false);
    expect(fallsOnImpact(FALL_JOLT - 0.1)).toBe(false);
    expect(fallsOnImpact(FALL_JOLT)).toBe(true);
    // muro a ~25 km/h, ~55 km/h e ~100 km/h
    expect(riderFallDamage(7)).toBeCloseTo(18, 0);
    expect(riderFallDamage(15)).toBeCloseTo(66, 0);
    expect(riderFallDamage(28)).toBe(90);
    expect(riderFallDamage(1)).toBe(5);
    for (let j = 1; j < 30; j++) expect(riderFallDamage(j + 1)).toBeGreaterThanOrEqual(riderFallDamage(j));
  });

  it("motor da moto gira mais alto que o do carro", () => {
    expect(bikeRpm(850)).toBeCloseTo(1100, 6);
    expect(bikeRpm(6250)).toBeCloseTo(10000, 6);
  });

  it("som: a Faísca ronca grave, a Ventania grita mais alto que um carro", () => {
    expect(motoSoundRpm(850, "rua")).toBeCloseTo(650, 6);
    expect(motoSoundRpm(6250, "rua")).toBeLessThan(4000);
    expect(motoSoundRpm(850, "esporte")).toBeCloseTo(900, 6);
    expect(motoSoundRpm(6250, "esporte")).toBeGreaterThan(6250);
    for (let r = 850; r < 6250; r += 500) {
      expect(motoSoundRpm(r + 100, "rua")).toBeGreaterThan(motoSoundRpm(r, "rua"));
      expect(motoSoundRpm(r, "esporte")).toBeGreaterThan(motoSoundRpm(r, "rua"));
    }
  });
});
