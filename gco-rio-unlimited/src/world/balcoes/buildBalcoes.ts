import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Scene } from "@babylonjs/core/scene";
import { createRng } from "../../core/math";
import type { RGBA } from "../favela/geo";
import { LIGHT_COLORS } from "../orla/cityLights";
import { canvasTexture } from "../orla/textures";
import type { BalcaoShop, Lot } from "../regiao/bairros";
import { Frame, lbox, slope, wall } from "../regiao/buildBairros";
import type { OesteCtx } from "../regiao/buildOeste";
import { BALCAO, CARTS, type Counter } from "./balcoes";

/**
 * Montagem 3D do comércio de balcão (v0.17.0):
 *
 * - a loja de balcão dos bairros: sobrado (ou térreo, no porto e na
 *   indústria) com a frente do térreo aberta entre dois pilares; atrás do
 *   balcão, a loja rasa com prateleiras, luz no teto e o atendente; toldo da
 *   cor do ramo e letreiro com o nome. Lotérica e mercadinho têm o caixa 24h
 *   embutido no pilar;
 * - as cabines de caixa eletrônico da calçada da orla;
 * - os carrinhos dos ambulantes (pipoca, milho, churrasquinho, cachorro-
 *   quente, açaí e mate), com guarda-sol listrado.
 *
 * Colisão: o balcão é sólido (1,12 m) e, por cima dele até a verga, uma
 * barreira que só segura gente (a mira e os tiros passam): ninguém pula para
 * dentro da loja, e o atendente continua na mira para o assalto.
 */

/** Cores do ramo: fundo e letra do letreiro, faixa e toldo. */
const STYLE: Record<BalcaoShop, { bg: string; fg: string; stripe?: string; font: string; awning: RGBA; awning2: RGBA }> = {
  bar: { bg: "#1E5E3A", fg: "#F6E7B8", stripe: "#C8902E", font: "900 {s}px Impact, 'Arial Black', sans-serif", awning: [0.12, 0.42, 0.24, 1], awning2: [0.95, 0.93, 0.86, 1] },
  lanchonete: { bg: "#C62828", fg: "#FFFFFF", stripe: "#F6C536", font: "900 {s}px 'Arial Black', Arial, sans-serif", awning: [0.78, 0.14, 0.12, 1], awning2: [0.98, 0.8, 0.2, 1] },
  mercado: { bg: "#F4F3EF", fg: "#1B5E20", stripe: "#E53935", font: "900 {s}px Arial, sans-serif", awning: [0.16, 0.48, 0.22, 1], awning2: [0.95, 0.93, 0.88, 1] },
  farmacia: { bg: "#0B7A4B", fg: "#FFFFFF", font: "800 {s}px Arial, sans-serif", awning: [0.06, 0.5, 0.32, 1], awning2: [0.95, 0.96, 0.95, 1] },
  loterica: { bg: "#1D4E9E", fg: "#FFD23F", stripe: "#2E9E4F", font: "900 {s}px 'Arial Black', Arial, sans-serif", awning: [0.12, 0.3, 0.62, 1], awning2: [0.98, 0.82, 0.25, 1] },
  tiro: { bg: "#2B2B2B", fg: "#E8B04A", font: "900 {s}px Impact, 'Arial Black', sans-serif", awning: [0.2, 0.22, 0.18, 1], awning2: [0.55, 0.45, 0.28, 1] },
};
/** Tinta das paredes (cada loja uma). */
const PAINT: readonly RGBA[] = [
  [0.96, 0.9, 0.74, 1],
  [0.86, 0.92, 0.86, 1],
  [0.95, 0.82, 0.72, 1],
  [0.84, 0.88, 0.95, 1],
  [0.97, 0.95, 0.9, 1],
  [0.94, 0.86, 0.56, 1],
  [0.8, 0.86, 0.78, 1],
  [0.93, 0.78, 0.78, 1],
];
/** Cores das mercadorias nas prateleiras, por ramo. */
const GOODS: Record<BalcaoShop, readonly RGBA[]> = {
  bar: [[0.45, 0.25, 0.08, 1], [0.12, 0.38, 0.14, 1], [0.8, 0.62, 0.2, 1], [0.6, 0.1, 0.1, 1], [0.85, 0.85, 0.8, 1]],
  lanchonete: [[0.9, 0.2, 0.15, 1], [0.95, 0.75, 0.2, 1], [0.2, 0.5, 0.2, 1], [0.95, 0.95, 0.9, 1]],
  mercado: [[0.9, 0.2, 0.15, 1], [0.95, 0.75, 0.2, 1], [0.2, 0.45, 0.8, 1], [0.25, 0.6, 0.3, 1], [0.95, 0.95, 0.9, 1], [0.9, 0.5, 0.15, 1]],
  farmacia: [[0.95, 0.96, 0.97, 1], [0.2, 0.6, 0.4, 1], [0.3, 0.5, 0.85, 1], [0.95, 0.55, 0.6, 1]],
  loterica: [[0.2, 0.6, 0.3, 1], [0.95, 0.82, 0.25, 1], [0.2, 0.4, 0.8, 1], [0.95, 0.95, 0.92, 1]],
  tiro: [[0.25, 0.3, 0.2, 1], [0.45, 0.35, 0.2, 1], [0.15, 0.15, 0.15, 1], [0.6, 0.5, 0.3, 1]],
};

