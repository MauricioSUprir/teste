import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import type { BaseTexture } from "@babylonjs/core/Materials/Textures/baseTexture";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Scene } from "@babylonjs/core/scene";
import { addWet } from "../../render/weatherMaterials";
import { addGrime } from "../../render/grimeMaterials";
import { Geo, type RGBA, type V3 } from "../favela/geo";
import { canvasTexture } from "../orla/textures";
import { floorTexture } from "../places/placeTextures";
import { AEROPORTO } from "./aeroporto";
import type { OesteCtx } from "./buildOeste";
import { CURB_Z, FLIGHTS, SECURITY_Z, TERMINAL_CEILING, TERMINAL_FLOOR, TERMINAL_LAYOUT, TERMINAL_ROOF, type TSign, terminalSigns, terminalSolids } from "./terminal";

/**
 * Terminal de passageiros em 3D (v0.15.0): a casca (fachadas de vidro com
 * montantes, empenas, a cobertura que avança sobre o meio-fio com o nome do
 * aeroporto, as colunas da marquise) e o saguão visitável por dentro (piso
 * de porcelanato, forro com luminárias, ilhas de check-in, raios-x, painéis
 * de voos, café, banca, salas de embarque com cadeiras e balcão de cada
 * portão, esteiras de bagagem).
 *
 * Por dentro a luz é "assada" nos vértices (como nas lojas): luminárias do
 * forro, claridade que entra pelas fachadas de vidro e sombra de contato no
 * pé dos móveis. O mesmo visual em todos os perfis, sem luz em tempo real
 * (só algumas luzes de verdade para iluminar quem anda lá dentro).
 */

const UP: V3 = [0, 1, 0];
const SIGN_ROW = 64;
const SIGN_ROWS = 16;

const SIGN_STYLE: Record<TSign["style"], { bg: string; fg: string }> = {
  embarque: { bg: "#0F3B66", fg: "#FFFFFF" },
  desembarque: { bg: "#F2B705", fg: "#14161A" },
  cia: { bg: "#0E7C86", fg: "#FFFFFF" },
  portao: { bg: "#14161A", fg: "#F2B705" },
  loja: { bg: "#5A3A22", fg: "#F5E6C8" },
  seguranca: { bg: "#14161A", fg: "#FFFFFF" },
  saida: { bg: "#1F7A4D", fg: "#FFFFFF" },
};
const AIRLINE_BG: Record<string, string> = { "SERENA AIR": "#0E7C86", ATLÂNTICA: "#1D3F8C", "ROTA SUL": "#C8352B", VOAMAR: "#5B2C83" };

/** Atlas das placas do saguão: uma faixa de 64 px por texto. */
function signAtlas(scene: Scene, texts: readonly { text: string; bg: string; fg: string; aspect: number }[]): Texture {
  const W = 1024;
  const { tex, ctx } = canvasTexture(scene, "terminal-placas", W, SIGN_ROW * SIGN_ROWS);
  tex.wrapU = Texture.CLAMP_ADDRESSMODE;
  tex.wrapV = Texture.CLAMP_ADDRESSMODE;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  texts.forEach((t, i) => {
    const y = i * SIGN_ROW;
    ctx.fillStyle = t.bg;
    ctx.fillRect(0, y, W, SIGN_ROW);
    ctx.fillStyle = t.fg;
    let fs = 46;
    ctx.font = `800 ${fs}px Arial, sans-serif`;
    // a placa mostra um trecho centrado em u = 0,25 da largura da proporção dela
    const room = Math.min(W / 2, t.aspect * SIGN_ROW) * 0.86;
    while (ctx.measureText(t.text).width > room && fs > 14) ctx.font = `800 ${(fs -= 2)}px Arial, sans-serif`;
    ctx.fillText(t.text, W / 4, y + SIGN_ROW / 2 + 2);
  });
  tex.update(false);
  return tex;
}

