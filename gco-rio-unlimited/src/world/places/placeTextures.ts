import type { DynamicTexture } from "@babylonjs/core/Materials/Textures/dynamicTexture";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import type { Scene } from "@babylonjs/core/scene";
import { createRng } from "../../core/math";
import { canvasTexture } from "../orla/textures";
import { type FloorKind, KINDS, type PlaceSpec, type RGB } from "./places";

/**
 * Texturas dos interiores, todas geradas por código (nada a baixar):
 * pisos, pintura, madeira, o atlas de produtos/painéis e os letreiros com o
 * nome de cada estabelecimento.
 */

type Ctx = CanvasRenderingContext2D;

/** Metros cobertos por uma repetição de cada piso. */
export const FLOOR_TILE: Readonly<Record<FloorKind, number>> = {
  ladrilho: 0.8,
  ceramica: 1.2,
  porcelanato: 1.2,
  madeira: 1.2,
  cimento: 3,
};

const hex = (c: RGB, k = 1) => `rgb(${Math.round(Math.min(1, c[0] * k) * 255)},${Math.round(Math.min(1, c[1] * k) * 255)},${Math.round(Math.min(1, c[2] * k) * 255)})`;

/** Salpica variação de tom (deixa a cor menos "chapada"). */
function speckle(ctx: Ctx, w: number, h: number, seed: number, amount: number, size = 1): void {
  const rng = createRng(seed);
  const n = Math.round((w * h) / (size * size * 6));
  for (let i = 0; i < n; i++) {
    const a = rng.range(0, amount);
    ctx.fillStyle = rng.chance(0.5) ? `rgba(255,255,255,${a})` : `rgba(0,0,0,${a})`;
    ctx.fillRect(rng.range(0, w), rng.range(0, h), size, size);
  }
}

