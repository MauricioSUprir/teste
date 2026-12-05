import { describe, expect, it } from "vitest";
import { MAX_RESERVE } from "../../src/city/commerceRules";
import {
  HIDE_BOOST,
  STASH_MAX_AMMO,
  emptyStash,
  hideBoost,
  loadStash,
  payHome,
  sleepBlocked,
  stashAmmo,
  stashArmor,
  takeAmmo,
  wakeHour,
  wearArmor,
} from "../../src/city/homeRules";
import { Wanted } from "../../src/police/Wanted";
import { createOrlaLayout } from "../../src/world/orla/layout";
import { HOME_PRICES, type PlaceSpec, createPlaces, footprint } from "../../src/world/places/places";

const layout = createOrlaLayout(2026);
const places = createPlaces(layout);
const homes = places.filter((p) => p.kind === "imovel");

/** Da porta até o ponto, andando em grade de 10 cm sem atravessar móvel sólido (folga do corpo). */
function reachable(p: PlaceSpec, target: { u: number; v: number }, body = 0.28): boolean {
  const r = p.room;
  const step = 0.1;
  const nu = Math.ceil((r.u1 - r.u0) / step);
  const nv = Math.ceil((r.v1 - r.v0) / step);
  const blocked = (u: number, v: number) =>
    u < r.u0 + body ||
    u > r.u1 - body ||
    v > r.v1 - body ||
    p.modules.some((m) => {
      if (!m.solid || m.y >= 0.5) return false;
      const f = footprint(m);
      return u > f.u0 - body && u < f.u1 + body && v > f.v0 - body && v < f.v1 + body;
    });
  const seen = new Uint8Array(nu * nv);
  const i0 = Math.round((p.door.u - r.u0) / step);
  const queue: Array<[number, number]> = [[i0, 0]];
  seen[i0] = 1;
  const ti = Math.round((target.u - r.u0) / step);
  const tj = Math.round((target.v - r.v0) / step);
  while (queue.length) {
    const [i, j] = queue.shift()!;
    if (Math.abs(i - ti) <= 2 && Math.abs(j - tj) <= 2) return true;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const a = i + di;
      const b = j + dj;
      if (a < 0 || b < 0 || a >= nu || b >= nv || seen[b * nu + a]) continue;
      seen[b * nu + a] = 1;
      if (blocked(r.u0 + a * step, r.v0 + b * step)) continue;
      queue.push([a, b]);
    }
  }
  return false;
}

describe("imóveis à venda (v0.20.0): onde ficam e o que tem dentro", () => {
  it("três imóveis, um de cada faixa de preço, no fim da lista (as lojas de antes não mudam de prédio)", () => {
    expect(homes.length).toBe(3);
    expect(homes.map((p) => p.home!.tier)).toEqual([0, 1, 2]);
    expect(homes.map((p) => p.home!.price)).toEqual([...HOME_PRICES]);
    expect(HOME_PRICES[0]).toBeLessThan(HOME_PRICES[1]);
    expect(HOME_PRICES[1]).toBeLessThan(HOME_PRICES[2]);
    // os imóveis vêm depois de todas as lojas: as escolhas de antes ficam iguais
    const first = places.findIndex((p) => p.kind === "imovel");
    expect(first).toBe(places.length - 3);
    // a barata no morro (encosta), a do meio no residencial, a cara de frente para o mar
    expect(homes.map((p) => layout.rows[p.row]!.kind)).toEqual(["encosta", "residencial", "orla"]);
    expect(homes[2]!.facing).toBe(-1);
  });

  it("cada um tem cama, guarda-roupa, armário de armas, cozinha, geladeira, sofá, TV e cortinas", () => {
    for (const p of homes) {
      const types = new Set(p.modules.map((m) => m.type));
      for (const t of ["bed", "wardrobe", "gunCase", "stove", "fridge", "sofa", "tv", "curtain", "rug"] as const) expect(types.has(t), `${p.name}: ${t}`).toBe(true);
      // ninguém aparece sentado na casa do jogador; sem balcão nem atendente
      expect(p.seats.length).toBe(0);
      expect(p.browse.length).toBe(0);
      expect(p.clerk).toBeNull();
      expect(p.items.length).toBe(0);
    }
  });

  it("móveis dentro do cômodo e sem um furar o outro", () => {
    for (const p of homes) {
      const solid = p.modules.filter((m) => m.solid && m.y < 0.5);
      for (const m of p.modules) {
        const f = footprint(m);
        expect(f.u0).toBeGreaterThanOrEqual(p.room.u0 - 0.05);
        expect(f.u1).toBeLessThanOrEqual(p.room.u1 + 0.05);
        expect(f.v0).toBeGreaterThanOrEqual(p.room.v0 - 0.05);
        expect(f.v1).toBeLessThanOrEqual(p.room.v1 + 0.05);
        expect(m.y + m.h).toBeLessThan(p.room.h);
      }
      for (let i = 0; i < solid.length; i++) {
        for (let j = i + 1; j < solid.length; j++) {
          const a = footprint(solid[i]!);
          const b = footprint(solid[j]!);
          const overlap = Math.min(a.u1, b.u1) - Math.max(a.u0, b.u0) > 0.02 && Math.min(a.v1, b.v1) - Math.max(a.v0, b.v0) > 0.02;
          // a mesa e as cadeiras são um conjunto (cadeiras não são sólidas)
          expect(overlap, `${p.name}: ${solid[i]!.type} × ${solid[j]!.type}`).toBe(false);
        }
      }
    }
  });

  it("dá para andar da porta até a cama e até o armário, e esses pontos ficam livres", () => {
    for (const p of homes) {
      const h = p.home!;
      expect(reachable(p, h.bed), `${p.name}: cama`).toBe(true);
      expect(reachable(p, h.stash), `${p.name}: armário`).toBe(true);
      for (const spot of [h.bed, h.stash]) {
        const inside = p.modules.some((m) => {
          if (!m.solid) return false;
          const f = footprint(m);
          return spot.u > f.u0 && spot.u < f.u1 && spot.v > f.v0 && spot.v < f.v1;
        });
        expect(inside).toBe(false);
      }
      // a cama e o armário ficam longe um do outro (os dois avisos não se confundem)
      expect(Math.hypot(h.bed.u - h.stash.u, h.bed.v - h.stash.v)).toBeGreaterThan(0.9);
    }
  });

  it("as cortinas não tampam a porta", () => {
    for (const p of homes) {
      for (const m of p.modules.filter((q) => q.type === "curtain")) {
        const f = footprint(m);
        const overlap = Math.min(f.u1, p.door.u + p.door.w / 2) - Math.max(f.u0, p.door.u - p.door.w / 2);
        expect(overlap).toBeLessThan(0);
      }
    }
  });
});

