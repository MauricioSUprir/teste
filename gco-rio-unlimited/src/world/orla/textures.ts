import { DynamicTexture } from "@babylonjs/core/Materials/Textures/dynamicTexture";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import type { Scene } from "@babylonjs/core/scene";
import { createRng } from "../../core/math";
import type { BuildingStyle } from "./layout";

/**
 * Texturas geradas por código (sem arquivos externos): calçadão em pedra
 * portuguesa, asfalto, areia, fachadas e água. Todas são repetíveis (tileable).
 */

type Pixel = (x: number, y: number) => [number, number, number, number?];

function fromPixels(scene: Scene, name: string, size: number, fn: Pixel, opts: { srgb?: boolean } = {}): DynamicTexture {
  const tex = new DynamicTexture(name, { width: size, height: size }, scene, true, Texture.TRILINEAR_SAMPLINGMODE);
  const ctx = tex.getContext() as CanvasRenderingContext2D;
  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const [r, g, b, a = 255] = fn(x, y);
      const i = (y * size + x) * 4;
      img.data[i] = r;
      img.data[i + 1] = g;
      img.data[i + 2] = b;
      img.data[i + 3] = a;
    }
  }
  ctx.putImageData(img, 0, 0);
  tex.update(false);
  tex.wrapU = Texture.WRAP_ADDRESSMODE;
  tex.wrapV = Texture.WRAP_ADDRESSMODE;
  tex.anisotropicFilteringLevel = 8;
  if (opts.srgb === false) tex.gammaSpace = false;
  return tex;
}

