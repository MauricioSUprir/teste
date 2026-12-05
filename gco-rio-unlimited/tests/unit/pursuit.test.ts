import { describe, expect, it } from "vitest";
import { createOrlaLayout } from "../../src/world/orla/layout";
import { createRegion } from "../../src/world/regiao/regiao";
import { addRegionRoads } from "../../src/world/regiao/rotas";
import { buildRoadGraph, type RoadEdge, type RoadGraph } from "../../src/world/roads";
import { laneSegment } from "../../src/traffic/Traffic";
import {
  DEPLOY_RANGE,
  PursuitDriver,
  type PursuitSense,
  RAM_RANGE,
  STOP_GAP,
  STOP_TIME,
  catchUp,
  chooseChaseEdge,
  distanceField,
  incomingEdges,
  pursuitLost,
  shouldDeploy,
} from "../../src/police/pursuit";

/** Grafo pequeno feito à mão (as faixas não importam para a rota). */
function tinyGraph(nodes: Array<[number, number]>, links: Array<[number, number]>): RoadGraph {
  const edges: RoadEdge[] = links.map(([from, to], id) => ({ id, from, to, name: "", speed: 10, lanes: [] }));
  const outgoing: number[][] = nodes.map(() => []);
  edges.forEach((e) => outgoing[e.from]!.push(e.id));
  return { nodes: nodes.map(([x, z], id) => ({ id, x, z, kind: "cruzamento" })), edges, outgoing, walkNodes: [], walkEdges: [], walkAdjacent: [] };
}
const straightLens = (g: RoadGraph) => g.edges.map((e) => Math.hypot(g.nodes[e.to]!.x - g.nodes[e.from]!.x, g.nodes[e.to]!.z - g.nodes[e.from]!.z));

describe("perseguição: rota pelas ruas", () => {
  it("escolhe o caminho mais curto, não a esquina mais perto do alvo", () => {
    // 0 → 1 chega perto do alvo em linha reta, mas é beco (só volta para 0);
    // o caminho certo dá a volta por 2 e 3
    const g = tinyGraph(
      [
        [0, 0],
        [0, 90],
        [60, 0],
        [60, 120],
        [0, 130],
      ],
      [
        [0, 1],
        [1, 0],
        [0, 2],
        [2, 3],
        [3, 4],
      ],
    );
    const lens = straightLens(g);
    const dist = distanceField(g, incomingEdges(g), lens, { x: 0, y: 0, z: 130 } as never, 1);
    expect(dist[4]).toBe(0);
    // do beco só se sai voltando: fica mais longe que a esquina de antes
    expect(dist[1]).toBeGreaterThan(dist[0]! + 80);
    const out = g.outgoing[0]!.map((i) => g.edges[i]!);
    // a escolha antiga (nó de destino mais perto do alvo) iria para o beco
    const greedy = out.reduce((a, b) => (Math.hypot(g.nodes[b.to]!.x, g.nodes[b.to]!.z - 130) < Math.hypot(g.nodes[a.to]!.x, g.nodes[a.to]!.z - 130) ? b : a));
    expect(greedy.to).toBe(1);
    expect(chooseChaseEdge(out, dist, lens)!.to).toBe(2);
  });

  it("alvo no meio de uma rua: a viatura vai por ela, não pelo cruzamento mais perto", () => {
    // avenida 0 → 1 → 2 (x de 0 a 200); rua lateral 1 → 3 sobe até uma paralela.
    // O alvo está na avenida em x = 150 (entre 1 e 2); o cruzamento mais perto
    // em linha reta é o 3, da paralela (40 m acima), não o 2 (50 m à frente).
    const g = tinyGraph(
      [
        [0, 0],
        [100, 0],
        [200, 0],
        [150, 40],
      ],
      [
        [0, 1],
        [1, 2],
        [2, 1],
        [1, 3],
        [3, 1],
      ],
    );
    const lens = straightLens(g);
    const inc = incomingEdges(g);
    const target = { x: 150, z: 0 };
    // só pelos cruzamentos mais perto: a viatura entraria na lateral
    const naive = distanceField(g, inc, lens, target, 1);
    expect(chooseChaseEdge(g.outgoing[1]!.map((i) => g.edges[i]!), naive, lens)!.to).toBe(3);
    // com a rua do alvo: 50 m pela avenida desde o 1, 50 m na mão contrária desde o 2
    const direct = new Map([
      [1, 50],
      [2, 50],
    ]);
    const dist = distanceField(g, inc, lens, target, 4, [
      [50, 1],
      [50, 2],
    ]);
    expect(dist[0]).toBeCloseTo(150);
    const e = chooseChaseEdge(g.outgoing[1]!.map((i) => g.edges[i]!), dist, lens, direct)!;
    expect(e.id).toBe(1);
  });

  it("no mapa inteiro, seguir a escolha leva até o alvo pela distância calculada", () => {
    const layout = createOrlaLayout(2026);
    const g = buildRoadGraph(layout);
    addRegionRoads(g, createRegion(layout).net);
    g.edges.forEach((e, i) => expect(e.id).toBe(i));
    const lens = g.edges.map((e) => laneSegment(g, e, 0).len);
    const inc = incomingEdges(g);
    const t0 = performance.now();
    const targets = [
      { x: 0, z: 20 },
      { x: 420, z: 260 },
      { x: -380, z: 150 },
    ];
    for (const target of targets) {
      const dist = distanceField(g, inc, lens, target);
      let reached = 0;
      let finite = 0;
      for (let start = 0; start < g.nodes.length; start += 7) {
        if (!Number.isFinite(dist[start]!)) continue;
        finite++;
        let node = start;
        let walked = 0;
        for (let step = 0; step < 400; step++) {
          const out = g.outgoing[node]!.map((i) => g.edges[i]!);
          const e = chooseChaseEdge(out, dist, lens);
          // a distância deste nó não vem de nenhuma rua: é um dos cruzamentos do alvo
          if (!e || lens[e.id]! + dist[e.to]! > dist[node]! + 1e-6) break;
          walked += lens[e.id]!;
          node = e.to;
        }
        // chegou a um dos cruzamentos mais perto do alvo (lá a distância é a reta até ele),
        // andando exatamente o que o campo previa
        expect(dist[node]).toBeCloseTo(Math.hypot(g.nodes[node]!.x - target.x, g.nodes[node]!.z - target.z), 6);
        expect(walked + dist[node]!).toBeCloseTo(dist[start]!, 6);
        reached++;
      }
      // quase todo o mapa chega ao alvo pelas ruas
      expect(finite / Math.ceil(g.nodes.length / 7)).toBeGreaterThan(0.9);
      expect(reached).toBe(finite);
    }
    // rápido o bastante para recalcular a cada meio segundo
    expect((performance.now() - t0) / targets.length).toBeLessThan(60);
  });
});

