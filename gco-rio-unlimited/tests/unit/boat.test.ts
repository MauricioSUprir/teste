import { describe, expect, it } from "vitest";
import {
  ARRAIA,
  BOAT_SPECS,
  type BoatEvent,
  type BoatInput,
  type BoatSpec,
  type BoatState,
  type BoatWorld,
  GAROUPA,
  SIRI,
  boatSpeed,
  floatingState,
  helmPosition,
  planingTrim,
  stepBoat,
} from "../../src/sea/boat";
import { AI_ARRIVE, AI_BOAT_ROUTES, BOAT_SPOTS, PIER, SEA_ESCAPE_BOOST, fingerZs, marinaSpots, seaEscapeBoost, steerToward } from "../../src/sea/marina";
import { createHillHeight, createOrlaLayout, sandHeightAt } from "../../src/world/orla/layout";
import { PRAIA } from "../../src/world/orla/praia";
import { WATER_Y } from "../../src/world/orla/sea";
import { COAST_ROCKS, coastRockAt, inRock } from "../../src/world/orla/coastRocks";
import { createRegionTerrain } from "../../src/world/regiao/terreno";
import { PATIO } from "../../src/world/regiao/buildBairros";

/** Mar parado e fundo: tudo água funda, sem ondas. */
const openSea: BoatWorld = {
  depth: () => 20,
  surface: () => 0,
  bounds: { x0: -5000, x1: 5000, z0: -5000, z1: 5000 },
};

const run = (s: BoatState, spec: BoatSpec, w: BoatWorld, input: BoatInput, secs: number, dt = 1 / 60): BoatEvent[] => {
  const ev: BoatEvent[] = [];
  for (let t = 0; t < secs; t += dt) ev.push(...stepBoat(s, input, spec, w, dt));
  return ev;
};

describe("barco: motor e leme", () => {
  it("cada barco chega perto da velocidade máxima e não passa dela", () => {
    for (const spec of BOAT_SPECS) {
      const s = floatingState(0, 0, 0);
      run(s, spec, openSea, { throttle: 1, steer: 0 }, 60);
      expect(s.u).toBeGreaterThan(spec.top * 0.95);
      expect(s.u).toBeLessThan(spec.top * 1.01);
    }
    // a lancha é bem mais rápida que o barco de pesca
    expect(ARRAIA.top).toBeGreaterThan(GAROUPA.top * 2);
  });

  it("anda para onde a proa aponta (yaw 0 = +z)", () => {
    const s = floatingState(0, 0, 0);
    run(s, ARRAIA, openSea, { throttle: 1, steer: 0 }, 5);
    expect(s.z).toBeGreaterThan(20);
    expect(Math.abs(s.x)).toBeLessThan(0.01);
  });

  it("solto, vai parando aos poucos; de ré, anda para trás devagar", () => {
    const s = floatingState(0, 0, 0);
    run(s, ARRAIA, openSea, { throttle: 1, steer: 0 }, 20);
    run(s, ARRAIA, openSea, { throttle: 0, steer: 0 }, 20);
    expect(s.u).toBeLessThan(1.5);
    expect(s.u).toBeGreaterThanOrEqual(0);
    const r = floatingState(0, 0, 0);
    run(r, ARRAIA, openSea, { throttle: -1, steer: 0 }, 20);
    expect(r.u).toBeLessThan(-ARRAIA.reverse * 0.8);
    expect(r.u).toBeGreaterThan(-ARRAIA.reverse * 1.05);
    expect(r.z).toBeLessThan(0);
  });

  it("leme para a direita vira para a direita; de ré vira ao contrário", () => {
    const s = floatingState(0, 0, 0);
    run(s, ARRAIA, openSea, { throttle: 0.6, steer: 1 }, 2);
    expect(s.yaw).toBeGreaterThan(0.3);
    // de ré, leme para a direita: a popa vai para a direita e a proa para a esquerda
    const r = floatingState(0, 0, 0);
    run(r, ARRAIA, openSea, { throttle: -1, steer: 1 }, 2);
    expect(r.yaw).toBeLessThan(-0.05);
    expect(r.yaw).toBeGreaterThan(-1.5);
  });

  it("parado, sem motor, o leme não vira (o barco de pesca nem com o motor)", () => {
    const s = floatingState(0, 0, 0);
    run(s, GAROUPA, openSea, { throttle: 0, steer: 1 }, 3);
    expect(Math.abs(s.yaw)).toBeLessThan(0.01);
  });

  it("a lancha escorrega de lado na curva; o barco de pesca quase não", () => {
    const slide = (spec: BoatSpec) => {
      const s = floatingState(0, 0, 0);
      run(s, spec, openSea, { throttle: 1, steer: 0 }, 30);
      let max = 0;
      for (let i = 0; i < 120; i++) {
        stepBoat(s, { throttle: 1, steer: 1 }, spec, openSea, 1 / 60);
        max = Math.max(max, Math.abs(s.v) / Math.max(1, boatSpeed(s)));
      }
      return max;
    };
    expect(slide(ARRAIA)).toBeGreaterThan(0.12);
    expect(slide(GAROUPA)).toBeLessThan(slide(ARRAIA) * 0.6);
  });

  it("de volta à reta, o escorregão some", () => {
    const s = floatingState(0, 0, 0);
    run(s, SIRI, openSea, { throttle: 1, steer: 1 }, 6);
    run(s, SIRI, openSea, { throttle: 1, steer: 0 }, 6);
    expect(Math.abs(s.v)).toBeLessThan(0.2);
  });
});

