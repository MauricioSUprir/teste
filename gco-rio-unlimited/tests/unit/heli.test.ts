import { describe, expect, it } from "vitest";
import { createRng } from "../../src/core/math";
import {
  HELI,
  HELI_TEXT,
  type HeliState,
  angleDiff,
  canShoot,
  fallStep,
  flightY,
  flyStep,
  gunSpread,
  gunWait,
  heliGunner,
  heliSees,
  heliWanted,
  hitHeli,
  inLight,
  leavePoint,
  lightStep,
  newHeli,
  orbitAdvance,
  orbitPoint,
  orbitRadius,
  smokeLevel,
  spawnPoint,
} from "../../src/police/heliRules";

const player = { x: 0, y: 0, z: 0 };

/** Voa até `target` por `secs` segundos (passos de 1/60 s). */
function fly(s: HeliState, target: { x: number; y: number; z: number }, max: number, secs: number, face?: { x: number; z: number }): number {
  let top = 0;
  for (let t = 0; t < secs; t += 1 / 60) {
    flyStep(s, target, max, 1 / 60, face);
    top = Math.max(top, Math.hypot(s.vx, s.vz));
  }
  return top;
}

describe("helicóptero da polícia: quando entra", () => {
  it("só a partir de 3 estrelas; o atirador só a partir de 4", () => {
    expect([0, 1, 2, 3, 4, 5].map(heliWanted)).toEqual([false, false, false, true, true, true]);
    expect([2, 3, 4, 5].map(heliGunner)).toEqual([false, false, true, true]);
  });

  it("aparece longe, atrás da câmera e alto", () => {
    const rng = createRng(4);
    for (let i = 0; i < 50; i++) {
      const camYaw = rng.next() * Math.PI * 2;
      const p = spawnPoint(player, camYaw, () => rng.next());
      expect(Math.hypot(p.x, p.z)).toBeCloseTo(HELI.spawnDist, 3);
      expect(p.y).toBe(HELI.spawnHeight);
      // atrás: a direção do ponto faz mais de 90° com a direção da câmera
      const cos = (p.x * Math.sin(camYaw) + p.z * Math.cos(camYaw)) / HELI.spawnDist;
      expect(cos).toBeLessThan(-0.6);
    }
  });

  it("começa chegando, com a vida cheia, virado para o jogador", () => {
    const s = newHeli({ x: 300, y: 90, z: 0 }, player);
    expect(s.phase).toBe("chegando");
    expect(s.health).toBe(HELI.health);
    expect(angleDiff(s.yaw, -Math.PI / 2)).toBeCloseTo(0, 6);
  });
});

