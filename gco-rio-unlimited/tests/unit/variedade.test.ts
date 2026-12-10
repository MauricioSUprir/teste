import { describe, expect, it } from "vitest";
import { type Rect, createOrlaLayout, pointInRect, rectsOverlap } from "../../src/world/orla/layout";
import { CASA_SETBACK, diversifyCity, lotFootprint } from "../../src/world/orla/variedade";
import { createPlaces } from "../../src/world/places/places";

const layout = createOrlaLayout(2026);
const places = createPlaces(layout);
const reserved = new Set(places.map((p) => p.buildingId));
const V = diversifyCity(layout, reserved);

/** Tudo o que ocupa a frente de um quarteirão: prédios, lotes novos e postos. */
const occupants: Array<{ id: string; rect: Rect; facing: -1 | 1 }> = [
  ...V.buildings.map((b) => ({ id: b.id, rect: b.rect, facing: b.facing })),
  ...V.lots.map((l) => ({ id: l.id, rect: l.rect, facing: l.facing })),
  ...V.postos.map((p) => ({ id: p.id, rect: p.rect, facing: p.facing })),
  ...V.civic.map((c) => ({ id: c.id, rect: c.rect, facing: c.facing })),
];
const inBlock = (r: Rect, b: Rect) => r.x0 >= b.x0 - 1e-6 && r.x1 <= b.x1 + 1e-6 && r.z0 >= b.z0 - 1e-6 && r.z1 <= b.z1 + 1e-6;

