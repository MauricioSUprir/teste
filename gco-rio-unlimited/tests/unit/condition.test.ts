import { describe, expect, it } from "vitest";
import {
  BULLET_DAMAGE,
  FIRE_SECONDS,
  FUEL_PRICE,
  IMPACT_FREE,
  MIN_REPAIR,
  applyImpact,
  burnFuel,
  burnStep,
  carState,
  enginePower,
  fuelUse,
  impactDamage,
  newCondition,
  refuel,
  refuelQuote,
  repair,
  repairPrice,
} from "../../src/vehicles/condition";

describe("estado do carro: batidas (v0.11.1)", () => {
  it("encostar não estraga; bater forte estraga mais que duas batidas fracas", () => {
    expect(impactDamage(IMPACT_FREE)).toBe(0);
    expect(impactDamage(1)).toBe(0);
    const at30 = impactDamage(30 / 3.6);
    const at60 = impactDamage(60 / 3.6);
    expect(at30).toBeGreaterThan(5);
    expect(at60).toBeGreaterThan(2 * at30);
  });

  it("lataria mais forte (v0.12.1): batida a 100 km/h num carro parado tira uns 20 pontos; 40 tiros para pegar fogo", () => {
    // o tranco medido nessa batida no jogo foi de uns 12 m/s (o carro parado é empurrado)
    const d = impactDamage(12.2);
    expect(d).toBeGreaterThan(15);
    expect(d).toBeLessThan(22);
    const c = newCondition();
    for (let i = 0; i < 4; i++) applyImpact(c, 12.2);
    expect(carState(c)).not.toBe("fogo"); // quatro batidas dessas: amassado e soltando fumaça, mas inteiro
    const shots = newCondition();
    let n = 0;
    while (carState(shots) !== "fogo" && n < 100) {
      shots.health = Math.max(0, shots.health - BULLET_DAMAGE);
      n++;
    }
    expect(n).toBe(40);
  });

  it("passa por amassado, fumaça e fogo, e explode depois de alguns segundos", () => {
    const c = newCondition();
    expect(carState(c)).toBe("inteiro");
    // batidas a 40 km/h até pegar fogo
    const seen: string[] = [];
    for (let i = 0; i < 20 && carState(c) !== "fogo"; i++) seen.push(applyImpact(c, 40 / 3.6));
    expect(seen).toContain("amassado");
    expect(seen).toContain("fumaca");
    expect(carState(c)).toBe("fogo");
    // não explode na hora: dá tempo de sair
    let exploded = false;
    let t = 0;
    while (!exploded && t < 30) {
      exploded = burnStep(c, 0.1);
      t += 0.1;
    }
    expect(exploded).toBe(true);
    expect(t).toBeGreaterThanOrEqual(FIRE_SECONDS - 0.11);
    expect(carState(c)).toBe("destruido");
    // destruído não muda mais e não anda
    expect(applyImpact(c, 50)).toBe("destruido");
    expect(enginePower(c)).toBe(0);
    expect(burnStep(c, 1)).toBe(false);
  });

  it("o motor perde força soltando fumaça e para pegando fogo", () => {
    const c = newCondition();
    expect(enginePower(c)).toBe(1);
    c.health = 50;
    expect(enginePower(c)).toBe(1);
    c.health = 20;
    expect(enginePower(c)).toBeGreaterThan(0.55);
    expect(enginePower(c)).toBeLessThan(1);
    c.health = 0;
    expect(enginePower(c)).toBe(0);
  });
});

describe("gasolina (v0.11.1)", () => {
  it("acelerando gasta mais que parado; o tanque cheio dura uns 20 minutos dirigindo", () => {
    expect(fuelUse(1, 5000, 1)).toBeGreaterThan(5 * fuelUse(0, 850, 1));
    const c = newCondition(45);
    // dirigindo pela cidade: metade do tempo acelerando, giro médio
    let t = 0;
    while (c.fuel > 0 && t < 3600) {
      burnFuel(c, t % 10 < 5 ? 0.9 : 0.1, 3200, 1);
      t++;
    }
    expect(t / 60).toBeGreaterThan(18);
    expect(t / 60).toBeLessThan(40);
  });

  it("sem gasolina o motor morre (o carro anda no embalo)", () => {
    const c = newCondition(45, 0.001);
    let ended = false;
    for (let i = 0; i < 100 && !ended; i++) ended = burnFuel(c, 1, 6000, 0.5);
    expect(ended).toBe(true);
    expect(c.fuel).toBe(0);
    expect(enginePower(c)).toBe(0);
    // e não "acaba" de novo
    expect(burnFuel(c, 1, 6000, 1)).toBe(false);
  });

  it("abastecer: enche com dinheiro bastante; com pouco, põe o que dá e não cobra a mais", () => {
    const c = newCondition(45, 0.2);
    const q = refuelQuote(c);
    expect(q.liters).toBeCloseTo(36, 5);
    expect(q.price).toBe(Math.ceil(36 * FUEL_PRICE));
    const full = refuel(c, 1000);
    expect(full.paid).toBe(q.price);
    expect(c.fuel).toBe(45);
    // tanque cheio: nada a fazer
    expect(refuel(c, 1000)).toEqual({ liters: 0, paid: 0 });
    const d = newCondition(45, 0);
    const some = refuel(d, 50);
    expect(some.paid).toBeLessThanOrEqual(50);
    expect(some.liters).toBeGreaterThan(7);
    expect(d.fuel).toBeCloseTo(some.liters, 5);
    expect(refuel(newCondition(45, 0), 0)).toEqual({ liters: 0, paid: 0 });
  });
});

describe("oficina (v0.11.1)", () => {
  it("conserto proporcional ao estrago, com mínimo; destruído não tem conserto", () => {
    const c = newCondition();
    expect(repairPrice(c)).toBe(0);
    c.health = 97;
    expect(repairPrice(c)).toBe(MIN_REPAIR);
    c.health = 40;
    expect(repairPrice(c)).toBeGreaterThan(MIN_REPAIR);
    c.health = 0;
    c.wrecked = true;
    expect(repairPrice(c)).toBeNull();
    repair(c);
    expect(carState(c)).toBe("inteiro");
    expect(c.burning).toBe(0);
  });
});
