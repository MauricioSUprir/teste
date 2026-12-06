import { describe, expect, it } from "vitest";
import { BASE_GRADE, GRADE_AREAS, areaWeight, gradeAt, mixGrade } from "../../src/render/grading";
import { DISTRICTS } from "../../src/world/regiao/plano";

describe("cor por bairro", () => {
  it("na orla a cor é a padrão", () => {
    expect(gradeAt(0, 30)).toEqual(BASE_GRADE);
  });

  it("dentro do bairro vale o tom dele inteiro", () => {
    const porto = GRADE_AREAS.find((a) => a.id === "porto")!;
    expect(gradeAt(-1060, 200)).toEqual(porto.grade);
    const centro = GRADE_AREAS.find((a) => a.id === "centro")!;
    expect(gradeAt(1060, 200).highlightsDensity).toBeCloseTo(centro.grade.highlightsDensity, 6);
  });

  it("na borda o tom passa aos poucos", () => {
    const a = GRADE_AREAS.find((g) => g.id === "centro")!;
    expect(areaWeight(a, a.x0, 100)).toBe(1);
    const half = areaWeight(a, a.x0 - a.fade / 2, 100);
    expect(half).toBeCloseTo(0.5, 5);
    expect(areaWeight(a, a.x0 - a.fade - 1, 100)).toBe(0);
    const mid = gradeAt(a.x0 - a.fade / 2, 100);
    expect(mid.saturation).toBeGreaterThan(BASE_GRADE.saturation);
    expect(mid.saturation).toBeLessThan(a.grade.saturation);
  });

  it("tom gira pelo caminho mais curto (350° → 10° passa por 0°)", () => {
    const g = mixGrade({ ...BASE_GRADE, shadowsHue: 350 }, { ...BASE_GRADE, shadowsHue: 10 }, 0.5);
    expect(g.shadowsHue).toBeCloseTo(0, 6);
  });

  it("as áreas são as caixas dos bairros do mapa", () => {
    for (const a of GRADE_AREAS) {
      const d = DISTRICTS.find((x) => x.id === a.id);
      expect(d, a.id).toBeDefined();
      expect([a.x0, a.x1, a.z0, a.z1]).toEqual([d!.x0, d!.x1, d!.z0, d!.z1]);
    }
  });
});
