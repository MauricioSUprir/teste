import { describe, expect, it } from "vitest";
import {
  AIRCRAFT_SPECS,
  ALBATROZ,
  type AircraftSpec,
  FRAGATA,
  type FlightState,
  type FlightWorld,
  GARCA,
  NO_INPUT,
  maxGroundPitch,
  parkedState,
  stepFlight,
} from "../../src/air/flight";
import { AI_FLEET, AI_GATES } from "../../src/air/routeAeroporto";
import { AEROPORTO, AEROPORTO_RUNWAY_LENGTH } from "../../src/world/regiao/aeroporto";

/** Aviões novos (v0.19.1): o bimotor Garça 10 e o avião de linha Fragata 190. */
const DT = 1 / 60;
const flat: FlightWorld = {
  ground: () => 0,
  water: () => false,
  bounds: { x0: -20000, x1: 20000, z0: -20000, z1: 20000, ceiling: 3000 },
};

/** Decola do zero: manete a toda e nariz para cima a 90% do estol. Devolve onde saiu do chão e o estado depois de `seconds`. */
function takeoff(spec: AircraftSpec, seconds: number): { liftoff: number; s: FlightState } {
  const s = parkedState(0, 0, 0, 0);
  let liftoff = -1;
  for (let t = 0; t < seconds; t += DT) {
    // depois de decolar, segura o nariz em ~8° (sobe sem estolar)
    const pitch = s.onGround ? (s.speed > spec.stall * 0.9 ? 1 : 0) : Math.max(-1, Math.min(1, (0.14 - s.pitch) * 4));
    const ev = stepFlight(s, { ...NO_INPUT, throttle: 1, pitch }, spec, flat, DT);
    if (liftoff < 0 && ev.some((e) => e.kind === "decolou")) liftoff = s.z;
    if (s.crashed) break;
  }
  return { liftoff, s };
}

/** Velocidade que o avião atinge a toda, nivelado, a 600 m. */
function topSpeed(spec: AircraftSpec): number {
  const s = parkedState(0, 600, 0, 0);
  s.onGround = false;
  s.speed = spec.stall * 1.3;
  s.throttle = s.engine = 1;
  s.gear = 0;
  s.airTime = 10;
  for (let t = 0; t < 150; t += DT) stepFlight(s, { ...NO_INPUT, throttle: 1, pitch: Math.max(-1, Math.min(1, -s.pitch * 4)) }, spec, flat, DT);
  return s.speed;
}

