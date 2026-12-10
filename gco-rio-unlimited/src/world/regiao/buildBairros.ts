import type { BaseTexture } from "@babylonjs/core/Materials/Textures/baseTexture";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { createRng } from "../../core/math";
import { addWet, addWind } from "../../render/weatherMaterials";
import { addGrime } from "../../render/grimeMaterials";
import { Geo, type RGBA, type V3 } from "../favela/geo";
import { ROOF_TILE_M, roofTextures } from "../favela/textures";
import { LIGHT_COLORS } from "../orla/cityLights";
import { OrlaKit, scaleUVs } from "../orla/kit";
import { branchedTrunk, leafCardMaterial, leafCards, lobedCrown, scaledCrown } from "../orla/trees";
import * as T from "../orla/textures";
import type { Lot } from "./bairros";
import type { Region } from "./regiao";
import { buildAero } from "./buildAero";
import { buildAeroporto } from "./buildAeroporto";
import { buildApoio } from "./buildApoio";
import { buildTerminal } from "./buildTerminal";
import { buildLagoa } from "./buildLagoa";
import { type OesteCtx, buildOeste } from "./buildOeste";
import { type Counter, counterKeepClear } from "../balcoes/balcoes";
import { type BuiltBalcoes, buildBalcoes } from "../balcoes/buildBalcoes";
import { DISTRICTS, LARGOS, districtY } from "./plano";
import { TELHA_M, chapaTextures, gradilTexture, telhaTextures } from "./texturas";

/**
 * Prédios dos bairros novos, a partir dos lotes (bairros.ts):
 *
 * - Centro Antigo: sobrados coloniais coloridos, colados, com cantaria,
 *   cimalha, sacadas de ferro e telhado de telha colonial com beiral (ou
 *   platibanda); a igreja matriz com duas torres no meio do largo.
 * - Jardim do Alto: casas soltas com telhado de quatro águas, muro baixo na
 *   frente e árvore no quintal; árvores nas calçadas.
 * - Cais Velho: armazéns de oitão para a rua, portões de chapa e telhado de
 *   fibrocimento; escritórios do porto; o cais de pedra com cabeços e
 *   defensas, pátio de contêineres e dois guindastes.
 *
 * A geometria é acumulada por material e por bairro (uma malha de cada), com
 * UV exata em cada face. A colisão é uma caixa girada por prédio.
 */

export interface BuiltBairros {
  /** Prédios dos bairros novos (sem contar os lotes da cidade). */
  buildings: number;
  /** Sobrados, casas, galpões e igreja da cidade em grade, montados aqui também. */
  cityLots: number;
  triangles: number;
  meshes: number;
  containers: number;
  trees: number;
  /** Bancos do parque da lagoa (0 sem a lagoa). */
  lagoaBenches: number;
  /** Comércio de balcão (v0.17.0): lojas, carrinhos e caixas eletrônicos montados. */
  balcoes: BuiltBalcoes;
  /** Altura do topo do cais do porto (m; NaN sem o cais). A marina (v0.24.0) desce dele. */
  quayY: number;
}

type RGB = readonly [number, number, number];
interface Paint {
  wall: RGB;
  trim: RGB;
  shutter: RGB;
}

/** Tintas dos sobrados: parede, cantaria/molduras e folhas das janelas (0..255). */
const COLONIAL: readonly Paint[] = [
  { wall: [226, 186, 88], trim: [246, 242, 232], shutter: [44, 92, 66] }, // ocre
  { wall: [212, 140, 128], trim: [246, 242, 232], shutter: [54, 80, 118] }, // rosa antigo
  { wall: [116, 154, 190], trim: [246, 242, 232], shutter: [112, 66, 42] }, // azul colonial
  { wall: [242, 238, 228], trim: [74, 112, 160], shutter: [74, 112, 160] }, // branco com barra azul
  { wall: [192, 106, 74], trim: [240, 232, 214], shutter: [44, 92, 66] }, // terracota
  { wall: [148, 178, 130], trim: [246, 242, 232], shutter: [112, 66, 42] }, // verde
  { wall: [236, 214, 160], trim: [176, 122, 72], shutter: [128, 42, 40] }, // creme com barra ocre
  { wall: [188, 166, 206], trim: [246, 242, 232], shutter: [44, 92, 66] }, // lilás
  { wall: [232, 152, 104], trim: [246, 242, 232], shutter: [54, 80, 118] }, // salmão
];
const IGREJA: Paint = { wall: [244, 242, 236], trim: [200, 188, 162], shutter: [54, 80, 118] };
const CASA: readonly RGBA[] = [
  [0.96, 0.92, 0.8, 1],
  [0.95, 0.86, 0.62, 1],
  [0.92, 0.76, 0.66, 1],
  [0.78, 0.86, 0.9, 1],
  [0.8, 0.88, 0.78, 1],
  [0.94, 0.94, 0.92, 1],
  [0.94, 0.82, 0.84, 1],
  [0.86, 0.82, 0.74, 1],
];
const ARMAZEM: readonly RGBA[] = [
  [0.74, 0.42, 0.34, 1], // tijolo pintado
  [0.86, 0.72, 0.46, 1], // ocre gasto
  [0.58, 0.68, 0.76, 1], // azul desbotado
  [0.74, 0.74, 0.72, 1], // cinza
  [0.62, 0.72, 0.6, 1], // verde gasto
];
const ESCRITORIO: readonly RGBA[] = [
  [0.94, 0.91, 0.84, 1],
  [0.88, 0.8, 0.64, 1],
  [0.8, 0.85, 0.88, 1],
  [0.92, 0.82, 0.74, 1],
  [0.8, 0.84, 0.76, 1],
];
const CONTAINER: readonly RGBA[] = [
  [0.2, 0.38, 0.62, 1],
  [0.7, 0.18, 0.14, 1],
  [0.16, 0.46, 0.32, 1],
  [0.86, 0.46, 0.14, 1],
  [0.62, 0.64, 0.66, 1],
  [0.92, 0.92, 0.9, 1],
  [0.86, 0.74, 0.18, 1],
  [0.46, 0.3, 0.2, 1],
  [0.2, 0.56, 0.64, 1],
];
const WHITE: RGBA = [1, 1, 1, 1];
const rgba = (c: RGB, k = 1): RGBA => [(c[0] / 255) * k, (c[1] / 255) * k, (c[2] / 255) * k, 1];

/** Pátio do porto: entre o cais (z = −41,5) e a calçada da Avenida do Cais, fora da estrada do costão. */
export const PATIO = { x0: -1300, x1: -848, z0: -41.5, z1: 64.4 } as const;

/** Referencial de um lote: x local para a direita de quem sai pela frente, z local para a frente. */
export class Frame {
  readonly c: number;
  readonly s: number;
  constructor(
    readonly x: number,
    readonly z: number,
    readonly yaw: number,
  ) {
    this.c = Math.cos(yaw);
    this.s = Math.sin(yaw);
  }
  p(lx: number, y: number, lz: number): V3 {
    return [this.x + this.c * lx + this.s * lz, y, this.z - this.s * lx + this.c * lz];
  }
  dir(lx: number, lz: number): V3 {
    const x = this.c * lx + this.s * lz;
    const z = -this.s * lx + this.c * lz;
    const l = Math.hypot(x, z) || 1;
    return [x / l, 0, z / l];
  }
}

function sub(a: V3, b: V3): V3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}
function cross(a: V3, b: V3): V3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}
function unit(a: V3): V3 {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
}

/**
 * Parede vertical de A até B (A fica à esquerda de quem olha de fora), de y0
 * a y1, com a UV [u0, v0, u1, v1].
 */
export function wall(g: Geo, F: Frame, ax: number, az: number, bx: number, bz: number, y0: number, y1: number, uv: readonly number[], color: RGBA = WHITE): void {
  const n = F.dir(bz - az, -(bx - ax));
  const [u0, v0, u1, v1] = uv as [number, number, number, number];
  g.quad(F.p(ax, y0, az), F.p(bx, y0, bz), F.p(bx, y1, bz), F.p(ax, y1, az), n, [u0, v0, u1, v0, u1, v1, u0, v1], color);
}

/** Oitão: triângulo vertical sobre a linha A–B (A à esquerda de quem olha de fora), com o topo em (tx, ty, tz). */
export function gable(g: Geo, F: Frame, ax: number, az: number, bx: number, bz: number, y0: number, tx: number, ty: number, tz: number, uv: readonly number[], color: RGBA = WHITE): void {
  const n = F.dir(bz - az, -(bx - ax));
  const [u0, v0, u1, v1] = uv as [number, number, number, number];
  g.tri(F.p(ax, y0, az), F.p(bx, y0, bz), F.p(tx, ty, tz), n, [u0, v0, u1, v0, (u0 + u1) / 2, v1], color);
}

/**
 * Água de telhado (quadrilátero ou triângulo) com UV em metros/escala: u ao
 * longo do beiral (de a para b), v subindo a água. A normal aponta para cima.
 */
