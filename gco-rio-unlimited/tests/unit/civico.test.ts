import { describe, expect, it } from "vitest";
import { createOrlaLayout, pointInRect } from "../../src/world/orla/layout";
import { cityCivicLots, cityLotsAsDistrictLots, diversifyCity } from "../../src/world/orla/variedade";
import { createPlaces } from "../../src/world/places/places";
import { createRegion } from "../../src/world/regiao/regiao";
import { createDistrictLots, lotCorners } from "../../src/world/regiao/bairros";
import { AMBULANCE, CAR_SPECS } from "../../src/vehicles/specs";
import { CIVIC_COST, type CivicSite, PRESIDIO_STARS, arrestKind, civicSites, nearestCivic, stationCarSpot } from "../../src/world/civico/civico";

const layout = createOrlaLayout(2026);
const places = createPlaces(layout);
const V = diversifyCity(layout, new Set(places.map((p) => p.buildingId)));
const region = createRegion(layout);
const lots = createDistrictLots(region.net, layout.seed);
const cityCivic = cityCivicLots(layout, V.civic);
const sites = civicSites([...lots, ...cityCivic]);

/** O ponto (x, z) cai dentro da planta girada do lote? */
const inside = (l: { x: number; z: number; yaw: number; w: number; d: number }, x: number, z: number, pad = 0) => {
  const dx = x - l.x;
  const dz = z - l.z;
  const lx = Math.cos(l.yaw) * dx - Math.sin(l.yaw) * dz;
  const lz = Math.sin(l.yaw) * dx + Math.cos(l.yaw) * dz;
  return Math.abs(lx) < l.w / 2 + pad && Math.abs(lz) < l.d / 2 + pad;
};

