import { describe, expect, it } from "vitest";
import { createFavelaLayout } from "../../src/world/favela/layout";
import { forestSpots } from "../../src/world/orla/forest";
import { createOrlaLayout } from "../../src/world/orla/layout";
import { AEROPORTO, AEROPORTO_RUNWAY_LENGTH, airsideRects, onAirside } from "../../src/world/regiao/aeroporto";
import { MAP_LIMITS, airfieldDistance } from "../../src/world/regiao/plano";
import { createRegion } from "../../src/world/regiao/regiao";
import { alambradoData } from "../../src/world/regiao/texturas";

const layout = createOrlaLayout(2026);
const region = createRegion(layout);
const R = AEROPORTO.runway;
const T = AEROPORTO.taxiway;
const A = AEROPORTO.apron;
const ground = AEROPORTO.area.y - 0.35;

describe("aeroporto internacional", () => {
  it("pista grande (1,8 km × 45 m), dentro da área jogável", () => {
    expect(AEROPORTO_RUNWAY_LENGTH).toBeGreaterThanOrEqual(1700);
    expect(R.w).toBeGreaterThanOrEqual(45);
    expect(R.x0).toBeGreaterThan(MAP_LIMITS.x0 + 100);
    for (const r of airsideRects()) {
      expect(r.x0).toBeGreaterThanOrEqual(AEROPORTO.area.x0);
      expect(r.x1).toBeLessThanOrEqual(AEROPORTO.area.x1);
      expect(r.z0).toBeGreaterThanOrEqual(AEROPORTO.area.z0);
      expect(r.z1).toBeLessThanOrEqual(AEROPORTO.area.z1);
    }
  });

  it("chão plano na pista, na pista de táxi, no pátio e no terminal", () => {
    let worst = 0;
    // (a calçada do meio-fio e o estacionamento são lajes sobre o chão da avenida)
    for (const r of [...airsideRects(), AEROPORTO.terminal]) {
      for (let x = r.x0; x <= r.x1; x += 20) {
        for (let z = r.z0; z <= r.z1; z += 6) worst = Math.max(worst, Math.abs(region.height(x, z) - ground));
      }
    }
    expect(worst).toBeLessThan(0.05);
  });

  it("o mar fica ao sul da pista, com faixa de terra entre os dois", () => {
    for (let x = R.x0; x <= R.x1; x += 50) {
      const coast = region.terrain.coastZ(x);
      expect(coast).toBeLessThan(R.z - R.w / 2 - R.shoulder - 80);
      expect(coast).toBeGreaterThan(-120);
    }
  });

  it("quem pousa na 09 vem baixo pela planície: nada de morro na rampa de 3°", () => {
    for (let d = 0; d <= 2500; d += 25) {
      const x = R.x0 - d;
      const allowed = AEROPORTO.floor + Math.max(1.5, d * Math.tan((3 * Math.PI) / 180) - 12);
      for (const dz of [-60, 0, 60]) expect(region.height(x, R.z + dz)).toBeLessThan(allowed);
    }
  });

  it("nenhuma rua corta o lado ar", () => {
    for (const r of airsideRects()) {
      for (let x = r.x0; x <= r.x1; x += 15) {
        for (let z = r.z0; z <= r.z1; z += 15) expect(region.net.roadAt(x, z, 1)).toBeNull();
      }
    }
  });

  it("a Avenida do Aeroporto liga a cidade ao meio-fio do terminal e ao portão de serviço", () => {
    const av = region.net.roads.find((r) => r.plan.id === "aeroporto");
    expect(av).toBeDefined();
    const F = AEROPORTO.forecourt;
    const nearTerminal = av!.pts.some((p) => p[0] > F.x0 && p[0] < F.x1 && Math.abs(p[1] - AEROPORTO.avenueZ) < 2);
    expect(nearTerminal).toBe(true);
    // começa encostada na Avenida da Indústria (rede ligada ao resto da cidade)
    const start = av!.pts[0]!;
    const ind = region.net.roads.find((r) => r.plan.id === "industrial")!;
    expect(Math.min(...ind.pts.map((p) => Math.hypot(p[0] - start[0], p[1] - start[1])))).toBeLessThan(6);
    const svc = region.net.roads.find((r) => r.plan.id === "aeroporto-servico");
    expect(svc).toBeDefined();
    const end = svc!.pts[svc!.pts.length - 1]!;
    expect(Math.abs(end[0] - AEROPORTO.serviceGate.x)).toBeLessThan(3);
    expect(end[1] - AEROPORTO.serviceGate.z).toBeGreaterThan(10);
    expect(end[1] - AEROPORTO.serviceGate.z).toBeLessThan(25);
  });

  it("portões no terminal, vagas no pátio e a vaga do jatinho livre", () => {
    const P = AEROPORTO.terminal;
    for (const g of AEROPORTO.gates) {
      expect(g).toBeGreaterThan(P.x0 + 15);
      expect(g).toBeLessThan(P.x1 - 15);
      // avião de ~38 m inteiro dentro do pátio
      expect(onAirside(g, AEROPORTO.gateNoseZ - 38)).toBe(true);
    }
    for (let i = 1; i < AEROPORTO.gates.length; i++) expect(AEROPORTO.gates[i]! - AEROPORTO.gates[i - 1]!).toBeGreaterThanOrEqual(60);
    const s = AEROPORTO.playerStand;
    expect(onAirside(s.x, s.z)).toBe(true);
    for (const h of AEROPORTO.hangars) expect(s.x < h.x0 - 30 || s.x > h.x1 + 30 || s.z < h.z0 - 30).toBe(true);
    // pista de táxi ligada à pista nas duas cabeceiras
    expect(AEROPORTO.links[0]).toBe(R.x0);
    expect(AEROPORTO.links[AEROPORTO.links.length - 1]).toBe(R.x1);
    expect(T.x0).toBe(R.x0);
    expect(A.z0).toBeLessThanOrEqual(T.z + T.w / 2);
  });

  it("a mata fica longe do aeroporto", () => {
    const fav = createFavelaLayout(layout, region.height);
    const spots = forestSpots(layout, fav, region, 4000);
    const near = spots.filter((t) => t.x < AEROPORTO.area.x1 + 80 && t.x > AEROPORTO.area.x0 - 80 && t.z < AEROPORTO.area.z1 + 80);
    expect(near).toEqual([]);
    expect(airfieldDistance((A.x0 + A.x1) / 2, (A.z0 + A.z1) / 2)).toBe(0);
  });

  it("o alambrado é tela fina: cor do arame em tudo, furos maiores que o arame", () => {
    const S = 256;
    const d = alambradoData(S);
    let cover = 0;
    for (let i = 0; i < S * S; i++) {
      // a cor não muda (os mipmaps não escurecem a cerca de longe)
      expect([d[i * 4], d[i * 4 + 1], d[i * 4 + 2]]).toEqual([196, 200, 202]);
      cover += d[i * 4 + 3]! / 255;
    }
    cover /= S * S;
    expect(cover).toBeGreaterThan(0.12);
    expect(cover).toBeLessThan(0.4);
    // emenda: o desenho repete a cada losango, então a borda do ladrilho casa com a vizinha
    const c = S / 16;
    for (let y = 0; y < S; y++) {
      expect(d[(y * S) * 4 + 3]).toBe(d[(y * S + c) * 4 + 3]);
      expect(d[y * 4 + 3]).toBe(d[(c * S + y) * 4 + 3]);
    }
  });
});