/** Carro simples (bicicleta) para testar o motorista: aceleração, freio, freio motor e curva. */
function simulate(driver: PursuitDriver, start: { x: number; z: number; yaw: number; speed: number }, target: (t: number) => { x: number; z: number; vx: number; vz: number }, seconds: number, maxSpeed = 42) {
  const car = { ...start };
  const dt = 1 / 30;
  let minD = Infinity;
  let closeAt = -1;
  for (let t = 0; t < seconds; t += dt) {
    const tg = target(t);
    const cmd = driver.update(dt, {
      pos: car,
      yaw: car.yaw,
      speed: car.speed,
      target: tg,
      targetVel: { x: tg.vx, z: tg.vz },
      targetYaw: Math.atan2(tg.vx, tg.vz),
      left: Infinity,
      center: Infinity,
      right: Infinity,
      maxSpeed,
    });
    // sem acelerar nem frear, perde velocidade como o carro do jogo (Vehicle.ts):
    // freio motor 0,06 da frenagem máxima e, abaixo de 0,4 m/s, freio de 0,25
    const coast = car.speed > 0 ? -Math.min(car.speed / dt, 9.3 * (car.speed < 0.4 ? 0.25 : 0.06)) : 0;
    const acc = cmd.throttle > 0 ? 7 * cmd.throttle : cmd.throttle < 0 ? cmd.throttle * (car.speed > 0.5 ? 11 : 4) : coast;
    car.speed = Math.min(maxSpeed, car.speed + acc * dt);
    const steerAngle = cmd.steer * (0.58 / (1 + Math.abs(car.speed) / 9));
    car.yaw += (car.speed * Math.tan(steerAngle)) / 2.7 * dt;
    car.x += Math.sin(car.yaw) * car.speed * dt;
    car.z += Math.cos(car.yaw) * car.speed * dt;
    const d = Math.hypot(tg.x - car.x, tg.z - car.z);
    minD = Math.min(minD, d);
    if (closeAt < 0 && d < RAM_RANGE) closeAt = t;
  }
  return { car, minD, closeAt };
}