export function slope(g: Geo, pts: V3[], scale: number, color: RGBA = WHITE): void {
  const [a, b] = [pts[0]!, pts[1]!];
  const along = unit(sub(b, a));
  let n = unit(cross(sub(pts[1]!, pts[0]!), sub(pts[pts.length - 1]!, pts[0]!)));
  if (n[1] < 0) n = [-n[0], -n[1], -n[2]];
  const up = cross(n, along);
  const upDir: V3 = up[1] < 0 ? [-up[0], -up[1], -up[2]] : up;
  const uv = pts.flatMap((p) => {
    const d = sub(p, a);
    return [(d[0] * along[0] + d[1] * along[1] + d[2] * along[2]) / scale, (d[0] * upDir[0] + d[1] * upDir[1] + d[2] * upDir[2]) / scale];
  });
  if (pts.length === 4) g.quad(pts[0]!, pts[1]!, pts[2]!, pts[3]!, n, uv, color);
  else g.tri(pts[0]!, pts[1]!, pts[2]!, n, uv, color);
}

/** Caixa no referencial do lote (centro local, base em y0). */
export function lbox(g: Geo, F: Frame, lx: number, y0: number, lz: number, w: number, h: number, d: number, color: RGBA = WHITE, faces?: { top?: boolean; bottom?: boolean; sides?: boolean }): void {
  const c = F.p(lx, y0, lz);
  g.box(c[0], y0, c[2], w, h, d, F.yaw, color, faces);
}

