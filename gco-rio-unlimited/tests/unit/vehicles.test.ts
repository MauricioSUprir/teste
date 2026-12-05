import { describe, expect, it } from "vitest";
import { AMBULANCE, CAR_SPECS, CITY_CARS, VAN, profileAt } from "../../src/vehicles/specs";
import { ambulancePhase } from "../../src/vehicles/ambulance";
import { engineForce, gearAndRpm, maxSteer, reverseForce, suspensionFor, suspensionForce, tireForces } from "../../src/vehicles/dynamics";

describe("física do carro (funções puras)", () => {
  const spec = CAR_SPECS[1]!;
  const susp = suspensionFor(spec);

  it("suspensão: em repouso sustenta 1/4 do peso e nunca puxa para baixo", () => {
    expect(suspensionForce(susp.rest, 0, susp)).toBeCloseTo((spec.mass * 9.81) / 4, 0);
    expect(suspensionForce(0, -5, susp)).toBe(0);
    expect(suspensionForce(susp.rest, -10, susp)).toBe(0);
    expect(susp.rest).toBeGreaterThan(0.05);
    expect(susp.rest).toBeLessThan(0.15);
  });

  it("pneu: força lateral contra a derrapagem, limitada pelo atrito", () => {
    const fz = 3000;
    const f = tireForces({ vLong: 15, vLat: 1, fz, drive: 0, brake: 0, mu: 1 });
    expect(f.fy).toBeLessThan(0);
    const sat = tireForces({ vLong: 15, vLat: 10, fz, drive: 5000, brake: 0, mu: 1 });
    expect(Math.hypot(sat.fx, sat.fy)).toBeLessThanOrEqual(fz + 1e-6);
    // parado, o freio não faz o carro tremer (força proporcional à velocidade)
    const still = tireForces({ vLong: 0.01, vLat: 0, fz, drive: 0, brake: 8000, mu: 1 });
    expect(Math.abs(still.fx)).toBeLessThan(300);
    // freio de mão: menos aderência lateral (o carro traseiro escorrega)
    const lock = tireForces({ vLong: 15, vLat: 2, fz, drive: 0, brake: 0, mu: 1, locked: true });
    expect(Math.abs(lock.fy)).toBeLessThan(Math.abs(tireForces({ vLong: 15, vLat: 2, fz, drive: 0, brake: 0, mu: 1 }).fy));
  });

  it("motor: limitado pela potência e zera na velocidade máxima; ré é limitada", () => {
    expect(engineForce(spec, 1, 30)).toBeLessThan(engineForce(spec, 1, 10));
    expect(engineForce(spec, 1, spec.topSpeed + 1)).toBe(0);
    expect(engineForce(spec, 0, 10)).toBe(0);
    expect(reverseForce(spec, 1, 0)).toBeLessThan(0);
    expect(Math.abs(reverseForce(spec, 1, 9))).toBe(0);
    // viatura com reforço: mais força em alta e passa um pouco da velocidade máxima normal
    expect(engineForce(spec, 1, 30, 1.4, 1.1)).toBeGreaterThan(engineForce(spec, 1, 30) * 1.3);
    expect(engineForce(spec, 1, spec.topSpeed + 1, 1.4, 1.1)).toBeGreaterThan(0);
    // em baixa, a aderência do pneu limita igual
    expect(engineForce(spec, 1, 0, 1.4, 1.1)).toBe(engineForce(spec, 1, 0));
  });

  it("direção: esterça menos em alta velocidade", () => {
    expect(maxSteer(0)).toBeGreaterThan(0.5);
    expect(maxSteer(14)).toBeLessThan(0.25);
    expect(maxSteer(45)).toBeLessThan(maxSteer(14));
  });

  it("câmbio: marchas sobem com a velocidade e ré aparece andando para trás", () => {
    const gears = [2, 10, 20, 30, 45].map((v) => gearAndRpm(spec, v).gear);
    for (let i = 1; i < gears.length; i++) expect(gears[i]!).toBeGreaterThanOrEqual(gears[i - 1]!);
    expect(gears.at(-1)).toBeGreaterThan(3);
    expect(gearAndRpm(spec, -3).gear).toBe(-1);
  });

  it("perfis dos modelos: teto acima da cintura no meio do carro e medidas plausíveis", () => {
    for (const s of CAR_SPECS) {
      const t = (s.profile.roofPanel[0] + s.profile.roofPanel[1]) / 2;
      expect(profileAt(s.profile.roof, t)).toBeGreaterThan(profileAt(s.profile.belt, t) + 0.35);
      expect(profileAt(s.profile.roof, t)).toBeLessThanOrEqual(s.height + 0.01);
      expect(s.wheelbase).toBeLessThan(s.length * 0.7);
      expect(s.track).toBeLessThan(s.width);
    }
  });
});