describe("prédios públicos (v0.11.0)", () => {
  it("quatro hospitais, quatro delegacias e um presídio, com nomes diferentes", () => {
    const n = (k: CivicSite["kind"]) => sites.filter((s) => s.kind === k).length;
    expect(n("hospital")).toBe(4);
    expect(n("delegacia")).toBe(4);
    expect(n("presidio")).toBe(1);
    expect(new Set(sites.map((s) => s.name)).size).toBe(sites.length);
    expect(new Set(sites.map((s) => s.id)).size).toBe(sites.length);
    // só os lotes com prédio público viram site
    expect(civicSites(cityLotsAsDistrictLots(V.lots))).toEqual([]);
  });

  it("a saída de cada um fica fora de todos os prédios (lotes dos bairros, da cidade e das lojas)", () => {
    const all = [...lots, ...cityLotsAsDistrictLots(V.lots), ...cityCivic];
    for (const s of sites) {
      for (const l of all) expect(inside(l, s.exit.x, s.exit.z, 0.3), `${s.name} dentro de ${l.kind} ${l.id}`).toBe(false);
      for (const b of V.buildings) expect(pointInRect(s.exit.x, s.exit.z, b.rect), `${s.name} dentro de ${b.id}`).toBe(false);
      for (const p of V.postos) expect(pointInRect(s.exit.x, s.exit.z, p.rect), `${s.name} dentro de ${p.id}`).toBe(false);
    }
  });

  it("na cidade, a saída fica na calçada em frente à porta, longe das árvores e dos postes", () => {
    expect(cityCivic).toHaveLength(2);
    for (const l of cityCivic) {
      const e = l.civic!.exit;
      // 1,5 m à frente da fachada (a calçada tem 3 m)
      const front = l.z + Math.cos(l.yaw) * (l.d / 2);
      expect(Math.abs(Math.abs(e.z - front) - 1.5)).toBeLessThan(1e-6);
      expect(Math.abs(e.x - l.x)).toBeLessThanOrEqual(7.5);
      for (const o of [...layout.sidewalkTrees, ...layout.streetLights]) expect(Math.hypot(o.x - e.x, o.z - e.z)).toBeGreaterThanOrEqual(1.8);
      // quem sai olha para a rua (de costas para o prédio)
      expect(Math.sign(e.z - l.z)).toBe(Math.sign(Math.cos(e.yaw)));
    }
  });

  it("a planta não passa da calçada (os bairros testam a rua em bairros.test)", () => {
    for (const l of cityCivic) {
      for (const [x, z] of lotCorners({ ...l, w: l.w - 0.2, d: l.d - 0.2 })) expect(layout.blocks.some((b) => pointInRect(x, z, b)), `${l.civic!.name}`).toBe(true);
    }
  });

  it("viatura parada no pátio das delegacias dos bairros: de lado, longe da porta e dos mastros", () => {
    const dels = sites.filter((s) => s.kind === "delegacia");
    const spots = dels.map((s) => [s, stationCarSpot(s)] as const);
    // na cidade não há pátio (a viatura vai para a vaga da rua)
    for (const [s, at] of spots) expect(at === null, s.name).toBe(s.district === "cidade");
    for (const [s, at] of spots) {
      if (!at) continue;
      const dx = at.x - s.x;
      const dz = at.z - s.z;
      const lx = Math.cos(s.yaw) * dx - Math.sin(s.yaw) * dz;
      const lz = Math.sin(s.yaw) * dx + Math.cos(s.yaw) * dz;
      // o carro (4,6 × 1,9 m, de lado) cabe no pátio, sem encostar na fachada nem passar da calçada
      expect(lz - 0.95, s.name).toBeGreaterThan(s.d / 2 + 0.3);
      expect(lz + 0.95, s.name).toBeLessThan(s.d / 2 + s.yard);
      expect(Math.abs(lx) + 2.3, s.name).toBeLessThan(s.w / 2);
      // longe da saída (onde o jogador aparece) e dos mastros (x = ±3,4)
      expect(Math.hypot(at.x - s.exit.x, at.z - s.exit.z), s.name).toBeGreaterThan(4);
      expect(Math.abs(lx) - 2.3, s.name).toBeGreaterThan(3.4 + 0.5);
      expect(at.y).toBe(s.y);
      expect(Math.abs(Math.cos(at.yaw - s.yaw))).toBeLessThan(1e-9);
    }
  });

  it("ambulância parada no pátio dos hospitais dos bairros: cabe, fora da marquise e da saída (v0.16.0)", () => {
    const amb = CAR_SPECS[AMBULANCE]!;
    const hosp = sites.filter((s) => s.kind === "hospital");
    for (const s of hosp) {
      const at = stationCarSpot(s, true);
      // na cidade não há pátio (a ambulância vai para a vaga da rua)
      expect(at === null, s.name).toBe(s.district === "cidade");
      if (!at) continue;
      const dx = at.x - s.x;
      const dz = at.z - s.z;
      const lx = Math.cos(s.yaw) * dx - Math.sin(s.yaw) * dz;
      const lz = Math.sin(s.yaw) * dx + Math.cos(s.yaw) * dz;
      const hl = amb.length / 2;
      const hw = amb.width / 2;
      expect(lz - hw, s.name).toBeGreaterThan(s.d / 2 + 0.3);
      expect(lz + hw, s.name).toBeLessThan(s.d / 2 + s.yard);
      expect(Math.abs(lx) + hl, s.name).toBeLessThan(s.w / 2);
      // marquise do pronto-socorro (buildCivico: largura da entrada + 2 m, pilares 0,4 m para dentro)
      const mw = Math.min(14, s.w * 0.5) + 2;
      expect(Math.abs(lx) - hl, s.name).toBeGreaterThan(mw / 2 + 0.3);
      expect(Math.hypot(at.x - s.exit.x, at.z - s.exit.z), s.name).toBeGreaterThan(4);
      // de frente para o meio do pátio (v0.17.0): a frente aponta para o outro
      // lado do lote, e não para a divisa, onde pode haver um prédio colado
      const fx = Math.sin(at.yaw);
      const fz = Math.cos(at.yaw);
      const flx = Math.cos(s.yaw) * fx - Math.sin(s.yaw) * fz;
      expect(Math.sign(flx), s.name).toBe(-Math.sign(lx));
      // o caminho pela frente da fachada passa por dentro dos pilares da marquise
      // (que ficam perto da calçada): sobra pelo menos 0,3 m de cada lado
      const md = s.yard - 0.8;
      const pillarZ = s.d / 2 + md - 0.5;
      expect(pillarZ - 0.15 - (lz + hw), s.name).toBeGreaterThan(0.3);
      // e há chão livre pela frente: até a outra ponta do pátio, mais de 15 m
      expect(Math.abs(lx) + s.w / 2 - hl, s.name).toBeGreaterThan(15);
    }
  });

  it("preso com 3 estrelas ou mais vai para o presídio; com menos, para a delegacia", () => {
    expect(PRESIDIO_STARS).toBe(3);
    expect(arrestKind(0)).toBe("delegacia");
    expect(arrestKind(2)).toBe("delegacia");
    expect(arrestKind(3)).toBe("presidio");
    expect(arrestKind(5)).toBe("presidio");
    // e sai mais caro
    expect(CIVIC_COST.presidio).toBeGreaterThan(CIVIC_COST.delegacia);
    expect(CIVIC_COST.delegacia).toBeGreaterThan(CIVIC_COST.hospital);
  });

  it("vai para o mais perto de onde caiu", () => {
    const at = (s: CivicSite) => nearestCivic(sites, s.kind, s.exit.x + 3, s.exit.z - 2);
    for (const s of sites) expect(at(s)?.id, s.name).toBe(s.id);
    // no meio da orla, o hospital e a delegacia da cidade
    expect(nearestCivic(sites, "hospital", 0, 120)?.district).toBe("cidade");
    expect(nearestCivic(sites, "delegacia", 0, 120)?.district).toBe("cidade");
    // no Centro Antigo, o hospital de lá
    expect(nearestCivic(sites, "hospital", 1000, 360)?.name).toBe("Hospital do Centro Antigo");
    // o presídio é um só: de qualquer lugar, é ele
    expect(nearestCivic(sites, "presidio", 1000, 900)?.kind).toBe("presidio");
  });

  it("sem presídio, a prisão cai na delegacia mais perto; sem nada, não há destino", () => {
    const noPrison = sites.filter((s) => s.kind !== "presidio");
    expect(nearestCivic(noPrison, "presidio", 0, 120)?.kind).toBe("delegacia");
    expect(nearestCivic([], "hospital", 0, 0)).toBeNull();
    expect(nearestCivic([], "presidio", 0, 0)).toBeNull();
  });
});
