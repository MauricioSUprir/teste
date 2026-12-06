import { describe, expect, it } from "vitest";
import { robberyLoot } from "../../src/city/commerceRules";
import { BALCAO, CARTS, ORLA_ATMS, createCounters, lotPoint } from "../../src/world/balcoes/balcoes";
import { createOrlaLayout } from "../../src/world/orla/layout";
import { createPlaces, doorWorld } from "../../src/world/places/places";
import { createDistrictLots } from "../../src/world/regiao/bairros";
import { createRoadLights } from "../../src/world/regiao/postes";
import { createRegion } from "../../src/world/regiao/regiao";

describe("comércio de balcão, caixas 24h e ambulantes (v0.17.0)", () => {
  const layout = createOrlaLayout();
  const region = createRegion(layout);
  const lots = createDistrictLots(region.net, layout.seed);
  const places = createPlaces(layout);
  const poles = createRoadLights(region.net);
  const counters = createCounters(layout, region.net, lots, places, poles);
  const shops = counters.filter((c) => c.kind !== "atm" && c.kind !== "ambulante");
  const atms = counters.filter((c) => c.kind === "atm");
  const carts = counters.filter((c) => c.kind === "ambulante");

  it("lojas de balcão em todos os bairros com rua comercial, cada uma com atendente e o que vender", () => {
    expect(shops.length).toBe(12);
    expect(new Set(shops.map((c) => c.district))).toEqual(new Set(["centro", "porto", "jardim", "vila", "industria"]));
    for (const k of ["bar", "lanchonete", "mercado", "farmacia", "loterica", "tiro"]) expect(shops.some((c) => c.kind === k)).toBe(true);
    for (const c of shops) {
      expect(c.clerk).not.toBeNull();
      // a lotérica é o banco do bairro; as outras vendem
      if (c.kind === "loterica") expect(c.bank).toBe(true);
      else expect(c.items.length).toBeGreaterThan(0);
    }
    // ids e nomes únicos (o assalto e o painel usam o id)
    expect(new Set(counters.map((c) => c.id)).size).toBe(counters.length);
    expect(new Set(counters.map((c) => c.name)).size).toBe(counters.length);
  });

  it("quem compra fica na calçada, na frente do balcão, e o atendente atrás dele, dentro da loja", () => {
    for (const c of shops) {
      const l = lots.find((q) => q.site?.name === c.name)!;
      expect(l).toBeTruthy();
      // a calçada: fora do lote e fora do asfalto
      const q = region.net.roadAt(c.x, c.z, 30)!;
      const road = region.net.roads[q.r]!;
      expect(q.d).toBeGreaterThan(road.hw + 0.2);
      expect(q.d).toBeLessThan(road.hw + road.sidewalk);
      // o atendente olha para a calçada, a ~2 m de quem compra, atrás do balcão
      const d = Math.hypot(c.clerk!.x - c.x, c.clerk!.z - c.z);
      expect(d).toBeCloseTo(BALCAO.clerkIn + BALCAO.serviceOut, 5);
      const [fx, fz] = lotPoint(l, 0, l.d / 2);
      const toClerk = (c.clerk!.x - fx) * Math.sin(l.yaw) + (c.clerk!.z - fz) * Math.cos(l.yaw);
      expect(toClerk).toBeLessThan(-(BALCAO.counterIn + BALCAO.counterD));
      expect(c.clerk!.yaw).toBeCloseTo(l.yaw, 5);
    }
  });

  it("caixas eletrônicos: na fachada das lotéricas e dos mercadinhos e na calçada da orla, longe das portas", () => {
    const facade = atms.filter((c) => c.district !== "orla");
    const orla = atms.filter((c) => c.district === "orla");
    expect(facade.length).toBe(shops.filter((c) => c.kind === "loterica" || c.kind === "mercado").length);
    expect(orla.length).toBe(ORLA_ATMS);
    for (const c of atms) {
      expect(c.bank).toBe(true);
      expect(c.clerk).toBeNull();
    }
    const s = layout.strips;
    for (const c of orla) {
      // na calçada da avenida, encostado nos prédios, de frente para a rua
      expect(c.at.z).toBeGreaterThan(s.sidewalkCity[0]);
      expect(c.at.z).toBeLessThan(s.sidewalkCity[1]);
      expect(c.z).toBeGreaterThan(s.sidewalkCity[0] + 1.5);
      for (const p of places) {
        const d = doorWorld(p, 0.5);
        expect(Math.hypot(d.x - c.at.x, d.z - c.at.z)).toBeGreaterThan(4);
      }
    }
    // espalhados ao longo da avenida
    const xs = orla.map((c) => c.at.x).sort((a, b) => a - b);
    for (let i = 1; i < xs.length; i++) expect(xs[i]! - xs[i - 1]!).toBeGreaterThan(60);
  });

  it("ambulantes: seis no calçadão e dois em cada praça, com comida para vender", () => {
    expect(carts.filter((c) => c.district === "orla").length).toBe(6);
    expect(carts.filter((c) => c.district === "centro").length).toBe(2);
    expect(carts.filter((c) => c.district === "vila").length).toBe(2);
    for (const c of carts) {
      expect(c.cart).toBeDefined();
      expect(c.items).toBe(CARTS[c.cart!].items);
      expect(c.items.every((i) => (i.health ?? 0) > 0 && i.price > 0)).toBe(true);
    }
    const s = layout.strips;
    for (const c of carts.filter((q) => q.district === "orla")) {
      // o ambulante e quem compra ficam no calçadão; longe dos bancos
      expect(c.clerk!.z).toBeGreaterThan(s.calcadao[0]);
      expect(c.z).toBeLessThan(s.calcadao[1]);
      for (const b of layout.benches) expect(Math.abs(b.x - c.at.x)).toBeGreaterThanOrEqual(4.9);
    }
    for (const c of carts.filter((q) => q.district !== "orla")) {
      // na praça: fora do asfalto, longe dos postes, os dois carrinhos afastados
      expect(region.net.clearance(c.clerk!.x, c.clerk!.z)).toBeGreaterThan(2.5);
      expect(region.net.clearance(c.x, c.z)).toBeGreaterThan(0.5);
      for (const p of poles) expect(Math.hypot(p.x - c.clerk!.x, p.z - c.clerk!.z)).toBeGreaterThan(3.9);
    }
    for (const d of ["centro", "vila"]) {
      const [a, b] = carts.filter((c) => c.district === d);
      expect(Math.hypot(a!.x - b!.x, a!.z - b!.z)).toBeGreaterThan(25);
    }
  });

  it("o assalto rende conforme o lugar: lotérica mais, ambulante pouco", () => {
    const one = () => 0.5;
    expect(robberyLoot("loterica", one)).toBeGreaterThan(robberyLoot("bar", one));
    expect(robberyLoot("ambulante", one)).toBeLessThan(robberyLoot("bar", one));
    expect(robberyLoot("ambulante", () => 0)).toBeGreaterThanOrEqual(40);
    expect(robberyLoot("ambulante", () => 0.999)).toBeLessThanOrEqual(150);
  });
});