describe("variedade dos prédios da cidade (v0.9.1)", () => {
  it("é determinística e não altera o layout de origem", () => {
    const before = JSON.stringify(layout.buildings);
    const again = diversifyCity(layout, reserved);
    expect(JSON.stringify(again)).toBe(JSON.stringify(V));
    expect(JSON.stringify(layout.buildings)).toBe(before);
  });

  it("os prédios das lojas, bancos e oficinas ficam exatamente como estavam", () => {
    for (const id of reserved) {
      const orig = layout.buildings.find((b) => b.id === id)!;
      const now = V.buildings.find((b) => b.id === id);
      expect(now).toBeDefined();
      expect(now).toEqual(orig);
    }
    for (const p of places) {
      for (const o of [...V.lots, ...V.postos, ...V.civic]) expect(rectsOverlap(o.rect, p.building)).toBe(false);
    }
  });

  it("tem todos os tipos novos, em quantidade", () => {
    expect(V.counts.torre).toBeGreaterThanOrEqual(2);
    expect(V.counts.sobrado).toBeGreaterThanOrEqual(16);
    expect(V.counts.casa).toBeGreaterThanOrEqual(10);
    expect(V.counts.galpao).toBeGreaterThanOrEqual(2);
    expect(V.counts.posto).toBeGreaterThanOrEqual(2);
    expect(V.counts.igreja).toBe(1);
    expect(V.counts.jardim).toBeGreaterThanOrEqual(8);
    // v0.11.0: o hospital e a delegacia da cidade
    expect(V.civic.map((c) => c.kind).sort()).toEqual(["delegacia", "hospital"]);
    expect(V.lots.filter((l) => l.kind !== "igreja").length + V.counts.igreja).toBe(V.lots.length);
  });

  it("nada se sobrepõe e tudo fica dentro dos quarteirões", () => {
    for (let i = 0; i < occupants.length; i++) {
      const a = occupants[i]!;
      expect(layout.blocks.some((b) => inBlock(a.rect, b))).toBe(true);
      for (let j = i + 1; j < occupants.length; j++) expect(rectsOverlap(a.rect, occupants[j]!.rect), `${a.id} × ${occupants[j]!.id}`).toBe(false);
    }
  });

  it("cada frente de quarteirão continua toda ocupada (sem buraco na calçada)", () => {
    for (const block of layout.blocks) {
      for (const facing of [-1, 1] as const) {
        const side = occupants.filter((o) => o.facing === facing && inBlock(o.rect, block));
        expect(side.reduce((s, o) => s + (o.rect.x1 - o.rect.x0), 0)).toBeCloseTo(block.x1 - block.x0, 3);
        // e sobra o pátio no miolo
        for (const o of side) expect(o.rect.z1 - o.rect.z0).toBeLessThanOrEqual((block.z1 - block.z0 - 6) / 2 + 1e-6);
      }
    }
  });

  it("cada fileira tem silhuetas diferentes (não é tudo igual)", () => {
    const rowOf = (r: Rect) => layout.rows.find((row) => r.z0 >= row.blocks[0] - 1e-6 && r.z1 <= row.blocks[1] + 1e-6)!.kind;
    const kinds = (row: string) => {
      const s = new Set<string>();
      for (const b of V.buildings) if (rowOf(b.rect) === row) s.add(b.floors >= 16 ? "torre" : b.frontYard ? "jardim" : "predio");
      for (const l of V.lots) if (l.row === row) s.add(l.kind);
      for (const p of V.postos) if (p.row === row) s.add("posto");
      return s;
    };
    expect(kinds("comercial").size).toBeGreaterThanOrEqual(4);
    expect(kinds("residencial").size).toBeGreaterThanOrEqual(3);
    expect(kinds("encosta").size).toBeGreaterThanOrEqual(3);
    // a orla (cartão-postal) continua com os prédios altos da beira-mar
    expect(kinds("orla")).toEqual(new Set(["predio"]));
  });

  it("torres são altas e os prédios com jardim recuam a fachada", () => {
    const torres = V.buildings.filter((b) => b.floors >= 16);
    expect(torres.length).toBe(V.counts.torre);
    const xs = torres.map((b) => (b.rect.x0 + b.rect.x1) / 2).sort((a, b) => a - b);
    for (let i = 1; i < xs.length; i++) expect(xs[i]! - xs[i - 1]!).toBeGreaterThanOrEqual(140);
    for (const b of V.buildings.filter((x) => x.frontYard)) {
      expect(b.frontYard!).toBeGreaterThanOrEqual(3);
      expect(b.rect.z1 - b.rect.z0 - b.frontYard!).toBeGreaterThanOrEqual(10 - 1e-6);
      expect(b.pilotis).toBe(true);
      expect(b.shopSign).toBe(-1);
    }
  });

  it("postos ficam na esquina com rua transversal, longe uns dos outros", () => {
    for (const p of V.postos) {
      const block = layout.blocks.find((b) => inBlock(p.rect, b))!;
      const edge = p.corner === -1 ? p.rect.x0 : p.rect.x1;
      expect(Math.abs(edge - (p.corner === -1 ? block.x0 : block.x1))).toBeLessThan(1e-6);
      // existe rua transversal desse lado
      expect(layout.crossStreets.some((st) => Math.abs((p.corner === -1 ? st.x1 : st.x0) - edge) < 1e-6)).toBe(true);
      const w = p.rect.x1 - p.rect.x0;
      expect(w).toBeGreaterThanOrEqual(24);
      expect(w).toBeLessThanOrEqual(40);
      expect(["comercial", "residencial"]).toContain(p.row);
    }
    for (let i = 0; i < V.postos.length; i++)
      for (let j = i + 1; j < V.postos.length; j++) {
        const a = V.postos[i]!;
        const b = V.postos[j]!;
        expect(Math.hypot((a.rect.x0 + a.rect.x1) / 2 - (b.rect.x0 + b.rect.x1) / 2, a.rect.z0 - b.rect.z0)).toBeGreaterThan(100);
      }
  });

  it("casas e igreja ficam dentro do lote, recuadas da calçada", () => {
    for (const l of V.lots) {
      const f = lotFootprint(l);
      const hw = f.w / 2;
      const hd = f.d / 2;
      expect(f.x - hw).toBeGreaterThanOrEqual(l.rect.x0 - 1e-6);
      expect(f.x + hw).toBeLessThanOrEqual(l.rect.x1 + 1e-6);
      expect(f.z - hd).toBeGreaterThanOrEqual(l.rect.z0 - 1e-6);
      expect(f.z + hd).toBeLessThanOrEqual(l.rect.z1 + 1e-6);
      const front = l.facing === -1 ? l.rect.z0 : l.rect.z1;
      const gap = Math.abs(f.z + l.facing * hd - front);
      if (l.kind === "casa") {
        expect(gap).toBeCloseTo(CASA_SETBACK, 5);
        expect(f.d).toBeGreaterThanOrEqual(6);
        expect(f.w).toBeGreaterThanOrEqual(7);
      } else if (l.kind === "igreja") expect(gap).toBeGreaterThan(1.5);
      else expect(gap).toBeLessThan(1e-6);
    }
  });

  it("o ponto inicial e os quiosques continuam livres", () => {
    for (const o of occupants) {
      expect(pointInRect(layout.spawn.x, layout.spawn.z, o.rect)).toBe(false);
      for (const k of layout.kiosks) expect(pointInRect(k.x, k.z, o.rect)).toBe(false);
    }
  });

  it("outra semente dá outra cidade", () => {
    const L7 = createOrlaLayout(7);
    const V7 = diversifyCity(L7, new Set(createPlaces(L7).map((p) => p.buildingId)));
    expect(V7.lots.map((l) => l.kind).join()).not.toBe(V.lots.map((l) => l.kind).join());
  });
});