export function buildBairros(kit: OrlaKit, region: Region, lots: readonly Lot[], counters: readonly Counter[] = []): BuiltBairros {
  const { scene, collision, textures } = kit;
  const net = region.net;
  const size = kit.profile.level === "low" ? 256 : 512;
  const emissive: PBRMaterial[] = [];

  // ---------------------------------------------------------------- materiais
  const facadeMat = (name: string, tex: T.FacadeTextures, albedo: BaseTexture): PBRMaterial => {
    const m = new PBRMaterial(name, scene);
    m.albedoTexture = albedo;
    m.metallicTexture = tex.metalRough;
    m.useRoughnessFromMetallicTextureGreen = true;
    m.useMetallnessFromMetallicTextureBlue = true;
    m.useRoughnessFromMetallicTextureAlpha = false;
    m.metallic = 1;
    m.roughness = 1;
    m.bumpTexture = tex.normal;
    tex.normal.level = 0.9;
    m.invertNormalMapX = true;
    m.emissiveTexture = tex.emissive;
    m.emissiveColor = Color3.White();
    m.emissiveIntensity = 0;
    m.environmentIntensity = 0.85;
    addWet(m, { darken: 0.78, vertical: 0.6 });
    addGrime(m, "parede");
    emissive.push(m);
    return m;
  };
  const colonialTex = T.facadeTextures(scene, "colonial", size, 411, COLONIAL[0]);
  const colonialMats = COLONIAL.map((p, i) => facadeMat(`sobrado-${i}`, colonialTex, i === 0 ? colonialTex.albedo : T.facadeAlbedo(scene, "colonial", size, 411, p, `sobrado-cor-${i}`)));
  const igrejaMat = facadeMat("igreja", colonialTex, T.facadeAlbedo(scene, "colonial", size, 411, IGREJA, "igreja-cor"));
  const plain = T.PLAIN_UV;
  // casas: estilo clássico, a tinta de cada uma vem da cor do vértice
  const classicTex = T.facadeTextures(scene, "classic", size, 412);
  const casaMat = facadeMat("casas", classicTex, classicTex.albedo);
  const armazemTex = T.facadeTextures(scene, "armazem", size, 413);
  const armazemMat = facadeMat("armazens", armazemTex, armazemTex.albedo);
  const decoTex = T.facadeTextures(scene, "deco", size, 414);
  const escritorioMat = facadeMat("escritorios-porto", decoTex, decoTex.albedo);

  const telha = telhaTextures(scene, size, 415);
  const matTelha = kit.pbr("telha-colonial", Color3.White(), 0.82, telha.albedo);
  matTelha.bumpTexture = telha.normal;
  matTelha.invertNormalMapX = true;
  matTelha.environmentIntensity = 0.5;
  addWet(matTelha, { darken: 0.66 });
  addGrime(matTelha, "telhado");
  const fibro = roofTextures(scene, size, 416);
  const matFibro = kit.pbr("telhado-armazens", Color3.White(), 0.86, fibro.albedo);
  matFibro.bumpTexture = fibro.normal;
  matFibro.invertNormalMapX = true;
  matFibro.environmentIntensity = 0.5;
  addWet(matFibro, { darken: 0.7 });
  addGrime(matFibro, "telhado");
  const chapa = chapaTextures(scene, kit.high ? 256 : 128, 417);
  const matChapa = kit.pbr("chapa-ondulada", Color3.White(), 0.55, chapa.albedo);
  matChapa.bumpTexture = chapa.normal;
  matChapa.invertNormalMapX = true;
  matChapa.metallic = 0.35;
  addWet(matChapa, { darken: 0.8, vertical: 0.8 });
  addGrime(matChapa, "telhado", { rust: 0.85 });
  const matPedra = textures.surface("pedra", { tile: 2.4, env: 0.4, tint: new Color3(0.86, 0.82, 0.74) });
  addWet(matPedra, { darken: 0.7, vertical: 0.6 });
  addGrime(matPedra, "parede", { amount: 0.6 });
  const matCimalha = kit.pbr("cimalha", Color3.White(), 0.7);
  matCimalha.environmentIntensity = 0.7;
  addWet(matCimalha, { darken: 0.8, vertical: 0.6 });
  addGrime(matCimalha, "parede", { amount: 0.7 });
  const matMadeira = textures.surface("madeira", { tile: 1.4, env: 0.3, tint: new Color3(0.72, 0.6, 0.5) });
  const matCalcada = textures.surface("calcada", { tile: 2, env: 0.3 });
  addWet(matCalcada, { puddles: 0.6, darken: 0.7 });
  addGrime(matCalcada, "piso");
  // pátio do porto e cais: asfalto gasto (o concreto da biblioteca puxa para o marrom)
  const matConcreto = textures.surface("asfalto", { tile: 9, env: 0.3, tint: new Color3(0.86, 0.86, 0.86) });
  addWet(matConcreto, { puddles: 0.7, darken: 0.65 });
  addGrime(matConcreto, "piso");
  const matMetal = kit.pbr("metal-porto", Color3.White(), 0.45);
  matMetal.metallic = 0.6;
  addWet(matMetal, { darken: 0.85, vertical: 0.8 });
  const matEscuro = kit.pbr("vaos-escuros", new Color3(0.05, 0.05, 0.06), 0.9);
  // ar-condicionado nas fachadas (v0.29.0): caixa clara, grade escura do ventilador
  const matAc = kit.pbr("ar-condicionado-bairros", new Color3(0.84, 0.84, 0.81), 0.45);
  addWet(matAc, { darken: 0.85, vertical: 0.5 });
  addGrime(matAc, "parede", { amount: 0.5 });
  const matGradil = kit.pbr("gradil", Color3.White(), 0.5, gradilTexture(scene));
  matGradil.useAlphaFromAlbedoTexture = true;
  matGradil.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHATEST;
  matGradil.alphaCutOff = 0.5;
  matGradil.backFaceCulling = false;
  matGradil.metallic = 0.5;

  // ---------------------------------------------- acumuladores por bairro
  const geos = new Map<string, { g: Geo; mat: PBRMaterial; colors: boolean; cast: boolean }>();
  const G = (district: string, mat: PBRMaterial, colors = true, cast = true): Geo => {
    const key = `${district}|${mat.name}`;
    let e = geos.get(key);
    if (!e) geos.set(key, (e = { g: new Geo(), mat, colors, cast }));
    return e.g;
  };

  const solid = (F: Frame, y0: number, y1: number, w: number, d: number, lx = 0, lz = 0) =>
    collision.addBox(new Vector3(...F.p(lx, (y0 + y1) / 2, lz)), new Vector3(w, y1 - y0, d), F.yaw);

  /**
   * Aparelhos de ar-condicionado nos pilares entre as janelas da frente
   * (passe visual, v0.29.0). `floorY(k)` = piso do andar k; sorteio próprio do
   * lote (não muda o resto do bairro).
   */
  const airCon = (l: Lot, F: Frame, hd: number, bays: number, floors: number, floorY: (k: number) => number, chance: number) => {
    const r = createRng(l.seed + 7919);
    const bw = l.w / bays;
    const hw = l.w / 2;
    for (let k = 1; k < floors; k++) {
      for (let j = 1; j < bays; j++) {
        if (!r.chance(chance)) continue;
        const x = hw - j * bw;
        const y = floorY(k) + r.range(0.85, 1.25);
        lbox(G(l.district, matAc, false, false), F, x, y, hd + 0.21, 0.74, 0.5, 0.42);
        lbox(G(l.district, matEscuro, false), F, x - 0.1, y + 0.06, hd + 0.425, 0.38, 0.38, 0.01);
      }
    }
  };

  // ------------------------------------------------------------- sobrados
  const sobrado = (l: Lot) => {
    const F = new Frame(l.x, l.z, l.yaw);
    const r = createRng(l.seed);
    const pal = l.color % COLONIAL.length;
    const paint = COLONIAL[pal]!;
    const fac = G(l.district, colonialMats[pal]!, false);
    const hw = l.w / 2;
    const hd = l.d / 2;
    const base = Math.min(l.y, l.ground) - 1.6;
    const f0 = 4.1;
    const fN = 3.7;
    const top = l.y + f0 + (l.floors - 1) * fN;
    const nb = Math.max(2, Math.round(l.w / 3.3));
    const bw = l.w / nb;
    const off = r.int(0, 3) * 0.25;
    const pu = plain.colonial;
    // fachadas da frente e dos fundos, andar por andar (o térreo é mais alto)
    for (let k = 0; k < l.floors; k++) {
      const y0 = k === 0 ? l.y : l.y + f0 + (k - 1) * fN;
      const y1 = k === 0 ? l.y + f0 : y0 + fN;
      const v0 = (k % 2) * 0.5;
      wall(fac, F, hw, hd, -hw, hd, y0, y1, [off, v0, off + nb / 4, v0 + 0.5]);
      wall(fac, F, -hw, -hd, hw, -hd, y0, y1, [off + 0.5, v0, off + 0.5 + nb / 4, v0 + 0.5]);
    }
    // laterais lisas (empenas: ficam coladas no vizinho; na esquina aparecem)
    wall(fac, F, hw, -hd, hw, hd, l.y, top, pu);
    wall(fac, F, -hw, hd, -hw, -hd, l.y, top, pu);
    // embasamento de pedra (soco), descendo até o chão em ladeira
    lbox(G(l.district, matPedra, false), F, 0, base, 0, l.w + 0.12, l.y + 0.34 - base, l.d + 0.12, WHITE, { top: false });
    const trim = rgba(paint.trim);
    const cim = G(l.district, matCimalha);
    // cunhais (pilastras nas quinas da frente) e cimalha no alto
    for (const s of [1, -1]) lbox(cim, F, s * (hw - 0.24), l.y + 0.34, hd + 0.05, 0.48, top - l.y - 0.34, 0.14, trim, { top: false });
    lbox(cim, F, 0, top - 0.42, hd + 0.16, l.w + 0.3, 0.42, 0.34, trim);
    lbox(cim, F, 0, top - 0.3, -hd - 0.08, l.w + 0.1, 0.3, 0.18, trim);
    // porta de madeira num vão do térreo (cobre a porta-janela pintada)
    const door = r.int(0, nb - 1);
    const doorColor = rgba(paint.shutter, 1.6);
    lbox(G(l.district, matMadeira), F, hw - (door + 0.5) * bw, l.y, hd + 0.06, bw * 0.36 + 0.06, 3.25, 0.1, doorColor);
    lbox(G(l.district, matPedra, false), F, hw - (door + 0.5) * bw, l.y, hd + 0.2, bw * 0.46, 0.16, 0.42);
    // sacadas de ferro nos andares de cima
    const sacadas = l.floors > 1 && r.chance(0.65);
    if (!sacadas) airCon(l, F, hd, nb, l.floors, (k) => l.y + f0 + (k - 1) * fN, 0.25);
    if (sacadas) {
      const grade = G(l.district, matGradil, false, false);
      const corrida = r.chance(0.3);
      for (let k = 1; k < l.floors; k++) {
        const y = l.y + f0 + (k - 1) * fN + 0.32;
        const spans = corrida ? [[-hw + 0.5, hw - 0.5]] : Array.from({ length: nb }, (_, i) => [hw - (i + 1) * bw + bw * 0.22, hw - i * bw - bw * 0.22]);
        for (const [x0, x1] of spans as Array<[number, number]>) {
          const cx = (x0 + x1) / 2;
          const sw = x1 - x0;
          lbox(G(l.district, matPedra, false), F, cx, y - 0.14, hd + 0.32, sw, 0.14, 0.64, WHITE, { bottom: true });
          wall(grade, F, x1, hd + 0.62, x0, hd + 0.62, y, y + 1.0, [0, 0, sw, 1]);
          wall(grade, F, x0, hd + 0.62, x0, hd + 0.02, y, y + 1.0, [0, 0, 0.6, 1]);
          wall(grade, F, x1, hd + 0.02, x1, hd + 0.62, y, y + 1.0, [0, 0, 0.6, 1]);
        }
      }
    }
    // telhado: duas águas com cumeeira paralela à rua; às vezes atrás de platibanda
    const roof = G(l.district, matTelha);
    const tone: RGBA = [r.range(0.88, 1.05), r.range(0.86, 1), r.range(0.86, 1), 1];
    const platibanda = r.chance(0.3);
    const tan = platibanda ? 0.3 : r.range(0.42, 0.52);
    const oF = platibanda ? -0.3 : 0.6;
    const oB = 0.45;
    const ridge = top + hd * tan;
    const eF = top - oF * tan;
    const eB = top - oB * tan;
    const ex = hw + 0.04;
    slope(roof, [F.p(-ex, eF, hd + oF), F.p(ex, eF, hd + oF), F.p(ex, ridge, 0), F.p(-ex, ridge, 0)], TELHA_M, tone);
    slope(roof, [F.p(ex, eB, -hd - oB), F.p(-ex, eB, -hd - oB), F.p(-ex, ridge, 0), F.p(ex, ridge, 0)], TELHA_M, tone);
    // cumeeira e oitões laterais
    const ridgeBar = F.p(-ex, ridge + 0.06, 0);
    const ridgeEnd = F.p(ex, ridge + 0.06, 0);
    roof.beam(ridgeBar, ridgeEnd, 0.24, tone);
    gable(fac, F, hw, -hd, hw, hd, top, hw, ridge, 0, pu);
    gable(fac, F, -hw, hd, -hw, -hd, top, -hw, ridge, 0, pu);
    // forro do beiral (visto de baixo)
    const forro = G(l.district, matMadeira);
    if (!platibanda) forro.quad(F.p(-hw, eF, hd + oF), F.p(hw, eF, hd + oF), F.p(hw, top, hd), F.p(-hw, top, hd), F.dir(0, 1).map((v, i) => (i === 1 ? -0.8 : v * 0.6)) as unknown as V3, [0, 0, l.w, 0, l.w, 0.6, 0, 0.6], [0.8, 0.7, 0.6, 1]);
    forro.quad(F.p(hw, eB, -hd - oB), F.p(-hw, eB, -hd - oB), F.p(-hw, top, -hd), F.p(hw, top, -hd), F.dir(0, -1).map((v, i) => (i === 1 ? -0.8 : v * 0.6)) as unknown as V3, [0, 0, l.w, 0, l.w, 0.5, 0, 0.5], [0.8, 0.7, 0.6, 1]);
    if (platibanda) {
      // platibanda: a fachada sobe 1,1 m acima da cimalha e esconde o telhado
      const pt = top + 1.1;
      wall(fac, F, hw, hd, -hw, hd, top, pt, pu);
      lbox(cim, F, 0, top, hd - 0.13, l.w, 1.1, 0.24, trim, { top: false });
      lbox(cim, F, 0, pt, hd - 0.05, l.w + 0.16, 0.16, 0.4, trim);
      // vaso de louça ou pinha nas pontas
      for (const s of [1, -1]) cim.prism(...(F.p(s * (hw - 0.3), 0, hd - 0.05).filter((_, i) => i !== 1) as [number, number]).flatMap((v, i) => (i === 0 ? [v, pt + 0.16] : [v])) as [number, number, number], 0.16, 0.5, 8, trim, true, 0.04);
    }
    solid(F, base, top, l.w, l.d);
  };

  // --------------------------------------------------------------- igreja
  const igreja = (l: Lot) => {
    const F = new Frame(l.x, l.z, l.yaw);
    const d = l.district;
    const fac = G(d, igrejaMat, false);
    const rustica = G(d, matPedra, false);
    // cantaria: pedra lisa e clara (pilastras, cimalhas, molduras, cruz)
    const canto = G(d, matCimalha);
    const pedraCor = rgba(IGREJA.trim);
    const pedra = {
      beam: (a: V3, b: V3, t: number) => canto.beam(a, b, t, pedraCor),
    };
    const pbox = (lx: number, y0: number, lz: number, w: number, h: number, dd: number, faces?: { top?: boolean; bottom?: boolean; sides?: boolean }) => lbox(canto, F, lx, y0, lz, w, h, dd, pedraCor, faces);
    const pu = plain.colonial;
    const hw = l.w / 2;
    const hd = l.d / 2;
    const base = Math.min(l.y, l.ground) - 1.6;
    const H = 12;
    const top = l.y + H;
    const tw = 4.6; // torre
    const tx = hw - tw / 2;
    const tz = hd - tw / 2 + 0.6;
    const ttop = l.y + 20;
    // embasamento e escadaria do adro
    lbox(rustica, F, 0, base, 0, l.w + 0.2, l.y + 0.5 - base, l.d + 0.2, WHITE, { top: true });
    for (let i = 0; i < 3; i++) lbox(rustica, F, 0, base, hd + 0.8 + i * 0.45, 9 - i * 0.6, l.y + 0.5 - base - i * 0.16 - 0.16, 0.5, WHITE);
    const y0 = l.y + 0.5;
    // nave: laterais com duas fileiras de janelas, fundo liso com oitão
    const nbS = Math.round((l.d - tw) / 4.4);
    wall(fac, F, hw, -hd, hw, hd - tw, y0, top, [0, 0, nbS / 4, 1]);
    wall(fac, F, -hw, hd - tw, -hw, -hd, y0, top, [0.5, 0, 0.5 + nbS / 4, 1]);
    wall(fac, F, -hw, -hd, hw, -hd, y0, top, pu);
    const tan = 0.48;
    const ridge = top + hw * tan;
    gable(fac, F, -hw, -hd, hw, -hd, top, 0, ridge, -hd, pu);
    // frente entre as torres, frontão triangular e o fundo dele (oitão da nave)
    const cw = hw - tw;
    wall(fac, F, cw, hd, -cw, hd, y0, top, pu);
    gable(fac, F, hw, hd - 0.06, -hw, hd - 0.06, top, 0, ridge, hd - 0.06, pu);
    gable(fac, F, cw + 0.2, hd + 0.02, -cw - 0.2, hd + 0.02, top, 0, ridge + 0.3, hd + 0.02, pu);
    const apex = F.p(0, ridge + 0.5, hd + 0.2);
    pedra.beam(F.p(cw + 0.5, top + 0.1, hd + 0.2), apex, 0.45);
    pedra.beam(F.p(-cw - 0.5, top + 0.1, hd + 0.2), apex, 0.45);
    pbox(0, top - 0.4, hd + 0.12, 2 * cw + 0.8, 0.55, 0.5);
    // cruz no alto do frontão
    pedra.beam(F.p(0, ridge + 0.5, hd + 0.2), F.p(0, ridge + 2.6, hd + 0.2), 0.22);
    pedra.beam(F.p(-0.6, ridge + 1.9, hd + 0.2), F.p(0.6, ridge + 1.9, hd + 0.2), 0.2);
    // portada: moldura de cantaria, porta de madeira, janela do coro e óculo
    pbox(0, y0, hd + 0.03, 3.9, 6.1, 0.14);
    lbox(G(d, matMadeira), F, 0, y0, hd + 0.08, 2.9, 5.2, 0.14, [0.62, 0.42, 0.3, 1]);
    pbox(0, y0 + 7, hd + 0.03, 2.5, 3.3, 0.14);
    lbox(G(d, matEscuro, false), F, 0, y0 + 7.3, hd + 0.08, 1.8, 2.7, 0.14);
    pbox(0, ridge - 2.6, hd + 0.05, 1.5, 1.5, 0.16);
    lbox(G(d, matEscuro, false), F, 0, ridge - 2.4, hd + 0.11, 1.05, 1.1, 0.14);
    for (const s of [1, -1]) pbox(s * cw, y0, hd + 0.06, 0.6, H - 0.4, 0.22, { top: false });
    // torres: corpo liso, cunhais, sineira aberta, cimalhas e coruchéu
    for (const s of [1, -1]) {
      const cx = s * tx;
      const x0 = cx - tw / 2;
      const x1 = cx + tw / 2;
      const z0 = tz - tw / 2;
      const z1 = tz + tw / 2;
      wall(fac, F, x1, z1, x0, z1, y0, ttop, pu);
      wall(fac, F, x0, z0, x1, z0, y0, ttop, pu);
      wall(fac, F, x1, z0, x1, z1, y0, ttop, pu);
      wall(fac, F, x0, z1, x0, z0, y0, ttop, pu);
      for (const [qx, qz] of [[x0, z0], [x0, z1], [x1, z0], [x1, z1]] as const) pbox(qx, y0, qz, 0.5, ttop - y0, 0.5, { top: false });
      pbox(cx, top - 0.4, tz, tw + 0.5, 0.5, tw + 0.5);
      pbox(cx, ttop - 0.5, tz, tw + 0.6, 0.6, tw + 0.6);
      // sineira: um vão escuro em arco em cada face (com o sino aparecendo no meio)
      const bell: Array<[number, number, number, number]> = [[cx, z1 + 0.03, 1.7, 0.08], [cx, z0 - 0.03, 1.7, 0.08]];
      for (const [bx, bz, bwid, bd] of bell) lbox(G(d, matEscuro, false), F, bx, top + 2.4, bz, bwid, 3.2, bd);
      for (const bz of [tz]) {
        lbox(G(d, matEscuro, false), F, x1 + 0.03, top + 2.4, bz, 0.08, 3.2, 1.7);
        lbox(G(d, matEscuro, false), F, x0 - 0.03, top + 2.4, bz, 0.08, 3.2, 1.7);
      }
      // janelinhas da torre (relógio de um lado)
      pbox(cx, top - 3.4, z1 + 0.02, 1.2, 1.9, 0.1);
      lbox(G(d, matEscuro, false), F, cx, top - 3.2, z1 + 0.06, 0.8, 1.5, 0.1);
      // coruchéu: pirâmide de quatro faces com telha e pinha no alto
      const ry = ttop + 0.1;
      const peak = F.p(cx, ry + 4.6, tz);
      const c00 = F.p(x0 - 0.2, ry, z0 - 0.2);
      const c10 = F.p(x1 + 0.2, ry, z0 - 0.2);
      const c11 = F.p(x1 + 0.2, ry, z1 + 0.2);
      const c01 = F.p(x0 - 0.2, ry, z1 + 0.2);
      const roofT = G(d, matTelha);
      const tint: RGBA = [0.62, 0.66, 0.74, 1]; // telha vidrada azulada
      slope(roofT, [c01, c11, peak], TELHA_M, tint);
      slope(roofT, [c11, c10, peak], TELHA_M, tint);
      slope(roofT, [c10, c00, peak], TELHA_M, tint);
      slope(roofT, [c00, c01, peak], TELHA_M, tint);
      pedra.beam(F.p(cx, ry + 4.4, tz), F.p(cx, ry + 6.2, tz), 0.18);
      pedra.beam(F.p(cx - 0.5, ry + 5.6, tz), F.p(cx + 0.5, ry + 5.6, tz), 0.16);
      solid(F, base, ttop, tw, tw, cx, tz);
    }
    // telhado da nave: duas águas ao longo do comprimento
    const roof = G(d, matTelha);
    const o = 0.5;
    const eY = top - o * tan;
    slope(roof, [F.p(hw + o, eY, -hd - o), F.p(hw + o, eY, hd - 0.1), F.p(0, ridge, hd - 0.1), F.p(0, ridge, -hd - o)], TELHA_M);
    slope(roof, [F.p(-hw - o, eY, hd - 0.1), F.p(-hw - o, eY, -hd - o), F.p(0, ridge, -hd - o), F.p(0, ridge, hd - 0.1)], TELHA_M);
    roof.beam(F.p(0, ridge + 0.06, -hd - o), F.p(0, ridge + 0.06, hd - 0.1), 0.26);
    lbox(G(d, matCimalha), F, hw + 0.12, top - 0.4, -tw / 2, 0.3, 0.4, l.d - tw, rgba(IGREJA.trim));
    lbox(G(d, matCimalha), F, -hw - 0.12, top - 0.4, -tw / 2, 0.3, 0.4, l.d - tw, rgba(IGREJA.trim));
    solid(F, base, top, l.w, l.d);
    // à noite, dois refletores no adro iluminam a fachada
    for (const s of [1, -1]) {
      const p = F.p(s * 5, y0 + 0.4, hd + 9);
      const t = F.p(0, top - 2, hd);
      kit.cityLights.add({
        position: new Vector3(...p),
        direction: new Vector3(t[0] - p[0], t[1] - p[1], t[2] - p[2]),
        color: LIGHT_COLORS.shopWarm,
        intensity: 900,
        range: 34,
        angle: 1.1,
        inner: 0.6,
      });
    }
  };

  // ----------------------------------------------- casas do Jardim do Alto
  const treeSpots: TreeSpot[] = [];
  const casa = (l: Lot) => {
    const F = new Frame(l.x, l.z, l.yaw);
    const r = createRng(l.seed);
    const d = l.district;
    const color = CASA[l.color % CASA.length]!;
    const fac = G(d, casaMat);
    const hw = l.w / 2;
    const hd = l.d / 2;
    const fh = 3.1;
    const y0 = l.y + 0.3;
    const top = y0 + l.floors * fh;
    const base = Math.min(l.y, l.ground) - 1.4;
    const nb = Math.max(2, Math.round(l.w / 3.4));
    const ns = Math.max(2, Math.round(l.d / 3.4));
    const off = r.int(0, 3) * 0.25;
    for (let k = 0; k < l.floors; k++) {
      const a = y0 + k * fh;
      const v0 = (k % 2) * 0.5;
      wall(fac, F, hw, hd, -hw, hd, a, a + fh, [off, v0, off + nb / 4, v0 + 0.5], color);
      wall(fac, F, -hw, -hd, hw, -hd, a, a + fh, [off + 0.25, v0, off + 0.25 + nb / 4, v0 + 0.5], color);
      wall(fac, F, hw, -hd, hw, hd, a, a + fh, [off + 0.5, v0, off + 0.5 + ns / 4, v0 + 0.5], color);
      wall(fac, F, -hw, hd, -hw, -hd, a, a + fh, [off + 0.75, v0, off + 0.75 + ns / 4, v0 + 0.5], color);
    }
    const cim = G(d, matCimalha);
    const dark: RGBA = [color[0] * 0.62, color[1] * 0.6, color[2] * 0.58, 1];
    lbox(cim, F, 0, base, 0, l.w + 0.1, y0 + 0.1 - base, l.d + 0.1, dark, { top: false });
    // porta e degraus
    const door = r.int(0, nb - 1);
    const dx = hw - (door + 0.5) * (l.w / nb);
    lbox(G(d, matMadeira), F, dx, y0, hd + 0.05, 1.05, 2.25, 0.1, [0.75, 0.55, 0.4, 1]);
    lbox(G(d, matPedra, false), F, dx, l.y, hd + 0.5, 1.8, 0.3, 1.0);
    // telhado de quatro águas
    const roof = G(d, matTelha);
    const tone: RGBA = [r.range(0.86, 1.04), r.range(0.84, 1), r.range(0.84, 1), 1];
    const o = 0.7;
    const tan = r.range(0.46, 0.56);
    const eY = top - o * tan;
    const ow = hw + o;
    const od = hd + o;
    const along = l.w >= l.d; // cumeeira ao longo da frente
    const half = along ? od : ow;
    const ridgeY = eY + half * tan;
    const rl = Math.max(0, (along ? ow : od) - half);
    const P = (x: number, y: number, z: number) => F.p(x, y, z);
    if (along) {
      slope(roof, [P(-ow, eY, od), P(ow, eY, od), P(rl, ridgeY, 0), P(-rl, ridgeY, 0)], TELHA_M, tone);
      slope(roof, [P(ow, eY, -od), P(-ow, eY, -od), P(-rl, ridgeY, 0), P(rl, ridgeY, 0)], TELHA_M, tone);
      slope(roof, [P(ow, eY, od), P(ow, eY, -od), P(rl, ridgeY, 0)], TELHA_M, tone);
      slope(roof, [P(-ow, eY, -od), P(-ow, eY, od), P(-rl, ridgeY, 0)], TELHA_M, tone);
      if (rl > 0.1) roof.beam(P(-rl, ridgeY + 0.05, 0), P(rl, ridgeY + 0.05, 0), 0.22, tone);
    } else {
      slope(roof, [P(ow, eY, od), P(ow, eY, -od), P(0, ridgeY, -rl), P(0, ridgeY, rl)], TELHA_M, tone);
      slope(roof, [P(-ow, eY, -od), P(-ow, eY, od), P(0, ridgeY, rl), P(0, ridgeY, -rl)], TELHA_M, tone);
      slope(roof, [P(-ow, eY, od), P(ow, eY, od), P(0, ridgeY, rl)], TELHA_M, tone);
      slope(roof, [P(ow, eY, -od), P(-ow, eY, -od), P(0, ridgeY, -rl)], TELHA_M, tone);
      if (rl > 0.1) roof.beam(P(0, ridgeY + 0.05, -rl), P(0, ridgeY + 0.05, rl), 0.22, tone);
    }
    // forro do beiral: anel horizontal por baixo, entre a parede e a beira
    const forro = G(d, matCimalha);
    const ring: Array<[number, number, number, number]> = [
      [-hw, hd, hw, hd],
      [hw, hd, hw, -hd],
      [hw, -hd, -hw, -hd],
      [-hw, -hd, -hw, hd],
    ];
    for (const [ax, az, bx, bz] of ring) {
      const sx = (v: number) => (v > 0 ? v + o : v - o);
      forro.quad(P(ax, eY, az), P(bx, eY, bz), P(sx(bx), eY, sx(bz)), P(sx(ax), eY, sx(az)), [0, -1, 0], [0, 0, 1, 0, 1, 1, 0, 1], [0.92, 0.9, 0.86, 1]);
    }
    solid(F, base, top, l.w, l.d);
    // muro baixo na frente (com a entrada da garagem) e nas laterais do quintal
    const setback = 5;
    const fz = hd + setback - 0.25;
    const wallH = r.range(1.0, 1.5);
    const mur = G(d, matCimalha);
    const murColor: RGBA = r.chance(0.5) ? color : [0.93, 0.92, 0.88, 1];
    const gate = r.chance(0.5) ? 1 : -1;
    const gx0 = gate * (hw - 3.4);
    const gx1 = gate * (hw + 0.2);
    const ends = [-hw - 0.9, Math.min(gx0, gx1), Math.max(gx0, gx1), hw + 0.9];
    const segs: Array<[number, number]> = [
      [ends[0]!, ends[1]!],
      [ends[2]!, ends[3]!],
    ];
    const clear = (lx: number, lz: number) => {
      const p = F.p(lx, 0, lz);
      return net.clearance(p[0], p[2]) > 0.15;
    };
    for (const [a0, a1] of segs) {
      let x0 = a0;
      let x1 = a1;
      // nas curvas a ponta do muro pode chegar na calçada: encurta
      while (x1 - x0 > 0.6 && !clear(x0, fz)) x0 += 0.3;
      while (x1 - x0 > 0.6 && !clear(x1, fz)) x1 -= 0.3;
      if (x1 - x0 < 0.6) continue;
      const cx = (x0 + x1) / 2;
      const yb = Math.min(l.y, l.ground) - 0.6;
      lbox(mur, F, cx, yb, fz, x1 - x0, l.y + wallH - yb, 0.22, murColor);
      lbox(mur, F, cx, l.y + wallH, fz, x1 - x0 + 0.08, 0.08, 0.3, [0.9, 0.88, 0.84, 1]);
      solid(F, yb, l.y + wallH, x1 - x0, 0.22, cx, fz);
    }
    for (const s of [1, -1]) {
      const sxp = s * (hw + 0.9);
      const z0 = hd + 0.2;
      let z1 = fz - 0.11;
      while (z1 - z0 > 0.6 && !clear(sxp, z1)) z1 -= 0.3;
      if (z1 - z0 < 0.6) continue;
      const yb = Math.min(l.y, l.ground) - 0.6;
      lbox(mur, F, sxp, yb, (z0 + z1) / 2, 0.22, l.y + wallH - yb, z1 - z0, murColor);
      solid(F, yb, l.y + wallH, 0.22, z1 - z0, sxp, (z0 + z1) / 2);
    }
    // árvore no quintal da frente, do lado sem garagem
    if (r.chance(0.65)) {
      const p = F.p(-gate * (hw - 2.2), 0, hd + 2.6);
      treeSpots.push({ x: p[0], y: l.y - 0.1, z: p[2], s: r.range(0.75, 1.05), district: d });
    }
  };

  // ------------------------------------------------------ armazéns do porto
  const armazem = (l: Lot) => {
    const F = new Frame(l.x, l.z, l.yaw);
    const r = createRng(l.seed);
    const d = l.district;
    const color = ARMAZEM[l.color % ARMAZEM.length]!;
    const fac = G(d, armazemMat);
    const hw = l.w / 2;
    const hd = l.d / 2;
    const H = r.range(7.5, 9.5);
    const top = l.y + H;
    const base = Math.min(l.y, l.ground) - 1.2;
    const tan = 0.34;
    const ridge = top + hw * tan;
    const nb = Math.max(3, Math.round(l.w / 4.8));
    const ns = Math.max(3, Math.round(l.d / 4.8));
    wall(fac, F, hw, hd, -hw, hd, l.y, top, [0, 0, nb / 4, 0.5], color);
    wall(fac, F, -hw, -hd, hw, -hd, l.y, top, [0, 0, nb / 4, 0.5], color);
    wall(fac, F, hw, -hd, hw, hd, l.y, top, [0, 0, ns / 4, 0.5], color);
    wall(fac, F, -hw, hd, -hw, -hd, l.y, top, [0, 0, ns / 4, 0.5], color);
    const pu = plain.armazem;
    // oitões de frente e de fundo, com moldura
    gable(fac, F, hw, hd, -hw, hd, top, 0, ridge, hd, pu, color);
    gable(fac, F, -hw, -hd, hw, -hd, top, 0, ridge, -hd, pu, color);
    const cim = G(d, matCimalha);
    const trim: RGBA = [0.92, 0.9, 0.85, 1];
    cim.beam(F.p(hw + 0.25, top - 0.05, hd + 0.12), F.p(0, ridge + 0.25, hd + 0.12), 0.4, trim);
    cim.beam(F.p(-hw - 0.25, top - 0.05, hd + 0.12), F.p(0, ridge + 0.25, hd + 0.12), 0.4, trim);
    lbox(cim, F, 0, top - 0.5, hd + 0.1, l.w + 0.3, 0.5, 0.3, trim);
    // óculo de ventilação no oitão e o nome pintado (faixa escura)
    lbox(G(d, matEscuro, false), F, 0, top + (ridge - top) * 0.35, hd + 0.04, 1.6, 1.0, 0.06);
    lbox(cim, F, 0, l.y - 0.2, 0, l.w + 0.14, 0.75, l.d + 0.14, [0.55, 0.54, 0.52, 1], { top: false });
    lbox(cim, F, 0, base, 0, l.w + 0.1, l.y - 0.2 - base, l.d + 0.1, [0.55, 0.54, 0.52, 1], { top: false });
    // portões de enrolar
    const doors = l.w > 32 ? 2 : 1;
    const ch = G(d, matChapa);
    const doorColor = CONTAINER[(l.seed >> 3) % CONTAINER.length]!;
    for (let i = 0; i < doors; i++) {
      const bay = doors === 1 ? Math.floor(nb / 2) : i === 0 ? 1 : nb - 2;
      const cx = hw - (bay + 0.5) * (l.w / nb);
      const dw = Math.min(4.6, l.w / nb - 0.6);
      const p = F.p(cx, 0, hd + 0.08);
      ch.box(p[0], l.y, p[2], dw, 4.8, 0.12, F.yaw, [doorColor[0] * 0.7, doorColor[1] * 0.7, doorColor[2] * 0.7, 1]);
      lbox(cim, F, cx, l.y + 4.8, hd + 0.2, dw + 0.4, 0.4, 0.36, [0.4, 0.4, 0.42, 1]);
    }
    // telhado de fibrocimento em duas águas, cumeeira da frente para os fundos
    const roof = G(d, matFibro);
    const o = 0.45;
    const eY = top - o * tan;
    const tone: RGBA = r.chance(0.3) ? [0.72, 0.5, 0.42, 1] : [r.range(0.78, 0.95), r.range(0.78, 0.95), r.range(0.76, 0.92), 1];
    slope(roof, [F.p(hw + o, eY, -hd - 0.3), F.p(hw + o, eY, hd + 0.3), F.p(0, ridge, hd + 0.3), F.p(0, ridge, -hd - 0.3)], ROOF_TILE_M, tone);
    slope(roof, [F.p(-hw - o, eY, hd + 0.3), F.p(-hw - o, eY, -hd - 0.3), F.p(0, ridge, -hd - 0.3), F.p(0, ridge, hd + 0.3)], ROOF_TILE_M, tone);
    roof.beam(F.p(0, ridge + 0.05, -hd - 0.3), F.p(0, ridge + 0.05, hd + 0.3), 0.3, tone);
    solid(F, base, top, l.w, l.d);
  };

  const escritorio = (l: Lot) => {
    const F = new Frame(l.x, l.z, l.yaw);
    const r = createRng(l.seed);
    const d = l.district;
    const color = ESCRITORIO[l.color % ESCRITORIO.length]!;
    const fac = G(d, escritorioMat);
    const hw = l.w / 2;
    const hd = l.d / 2;
    const fh = 3.4;
    const top = l.y + l.floors * fh;
    const base = Math.min(l.y, l.ground) - 1.2;
    const nb = Math.max(3, Math.round(l.w / 3.6));
    const ns = Math.max(3, Math.round(l.d / 3.6));
    for (let k = 0; k < l.floors; k++) {
      const a = l.y + k * fh;
      const v0 = (k % 2) * 0.5;
      wall(fac, F, hw, hd, -hw, hd, a, a + fh, [0, v0, nb / 4, v0 + 0.5], color);
      wall(fac, F, -hw, -hd, hw, -hd, a, a + fh, [0.25, v0, 0.25 + nb / 4, v0 + 0.5], color);
      wall(fac, F, hw, -hd, hw, hd, a, a + fh, [0.5, v0, 0.5 + ns / 4, v0 + 0.5], color);
      wall(fac, F, -hw, hd, -hw, -hd, a, a + fh, [0.75, v0, 0.75 + ns / 4, v0 + 0.5], color);
    }
    const cim = G(d, matCimalha);
    const trim: RGBA = [0.95, 0.94, 0.9, 1];
    // platibanda com laje por trás, embasamento e marquise na entrada
    lbox(cim, F, 0, top, 0, l.w + 0.1, 1.0, l.d + 0.1, color, { top: false });
    lbox(cim, F, 0, top + 1.0, 0, l.w + 0.3, 0.16, l.d + 0.3, trim);
    lbox(G(d, matConcreto, false), F, 0, top + 0.25, 0, l.w - 0.3, 0.05, l.d - 0.3, WHITE);
    lbox(cim, F, 0, base, 0, l.w + 0.12, l.y + 0.5 - base, l.d + 0.12, [0.5, 0.5, 0.5, 1], { top: false });
    const door = r.int(1, nb - 2);
    const dx = hw - (door + 0.5) * (l.w / nb);
    lbox(G(d, matMadeira), F, dx, l.y, hd + 0.05, 1.6, 2.5, 0.1, [0.5, 0.4, 0.34, 1]);
    lbox(cim, F, dx, l.y + 2.7, hd + 0.7, 2.8, 0.14, 1.4, trim, { bottom: true });
    airCon(l, F, hd, nb, l.floors, (k) => l.y + k * fh, 0.22);
    solid(F, base, top + 1, l.w, l.d);
  };

  for (const l of lots) {
    if (l.kind === "sobrado") sobrado(l);
    else if (l.kind === "igreja") igreja(l);
    else if (l.kind === "casa") casa(l);
    else if (l.kind === "armazem") armazem(l);
    else if (l.kind === "escritorio") escritorio(l);
    // hospitais, delegacias e o presídio: buildCivico.ts; o posto de estrada: posto.ts
  }
  // oeste e meio (v0.13.0): zona industrial, sítios, padaria, borracharia e o parque da lagoa
  const oesteCtx: OesteCtx = {
    kit,
    region,
    G,
    solid,
    mats: { casa: casaMat, armazem: armazemMat, escritorio: escritorioMat, telha: matTelha, fibro: matFibro, chapa: matChapa, pedra: matPedra, cimalha: matCimalha, madeira: matMadeira, concreto: matConcreto, metal: matMetal, escuro: matEscuro, gradil: matGradil },
    plain: { casa: plain.classic, armazem: plain.armazem, escritorio: plain.deco },
    emissive,
    treeSpots,
  };
  const oeste = buildOeste(oesteCtx, lots);
  // comércio de balcão (v0.17.0): lojas dos bairros, carrinhos de ambulante e caixas 24h
  const balcoes = buildBalcoes(oesteCtx, lots, counters);
  const keep = counterKeepClear(counters);
  const clearOf = (x: number, z: number, r = 0) => keep.every((k) => Math.hypot(k.x - x, k.z - z) > k.r + r);
  const lagoa = net.roads.some((q) => q.plan.id === "lagoa") ? buildLagoa(oesteCtx, matPedra, matConcreto) : null;
  // aeródromo provisório (v0.15.0): pista, pátio, hangar, torre, biruta e o acesso
  buildAero(oesteCtx);
  // aeroporto internacional (v0.15.0): pista de 1,8 km, pistas de táxi, pátio, luzes e cerca
  buildAeroporto(oesteCtx);
  buildTerminal(oesteCtx);
  buildApoio(oesteCtx);

  // ------------------------------------------- cais, pátio, contêineres, guindastes
  const cais = net.roads.find((q) => q.plan.id === "cais");
  let containers = 0;
  let quayY = Number.NaN;
  if (cais) {
    const d = "porto";
    const yTop = cais.y.reduce((a, b) => a + b, 0) / cais.y.length;
    quayY = yTop;
    const P = PATIO;
    const concreto = G(d, matConcreto, false);
    const cx = (P.x0 + P.x1) / 2;
    const cz = (P.z0 + P.z1) / 2;
    const deep = -6;
    concreto.box(cx, deep, cz, P.x1 - P.x0, yTop - deep, P.z1 - P.z0, 0, WHITE);
    collision.addBox(new Vector3(cx, (yTop + deep) / 2, cz), new Vector3(P.x1 - P.x0, yTop - deep, P.z1 - P.z0));
    // carro não cai no mar pelo cais (a pessoa pode pular)
    collision.addVehicleBarrier(new Vector3(cx, yTop + 1.5, P.z0 + 0.4), new Vector3(P.x1 - P.x0, 3, 0.8));
    const cim = G(d, matCimalha);
    const met = G(d, matMetal);
    // faixa amarela na beira, cabeços de amarração e defensas de borracha
    cim.box(cx, yTop, P.z0 + 1.1, P.x1 - P.x0 - 0.4, 0.02, 0.3, 0, [0.95, 0.78, 0.12, 1]);
    for (let x = P.x0 + 8; x < P.x1 - 4; x += 18) {
      met.prism(x, yTop, P.z0 + 0.6, 0.22, 0.55, 10, [0.16, 0.16, 0.17, 1], false);
      met.prism(x, yTop + 0.55, P.z0 + 0.6, 0.32, 0.12, 10, [0.16, 0.16, 0.17, 1]);
      collision.addCylinder(new Vector3(x, yTop, P.z0 + 0.6), 0.7, 0.3);
    }
    for (let x = P.x0 + 4; x < P.x1 - 2; x += 9) met.box(x, -0.6, P.z0 - 0.25, 0.9, yTop + 0.4, 0.5, 0, [0.08, 0.08, 0.08, 1]);
    // trilhos dos guindastes
    for (const z of [P.z0 + 3, P.z0 + 19]) met.box(cx, yTop, z, P.x1 - P.x0 - 2, 0.06, 0.25, 0, [0.35, 0.33, 0.3, 1]);
    // guindastes de pórtico: pernas abertas para os carros passarem, lança sobre o mar
    const crane = (x: number, color: RGBA) => {
      const z0 = P.z0 + 3;
      const z1 = P.z0 + 19;
      const H = 30;
      const leg = 1.1;
      for (const lx of [x - 8, x + 8]) {
        for (const lz of [z0, z1]) {
          met.box(lx, yTop, lz, leg, H, leg, 0, color);
          met.box(lx, yTop, lz, 2.2, 1.4, 2.2, 0, [0.25, 0.25, 0.26, 1]);
          collision.addBox(new Vector3(lx, yTop + H / 2, lz), new Vector3(leg, H, leg));
        }
        met.beam([lx, yTop + 3, z0], [lx, yTop + H - 2, z1], 0.5, color);
        met.box(lx, yTop + 12, (z0 + z1) / 2, 0.8, 0.8, z1 - z0, 0, color);
      }
      // vigas do topo e a lança
      met.box(x, yTop + H, (z0 + z1) / 2, 18, 1.4, 1.4, 0, color);
      for (const lx of [x - 3, x + 3]) {
        met.box(lx, yTop + H + 1.4, -60 + 25 / 2, 1.1, 1.6, P.z0 - 60 + 80, 0, color);
        met.beam([lx, yTop + H + 9, z1], [lx, yTop + H + 2.8, P.z0 - 46], 0.4, color);
        met.beam([lx, yTop + H + 9, z1], [lx, yTop + H + 2.8, z1 + 24], 0.4, color);
      }
      met.box(x, yTop + H + 1.4, z1 + 10, 9, 1.2, 22, 0, color);
      // torre do cabo e a cabine do operador
      for (const lx of [x - 3, x + 3]) met.box(lx, yTop + H + 1.4, z1, 0.9, 7.6, 0.9, 0, color);
      met.box(x, yTop + H - 3.6, z0 - 2.5, 3.2, 2.6, 3, 0, [0.92, 0.92, 0.9, 1]);
      met.box(x, yTop + H + 3, z1 + 14, 7, 4, 8, 0, [0.92, 0.92, 0.9, 1]); // casa de máquinas
      // cabo e o "spreader" parado sobre o cais
      met.beam([x, yTop + H + 1.4, z0 - 8], [x, yTop + 9, z0 - 8], 0.08, [0.1, 0.1, 0.1, 1]);
      met.box(x, yTop + 8.4, z0 - 8, 2.6, 0.6, 12.2, 0, [0.86, 0.66, 0.12, 1]);
    };
    crane(-1150, [0.86, 0.3, 0.16, 1]);
    crane(-990, [0.86, 0.3, 0.16, 1]);
    // pátio de contêineres: quadras de pilhas (12,2 × 2,6 × 2,6 m) com corredores
    const ch = G(d, matChapa);
    const cr = createRng(kit.layout.seed + 911);
    const blocks: Array<[number, number]> = [];
    for (let bx = P.x0 + 20; bx + 80 < P.x1 - 10; bx += 98) for (const bz of [-12, 22]) blocks.push([bx, bz]);
    for (const [bx, bz] of blocks) {
      for (let i = 0; i < 6; i++) {
        for (let j = 0; j < 4; j++) {
          if (cr.chance(0.12)) continue;
          const x = bx + i * 13 + 6.1;
          const z = bz + j * 3 + 1.3;
          const n = cr.int(1, 4);
          for (let k = 0; k < n; k++) {
            const c = CONTAINER[cr.int(0, CONTAINER.length - 1)]!;
            const s = cr.range(0.85, 1.05);
            ch.box(x + cr.range(-0.1, 0.1), yTop + k * 2.6, z, 12.2, 2.58, 2.5, 0, [c[0] * s, c[1] * s, c[2] * s, 1]);
            containers++;
          }
          collision.addBox(new Vector3(x, yTop + (n * 2.6) / 2, z), new Vector3(12.2, n * 2.6, 2.5));
        }
      }
    }
  }

  // --------------------------------------------- árvores das calçadas e da praça
  const tr = createRng(kit.layout.seed + 913);
  net.roads.forEach((road) => {
    if ((road.plan.district !== "jardim" && road.plan.district !== "vila") || road.sidewalk <= 0) return;
    const L = road.s[road.s.length - 1]!;
    for (let s = 8; s < L - 8; s += tr.range(14, 20)) {
      let i = 1;
      while (i < road.s.length - 1 && road.s[i]! < s) i++;
      const a = road.pts[i - 1]!;
      const b = road.pts[i]!;
      const t = (s - road.s[i - 1]!) / Math.max(1e-6, road.s[i]! - road.s[i - 1]!);
      const px = a[0] + (b[0] - a[0]) * t;
      const pz = a[1] + (b[1] - a[1]) * t;
      const dx = b[0] - a[0];
      const dz = b[1] - a[1];
      const L2 = Math.hypot(dx, dz) || 1;
      const y = road.y[i - 1]! + (road.y[i]! - road.y[i - 1]!) * t;
      for (const side of [1, -1]) {
        if (tr.chance(0.25)) continue;
        const off = road.hw + 0.7;
        const x = px + (dz / L2) * off * side;
        const z = pz - (dx / L2) * off * side;
        // longe das esquinas (outra via perto) e dos portões das casas
        const q = net.roadAt(x, z, 20);
        if (!q || net.roads[q.r] !== road || net.clearance(x, z) < -road.sidewalk + 0.5) continue;
        // longe dos portões das casas e da frente da padaria (o letreiro fica à vista)
        if (lots.some((l) => (l.kind === "casa" || l.kind === "padaria" || l.kind === "balcao") && Math.hypot(l.x - x, l.z - z) < l.d / 2 + 4.5)) continue;
        treeSpots.push({ x, y: y + 0.15, z, s: tr.range(0.8, 1.1), district: road.plan.district });
      }
    }
  });
  // praças dos largos (Centro Antigo e Vila Aurora): piso de pedra portuguesa e árvores
  const largos = LARGOS.flatMap((g) => {
    const road = net.roads.find((q) => q.plan.id === g.road);
    const D = DISTRICTS.find((q) => q.id === g.district);
    return road && D ? [{ g, road, D, igrejaLot: lots.find((l) => l.kind === "igreja" && l.district === g.district) }] : [];
  });
  for (const { road: largo, D, igrejaLot, g } of largos) {
    // piso da praça: calçada de pedra no miolo do largo, na altura do meio-fio
    // (segue a ladeira do bairro: o centro sobe para o morro)
    const n = largo.pts.length;
    let cx = 0;
    let cz = 0;
    for (const [x, z] of largo.pts) {
      cx += x / n;
      cz += z / n;
    }
    // até a beira do asfalto: onde a calçada se abre (a boca da Rua do Comércio)
    // não sobra terra; no resto, o piso fica 3 cm abaixo do topo da calçada
    const off = largo.hw + 0.05;
    const ring: V3[] = largo.pts.map(([x, z], i) => {
      const [px, pz] = largo.pts[(i - 1 + n) % n]!;
      const [qx, qz] = largo.pts[(i + 1) % n]!;
      let nx = qz - pz;
      let nz = -(qx - px);
      const L = Math.hypot(nx, nz) || 1;
      nx /= L;
      nz /= L;
      // normal para dentro (para o centro da praça)
      if (nx * (cx - x) + nz * (cz - z) < 0) {
        nx = -nx;
        nz = -nz;
      }
      const ix = x + nx * off;
      const iz = z + nz * off;
      return [ix, largo.y[i]! + 0.12, iz];
    });
    const piso = new Geo();
    const c: V3 = [cx, districtY(D, cz) + 0.13, cz];
    for (let i = 0; i < n; i++) {
      const a = ring[i]!;
      const b = ring[(i + 1) % n]!;
      piso.tri(c, a, b, [0, 1, 0], [c[0], c[2], a[0], a[2], b[0], b[2]]);
    }
    // malha própria: também é o chão da física (o relevo fica 0,5 m abaixo)
    const pm = piso.toMesh(g.road === "largo" ? "praca-piso" : `praca-piso-${g.district}`, scene, false);
    if (pm) {
      pm.material = matCalcada;
      kit.register(pm, { far: kit.ranges.fogCut });
      collision.addMesh(pm);
    }
    const adro = (x: number, z: number) => {
      if (!igrejaLot) return false;
      // fora do adro da igreja (a frente dela olha para o lado do yaw)
      const f = (x - igrejaLot.x) * Math.sin(igrejaLot.yaw) + (z - igrejaLot.z) * Math.cos(igrejaLot.yaw);
      const r = (x - igrejaLot.x) * Math.cos(igrejaLot.yaw) - (z - igrejaLot.z) * Math.sin(igrejaLot.yaw);
      return Math.abs(r) < igrejaLot.w / 2 + 3 && f > -igrejaLot.d / 2 - 3 && f < igrejaLot.d / 2 + 14;
    };
    // coreto e bancos na praça da vila (do lado oposto ao da capela)
    let coreto: [number, number] | null = null;
    if (g.district === "vila") {
      const y = districtY(D, cz) + 0.13;
      const F = new Frame(cx - 22, cz - 4, 0);
      if (net.clearance(F.x, F.z) > 7 && !adro(F.x, F.z)) {
        coreto = [F.x, F.z];
        const cimC = G(D.id, matCimalha);
        const branco: RGBA = [0.96, 0.95, 0.92, 1];
        cimC.prism(F.x, y - 0.3, F.z, 4.2, 1.1, 8, [0.86, 0.82, 0.74, 1]);
        for (let k = 0; k < 3; k++) lbox(cimC, F, 0, y - 0.3, 4.3 + k * 0.35, 2.2, 0.8 - k * 0.27, 0.36, [0.8, 0.77, 0.7, 1]);
        for (let k = 0; k < 8; k++) {
          const a = ((k + 0.5) / 8) * Math.PI * 2;
          const px = F.x + Math.cos(a) * 3.8;
          const pz = F.z + Math.sin(a) * 3.8;
          cimC.prism(px, y + 0.8, pz, 0.14, 3.1, 8, branco);
          collision.addCylinder(new Vector3(px, y + 0.8, pz), 3.1, 0.16);
        }
        G(D.id, matGradil, false, false).prism(F.x, y + 0.8, F.z, 3.8, 0.9, 8, WHITE, false);
        cimC.prism(F.x, y + 3.9, F.z, 4.3, 0.3, 8, branco);
        const roofC = G(D.id, matTelha);
        const peak: V3 = [F.x, y + 6.3, F.z];
        for (let k = 0; k < 8; k++) {
          const a0 = (k / 8) * Math.PI * 2;
          const a1 = ((k + 1) / 8) * Math.PI * 2;
          slope(roofC, [[F.x + Math.cos(a1) * 4.7, y + 4.1, F.z + Math.sin(a1) * 4.7], [F.x + Math.cos(a0) * 4.7, y + 4.1, F.z + Math.sin(a0) * 4.7], peak], TELHA_M, [0.66, 0.7, 0.78, 1]);
        }
        collision.addCylinder(new Vector3(F.x, y - 0.3, F.z), 1.1, 4.2);
        kit.cityLights.add({ position: new Vector3(F.x, y + 3.6, F.z), direction: new Vector3(0, -1, 0), color: LIGHT_COLORS.street, intensity: 260, range: 10, angle: 2.6, inner: 1.6 });
      }
      // bancos em volta, de frente para o miolo da praça
      for (let k = 0; k < 10; k++) {
        const a = (k / 10) * Math.PI * 2 + 0.2;
        const bx = cx + Math.cos(a) * 28;
        const bz = cz + Math.sin(a) * 19;
        if (net.clearance(bx, bz) < 2 || adro(bx, bz) || !insidePoly(largo.pts, bx, bz)) continue;
        if (coreto && Math.hypot(bx - coreto[0], bz - coreto[1]) < 7) continue;
        if (!clearOf(bx, bz, 1)) continue;
        const F = new Frame(bx, bz, Math.atan2(cx - bx, cz - bz));
        lbox(G(D.id, matMadeira), F, 0, y + 0.42, 0, 1.8, 0.08, 0.5, [0.66, 0.5, 0.38, 1]);
        lbox(G(D.id, matMadeira), F, 0, y + 0.55, -0.27, 1.8, 0.45, 0.06, [0.66, 0.5, 0.38, 1]);
        for (const sx of [-0.7, 0.7]) lbox(G(D.id, matCimalha), F, sx, y, 0, 0.14, 0.42, 0.5, [0.55, 0.55, 0.55, 1]);
        collision.addBox(new Vector3(bx, y + 0.25, bz), new Vector3(1.3, 0.5, 1.3), F.yaw);
      }
    }
    const xs = largo.pts.map((p) => p[0]);
    const zs = largo.pts.map((p) => p[1]);
    for (let x = Math.min(...xs) + 4; x < Math.max(...xs) - 4; x += 8) {
      for (let z = Math.min(...zs) + 4; z < Math.max(...zs) - 4; z += 8) {
        if (net.clearance(x, z) < 1.5) continue;
        // dentro do anel do largo e fora do adro da igreja e do coreto
        if (adro(x, z)) continue;
        if (!insidePoly(largo.pts, x, z)) continue;
        if (coreto && Math.hypot(x - coreto[0], z - coreto[1]) < 8) continue;
        const tx = x + tr.range(-1, 1);
        const tz = z + tr.range(-1, 1);
        // longe dos carrinhos de ambulante (e de quem compra neles)
        if (!clearOf(tx, tz, 0.6)) continue;
        treeSpots.push({ x: tx, y: districtY(D, tz) + 0.13, z: tz, s: tr.range(0.95, 1.2), district: D.id });
      }
    }
  }
  // quintais: árvores no miolo das quadras, atrás dos sobrados e das casas
  for (const d of DISTRICTS) {
    // porto e indústria: pátios; lagoa: o parque tem as suas; aeródromo: pista e pátio
    if (d.id === "porto" || d.id === "industria" || d.id === "lagoa" || d.id === "aero" || d.id === "aeroporto") continue;
    const deep = d.id === "centro" ? 19 : 17;
    for (let x = d.x0 + 8; x < d.x1 - 8; x += 9) {
      for (let z = d.z0 + 8; z < d.z1 - 8; z += 9) {
        if (!tr.chance(d.id === "centro" ? 0.3 : 0.4)) continue;
        const tx = x + tr.range(-3, 3);
        const tz = z + tr.range(-3, 3);
        if (net.clearance(tx, tz) < deep) continue;
        if (largos.some((q) => insidePoly(q.road.pts, tx, tz))) continue;
        if (lots.some((l) => Math.abs(l.x - tx) < l.w / 2 + l.d / 2 + 2 && Math.abs(l.z - tz) < l.w / 2 + l.d / 2 + 2 && insideLot(l, tx, tz, 2))) continue;
        // no miolo da quadra ninguém chega: sem colisão (deixa a física mais leve)
        treeSpots.push({ x: tx, y: region.height(tx, tz), z: tz, s: tr.range(0.8, 1.15), district: d.id, collide: false });
      }
    }
  }
  const trees = buildTrees(kit, treeSpots);

  // ---------------------------------------------------------------- malhas
  let triangles = 0;
  let meshes = 0;
  for (const [key, e] of geos) {
    const m = e.g.toMesh(`bairro-${key}`, scene, e.colors);
    if (!m) continue;
    m.material = e.mat;
    triangles += e.g.indices.length / 3;
    // cada malha é de um bairro só: some quando a névoa já a apagou (perfil Baixo)
    kit.register(m, { cast: e.cast, far: kit.ranges.fogCut });
    meshes++;
  }
  kit.lightingHooks.push((day) => {
    const night = Math.max(0, 1 - day * 1.6);
    for (const m of emissive) m.emissiveIntensity = night * 1.7;
  });
  const common = lots.filter((l) => !l.civic);
  const city = common.filter((l) => l.district === "cidade").length;
  return { buildings: common.length - city, cityLots: city, triangles, meshes, containers: containers + oeste.containers, trees, lagoaBenches: lagoa?.benches ?? 0, balcoes, quayY };
}

