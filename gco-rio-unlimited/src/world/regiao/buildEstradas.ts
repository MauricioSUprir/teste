import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Material } from "@babylonjs/core/Materials/material";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { OrlaKit } from "../orla/kit";
import { ORLA_HALF_LENGTH } from "../orla/layout";
import { addWet } from "../../render/weatherMaterials";
import { Geo, type RGBA, type V3 } from "../favela/geo";
import { ROAD_CLASS } from "./plano";
import type { RegionRoad } from "./rede";
import type { Region } from "./regiao";
import { curveRadii } from "./spline";

/**
 * Estradas da região em 3D: asfalto seguindo a curva e a rampa de cada via,
 * calçada com meio-fio nas ruas dos bairros, pintura (faixa amarela no meio,
 * branca nas bordas, tracejada entre as pistas da via expressa), mureta de
 * concreto no canteiro da via expressa, guard-rail onde a beira tem barranco,
 * e o piso dos cruzamentos e da rotatória. Tudo com colisão.
 */

interface Frame {
  x: number;
  z: number;
  y: number;
  /** Direção (unitária) da via. */
  tx: number;
  tz: number;
}

const YELLOW: RGBA = [0.95, 0.72, 0.12, 1];
const WHITE: RGBA = [0.93, 0.93, 0.9, 1];
const UP: V3 = [0, 1, 0];
const CURB = 0.15;
/** Cidade da orla: as vias novas começam na borda dela (lá dentro o asfalto já existe). */
const insideCity = (x: number, z: number, cityEnd: number) => Math.abs(x) < ORLA_HALF_LENGTH && z < cityEnd;

