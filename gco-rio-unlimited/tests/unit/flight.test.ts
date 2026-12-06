import { describe, expect, it } from "vitest";
import {
  ALBATROZ,
  FRAGATA,
  GARCA,
  BEMTEVI,
  type FlightInput,
  type FlightState,
  type FlightWorld,
  G,
  NO_INPUT,
  drag,
  isStalled,
  maxGroundPitch,
  parkedState,
  stepFlight,
  verticalSpeed,
} from "../../src/air/flight";

const spec = ALBATROZ;
const DT = 1 / 60;
/** Chão plano na altura 0; água para z < −500; área de voo grande. */
const flat: FlightWorld = {
  ground: () => 0,
  water: (_x, z) => z < -500,
  bounds: { x0: -5000, x1: 5000, z0: -5000, z1: 5000, ceiling: 2000 },
};

function run(s: FlightState, input: Partial<FlightInput> | ((s: FlightState) => Partial<FlightInput>), seconds: number, w: FlightWorld = flat) {
  const events: string[] = [];
  for (let t = 0; t < seconds; t += DT) {
    const i = typeof input === "function" ? input(s) : input;
    for (const e of stepFlight(s, { ...NO_INPUT, ...i }, spec, w, DT)) events.push(e.kind === "batida" ? `batida: ${e.reason}` : e.kind);
    if (s.crashed) break;
  }
  return events;
}

/** Avião em voo nivelado a `speed` m/s e `y` m de altura, rumo +Z. */
function flying(speed: number, y: number): FlightState {
  const s = parkedState(0, y, 0, 0);
  s.onGround = false;
  s.speed = speed;
  s.throttle = s.engine = 0.6;
  s.gear = 0;
  s.airTime = 10;
  return s;
}

describe("voo: no chão", () => {
  it("o motor acompanha o manete com atraso", () => {
    const s = parkedState(0, 0, 0, 0);
    run(s, { throttle: 1, brake: true }, 0.5);
    expect(s.throttle).toBeCloseTo(0.4, 1);
    expect(s.engine).toBeLessThan(s.throttle);
    run(s, { throttle: 1, brake: true }, 3);
    expect(s.throttle).toBe(1);
    expect(s.engine).toBeGreaterThan(0.8);
    run(s, { brake: true }, 4);
    expect(s.engine).toBeGreaterThan(0.97);
  });

  it("com o freio puxado e o motor a toda, o avião quase não sai do lugar", () => {
    const s = parkedState(0, 0, 0, 0);
    s.throttle = s.engine = 1;
    run(s, { brake: true }, 5);
    expect(s.speed).toBe(0);
    expect(Math.hypot(s.x, s.z)).toBeLessThan(0.5);
  });

  it("sem puxar o nariz ele não decola, mesmo passando da velocidade de estol", () => {
    const s = parkedState(0, 0, 0, 0);
    s.throttle = s.engine = 1;
    const ev = run(s, {}, 25);
    expect(ev).not.toContain("decolou");
    expect(s.onGround).toBe(true);
    expect(s.speed).toBeGreaterThan(spec.stall);
  });

  it("acelera, puxa o nariz e decola antes de 800 m (a pista provisória tem 920)", () => {
    const s = parkedState(0, 0, 0, 0);
    let liftoff = -1;
    run(s, (st) => ({ throttle: 1, pitch: st.speed > spec.stall * 0.9 ? 1 : 0 }), 40, flat);
    // de novo, medindo onde decolou
    const t = parkedState(0, 0, 0, 0);
    for (let i = 0; i < 60 * 40 && liftoff < 0; i++) {
      const ev = stepFlight(t, { ...NO_INPUT, throttle: 1, pitch: t.speed > spec.stall * 0.9 ? 1 : 0 }, spec, flat, DT);
      if (ev.some((e) => e.kind === "decolou")) liftoff = t.z;
    }
    expect(liftoff).toBeGreaterThan(200);
    expect(liftoff).toBeLessThan(800);
    expect(s.onGround).toBe(false);
    expect(s.y).toBeGreaterThan(100);
  });

  it("no chão, o nariz não sobe a ponto de a cauda raspar", () => {
    const s = parkedState(0, 0, 0, 0);
    s.speed = spec.stall * 0.9;
    s.throttle = s.engine = 0;
    run(s, { pitch: 1 }, 1);
    expect(s.onGround).toBe(true);
    expect(s.pitch).toBeLessThanOrEqual(maxGroundPitch(spec) + 1e-9);
    expect(spec.tail * Math.sin(maxGroundPitch(spec))).toBeLessThan(spec.tailHeight);
  });

  it("a roda do nariz vira o avião devagar, e nada com ele parado", () => {
    const s = parkedState(0, 0, 0, 0);
    run(s, { roll: 1 }, 2);
    expect(s.yaw).toBe(0);
    s.speed = 6;
    run(s, { roll: 1, throttle: 0 }, 1);
    expect(s.yaw).toBeGreaterThan(0.2);
    expect(s.yaw).toBeLessThan(0.8);
  });

  it("frear no chão para o avião", () => {
    const s = parkedState(0, 0, 0, 0);
    s.speed = 60;
    run(s, { brake: true }, 15);
    expect(s.speed).toBe(0);
    expect(s.z).toBeLessThan(400);
  });

  it("barranco à frente: devagar para; rápido bate", () => {
    const wall: FlightWorld = { ...flat, ground: (_x, z) => (z > 50 ? 20 : 0) };
    const a = parkedState(0, 0, 40, 0);
    a.speed = 5;
    expect(run(a, {}, 5, wall)).toEqual([]);
    expect(a.speed).toBe(0);
    const b = parkedState(0, 0, 0, 0);
    b.speed = 30;
    expect(run(b, {}, 5, wall)).toEqual(["batida: bateu no barranco"]);
  });
});

