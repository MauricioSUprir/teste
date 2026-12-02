import { DynamicTexture } from "@babylonjs/core/Materials/Textures/dynamicTexture";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import type { Scene } from "@babylonjs/core/scene";
import { createRng } from "../../core/math";
import type { BuildingStyle } from "./layout";

/**
 * Texturas geradas por código: calçadão em pedra portuguesa, fachadas (cor,
 * relevo, rugosidade e janelas acesas), letreiros, nuvens, espuma e brilhos.
 * As superfícies naturais usam fotos CC0 (ver TextureLibrary).
 */

type RGBA = [number, number, number, number?];

function canvasTexture(scene: Scene, name: string, w: number, h: number, linear = false, alpha = false): { tex: DynamicTexture; ctx: CanvasRenderingContext2D } {
  const tex = new DynamicTexture(name, { width: w, height: h }, scene, true, Texture.TRILINEAR_SAMPLINGMODE);
  tex.wrapU = Texture.WRAP_ADDRESSMODE;
  tex.wrapV = Texture.WRAP_ADDRESSMODE;
  tex.anisotropicFilteringLevel = 8;
  if (linear) tex.gammaSpace = false;
  tex.hasAlpha = alpha;
  return { tex, ctx: tex.getContext() as CanvasRenderingContext2D };
}

function fill(scene: Scene, name: string, w: number, h: number, fn: (x: number, y: number) => RGBA, linear = false, alpha = false): DynamicTexture {
  const { tex, ctx } = canvasTexture(scene, name, w, h, linear, alpha);
  const img = ctx.createImageData(w, h);
  const data = img.data;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      // acesso por índice (desestruturar o array por iterador é bem mais lento)
      const c = fn(x, y);
      const i = (y * w + x) * 4;
      data[i] = c[0];
      data[i + 1] = c[1];
      data[i + 2] = c[2];
      data[i + 3] = c.length > 3 ? c[3]! : 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  tex.update(false);
  return tex;
}

/** Normal map (espaço tangente) a partir de um mapa de alturas, com bordas repetíveis. */
function normalFromHeight(scene: Scene, name: string, w: number, h: number, height: Float32Array, strength: number): DynamicTexture {
  const at = (x: number, y: number) => height[((y + h) % h) * w + ((x + w) % w)]!;
  return fill(
    scene,
    name,
    w,
    h,
    (x, y) => {
      const dx = (at(x + 1, y) - at(x - 1, y)) * strength;
      const dy = (at(x, y + 1) - at(x, y - 1)) * strength;
      const len = Math.hypot(dx, dy, 1);
      // convenção OpenGL (Y para cima na imagem invertida pelo carregamento)
      return [(-dx / len * 0.5 + 0.5) * 255, (dy / len * 0.5 + 0.5) * 255, (1 / len * 0.5 + 0.5) * 255];
    },
    true,
  );
}

