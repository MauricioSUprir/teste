import { describe, expect, it } from "vitest";
import { cloudNoiseData, cloudThreshold } from "../../src/render/clouds";
import { createFavelaLayout } from "../../src/world/favela/layout";
import { forestCover, forestSpots, forestTint } from "../../src/world/orla/forest";
import { createOrlaLayout } from "../../src/world/orla/layout";
import { crownLobes, crownRadius, leafCardLayout, leafClusterData } from "../../src/world/orla/trees";
import { AIRFIELD_CLEAR, airfieldDistance, airfieldDriveDistance } from "../../src/world/regiao/plano";
import { createRegion } from "../../src/world/regiao/regiao";
import { createNoise2 } from "../../src/world/regiao/ruido";

const layout = createOrlaLayout(2026);
const region = createRegion(layout);
const fav = createFavelaLayout(layout, region.height);
const spots = forestSpots(layout, fav, region, 6000);

describe("mata dos morros", () => {
  it("planta as árvores pedidas", () => {
    expect(spots.length).toBe(6000);
  });

  it("o aeródromo fica limpo: nenhuma árvore perto da pista, do pátio ou do acesso", () => {
    const near = spots.filter((t) => airfieldDistance(t.x, t.z) < AIRFIELD_CLEAR - 25 || airfieldDriveDistance(t.x, t.z) < 16);
    expect(near.map((t) => `(${t.x.toFixed(0)}, ${t.z.toFixed(0)})`)).toEqual([]);
  });

  it("tem clareiras e pastos: boa parte do morro fica aberta", () => {
    const noise = createNoise2(layout.seed + 77);
    let open = 0;
    let dense = 0;
    let n = 0;
    for (let x = -1300; x <= 1300; x += 25) {
      for (let z = 100; z <= 1300; z += 25) {
        const c = forestCover(noise, x, z);
        if (c < 0.05) open++;
        if (c > 0.95) dense++;
        n++;
      }
    }
    expect(open / n).toBeGreaterThan(0.2);
    expect(open / n).toBeLessThan(0.55);
    expect(dense / n).toBeGreaterThan(0.1);
  });

  it("as árvores se juntam em manchas: a mata fechada tem bem mais árvores por área que o pasto", () => {
    const noise = createNoise2(layout.seed + 77);
    const inDense = spots.filter((t) => forestCover(noise, t.x, t.z) > 0.9).length;
    const inOpen = spots.filter((t) => forestCover(noise, t.x, t.z) < 0.05).length;
    expect(inDense).toBeGreaterThan(inOpen * 8);
    // mas o pasto não fica pelado: uma ou outra árvore isolada
    expect(inOpen).toBeGreaterThan(0);
  });

  it("algumas árvores dão cor (ipês, quaresmeiras, embaúbas), a maioria é verde", () => {
    const g: [number, number, number] = [0.2, 0.35, 0.15];
    expect(forestTint(0.01, g)).toEqual([0.86, 0.68, 0.12]);
    expect(forestTint(0.5, g)).toEqual(g);
    const yellow = spots.filter((t) => t.color[0] > t.color[1] && t.color[2] < 0.2).length;
    expect(yellow / spots.length).toBeGreaterThan(0.01);
    expect(yellow / spots.length).toBeLessThan(0.05);
  });
});

describe("copa em gomos", () => {
  const shape = { cy: 8.4, rx: 4.4, ry: 3.1, rz: 4.2, lobes: 7, bump: 0.32, flatBottom: 0.38, seed: 3 };
  const lobes = crownLobes(shape);

  it("os gomos saltam da copa e o espaço entre eles fica mais fundo", () => {
    const radii: number[] = [];
    for (let i = 0; i < 400; i++) {
      const y = -1 + (2 * (i + 0.5)) / 400;
      const r = Math.sqrt(1 - y * y);
      const t = i * 2.39996;
      radii.push(crownRadius(shape, lobes, [Math.cos(t) * r, y, Math.sin(t) * r]).r);
    }
    const max = Math.max(...radii);
    const min = Math.min(...radii);
    expect(max - min).toBeGreaterThan(0.2);
    expect(min).toBeGreaterThan(0.6);
    expect(max).toBeLessThan(1.45);
    // no centro de um gomo o raio é maior que a média
    const top = crownRadius(shape, lobes, lobes[0]!.d).r;
    expect(top).toBeGreaterThan(radii.reduce((a, b) => a + b, 0) / radii.length);
  });

  it("mesma semente, mesma copa", () => {
    expect(crownLobes(shape)).toEqual(lobes);
  });
});

