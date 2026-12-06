import { describe, expect, it } from "vitest";
import { createOrlaLayout } from "../../src/world/orla/layout";
import { FLOOR_Y, type PlaceSpec, createPlaces, footprint, toWorld } from "../../src/world/places/places";
import { type ColliderBox, FRONT_DEPTH, frontSpec, groundPieces, placeColliders } from "../../src/world/places/structure";
import { createBaker, lampHeight } from "../../src/world/places/light";

const places = createPlaces(createOrlaLayout(2026));

/** O ponto (mundo) está dentro de alguma caixa de colisão? (caixas giradas incluídas) */
function blocked(boxes: readonly ColliderBox[], x: number, y: number, z: number): boolean {
  return boxes.some((b) => {
    const dx = x - b.center[0];
    const dz = z - b.center[2];
    const c = Math.cos(-b.yaw);
    const s = Math.sin(-b.yaw);
    const lx = dx * c + dz * s;
    const lz = -dx * s + dz * c;
    return Math.abs(lx) <= b.size[0] / 2 && Math.abs(y - b.center[1]) <= b.size[1] / 2 && Math.abs(lz) <= b.size[2] / 2;
  });
}
const at = (p: PlaceSpec, u: number, y: number, v: number): [number, number, number] => {
  const [x, z] = toWorld(p, u, v);
  return [x, y, z];
};

describe("colisão dos estabelecimentos", () => {
  it("a porta é um vão livre; a vitrine dos lados bloqueia", () => {
    for (const p of places) {
      const boxes = placeColliders(p);
      const f = frontSpec(p);
      expect(blocked(boxes, ...at(p, p.door.u, 1.0, FRONT_DEPTH / 2)), `${p.id} porta`).toBe(false);
      // um pouco dentro da vitrine, longe da porta
      const glassU = f.dl - p.room.u0 > 0.6 ? (p.room.u0 + f.dl) / 2 : f.dr + 0.3;
      if (glassU < p.room.u1 - 0.1) expect(blocked(boxes, ...at(p, glassU, 1.0, FRONT_DEPTH / 2)), `${p.id} vidro`).toBe(true);
      // não dá para atravessar a parede do fundo nem as laterais
      expect(blocked(boxes, ...at(p, p.width / 2, 1.0, p.room.v1 + 0.05)), `${p.id} fundo`).toBe(true);
      expect(blocked(boxes, ...at(p, 0.1, 1.0, p.room.v1 / 2)), `${p.id} lateral`).toBe(true);
    }
  });

  it("o piso fica no nível FLOOR_Y e o caminho da porta até o balcão é livre", () => {
    for (const p of places) {
      const boxes = placeColliders(p);
      expect(blocked(boxes, ...at(p, p.door.u, FLOOR_Y - 0.02, 0.5)), `${p.id} piso`).toBe(true);
      expect(blocked(boxes, ...at(p, p.door.u, FLOOR_Y + 0.3, 0.5)), `${p.id} entrada`).toBe(false);
      if (p.service) expect(blocked(boxes, ...at(p, p.service.u, 1.0, p.service.v)), `${p.id} cliente`).toBe(false);
      if (p.clerk) expect(blocked(boxes, ...at(p, p.clerk.u, 1.0, p.clerk.v)), `${p.id} atendente`).toBe(false);
    }
  });

  it("o resto do térreo não invade a sala", () => {
    for (const p of places) {
      const [cx, cz] = toWorld(p, p.width / 2, p.room.v1 / 2);
      for (const g of groundPieces(p, p.groundHeight + 10)) {
        const inside = cx > g.x0 && cx < g.x1 && cz > g.z0 && cz < g.z1 && 1.0 > g.y0 && 1.0 < g.y1;
        expect(inside, `${p.id}`).toBe(false);
      }
    }
  });

  it("garagem e oficina: o carro cabe pelo portão e na vaga", () => {
    for (const p of places.filter((q) => q.vehicle)) {
      expect(p.door.w, p.id).toBeGreaterThanOrEqual(2.6);
      expect(p.carSpot, p.id).not.toBeNull();
      const s = p.carSpot!;
      expect(s.u - s.w / 2).toBeGreaterThanOrEqual(p.room.u0);
      expect(s.u + s.w / 2).toBeLessThanOrEqual(p.room.u1);
      expect(s.v + s.d / 2).toBeLessThanOrEqual(p.room.v1);
      // nenhuma peça sólida dentro da vaga
      for (const m of p.modules.filter((q) => q.solid)) {
        const f = footprint(m);
        const overlap = f.u1 > s.u - s.w / 2 && f.u0 < s.u + s.w / 2 && f.v1 > s.v - s.d / 2 && f.v0 < s.v + s.d / 2;
        expect(overlap, `${p.id} ${m.type}`).toBe(false);
      }
    }
  });
});

describe("luz assada dos interiores", () => {
  it("o piso sob a luminária é mais claro que o canto; nada estoura", () => {
    for (const p of places) {
      const bake = createBaker(p);
      const L = p.lamp.spots[0]!;
      const under = bake(L.u, FLOOR_Y, L.v, 0, 1, 0)[1];
      const corner = bake(p.room.u0 + 0.02, FLOOR_Y, p.room.v1 - 0.02, 0, 1, 0)[1];
      expect(under, p.id).toBeGreaterThan(corner);
      expect(under, p.id).toBeLessThanOrEqual(1.22);
      expect(corner, p.id).toBeGreaterThan(0.08);
      // teto não fica preto (luz rebatida)
      const ceil = bake(p.width / 2, p.room.h, p.room.v1 / 2, 0, -1, 0)[1];
      expect(ceil, p.id).toBeGreaterThan(0.3);
      expect(lampHeight(p)).toBeLessThan(p.room.h);
    }
  });
});