const hash2 = (x: number, y: number): number => {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

/** Ruído de valor repetível (periódico em px e py células). */
function valueNoise(seed: number, px: number, py = px) {
  const rng = createRng(seed);
  const grid = Array.from({ length: px * py }, () => rng.next());
  const at = (ix: number, iy: number) => grid[(((iy % py) + py) % py) * px + (((ix % px) + px) % px)]!;
  return (u: number, v: number): number => {
    const x = u * px;
    const y = v * py;
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const fx = x - x0;
    const fy = y - y0;
    const sx = fx * fx * (3 - 2 * fx);
    const sy = fy * fy * (3 - 2 * fy);
    const a = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * sx;
    const b = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * sx;
    return a + (b - a) * sy;
  };
}

// ---------------------------------------------------------------------------
// Calçadão em pedra portuguesa (cor + relevo das pedrinhas)

export function calcadaoTextures(scene: Scene, size: number): { albedo: DynamicTexture; normal: DynamicTexture } {
  const S = size;
  const cell = Math.max(3, Math.round(S / 100));
  const height = new Float32Array(S * S);
  const albedo = fill(scene, "tex-calcadao", S, S, (x, y) => {
    const cx = Math.floor(x / cell);
    const cy = Math.floor(y / cell);
    const u = (cx * cell + cell / 2) / S;
    const v = (cy * cell + cell / 2) / S;
    const w = v * 4 + 0.22 * Math.sin(u * Math.PI * 2 * 2);
    const dark = w - Math.floor(w) < 0.5;
    const jitter = (hash2(cx, cy) - 0.5) * 30;
    const lx = (x % cell) / cell;
    const ly = (y % cell) / cell;
    const edge = Math.min(lx, ly, 1 - lx, 1 - ly);
    const grout = edge < 0.12;
    height[y * S + x] = grout ? 0 : Math.min(1, edge * 4) * (0.7 + hash2(cx * 3, cy * 7) * 0.3);
    let base = dark ? 36 : 222;
    if (grout) base = dark ? 58 : 168;
    const c = base + jitter;
    return dark ? [c, c, c + 2] : [c, c - 5, c - 14];
  });
  const normal = normalFromHeight(scene, "tex-calcadao-nor", S, S, height, 1.6);
  return { albedo, normal };
}

// ---------------------------------------------------------------------------
// Fachadas: módulo de 4 vãos × 2 andares

export interface FacadeTextures {
  albedo: DynamicTexture;
  metalRough: DynamicTexture;
  normal: DynamicTexture;
  emissive: DynamicTexture;
}

type Region = "wall" | "glass" | "frame" | "shutter" | "trim" | "brise" | "hole" | "spandrel";

interface Cell {
  region: Region;
  height: number;
}

/** Desenho de um vão (u: 0..1 na largura do vão; h: 0..1 na altura do andar, 0 = piso). */
function facadeCell(style: BuildingStyle, u: number, h: number, bay: number): Cell {
  switch (style) {
    case "modern":
      if (h > 0.3 && h < 0.94) {
        if (u < 0.015 || u > 0.985 || Math.abs(u - 0.5) < 0.01 || h < 0.32 || h > 0.92) return { region: "frame", height: 0.62 };
        return { region: "glass", height: 0.3 };
      }
      if (h > 0.26) return { region: "trim", height: 0.58 };
      return { region: "wall", height: 0.5 };
    case "deco":
      if (u < 0.07 || u > 0.93) return { region: "trim", height: 0.78 };
      if (h > 0.9) return { region: "trim", height: 0.68 };
      if (h > 0.28 && h < 0.86 && u > 0.2 && u < 0.8) {
        if (u < 0.225 || u > 0.775 || h < 0.305 || h > 0.835) return { region: "frame", height: 0.6 };
        if (Math.abs(h - 0.66) < 0.012 || Math.abs(u - 0.5) < 0.01) return { region: "frame", height: 0.55 };
        return { region: "glass", height: 0.28 };
      }
      if (h > 0.24 && h <= 0.28 && u > 0.17 && u < 0.83) return { region: "trim", height: 0.72 }; // peitoril
      return { region: "wall", height: 0.5 };
    case "classic":
      if (h > 0.3 && h < 0.82) {
        if (u > 0.3 && u < 0.7) {
          if (u < 0.32 || u > 0.68 || h < 0.32 || h > 0.8 || Math.abs(u - 0.5) < 0.012) return { region: "frame", height: 0.62 };
          return { region: "glass", height: 0.3 };
        }
        if ((u > 0.15 && u <= 0.3) || (u >= 0.7 && u < 0.85)) return { region: "shutter", height: 0.66 };
      }
      if (h > 0.82 && h < 0.87 && u > 0.12 && u < 0.88) return { region: "trim", height: 0.74 };
      if (h > 0.26 && h < 0.3 && u > 0.28 && u < 0.72) return { region: "trim", height: 0.72 };
      return { region: "wall", height: 0.5 };
    case "modernist": {
      // brise-soleil horizontal sobre o vidro; um vão de cada módulo em cobogó
      if (bay === 3) {
        if (h < 0.06) return { region: "wall", height: 0.5 };
        const gu = (u * 6) % 1;
        const gh = (h * 6) % 1;
        if (gu > 0.2 && gu < 0.8 && gh > 0.2 && gh < 0.8) return { region: "hole", height: 0.1 };
        return { region: "wall", height: 0.6 };
      }
      if (h > 0.24) {
        if ((h * 9) % 1 < 0.28) return { region: "brise", height: 0.85 };
        if (u < 0.02 || u > 0.98) return { region: "frame", height: 0.6 };
        return { region: "glass", height: 0.25 };
      }
      return { region: "wall", height: 0.5 };
    }
    case "glass":
      if (h < 0.2) return { region: "spandrel", height: 0.45 };
      if (u < 0.012 || u > 0.988 || Math.abs(u - 0.5) < 0.006 || h < 0.215 || h > 0.985) return { region: "frame", height: 0.6 };
      return { region: "glass", height: 0.4 };
  }
}

const R: Record<Region, number> = { wall: 0, glass: 1, frame: 2, shutter: 3, trim: 4, brise: 5, hole: 6, spandrel: 7 };

export function facadeTextures(scene: Scene, style: BuildingStyle, size: number, seed: number): FacadeTextures {
  const W = size; // 4 vãos
  const H = size / 2; // 2 andares
  const bayPx = W / 4;
  const floorPx = H / 2;
  const rng = createRng(seed);
  // sorteio por janela: cortina, persiana, luz acesa à noite
  const windows = Array.from({ length: 8 }, () => ({
    curtain: rng.chance(0.45) ? rng.int(0, 3) : -1,
    blind: rng.chance(0.3) ? rng.range(0.2, 0.7) : 0,
    lit: rng.chance(0.3),
    warm: rng.chance(0.8),
    glow: rng.range(0.35, 1),
  }));

  // O desenho de um vão × andar é calculado uma vez e repetido (o modernista
  // tem uma segunda variante: o vão de cobogó). Arrays tipados, sem objetos.
  const variants = style === "modernist" ? 2 : 1;
  const tileSize = bayPx * floorPx;
  const tileRegion = new Uint8Array(variants * tileSize);
  const tileHeight = new Float32Array(variants * tileSize);
  for (let v = 0; v < variants; v++) {
    for (let ty = 0; ty < floorPx; ty++) {
      const h = 1 - ty / floorPx;
      for (let tx = 0; tx < bayPx; tx++) {
        const c = facadeCell(style, tx / bayPx, h, v === 1 ? 3 : 0);
        const i = v * tileSize + ty * bayPx + tx;
        tileRegion[i] = R[c.region];
        tileHeight[i] = c.height;
      }
    }
  }
  const region = new Uint8Array(W * H);
  const heights = new Float32Array(W * H);
  const winOf = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) {
    const floor = 1 - Math.floor(y / floorPx); // linha de cima da imagem = andar de cima
    const ty = y % floorPx;
    for (let x = 0; x < W; x++) {
      const bay = (x / bayPx) | 0;
      const v = variants === 2 && bay === 3 ? 1 : 0;
      const t = v * tileSize + ty * bayPx + (x % bayPx);
      const i = y * W + x;
      region[i] = tileRegion[t]!;
      heights[i] = tileHeight[t]!;
      winOf[i] = floor * 4 + bay;
    }
  }
  const hInFloor = (y: number) => 1 - (y % floorPx) / floorPx;
  const curtainColors: Array<[number, number, number]> = [[226, 214, 190], [240, 236, 228], [190, 150, 110], [170, 196, 205]];
  const glassBase: [number, number, number] = style === "glass" ? [40, 78, 88] : style === "modern" ? [44, 58, 66] : [38, 50, 58];
  const metalFrames = style === "modern" || style === "glass";

  const albedo = fill(scene, `fachada-${style}`, W, H, (x, y) => {
    const i = y * W + x;
    const n = (hash2(x, y) - 0.5) * 7;
    switch (region[i]) {
      case R.glass: {
        const win = windows[winOf[i]!]!;
        if (win.blind > 0 && hInFloor(y) > 1 - win.blind * 0.6) return [214 + n, 210 + n, 200 + n];
        if (win.curtain >= 0 && style !== "glass") {
          const cc = curtainColors[win.curtain]!;
          const fold = Math.sin(x * 0.9) * 8;
          return [cc[0] * 0.55 + fold, cc[1] * 0.55 + fold, cc[2] * 0.55 + fold];
        }
        return [glassBase[0] + n, glassBase[1] + n, glassBase[2] + n];
      }
      case R.frame:
        return metalFrames ? [70 + n, 76 + n, 80 + n] : [238 + n, 237 + n, 232 + n];
      case R.shutter: {
        const slat = y % 5 < 2 ? -16 : 0;
        return [42 + slat + n, 96 + slat + n, 70 + slat + n];
      }
      case R.brise:
        return [236 + n, 234 + n, 228 + n];
      case R.hole:
        return [28, 30, 32];
      case R.spandrel:
        return [36 + n, 52 + n, 60 + n];
      case R.trim:
        return [250 + n, 248 + n, 242 + n];
      default:
        return [242 + n, 242 + n, 240 + n]; // parede: a cor vem do material (tinta do prédio)
    }
  });

  const metalRough = fill(
    scene,
    `fachada-mr-${style}`,
    W,
    H,
    (x, y) => {
      switch (region[y * W + x]) {
        case R.glass:
        case R.spandrel:
          return [255, 14, style === "glass" ? 120 : 70];
        case R.frame:
          return metalFrames ? [255, 70, 210] : [255, 120, 0];
        case R.hole:
          return [80, 240, 0];
        default:
          return [255, 215 + (hash2(x * 3, y * 5) - 0.5) * 30, 0];
      }
    },
    true,
  );

  const normal = normalFromHeight(scene, `fachada-nor-${style}`, W, H, heights, size / 40);

  const emissive = fill(scene, `fachada-luz-${style}`, W, H, (x, y) => {
    const i = y * W + x;
    const r = region[i];
    if (r !== R.glass && r !== R.hole) return [0, 0, 0];
    const win = windows[winOf[i]!]!;
    if (!win.lit) return [0, 0, 0];
    const g = win.glow * (win.curtain >= 0 ? 1 : 0.75) * (r === R.hole ? 0.6 : 1);
    return win.warm ? [255 * g, 196 * g, 128 * g] : [190 * g, 214 * g, 255 * g];
  });
  return { albedo, metalRough, normal, emissive };
}