const sense = (o: Partial<PursuitSense>): PursuitSense => ({
  pos: { x: 0, z: 0 },
  yaw: 0,
  speed: 20,
  target: { x: 0, z: 50 },
  targetVel: { x: 0, z: 20 },
  targetYaw: 0,
  left: Infinity,
  center: Infinity,
  right: Infinity,
  maxSpeed: 45,
  ...o,
});

describe("perseguição: motorista da viatura", () => {
  it("vira para o lado do jogador e acelera atrás dele", () => {
    expect(new PursuitDriver().update(1 / 30, sense({ target: { x: 20, z: 40 } })).steer).toBeGreaterThan(0.3);
    expect(new PursuitDriver().update(1 / 30, sense({ target: { x: -20, z: 40 } })).steer).toBeLessThan(-0.3);
    const ahead = new PursuitDriver().update(1 / 30, sense({ target: { x: 0, z: 80 } }));
    expect(ahead.throttle).toBe(1);
    expect(Math.abs(ahead.steer)).toBeLessThan(0.05);
  });

  it("mira à frente do jogador e, de perto, na quina traseira do lado em que está", () => {
    const far = new PursuitDriver().update(1 / 30, sense({ target: { x: 0, z: 40 }, targetVel: { x: 20, z: 0 }, targetYaw: Math.PI / 2 }));
    expect(far.aim.x).toBeGreaterThan(10);
    // viatura atrás e à direita do jogador (que vai para +z): mira atrás dele, à direita
    const close = new PursuitDriver().update(1 / 30, sense({ pos: { x: 1.5, z: -8 }, target: { x: 0, z: 0 }, targetVel: { x: 0, z: 25 } }));
    expect(close.aim.z).toBeLessThan(6.5);
    expect(close.aim.x).toBeGreaterThan(0.6);
  });

  it("parede na frente: freia e vira para o lado mais livre", () => {
    const c = new PursuitDriver().update(1 / 30, sense({ speed: 25, center: 10, left: 6, right: 30 }));
    expect(c.steer).toBeGreaterThan(0.3);
    expect(c.throttle).toBe(-1);
    const l = new PursuitDriver().update(1 / 30, sense({ speed: 25, center: 10, left: 30, right: 6 }));
    expect(l.steer).toBeLessThan(-0.3);
  });

  it("travada contra a parede: depois de um tempo dá ré com o volante ao contrário", () => {
    const d = new PursuitDriver();
    let c = d.update(0.1, sense({ speed: 0, target: { x: 10, z: 60 } }));
    for (let i = 0; i < 14; i++) c = d.update(0.1, sense({ speed: 0, target: { x: 10, z: 60 } }));
    expect(c.throttle).toBe(-1);
    expect(c.steer).toBeLessThan(0);
    // a ré dura pouco e volta a perseguir
    for (let i = 0; i < 15; i++) c = d.update(0.1, sense({ speed: -3, target: { x: 10, z: 60 } }));
    expect(c.throttle).toBeGreaterThan(0);
  });

  it("jogador atrás e perto com a viatura parada: manobra de ré", () => {
    const c = new PursuitDriver().update(1 / 30, sense({ speed: 1, target: { x: 2, z: -10 }, targetVel: { x: 0, z: 0 } }));
    expect(c.throttle).toBe(-1);
  });

  it("alcança um carro a 90 km/h em linha reta e chega para encostar", () => {
    const r = simulate(new PursuitDriver(), { x: -15, z: -60, yaw: 0, speed: 15 }, (t) => ({ x: 0, z: 25 * t, vx: 0, vz: 25 }), 25);
    expect(r.closeAt).toBeGreaterThan(0);
    expect(r.closeAt).toBeLessThan(15);
    expect(r.minD).toBeLessThan(4);
  });

  it("jogador parando: a viatura não empurra o carro dele (encostada, freia)", () => {
    // encostada atrás (4,5 m de centro a centro), o jogador quase parado ou sendo empurrado a 3 m/s
    for (const [speed, tv] of [[1, 0.5], [3, 3], [0.3, 0]] as const) {
      const c = new PursuitDriver().update(1 / 30, sense({ pos: { x: 0, z: -4.5 }, speed, target: { x: 0, z: 0 }, targetVel: { x: 0, z: tv } }));
      expect(c.throttle).toBeLessThanOrEqual(0);
    }
  });

  it("jogador freando forte a 115 km/h: a viatura atrás freia junto e não bate", () => {
    // como no teste de ponta a ponta: viatura 19 m atrás, as duas a 32 m/s; o
    // jogador freia a 10 m/s² até parar. Antes a viatura seguia acelerando
    // ("a velocidade dele + 4 m/s"), batia e empurrava o carro freado
    const v0 = 32;
    const a = 10;
    const tStop = v0 / a;
    const pos = (t: number) => (t < tStop ? v0 * t - (a * t * t) / 2 : (v0 * v0) / (2 * a));
    const vel = (t: number) => Math.max(0, v0 - a * t);
    const r = simulate(new PursuitDriver(), { x: 0, z: -19, yaw: 0, speed: v0 }, (t) => ({ x: 0, z: pos(t), vx: 0, vz: vel(t) }), 10, 45);
    // carros de 4,5 m: de centro a centro, menos de 5 m é batida
    expect(r.minD).toBeGreaterThan(5);
    expect(Math.abs(r.car.speed)).toBeLessThan(0.85);
  });

  it("freada curta: a viatura volta a perseguir quando o jogador acelera de novo", () => {
    // freia 1 s (de 30 para 20 m/s) e segue a 20 m/s: a viatura volta a encostar
    const pos = (t: number) => (t < 1 ? 30 * t - 5 * t * t : 25 + 20 * (t - 1));
    const vel = (t: number) => (t < 1 ? 30 - 10 * t : 20);
    const r = simulate(new PursuitDriver(), { x: 0, z: -25, yaw: 0, speed: 30 }, (t) => ({ x: 0, z: pos(t), vx: 0, vz: vel(t) }), 15, 45);
    expect(r.minD).toBeLessThan(4);
  });

  it("jogador parando na frente: a viatura chega e para atrás dele, sem encostar", () => {
    // jogador já devagar (4 m/s) parando em 2 s; viatura 30 m atrás a 54 km/h
    // (a simulação não tem batida: o que se confere é onde a viatura para)
    const pos = (t: number) => (t < 2 ? 4 * t - t * t : 4);
    const vel = (t: number) => Math.max(0, 4 - 2 * t);
    const r = simulate(new PursuitDriver(), { x: 0, z: -30, yaw: 0, speed: 15 }, (t) => ({ x: 0, z: pos(t), vx: 0, vz: vel(t) }), 15);
    const gap = 4 - r.car.z;
    // abaixo de 0,8 m/s ela só solta o acelerador (no jogo, o freio motor termina de parar)
    expect(Math.abs(r.car.speed)).toBeLessThan(0.85);
    expect(r.minD).toBeGreaterThan(STOP_GAP - 2.5);
    expect(gap).toBeLessThan(STOP_GAP + 4);
  });

  it("acompanha uma curva longa do jogador sem perder o rastro", () => {
    // jogador numa curva de 120 m de raio a 22 m/s
    const R = 120;
    const w = 22 / R;
    const tgt = (t: number) => ({ x: R - R * Math.cos(w * t), z: R * Math.sin(w * t), vx: 22 * Math.sin(w * t), vz: 22 * Math.cos(w * t) });
    const r = simulate(new PursuitDriver(), { x: 0, z: -40, yaw: 0, speed: 18 }, tgt, 20);
    const end = tgt(20);
    expect(Math.hypot(end.x - r.car.x, end.z - r.car.z)).toBeLessThan(25);
  });
});

