import type { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { forwardOf } from "./build";
import { type Basis, type BodyData, GeoBuilder, type RGB, type Skin, type V3, dirMesh, lerp, radialProfile, segAngle, toLocal, toMesh } from "./shapes";

/**
 * Acessórios (v0.18.0): bonés, chapéus, capacete, quepe, óculos, mochilas,
 * bolsa, corrente e as faixas refletivas do colete. Feitos por código no
 * espaço da malha do corpo, medidos no próprio corpo (cabeça, olhos, costas,
 * quadril) e presos com peso 1 a um osso (cabeça, pescoço, tronco, quadril):
 * acompanham a animação sem nenhum custo de CPU. Todos os acessórios de uma
 * pessoa viram uma malha só, com cor por vértice (uma chamada de desenho).
 */

export type AccessoryKind =
  | "bone"
  | "bone-tras"
  | "bone-reto"
  | "chapeu"
  | "capacete"
  | "quepe"
  | "oculos-sol"
  | "oculos"
  | "mochila"
  | "mochila-termica"
  | "bolsa"
  | "corrente"
  | "faixa";
export const ACCESSORY_KINDS: readonly AccessoryKind[] = ["bone", "bone-tras", "bone-reto", "chapeu", "capacete", "quepe", "oculos-sol", "oculos", "mochila", "mochila-termica", "bolsa", "corrente", "faixa"];
/** Acessórios que cobrem o alto da cabeça (o cabelo vira raspado por baixo). */
export const HATS: ReadonlySet<AccessoryKind> = new Set(["bone", "bone-tras", "bone-reto", "chapeu", "capacete", "quepe"]);

export interface Accessory {
  kind: AccessoryKind;
  color: RGB;
}

type Joints = { get(name: string): V3 | undefined };

/** Medidas do corpo usadas para encaixar os acessórios (espaço da malha). */
export interface BodyFrame {
  basis: Basis;
  bone: (name: string) => number;
  /** Crânio (acima das sobrancelhas): centro, topo e meios eixos na base do chapéu. */
  skull: { lx: number; lz: number; top: number; base: number; rx: number; rz: number; ry: number };
  /** Olhos: altura do centro, frente (z local), meia distância entre os centros, largura da cabeça ali. */
  eyes: { y: number; front: number; half: number; headHalf: number; headBack: number };
  /** Pescoço: base (altura), raio lateral e frontal. */
  neck: { y: number; rx: number; rz: number };
  /** Costas e peito na altura do tronco; alto dos ombros. */
  back: { y0: number; y1: number; z: number; chestZ: number; shoulderY: number; halfW: number };
  /** Quadril: altura e meia largura. */
  hip: { y: number; halfW: number };
  /** Contorno do tronco (para as faixas do colete), por altura. */
  torso: (y: number, segs: number) => number[];
  wind: 1 | -1;
}

export interface FrameInput {
  body: BodyData;
  dominant: readonly string[];
  joints: Joints;
  wind: 1 | -1;
  /** Posições dos olhos e das sobrancelhas (mesmo espaço do corpo), se houver. */
  eyes?: ArrayLike<number> | null;
  brows?: ArrayLike<number> | null;
}

const TORSO = new Set(["spine_01", "spine_02", "spine_03", "pelvis", "clavicle_l", "clavicle_r"]);

export function measureFrame(inp: FrameInput): BodyFrame {
  const { body: d, dominant: dom, joints: j } = inp;
  const J = (n: string): V3 => j.get(n) ?? { x: 0, y: 0, z: 0 };
  const map = new Map(d.bones.map((b, i) => [b, i]));
  const bone = (n: string) => map.get(n) ?? 0;
  const tl = J("thigh_l");
  const tr = J("thigh_r");
  const [fx, fz] = forwardOf(j);
  const basis: Basis = { cx: (tl.x + tr.x) / 2, cz: (tl.z + tr.z) / 2, fx, fz };
  const p = d.pos;
  const nv = p.length / 3;
  const local = (i: number) => toLocal(basis, p[i * 3]!, p[i * 3 + 2]!);
  // olhos e sobrancelhas (malhas próprias); sem elas, estimados pela cabeça
  const bbox = (a: ArrayLike<number> | null | undefined) => {
    if (!a || a.length < 3) return null;
    let x0 = Infinity;
    let x1 = -Infinity;
    let y0 = Infinity;
    let y1 = -Infinity;
    let z1 = -Infinity;
    for (let i = 0; i < a.length; i += 3) {
      const [lx, lz] = toLocal(basis, a[i]!, a[i + 2]!);
      x0 = Math.min(x0, lx);
      x1 = Math.max(x1, lx);
      y0 = Math.min(y0, a[i + 1]!);
      y1 = Math.max(y1, a[i + 1]!);
      z1 = Math.max(z1, lz);
    }
    return { x0, x1, y0, y1, z1 };
  };
  let headTop = -Infinity;
  let headLow = Infinity;
  for (let i = 0; i < nv; i++) {
    if (dom[i] !== "Head") continue;
    headTop = Math.max(headTop, p[i * 3 + 1]!);
    headLow = Math.min(headLow, p[i * 3 + 1]!);
  }
  const eb = bbox(inp.eyes);
  const bb = bbox(inp.brows);
  const eyeY = eb ? (eb.y0 + eb.y1) / 2 : lerp(headLow, headTop, 0.55);
  const browTop = bb ? bb.y1 : eyeY + 0.025;
  // crânio: vértices da cabeça acima das sobrancelhas
  const base = browTop + 0.006;
  let sx0 = Infinity;
  let sx1 = -Infinity;
  let sz0 = Infinity;
  let sz1 = -Infinity;
  for (let i = 0; i < nv; i++) {
    if (dom[i] !== "Head" || p[i * 3 + 1]! < base) continue;
    const [lx, lz] = local(i);
    sx0 = Math.min(sx0, lx);
    sx1 = Math.max(sx1, lx);
    sz0 = Math.min(sz0, lz);
    sz1 = Math.max(sz1, lz);
  }
  const slx = (sx0 + sx1) / 2;
  const slz = (sz0 + sz1) / 2;
  const ry = headTop - base + 0.016;
  let rx0 = (sx1 - sx0) / 2;
  let rz0 = (sz1 - sz0) / 2;
  // o domo do chapéu (meio elipsoide) tem que conter o crânio inteiro
  let s2 = 1;
  for (let i = 0; i < nv; i++) {
    if (dom[i] !== "Head" || p[i * 3 + 1]! < base) continue;
    const [lx, lz] = local(i);
    const h = (p[i * 3 + 1]! - base) / ry;
    if (h > 0.97) continue;
    const q = ((lx - slx) / rx0) ** 2 + ((lz - slz) / rz0) ** 2;
    s2 = Math.max(s2, q / (1 - h * h));
  }
  rx0 = rx0 * Math.sqrt(s2) + 0.009;
  rz0 = rz0 * Math.sqrt(s2) + 0.009;
  // largura e fundo da cabeça na altura dos olhos (hastes dos óculos)
  let hx = 0;
  let hz0 = Infinity;
  for (let i = 0; i < nv; i++) {
    if (dom[i] !== "Head" || Math.abs(p[i * 3 + 1]! - eyeY) > 0.015) continue;
    const [lx, lz] = local(i);
    hx = Math.max(hx, Math.abs(lx - slx));
    hz0 = Math.min(hz0, lz);
  }
  let faceFront = -Infinity;
  for (let i = 0; i < nv; i++) {
    if (dom[i] !== "Head" || Math.abs(p[i * 3 + 1]! - eyeY) > 0.02) continue;
    const [lx, lz] = local(i);
    if (Math.abs(lx - slx) < 0.045) faceFront = Math.max(faceFront, lz);
  }
  const eyeFront = Math.max(eb ? eb.z1 : faceFront - 0.02, bb ? bb.z1 - 0.004 : -Infinity);
  const eyeHalf = eb ? Math.max(0.026, (eb.x1 - eb.x0) / 2 - 0.016) : 0.032;
  // pescoço
  const neckJ = J("neck_01");
  const neckY = neckJ.y - 0.01;
  const neckProf = radialProfile(d, dom, (b) => b === "neck_01", basis, neckY, 0.02, 16, 0.06);
  const nx = Math.max(neckProf[0]!, neckProf[8]!);
  const nz = Math.max(neckProf[4]!, neckProf[12]!);
  // costas, peito e ombros
  const s2y = J("spine_02").y;
  const s3y = J("spine_03").y;
  let backZ = Infinity;
  let chestZ = -Infinity;
  let halfW = 0;
  for (let i = 0; i < nv; i++) {
    const y = p[i * 3 + 1]!;
    if (!TORSO.has(dom[i]!) || y < s2y - 0.05 || y > s3y + 0.08) continue;
    const [lx, lz] = local(i);
    if (Math.abs(lx) < 0.12) {
      backZ = Math.min(backZ, lz);
      chestZ = Math.max(chestZ, lz);
    }
    halfW = Math.max(halfW, Math.abs(lx));
  }
  let shoulderY = s3y + 0.1;
  for (let i = 0; i < nv; i++) {
    if (!TORSO.has(dom[i]!)) continue;
    const [lx] = local(i);
    if (Math.abs(Math.abs(lx) - 0.09) < 0.025) shoulderY = Math.max(shoulderY, p[i * 3 + 1]!);
  }
  if (shoulderY > neckY + 0.06) shoulderY = neckY + 0.02;
  const pelvisY = J("pelvis").y;
  let hipW = 0.15;
  for (let i = 0; i < nv; i++) {
    if (!(dom[i] === "pelvis" || dom[i]!.startsWith("thigh_")) || Math.abs(p[i * 3 + 1]! - pelvisY) > 0.04) continue;
    hipW = Math.max(hipW, Math.abs(local(i)[0]));
  }
  return {
    basis,
    bone,
    skull: { lx: slx, lz: slz, top: headTop, base, rx: rx0, rz: rz0, ry },
    eyes: { y: eyeY, front: eyeFront, half: eyeHalf, headHalf: hx, headBack: hz0 },
    neck: { y: neckY, rx: nx, rz: nz },
    back: { y0: s2y - 0.02, y1: s3y + 0.06, z: backZ, chestZ, shoulderY, halfW },
    hip: { y: pelvisY, halfW: hipW },
    torso: (y, segs) => radialProfile(d, dom, (b) => TORSO.has(b), basis, y, 0.025, segs, 0.15),
    wind: inp.wind,
  };
}

/** Cor um pouco mais escura (abas, faixas, detalhes). */
const shade = (c: RGB, k: number): RGB => [c[0] * k, c[1] * k, c[2] * k];
const BLACK: RGB = [0.05, 0.05, 0.06];

/** Monta todos os acessórios de uma pessoa numa malha só (cor por vértice). */
export function buildAccessories(list: readonly Accessory[], F: BodyFrame): VertexData {
  const g = new GeoBuilder(F.wind, true);
  for (const a of list) addAccessory(g, a, F);
  return g.toVertexData();
}

function addAccessory(g: GeoBuilder, a: Accessory, F: BodyFrame): void {
  const B = F.basis;
  const S = F.skull;
  const head: Skin = [[F.bone("Head"), 1]];
  const up = { x: 0, y: 1, z: 0 };
  const P = (lx: number, y: number, lz: number) => toMesh(B, lx, y, lz);
  const ax = dirMesh(B, 1, 0, 0);
  const az = dirMesh(B, 0, 0, 1);
  /** Meio elipsoide (domo) com a base na altura `y0`. */
  const dome = (rx: number, ry: number, rz: number, y0: number, skin: Skin, c: RGB, lz = S.lz) => {
    const segs = 18;
    const rings = 6;
    const rows: number[][] = [];
    for (let r = 0; r <= rings; r++) {
      const phi = (r / rings) * (Math.PI / 2) * 0.999;
      const row: number[] = [];
      for (let k = 0; k < segs; k++) {
        const t = segAngle(k, segs);
        const x = Math.cos(phi) * Math.cos(t);
        const z = Math.cos(phi) * Math.sin(t);
        const y = Math.sin(phi);
        row.push(g.vert(P(S.lx + x * rx, y0 + y * ry, lz + z * rz), dirMesh(B, x / rx, y / ry, z / rz), skin, c));
      }
      rows.push(row);
    }
    g.strips(rows, true);
  };
  /** Aba (anel achatado de espessura `th`): de `t0` a `t1` em volta; `ext(t)` = quanto sai; `drop(t)` = quanto desce na ponta. */
  const brim = (rx: number, rz: number, y0: number, t0: number, t1: number, ext: (t: number) => number, drop: (t: number) => number, th: number, skin: Skin, c: RGB, lz = S.lz) => {
    const segs = 20;
    const topIn: number[] = [];
    const topOut: number[] = [];
    const botIn: number[] = [];
    const botOut: number[] = [];
    const edgeT: number[] = [];
    const edgeB: number[] = [];
    for (let k = 0; k <= segs; k++) {
      const t = lerp(t0, t1, k / segs);
      const ct = Math.cos(t);
      const st = Math.sin(t);
      const e = ext(t);
      const dy = drop(t);
      const pi = P(S.lx + ct * rx * 0.96, y0, lz + st * rz * 0.96);
      const po = P(S.lx + ct * (rx + e), y0 - dy, lz + st * (rz + e));
      topIn.push(g.vert(pi, up, skin, c));
      topOut.push(g.vert(po, up, skin, c));
      botIn.push(g.vert({ ...pi, y: pi.y - th }, { x: 0, y: -1, z: 0 }, skin, shade(c, 0.8)));
      botOut.push(g.vert({ ...po, y: po.y - th }, { x: 0, y: -1, z: 0 }, skin, shade(c, 0.8)));
      const n = dirMesh(B, ct, 0, st);
      edgeT.push(g.vert(po, n, skin, c));
      edgeB.push(g.vert({ ...po, y: po.y - th }, n, skin, c));
    }
    g.strips([topIn, topOut], false);
    g.strips([botIn, botOut], false);
    g.strips([edgeT, edgeB], false);
  };
  /** Faixa em volta (tronco de cone aberto) entre duas alturas. */
  const band = (rx0: number, rz0: number, y0: number, rx1: number, rz1: number, y1: number, skin: Skin, c: RGB, lz = S.lz) => {
    const segs = 18;
    const rows: number[][] = [[], []];
    for (let k = 0; k < segs; k++) {
      const t = segAngle(k, segs);
      const n = dirMesh(B, Math.cos(t), 0, Math.sin(t));
      rows[0]!.push(g.vert(P(S.lx + Math.cos(t) * rx0, y0, lz + Math.sin(t) * rz0), n, skin, c));
      rows[1]!.push(g.vert(P(S.lx + Math.cos(t) * rx1, y1, lz + Math.sin(t) * rz1), n, skin, c));
    }
    g.strips(rows, true);
  };
  /** Tampa elíptica plana (virada para cima). */
  const cap = (rx: number, rz: number, y: number, skin: Skin, c: RGB, lz = S.lz) => {
    const segs = 18;
    const center = g.vert(P(S.lx, y, lz), up, skin, c);
    const ring: number[] = [];
    for (let k = 0; k < segs; k++) {
      const t = segAngle(k, segs);
      ring.push(g.vert(P(S.lx + Math.cos(t) * rx, y, lz + Math.sin(t) * rz), up, skin, c));
    }
    for (let k = 0; k < segs; k++) g.tri(center, ring[k]!, ring[(k + 1) % segs]!);
  };
  const front = Math.PI / 2;
  const c = a.color;
  switch (a.kind) {
    case "bone":
    case "bone-tras":
    case "bone-reto": {
      const dir = a.kind === "bone-tras" ? -front : front;
      dome(S.rx, S.ry, S.rz, S.base - 0.004, head, c);
      const straight = a.kind === "bone-reto";
      const reach = straight ? 0.085 : 0.075;
      brim(
        S.rx,
        S.rz,
        S.base - 0.002,
        dir - 1.25,
        dir + 1.25,
        (t) => reach * Math.max(0, Math.cos(t - dir)) ** 0.6,
        (t) => (straight ? 0 : 0.014 * Math.max(0, Math.cos(t - dir))),
        0.006,
        head,
        straight ? shade(c, 0.85) : c,
      );
      // botão no alto
      g.box(P(S.lx, S.base - 0.004 + S.ry + 0.002, S.lz), ax, up, az, 0.008, 0.004, 0.008, head, shade(c, 0.8));
      break;
    }
    case "chapeu": {
      const y0 = S.base - 0.006;
      const h = S.ry * 0.82;
      band(S.rx + 0.004, S.rz + 0.004, y0, S.rx - 0.008, S.rz - 0.008, y0 + h, head, c);
      // fita escura na base da copa
      band(S.rx + 0.007, S.rz + 0.007, y0 + 0.004, S.rx + 0.005, S.rz + 0.005, y0 + 0.026, head, shade(c, 0.35));
      cap(S.rx - 0.008, S.rz - 0.008, y0 + h, head, c);
      brim(S.rx, S.rz, y0 + 0.002, 0, Math.PI * 2, () => 0.07, () => 0.012, 0.006, head, c);
      break;
    }
    case "capacete": {
      dome(S.rx + 0.014, S.ry + 0.016, S.rz + 0.014, S.base - 0.006, head, c);
      brim(S.rx + 0.012, S.rz + 0.012, S.base - 0.004, 0, Math.PI * 2, (t) => 0.018 + 0.03 * Math.max(0, Math.sin(t)) ** 2, () => 0.004, 0.006, head, c);
      // friso no meio do casco
      g.beam(P(S.lx, S.base + S.ry * 0.55, S.lz - S.rz * 0.75), P(S.lx, S.base + S.ry * 0.55, S.lz + S.rz * 0.75), 0.022, S.ry + 0.03, up, head, shade(c, 0.92));
      break;
    }
    case "quepe": {
      const y0 = S.base - 0.006;
      // cinta preta, copa que alarga para cima, tampa e pala preta inclinada
      band(S.rx + 0.004, S.rz + 0.004, y0, S.rx + 0.006, S.rz + 0.006, y0 + 0.035, head, BLACK);
      band(S.rx + 0.006, S.rz + 0.006, y0 + 0.035, S.rx + 0.03, S.rz + 0.035, y0 + S.ry * 0.78, head, c);
      cap(S.rx + 0.03, S.rz + 0.035, y0 + S.ry * 0.78, head, c);
      brim(S.rx, S.rz, y0 + 0.002, front - 1.1, front + 1.1, (t) => 0.06 * Math.max(0, Math.cos(t - front)) ** 0.5, (t) => 0.03 * Math.max(0, Math.cos(t - front)), 0.005, head, BLACK);
      // brasão dourado na frente
      g.box(P(S.lx, y0 + 0.05, S.lz + S.rz + 0.012), ax, up, az, 0.012, 0.014, 0.004, head, [0.85, 0.66, 0.22]);
      break;
    }
    case "oculos-sol":
    case "oculos": {
      const E = F.eyes;
      const sun = a.kind === "oculos-sol";
      const z = E.front + 0.012;
      const w = sun ? 0.026 : 0.022;
      const h = sun ? 0.018 : 0.015;
      for (const s of [-1, 1]) {
        const cx = S.lx + s * E.half;
        if (sun) g.box(P(cx, E.y, z), ax, up, az, w, h, 0.003, head, c);
        else {
          const t = 0.0035;
          g.box(P(cx, E.y + h, z), ax, up, az, w, t, t, head, c);
          g.box(P(cx, E.y - h, z), ax, up, az, w, t, t, head, c);
          g.box(P(cx - w, E.y, z), ax, up, az, t, h, t, head, c);
          g.box(P(cx + w, E.y, z), ax, up, az, t, h, t, head, c);
        }
        // haste: da borda da lente até a orelha
        const outer = s * (E.half + w);
        g.beam(P(S.lx + outer, E.y + h * 0.6, z), P(S.lx + s * (E.headHalf + 0.006), E.y + h * 0.5, z - 0.02), 0.005, 0.005, up, head, c);
        g.beam(P(S.lx + s * (E.headHalf + 0.006), E.y + h * 0.5, z - 0.02), P(S.lx + s * (E.headHalf + 0.004), E.y + 0.004, Math.max(E.headBack + 0.08, S.lz - 0.02)), 0.005, 0.005, up, head, c);
      }
      // ponte sobre o nariz
      g.box(P(S.lx, E.y + h * 0.6, z), ax, up, az, Math.max(0.004, E.half - w), 0.003, 0.003, head, c);
      break;
    }
    case "corrente": {
      const N = F.neck;
      const iN = F.bone("neck_01");
      const iS = F.bone("spine_03");
      const skin: Skin = [[iS, 0.7], [iN, 0.3]];
      const segs = 24;
      const pts: V3[] = [];
      for (let k = 0; k < segs; k++) {
        const t = (k / segs) * Math.PI * 2;
        const fr = Math.max(0, Math.sin(t));
        pts.push(P(Math.cos(t) * (N.rx + 0.016), N.y - 0.006 - 0.05 * fr ** 1.6, Math.sin(t) * (N.rz + 0.016 + 0.035 * fr ** 2)));
      }
      const gold: RGB = c;
      for (let k = 0; k < segs; k++) g.beam(pts[k]!, pts[(k + 1) % segs]!, 0.008, 0.006, up, skin, gold);
      // pingente
      const tip = pts[Math.round(segs / 4)]!;
      g.box({ ...tip, y: tip.y - 0.014 }, ax, up, az, 0.009, 0.012, 0.004, skin, gold);
      break;
    }
    case "mochila":
    case "mochila-termica": {
      const K = F.back;
      const big = a.kind === "mochila-termica";
      const iS2 = F.bone("spine_02");
      const iS3 = F.bone("spine_03");
      const skin: Skin = [[iS2, 0.45], [iS3, 0.55]];
      const hw = big ? 0.2 : 0.14;
      const hh = big ? 0.2 : 0.19;
      const hd = big ? 0.17 : 0.065;
      const cy = (K.y0 + K.y1) / 2 + (big ? 0.03 : 0);
      const cz = K.z - hd - 0.012;
      g.box(P(0, cy, cz), ax, up, az, hw, hh, hd, skin, c);
      if (big) {
        // tampa com friso mais claro
        g.box(P(0, cy + hh + 0.004, cz), ax, up, az, hw - 0.01, 0.006, hd - 0.01, skin, shade(c, 1.25));
      } else {
        // bolso da frente
        g.box(P(0, cy - hh * 0.35, cz - hd - 0.018), ax, up, az, hw * 0.7, hh * 0.45, 0.02, skin, shade(c, 0.8));
      }
      // alças: sobem pelas costas, passam por cima dos ombros e descem pelo peito
      const strap = shade(c, 0.55);
      for (const s of [-1, 1]) {
        const x = s * 0.085;
        const yTop = K.shoulderY + 0.008;
        g.beam(P(x, cy + hh * 0.7, K.z - 0.006), P(x, yTop, K.z * 0.4), 0.03, 0.008, up, skin, strap);
        g.beam(P(x, yTop, K.z * 0.4), P(x, yTop - 0.01, K.chestZ * 0.55), 0.03, 0.008, up, skin, strap);
        g.beam(P(x, yTop - 0.01, K.chestZ * 0.55), P(s * 0.1, K.y0 + 0.02, K.chestZ + 0.008), 0.03, 0.008, up, [[iS3, 0.6], [iS2, 0.4]], strap);
      }
      break;
    }
    case "bolsa": {
      const H = F.hip;
      const iP = F.bone("pelvis");
      const s = 1;
      const x = s * (H.halfW + 0.035);
      const cy = H.y + 0.02;
      g.box(P(x, cy, -0.03), ax, up, az, 0.032, 0.085, 0.11, [[iP, 1]], c);
      g.box(P(x + s * 0.034, cy + 0.03, -0.03), ax, up, az, 0.004, 0.04, 0.1, [[iP, 1]], shade(c, 0.75));
      // alça: do alto da bolsa até o ombro
      const K = F.back;
      g.beam(P(x - s * 0.01, cy + 0.08, -0.03), P(s * (K.halfW * 0.55), K.shoulderY + 0.006, -0.01), 0.02, 0.006, up, [[F.bone("spine_02"), 0.5], [iP, 0.5]], shade(c, 0.6));
      break;
    }
    case "faixa": {
      // duas faixas refletivas em volta do colete (barriga e peito)
      const segs = 24;
      const ys = [lerp(F.hip.y, F.back.y0, 0.55), F.back.y0 + (F.back.y1 - F.back.y0) * 0.45];
      const bones = [F.bone("spine_01"), F.bone("spine_02"), F.bone("spine_03")];
      for (const [bi, y] of ys.entries()) {
        const prof = F.torso(y, segs);
        const skin: Skin = bi === 0 ? [[bones[0]!, 0.5], [bones[1]!, 0.5]] : [[bones[1]!, 0.4], [bones[2]!, 0.6]];
        const rows: number[][] = [[], []];
        for (let k = 0; k < segs; k++) {
          const t = segAngle(k, segs);
          const r = prof[k]! + 0.026;
          const n = dirMesh(B, Math.cos(t), 0, Math.sin(t));
          rows[0]!.push(g.vert(P(Math.cos(t) * r, y - 0.02, Math.sin(t) * r), n, skin, c));
          rows[1]!.push(g.vert(P(Math.cos(t) * r, y + 0.02, Math.sin(t) * r), n, skin, c));
        }
        g.strips(rows, true);
      }
      break;
    }
  }
}
