import { describe, expect, it } from "vitest";
import { createOrlaLayout } from "../../src/world/orla/layout";
import { createRegion } from "../../src/world/regiao/regiao";
import { addRegionRoads } from "../../src/world/regiao/rotas";
import { buildRoadGraph, type RoadGraph } from "../../src/world/roads";
import { TrafficSystem, laneSegment, sample } from "../../src/traffic/Traffic";
import type { Vehicle } from "../../src/vehicles/Vehicle";
import type { VehicleSystem } from "../../src/vehicles/VehicleSystem";
import { MISSIONS } from "../../src/story/book";
import type { TargetRef } from "../../src/story/missions";

/** Carro de mentira: só o que o trânsito usa (posição, direção e a pose que ele recebe). */
function fakeCar(x: number, y: number, z: number, yaw: number) {
  const car = {
    position: { x, y, z },
    yaw,
    speed: 0,
    spec: { length: 4.3 },
    ai: false,
    pilot: null,
    dynamic: true,
    setDynamic(on: boolean) {
      car.dynamic = on;
    },
    setLights() {},
    setKinematicPose(px: number, pz: number, pyaw: number, speed: number, _steer: number, _dt: number, py = 0) {
      car.position = { x: px, y: py, z: pz };
      car.yaw = pyaw;
      car.speed = speed;
    },
  };
  return car;
}

function traffic(player = { x: 0, y: 0, z: 0 }) {
  const layout = createOrlaLayout(2026);
  const g = buildRoadGraph(layout);
  addRegionRoads(g, createRegion(layout).net);
  const t = new TrafficSystem(g, { headlightsOn: false } as unknown as VehicleSystem, "low", { playerPos: () => player as never, obstacles: () => [], horn: () => {} });
  // só o carro da história na rua (sem carros novos aparecendo)
  t.enabled = false;
  return { g, t };
}

/** Um ponto de rua a uns 300 a 700 m de caminho à frente de `edge` (seguindo as ruas que saem). */
function aheadOf(g: RoadGraph, start: number): { x: number; z: number } | null {
  let e = g.edges[start]!;
  let run = 0;
  for (let hop = 0; hop < 40 && run < 300; hop++) {
    const out = g.outgoing[e.to]!.map((i) => g.edges[i]!).filter((n) => n.to !== e.from);
    if (!out.length) return null;
    e = out[hop % out.length]!;
    run += laneSegment(g, e, 0).len;
  }
  if (run < 300 || run > 1200) return null;
  const seg = laneSegment(g, e, 0);
  return sample(seg.path, seg.len / 2);
}