describe("barco: raso, terra e limites", () => {
  // praia: a água fica rasa conforme z cresce; terra a partir de z = 100
  const beach: BoatWorld = {
    depth: (_x, z) => Math.max(0, (100 - z) * 0.05),
    surface: () => 0,
    bounds: { x0: -5000, x1: 5000, z0: -5000, z1: 5000 },
  };

  it("indo para a praia, raspa no fundo e para antes da areia", () => {
    const s = floatingState(0, 0, 0);
    const ev = run(s, ARRAIA, beach, { throttle: 1, steer: 0 }, 20);
    expect(s.aground).toBe(true);
    expect(s.z).toBeLessThan(100);
    expect(boatSpeed(s)).toBeLessThan(1);
    expect(ev.some((e) => e.kind === "encalhou" || e.kind === "batida")).toBe(true);
  });

  it("chegando rápido numa praia íngreme, para na beira encalhado (sem quicar) e sai de ré", () => {
    // fundo sobe 30 cm por metro: a lancha a toda chega na areia antes de frear
    const steep: BoatWorld = { ...beach, depth: (_x, z) => Math.max(0, (100 - z) * 0.3) };
    const s = floatingState(0, 40, 0);
    const ev = run(s, ARRAIA, steep, { throttle: 1, steer: 0 }, 12);
    expect(s.aground).toBe(true);
    expect(s.z + ARRAIA.length / 2).toBeLessThan(101);
    expect(Math.abs(boatSpeed(s))).toBeLessThan(0.5);
    expect(ev.some((e) => e.kind === "encalhou")).toBe(true);
    // a areia amortece: a batida conta a metade da velocidade
    for (const e of ev) if (e.kind === "batida") expect(e.speed).toBeLessThan(ARRAIA.top * 0.6);
    const z0 = s.z;
    run(s, ARRAIA, steep, { throttle: -1, steer: 0 }, 6);
    expect(s.aground).toBe(false);
    expect(s.z).toBeLessThan(z0 - 5);
  });

  it("encalhado com o centro no seco (a onda baixou), sai de ré em poucos segundos", () => {
    // a beira vai e vem com a onda: o barco pode ficar com o meio do casco na areia seca
    const gentle: BoatWorld = { ...beach, depth: (_x, z) => Math.max(0, (100 - z) * 0.09) };
    const s = floatingState(0, 100 + 0.5, 0);
    run(s, ARRAIA, gentle, { throttle: 0, steer: 0 }, 0.5);
    expect(s.aground).toBe(true);
    const z0 = s.z;
    run(s, ARRAIA, gentle, { throttle: -1, steer: 0 }, 6);
    expect(s.z).toBeLessThan(z0 - 8);
  });

  it("encalhado, sai de ré para a água funda", () => {
    const s = floatingState(0, 0, 0);
    run(s, SIRI, beach, { throttle: 1, steer: 0 }, 20);
    const z0 = s.z;
    run(s, SIRI, beach, { throttle: -1, steer: 0 }, 15);
    expect(s.z).toBeLessThan(z0 - 5);
  });

  it("bater no cais para o barco e avisa a batida com a velocidade", () => {
    const quay: BoatWorld = { ...openSea, solid: (_x, z) => z > 60 };
    const s = floatingState(0, 0, 0);
    const ev = run(s, ARRAIA, quay, { throttle: 1, steer: 0 }, 10);
    const hit = ev.find((e) => e.kind === "batida");
    expect(hit).toBeDefined();
    expect(hit && hit.kind === "batida" ? hit.speed : 0).toBeGreaterThan(5);
    expect(s.z + ARRAIA.length / 2).toBeLessThan(61);
  });

  it("não sai da área navegável", () => {
    const w: BoatWorld = { ...openSea, bounds: { x0: -100, x1: 100, z0: -100, z1: 100 } };
    const s = floatingState(0, 0, 0);
    const ev = run(s, ARRAIA, w, { throttle: 1, steer: 0 }, 30);
    expect(s.z).toBeLessThanOrEqual(100);
    expect(ev.some((e) => e.kind === "limite")).toBe(true);
  });
});

