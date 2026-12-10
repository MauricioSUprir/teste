import { describe, expect, it } from "vitest";
import { createRng } from "../../src/core/math";
import {
  HOLDUP,
  STREET,
  announce,
  canHoldup,
  canMug,
  MUGGER_STYLES,
  demandAmount,
  type Holdup,
  type HoldupInput,
  holdupDrops,
  holdupHurtIsCrime,
  holdupOver,
  holdupStep,
  holdupText,
  newHoldup,
  selfDefense,
  canStart,
  copComes,
  dropsLoot,
  fightStep,
  firstDelay,
  hitIsCrime,
  isNight,
  lootAmount,
  newFight,
  newRobbery,
  nextGap,
  pickKind,
  pickPair,
  pickVictim,
  type Robbery,
  type RobberyInput,
  robberyOver,
  robberyStep,
  robberyText,
} from "../../src/city/streetRules";

const calm = { wanted: 0, speed: 1.4, inside: false, busy: false, active: false };
const base: RobberyInput = { dt: 0.1, thiefToVictim: 10, thiefToPlayer: 30, copToThief: null, thiefHit: false, thiefAlive: true, victimAlive: true };

/** Leva o assalto até a fuga (chegou, puxou a bolsa). */
function fleeing(loot = 100): Robbery {
  const r = newRobbery(loot);
  robberyStep(r, { ...base, thiefToVictim: 0.8 });
  for (let i = 0; i < 10 && r.phase === "roubando"; i++) robberyStep(r, { ...base, thiefToVictim: 0.8 });
  return r;
}