describe("helicóptero da polícia: voo", () => {
  it("altura: acima do chão e sempre com folga sobre os prédios e o morro", () => {
    expect(flightY(0, 0)).toBe(HELI.height);
    expect(flightY(10, 12)).toBe(10 + HELI.height);
    // prédio de 60 m embaixo: passa 18 m acima do teto
    expect(flightY(0, 60)).toBe(60 + HELI.clearance);
  });

  it("chega ao ponto freando, sem passar da velocidade máxima, e para lá", () => {
    const s = newHeli({ x: 400, y: 90, z: 0 }, player);
    const top = fly(s, { x: 0, y: 40, z: 0 }, HELI.cruise, 40);
    expect(top).toBeLessThanOrEqual(HELI.cruise + 1e-6);
    expect(top).toBeGreaterThan(HELI.cruise * 0.95);
    expect(Math.hypot(s.x, s.z)).toBeLessThan(1);
    expect(Math.abs(s.y - 40)).toBeLessThan(0.5);
    expect(Math.hypot(s.vx, s.vz)).toBeLessThan(0.5);
  });

  it("acelera aos poucos (não pula para a velocidade máxima)", () => {
    const s = newHeli({ x: 400, y: 90, z: 0 }, player);
    fly(s, { x: 0, y: 90, z: 0 }, HELI.cruise, 1);
    expect(Math.hypot(s.vx, s.vz)).toBeLessThanOrEqual(HELI.accel * 1.02);
  });

  it("sobe e desce no máximo a 8 m/s", () => {
    const s = newHeli({ x: 0, y: 10, z: 0 }, player);
    let top = 0;
    for (let t = 0; t < 10; t += 1 / 60) {
      flyStep(s, { x: 0, y: 120, z: 0 }, 0, 1 / 60);
      top = Math.max(top, s.vy);
    }
    expect(top).toBeLessThanOrEqual(8 + 1e-6);
    expect(top).toBeGreaterThan(7.5);
  });

  it("nariz para a frente acelerando e deitado na curva; nivela parado", () => {
    const s = newHeli({ x: -300, y: 50, z: 0 }, player);
    s.yaw = Math.PI / 2;
    fly(s, { x: 0, y: 50, z: 0 }, HELI.cruise, 2);
    expect(s.pitch).toBeGreaterThan(0.1);
    // em cruzeiro para +X, um ponto à direita (−Z, de quem olha para +X): deita para a direita
    const c = newHeli({ x: 0, y: 50, z: 0 }, player);
    c.yaw = Math.PI / 2;
    c.vx = 30;
    fly(c, { x: 200, y: 50, z: -150 }, HELI.cruise, 0.8);
    expect(c.roll).toBeGreaterThan(0.08);
    // parado no ponto: nivela
    const p = newHeli({ x: 0, y: 50, z: 0 }, player);
    fly(p, { x: 0, y: 50, z: 0 }, HELI.cruise, 5);
    expect(Math.abs(p.pitch)).toBeLessThan(0.02);
    expect(Math.abs(p.roll)).toBeLessThan(0.02);
  });

  it("rodando devagar, vira o nariz para o jogador", () => {
    const s = newHeli({ x: 40, y: 40, z: 0 }, player);
    s.yaw = 0;
    fly(s, { x: 40, y: 40, z: 0 }, HELI.orbitSpeed, 4, { x: 0, z: 0 });
    expect(Math.abs(angleDiff(s.yaw, -Math.PI / 2))).toBeLessThan(0.05);
  });

  it("dá voltas em torno do jogador a uns 46 m, sem se afastar", () => {
    const s = newHeli({ x: 0, y: 40, z: HELI.orbitR }, player);
    s.phase = "rodando";
    let orbit = 0;
    let worst = 0;
    for (let t = 0; t < 60; t += 1 / 60) {
      orbit = orbitAdvance(orbit, 1 / 60);
      const o = orbitPoint(player, orbit);
      flyStep(s, { x: o.x, y: 40, z: o.z }, HELI.orbitSpeed * 1.6, 1 / 60, player);
      if (t > 5) worst = Math.max(worst, Math.abs(Math.hypot(s.x, s.z) - HELI.orbitR));
    }
    // uma volta leva 2π·46/13 ≈ 22 s: em 60 s, quase três
    expect(orbit / (Math.PI * 2)).toBeGreaterThan(2.6);
    expect(worst).toBeLessThan(6);
  });

  it("bem alto, fecha a volta para ficar no alcance da pistola", () => {
    expect(orbitRadius(HELI.height)).toBeCloseTo(Math.sqrt(HELI.slant ** 2 - HELI.height ** 2), 6);
    expect(orbitRadius(0)).toBe(HELI.orbitR);
    expect(orbitRadius(55)).toBeLessThan(25);
    expect(orbitRadius(90)).toBe(HELI.orbitMin);
    // a distância em linha reta até o jogador fica perto de 58 m (abaixo dos 75 m da pistola)
    for (const dy of [30, 40, 50, 55]) expect(Math.hypot(orbitRadius(dy), dy)).toBeLessThan(62);
    // e o ângulo anda mais rápido na volta menor (a mesma velocidade pela circunferência)
    expect(orbitAdvance(0, 1, 20)).toBeCloseTo(HELI.orbitSpeed / 20, 9);
  });

  it("indo embora: para longe do jogador, do lado em que já está, e mais alto", () => {
    const s = newHeli({ x: 30, y: 40, z: 40 }, player);
    const p = leavePoint(s, player);
    expect(Math.hypot(p.x, p.z)).toBeGreaterThan(HELI.leaveDist);
    expect(p.x / Math.hypot(p.x, p.z)).toBeCloseTo(0.6, 5);
    expect(p.y).toBeGreaterThan(s.y);
  });
});

describe("helicóptero da polícia: holofote e vista", () => {
  it("o círculo do holofote segue o jogador com velocidade limitada", () => {
    let aim = { x: 0, z: 0 };
    // jogador parado perto: o facho chega nele
    for (let t = 0; t < 2; t += 1 / 60) aim = lightStep(aim, { x: 20, z: 0 }, 1 / 60);
    expect(inLight(aim, { x: 20, z: 0 })).toBe(true);
    // jogador de carro a 30 m/s: o facho fica para trás
    aim = { x: 0, z: 0 };
    let px = 0;
    for (let t = 0; t < 3; t += 1 / 60) {
      px += 30 / 60;
      aim = lightStep(aim, { x: px, z: 0 }, 1 / 60);
    }
    expect(inLight(aim, { x: px, z: 0 })).toBe(false);
    expect(px - aim.x).toBeCloseTo(90 - HELI.lightSpeed * 3, 0);
  });

  it("vê o jogador perto, sem nada no meio; à noite só com o holofote em cima dele", () => {
    const base = { dist: 60, clear: true, night: false, lit: false, phase: "rodando" as const };
    expect(heliSees(base)).toBe(true);
    expect(heliSees({ ...base, clear: false })).toBe(false);
    expect(heliSees({ ...base, dist: HELI.seeRange + 1 })).toBe(false);
    expect(heliSees({ ...base, night: true })).toBe(false);
    expect(heliSees({ ...base, night: true, lit: true })).toBe(true);
    // indo embora ou caindo, ninguém está olhando
    expect(heliSees({ ...base, phase: "indo" })).toBe(false);
    expect(heliSees({ ...base, phase: "caindo" })).toBe(false);
  });
});

