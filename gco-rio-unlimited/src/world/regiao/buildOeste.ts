import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Scene } from "@babylonjs/core/scene";
import { createRng } from "../../core/math";
import { Geo, type RGBA, type V3 } from "../favela/geo";
import { ROOF_TILE_M } from "../favela/textures";
import { LIGHT_COLORS } from "../orla/cityLights";
import type { OrlaKit } from "../orla/kit";
import { canvasTexture } from "../orla/textures";
import { DEPOSITOS, type Lot, YARD_LIFT, fenceRuns, sitioHouse, yardGrid, yardRect } from "./bairros";
import { Frame, type TreeSpot, gable, lbox, slope, wall } from "./buildBairros";
import { reliefMeshHeight } from "./malhaRelevo";
import { DISTRICTS, type DistrictSpec } from "./plano";
import type { Region } from "./regiao";
import { TELHA_M } from "./texturas";

/**
 * Prédios do lado oeste e do meio (v0.13.0), a partir dos lotes de bairros.ts:
 *
 * - Distrito Industrial: galpões de chapa com telhado em dente de serra
 *   (sheds envidraçados) e escritório na frente; fábricas de tijolo com
 *   lanternim, chaminé alta, tanques e tubulação; depósitos de contêineres
 *   cercados com guarita e refletor. Pátio de concreto na frente de cada um.
 * - Sítios do Vale: casa com varanda e telha, cerca de madeira com porteira,
 *   horta, caixa d'água na torre, paiol e árvores frutíferas.
 * - Vila Aurora: a padaria (vitrine acesa à noite, toldo e letreiro).
 * - Na entrada da zona industrial: a borracharia (galpão aberto e pneus).
 *
 * Nomes das empresas fictícios. A geometria vai para os mesmos acumuladores
 * por bairro e material de buildBairros.ts.
 */

export interface OesteMats {
  casa: PBRMaterial;
  armazem: PBRMaterial;
  escritorio: PBRMaterial;
  telha: PBRMaterial;
  fibro: PBRMaterial;
  chapa: PBRMaterial;
  pedra: PBRMaterial;
  cimalha: PBRMaterial;
  madeira: PBRMaterial;
  concreto: PBRMaterial;
  metal: PBRMaterial;
  escuro: PBRMaterial;
  gradil: PBRMaterial;
}

export interface OesteCtx {
  kit: OrlaKit;
  region: Region;
  G: (district: string, mat: PBRMaterial, colors?: boolean, cast?: boolean) => Geo;
  solid: (F: Frame, y0: number, y1: number, w: number, d: number, lx?: number, lz?: number) => void;
  mats: OesteMats;
  /** UV de parede lisa de cada fachada (empenas). */
  plain: { casa: readonly number[]; armazem: readonly number[]; escritorio: readonly number[] };
  emissive: PBRMaterial[];
  treeSpots: TreeSpot[];
}

type RGB3 = readonly [number, number, number];
const c4 = (c: RGB3, k = 1): RGBA => [c[0] * k, c[1] * k, c[2] * k, 1];


/** Chapa dos galpões: cinza claro, azul, verde, bege, branco e vermelho óxido. */
const GALPAO: readonly RGB3[] = [
  [0.82, 0.84, 0.86],
  [0.38, 0.52, 0.68],
  [0.44, 0.6, 0.48],
  [0.88, 0.82, 0.68],
  [0.94, 0.94, 0.93],
  [0.7, 0.38, 0.28],
];
/** Fábricas: tijolo, ocre, cinza, creme e vinho. */
const FABRICA: readonly RGB3[] = [
  [0.78, 0.46, 0.36],
  [0.88, 0.74, 0.52],
  [0.72, 0.72, 0.7],
  [0.92, 0.88, 0.78],
  [0.62, 0.34, 0.3],
];
const CONTAINER: readonly RGB3[] = [
  [0.72, 0.18, 0.12],
  [0.14, 0.32, 0.56],
  [0.18, 0.46, 0.3],
  [0.86, 0.6, 0.12],
  [0.84, 0.84, 0.82],
  [0.5, 0.26, 0.42],
  [0.26, 0.26, 0.28],
  [0.6, 0.36, 0.2],
];
/** Casas de sítio: branco, amarelo, azul claro, rosa, verde-claro e ocre. */
const SITIO: readonly RGB3[] = [
  [0.96, 0.95, 0.9],
  [0.98, 0.86, 0.52],
  [0.68, 0.82, 0.92],
  [0.96, 0.74, 0.72],
  [0.74, 0.88, 0.66],
  [0.9, 0.7, 0.44],
];

// ------------------------------------------------------------- letreiros
interface SignStyle {
  bg: string;
  fg: string;
  stripe?: string;
  font: string;
}
/** Nomes fictícios: empresas da zona industrial, depósitos, padaria e borracharia. */
const INDUSTRIAS = ["Metalúrgica Garça", "Têxtil Alvorada", "Cerâmica Vale do Sol", "Plásticos Estiva", "Fundição Bigorna", "Química Litoral", "Alimentos Serra Azul", "Embalagens Guará"] as const;
const SIGNS: ReadonlyArray<{ text: string; style: SignStyle }> = [
  ...INDUSTRIAS.map((text, i) => ({
    text,
    style: [
      { bg: "#F4F3EF", fg: "#1D3E7A", stripe: "#C23B30", font: "900 {s}px Arial, sans-serif" },
      { bg: "#1D3E7A", fg: "#FFFFFF", stripe: "#F3C640", font: "900 {s}px Arial, sans-serif" },
      { bg: "#2E5E3A", fg: "#F4F3EF", font: "800 {s}px Arial, sans-serif" },
      { bg: "#F3C640", fg: "#1E1E1E", font: "900 {s}px Arial, sans-serif" },
    ][i % 4]!,
  })),
  ...DEPOSITOS.map((text, i) => ({
    text,
    style: i % 2 ? { bg: "#C23B30", fg: "#FFFFFF", font: "900 {s}px Arial, sans-serif" } : { bg: "#F4F3EF", fg: "#0F5C78", stripe: "#0F5C78", font: "900 {s}px Arial, sans-serif" },
  })),
];
const SIGN_PADARIA = SIGNS.length;
const SIGN_BORRACHARIA = SIGNS.length + 1;
const ROW_PX = 128;
const ATLAS_W = 1024;
const ATLAS_H = 2048;

