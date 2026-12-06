import { describe, expect, it } from "vitest";
import { ALBATROZ } from "../../src/air/flight";
import { AI_SPEED, GATE, type Route, departureRoute, holdRoute, landingRoute, onRunway, poseAt } from "../../src/air/route";
import { createOrlaLayout } from "../../src/world/orla/layout";
import { createDistrictLots, lotCorners } from "../../src/world/regiao/bairros";
import { AERO, onAirfield } from "../../src/world/regiao/plano";
import { createRegion } from "../../src/world/regiao/regiao";

const layout = createOrlaLayout(2026);
const region = createRegion(layout);
const R = AERO.runway;

const angle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** Menor folga (m) entre o avião e o relevo nos trechos no ar, longe da pista. */
function minClearance(route: Route, nearRunway: number): { gap: number; x: number; z: number } {
  let best = { gap: Infinity, x: 0, z: 0 };
  for (const p of route.pts) {
    if (p.ground) continue;
    const dx = Math.max(R.x0 - p.x, 0, p.x - R.x1);
    if (dx < nearRunway && Math.abs(p.z - R.z) < 60) continue;
    const gap = p.y - region.height(p.x, p.z);
    if (gap < best.gap) best = { gap, x: p.x, z: p.z };
  }
  return best;
}

describe("aeródromo: o vale da pista", () => {
  it("o chão da pista e do pátio é plano, logo abaixo do piso", () => {
    for (let x = R.x0; x <= R.x1; x += 40) {
      for (const dz of [-R.w / 2, 0, R.w / 2]) expect(region.height(x, R.z + dz)).toBeCloseTo(AERO.floor - 0.04, 3);
    }
    const A = AERO.apron;
    for (let x = A.x0; x <= A.x1; x += 25) expect(region.height(x, A.z0 + 4)).toBeCloseTo(AERO.floor - 0.04, 3);
  });

  it("o acesso de carro sai da Rua das Acácias sem atravessar nenhuma casa e sem rampa forte", () => {
    const lots = createDistrictLots(region.net, layout.seed);
    const hw = AERO.driveWidth / 2 + 1;
    const pts = AERO.drive;
    for (let i = 0; i + 1 < pts.length; i++) {
      const [ax, az] = pts[i]!;
      const [bx, bz] = pts[i + 1]!;
      for (let t = 0; t <= 1; t += 0.1) {
        const x = ax + (bx - ax) * t;
        const z = az + (bz - az) * t;
        for (const l of lots) {
          if (Math.hypot(l.x - x, l.z - z) > 30) continue;
          const c = lotCorners(l);
          const xs = c.map((q) => q[0]);
          const zs = c.map((q) => q[1]);
          const inside = x > Math.min(...xs) - hw && x < Math.max(...xs) + hw && z > Math.min(...zs) - hw && z < Math.max(...zs) + hw;
          expect(inside, `casa em (${l.x.toFixed(0)}, ${l.z.toFixed(0)}) no acesso (${x.toFixed(0)}, ${z.toFixed(0)})`).toBe(false);
        }
      }
    }
    // relevo no caminho: sem degrau forte (o jardim e o aeródromo ficam na mesma altura)
    // (a partir da borda do Jardim: antes disso é o cruzamento, com o asfalto da rua por cima)
    let prev = region.height(-240, 1066);
    for (let x = -240; x >= pts[pts.length - 1]![0]; x -= 4) {
      const h = region.height(x, 1066);
      expect(Math.abs(h - prev) / 4).toBeLessThan(0.1);
      prev = h;
    }
  });
});

