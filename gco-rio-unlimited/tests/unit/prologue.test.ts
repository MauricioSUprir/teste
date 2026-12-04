import { describe, expect, it } from "vitest";
import { PROLOGUE } from "../../src/story/chapter1";
import { EYE } from "../../src/story/dialogue";
import { flyAt, prologueShots } from "../../src/story/prologue";

const zelia = { x: 37, y: 0.4, z: -18 };
const player = { x: -24, y: 0.2, z: 5 };

describe("abertura da história (sobrevoo)", () => {
  const shots = prologueShots(zelia, player, Math.PI / 2);

  it("cada trecho da narração tem um plano, com números válidos", () => {
    expect(PROLOGUE.length).toBeGreaterThanOrEqual(5);
    for (const p of PROLOGUE) {
      const s = shots[p.shot];
      expect(s, p.shot).toBeDefined();
      for (const pose of [s.a, s.b]) {
        for (const v of [pose.pos, pose.target]) for (const n of [v.x, v.y, v.z]) expect(Number.isFinite(n)).toBe(true);
        expect(pose.fov).toBeGreaterThan(0.3);
        expect(pose.fov).toBeLessThan(1.2);
        // a câmera não olha para o próprio ponto
        expect(Math.hypot(pose.pos.x - pose.target.x, pose.pos.y - pose.target.y, pose.pos.z - pose.target.z)).toBeGreaterThan(2);
      }
    }
  });

  it("os planos andam devagar (o sobrevoo não dá saltos dentro de um trecho)", () => {
    for (const p of PROLOGUE) {
      const s = shots[p.shot];
      const d = Math.hypot(s.a.pos.x - s.b.pos.x, s.a.pos.y - s.b.pos.y, s.a.pos.z - s.b.pos.z);
      expect(d, p.shot).toBeLessThan(200);
    }
  });

  it("começa do mar, olhando para a cidade", () => {
    expect(PROLOGUE[0]!.shot).toBe("mar");
    expect(shots.mar.a.pos.z).toBeLessThan(-100);
    expect(shots.mar.a.target.z).toBeGreaterThan(shots.mar.a.pos.z);
  });

  it("o plano do quiosque enquadra a Dona Zélia", () => {
    for (const pose of [shots.quiosque.a, shots.quiosque.b]) {
      expect(Math.hypot(pose.target.x - zelia.x, pose.target.z - zelia.z)).toBeLessThan(0.5);
      expect(Math.hypot(pose.pos.x - zelia.x, pose.pos.z - zelia.z)).toBeLessThan(16);
    }
  });

  it("termina nas costas do jogador, perto de onde a câmera do jogo fica", () => {
    expect(PROLOGUE[PROLOGUE.length - 1]!.shot).toBe("chegada");
    const end = shots.chegada.b;
    // olhando para +X (yaw π/2): a câmera fica a -X do jogador, na altura da cabeça
    expect(end.pos.x).toBeLessThan(player.x - 3);
    expect(Math.abs(end.pos.z - player.z)).toBeLessThan(0.01);
    expect(end.pos.y).toBeGreaterThan(player.y + EYE);
    expect(end.pos.y).toBeLessThan(player.y + EYE + 1.5);
    expect(end.target.x).toBeGreaterThan(player.x);
    // começa mais alto e mais longe
    expect(shots.chegada.a.pos.y).toBeGreaterThan(end.pos.y + 5);
  });

  it("flyAt vai de a para b e fica nas pontas fora de 0..1", () => {
    const s = shots.serra;
    expect(flyAt(s, 0).pos).toEqual(s.a.pos);
    expect(flyAt(s, 1).pos).toEqual(s.b.pos);
    expect(flyAt(s, -2).pos).toEqual(s.a.pos);
    expect(flyAt(s, 7).pos).toEqual(s.b.pos);
    const mid = flyAt(s, 0.5).pos;
    expect(mid.x).toBeCloseTo((s.a.pos.x + s.b.pos.x) / 2, 6);
  });
});