const ROW_PX = 128;
const ATLAS_W = 1024;

/** Letreiros das lojas de balcão (um por linha) e a plaquinha "24H" na última. */
function signAtlas(scene: Scene, shops: ReadonlyArray<{ name: string; shop: BalcaoShop }>): { tex: Texture; rows: number } {
  const rows = shops.length + 1;
  const h = 2 ** Math.ceil(Math.log2(rows * ROW_PX));
  const { tex, ctx } = canvasTexture(scene, "letreiros-balcao", ATLAS_W, h);
  tex.wrapU = Texture.CLAMP_ADDRESSMODE;
  tex.wrapV = Texture.CLAMP_ADDRESSMODE;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const all = [...shops.map((s) => ({ text: s.name, style: STYLE[s.shop] })), { text: "Caixa 24h", style: { bg: "#0E3B6E", fg: "#FFFFFF", stripe: "#F2C14E", font: "900 {s}px Arial, sans-serif" } }];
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
  return { tex, rows: h / ROW_PX };
}

export interface BuiltBalcoes {
  shops: number;
  carts: number;
  atms: number;
}

/** Monta as lojas de balcão (lotes "balcao"), os caixas eletrônicos e os carrinhos dos ambulantes. */
export function buildBalcoes(ctx: OesteCtx, lots: readonly Lot[], counters: readonly Counter[]): BuiltBalcoes {
  const { kit, G, solid, mats, emissive } = ctx;
  const { scene, collision } = kit;
  const shopLots = lots.filter((l) => l.kind === "balcao" && l.site?.shop);
  const atlas = signAtlas(
    scene,
    shopLots.map((l) => ({ name: l.site!.name, shop: l.site!.shop! })),
  );
  const ATM_ROW = shopLots.length;
  const matSign = kit.pbr("letreiros-balcao", Color3.White(), 0.5, atlas.tex);
  matSign.emissiveTexture = atlas.tex;
  matSign.emissiveColor = new Color3(0.8, 0.8, 0.8);
  matSign.emissiveIntensity = 0;
  emissive.push(matSign);
  // luz do teto da loja e tela do caixa eletrônico: acendem à noite
  const matLuz = kit.pbr("balcao-luz", new Color3(0.9, 0.9, 0.86), 0.4);
  matLuz.emissiveColor = new Color3(1, 0.95, 0.85);
  matLuz.emissiveIntensity = 0;
  emissive.push(matLuz);
  const matTela = kit.pbr("caixa-24h-tela", new Color3(0.1, 0.25, 0.45), 0.2);
  matTela.emissiveColor = new Color3(0.35, 0.7, 1);
  matTela.emissiveIntensity = 0;
  emissive.push(matTela);

  /** Letreiro do atlas: centro lx, face em lz, de baixo em y, largura w. */
  const sign = (d: string, F: Frame, row: number, lx: number, lz: number, y: number, w: number) => {
    const h = w / (ATLAS_W / ROW_PX);
    const H = atlas.rows * ROW_PX;
    const vb = ((row + 1) * ROW_PX - 4) / H;
    const vt = (row * ROW_PX + 4) / H;
    wall(G(d, matSign, false, false), F, lx + w / 2, lz, lx - w / 2, lz, y, y + h, [0.005, vb, 0.995, vt]);
    return h;
  };

  /** Caixa eletrônico de frente para +z do referencial (embutido no pilar ou na cabine). */
  const atmFront = (d: string, F: Frame, lx: number, lz: number, y: number) => {
    const met = G(d, mats.metal);
    const cim = G(d, mats.cimalha);
    lbox(cim, F, lx, y, lz + 0.09, 0.74, 1.45, 0.18, [0.18, 0.2, 0.24, 1]);
    // painel inclinado com a tela, teclado e a boca do dinheiro
    lbox(G(d, matTela, false, false), F, lx, y + 1.08, lz + 0.19, 0.42, 0.3, 0.02);
    lbox(met, F, lx, y + 0.86, lz + 0.24, 0.5, 0.06, 0.12, [0.55, 0.56, 0.58, 1]);
    lbox(cim, F, lx, y + 0.66, lz + 0.19, 0.36, 0.05, 0.02, [0.05, 0.05, 0.05, 1]);
    sign(d, F, ATM_ROW, lx, lz + 0.19, y + 1.5, 0.72);
  };

  // ------------------------------------------------------ lojas de balcão
  for (const l of shopLots) {
    const shop = l.site!.shop!;
    const st = STYLE[shop];
    const F = new Frame(l.x, l.z, l.yaw);
    const r = createRng(l.seed);
    const d = l.district;
    const hw = l.w / 2;
    const hd = l.d / 2;
    const y = l.y;
    const paint = PAINT[l.color % PAINT.length]!;
    const fac = G(d, mats.casa);
    const cim = G(d, mats.cimalha);
    const pu = ctx.plain.casa;
    const B = BALCAO;
    const f0 = 3.9;
    const fN = 3.3;
    const top = y + f0 + (l.floors - 1) * fN;
    const base = Math.min(y, l.ground) - 1.4;
    const nb = Math.max(2, Math.round(l.w / 3.3));
    const ns = Math.max(2, Math.round(l.d / 3.4));
    const ox = hw - B.pier; // meia largura da abertura
    const back = hd - B.room; // parede do fundo da loja aberta
    // andares de cima: janelas na frente, nos lados e nos fundos
    for (let k = 1; k < l.floors; k++) {
      const y0 = y + f0 + (k - 1) * fN;
      wall(fac, F, hw, hd, -hw, hd, y0, y0 + fN, [0, 0.5, nb / 4, 1], paint);
      wall(fac, F, -hw, -hd, hw, -hd, y0, y0 + fN, [0.25, 0.5, 0.25 + nb / 4, 1], paint);
      wall(fac, F, hw, -hd, hw, hd, y0, y0 + fN, [0.5, 0.5, 0.5 + ns / 4, 1], paint);
      wall(fac, F, -hw, hd, -hw, -hd, y0, y0 + fN, [0.75, 0.5, 0.75 + ns / 4, 1], paint);
    }
    // térreo: lados e fundos lisos; na frente, dois pilares e a verga
    wall(fac, F, -hw, -hd, hw, -hd, base, y + f0, pu, paint);
    wall(fac, F, hw, -hd, hw, hd, base, y + f0, pu, paint);
    wall(fac, F, -hw, hd, -hw, -hd, base, y + f0, pu, paint);
    wall(fac, F, hw, hd, ox, hd, base, y + f0, pu, paint);
    wall(fac, F, -ox, hd, -hw, hd, base, y + f0, pu, paint);
    wall(fac, F, ox, hd, -ox, hd, y + B.openH, y + f0, pu, paint);
    // dentro da parte aberta: fundo, lados, teto e piso
    const inner: RGBA = [0.92, 0.9, 0.86, 1];
    // viradas para dentro (a face visível é a do lado da normal: fundo para a
    // calçada, lados para o meio); ao contrário, sumiam e via-se a rua de trás
    wall(fac, F, ox, back, -ox, back, y, y + B.openH, pu, inner);
    wall(fac, F, ox, hd, ox, back, y, y + B.openH, pu, inner);
    wall(fac, F, -ox, back, -ox, hd, y, y + B.openH, pu, inner);
    cim.quad(F.p(-ox, y + B.openH, back), F.p(ox, y + B.openH, back), F.p(ox, y + B.openH, hd), F.p(-ox, y + B.openH, hd), [0, -1, 0], [0, 0, 1, 0, 1, 1, 0, 1], [0.9, 0.9, 0.88, 1]);
    lbox(cim, F, 0, base, hd - B.room / 2, ox * 2, y + 0.02 - base, B.room, [0.62, 0.6, 0.56, 1], { bottom: false });
    lbox(cim, F, 0, base, -B.room / 2, l.w + 0.1, y + 0.15 - base, l.d - B.room + 0.1, [0.6, 0.56, 0.5, 1], { top: false });
    // luz no teto (acende à noite) e a luz de verdade que cai na calçada
    lbox(G(d, matLuz, false, false), F, 0, y + B.openH - 0.05, hd - B.room / 2, ox * 1.2, 0.04, 0.4);
    // prateleiras no fundo, cheias de mercadoria da cor do ramo
    const wood: RGBA = [0.45, 0.32, 0.22, 1];
    const goods = GOODS[shop];
    for (let k = 0; k < 4; k++) {
      const sy = y + 0.9 + k * 0.48;
      lbox(cim, F, 0, sy, back + 0.2, ox * 2 - 0.4, 0.04, 0.4, wood);
      for (let x = -ox + 0.35; x < ox - 0.3; x += r.range(0.18, 0.34)) {
        const h = r.range(0.14, 0.34);
        lbox(cim, F, x, sy + 0.04, back + 0.2 + r.range(-0.05, 0.05), r.range(0.1, 0.2), h, 0.16, goods[r.int(0, goods.length - 1)]!);
      }
    }
    // o balcão: frente pintada na cor do ramo, tampo de granito
    const cz = hd - B.counterIn - B.counterD / 2;
    lbox(cim, F, 0, y, cz, ox * 2, B.counterH - 0.04, B.counterD, st.awning);
    lbox(cim, F, 0, y + B.counterH - 0.04, cz + 0.04, ox * 2 + 0.02, 0.04, B.counterD + 0.1, [0.2, 0.2, 0.22, 1]);
    // vitrine de salgados no bar e na lanchonete; caixa registradora em todos
    if (shop === "bar" || shop === "lanchonete") {
      const vx = ox - 1;
      lbox(cim, F, vx, y + B.counterH, cz, 1.2, 0.04, 0.5, [0.7, 0.7, 0.7, 1]);
      lbox(G(d, matLuz, false, false), F, vx, y + B.counterH + 0.04, cz, 1.16, 0.36, 0.46);
    }
    lbox(cim, F, -ox + 0.8, y + B.counterH, cz - 0.05, 0.4, 0.22, 0.32, [0.15, 0.15, 0.17, 1]);
    // toldo listrado sobre a calçada e o letreiro em cima da verga
    const aw = ox * 2 + 0.6;
    const aY = y + B.openH + 0.05;
    const out = 1.5;
    const nStripes = Math.max(4, Math.round(aw / 0.7));
    for (let k = 0; k < nStripes; k++) {
      const x0 = -aw / 2 + (k * aw) / nStripes;
      const x1 = x0 + aw / nStripes;
      slope(cim, [F.p(x0, aY - 0.5, hd + out), F.p(x1, aY - 0.5, hd + out), F.p(x1, aY, hd + 0.04), F.p(x0, aY, hd + 0.04)], 1, k % 2 ? st.awning2 : st.awning);
    }
    lbox(cim, F, 0, aY - 0.75, hd + out, aw, 0.26, 0.03, st.awning);
    const sw = Math.min(l.w - 1.6, 6.6);
    sign(d, F, shopLots.indexOf(l), 0, hd + 0.06, aY + 0.08, sw);
    // platibanda e cimalha
    lbox(cim, F, 0, top, 0, l.w + 0.1, 0.8, l.d + 0.1, paint, { top: false });
    lbox(cim, F, 0, top + 0.8, 0, l.w + 0.3, 0.14, l.d + 0.3, [0.95, 0.93, 0.88, 1]);
    lbox(G(d, mats.concreto, false), F, 0, top + 0.2, 0, l.w - 0.3, 0.05, l.d - 0.3);
    // caixa 24h no pilar da esquerda (lotérica e mercadinho)
    if (shop === "loterica" || shop === "mercado") atmFront(d, F, -(hw - B.pier / 2), hd, y);
    // colisão: o bloco do fundo, os pilares, o que fica em cima da abertura, o balcão e a barreira de gente
    solid(F, base, top + 0.9, l.w, l.d - B.room, 0, (-hd + back) / 2);
    solid(F, y + B.openH, top + 0.9, l.w, B.room, 0, hd - B.room / 2);
    for (const s of [-1, 1]) solid(F, base, y + B.openH, B.pier, B.room, s * (hw - B.pier / 2), hd - B.room / 2);
    solid(F, base, y + 0.02, ox * 2, B.room, 0, hd - B.room / 2);
    solid(F, y, y + B.counterH, ox * 2, B.counterD, 0, cz);
    collision.addPersonBarrier(new Vector3(...F.p(0, (y + B.counterH + y + B.openH) / 2, cz)), new Vector3(ox * 2, B.openH - B.counterH, 0.3), F.yaw);
    if (shop === "loterica" || shop === "mercado") solid(F, y, y + 1.45, 0.74, 0.3, -(hw - B.pier / 2), hd + 0.12);
    kit.cityLights.add({ position: new Vector3(...F.p(0, y + B.openH - 0.1, hd - 0.6)), direction: new Vector3(0, -1, 0), color: LIGHT_COLORS.shopWarm, intensity: 320, range: 10, angle: 2.4, inner: 1.2 });
  }

  // ---------------------------------- cabines de caixa eletrônico (orla)
  let atms = 0;
  for (const c of counters) {
    if (c.kind !== "atm") continue;
    atms++;
    if (c.district !== "orla") continue; // os dos bairros ficam no pilar da loja
    const F = new Frame(c.at.x, c.at.z, c.at.yaw);
    const d = "orla";
    const cim = G(d, mats.cimalha);
    const y = c.at.y;
    // cabine: corpo azul, teto com o letreiro, o caixa na frente
    lbox(cim, F, 0, y, -0.05, 1.1, 2.3, 0.7, [0.12, 0.24, 0.42, 1]);
    lbox(cim, F, 0, y + 2.3, -0.02, 1.2, 0.08, 0.84, [0.9, 0.9, 0.9, 1]);
    atmFront(d, F, 0, 0.3, y);
    sign(d, F, ATM_ROW, 0, 0.31, y + 1.92, 1.0);
    collision.addBox(new Vector3(c.at.x, y + 1.15, c.at.z), new Vector3(1.2, 2.3, 0.84), F.yaw);
  }

  // ------------------------------------------------ carrinhos de ambulante
  let carts = 0;
  for (const c of counters) {
    if (c.kind !== "ambulante" || !c.cart) continue;
    carts++;
    const F = new Frame(c.at.x, c.at.z, c.at.yaw);
    const d = c.district;
    const cim = G(d, mats.cimalha);
    const met = G(d, mats.metal);
    const y = c.at.y;
    const info = CARTS[c.cart];
    const col: RGBA = [info.color[0], info.color[1], info.color[2], 1];
    const steel: RGBA = [0.78, 0.79, 0.8, 1];
    const dark: RGBA = [0.08, 0.08, 0.09, 1];
    const white: RGBA = [0.96, 0.95, 0.92, 1];
    if (c.cart === "mate") {
      // barraca de mate: dois galões de inox numa mesinha e a caixa de isopor
      lbox(cim, F, 0, y + 0.7, 0, 1.2, 0.05, 0.6, [0.5, 0.36, 0.24, 1]);
      for (const sx of [-0.5, 0.5]) for (const sz of [-0.25, 0.25]) met.beam(F.p(sx, y, sz), F.p(sx, y + 0.7, sz), 0.04, steel);
      for (const sx of [-0.3, 0.3]) {
        const p = F.p(sx, 0, 0);
        met.prism(p[0], y + 0.75, p[2], 0.17, 0.55, 12, steel);
        met.prism(p[0], y + 1.3, p[2], 0.08, 0.06, 8, col);
      }
      lbox(cim, F, 0.9, y, 0.1, 0.5, 0.42, 0.36, white);
    } else {
      // carrinho: caixa pintada sobre duas rodas, com o puxador
      lbox(cim, F, 0, y + 0.3, 0, 1.3, 0.62, 0.72, col);
      lbox(cim, F, 0, y + 0.92, 0, 1.36, 0.05, 0.78, steel);
      lbox(cim, F, 0, y + 0.45, 0.365, 0.9, 0.3, 0.01, white);
      for (const sx of [-0.55, 0.55]) lbox(cim, F, sx, y, -0.4, 0.08, 0.32, 0.32, dark);
      for (const sx of [-0.55, 0.55]) met.beam(F.p(sx, y, 0.3), F.p(sx, y + 0.3, 0.3), 0.04, steel);
      met.beam(F.p(-0.5, y + 0.9, -0.36), F.p(-0.5, y + 1.0, -0.7), 0.035, steel);
      met.beam(F.p(0.5, y + 0.9, -0.36), F.p(0.5, y + 1.0, -0.7), 0.035, steel);
      met.beam(F.p(-0.5, y + 1.0, -0.7), F.p(0.5, y + 1.0, -0.7), 0.04, dark);
      const top = y + 0.97;
      if (c.cart === "pipoca") {
        // vitrine da pipoca (amarelada, acesa) com o teto vermelho
        lbox(G(d, matLuz, false, false), F, 0, top, 0, 0.8, 0.5, 0.5);
        lbox(cim, F, 0, top + 0.5, 0, 0.86, 0.06, 0.56, col);
      } else if (c.cart === "milho") {
        const p = F.p(0, 0, 0);
        met.prism(p[0], top, p[2], 0.3, 0.42, 14, steel);
        met.prism(p[0], top + 0.42, p[2], 0.31, 0.04, 14, dark);
      } else if (c.cart === "churrasquinho") {
        lbox(cim, F, 0, top, 0, 1.1, 0.12, 0.42, dark);
        for (let k = 0; k < 6; k++) lbox(cim, F, -0.45 + k * 0.18, top + 0.12, 0, 0.06, 0.05, 0.38, [0.55, 0.28, 0.14, 1]);
      } else if (c.cart === "cachorro-quente") {
        lbox(met, F, 0, top, 0, 1.0, 0.16, 0.5, steel);
        // vidros de ketchup, mostarda e vinagrete
        const sauces: readonly RGBA[] = [
          [0.85, 0.2, 0.15, 1],
          [0.95, 0.8, 0.2, 1],
          [0.3, 0.6, 0.25, 1],
        ];
        sauces.forEach((sc, k) => lbox(cim, F, -0.3 + k * 0.3, top + 0.16, 0.12, 0.16, 0.14, 0.14, sc));
      } else if (c.cart === "acai") {
        lbox(cim, F, 0, top, 0, 1.0, 0.36, 0.56, white);
        lbox(cim, F, 0, top + 0.36, 0, 1.04, 0.05, 0.6, col);
      }
    }
    // guarda-sol listrado (nas cores do carrinho e branco)
    const pole = F.p(c.cart === "mate" ? -0.75 : 0.62, 0, c.cart === "mate" ? -0.2 : -0.3);
    met.beam([pole[0], y, pole[2]], [pole[0], y + 2.25, pole[2]], 0.04, steel);
    const um = G(d, mats.cimalha, true, true);
    for (let k = 0; k < 8; k++) {
      const a0 = (k / 8) * Math.PI * 2;
      const a1 = ((k + 1) / 8) * Math.PI * 2;
      const R = 1.25;
      slope(um, [[pole[0], y + 2.42, pole[2]], [pole[0] + Math.cos(a0) * R, y + 2.02, pole[2] + Math.sin(a0) * R], [pole[0] + Math.cos(a1) * R, y + 2.02, pole[2] + Math.sin(a1) * R]], 1, k % 2 ? col : white);
    }
    collision.addBox(new Vector3(c.at.x, y + 0.55, c.at.z), new Vector3(c.cart === "mate" ? 1.3 : 1.4, 1.1, 0.8), F.yaw);
    collision.addCylinder(new Vector3(pole[0], y, pole[2]), 2.1, 0.08);
  }

  return { shops: shopLots.length, carts, atms };
}
