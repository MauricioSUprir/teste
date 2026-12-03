import type { DynamicTexture } from "@babylonjs/core/Materials/Textures/dynamicTexture";
import type { Scene } from "@babylonjs/core/scene";
import { createRng } from "../../core/math";
import { canvasTexture, hash2, normalFromHeight } from "../orla/textures";

/**
 * Fachadas das casas da comunidade, geradas por código: reboco pintado (a cor
 * vem da malha) ou tijolo baiano aparente com pilares e vigas de concreto.
 *
 * A imagem tem 6 colunas (vãos de 2,5 m) × 2 andares de 2,8 m (15 m × 5,6 m).
 * As colunas 0 a 3 têm janelas variadas nos dois andares; a 4 é a da porta
 * (térreo sem janela, janela em cima); a 5 é parede cega (lateral colada no
 * vizinho, empena). Cada vão de parede escolhe a coluna: a fachada não se
 * repete. A linha de cima da imagem é o andar de cima; v = 0 é o piso do térreo.
 */
export const HOUSE_MODULE = { width: 15, height: 5.6, bays: 6, bay: 2.5, floor: 2.8 } as const;
/** Coluna da porta (térreo sem janela) e coluna de parede cega. */
export const DOOR_COLUMN = 4;
export const BLANK_COLUMN = 5;
/** Colunas com janela nos dois andares. */
export const WINDOW_COLUMNS = 4;
/** UV de um pedaço liso de parede (faces sem desenho: topo das casas distantes). */
export const PLAIN_UV: readonly [number, number] = [(BLANK_COLUMN + 0.5) / HOUSE_MODULE.bays, 0.3];

export type HouseFinish = "reboco" | "tijolo";

export interface HouseTextures {
  albedo: DynamicTexture;
  metalRough: DynamicTexture;
  normal: DynamicTexture;
  emissive: DynamicTexture;
}

type WindowKind = "aluminio" | "grade" | "basculante" | "veneziana" | "buraco" | "nenhuma";

// regiões de cada pixel
const WALL = 0;
const BRICK = 1;
const MORTAR = 2;
const CONCRETE = 3;
const GLASS = 4;
const FRAME = 5;
const BAR = 6;
const SHUTTER = 7;
const HOLE = 8;
const SILL = 9;
const EMBOCO = 10;

interface Win {
  kind: WindowKind;
  lit: boolean;
  warm: boolean;
  glow: number;
  curtain: number;
  shutter: [number, number, number];
}

/** Retângulo da janela no vão (u: 0..1 na largura; h: 0..1 na altura do andar, 0 = piso). */
function windowRect(kind: WindowKind): [number, number, number, number] {
  switch (kind) {
    case "basculante":
      return [0.38, 0.62, 0.62, 0.82];
    case "buraco":
      return [0.28, 0.72, 0.36, 0.78];
    default:
      return [0.24, 0.76, 0.36, 0.8];
  }
}