/** Posição, altura e direção da via a uma distância `s` do começo. */
function framer(road: RegionRoad): (s: number) => Frame {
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

/** Ponto deslocado para a direita (+) ou esquerda (-) da via. */
const side = (f: Frame, off: number, dy = 0): V3 => [f.x + f.tz * off, f.y + dy, f.z - f.tx * off];

/** Intervalos [a, b] de uma via que ficam fora dos cortes (cruzamentos e cidade). */
function keptIntervals(L: number, closed: boolean, cuts: Array<[number, number]>): Array<[number, number]> {
  const norm: Array<[number, number]> = [];
  for (const [a, b] of cuts) {
    if (closed && a < 0) {
      norm.push([L + a, L], [0, b]);
    } else if (closed && b > L) {
      norm.push([a, L], [0, b - L]);
    } else norm.push([Math.max(0, a), Math.min(L, b)]);
  }
  norm.sort((p, q) => p[0] - q[0]);
  const out: Array<[number, number]> = [];
  let cur = 0;
  for (const [a, b] of norm) {
    if (a > cur + 0.5) out.push([cur, a]);
    cur = Math.max(cur, b);
  }
  if (cur < L - 0.5) out.push([cur, L]);
  // anel sem corte nenhum: volta inteira
  if (closed && out.length >= 2 && out[0]![0] === 0 && out[out.length - 1]![1] === L) {
    const last = out.pop()!;
    out[0] = [last[0] - L, out[0]![1]];
  }
  return out;
}

/** Fecho convexo (cadeia monótona), mantendo a altura de cada ponto. */
function hull(points: V3[]): V3[] {
  const p = points.slice().sort((a, b) => a[0] - b[0] || a[2] - b[2]);
  if (p.length < 3) return p;
  const cross = (o: V3, a: V3, b: V3) => (a[0] - o[0]) * (b[2] - o[2]) - (a[2] - o[2]) * (b[0] - o[0]);
  const lower: V3[] = [];
  for (const q of p) {
    while (lower.length >= 2 && cross(lower[lower.length - 2]!, lower[lower.length - 1]!, q) <= 0) lower.pop();
    lower.push(q);
  }
  const upper: V3[] = [];
  for (let i = p.length - 1; i >= 0; i--) {
    const q = p[i]!;
    while (upper.length >= 2 && cross(upper[upper.length - 2]!, upper[upper.length - 1]!, q) <= 0) upper.pop();
    upper.push(q);
  }
  return [...lower.slice(0, -1), ...upper.slice(0, -1)];
}

export interface BuiltRoads {
  /** Comprimento total de asfalto (m). */
  length: number;
  meshes: number;
}

export function buildEstradas(kit: OrlaKit, region: Region): BuiltRoads {
  const { scene, textures, collision, layout } = kit;
  const { roads, junctions } = region.net;
  const cityEnd = layout.cityEnd;

  const asphaltMat = textures.surface("asfalto", { tile: 5, env: 0.35, bump: 0.8 });
  addWet(asphaltMat, { puddles: 1, darken: 0.5 });
  // piso dos cruzamentos: o mesmo asfalto, desenhado por cima onde encosta nas vias
  const patchMat = textures.surface("asfalto", { tile: 5, env: 0.35, bump: 0.8 });
  patchMat.zOffset = -1;
  patchMat.zOffsetUnits = -2;
  addWet(patchMat, { puddles: 1, darken: 0.5 });
  const sidewalkMat = textures.surface("calcada", { tile: 2.2, env: 0.45 });
  addWet(sidewalkMat, { puddles: 0.55, darken: 0.62 });
  const concreteMat = textures.surface("concreto", { tile: 3, env: 0.45 });
  addWet(concreteMat, { darken: 0.68 });
  const paintMat = kit.pbr("pintura-estrada", Color3.White(), 0.55);
  paintMat.zOffset = -2;
  paintMat.zOffsetUnits = -4;
  addWet(paintMat, { puddles: 1, darken: 0.8 });
  const railMat = kit.pbr("guard-rail", new Color3(0.7, 0.72, 0.74), 0.35);
  const islandMat = textures.surface("mata", { tile: 4, env: 0.3, tint: new Color3(0.75, 1, 0.6) });
  railMat.metallic = 0.8;

  const asphalt = new Geo();
  const patches = new Geo();
  const walks = new Geo();
  const barrier = new Geo();
  const paint = new Geo();
  const rails = new Geo();
  const island = new Geo();
  let length = 0;

  const frames = roads.map(framer);
  // largura do asfalto em s: alargamento na saída da avenida e afunilamento
  // onde a via passa direto para uma rua mais estreita
  const widthFns = roads.map((road, r) => {
    const tapers: Array<{ s: number; to: number }> = [];
    for (const st of road.stops) {
      const j = junctions[st.j]!;
      if (j.kind !== "passagem") continue;
      for (const m of j.members) {
        if (m.r === r) continue;
        const other = roads[m.r]!;
        const to = other.hw + other.sidewalk;
        if (to < road.hw - 0.3) tapers.push({ s: st.s, to });
      }
    }
    const flare = road.plan.flare;
    return (s: number): number => {
      let w = road.hw;
      if (flare && s < flare.taper) w += flare.extra * (1 - smooth(s / flare.taper));
      for (const t of tapers) {
        const d = Math.abs(s - t.s);
        if (d < 40) w += (t.to - road.hw) * (1 - smooth(d / 40));
      }
      return w;
    };
  });

  roads.forEach((road, r) => {
    const L = road.s[road.s.length - 1]!;
    const f = frames[r]!;
    const width = widthFns[r]!;
    const cls = ROAD_CLASS[road.plan.cls];
    const ring = road.plan.cls === "anel";
    // cortes: cruzamentos (o piso deles é outra malha) e o trecho dentro da cidade
    const cuts: Array<[number, number]> = [];
    for (const st of road.stops) {
      const j = junctions[st.j]!;
      if (j.kind === "cruzamento" && j.trim > 0 && !ring) cuts.push([st.s - j.trim, st.s + j.trim]);
    }
    let cityOut = -1;
    for (let i = 0; i < road.pts.length; i++) if (insideCity(road.pts[i]![0], road.pts[i]![1], cityEnd)) cityOut = i;
    if (cityOut >= 0) {
      // acha a saída exata (a cidade só encosta na ponta inicial das vias)
      let a = road.s[cityOut]!;
      let b = road.s[Math.min(road.pts.length - 1, cityOut + 1)]!;
      for (let it = 0; it < 30; it++) {
        const m = (a + b) / 2;
        const p = f(m);
        if (insideCity(p.x, p.z, cityEnd)) a = m;
        else b = m;
      }
      cuts.push([-1, b]);
    }
    const kept = keptIntervals(L, road.closed, cuts);
    const radii = curveRadii(road.pts, 3);
    const radiusAt = (s: number) => {
      const i = Math.max(0, Math.min(radii.length - 1, Math.round((s / L) * (radii.length - 1))));
      return radii[i]!;
    };

    for (const [a, b] of kept) {
      // amostras: pontas exatas e a cada ~2 m (curvas fechadas ficam lisas)
      const n = Math.max(1, Math.ceil((b - a) / 2));
      const ss = Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);
      const fr = ss.map((s) => {
        const p = f(s);
        // direção pela diferença em volta (lisa nos vértices da linha)
        const p0 = f(s - 1.5);
        const p1 = f(s + 1.5);
        const dx = p1.x - p0.x;
        const dz = p1.z - p0.z;
        const l = Math.hypot(dx, dz) || 1;
        return { ...p, tx: dx / l, tz: dz / l };
      });
      length += b - a;

      for (let i = 0; i < n; i++) {
        const A = fr[i]!;
        const B = fr[i + 1]!;
        const wa = width(ss[i]!);
        const wb = width(ss[i + 1]!);
        // asfalto
        asphalt.quad(side(A, -wa), side(B, -wb), side(B, wb), side(A, wa), UP, [-wa, ss[i]!, -wb, ss[i + 1]!, wb, ss[i + 1]!, wa, ss[i]!]);
        if (road.sidewalk > 0) {
          // calçada dos dois lados, com meio-fio
          for (const sg of [-1, 1]) {
            const i0 = sg * wa;
            const i1 = sg * wb;
            const o0 = sg * (wa + road.sidewalk);
            const o1 = sg * (wb + road.sidewalk);
            walks.quad(side(A, i0, CURB), side(B, i1, CURB), side(B, o1, CURB), side(A, o0, CURB), UP, [0, ss[i]!, 0, ss[i + 1]!, road.sidewalk, ss[i + 1]!, road.sidewalk, ss[i]!]);
            const nIn: V3 = [-sg * A.tz, 0, sg * A.tx];
            walks.quad(side(A, i0, 0), side(B, i1, 0), side(B, i1, CURB), side(A, i0, CURB), nIn, [ss[i]!, 0, ss[i + 1]!, 0, ss[i + 1]!, CURB, ss[i]!, CURB]);
            const nOut: V3 = [sg * A.tz, 0, -sg * A.tx];
            walks.quad(side(A, o0, CURB), side(B, o1, CURB), side(B, o1, -0.45), side(A, o0, -0.45), nOut, [ss[i]!, CURB, ss[i + 1]!, CURB, ss[i + 1]!, -0.45, ss[i]!, -0.45]);
          }
        } else {
          // borda: rampinha até o acostamento de terra (o relevo fica 25 cm abaixo)
          for (const sg of [-1, 1]) {
            const n2: V3 = [sg * A.tz * 0.45, 0.9, -sg * A.tx * 0.45];
            asphalt.quad(side(A, sg * wa), side(B, sg * wb), side(B, sg * (wb + 0.9), -0.38), side(A, sg * (wa + 0.9), -0.38), n2, [sg * wa, ss[i]!, sg * wb, ss[i + 1]!, sg * (wb + 0.9), ss[i + 1]!, sg * (wa + 0.9), ss[i]!]);
          }
        }
      }

      // ---- pintura ----
      const line = (off: number, w: number, color: RGBA, dash: number | null, gap: number, dy = 0.012) => {
        for (let i = 0; i < n; i++) {
          const s0 = ss[i]!;
          const s1 = ss[i + 1]!;
          if (dash) {
            // tracejado: só os trechos dentro de um traço
            const ph0 = ((s0 % (dash + gap)) + dash + gap) % (dash + gap);
            const ph1 = ph0 + (s1 - s0);
            if (ph0 >= dash && ph1 < dash + gap) continue;
          }
          const A = fr[i]!;
          const B = fr[i + 1]!;
          paint.quad(side(A, off - w, dy), side(B, off - w, dy), side(B, off + w, dy), side(A, off + w, dy), UP, [0, 0, 0, 1, 1, 1, 1, 0], color);
        }
      };
      // trechos de curva: faixa contínua no meio (proibido ultrapassar)
      const curvy = (s0: number, s1: number) => radiusAt(s0) < 160 || radiusAt(s1) < 160;
      if (road.plan.cls === "estrada" || road.plan.cls === "rua") {
        // faixa central: tracejada nas retas, dupla contínua nas curvas
        for (let i = 0; i < n; i++) {
          const s0 = ss[i]!;
          const s1 = ss[i + 1]!;
          const A = fr[i]!;
          const B = fr[i + 1]!;
          if (road.plan.oneWay) break;
          if (curvy(s0, s1) && road.plan.cls === "estrada") {
            for (const o of [-0.12, 0.12]) paint.quad(side(A, o - 0.06, 0.012), side(B, o - 0.06, 0.012), side(B, o + 0.06, 0.012), side(A, o + 0.06, 0.012), UP, [0, 0, 0, 1, 1, 1, 1, 0], YELLOW);
          } else {
            const ph = ((s0 % 10) + 10) % 10;
            if (ph >= 4 && ph + (s1 - s0) < 10) continue;
            paint.quad(side(A, -0.07, 0.012), side(B, -0.07, 0.012), side(B, 0.07, 0.012), side(A, 0.07, 0.012), UP, [0, 0, 0, 1, 1, 1, 1, 0], YELLOW);
          }
        }
        if (road.plan.cls === "estrada") for (const sg of [-1, 1]) line(sg * cls.laneW, 0.07, WHITE, null, 0);
      } else if (road.plan.cls === "expressa") {
        const half = cls.median / 2;
        for (const sg of [-1, 1]) {
          line(sg * (half + 0.15), 0.06, YELLOW, null, 0);
          line(sg * (half + cls.laneW), 0.07, WHITE, 4, 8);
          line(sg * (half + 2 * cls.laneW), 0.08, WHITE, null, 0);
        }
      } else if (ring) {
        for (const sg of [-1, 1]) line(sg * (cls.laneW / 2), 0.08, WHITE, null, 0);
      }

      // ---- mureta de concreto no canteiro da via expressa ----
      if (road.plan.cls === "expressa") {
        const bw = 0.3;
        const tw = 0.1;
        const h = 0.85;
        for (let i = 0; i < n; i++) {
          // não entra no afunilamento das pontas
          if (width(ss[i]!) < road.hw - 0.2 || width(ss[i + 1]!) < road.hw - 0.2) continue;
          const A = fr[i]!;
          const B = fr[i + 1]!;
          for (const sg of [-1, 1]) {
            const nn: V3 = [sg * A.tz * 0.94, 0.33, -sg * A.tx * 0.94];
            barrier.quad(side(A, sg * bw), side(B, sg * bw), side(B, sg * tw, h), side(A, sg * tw, h), nn, [ss[i]!, 0, ss[i + 1]!, 0, ss[i + 1]!, h, ss[i]!, h]);
          }
          barrier.quad(side(A, -tw, h), side(B, -tw, h), side(B, tw, h), side(A, tw, h), UP, [ss[i]!, 0, ss[i + 1]!, 0, ss[i + 1]!, 0.2, ss[i]!, 0.2]);
        }
      }

      const addRail = (idx: number[], sg: number): void => {
        for (let k = 0; k + 1 < idx.length; k++) {
          const i = idx[k]!;
          const A = fr[i]!;
          const B = fr[idx[k + 1]!]!;
          const oa = sg * (width(ss[i]!) + 0.5);
          const ob = sg * (width(ss[idx[k + 1]!]!) + 0.5);
          const nn: V3 = [sg * A.tz, 0, -sg * A.tx];
          // lâmina dupla (frente e verso)
          rails.quad(side(A, oa, 0.45), side(B, ob, 0.45), side(B, ob, 0.8), side(A, oa, 0.8), nn, [ss[i]!, 0, ss[i + 1]!, 0, ss[i + 1]!, 1, ss[i]!, 1]);
          rails.quad(side(A, oa, 0.8), side(B, ob, 0.8), side(B, ob, 0.45), side(A, oa, 0.45), [-nn[0], 0, -nn[2]], [ss[i]!, 1, ss[i + 1]!, 1, ss[i + 1]!, 0, ss[i]!, 0]);
          // poste a cada 2 amostras (~4 m)
          if (k % 2 === 0) {
            const p = side(A, oa + sg * 0.08);
            rails.box(p[0], p[1] - 0.1, p[2], 0.1, 0.95, 0.1, Math.atan2(A.tx, A.tz));
          }
          // colisão: caixa fina ao longo do trecho
          const pa = side(A, oa);
          const pb = side(B, ob);
          const len = Math.hypot(pb[0] - pa[0], pb[2] - pa[2]);
          collision.addBox(new Vector3((pa[0] + pb[0]) / 2, (pa[1] + pb[1]) / 2 + 0.5, (pa[2] + pb[2]) / 2), new Vector3(0.25, 1, len + 0.05), Math.atan2(pb[0] - pa[0], pb[2] - pa[2]));
        }
      };
      // ---- guard-rail onde a beira da estrada dá num barranco ----
      if (road.plan.cls === "estrada" || road.plan.cls === "expressa") {
        for (const sg of [-1, 1]) {
          let run: number[] = [];
          const flush = () => {
            if (run.length >= 3) addRail(run, sg);
            run = [];
          };
          for (let i = 0; i <= n; i++) {
            const A = fr[i]!;
            const w = width(ss[i]!);
            const probe = side(A, sg * (w + 26));
            const drop = A.y - region.terrain.natural(probe[0], probe[2]);
            if (drop > 4) run.push(i);
            else flush();
          }
          flush();
        }
      }
    }
  });

  // ---- piso dos cruzamentos (fecho convexo dos braços até o recuo) ----
  for (const j of junctions) {
    if (j.kind !== "cruzamento" || j.trim <= 0) continue;
    const pts: V3[] = [];
    for (const m of j.members) {
      const road = roads[m.r]!;
      const L = road.s[road.s.length - 1]!;
      const f = frames[m.r]!;
      const w = widthFns[m.r]!;
      const ring = road.plan.cls === "anel";
      const steps = ring ? [0, 0.25, 0.5, 0.75, 1] : [0, 0.5, 1];
      for (const dir of [-1, 1]) {
        if (!road.closed && ((dir < 0 && m.s <= 0.5) || (dir > 0 && m.s >= L - 0.5))) continue;
        for (const k of steps) {
          const s = m.s + dir * k * j.trim;
          const p = f(s);
          const q0 = f(s - 1.5);
          const q1 = f(s + 1.5);
          const l = Math.hypot(q1.x - q0.x, q1.z - q0.z) || 1;
          const fr = { ...p, tx: (q1.x - q0.x) / l, tz: (q1.z - q0.z) / l };
          const ww = w(s);
          pts.push(side(fr, -ww), side(fr, ww));
        }
      }
    }
    const h = hull(pts);
    if (h.length < 3) continue;
    const c: V3 = [j.x, j.y, j.z];
    for (let i = 0; i < h.length; i++) {
      const a = h[i]!;
      const b = h[(i + 1) % h.length]!;
      patches.tri(c, a, b, UP, [c[0], c[2], a[0], a[2], b[0], b[2]]);
    }
  }

  // ---- ilha da rotatória (grama com meio-fio) ----
  const ringIdx = roads.findIndex((r) => r.plan.cls === "anel");
  if (ringIdx >= 0) {
    const road = roads[ringIdx]!;
    const cx = road.pts.reduce((a, p) => a + p[0], 0) / road.pts.length;
    const cz = road.pts.reduce((a, p) => a + p[1], 0) / road.pts.length;
    const r = Math.hypot(road.pts[0]![0] - cx, road.pts[0]![1] - cz) - road.hw;
    const y = road.y[0]! + 0.2;
    const seg = 48;
    for (let i = 0; i < seg; i++) {
      const a0 = (i / seg) * Math.PI * 2;
      const a1 = ((i + 1) / seg) * Math.PI * 2;
      const p0: V3 = [cx + Math.cos(a0) * r, y, cz + Math.sin(a0) * r];
      const p1: V3 = [cx + Math.cos(a1) * r, y, cz + Math.sin(a1) * r];
      island.tri([cx, y, cz], p0, p1, UP, [cx, cz, p0[0], p0[2], p1[0], p1[2]]);
    }
    for (let i = 0; i < seg; i++) {
      const a0 = (i / seg) * Math.PI * 2;
      const a1 = ((i + 1) / seg) * Math.PI * 2;
      const n: V3 = [Math.cos((a0 + a1) / 2), 0, Math.sin((a0 + a1) / 2)];
      island.quad([cx + Math.cos(a0) * r, y, cz + Math.sin(a0) * r], [cx + Math.cos(a1) * r, y, cz + Math.sin(a1) * r], [cx + Math.cos(a1) * r, y - 0.45, cz + Math.sin(a1) * r], [cx + Math.cos(a0) * r, y - 0.45, cz + Math.sin(a0) * r], n, [a0 * r, 0.2, a1 * r, 0.2, a1 * r, -0.25, a0 * r, -0.25]);
    }
  }

  let meshes = 0;
  const add = (g: Geo, name: string, mat: Material, collide: boolean, cast = false): Mesh | null => {
    const m = g.toMesh(name, scene, g === paint);
    if (!m) return null;
    m.material = mat;
    kit.register(m, { cast });
    if (collide) collision.addMesh(m);
    meshes++;
    return m;
  };
  add(asphalt, "estrada-asfalto", asphaltMat, true);
  add(patches, "estrada-cruzamentos", patchMat, true);
  add(walks, "estrada-calcadas", sidewalkMat, true);
  add(barrier, "estrada-mureta", concreteMat, true, true);
  add(paint, "estrada-pintura", paintMat, false);
  add(rails, "estrada-guard-rail", railMat, false, true);
  add(island, "rotatoria-ilha", islandMat, true);
  return { length, meshes };
}

const smooth = (t: number) => {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
};