/** Térreo comercial: módulo de 4 vãos de vitrine. Retorna cor e luz noturna. */
export function storefrontTextures(scene: Scene, size: number): { albedo: DynamicTexture; emissive: DynamicTexture } {
  const W = size;
  const H = size / 4;
  const bayPx = W / 4;
  const shade = (x: number, y: number) => 40 + hash2(Math.floor(x / 9), Math.floor(y / 11)) * 50;
  const region = (x: number, y: number) => {
    const u = (x % bayPx) / bayPx;
    const h = 1 - y / H;
    if (h > 0.8) return "band";
    if (u < 0.04 || u > 0.96 || h < 0.05) return "frame";
    if (Math.abs(u - 0.5) < 0.008) return "mullion";
    return "glass";
  };
  const albedo = fill(scene, "lojas", W, H, (x, y) => {
    const r = region(x, y);
    const n = (hash2(x, y) - 0.5) * 8;
    if (r === "band") return [232 + n, 229 + n, 222 + n];
    if (r === "frame") return [196 + n, 192 + n, 186 + n];
    if (r === "mullion") return [60, 62, 64];
    const s = shade(x, y);
    return [s * 0.8 + n, s * 0.76 + n, s * 0.7 + n];
  });
  const emissive = fill(scene, "lojas-luz", W, H, (x, y) => {
    if (region(x, y) !== "glass") return [0, 0, 0];
    const s = shade(x, y) / 90;
    return [255 * s, 220 * s, 170 * s];
  });
  return { albedo, emissive };
}