export function houseTextures(scene: Scene, finish: HouseFinish, size: number, seed: number): HouseTextures {
  const COLS = HOUSE_MODULE.bays;
  const W = Math.round(size * 1.5);
  const H = size / 2;
  const bayPx = W / COLS;
  const floorPx = H / 2;
  const pxPerM = W / HOUSE_MODULE.width;
  const rng = createRng(seed);
  const brick = finish === "tijolo";

  // sorteio das janelas: [andar][coluna]; andar 0 = térreo
  const kinds: WindowKind[] = brick ? ["aluminio", "aluminio", "buraco", "grade", "grade", "basculante"] : ["aluminio", "aluminio", "grade", "grade", "basculante", "veneziana"];
  const shutterColors: Array<[number, number, number]> = [[236, 234, 226], [120, 78, 50], [52, 104, 82], [60, 92, 140], [196, 66, 52]];
  const curtainColors: Array<[number, number, number]> = [[226, 214, 190], [240, 236, 228], [190, 150, 110], [170, 196, 205], [200, 120, 130]];
  const wins: Win[][] = [0, 1].map((floor) =>
    Array.from({ length: COLS }, (_, col): Win => ({
      kind: col === BLANK_COLUMN || (floor === 0 && col === DOOR_COLUMN) ? "nenhuma" : rng.pick(kinds),
      lit: rng.chance(0.38),
      warm: rng.chance(0.78),
      glow: rng.range(0.45, 1),
      curtain: rng.chance(0.5) ? rng.int(0, curtainColors.length - 1) : -1,
      shutter: rng.pick(shutterColors),
    })),
  );

  // campos de ruído calculados uma vez (sem função por pixel nos laços)
  const mottle = noiseField(seed + 1, 10, 6, W, H);
  const fine = noiseField(seed + 2, 64, 32, W, H);
  const streak = noiseField(seed + 3, 160, 4, W, H);
  // reboco caído (tijolo aparecendo): poucas manchas pequenas, mais perto do
  // chão (umidade), com a massa cinza do emboço em volta
  const flake = noiseField(seed + 4, 36, 12, W, H);
  // as falhas se juntam em poucas áreas da parede (não bolinhas espalhadas)
  const blotch = noiseField(seed + 5, 8, 3, W, H);

  const region = new Uint8Array(W * H);
  const height = new Float32Array(W * H);
  const winIndex = new Int8Array(W * H).fill(-1);
  const brickId = new Int32Array(W * H);
  // tijolo: 29 × 19 cm, junta de 1,2 cm, fiadas desencontradas
  const bw = 0.29 * pxPerM;
  const bh = 0.19 * pxPerM;
  const joint = Math.max(1, 0.012 * pxPerM);
  // resultado do último brickAt (sem criar objeto por pixel)
  let bMortar = false;
  let bEdge = 0;
  const brickAt = (x: number, y: number): number => {
    const row = Math.floor(y / bh);
    const off = row & 1 ? bw / 2 : 0;
    const col = Math.floor((x + off) / bw);
    const lx = x + off - col * bw;
    const ly = y - row * bh;
    const e = Math.min(lx, bw - lx, ly, bh - ly);
    // junta irregular (massa escorrida)
    const j = joint * (0.8 + 0.9 * hash2(col * 7 + Math.floor(ly), row * 3 + Math.floor(lx / 3)));
    bMortar = e < j;
    bEdge = e - j;
    return col * 131 + row * 71;
  };
  // janelas em arrays numéricos (índice = andar × colunas + coluna): o laço roda meio milhão de vezes
  const KIND: Record<WindowKind, number> = { nenhuma: 0, aluminio: 1, grade: 2, basculante: 3, veneziana: 4, buraco: 5 };
  const kc = new Uint8Array(2 * COLS);
  const R0 = new Float32Array(2 * COLS);
  const R1 = new Float32Array(2 * COLS);
  const H0 = new Float32Array(2 * COLS);
  const H1 = new Float32Array(2 * COLS);
  for (let f = 0; f < 2; f++) {
    for (let b = 0; b < COLS; b++) {
      const k = f * COLS + b;
      const w = wins[f]![b]!;
      kc[k] = KIND[w.kind];
      [R0[k], R1[k], H0[k], H1[k]] = windowRect(w.kind);
    }
  }

  for (let y = 0; y < H; y++) {
    const floor = y < floorPx ? 1 : 0; // linha de cima = andar de cima
    const h = 1 - (y % floorPx) / floorPx; // 0 = piso, 1 = teto
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const bay = (x / bayPx) | 0;
      const u = (x % bayPx) / bayPx;
      const wk = floor * COLS + bay;
      const kind = kc[wk]!;
      let r = WALL;
      let ht = 0.5;
      // pano de fundo: reboco ou tijolo com pilares e vigas
      if (brick) {
        if (u < 0.04 || u > 0.96 || h < 0.07) {
          r = CONCRETE;
          ht = 0.62;
        } else {
          brickId[i] = brickAt(x, y);
          if (bMortar) {
            r = MORTAR;
            ht = 0.4;
          } else {
            r = BRICK;
            ht = 0.5 + Math.min(0.05, bEdge * 0.02);
          }
        }
      } else {
        const f = fine[i]!;
        ht = 0.5 + (f - 0.5) * 0.05;
        if (h < 0.07) ht = 0.56; // borda da laje
        const peel = flake[i]! * 0.5 + blotch[i]! * 0.5 + (f - 0.5) * 0.12 + (0.3 - Math.min(0.3, h)) * 0.4;
        if (peel > 0.86) {
          brickId[i] = brickAt(x, y);
          r = bMortar ? MORTAR : BRICK;
          ht = bMortar ? 0.4 : 0.45;
        } else if (peel > 0.79) {
          r = EMBOCO;
          ht = 0.47;
        }
      }
      // janela
      if (kind !== 0) {
        const u0 = R0[wk]!;
        const u1 = R1[wk]!;
        const h0 = H0[wk]!;
        const h1 = H1[wk]!;
        const fw = 0.022;
        if (u > u0 && u < u1 && h > h0 && h < h1) {
          winIndex[i] = wk;
          const edge = Math.min(u - u0, u1 - u, (h - h0) * 1.12, (h1 - h) * 1.12);
          switch (kind) {
            case 5:
              r = HOLE;
              ht = 0.12;
              break;
            case 4:
              r = edge < fw ? FRAME : SHUTTER;
              ht = edge < fw ? 0.6 : 0.42 + ((h * 40) % 1) * 0.12;
              break;
            case 3:
              r = edge < fw || ((h - h0) * 50) % 1 < 0.22 ? FRAME : GLASS;
              ht = r === FRAME ? 0.55 : 0.3;
              break;
            default: {
              const mid = Math.abs(u - (u0 + u1) / 2) < 0.008;
              r = edge < fw || mid ? FRAME : GLASS;
              ht = r === FRAME ? 0.56 : 0.28;
              if (kind === 2) {
                // grade de ferro por fora: barras verticais a cada 12 cm e duas travessas
                const bu = ((u - u0) * HOUSE_MODULE.bay) / 0.12;
                const hv = (h - h0) / (h1 - h0);
                if (Math.abs(bu - Math.round(bu)) < 0.12 || Math.abs(hv - 0.33) < 0.012 || Math.abs(hv - 0.66) < 0.012) {
                  r = BAR;
                  ht = 0.72;
                }
              }
            }
          }
        } else if (kind !== 5 && u > u0 - 0.03 && u < u1 + 0.03 && h > h0 - 0.03 && h <= h0) {
          r = SILL; // peitoril saliente
          ht = 0.72;
        } else if (brick && u > u0 - 0.04 && u < u1 + 0.04 && h >= h1 && h < h1 + 0.045) {
          r = CONCRETE; // verga de concreto
          ht = 0.6;
        }
      }
      region[i] = r;
      height[i] = ht;
    }
  }

  const albedoT = canvasTexture(scene, `casa-${finish}`, W, H);
  const mrT = canvasTexture(scene, `casa-mr-${finish}`, W, H, true);
  const emT = canvasTexture(scene, `casa-luz-${finish}`, W, H);
  const albedo = albedoT.ctx.createImageData(W, H);
  const mr = mrT.ctx.createImageData(W, H);
  const em = emT.ctx.createImageData(W, H);
  const A = albedo.data;
  const M = mr.data;
  const E = em.data;
  for (let y = 0; y < H; y++) {
    const floor = y < floorPx ? 1 : 0;
    const h = 1 - (y % floorPx) / floorPx;
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const o = i * 4;
      const n = (hash2(x, y) - 0.5) * 10;
      const r = region[i]!;
      let c0 = 0;
      let c1 = 0;
      let c2 = 0;
      let rough = 225;
      let metal = 0;
      switch (r) {
        case WALL: {
          // reboco: manchas largas, grão fino e escorridos abaixo das janelas
          const m = (mottle[i]! - 0.5) * 22 + (fine[i]! - 0.5) * 10;
          let dirt = 0;
          const bay = (x / bayPx) | 0;
          const u = (x % bayPx) / bayPx;
          const wk = floor * COLS + bay;
          if (kc[wk] !== 0) {
            const u0 = R0[wk]!;
            const h0 = H0[wk]!;
            if (u > u0 - 0.02 && u < R1[wk]! + 0.02 && h < h0) dirt = Math.max(0, streak[i]! - 0.35) * 70 * (h / h0);
          }
          if (h < 0.07) dirt += 10; // a laje aparece como uma linha
          dirt += Math.max(0, 0.16 - h) * 60; // respingo junto ao piso
          const v = 238 + m + n * 0.6 - dirt;
          c0 = v;
          c1 = v - 1;
          c2 = v - 4;
          rough = 235;
          break;
        }
        case BRICK: {
          const b = brickId[i]!;
          const k = hash2(b, 17);
          const burnt = hash2(b, 5) < 0.08 ? -40 : 0;
          const tone = (k - 0.5) * 34 + burnt + n;
          c0 = 188 + tone;
          c1 = 104 + tone * 0.7 + (hash2(b, 9) - 0.5) * 14;
          c2 = 62 + tone * 0.5;
          rough = 240;
          break;
        }
        case MORTAR:
          c0 = 150 + n;
          c1 = 143 + n;
          c2 = 132 + n;
          rough = 245;
          break;
        case CONCRETE: {
          // concreto de forma: tábuas horizontais e manchas
          const board = (Math.floor(y / (0.1 * pxPerM)) % 2) * 6;
          const v = 148 + (mottle[(i + (W >> 2)) % (W * H)]! - 0.5) * 26 + board + n;
          c0 = v;
          c1 = v - 2;
          c2 = v - 6;
          rough = 230;
          break;
        }
        case GLASS: {
          const win = wins[floor]![((x / bayPx) | 0)]!;
          const g = h; // reflexo do céu: mais claro em cima
          if (win.curtain >= 0) {
            const cc = curtainColors[win.curtain]!;
            const fold = Math.sin(x * 0.8) * 9;
            c0 = cc[0] * 0.5 + fold;
            c1 = cc[1] * 0.5 + fold;
            c2 = cc[2] * 0.5 + fold;
          } else {
            c0 = 30 + g * 26 + n;
            c1 = 40 + g * 30 + n;
            c2 = 48 + g * 34 + n;
          }
          rough = 18;
          break;
        }
        case FRAME:
          c0 = 196 + n;
          c1 = 198 + n;
          c2 = 200 + n;
          rough = 110;
          metal = 200;
          break;
        case BAR:
          c0 = 38 + n;
          c1 = 38 + n;
          c2 = 40 + n;
          rough = 150;
          metal = 160;
          break;
        case SHUTTER: {
          const win = wins[floor]![((x / bayPx) | 0)]!;
          const slat = (y % Math.max(2, Math.round(0.07 * pxPerM))) < 1 ? -26 : 0;
          c0 = win.shutter[0] + slat + n;
          c1 = win.shutter[1] + slat + n;
          c2 = win.shutter[2] + slat + n;
          rough = 170;
          break;
        }
        case HOLE: {
          const d = 18 + h * 10;
          c0 = d + n * 0.3;
          c1 = d - 2;
          c2 = d - 3;
          rough = 250;
          break;
        }
        case SILL:
          c0 = 214 + n;
          c1 = 212 + n;
          c2 = 206 + n;
          rough = 200;
          break;
        case EMBOCO: {
          // massa grossa cinza por baixo da tinta
          const v = 168 + (fine[i]! - 0.5) * 30 + n;
          c0 = v;
          c1 = v - 2;
          c2 = v - 6;
          rough = 250;
          break;
        }
      }
      A[o] = c0;
      A[o + 1] = c1;
      A[o + 2] = c2;
      A[o + 3] = 255;
      M[o] = 255;
      M[o + 1] = rough;
      M[o + 2] = metal;
      M[o + 3] = 255;
      // luz das janelas à noite
      const wi = winIndex[i]!;
      let e0 = 0;
      let e1 = 0;
      let e2 = 0;
      if (wi >= 0 && (r === GLASS || r === HOLE || r === SHUTTER)) {
        const w = wins[(wi / COLS) | 0]![wi % COLS]!;
        if (w.lit) {
          const g = w.glow * (r === HOLE ? 0.45 : r === SHUTTER ? ((y % 3) === 0 ? 0.5 : 0) : w.curtain >= 0 ? 1 : 0.8);
          e0 = (w.warm ? 255 : 190) * g;
          e1 = (w.warm ? 186 : 214) * g;
          e2 = (w.warm ? 116 : 255) * g;
        }
      }
      E[o] = e0;
      E[o + 1] = e1;
      E[o + 2] = e2;
      E[o + 3] = 255;
    }
  }
  albedoT.ctx.putImageData(albedo, 0, 0);
  albedoT.tex.update(false);
  mrT.ctx.putImageData(mr, 0, 0);
  mrT.tex.update(false);
  emT.ctx.putImageData(em, 0, 0);
  emT.tex.update(false);
  const normal = normalFromHeight(scene, `casa-nor-${finish}`, W, H, height, size / 48);
  return { albedo: albedoT.tex, metalRough: mrT.tex, normal, emissive: emT.tex };
}