describe("crimes na rua: quando e onde acontecem", () => {
  it("só começa com o jogador calmo, a pé ou devagar, na rua e sem outro em andamento", () => {
    expect(canStart(calm)).toBe(true);
    expect(canStart({ ...calm, wanted: 1 })).toBe(false);
    expect(canStart({ ...calm, inside: true })).toBe(false);
    expect(canStart({ ...calm, busy: true })).toBe(false);
    expect(canStart({ ...calm, active: true })).toBe(false);
    expect(canStart({ ...calm, speed: STREET.maxPlayerSpeed + 1 })).toBe(false);
    expect(canStart({ ...calm, speed: 6 })).toBe(true);
  });

  it("à noite acontece mais vezes e com mais assalto; os intervalos ficam nos limites", () => {
    expect(isNight(22)).toBe(true);
    expect(isNight(3)).toBe(true);
    expect(isNight(12)).toBe(false);
    const rng = createRng(7);
    let day = 0;
    let night = 0;
    let robDay = 0;
    let robNight = 0;
    const n = 2000;
    for (let i = 0; i < n; i++) {
      const gd = nextGap(rng.next, 12);
      const gn = nextGap(rng.next, 23);
      expect(gd).toBeGreaterThanOrEqual(STREET.gapDay[0]);
      expect(gd).toBeLessThanOrEqual(STREET.gapDay[1]);
      expect(gn).toBeGreaterThanOrEqual(STREET.gapNight[0]);
      expect(gn).toBeLessThanOrEqual(STREET.gapNight[1]);
      day += gd;
      night += gn;
      if (pickKind(rng.next, 12) === "assalto") robDay++;
      if (pickKind(rng.next, 23) === "assalto") robNight++;
      const f = firstDelay(rng.next);
      expect(f).toBeGreaterThanOrEqual(STREET.firstDelay[0]);
      expect(f).toBeLessThanOrEqual(STREET.firstDelay[1]);
      const l = lootAmount(rng.next);
      expect(Number.isInteger(l)).toBe(true);
      expect(l).toBeGreaterThanOrEqual(STREET.loot[0]);
      expect(l).toBeLessThanOrEqual(STREET.loot[1]);
    }
    expect(night).toBeLessThan(day);
    expect(robNight).toBeGreaterThan(robDay);
    // os dois tipos acontecem
    expect(robDay).toBeGreaterThan(n * 0.5);
    expect(robDay).toBeLessThan(n * 0.7);
  });

  it("de dia o policial aparece mais que à noite", () => {
    const rng = createRng(11);
    let day = 0;
    let night = 0;
    for (let i = 0; i < 2000; i++) {
      if (copComes(rng.next, 14)) day++;
      if (copComes(rng.next, 1)) night++;
    }
    expect(day).toBeGreaterThan(night);
    expect(day / 2000).toBeCloseTo(STREET.copChanceDay, 1);
    expect(night / 2000).toBeCloseTo(STREET.copChanceNight, 1);
  });

  it("a vítima fica à vista do jogador (nem em cima, nem longe) e o outro perto dela", () => {
    const rng = createRng(5);
    const player = { x: 0, z: 0 };
    for (let k = 0; k < 300; k++) {
      const cands = Array.from({ length: 14 }, (_, i) => ({ id: `p${i}`, x: rng.range(-80, 80), z: rng.range(-80, 80) }));
      const pair = pickPair(cands, player, rng.next);
      if (!pair) continue;
      const dv = Math.hypot(pair.a.x, pair.a.z);
      expect(dv).toBeGreaterThanOrEqual(STREET.near);
      expect(dv).toBeLessThanOrEqual(STREET.far);
      const dp = Math.hypot(pair.b.x - pair.a.x, pair.b.z - pair.a.z);
      expect(dp).toBeGreaterThanOrEqual(STREET.pairMin);
      expect(dp).toBeLessThanOrEqual(STREET.pairMax);
      expect(pair.a.id).not.toBe(pair.b.id);
      expect(Math.hypot(pair.b.x, pair.b.z)).toBeGreaterThanOrEqual(STREET.near * 0.6);
    }
    // ninguém perto o bastante um do outro: nada acontece
    expect(pickPair([{ id: "a", x: 30, z: 0 }, { id: "b", x: -30, z: 0 }], player, rng.next)).toBeNull();
    // só gente em cima do jogador: nada
    expect(pickPair([{ id: "a", x: 3, z: 0 }, { id: "b", x: 9, z: 0 }], player, rng.next)).toBeNull();
    expect(pickPair([], player, rng.next)).toBeNull();
  });

  it("sem ninguém perto da vítima, escolhe só ela (o outro chega de outra calçada)", () => {
    const rng = createRng(3);
    const player = { x: 0, z: 0 };
    // dois pedestres longe um do outro: não há dupla, mas há vítima
    const cands = [{ id: "a", x: 30, z: 0 }, { id: "b", x: -30, z: 0 }, { id: "c", x: 5, z: 0 }, { id: "d", x: 90, z: 0 }];
    expect(pickPair(cands, player, rng.next)).toBeNull();
    const seen = new Set<string>();
    for (let i = 0; i < 200; i++) seen.add(pickVictim(cands, player, rng.next)!.id);
    // só quem está a uma distância boa do jogador (nem em cima, nem longe)
    expect([...seen].sort()).toEqual(["a", "b"]);
    expect(pickVictim([{ id: "c", x: 5, z: 0 }, { id: "d", x: 90, z: 0 }], player, rng.next)).toBeNull();
    expect(pickVictim([], player, rng.next)).toBeNull();
  });
});