describe("imóveis: regras (compra, armário, dormir, esconder)", () => {
  it("compra com o dinheiro na mão e completa com o banco; sem dinheiro, nada muda", () => {
    let w = { money: 2000 };
    let acc = { balance: 0 };
    let r = payHome(w, acc, 1500, "Quitinete");
    expect(r.ok).toBe(true);
    expect(w.money).toBe(500);
    expect([r.cash, r.bank]).toEqual([1500, 0]);
    w = { money: 1000 };
    acc = { balance: 5500 };
    r = payHome(w, acc, 6000, "Apartamento");
    expect(r.ok).toBe(true);
    expect([w.money, acc.balance, r.cash, r.bank]).toEqual([0, 500, 1000, 5000]);
    expect(r.message).toContain("do banco");
    w = { money: 900 };
    acc = { balance: 100 };
    r = payHome(w, acc, 18000, "Loft");
    expect(r.ok).toBe(false);
    expect([w.money, acc.balance]).toEqual([900, 100]);
    expect(r.message).toContain("R$ 17.000");
  });

  it("armário: guarda e pega munição (respeitando os limites) e o colete", () => {
    const st = emptyStash();
    const w = { reserve: 100, armor: 60 };
    expect(stashAmmo(w, st).ok).toBe(true);
    expect([w.reserve, st.ammo]).toEqual([0, 100]);
    expect(stashAmmo(w, st).ok).toBe(false);
    w.reserve = MAX_RESERVE - 30;
    expect(takeAmmo(w, st).ok).toBe(true);
    expect([w.reserve, st.ammo]).toEqual([MAX_RESERVE, 70]);
    expect(takeAmmo(w, st).ok).toBe(false);
    // armário cheio de munição
    st.ammo = STASH_MAX_AMMO - 10;
    w.reserve = 50;
    stashAmmo(w, st);
    expect([w.reserve, st.ammo]).toEqual([40, STASH_MAX_AMMO]);
    // colete: guarda 60, veste de volta
    expect(stashArmor(w, st).ok).toBe(true);
    expect([w.armor, st.armor]).toEqual([0, 60]);
    expect(stashArmor(w, st).ok).toBe(false);
    w.armor = 70;
    expect(wearArmor(w, st).ok).toBe(true);
    expect([w.armor, st.armor]).toEqual([100, 30]);
    expect(wearArmor(w, st).ok).toBe(false);
  });

  it("o armário gravado é lido com segurança", () => {
    expect(loadStash(null)).toEqual({ ammo: 0, armor: 0 });
    expect(loadStash({ ammo: 99999, armor: -4 })).toEqual({ ammo: STASH_MAX_AMMO, armor: 0 });
    expect(loadStash({ ammo: "x", armor: 55.7 })).toEqual({ ammo: 0, armor: 55 });
  });

  it("dormir: só sem polícia atrás; o relógio dá a volta na meia-noite", () => {
    expect(sleepBlocked(0)).toBeNull();
    expect(sleepBlocked(2)).toMatch(/polícia/);
    expect(wakeHour(22, 8)).toBe(6);
    expect(wakeHour(9, 8)).toBe(17);
  });

  it("escondido em casa, a polícia perde o rastro HIDE_BOOST vezes mais rápido (e vista, não)", () => {
    expect(hideBoost(true, false)).toBe(HIDE_BOOST);
    expect(hideBoost(true, true)).toBe(1);
    expect(hideBoost(false, false)).toBe(1);
    const run = (boost: number) => {
      const w = new Wanted();
      w.raise(2);
      let t = 0;
      while (w.level > 0 && t < 120) {
        w.update(0.1 * hideBoost(boost > 1, false), false);
        t += 0.1;
      }
      return t;
    };
    const normal = run(1);
    const hidden = run(HIDE_BOOST);
    expect(normal).toBeCloseTo(Wanted.escapeTime(2), 0);
    expect(hidden).toBeCloseTo(Wanted.escapeTime(2) / HIDE_BOOST, 0);
  });
});