// ---------------------------------------------------------------------------

export const SHOP_NAMES = [
  "Padaria Maré", "Farmácia Brisa", "Café Calçadão", "Bar Onda Verde",
  "Mercado Sol", "Ótica Horizonte", "Lanchonete Coqueiro", "Hotel Mirante",
  "Sorveteria Tropical", "Livraria Baía", "Academia Pedra", "Restaurante Arrecife",
  "Pet Shop Areia", "Floricultura Ipê", "Pizzaria Morro", "Surf Shop Swell",
];

/** Atlas de letreiros (4 × 4). Cada letreiro ocupa 1/4 da largura e 1/4 da altura. */
export function signAtlasTexture(scene: Scene): DynamicTexture {
  const W = 1024;
  const H = 512;
  const { tex, ctx } = canvasTexture(scene, "letreiros", W, H);
  tex.wrapU = Texture.CLAMP_ADDRESSMODE;
  tex.wrapV = Texture.CLAMP_ADDRESSMODE;
  const backs = ["#008F65", "#101512", "#00B8C8", "#B8432F", "#E8D5AE", "#1F3A6B", "#F2B134", "#FFFFFF"];
  SHOP_NAMES.forEach((name, i) => {
    const cx = (i % 4) * 256;
    const cy = Math.floor(i / 4) * 128;
    const bg = backs[i % backs.length]!;
    ctx.fillStyle = bg;
    ctx.fillRect(cx + 4, cy + 4, 248, 120);
    const light = bg === "#E8D5AE" || bg === "#FFFFFF" || bg === "#F2B134";
    ctx.fillStyle = light ? "#101512" : "#FFFFFF";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    let fs = 40;
    ctx.font = `900 ${fs}px Arial, sans-serif`;
    while (ctx.measureText(name).width > 228 && fs > 18) {
      fs -= 2;
      ctx.font = `900 ${fs}px Arial, sans-serif`;
    }
    ctx.fillText(name, cx + 128, cy + 64);
  });
  tex.update(false);
  return tex;
}

