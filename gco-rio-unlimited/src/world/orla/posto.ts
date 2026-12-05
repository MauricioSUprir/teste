import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import { CreatePlane } from "@babylonjs/core/Meshes/Builders/planeBuilder";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexBuffer } from "@babylonjs/core/Buffers/buffer";
import type { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Vector3, Vector4 } from "@babylonjs/core/Maths/math.vector";
import type { Scene } from "@babylonjs/core/scene";
import { addWet } from "../../render/weatherMaterials";
import { addGrime } from "../../render/grimeMaterials";
import { LIGHT_COLORS } from "./cityLights";
import type { OrlaKit } from "./kit";
import { canvasTexture } from "./textures";
import { POSTO_NAMES, type PostoSpec } from "./variedade";
import { canopyRect } from "./postoArea";

/**
 * Postos de gasolina nas esquinas (v0.9.1): piso de concreto, cobertura alta
 * com a faixa da bandeira (nomes fictícios), duas ilhas de bombas, loja de
 * conveniência no fundo, totem de preços na esquina e muro fechando o pátio
 * do quarteirão. À noite a cobertura, a loja e o totem acendem.
 */

/** Cores de cada bandeira (fictícias): faixa e destaque. */
const BRANDS: ReadonlyArray<{ band: string; accent: string; text: string }> = [
  { band: "#0F7C78", accent: "#F08A24", text: "#FFFFFF" }, // Brisa: verde-mar e laranja
  { band: "#1D3E7A", accent: "#F3C640", text: "#FFFFFF" }, // Farol: azul-marinho e amarelo
  { band: "#C23B30", accent: "#FFFFFF", text: "#FFFFFF" }, // Gaivota: vermelho e branco
];
const PRICES: ReadonlyArray<readonly [string, string]> = [
  ["GASOLINA", "6,29"],
  ["ETANOL", "4,19"],
  ["DIESEL", "5,99"],
];
const ROW = 128; // altura de cada faixa no atlas
const ATLAS = 1024;

/** Atlas: faixas com o nome (linhas 0–2), "Conveniência" (linha 3) e os totens de preço (metade de baixo). */
function postoAtlas(scene: Scene): Texture {
  const { tex, ctx } = canvasTexture(scene, "postos-atlas", ATLAS, ATLAS);
  tex.wrapU = Texture.CLAMP_ADDRESSMODE;
  tex.wrapV = Texture.CLAMP_ADDRESSMODE;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  BRANDS.forEach((b, i) => {
    const y = i * ROW;
    ctx.fillStyle = b.band;
    ctx.fillRect(0, y, ATLAS, ROW);
    ctx.fillStyle = b.accent;
    ctx.fillRect(0, y + ROW - 22, ATLAS, 14);
    ctx.fillStyle = b.text;
    ctx.font = "900 70px Arial, sans-serif";
    ctx.fillText(POSTO_NAMES[i]!.toUpperCase(), ATLAS / 2, y + ROW / 2 - 8);
    // totem: nome em cima e os preços (fictícios) em baixo
    const tx = i * 256;
    const ty = 512;
    ctx.fillStyle = b.band;
    ctx.fillRect(tx + 6, ty, 244, 512);
    ctx.fillStyle = b.accent;
    ctx.fillRect(tx + 6, ty + 150, 244, 10);
    ctx.fillStyle = b.text;
    let fs = 44;
    const name = POSTO_NAMES[i]!.replace(/^(Auto )?Posto /, "");
    ctx.font = `900 ${fs}px Arial, sans-serif`;
    while (ctx.measureText(name).width > 220 && fs > 20) ctx.font = `900 ${(fs -= 2)}px Arial, sans-serif`;
    ctx.fillText(name.toUpperCase(), tx + 128, ty + 70);
    PRICES.forEach(([fuel, price], k) => {
      const py = ty + 200 + k * 100;
      ctx.fillStyle = "#111416";
      ctx.fillRect(tx + 20, py, 216, 84);
      ctx.fillStyle = "#FFFFFF";
      ctx.font = "700 24px Arial, sans-serif";
      ctx.fillText(fuel, tx + 128, py + 22);
      ctx.fillStyle = "#FF5A3C";
      ctx.font = "700 40px 'Courier New', monospace";
      ctx.fillText(price, tx + 128, py + 60);
    });
  });
  const y3 = 3 * ROW;
  ctx.fillStyle = "#F4F2EC";
  ctx.fillRect(0, y3, ATLAS, ROW);
  ctx.fillStyle = "#1E2A30";
  ctx.font = "800 64px Arial, sans-serif";
  ctx.fillText("CONVENIÊNCIA 24H", ATLAS / 2, y3 + ROW / 2);
  (tex as unknown as { update(invertY?: boolean): void }).update(false);
  return tex;
}

