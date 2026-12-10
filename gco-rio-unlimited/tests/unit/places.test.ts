import { describe, expect, it } from "vitest";
import { createOrlaLayout } from "../../src/world/orla/layout";
import { KINDS, type PlaceSpec, createPlaces, footprint, toLocal, toWorld, worldYaw } from "../../src/world/places/places";

const layout = createOrlaLayout(2026);
const places = createPlaces(layout);

/** Busca em grade (10 cm) da porta até um ponto, desviando das peças sólidas com folga do corpo. */
function reachable(p: PlaceSpec, target: { u: number; v: number }, body = 0.3): boolean {
  const r = p.room;
  const step = 0.1;
  const nu = Math.ceil((r.u1 - r.u0) / step);
  const nv = Math.ceil((r.v1 - r.v0) / step);
  const blocked = (u: number, v: number) => {
    if (u < r.u0 + body || u > r.u1 - body || v > r.v1 - body) return true;
    return p.modules.some((m) => {
      if (!m.solid || m.y >= 0.5) return false;
      const f = footprint(m);
      return u > f.u0 - body && u < f.u1 + body && v > f.v0 - body && v < f.v1 + body;
    });
  };
  const idx = (i: number, j: number) => j * nu + i;
  const seen = new Uint8Array(nu * nv);
  const queue: Array<[number, number]> = [];
  const i0 = Math.round((p.door.u - r.u0) / step);
  queue.push([i0, 0]);
  seen[idx(i0, 0)] = 1;
  const ti = Math.round((target.u - r.u0) / step);
  const tj = Math.round((target.v - r.v0) / step);
  while (queue.length) {
    const [i, j] = queue.shift()!;
    if (Math.abs(i - ti) <= 2 && Math.abs(j - tj) <= 2) return true;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const a = i + di;
      const b = j + dj;
      if (a < 0 || b < 0 || a >= nu || b >= nv || seen[idx(a, b)]) continue;
      seen[idx(a, b)] = 1;
      if (blocked(r.u0 + a * step, r.v0 + b * step)) continue;
      queue.push([a, b]);
    }
  }
  return false;
}

describe("estabelecimentos: escolha dos prédios", () => {
  it("é determinístico, tem todos os tipos e cada um num prédio diferente", () => {
    expect(places.length).toBeGreaterThanOrEqual(20);
    expect(createPlaces(layout)).toEqual(places);
    for (const k of Object.keys(KINDS)) expect(places.some((p) => p.kind === k)).toBe(true);
    expect(new Set(places.map((p) => p.buildingId)).size).toBe(places.length);
  });

  it("a sala cabe no térreo do prédio, longe das esquinas e dos pilotis", () => {
    for (const p of places) {
      const b = layout.buildings.find((x) => x.id === p.buildingId)!;
      expect(b.pilotis).toBe(false);
      expect(p.facadeZ).toBe(b.facing === -1 ? b.rect.z0 : b.rect.z1);
      // os quatro cantos da sala ficam dentro do lote
      for (const [u, v] of [[p.room.u0, p.room.v0], [p.room.u1, p.room.v0], [p.room.u1, p.room.v1], [p.room.u0, p.room.v1]] as const) {
        const [x, z] = toWorld(p, u, v);
        expect(x).toBeGreaterThanOrEqual(b.rect.x0 - 1e-6);
        expect(x).toBeLessThanOrEqual(b.rect.x1 + 1e-6);
        expect(z).toBeGreaterThanOrEqual(b.rect.z0 - 1e-6);
        expect(z).toBeLessThanOrEqual(b.rect.z1 + 1e-6);
      }
      expect(p.room.h).toBeLessThan(b.groundFloorHeight);
      // porta inteira na fachada
      expect(p.door.u - p.door.w / 2).toBeGreaterThan(p.room.u0);
      expect(p.door.u + p.door.w / 2).toBeLessThan(p.room.u1);
      expect(p.door.h).toBeLessThan(p.room.h - 0.3);
    }
  });

  it("garagem e oficina olham para a calçada sem vagas (carro entra sem bater em estacionado)", () => {
    for (const p of places.filter((q) => q.vehicle)) {
      expect(p.facing).toBe(1);
      expect(p.carSpot).not.toBeNull();
      expect(p.door.w).toBeGreaterThanOrEqual(p.carSpot!.w);
    }
  });

  it("local ↔ mundo é uma rotação (ida e volta, sem espelhar)", () => {
    for (const p of places.slice(0, 6)) {
      const [x, z] = toWorld(p, 1.3, 2.7);
      const [u, v] = toLocal(p, x, z);
      expect(u).toBeCloseTo(1.3, 9);
      expect(v).toBeCloseTo(2.7, 9);
      // +u e +v formam o mesmo sentido de giro que +x e +z
      const [ax, az] = toWorld(p, 0, 0);
      const [bx, bz] = toWorld(p, 1, 0);
      const [cx, cz] = toWorld(p, 0, 1);
      const cross = (bx - ax) * (cz - az) - (bz - az) * (cx - ax);
      expect(cross).toBeCloseTo(1, 9);
      // o "para o fundo" local vira o giro certo no mundo
      const y = worldYaw(p, 0);
      expect(Math.sin(y)).toBeCloseTo(cx - ax, 9);
      expect(Math.cos(y)).toBeCloseTo(cz - az, 9);
    }
  });
});

describe("estabelecimentos: mobília", () => {
  it("móveis dentro da sala, luminárias no teto e atendimento definido", () => {
    for (const p of places) {
      expect(p.lamp.spots.length).toBeGreaterThan(0);
      for (const m of p.modules) {
        const f = footprint(m);
        expect(f.u0).toBeGreaterThanOrEqual(p.room.u0 - 0.05);
        expect(f.u1).toBeLessThanOrEqual(p.room.u1 + 0.05);
        expect(f.v0).toBeGreaterThanOrEqual(p.room.v0 - 0.05);
        expect(f.v1).toBeLessThanOrEqual(p.room.v1 + 0.05);
        expect(m.y + m.h).toBeLessThan(p.room.h);
      }
      if (p.kind !== "garagem" && p.kind !== "imovel") expect(p.service).not.toBeNull();
    }
  });

  it("dá para andar da porta até o balcão (e até a vaga do carro)", () => {
    for (const p of places) {
      if (p.service) expect(reachable(p, p.service), `${p.name} (${p.id}): balcão`).toBe(true);
      if (p.carSpot) expect(reachable(p, p.carSpot, 1.2), `${p.name}: vaga do carro`).toBe(true);
    }
  });

  it("o balcão fica entre o cliente e o atendente", () => {
    for (const p of places.filter((q) => q.clerk && q.service && !q.vehicle)) {
      const s = p.service!;
      const c = p.clerk!;
      const between = p.modules.some((m) => {
        if (!m.solid) return false;
        const f = footprint(m);
        const mu = (s.u + c.u) / 2;
        const mv = (s.v + c.v) / 2;
        return mu > f.u0 && mu < f.u1 && mv > f.v0 && mv < f.v1;
      });
      expect(between, p.name).toBe(true);
    }
  });
});
