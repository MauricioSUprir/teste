import { smoothstep } from "../../core/math";
import { COMMUNITIES } from "../favela/layout";
import { ORLA_HALF_LENGTH, SAND_PROFILE, sandHeightAt } from "../orla/layout";
import { AERO, COAST_EAST, COAST_WEST, DISTRICTS, type DistrictSpec, LAGOA, LAGOA_BANK, PEDRA_DO_FAROL, ROAD_PLANS, districtY, lagoaDist, lagoaE } from "./plano";
import { AEROPORTO } from "./aeroporto";
import { createNoise2, fbm } from "./ruido";
import { type P2, smoothLine } from "./spline";
import { PRAIA } from "../orla/praia";

/**
 * Relevo da região (função pura): em volta da cidade e das comunidades fica o
 * morro antigo, sem mudança nenhuma; mais longe entra um relevo novo, com
 * costões no litoral, o vale da via expressa, a Pedra do Farol e os planos
 * dos bairros novos. As estradas (cortes e aterros) entram depois, em rede.ts.
 */

/** Área em volta da cidade onde vale o morro antigo (as comunidades ficam dentro dela). */
export const CORE = { x0: -560, x1: 560, z0: -260, z1: 470, blend: 120 } as const;
/** Faixa da praia (areia e mar raso): o relevo não cobre esta área. */
export const BEACH_HALF = PRAIA.half - 10;
/** Fundo do mar longe da costa. */
const SEA_FLOOR = -16;

/** Linha da costa: z da água em função de x (fora da praia). */
function coastLookup(): (x: number) => number {
  const build = (pts: readonly P2[]) => {
    const line = smoothLine(pts, 6);
    const xs = line.map((p) => Math.abs(p[0]));
    const zs = line.map((p) => p[1]);
    return (ax: number) => {
      if (ax <= xs[0]!) return zs[0]!;
      for (let i = 1; i < xs.length; i++) {
        if (ax <= xs[i]!) {
          const t = (ax - xs[i - 1]!) / (xs[i]! - xs[i - 1]! || 1);
          return zs[i - 1]! + (zs[i]! - zs[i - 1]!) * t;
        }
      }
      return zs[zs.length - 1]!;
    };
  };
  const w = build(COAST_WEST);
  const e = build(COAST_EAST);
  return (x: number) => (x < 0 ? w(-x) : e(x));
}

/**
 * Distância até um conjunto de linhas, guardada numa grade (cada célula leva a
 * menor distância do seu centro) e lida com interpolação bilinear.
 */
export function distanceField(
  lines: readonly (readonly P2[])[],
  g: { x0: number; z0: number; x1: number; z1: number; cell: number; reach: number },
): (x: number, z: number) => number {
  const nx = Math.ceil((g.x1 - g.x0) / g.cell) + 1;
  const nz = Math.ceil((g.z1 - g.z0) / g.cell) + 1;
  const f = new Float32Array(nx * nz).fill(g.reach);
  const r = Math.ceil(g.reach / g.cell);
  for (const pts of lines) {
    for (let k = 0; k + 1 < pts.length; k++) {
      const a = pts[k]!;
      const b = pts[k + 1]!;
      const dx = b[0] - a[0];
      const dz = b[1] - a[1];
      const l2 = dx * dx + dz * dz || 1;
      const i0 = Math.max(0, Math.floor((Math.min(a[0], b[0]) - g.x0) / g.cell) - r);
      const i1 = Math.min(nx - 1, Math.ceil((Math.max(a[0], b[0]) - g.x0) / g.cell) + r);
      const k0 = Math.max(0, Math.floor((Math.min(a[1], b[1]) - g.z0) / g.cell) - r);
      const k1 = Math.min(nz - 1, Math.ceil((Math.max(a[1], b[1]) - g.z0) / g.cell) + r);
      for (let kk = k0; kk <= k1; kk++) {
        for (let ii = i0; ii <= i1; ii++) {
          const x = g.x0 + ii * g.cell;
          const z = g.z0 + kk * g.cell;
          const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / l2));
          const d = Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t);
          const id = kk * nx + ii;
          if (d < f[id]!) f[id] = d;
        }
      }
    }
  }
  return (x: number, z: number) => {
    const fx = Math.max(0, Math.min(nx - 1.001, (x - g.x0) / g.cell));
    const fz = Math.max(0, Math.min(nz - 1.001, (z - g.z0) / g.cell));
    const i = Math.floor(fx);
    const k = Math.floor(fz);
    const u = fx - i;
    const v = fz - k;
    const a = f[k * nx + i]!;
    const b = f[k * nx + i + 1]!;
    const c = f[(k + 1) * nx + i]!;
    const d = f[(k + 1) * nx + i + 1]!;
    return (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v;
  };
}

