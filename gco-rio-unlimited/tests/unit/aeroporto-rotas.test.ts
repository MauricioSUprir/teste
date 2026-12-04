import { describe, expect, it } from "vitest";
import { ALBATROZ } from "../../src/air/flight";
import { type Route, poseAt } from "../../src/air/route";
import {
  AI_GATES,
  AP_GATE,
  AP_HOLD_SHORT,
  apHoldRoute,
  apLandingRoute,
  apTakeoffRoute,
  apTaxiOutRoute,
  runwayClearS,
} from "../../src/air/routeAeroporto";
import { createOrlaLayout } from "../../src/world/orla/layout";
import { AEROPORTO, onAirside } from "../../src/world/regiao/aeroporto";
import { createRegion } from "../../src/world/regiao/regiao";

const region = createRegion(createOrlaLayout(2026));
const A = AEROPORTO;
const R = A.runway;
const angle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const outs = AI_GATES.map((g, i) => apTaxiOutRoute(g, i));
const tos = AI_GATES.map((_, i) => apTakeoffRoute(i));
const lands = AI_GATES.map((g, i) => apLandingRoute(g, i));
const hold = apHoldRoute();
const first = (r: Route) => r.pts[0]!;
const last = (r: Route) => r.pts[r.pts.length - 1]!;

