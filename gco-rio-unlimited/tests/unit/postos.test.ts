import { describe, expect, it } from "vitest";
import { createOrlaLayout, pointInRect } from "../../src/world/orla/layout";
import { diversifyCity } from "../../src/world/orla/variedade";
import { createPlaces } from "../../src/world/places/places";
import { canopyRect, postoAt, underCanopy } from "../../src/world/orla/postoArea";
import { Wanted } from "../../src/police/Wanted";

const layout = createOrlaLayout(2026);
const places = createPlaces(layout);
const V = diversifyCity(layout, new Set(places.map((p) => p.buildingId)));

describe("postos: onde o carro abastece (v0.11.1)", () => {
  it("a cidade tem postos, e a cobertura de cada um fica dentro do lote, junto da esquina e da calçada", () => {
    expect(V.postos.length).toBeGreaterThan(0);
    for (const p of V.postos) {
      const c = canopyRect(p);
      expect(c.w).toBeGreaterThan(5);
      expect(c.d).toBeGreaterThan(5);
      // os quatro cantos da cobertura dentro do lote do posto
      for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
        expect(pointInRect(c.cx + (sx * c.w) / 2, c.cz + (sz * c.d) / 2, p.rect), `${p.id} canto ${sx},${sz}`).toBe(true);
      }
      // a 1,6 m da calçada da rua principal e a 2,2 m da esquina
      const line = p.facing === -1 ? p.rect.z0 : p.rect.z1;
      expect(Math.abs(c.cz - c.d / 2 * -p.facing - line)).toBeCloseTo(1.6, 5);
      const corner = p.corner === -1 ? p.rect.x0 : p.rect.x1;
      expect(Math.abs(c.cx + (c.w / 2) * p.corner - corner)).toBeCloseTo(2.2, 5);
    }
  });

  it("embaixo da cobertura abastece; na rua em frente ou do lado de fora, não", () => {
    const p = V.postos[0]!;
    const c = canopyRect(p);
    expect(underCanopy(p, c.cx, c.cz)).toBe(true);
    expect(underCanopy(p, c.cx + c.w / 2 + 0.3, c.cz)).toBe(true); // na beira, com folga
    expect(underCanopy(p, c.cx + c.w / 2 + 1.5, c.cz)).toBe(false);
    // na rua principal, em frente ao posto
    const line = p.facing === -1 ? p.rect.z0 : p.rect.z1;
    expect(underCanopy(p, c.cx, line + p.facing * 4)).toBe(false);
    expect(postoAt(V.postos, c.cx, c.cz)).toBe(p);
    expect(postoAt(V.postos, c.cx, line + p.facing * 4)).toBeNull();
  });

  it("as coberturas de postos diferentes não se encostam", () => {
    for (const a of V.postos) for (const b of V.postos) {
      if (a === b) continue;
      const ca = canopyRect(a);
      expect(underCanopy(b, ca.cx, ca.cz)).toBe(false);
    }
  });
});

describe("explodir carro é crime (v0.11.1)", () => {
  it("com testemunha, sobe para 2 estrelas; sem ninguém ver, nada", () => {
    const w = new Wanted();
    w.crime("explodir", false);
    expect(w.level).toBe(0);
    w.crime("explodir", true);
    expect(w.level).toBe(2);
  });
});
