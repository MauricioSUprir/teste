import { describe, expect, it } from "vitest";
import { AEROPORTO } from "../../src/world/regiao/aeroporto";
import { SECURITY_Z, TERMINAL_CROWD, TERMINAL_FLOOR, TERMINAL_LAYOUT, terminalCrowdOrder, terminalReach, terminalSigns, terminalSolids, terminalSpots } from "../../src/world/regiao/terminal";

const L = TERMINAL_LAYOUT;
const T = AEROPORTO.terminal;
const reach = terminalReach(L.entrances[0].x, T.z1 - 1);
const inside = (x: number, z: number, r = 0) => terminalSolids().some((b) => x > b.x0 - r && x < b.x1 + r && z > b.z0 - r && z < b.z1 + r);

describe("terminal de passageiros", () => {
  it("piso na altura da calçada da avenida (meio-fio de 15 cm)", () => {
    expect(TERMINAL_FLOOR).toBeCloseTo(3.3, 5);
  });

  it("de qualquer entrada se chega ao check-in, à segurança, a todos os portões, ao café e às esteiras", () => {
    for (const e of L.entrances) expect(reach(e.x, T.z1 - 1)).toBe(true);
    for (const i of L.islands) expect(reach(i.x - L.islandW / 2 - 0.8, 446)).toBe(true);
    for (const g of AEROPORTO.gates) expect(reach(g, 404)).toBe(true);
    expect(reach((L.cafe.x0 + L.cafe.x1) / 2, L.cafe.z0 - 1)).toBe(true);
    for (const c of L.carousels) expect(reach(c.x + 4, c.z)).toBe(true);
  });

  it("para ir ao lado ar é preciso passar pelos raios-x ou pela saída do desembarque", () => {
    // tirando os vãos, a divisória fecha o saguão de parede a parede
    const solids = terminalSolids().filter((b) => b.kind === "divisoria" || b.kind === "portico" || b.kind === "raiox");
    for (let x = T.x0 + 0.5; x < T.x1 - 0.5; x += 0.25) {
      const blocked = solids.some((b) => x > b.x0 - 0.35 && x < b.x1 + 0.35 && SECURITY_Z > b.z0 - 0.35 && SECURITY_Z < b.z1 + 0.35);
      const lane = L.lanes.some((lx) => x > lx - 0.45 && x < lx + 1.05);
      const exit = x > L.arrivalsExit.x0 && x < L.arrivalsExit.x1;
      if (!lane && !exit) expect(blocked).toBe(true);
    }
  });

  it("as entradas não ficam tapadas", () => {
    for (const e of L.entrances) for (let z = T.z1 - 9; z < T.z1; z += 0.5) for (let x = e.x - e.w / 2 + 0.5; x <= e.x + e.w / 2 - 0.5; x += 0.5) expect(inside(x, z, 0.35)).toBe(false);
  });

  it("gente em pé fica em lugar livre e alcançável; sentada, sobre as cadeiras", () => {
    const spots = terminalSpots();
    expect(spots.filter((s) => s.role === "atendente").length).toBeGreaterThanOrEqual(L.islands.length * 6 + AEROPORTO.gates.length);
    for (const s of spots) {
      if (s.seat !== null) {
        const bench = terminalSolids().some((b) => b.kind === "cadeiras" && s.x > b.x0 && s.x < b.x1 && Math.abs(s.z - (b.z0 + b.z1) / 2) < 0.4);
        expect(bench).toBe(true);
      } else {
        expect(inside(s.x, s.z, 0.2)).toBe(false);
        // atendentes ficam atrás do balcão (fora do caminho do público); o resto, no caminho
        if (s.role === "passageiro") expect(reach(s.x, s.z)).toBe(true);
      }
    }
  });

  it("placas: uma por portão, por ilha (nos dois lados) e por entrada", () => {
    const signs = terminalSigns();
    expect(signs.filter((s) => s.style === "portao")).toHaveLength(AEROPORTO.gates.length);
    expect(signs.filter((s) => s.style === "cia")).toHaveLength(L.islands.length * 2);
    expect(signs.filter((s) => s.style === "embarque" || s.style === "desembarque")).toHaveLength(L.entrances.length);
  });

  it("a ordem do povo no saguão usa todos os pontos e começa pelo check-in, fila e café", () => {
    const all = terminalSpots();
    const order = terminalCrowdOrder(all);
    expect(order).toHaveLength(all.length);
    expect(new Set(order)).toEqual(new Set(all));
    const low = order.slice(0, TERMINAL_CROWD.low);
    expect(low.filter((s) => s.role === "atendente").length).toBeGreaterThanOrEqual(L.islands.length * 2);
    expect(low.filter((s) => s.role === "passageiro").length).toBeGreaterThanOrEqual(L.islands.length * 2);
    // no nível médio já tem fila na inspeção
    expect(order.slice(0, TERMINAL_CROWD.medium).some((s) => Math.abs(s.z - SECURITY_Z) < 4)).toBe(true);
    // no alto, gente sentada esperando nos portões
    expect(order.slice(0, TERMINAL_CROWD.ultra).some((s) => s.seat !== null)).toBe(true);
  });
});
