import type { BaseTexture } from "@babylonjs/core/Materials/Textures/baseTexture";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Scene } from "@babylonjs/core/scene";
import { addWet } from "../../render/weatherMaterials";
import { addGrime } from "../../render/grimeMaterials";
import { Geo, type RGBA } from "../favela/geo";
import { LIGHT_COLORS } from "../orla/cityLights";
import type { OrlaKit } from "../orla/kit";
import * as T from "../orla/textures";
import { Frame, lbox, wall } from "../regiao/buildBairros";
import { gradilTexture } from "../regiao/texturas";
import type { CivicSite } from "./civico";

/**
 * Hospitais, delegacias e o presídio em 3D (v0.11.0). Cada tipo tem cara
 * própria, para ser reconhecido de longe:
 *
 * - hospital: prédio branco de janelas em faixa, friso vermelho no alto com
 *   o nome, cruz vermelha no telhado, marquise do pronto-socorro com a
 *   entrada de vidro e heliponto nos maiores;
 * - delegacia: prédio cinza-claro com faixa azul e o nome no térreo, porta
 *   com a palavra POLÍCIA e o brasão, luz azul na entrada e dois mastros;
 * - presídio: muralha de concreto com cerca no alto, guaritas nas quinas,
 *   portaria com o nome e três pavilhões de celas no pátio.
 *
 * As placas acendem à noite. A geometria fica numa malha por material e por
 * bairro (como os prédios dos bairros), com colisão em caixas.
 */

/** Atlas das placas: uma faixa por nome (64 px) e os símbolos embaixo. */
const ATLAS = 1024;
const ROW = 64;
/** Linha das placas fixas. */
const ROW_PS = 12; // PRONTO-SOCORRO
const ROW_POL = 13; // POLÍCIA
/** Quadrados dos símbolos (128 px) na última faixa. */
const SYM_Y = 896;
const SYM = { cruz: 0, brasao: 128, heliponto: 256 } as const;

const STYLE: Record<CivicSite["kind"], { bg: string; fg: string; stripe: string }> = {
  hospital: { bg: "#F7F6F2", fg: "#C8262B", stripe: "#C8262B" },
  delegacia: { bg: "#17376B", fg: "#FFFFFF", stripe: "#F2F2F2" },
  presidio: { bg: "#3A3E42", fg: "#F2F2F2", stripe: "#E9B437" },
};