describe("folhas em cartões", () => {
  const shape = { cy: 6.9, rx: 4.6, ry: 3.4, rz: 4.4, lobes: 7, bump: 0.3, flatBottom: 0.3, seed: 3 };

  it("o cacho tem folhas com buracos entre elas e nada encosta na borda (sem corte reto)", () => {
    const S = 128;
    const d = leafClusterData(S);
    let inside = 0;
    let solid = 0;
    let edge = 0;
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const a = d[(y * S + x) * 4 + 3]!;
        const r = Math.hypot((x + 0.5) / S - 0.5, (y + 0.5) / S - 0.5);
        if (r < 0.38) {
          inside++;
          if (a > 128) solid++;
        }
        if ((x === 0 || y === 0 || x === S - 1 || y === S - 1) && a > 0) edge++;
      }
    }
    expect(solid / inside).toBeGreaterThan(0.5);
    expect(solid / inside).toBeLessThan(0.92);
    expect(edge).toBe(0);
  });

  it("fora das folhas a cor é a média (a borda filtrada não fica preta)", () => {
    const d = leafClusterData(64);
    expect(d[0]).toBeGreaterThan(100);
    expect(d[3]).toBe(0);
  });

  it("os cartões cobrem a copa toda, olhando para fora", () => {
    const cards = leafCardLayout(shape, 38, 7);
    expect(cards).toHaveLength(38);
    let top = 0;
    let sides = 0;
    for (const k of cards) {
      const out = [k.c[0] / shape.rx, (k.c[1] - shape.cy) / shape.ry, k.c[2] / shape.rz];
      const l = Math.hypot(out[0]!, out[1]!, out[2]!);
      // perto da superfície da copa (nem no miolo, nem solto no ar)
      expect(l).toBeGreaterThan(0.55);
      expect(l).toBeLessThan(1.4);
      // virado mais para fora que para dentro
      expect(k.n[0] * out[0]! + k.n[1] * out[1]! + k.n[2] * out[2]!).toBeGreaterThan(-0.2 * l);
      // tangente no plano do cartão
      expect(Math.abs(k.n[0] * k.t[0] + k.n[1] * k.t[1] + k.n[2] * k.t[2])).toBeLessThan(1e-6);
      if (out[1]! > 0.5) top++;
      if (Math.abs(out[1]!) < 0.5) sides++;
    }
    expect(top).toBeGreaterThan(5);
    expect(sides).toBeGreaterThan(10);
  });
});

describe("nuvens com volume", () => {
  it("mais cobertura baixa o limiar (nuvens maiores e juntas)", () => {
    expect(cloudThreshold(0)).toBeGreaterThan(cloudThreshold(0.6));
    expect(cloudThreshold(0.6)).toBeGreaterThan(cloudThreshold(1));
    expect(cloudThreshold(-1)).toBe(cloudThreshold(0));
    expect(cloudThreshold(2)).toBe(cloudThreshold(1));
  });

  it("o ruído das nuvens emenda nas bordas (o céu não tem costura)", () => {
    const S = 128;
    const d = cloudNoiseData(S);
    for (let k = 0; k < 4; k++) {
      // o salto da última coluna para a primeira não pode ser maior que o
      // maior salto entre colunas vizinhas no meio do ladrilho (idem linhas)
      let seam = 0;
      let inner = 0;
      for (let y = 0; y < S; y++) {
        seam = Math.max(seam, Math.abs(d[(y * S + S - 1) * 4 + k]! - d[(y * S) * 4 + k]!));
        seam = Math.max(seam, Math.abs(d[((S - 1) * S + y) * 4 + k]! - d[y * 4 + k]!));
        for (let x = 0; x < S - 1; x++) inner = Math.max(inner, Math.abs(d[(y * S + x + 1) * 4 + k]! - d[(y * S + x) * 4 + k]!));
      }
      expect(seam).toBeLessThanOrEqual(inner);
    }
  });

  it("a fração do céu com nuvem acompanha a cobertura do tempo", () => {
    const S = 256;
    const d = cloudNoiseData(S);
    const shape: number[] = [];
    for (let i = 0; i < S * S; i++) shape.push((d[i * 4]! * 0.52 + d[i * 4 + 1]! * 0.27 + d[i * 4 + 2]! * 0.14 + d[i * 4 + 3]! * 0.07) / 255);
    // limpo, nublado, chuva, tempestade
    for (const cover of [0.08, 0.62, 0.85, 1]) {
      const th = cloudThreshold(cover);
      const covered = shape.filter((v) => v > th + 0.05).length / shape.length;
      expect(Math.abs(covered - cover)).toBeLessThan(0.06);
    }
  });
});