/**
 * Ruído de valor repetível (px × py células) já amostrado numa imagem W × H:
 * o mesmo que valueNoise, mas calculado por linhas e colunas de uma vez.
 */
function noiseField(seed: number, px: number, py: number, W: number, H: number): Float32Array {
  const rng = createRng(seed);
  const grid = new Float32Array(px * py);
  for (let i = 0; i < grid.length; i++) grid[i] = rng.next();
  const cx0 = new Int32Array(W);
  const cx1 = new Int32Array(W);
  const sx = new Float32Array(W);
  for (let x = 0; x < W; x++) {
    const f = (x / W) * px;
    const c = Math.floor(f);
    const t = f - c;
    cx0[x] = c % px;
    cx1[x] = (c + 1) % px;
    sx[x] = t * t * (3 - 2 * t);
  }
  const out = new Float32Array(W * H);
  for (let y = 0; y < H; y++) {
    const f = (y / H) * py;
    const c = Math.floor(f);
    const t = f - c;
    const sy = t * t * (3 - 2 * t);
    const r0 = (c % py) * px;
    const r1 = ((c + 1) % py) * px;
    const row = y * W;
    for (let x = 0; x < W; x++) {
      const a0 = grid[r0 + cx0[x]!]!;
      const b0 = grid[r1 + cx0[x]!]!;
      const a = a0 + (grid[r0 + cx1[x]!]! - a0) * sx[x]!;
      const b = b0 + (grid[r1 + cx1[x]!]! - b0) * sx[x]!;
      out[row + x] = a + (b - a) * sy;
    }
  }
  return out;
}

