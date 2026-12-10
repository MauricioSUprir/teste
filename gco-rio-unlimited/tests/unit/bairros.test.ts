import { describe, expect, it } from "vitest";
import { createOrlaLayout } from "../../src/world/orla/layout";
import { createRegion } from "../../src/world/regiao/regiao";
import { DISTRICTS } from "../../src/world/regiao/plano";
import { CIVIC_PLANS, SITE_PLANS, YARD_LIFT, createDistrictLots, fenceRuns, lotCorners, lotsOverlap, withYard, yardGrid, yardRect } from "../../src/world/regiao/bairros";
import { Frame, PATIO } from "../../src/world/regiao/buildBairros";
import { RELIEF_FINE, reliefMeshHeight } from "../../src/world/regiao/malhaRelevo";

describe("lotes dos bairros novos", () => {
  const layout = createOrlaLayout(2026);
  const region = createRegion(layout);
  const lots = createDistrictLots(region.net, layout.seed);
  const count = (d: string, k?: string) => lots.filter((l) => l.district === d && (!k || l.kind === k)).length;

  it("cada bairro tem o seu tipo de prédio", () => {
    expect(count("centro", "sobrado")).toBeGreaterThan(200);
    expect(count("centro", "igreja")).toBe(1);
    expect(count("jardim", "casa")).toBeGreaterThan(70);
    expect(count("porto", "armazem")).toBeGreaterThan(30);
    expect(count("porto", "escritorio")).toBeGreaterThan(5);
    // oeste e meio (v0.13.0)
    expect(count("vila", "casa")).toBeGreaterThan(50);
    expect(count("vila", "igreja")).toBe(1);
    expect(count("industria", "galpao")).toBeGreaterThan(6);
    expect(count("industria", "fabrica")).toBeGreaterThan(1);
    expect(count("industria", "deposito")).toBeGreaterThan(1);
    expect(count("sitios", "sitio")).toBeGreaterThan(4);
    expect(count("lagoa")).toBe(0);
    // sem mistura: cada tipo só no seu bairro (os prédios públicos e os lugares com nome ficam à parte)
    const common = lots.filter((l) => !l.civic && !l.site);
    const home: Record<string, readonly string[]> = {
      casa: ["jardim", "vila"],
      sobrado: ["centro"],
      armazem: ["porto"],
      escritorio: ["porto"],
      galpao: ["industria"],
      fabrica: ["industria"],
      deposito: ["industria"],
      sitio: ["sitios"],
      igreja: ["centro", "vila"],
    };
    for (const l of common) expect(home[l.kind], `${l.kind} no bairro ${l.district}`).toContain(l.district);
  });

  it("lugares com nome (v0.13.0): posto de estrada e borracharia no Distrito Industrial, padaria na Vila Aurora", () => {
    const sites = lots.filter((l) => l.site);
    expect(sites.map((l) => `${l.kind}:${l.district}`).sort()).toEqual(SITE_PLANS.map((c) => `${c.kind}:${c.district}`).sort());
    const posto = sites.find((l) => l.kind === "posto")!;
    // o posto fica alinhado com os eixos (montado como o da cidade), de frente para a rua
    expect(Math.abs(Math.sin(posto.yaw))).toBeLessThan(1e-9);
    const q = region.net.roadAt(posto.x, posto.z + Math.cos(posto.yaw) * (posto.d / 2 + 3), 12)!;
    expect(region.net.roads[q.r]!.plan.id).toBe("industrial");
  });

  it("hospitais, delegacias e o presídio (v0.11.0): todos no lugar, com pátio livre e saída na calçada", () => {
    const civic = lots.filter((l) => l.civic);
    expect(civic.map((l) => l.civic!.name).sort()).toEqual(CIVIC_PLANS.map((c) => c.name).sort());
    // um de cada tipo em cada bairro, e o presídio no porto
    for (const d of ["porto", "centro", "jardim"]) {
      expect(civic.some((l) => l.district === d && l.kind === "hospital"), `hospital no ${d}`).toBe(true);
      expect(civic.some((l) => l.district === d && l.kind === "delegacia"), `delegacia no ${d}`).toBe(true);
    }
    expect(civic.filter((l) => l.kind === "presidio").map((l) => l.district)).toEqual(["porto"]);
    for (const l of civic) {
      const e = l.civic!.exit;
      // a saída fica fora da planta, na frente (no pátio, entre a calçada e a fachada)
      const dx = e.x - l.x;
      const dz = e.z - l.z;
      const ahead = dx * Math.sin(l.yaw) + dz * Math.cos(l.yaw);
      const side = dx * Math.cos(l.yaw) - dz * Math.sin(l.yaw);
      expect(ahead, l.civic!.name).toBeGreaterThan(l.d / 2 + 0.5);
      expect(ahead, l.civic!.name).toBeLessThan(l.d / 2 + l.civic!.yard + 0.01);
      expect(Math.abs(side), l.civic!.name).toBeLessThan(0.01);
      // longe da pista (não acorda no meio dos carros) e na altura da calçada
      const q = region.net.roadAt(e.x, e.z, 30)!;
      const road = region.net.roads[q.r]!;
      expect(q.d, l.civic!.name).toBeGreaterThan(road.hw + 0.5);
      expect(Math.abs(e.y - (q.y + 0.15)), l.civic!.name).toBeLessThan(0.6);
      expect(e.yaw).toBe(l.yaw);
      // o pátio da frente não pega outro prédio
      for (const o of lots) if (o !== l) expect(lotsOverlap(withYard(l), o, 0.05), `${l.civic!.name} × ${o.kind} ${o.id}`).toBe(false);
    }
  });

  it("nenhum prédio em cima de rua, calçada ou de outro prédio, nem fora do bairro", () => {
    for (const l of lots) {
      const d = DISTRICTS.find((q) => q.id === l.district)!;
      // planta 0,5 m para dentro: a fachada dos sobrados encosta na calçada
      for (const [x, z] of lotCorners({ ...l, w: l.w - 1, d: l.d - 1 })) {
        expect(region.net.clearance(x, z), `${l.kind} ${l.id}`).toBeGreaterThan(0.25);
        expect(x > d.x0 && x < d.x1 && z > d.z0 && z < d.z1).toBe(true);
      }
    }
    for (let i = 0; i < lots.length; i++) {
      for (let j = i + 1; j < lots.length; j++) {
        const a = lots[i]!;
        const b = lots[j]!;
        const tol = a.kind === "sobrado" && b.kind === "sobrado" ? 0.8 : 0.05;
        expect(lotsOverlap(a, b, tol), `${a.kind} ${a.id} × ${b.kind} ${b.id}`).toBe(false);
      }
    }
  });

  it("fachada de frente para a rua e piso na altura da calçada", () => {
    for (const l of lots) {
      if (l.kind === "igreja") continue;
      // 2 m à frente da fachada fica a calçada ou o jardim; um pouco mais, a rua
      const fx = Math.sin(l.yaw);
      const fz = Math.cos(l.yaw);
      const q = region.net.roadAt(l.x + fx * (l.d / 2 + 2), l.z + fz * (l.d / 2 + 2), 20);
      expect(q, `${l.kind} ${l.id}`).not.toBeNull();
      expect(Math.abs(l.y - (q!.y + 0.15))).toBeLessThan(0.6);
    }
  });

  it("igreja no meio da praça de cada largo (Centro Antigo e Vila Aurora), de frente para o sul", () => {
    for (const [d, id] of [["centro", "largo"], ["vila", "largo-aurora"]] as const) {
      const igreja = lots.find((l) => l.kind === "igreja" && l.district === d)!;
      const largo = region.net.roads.find((r) => r.plan.id === id)!;
      const xs = largo.pts.map((p) => p[0]);
      const zs = largo.pts.map((p) => p[1]);
      expect(igreja.x).toBeGreaterThan(Math.min(...xs));
      expect(igreja.x).toBeLessThan(Math.max(...xs));
      expect(igreja.z).toBeGreaterThan(Math.min(...zs));
      expect(igreja.z).toBeLessThan(Math.max(...zs));
      expect(Math.cos(igreja.yaw)).toBeLessThan(-0.99); // olha para -z (o mar)
    }
  });

  it("pátio do porto: fora das vias e dos lotes, com o cais na beira da água", () => {
    for (let x = PATIO.x0; x <= PATIO.x1; x += 4) {
      for (let z = PATIO.z0; z <= PATIO.z1; z += 4) expect(region.net.clearance(x, z), `(${x}, ${z})`).toBeGreaterThan(0.2);
    }
    for (const l of lots) {
      for (const [x, z] of lotCorners(l)) expect(x > PATIO.x0 && x < PATIO.x1 && z > PATIO.z0 && z < PATIO.z1, `${l.kind} ${l.id}`).toBe(false);
    }
    // na beira do cais já é mar fundo (dá para atracar)
    for (let x = PATIO.x0 + 10; x < PATIO.x1; x += 40) expect(region.height(x, PATIO.z0 - 1)).toBeLessThan(-2);
  });

  it("é determinístico", () => {
    const again = createDistrictLots(region.net, layout.seed);
    expect(again.map((l) => [l.x, l.z, l.kind])).toEqual(lots.map((l) => [l.x, l.z, l.kind]));
  });
});