function signAtlas(scene: Scene, padaria: string, borracharia: string): Texture {
  const { tex, ctx } = canvasTexture(scene, "letreiros-oeste", ATLAS_W, ATLAS_H);
  tex.wrapU = Texture.CLAMP_ADDRESSMODE;
  tex.wrapV = Texture.CLAMP_ADDRESSMODE;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const all: Array<{ text: string; style: SignStyle }> = [
    ...SIGNS,
    { text: padaria, style: { bg: "#FBF1D9", fg: "#7A3B1C", stripe: "#C8902E", font: "italic 800 {s}px Georgia, 'Times New Roman', serif" } },
    { text: borracharia, style: { bg: "#151515", fg: "#F6D020", font: "900 {s}px Impact, 'Arial Black', sans-serif" } },
  ];
  all.forEach(({ text, style }, i) => {
    const y = i * ROW_PX;
    ctx.fillStyle = style.bg;
    ctx.fillRect(0, y, ATLAS_W, ROW_PX);
    if (style.stripe) {
      ctx.fillStyle = style.stripe;
      ctx.fillRect(0, y + ROW_PX - 18, ATLAS_W, 10);
    }
    ctx.fillStyle = style.fg;
    let s = 76;
    const label = text.toUpperCase();
    ctx.font = style.font.replace("{s}", String(s));
    while (ctx.measureText(label).width > ATLAS_W - 70 && s > 30) ctx.font = style.font.replace("{s}", String((s -= 2)));
    ctx.fillText(label, ATLAS_W / 2, y + ROW_PX / 2 - (style.stripe ? 6 : 0));
  });
  (tex as unknown as { update(invertY?: boolean): void }).update(false);
  return tex;
}

