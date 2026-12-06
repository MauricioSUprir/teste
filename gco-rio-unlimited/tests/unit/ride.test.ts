import { describe, expect, it } from "vitest";
import { cleanState, FLAG, type NetState, type NetVehicle } from "../../src/net/protocol.ts";
import { lerpState } from "../../src/net/interp.ts";
import { checkHit, checkRunOver } from "../../src/net/pvp.ts";
import { MAX_RIDERS, RIDE_REACH, RIDE_REFUSAL_TEXT, RideWatch, canRide, rideHolds } from "../../src/net/ride.ts";

const car = (over: Partial<NetVehicle> = {}): NetVehicle => ({ k: "carro", id: "sedan", c: [1, 0, 0], x: 10, y: 0, z: 20, yaw: 0, pitch: 0, roll: 0, sp: 0, st: 0, ...over });
const state = (over: Partial<NetState> = {}): NetState => ({ x: 0, y: 0, z: 0, yaw: 0, sp: 0, vy: 0, f: FLAG.grounded, o: 0, hp: 100, v: null, ...over });

describe("online: carona no carro do amigo", () => {
  it("só no carro, perto, parado e com lugar", () => {
    const driver = state({ x: 10, z: 20, v: car() });
    expect(canRide(driver, { x: 12, z: 21 }, 0)).toBeNull();
    expect(canRide(state(), { x: 0, z: 0 }, 0)).toBe("sem-carro");
    expect(canRide(null, { x: 0, z: 0 }, 0)).toBe("sem-carro");
    expect(canRide(state({ v: car({ k: "barco" }) }), { x: 10, z: 20 }, 0)).toBe("sem-carro");
    expect(canRide(state({ v: car({ k: "moto" }) }), { x: 10, z: 20 }, 0)).toBe("moto");
    expect(canRide(driver, { x: 10 + RIDE_REACH + 0.5, z: 20 }, 0)).toBe("longe");
    expect(canRide(state({ v: car({ sp: 9 }) }), { x: 10, z: 20 }, 0)).toBe("rapido");
    expect(canRide(state({ v: car({ sp: -9 }) }), { x: 10, z: 20 }, 0)).toBe("rapido");
    expect(canRide(driver, { x: 10, z: 20 }, MAX_RIDERS - 1)).toBeNull();
    expect(canRide(driver, { x: 10, z: 20 }, MAX_RIDERS)).toBe("cheio");
    for (const k of Object.keys(RIDE_REFUSAL_TEXT)) expect(RIDE_REFUSAL_TEXT[k as keyof typeof RIDE_REFUSAL_TEXT].length).toBeGreaterThan(5);
  });

  it("de carona só vale com o carro do motorista ali (ninguém some dizendo que está de carona)", () => {
    const rider = state({ x: 10, z: 20, c: 2 });
    expect(rideHolds(rider, { x: 12, z: 25 })).toBe(true);
    expect(rideHolds(rider, { x: 10, z: 59 })).toBe(true);
    expect(rideHolds(rider, { x: 10, z: 70 })).toBe(false);
    expect(rideHolds(rider, null)).toBe(false);
    expect(rideHolds(state({ x: 10, z: 20 }), { x: 10, z: 20 })).toBe(false);
  });

  it("protocolo: o número de quem dirige passa pelo servidor e pela interpolação", () => {
    expect(cleanState({ ...state(), c: 7 })!.c).toBe(7);
    expect(cleanState({ ...state(), c: 7.5 })!.c).toBeUndefined();
    expect(cleanState({ ...state(), c: -1 })!.c).toBeUndefined();
    expect(cleanState({ ...state(), c: "2" })!.c).toBeUndefined();
    expect(cleanState(state())!.c).toBeUndefined();
    const a = state({ x: 0, c: 3 });
    const b = state({ x: 2, c: 3 });
    expect(lerpState(a, b, 0.3).c).toBe(3);
    // desceu: o estado novo sem `c` vale assim que chega
    expect(lerpState(a, state({ x: 2 }), 0.3).c).toBeUndefined();
  });

  it("de carona não leva tiro nem atira, e não é atropelado", () => {
    const foot = state({ x: 0, z: 0 });
    const rider = state({ x: 1, z: 0, c: 3 });
    expect(checkHit(true, foot, rider, "pistola")).toBe("veiculo");
    expect(checkHit(true, rider, foot, "pistola")).toBe("veiculo");
    expect(checkHit(true, foot, state({ x: 1, z: 0 }), "pistola")).toBeNull();
    expect(checkRunOver(true, state({ v: car({ x: 1, z: 0 }) }), rider)).toBe(false);
  });

  it("RideWatch: avisa quem subiu e quem desceu, do ponto de vista de quem lê", () => {
    const ana = { id: 1, name: "Ana" };
    const beto = { id: 2, name: "Beto" };
    const caio = { id: 3, name: "Caio" };
    // no jogo da Ana (me = 1)
    const w = new RideWatch();
    expect(w.observe(beto, null, 1)).toBeNull();
    expect(w.observe(beto, ana, 1)).toBe("Beto pegou carona com você");
    expect(w.observe(beto, ana, 1)).toBeNull();
    expect(w.riders(1)).toEqual([2]);
    expect(w.driverOf(2)).toBe(1);
    expect(w.observe(beto, null, 1)).toBe("Beto desceu do seu carro");
    expect(w.driverOf(2)).toBeNull();
    expect(w.driverOf(9)).toBeNull();
    expect(w.riders(1)).toEqual([]);
    // no jogo do Caio (me = 3)
    const c = new RideWatch();
    c.observe(beto, null, 3);
    expect(c.observe(beto, ana, 3)).toBe("Beto pegou carona com Ana");
    expect(c.observe(beto, null, 3)).toBe("Beto desceu do carro");
    // a primeira amostra não avisa (já estava de carona quando entrou)
    const d = new RideWatch();
    expect(d.observe(caio, ana, 2)).toBeNull();
    expect(d.riders(1)).toEqual([3]);
    // o próprio jogador não recebe aviso de si
    expect(d.observe(beto, null, 2)).toBeNull();
    expect(d.observe(beto, ana, 2)).toBeNull();
    d.forget(3);
    expect(d.riders(1)).toEqual([2]);
    d.clear();
    expect(d.riders(1)).toEqual([]);
  });
});