describe("colisão das cercas no chão inclinado (v0.35.0)", () => {
  /** Confere que os trechos cobrem a cerca toda, em ordem, emendados. */
  const covers = (runs: Array<[number, number]>, n: number) => {
    expect(runs[0][0]).toBe(0);
    expect(runs[runs.length - 1][1]).toBe(n);
    for (const [s, e] of runs) expect(e).toBeGreaterThan(s);
    for (let i = 1; i < runs.length; i++) expect(runs[i][0]).toBe(runs[i - 1][1]);
  };

  it("chão plano: uma caixa só para o lado inteiro", () => {
    const ys = Array.from({ length: 9 }, () => 42);
    expect(fenceRuns(ys)).toEqual([[0, 8]]);
  });

  it("na ladeira, nenhuma caixa passa de 15 cm acima do chão da cerca (a não ser num vão só, que não divide)", () => {
    // o lado da cerca do cerco: o chão sobe 1,35 m em 12 m (antes, uma caixa
    // de 2,6 m de altura do lado de baixo)
    const ys = [42.5, 42.8, 43.2, 43.5, 43.85];
    const runs = fenceRuns(ys);
    covers(runs, ys.length - 1);
    for (const [s, e] of runs) {
      const seg = ys.slice(s, e + 1);
      const rise = Math.max(...seg) - Math.min(...seg);
      if (e - s > 1) expect(rise).toBeLessThanOrEqual(0.15);
      else expect(rise).toBeLessThanOrEqual(Math.abs(ys[e] - ys[s]) + 1e-9);
    }
    // o pior caso agora: um vão de 3 m com 0,4 m de subida
    const worst = Math.max(...runs.map(([s, e]) => Math.max(...ys.slice(s, e + 1)) - Math.min(...ys.slice(s, e + 1))));
    expect(worst).toBeLessThan(0.45);
  });

  it("subida suave junta vários vãos; muda quando o chão muda", () => {
    const ys = [10, 10.05, 10.1, 10.12, 10.6, 11.1, 11.12, 11.15];
    const runs = fenceRuns(ys);
    covers(runs, ys.length - 1);
    expect(runs[0]).toEqual([0, 3]);
    expect(runs.length).toBeGreaterThan(2);
    expect(runs[runs.length - 1]).toEqual([5, 7]);
  });

  it("casos pequenos", () => {
    expect(fenceRuns([])).toEqual([]);
    expect(fenceRuns([5])).toEqual([]);
    expect(fenceRuns([5, 9])).toEqual([[0, 1]]);
  });
});

