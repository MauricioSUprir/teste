import type { DynamicTexture } from "@babylonjs/core/Materials/Textures/dynamicTexture";
import type { Scene } from "@babylonjs/core/scene";
import { createRng } from "../../core/math";
import { canvasTexture, fill, hash2, normalFromHeight, valueNoise } from "../orla/textures";

/** Telha colonial (capa e canal): a imagem cobre 2 m × 2 m do telhado (u ao longo do beiral, v subindo a água). */
export const TELHA_M = 2;

/**
 * Telha colonial de barro: fileiras de capas (convexas) e canais (côncavos),
 * cada peça com um tom, a sombra da sobreposição na ponta de baixo e limo
 * escuro nos canais. A malha pode escurecer ou avermelhar com a cor do vértice.
 */
export function telhaTextures(scene: Scene, size: number, seed: number): { albedo: DynamicTexture; normal: DynamicTexture } {
  const S = size;
  const rng = createRng(seed);
  const cols = 11; // ~18 cm por peça
  const rows = 5; // ~40 cm por fiada
  const colPx = S / cols;
  const rowPx = S / rows;
  const tone = Array.from({ length: cols * rows }, () => ({ k: rng.range(0.82, 1.12), dark: rng.chance(0.12) ? rng.range(0.55, 0.75) : 1, moss: rng.chance(0.18) }));
  const noise = valueNoise(seed + 5, 6, 6);
  const height = new Float32Array(S * S);
  const albedo = fill(scene, "telha-colonial", S, S, (x, y) => {
    const cx = Math.floor(x / colPx);
    // as fiadas da capa e do canal ficam desencontradas meia peça
    const ry = (y + (cx % 2) * rowPx * 0.5) % S;
    const r = Math.floor(ry / rowPx);
    const lu = (x % colPx) / colPx; // 0..1 na largura da peça
    const lv = (ry % rowPx) / rowPx; // 0 = ponta de cima, 1 = ponta de baixo (beiral)
    const capa = cx % 2 === 0;
    const arc = Math.sin(lu * Math.PI);
    // capa: abaulada para cima; canal: côncava (mais baixa no meio)
    const h = capa ? 0.55 + 0.45 * arc : 0.35 - 0.25 * arc;
    // a peça sobe um pouco até a ponta de baixo, que se apoia na de baixo
    const lip = lv * 0.12 - (lv > 0.94 ? 0.2 : 0);
    height[y * S + x] = h + lip;
    const t = tone[(cx * rows + r) % tone.length]!;
    const n = (hash2(x, y) - 0.5) * 10;
    const mott = (noise(x / S, y / S) - 0.5) * 26;
    // canal e ponta de baixo guardam sombra e sujeira
    const shade = (capa ? 0.86 + 0.14 * arc : 0.72 + 0.1 * (1 - arc)) * (lv > 0.9 ? 0.78 : 1);
    let R = (176 + mott) * t.k * t.dark * shade + n;
    let G = (90 + mott * 0.5) * t.k * t.dark * shade + n;
    let B = (54 + mott * 0.3) * t.k * t.dark * shade + n;
    if (t.moss && !capa) {
      const m = Math.max(0, 1 - Math.abs(lu - 0.5) * 3);
      R -= 40 * m;
      G -= 8 * m;
      B -= 20 * m;
    }
    return [R, G, B];
  });
  const normal = normalFromHeight(scene, "telha-colonial-nor", S, S, height, S / 30);
  return { albedo, normal };
}

/**
 * Chapa ondulada de contêiner e portão de enrolar: nervuras verticais a cada
 * 28 cm (a imagem cobre 1,12 m × 1,12 m), ferrugem e escorridos embaixo. A
 * cor vem do vértice (cada contêiner tem a sua).
 */
export const CHAPA_M = 1.12;

export function chapaTextures(scene: Scene, size: number, seed: number): { albedo: DynamicTexture; normal: DynamicTexture } {
  const S = size;
  const ribs = 4;
  const noise = valueNoise(seed, 5, 9);
  const fine = valueNoise(seed + 3, 40, 40);
  const height = new Float32Array(S * S);
  const albedo = fill(scene, "chapa-ondulada", S, S, (x, y) => {
    const p = ((x / S) * ribs) % 1;
    // perfil trapezoidal: topo, rampa, fundo, rampa
    const h = p < 0.35 ? 1 : p < 0.5 ? 1 - (p - 0.35) / 0.15 : p < 0.85 ? 0 : (p - 0.85) / 0.15;
    height[y * S + x] = h;
    const n = (hash2(x, y) - 0.5) * 8;
    const grime = Math.max(0, noise(x / S, y / S) - 0.55) * 120 + Math.max(0, fine(x / S, y / S) - 0.8) * 160;
    const v = 228 - grime + n - (1 - h) * 14;
    const rust = Math.max(0, fine(x / S + 0.3, y / S) - 0.86) * 400;
    return [v - rust * 0.1, v - 4 - rust * 0.45, v - 8 - rust * 0.7];
  });
  const normal = normalFromHeight(scene, "chapa-ondulada-nor", S, S, height, S / 24);
  return { albedo, normal };
}

/**
 * Gradil de ferro das sacadas e do portão: barras verticais e corrimão. A
 * imagem cobre 1 m × 1 m; o fundo é transparente (corte por alfa).
 */
export function gradilTexture(scene: Scene): DynamicTexture {
  const S = 128;
  const { tex, ctx } = canvasTexture(scene, "gradil", S, S, false, true);
  ctx.clearRect(0, 0, S, S);
  ctx.fillStyle = "rgb(38,38,40)";
  // corrimão em cima, travessa embaixo e barras a cada 12,5 cm
  ctx.fillRect(0, 0, S, 9);
  ctx.fillRect(0, S - 10, S, 6);
  ctx.fillRect(0, 30, S, 3);
  for (let i = 0; i < 8; i++) ctx.fillRect(i * 16 + 6, 0, 4, S);
  // voltas decorativas entre as barras, na faixa de cima
  ctx.strokeStyle = "rgb(38,38,40)";
  ctx.lineWidth = 2.5;
  for (let i = 0; i < 8; i++) {
    ctx.beginPath();
    ctx.arc(i * 16 + 16, 20, 5, 0, Math.PI * 2);
    ctx.stroke();
  }
  tex.update(false);
  return tex;
}

/**
 * Alambrado (tela de arame em losangos) para a cerca do aeroporto: um ladrilho
 * = 1 m de largura por 1 m de altura, fundo transparente.
 */
export function alambradoTexture(scene: Scene): DynamicTexture {
  const S = 128;
  const { tex, ctx } = canvasTexture(scene, "alambrado", S, S, false, true);
  ctx.clearRect(0, 0, S, S);
  ctx.strokeStyle = "rgb(150,154,156)";
  ctx.lineWidth = 2.2;
  // losangos de ~6 cm: 16 por ladrilho, desenhados também nas bordas (emenda sem corte)
  const n = 16;
  const c = S / n;
  for (let i = -n; i <= 2 * n; i++) {
    ctx.beginPath();
    ctx.moveTo(i * c, 0);
    ctx.lineTo(i * c + S, S);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(i * c, 0);
    ctx.lineTo(i * c - S, S);
    ctx.stroke();
  }
  tex.update(false);
  return tex;
}