describe("voo: no ar", () => {
  it("a toda e nivelado, chega perto da velocidade máxima", () => {
    const s = flying(80, 500);
    s.throttle = s.engine = 1;
    run(s, (st) => ({ pitch: -st.pitch * 4 }), 90);
    expect(s.speed).toBeGreaterThan(spec.vmax * 0.9);
    expect(s.speed).toBeLessThan(spec.vmax * 1.05);
    expect(drag(spec.vmax, spec, 0, false)).toBeCloseTo(spec.thrust, 5);
  });

  it("asa inclinada faz a curva para o mesmo lado, na taxa da curva coordenada", () => {
    const s = flying(90, 500);
    s.roll = Math.PI / 4;
    const y0 = s.yaw;
    stepFlight(s, { ...NO_INPUT, roll: 0.06 }, spec, flat, DT);
    const rate = (s.yaw - y0) / DT;
    expect(rate).toBeCloseTo(G / 90, 2);
    const l = flying(90, 500);
    l.roll = -Math.PI / 4;
    stepFlight(l, { ...NO_INPUT, roll: -0.06 }, spec, flat, DT);
    expect(l.yaw).toBeLessThan(0);
  });

  it("soltando o comando, as asas voltam ao nível sozinhas", () => {
    const s = flying(90, 500);
    s.roll = 0.6;
    run(s, {}, 3);
    expect(Math.abs(s.roll)).toBeLessThan(0.05);
  });

  it("sem motor e com o nariz para cima: perde velocidade, entra em estol, o nariz cai e ele volta a voar", () => {
    const s = flying(70, 800);
    s.throttle = s.engine = 0;
    s.pitch = 0.5;
    let stalled = false;
    let minPitch = 1;
    // sem comando até o estol; depois, segura o nariz até a velocidade voltar
    for (let t = 0; t < 30 && !(stalled && s.speed > spec.stall * 1.1); t += DT) {
      if (isStalled(s, spec)) stalled = true;
      minPitch = Math.min(minPitch, s.pitch);
      stepFlight(s, NO_INPUT, spec, flat, DT);
    }
    expect(stalled).toBe(true);
    expect(minPitch).toBeLessThan(0);
    expect(s.crashed).toBeNull();
    expect(s.speed).toBeGreaterThan(spec.stall);
    expect(s.y).toBeGreaterThan(300);
  });

  it("devagar, a asa não segura: ele afunda", () => {
    const s = flying(spec.stall * 0.6, 800);
    s.throttle = s.engine = 0;
    run(s, {}, 2);
    expect(s.sink).toBeLessThan(-5);
  });

  it("o trem sobe longe do chão e desce na aproximação", () => {
    const s = flying(90, 300);
    s.gear = 1;
    run(s, (st) => ({ pitch: -st.pitch * 3 }), 4);
    expect(s.gear).toBe(0);
    // desce reto, sem puxar: o trem tem de estar baixado antes dos 20 m
    s.pitch = -0.08;
    s.throttle = s.engine = 0.3;
    for (let t = 0; t < 60 && s.y > 20; t += DT) stepFlight(s, NO_INPUT, spec, flat, DT);
    expect(s.y).toBeLessThanOrEqual(20);
    expect(s.gear).toBe(1);
  });

  it("fora da área de voo ele vira de volta para dentro", () => {
    const s = flying(90, 500);
    const w: FlightWorld = { ...flat, bounds: { x0: -1000, x1: 1000, z0: -1000, z1: 1000, ceiling: 900 } };
    s.z = 1100; // além do limite, rumo +Z (para fora)
    const ev = run(s, {}, 12, w);
    expect(ev).toContain("limite");
    expect(Math.cos(s.yaw)).toBeLessThan(0); // agora vai para −Z
  });

  it("acima do teto, o nariz desce", () => {
    const s = flying(90, 950);
    s.pitch = 0.2;
    const w: FlightWorld = { ...flat, bounds: { ...flat.bounds, ceiling: 900 } };
    run(s, {}, 3, w);
    expect(s.pitch).toBeLessThan(0.1);
  });
});