export function buildPostos(kit: OrlaKit, postos: readonly PostoSpec[]): number {
  if (!postos.length) return 0;
  const { scene, collision, textures } = kit;
  const byMat = new Map<PBRMaterial, Mesh[]>();
  const push = (m: PBRMaterial, mesh: Mesh) => byMat.set(m, [...(byMat.get(m) ?? []), mesh]);
  const emissive: Array<[PBRMaterial, number]> = [];

  const matPiso = textures.surface("concreto", { tile: 3, env: 0.4, tint: new Color3(0.9, 0.9, 0.88) });
  addWet(matPiso, { puddles: 0.8, darken: 0.6 });
  addGrime(matPiso, "piso");
  const matWhite = kit.pbr("posto-branco", new Color3(0.93, 0.93, 0.91), 0.45);
  addWet(matWhite, { darken: 0.85, vertical: 0.8 });
  addGrime(matWhite, "parede", { amount: 0.4 });
  const matWall = kit.pbr("posto-muro", new Color3(0.84, 0.82, 0.78), 0.85);
  addWet(matWall, { darken: 0.75, vertical: 0.6 });
  addGrime(matWall, "parede", { amount: 0.7 });
  const matIsland = kit.pbr("posto-ilha", new Color3(0.9, 0.78, 0.26), 0.7);
  const matDark = kit.pbr("posto-escuro", new Color3(0.08, 0.09, 0.1), 0.4);
  const brandMats = BRANDS.map((b, i) => kit.pbr(`posto-bandeira-${i}`, Color3.FromHexString(b.band), 0.5));
  const accentMats = BRANDS.map((b, i) => kit.pbr(`posto-destaque-${i}`, Color3.FromHexString(b.accent), 0.5));
  const atlas = postoAtlas(scene);
  const matSign = kit.pbr("posto-letreiros", Color3.White(), 0.45, atlas);
  matSign.emissiveTexture = atlas;
  matSign.emissiveColor = Color3.White();
  matSign.emissiveIntensity = 0;
  emissive.push([matSign, 1.3]);
  const matPanel = kit.pbr("posto-luminarias", new Color3(0.95, 0.96, 0.98), 0.3);
  matPanel.emissiveColor = new Color3(1, 0.98, 0.94);
  matPanel.emissiveIntensity = 0;
  emissive.push([matPanel, 2.4]);
  const matGlass = kit.pbr("posto-vitrine", new Color3(0.2, 0.24, 0.26), 0.12);
  matGlass.metallic = 0.3;
  matGlass.emissiveColor = new Color3(1, 0.9, 0.74);
  matGlass.emissiveIntensity = 0;
  emissive.push([matGlass, 1.1]);

  const box = (m: PBRMaterial, w: number, h: number, d: number, x: number, y0: number, z: number, solid = false, uvMeters = false) => {
    const faceUV = uvMeters ? [new Vector4(0, 0, w, h), new Vector4(0, 0, w, h), new Vector4(0, 0, d, h), new Vector4(0, 0, d, h), new Vector4(0, 0, w, d), new Vector4(0, 0, w, d)] : undefined;
    const b = CreateBox("posto", { width: w, height: h, depth: d, faceUV }, scene);
    b.position.set(x, y0 + h / 2, z);
    push(m, b);
    if (solid) collision.addBox(new Vector3(x, y0 + h / 2, z), new Vector3(w, h, d));
  };
  /** Placa com um pedaço do atlas, virada para `n` (±X ou ±Z). */
  const sign = (u0: number, y0px: number, u1: number, y1px: number, w: number, h: number, x: number, y: number, z: number, nx: number, nz: number) => {
    const p = CreatePlane("posto-placa", { width: w, height: h, sideOrientation: Mesh.FRONTSIDE }, scene);
    // o atlas sobe sem inverter: a linha de cima do desenho fica em v = 0
    const v0 = y1px / ATLAS;
    const v1 = y0px / ATLAS;
    p.setVerticesData(VertexBuffer.UVKind, [u0, v0, u1, v0, u1, v1, u0, v1]);
    p.position.set(x, y, z);
    p.rotation.y = Math.atan2(-nx, -nz);
    push(matSign, p);
  };

  for (const p of postos) {
    const brand = Math.max(0, POSTO_NAMES.indexOf(p.name as (typeof POSTO_NAMES)[number])) % BRANDS.length;
    const f = p.facing;
    const c = p.corner;
    const { x0, x1, z0, z1 } = p.rect;
    const W = x1 - x0;
    const D = z1 - z0;
    const line = f === -1 ? z0 : z1; // calçada da rua principal
    const back = f === -1 ? z1 : z0;
    const cornerX = c === -1 ? x0 : x1;
    const innerX = c === -1 ? x1 : x0;
    /** Ponto a `a` m da esquina (para dentro do lote) e `b` m da calçada. */
    const at = (a: number, b: number) => [cornerX - c * a, line - f * b] as const;
    const g = p.level ? p.level.y : 0.15;

    // piso de concreto do lote inteiro
    box(matPiso, W, 0.05, D, (x0 + x1) / 2, g, (z0 + z1) / 2, false, true);
    // nos bairros novos: base maciça até o terreno (o piso é o chão da física)
    if (p.level) box(matWall, W, g - p.level.base, D, (x0 + x1) / 2, p.level.base, (z0 + z1) / 2, true, true);

    // ---- cobertura sobre as bombas ----
    // mesma conta de `canopyRect` (onde o carro abastece)
    const { w: Wc, d: Dc, cx: ccx, cz: ccz } = canopyRect(p);
    const hUnder = 5.4;
    const hBand = 1.2;
    const top = g + hUnder;
    box(brandMats[brand]!, Wc, hBand, Dc, ccx, top, ccz);
    box(matWhite, Wc - 0.1, 0.3, Dc - 0.1, ccx, top + hBand, ccz);
    // nome da bandeira na faixa: frente para a rua principal e lado da transversal
    const rowY = brand * ROW;
    sign(0.02, rowY + 6, 0.98, rowY + ROW - 6, Math.min(Wc - 0.6, 11), Math.min(Wc - 0.6, 11) / 8.5, ccx, top + hBand / 2, ccz + f * (Dc / 2 + 0.03), 0, f);
    sign(0.02, rowY + 6, 0.98, rowY + ROW - 6, Math.min(Dc - 0.6, 9), Math.min(Dc - 0.6, 9) / 8.5, ccx + c * (Wc / 2 + 0.03), top + hBand / 2, ccz, c, 0);
    // luminárias embutidas por baixo
    for (const sx of [-0.25, 0.25])
      for (const sz of [-0.25, 0.25]) box(matPanel, Wc * 0.3, 0.06, 0.8, ccx + sx * Wc, top - 0.04, ccz + sz * Dc);
    // ilhas de bombas (paralelas à rua) com as colunas da cobertura
    const islandL = Math.min(Wc - 4, 9);
    for (const s of [-1, 1]) {
      const iz = ccz + s * (Dc / 4);
      box(matIsland, islandL, 0.25, 1.3, ccx, g, iz, true);
      box(matWhite, 0.5, hUnder - 0.25, 0.5, ccx, g + 0.25, iz, true);
      for (const px of [-1, 1]) {
        const bx = ccx + px * (islandL / 2 - 1.3);
        box(matWhite, 0.85, 1.75, 0.55, bx, g + 0.25, iz, true);
        box(accentMats[brand]!, 0.87, 0.3, 0.57, bx, g + 1.65, iz);
        box(matDark, 0.5, 0.32, 0.02, bx, g + 1.2, iz + 0.29);
        box(matDark, 0.5, 0.32, 0.02, bx, g + 1.2, iz - 0.29);
      }
    }
    // luz da cobertura à noite
    for (const s of [-1, 1]) {
      kit.cityLights.add({
        position: new Vector3(ccx + s * Wc * 0.25, top - 0.2, ccz),
        direction: new Vector3(0, -1, 0),
        color: LIGHT_COLORS.shopCool,
        intensity: 700,
        range: 14,
        angle: 2.3,
        inner: 1.4,
      });
    }

    // ---- loja de conveniência no fundo, do lado de dentro (ao lado da cobertura) ----
    const Ws = Math.min(12, W - Wc - 4.5);
    const Ds = Math.min(10, D - 4);
    const hs = 4.2;
    const scx = innerX + c * (Ws / 2 + 0.6);
    const scz = back + f * (Ds / 2 + 0.3);
    const storeFront = scz + f * (Ds / 2); // a vitrine olha para a rua principal
    box(matWall, Ws, hs, Ds, scx, g, scz, true, true);
    box(matGlass, Ws - 1.2, 2.8, 0.06, scx, g + 0.1, storeFront + f * 0.03);
    box(brandMats[brand]!, Ws + 0.2, 0.9, 0.3, scx, g + hs - 0.9, storeFront + f * 0.1);
    sign(0.04, 3 * ROW + 8, 0.96, 4 * ROW - 8, Math.min(Ws - 0.8, 8), Math.min(Ws - 0.8, 8) / 8.5, scx, g + hs - 0.45, storeFront + f * 0.27, 0, f);
    box(matWhite, Ws + 0.6, 0.18, 2.2, scx, g + 3.05, storeFront + f * 1.05);
    kit.cityLights.add({
      position: new Vector3(scx, g + 2.9, storeFront + f * 1.2),
      direction: new Vector3(0, -0.9, f * 0.5),
      color: LIGHT_COLORS.shopWarm,
      intensity: 360,
      range: 12,
      angle: 2.4,
      inner: 1.2,
    });

    // ---- totem de preços na esquina ----
    const [tx, tz] = at(1.4, 1.2);
    box(matWhite, 0.45, 4.2, 0.45, tx, g, tz, true);
    box(brandMats[brand]!, 1.9, 3.9, 0.5, tx, g + 4.2, tz, true);
    const u0 = (brand * 256 + 8) / ATLAS;
    const u1 = ((brand + 1) * 256 - 4) / ATLAS;
    for (const s of [-1, 1]) sign(u0, 512, u1, 1024, 1.8, 3.6, tx, g + 6.15, tz + s * 0.26, 0, s);
    kit.cityLights.add({
      position: new Vector3(tx, g + 3, tz + f * 1.5),
      direction: new Vector3(0, 0.6, -f * 0.8),
      color: LIGHT_COLORS.shopCool,
      intensity: 80,
      range: 6,
      angle: 1.2,
      inner: 0.6,
    });

    // ---- muros: fundo (fecha o pátio do quarteirão) e divisa com o vizinho ----
    const mh = 2.6;
    box(matWall, W, mh, 0.25, (x0 + x1) / 2, g, back + f * 0.125, true, true);
    box(matWall, 0.25, mh, D - 0.25, innerX + c * 0.35, g, (z0 + z1) / 2 + f * 0.125, true, true);
    // sem rua transversal: mureta do lado da cobertura, do fundo até perto da calçada
    if (p.level) box(matWall, 0.25, 1, D - 3, cornerX - c * 0.15, g, (z0 + z1) / 2 - f * 1.5, true, true);
  }

  for (const [m, meshes] of byMat) {
    const merged = Mesh.MergeMeshes(meshes, true, true);
    if (!merged) continue;
    merged.name = `postos-${m.name}`;
    merged.material = m;
    kit.register(merged, { cast: m !== matPiso && m !== matSign && m !== matPanel });
  }
  kit.lightingHooks.push((day) => {
    const night = Math.max(0, 1 - day * 1.6);
    for (const [m, k] of emissive) m.emissiveIntensity = night * k;
  });
  return postos.length;
}