/** Normal map da água: soma de senoides com frequências inteiras (repetível). */
export function waterNormalTexture(scene: Scene, seed = 0, size = 256): DynamicTexture {
  const rng = createRng(100 + seed);
  const waves = Array.from({ length: 6 }, (_, k) => [rng.int(-9, 9) || 2, rng.int(-9, 9) || 3, 0.5 / (k + 1), rng.range(0, 6.28)] as const);
  return fill(
    scene,
    `agua-normal-${seed}`,
    size,
    size,
    (x, y) => {
      const u = x / size;
      const v = y / size;
      let dx = 0;
      let dy = 0;
      for (const [kx, ky, a, ph] of waves) {
        const c = Math.cos(Math.PI * 2 * (kx * u + ky * v) + ph) * a;
        dx += c * kx;
        dy += c * ky;
      }
      const nx = -dx * 0.05;
      const ny = -dy * 0.05;
      const len = Math.hypot(nx, ny, 1);
      return [(nx / len * 0.5 + 0.5) * 255, (ny / len * 0.5 + 0.5) * 255, (1 / len * 0.5 + 0.5) * 255];
    },
    true,
  );
}

/** Espuma da arrebentação: faixas irregulares com transparência. */
export function foamTexture(scene: Scene): DynamicTexture {
  const n1 = valueNoise(41, 16, 4);
  const n2 = valueNoise(42, 64, 8);
  return fill(
    scene,
    "espuma",
    512,
    128,
    (x, y) => {
      const u = x / 512;
      const v = y / 128;
      const band = Math.sin((v * 3 + n1(u, v) * 1.4) * Math.PI * 2) * 0.5 + 0.5;
      const k = band * 0.7 + n2(u, v) * 0.6 - 0.45;
      const a = Math.max(0, Math.min(1, k * 2.2)) * Math.min(1, v * 4, (1 - v) * 4);
      return [255, 255, 255, a * 230];
    },
    false,
    true,
  );
}

/**
 * Nuvens (vistas de baixo): ruído fractal repetível nas duas direções. Partes
 * mais densas ficam um pouco mais escuras (base da nuvem); as bordas, claras.
 */
export function cloudTexture(scene: Scene, size: number): DynamicTexture {
  const octaves = [valueNoise(51, 4), valueNoise(52, 8), valueNoise(53, 16), valueNoise(54, 32), valueNoise(55, 64)];
  const amps = [0.5, 0.25, 0.13, 0.07, 0.04];
  const smooth = (e0: number, e1: number, x: number) => {
    const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
    return t * t * (3 - 2 * t);
  };
  return fill(
    scene,
    "nuvens",
    size,
    size,
    (x, y) => {
      const u = x / size;
      const v = y / size;
      let f = 0;
      for (let i = 0; i < octaves.length; i++) f += octaves[i]!(u, v) * amps[i]!;
      const a = smooth(0.5, 0.66, f);
      const shade = 250 - smooth(0.6, 0.85, f) * 70;
      return [shade, shade, shade + 3, a * 255];
    },
    false,
    true,
  );
}

/** Brilho radial (poças de luz dos postes e disco do sol). */
export function glowTexture(scene: Scene): DynamicTexture {
  const S = 128;
  return fill(
    scene,
    "brilho",
    S,
    S,
    (x, y) => {
      const d = Math.hypot(x - S / 2 + 0.5, y - S / 2 + 0.5) / (S / 2);
      const a = Math.max(0, 1 - d) ** 2.2;
      return [255, 255, 255, a * 255];
    },
    false,
    true,
  );
}

/** Folha de palmeira com transparência (canal alfa). */
export function palmFrondTexture(scene: Scene): DynamicTexture {
  const W = 256;
  const H = 64;
  const { tex, ctx } = canvasTexture(scene, "folha-palmeira", W, H, false, true);
  ctx.clearRect(0, 0, W, H);
  const rng = createRng(7);
  for (let i = 6; i < W - 4; i += 3) {
    const t = i / W;
    const len = (H / 2 - 2) * Math.sin(Math.PI * Math.min(1, t * 1.15)) * (0.75 + rng.next() * 0.25);
    const shade = 60 + rng.next() * 55;
    ctx.strokeStyle = `rgb(${shade * 0.5}, ${shade + 36}, ${shade * 0.32})`;
    ctx.lineWidth = 2;
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(i, H / 2);
      ctx.quadraticCurveTo(i + len * 0.25, H / 2 + dir * len * 0.6, i + len * 0.6, H / 2 + dir * len);
      ctx.stroke();
    }
  }
  ctx.strokeStyle = "rgb(120, 126, 64)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, H / 2);
  ctx.lineTo(W, H / 2);
  ctx.stroke();
  tex.update(false);
  return tex;
}
