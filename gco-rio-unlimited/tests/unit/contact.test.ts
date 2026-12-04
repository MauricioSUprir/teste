import { describe, expect, it } from "vitest";
import { touching } from "../../src/vehicles/contact";

const car = (x: number, z: number, yaw = 0) => ({ position: { x, z }, yaw, spec: { length: 4.4, width: 1.8 } });
const moto = (x: number, z: number, yaw = 0) => ({ position: { x, z }, yaw, spec: { length: 2.02, width: 0.74 } });

describe("contato entre veículos (moto do trânsito derrubada)", () => {
  it("carro na traseira da moto, na mesma faixa: encostou", () => {
    expect(touching(car(0, 0), moto(0, 3.3))).toBe(true);
    expect(touching(car(0, 0), moto(0, 3.6))).toBe(false);
  });

  it("passando do lado, na faixa vizinha (3 m entre os centros): não encosta", () => {
    expect(touching(car(0, 0), moto(3, 0))).toBe(false);
    expect(touching(car(0, 0), moto(-3, 1))).toBe(false);
    // raspando de lado
    expect(touching(car(0, 0), moto(1.2, 0))).toBe(true);
  });

  it("moto atravessada na frente do carro: a medida dela de lado conta", () => {
    expect(touching(car(0, 0), moto(0.9, 2.5, Math.PI / 2))).toBe(true);
    expect(touching(car(0, 0), moto(2.3, 0, Math.PI / 2))).toBe(false);
  });

  it("vale girando o carro (o referencial é o dele)", () => {
    const yaw = 0.7;
    const fx = Math.sin(yaw);
    const fz = Math.cos(yaw);
    expect(touching(car(10, 5, yaw), moto(10 + fx * 3.3, 5 + fz * 3.3, yaw))).toBe(true);
    expect(touching(car(10, 5, yaw), moto(10 + fz * 3, 5 - fx * 3, yaw))).toBe(false);
  });
});
