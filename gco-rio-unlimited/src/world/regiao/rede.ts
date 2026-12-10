import { smoothstep } from "../../core/math";
import { DISTRICTS, type DistrictSpec, ROAD_CLASS, ROAD_PLANS, ROTATORIA, type RoadPlan, districtY, roadHalfWidth } from "./plano";
import { type P2, roadProfile, sampleAt, smoothLine } from "./spline";
import { type RegionTerrain, communityDistance } from "./terreno";

/**
 * Rede de estradas da região (função pura): linhas suaves das vias, pontos de
 * encontro (cruzamentos, entroncamentos, rotatória), altura de cada via
 * (rampa limitada, presa nos cruzamentos) e o relevo final com os cortes e
 * aterros das estradas.
 */

export interface RoadStop {
  /** Índice do encontro em `junctions`. */
  j: number;
  /** Posição ao longo da via (m). */
  s: number;
}

export interface RegionRoad {
  plan: RoadPlan;
  /** Eixo, a cada ~4 m (fechada: o último ponto é o primeiro). */
  pts: P2[];
  /** Distância acumulada em cada ponto. */
  s: number[];
  /** Altura do asfalto em cada ponto. */
  y: number[];
  /** Meia largura do asfalto (sem calçada). */
  hw: number;
  sidewalk: number;
  closed: boolean;
  district: DistrictSpec | null;
  /** Encontros ao longo da via, em ordem de s. */
  stops: RoadStop[];
}

export interface RegionJunction {
  id: number;
  x: number;
  z: number;
  y: number;
  /** Vias que passam ou terminam aqui. */
  members: Array<{ r: number; s: number }>;
  /** Preso num nó da cidade da orla (avenida ou rua). */
  city: boolean;
  /** Onde as faixas param antes do encontro (m do centro). */
  trim: number;
  /** "passagem": uma via continua na outra (sem curva nem espera). */
  kind: "cruzamento" | "passagem";
}

/** Posição, altura e direção (unitária) da via num ponto. */
export interface Frame {
  x: number;
  z: number;
  y: number;
  tx: number;
  tz: number;
}

/** Posição, altura e direção da via a uma distância `s` do começo. */
export function roadFramer(road: RegionRoad): (s: number) => Frame {
  const { pts, s: S, y: Y } = road;
  const n = pts.length;
  const L = S[n - 1]!;
  return (s: number): Frame => {
    s = road.closed ? ((s % L) + L) % L : Math.max(0, Math.min(L, s));
    let lo = 0;
    let hi = n - 1;
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1;
      if (S[m]! <= s) lo = m;
      else hi = m;
    }
    const t = (s - S[lo]!) / (S[hi]! - S[lo]! || 1);
    const a = pts[lo]!;
    const b = pts[hi]!;
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const l = Math.hypot(dx, dz) || 1;
    return { x: a[0] + dx * t, z: a[1] + dz * t, y: Y[lo]! + (Y[hi]! - Y[lo]!) * t, tx: dx / l, tz: dz / l };
  };
}

export interface RegionNetwork {
  roads: RegionRoad[];
  junctions: RegionJunction[];
  /** Altura do relevo com os cortes e aterros das estradas. */
  height(x: number, z: number): number;
  /** Via mais perto (eixo), até `reach` m. */
  roadAt(x: number, z: number, reach: number): { r: number; d: number; s: number; y: number; side: number } | null;
  /** Folga até a beira (asfalto + calçada) da via mais perto, até 60 m (60 se não houver nenhuma). */
  clearance(x: number, z: number): number;
}

/**
 * Faixa plana além do asfalto/calçada (acostamento de terra) e largura máxima
 * dos taludes (m). A faixa plana é larga de propósito: a malha do relevo tem
 * 10 m entre vértices, e assim o morro nunca passa por cima da beira do asfalto.
 */
export const SHOULDER_FLAT = 11.6;
const BANK_MAX = 70;
const GRID = 32;

const cumulative = (pts: readonly P2[]) => {
  const s = [0];
  for (let i = 1; i < pts.length; i++) s.push(s[i - 1]! + Math.hypot(pts[i]![0] - pts[i - 1]![0], pts[i]![1] - pts[i - 1]![1]));
  return s;
};

/** Ponto mais perto numa linha: distância, posição s, ponto e lado (+ = direita). */
function nearestOn(pts: readonly P2[], s: readonly number[], x: number, z: number) {
  let best = { d: Infinity, s: 0, x: 0, z: 0, side: 1 };
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i]!;
    const b = pts[i + 1]!;
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const l2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / l2));
    const px = a[0] + dx * t;
    const pz = a[1] + dz * t;
    const d = Math.hypot(x - px, z - pz);
    if (d < best.d) best = { d, s: s[i]! + Math.sqrt(l2) * t, x: px, z: pz, side: (x - px) * dz - (z - pz) * dx >= 0 ? 1 : -1 };
  }
  return best;
}