describe("assalto", () => {
  it("o ladrão chega, puxa a bolsa e foge", () => {
    const r = newRobbery(120);
    expect(robberyStep(r, base)).toBeNull();
    expect(r.phase).toBe("chegando");
    expect(robberyStep(r, { ...base, thiefToVictim: 0.9 })).toBeNull();
    expect(r.phase).toBe("roubando");
    expect(r.robbed).toBe(false);
    let ev = null;
    for (let i = 0; i < 20 && !ev; i++) ev = robberyStep(r, { ...base, thiefToVictim: 0.9 });
    expect(ev).toBe("roubou");
    expect(r.phase).toBe("fugindo");
    expect(r.robbed).toBe(true);
    expect(robberyOver(r)).toBe(false);
  });

  it("o jogador acerta o ladrão na fuga: ele larga a bolsa no chão, e bater nele não é crime", () => {
    const r = fleeing(90);
    expect(hitIsCrime("ladrao", r)).toBe(false);
    const ev = robberyStep(r, { ...base, thiefHit: true });
    expect(ev).toBe("largou");
    expect(dropsLoot(r, ev!)).toBe(true);
    expect(robberyOver(r)).toBe(true);
    expect(robberyText(ev!, r.loot)).toContain("R$ 90");
    // depois de largar, continuar batendo também não é crime
    expect(hitIsCrime("ladrao", r)).toBe(false);
    // acabou: nada muda mais
    expect(robberyStep(r, { ...base, thiefAlive: false })).toBeNull();
  });

  it("bater em quem ainda não roubou, na vítima ou em quem briga é crime", () => {
    const r = newRobbery(50);
    expect(hitIsCrime("ladrao", r)).toBe(true);
    expect(hitIsCrime("vitima", fleeing())).toBe(true);
    expect(hitIsCrime("brigao", null)).toBe(true);
    expect(hitIsCrime("ladrao", null)).toBe(true);
  });

  it("o policial encosta no ladrão: preso; sem policial, longe do jogador ou depois de muito tempo, escapa", () => {
    const a = fleeing();
    expect(robberyStep(a, { ...base, copToThief: 5 })).toBeNull();
    expect(robberyStep(a, { ...base, copToThief: 1 })).toBe("pego");
    expect(a.phase).toBe("preso");
    expect(robberyText("pego", a.loot)).toBe("A polícia pegou o ladrão");

    const b = fleeing();
    expect(robberyStep(b, { ...base, thiefToPlayer: STREET.escapeDist + 1 })).toBe("escapou");

    // com o policial no encalço, longe do jogador ainda não escapou; deixando o policial para trás, escapa
    const d = fleeing();
    expect(robberyStep(d, { ...base, thiefToPlayer: STREET.escapeDist + 20, copToThief: 8 })).toBeNull();
    expect(robberyStep(d, { ...base, thiefToPlayer: STREET.escapeDist + 20, copToThief: STREET.copLose + 1 })).toBe("escapou");
    const e = fleeing();
    expect(robberyStep(e, { ...base, thiefToPlayer: STREET.escapeDistChased + 1, copToThief: 8 })).toBe("escapou");

    const c = fleeing();
    let ev = null;
    for (let t = 0; t < STREET.fleeMax + 5 && !ev; t += 0.5) ev = robberyStep(c, { ...base, dt: 0.5 });
    expect(ev).toBe("escapou");
    expect(dropsLoot(c, "escapou")).toBe(false);
  });

  it("ladrão morto deixa no chão o que roubou; antes de roubar, não há o que deixar", () => {
    const a = fleeing(150);
    const ev = robberyStep(a, { ...base, thiefAlive: false });
    expect(ev).toBe("morto");
    expect(dropsLoot(a, ev!)).toBe(true);

    const b = newRobbery(150);
    const ev2 = robberyStep(b, { ...base, thiefAlive: false });
    expect(ev2).toBe("morto");
    expect(dropsLoot(b, ev2!)).toBe(false);
  });

  it("antes de roubar: apanhou, a vítima morreu ou não chegou a tempo, desiste", () => {
    const a = newRobbery(60);
    expect(robberyStep(a, { ...base, thiefHit: true })).toBe("desistiu");
    const b = newRobbery(60);
    expect(robberyStep(b, { ...base, victimAlive: false })).toBe("desistiu");
    const c = newRobbery(60);
    let ev = null;
    for (let t = 0; t < STREET.approachMax + 2 && !ev; t += 0.5) ev = robberyStep(c, { ...base, dt: 0.5 });
    expect(ev).toBe("desistiu");
    expect(c.robbed).toBe(false);
    expect(robberyText("desistiu", 60)).toBeNull();
  });
});