describe("aeroporto grande: rotas dos aviões da IA", () => {
  it("as rotas se emendam: portão → ponto de espera → portão Q → portão", () => {
    AI_GATES.forEach((g, i) => {
      const o = outs[i]!;
      expect(first(o).x).toBeCloseTo(g.x, 6);
      expect(first(o).z).toBeCloseTo(g.z, 6);
      expect(first(o).v).toBe(0);
      expect(Math.hypot(last(o).x - AP_HOLD_SHORT.x, last(o).z - AP_HOLD_SHORT.z)).toBeLessThan(0.5);
      expect(angle(last(o).yaw - AP_HOLD_SHORT.yaw)).toBeCloseTo(0, 4);
      expect(last(o).v).toBe(0);
      const t = tos[i]!;
      expect(Math.hypot(first(t).x - AP_HOLD_SHORT.x, first(t).z - AP_HOLD_SHORT.z)).toBeLessThan(0.01);
      expect(Math.hypot(last(t).x - AP_GATE.x, last(t).z - AP_GATE.z)).toBeLessThan(0.5);
      expect(angle(last(t).yaw - AP_GATE.yaw)).toBeCloseTo(0, 4);
      expect(last(t).y).toBeCloseTo(AP_GATE.y, 3);
      const l = lands[i]!;
      expect(Math.hypot(first(l).x - AP_GATE.x, first(l).z - AP_GATE.z)).toBeLessThan(0.01);
      expect(Math.hypot(last(l).x - g.x, last(l).z - g.z)).toBeLessThan(0.5);
      expect(angle(last(l).yaw - g.yaw)).toBeCloseTo(0, 4);
      expect(last(l).v).toBe(0);
      expect(last(l).ground).toBe(true);
    });
    expect(Math.hypot(first(hold).x - last(hold).x, first(hold).z - last(hold).z)).toBeLessThan(0.5);
    expect(angle(first(hold).yaw - last(hold).yaw)).toBeCloseTo(0, 4);
  });

  it("o pushback anda de ré: o nariz fica virado para o terminal no começo", () => {
    const o = outs[0]!;
    const p = poseAt(o, 10);
    expect(p.z).toBeLessThan(AI_GATES[0]!.z - 9);
    expect(Math.abs(angle(p.yaw))).toBeLessThan(0.01);
  });

  it("no chão, as rodas ficam no pavimento e as asas e a cauda não entram no terminal, nos hangares, nos bombeiros nem nos aviões parados", () => {
    const half = ALBATROZ.span / 2;
    const boxes = [
      { ...A.terminal, name: "terminal" },
      ...A.hangars.map((h, i) => ({ ...h, name: `hangar ${i}` })),
      { ...A.fire, name: "bombeiros" },
    ];
    for (const [ri, r] of [...outs, ...tos, ...lands].entries()) {
      const mine = AI_GATES[ri % AI_GATES.length]!;
      const parked = AI_GATES.filter((g) => g !== mine).map((g) => ({ x0: g.x - half, x1: g.x + half, z0: g.z - ALBATROZ.tail, z1: g.z + 7.2, name: `avião no portão ${g.x}` }));
      for (const p of r.pts) {
        if (!p.ground) continue;
        expect(onAirside(p.x, p.z, 0.5), `${r.name}: rodas fora do pavimento em (${p.x.toFixed(1)}, ${p.z.toFixed(1)})`).toBe(true);
        const fx = Math.sin(p.yaw);
        const fz = Math.cos(p.yaw);
        const pts = [
          [p.x + Math.cos(p.yaw) * half, p.z - Math.sin(p.yaw) * half],
          [p.x - Math.cos(p.yaw) * half, p.z + Math.sin(p.yaw) * half],
          [p.x - fx * ALBATROZ.tail, p.z - fz * ALBATROZ.tail],
          [p.x + fx * 7, p.z + fz * 7],
        ];
        for (const [x, z] of pts) {
          for (const b of [...boxes, ...parked]) {
            const inside = x! > b.x0 && x! < b.x1 && z! > b.z0 && z! < b.z1;
            expect(inside, `${r.name}: ponta em (${x!.toFixed(1)}, ${z!.toFixed(1)}) dentro de ${b.name}`).toBe(false);
          }
        }
      }
    }
  });

  it("quem sai e quem chega usam faixas diferentes no pátio", () => {
    const zs = (r: Route) => r.pts.filter((p) => p.ground && p.z > A.apron.z0 + 20 && p.z < A.gateNoseZ - 40 && Math.abs(Math.cos(p.yaw)) < 0.05).map((p) => p.z);
    for (const z of outs.flatMap(zs)) expect(z).toBeCloseTo(A.taxilane.z, 3);
    for (const z of lands.flatMap(zs)) expect(z).toBeCloseTo(250, 3);
  });

  it("no ar: acima do estol, asa até 43° e pelo menos 30 m acima do chão longe da pista", () => {
    for (const r of [...tos, ...lands, hold]) {
      for (const p of r.pts) {
        expect(Math.abs(p.roll)).toBeLessThanOrEqual(0.75 + 1e-9);
        if (p.ground) continue;
        expect(p.v, `${r.name} s=${p.s.toFixed(0)}`).toBeGreaterThan(ALBATROZ.stall * 1.1);
        const nearRunway = p.x > R.x0 - 700 && p.x < R.x1 + 300 && Math.abs(p.z - R.z) < 80;
        if (nearRunway) continue;
        const gap = p.y - Math.max(0, region.height(p.x, p.z));
        expect(gap, `${r.name} em (${p.x.toFixed(0)}, ${p.z.toFixed(0)})`).toBeGreaterThan(30);
      }
    }
  });

  it("decola e toca dentro da pista, com sobra, e freia sem passar do fim", () => {
    for (const r of tos) {
      // trem recolhido na subida reta, antes da curva sobre o mar
      const turn = r.pts.find((p) => !p.ground && Math.abs(p.roll) > 0.05)!;
      expect(turn.gear).toBeLessThan(0.1);
      const lift = r.pts.find((p) => !p.ground)!;
      expect(lift.x).toBeGreaterThan(R.x0 + 300);
      expect(lift.x).toBeLessThan(R.x1 - 800);
      expect(Math.abs(lift.z - R.z)).toBeLessThan(0.5);
    }
    for (const r of lands) {
      const td = r.pts.find((p, i) => i > 0 && p.ground)!;
      expect(td.x).toBeGreaterThan(R.x0 + 60);
      expect(td.x).toBeLessThan(R.x0 + 300);
      expect(Math.abs(td.z - R.z)).toBeLessThan(0.5);
      expect(Math.max(...r.pts.filter((p) => p.ground).map((p) => p.x))).toBeLessThan(R.x1 - 400);
      // freada de no máximo 3 m/s²
      for (let i = 1; i < r.pts.length; i++) {
        const a = r.pts[i - 1]!;
        const b = r.pts[i]!;
        if (!a.ground || b.s <= a.s) continue;
        expect((a.v * a.v - b.v * b.v) / (2 * (b.s - a.s))).toBeLessThan(3);
      }
    }
  });

  it("a pista fica livre depois de um trecho conhecido da rota", () => {
    for (const r of [...tos, ...lands]) {
      const s = runwayClearS(r);
      expect(s).toBeGreaterThan(0);
      expect(s).toBeLessThan(r.length);
    }
  });
});