describe("barco: na onda", () => {
  it("o casco sobe e desce com a água e inclina com a onda", () => {
    let t = 0;
    const wave: BoatWorld = { ...openSea, surface: (_x, z) => 0.6 * Math.sin(z * 0.35 - t * 1.5) };
    const s = floatingState(0, 0, 0);
    let ymin = Infinity;
    let ymax = -Infinity;
    let pmax = 0;
    for (let i = 0; i < 600; i++) {
      t += 1 / 60;
      stepBoat(s, { throttle: 0, steer: 0 }, SIRI, wave, 1 / 60);
      if (i > 120) {
        ymin = Math.min(ymin, s.y);
        ymax = Math.max(ymax, s.y);
        pmax = Math.max(pmax, Math.abs(s.pitch));
      }
    }
    expect(ymax - ymin).toBeGreaterThan(0.3);
    expect(pmax).toBeGreaterThan(0.05);
  });

  it("a lancha levanta o bico ao acelerar e deita para dentro da curva", () => {
    expect(planingTrim(ARRAIA, ARRAIA.trimAt)).toBeCloseTo(ARRAIA.trim);
    expect(planingTrim(ARRAIA, 0)).toBe(0);
    const s = floatingState(0, 0, 0);
    run(s, ARRAIA, openSea, { throttle: 1, steer: 0 }, 3);
    expect(s.pitch).toBeGreaterThan(0.03);
    run(s, ARRAIA, openSea, { throttle: 1, steer: 1 }, 2);
    // virando para a direita, deita para a direita (roll > 0 = lado direito baixo)
    expect(s.roll).toBeGreaterThan(0.02);
  });

  it("o piloto fica no convés, perto do centro do barco", () => {
    for (const spec of BOAT_SPECS) {
      const s = floatingState(10, 20, 0.7, 0);
      const h = helmPosition(s, spec);
      expect(h.y).toBeCloseTo(spec.deck);
      expect(Math.hypot(h.x - 10, h.z - 20)).toBeLessThan(spec.length / 2);
    }
  });
});