/** Telha ondulada de fibrocimento: a imagem cobre 2,1 m × 2,1 m (12 ondas). */
export const ROOF_TILE_M = 2.124;

/**
 * Telhado de fibrocimento ondulado: ondas de 17,7 cm, emendas das placas,
 * limo e sujeira escorrendo no sentido da caída (eixo v), musgo nas emendas.
 * A cor da placa (nova, velha, pintada) vem da malha.
 */
export function roofTextures(scene: Scene, size: number, seed: number): { albedo: DynamicTexture; normal: DynamicTexture } {
  const S = size;
  const rng = createRng(seed);
  const pxPerM = S / ROOF_TILE_M;
  const waves = 12;
  const mottle = noiseField(seed + 1, 8, 8, S, S);
  const streak = noiseField(seed + 2, 48, 3, S, S);
  const fine = noiseField(seed + 3, 64, 64, S, S);
  // emendas: uma placa tem 1,1 m de comprimento (eixo v)
  const lap = Math.round(1.062 * pxPerM);
  const lapOff = rng.int(0, lap - 1);
  const a = canvasTexture(scene, "telha-fibrocimento", S, S);
  const img = a.ctx.createImageData(S, S);
  const D = img.data;
  const height = new Float32Array(S * S);
  for (let y = 0; y < S; y++) {
    const ly = (y + lapOff) % lap;
    const edge = ly < 3 ? 1 : 0; // sombra da sobreposição das placas
    for (let x = 0; x < S; x++) {
      const i = y * S + x;
      const ph = (x / S) * waves * Math.PI * 2;
      const wave = Math.sin(ph);
      height[i] = 0.5 + wave * 0.42 - edge * 0.25;
      const n = (hash2(x, y) - 0.5) * 8;
      // vales da onda guardam sujeira; escorridos no sentido da caída
      const valley = Math.max(0, -wave) * 14;
      const dirt = Math.max(0, streak[i]! - 0.45) * 90 + (mottle[i]! - 0.5) * 30 + valley + edge * 30;
      const moss = Math.max(0, fine[i]! + mottle[i]! * 0.6 - 1.05) * 140 * (ly < lap * 0.25 ? 1 : 0.3);
      const v = 196 - dirt + n;
      D[i * 4] = v - moss * 0.5;
      D[i * 4 + 1] = v - 2 - moss * 0.15;
      D[i * 4 + 2] = v - 6 - moss * 0.6;
      D[i * 4 + 3] = 255;
    }
  }
  a.ctx.putImageData(img, 0, 0);
  a.tex.update(false);
  const normal = normalFromHeight(scene, "telha-fibrocimento-nor", S, S, height, S / 40);
  return { albedo: a.tex, normal };
}