describe("pátios de concreto (v0.35.0)", () => {
  const layout = createOrlaLayout(2026);
  const region = createRegion(layout);
  const lots = createDistrictLots(region.net, layout.seed);
  const yards = lots.map((l) => ({ l, r: yardRect(l) })).filter((y) => y.r);
  /** O chão que se vê e que a física usa (malha de 10 m do relevo). */
  const ground = (x: number, z: number) => reliefMeshHeight(region.height, x, z);

  it("a malha do relevo passa pelos vértices da grade e é plana entre eles", () => {
    for (const [x, z] of [[RELIEF_FINE.x0 + 1200, RELIEF_FINE.z0 + 800], [-1120, 456], [-1180, 500]] as const) {
      const x0 = RELIEF_FINE.x0 + Math.floor((x - RELIEF_FINE.x0) / 10) * 10;
      const z0 = RELIEF_FINE.z0 + Math.floor((z - RELIEF_FINE.z0) / 10) * 10;
      for (const [a, b] of [[0, 0], [10, 0], [0, 10], [10, 10]]) expect(ground(x0 + a, z0 + b)).toBeCloseTo(region.height(x0 + a, z0 + b), 6);
      // no meio da diagonal (x1, z0)–(x0, z1) vale a média das duas pontas
      expect(ground(x0 + 5, z0 + 5)).toBeCloseTo((region.height(x0 + 10, z0) + region.height(x0, z0 + 10)) / 2, 6);
    }
  });

  it("o concreto acompanha o chão: não fica enterrado nem solto em nenhum ponto do pátio", () => {
    // antes era um plano só por bairro: a terra passava até 0,7 m por cima do piso (fundo da
    // Borracharia do Zeca) e noutros pátios o piso ficava até 1,5 m acima do chão
    expect(yards.length).toBeGreaterThan(10);
    expect(yards.some((y) => y.l.kind === "borracharia")).toBe(true);
    let lo = Infinity;
    let hi = -Infinity;
    for (const { l, r } of yards) {
      const F = new Frame(l.x, l.z, l.yaw);
      const g = yardGrid(r!);
      const hv: number[][] = [];
      for (let k = 0; k <= g.nz; k++) {
        hv.push([]);
        for (let i = 0; i <= g.nx; i++) {
          const p = F.p(g.lx(i), 0, g.lz(k));
          hv[k]!.push(ground(p[0], p[2]) + YARD_LIFT);
        }
      }
      const h = (i: number, k: number) => hv[k]![i]!;
      const cw = (r!.x1 - r!.x0) / g.nx;
      const cd = (r!.z1 - r!.z0) / g.nz;
      expect(cw).toBeLessThanOrEqual(2 + 1e-9);
      expect(cd).toBeLessThanOrEqual(2 + 1e-9);
      for (let lx = r!.x0; lx <= r!.x1 + 1e-9; lx += 0.5) {
        for (let lz = r!.z0; lz <= r!.z1 + 1e-9; lz += 0.5) {
          const i = Math.min(g.nx - 1, Math.floor((lx - r!.x0) / cw));
          const k = Math.min(g.nz - 1, Math.floor((lz - r!.z0) / cd));
          const u = (lx - g.lx(i)) / cw;
          const v = (lz - g.lz(k)) / cd;
          const [h0, h1, h2, h3] = [h(i, k), h(i + 1, k), h(i + 1, k + 1), h(i, k + 1)];
          // as duas diagonais possíveis do quadrado: vale a mais baixa
          const a = u >= v ? h0 + u * (h1 - h0) + v * (h2 - h1) : h0 + v * (h3 - h0) + u * (h2 - h3);
          const b = u + v <= 1 ? h0 + u * (h1 - h0) + v * (h3 - h0) : h2 + (1 - u) * (h3 - h2) + (1 - v) * (h1 - h2);
          const p = F.p(lx, 0, lz);
          const gap = Math.min(a, b) - ground(p[0], p[2]);
          lo = Math.min(lo, gap);
          hi = Math.max(hi, gap);
          expect(gap, `${l.kind} ${l.id} (${lx.toFixed(2)}, ${lz.toFixed(2)})`).toBeGreaterThan(0.02);
          expect(gap, `${l.kind} ${l.id} (${lx.toFixed(2)}, ${lz.toFixed(2)})`).toBeLessThan(0.25);
        }
      }
    }
    expect(lo).toBeLessThanOrEqual(YARD_LIFT + 1e-6);
    expect(hi).toBeGreaterThanOrEqual(YARD_LIFT - 1e-6);
  }, 60_000);
});