describe("voo: pouso e batida", () => {
  /** Aproximação: a 1,3 × estol, descendo `vy` m/s, trem baixado, a 30 m. */
  function approach(vy: number, roll = 0): FlightState {
    const s = flying(spec.stall * 1.3, 30);
    s.gear = 1;
    s.pitch = Math.asin(vy / s.speed);
    s.roll = roll;
    s.throttle = s.engine = 0.35;
    return s;
  }
  const hold = (_s: FlightState) => ({ pitch: 0, roll: 0, throttle: 0 });

  it("pouso suave: desce, encosta, freia e para na pista", () => {
    const s = approach(-3);
    const ev = run(s, (st) => (st.onGround ? { brake: true, throttle: -1 } : hold(st)), 60);
    expect(ev).toContain("pousou");
    expect(ev.some((e) => e.startsWith("batida"))).toBe(false);
    expect(s.onGround).toBe(true);
    expect(s.speed).toBe(0);
  });

  it("descendo rápido demais, bate", () => {
    const s = approach(-9);
    expect(run(s, hold, 20)).toEqual(["batida: pouso duro demais"]);
  });

  it("com a asa muito inclinada, bate", () => {
    const s = approach(-3, 0.6);
    const ev = run(s, (st) => ({ roll: 0.6 - st.roll }), 20);
    expect(ev).toEqual(["batida: a asa bateu no chão"]);
  });

  it("sem o trem de pouso, bate", () => {
    // trem recolhido a meio metro do chão: não dá tempo de baixar
    const s = flying(spec.stall * 1.3, 0.5);
    s.gear = 0;
    s.pitch = -0.05;
    expect(run(s, () => ({ pitch: 0 }), 10)).toEqual(["batida: pousou sem o trem de pouso"]);
  });

  it("na água, bate", () => {
    const s = approach(-3);
    s.z = -2000;
    expect(run(s, hold, 20)).toEqual(["batida: caiu na água"]);
  });

  it("de bico no morro, bate", () => {
    const hill: FlightWorld = { ...flat, ground: (_x, z) => Math.max(0, (z - 200) * 0.5) };
    const s = flying(90, 40);
    s.gear = 1;
    const ev = run(s, (st) => ({ pitch: -st.pitch * 3 }), 10, hill);
    expect(ev.at(-1)).toMatch(/^batida/);
  });

  it("a velocidade vertical é a do nariz mais o afundamento", () => {
    const s = flying(80, 100);
    s.pitch = 0.1;
    s.sink = -2;
    expect(verticalSpeed(s)).toBeCloseTo(80 * Math.sin(0.1) - 2, 9);
  });
});

