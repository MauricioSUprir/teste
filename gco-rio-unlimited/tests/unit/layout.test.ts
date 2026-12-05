import { describe, expect, it } from "vitest";
import { BUILDING_STYLES, ORLA_HALF_LENGTH, buildingHeight, createHillHeight, createOrlaLayout, pointInRect, rectsOverlap, sandHeightAt } from "../../src/world/orla/layout";
import { PRAIA, SHORE_SHIFT } from "../../src/world/orla/praia";
import { COAST_ROCKS, coastRockAt } from "../../src/world/orla/coastRocks";

describe("layout da orla", () => {
  const L = createOrlaLayout(2026);

  it("é determinístico para a mesma semente e muda com outra", () => {
    expect(createOrlaLayout(2026)).toEqual(L);
    expect(createOrlaLayout(7).buildings.map((b) => b.floors)).not.toEqual(L.buildings.map((b) => b.floors));
  });

  it("faixas paralelas à praia são contíguas e em ordem", () => {
    const s = L.strips;
    expect(s.calcadao[0]).toBe(s.sandStart);
    expect(s.bikeLane[0]).toBe(s.calcadao[1]);
    expect(s.roadSea[0]).toBe(s.bikeLane[1]);
    expect(s.median[0]).toBe(s.roadSea[1]);
    expect(s.roadCity[0]).toBe(s.median[1]);
    expect(s.sidewalkCity[0]).toBe(s.roadCity[1]);
    expect(s.blocks[0]).toBe(s.sidewalkCity[1]);
    expect(s.backStreet[0]).toBe(s.blocks[1]);
  });

  it("prédios não se sobrepõem e ficam dentro dos quarteirões", () => {
    expect(L.buildings.length).toBeGreaterThan(40);
    for (let i = 0; i < L.buildings.length; i++) {
      const a = L.buildings[i]!;
      expect(L.blocks.some((b) => a.rect.x0 >= b.x0 - 1e-6 && a.rect.x1 <= b.x1 + 1e-6 && a.rect.z0 >= b.z0 - 1e-6 && a.rect.z1 <= b.z1 + 1e-6)).toBe(true);
      for (let j = i + 1; j < L.buildings.length; j++) expect(rectsOverlap(a.rect, L.buildings[j]!.rect)).toBe(false);
    }
  });

  const rowOf = (b: { rect: { z0: number } }) => L.rows.find((r) => b.rect.z0 >= r.blocks[0] - 1e-6 && b.rect.z0 <= r.blocks[1])!;

  it("prédios da orla têm altura típica (8 a 13 andares) e ocupam a frente toda do quarteirão", () => {
    for (const b of L.buildings.filter((x) => x.facing === -1 && rowOf(x).kind === "orla")) {
      expect(b.floors).toBeGreaterThanOrEqual(8);
      expect(b.floors).toBeLessThanOrEqual(13);
      expect(buildingHeight(b)).toBeLessThan(45);
    }
    for (const block of L.blocks) {
      const front = L.buildings.filter((b) => b.facing === -1 && b.rect.x0 >= block.x0 && b.rect.x1 <= block.x1 && b.rect.z0 >= block.z0 && b.rect.z1 <= block.z1);
      const covered = front.reduce((s, b) => s + (b.rect.x1 - b.rect.x0), 0);
      expect(covered).toBeCloseTo(block.x1 - block.x0, 3);
    }
  });

  it("ruas transversais não cortam quarteirões", () => {
    for (const st of L.crossStreets) for (const b of L.blocks) expect(rectsOverlap(st, b)).toBe(false);
  });

  it("o ponto inicial está no calçadão, fora de prédios", () => {
    const { x, z } = L.spawn;
    expect(z).toBeGreaterThanOrEqual(L.strips.calcadao[0]);
    expect(z).toBeLessThanOrEqual(L.strips.calcadao[1]);
    expect(L.buildings.some((b) => pointInRect(x, z, b.rect))).toBe(false);
  });

  it("quiosques ficam na areia, perto do calçadão", () => {
    // um por quarteirão da orla + 4 nas pontas da praia maior (v0.23.0)
    expect(L.kiosks.length).toBe(L.blocks.filter((b) => b.row === 0).length + 4);
    expect(new Set(L.kiosks.map((k) => k.id)).size).toBe(L.kiosks.length);
    // os nomes de antes não mudam (a história procura "Quiosque Onda Verde" e "Quiosque Pôr do Sol")
    expect(L.kiosks.slice(0, 5).map((k) => k.name)).toEqual(["Quiosque Brisa", "Quiosque Coqueiral", "Quiosque Onda Verde", "Quiosque Pôr do Sol", "Quiosque Maré Alta"]);
    expect(L.kiosks.filter((k) => Math.abs(k.x) > ORLA_HALF_LENGTH).length).toBe(4);
    for (const k of L.kiosks) {
      expect(Math.abs(k.x)).toBeLessThan(PRAIA.half - 40);
      expect(k.z).toBeLessThan(0);
      expect(k.z).toBeGreaterThan(L.strips.waterEdge + 30);
    }
  });

  it("guarda-sóis ficam na areia, sem encostar nos quiosques nem uns nos outros", () => {
    expect(L.umbrellas.length).toBeGreaterThan(30);
    // a praia maior tem guarda-sol na faixa seca nova e nas pontas (v0.23.0)
    expect(L.umbrellas.filter((u) => u.z < -44).length).toBeGreaterThan(25);
    expect(L.umbrellas.filter((u) => Math.abs(u.x) > ORLA_HALF_LENGTH).length).toBeGreaterThan(25);
    for (const u of L.umbrellas) {
      expect(u.z).toBeLessThan(-5);
      expect(u.z).toBeGreaterThan(L.strips.waterEdge + 10);
      expect(Math.abs(u.x)).toBeLessThan(PRAIA.half - 20);
      for (const c of L.courts) expect(Math.abs(u.x - c.x) < c.hw + 3 && Math.abs(u.z - c.z) < c.hd + 3).toBe(false);
      for (const k of L.kiosks) expect(Math.hypot(u.x - k.x, u.z - k.z)).toBeGreaterThanOrEqual(6);
      // nem dentro das pedras das pontas (que têm colisão desde a v0.24.0)
      expect(coastRockAt(u.x, u.z, 3), `guarda-sol (${u.x.toFixed(1)}, ${u.z.toFixed(1)})`).toBeNull();
    }
    for (let i = 0; i < L.umbrellas.length; i++)
      for (let j = i + 1; j < L.umbrellas.length; j++)
        expect(Math.hypot(L.umbrellas[i]!.x - L.umbrellas[j]!.x, L.umbrellas[i]!.z - L.umbrellas[j]!.z)).toBeGreaterThanOrEqual(3.2);
  });

  it("pedras das pontas: nas pontas da areia e sem quiosque, palmeira, banco ou posto de salva-vidas dentro", () => {
    for (const r of COAST_ROCKS) expect(Math.abs(Math.abs(r.x) - PRAIA.half)).toBeLessThan(70);
    for (const k of ["kiosks", "palms", "benches", "lifeguardPosts"] as const)
      for (const p of L[k] as ReadonlyArray<{ x: number; z: number }>) expect(coastRockAt(p.x, p.z, 3), `${k} (${p.x.toFixed(1)}, ${p.z.toFixed(1)})`).toBeNull();
    for (const c of L.courts) for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) expect(coastRockAt(c.x + dx * c.hw, c.z + dz * c.hd, 3)).toBeNull();
  });

  it("quadras de vôlei e de pelada ficam na areia seca nova, livres de quiosque e posto", () => {
    expect(L.courts.filter((c) => c.kind === "volei").length).toBe(2);
    expect(L.courts.filter((c) => c.kind === "futebol").length).toBe(2);
    for (const c of L.courts) {
      expect(c.z + c.hd).toBeLessThan(-30); // na faixa nova (a areia de antes continua igual)
      expect(sandHeightAt(c.z - c.hd)).toBeGreaterThan(-0.2); // longe da água
      expect(Math.abs(c.x) + c.hw).toBeLessThan(PRAIA.half - 40);
      for (const k of L.kiosks) expect(Math.abs(k.x - c.x) < c.hw + 6 && Math.abs(k.z - c.z) < c.hd + 6).toBe(false);
      for (const p of L.lifeguardPosts) expect(Math.abs(p.x - c.x) < c.hw + 3 && Math.abs(p.z - c.z) < c.hd + 3).toBe(false);
      for (const d of L.courts) if (d !== c) expect(Math.abs(d.x - c.x)).toBeGreaterThan(c.hw + d.hw + 10);
    }
    // postos: na areia seca, perto do mar
    expect(L.lifeguardPosts.length).toBe(5);
    for (const p of L.lifeguardPosts) expect(sandHeightAt(p.z)).toBeGreaterThan(-0.2);
  });

  it("árvores de calçada não caem na pista nem dentro de prédios", () => {
    expect(L.sidewalkTrees.length).toBeGreaterThan(20);
    for (const t of L.sidewalkTrees) {
      expect(L.buildings.some((b) => pointInRect(t.x, t.z, b.rect))).toBe(false);
      const onAvenue = t.z >= L.strips.sidewalkCity[0] && t.z <= L.strips.sidewalkCity[1];
      const onCrossSidewalk = L.crossStreets.some((s) => (t.x >= s.x0 && t.x <= s.x0 + 3) || (t.x >= s.x1 - 3 && t.x <= s.x1));
      const onStreetSidewalk = L.rows.some((r) => (t.z >= r.street[0] && t.z <= r.street[0] + 3) || (t.z >= r.street[1] - 3 && t.z <= r.street[1]));
      expect(onAvenue || onCrossSidewalk || onStreetSidewalk).toBe(true);
    }
  });

  it("estilos, letreiros e recuos são válidos", () => {
    for (const b of L.buildings) {
      expect(BUILDING_STYLES).toContain(b.style);
      expect(b.setbackFloors).toBeLessThan(b.floors);
      if (b.pilotis) expect(b.shopSign).toBe(-1);
    }
    expect(new Set(L.buildings.map((b) => b.style)).size).toBeGreaterThanOrEqual(4);
  });

  it("relevo: areia desce até o mar e o morro começa plano atrás da cidade", () => {
    expect(sandHeightAt(5)).toBeCloseTo(0.15);
    // areia seca plana até SHORE_SHIFT (−30), depois a curva de antes, 30 m mais longe
    expect(sandHeightAt(-10)).toBeCloseTo(0);
    expect(sandHeightAt(SHORE_SHIFT + 1)).toBeCloseTo(0);
    expect(sandHeightAt(-40)).toBeGreaterThan(sandHeightAt(-80));
    expect(sandHeightAt(-30 + SHORE_SHIFT)).toBeCloseTo(-0.55 * Math.pow(30 / 58, 2.4), 4);
    expect(sandHeightAt(PRAIA.edge - 2)).toBeLessThan(-0.42); // abaixo do nível da água
    expect(sandHeightAt(-60)).toBeGreaterThan(-0.15); // onde antes era mar, agora é areia
    const hill = createHillHeight(L.seed, L.cityEnd);
    expect(Math.abs(hill(0, L.cityEnd + 2))).toBeLessThan(0.5);
    expect(hill(0, L.cityEnd + 300)).toBeGreaterThan(20);
    // laterais da cidade também têm morro; dentro dela o terreno fica abaixo do chão
    expect(hill(-300 - 220, 150)).toBeGreaterThan(15);
    expect(hill(300 + 220, 250)).toBeGreaterThan(15);
    for (const [x, z] of [[0, 100], [-250, 300], [250, 50]] as const) expect(hill(x, z)).toBeLessThan(0);
  });

  it("bairro em grade: fileiras contíguas atrás da orla, cidade bem maior que a orla", () => {
    expect(L.rows.length).toBe(4);
    expect(L.rows[0]!.street).toEqual(L.strips.backStreet);
    for (let i = 1; i < L.rows.length; i++) {
      expect(L.rows[i]!.blocks[0]).toBe(L.rows[i - 1]!.street[1]);
      expect(L.rows[i]!.street[0]).toBe(L.rows[i]!.blocks[1]);
      expect(L.rows[i]!.street[1] - L.rows[i]!.street[0]).toBe(14);
    }
    expect(L.cityEnd).toBe(L.rows.at(-1)!.street[1]);
    expect(L.cityEnd - L.strips.backStreet[1]).toBeGreaterThan(200);
    expect(L.bounds.z1).toBe(L.cityEnd);
    expect(L.blocks.length).toBe(L.rows.length * L.blocks.filter((b) => b.row === 0).length);
    for (const st of L.crossStreets) expect(st.z1).toBe(L.cityEnd);
    expect(new Set(L.rows.map((r) => r.streetName)).size).toBe(L.rows.length);
    expect(L.crossStreetNames.length).toBe(L.crossStreets.length);
  });

  it("o bairro fica mais baixo subindo para o morro e todo quarteirão tem prédios nas duas frentes", () => {
    const maxFloors = (kind: string) => Math.max(...L.buildings.filter((b) => rowOf(b).kind === kind).map((b) => b.floors));
    expect(maxFloors("orla")).toBeGreaterThan(maxFloors("residencial"));
    expect(maxFloors("residencial")).toBeGreaterThan(maxFloors("encosta"));
    expect(maxFloors("encosta")).toBeLessThanOrEqual(4);
    for (const block of L.blocks) {
      for (const facing of [-1, 1]) {
        const side = L.buildings.filter((b) => b.facing === facing && b.rect.x0 >= block.x0 && b.rect.x1 <= block.x1 && b.rect.z0 >= block.z0 && b.rect.z1 <= block.z1);
        expect(side.reduce((s, b) => s + (b.rect.x1 - b.rect.x0), 0)).toBeCloseTo(block.x1 - block.x0, 3);
        // sobra pátio no miolo do quarteirão
        for (const b of side) expect(b.rect.z1 - b.rect.z0).toBeLessThanOrEqual((block.z1 - block.z0 - 6) / 2 + 1e-6);
      }
    }
  });

  it("postes e faixas de pedestres ficam fora dos prédios e dentro das ruas", () => {
    for (const p of L.streetLights) expect(L.buildings.some((b) => pointInRect(p.x, p.z, b.rect))).toBe(false);
    for (const p of L.streetLights) expect(L.blocks.some((b) => pointInRect(p.x, p.z, b))).toBe(false);
    for (const r of L.crosswalkStripes) {
      const cx = (r.x0 + r.x1) / 2;
      const cz = (r.z0 + r.z1) / 2;
      expect(L.blocks.some((b) => pointInRect(cx, cz, b))).toBe(false);
    }
  });
});
