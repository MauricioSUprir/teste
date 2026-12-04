import { describe, expect, it } from "vitest";
import { createOrlaLayout } from "../../src/world/orla/layout";
import { createRegion } from "../../src/world/regiao/regiao";
import { DISTRICTS } from "../../src/world/regiao/plano";
import { CIVIC_PLANS, createDistrictLots, lotCorners, lotsOverlap, withYard } from "../../src/world/regiao/bairros";
import { PATIO } from "../../src/world/regiao/buildBairros";

describe("lotes dos bairros novos", () => {
  const layout = createOrlaLayout(2026);
  const region = createRegion(layout);
  const lots = createDistrictLots(region.net, layout.seed);
  const count = (d: string, k?: string) => lots.filter((l) => l.district === d && (!k || l.kind === k)).length;

  it("cada bairro tem o seu tipo de prédio", () => {
    expect(count("centro", "sobrado")).toBeGreaterThan(200);
    expect(count("centro", "igreja")).toBe(1);
    expect(count("jardim", "casa")).toBeGreaterThan(70);
    expect(count("porto", "armazem")).toBeGreaterThan(30);
    expect(count("porto", "escritorio")).toBeGreaterThan(5);
    // sem mistura: casa só no Jardim, armazém só no porto (os prédios públicos ficam à parte)
    const common = lots.filter((l) => !l.civic);
    expect(common.every((l) => (l.kind === "casa") === (l.district === "jardim"))).toBe(true);
    expect(common.every((l) => (l.kind === "armazem" || l.kind === "escritorio") === (l.district === "porto"))).toBe(true);
  });

  it("hospitais, delegacias e o presídio (v0.11.0): todos no lugar, com pátio livre e saída na calçada", () => {
    const civic = lots.filter((l) => l.civic);
    expect(civic.map((l) => l.civic!.name).sort()).toEqual(CIVIC_PLANS.map((c) => c.name).sort());
    // um de cada tipo em cada bairro, e o presídio no porto
    for (const d of ["porto", "centro", "jardim"]) {
      expect(civic.some((l) => l.district === d && l.kind === "hospital"), `hospital no ${d}`).toBe(true);
      expect(civic.some((l) => l.district === d && l.kind === "delegacia"), `delegacia no ${d}`).toBe(true);
    }
    expect(civic.filter((l) => l.kind === "presidio").map((l) => l.district)).toEqual(["porto"]);
    for (const l of civic) {
      const e = l.civic!.exit;
      // a saída fica fora da planta, na frente (no pátio, entre a calçada e a fachada)
      const dx = e.x - l.x;
      const dz = e.z - l.z;
      const ahead = dx * Math.sin(l.yaw) + dz * Math.cos(l.yaw);
      const side = dx * Math.cos(l.yaw) - dz * Math.sin(l.yaw);
      expect(ahead, l.civic!.name).toBeGreaterThan(l.d / 2 + 0.5);
      expect(ahead, l.civic!.name).toBeLessThan(l.d / 2 + l.civic!.yard + 0.01);
      expect(Math.abs(side), l.civic!.name).toBeLessThan(0.01);
      // longe da pista (não acorda no meio dos carros) e na altura da calçada
      const q = region.net.roadAt(e.x, e.z, 30)!;
      const road = region.net.roads[q.r]!;
      expect(q.d, l.civic!.name).toBeGreaterThan(road.hw + 0.5);
      expect(Math.abs(e.y - (q.y + 0.15)), l.civic!.name).toBeLessThan(0.6);
      expect(e.yaw).toBe(l.yaw);
      // o pátio da frente não pega outro prédio
      for (const o of lots) if (o !== l) expect(lotsOverlap(withYard(l), o, 0.05), `${l.civic!.name} × ${o.kind} ${o.id}`).toBe(false);
    }
  });

  it("nenhum prédio em cima de rua, calçada ou de outro prédio, nem fora do bairro", () => {
    for (const l of lots) {
      const d = DISTRICTS.find((q) => q.id === l.district)!;
      // planta 0,5 m para dentro: a fachada dos sobrados encosta na calçada
      for (const [x, z] of lotCorners({ ...l, w: l.w - 1, d: l.d - 1 })) {
        expect(region.net.clearance(x, z), `${l.kind} ${l.id}`).toBeGreaterThan(0.25);
        expect(x > d.x0 && x < d.x1 && z > d.z0 && z < d.z1).toBe(true);
      }
    }
    for (let i = 0; i < lots.length; i++) {
      for (let j = i + 1; j < lots.length; j++) {
        const a = lots[i]!;
        const b = lots[j]!;
        const tol = a.kind === "sobrado" && b.kind === "sobrado" ? 0.8 : 0.05;
        expect(lotsOverlap(a, b, tol), `${a.kind} ${a.id} × ${b.kind} ${b.id}`).toBe(false);
      }
    }
  });

  it("fachada de frente para a rua e piso na altura da calçada", () => {
    for (const l of lots) {
      if (l.kind === "igreja") continue;
      // 2 m à frente da fachada fica a calçada ou o jardim; um pouco mais, a rua
      const fx = Math.sin(l.yaw);
      const fz = Math.cos(l.yaw);
      const q = region.net.roadAt(l.x + fx * (l.d / 2 + 2), l.z + fz * (l.d / 2 + 2), 20);
      expect(q, `${l.kind} ${l.id}`).not.toBeNull();
      expect(Math.abs(l.y - (q!.y + 0.15))).toBeLessThan(0.6);
    }
  });

  it("igreja no meio da praça do largo, de frente para o mar", () => {
    const igreja = lots.find((l) => l.kind === "igreja")!;
    const largo = region.net.roads.find((r) => r.plan.id === "largo")!;
    const xs = largo.pts.map((p) => p[0]);
    expect(igreja.x).toBeGreaterThan(Math.min(...xs));
    expect(igreja.x).toBeLessThan(Math.max(...xs));
    expect(Math.cos(igreja.yaw)).toBeLessThan(-0.99); // olha para -z (o mar)
  });

  it("pátio do porto: fora das vias e dos lotes, com o cais na beira da água", () => {
    for (let x = PATIO.x0; x <= PATIO.x1; x += 4) {
      for (let z = PATIO.z0; z <= PATIO.z1; z += 4) expect(region.net.clearance(x, z), `(${x}, ${z})`).toBeGreaterThan(0.2);
    }
    for (const l of lots) {
      for (const [x, z] of lotCorners(l)) expect(x > PATIO.x0 && x < PATIO.x1 && z > PATIO.z0 && z < PATIO.z1, `${l.kind} ${l.id}`).toBe(false);
    }
    // na beira do cais já é mar fundo (dá para atracar)
    for (let x = PATIO.x0 + 10; x < PATIO.x1; x += 40) expect(region.height(x, PATIO.z0 - 1)).toBeLessThan(-2);
  });

  it("é determinístico", () => {
    const again = createDistrictLots(region.net, layout.seed);
    expect(again.map((l) => [l.x, l.z, l.kind])).toEqual(lots.map((l) => [l.x, l.z, l.kind]));
  });
});