/** Distância (m) de um ponto até o retângulo (0 dentro). */
/** Distância de (x, z) à linha quebrada `pts`. */
function polyDist(x: number, z: number, pts: readonly P2[]): number {
  let best = Infinity;
  for (let i = 0; i + 1 < pts.length; i++) {
    const [ax, az] = pts[i]!;
    const [bx, bz] = pts[i + 1]!;
    const dx = bx - ax;
    const dz = bz - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return best;
}

/**
 * Corte do acesso ao aeródromo: entre o Jardim do Alto e o vale da pista sobra
 * um morrote; na faixa do acesso o chão desce até o piso da pista (só fora do
 * Jardim, que já está nessa altura).
 */
function aeroDriveCut(x: number, z: number, h: number): number {
  if (x > -246 || x < -360 || z < 1030 || z > 1100) return h;
  const d = polyDist(x, z, AERO.drive);
  const hw = AERO.driveWidth / 2 + 3;
  const w = (1 - smoothstep(hw, hw + 25, d)) * smoothstep(-246, -256, x);
  const y = AERO.floor - 0.04;
  return w > 0 && h > y ? h + (y - h) * w : h;
}

/**
 * Planície baixa a oeste do aeroporto (restinga): os aviões que pousam na 09
 * chegam por ela, baixos. O chão só desce (nunca sobe) e vai subindo devagar
 * para longe da cabeceira (~8 m por km).
 */
function westPlain(x: number, z: number, h: number): number {
  const A = AEROPORTO.area;
  if (x > A.x0 + 200 || z > A.z1 + 160) return h;
  const w = smoothstep(A.x0 + 200, A.x0, x) * (1 - smoothstep(A.z1 - 60, A.z1 + 160, z));
  const y = A.y - 0.35 + Math.max(0, A.x0 - x) * 0.008;
  return h > y ? h + (y - h) * w : h;
}

const rectDist = (x: number, z: number, r: { x0: number; x1: number; z0: number; z1: number }) =>
  Math.hypot(Math.max(r.x0 - x, 0, x - r.x1), Math.max(r.z0 - z, 0, z - r.z1));

export interface RegionTerrain {
  /** Relevo natural (sem as estradas): morros, costa, bairros. */
  natural(x: number, z: number): number;
  /** z da linha d'água em x (fora da praia). */
  coastZ(x: number): number;
  /** Bairro em que o ponto está (com folga), ou null. */
  districtAt(x: number, z: number, margin?: number): DistrictSpec | null;
  /** Comunidades e cidade da orla: as estradas não mexem no relevo ali. */
  protectedAt(x: number, z: number): boolean;
}

/** Comunidades (relevo próprio): os mesmos retângulos de favela/layout.ts. */
const COMMUNITY_RECTS = COMMUNITIES.map((c) => ({ x0: Math.min(c.foot, c.foot + c.dir * c.u1), x1: Math.max(c.foot, c.foot + c.dir * c.u1), z0: c.z0, z1: c.z1 }));
/** Comunidades e cidade (a mesma faixa de orla/layout.ts): as estradas não mexem no relevo ali. */
const PROTECTED = [...COMMUNITY_RECTS, { x0: -300, x1: 300, z0: -60, z1: 342.6 }] as const;

/** Comunidades novas (pé numa estrada): o morro em volta é aparado (ver `natural`). */
const CAPPED = COMMUNITIES.flatMap((c, i) => (c.entries === null ? [] : [{ r: COMMUNITY_RECTS[i]!, foot: c.foot, rise: c.rise }]));
const CAP_REACH = 120;

/**
 * Distância (m) até a comunidade mais perto (0 dentro). O corte e o aterro das
 * estradas em volta delas sobem em rampa a partir da borda, sem paredão: o
 * morro das comunidades tem relevo próprio e não acompanha o corte.
 */
export function communityDistance(x: number, z: number): number {
  let best = Infinity;
  for (const r of COMMUNITY_RECTS) {
    const dx = Math.max(r.x0 - x, 0, x - r.x1);
    const dz = Math.max(r.z0 - z, 0, z - r.z1);
    best = Math.min(best, Math.hypot(dx, dz));
  }
  return best;
}

/**
 * `hill` é o morro antigo (createHillHeight): vale como está perto da cidade.
 */
export function createRegionTerrain(hill: (x: number, z: number) => number, seed: number): RegionTerrain {
  const n1 = createNoise2(seed + 71);
  const n2 = createNoise2(seed + 72);
  const coastZ = coastLookup();
  // vale da via expressa: o relevo afunda ao longo dela. A distância até a
  // via vem de uma grade de 20 m (calculada uma vez), lida com interpolação.
  const valley = distanceField(
    ROAD_PLANS.filter((p) => p.cls === "expressa").map((p) => smoothLine(p.ctrl, 8)),
    { x0: -1800, z0: -300, x1: 1800, z1: 1900, cell: 20, reach: 280 },
  );
  // estradas do litoral: o morro baixa ao longo delas (passam numa sela do
  // costão, vendo o mar), sem mexer nas comunidades
  const coastRoads = distanceField(
    ROAD_PLANS.filter((p) => p.id.startsWith("costao")).map((p) => smoothLine(p.ctrl, 8)),
    { x0: -1000, z0: -300, x1: 1000, z1: 400, cell: 20, reach: 220 },
  );
  // (só as duas comunidades da cidade: as estradas do litoral passam longe das outras)
  const favelaFade = (x: number, z: number) => smoothstep(0, 26, Math.min(rectDist(x, z, COMMUNITY_RECTS[0]!), rectDist(x, z, COMMUNITY_RECTS[1]!)));
  // tendência por distância do mar: costões, morro, vale, serra ao fundo
  const trendZ: ReadonlyArray<readonly [number, number]> = [
    [-200, 26], [120, 42], [420, 70], [650, 84], [850, 58], [1100, 92], [1400, 210], [1800, 330], [2400, 380],
  ];
  const trend = (z: number) => {
    if (z <= trendZ[0]![0]) return trendZ[0]![1];
    for (let i = 1; i < trendZ.length; i++) {
      const [z1, h1] = trendZ[i]!;
      const [z0, h0] = trendZ[i - 1]!;
      if (z <= z1) return h0 + (h1 - h0) * smoothstep(0, 1, (z - z0) / (z1 - z0));
    }
    return trendZ[trendZ.length - 1]![1];
  };

  const regional = (x: number, z: number): number => {
    const n = fbm(n1, x / 520, z / 520, 5);
    const r = 1 - Math.abs(fbm(n2, x / 330 + 40, z / 330 - 20, 3));
    let h = trend(z) + 58 * n + 34 * r * r - 14;
    // vale: perto da via expressa o morro afunda (mais onde é mais alto, e
    // mais perto do porto e do centro, onde a via desce até o nível do bairro)
    const d = valley(x, z);
    if (d < 280) {
      const bell = Math.exp(-((d / 130) ** 2));
      const depth = 0.5 + 0.4 * smoothstep(350, 950, Math.abs(x));
      h -= bell * depth * Math.max(0, h - 14);
    }
    return Math.max(4, h);
  };

  const coastCut = (x: number, z: number, h: number): number => {
    const ax = Math.abs(x);
    if (ax < BEACH_HALF - 20) return h;
    const s = z - coastZ(x);
    // perto da água a terra sobe devagar (faixa do costão, onde passa a
    // estrada) e depois íngreme; no mar, desce até o fundo
    const lim = s <= 0 ? 1.2 + s * 1.7 : s <= 90 ? 1.2 + s * 0.34 : 31.8 + (s - 90) * 1.5;
    const cut = s >= 0 ? Math.min(h, lim) : Math.max(SEA_FLOOR, Math.min(h, lim));
    // entrada suave junto da praia (a areia cobre até |x| = PRAIA.half)
    const w = smoothstep(BEACH_HALF - 20, BEACH_HALF + 20, ax);
    return h + (cut - h) * w;
  };

  const pedra = (x: number, z: number): number => {
    const P = PEDRA_DO_FAROL;
    const d = Math.hypot((x - P.x) / P.r, (z - P.z) / (P.r * 0.92));
    if (d >= 1) return -Infinity;
    // domo de granito: laterais íngremes, topo arredondado, levemente torto
    const k = 1 - d * d;
    return P.h * Math.pow(k, 0.42) + 6 * n2(x / 40, z / 40) - 4;
  };

  const natural0 = (x: number, z: number): number => {
    // morro antigo perto da cidade, relevo novo longe; mistura na faixa CORE.blend
    const dc = rectDist(x, z, CORE);
    const old = dc < CORE.blend ? hill(x, z) : 0;
    let h = dc <= 0 ? old : dc >= CORE.blend ? regional(x, z) : old + (regional(x, z) - old) * smoothstep(0, CORE.blend, dc);
    for (const d of DISTRICTS) {
      const dd = rectDist(x, z, d);
      if (dd >= d.margin) continue;
      const w = 1 - smoothstep(0, d.margin, dd);
      const y = districtY(d, Math.min(d.z1, Math.max(d.z0, z))) - 0.35;
      h = h + (y - h) * w;
    }
    h = aeroDriveCut(x, z, h);
    h = westPlain(x, z, h);
    // bacia da Lagoa das Garças: o chão do parque desce até a margem e o fundo
    // fica `depth` m abaixo da água (mais fundo no meio)
    // (o barranco tem a mesma largura em metros em toda a volta)
    const e = lagoaE(x, z);
    if (e < 1.5) {
      const shore = LAGOA.water - LAGOA.shore;
      const bottom = e <= 1 ? shore - LAGOA.depth * (1 - smoothstep(0.35, 1, e)) : shore + (h - shore) * smoothstep(0, LAGOA_BANK, lagoaDist(x, z));
      h = Math.min(h, bottom);
    }
    const dr = coastRoads(x, z);
    if (dr < 220) {
      const w = Math.exp(-((dr / 85) ** 2)) * favelaFade(x, z);
      h -= w * 0.75 * Math.max(0, h - 16);
    }
    h = coastCut(x, z, h);
    // pontas da praia (fora da cidade): o chão encosta na areia na mesma
    // altura (nas bordas dela: z = -4 e |x| = PRAIA.half) e sobe devagar para fora e
    // até a estrada do litoral; assim a borda da areia não aparece
    const ax = Math.abs(x);
    if (ax >= ORLA_HALF_LENGTH && ax < BEACH_HALF + 60 && z < 40) {
      const ground = (z < 0 ? sandHeightAt(z) + 0.03 : SAND_PROFILE.top) + 0.04 * Math.max(0, z + 4);
      const w = (1 - smoothstep(BEACH_HALF + 10, BEACH_HALF + 60, ax)) * (1 - smoothstep(-4, 36, z));
      h += (ground - h) * w;
    }
    return Math.max(h, pedra(x, z));
  };

  /**
   * Comunidades novas (v0.22.0): o morro em volta não sobe mais que ~37° a
   * partir do alto delas (pé + subida + 4 m), senão a borda de fora (onde o
   * relevo dela passa para o do morro) vira um paredão. Só baixa, nunca sobe,
   * e solta aos poucos até CAP_REACH m da borda.
   */
  const natural = (x: number, z: number): number => {
    let h = natural0(x, z);
    for (const c of CAPPED) {
      const d = rectDist(x, z, c.r);
      if (d >= CAP_REACH) continue;
      const foot = natural0(c.foot, Math.min(c.r.z1, Math.max(c.r.z0, z)));
      const cap = foot + c.rise + 4 + 0.75 * d;
      if (h <= cap) continue;
      // (dentro das comunidades da cidade e na beira delas o morro fica como era)
      const fade = favelaFade(x, z);
      if (fade <= 0) continue;
      h -= (h - cap) * (1 - smoothstep(CAP_REACH * 0.6, CAP_REACH, d)) * fade;
    }
    return h;
  };

  const districtAt = (x: number, z: number, margin = 0): DistrictSpec | null =>
    DISTRICTS.find((d) => x >= d.x0 - margin && x <= d.x1 + margin && z >= d.z0 - margin && z <= d.z1 + margin) ?? null;

  const protectedAt = (x: number, z: number) => PROTECTED.some((r) => x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1);

  return { natural, coastZ, districtAt, protectedAt };
}