describe("aviões novos (v0.19.1)", () => {
  it("quatro modelos com id e nome próprios; os novos são um turboélice e um avião de linha", () => {
    const ids = AIRCRAFT_SPECS.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(AIRCRAFT_SPECS).toContain(GARCA);
    expect(AIRCRAFT_SPECS).toContain(FRAGATA);
    expect(GARCA.kind).toBe("turboelice");
    expect(FRAGATA.kind).toBe("linha");
    expect(new Set(AIRCRAFT_SPECS.map((s) => s.name)).size).toBe(AIRCRAFT_SPECS.length);
  });

  it("o Fragata é o maior e o mais pesado de pilotar; o Garça fica entre o monomotor e o jatinho", () => {
    for (const s of AIRCRAFT_SPECS) {
      if (s === FRAGATA) continue;
      expect(FRAGATA.length).toBeGreaterThan(s.length);
      expect(FRAGATA.span).toBeGreaterThan(s.span);
      expect(FRAGATA.rollRate).toBeLessThan(s.rollRate);
      expect(FRAGATA.reach).toBeGreaterThan(s.reach);
    }
    expect(GARCA.stall).toBeLessThan(ALBATROZ.stall);
    expect(GARCA.vmax).toBeLessThan(ALBATROZ.vmax);
  });

  it("cada um decola dentro da pista do aeroporto, com sobra, e sobe", () => {
    const runs = new Map<string, number>();
    for (const spec of AIRCRAFT_SPECS) {
      const { liftoff, s } = takeoff(spec, 70);
      runs.set(spec.id, liftoff);
      expect(liftoff, spec.name).toBeGreaterThan(80);
      expect(liftoff, spec.name).toBeLessThan(AEROPORTO_RUNWAY_LENGTH - 500);
      expect(s.crashed, spec.name).toBeNull();
      expect(s.y, spec.name).toBeGreaterThan(150);
    }
    // o avião de linha precisa da maior corrida; o turboélice, menos que o jatinho
    expect(runs.get("fragata")!).toBeGreaterThan(runs.get("albatroz")!);
    expect(runs.get("garca")!).toBeLessThan(runs.get("albatroz")!);
  });

  it("no chão o nariz sobe o bastante para decolar sem a cauda raspar", () => {
    for (const spec of AIRCRAFT_SPECS) {
      const p = maxGroundPitch(spec);
      expect(p, spec.name).toBeGreaterThan((7 * Math.PI) / 180);
      expect(spec.tail * Math.sin(p), spec.name).toBeLessThan(spec.tailHeight);
    }
  });

  it("a toda e nivelado chega perto da velocidade máxima de cada um: o Fragata é o mais rápido", () => {
    const v = new Map(AIRCRAFT_SPECS.map((s) => [s.id, topSpeed(s)] as const));
    for (const s of AIRCRAFT_SPECS) {
      expect(v.get(s.id)!, s.name).toBeGreaterThan(s.vmax * 0.9);
      expect(v.get(s.id)!, s.name).toBeLessThan(s.vmax * 1.05);
    }
    expect(Math.max(...v.values())).toBe(v.get("fragata"));
  });

  it("freia e para no chão bem antes do fim da pista, vindo na velocidade de pouso", () => {
    for (const spec of AIRCRAFT_SPECS) {
      const s = parkedState(0, 0, 0, 0);
      s.speed = spec.stall * 1.05;
      for (let t = 0; t < 60 && s.speed > 0; t += DT) stepFlight(s, { ...NO_INPUT, brake: true }, spec, flat, DT);
      expect(s.speed, spec.name).toBe(0);
      expect(s.z, spec.name).toBeLessThan(AEROPORTO_RUNWAY_LENGTH - 700);
    }
  });

  it("IA: dois aviões de linha e o jatinho, cada um com o nariz na linha de parada do portão", () => {
    expect(AI_FLEET.filter((s) => s === FRAGATA).length).toBe(2);
    expect(AI_FLEET).toContain(ALBATROZ);
    AI_GATES.forEach((g, i) => {
      const s = AI_FLEET[i]!;
      expect(g.z + (s.length - s.tail)).toBeCloseTo(AEROPORTO.gateNoseZ, 6);
    });
    // asas de portões vizinhos não se tocam
    for (let i = 0; i < AI_GATES.length; i++) {
      for (let j = i + 1; j < AI_GATES.length; j++) {
        expect(Math.abs(AI_GATES[i]!.x - AI_GATES[j]!.x)).toBeGreaterThan(AI_FLEET[i]!.span / 2 + AI_FLEET[j]!.span / 2 + 10);
      }
    }
  });

  it("vagas dos pilotáveis: no pátio, longe dos portões e do jatinho, e o bimotor fora do hangar", () => {
    const A = AEROPORTO;
    const box = (x: number, z: number, s: AircraftSpec) => ({ x0: x - s.span / 2, x1: x + s.span / 2, z0: z - (s.length - s.tail), z1: z + s.tail });
    const liner = box(A.linerStand.x, A.linerStand.z, FRAGATA);
    const jet = box(A.playerStand.x, A.playerStand.z, ALBATROZ);
    const twin = box(A.twinStand.x, A.twinStand.z, GARCA);
    // rumo sul: o nariz fica do lado de z menor
    for (const b of [liner, jet, twin]) {
      expect(b.x0).toBeGreaterThan(A.apron.x0);
      expect(b.x1).toBeLessThan(A.apron.x1);
      expect(b.z0).toBeGreaterThan(A.taxiway.z + A.taxiway.w / 2);
      expect(b.z1).toBeLessThan(A.apron.z1 - 10);
    }
    expect(liner.x1 + 20).toBeLessThan(jet.x0);
    const last = AI_GATES.reduce((m, g, i) => (g.x > m.g.x ? { g, s: AI_FLEET[i]! } : m), { g: AI_GATES[0]!, s: AI_FLEET[0]! });
    expect(last.g.x + last.s.span / 2 + 20).toBeLessThan(liner.x0);
    // o nariz do avião de linha fica atrás da faixa de táxi do pátio, com folga para as asas de quem passa
    expect(liner.z0).toBeGreaterThan(A.taxilane.z + FRAGATA.span / 2 + 10);
    // o bimotor fica na frente do hangar 2, com a cauda fora dele
    const h = A.hangars[1]!;
    expect(A.twinStand.x).toBeGreaterThan(h.x0 + GARCA.span / 2);
    expect(A.twinStand.x).toBeLessThan(h.x1 - GARCA.span / 2);
    expect(twin.z1).toBeLessThan(h.z0);
  });
});
