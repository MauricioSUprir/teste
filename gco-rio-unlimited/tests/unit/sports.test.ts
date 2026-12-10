import { describe, expect, it } from "vitest";
import { BEACH_COURTS } from "../../src/world/orla/layout";
import { BALL_R, GOAL_HALF, NET_TOP, SPORT_DT, SPORT_MAX_SPEED, type SportEvent, createMatch } from "../../src/npc/sports";

const volei = BEACH_COURTS.find((c) => c.kind === "volei")!;
const futebol = BEACH_COURTS.find((c) => c.kind === "futebol")!;

/** Roda `seconds` de jogo em passos de quadro (~60 fps), checando a cada passo. */
function run(court: typeof volei, seed: number, seconds: number, each: (m: ReturnType<typeof createMatch>, prev: Array<{ x: number; z: number }>) => void) {
  const m = createMatch(court, seed);
  const events: SportEvent[] = [];
  m.onEvent = (e) => events.push(e);
  for (let t = 0; t < seconds; t += 1 / 60) {
    const prev = m.players.map((p) => ({ x: p.x, z: p.z }));
    m.step(1 / 60);
    each(m, prev);
  }
  return { m, events };
}

describe("vôlei de dupla na areia", () => {
  it("tem saque, troca de bola e pontos; cada um fica do seu lado da rede", () => {
    let crossings = 0;
    let lastSide = 0;
    const { m, events } = run(volei, 7, 240, (m, prev) => {
      const b = m.ball;
      expect(b.y).toBeGreaterThanOrEqual(BALL_R - 1e-9);
      expect(Math.abs(b.x - volei.x)).toBeLessThan(volei.hw + 3);
      expect(Math.abs(b.z - volei.z)).toBeLessThan(volei.hd + 3);
      // a bola só passa para o outro lado por cima da rede
      const s = Math.sign(b.x - volei.x);
      if (lastSide && s && s !== lastSide) {
        crossings++;
        expect(b.y).toBeGreaterThan(NET_TOP);
      }
      if (s) lastSide = s;
      m.players.forEach((p, i) => {
        expect(Math.sign(p.x - volei.x)).toBe(p.team === 0 ? -1 : 1);
        expect(Math.abs(p.x - volei.x)).toBeGreaterThan(0.5);
        const v = Math.hypot(p.x - prev[i]!.x, p.z - prev[i]!.z) * 60;
        // em um quadro de 1/60 s podem rodar 0 ou 1 passos de 1/30 s
        expect(v).toBeLessThan(SPORT_MAX_SPEED * 2 + 1e-6);
      });
    });
    const points = events.filter((e) => e.kind === "ponto").length;
    const touches = events.filter((e) => e.kind === "toque").length;
    expect(points).toBeGreaterThanOrEqual(8);
    expect(touches).toBeGreaterThan(points * 3);
    expect(crossings).toBeGreaterThan(points);
    expect(m.score[0] + m.score[1]).toBe(points);
    expect(m.score[0]).toBeGreaterThan(0);
    expect(m.score[1]).toBeGreaterThan(0);
  });

  it("quem toca na bola está embaixo dela (chegou a tempo)", () => {
    const m = createMatch(volei, 11);
    const gaps: number[] = [];
    m.onEvent = (e) => {
      if (e.kind !== "toque") return;
      const p = m.players[e.player]!;
      gaps.push(Math.hypot(p.x - e.x, p.z - e.z));
    };
    for (let i = 0; i < 180 * 30; i++) m.step(SPORT_DT);
    expect(gaps.length).toBeGreaterThan(30);
    for (const g of gaps) expect(g).toBeLessThan(0.6);
    // cada toque troca o golpe do jogador (a animação toca uma vez por toque)
    expect(m.players.reduce((s, p) => s + p.actionId, 0)).toBe(gaps.length);
  });

  it("mesma semente, mesmo jogo", () => {
    const a = createMatch(volei, 3);
    const b = createMatch(volei, 3);
    for (let i = 0; i < 900; i++) {
      a.step(1 / 45);
      b.step(1 / 45);
    }
    expect(a.ball).toEqual(b.ball);
    expect(a.players.map((p) => [p.x, p.z])).toEqual(b.players.map((p) => [p.x, p.z]));
  });
});

describe("pelada de 3 contra 3 na areia", () => {
  it("tem passe, chute, gol e defesa; ninguém sai do campo", () => {
    const { m, events } = run(futebol, 5, 300, (m) => {
      const b = m.ball;
      expect(b.y).toBeGreaterThanOrEqual(BALL_R - 1e-9);
      expect(Math.abs(b.x - futebol.x)).toBeLessThan(futebol.hw + 3);
      expect(Math.abs(b.z - futebol.z)).toBeLessThan(futebol.hd + 1);
      for (const p of m.players) {
        expect(Math.abs(p.x - futebol.x)).toBeLessThan(futebol.hw + 0.5);
        expect(Math.abs(p.z - futebol.z)).toBeLessThan(futebol.hd);
        // goleiro fica na frente do próprio gol
        if (p.keeper) {
          const gx = futebol.x + (p.team === 0 ? -1 : 1) * futebol.hw;
          expect(Math.abs(p.x - gx)).toBeLessThan(2.5);
          expect(Math.abs(p.z - futebol.z)).toBeLessThan(GOAL_HALF + 2);
        }
      }
    });
    const count = (k: SportEvent["kind"]) => events.filter((e) => e.kind === k).length;
    expect(count("passe")).toBeGreaterThan(40);
    expect(count("chute")).toBeGreaterThan(5);
    expect(count("gol")).toBeGreaterThanOrEqual(2);
    expect(count("defesa") + count("fora")).toBeGreaterThanOrEqual(1);
    expect(count("roubada")).toBeGreaterThanOrEqual(1);
    expect(m.score[0] + m.score[1]).toBe(count("gol"));
    // gol: a bola passou da linha entre as traves e abaixo do travessão
    for (const e of events.filter((e) => e.kind === "gol")) {
      expect(Math.abs(Math.abs(e.x - futebol.x) - futebol.hw)).toBeLessThan(1.2);
      expect(Math.abs(e.z - futebol.z)).toBeLessThan(GOAL_HALF);
    }
  });

  it("quem recebe o passe chega na bola", () => {
    const m = createMatch(futebol, 9);
    let last = -1;
    let checked = 0;
    m.onEvent = (e) => {
      if (e.kind === "passe") last = e.player;
    };
    // a cada passe concluído (quem conduz muda), o novo dono está perto da bola
    let carrierBefore = -1;
    for (let i = 0; i < 200 * 30; i++) {
      m.step(SPORT_DT);
      const near = m.players.map((p, j) => [Math.hypot(p.x - m.ball.x, p.z - m.ball.z), j] as const).sort((a, b) => a[0] - b[0])[0]!;
      if (m.ball.y < 0.2 && near[0] < 0.55 && near[1] !== carrierBefore && last >= 0) {
        carrierBefore = near[1];
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(20);
  });
});