describe("briga na calçada", () => {
  const fi = { dt: 0.1, aHealth: 100, bHealth: 100, aAlive: true, bAlive: true, aOut: false, bOut: false, playerDist: 30 };

  it("encaram, começam a brigar e acaba quando um desiste", () => {
    const f = newFight();
    let ev = null;
    for (let i = 0; i < 40 && !ev; i++) ev = fightStep(f, fi);
    expect(ev).toBe("comecou");
    expect(f.phase).toBe("brigando");
    expect(fightStep(f, { ...fi, aHealth: 50 })).toBeNull();
    expect(fightStep(f, { ...fi, aHealth: 25 })).toBe("acabou");
    expect(f.winner).toBe("b");
    expect(fightStep(f, fi)).toBeNull();
  });

  it("quem cai perde; os dois caídos, ninguém ganha", () => {
    const f = newFight();
    expect(fightStep(f, { ...fi, bAlive: false })).toBe("acabou");
    expect(f.winner).toBe("a");
    const g = newFight();
    expect(fightStep(g, { ...fi, aHealth: 10, bHealth: 10 })).toBe("acabou");
    expect(g.winner).toBeNull();
  });

  it("acaba sem vencedor se alguém sai da briga, o jogador vai embora ou o tempo passa", () => {
    const a = newFight();
    expect(fightStep(a, { ...fi, bOut: true })).toBe("acabou");
    expect(a.winner).toBeNull();
    const b = newFight();
    expect(fightStep(b, { ...fi, playerDist: STREET.fightLeave + 1 })).toBe("acabou");
    const c = newFight();
    let ev = null;
    for (let t = 0; t < STREET.stareTime + STREET.fightMax + 5 && ev !== "acabou"; t += 0.5) ev = fightStep(c, { ...fi, dt: 0.5 });
    expect(ev).toBe("acabou");
    expect(c.winner).toBeNull();
  });

  it("avisos em português", () => {
    expect(announce("assalto")).toContain("Pega ladrão");
    expect(announce("briga")).toContain("Briga");
  });
});