/** Cruzamento de dois trechos (parâmetros t, u em [0, 1]) ou null. */
function segX(a: P2, b: P2, c: P2, d: P2): { t: number; u: number } | null {
  const rx = b[0] - a[0];
  const rz = b[1] - a[1];
  const sx = d[0] - c[0];
  const sz = d[1] - c[1];
  const den = rx * sz - rz * sx;
  if (Math.abs(den) < 1e-9) return null;
  const t = ((c[0] - a[0]) * sz - (c[1] - a[1]) * sx) / den;
  const u = ((c[0] - a[0]) * rz - (c[1] - a[1]) * rx) / den;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? { t, u } : null;
}

export function buildRegionNetwork(terrain: RegionTerrain): RegionNetwork {
  const plans = ROAD_PLANS;
  const byId = new Map(plans.map((p, i) => [p.id, i]));
  const target = (id: string) => {
    const i = byId.get(id);
    if (i === undefined) throw new Error(`via "${id}" não existe`);
    return i;
  };

  // ---- 1) linhas: primeira passada, depois as pontas encostadas na via de destino ----
  const first = plans.map((p) => smoothLine(p.ctrl, 4, p.closed));
  const ctrls = plans.map((p, i) => {
    const c = p.ctrl.slice();
    const snap = (end: RoadPlan["start"], k: number) => {
      if (!end || !("on" in end)) return;
      const t = first[target(end.on)]!;
      const q = nearestOn(t, cumulative(t), c[k]![0], c[k]![1]);
      if (q.d > 8) throw new Error(`ponta de "${p.id}" a ${q.d.toFixed(1)} m de "${end.on}"`);
      c[k] = [q.x, q.z];
    };
    snap(p.start, 0);
    snap(p.end, c.length - 1);
    void i;
    return c;
  });
  const lines = plans.map((p, i) => smoothLine(ctrls[i]!, 4, p.closed));
  const sOf = lines.map(cumulative);

  // ---- 2) encontros: pontas e cruzamentos, juntando os que ficam a menos de 4 m ----
  type Cand = { x: number; z: number; members: Array<{ r: number; s: number }>; city: boolean };
  // numa via fechada o fim é o começo: s perto do comprimento vira 0
  const lenOf = (r: number) => sOf[r]![sOf[r]!.length - 1]!;
  const norm = (r: number, s: number) => (plans[r]!.closed && s > lenOf(r) - 1 ? 0 : s);
  const sameStop = (r: number, a: number, b: number) => {
    const d = Math.abs(a - b);
    return (plans[r]!.closed ? Math.min(d, lenOf(r) - d) : d) < 6;
  };
  const cands: Cand[] = [];
  plans.forEach((p, i) => {
    if (p.closed) return;
    const pts = lines[i]!;
    const len = sOf[i]![sOf[i]!.length - 1]!;
    for (const [end, k, s] of [[p.start, 0, 0], [p.end, pts.length - 1, len]] as const) {
      const P = pts[k]!;
      const members = [{ r: i, s }];
      if (end && "on" in end) {
        const j = target(end.on);
        members.push({ r: j, s: norm(j, nearestOn(lines[j]!, sOf[j]!, P[0], P[1]).s) });
      }
      cands.push({ x: P[0], z: P[1], members, city: !!end && "city" in end });
    }
  });
  for (let i = 0; i < lines.length; i++) {
    for (let j = i + 1; j < lines.length; j++) {
      const A = lines[i]!;
      const B = lines[j]!;
      for (let a = 0; a + 1 < A.length; a++) {
        const a0 = A[a]!;
        const a1 = A[a + 1]!;
        for (let b = 0; b + 1 < B.length; b++) {
          const b0 = B[b]!;
          const b1 = B[b + 1]!;
          // caixa rápida
          if (Math.max(a0[0], a1[0]) < Math.min(b0[0], b1[0]) || Math.max(b0[0], b1[0]) < Math.min(a0[0], a1[0])) continue;
          if (Math.max(a0[1], a1[1]) < Math.min(b0[1], b1[1]) || Math.max(b0[1], b1[1]) < Math.min(a0[1], a1[1])) continue;
          const x = segX(a0, a1, b0, b1);
          if (!x) continue;
          cands.push({
            x: a0[0] + (a1[0] - a0[0]) * x.t,
            z: a0[1] + (a1[1] - a0[1]) * x.t,
            members: [
              { r: i, s: norm(i, sOf[i]![a]! + (sOf[i]![a + 1]! - sOf[i]![a]!) * x.t) },
              { r: j, s: norm(j, sOf[j]![b]! + (sOf[j]![b + 1]! - sOf[j]![b]!) * x.u) },
            ],
            city: false,
          });
        }
      }
    }
  }
  const merged: Cand[] = [];
  for (const c of cands) {
    const m = merged.find((o) => Math.hypot(o.x - c.x, o.z - c.z) < 4);
    if (!m) {
      merged.push({ ...c, members: c.members.slice() });
      continue;
    }
    m.city ||= c.city;
    for (const mem of c.members) {
      if (!m.members.some((o) => o.r === mem.r && sameStop(mem.r, o.s, mem.s))) m.members.push(mem);
    }
  }

  // ---- 3) altura dos encontros ----
  const ringIdx = plans.findIndex((p) => p.cls === "anel");
  let ringY = 0;
  if (ringIdx >= 0) {
    let n = 0;
    for (let a = 0; a < 12; a++) {
      for (const r of [0, 20, 40]) {
        ringY += terrain.natural(ROTATORIA.x + r * Math.cos(a), ROTATORIA.z + r * Math.sin(a));
        n++;
      }
    }
    ringY /= n;
  }
  const districtOf = (p: RoadPlan) => (p.district ? DISTRICTS.find((d) => d.id === p.district)! : null);
  /** A via passa pelo encontro (não termina nele). */
  const through = (m: { r: number; s: number }) => !plans[m.r]!.closed && m.s > 1 && m.s < sOf[m.r]![sOf[m.r]!.length - 1]! - 1;
  /**
   * Encontro "solto" (v0.13.0): uma estrada passa por ele e as outras só
   * chegam (acessos). A altura dele é a da estrada que passa, calculada antes
   * sem ele: um acesso novo não entorta o perfil da via expressa nem o do
   * Mirante (que já sobem no limite da rampa).
   */
  const softOf = new Map<number, number>();
  const junctions: RegionJunction[] = merged.map((c, id) => {
    let y: number;
    const dist = c.members.map((m) => districtOf(plans[m.r]!)).find((d) => d);
    const main = c.members.filter(through);
    if (c.city) y = 0;
    else if (dist) y = districtY(dist, c.z);
    else if (c.members.some((m) => m.r === ringIdx)) y = ringY;
    else if (main.length === 1) {
      softOf.set(id, main[0]!.r);
      y = NaN; // preenchida no passo 4, com o perfil da estrada que passa
    } else {
      let sum = 0;
      let n = 0;
      for (let a = 0; a < 8; a++) {
        for (const r of [0, 12, 24]) {
          sum += terrain.natural(c.x + r * Math.cos(a), c.z + r * Math.sin(a));
          n++;
        }
      }
      y = sum / n;
    }
    const widest = Math.max(...c.members.map((m) => roadHalfWidth(plans[m.r]!.cls) + ROAD_CLASS[plans[m.r]!.cls].sidewalk));
    const ends = c.members.filter((m) => !plans[m.r]!.closed && (m.s < 1 || m.s > sOf[m.r]![sOf[m.r]!.length - 1]! - 1));
    // uma via termina onde outra começa, quase em linha reta: passagem
    let kind: RegionJunction["kind"] = "cruzamento";
    if (c.members.length === 2 && ends.length === 2 && !c.city) {
      const dir = (m: { r: number; s: number }) => {
        const pts = lines[m.r]!;
        const atStart = m.s < 1;
        const a = atStart ? pts[0]! : pts[pts.length - 1]!;
        const b = atStart ? pts[2]! : pts[pts.length - 3]!;
        const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        return [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
      };
      const d0 = dir(ends[0]!);
      const d1 = dir(ends[1]!);
      if (d0[0]! * d1[0]! + d0[1]! * d1[1]! < -0.9) kind = "passagem";
    }
    return { id, x: c.x, z: c.z, y, members: c.members, city: c.city, trim: kind === "passagem" ? 0 : widest + 2.5, kind };
  });

  // ---- 4) perfis das vias ----
  // primeiro as estradas que passam pelos encontros soltos (sem eles), depois
  // a altura desses encontros, e por fim as outras vias, presas em todos
  const main = new Set(softOf.values());
  const built = new Map<number, RegionRoad>();
  const profileOf = (p: RoadPlan, i: number): RegionRoad => {
    const cls = ROAD_CLASS[p.cls];
    const district = districtOf(p);
    const stops: RoadStop[] = [];
    junctions.forEach((j) => {
      for (const m of j.members) if (m.r === i) stops.push({ j: j.id, s: m.s });
    });
    stops.sort((a, b) => a.s - b.s);
    // ponto exato de cada encontro na linha (a altura presa cai em cima dele)
    const pts: P2[] = [];
    const s: number[] = [];
    let next = 0;
    lines[i]!.forEach((q, k) => {
      const sk = sOf[i]![k]!;
      while (next < stops.length && stops[next]!.s < sk - 0.3) {
        const st = stops[next++]!;
        if (k > 0 && st.s > s[s.length - 1]! + 0.3) {
          const a = lines[i]![k - 1]!;
          const t = (st.s - sOf[i]![k - 1]!) / (sk - sOf[i]![k - 1]! || 1);
          pts.push([a[0] + (q[0] - a[0]) * t, a[1] + (q[1] - a[1]) * t]);
          s.push(st.s);
        }
      }
      while (next < stops.length && Math.abs(stops[next]!.s - sk) <= 0.3) next++;
      pts.push(q);
      s.push(sk);
    });
    let y: number[];
    if (district) y = pts.map((q) => districtY(district, q[1]));
    else if (p.cls === "anel") y = pts.map(() => ringY);
    else {
      const ground = pts.map((q) => terrain.natural(q[0], q[1]));
      const pins = stops
        .filter((st) => Number.isFinite(junctions[st.j]!.y))
        .map((st) => {
          let k = 0;
          while (k + 1 < s.length && s[k + 1]! <= st.s) k++;
          if (k + 1 < s.length && st.s - s[k]! > s[k + 1]! - st.s) k++;
          return { i: k, y: junctions[st.j]!.y };
        });
      y = roadProfile(ground, s, { window: p.cls === "expressa" ? 160 : 70, maxGrade: p.maxGrade ?? cls.maxGrade, pins, min: 1.2 });
      // pontas presas: a cidade fica em 0 (o mínimo acima não vale ali)
      for (const pin of pins) y[pin.i] = pin.y;
    }
    return { plan: p, pts, s, y, hw: roadHalfWidth(p.cls), sidewalk: cls.sidewalk, closed: !!p.closed, district, stops };
  };
  plans.forEach((p, i) => {
    if (main.has(i)) built.set(i, profileOf(p, i));
  });
  for (const [id, r] of softOf) {
    const j = junctions[id]!;
    const road = built.get(r)!;
    j.y = sampleAt(road.s, road.y, j.members.find((m) => m.r === r)!.s);
  }
  const roads: RegionRoad[] = plans.map((p, i) => built.get(i) ?? profileOf(p, i));

  // ---- 5) relevo final: corte e aterro em volta de cada via ----
  // grade de trechos: cada célula lista os trechos que podem influir nela
  const cells = new Map<number, Array<{ r: number; k: number }>>();
  const key = (cx: number, cz: number) => cx * 4096 + cz;
  roads.forEach((road, r) => {
    const reach = road.hw + road.sidewalk + SHOULDER_FLAT + BANK_MAX;
    for (let k = 0; k + 1 < road.pts.length; k++) {
      const a = road.pts[k]!;
      const b = road.pts[k + 1]!;
      const x0 = Math.floor((Math.min(a[0], b[0]) - reach) / GRID);
      const x1 = Math.floor((Math.max(a[0], b[0]) + reach) / GRID);
      const z0 = Math.floor((Math.min(a[1], b[1]) - reach) / GRID);
      const z1 = Math.floor((Math.max(a[1], b[1]) + reach) / GRID);
      for (let cx = x0; cx <= x1; cx++) {
        for (let cz = z0; cz <= z1; cz++) {
          const id = key(cx, cz);
          const l = cells.get(id);
          if (l) l.push({ r, k });
          else cells.set(id, [{ r, k }]);
        }
      }
    }
  });

  /**
   * Distância até cada via perto do ponto: a menor por via e por nível. Uma
   * estrada que passa duas vezes perto (os cotovelos do Mirante) conta uma
   * vez em cada altura; com só o trecho mais perto, o relevo entre os dois
   * níveis saltava de um para o outro (terraço plano e paredão de 30 m).
   */
  const near = (x: number, z: number, reach: number) => {
    const list = cells.get(key(Math.floor(x / GRID), Math.floor(z / GRID)));
    const best: Array<[number, { d: number; s: number; side: number; y: number }]> = [];
    if (!list) return best;
    for (const { r, k } of list) {
      const road = roads[r]!;
      const a = road.pts[k]!;
      const b = road.pts[k + 1]!;
      const dx = b[0] - a[0];
      const dz = b[1] - a[1];
      const l2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / l2));
      const px = a[0] + dx * t;
      const pz = a[1] + dz * t;
      const d = Math.hypot(x - px, z - pz);
      if (d > reach) continue;
      const sq = road.s[k]! + Math.sqrt(l2) * t;
      const y = road.y[k]! + (road.y[k + 1]! - road.y[k]!) * t;
      const hit = { d, s: sq, side: (x - px) * dz - (z - pz) * dx >= 0 ? 1 : -1, y };
      // mesmo nível da mesma via (até 2,5 m de diferença): fica o mais perto
      const cur = best.find(([br, q]) => br === r && Math.abs(q.y - y) < 2.5);
      if (!cur) best.push([r, hit]);
      else if (d < cur[1].d) cur[1] = hit;
    }
    return best;
  };

  /**
   * Altura dentro da faixa plana de uma ou mais vias (`e` < 0: quanto mais
   * negativo, mais para dentro; até -SHOULDER_FLAT é a beira da calçada).
   * No asfalto ou na calçada vale a via (a mais "por dentro", se houver duas).
   * No acostamento de duas ruas em alturas diferentes as duas se misturam, com
   * peso que vai a zero na borda da faixa de cada uma: antes valia só a mais
   * "por dentro" e o relevo dava um degrau de até 1,6 m onde as faixas se
   * encontravam (no meio do pátio da Borracharia do Zeca, v0.35.0).
   */
  const flatHeight = (flats: ReadonlyArray<{ y: number; e: number }>): number => {
    let best = flats[0]!;
    for (const f of flats) if (f.e < best.e) best = f;
    if (flats.length === 1 || best.e <= -SHOULDER_FLAT) return best.y;
    let w = 0;
    let y = 0;
    for (const f of flats) {
      const k = smoothstep(0, SHOULDER_FLAT, -f.e) / (SHOULDER_FLAT + f.e + 0.05);
      w += k;
      y += k * f.y;
    }
    return w > 0 ? y / w : best.y;
  };

  const height = (x: number, z: number): number => {
    const h0 = terrain.natural(x, z);
    if (terrain.protectedAt(x, z)) return h0;
    const hits = near(x, z, 200);
    if (!hits.length) return h0;
    const flats: Array<{ y: number; e: number }> = [];
    let wSum = 0;
    let ySum = 0;
    let keep = 1;
    let near0 = Infinity;
    for (const [r, q] of hits) {
      const road = roads[r]!;
      const yr = sampleAt(road.s, road.y, q.s) - 0.25;
      const edge = q.d - (road.hw + road.sidewalk + SHOULDER_FLAT);
      if (edge <= 0) {
        flats.push({ y: yr, e: edge });
        continue;
      }
      // talude de ~1:1,8 (corte ou aterro), entre 3 e 70 m de largura
      const bank = Math.min(BANK_MAX, Math.max(3, Math.abs(h0 - yr) * 1.8));
      if (edge >= bank) continue;
      const a = 1 - smoothstep(0, bank, edge);
      // a via mais perto manda perto da beira da sua faixa plana (peso ~1/distância):
      // o relevo encosta nela sem degrau, e entre dois níveis vira uma encosta só
      const w = a / (edge + 0.05);
      near0 = Math.min(near0, edge);
      wSum += w;
      ySum += w * yr;
      // alcance somado das vias (entre dois níveis, o morro natural quase não entra)
      keep *= 1 - a;
    }
    if (flats.length) return flatHeight(flats);
    if (wSum <= 0) return h0;
    const h = h0 + (ySum / wSum - h0) * (1 - keep);
    // Perto de uma comunidade (morro natural, sem corte) o talude se espalha por
    // todo o vão entre a borda dela e a faixa plana da via: sem paredão na divisa.
    const dc = communityDistance(x, z);
    if (dc >= 80) return h;
    const g = dc / (dc + near0);
    return h0 + (h - h0) * (g + (1 - g) * smoothstep(40, 80, dc));
  };

  const roadAt = (x: number, z: number, reach: number) => {
    let best: { r: number; d: number; s: number; y: number; side: number } | null = null;
    for (const [r, q] of near(x, z, reach)) {
      if (!best || q.d < best.d) best = { r, d: q.d, s: q.s, y: sampleAt(roads[r]!.s, roads[r]!.y, q.s), side: q.side };
    }
    return best;
  };

  const clearance = (x: number, z: number): number => {
    let c = 60;
    for (const [r, q] of near(x, z, 60)) c = Math.min(c, q.d - roads[r]!.hw - roads[r]!.sidewalk);
    return c;
  };

  return { roads, junctions, height, roadAt, clearance };
}