/** Painéis de voos: partidas em cima, chegadas embaixo. */
function flightBoards(scene: Scene): Texture {
  const W = 1024;
  const { tex, ctx } = canvasTexture(scene, "terminal-paineis", W, W);
  tex.wrapU = Texture.CLAMP_ADDRESSMODE;
  tex.wrapV = Texture.CLAMP_ADDRESSMODE;
  const board = (y0: number, title: string, rows: ReadonlyArray<readonly string[]>, place: string) => {
    ctx.fillStyle = "#0B1220";
    ctx.fillRect(0, y0, W, 512);
    ctx.fillStyle = "#16324F";
    ctx.fillRect(0, y0, W, 70);
    ctx.fillStyle = "#FFFFFF";
    ctx.font = "800 44px Arial, sans-serif";
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    ctx.fillText(title, 28, y0 + 36);
    ctx.font = "700 22px Arial, sans-serif";
    ctx.fillStyle = "#9FB3C8";
    const cols = [28, 140, 290, 690, 790];
    ["HORA", "VOO", place, "PORTÃO", "SITUAÇÃO"].forEach((h, i) => ctx.fillText(h, cols[i]!, y0 + 92));
    rows.forEach((r, k) => {
      const y = y0 + 132 + k * 47;
      if (k % 2 === 0) {
        ctx.fillStyle = "#101A2C";
        ctx.fillRect(0, y - 22, W, 46);
      }
      ctx.font = "700 30px Arial, sans-serif";
      r.forEach((c, i) => {
        const status = i === 4;
        ctx.fillStyle = status ? (c.startsWith("ATRAS") ? "#FF5A4E" : c === "EMBARQUE" || c === "ATERRISSOU" ? "#4ADE80" : "#F2B705") : "#F2F4F7";
        ctx.fillText(c, cols[i]!, y);
      });
    });
  };
  board(0, "PARTIDAS", FLIGHTS.partidas, "DESTINO");
  board(512, "CHEGADAS", FLIGHTS.chegadas, "ORIGEM");
  tex.update(false);
  return tex;
}

function nameSign(scene: Scene, text: string): Texture {
  const { tex, ctx } = canvasTexture(scene, "terminal-nome", 2048, 128);
  tex.wrapU = Texture.CLAMP_ADDRESSMODE;
  tex.wrapV = Texture.CLAMP_ADDRESSMODE;
  ctx.fillStyle = "#F4F5F6";
  ctx.fillRect(0, 0, 2048, 128);
  ctx.fillStyle = "#0F3B66";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "800 92px Arial, sans-serif";
  ctx.fillText(text, 1024, 68);
  tex.update(false);
  return tex;
}