describe("aeródromo: rotas dos aviões da IA", () => {
  const stands = AERO.aiStands;
  const deps = stands.map((s, i) => departureRoute(s, i));
  const lands = stands.map((s, i) => landingRoute(s, i));
  const hold = holdRoute();

  it("a saída começa parada na vaga e termina no portão, rumo norte", () => {
    deps.forEach((r, i) => {
      const a = r.pts[0]!;
      const b = r.pts[r.pts.length - 1]!;
      expect(a.x).toBeCloseTo(stands[i]!.x, 6);
      expect(a.z).toBeCloseTo(stands[i]!.z, 6);
      expect(a.v).toBe(0);
      expect(Math.hypot(b.x - GATE.x, b.z - GATE.z)).toBeLessThan(0.5);
      expect(angle(b.yaw - GATE.yaw)).toBeCloseTo(0, 6);
      expect(b.y).toBeCloseTo(GATE.y, 3);
    });
  });

  it("o pouso começa no portão e termina parado na vaga, nariz para o oeste", () => {
    lands.forEach((r, i) => {
      const a = r.pts[0]!;
      const b = r.pts[r.pts.length - 1]!;
      expect(Math.hypot(a.x - GATE.x, a.z - GATE.z)).toBeLessThan(0.01);
      expect(Math.hypot(b.x - stands[i]!.x, b.z - stands[i]!.z)).toBeLessThan(0.5);
      expect(angle(b.yaw - stands[i]!.yaw)).toBeCloseTo(0, 4);
      expect(b.v).toBe(0);
      expect(b.ground).toBe(true);
    });
  });

  it("a volta de espera fecha no portão", () => {
    const a = hold.pts[0]!;
    const b = hold.pts[hold.pts.length - 1]!;
    expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeLessThan(0.5);
    expect(angle(a.yaw - b.yaw)).toBeCloseTo(0, 4);
  });

  it("no ar, folga de pelo menos 35 m sobre o relevo (fora da reta da pista)", () => {
    for (const r of [...deps, ...lands, hold]) {
      const c = minClearance(r, 600);
      expect(c.gap, `${r.name}: ${c.gap.toFixed(1)} m em (${c.x.toFixed(0)}, ${c.z.toFixed(0)})`).toBeGreaterThan(35);
    }
  });

  it("na reta final sobre o Jardim do Alto: 20 m acima do chão e nenhuma casa embaixo", () => {
    for (const r of lands) {
      for (const p of r.pts) {
        if (p.ground || onRunway(p.x, p.z, 0) || p.x < -250) continue;
        const gap = p.y - region.height(p.x, p.z);
        expect(gap, `${r.name} em (${p.x.toFixed(0)}, ${p.z.toFixed(0)})`).toBeGreaterThan(20);
      }
    }
    // casas perto da linha da pista (a asa tem 7,7 m de cada lado): o avião passa 20 m acima do telhado
    const lots = createDistrictLots(region.net, layout.seed);
    const r = lands[0]!;
    for (const l of lots) {
      if (l.x < -260 || l.x > 300) continue;
      const near = Math.min(...lotCorners(l).map((c) => Math.abs(c[1] - R.z)));
      if (near > 15) continue;
      const roof = l.y + l.floors * 3.2 + 3;
      const p = r.pts.reduce((a, b) => (Math.abs(b.x - l.x) < Math.abs(a.x - l.x) && Math.abs(b.z - R.z) < 1 ? b : a));
      expect(p.y - roof, `casa em (${l.x.toFixed(0)}, ${l.z.toFixed(0)})`).toBeGreaterThan(20);
    }
  });

  it("no chão, as rodas ficam na pista ou no pátio e as asas não pegam o hangar", () => {
    const H = AERO.hangar;
    const half = ALBATROZ.span / 2;
    for (const r of [...deps, ...lands]) {
      for (const p of r.pts) {
        if (!p.ground) continue;
        expect(onAirfield(p.x, p.z, 0.5), `${r.name} em (${p.x.toFixed(1)}, ${p.z.toFixed(1)})`).toBe(true);
        for (const side of [-1, 1]) {
          const wx = p.x + Math.cos(p.yaw) * half * side;
          const wz = p.z - Math.sin(p.yaw) * half * side;
          const inHangar = wx > H.x0 - 1 && wx < H.x1 + 1 && wz > H.z0 - 1 && wz < H.z1 + 1;
          expect(inHangar, `${r.name}: asa no hangar em (${wx.toFixed(1)}, ${wz.toFixed(1)})`).toBe(false);
        }
      }
    }
  });

  it("no ar, voa acima do estol e com a asa inclinada no máximo 43°", () => {
    for (const r of [...deps, ...lands, hold]) {
      for (const p of r.pts) {
        expect(Math.abs(p.roll)).toBeLessThanOrEqual(0.75 + 1e-9);
        if (!p.ground) expect(p.v, `${r.name} s=${p.s.toFixed(0)}`).toBeGreaterThan(ALBATROZ.stall * 1.1);
      }
    }
  });

  it("decola e toca dentro da pista, com sobra", () => {
    for (const r of deps) {
      const lift = r.pts.find((p) => !p.ground)!;
      expect(lift.x).toBeGreaterThan(R.x0 + 200);
      expect(lift.v).toBeCloseTo(AI_SPEED.liftoff, 0);
    }
    for (const r of lands) {
      const td = r.pts.find((p, i) => i > 0 && p.ground)!;
      expect(td.x).toBeLessThan(R.x1 - 60);
      expect(td.x).toBeGreaterThan(R.x1 - 250);
      // pousa freando e não passa da cabeceira oeste
      expect(Math.min(...r.pts.map((p) => p.x))).toBeGreaterThan(R.x0);
    }
  });

  it("poseAt interpola entre os pontos e segue o rumo sem dar volta", () => {
    const r = deps[0]!;
    const p = poseAt(r, 101);
    const a = r.pts.find((q) => q.s >= 100)!;
    expect(Math.abs(p.x - a.x)).toBeLessThan(2.1);
    expect(poseAt(r, -5).s).toBe(0);
    expect(poseAt(r, r.length + 10)).toBe(r.pts[r.pts.length - 1]);
  });
});