describe("carro da história com destino (v0.34.0)", () => {
  it("sai da vaga, vai pelas ruas até o destino e para lá (longe do jogador ele não some)", () => {
    const { g, t } = traffic({ x: 1e5, y: 0, z: 1e5 });
    let tried = 0;
    for (let i = 0; i < g.edges.length && tried < 4; i += 37) {
      const e = g.edges[i]!;
      const seg = laneSegment(g, e, 0);
      if (seg.len < 40) continue;
      const goal = aheadOf(g, i);
      if (!goal) continue;
      const q = sample(seg.path, seg.len / 2);
      // parado na vaga, um pouco fora da faixa
      const car = fakeCar(q.x + 2.5 * Math.cos(q.yaw), q.y, q.z - 2.5 * Math.sin(q.yaw), q.yaw);
      const v = car as unknown as Vehicle;
      expect(t.drive(v, goal)).not.toBeNull();
      expect(car.ai).toBe(true);
      expect(car.dynamic).toBe(false);
      expect(t.driveState(v)).toBe("indo");
      let steps = 0;
      while (t.driveState(v) === "indo" && steps < 6000) {
        t.update(0.1);
        steps++;
      }
      expect(t.driveState(v), `aresta ${i}: ainda indo depois de ${steps / 10} s`).toBe("chegou");
      expect(Math.hypot(car.position.x - goal.x, car.position.z - goal.z), `aresta ${i}`).toBeLessThan(30);
      expect(car.speed).toBeLessThan(0.3);
      // continua no trânsito, parado (a história é quem solta o carro)
      expect(t.isTraffic(v)).toBe(true);
      t.release(v);
      tried++;
    }
    expect(tried).toBeGreaterThanOrEqual(3);
  });

  it("freia a pedido e para ali; carro solto (batida, roubo) conta como parado", () => {
    const { g, t } = traffic();
    const i = g.edges.findIndex((e) => laneSegment(g, e, 0).len > 120 && aheadOf(g, g.edges.indexOf(e)));
    const seg = laneSegment(g, g.edges[i]!, 0);
    const q = sample(seg.path, 10);
    const car = fakeCar(q.x, q.y, q.z, q.yaw);
    const v = car as unknown as Vehicle;
    t.drive(v, aheadOf(g, i)!);
    for (let k = 0; k < 60; k++) t.update(0.1);
    expect(car.speed).toBeGreaterThan(3);
    const at = { ...car.position };
    t.haltDrive(v);
    let k = 0;
    while (t.driveState(v) === "indo" && k++ < 100) t.update(0.1);
    expect(t.driveState(v)).toBe("chegou");
    // freou em poucos metros (não teleporta, não segue viagem)
    expect(Math.hypot(car.position.x - at.x, car.position.z - at.z)).toBeLessThan(25);
    const still = { ...car.position };
    for (let n = 0; n < 30; n++) t.update(0.1);
    expect(Math.hypot(car.position.x - still.x, car.position.z - still.z)).toBeLessThan(0.05);
    t.release(v);
    expect(t.driveState(v)).toBe("parou");
  });
  it("capítulo 3: o sedã da Contadora chega à padaria e o do gerente chega em casa, pelas ruas", () => {
    const { g, t } = traffic({ x: 1e5, y: 0, z: 1e5 });
    // altura da rua mais perto (na horizontal) de um ponto
    const groundY = (x: number, z: number) => {
      let best = Infinity;
      let y = 0;
      for (const e of g.edges) {
        const seg = laneSegment(g, e, 0);
        for (let s = 0; s <= seg.len; s += 4) {
          const q = sample(seg.path, s);
          const d = Math.hypot(q.x - x, q.z - z);
          if (d < best) [best, y] = [d, q.y];
        }
      }
      return y;
    };
    const pt = (r: TargetRef) => (r.kind === "ponto" ? r : null)!;
    for (const [mission, id] of [["a-contadora", "neide"], ["a-planta", "otavio"]] as const) {
      const def = MISSIONS.find((m) => m.id === mission)!.vehicles![id]!;
      const from = pt(def.near);
      const to = pt(def.drive!.to);
      const car = fakeCar(from.x, groundY(from.x, from.z), from.z, def.exact!.yaw);
      const v = car as unknown as Vehicle;
      expect(t.drive(v, { x: to.x, y: groundY(to.x, to.z), z: to.z }), id).not.toBeNull();
      let steps = 0;
      let path = 0;
      let last = { ...car.position };
      while (t.driveState(v) === "indo" && steps < 12000) {
        t.update(0.1);
        path += Math.hypot(car.position.x - last.x, car.position.z - last.z);
        last = { ...car.position };
        steps++;
      }
      expect(t.driveState(v), `${id}: ainda indo depois de ${steps / 10} s`).toBe("chegou");
      expect(Math.hypot(car.position.x - to.x, car.position.z - to.z), id).toBeLessThan(30);
      // foi pelas ruas (caminho maior que a reta), em tempo de jogo razoável (menos de 5 min)
      expect(path, id).toBeGreaterThan(Math.hypot(to.x - from.x, to.z - from.z));
      expect(steps / 10, id).toBeLessThan(300);
      t.release(v);
    }
  });
  it("atalho dos testes: o carro pula para perto do destino e chega lá freando, como sempre", () => {
    const { g, t } = traffic({ x: 1e5, y: 0, z: 1e5 });
    const groundY = (x: number, z: number) => {
      let bd = Infinity;
      let y = 0;
      for (const e of g.edges) {
        const seg = laneSegment(g, e, 0);
        for (let k = 0; k <= seg.len; k += 4) {
          const p = sample(seg.path, k);
          const d = Math.hypot(p.x - x, p.z - z);
          if (d < bd) [bd, y] = [d, p.y];
        }
      }
      return y;
    };
    const def = MISSIONS.find((m) => m.id === "a-contadora")!.vehicles!.neide!;
    const from = def.near.kind === "ponto" ? def.near : { x: 0, z: 0 };
    const to = def.drive!.to.kind === "ponto" ? def.drive!.to : { x: 0, z: 0 };
    const car = fakeCar(from.x, groundY(from.x, from.z), from.z, def.exact!.yaw);
    const v = car as unknown as Vehicle;
    expect(t.drive(v, { x: to.x, y: groundY(to.x, to.z), z: to.z })).not.toBeNull();
    for (let k = 0; k < 30; k++) t.update(0.1);
    expect(Math.hypot(car.position.x - to.x, car.position.z - to.z)).toBeGreaterThan(500);
    expect(t.warpDrive(v)).toBe(true);
    let k = 0;
    while (t.driveState(v) === "indo" && k++ < 400) t.update(0.1);
    expect(t.driveState(v)).toBe("chegou");
    expect(Math.hypot(car.position.x - to.x, car.position.z - to.z)).toBeLessThan(30);
    // sem destino não há atalho
    t.release(v);
    expect(t.warpDrive(v)).toBe(false);
  });
});