/** Monta os lotes do oeste (os outros tipos são ignorados). */
export function buildOeste(ctx: OesteCtx, lots: readonly Lot[]): { buildings: number; containers: number } {
  const { kit, region, G, solid, mats, emissive, treeSpots } = ctx;
  const { scene, collision } = kit;
  const padariaLot = lots.find((l) => l.kind === "padaria");
  const borrachariaLot = lots.find((l) => l.kind === "borracharia");
  const atlas = signAtlas(scene, padariaLot?.site?.name ?? "Padaria", borrachariaLot?.site?.name ?? "Borracharia");
  const matSign = kit.pbr("letreiros-oeste", Color3.White(), 0.5, atlas);
  matSign.emissiveTexture = atlas;
  matSign.emissiveColor = new Color3(0.8, 0.8, 0.8);
  matSign.emissiveIntensity = 0;
  emissive.push(matSign);
  const matVitrine = kit.pbr("vitrine-padaria", new Color3(0.16, 0.18, 0.18), 0.12);
  matVitrine.metallic = 0.3;
  matVitrine.emissiveColor = new Color3(1, 0.82, 0.56);
  matVitrine.emissiveIntensity = 0;
  emissive.push(matVitrine);
  const dist = (id: string): DistrictSpec | undefined => DISTRICTS.find((d) => d.id === id);

  /** Letreiro do atlas na parede (centro lx, face em lz, de baixo em y, largura w). */
  const sign = (d: string, F: Frame, row: number, lx: number, lz: number, y: number, w: number) => {
    const h = w / (ATLAS_W / ROW_PX);
    const vb = ((row + 1) * ROW_PX - 4) / ATLAS_H;
    const vt = (row * ROW_PX + 4) / ATLAS_H;
    wall(G(d, matSign, false, false), F, lx + w / 2, lz, lx - w / 2, lz, y, y + h, [0.005, vb, 0.995, vt]);
    return h;
  };

  // ---- pátios: concreto em cima do relevo (é chão da física) ----
  const yards = new Map<string, Geo>();
  const yard = (D: DistrictSpec, F: Frame, l: Lot) => {
    const rect = yardRect(l);
    if (!rect) return;
    let g = yards.get(D.id);
    if (!g) yards.set(D.id, (g = new Geo()));
    // malha de até 2 m que acompanha o chão (v0.35.0): a malha do relevo, que é o que se
    // vê e o que a física usa. Perto da rua o chão fica plano na altura dela, mais para
    // dentro sobe ou desce com o bairro. Antes o concreto era um plano só (o do bairro) e
    // ficava até 0,7 m enterrado (a terra aparecia por cima do piso, no fundo da
    // Borracharia do Zeca) ou até 1,5 m acima do chão.
    const { nx, nz, lx, lz } = yardGrid(rect);
    const v: V3[][] = [];
    for (let k = 0; k <= nz; k++) {
      const row: V3[] = [];
      for (let i = 0; i <= nx; i++) {
        const p = F.p(lx(i), 0, lz(k));
        row.push([p[0], reliefMeshHeight(region.height, p[0], p[2]) + YARD_LIFT, p[2]]);
      }
      v.push(row);
    }
    for (let k = 0; k < nz; k++) {
      for (let i = 0; i < nx; i++) {
        const q = [v[k]![i]!, v[k]![i + 1]!, v[k + 1]![i + 1]!, v[k + 1]![i]!];
        g.quad(q[0]!, q[1]!, q[2]!, q[3]!, [0, 1, 0], q.flatMap((p) => [p[0], p[2]]));
      }
    }
    // saia em volta (desce abaixo do terreno: não aparece fresta na beira)
    const sides: V3[][] = [
      v[0]!,
      v.map((row) => row[nx]!),
      [...v[nz]!].reverse(),
      v.map((row) => row[0]!).reverse(),
    ];
    sides.forEach((side, s) => {
      const n = F.dir(...([[0, -1], [1, 0], [0, 1], [-1, 0]][s] as [number, number]));
      for (let j = 0; j + 1 < side.length; j++) {
        const a = side[j]!;
        const b = side[j + 1]!;
        const L = Math.hypot(b[0] - a[0], b[2] - a[2]);
        g.quad(a, b, [b[0], b[1] - 0.9, b[2]], [a[0], a[1] - 0.9, a[2]], n, [0, 0, L, 0, L, 0.9, 0, 0.9]);
      }
    });
  };
  /** Altura do pátio num ponto local (a mesma conta do concreto). */
  const yardY = (F: Frame, lx: number, lz: number) => {
    const p = F.p(lx, 0, lz);
    return reliefMeshHeight(region.height, p[0], p[2]) + YARD_LIFT;
  };

  let built = 0;

  // ----------------------------------------------------------- galpões
  const galpao = (l: Lot) => {
    const F = new Frame(l.x, l.z, l.yaw);
    const r = createRng(l.seed);
    const d = l.district;
    const D = dist(d)!;
    const hw = l.w / 2;
    const hd = l.d / 2;
    const color = c4(GALPAO[l.color % GALPAO.length]!);
    const H = r.range(8, 10);
    const top = l.y + H;
    const base = Math.min(l.y, l.ground) - 1.4;
    const ch = G(d, mats.chapa);
    const cim = G(d, mats.cimalha);
    const mason = 1.4;
    const grey: RGBA = [0.6, 0.6, 0.58, 1];
    // barrado de alvenaria em volta e paredes de chapa acima
    lbox(cim, F, 0, base, 0, l.w + 0.1, l.y + mason - base, l.d + 0.1, grey, { top: false });
    const officeW = Math.min(9, l.w * 0.24);
    const officeH = 6.2;
    const ox0 = hw - officeW;
    const y0 = l.y + mason;
    const mw = (ax: number, az: number, bx: number, bz: number, a: number, b: number) => {
      const L = Math.hypot(bx - ax, bz - az);
      wall(ch, F, ax, az, bx, bz, a, b, [0, a, L, b], color);
    };
    mw(ox0, hd, -hw, hd, y0, top);
    mw(hw, hd, ox0, hd, l.y + officeH, top);
    mw(-hw, -hd, hw, -hd, y0, top);
    mw(hw, -hd, hw, hd - 5, y0, top);
    mw(hw, hd - 5, hw, hd, l.y + officeH, top);
    mw(-hw, hd, -hw, -hd, y0, top);
    // escritório no canto da frente: alvenaria com janelas (dois andares)
    const off = G(d, mats.casa);
    const white: RGBA = [0.94, 0.93, 0.9, 1];
    const nb = Math.max(2, Math.round(officeW / 3.4));
    for (let k = 0; k < 2; k++) {
      const a = l.y + k * 3.1;
      wall(off, F, hw + 0.02, hd + 0.08, ox0, hd + 0.08, a, a + 3.1, [0, k * 0.5, nb / 4, k * 0.5 + 0.5], white);
      wall(off, F, hw + 0.08, hd - 5, hw + 0.08, hd + 0.08, a, a + 3.1, [0.5, k * 0.5, 0.5 + 0.375, k * 0.5 + 0.5], white);
    }
    lbox(cim, F, ox0 + officeW / 2, l.y + 6.2, hd + 0.1, officeW + 0.2, 0.3, 0.2, [0.5, 0.5, 0.52, 1]);
    // portões de enrolar
    const doors = l.w - officeW > 26 ? 2 : 1;
    const span = l.w - officeW;
    for (let i = 0; i < doors; i++) {
      const cx = -hw + (span * (i + 0.5)) / doors;
      const dw = Math.min(5.5, span / doors - 2);
      lbox(ch, F, cx, l.y, hd + 0.08, dw, 5.4, 0.14, c4(GALPAO[(l.color + 2 + i) % GALPAO.length]!, 0.62));
      lbox(cim, F, cx, l.y + 5.4, hd + 0.2, dw + 0.4, 0.35, 0.36, [0.36, 0.36, 0.38, 1]);
    }
    // nome da empresa no alto da fachada
    const name = l.seed % INDUSTRIAS.length;
    const sw = Math.min(16, span - 2);
    sign(d, F, name, -hw + span / 2, hd + 0.1, top - 2.3, sw);
    // telhado em dente de serra: águas de fibrocimento e faixas de vidro voltadas para a rua
    const roof = G(d, mats.fibro);
    const glass = G(d, mats.escuro, false);
    const nT = Math.max(3, Math.round(l.d / 7));
    const t = l.d / nT;
    const rise = 2.4;
    const tone: RGBA = [r.range(0.8, 0.95), r.range(0.8, 0.95), r.range(0.78, 0.92), 1];
    for (let k = 0; k < nT; k++) {
      const za = -hd + k * t;
      const zb = za + t;
      slope(roof, [F.p(-hw - 0.3, top, za), F.p(hw + 0.3, top, za), F.p(hw + 0.3, top + rise, zb), F.p(-hw - 0.3, top + rise, zb)], ROOF_TILE_M, tone);
      wall(glass, F, hw, zb, -hw, zb, top, top + rise - 0.15, [0, 0, 1, 1]);
      lbox(ch, F, 0, top + rise - 0.15, zb - 0.1, l.w + 0.6, 0.3, 0.3, color);
      gable(ch, F, hw, za, hw, zb, top, hw, top + rise, zb, [0, 0, t, rise], color);
      gable(ch, F, -hw, zb, -hw, za, top, -hw, top + rise, zb, [0, 0, t, rise], color);
    }
    solid(F, base, top + rise, l.w, l.d);
    if (D) yard(D, F, l);
  };

  // ----------------------------------------------------------- fábricas
  const fabrica = (l: Lot) => {
    const F = new Frame(l.x, l.z, l.yaw);
    const r = createRng(l.seed);
    const d = l.district;
    const D = dist(d);
    const hw = l.w / 2;
    const hd = l.d / 2;
    const color = c4(FABRICA[l.color % FABRICA.length]!);
    const fac = G(d, mats.armazem);
    const cim = G(d, mats.cimalha);
    const met = G(d, mats.metal);
    const H = r.range(11, 13);
    const top = l.y + H;
    const base = Math.min(l.y, l.ground) - 1.4;
    // faixa da direita: tanques e tubulação; o resto é o pavilhão
    const strip = 9;
    const x0 = -hw;
    const x1 = hw - strip;
    const pw = x1 - x0;
    const pc = (x0 + x1) / 2;
    const nb = Math.max(3, Math.round(pw / 4.8));
    const ns = Math.max(3, Math.round(l.d / 4.8));
    for (let k = 0; k < 2; k++) {
      const a = l.y + (k * H) / 2;
      const b = a + H / 2;
      const v = k * 0.5;
      wall(fac, F, x1, hd, x0, hd, a, b, [0, v, nb / 4, v + 0.5], color);
      wall(fac, F, x0, -hd, x1, -hd, a, b, [0.25, v, 0.25 + nb / 4, v + 0.5], color);
      wall(fac, F, x1, -hd, x1, hd, a, b, [0, v, ns / 4, v + 0.5], color);
      wall(fac, F, x0, hd, x0, -hd, a, b, [0.5, v, 0.5 + ns / 4, v + 0.5], color);
    }
    lbox(cim, F, pc, base, 0, pw + 0.14, l.y + 0.6 - base, l.d + 0.14, [0.5, 0.48, 0.46, 1], { top: false });
    // telhado de duas águas (cumeeira paralela à rua) com lanternim no alto
    const tan = 0.3;
    const ridge = top + hd * tan;
    const roof = G(d, mats.fibro);
    const o = 0.5;
    const eY = top - o * tan;
    const tone: RGBA = [r.range(0.72, 0.9), r.range(0.7, 0.86), r.range(0.68, 0.84), 1];
    slope(roof, [F.p(x0 - o, eY, hd + o), F.p(x1 + o, eY, hd + o), F.p(x1 + o, ridge, 0), F.p(x0 - o, ridge, 0)], ROOF_TILE_M, tone);
    slope(roof, [F.p(x1 + o, eY, -hd - o), F.p(x0 - o, eY, -hd - o), F.p(x0 - o, ridge, 0), F.p(x1 + o, ridge, 0)], ROOF_TILE_M, tone);
    const pu = ctx.plain.armazem;
    gable(fac, F, x1, -hd, x1, hd, top, x1, ridge, 0, pu, color);
    gable(fac, F, x0, hd, x0, -hd, top, x0, ridge, 0, pu, color);
    const ch = G(d, mats.chapa);
    const lw = pw * 0.7;
    lbox(ch, F, pc, ridge - 0.3, 0, lw, 1.5, 2.6, [0.7, 0.7, 0.7, 1], { top: false });
    lbox(G(d, mats.escuro, false), F, pc, ridge + 0.1, 0, lw - 0.4, 0.8, 2.7);
    slope(roof, [F.p(pc - lw / 2 - 0.2, ridge + 1.2, 1.6), F.p(pc + lw / 2 + 0.2, ridge + 1.2, 1.6), F.p(pc + lw / 2 + 0.2, ridge + 1.75, 0), F.p(pc - lw / 2 - 0.2, ridge + 1.75, 0)], ROOF_TILE_M, tone);
    slope(roof, [F.p(pc + lw / 2 + 0.2, ridge + 1.2, -1.6), F.p(pc - lw / 2 - 0.2, ridge + 1.2, -1.6), F.p(pc - lw / 2 - 0.2, ridge + 1.75, 0), F.p(pc + lw / 2 + 0.2, ridge + 1.75, 0)], ROOF_TILE_M, tone);
    solid(F, base, top, pw, l.d, pc, 0);
    // bloco do escritório na frente (dois andares, art déco) com o nome da fábrica
    const ow = Math.min(16, pw * 0.45);
    const ocx = x0 + 2 + ow / 2;
    const esc = G(d, mats.escritorio);
    const nbo = Math.max(3, Math.round(ow / 3.6));
    const creme: RGBA = [0.95, 0.93, 0.88, 1];
    for (let k = 0; k < 2; k++) {
      const a = l.y + k * 3.4;
      wall(esc, F, ocx + ow / 2, hd + 3, ocx - ow / 2, hd + 3, a, a + 3.4, [0, k * 0.5, nbo / 4, k * 0.5 + 0.5], creme);
      wall(esc, F, ocx + ow / 2, hd, ocx + ow / 2, hd + 3, a, a + 3.4, [0.5, k * 0.5, 0.75, k * 0.5 + 0.5], creme);
      wall(esc, F, ocx - ow / 2, hd + 3, ocx - ow / 2, hd, a, a + 3.4, [0.75, k * 0.5, 1, k * 0.5 + 0.5], creme);
    }
    lbox(cim, F, ocx, l.y - 1.2, hd + 1.5, ow, 1.2, 3, [0.5, 0.48, 0.46, 1], { top: false });
    lbox(cim, F, ocx, l.y + 6.8, hd + 1.5, ow + 0.3, 1.4, 3.3, creme);
    lbox(cim, F, ocx, l.y + 8.2, hd + 1.5, ow + 0.5, 0.16, 3.5, [0.86, 0.84, 0.8, 1]);
    lbox(G(d, mats.madeira), F, ocx, l.y, hd + 3.05, 1.8, 2.6, 0.1, [0.46, 0.36, 0.3, 1]);
    sign(d, F, l.seed % INDUSTRIAS.length, ocx, hd + 3.04, l.y + 6.95, Math.min(ow - 0.6, 10));
    solid(F, l.y - 1, l.y + 8.2, ow, 3, ocx, hd + 1.5);
    // chaminé de tijolo, afinando para cima, com anéis escuros
    const cxz = F.p(x0 + 4, 0, -hd + 4);
    const tij: RGBA = [0.66, 0.36, 0.28, 1];
    const cH = r.range(26, 34);
    cim.prism(cxz[0], base, cxz[2], 1.8, l.y + cH - base, 12, tij, false, 1.05);
    cim.prism(cxz[0], l.y + cH - 1.2, cxz[2], 1.25, 1.2, 12, [0.22, 0.2, 0.2, 1], false);
    cim.prism(cxz[0], l.y + cH * 0.82, cxz[2], 1.25, 0.7, 12, [0.92, 0.9, 0.86, 1], false, 1.2);
    G(d, mats.escuro, false).prism(cxz[0], l.y + cH - 0.05, cxz[2], 1.0, 0.06, 12);
    collision.addCylinder(new Vector3(cxz[0], base, cxz[2]), l.y + cH - base, 1.8);
    // tanques verticais com escada e a tubulação até o pavilhão
    const tx = hw - strip / 2;
    const nTank = l.d > 32 ? 3 : 2;
    const tankC: RGBA = r.chance(0.5) ? [0.88, 0.88, 0.86, 1] : [0.72, 0.76, 0.8, 1];
    for (let i = 0; i < nTank; i++) {
      const tz = -hd + 4 + i * 7.5;
      const p = F.p(tx, 0, tz);
      const th = r.range(9, 13);
      const gy = Math.min(l.y, l.ground) - 0.5;
      cim.prism(p[0], gy, p[2], 3.4, l.y + 0.5 - gy, 12, [0.55, 0.54, 0.52, 1]);
      met.prism(p[0], l.y + 0.5, p[2], 3, th, 14, tankC, false);
      met.prism(p[0], l.y + 0.5 + th, p[2], 3, 1.1, 14, tankC, true, 0.6);
      met.beam(F.p(tx + 3.05, l.y + 0.5, tz), F.p(tx + 3.05, l.y + th + 0.5, tz), 0.12, [0.3, 0.3, 0.32, 1]);
      collision.addCylinder(new Vector3(p[0], gy, p[2]), l.y + th + 1.6 - gy, 3);
      // cano do tanque até a parede do pavilhão, a 6 m de altura
      met.beam(F.p(tx - 2.6, l.y + 6, tz), F.p(x1 + 0.1, l.y + 6, tz), 0.5, [0.72, 0.62, 0.22, 1]);
    }
    met.beam(F.p(x1 + 0.7, l.y + 4.5, -hd + 2), F.p(x1 + 0.7, l.y + 4.5, -hd + 4 + (nTank - 1) * 7.5 + 2), 0.36, [0.8, 0.8, 0.8, 1]);
    if (D) yard(D, F, l);
  };

  // ------------------------------------------- depósitos de contêineres
  const deposito = (l: Lot) => {
    const F = new Frame(l.x, l.z, l.yaw);
    const r = createRng(l.seed);
    const d = l.district;
    const D = dist(d)!;
    const hw = l.w / 2;
    const hd = l.d / 2;
    const ch = G(d, mats.chapa);
    const met = G(d, mats.metal);
    yard(D, F, l);
    const Y = (lx: number, lz: number) => yardY(F, lx, lz);
    // pilhas de contêineres (12,2 m ao longo do fundo) dos dois lados do corredor do meio
    const aisle = 6;
    const zFront = hd - 12;
    const rows: number[] = [];
    for (let z = -hd + 1.5 + 6.1; z + 6.1 <= zFront; z += 13.4) rows.push(z);
    let count = 0;
    for (const side of [-1, 1]) {
      const xa = side < 0 ? -hw + 2 : aisle;
      const xb = side < 0 ? -aisle : hw - 2;
      for (let x = xa + 1.3; x + 1.3 <= xb; x += 2.7) {
        for (const z of rows) {
          if (r.chance(0.14)) continue;
          const n = r.int(1, 3);
          const y = Y(x, z) - 0.15;
          for (let k = 0; k < n; k++) {
            const c = CONTAINER[r.int(0, CONTAINER.length - 1)]!;
            lbox(ch, F, x + r.range(-0.06, 0.06), y + k * 2.6, z, 2.48, 2.58, 12.2, c4(c, r.range(0.86, 1.04)));
            count++;
          }
          solid(F, y, y + n * 2.6, 2.5, 12.2, x, z);
        }
      }
    }
    // guarita (contêiner de escritório) perto do portão, com janela e ar-condicionado
    const gx = aisle + 4;
    const gz = hd - 4;
    const gy = Y(gx, gz) - 0.1;
    lbox(ch, F, gx, gy, gz, 6.1, 2.7, 2.45, [0.94, 0.94, 0.92, 1]);
    lbox(G(d, mats.escuro, false), F, gx - 1, gy + 1, gz + 1.24, 2.2, 1.1, 0.06);
    lbox(met, F, gx + 2, gy + 1.4, gz + 1.3, 0.8, 0.5, 0.3, [0.85, 0.85, 0.84, 1]);
    solid(F, gy, gy + 2.7, 6.1, 2.45, gx, gz);
    // refletor num poste alto, para o pátio
    const px = -aisle - 2;
    const pz = hd - 6;
    const py = Y(px, pz);
    const pp = F.p(px, 0, pz);
    met.prism(pp[0], py - 0.2, pp[2], 0.16, 11, 8, [0.5, 0.5, 0.52, 1], true, 0.1);
    lbox(met, F, px, py + 10.6, pz - 0.3, 1.4, 0.5, 0.7, [0.3, 0.3, 0.32, 1]);
    collision.addCylinder(new Vector3(pp[0], py - 0.2, pp[2]), 11, 0.2);
    const tgt = F.p(0, py, -2);
    kit.cityLights.add({
      position: new Vector3(pp[0], py + 10.4, pp[2]),
      direction: new Vector3(tgt[0] - pp[0], -10, tgt[2] - pp[2]),
      color: LIGHT_COLORS.shopCool,
      intensity: 900,
      range: 40,
      angle: 1.5,
      inner: 0.9,
    });
    // cerca de grade (2,2 m) em volta, com o portão aberto no meio da frente
    const grade = G(d, mats.gradil, false, false);
    const fenceH = 2.2;
    const run = (ax: number, az: number, bx: number, bz: number) => {
      const L = Math.hypot(bx - ax, bz - az);
      const n = Math.max(1, Math.ceil(L / 6));
      const ys: number[] = [];
      for (let i = 0; i < n; i++) {
        const t0 = i / n;
        const t1 = (i + 1) / n;
        const sx = ax + (bx - ax) * t0;
        const sz = az + (bz - az) * t0;
        const ex = ax + (bx - ax) * t1;
        const ez = az + (bz - az) * t1;
        const y = Y((sx + ex) / 2, (sz + ez) / 2) - 0.1;
        ys.push(y);
        wall(grade, F, sx, sz, ex, ez, y, y + fenceH, [0, 0, L / n, fenceH]);
        met.beam(F.p(sx, y - 0.2, sz), F.p(sx, y + fenceH + 0.1, sz), 0.12, [0.32, 0.34, 0.32, 1]);
      }
      // colisão em trechos que acompanham o chão (fenceRuns, v0.35.0): cada
      // painel i vai de i/n a (i+1)/n; um trecho cobre os painéis s..e
      const along = Math.abs(bx - ax) > Math.abs(bz - az);
      for (const [s, e] of fenceRuns(ys.length > 1 ? ys : [ys[0], ys[0]])) {
        const last = Math.min(e, ys.length - 1);
        const seg = ys.slice(s, last + 1);
        const t0 = s / n;
        const t1 = (last + 1) / n;
        const len = L * (t1 - t0);
        const tm = (t0 + t1) / 2;
        solid(F, Math.min(...seg), Math.max(...seg) + fenceH, along ? len : 0.2, along ? 0.2 : len, ax + (bx - ax) * tm, az + (bz - az) * tm);
      }
    };
    const fz = hd + 0.6;
    run(hw, fz, 5, fz);
    run(-5, fz, -hw, fz);
    run(-hw, fz, -hw, -hd);
    run(-hw, -hd, hw, -hd);
    run(hw, -hd, hw, fz);
    // placa com o nome no portão
    const gp = Y(5.4, fz);
    met.beam(F.p(5.4, gp - 0.2, fz), F.p(5.4, gp + 4.2, fz), 0.18, [0.3, 0.3, 0.32, 1]);
    met.beam(F.p(-5.4, gp - 0.2, fz), F.p(-5.4, gp + 4.2, fz), 0.18, [0.3, 0.3, 0.32, 1]);
    const signRow = INDUSTRIAS.length + (l.seed % DEPOSITOS.length);
    lbox(met, F, 0, gp + 3.15, fz - 0.06, 10.4, 1.35, 0.1, [0.3, 0.3, 0.32, 1]);
    sign(d, F, signRow, 0, fz, gp + 3.2, 10);
    return count;
  };

  // --------------------------------------------------------- sítios
  const sitio = (l: Lot) => {
    const F = new Frame(l.x, l.z, l.yaw);
    const r = createRng(l.seed);
    const d = l.district;
    const hw = l.w / 2;
    const hd = l.d / 2;
    const H = (lx: number, lz: number) => {
      const p = F.p(lx, 0, lz);
      return region.height(p[0], p[2]);
    };
    const mad = G(d, mats.madeira);
    const wood: RGBA = [0.62, 0.48, 0.36, 1];
    // casa com varanda, de frente para a estrada
    const color = c4(SITIO[l.color % SITIO.length]!);
    // a mesma conta que a história usa para achar a porteira e a varanda
    const { w, dd, hx, front, gate } = sitioHouse(l, r);
    const hz = front - dd / 2;
    const gy = Math.max(H(hx - w / 2, front), H(hx + w / 2, front), H(hx - w / 2, front - dd), H(hx + w / 2, front - dd));
    const y0 = gy + 0.45;
    const fh = 3.0;
    const top = y0 + fh;
    const base = Math.min(H(hx, hz), gy) - 1.2;
    const fac = G(d, mats.casa);
    const nb = Math.max(2, Math.round(w / 3.4));
    const ns = Math.max(2, Math.round(dd / 3.4));
    wall(fac, F, hx + w / 2, front, hx - w / 2, front, y0, top, [0, 0, nb / 4, 0.5], color);
    wall(fac, F, hx - w / 2, front - dd, hx + w / 2, front - dd, y0, top, [0.25, 0, 0.25 + nb / 4, 0.5], color);
    wall(fac, F, hx + w / 2, front - dd, hx + w / 2, front, y0, top, [0.5, 0, 0.5 + ns / 4, 0.5], color);
    wall(fac, F, hx - w / 2, front, hx - w / 2, front - dd, y0, top, [0.75, 0, 0.75 + ns / 4, 0.5], color);
    const cim = G(d, mats.cimalha);
    lbox(cim, F, hx, base, hz, w + 0.12, y0 + 0.05 - base, dd + 0.12, [color[0] * 0.6, color[1] * 0.58, color[2] * 0.55, 1], { top: false });
    lbox(mad, F, hx, y0, front + 0.05, 1.1, 2.3, 0.1, [0.7, 0.5, 0.36, 1]);
    // telhado de quatro águas (beiral de 0,7 m)
    const roof = G(d, mats.telha);
    const tone: RGBA = [r.range(0.86, 1.04), r.range(0.84, 1), r.range(0.84, 1), 1];
    const o = 0.7;
    const tan = 0.5;
    const eY = top - o * tan;
    const ow = w / 2 + o;
    const od = dd / 2 + o;
    const ridgeY = eY + od * tan;
    const rl = Math.max(0, ow - od);
    const P = (x: number, y: number, z: number) => F.p(hx + x, y, hz + z);
    slope(roof, [P(-ow, eY, od), P(ow, eY, od), P(rl, ridgeY, 0), P(-rl, ridgeY, 0)], TELHA_M, tone);
    slope(roof, [P(ow, eY, -od), P(-ow, eY, -od), P(-rl, ridgeY, 0), P(rl, ridgeY, 0)], TELHA_M, tone);
    slope(roof, [P(ow, eY, od), P(ow, eY, -od), P(rl, ridgeY, 0)], TELHA_M, tone);
    slope(roof, [P(-ow, eY, -od), P(-ow, eY, od), P(-rl, ridgeY, 0)], TELHA_M, tone);
    if (rl > 0.1) roof.beam(P(-rl, ridgeY + 0.05, 0), P(rl, ridgeY + 0.05, 0), 0.22, tone);
    solid(F, base, top, w, dd, hx, hz);
    // varanda: piso de cerâmica vermelha, telhado de uma água em esteios de madeira
    const vd = 2.6;
    lbox(cim, F, hx, base, front + vd / 2, w, y0 - base, vd, [0.62, 0.3, 0.22, 1]);
    const vy = top - 0.35;
    slope(roof, [P(-w / 2, vy - vd * 0.3, dd / 2 + vd + 0.3), P(w / 2, vy - vd * 0.3, dd / 2 + vd + 0.3), P(w / 2, vy, dd / 2), P(-w / 2, vy, dd / 2)], TELHA_M, tone);
    for (const s of [-1, -0.33, 0.33, 1]) {
      const px = hx + s * (w / 2 - 0.2);
      mad.beam(F.p(px, y0, front + vd - 0.15), F.p(px, vy - vd * 0.28, front + vd - 0.15), 0.16, wood);
    }
    mad.beam(F.p(hx - w / 2, y0 + 0.9, front + vd - 0.15), F.p(hx + w / 2, y0 + 0.9, front + vd - 0.15), 0.08, wood);
    solid(F, base, y0, w, vd, hx, front + vd / 2);
    // cerca de madeira (mourões a cada 3 m, duas réguas) com porteira aberta na frente
    const fence = (ax: number, az: number, bx: number, bz: number) => {
      const L = Math.hypot(bx - ax, bz - az);
      const n = Math.max(1, Math.round(L / 3));
      const posts: V3[] = [];
      for (let i = 0; i <= n; i++) {
        const x = ax + ((bx - ax) * i) / n;
        const z = az + ((bz - az) * i) / n;
        const y = H(x, z);
        mad.beam(F.p(x, y - 0.3, z), F.p(x, y + 1.25, z), 0.14, wood);
        const prev = posts[i - 1];
        if (prev) {
          for (const h of [0.55, 1.05]) mad.beam(F.p(prev[0], prev[1] + h, prev[2]), F.p(x, y + h, z), 0.07, wood);
        }
        posts.push([x, y, z]);
      }
      // colisão em trechos que acompanham o chão (fenceRuns, v0.35.0)
      const along = Math.abs(bx - ax) > Math.abs(bz - az);
      for (const [s, e] of fenceRuns(posts.map((p) => p[1]))) {
        const ys = posts.slice(s, e + 1).map((p) => p[1]);
        const len = (L * (e - s)) / n;
        const [sx, , sz] = posts[s];
        const [ex, , ez] = posts[e];
        solid(F, Math.min(...ys) - 0.3, Math.max(...ys) + 1.25, along ? len : 0.16, along ? 0.16 : len, (sx + ex) / 2, (sz + ez) / 2);
      }
    };
    fence(hw, hd, gate + 2, hd);
    fence(gate - 2, hd, -hw, hd);
    fence(-hw, hd, -hw, -hd);
    fence(-hw, -hd, hw, -hd);
    fence(hw, -hd, hw, hd);
    // horta nos fundos: canteiros de terra com as folhas por cima
    const hortaX = -hw * 0.15;
    const beds = r.int(4, 6);
    const bedL = Math.min(14, l.w * 0.45);
    for (let i = 0; i < beds; i++) {
      const bz = -hd + 2.5 + i * 1.7;
      const y = H(hortaX, bz);
      lbox(cim, F, hortaX, y - 0.2, bz, bedL, 0.42, 1.0, [0.42, 0.3, 0.2, 1]);
      for (let k = 0; k < 3; k++) {
        const seg = bedL / 3;
        lbox(cim, F, hortaX - bedL / 2 + seg * (k + 0.5), y + 0.22, bz, seg - 0.5, r.range(0.18, 0.45), 0.7, [r.range(0.22, 0.36), r.range(0.46, 0.6), r.range(0.14, 0.24), 1]);
      }
    }
    // caixa d'água azul numa torre de madeira, atrás da casa
    const cx = hx + w / 2 + 2.2;
    const cz = front - dd + 1;
    if (cx < hw - 2) {
      const cy = H(cx, cz);
      for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) mad.beam(F.p(cx + sx * 0.9, cy - 0.3, cz + sz * 0.9), F.p(cx + sx * 0.75, cy + 4.2, cz + sz * 0.75), 0.18, wood);
      lbox(mad, F, cx, cy + 4.2, cz, 2.2, 0.16, 2.2, wood);
      const tp = F.p(cx, 0, cz);
      cim.prism(tp[0], cy + 4.36, tp[2], 1.05, 1.3, 12, [0.22, 0.44, 0.74, 1], false, 0.98);
      cim.prism(tp[0], cy + 5.66, tp[2], 1.02, 0.3, 12, [0.2, 0.4, 0.7, 1], true, 0.5);
      collision.addCylinder(new Vector3(tp[0], cy - 0.3, tp[2]), 4.5, 1.1);
    }
    // paiol de madeira num canto dos fundos
    if (r.chance(0.6)) {
      const px = hw - 4.5;
      const pz = -hd + 4;
      const py = H(px, pz);
      const pw = 5;
      const pd = 4;
      const ph = 2.8;
      const wu = (L: number) => [0, 0, L, ph];
      wall(mad, F, px + pw / 2, pz + pd / 2, px - pw / 2, pz + pd / 2, py - 0.3, py + ph, wu(pw), wood);
      wall(mad, F, px - pw / 2, pz - pd / 2, px + pw / 2, pz - pd / 2, py - 0.3, py + ph, wu(pw), wood);
      wall(mad, F, px + pw / 2, pz - pd / 2, px + pw / 2, pz + pd / 2, py - 0.3, py + ph, wu(pd), wood);
      wall(mad, F, px - pw / 2, pz + pd / 2, px - pw / 2, pz - pd / 2, py - 0.3, py + ph, wu(pd), wood);
      lbox(G(d, mats.escuro, false), F, px, py, pz + pd / 2 + 0.03, 1.6, 2.1, 0.06);
      slope(G(d, mats.chapa), [F.p(px - pw / 2 - 0.4, py + ph, pz + pd / 2 + 0.5), F.p(px + pw / 2 + 0.4, py + ph, pz + pd / 2 + 0.5), F.p(px + pw / 2 + 0.4, py + ph + 0.8, pz - pd / 2 - 0.4), F.p(px - pw / 2 - 0.4, py + ph + 0.8, pz - pd / 2 - 0.4)], 1, [0.62, 0.58, 0.54, 1]);
      solid(F, py - 0.3, py + ph, pw, pd, px, pz);
    }
    // árvores frutíferas (mangueira, jaqueira) espalhadas pelo terreno
    const spots: Array<[number, number]> = [
      [-hw + 3.5, -hd + 3.5],
      [-hw + 3.5, 0],
      [hw - 3.5, -2],
      [-hw + 3.5, hd - 4],
      [hw - 3.5, hd - 3.5],
    ];
    for (const [tx, tz] of spots) {
      if (!r.chance(0.7)) continue;
      // longe da casa, da varanda e da caixa d'água
      if (Math.abs(tx - hx) < w / 2 + 3 && tz > front - dd - 3 && tz < front + vd + 2) continue;
      if (Math.hypot(tx - cx, tz - cz) < 4.5) continue;
      const p = F.p(tx, 0, tz);
      treeSpots.push({ x: p[0], y: region.height(p[0], p[2]) - 0.1, z: p[2], s: r.range(0.85, 1.15), district: d });
    }
  };

  // ---------------------------------------------------------- padaria
  const padaria = (l: Lot) => {
    const F = new Frame(l.x, l.z, l.yaw);
    const d = l.district;
    const hw = l.w / 2;
    const hd = l.d / 2;
    const fac = G(d, mats.casa);
    const cim = G(d, mats.cimalha);
    const color: RGBA = [0.99, 0.9, 0.66, 1];
    const f0 = 4.8;
    const f1 = 3.2;
    const top = l.y + f0 + f1;
    const base = Math.min(l.y, l.ground) - 1.4;
    const nb = Math.max(2, Math.round(l.w / 3.4));
    const ns = Math.max(2, Math.round(l.d / 3.4));
    // térreo: vitrine na frente; andar de cima: a casa do padeiro
    const pu = ctx.plain.casa;
    wall(fac, F, hw, hd, -hw, hd, l.y + f0, top, [0, 0.5, nb / 4, 1], color);
    wall(fac, F, -hw, -hd, hw, -hd, l.y, l.y + f0, [0.25, 0, 0.25 + nb / 4, 0.5], color);
    wall(fac, F, -hw, -hd, hw, -hd, l.y + f0, top, [0.25, 0.5, 0.25 + nb / 4, 1], color);
    for (const [ax, az, bx, bz, u] of [[hw, -hd, hw, hd, 0.5], [-hw, hd, -hw, -hd, 0.75]] as const) {
      wall(fac, F, ax, az, bx, bz, l.y, l.y + f0, pu, color);
      wall(fac, F, ax, az, bx, bz, l.y + f0, top, [u, 0.5, u + ns / 4, 1], color);
    }
    wall(fac, F, hw, hd, -hw, hd, l.y, l.y + f0, pu, color);
    lbox(cim, F, 0, base, 0, l.w + 0.1, l.y + 0.15 - base, l.d + 0.1, [0.6, 0.56, 0.5, 1], { top: false });
    lbox(G(d, matVitrine, false, false), F, 0, l.y + 0.45, hd + 0.04, l.w - 2.2, 2.75, 0.08);
    for (const s of [-1, 0, 1]) lbox(cim, F, s * (l.w - 2.2) * 0.5, l.y + 0.4, hd + 0.1, 0.2, 2.85, 0.14, [0.3, 0.2, 0.14, 1]);
    lbox(cim, F, 0, l.y + 3.2, hd + 0.1, l.w - 2, 0.2, 0.14, [0.3, 0.2, 0.14, 1]);
    // toldo listrado (vermelho) inclinado sobre a calçada e o letreiro em cima
    const aw = l.w - 1;
    const aY = l.y + 3.35;
    slope(cim, [F.p(-aw / 2, aY - 0.55, hd + 1.7), F.p(aw / 2, aY - 0.55, hd + 1.7), F.p(aw / 2, aY, hd + 0.05), F.p(-aw / 2, aY, hd + 0.05)], 1, [0.72, 0.16, 0.12, 1]);
    lbox(cim, F, 0, aY - 0.85, hd + 1.7, aw, 0.32, 0.04, [0.95, 0.93, 0.88, 1]);
    sign(d, F, SIGN_PADARIA, 0, hd + 0.12, aY + 0.12, Math.min(l.w - 2, 9.6));
    // platibanda e cimalha
    lbox(cim, F, 0, top, 0, l.w + 0.1, 0.9, l.d + 0.1, color, { top: false });
    lbox(cim, F, 0, top + 0.9, 0, l.w + 0.3, 0.14, l.d + 0.3, [0.95, 0.93, 0.88, 1]);
    lbox(G(d, mats.concreto, false), F, 0, top + 0.2, 0, l.w - 0.3, 0.05, l.d - 0.3);
    solid(F, base, top + 0.9, l.w, l.d);
    const p = F.p(0, l.y + 3.2, hd + 1.4);
    kit.cityLights.add({ position: new Vector3(...p), direction: new Vector3(0, -1, 0), color: LIGHT_COLORS.shopWarm, intensity: 380, range: 12, angle: 2.4, inner: 1.2 });
  };

  // ------------------------------------------------------- borracharia
  const borracharia = (l: Lot) => {
    const F = new Frame(l.x, l.z, l.yaw);
    const r = createRng(l.seed);
    const d = l.district;
    const D = dist(d);
    const hw = l.w / 2;
    const hd = l.d / 2;
    const cim = G(d, mats.cimalha);
    const met = G(d, mats.metal);
    const yellow: RGBA = [0.96, 0.8, 0.22, 1];
    const blue: RGBA = [0.18, 0.34, 0.62, 1];
    const hF = 4.6;
    const hB = 3.8;
    const base = Math.min(l.y, l.ground) - 1.4;
    if (D) yard(D, F, l);
    // paredes dos fundos e dos lados (pintadas), frente aberta
    lbox(cim, F, 0, base, -hd + 0.12, l.w, l.y + hB - base, 0.24, yellow);
    for (const s of [-1, 1]) {
      lbox(cim, F, s * (hw - 0.12), base, 0, 0.24, l.y + hB - base, l.d, yellow);
      // o lado sobe até o telhado inclinado
      gable(cim, F, s > 0 ? hw : -hw, s > 0 ? -hd : hd, s > 0 ? hw : -hw, s > 0 ? hd : -hd, l.y + hB, s > 0 ? hw : -hw, l.y + hF, hd, [0, 0, 1, 1], yellow);
      solid(F, base, l.y + hF, 0.24, l.d, s * (hw - 0.12), 0);
    }
    lbox(cim, F, 0, l.y, -hd + 0.25, l.w - 0.5, 1.1, 0.04, blue);
    solid(F, base, l.y + hB, l.w, 0.24, 0, -hd + 0.12);
    // telhado de chapa de uma água (mais alto na frente) e o letreiro pintado em cima
    const rq: V3[] = [F.p(-hw - 0.3, l.y + hB - 0.1, -hd - 0.4), F.p(hw + 0.3, l.y + hB - 0.1, -hd - 0.4), F.p(hw + 0.3, l.y + hF + 0.05, hd + 0.8), F.p(-hw - 0.3, l.y + hF + 0.05, hd + 0.8)];
    slope(G(d, mats.chapa), rq, 1, [0.66, 0.64, 0.62, 1]);
    // por baixo (quem entra no galpão olha para cima)
    const under = rq.map((q) => [q[0], q[1] - 0.04, q[2]] as V3);
    cim.quad(under[0]!, under[1]!, under[2]!, under[3]!, [0, -1, 0], [0, 0, l.w, 0, l.w, l.d, 0, l.d], [0.5, 0.5, 0.5, 1]);
    const sw = Math.min(l.w - 0.6, 10);
    const sh = sw / (ATLAS_W / ROW_PX);
    lbox(cim, F, 0, l.y + hF, hd + 0.7, sw + 0.3, sh + 0.3, 0.1, [0.1, 0.1, 0.1, 1]);
    sign(d, F, SIGN_BORRACHARIA, 0, hd + 0.76, l.y + hF + 0.15, sw);
    for (const s of [-1, 1]) met.beam(F.p(s * (hw - 0.4), l.y, hd + 0.6), F.p(s * (hw - 0.4), l.y + hF + sh + 0.3, hd + 0.6), 0.14, [0.3, 0.3, 0.32, 1]);
    // pilhas de pneus na frente e um compressor vermelho lá dentro
    const pneus = G(d, mats.escuro, false);
    const piles: Array<[number, number]> = [
      [-hw + 1, hd + 1.6],
      [-hw + 1.8, hd + 2.6],
      [hw - 1.2, hd + 1.4],
      [-hw + 1.2, -hd + 1.4],
      [-hw + 2.2, -hd + 1.4],
      [-hw + 1.2, -hd + 2.4],
    ];
    for (const [px, pz] of piles) {
      const p = F.p(px, 0, pz);
      const y = yardY(F, px, pz);
      const n = r.int(3, 7);
      for (let k = 0; k < n; k++) pneus.prism(p[0] + r.range(-0.04, 0.04), y + k * 0.23, p[2] + r.range(-0.04, 0.04), 0.34, 0.22, 10);
      collision.addCylinder(new Vector3(p[0], y, p[2]), n * 0.23, 0.36);
    }
    const cy = yardY(F, hw - 1.4, -hd + 1.2);
    lbox(cim, F, hw - 1.4, cy, -hd + 1.2, 1.2, 0.9, 0.6, [0.78, 0.14, 0.1, 1]);
    const cp = F.p(hw - 1.4, 0, -hd + 1.2);
    met.prism(cp[0], cy + 0.9, cp[2], 0.28, 0.9, 8, [0.78, 0.14, 0.1, 1]);
  };

  let containers = 0;
  for (const l of lots) {
    if (l.kind === "galpao") galpao(l);
    else if (l.kind === "fabrica") fabrica(l);
    else if (l.kind === "deposito") containers += deposito(l);
    else if (l.kind === "sitio") sitio(l);
    else if (l.kind === "padaria") padaria(l);
    else if (l.kind === "borracharia") borracharia(l);
    else continue;
    built++;
  }

  // pátios: malha própria por bairro (também é o chão da física)
  for (const [id, g] of yards) {
    const m = g.toMesh(`patios-${id}`, scene, false);
    if (!m) continue;
    m.material = mats.concreto;
    kit.register(m, { far: kit.ranges.fogCut });
    collision.addMesh(m);
  }
  return { buildings: built, containers };
}