function signAtlas(scene: Scene, sites: readonly CivicSite[]): Texture {
  const { tex, ctx } = T.canvasTexture(scene, "civico-placas", ATLAS, ATLAS);
  tex.wrapU = Texture.CLAMP_ADDRESSMODE;
  tex.wrapV = Texture.CLAMP_ADDRESSMODE;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const band = (y: number, bg: string, fg: string, stripe: string, text: string) => {
    ctx.fillStyle = bg;
    ctx.fillRect(0, y, ATLAS, ROW);
    ctx.fillStyle = stripe;
    ctx.fillRect(0, y + ROW - 7, ATLAS, 4);
    ctx.fillStyle = fg;
    let fs = 44;
    ctx.font = `900 ${fs}px Arial, sans-serif`;
    while (ctx.measureText(text).width > ATLAS - 40 && fs > 20) ctx.font = `900 ${(fs -= 2)}px Arial, sans-serif`;
    ctx.fillText(text, ATLAS / 2, y + ROW / 2 - 2);
  };
  sites.slice(0, ROW_PS).forEach((s, i) => {
    const st = STYLE[s.kind];
    band(i * ROW, st.bg, st.fg, st.stripe, s.name.toUpperCase());
  });
  band(ROW_PS * ROW, "#F7F6F2", "#C8262B", "#C8262B", "PRONTO-SOCORRO 24 H");
  band(ROW_POL * ROW, "#17376B", "#FFFFFF", "#F2F2F2", "POLÍCIA");
  // cruz vermelha num quadrado branco
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(SYM.cruz, SYM_Y, 128, 128);
  ctx.fillStyle = "#D7262B";
  ctx.fillRect(SYM.cruz + 46, SYM_Y + 14, 36, 100);
  ctx.fillRect(SYM.cruz + 14, SYM_Y + 46, 100, 36);
  // brasão da polícia (fictício): escudo azul com estrela dourada
  const bx = SYM.brasao + 64;
  const by = SYM_Y + 64;
  ctx.fillStyle = "#17376B";
  ctx.beginPath();
  ctx.moveTo(bx - 50, by - 54);
  ctx.lineTo(bx + 50, by - 54);
  ctx.lineTo(bx + 50, by + 6);
  ctx.quadraticCurveTo(bx + 46, by + 44, bx, by + 60);
  ctx.quadraticCurveTo(bx - 46, by + 44, bx - 50, by + 6);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "#E9B437";
  ctx.lineWidth = 6;
  ctx.stroke();
  ctx.fillStyle = "#E9B437";
  ctx.beginPath();
  for (let k = 0; k < 10; k++) {
    const a = -Math.PI / 2 + (k * Math.PI) / 5;
    const r = k % 2 ? 14 : 34;
    const px = bx + Math.cos(a) * r;
    const py = by - 4 + Math.sin(a) * r;
    if (k) ctx.lineTo(px, py);
    else ctx.moveTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  // heliponto: piso escuro, círculo amarelo e o H branco
  const hx = SYM.heliponto;
  ctx.fillStyle = "#2E3236";
  ctx.fillRect(hx, SYM_Y, 128, 128);
  ctx.strokeStyle = "#F2C230";
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.arc(hx + 64, SYM_Y + 64, 50, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(hx + 40, SYM_Y + 34, 12, 60);
  ctx.fillRect(hx + 76, SYM_Y + 34, 12, 60);
  ctx.fillRect(hx + 40, SYM_Y + 58, 48, 12);
  (tex as unknown as { update(invertY?: boolean): void }).update(false);
  return tex;
}

/** UV [u0, v0 (embaixo), u1, v1 (em cima)] de uma faixa do atlas (a imagem sobe sem inverter). */
const rowUV = (row: number): [number, number, number, number] => [0.005, ((row + 1) * ROW - 3) / ATLAS, 0.995, (row * ROW + 3) / ATLAS];
const symUV = (x: number): [number, number, number, number] => [(x + 2) / ATLAS, (SYM_Y + 126) / ATLAS, (x + 126) / ATLAS, (SYM_Y + 2) / ATLAS];

const WHITE: RGBA = [1, 1, 1, 1];

export interface BuiltCivico {
  hospitals: number;
  delegacias: number;
  presidios: number;
  triangles: number;
  meshes: number;
}

export function buildCivico(kit: OrlaKit, sites: readonly CivicSite[]): BuiltCivico {
  const { scene, collision, textures } = kit;
  const size = kit.profile.level === "low" ? 256 : 512;
  const emissive: Array<[PBRMaterial, number]> = [];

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
    emissive.push([m, 1.7]);
    return m;
  };
  const modernTex = T.facadeTextures(scene, "modern", size, 431);
  const matHosp = facadeMat("hospital-fachada", modernTex, modernTex.albedo);
  const classicTex = T.facadeTextures(scene, "classic", size, 432);
  const matDeleg = facadeMat("delegacia-fachada", classicTex, classicTex.albedo);
  const cellTex = T.facadeTextures(scene, "armazem", size, 433);
  const matCela = facadeMat("presidio-pavilhao", cellTex, cellTex.albedo);
  const matConcreto = textures.surface("concreto", { tile: 3, env: 0.35, tint: new Color3(1.05, 1.05, 1.02) });
  addWet(matConcreto, { darken: 0.72, vertical: 0.6 });
  addGrime(matConcreto, "parede", { amount: 0.8 });
  const matPiso = textures.surface("calcada", { tile: 2, env: 0.3 });
  addWet(matPiso, { puddles: 0.6, darken: 0.7 });
  addGrime(matPiso, "piso");
  const matPintura = kit.pbr("civico-pintura", Color3.White(), 0.6);
  addWet(matPintura, { darken: 0.82, vertical: 0.7 });
  addGrime(matPintura, "parede", { amount: 0.6 });
  const matMetal = kit.pbr("civico-metal", new Color3(0.42, 0.44, 0.46), 0.45);
  matMetal.metallic = 0.6;
  const matVidro = kit.pbr("civico-vidro", new Color3(0.16, 0.2, 0.22), 0.1);
  matVidro.metallic = 0.3;
  matVidro.emissiveColor = new Color3(1, 0.93, 0.8);
  matVidro.emissiveIntensity = 0;
  emissive.push([matVidro, 0.9]);
  const atlas = signAtlas(scene, sites);
  const matPlaca = kit.pbr("civico-placas", Color3.White(), 0.45, atlas);
  matPlaca.emissiveTexture = atlas;
  matPlaca.emissiveColor = Color3.White();
  matPlaca.emissiveIntensity = 0;
  emissive.push([matPlaca, 1.25]);
  const matLuzAzul = kit.pbr("delegacia-luz", new Color3(0.2, 0.4, 1), 0.3);
  matLuzAzul.emissiveColor = new Color3(0.25, 0.5, 1);
  matLuzAzul.emissiveIntensity = 0.4;
  emissive.push([matLuzAzul, 3]);
  const matCerca = kit.pbr("presidio-cerca", Color3.White(), 0.5, gradilTexture(scene));
  matCerca.useAlphaFromAlbedoTexture = true;
  matCerca.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHATEST;
  matCerca.alphaCutOff = 0.5;
  matCerca.backFaceCulling = false;
  matCerca.metallic = 0.5;

  const tint = (r: number, g: number, b: number): RGBA => [r, g, b, 1];
  const RED = tint(0.78, 0.13, 0.15);
  const BLUE = tint(0.09, 0.2, 0.42);
  const HOSP_WALL = tint(0.97, 0.97, 0.95);
  const DELEG_WALL = tint(0.84, 0.85, 0.84);
  const CELA_WALL = tint(0.7, 0.7, 0.68);
  const DARK = tint(0.16, 0.17, 0.18);

  // ---------------------------------------------- acumuladores por bairro
  const geos = new Map<string, { g: Geo; mat: PBRMaterial; colors: boolean }>();
  const G = (district: string, mat: PBRMaterial, colors = true): Geo => {
    const key = `${district}|${mat.name}`;
    let e = geos.get(key);
    if (!e) geos.set(key, (e = { g: new Geo(), mat, colors }));
    return e.g;
  };
  const solid = (F: Frame, y0: number, y1: number, w: number, d: number, lx = 0, lz = 0) =>
    collision.addBox(new Vector3(...F.p(lx, (y0 + y1) / 2, lz)), new Vector3(w, y1 - y0, d), F.yaw);
  /** Placa na frente (+z local) em lz, de x0 a x1 (x0 > x1: da esquerda para a direita de quem olha). */
  const plate = (s: CivicSite, F: Frame, xl: number, xr: number, lz: number, y0: number, y1: number, uv: readonly number[]) =>
    wall(G(s.district, matPlaca, false), F, xl, lz, xr, lz, y0, y1, uv);
  /** Placa de dois lados (de pé no telhado). */
  const board = (s: CivicSite, F: Frame, lx: number, lz: number, w: number, y0: number, y1: number, uv: readonly number[]) => {
    plate(s, F, lx + w / 2, lx - w / 2, lz + 0.06, y0, y1, uv);
    wall(G(s.district, matPlaca, false), F, lx - w / 2, lz - 0.06, lx + w / 2, lz - 0.06, y0, y1, uv);
    lbox(G(s.district, matMetal, false), F, lx, y0, lz, w + 0.1, y1 - y0, 0.1, WHITE, { top: true });
  };
  /** Pátio da frente: piso da calçada da fachada até a rua, com a borda descendo até o chão. */
  const forecourt = (s: CivicSite, F: Frame, base: number) => {
    if (s.yard <= 0) return;
    lbox(G(s.district, matPiso, false), F, 0, base, s.d / 2 + s.yard / 2, s.w, s.y - base, s.yard);
    // piso firme (gente e carro param em cima, na altura da calçada)
    solid(F, base, s.y, s.w, s.yard, 0, s.d / 2 + s.yard / 2);
  };
  /** Paredes de uma caixa de prédio com textura de fachada em andares (v: 0,5 por andar). */
  const facadeBox = (g: Geo, F: Frame, hw: number, hd: number, y0: number, y1: number, floors: number, bayW: number, color: RGBA, front = true) => {
    const bf = Math.max(1, Math.round((2 * hw) / bayW)) / 4;
    const bs = Math.max(1, Math.round((2 * hd) / bayW)) / 4;
    const v = floors / 2;
    if (front) wall(g, F, hw, hd, -hw, hd, y0, y1, [0, 0, bf, v], color);
    wall(g, F, -hw, -hd, hw, -hd, y0, y1, [0, 0, bf, v], color);
    wall(g, F, hw, -hd, hw, hd, y0, y1, [0, 0, bs, v], color);
    wall(g, F, -hw, hd, -hw, -hd, y0, y1, [0, 0, bs, v], color);
  };
  const plainUV = (style: T.FacadeStyle) => T.PLAIN_UV[style];
  const signRow = (s: CivicSite) => Math.min(ROW_PS - 1, sites.indexOf(s));

  // ------------------------------------------------------------- hospital
  const hospital = (s: CivicSite) => {
    const F = new Frame(s.x, s.z, s.yaw);
    const hw = s.w / 2;
    const hd = s.d / 2;
    const y = s.y;
    const base = Math.min(y, s.ground) - 1.6;
    const f0 = 4.6;
    const fN = 3.5;
    const top = y + f0 + (s.floors - 1) * fN;
    const fac = G(s.district, matHosp);
    // andares de cima: janelas em faixa
    facadeBox(fac, F, hw, hd, y + f0, top, s.floors - 1, 3.6, HOSP_WALL);
    // térreo: paredes lisas; na frente, a entrada de vidro do pronto-socorro no meio
    const pu = plainUV("modern");
    const ew = Math.min(14, s.w * 0.5);
    wall(fac, F, -hw, -hd, hw, -hd, y, y + f0, pu, HOSP_WALL);
    wall(fac, F, hw, -hd, hw, hd, y, y + f0, pu, HOSP_WALL);
    wall(fac, F, -hw, hd, -hw, -hd, y, y + f0, pu, HOSP_WALL);
    wall(fac, F, hw, hd, ew / 2, hd, y, y + f0, pu, HOSP_WALL);
    wall(fac, F, -ew / 2, hd, -hw, hd, y, y + f0, pu, HOSP_WALL);
    wall(fac, F, ew / 2, hd, -ew / 2, hd, y + 3.3, y + f0, pu, HOSP_WALL);
    wall(G(s.district, matVidro, false), F, ew / 2, hd - 0.15, -ew / 2, hd - 0.15, y, y + 3.3, [0, 0, 1, 1]);
    lbox(G(s.district, matMetal, false), F, 0, y, hd - 0.1, ew, 0.12, 0.3);
    for (let k = 0; k <= 4; k++) lbox(G(s.district, matMetal, false), F, -ew / 2 + (ew * k) / 4, y, hd - 0.1, 0.12, 3.3, 0.22);
    // embasamento e platibanda com friso vermelho e o nome
    lbox(G(s.district, matConcreto, false), F, 0, base, 0, s.w + 0.12, y + 0.3 - base, s.d + 0.12, WHITE, { top: false });
    const pin = G(s.district, matPintura);
    lbox(pin, F, 0, top, 0, s.w + 0.2, 1.3, s.d + 0.2, HOSP_WALL, { top: false });
    lbox(pin, F, 0, top + 1.3, 0, s.w + 0.4, 0.14, s.d + 0.4, HOSP_WALL);
    lbox(pin, F, 0, top - 0.55, 0, s.w + 0.26, 0.4, s.d + 0.26, RED, { top: false, bottom: true });
    lbox(G(s.district, matConcreto, false), F, 0, top + 0.3, 0, s.w - 0.3, 0.05, s.d - 0.3);
    const nw = Math.min(s.w * 0.82, 26);
    plate(s, F, nw / 2, -nw / 2, hd + 0.12, top + 0.1, top + 0.1 + nw / 16, rowUV(signRow(s)));
    // cruz vermelha de pé no telhado, de frente para a rua
    const cs = Math.min(4.2, s.w * 0.14);
    board(s, F, hw - cs / 2 - 1.2, hd - 2, cs, top + 1.45, top + 1.45 + cs, symUV(SYM.cruz));
    // heliponto no telhado dos prédios altos
    if (s.floors >= 5 && s.w >= 24 && s.d >= 20) {
      const hp = Math.min(12, s.d - 6);
      const hx = -hw + hp / 2 + 2;
      const g = G(s.district, matPlaca, false);
      const p = (lx: number, lz: number) => F.p(lx, top + 0.37, lz);
      const [u0, v0, u1, v1] = symUV(SYM.heliponto);
      g.quad(p(hx + hp / 2, -hp / 2), p(hx - hp / 2, -hp / 2), p(hx - hp / 2, hp / 2), p(hx + hp / 2, hp / 2), [0, 1, 0], [u1, v0, u0, v0, u0, v1, u1, v1]);
      lbox(G(s.district, matConcreto, false), F, hx, top + 0.3, 0, hp + 0.6, 0.06, hp + 0.6);
    }
    // marquise do pronto-socorro sobre a entrada, com a placa na testa
    const mw = ew + 2;
    const md = Math.max(3.2, s.yard > 0 ? s.yard - 0.8 : 3.2);
    lbox(pin, F, 0, y + 3.5, hd + md / 2, mw, 0.25, md, HOSP_WALL, { bottom: true });
    lbox(pin, F, 0, y + 3.75, hd + md - 0.15, mw, 0.75, 0.3, RED, { bottom: true });
    plate(s, F, mw / 2 - 0.3, -mw / 2 + 0.3, hd + md + 0.02, y + 3.78, y + 3.78 + (mw - 0.6) / 16, rowUV(ROW_PS));
    if (s.yard > 0) {
      for (const sx of [1, -1]) {
        lbox(pin, F, sx * (mw / 2 - 0.4), y, hd + md - 0.5, 0.3, 3.5, 0.3, HOSP_WALL);
        solid(F, y, y + 3.5, 0.3, 0.3, sx * (mw / 2 - 0.4), hd + md - 0.5);
      }
    }
    forecourt(s, F, base);
    solid(F, base, top + 1.4, s.w, s.d);
    kit.cityLights.add({
      position: new Vector3(...F.p(0, y + 3.3, hd + md / 2)),
      direction: new Vector3(0, -1, 0),
      color: LIGHT_COLORS.shopCool,
      intensity: 650,
      range: 14,
      angle: 2.3,
      inner: 1.3,
    });
  };

  // ------------------------------------------------------------- delegacia
  const delegacia = (s: CivicSite) => {
    const F = new Frame(s.x, s.z, s.yaw);
    const hw = s.w / 2;
    const hd = s.d / 2;
    const y = s.y;
    const base = Math.min(y, s.ground) - 1.6;
    const f0 = 4.6;
    const fN = 3.4;
    const top = y + f0 + (s.floors - 1) * fN;
    const fac = G(s.district, matDeleg);
    if (s.floors > 1) facadeBox(fac, F, hw, hd, y + f0, top, s.floors - 1, 3.4, DELEG_WALL);
    const pu = plainUV("classic");
    wall(fac, F, -hw, -hd, hw, -hd, y, y + f0, pu, DELEG_WALL);
    wall(fac, F, hw, -hd, hw, hd, y, y + f0, pu, DELEG_WALL);
    wall(fac, F, -hw, hd, -hw, -hd, y, y + f0, pu, DELEG_WALL);
    wall(fac, F, hw, hd, -hw, hd, y, y + f0, pu, DELEG_WALL);
    // porta de vidro com marquise e a palavra POLÍCIA
    // (a marquise fica abaixo da faixa do nome: a placa não pode ser coberta)
    wall(G(s.district, matVidro, false), F, 1.6, hd + 0.04, -1.6, hd + 0.04, y, y + 2.6, [0, 0, 1, 1]);
    lbox(G(s.district, matMetal, false), F, 0, y + 2.6, hd + 0.05, 3.4, 0.12, 0.12);
    const pin = G(s.district, matPintura);
    lbox(pin, F, 0, y + 2.75, hd + 1.1, 5.2, 0.2, 2.2, DELEG_WALL, { bottom: true });
    lbox(pin, F, 0, y + 2.95, hd + 2.15, 5.2, 0.4, 0.12, BLUE, { bottom: true });
    plate(s, F, 2.3, -2.3, hd + 2.22, y + 3.0, y + 3.0 + 4.6 / 16, rowUV(ROW_POL));
    // faixa azul do térreo com o nome e o brasão
    lbox(pin, F, 0, y + f0 - 1.05, 0, s.w + 0.16, 0.95, s.d + 0.16, BLUE, { top: false, bottom: true });
    const nw = Math.min(s.w - 4, 18);
    plate(s, F, nw / 2 - 1, -nw / 2 - 1, hd + 0.09, y + f0 - 1.0, y + f0 - 1.0 + nw / 16, rowUV(signRow(s)));
    plate(s, F, nw / 2 + 0.5, nw / 2 - 0.5, hd + 0.1, y + f0 - 1.02, y + f0 - 0.02, symUV(SYM.brasao));
    // luzes azuis dos dois lados da porta
    for (const sx of [1, -1]) lbox(G(s.district, matLuzAzul, false), F, sx * 2.2, y + 2.2, hd + 0.12, 0.3, 0.5, 0.2);
    // platibanda com faixa azul, embasamento
    lbox(pin, F, 0, top, 0, s.w + 0.2, 1.0, s.d + 0.2, DELEG_WALL, { top: false });
    lbox(pin, F, 0, top + 0.25, 0, s.w + 0.24, 0.3, s.d + 0.24, BLUE, { top: false, bottom: true });
    lbox(pin, F, 0, top + 1.0, 0, s.w + 0.36, 0.12, s.d + 0.36, DELEG_WALL);
    lbox(G(s.district, matConcreto, false), F, 0, top + 0.2, 0, s.w - 0.3, 0.05, s.d - 0.3);
    lbox(G(s.district, matConcreto, false), F, 0, base, 0, s.w + 0.12, y + 0.3 - base, s.d + 0.12, WHITE, { top: false });
    // mastros com bandeiras (cores fictícias: azul e branco)
    if (s.yard > 0) {
      for (const sx of [1, -1]) {
        const mx = sx * 3.4;
        const mz = hd + 0.9;
        lbox(G(s.district, matMetal, false), F, mx, y, mz, 0.12, 7.5, 0.12);
        lbox(G(s.district, matPintura), F, mx - sx * 0.85, y + 6.3, mz, 1.6, 1.0, 0.04, sx > 0 ? BLUE : HOSP_WALL);
        solid(F, y, y + 7.5, 0.25, 0.25, mx, mz);
      }
    }
    forecourt(s, F, base);
    solid(F, base, top + 1.1, s.w, s.d);
    kit.cityLights.add({
      position: new Vector3(...F.p(0, y + 2.5, hd + 1.2)),
      direction: new Vector3(0, -1, 0),
      color: LIGHT_COLORS.shopCool,
      intensity: 380,
      range: 11,
      angle: 2.3,
      inner: 1.2,
    });
  };

  // ------------------------------------------------------------- presídio
  const presidio = (s: CivicSite) => {
    const F = new Frame(s.x, s.z, s.yaw);
    const hw = s.w / 2;
    const hd = s.d / 2;
    const y = s.y;
    const base = Math.min(y, s.ground) - 1.2;
    const conc = G(s.district, matConcreto, false);
    const H = 6.5;
    const t = 0.6;
    // piso do pátio por dentro (só o topo)
    lbox(conc, F, 0, base, 0, s.w - 0.2, y - 0.05 - base, s.d - 0.2, WHITE, { sides: false });
    // muralha: fundo, laterais e a frente em dois pedaços (a portaria no meio)
    const gw = 16;
    const seg = (lx: number, lz: number, w: number, d: number) => {
      lbox(conc, F, lx, base, lz, w, y + H - base, d);
      solid(F, base, y + H + 1.4, w, d, lx, lz);
    };
    seg(0, -hd + t / 2, s.w, t);
    seg(hw - t / 2, 0, t, s.d - 2 * t);
    seg(-hw + t / 2, 0, t, s.d - 2 * t);
    const fw = (s.w - gw) / 2;
    seg(gw / 2 + fw / 2, hd - t / 2, fw, t);
    seg(-gw / 2 - fw / 2, hd - t / 2, fw, t);
    // cerca no alto da muralha (gradil com ponta)
    const cerca = G(s.district, matCerca, false);
    const yc0 = y + H;
    const yc1 = yc0 + 1.3;
    const fence = (ax: number, az: number, bx: number, bz: number) => {
      const len = Math.hypot(bx - ax, bz - az);
      wall(cerca, F, ax, az, bx, bz, yc0, yc1, [0, 0, len / 1.2, 1]);
    };
    fence(hw, -hd, -hw, -hd);
    fence(hw, hd, hw, -hd);
    fence(-hw, -hd, -hw, hd);
    fence(-gw / 2, hd, -hw, hd);
    fence(hw, hd, gw / 2, hd);
    // portaria: prédio de dois andares no vão da frente, com portão de veículos de chapa
    const pd = 9;
    const pt = y + 7.6;
    const fac = G(s.district, matDeleg);
    const pz = hd - pd / 2;
    const P = new Frame(...(() => {
      const c = F.p(0, 0, pz);
      return [c[0], c[2], s.yaw] as const;
    })());
    const pu = plainUV("classic");
    wall(fac, P, 4, pd / 2, -gw / 2, pd / 2, y, pt, pu, DELEG_WALL);
    wall(fac, P, gw / 2, -pd / 2, gw / 2, pd / 2, y, pt, pu, DELEG_WALL);
    wall(fac, P, -gw / 2, pd / 2, -gw / 2, -pd / 2, y, pt, pu, DELEG_WALL);
    wall(fac, P, -gw / 2, -pd / 2, gw / 2, -pd / 2, y, pt, pu, DELEG_WALL);
    wall(fac, P, gw / 2, pd / 2, 4, pd / 2, y + 4.6, pt, pu, DELEG_WALL);
    lbox(G(s.district, matMetal, false), P, (gw / 2 + 4) / 2, y, pd / 2 - 0.1, gw / 2 - 4, 4.6, 0.2, DARK);
    for (let k = 0; k < 7; k++) lbox(G(s.district, matMetal, false), P, 4.3 + k * 0.55, y, pd / 2 + 0.02, 0.06, 4.6, 0.06);
    wall(G(s.district, matVidro, false), P, -1.4, pd / 2 + 0.04, -4.6, pd / 2 + 0.04, y, y + 2.6, [0, 0, 1, 1]);
    const pin = G(s.district, matPintura);
    lbox(pin, P, 0, pt, 0, gw + 0.3, 0.9, pd + 0.3, DELEG_WALL, { top: false });
    lbox(pin, P, 0, pt + 0.9, 0, gw + 0.5, 0.12, pd + 0.5, DELEG_WALL);
    lbox(conc, P, 0, pt + 0.2, 0, gw - 0.3, 0.05, pd - 0.3);
    lbox(pin, P, 0, y + 4.8, pd / 2, gw + 0.3, 1.2, 0.3, tint(0.23, 0.24, 0.26), { bottom: true });
    plate(s, P, gw / 2 - 0.4, -gw / 2 + 0.4, pd / 2 + 0.16, y + 4.85, y + 4.85 + (gw - 0.8) / 16, rowUV(signRow(s)));
    solid(P, base, pt + 1, gw, pd);
    // guaritas nas quatro quinas
    for (const sx of [1, -1]) {
      for (const sz of [1, -1]) {
        const gx = sx * (hw - 1.6);
        const gz = sz * (hd - 1.6);
        lbox(conc, F, gx, base, gz, 3.2, y + H + 3 - base, 3.2);
        lbox(G(s.district, matVidro, false), F, gx, y + H + 3, gz, 3.0, 1.6, 3.0, WHITE, { top: false });
        lbox(pin, F, gx, y + H + 4.6, gz, 4.0, 0.3, 4.0, DARK);
        solid(F, base, y + H + 4.9, 3.2, 3.2, gx, gz);
        kit.cityLights.add({
          position: new Vector3(...F.p(gx - sx * 1.8, y + H + 4.3, gz - sz * 1.8)),
          direction: new Vector3(...F.dir(-sx, -sz)).add(new Vector3(0, -0.7, 0)),
          color: LIGHT_COLORS.shopCool,
          intensity: 1400,
          range: 46,
          angle: 1.3,
          inner: 0.7,
        });
      }
    }
    // pavilhões de celas no fundo do pátio
    const cell = G(s.district, matCela);
    const pw = s.w - 22;
    const pdp = 11;
    for (let k = 0; k < 3; k++) {
      const lz = -hd + 8 + pdp / 2 + k * (pdp + 7);
      if (lz + pdp / 2 > hd - pd - 8) break;
      const P2 = new Frame(...(() => {
        const c = F.p(0, 0, lz);
        return [c[0], c[2], s.yaw] as const;
      })());
      const t2 = y + 3 * 3.3;
      facadeBox(cell, P2, pw / 2, pdp / 2, y, t2, 3, 5, CELA_WALL);
      lbox(pin, P2, 0, t2, 0, pw + 0.2, 0.6, pdp + 0.2, CELA_WALL, { top: false });
      lbox(conc, P2, 0, t2 + 0.3, 0, pw - 0.1, 0.05, pdp - 0.1);
      solid(P2, y, t2 + 0.6, pw, pdp);
    }
    forecourt(s, F, base);
    kit.cityLights.add({
      position: new Vector3(...F.p(0, y + 4.6, hd + 2)),
      direction: new Vector3(0, -1, 0),
      color: LIGHT_COLORS.street,
      intensity: 500,
      range: 13,
      angle: 2.2,
      inner: 1.2,
    });
  };

  let h = 0;
  let dl = 0;
  let pr = 0;
  for (const s of sites) {
    if (s.kind === "hospital") {
      hospital(s);
      h++;
    } else if (s.kind === "delegacia") {
      delegacia(s);
      dl++;
    } else {
      presidio(s);
      pr++;
    }
  }

  // ---------------------------------------------------------------- malhas
  let triangles = 0;
  let meshes = 0;
  for (const [key, e] of geos) {
    const m = e.g.toMesh(`civico-${key}`, scene, e.colors);
    if (!m) continue;
    m.material = e.mat;
    triangles += e.g.indices.length / 3;
    const city = key.startsWith("cidade|");
    kit.register(m, { cast: e.mat !== matPlaca && e.mat !== matCerca, far: city ? undefined : kit.ranges.fogCut });
    meshes++;
  }
  kit.lightingHooks.push((day) => {
    const night = Math.max(0, 1 - day * 1.6);
    for (const [m, k] of emissive) m.emissiveIntensity = m === matLuzAzul ? 0.4 + night * k : night * k;
  });
  return { hospitals: h, delegacias: dl, presidios: pr, triangles, meshes };
}
