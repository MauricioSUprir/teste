import { describe, expect, it } from "vitest";
import { MOTO_TANK, motoSoundRpm } from "../../src/vehicles/bike";
import { TANK } from "../../src/vehicles/condition";
import {
  AMBULANCE,
  CAR_SPECS,
  CITY_CAR_WEIGHTS,
  CITY_MOTO_WEIGHTS,
  ESPORTIVO,
  MOTO_SPECS,
  PERUA,
  PICAPE,
  VAN,
  pickWeighted,
  profileAt,
  vehicleSpecById,
} from "../../src/vehicles/specs";

/** Frota nova (v0.19.0): picape, esportivo, perua, scooter e moto de trilha. */
describe("frota nova (v0.19.0)", () => {
  const picape = CAR_SPECS[PICAPE]!;
  const esportivo = CAR_SPECS[ESPORTIVO]!;
  const perua = CAR_SPECS[PERUA]!;
  const rua = MOTO_SPECS.find((m) => m.style === "rua")!;
  const scooter = MOTO_SPECS.find((m) => m.style === "scooter")!;
  const trilha = MOTO_SPECS.find((m) => m.style === "trilha")!;

  it("cada modelo novo está no lugar certo, com nome próprio e id único", () => {
    expect(picape.body).toBe("picape");
    expect(esportivo.body).toBe("esportivo");
    expect(perua.body).toBe("perua");
    expect(scooter).toBeDefined();
    expect(trilha).toBeDefined();
    const ids = [...CAR_SPECS, ...MOTO_SPECS].map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const s of [picape, esportivo, perua, scooter, trilha]) {
      expect(vehicleSpecById(s.id)).toBe(s);
      expect(s.name.length).toBeGreaterThan(2);
    }
  });

  it("sorteio com peso: um número só, só carros de passeio, proporções certas e esportivo raro", () => {
    const counts = new Map<number, number>();
    const N = 20_000;
    for (let i = 0; i < N; i++) {
      const k = pickWeighted(CITY_CAR_WEIGHTS, (i + 0.5) / N);
      counts.set(k, (counts.get(k) ?? 0) + 1);
    }
    const total = CITY_CAR_WEIGHTS.reduce((s, [, w]) => s + w, 0);
    for (const [k, w] of CITY_CAR_WEIGHTS) expect(Math.abs(counts.get(k)! / N - w / total)).toBeLessThan(0.002);
    expect(counts.has(VAN)).toBe(false);
    expect(counts.has(AMBULANCE)).toBe(false);
    expect(counts.get(ESPORTIVO)! / N).toBeLessThan(0.08);
    // pontas: 0 dá o primeiro; 1 (ou acima) dá o último; abaixo de 0 vira 0
    expect(pickWeighted(CITY_CAR_WEIGHTS, 0)).toBe(CITY_CAR_WEIGHTS[0]![0]);
    expect(pickWeighted(CITY_CAR_WEIGHTS, 1)).toBe(CITY_CAR_WEIGHTS[CITY_CAR_WEIGHTS.length - 1]![0]);
    expect(pickWeighted(CITY_CAR_WEIGHTS, -3)).toBe(CITY_CAR_WEIGHTS[0]![0]);
    // motos: todas as quatro aparecem, e a Faísca é a mais comum
    const motos = new Map<number, number>();
    for (let i = 0; i < N; i++) {
      const k = pickWeighted(CITY_MOTO_WEIGHTS, (i + 0.5) / N);
      motos.set(k, (motos.get(k) ?? 0) + 1);
    }
    expect([...motos.keys()].sort()).toEqual(MOTO_SPECS.map((_, i) => i));
    const faisca = MOTO_SPECS.indexOf(rua);
    for (const [k, n] of motos) if (k !== faisca) expect(n).toBeLessThan(motos.get(faisca)!);
  });

  it("caçamba: atrás da cabine, assoalho acima da caixa de roda e abaixo da borda, paredes finas", () => {
    const bed = picape.bed!;
    expect(bed).toBeDefined();
    expect(bed.t0).toBeGreaterThan(0);
    expect(bed.t1).toBeGreaterThan(bed.t0 + 0.2);
    // a cabine (vidro) só começa depois da caçamba
    expect(bed.t1).toBeLessThan(picape.profile.roof[0]![0]);
    // a roda de trás fica embaixo da caçamba e a caixa dela não fura o assoalho
    const tRear = (picape.length / 2 - picape.wheelbase / 2) / picape.length;
    expect(tRear).toBeGreaterThan(bed.t0);
    expect(tRear).toBeLessThan(bed.t1);
    const archTop = picape.wheelRadius + (picape.wheelRadius + 0.055) - 0.03;
    expect(bed.floor).toBeGreaterThan(archTop + 0.02);
    // borda da caçamba bem acima do assoalho em todo o comprimento
    for (let t = bed.t0; t <= bed.t1; t += 0.01) expect(profileAt(picape.profile.belt, t) - bed.floor).toBeGreaterThan(0.2);
    expect(bed.wall).toBeGreaterThan(0.02);
    expect(bed.wall).toBeLessThan(picape.width / 10);
  });

  it("perua: teto até quase a traseira e colunas extras dentro dos vidros, longe da coluna do meio", () => {
    const roof = perua.profile.roof;
    expect(roof[0]![0]).toBeLessThan(0.05);
    expect(perua.profile.roofPanel[0]).toBeLessThan(0.1);
    const [p0, p1] = perua.profile.roofPanel;
    const tB = (p0 + p1) / 2 + 0.03;
    for (const tp of perua.pillars!) {
      expect(tp).toBeGreaterThan(p0 + 0.03);
      expect(tp).toBeLessThan(roof[roof.length - 1]![0]);
      expect(Math.abs(tp - tB)).toBeGreaterThan(0.08);
    }
  });

  it("esportivo: o mais baixo e o mais rápido dos carros; picape alta, pesada e com mais vão livre", () => {
    for (const s of CAR_SPECS) {
      if (s === esportivo) continue;
      expect(esportivo.height).toBeLessThan(s.height);
      expect(esportivo.topSpeed).toBeGreaterThan(s.topSpeed);
    }
    for (const i of [0, 1, 2]) {
      const s = CAR_SPECS[i]!;
      expect(picape.clearance).toBeGreaterThan(s.clearance);
      expect(picape.mass).toBeGreaterThan(s.mass);
      expect(picape.height).toBeGreaterThan(s.height);
    }
  });

  it("scooter tem rodas menores e banco mais baixo; trilha é a mais alta e com mais vão livre", () => {
    for (const m of MOTO_SPECS) {
      if (m !== scooter) {
        expect(scooter.wheelRadius).toBeLessThan(m.wheelRadius);
        expect(scooter.topSpeed).toBeLessThan(m.topSpeed);
      }
      if (m !== trilha) {
        expect(trilha.clearance).toBeGreaterThan(m.clearance);
        expect(trilha.seatHeight).toBeGreaterThan(m.seatHeight);
      }
    }
    // a roda cabe no entre-eixos (não se tocam) e o banco fica entre as rodas
    for (const m of MOTO_SPECS) {
      expect(m.wheelbase).toBeGreaterThan(2 * m.wheelRadius + 0.3);
      expect(Math.abs(m.seatZ)).toBeLessThan(m.wheelbase / 2);
    }
  });

  it("tanque de gasolina para cada carroceria e cada estilo de moto", () => {
    for (const s of CAR_SPECS) expect(TANK[s.body]).toBeGreaterThan(30);
    for (const m of MOTO_SPECS) expect(MOTO_TANK[m.style]).toBeGreaterThan(4);
    expect(TANK.picape).toBeGreaterThan(TANK.sedan);
    expect(MOTO_TANK.scooter).toBeLessThan(MOTO_TANK.rua);
  });

  it("som: scooter e trilha sobem com a rotação e ficam na faixa do sintetizador", () => {
    for (const st of ["scooter", "trilha"] as const) {
      for (let rpm = 850; rpm < 6250; rpm += 200) expect(motoSoundRpm(rpm + 100, st)).toBeGreaterThan(motoSoundRpm(rpm, st));
      expect(motoSoundRpm(850, st)).toBeGreaterThan(500);
      expect(motoSoundRpm(6250, st)).toBeLessThan(6000);
    }
    // a scooter zumbe mais agudo que a Faísca em marcha lenta
    expect(motoSoundRpm(850, "scooter")).toBeGreaterThan(motoSoundRpm(850, "rua"));
  });
});