describe("abordagem: o jogador é a vítima (v0.36.0)", () => {
  const hb: HoldupInput = { dt: 0.1, dist: 20, paid: false, hit: false, health: 100, alive: true, playerDown: false };
  /** Leva a abordagem até a arma apontada. */
  const threatening = (demand = 150): Holdup => {
    const h = newHoldup(demand);
    expect(holdupStep(h, { ...hb, dist: 2 })).toBe("abordou");
    return h;
  };
  /** Anda `seconds` com a mesma entrada; devolve os acontecimentos. */
  const run = (h: Holdup, seconds: number, i: Partial<HoldupInput> = {}): string[] => {
    const evs: string[] = [];
    for (let t = 0; t < seconds; t += hb.dt) {
      const ev = holdupStep(h, { ...hb, ...i });
      if (ev) evs.push(ev);
    }
    return evs;
  };

  it("só aborda quem está a pé, devagar, com dinheiro e sem abordagem recente", () => {
    const ok = { money: 500, onFoot: true, speed: 1.4, sinceLast: 1000 };
    expect(canHoldup(ok)).toBe(true);
    expect(canHoldup({ ...ok, onFoot: false })).toBe(false);
    expect(canHoldup({ ...ok, money: HOLDUP.minMoney - 1 })).toBe(false);
    expect(canHoldup({ ...ok, speed: 5 })).toBe(false);
    expect(canHoldup({ ...ok, sinceLast: HOLDUP.cooldown - 1 })).toBe(false);
  });

  it("pede entre R$ 80 e R$ 300, nunca mais do que o jogador tem", () => {
    const rng = createRng(5);
    for (let i = 0; i < 200; i++) {
      const d = demandAmount(rng.next, 10_000);
      expect(d).toBeGreaterThanOrEqual(80);
      expect(d).toBeLessThanOrEqual(300);
      expect(Number.isInteger(d)).toBe(true);
    }
    for (let i = 0; i < 50; i++) expect(demandAmount(rng.next, 95.5)).toBeLessThanOrEqual(95);
  });

  it("sem abordagem possível, o sorteio do tipo é o mesmo de antes; com ela, mais à noite", () => {
    const a = createRng(11);
    const b = createRng(11);
    for (let i = 0; i < 300; i++) expect(pickKind(b.next, i % 24, false)).toBe(pickKind(a.next, i % 24));
    const rng = createRng(3);
    let day = 0;
    let night = 0;
    const n = 4000;
    for (let i = 0; i < n; i++) {
      if (pickKind(rng.next, 12, true) === "abordagem") day++;
      if (pickKind(rng.next, 23, true) === "abordagem") night++;
    }
    expect(day / n).toBeGreaterThan(HOLDUP.chanceDay - 0.03);
    expect(day / n).toBeLessThan(HOLDUP.chanceDay + 0.03);
    expect(night / n).toBeGreaterThan(HOLDUP.chanceNight - 0.03);
    expect(night / n).toBeLessThan(HOLDUP.chanceNight + 0.03);
  });

  it("chega andando e, perto, aponta a arma; o aviso traz quanto ele pede", () => {
    const h = newHoldup(180);
    expect(holdupStep(h, { ...hb, dist: 10 })).toBeNull();
    expect(h.phase).toBe("chegando");
    expect(holdupStep(h, { ...hb, dist: HOLDUP.threatDist - 0.1 })).toBe("abordou");
    expect(h.phase).toBe("ameacando");
    expect(holdupText("abordou", h)).toContain("R$ 180");
    expect(announce("abordagem")).toMatch(/Assalto/);
  });

  it("entregou: ele leva e foge; apanhou na fuga, larga o dinheiro no chão", () => {
    const h = threatening(120);
    expect(holdupStep(h, { ...hb, dist: 2, paid: true })).toBe("levou");
    expect(h.robbed).toBe(true);
    expect(holdupText("levou", h)).toContain("R$ 120");
    expect(holdupStep(h, { ...hb, dist: 8, hit: true })).toBe("largou");
    expect(holdupDrops(h, "largou")).toBe(true);
    expect(holdupOver(h)).toBe(true);
    expect(holdupStep(h, { ...hb, hit: true })).toBeNull();
  });

  it("com o dinheiro, escapa longe do jogador ou depois de correr um tempo", () => {
    const far = threatening();
    holdupStep(far, { ...hb, dist: 2, paid: true });
    expect(holdupStep(far, { ...hb, dist: HOLDUP.escapeDist + 1 })).toBe("escapou");
    const slow = threatening();
    holdupStep(slow, { ...hb, dist: 2, paid: true });
    expect(run(slow, HOLDUP.fleeMax + 1, { dist: 30 })).toEqual(["escapou"]);
    expect(holdupDrops(slow, "escapou")).toBe(false);
  });

  it("sem resposta no tempo, ele atira; atirando um tempo, desiste e foge", () => {
    const h = threatening();
    expect(run(h, HOLDUP.holdTime - 0.5, { dist: 2 })).toEqual([]);
    expect(run(h, 1, { dist: 2 })).toEqual(["atirou"]);
    expect(h.phase).toBe("atirando");
    expect(run(h, HOLDUP.aggroMax + 0.5, { dist: 6 })).toEqual(["desistiu"]);
  });

  it("quem se afasta durante a ameaça leva tiro; longe o bastante, ele desiste", () => {
    const h = threatening();
    expect(holdupStep(h, { ...hb, dist: HOLDUP.runDist + 0.5 })).toBe("atirou");
    expect(holdupStep(h, { ...hb, dist: 20 })).toBeNull();
    expect(holdupStep(h, { ...hb, dist: HOLDUP.giveUpDist + 1 })).toBe("desistiu");
  });

  it("reagiu: inteiro, ele atira de volta; ferido, foge", () => {
    const strong = threatening();
    expect(holdupStep(strong, { ...hb, dist: 2, hit: true, health: 80 })).toBe("reagiu");
    expect(strong.phase).toBe("atirando");
    // atirando, mais um tiro que deixa ferido: foge
    expect(holdupStep(strong, { ...hb, dist: 4, hit: true, health: 30 })).toBe("desistiu");
    const weak = threatening();
    expect(holdupStep(weak, { ...hb, dist: 2, hit: true, health: 40 })).toBe("desistiu");
  });

  it("morto em qualquer fase; o dinheiro só cai se ele já tinha levado", () => {
    const before = threatening();
    expect(holdupStep(before, { ...hb, alive: false })).toBe("morto");
    expect(holdupDrops(before, "morto")).toBe(false);
    expect(holdupText("morto", before)).not.toContain("R$");
    const after = threatening(90);
    holdupStep(after, { ...hb, dist: 2, paid: true });
    expect(holdupStep(after, { ...hb, alive: false })).toBe("morto");
    expect(holdupDrops(after, "morto")).toBe(true);
    expect(holdupText("morto", after)).toContain("R$ 90");
  });

  it("jogador caído ou longe enquanto ele chega: desiste", () => {
    const down = threatening();
    expect(holdupStep(down, { ...hb, dist: 2, playerDown: true })).toBe("desistiu");
    const away = newHoldup(100);
    expect(holdupStep(away, { ...hb, dist: HOLDUP.lostDist + 1 })).toBe("desistiu");
    const late = newHoldup(100);
    expect(run(late, HOLDUP.approachMax + 0.5, { dist: 10 })).toEqual(["desistiu"]);
  });

  it("legítima defesa: com a arma apontada, ferir ou matar não é crime", () => {
    const h = newHoldup(100);
    // ainda chegando, era um pedestre qualquer
    expect(selfDefense(h)).toBe(false);
    expect(holdupHurtIsCrime(h, false)).toBe(true);
    holdupStep(h, { ...hb, dist: 2 });
    expect(selfDefense(h)).toBe(true);
    expect(holdupHurtIsCrime(h, false)).toBe(false);
    expect(holdupHurtIsCrime(h, true)).toBe(false);
    holdupStep(h, { ...hb, dist: 2, hit: true });
    expect(h.phase).toBe("atirando");
    expect(selfDefense(h)).toBe(true);
    expect(holdupHurtIsCrime(h, true)).toBe(false);
    // fugindo com o dinheiro: como o ladrão, ferir não é crime, matar é
    const fled = threatening();
    holdupStep(fled, { ...hb, dist: 2, paid: true });
    expect(selfDefense(fled)).toBe(false);
    expect(holdupHurtIsCrime(fled, false)).toBe(false);
    expect(holdupHurtIsCrime(fled, true)).toBe(true);
    expect(holdupHurtIsCrime(null, false)).toBe(true);
  });

  it("o assaltante é alguém de roupa de rua: idosos, vestido, social, executivo, praia e uniformes ficam de fora", () => {
    for (const st of ["rua", "casual", "esporte", "estudante"]) expect(canMug(st)).toBe(true);
    for (const st of ["idoso", "idosa", "vestido", "social", "executivo", "praia", "saida-praia", "operario", "entregador", "atendente", "policia"])
      expect(canMug(st)).toBe(false);
    expect(canMug(undefined)).toBe(false);
    expect(MUGGER_STYLES.length).toBe(4);
  });

  it("legítima defesa: arma já sacada chegando perto, e uma folga curta depois que a ameaça acaba", () => {
    // a poucos metros, ainda andando, a arma já está na mão
    const near = newHoldup(100);
    holdupStep(near, { ...hb, dist: 10 });
    expect(selfDefense(near)).toBe(false);
    holdupStep(near, { ...hb, dist: HOLDUP.drawDist - 1 });
    expect(near.phase).toBe("chegando");
    expect(selfDefense(near)).toBe(true);
    expect(holdupHurtIsCrime(near, true)).toBe(false);
    // ferido, ele vira as costas: o tiro que já saiu ainda é defesa; depois, não
    const h = threatening();
    holdupStep(h, { ...hb, dist: 2, hit: true });
    expect(holdupStep(h, { ...hb, dist: 2, hit: true, health: HOLDUP.fleeHealth - 1 })).toBe("desistiu");
    expect(selfDefense(h)).toBe(true);
    expect(holdupHurtIsCrime(h, true)).toBe(false);
    run(h, HOLDUP.grace - 0.3);
    expect(selfDefense(h)).toBe(true);
    run(h, 0.5);
    expect(selfDefense(h)).toBe(false);
    expect(holdupHurtIsCrime(h, false)).toBe(true);
    // caiu: o mesmo (atirar no corpo depois da folga é tiro na rua)
    const dead = threatening();
    holdupStep(dead, { ...hb, dist: 2, alive: false });
    expect(selfDefense(dead)).toBe(true);
    run(dead, HOLDUP.grace + 0.2);
    expect(selfDefense(dead)).toBe(false);
    // quem nunca apontou a arma (apanhou de longe e fugiu) não tem folga
    const far = newHoldup(100);
    expect(holdupStep(far, { ...hb, dist: 12, hit: true, health: 40 })).toBe("desistiu");
    expect(selfDefense(far)).toBe(false);
    expect(holdupHurtIsCrime(far, true)).toBe(true);
  });
});