export interface TreeSpot {
  x: number;
  y: number;
  z: number;
  s: number;
  district: string;
  /** Tronco com colisão (padrão: sim). */
  collide?: boolean;
}

/** O ponto está dentro do lote (com folga em volta)? */
function insideLot(l: Lot, x: number, z: number, pad: number): boolean {
  const dx = x - l.x;
  const dz = z - l.z;
  const f = dx * Math.sin(l.yaw) + dz * Math.cos(l.yaw);
  const r = dx * Math.cos(l.yaw) - dz * Math.sin(l.yaw);
  return Math.abs(f) < l.d / 2 + pad && Math.abs(r) < l.w / 2 + pad;
}

export function insidePoly(poly: ReadonlyArray<readonly [number, number]>, x: number, z: number): boolean {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i]!;
    const [xj, zj] = poly[j]!;
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
}

/** Árvores dos bairros (oitis, ipês floridos, mangueiras): copa redonda em instâncias finas, em pedaços de 200 m. */
function buildTrees(kit: OrlaKit, spots: readonly TreeSpot[]): number {
  if (!spots.length) return 0;
  const { scene, collision, textures } = kit;
  const bark = textures.surface("casca", { tile: 1, env: 0.3 });
  // folhagem: o relevo das folhas vem da textura da mata; a cor é verde vivo (a da textura puxa para o oliva)
  const leaves = textures.surface("mata", { tile: 1.6, env: 0.4, bump: 1.3 });
  leaves.albedoTexture = null;
  leaves.albedoColor = new Color3(0.34, 0.55, 0.22);
  addWind(leaves, { height: 6, amplitude: 0.1, flutter: 0.55 });
  addWet(leaves, { darken: 0.8, vertical: 1 });
  const trunk = branchedTrunk("bairro-tronco", scene, { height: 3.6, r0: 0.24, r1: 0.15, branches: 3, branchFrom: 2.2, branchTo: { y: 4.2, r: 1.9 }, seed: 13, tessellation: 7 });
  scaleUVs(trunk, 0.9, 3);
  trunk.material = bark;
  // copa (v0.15.0): a mesma família da mata dos morros, mais cheia e
  // arredondada; perto, miolo + cartões de folhas; longe, a copa em gomos
  const lv = kit.profile.level;
  const shape = { cy: 4.6, rx: 4.3, ry: 3.2, rz: 4.1, lobes: 8, bump: 0.3, flatBottom: 0.3, seed: 11 };
  const cards = lv === "low" ? null : leafCards("bairro-folhas", scene, shape, lv === "medium" ? 30 : 44, 19);
  const crown = cards ? lobedCrown("bairro-copa", scene, 2, scaledCrown(shape, 0.84), 0.72) : lobedCrown("bairro-copa", scene, 2, shape);
  const crownFar = lobedCrown("bairro-copa-longe", scene, lv === "low" ? 1 : 2, shape);
  crown.material = leaves;
  crownFar.material = leaves;
  if (cards) cards.material = leafCardMaterial(scene, leaves.albedoColor);
  const m: number[] = [];
  const c: number[] = [];
  const rng = createRng(kit.layout.seed + 917);
  for (const t of spots) {
    OrlaKit.addMatrix(m, new Vector3(t.x, t.y, t.z), new Vector3(t.s, t.s * rng.range(0.9, 1.1), t.s), rng.range(0, Math.PI * 2));
    // alguns ipês amarelos e roxos floridos entre as copas verdes
    const r = rng.next();
    c.push(...(r < 0.06 ? [2.3, 1.45, 0.45, 1] : r < 0.1 ? [1.6, 0.85, 2.3, 1] : [rng.range(0.8, 1.15), rng.range(0.85, 1.12), rng.range(0.75, 1.1), 1]));
    if (t.collide !== false) collision.addCylinder(new Vector3(t.x, t.y, t.z), 3, 0.2 * t.s);
  }
  // em pedaços de 200 m: copa completa perto, simplificada longe; tronco só perto
  const { ranges } = kit;
  kit.thinCells(trunk, "bairro-tronco", m, null, { cell: 200, pad: 6, far: ranges.trunkFar, cast: true });
  kit.thinCells(crown, "bairro-copa", m, c, { cell: 200, pad: 6, far: ranges.fogCut, cast: true, simple: { model: crownFar, near: ranges.treeNear } });
  if (cards) {
    kit.thinCells(cards, "bairro-folhas", m, c, { cell: 200, pad: 6, far: ranges.treeNear, cast: true });
    cards.dispose();
  }
  crownFar.dispose();
  trunk.dispose();
  crown.dispose();
  return spots.length;
}