describe("van Mutirão e ambulância Socorro (v0.16.0)", () => {
  const van = CAR_SPECS[VAN]!;
  const amb = CAR_SPECS[AMBULANCE]!;

  it("os carros comuns vêm antes da van; van e ambulância são do tipo van e maiores que os carros", () => {
    expect(CITY_CARS).toBe(3);
    expect(VAN).toBe(3);
    expect(AMBULANCE).toBe(4);
    for (let i = 0; i < CITY_CARS; i++) expect(CAR_SPECS[i]!.body).not.toBe("van");
    for (const s of [van, amb]) {
      expect(s.kind).toBe("car");
      if (s.kind !== "car") continue;
      expect(s.body).toBe("van");
      for (let i = 0; i < CITY_CARS; i++) {
        expect(s.length).toBeGreaterThan(CAR_SPECS[i]!.length);
        expect(s.height).toBeGreaterThan(CAR_SPECS[i]!.height + 0.5);
        expect(s.mass).toBeGreaterThan(CAR_SPECS[i]!.mass);
      }
      // mais lentas que os carros de passeio
      expect(s.topSpeed).toBeLessThan(CAR_SPECS[0]!.topSpeed);
    }
  });

  it("janelas dentro do habitáculo, em ordem e sem se sobrepor; a ambulância só tem a da cabine", () => {
    for (const s of [van, amb]) {
      if (s.kind !== "car") continue;
      const roof = s.profile.roof;
      const win = s.windows!;
      expect(win).toBeDefined();
      let last = roof[0]![0];
      for (const [a, b] of win.spans) {
        expect(a).toBeGreaterThanOrEqual(last);
        expect(b).toBeGreaterThan(a);
        last = b;
      }
      expect(last).toBeLessThanOrEqual(roof[roof.length - 1]![0]);
      expect(win.height).toBeGreaterThan(0.4);
      // a janela não chega no teto (sobra lataria em cima)
      const t = (s.profile.roofPanel[0] + s.profile.roofPanel[1]) / 2;
      expect(profileAt(s.profile.belt, t) + win.height).toBeLessThan(profileAt(roof, t) - 0.2);
      expect(s.cabin).toBeDefined();
    }
    if (van.kind === "car" && amb.kind === "car") {
      expect(van.windows!.spans.length).toBe(4);
      expect(amb.windows!.spans.length).toBe(1);
      // a da cabine é a mesma nas duas (mesma carroceria)
      expect(amb.windows!.spans[0]).toEqual(van.windows!.spans[3]);
    }
  });

  it("giroflex: alterna os dois lados, com um apagão curto entre eles", () => {
    const seen = { a: 0, b: 0, off: 0 };
    for (let i = 0; i < 1000; i++) seen[ambulancePhase(i / 1000)]++;
    expect(seen.a).toBeGreaterThan(300);
    expect(seen.b).toBeGreaterThan(300);
    expect(seen.off).toBeGreaterThan(150);
    expect(seen.off).toBeLessThan(300);
    // troca de lado a cada 0,2 s
    expect(ambulancePhase(0.05)).toBe("a");
    expect(ambulancePhase(0.25)).toBe("b");
    expect(ambulancePhase(0.45)).toBe("a");
  });
});