describe("helicóptero da polícia: atirador", () => {
  it("atira só com 4 estrelas, rodando, vendo o jogador, no alcance e na hora", () => {
    const ok = { level: 4, phase: "rodando" as const, dist: 60, sees: true, wait: 0 };
    expect(canShoot(ok)).toBe(true);
    expect(canShoot({ ...ok, level: 3 })).toBe(false);
    expect(canShoot({ ...ok, phase: "chegando" })).toBe(false);
    expect(canShoot({ ...ok, sees: false })).toBe(false);
    expect(canShoot({ ...ok, dist: HELI.gunRange + 1 })).toBe(false);
    expect(canShoot({ ...ok, wait: 0.3 })).toBe(false);
  });

  it("intervalo entre tiros dentro dos limites; mira pior longe e com o jogador correndo", () => {
    const rng = createRng(9);
    for (let i = 0; i < 100; i++) {
      const w = gunWait(() => rng.next());
      expect(w).toBeGreaterThanOrEqual(HELI.gunMin);
      expect(w).toBeLessThanOrEqual(HELI.gunMax);
    }
    expect(gunSpread(100, 0)).toBeGreaterThan(gunSpread(40, 0));
    expect(gunSpread(60, 25)).toBeGreaterThan(gunSpread(60, 0) * 2);
    // chance de acertar (alvo de ~1,3 m² visto de cima, erro espalhado num círculo):
    // parado embaixo dele, uns 30%; longe ou correndo de carro, quase nunca
    const chance = (dist: number, speed: number) => Math.min(1, 1.3 / (Math.PI * (gunSpread(dist, speed) * dist) ** 2));
    expect(chance(58, 0)).toBeGreaterThan(0.2);
    expect(chance(58, 0)).toBeLessThan(0.45);
    expect(chance(120, 0)).toBeLessThan(0.05);
    expect(chance(58, 25)).toBeLessThan(0.02);
  });
});

describe("helicóptero da polícia: tiro, queda e destroço", () => {
  it("cai com umas 15 balas; fumaça só com a vida baixa", () => {
    const s = newHeli({ x: 0, y: 40, z: 0 }, player);
    s.phase = "rodando";
    let n = 0;
    while (!hitHeli(s)) n++;
    expect(n + 1).toBe(Math.ceil(HELI.health / HELI.bulletHit));
    expect(s.phase).toBe("caindo");
    // já caindo, bala não conta de novo
    expect(hitHeli(s)).toBe(false);
    expect(smokeLevel(100)).toBe(0);
    expect(smokeLevel(50)).toBe(0);
    expect(smokeLevel(30)).toBeGreaterThan(0);
    expect(smokeLevel(5)).toBe(1);
  });

  it("caindo, gira cada vez mais rápido, desce e vira destroço no chão", () => {
    const s = newHeli({ x: 0, y: 45, z: 0 }, player);
    s.phase = "caindo";
    s.vx = 10;
    let landed = false;
    let t = 0;
    const yaw0 = s.yaw;
    while (!landed && t < 20) {
      landed = fallStep(s, 2, 1 / 60);
      t += 1 / 60;
    }
    expect(landed).toBe(true);
    // de 43 m caindo com 0,75 g: uns 3,4 s
    expect(t).toBeGreaterThan(2.5);
    expect(t).toBeLessThan(5);
    expect(s.phase).toBe("destrocado");
    expect(s.y).toBe(2);
    expect(s.x).toBeGreaterThan(5);
    // deu mais de uma volta em torno de si
    expect(Math.abs(s.yaw - yaw0)).toBeGreaterThan(Math.PI * 2);
    expect(s.rotor).toBe(0);
  });

  it("avisos em português", () => {
    expect(HELI_TEXT.chegou).toMatch(/Helicóptero da polícia/);
    expect(HELI_TEXT.abatido).toMatch(/derrubou/);
  });
});