describe("perseguição: regras", () => {
  it("força extra do motor cresce com a distância e fica perto de normal de perto", () => {
    expect(catchUp(10).power).toBeCloseTo(1.15);
    expect(catchUp(200).power).toBeCloseTo(1.55);
    expect(catchUp(60).power).toBeGreaterThan(catchUp(30).power);
    expect(catchUp(200).top).toBeLessThan(1.2);
  });

  it("policiais descem a pé na hora; dirigindo, só se o jogador parar", () => {
    expect(shouldDeploy(DEPLOY_RANGE - 1, false, 0)).toBe(true);
    expect(shouldDeploy(DEPLOY_RANGE - 1, true, 0)).toBe(false);
    expect(shouldDeploy(DEPLOY_RANGE - 1, true, STOP_TIME)).toBe(true);
    expect(shouldDeploy(DEPLOY_RANGE + 5, false, 10)).toBe(false);
  });

  it("viatura desiste longe, sem ver o jogador ou virada", () => {
    expect(pursuitLost(40, 0, 0)).toBe(false);
    expect(pursuitLost(160, 0, 0)).toBe(true);
    expect(pursuitLost(80, 8, 0)).toBe(true);
    expect(pursuitLost(40, 5, 0)).toBe(false);
    expect(pursuitLost(30, 0, 4)).toBe(true);
  });
});