/** Ruído de valor repetível (periódico em `period` células). */
function valueNoise(seed: number, period: number) {
  const rng = createRng(seed);
  const grid = Array.from({ length: period * period }, () => rng.next());
  const at = (ix: number, iy: number) => grid[((iy % period) + period) % period * period + (((ix % period) + period) % period)]!;
  return (u: number, v: number): number => {
    const x = u * period;
    const y = v * period;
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

const hash2 = (x: number, y: number): number => {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

/** Pedra portuguesa em ondas (padrão tradicional), com mosaico de pedrinhas. */
export function calcadaoTexture(scene: Scene): DynamicTexture {
  const S = 512;
  const cell = 5;
  return fromPixels(scene, "tex-calcadao", S, (x, y) => {
    const cx = Math.floor(x / cell);
    const cy = Math.floor(y / cell);
    const u = (cx * cell + cell / 2) / S;
    const v = (cy * cell + cell / 2) / S;
    const w = v * 4 + 0.22 * Math.sin(u * Math.PI * 2 * 2);
    const dark = w - Math.floor(w) < 0.5;
    const jitter = (hash2(cx, cy) - 0.5) * 26;
    const grout = x % cell === 0 || y % cell === 0;
    let base = dark ? 38 : 226;
    if (grout) base = dark ? 70 : 182;
    const c = base + jitter;
    return dark ? [c, c, c + 2] : [c, c - 4, c - 12];
  });
}

export function asphaltTexture(scene: Scene): DynamicTexture {
  const n = valueNoise(11, 32);
  return fromPixels(scene, "tex-asfalto", 512, (x, y) => {
    const grain = (hash2(x, y) - 0.5) * 30;
    const patch = (n(x / 512, y / 512) - 0.5) * 18;
    const c = 58 + grain + patch;
    return [c, c, c + 3];
  });
}

export function sidewalkTexture(scene: Scene): DynamicTexture {
  const S = 256;
  const tile = 32;
  return fromPixels(scene, "tex-calcada", S, (x, y) => {
    const gx = x % tile < 1 || y % tile < 1;
    const t = (hash2(Math.floor(x / tile), Math.floor(y / tile)) - 0.5) * 16;
    const c = (gx ? 150 : 196) + t + (hash2(x, y) - 0.5) * 10;
    return [c, c - 2, c - 6];
  });
}

export function sandTexture(scene: Scene): DynamicTexture {
  const n = valueNoise(5, 16);
  return fromPixels(scene, "tex-areia", 512, (x, y) => {
    const ripple = Math.sin((y / 512) * Math.PI * 2 * 12 + n(x / 512, y / 512) * 6) * 6;
    const g = (hash2(x, y) - 0.5) * 28;
    return [222 + g + ripple, 204 + g + ripple, 166 + g * 0.8 + ripple];
  });
}

export function vegetationTexture(scene: Scene): DynamicTexture {
  const n1 = valueNoise(21, 8);
  const n2 = valueNoise(22, 32);
  return fromPixels(scene, "tex-mata", 512, (x, y) => {
    const u = x / 512;
    const v = y / 512;
    const k = n1(u, v) * 0.6 + n2(u, v) * 0.4;
    const leaf = (hash2(x, y) - 0.5) * 30;
    return [30 + k * 40 + leaf * 0.5, 70 + k * 70 + leaf, 32 + k * 30 + leaf * 0.4];
  });
}

export function rockTexture(scene: Scene): DynamicTexture {
  const n = valueNoise(31, 16);
  return fromPixels(scene, "tex-pedra", 256, (x, y) => {
    const k = n(x / 256, y / 256);
    const g = (hash2(x, y) - 0.5) * 24;
    const c = 92 + k * 60 + g;
    return [c, c - 4, c - 8];
  });
}

/**
 * Normal map da água: soma de senoides com frequências inteiras (repetível).
 * Gerada em espaço linear.
 */
export function waterNormalTexture(scene: Scene): DynamicTexture {
  const waves: Array<[number, number, number, number]> = [
    [3, 1, 0.5, 0.0],
    [-2, 4, 0.35, 1.3],
    [5, -3, 0.22, 2.1],
    [-7, -5, 0.14, 0.7],
    [11, 6, 0.08, 4.0],
  ];
  return fromPixels(
    scene,
    "tex-agua-normal",
    256,
    (x, y) => {
      const u = x / 256;
      const v = y / 256;
      let dx = 0;
      let dy = 0;
      for (const [kx, ky, a, ph] of waves) {
        const c = Math.cos(Math.PI * 2 * (kx * u + ky * v) + ph) * a;
        dx += c * kx;
        dy += c * ky;
      }
      const nx = -dx * 0.06;
      const ny = -dy * 0.06;
      const len = Math.hypot(nx, ny, 1);
      return [(nx / len * 0.5 + 0.5) * 255, (ny / len * 0.5 + 0.5) * 255, (1 / len * 0.5 + 0.5) * 255];
    },
    { srgb: false },
  );
}

export interface FacadeTextures {
  albedo: DynamicTexture;
  /** G = rugosidade, B = metalicidade (convenção glTF). */
  metalRough: DynamicTexture;
}

/**
 * Fachada: um módulo de 1 vão × 1 andar. A faixa inferior (peitoril entre
 * andares) é parede lisa, usada também para empenas e cobertura.
 */
export function facadeTextures(scene: Scene, style: BuildingStyle): FacadeTextures {
  const S = 256;
  type Region = "wall" | "glass" | "frame" | "shutter" | "trim";
  const regionAt = (u: number, v: number): Region => {
    // v = 0 no topo da imagem; convertemos para "altura no andar" (0 = piso)
    const h = 1 - v;
    if (style === "modern") {
      if (h > 0.3 && h < 0.94) {
        if (u < 0.02 || u > 0.98) return "frame";
        if (Math.abs(u - 0.5) < 0.012) return "frame";
        return "glass";
      }
      if (h > 0.26 && h <= 0.3) return "trim";
      return "wall";
    }
    if (style === "deco") {
      if (u < 0.07 || u > 0.93) return "trim"; // pilastras verticais
      if (h > 0.28 && h < 0.86 && u > 0.2 && u < 0.8) {
        if (u < 0.225 || u > 0.775 || h < 0.305 || h > 0.835) return "frame";
        if (Math.abs(h - 0.66) < 0.012 || Math.abs(u - 0.5) < 0.01) return "frame";
        return "glass";
      }
      return "wall";
    }
    // classic: janela com venezianas laterais
    if (h > 0.3 && h < 0.82) {
      if (u > 0.3 && u < 0.7) {
        if (u < 0.32 || u > 0.68 || h < 0.32 || h > 0.8 || Math.abs(u - 0.5) < 0.012) return "frame";
        return "glass";
      }
      if ((u > 0.15 && u <= 0.3) || (u >= 0.7 && u < 0.85)) return "shutter";
    }
    if (h > 0.82 && h < 0.86 && u > 0.12 && u < 0.88) return "trim";
    return "wall";
  };

  const albedo = fromPixels(scene, `tex-fachada-${style}`, S, (x, y) => {
    const region = regionAt(x / S, y / S);
    const n = (hash2(x, y) - 0.5) * 8;
    switch (region) {
      case "glass": {
        const refl = 30 + (y / S) * 30;
        return [refl * 0.55 + n, refl * 0.75 + n, refl + 10 + n];
      }
      case "frame":
        return style === "modern" ? [60 + n, 66 + n, 70 + n] : [236 + n, 236 + n, 232 + n];
      case "shutter": {
        const slat = (y % 6) < 2 ? -18 : 0;
        return [40 + slat + n, 92 + slat + n, 66 + slat + n];
      }
      case "trim":
        return [248 + n, 246 + n, 240 + n];
      default:
        return [242 + n, 242 + n, 242 + n]; // parede branca: a cor vem do material
    }
  });

  const metalRough = fromPixels(
    scene,
    `tex-fachada-mr-${style}`,
    S,
    (x, y) => {
      const region = regionAt(x / S, y / S);
      if (region === "glass") return [255, 18, 40];
      if (region === "frame") return [255, style === "modern" ? 90 : 150, style === "modern" ? 200 : 0];
      return [255, 225 + (hash2(x, y) - 0.5) * 30, 0];
    },
    { srgb: false },
  );
  return { albedo, metalRough };
}

/** Térreo comercial: vitrine de vidro com faixa de letreiro. */
export function storefrontTexture(scene: Scene): DynamicTexture {
  const S = 256;
  return fromPixels(scene, "tex-loja", S, (x, y) => {
    const u = x / S;
    const h = 1 - y / S;
    const n = (hash2(x, y) - 0.5) * 8;
    if (h > 0.78) return [235 + n, 232 + n, 225 + n]; // faixa do letreiro
    if (h > 0.74) return [70, 72, 74];
    if (u < 0.05 || u > 0.95 || h < 0.06) return [205 + n, 200 + n, 192 + n];
    if (Math.abs(u - 0.5) < 0.01) return [70, 72, 74];
    const inside = 40 + (hash2(Math.floor(x / 24), Math.floor(y / 30)) * 50);
    return [inside * 0.8 + n, inside * 0.75 + n, inside * 0.7 + n];
  });
}

/** Folha de palmeira com transparência (canal alfa). */
export function palmFrondTexture(scene: Scene): DynamicTexture {
  const W = 256;
  const H = 64;
  const tex = new DynamicTexture("tex-folha-palmeira", { width: W, height: H }, scene, true);
  const ctx = tex.getContext() as CanvasRenderingContext2D;
  ctx.clearRect(0, 0, W, H);
  const rng = createRng(7);
  for (let i = 6; i < W - 4; i += 4) {
    const t = i / W;
    const len = (H / 2 - 2) * Math.sin(Math.PI * Math.min(1, t * 1.15)) * (0.75 + rng.next() * 0.25);
    const shade = 70 + rng.next() * 50;
    ctx.strokeStyle = `rgb(${shade * 0.45}, ${shade + 30}, ${shade * 0.35})`;
    ctx.lineWidth = 2;
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(i, H / 2);
      ctx.lineTo(i + len * 0.55, H / 2 + dir * len);
      ctx.stroke();
    }
  }
  ctx.strokeStyle = "rgb(110, 120, 60)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, H / 2);
  ctx.lineTo(W, H / 2);
  ctx.stroke();
  tex.update(false);
  tex.hasAlpha = true;
  return tex;
}