describe("voo: monomotor Bem-te-vi 4", () => {
  const b = BEMTEVI;
  it("decola em bem menos pista que o jatinho e voa mais devagar", () => {
    const t = parkedState(0, 0, 0, 0);
    let liftoff = -1;
    for (let i = 0; i < 60 * 40 && liftoff < 0; i++) {
      const ev = stepFlight(t, { ...NO_INPUT, throttle: 1, pitch: t.speed > b.stall * 0.9 ? 1 : 0 }, b, flat, DT);
      if (ev.some((e) => e.kind === "decolou")) liftoff = t.z;
    }
    expect(liftoff).toBeGreaterThan(40);
    expect(liftoff).toBeLessThan(400);
    expect(b.stall).toBeLessThan(ALBATROZ.stall / 1.5);
    expect(b.vmax).toBeLessThan(ALBATROZ.vmax / 1.5);
  });

  it("o trem é fixo: fica baixado o voo inteiro", () => {
    const s = parkedState(0, 0, 0, 0);
    // decola e sobe com o nariz a ~7°
    for (let i = 0; i < 60 * 40; i++) {
      const pitch = s.onGround ? (s.speed > b.stall * 0.9 ? 1 : 0) : Math.max(-1, Math.min(1, (0.12 - s.pitch) * 4));
      stepFlight(s, { ...NO_INPUT, throttle: 1, pitch }, b, flat, DT);
    }
    expect(s.onGround).toBe(false);
    expect(s.y).toBeGreaterThan(60);
    expect(s.gear).toBe(1);
  });
});

describe("ajuda do celular (v0.33.1): segurar Subir decola e sobe sem estolar", () => {
  for (const sp of [ALBATROZ, BEMTEVI, GARCA, FRAGATA]) {
    it(`${sp.name}: da pista parada, segurando Subir, decola e passa de 150 m em 75 s sem estolar`, () => {
      const s = parkedState(0, 0, 0, 0);
      let stalled = 0;
      let lastY = 0;
      let fell = 0;
      for (let t = 0; t < 75; t += DT) {
        stepFlight(s, { ...NO_INPUT, throttle: 1, pitch: 1, assist: true }, sp, flat, DT);
        if (s.crashed) break;
        if (isStalled(s, sp)) stalled += DT;
        if (!s.onGround && s.y < lastY - 0.05) fell += DT;
        lastY = s.y;
      }
      expect(s.crashed).toBeNull();
      expect(s.onGround).toBe(false);
      expect(s.y).toBeGreaterThan(150);
      expect(stalled).toBe(0);
      // sobe sempre: nunca perde altura enquanto segura Subir
      expect(fell).toBe(0);
    });
  }

  it("sem a ajuda, o mesmo comando estola (nariz até o máximo e perde velocidade)", () => {
    const s = flying(70, 300);
    s.throttle = s.engine = 1;
    let stalled = 0;
    for (let t = 0; t < 30; t += DT) {
      stepFlight(s, { ...NO_INPUT, throttle: 1, pitch: 1 }, spec, flat, DT);
      if (isStalled(s, spec)) stalled += DT;
    }
    expect(stalled).toBeGreaterThan(1);
  });

  it("com a ajuda, no ar e devagar, o nariz desce para ganhar velocidade em vez de estolar", () => {
    const s = flying(spec.stall * 1.1, 400);
    s.pitch = 0.25;
    s.throttle = s.engine = 0.4;
    run(s, { throttle: 1, pitch: 1, assist: true }, 20);
    expect(s.crashed).toBeNull();
    expect(isStalled(s, spec)).toBe(false);
    expect(s.speed).toBeGreaterThan(spec.stall * 1.15);
  });

  it("a ajuda não muda o comando para baixo (Descer abaixa o nariz como sempre)", () => {
    const a = flying(80, 500);
    const b = flying(80, 500);
    run(a, { pitch: -1 }, 2);
    run(b, { pitch: -1, assist: true }, 2);
    expect(b.pitch).toBeCloseTo(a.pitch, 6);
    expect(a.pitch).toBeLessThan(-0.3);
  });
});