export function floorTexture(scene: Scene, kind: FloorKind, size: number): DynamicTexture {
  const { tex, ctx } = canvasTexture(scene, `piso-${kind}`, size, size);
  const S = size;
  const rng = createRng(kind.length * 17 + 3);
  switch (kind) {
    case "ladrilho": {
      // ladrilho hidráulico 20 cm: flor de quatro pétalas que se completa entre as peças
      const n = 4;
      const t = S / n;
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < n; j++) {
          const x = i * t;
          const y = j * t;
          ctx.fillStyle = "#e7dcc4";
          ctx.fillRect(x, y, t, t);
          ctx.fillStyle = "#a9472f";
          for (const [cx, cy] of [[x, y], [x + t, y], [x, y + t], [x + t, y + t]] as const) {
            ctx.beginPath();
            ctx.arc(cx, cy, t * 0.3, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.fillStyle = "#e7dcc4";
          for (const [cx, cy] of [[x, y], [x + t, y], [x, y + t], [x + t, y + t]] as const) {
            ctx.beginPath();
            ctx.arc(cx, cy, t * 0.17, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.fillStyle = "#2e6466";
          ctx.beginPath();
          ctx.moveTo(x + t / 2, y + t * 0.24);
          ctx.lineTo(x + t * 0.76, y + t / 2);
          ctx.lineTo(x + t / 2, y + t * 0.76);
          ctx.lineTo(x + t * 0.24, y + t / 2);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = "#e7dcc4";
          ctx.beginPath();
          ctx.arc(x + t / 2, y + t / 2, t * 0.08, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.strokeStyle = "rgba(90,80,70,0.55)";
      ctx.lineWidth = Math.max(1, S / 256);
      for (let i = 0; i <= n; i++) {
        ctx.beginPath();
        ctx.moveTo(i * t, 0);
        ctx.lineTo(i * t, S);
        ctx.moveTo(0, i * t);
        ctx.lineTo(S, i * t);
        ctx.stroke();
      }
      speckle(ctx, S, S, 11, 0.06, Math.max(1, S / 256));
      break;
    }
    case "ceramica":
    case "porcelanato": {
      const n = kind === "ceramica" ? 3 : 2;
      const t = S / n;
      const base = kind === "ceramica" ? [216, 200, 176] : [214, 214, 210];
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < n; j++) {
          const k = rng.range(-8, 8);
          ctx.fillStyle = `rgb(${base[0]! + k},${base[1]! + k},${base[2]! + k})`;
          ctx.fillRect(i * t, j * t, t, t);
          // manchas suaves (veios do porcelanato / esmalte da cerâmica)
          for (let s = 0; s < 14; s++) {
            const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
            const a = rng.range(0.02, 0.06);
            g.addColorStop(0, rng.chance(0.5) ? `rgba(255,255,255,${a})` : `rgba(60,55,50,${a})`);
            g.addColorStop(1, "rgba(0,0,0,0)");
            ctx.save();
            ctx.beginPath();
            ctx.rect(i * t, j * t, t, t);
            ctx.clip();
            ctx.translate(i * t + rng.range(0, t), j * t + rng.range(0, t));
            ctx.scale(rng.range(t * 0.15, t * 0.5), rng.range(t * 0.08, t * 0.3));
            ctx.fillStyle = g;
            ctx.fillRect(-1, -1, 2, 2);
            ctx.restore();
          }
        }
      }
      ctx.strokeStyle = kind === "ceramica" ? "rgba(120,110,95,0.9)" : "rgba(150,150,146,0.9)";
      ctx.lineWidth = Math.max(1, S / (kind === "ceramica" ? 170 : 300));
      for (let i = 0; i <= n; i++) {
        ctx.beginPath();
        ctx.moveTo(i * t, 0);
        ctx.lineTo(i * t, S);
        ctx.moveTo(0, i * t);
        ctx.lineTo(S, i * t);
        ctx.stroke();
      }
      speckle(ctx, S, S, 13, 0.04, Math.max(1, S / 256));
      break;
    }
    case "madeira": {
      // tacos/réguas de 12 cm com juntas desencontradas
      const n = 10;
      const t = S / n;
      for (let i = 0; i < n; i++) {
        let y = -rng.range(0, S / 2);
        while (y < S) {
          const len = rng.range(S * 0.35, S * 0.7);
          const k = rng.range(-18, 18);
          ctx.fillStyle = `rgb(${150 + k},${98 + k * 0.7},${58 + k * 0.4})`;
          ctx.fillRect(i * t, y, t, len);
          ctx.strokeStyle = "rgba(60,35,15,0.25)";
          ctx.lineWidth = Math.max(1, S / 512);
          for (let g = 0; g < 5; g++) {
            const gx = i * t + rng.range(2, t - 2);
            ctx.beginPath();
            ctx.moveTo(gx, y);
            ctx.bezierCurveTo(gx + rng.range(-3, 3), y + len / 3, gx + rng.range(-3, 3), y + (2 * len) / 3, gx + rng.range(-2, 2), y + len);
            ctx.stroke();
          }
          ctx.fillStyle = "rgba(40,22,10,0.7)";
          ctx.fillRect(i * t, y, t, Math.max(1, S / 400));
          y += len;
        }
        ctx.fillStyle = "rgba(40,22,10,0.75)";
        ctx.fillRect(i * t, 0, Math.max(1, S / 300), S);
      }
      break;
    }
    case "cimento": {
      ctx.fillStyle = "#a8a69f";
      ctx.fillRect(0, 0, S, S);
      for (let s = 0; s < 60; s++) {
        const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
        const a = rng.range(0.03, 0.09);
        g.addColorStop(0, rng.chance(0.55) ? `rgba(70,68,62,${a})` : `rgba(235,232,225,${a})`);
        g.addColorStop(1, "rgba(0,0,0,0)");
        ctx.save();
        ctx.translate(rng.range(0, S), rng.range(0, S));
        ctx.scale(rng.range(S * 0.05, S * 0.25), rng.range(S * 0.05, S * 0.2));
        ctx.fillStyle = g;
        ctx.fillRect(-1, -1, 2, 2);
        ctx.restore();
      }
      speckle(ctx, S, S, 17, 0.08, Math.max(1, S / 256));
      // junta de dilatação na borda (a cada 3 m)
      ctx.fillStyle = "rgba(55,52,48,0.8)";
      ctx.fillRect(0, 0, S, Math.max(1, S / 256));
      ctx.fillRect(0, 0, Math.max(1, S / 256), S);
      break;
    }
  }
  tex.update(true);
  return tex;
}

/** Pintura lisa com leve textura (a cor vem dos vértices). */
export function paintTexture(scene: Scene, size: number): DynamicTexture {
  const { tex, ctx } = canvasTexture(scene, "interior-pintura", size, size);
  ctx.fillStyle = "#f0f0f0";
  ctx.fillRect(0, 0, size, size);
  speckle(ctx, size, size, 5, 0.05, Math.max(1, size / 128));
  const rng = createRng(6);
  for (let s = 0; s < 30; s++) {
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, `rgba(0,0,0,${rng.range(0.01, 0.035)})`);
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.save();
    ctx.translate(rng.range(0, size), rng.range(0, size));
    ctx.scale(rng.range(size * 0.1, size * 0.3), rng.range(size * 0.1, size * 0.3));
    ctx.fillStyle = g;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  }
  tex.update(true);
  return tex;
}

/** Madeira de móvel: veio ao longo de u (repete a cada metro). */
export function woodTexture(scene: Scene, size: number): DynamicTexture {
  const { tex, ctx } = canvasTexture(scene, "interior-madeira", size, size);
  const rng = createRng(21);
  ctx.fillStyle = "#a87a4c";
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 90; i++) {
    const y = rng.range(0, size);
    const k = rng.range(-1, 1);
    ctx.strokeStyle = k > 0 ? `rgba(70,40,18,${0.1 + k * 0.15})` : `rgba(230,190,140,${0.08 - k * 0.08})`;
    ctx.lineWidth = rng.range(0.5, 2.5) * (size / 256);
    ctx.beginPath();
    ctx.moveTo(0, y);
    for (let x = 0; x <= size; x += size / 8) ctx.lineTo(x, y + Math.sin(x * 0.03 + i) * 2 * (size / 256));
    ctx.stroke();
  }
  tex.update(true);
  return tex;
}

/** Porta de enrolar: frisos horizontais de chapa (cobre 1,6 m). */
export function rollUpTexture(scene: Scene): DynamicTexture {
  const S = 128;
  const { tex, ctx } = canvasTexture(scene, "porta-enrolar", S, S);
  for (let i = 0; i < 16; i++) {
    const y = i * (S / 16);
    const g = ctx.createLinearGradient(0, y, 0, y + S / 16);
    g.addColorStop(0, "#c9ccc9");
    g.addColorStop(0.45, "#9ea29f");
    g.addColorStop(0.55, "#b7bab7");
    g.addColorStop(1, "#7c807d");
    ctx.fillStyle = g;
    ctx.fillRect(0, y, S, S / 16);
  }
  speckle(ctx, S, S, 33, 0.08, 1);
  tex.update(true);
  return tex;
}

// ---------------------------------------------------------------------------
// Atlas de produtos e painéis (8 × 4 células)

export const ATLAS_COLS = 8;
export const ATLAS_ROWS = 4;

export const CELL = {
  latas: 0,
  garrafas: 1,
  salgadinhos: 2,
  remedios: 3,
  frascos: 4,
  paes: 5,
  refrigerantes: 6,
  cervejas: 7,
  roupaDobrada: 8,
  ferramentas: 9,
  cardapioPadaria: 10,
  cardapioLanche: 11,
  painelBanco: 12,
  regrasTiro: 13,
  quadroBar: 14,
  tabelaOficina: 15,
  tv: 16,
  caixaEletronico: 17,
  alvo: 18,
  municao: 19,
  destilados: 20,
  doces: 21,
  papelao: 22,
  poster: 23,
  cofre: 24,
  logoBanco: 25,
  espelho: 26,
  roupaPendurada: 27,
  telaCaixa: 28,
  vidroGeladeira: 29,
  pecas: 30,
  fotoPraia: 31,
} as const;

/** Retângulo UV de uma célula do atlas (com margem para o mipmap não vazar). */
export function atlasUV(cell: number): { u0: number; u1: number; v0: number; v1: number } {
  const col = cell % ATLAS_COLS;
  const row = Math.floor(cell / ATLAS_COLS);
  const m = 0.004;
  return {
    u0: col / ATLAS_COLS + m / 2,
    u1: (col + 1) / ATLAS_COLS - m / 2,
    v0: 1 - (row + 1) / ATLAS_ROWS + m,
    v1: 1 - row / ATLAS_ROWS - m,
  };
}

export function productAtlas(scene: Scene, cell: number): DynamicTexture {
  const { tex, ctx } = canvasTexture(scene, "interior-produtos", cell * ATLAS_COLS, cell * ATLAS_ROWS);
  tex.wrapU = Texture.CLAMP_ADDRESSMODE;
  tex.wrapV = Texture.CLAMP_ADDRESSMODE;
  const k = cell / 256;
  for (let i = 0; i < ATLAS_COLS * ATLAS_ROWS; i++) {
    ctx.save();
    ctx.translate((i % ATLAS_COLS) * cell, Math.floor(i / ATLAS_COLS) * cell);
    ctx.beginPath();
    ctx.rect(0, 0, cell, cell);
    ctx.clip();
    ctx.scale(k, k);
    drawCell(ctx, i);
    ctx.restore();
  }
  tex.update(true);
  return tex;
}

const PALETTE = ["#d6312b", "#f2b134", "#2f8f4e", "#1f5fa8", "#ef7d22", "#7b3fa0", "#e8e2d0", "#1b1b1b", "#00a3b4", "#c2185b", "#8bc34a", "#ffd54f"];

function shelfRows(ctx: Ctx, rows: number, back: string, lip: string, item: (x: number, y: number, h: number, rng: ReturnType<typeof createRng>) => number, seed: number): void {
  const rng = createRng(seed);
  ctx.fillStyle = back;
  ctx.fillRect(0, 0, 256, 256);
  const rh = 256 / rows;
  for (let r = 0; r < rows; r++) {
    const y0 = r * rh;
    let x = 3;
    while (x < 250) x += item(x, y0 + rh - 10, rh - 16, rng) + 3;
    ctx.fillStyle = lip;
    ctx.fillRect(0, y0 + rh - 10, 256, 10);
    ctx.fillStyle = "rgba(0,0,0,0.35)";
    ctx.fillRect(0, y0 + rh - 1, 256, 1);
    // etiquetas de preço
    ctx.fillStyle = "#fff8c0";
    for (let tx = 12; tx < 250; tx += 52) ctx.fillRect(tx, y0 + rh - 8, 16, 6);
  }
}

function textBoard(ctx: Ctx, bg: string, fg: string, title: string, lines: string[], accent = fg, chalk = false): void {
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = chalk ? "#8a5a2b" : "rgba(255,255,255,0.25)";
  ctx.lineWidth = chalk ? 12 : 4;
  ctx.strokeRect(6, 6, 244, 244);
  ctx.fillStyle = accent;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `900 ${chalk ? 30 : 26}px Arial, sans-serif`;
  ctx.fillText(title, 128, 34);
  ctx.textAlign = "left";
  ctx.fillStyle = fg;
  const fs = lines.length > 5 ? 14 : 16;
  ctx.font = `700 ${fs}px Arial, sans-serif`;
  lines.forEach((l, i) => {
    const [a, b] = l.split("|");
    const y = 74 + i * (fs + 14);
    ctx.textAlign = "left";
    ctx.fillText(a!, 18, y, b ? 170 : 222);
    if (b) {
      ctx.textAlign = "right";
      ctx.fillText(b, 238, y);
    }
  });
}

const price = (n: number) => `${n},00`;

function drawCell(ctx: Ctx, i: number): void {
  const rng = createRng(500 + i);
  switch (i) {
    case CELL.latas:
      shelfRows(ctx, 3, "#2d3134", "#c9cdd0", (x, y, h, r) => {
        const w = r.range(16, 30);
        const hh = r.range(h * 0.5, h * 0.95);
        const c = r.pick(PALETTE);
        ctx.fillStyle = c;
        ctx.fillRect(x, y - hh, w, hh);
        ctx.fillStyle = "rgba(255,255,255,0.85)";
        ctx.fillRect(x + 2, y - hh * 0.62, w - 4, hh * 0.22);
        ctx.fillStyle = "rgba(0,0,0,0.25)";
        ctx.fillRect(x + w - 3, y - hh, 3, hh);
        return w;
      }, 1);
      break;
    case CELL.garrafas:
      shelfRows(ctx, 3, "#30353a", "#c9cdd0", (x, y, h, r) => {
        const w = r.range(12, 18);
        const hh = r.range(h * 0.7, h * 0.98);
        const c = r.pick(["#e8c22a", "#c62828", "#2e7d32", "#5d4037", "#90caf9", "#f57c00"]);
        ctx.fillStyle = c;
        ctx.fillRect(x, y - hh * 0.72, w, hh * 0.72);
        ctx.fillRect(x + w * 0.3, y - hh, w * 0.4, hh * 0.3);
        ctx.fillStyle = "#fafafa";
        ctx.fillRect(x, y - hh * 0.5, w, hh * 0.16);
        ctx.fillStyle = "rgba(255,255,255,0.35)";
        ctx.fillRect(x + 2, y - hh * 0.7, 2, hh * 0.6);
        return w;
      }, 2);
      break;
    case CELL.salgadinhos:
      shelfRows(ctx, 3, "#2a2e31", "#c9cdd0", (x, y, h, r) => {
        const w = r.range(24, 34);
        const hh = r.range(h * 0.65, h * 0.92);
        ctx.fillStyle = r.pick(PALETTE);
        ctx.beginPath();
        ctx.roundRect(x, y - hh, w, hh, 6);
        ctx.fill();
        ctx.fillStyle = r.pick(["#fff", "#ffd54f", "#1b1b1b"]);
        ctx.beginPath();
        ctx.ellipse(x + w / 2, y - hh * 0.55, w * 0.32, hh * 0.18, 0, 0, Math.PI * 2);
        ctx.fill();
        return w;
      }, 3);
      break;
    case CELL.remedios:
      shelfRows(ctx, 4, "#e9eef0", "#ffffff", (x, y, h, r) => {
        const w = r.range(14, 26);
        const hh = r.range(h * 0.45, h * 0.85);
        ctx.fillStyle = "#fbfbfb";
        ctx.fillRect(x, y - hh, w, hh);
        ctx.fillStyle = r.pick(["#1e88e5", "#43a047", "#e53935", "#fb8c00", "#8e24aa", "#00897b"]);
        ctx.fillRect(x, y - hh * 0.75, w, hh * 0.28);
        ctx.strokeStyle = "rgba(0,0,0,0.25)";
        ctx.strokeRect(x + 0.5, y - hh + 0.5, w - 1, hh - 1);
        return w;
      }, 4);
      break;
    case CELL.frascos:
      shelfRows(ctx, 4, "#e6ecee", "#ffffff", (x, y, h, r) => {
        const w = r.range(10, 18);
        const hh = r.range(h * 0.5, h * 0.9);
        ctx.fillStyle = r.pick(["#fafafa", "#ffb74d", "#8d6e63", "#e3f2fd"]);
        ctx.beginPath();
        ctx.roundRect(x, y - hh * 0.8, w, hh * 0.8, 3);
        ctx.fill();
        ctx.fillStyle = r.pick(["#1565c0", "#2e7d32", "#c62828", "#424242"]);
        ctx.fillRect(x + 1, y - hh, w - 2, hh * 0.22);
        ctx.fillStyle = "rgba(0,0,0,0.2)";
        ctx.fillRect(x + 2, y - hh * 0.5, w - 4, hh * 0.18);
        return w;
      }, 5);
      break;
    case CELL.paes:
    case CELL.doces: {
      ctx.fillStyle = i === CELL.paes ? "#7a5130" : "#f3ede4";
      ctx.fillRect(0, 0, 256, 256);
      for (let r = 0; r < 3; r++) {
        const y = 40 + r * 82;
        ctx.fillStyle = i === CELL.paes ? "#c9a06a" : "#d9d4cc";
        ctx.fillRect(0, y + 26, 256, 8);
        for (let x = 10; x < 250; x += rng.range(26, 40)) {
          if (i === CELL.paes) {
            const w = rng.range(20, 34);
            const g = ctx.createRadialGradient(x + w / 2, y + 8, 2, x + w / 2, y + 14, w * 0.7);
            g.addColorStop(0, "#f0c27a");
            g.addColorStop(1, "#a8652a");
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.ellipse(x + w / 2, y + 16, w / 2, 11, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = "rgba(255,235,190,0.6)";
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(x + w * 0.3, y + 10);
            ctx.lineTo(x + w * 0.45, y + 20);
            ctx.moveTo(x + w * 0.55, y + 10);
            ctx.lineTo(x + w * 0.7, y + 20);
            ctx.stroke();
          } else {
            const w = rng.range(24, 32);
            ctx.fillStyle = rng.pick(["#6d3b1f", "#f8bbd0", "#fff3c4", "#f2b134", "#ffffff"]);
            ctx.beginPath();
            ctx.roundRect(x, y, w, 24, 4);
            ctx.fill();
            ctx.fillStyle = rng.pick(["#c2185b", "#ffffff", "#5d4037", "#e53935"]);
            ctx.fillRect(x, y, w, 5);
          }
        }
      }
      break;
    }
    case CELL.refrigerantes:
    case CELL.cervejas:
      shelfRows(ctx, 5, i === CELL.refrigerantes ? "#dfe9ee" : "#d9e4e8", "#f4f7f8", (x, y, h, r) => {
        const can = r.chance(0.5);
        const w = can ? 12 : 13;
        const hh = can ? h * 0.62 : h * 0.95;
        const cols = i === CELL.refrigerantes ? ["#d32f2f", "#ef6c00", "#2e7d32", "#6a1b9a", "#1565c0", "#fbc02d"] : ["#3e2723", "#1b5e20", "#c49a2c", "#fbc02d", "#b71c1c"];
        ctx.fillStyle = r.pick(cols);
        if (can) ctx.fillRect(x, y - hh, w, hh);
        else {
          ctx.fillRect(x, y - hh * 0.7, w, hh * 0.7);
          ctx.fillRect(x + 4, y - hh, w - 8, hh * 0.32);
        }
        ctx.fillStyle = "rgba(255,255,255,0.45)";
        ctx.fillRect(x + 2, y - hh * 0.65, 2, hh * 0.5);
        return w;
      }, i);
      break;
    case CELL.roupaDobrada:
      shelfRows(ctx, 3, "#efe9e1", "#cdbba2", (x, y, _h, r) => {
        const w = r.range(34, 44);
        const n = r.int(3, 6);
        const c = r.pick(PALETTE);
        for (let k = 0; k < n; k++) {
          ctx.fillStyle = c;
          ctx.fillRect(x, y - (k + 1) * 9, w, 8);
          ctx.fillStyle = "rgba(0,0,0,0.18)";
          ctx.fillRect(x, y - (k + 1) * 9 + 6, w, 2);
        }
        return w + 4;
      }, 8);
      break;
    case CELL.ferramentas: {
      ctx.fillStyle = "#c8a878";
      ctx.fillRect(0, 0, 256, 256);
      ctx.fillStyle = "rgba(70,50,30,0.55)";
      for (let x = 8; x < 256; x += 16) for (let y = 8; y < 256; y += 16) ctx.fillRect(x, y, 3, 3);
      const tool = (x: number, y: number, len: number, handle: string) => {
        ctx.fillStyle = "#5f6368";
        ctx.fillRect(x - 3, y, 6, len * 0.6);
        ctx.fillStyle = handle;
        ctx.fillRect(x - 5, y + len * 0.6, 10, len * 0.4);
      };
      for (let k = 0; k < 7; k++) tool(24 + k * 32, 30, rng.range(70, 110), rng.pick(["#c62828", "#f9a825", "#1565c0", "#212121"]));
      for (let k = 0; k < 5; k++) {
        ctx.strokeStyle = "#5f6368";
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.arc(30 + k * 46, 190, 14, 0, Math.PI * 1.6);
        ctx.stroke();
      }
      break;
    }
    case CELL.cardapioPadaria:
      textBoard(ctx, "#2b1d14", "#f5e6c8", "CARDÁPIO", KINDS.padaria.items.map((it) => `${it.name}|${price(it.price)}`), "#f2b134");
      break;
    case CELL.cardapioLanche:
      textBoard(ctx, "#b71c1c", "#ffffff", "LANCHES", KINDS.lanchonete.items.map((it) => `${it.name}|${price(it.price)}`), "#ffd54f");
      break;
    case CELL.painelBanco: {
      ctx.fillStyle = "#0d1b3a";
      ctx.fillRect(0, 0, 256, 256);
      ctx.fillStyle = "#ff5252";
      ctx.font = "900 26px Arial, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("SENHA", 128, 60);
      ctx.font = "900 72px Arial, sans-serif";
      ctx.fillText("042", 128, 140);
      ctx.fillStyle = "#90caf9";
      ctx.font = "700 24px Arial, sans-serif";
      ctx.fillText("GUICHÊ 2", 128, 200);
      break;
    }
    case CELL.regrasTiro:
      textBoard(ctx, "#f2efe6", "#222", "REGRAS DO ESTANDE", ["1. Arma sempre para o alvo", "2. Use protetor auricular", "3. Dedo fora do gatilho", "4. Obedeça o instrutor", "5. Menores só com responsável"], "#c62828");
      break;
    case CELL.quadroBar:
      textBoard(ctx, "#1f2a22", "#f1f1e8", "HOJE TEM", KINDS.bar.items.map((it) => `${it.name}|${price(it.price)}`), "#ffe082", true);
      break;
    case CELL.tabelaOficina:
      textBoard(ctx, "#fafafa", "#212121", "SERVIÇOS", ["Pintura completa|120,00", "Troca de óleo|90,00", "Alinhamento|60,00", "Balanceamento|50,00", "Revisão geral|consulte"], "#e65100");
      break;
    case CELL.tv: {
      ctx.fillStyle = "#2e7d32";
      ctx.fillRect(0, 0, 256, 256);
      for (let s = 0; s < 8; s++) {
        ctx.fillStyle = s % 2 ? "#388e3c" : "#2e7d32";
        ctx.fillRect(s * 32, 0, 32, 256);
      }
      ctx.strokeStyle = "rgba(255,255,255,0.85)";
      ctx.lineWidth = 3;
      ctx.strokeRect(12, 40, 232, 200);
      ctx.beginPath();
      ctx.moveTo(128, 40);
      ctx.lineTo(128, 240);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(128, 140, 30, 0, Math.PI * 2);
      ctx.stroke();
      for (let k = 0; k < 14; k++) {
        ctx.fillStyle = k < 7 ? "#fdd835" : "#e53935";
        ctx.fillRect(rng.range(20, 236), rng.range(50, 230), 5, 9);
      }
      ctx.fillStyle = "rgba(0,0,0,0.7)";
      ctx.fillRect(10, 8, 120, 24);
      ctx.fillStyle = "#fff";
      ctx.font = "700 16px Arial, sans-serif";
      ctx.textAlign = "left";
      ctx.fillText("MAR 1 x 0 SOL", 16, 25);
      break;
    }
    case CELL.caixaEletronico:
    case CELL.telaCaixa: {
      const g = ctx.createLinearGradient(0, 0, 0, 256);
      g.addColorStop(0, i === CELL.caixaEletronico ? "#1565c0" : "#00695c");
      g.addColorStop(1, i === CELL.caixaEletronico ? "#0d47a1" : "#004d40");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 256, 256);
      ctx.fillStyle = "#ffffff";
      ctx.textAlign = "center";
      ctx.font = "900 26px Arial, sans-serif";
      ctx.fillText(i === CELL.caixaEletronico ? "CAIXA 24h" : "R$ 0,00", 128, 90);
      ctx.font = "700 18px Arial, sans-serif";
      ctx.fillText(i === CELL.caixaEletronico ? "Insira o cartão" : "obrigado!", 128, 150);
      break;
    }
    case CELL.alvo: {
      ctx.fillStyle = "#f4efe2";
      ctx.fillRect(0, 0, 256, 256);
      for (let r = 6; r >= 1; r--) {
        ctx.fillStyle = r % 2 ? "#1b1b1b" : "#f4efe2";
        ctx.beginPath();
        ctx.arc(128, 128, r * 19, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = "#e53935";
      ctx.beginPath();
      ctx.arc(128, 128, 12, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case CELL.municao:
      shelfRows(ctx, 4, "#3b3f3a", "#8d8f86", (x, y, h, r) => {
        const w = r.range(22, 30);
        const hh = r.range(h * 0.4, h * 0.6);
        ctx.fillStyle = r.pick(["#33691e", "#bf360c", "#f9a825", "#37474f"]);
        ctx.fillRect(x, y - hh, w, hh);
        ctx.fillStyle = "rgba(255,255,255,0.7)";
        ctx.fillRect(x + 3, y - hh * 0.6, w - 6, 4);
        return w;
      }, 19);
      break;
    case CELL.destilados:
      shelfRows(ctx, 3, "#5a4636", "#3d2b1f", (x, y, h, r) => {
        const w = r.range(12, 17);
        const hh = r.range(h * 0.75, h * 0.98);
        ctx.fillStyle = r.pick(["#c77d2a", "#e0e0e0", "#2e7d32", "#8d2a1d", "#f1c40f", "#7b4a24"]);
        ctx.globalAlpha = 0.95;
        ctx.fillRect(x, y - hh * 0.68, w, hh * 0.68);
        ctx.fillRect(x + w * 0.32, y - hh, w * 0.36, hh * 0.34);
        ctx.globalAlpha = 1;
        ctx.fillStyle = "#f5f0e0";
        ctx.fillRect(x + 1, y - hh * 0.45, w - 2, hh * 0.18);
        ctx.fillStyle = "rgba(255,255,255,0.4)";
        ctx.fillRect(x + 2, y - hh * 0.62, 2, hh * 0.5);
        return w;
      }, 20);
      break;
    case CELL.papelao: {
      ctx.fillStyle = "#4a4e52";
      ctx.fillRect(0, 0, 256, 256);
      for (let r = 0; r < 3; r++) {
        let x = 4;
        while (x < 250) {
          const w = rng.range(40, 70);
          const h = rng.range(40, 76);
          const y = (r + 1) * 85 - 6;
          ctx.fillStyle = `rgb(${170 + rng.range(-20, 20)},${128 + rng.range(-15, 15)},${80})`;
          ctx.fillRect(x, y - h, w, h);
          ctx.fillStyle = "rgba(220,200,150,0.7)";
          ctx.fillRect(x + w / 2 - 4, y - h, 8, h);
          x += w + 4;
        }
        ctx.fillStyle = "#9aa0a6";
        ctx.fillRect(0, (r + 1) * 85 - 6, 256, 6);
      }
      break;
    }
    case CELL.poster:
    case CELL.fotoPraia: {
      const g = ctx.createLinearGradient(0, 0, 0, 256);
      g.addColorStop(0, i === CELL.poster ? "#ff9e5e" : "#64b5f6");
      g.addColorStop(0.55, i === CELL.poster ? "#ffd59e" : "#bbdefb");
      g.addColorStop(0.56, "#0277bd");
      g.addColorStop(0.75, "#4fc3f7");
      g.addColorStop(0.76, "#f0d9a6");
      g.addColorStop(1, "#e2c38a");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 256, 256);
      ctx.fillStyle = i === CELL.poster ? "#ffe082" : "#fffde7";
      ctx.beginPath();
      ctx.arc(190, 80, 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(40,60,50,0.85)";
      ctx.beginPath();
      ctx.moveTo(0, 142);
      ctx.quadraticCurveTo(40, 60, 80, 100);
      ctx.quadraticCurveTo(110, 40, 150, 142);
      ctx.fill();
      ctx.strokeStyle = "#f5f5f5";
      ctx.lineWidth = 10;
      ctx.strokeRect(0, 0, 256, 256);
      break;
    }
    case CELL.cofre: {
      ctx.fillStyle = "#8e9497";
      ctx.fillRect(0, 0, 256, 256);
      const g = ctx.createRadialGradient(110, 110, 10, 128, 128, 120);
      g.addColorStop(0, "#d5d9dc");
      g.addColorStop(1, "#6d7376");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(128, 128, 116, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#4a4f52";
      ctx.lineWidth = 6;
      ctx.stroke();
      for (let k = 0; k < 16; k++) {
        const a = (k / 16) * Math.PI * 2;
        ctx.fillStyle = "#575d60";
        ctx.beginPath();
        ctx.arc(128 + Math.cos(a) * 100, 128 + Math.sin(a) * 100, 5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = "#2f3335";
      ctx.lineWidth = 9;
      for (let k = 0; k < 3; k++) {
        const a = (k / 3) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(128, 128);
        ctx.lineTo(128 + Math.cos(a) * 50, 128 + Math.sin(a) * 50);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(128, 128, 50, 0, Math.PI * 2);
      ctx.stroke();
      break;
    }
    case CELL.logoBanco: {
      ctx.fillStyle = "#0f2a5c";
      ctx.fillRect(0, 0, 256, 256);
      ctx.strokeStyle = "#4fc3f7";
      ctx.lineWidth = 14;
      for (let k = 0; k < 3; k++) {
        ctx.beginPath();
        ctx.moveTo(40, 150 - k * 30);
        ctx.bezierCurveTo(90, 110 - k * 30, 130, 190 - k * 30, 216, 130 - k * 30);
        ctx.stroke();
      }
      break;
    }
    case CELL.espelho: {
      const g = ctx.createLinearGradient(0, 0, 256, 256);
      g.addColorStop(0, "#c9d6dc");
      g.addColorStop(0.45, "#eef4f6");
      g.addColorStop(0.5, "#b0bec5");
      g.addColorStop(1, "#dfe8ec");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 256, 256);
      break;
    }
    case CELL.roupaPendurada: {
      ctx.fillStyle = "#00000000";
      ctx.clearRect(0, 0, 256, 256);
      ctx.fillStyle = "#efe9e1";
      ctx.fillRect(0, 0, 256, 256);
      let x = 4;
      while (x < 250) {
        const w = rng.range(26, 38);
        const c = rng.pick(PALETTE);
        ctx.fillStyle = "#555";
        ctx.fillRect(x + w / 2 - 1, 0, 2, 14);
        ctx.fillStyle = c;
        ctx.beginPath();
        ctx.moveTo(x, 22);
        ctx.lineTo(x + w * 0.3, 14);
        ctx.lineTo(x + w * 0.7, 14);
        ctx.lineTo(x + w, 22);
        ctx.lineTo(x + w * 0.92, rng.range(150, 240));
        ctx.lineTo(x + w * 0.08, rng.range(150, 240));
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = "rgba(0,0,0,0.18)";
        ctx.fillRect(x + w - 4, 20, 3, 140);
        x += w - 6;
      }
      break;
    }
    case CELL.vidroGeladeira: {
      ctx.fillStyle = "#cfe8f2";
      ctx.fillRect(0, 0, 256, 256);
      break;
    }
    case CELL.pecas:
      shelfRows(ctx, 3, "#3d4246", "#f9a825", (x, y, h, r) => {
        const w = r.range(20, 40);
        const hh = r.range(h * 0.3, h * 0.7);
        ctx.fillStyle = r.pick(["#1565c0", "#c62828", "#424242", "#f9a825", "#e0e0e0"]);
        ctx.fillRect(x, y - hh, w, hh);
        return w;
      }, 30);
      break;
  }
}

// ---------------------------------------------------------------------------
// Letreiros com o nome de cada estabelecimento (acendem à noite)

export const SIGN_COLS = 2;

export function signAtlas(scene: Scene, places: readonly PlaceSpec[], high: boolean): { tex: DynamicTexture; rows: number } {
  const cw = high ? 512 : 256;
  const ch = cw / 4;
  const rows = Math.max(1, Math.ceil(places.length / SIGN_COLS));
  const H = 2 ** Math.ceil(Math.log2(rows * ch));
  const { tex, ctx } = canvasTexture(scene, "letreiros-lojas", cw * SIGN_COLS, H);
  tex.wrapU = Texture.CLAMP_ADDRESSMODE;
  tex.wrapV = Texture.CLAMP_ADDRESSMODE;
  places.forEach((p, i) => {
    ctx.save();
    ctx.translate((i % SIGN_COLS) * cw, Math.floor(i / SIGN_COLS) * ch);
    ctx.scale(cw / 512, cw / 512);
    drawSign(ctx, p);
    ctx.restore();
  });
  tex.update(true);
  return { tex, rows: H / ch };
}

export function signUV(index: number, rows: number): { u0: number; u1: number; v0: number; v1: number } {
  const col = index % SIGN_COLS;
  const row = Math.floor(index / SIGN_COLS);
  return { u0: col / SIGN_COLS + 0.002, u1: (col + 1) / SIGN_COLS - 0.002, v0: 1 - (row + 1) / rows + 0.002, v1: 1 - row / rows - 0.002 };
}

function drawSign(ctx: Ctx, p: PlaceSpec): void {
  const W = 512;
  const H = 128;
  const a = p.accent;
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, hex(a, 1.18));
  g.addColorStop(1, hex(a, 0.82));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = "rgba(255,255,255,0.35)";
  ctx.lineWidth = 4;
  ctx.strokeRect(5, 5, W - 10, H - 10);
  const lum = a[0] * 0.3 + a[1] * 0.59 + a[2] * 0.11;
  const fg = lum > 0.62 ? "#15181a" : "#ffffff";
  let x0 = 22;
  // ícone do tipo
  const icon = (fn: () => void) => {
    ctx.save();
    ctx.translate(64, H / 2);
    fn();
    ctx.restore();
    x0 = 118;
  };
  if (p.kind === "farmacia") {
    icon(() => {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(-40, -40, 80, 80);
      ctx.fillStyle = "#00a651";
      ctx.fillRect(-11, -32, 22, 64);
      ctx.fillRect(-32, -11, 64, 22);
    });
  } else if (p.kind === "banco") {
    icon(() => {
      ctx.strokeStyle = "#4fc3f7";
      ctx.lineWidth = 9;
      for (let k = 0; k < 3; k++) {
        ctx.beginPath();
        ctx.moveTo(-38, 18 - k * 16);
        ctx.bezierCurveTo(-12, -4 - k * 16, 8, 36 - k * 16, 38, 8 - k * 16);
        ctx.stroke();
      }
    });
  } else if (p.kind === "tiro") {
    icon(() => {
      for (let r = 4; r >= 1; r--) {
        ctx.fillStyle = r % 2 ? "#ffffff" : "#c62828";
        ctx.beginPath();
        ctx.arc(0, 0, r * 10, 0, Math.PI * 2);
        ctx.fill();
      }
    });
  } else if (p.kind === "oficina" || p.kind === "garagem") {
    icon(() => {
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.roundRect(-40, -8, 80, 22, 6);
      ctx.fill();
      ctx.beginPath();
      ctx.roundRect(-24, -26, 46, 22, 8);
      ctx.fill();
      ctx.fillStyle = hex(a, 0.6);
      for (const wx of [-22, 22]) {
        ctx.beginPath();
        ctx.arc(wx, 16, 10, 0, Math.PI * 2);
        ctx.fill();
      }
    });
  }
  ctx.fillStyle = fg;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const avail = W - x0 - 22;
  let fs = 64;
  ctx.font = `900 ${fs}px Arial, sans-serif`;
  while (ctx.measureText(p.name).width > avail && fs > 26) {
    fs -= 2;
    ctx.font = `900 ${fs}px Arial, sans-serif`;
  }
  ctx.fillText(p.name, x0 + avail / 2, H / 2 + 2);
}