describe("marina, colônia e barcos da IA", () => {
  const layout = createOrlaLayout();
  const hill = createHillHeight(layout.seed, layout.cityEnd);
  const terrain = createRegionTerrain(hill, layout.seed);
  /** Fundo do mar como o jogo usa: areia da praia ou relevo da região. */
  const floor = (x: number, z: number) => (Math.abs(x) <= PRAIA.half ? sandHeightAt(z) : terrain.natural(x, z));
  const depth = (x: number, z: number) => Math.max(0, WATER_Y - floor(x, z));

  it("o píer sai do cais do porto, dentro do pátio, e vai para o mar", () => {
    expect(PIER.x - PIER.width / 2).toBeGreaterThan(PATIO.x0);
    expect(PIER.x + PIER.width / 2).toBeLessThan(PATIO.x1);
    expect(PIER.z0).toBeCloseTo(PATIO.z0);
    expect(PIER.z1).toBeLessThan(PIER.z0 - 50);
    expect(fingerZs().length).toBeGreaterThanOrEqual(4);
  });

  it("cada barco da marina e da colônia fica em água funda o bastante, sem encostar em outro", () => {
    const spots = BOAT_SPOTS();
    expect(spots.filter((s) => s.place === "marina").length).toBe(6);
    expect(spots.filter((s) => s.place === "colonia").length).toBe(3);
    for (const s of spots) {
      // casco todo na água: centro, proa e popa
      const f = { x: Math.sin(s.yaw), z: Math.cos(s.yaw) };
      for (const k of [-0.45, 0, 0.45]) {
        const d = depth(s.x + f.x * s.spec.length * k, s.z + f.z * s.spec.length * k);
        expect(d, `${s.id} (${k})`).toBeGreaterThan(s.spec.draft + 0.15);
      }
      for (const o of spots) {
        if (o === s) continue;
        expect(Math.hypot(o.x - s.x, o.z - s.z), `${s.id} x ${o.id}`).toBeGreaterThan((s.spec.beam + o.spec.beam) / 2 + 0.8);
      }
    }
    // tem lancha, barco de pesca e bote para escolher
    expect(new Set(spots.map((s) => s.spec.kind)).size).toBe(3);
  });

  it("saindo reto pela proa, nenhum barco da colônia bate em outro fundeado", () => {
    const spots = BOAT_SPOTS().filter((s) => s.place === "colonia");
    for (const s of spots) {
      const f = { x: Math.sin(s.yaw), z: Math.cos(s.yaw) };
      for (let d = s.spec.length / 2; d <= 60; d += 1) {
        const px = s.x + f.x * d;
        const pz = s.z + f.z * d;
        for (const o of spots) {
          if (o === s) continue;
          const fo = { x: Math.sin(o.yaw), z: Math.cos(o.yaw) };
          const along = (px - o.x) * fo.x + (pz - o.z) * fo.z;
          const side = (px - o.x) * fo.z - (pz - o.z) * fo.x;
          const inside = Math.abs(along) < o.spec.length / 2 + 1 && Math.abs(side) < o.spec.beam / 2 + 1;
          expect(inside, `${s.id} a ${d} m bate em ${o.id}`).toBe(false);
        }
      }
    }
  });

  it("pedras das pontas da praia: o contorno na linha d'água bate com o tamanho da pedra", () => {
    for (const r of COAST_ROCKS) {
      // o centro é pedra; 70% do raio para fora, mar (ou areia) livre
      expect(inRock(r, r.x, r.z), r.name).toBe(true);
      expect(inRock(r, r.x + r.sx * 0.7, r.z), r.name).toBe(false);
      expect(inRock(r, r.x, r.z - r.sz * 0.7), r.name).toBe(false);
      // a pedra corta a água bem perto do tamanho da esfera nesse nível (rugosidade ±35%)
      const half = 0.5 * Math.sqrt(1 - ((-0.4 - r.y) / (r.sy / 2)) ** 2);
      let edge = 0;
      for (let d = 0; d < r.sx; d += 0.25) if (inRock(r, r.x + d, r.z)) edge = d;
      expect(edge / r.sx, r.name).toBeGreaterThan(half * 0.65);
      expect(edge / r.sx, r.name).toBeLessThan(half * 1.35);
    }
  });

  it("nenhum barco fundeado fica dentro de pedra nem sai reto contra ela", () => {
    for (const s of BOAT_SPOTS()) {
      const f = { x: Math.sin(s.yaw), z: Math.cos(s.yaw) };
      // casco com folga de 6 m (o barco gira para sair)
      for (const k of [-0.5, 0, 0.5]) expect(coastRockAt(s.x + f.x * s.spec.length * k, s.z + f.z * s.spec.length * k, 6), s.id).toBeNull();
      for (let d = s.spec.length / 2; d <= 60; d += 1) expect(coastRockAt(s.x + f.x * d, s.z + f.z * d, 2), `${s.id} a ${d} m`).toBeNull();
    }
  });

  it("os barcos da IA não passam pelas pedras", () => {
    for (const r of AI_BOAT_ROUTES) {
      const pts = r.points;
      for (let i = 0; i < pts.length; i++) {
        const [ax, az] = pts[i]!;
        const [bx, bz] = pts[(i + 1) % pts.length]!;
        const n = Math.ceil(Math.hypot(bx - ax, bz - az));
        for (let k = 0; k <= n; k++) expect(coastRockAt(ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n, 15), `${r.id} trecho ${i}`).toBeNull();
      }
    }
  });

  it("na pedra o barco bate e volta, não atravessa", () => {
    const rock = COAST_ROCKS[2]!;
    const w: BoatWorld = { ...openSea, solid: (x, z) => coastRockAt(x, z) !== null };
    // vindo do leste, a toda, rumo à pedra (oeste: yaw −π/2)
    const s = floatingState(rock.x + 70, rock.z, -Math.PI / 2);
    const ev = run(s, ARRAIA, w, { throttle: 1, steer: 0 }, 10);
    expect(ev.some((e) => e.kind === "batida")).toBe(true);
    expect(coastRockAt(s.x, s.z)).toBeNull();
    expect(s.x).toBeGreaterThan(rock.x + 30);
  });

  it("fuga pelo mar: só no barco, em água funda e fora da vista da polícia", () => {
    expect(seaEscapeBoost(true, 10, false)).toBe(SEA_ESCAPE_BOOST);
    expect(SEA_ESCAPE_BOOST).toBeGreaterThan(1);
    expect(seaEscapeBoost(false, 10, false)).toBe(1); // nadando ou a pé
    expect(seaEscapeBoost(true, 2, false)).toBe(1); // no raso, perto da praia
    expect(seaEscapeBoost(true, 10, true)).toBe(1); // a polícia está vendo
  });

  it("os barcos da marina não ficam em cima do píer nem dos dedos", () => {
    for (const s of marinaSpots()) {
      const near = Math.abs(s.x - PIER.x) - s.spec.length / 2;
      expect(near).toBeGreaterThan(PIER.width / 2 + 0.3);
      for (const z of fingerZs()) expect(Math.abs(s.z - z)).toBeGreaterThan(PIER.fingerWidth / 2 + s.spec.beam / 2);
    }
  });

  it("os barcos da IA andam em água funda, longe da praia e da marina", () => {
    for (const r of AI_BOAT_ROUTES) {
      const pts = r.points;
      for (let i = 0; i < pts.length; i++) {
        const [ax, az] = pts[i]!;
        const [bx, bz] = pts[(i + 1) % pts.length]!;
        for (let t = 0; t <= 1; t += 0.05) {
          const x = ax + (bx - ax) * t;
          const z = az + (bz - az) * t;
          expect(depth(x, z), `${r.id} em ${x.toFixed(0)},${z.toFixed(0)}`).toBeGreaterThan(4);
          expect(z).toBeLessThan(-180);
        }
      }
    }
  });

  it("o barco da IA segue a volta inteira sozinho", () => {
    const route = AI_BOAT_ROUTES[0]!;
    const sea: BoatWorld = { depth: () => 30, surface: () => 0, bounds: { x0: -5000, x1: 5000, z0: -5000, z1: 5000 } };
    const [x0, z0] = route.points[0]!;
    const s = floatingState(x0, z0, Math.atan2(route.points[1]![0] - x0, route.points[1]![1] - z0));
    let target = 1;
    let laps = 0;
    for (let t = 0; t < 1500 && laps < 1; t += 0.1) {
      const [tx, tz] = route.points[target]!;
      if (Math.hypot(tx - s.x, tz - s.z) < AI_ARRIVE) {
        target = (target + 1) % route.points.length;
        if (target === 1) laps++;
      }
      stepBoat(s, { throttle: route.throttle, steer: steerToward(s.x, s.z, s.yaw, tx, tz) }, route.spec, sea, 0.1);
    }
    expect(laps).toBe(1);
  });
});