export function buildTerminal(ctx: OesteCtx): { solids: number; lights: number; triangles: number } {
  const { kit, region, G, mats } = ctx;
  const { scene, collision, textures } = kit;
  const d = "aeroporto";
  const T = AEROPORTO.terminal;
  const F = TERMINAL_FLOOR;
  const RF = TERMINAL_ROOF;
  const L = TERMINAL_LAYOUT;
  const ground = AEROPORTO.area.y - 0.35;

  // ------------------------------------------------------------ materiais de fora (luz de verdade)
  const fach = kit.pbr("terminal-fachada", Color3.White(), 0.55);
  fach.metallic = 0.15;
  const vidro = new PBRMaterial("terminal-vidro", scene);
  vidro.albedoColor = new Color3(0.42, 0.55, 0.6);
  vidro.alpha = 0.24;
  vidro.metallic = 0;
  vidro.roughness = 0.05;
  vidro.environmentIntensity = 1.1;
  vidro.backFaceCulling = false;
  vidro.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHABLEND;
  const calc = textures.surface("calcada", { tile: 2, env: 0.35, tint: new Color3(0.98, 0.97, 0.95), bump: 0.4 });
  calc.name = "terminal-calcada";
  addWet(calc, { puddles: 0.4, darken: 0.6 });
  addGrime(calc, "piso", { amount: 0.5 });
  const nome = nameSign(scene, AEROPORTO.name.toUpperCase());
  const matNome = kit.pbr("terminal-nome", Color3.White(), 0.4, nome);
  matNome.emissiveTexture = nome;
  matNome.emissiveColor = Color3.White();
  matNome.emissiveIntensity = 0;
  kit.lightingHooks.push((day) => {
    matNome.emissiveIntensity = Math.max(0, 1 - day * 1.6) * 1.3;
  });

  // ------------------------------------------------------------ materiais de dentro (luz assada)
  const unlit = (name: string, tex: BaseTexture | null, tile = 1): StandardMaterial => {
    const m = new StandardMaterial(name, scene);
    m.disableLighting = true;
    m.emissiveColor = Color3.White();
    m.specularColor = Color3.Black();
    if (tex) {
      m.diffuseTexture = tex;
      const t = tex as unknown as { uScale: number; vScale: number };
      t.uScale = 1 / tile;
      t.vScale = 1 / tile;
    }
    return m;
  };
  const matPiso = unlit("terminal-piso", floorTexture(scene, "porcelanato", kit.high ? 512 : 256), 1.2);
  const matDentro = unlit("terminal-interior", null);
  const texts: Array<{ text: string; bg: string; fg: string; aspect: number }> = [];
  const signs = terminalSigns();
  const rowOf = new Map<string, number>();
  for (const s of signs) {
    const key = `${s.style}|${s.text}`;
    if (rowOf.has(key)) continue;
    rowOf.set(key, texts.length);
    texts.push({ aspect: s.w / s.h, text: s.text, bg: s.style === "cia" ? (AIRLINE_BG[s.text] ?? SIGN_STYLE.cia.bg) : s.style === "loja" && s.text === L.banca.name ? "#F2F2F2" : SIGN_STYLE[s.style].bg, fg: s.style === "loja" && s.text === L.banca.name ? "#C8352B" : SIGN_STYLE[s.style].fg });
  }
  const matPlacas = unlit("terminal-placas", signAtlas(scene, texts.slice(0, SIGN_ROWS)));
  const matPaineis = unlit("terminal-paineis", flightBoards(scene));

  // ------------------------------------------------------------ casca de fora
  const ext = G(d, fach, true, true);
  const glass = G(d, vidro, false, false);
  const met = G(d, mats.metal, true, true);
  const white: RGBA = [0.93, 0.93, 0.92, 1];
  const grey: RGBA = [0.62, 0.64, 0.66, 1];
  const dark: RGBA = [0.28, 0.3, 0.33, 1];
  const yRoof0 = F + RF.y0;
  const yRoof1 = F + RF.y1;
  const yCeil = F + TERMINAL_CEILING;

  // laje do piso (a borda aparece no pátio e nas laterais)
  for (const [x0, x1, z0, z1] of [
    [T.x0, T.x1, T.z0 - 0.3, T.z0],
    [T.x0 - 0.3, T.x0, T.z0, T.z1],
    [T.x1, T.x1 + 0.3, T.z0, T.z1],
  ] as const) {
    ext.box((x0 + x1) / 2, ground - 0.3, (z0 + z1) / 2, x1 - x0, F - ground + 0.3, z1 - z0, 0, grey);
  }
  collision.addBox(new Vector3((T.x0 + T.x1) / 2, F - 0.5, (T.z0 + T.z1) / 2), new Vector3(T.x1 - T.x0, 1, T.z1 - T.z0));

  // fachadas de vidro: lado terra (com as entradas) e lado ar
  const glassWall = (z: number, openings: ReadonlyArray<{ x: number; w: number }>, outward: 1 | -1) => {
    const n: V3 = [0, 0, outward];
    // vãos das entradas: 4 m de altura; o vidro continua por cima
    const doorH = 4;
    const cuts = [...openings].sort((a, b) => a.x - b.x);
    let x: number = T.x0;
    const pane = (xa: number, xb: number, y0: number, y1: number) =>
      glass.quad([xa, y0, z], [xb, y0, z], [xb, y1, z], [xa, y1, z], n, [xa, y0, xb, y0, xb, y1, xa, y1]);
    for (const c of cuts) {
      const a = c.x - c.w / 2;
      const b = c.x + c.w / 2;
      pane(x, a, F, yCeil);
      pane(a, b, F + doorH, yCeil);
      // batente da entrada e a porta de correr aberta (folhas encostadas dos lados)
      met.box(c.x, F + doorH, z, c.w + 0.4, 0.35, 0.4, 0, grey);
      for (const s of [-1, 1]) {
        met.box(c.x + (s * c.w) / 2, F, z, 0.25, doorH, 0.4, 0, grey);
        glass.quad([c.x + s * (c.w / 2 - 0.1), F + 0.05, z - outward * 0.35], [c.x + s * (c.w / 2 + 1.7), F + 0.05, z - outward * 0.35], [c.x + s * (c.w / 2 + 1.7), F + doorH - 0.1, z - outward * 0.35], [c.x + s * (c.w / 2 - 0.1), F + doorH - 0.1, z - outward * 0.35], n, [0, 0, 1, 0, 1, 1, 0, 1]);
      }
      // tapete na soleira
      ext.box(c.x, F, z - outward * 1.6, c.w, 0.015, 3, 0, dark);
      x = b;
    }
    pane(x, T.x1, F, yCeil);
    // faixa opaca entre o forro e a cobertura
    ext.quad([T.x0, yCeil, z], [T.x1, yCeil, z], [T.x1, yRoof0, z], [T.x0, yRoof0, z], n, [T.x0, yCeil, T.x1, yCeil, T.x1, yRoof0, T.x0, yRoof0], [0.36, 0.44, 0.5, 1]);
    // montantes a cada 4 m e travessas a cada 4 m de altura
    for (let mx = T.x0; mx <= T.x1 + 1e-6; mx += 4) {
      if (cuts.some((c) => Math.abs(mx - c.x) < c.w / 2 + 0.2)) {
        met.box(mx, F + doorH, z, 0.16, yCeil - F - doorH, 0.3, 0, grey);
        continue;
      }
      met.box(mx, F, z, 0.16, yCeil - F, 0.3, 0, grey);
    }
    for (const hy of [doorH, 8]) {
      let x0 = T.x0;
      for (const c of hy === doorH ? cuts : []) {
        met.box((x0 + c.x - c.w / 2) / 2, F + hy, z, c.x - c.w / 2 - x0, 0.14, 0.26, 0, grey);
        x0 = c.x + c.w / 2;
      }
      met.box((x0 + T.x1) / 2, F + hy, z, T.x1 - x0, 0.14, 0.26, 0, grey);
    }
    // colisão: parede fina com os vãos das entradas
    x = T.x0;
    for (const c of cuts) {
      const a = c.x - c.w / 2;
      collision.addBox(new Vector3((x + a) / 2, F + 7.8, z), new Vector3(a - x, 15.6, 0.3));
      collision.addBox(new Vector3(c.x, F + doorH + (15.6 - doorH) / 2, z), new Vector3(c.w, 15.6 - doorH, 0.3));
      x = c.x + c.w / 2;
    }
    collision.addBox(new Vector3((x + T.x1) / 2, F + 7.8, z), new Vector3(T.x1 - x, 15.6, 0.3));
  };
  glassWall(T.z1, L.entrances, 1);
  glassWall(T.z0, [], -1);
  // empenas (laterais cegas)
  for (const [x, s] of [
    [T.x0, -1],
    [T.x1, 1],
  ] as const) {
    ext.quad([x, F, T.z0], [x, F, T.z1], [x, yRoof0, T.z1], [x, yRoof0, T.z0], [s, 0, 0], [T.z0, F, T.z1, F, T.z1, yRoof0, T.z0, yRoof0], white);
    for (let k = 1; k < 4; k++) ext.box(x + s * 0.06, F + k * 3.9, (T.z0 + T.z1) / 2, 0.12, 0.08, T.z1 - T.z0, 0, grey);
    collision.addBox(new Vector3(x, F + 7.8, (T.z0 + T.z1) / 2), new Vector3(0.4, 15.6, T.z1 - T.z0));
  }

  // cobertura: avança 24 m sobre o meio-fio, 6 m sobre o pátio e 5 m nas laterais
  const rx0 = T.x0 - RF.side;
  const rx1 = T.x1 + RF.side;
  const rz0 = T.z0 - RF.air;
  const rz1 = T.z1 + RF.land;
  const roofTop: RGBA = [0.78, 0.79, 0.8, 1];
  ext.quad([rx0, yRoof1, rz0], [rx1, yRoof1, rz0], [rx1, yRoof1, rz1], [rx0, yRoof1, rz1], UP, [rx0, rz0, rx1, rz0, rx1, rz1, rx0, rz1], roofTop);
  // forro da marquise: só recebe a luz que volta do chão (sem isto ficava
  // marrom-escuro); um pouco de emissão faz o papel da luz rebatida de dia e
  // das luminárias embutidas à noite
  const forro = kit.pbr("terminal-forro", Color3.White(), 0.85);
  forro.emissiveColor = new Color3(0.34, 0.34, 0.33);
  G(d, forro, false, false).quad([rx0, yRoof0, rz0], [rx1, yRoof0, rz0], [rx1, yRoof0, rz1], [rx0, yRoof0, rz1], [0, -1, 0], [rx0, rz0, rx1, rz0, rx1, rz1, rx0, rz1]);
  // bordas (testeira de alumínio)
  ext.quad([rx0, yRoof0, rz1], [rx1, yRoof0, rz1], [rx1, yRoof1, rz1], [rx0, yRoof1, rz1], [0, 0, 1], [0, 0, 1, 0, 1, 1, 0, 1], white);
  ext.quad([rx0, yRoof0, rz0], [rx1, yRoof0, rz0], [rx1, yRoof1, rz0], [rx0, yRoof1, rz0], [0, 0, -1], [0, 0, 1, 0, 1, 1, 0, 1], white);
  for (const [x, s] of [
    [rx0, -1],
    [rx1, 1],
  ] as const)
    ext.quad([x, yRoof0, rz0], [x, yRoof0, rz1], [x, yRoof1, rz1], [x, yRoof1, rz0], [s, 0, 0], [0, 0, 1, 0, 1, 1, 0, 1], white);
  collision.addBox(new Vector3((rx0 + rx1) / 2, (yRoof0 + yRoof1) / 2, (rz0 + rz1) / 2), new Vector3(rx1 - rx0, RF.y1 - RF.y0, rz1 - rz0));
  // nome do aeroporto na testeira do lado terra (acende de noite)
  const nomeG = G(d, matNome, false, false);
  const nw = 74;
  const cx = (T.x0 + T.x1) / 2;
  nomeG.quad([cx + nw / 2, yRoof0 + 0.15, rz1 + 0.03], [cx - nw / 2, yRoof0 + 0.15, rz1 + 0.03], [cx - nw / 2, yRoof1 - 0.15, rz1 + 0.03], [cx + nw / 2, yRoof1 - 0.15, rz1 + 0.03], [0, 0, 1], [0, 1, 1, 1, 1, 0, 0, 0]);
  // casas de máquinas no telhado
  for (const x of [-2560, -2470, -2330, -2240]) ext.box(x, yRoof1, 430, 14, 2.4, 9, 0, [0.7, 0.71, 0.72, 1]);
  // colunas da marquise (fora das entradas)
  for (const x of [-2590, -2515, -2440, -2400, -2300, -2215]) {
    met.prism(x, F, rz1 - 2, 0.45, RF.y0, 12, white, false);
    collision.addCylinder(new Vector3(x, F, rz1 - 2), RF.y0, 0.45);
  }

  // meio-fio: piso de pedra clara do terminal até a calçada da avenida
  const curb = G(d, calc, true, false);
  const fx0 = AEROPORTO.forecourt.x0;
  const fx1 = AEROPORTO.forecourt.x1;
  curb.quad([fx0, F, T.z1], [fx1, F, T.z1], [fx1, F, CURB_Z], [fx0, F, CURB_Z], UP, [fx0, T.z1, fx1, T.z1, fx1, CURB_Z, fx0, CURB_Z]);
  for (const [x, s] of [
    [fx0, -1],
    [fx1, 1],
  ] as const) {
    const lo = Math.min(region.height(x, (T.z1 + CURB_Z) / 2), ground) - 0.3;
    curb.quad([x, lo, T.z1], [x, lo, CURB_Z], [x, F, CURB_Z], [x, F, T.z1], [s, 0, 0], [T.z1, lo, CURB_Z, lo, CURB_Z, F, T.z1, F], [0.8, 0.8, 0.8, 1]);
  }
  collision.addBox(new Vector3((fx0 + fx1) / 2, F - 0.5, (T.z1 + CURB_Z) / 2), new Vector3(fx1 - fx0, 1, CURB_Z - T.z1));
  // frades (balizadores) na beira do meio-fio, menos na frente das entradas
  for (let x = fx0 + 3; x < fx1 - 2; x += 3) {
    if (L.entrances.some((e) => Math.abs(x - e.x) < e.w / 2 + 1.5)) continue;
    met.prism(x, F, CURB_Z - 0.6, 0.12, 0.9, 8, [0.3, 0.32, 0.34, 1]);
    collision.addCylinder(new Vector3(x, F, CURB_Z - 0.6), 0.9, 0.14);
  }

  // ------------------------------------------------------------ saguão por dentro (luz assada)
  const gi = new Geo();
  const floor = new Geo();
  const solids = terminalSolids();
  // caixa só com as faces que aparecem (sem a de baixo quando encosta no piso)
  const ibox = (x0: number, x1: number, z0: number, z1: number, h0: number, h1: number, c: RGBA) => {
    const y0 = F + h0;
    const y1 = F + h1;
    gi.quad([x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1], UP, [x0, z0, x1, z0, x1, z1, x0, z1], c);
    if (h0 > 0.02) gi.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], [x0, z0, x1, z0, x1, z1, x0, z1], c);
    gi.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], [x0, y0, x1, y0, x1, y1, x0, y1], c);
    gi.quad([x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [0, 0, -1], [x0, y0, x1, y0, x1, y1, x0, y1], c);
    gi.quad([x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0], [1, 0, 0], [z0, y0, z1, y0, z1, y1, z0, y1], c);
    gi.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], [z0, y0, z1, y0, z1, y1, z0, y1], c);
  };
  const steel: RGBA = [0.74, 0.76, 0.78, 1];
  const stone: RGBA = [0.86, 0.84, 0.8, 1];
  const belt: RGBA = [0.16, 0.17, 0.18, 1];
  const wood: RGBA = [0.52, 0.36, 0.24, 1];
  const frosted: RGBA = [0.82, 0.88, 0.9, 1];
  const seatBlue: RGBA = [0.15, 0.32, 0.52, 1];
  for (const b of solids) {
    switch (b.kind) {
      case "balcao-checkin":
        ibox(b.x0, b.x1, b.z0, b.z1, 0, b.h1 - 0.05, [0.9, 0.9, 0.9, 1]);
        ibox(b.x0 - 0.04, b.x1 + 0.04, b.z0, b.z1, b.h1 - 0.05, b.h1, stone);
        break;
      case "esteira-checkin":
        ibox(b.x0, b.x1, b.z0, b.z1, 0, b.h1 - 0.04, steel);
        ibox(b.x0 + 0.08, b.x1 - 0.08, b.z0, b.z1, b.h1 - 0.04, b.h1, belt);
        break;
      case "divisoria":
        ibox(b.x0, b.x1, b.z0, b.z1, 0, 0.12, [0.5, 0.52, 0.54, 1]);
        ibox(b.x0, b.x1, b.z0 + 0.03, b.z1 - 0.03, 0.12, b.h1, frosted);
        ibox(b.x0, b.x1, b.z0 - 0.02, b.z1 + 0.02, b.h1, b.h1 + 0.06, steel);
        break;
      case "raiox":
        ibox(b.x0, b.x1, b.z0 + 2.2, b.z1 - 2.2, 0, b.h1 + 0.5, [0.62, 0.66, 0.7, 1]);
        ibox(b.x0, b.x1, b.z0, b.z0 + 2.2, 0, 0.85, steel);
        ibox(b.x0, b.x1, b.z1 - 2.2, b.z1, 0, 0.85, steel);
        ibox(b.x0 + 0.1, b.x1 - 0.1, b.z0, b.z1, 0.85, 0.9, belt);
        break;
      case "portico":
        ibox(b.x0, b.x1, b.z0, b.z1, 0, b.h1, [0.85, 0.86, 0.88, 1]);
        break;
      case "esteira":
        ibox(b.x0, b.x1, b.z0, b.z1, 0, 0.45, steel);
        ibox(b.x0 + 0.15, b.x1 - 0.15, b.z0 + 0.15, b.z1 - 0.15, 0.45, 0.75, [0.3, 0.31, 0.33, 1]);
        // tampas do meio (a mala desce pela rampa)
        ibox(b.x0 + 1.4, b.x1 - 1.4, b.z0 + 1.4, b.z1 - 1.4, 0.75, 1.05, steel);
        break;
      case "coluna":
        gi.prism((b.x0 + b.x1) / 2, F, (b.z0 + b.z1) / 2, L.columns.r, TERMINAL_CEILING, 16, [0.95, 0.95, 0.94, 1], false);
        break;
      case "balcao-portao":
        ibox(b.x0, b.x1, b.z0, b.z1, 0, b.h1 - 0.05, [0.24, 0.26, 0.3, 1]);
        ibox(b.x0 - 0.05, b.x1 + 0.05, b.z0 - 0.05, b.z1 + 0.05, b.h1 - 0.05, b.h1, stone);
        break;
      case "cadeiras": {
        // estrutura de alumínio e assentos azuis com encosto do lado norte (olham para o pátio)
        const zc = (b.z0 + b.z1) / 2;
        ibox(b.x0, b.x1, zc - 0.05, zc + 0.05, 0.3, 0.36, steel);
        for (const x of [b.x0 + 0.3, b.x1 - 0.3]) ibox(x - 0.04, x + 0.04, zc - 0.25, zc + 0.25, 0, 0.36, steel);
        for (let k = 0; k < 10; k++) {
          const x = b.x0 + 0.3 + k * 0.6;
          ibox(x - 0.25, x + 0.25, zc - 0.28, zc + 0.2, 0.38, 0.45, seatBlue);
          ibox(x - 0.25, x + 0.25, zc + 0.2, zc + 0.27, 0.45, 0.85, seatBlue);
        }
        break;
      }
      case "cafe-balcao":
        ibox(b.x0, b.x1, b.z0, b.z1, 0, b.h1 - 0.05, wood);
        ibox(b.x0 - 0.05, b.x1 + 0.05, b.z0 - 0.08, b.z1, b.h1 - 0.05, b.h1, stone);
        // vitrine de doces e a máquina de café
        ibox(b.x0 + 3, b.x0 + 6, b.z0 + 0.1, b.z1 - 0.1, b.h1, b.h1 + 0.4, [0.8, 0.86, 0.88, 1]);
        ibox(b.x1 - 4, b.x1 - 2.6, b.z0 + 0.3, b.z1 - 0.1, b.h1, b.h1 + 0.5, [0.2, 0.2, 0.22, 1]);
        break;
      case "cafe-fundo":
        ibox(b.x0, b.x1, b.z0, b.z1, 0, b.h1, [0.36, 0.25, 0.17, 1]);
        for (const h of [1.4, 1.9]) ibox(b.x0 + 1, b.x1 - 1, b.z0 - 0.3, b.z0, h, h + 0.04, wood);
        break;
      case "banca": {
        ibox(b.x0, b.x1, b.z0, b.z1, 0, b.h1, [0.92, 0.92, 0.9, 1]);
        // revistas na frente (faixas coloridas)
        const cols: RGBA[] = [
          [0.86, 0.2, 0.2, 1],
          [0.2, 0.46, 0.8, 1],
          [0.95, 0.75, 0.15, 1],
          [0.25, 0.65, 0.35, 1],
          [0.75, 0.3, 0.7, 1],
        ];
        for (let k = 0; k < 16; k++) for (let r = 0; r < 3; r++) ibox(b.x0 + 0.4 + k * 0.7, b.x0 + 0.95 + k * 0.7, b.z0 - 0.06, b.z0, 0.5 + r * 0.45, 0.85 + r * 0.45, cols[(k * 3 + r) % cols.length]!);
        break;
      }
      default:
        ibox(b.x0, b.x1, b.z0, b.z1, b.h0, b.h1, [0.8, 0.8, 0.8, 1]);
    }
  }
  // empenas por dentro, forro e as luminárias
  for (const [x, s] of [
    [T.x0 + 0.21, 1],
    [T.x1 - 0.21, -1],
  ] as const)
    gi.quad([x, F, T.z0], [x, F, T.z1], [x, yCeil, T.z1], [x, yCeil, T.z0], [s, 0, 0], [T.z0, F, T.z1, F, T.z1, yCeil, T.z0, yCeil], [0.9, 0.9, 0.88, 1]);
  gi.quad([T.x0, yCeil, T.z0], [T.x1, yCeil, T.z0], [T.x1, yCeil, T.z1], [T.x0, yCeil, T.z1], [0, -1, 0], [T.x0, T.z0, T.x1, T.z0, T.x1, T.z1, T.x0, T.z1], [0.88, 0.88, 0.87, 1]);
  for (let z = T.z0 + 5; z < T.z1 - 2; z += 6) gi.quad([T.x0 + 3, yCeil - 0.03, z - 0.3], [T.x1 - 3, yCeil - 0.03, z - 0.3], [T.x1 - 3, yCeil - 0.03, z + 0.3], [T.x0 + 3, yCeil - 0.03, z + 0.3], [0, -1, 0], [0, 0, 1, 0, 1, 1, 0, 1], [1.4, 1.38, 1.3, 1]);
  // painéis de voos pendurados sobre a divisória (partidas sobre os raios-x, chegadas sobre as esteiras)
  const boards = new Geo();
  // (v de baixo e de cima no atlas: partidas na metade de cima da imagem, que sobe sem inverter)
  for (const [bx, vb, vt] of [
    [-2424, 0.5, 0],
    [-2300, 1, 0.5],
  ] as const) {
    const w = 9;
    const z = SECURITY_Z + 0.4;
    const y0 = F + 5.2;
    const y1 = y0 + w / 2;
    ibox(bx - w / 2 - 0.15, bx + w / 2 + 0.15, z - 0.3, z, 5.05, 5.2 + w / 2 + 0.15, [0.12, 0.12, 0.14, 1]);
    boards.quad([bx + w / 2, y0, z + 0.01], [bx - w / 2, y0, z + 0.01], [bx - w / 2, y1, z + 0.01], [bx + w / 2, y1, z + 0.01], [0, 0, 1], [0, vb, 1, vb, 1, vt, 0, vt]);
    for (const s of [-1, 1]) ibox(bx + s * (w / 2 - 0.5) - 0.03, bx + s * (w / 2 - 0.5) + 0.03, z - 0.18, z - 0.12, 5.2 + w / 2 + 0.15, TERMINAL_CEILING, steel);
  }
  // placas (atlas): quad virado para `facing`, com a faixa do texto
  const sg = new Geo();
  for (const s of signs) {
    const row = rowOf.get(`${s.style}|${s.text}`) ?? 0;
    // a imagem sobe sem inverter (update(false)): v cresce para baixo no canvas
    const v0 = (row + 1) / SIGN_ROWS;
    const v1 = row / SIGN_ROWS;
    const y0 = F + s.y - s.h / 2;
    const y1 = F + s.y + s.h / 2;
    const hw = s.w / 2;
    const zf = s.z + s.facing * 0.03;
    // metade esquerda do atlas para placas até 6:1; a direita é igual (só para não esticar)
    const u1 = Math.min(0.5, (s.w / s.h) * (SIGN_ROW / 1024));
    const u0 = 0.25 - u1 / 2;
    const u2 = 0.25 + u1 / 2;
    // u = 0 fica à esquerda de quem olha a placa de frente
    const a: V3 = [s.x + s.facing * hw, y0, zf];
    const b: V3 = [s.x - s.facing * hw, y0, zf];
    sg.quad(a, b, [b[0], y1, zf], [a[0], y1, zf], [0, 0, s.facing], [u0, v0, u2, v0, u2, v1, u0, v1]);
    // caixa da placa (fora as das entradas, que ficam na fachada)
    if (s.style !== "embarque" && s.style !== "desembarque") ibox(s.x - hw - 0.05, s.x + hw + 0.05, Math.min(s.z, s.z - s.facing * 0.2), Math.max(s.z, s.z - s.facing * 0.2), s.y - s.h / 2 - 0.05, s.y + s.h / 2 + 0.05, [0.15, 0.16, 0.18, 1]);
    if (s.style === "cia" || s.style === "portao") for (const k of [-1, 1]) ibox(s.x + k * (hw - 0.3) - 0.02, s.x + k * (hw - 0.3) + 0.02, s.z - s.facing * 0.12 - 0.02, s.z - s.facing * 0.12 + 0.02, s.y + s.h / 2, TERMINAL_CEILING, steel);
  }

  // piso: grade de 1 m (para a sombra de contato), UV em metros
  const cell = 1;
  const nx = Math.round((T.x1 - T.x0) / cell);
  const nz = Math.round((T.z1 - T.z0) / cell);
  for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) floor.vertex([T.x0 + i * cell, F, T.z0 + j * cell], UP, T.x0 + i * cell, T.z0 + j * cell, [1, 1, 1, 1]);
  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < nz; j++) {
      const a = i * (nz + 1) + j;
      const b = (i + 1) * (nz + 1) + j;
      floor.indices.push(a, b + 1, a + 1, a, b, b + 1);
    }
  }

  // luz assada: luminárias do forro (uniforme), claridade das fachadas, sombra de contato
  const near = (dist: number, k: number, fall: number) => 1 - k * Math.exp(-dist / fall);
  // móveis por quadra de 8 m (com 2 m de folga), para a sombra de contato do piso
  const BUCKET = 8;
  const buckets = new Map<number, typeof solids>();
  const bkey = (i: number, j: number) => i * 1000 + j;
  for (const b of solids) {
    if (b.h1 < 0.3) continue;
    for (let i = Math.floor((b.x0 - 2 - T.x0) / BUCKET); i <= Math.floor((b.x1 + 2 - T.x0) / BUCKET); i++) {
      for (let j = Math.floor((b.z0 - 2 - T.z0) / BUCKET); j <= Math.floor((b.z1 + 2 - T.z0) / BUCKET); j++) {
        const k = bkey(i, j);
        const list = buckets.get(k);
        if (list) list.push(b);
        else buckets.set(k, [b]);
      }
    }
  }
  const bake = (g: Geo) => {
    const p = g.positions;
    const n = g.normals;
    const c = g.colors;
    for (let v = 0; v < p.length / 3; v++) {
      const x = p[v * 3]!;
      const h = p[v * 3 + 1]! - F;
      const z = p[v * 3 + 2]!;
      const ny = n[v * 3 + 1]!;
      const glassLight = 0.16 * Math.exp(-Math.min(T.z1 - z, z - T.z0) / 9);
      let k = 0.86 + glassLight;
      if (ny > 0.7) {
        if (h < 0.05) {
          // piso: escurece no pé de balcões, colunas e paredes
          let ao = near(Math.min(x - T.x0, T.x1 - x, z - T.z0, T.z1 - z), 0.28, 0.5);
          for (const b of buckets.get(bkey(Math.floor((x - T.x0) / BUCKET), Math.floor((z - T.z0) / BUCKET))) ?? []) {
            const ex = Math.max(b.x0 - x, 0, x - b.x1);
            const ez = Math.max(b.z0 - z, 0, z - b.z1);
            if (ex > 2 || ez > 2) continue;
            ao *= near(Math.hypot(ex, ez), b.kind === "cadeiras" ? 0.3 : 0.45, 0.35);
          }
          k *= ao;
        } else k *= 1.06;
      } else if (ny < -0.7) {
        k = h > TERMINAL_CEILING - 0.2 ? 0.92 : 0.55;
      } else {
        // paredes e laterais dos móveis: mais escuras embaixo, perto do piso
        k *= near(h, 0.3, 0.4) * (0.9 + 0.1 * Math.min(1, h / 4));
      }
      c[v * 4] = c[v * 4]! * k;
      c[v * 4 + 1] = c[v * 4 + 1]! * k;
      c[v * 4 + 2] = c[v * 4 + 2]! * k;
    }
  };
  bake(gi);
  bake(floor);

  let triangles = 0;
  const far = Math.min(kit.ranges.fogCut, 420);
  for (const [g, name, mat, colors] of [
    [floor, "terminal-piso", matPiso, true],
    [gi, "terminal-interior", matDentro, true],
    [sg, "terminal-placas", matPlacas, false],
    [boards, "terminal-paineis", matPaineis, false],
  ] as const) {
    const m = g.toMesh(name, scene, colors);
    if (!m) continue;
    m.material = mat;
    m.isPickable = false;
    triangles += g.indices.length / 3;
    kit.register(m, { receive: false, far });
  }
  for (const b of solids) collision.addBox(new Vector3((b.x0 + b.x1) / 2, F + (b.h0 + b.h1) / 2, (b.z0 + b.z1) / 2), new Vector3(b.x1 - b.x0, b.h1 - b.h0, b.z1 - b.z0));

  // luzes de verdade: iluminam quem anda lá dentro (de dia e de noite)
  let lights = 0;
  for (const x of [-2560, -2470, -2380, -2290]) {
    for (const z of [446, 413]) {
      kit.cityLights.add({ position: new Vector3(x, yCeil - 0.3, z), direction: new Vector3(0, -1, 0), color: new Color3(1, 0.96, 0.9), intensity: 900, range: 26, angle: 2.4, inner: 1.6, always: true });
      lights++;
    }
  }
  return { solids: solids.length, lights, triangles };
}
