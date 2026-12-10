import { describe, expect, it } from "vitest";
import {
  BANK_DAILY_CAP,
  MAX_RESERVE,
  OUTFITS,
  ROBBERY_TIME,
  accrue,
  buy,
  dayTurned,
  deposit,
  insideSpot,
  newPaint,
  outfitLook,
  robberyLoot,
  robberyStep,
  withdraw,
  type Wallet,
} from "../../src/city/commerceRules";
import { KINDS } from "../../src/world/places/places";
import { randomLook } from "../../src/characters/looks";
import { createRng } from "../../src/core/math";
import { CAR_COLORS } from "../../src/vehicles/specs";

const wallet = (w: Partial<Wallet> = {}): Wallet => ({ money: 100, health: 50, armor: 0, reserve: 0, outfit: 0, ...w });

describe("compras", () => {
  it("paga e recupera vida (sem passar de 100)", () => {
    const w = wallet({ health: 90 });
    const r = buy(w, { id: "x", name: "Lanche", price: 22, health: 45 });
    expect(r.ok).toBe(true);
    expect(w.money).toBe(78);
    expect(w.health).toBe(100);
  });

  it("recusa sem dinheiro e não cobra", () => {
    const w = wallet({ money: 10 });
    const r = buy(w, { id: "x", name: "Lanche", price: 22, health: 45 });
    expect(r.ok).toBe(false);
    expect(r.message).toMatch(/faltam R\$ 12/);
    expect(w.money).toBe(10);
  });

  it("não vende o que não ajudaria (vida cheia, colete inteiro, munição no limite, mesma roupa)", () => {
    expect(buy(wallet({ health: 100 }), { id: "a", name: "a", price: 1, health: 10 }).ok).toBe(false);
    expect(buy(wallet({ armor: 100 }), { id: "b", name: "b", price: 1, armor: 100 }).ok).toBe(false);
    expect(buy(wallet({ reserve: MAX_RESERVE }), { id: "c", name: "c", price: 1, ammo: 24 }).ok).toBe(false);
    expect(buy(wallet({ outfit: 2 }), { id: "d", name: "d", price: 1, outfit: 2 }).ok).toBe(false);
  });

  it("munição, colete e roupa", () => {
    const w = wallet({ money: 1000, reserve: 230 });
    expect(buy(w, { id: "m", name: "Munição", price: 45, ammo: 24 }).ok).toBe(true);
    expect(w.reserve).toBe(MAX_RESERVE);
    expect(buy(w, { id: "c", name: "Colete", price: 180, armor: 100 }).ok).toBe(true);
    expect(w.armor).toBe(100);
    expect(buy(w, { id: "r", name: "Roupa", price: 90, outfit: 3 }).ok).toBe(true);
    expect(w.outfit).toBe(3);
    expect(w.money).toBe(1000 - 45 - 180 - 90);
  });

  it("todo item à venda tem preço e faz alguma coisa; toda roupa existe", () => {
    for (const [kind, info] of Object.entries(KINDS)) {
      for (const item of info.items) {
        expect(item.price, `${kind}/${item.id}`).toBeGreaterThan(0);
        if (kind === "oficina") continue; // a pintura é tratada à parte
        expect(!!(item.health || item.armor || item.ammo || item.outfit !== undefined), `${kind}/${item.id}`).toBe(true);
        if (item.outfit !== undefined) expect(OUTFITS[item.outfit], `${kind}/${item.id}`).toBeDefined();
      }
    }
  });
});

describe("banco", () => {
  it("deposita e saca só o que existe", () => {
    const w = { money: 250 };
    const acc = { balance: 0 };
    expect(deposit(w, acc, 1000).ok).toBe(true);
    expect([w.money, acc.balance]).toEqual([0, 250]);
    expect(deposit(w, acc, 100).ok).toBe(false);
    expect(withdraw(w, acc, 100).ok).toBe(true);
    expect([w.money, acc.balance]).toEqual([100, 150]);
    expect(withdraw(w, acc, 1e9).ok).toBe(true);
    expect([w.money, acc.balance]).toEqual([250, 0]);
    expect(withdraw(w, acc, 1).ok).toBe(false);
  });

  it("rende 1% por dia, com teto diário", () => {
    const acc = { balance: 1000 };
    expect(accrue(acc, 1)).toBe(10);
    expect(acc.balance).toBe(1010);
    const rich = { balance: 1_000_000 };
    expect(accrue(rich, 2)).toBe(2 * BANK_DAILY_CAP);
  });

  it("um dia vira quando o relógio passa da meia-noite", () => {
    expect(dayTurned(23.9, 0.1)).toBe(1);
    expect(dayTurned(10, 10.1)).toBe(0);
    expect(dayTurned(0.1, 23.9)).toBe(0);
  });
});

describe("assalto", () => {
  it("rende mais no banco do que numa padaria", () => {
    const r = () => 0.5;
    expect(robberyLoot("banco", r)).toBeGreaterThan(robberyLoot("padaria", r));
    for (let i = 0; i < 20; i++) {
      const v = robberyLoot("padaria", createRng(i).next);
      expect(v).toBeGreaterThanOrEqual(120);
      expect(v).toBeLessThanOrEqual(380);
    }
  });

  it("precisa de alguns segundos de mira; parar de mirar faz o progresso cair", () => {
    let p = 0;
    for (let t = 0; t < ROBBERY_TIME - 0.2; t += 0.1) p = robberyStep(p, true, 0.1);
    expect(p).toBeLessThan(ROBBERY_TIME);
    p = robberyStep(p, true, 0.5);
    expect(p).toBe(ROBBERY_TIME);
    expect(robberyStep(2, false, 1)).toBeCloseTo(1.5);
  });
});

describe("roupas, oficina e garagem", () => {
  it("a roupa 0 é a de sempre; as outras mudam só a roupa", () => {
    const base = randomLook(createRng(1), "jogador");
    expect(outfitLook(base, 0)).toEqual(base);
    const o = outfitLook(base, 2);
    expect(o.body).toBe(base.body);
    expect(o.skin).toBe(base.skin);
    expect(o.top).toBe("regata");
    expect(o.topColor).not.toEqual(base.topColor);
  });

  it("a pintura sempre troca a cor", () => {
    for (const c of CAR_COLORS) {
      for (let s = 0; s < 5; s++) expect(newPaint(c, CAR_COLORS, createRng(s).next)).not.toEqual([...c]);
    }
  });

  it("carro dentro da vaga da garagem", () => {
    const spot = { u: 3, v: 3, w: 2.4, d: 5 };
    expect(insideSpot(3.2, 4, spot)).toBe(true);
    expect(insideSpot(3, 6.4, spot)).toBe(false);
    expect(insideSpot(5, 3, spot)).toBe(false);
  });
});
