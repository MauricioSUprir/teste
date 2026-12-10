import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { VertexBuffer } from "@babylonjs/core/Buffers/buffer";
import { DynamicTexture } from "@babylonjs/core/Materials/Textures/dynamicTexture";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import { createRng } from "../core/math";
import type { Scene } from "@babylonjs/core/scene";
import { Geo, type RGBA, type V3 } from "../world/favela/geo";
import { type BoatSpec, type BoatState, boatSpeed } from "./boat";
import { WATER_Y, seaSurfaceAt } from "../world/orla/sea";

/**
 * Modelos 3D dos barcos, gerados por código (nada de arquivo de terceiros).
 *
 * Eixos: +Z é a proa, +X o lado direito (boreste), +Y para cima. A origem fica
 * na linha d'água, no meio do casco: é o ponto que a física (`boat.ts`)
 * chama de posição. O casco é feito de cavernas (seções) da popa à proa:
 * quilha, quina e borda, afinando e subindo na proa.
 *
 * - Lancha Arraia 26: casco em V com faixa, console no meio com para-brisa,
 *   bancos, solário na proa e dois motores de popa.
 * - Barco Garoupa: barco de pesca de madeira, casaria na frente com janelas,
 *   mastro, tangones, rede e pneus de defensa nos costados.
 * - Bote Siri: bote de alumínio aberto, dois bancos e motor de popa de cana.
 */
export interface BoatModel {
  root: TransformNode;
  /** Malhas que fazem sombra. */
  meshes: Mesh[];
  /** Esteira de espuma atrás da popa (some parado). */
  update(dt: number, s: BoatState, time: number): void;
  setVisible(on: boolean): void;
  dispose(): void;
}

/** Textura da espuma: bolhas brancas de tamanhos variados, com buracos entre elas (repete). */
function foamTexture(scene: Scene): DynamicTexture {
  const S = 128;
  const tex = new DynamicTexture("barco-espuma", { width: S, height: S }, scene, true, Texture.TRILINEAR_SAMPLINGMODE);
  tex.wrapU = Texture.WRAP_ADDRESSMODE;
  tex.wrapV = Texture.WRAP_ADDRESSMODE;
  tex.hasAlpha = true;
  const ctx = tex.getContext() as CanvasRenderingContext2D;
  ctx.clearRect(0, 0, S, S);
  const rng = createRng(2401);
  const blob = (x: number, y: number, r: number, a: number) => {
    // repete nas bordas para a textura emendar sem costura
    for (const dx of [-S, 0, S])
      for (const dy of [-S, 0, S]) {
        const g = ctx.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r);
        g.addColorStop(0, `rgba(255,255,255,${a})`);
        g.addColorStop(0.6, `rgba(255,255,255,${a * 0.7})`);
        g.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = g;
        ctx.fillRect(x + dx - r, y + dy - r, r * 2, r * 2);
      }
  };
  // fundo de espuma rala, manchas grossas por cima e bolhas miúdas
  ctx.fillStyle = "rgba(255,255,255,0.4)";
  ctx.fillRect(0, 0, S, S);
  for (let i = 0; i < 70; i++) blob(rng.range(0, S), rng.range(0, S), rng.range(8, 18), rng.range(0.5, 0.9));
  for (let i = 0; i < 400; i++) blob(rng.range(0, S), rng.range(0, S), rng.range(1.5, 4), rng.range(0.6, 1));
  // falhas: buracos onde a água aparece entre a espuma
  ctx.globalCompositeOperation = "destination-out";
  for (let i = 0; i < 45; i++) blob(rng.range(0, S), rng.range(0, S), rng.range(3, 9), rng.range(0.5, 0.95));
  ctx.globalCompositeOperation = "source-over";
  tex.update();
  return tex;
}

/** Além disto (m da câmera) o barco não é desenhado (a marina some a 650 m). */
export const BOAT_DRAW_FAR = 650;

const DARK: RGBA = [0.07, 0.07, 0.08, 1];
const METAL: RGBA = [0.62, 0.64, 0.66, 1];
const WHITE: RGBA = [0.93, 0.93, 0.91, 1];
const TEAK: RGBA = [0.55, 0.38, 0.22, 1];
const CUSHION: RGBA = [0.9, 0.88, 0.82, 1];
const ANTIFOULING: RGBA = [0.42, 0.1, 0.09, 1];

let serial = 1;

function materials(scene: Scene) {
  const get = <T extends PBRMaterial | StandardMaterial>(name: string, make: () => T) => (scene.getMaterialByName(name) as T | null) ?? make();
  const paint = get("barco-pintura", () => {
    const m = new PBRMaterial("barco-pintura", scene);
    m.albedoColor = Color3.White();
    m.metallic = 0.05;
    m.roughness = 0.3;
    m.clearCoat.isEnabled = true;
    m.clearCoat.intensity = 0.7;
    m.clearCoat.roughness = 0.08;
    return m;
  });
  const matte = get("barco-fosco", () => {
    const m = new PBRMaterial("barco-fosco", scene);
    m.albedoColor = Color3.White();
    m.metallic = 0;
    m.roughness = 0.85;
    return m;
  });
  const glass = get("barco-vidro", () => {
    const m = new PBRMaterial("barco-vidro", scene);
    m.albedoColor = new Color3(0.05, 0.07, 0.08);
    m.metallic = 0;
    m.roughness = 0.05;
    m.alpha = 0.55;
    m.environmentIntensity = 1.3;
    return m;
  });
  const foam = get("barco-espuma", () => {
    const m = new StandardMaterial("barco-espuma", scene);
    // espuma quebrada (bolhas e falhas), não uma placa branca lisa
    m.diffuseTexture = foamTexture(scene);
    m.useAlphaFromDiffuseTexture = true;
    m.diffuseColor = new Color3(0.95, 0.97, 0.98);
    m.emissiveColor = new Color3(0.35, 0.37, 0.38);
    m.specularColor = Color3.Black();
    m.backFaceCulling = false;
    m.disableDepthWrite = true;
    return m;
  });
  return { paint, matte, glass, foam };
}

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const crossV = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
function normalOf(a: V3, b: V3, c: V3, out: V3): V3 {
  let n = crossV(sub(b, a), sub(c, a));
  const l = Math.hypot(n[0], n[1], n[2]) || 1;
  n = [n[0] / l, n[1] / l, n[2] / l];
  // para fora do casco (o lado de `out`)
  return n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0 ? [-n[0], -n[1], -n[2]] : n;
}

interface HullShape {
  /** Meia boca na seção t (0 = popa, 1 = proa). */
  half(t: number): number;
  /** Altura da borda (m acima da linha d'água). */
  sheer(t: number): number;
  /** Altura da quilha (negativa). */
  keel(t: number): number;
}

function hullShape(spec: BoatSpec): HullShape {
  const B = spec.beam / 2;
  const top = spec.deck + (spec.kind === "pesca" ? 0.55 : spec.kind === "bote" ? 0.32 : 0.42);
  const rise = spec.kind === "pesca" ? 0.65 : spec.kind === "bote" ? 0.18 : 0.38;
  const bowAt = spec.kind === "bote" ? 0.7 : 0.58;
  return {
    half: (t) => {
      if (t <= bowAt) return B * (spec.kind === "pesca" ? 0.86 + 0.14 * Math.sin((t / bowAt) * Math.PI * 0.5) : 0.94 + 0.06 * (t / bowAt));
      const k = (t - bowAt) / (1 - bowAt);
      return Math.max(0.03, B * Math.sqrt(Math.max(0, 1 - k * k)));
    },
    sheer: (t) => top + rise * Math.max(0, (t - 0.5) / 0.5) ** 2,
    keel: (t) => -spec.draft * (t < 0.7 ? 1 : 1 - ((t - 0.7) / 0.3) * 0.75),
  };
}

/** Casco (fundo, costados, espelho de popa) e convés. Devolve a forma para as outras peças. */
function buildHull(g: Geo, deck: Geo, spec: BoatSpec, hullColor: RGBA): HullShape {
  const H = hullShape(spec);
  const L = spec.length;
  const N = 14;
  const zAt = (t: number) => -L / 2 + t * L;
  const bottomColor: RGBA = spec.kind === "bote" ? METAL : ANTIFOULING;
  const sideColor: RGBA = spec.kind === "bote" ? METAL : hullColor;
  const stripe: RGBA = spec.kind === "lancha" ? [0.08, 0.12, 0.2, 1] : spec.kind === "pesca" ? [0.95, 0.95, 0.92, 1] : METAL;
  // pontos da seção: quilha (centro), quina (±), linha d'água (±), borda (±)
  const section = (t: number) => {
    const z = zAt(t);
    const h = H.half(t);
    const k = H.keel(t);
    const chineY = k * (spec.kind === "pesca" ? 0.55 : 0.3);
    return { z, keel: [0, k, z] as V3, chine: (s: number) => [s * h * 0.86, chineY, z] as V3, water: (s: number) => [s * h * 0.97, 0.02, z] as V3, rail: (s: number) => [s * h, H.sheer(t), z] as V3, top: H.sheer(t) };
  };
  for (let i = 0; i < N; i++) {
    const a = section(i / N);
    const b = section((i + 1) / N);
    for (const s of [-1, 1]) {
      const out: V3 = [s, -0.3, 0];
      const quad = (p: V3, q: V3, r: V3, w: V3, c: RGBA, o: V3 = out) => g.quad(p, q, r, w, normalOf(p, q, r, o), [0, 0, 1, 0, 1, 1, 0, 1], c);
      quad(a.keel, b.keel, b.chine(s), a.chine(s), bottomColor, [s * 0.4, -1, 0]);
      quad(a.chine(s), b.chine(s), b.water(s), a.water(s), bottomColor);
      // costado: faixa no meio da altura
      const mid = (p: V3, q: V3): V3 => [p[0] + (q[0] - p[0]) * 0.45, p[1] + (q[1] - p[1]) * 0.45, p[2]];
      const mid2 = (p: V3, q: V3): V3 => [p[0] + (q[0] - p[0]) * 0.62, p[1] + (q[1] - p[1]) * 0.62, p[2]];
      quad(a.water(s), b.water(s), mid(b.water(s), b.rail(s)), mid(a.water(s), a.rail(s)), sideColor, [s, 0, 0]);
      quad(mid(a.water(s), a.rail(s)), mid(b.water(s), b.rail(s)), mid2(b.water(s), b.rail(s)), mid2(a.water(s), a.rail(s)), stripe, [s, 0, 0]);
      quad(mid2(a.water(s), a.rail(s)), mid2(b.water(s), b.rail(s)), b.rail(s), a.rail(s), sideColor, [s, 0, 0]);
      // borda (alheta) por dentro, até o convés
      const ai: V3 = [a.rail(s)[0] - s * 0.09, spec.deck, a.z];
      const bi: V3 = [b.rail(s)[0] - s * 0.09, spec.deck, b.z];
      quad(a.rail(s), b.rail(s), [bi[0], b.top, b.z], [ai[0], a.top, a.z], WHITE, [0, 1, 0]);
      quad([ai[0], a.top, a.z], [bi[0], b.top, b.z], bi, ai, spec.kind === "bote" ? METAL : WHITE, [-s, 0, 0]);
    }
    // convés (piso), entre as bordas internas
    const ya = spec.deck;
    const wa = Math.max(0.02, a.rail(1)[0] - 0.09);
    const wb = Math.max(0.02, b.rail(1)[0] - 0.09);
    const deckColor: RGBA = spec.kind === "pesca" ? TEAK : spec.kind === "bote" ? METAL : [0.86, 0.84, 0.78, 1];
    deck.quad([-wa, ya, a.z], [wa, ya, a.z], [wb, ya, b.z], [-wb, ya, b.z], [0, 1, 0], [0, 0, 1, 0, 1, 1, 0, 1], deckColor);
  }
  // espelho de popa
  const s0 = section(0);
  for (const s of [-1, 1]) {
    const out: V3 = [0, 0, -1];
    g.quad(s0.keel, s0.chine(s), s0.water(s), [0, 0.02, s0.z], normalOf(s0.keel, s0.chine(s), s0.water(s), out), [0, 0, 1, 0, 1, 1, 0, 1], bottomColor);
    g.quad([0, 0.02, s0.z], s0.water(s), s0.rail(s), [0, s0.top, s0.z], normalOf([0, 0.02, s0.z], s0.water(s), s0.rail(s), out), [0, 0, 1, 0, 1, 1, 0, 1], sideColor);
  }
  return H;
}

/** Motor de popa (preso no espelho), em pé, com a rabeta na água. */
function outboard(g: Geo, x: number, z: number, deck: number, big: boolean, color: RGBA): void {
  const s = big ? 1 : 0.6;
  g.box(x, deck + 0.05, z - 0.28 * s, 0.5 * s, 0.75 * s, 0.6 * s, 0, color);
  g.box(x, deck + 0.75 * s, z - 0.28 * s, 0.46 * s, 0.14 * s, 0.56 * s, 0, [0.2, 0.2, 0.22, 1]);
  g.box(x, -0.55 * s - 0.1, z - 0.32 * s, 0.14 * s, 0.75 * s + deck, 0.22 * s, 0, DARK);
  g.box(x, -0.62 * s - 0.1, z - 0.32 * s, 0.1 * s, 0.1 * s, 0.5 * s, 0, DARK);
}

function lanchaParts(body: Geo, glass: Geo, spec: BoatSpec, H: HullShape): void {
  const d = spec.deck;
  // console no meio, com para-brisa curvo (três vidros) e painel
  const cz = -0.3;
  body.box(0.45, d, cz, 1.0, 0.95, 0.9, 0, WHITE);
  body.box(0.45, d + 0.95, cz + 0.1, 1.0, 0.04, 0.7, 0, DARK);
  glass.quad([-0.08, d + 0.95, cz + 0.45], [0.98, d + 0.95, cz + 0.45], [0.98, d + 1.45, cz + 0.2], [-0.08, d + 1.45, cz + 0.2], [0, 0.45, 0.89], [0, 0, 1, 0, 1, 1, 0, 1]);
  glass.quad([-0.08, d + 0.95, cz + 0.45], [-0.08, d + 1.45, cz + 0.2], [-0.3, d + 1.4, cz - 0.15], [-0.3, d + 0.95, cz - 0.15], [-0.9, 0.3, 0.3], [0, 0, 1, 0, 1, 1, 0, 1]);
  glass.quad([0.98, d + 0.95, cz + 0.45], [1.2, d + 0.95, cz - 0.15], [1.2, d + 1.4, cz - 0.15], [0.98, d + 1.45, cz + 0.2], [0.9, 0.3, 0.3], [0, 0, 1, 0, 1, 1, 0, 1]);
  // volante
  body.prism(0.45, d + 0.95, cz - 0.42, 0.18, 0.05, 10, DARK);
  // bancos do piloto e do lado, e o sofá de popa
  for (const x of [0.45, -0.55]) {
    body.box(x, d, cz - 1.25, 0.6, 0.45, 0.55, 0, WHITE);
    body.box(x, d + 0.45, cz - 1.25, 0.62, 0.12, 0.58, 0, CUSHION);
    body.box(x, d + 0.45, cz - 1.55, 0.62, 0.55, 0.12, 0, CUSHION);
  }
  body.box(0, d, -spec.length / 2 + 0.85, spec.beam - 0.5, 0.42, 0.6, 0, WHITE);
  body.box(0, d + 0.42, -spec.length / 2 + 0.85, spec.beam - 0.55, 0.12, 0.62, 0, CUSHION);
  // solário na proa
  const pz = spec.length / 2 - 2;
  body.box(0, d, pz, H.half(0.7) * 1.4, 0.3, 1.6, 0, WHITE);
  body.box(0, d + 0.3, pz, H.half(0.7) * 1.35, 0.1, 1.55, 0, CUSHION);
  // corrimão de inox na proa
  for (const s of [-1, 1]) {
    const t0 = 0.62;
    const t1 = 0.95;
    const p0: V3 = [s * (H.half(t0) - 0.1), H.sheer(t0) + 0.35, -spec.length / 2 + t0 * spec.length];
    const p1: V3 = [s * (H.half(t1) - 0.04), H.sheer(t1) + 0.35, -spec.length / 2 + t1 * spec.length];
    body.beam(p0, p1, 0.035, METAL);
    body.beam([p0[0], H.sheer(t0), p0[2]], p0, 0.03, METAL);
  }
  // dois motores de popa
  for (const x of [-0.42, 0.42]) outboard(body, x, -spec.length / 2, d, true, [0.12, 0.12, 0.13, 1]);
}

function pescaParts(body: Geo, glass: Geo, spec: BoatSpec, H: HullShape, hull: RGBA): void {
  const d = spec.deck;
  const L = spec.length;
  // casaria na frente do meio, de madeira pintada, com janelas
  const cz = L * 0.08;
  const cw = spec.beam - 0.9;
  const ch = 1.9;
  const cd = 2.6;
  body.box(0, d, cz, cw, ch, cd, 0, WHITE);
  body.box(0, d + ch, cz, cw + 0.25, 0.1, cd + 0.3, 0, hull);
  for (const s of [-1, 1]) {
    glass.quad([s * (cw / 2 + 0.01), d + 1.05, cz - 0.9], [s * (cw / 2 + 0.01), d + 1.05, cz + 0.9], [s * (cw / 2 + 0.01), d + 1.6, cz + 0.9], [s * (cw / 2 + 0.01), d + 1.6, cz - 0.9], [s, 0, 0], [0, 0, 1, 0, 1, 1, 0, 1]);
  }
  glass.quad([-cw / 2 + 0.2, d + 1.05, cz + cd / 2 + 0.01], [cw / 2 - 0.2, d + 1.05, cz + cd / 2 + 0.01], [cw / 2 - 0.2, d + 1.6, cz + cd / 2 + 0.01], [-cw / 2 + 0.2, d + 1.6, cz + cd / 2 + 0.01], [0, 0, 1], [0, 0, 1, 0, 1, 1, 0, 1]);
  // porta de trás
  body.box(0, d, cz - cd / 2 - 0.01, 0.7, 1.6, 0.02, 0, [0.3, 0.2, 0.12, 1]);
  // mastro, verga e tangones (abertos dos lados)
  const mz = cz + cd / 2 + 0.6;
  body.prism(0, d, mz, 0.07, 5.2, 8, [0.5, 0.36, 0.2, 1]);
  body.beam([0, d + 3.6, mz], [0, d + 2.2, -L * 0.3], 0.05, [0.5, 0.36, 0.2, 1]);
  for (const s of [-1, 1]) body.beam([s * 0.15, d + 4.6, mz], [s * (spec.beam / 2 + 3.4), d + 1.4, mz - 1.2], 0.045, [0.5, 0.36, 0.2, 1]);
  // rede amontoada na popa, caixas de peixe e pneus de defensa
  body.box(0.3, d, -L * 0.32, 1.6, 0.4, 1.5, 0.2, [0.22, 0.42, 0.3, 1]);
  body.box(-0.7, d, -L * 0.36, 0.6, 0.35, 0.45, 0, [0.12, 0.35, 0.65, 1]);
  body.box(-0.7, d + 0.35, -L * 0.36, 0.6, 0.35, 0.45, 0.1, [0.88, 0.32, 0.12, 1]);
  for (const s of [-1, 1]) {
    for (const t of [0.3, 0.45, 0.6]) {
      const z = -L / 2 + t * L;
      body.prism(s * (H.half(t) + 0.12), H.sheer(t) - 0.75, z, 0.28, 0.2, 10, DARK);
    }
  }
  // luzes de navegação no teto da casaria
  body.box(-cw / 2 - 0.05, d + ch - 0.25, cz + cd / 2 - 0.2, 0.1, 0.15, 0.15, 0, [0.9, 0.08, 0.06, 1]);
  body.box(cw / 2 + 0.05, d + ch - 0.25, cz + cd / 2 - 0.2, 0.1, 0.15, 0.15, 0, [0.1, 0.75, 0.2, 1]);
}

function boteParts(body: Geo, spec: BoatSpec, H: HullShape): void {
  const d = spec.deck;
  // dois bancos de lado a lado
  for (const t of [0.32, 0.62]) {
    const z = -spec.length / 2 + t * spec.length;
    body.box(0, d + 0.25, z, H.half(t) * 2 - 0.15, 0.05, 0.32, 0, [0.6, 0.62, 0.64, 1]);
  }
  outboard(body, 0, -spec.length / 2, d, false, [0.85, 0.85, 0.86, 1]);
  // cana do motor
  body.beam([0, d + 0.6, -spec.length / 2 + 0.05], [0.1, d + 0.55, -spec.length / 2 + 0.75], 0.03, DARK);
}

/**
 * Esteira: espuma branca atrás da popa e dois rastros abrindo em V. Os
 * vértices são postos no mundo a cada quadro, em cima da onda (v0.24.0: antes
 * era uma placa reta presa ao barco; a onda a cobria e ela aparecia como uma
 * laje cinza embaixo d'água).
 */
interface Wake {
  mesh: Mesh;
  /** Põe a esteira atrás do barco, na superfície; `stretch` alonga o rastro (mais rápido, mais comprido). */
  place(s: BoatState, stretch: number): void;
}

function wakeMesh(scene: Scene, name: string, spec: BoatSpec): Wake {
  const local: number[] = []; // x, z de cada vértice, no barco
  const colors: number[] = [];
  const indices: number[] = [];
  const vert = (x: number, z: number, a: number): number => {
    local.push(x, z);
    colors.push(1, 1, 1, Math.max(0, Math.min(1, a)));
    return local.length / 2 - 1;
  };
  const strip = (rows: Array<Array<[number, number, number]>>) => {
    const ids = rows.map((r) => r.map(([x, z, a]) => vert(x, z, a)));
    for (let i = 0; i + 1 < ids.length; i++) {
      const r0 = ids[i]!;
      const r1 = ids[i + 1]!;
      for (let j = 0; j + 1 < r0.length; j++) indices.push(r0[j]!, r0[j + 1]!, r1[j + 1]!, r0[j]!, r1[j + 1]!, r1[j]!);
    }
  };
  const stern = -spec.length / 2;
  // rastros em V: borda de fora com espuma quebrada (some e volta), apagando no fim
  const len = spec.length * 3.4;
  const n = 16;
  for (const side of [-1, 1]) {
    const rows: Array<Array<[number, number, number]>> = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const z = stern - t * len;
      const w = spec.beam * (0.45 + t * 1.9);
      const a = (1 - t) ** 1.3 * (0.72 + 0.28 * Math.sin(i * 2.3 + side * 1.7));
      const inner = w * 0.6;
      const xs: Array<[number, number]> = [
        [w * 1.06, 0],
        [w * 0.9, a],
        [inner, 0],
      ];
      rows.push(xs.map(([x, al]) => [side * x, z, al] as [number, number, number]));
    }
    // a ordem dos vértices muda de lado: a face fica sempre para cima
    if (side < 0) for (const r of rows) r.reverse();
    strip(rows);
  }
  // espuma da popa: mais branca junto do motor, abrindo e apagando atrás
  const wash = spec.length * 1.4;
  const bw = spec.beam * 0.42;
  const rows: Array<Array<[number, number, number]>> = [];
  for (let i = 0; i <= 6; i++) {
    const t = i / 6;
    const z = stern + 0.2 - t * wash;
    const w = bw * (1 + t * 0.9);
    const c = 0.95 * (1 - t) ** 1.6;
    rows.push([
      [-w, z, c * 0.1],
      [-w * 0.4, z, c * (0.85 + 0.15 * Math.sin(i * 1.9))],
      [w * 0.4, z, c * (0.85 + 0.15 * Math.cos(i * 2.2))],
      [w, z, c * 0.1],
    ]);
  }
  strip(rows);

  const count = local.length / 2;
  const positions = new Float32Array(count * 3);
  // textura em metros (um ladrilho a cada 3 m)
  const uvs: number[] = [];
  for (let i = 0; i < count; i++) uvs.push(local[i * 2]! / 3, local[i * 2 + 1]! / 3);
  const normals: number[] = [];
  for (let i = 0; i < count; i++) normals.push(0, 1, 0);
  const vd = new VertexData();
  vd.positions = positions;
  vd.colors = colors;
  vd.indices = indices;
  vd.normals = normals;
  vd.uvs = uvs;
  const m = new Mesh(name, scene);
  vd.applyToMesh(m, true);
  m.hasVertexAlpha = true;
  m.isPickable = false;
  // os vértices andam pelo mundo: a caixa é refeita a cada quadro (recorte e distância)
  m.addLODLevel(BOAT_DRAW_FAR, null);
  return {
    mesh: m,
    place(s, stretch) {
      const c = Math.cos(s.yaw);
      const sn = Math.sin(s.yaw);
      for (let i = 0; i < count; i++) {
        const lx = local[i * 2]!;
        // só o que fica atrás da popa estica
        const lz0 = local[i * 2 + 1]!;
        const lz = lz0 < stern ? stern + (lz0 - stern) * stretch : lz0;
        const x = s.x + lx * c + lz * sn;
        const z = s.z - lx * sn + lz * c;
        const y = seaSurfaceAt(x, z);
        positions[i * 3] = x;
        positions[i * 3 + 1] = (Number.isFinite(y) ? y : WATER_Y) + 0.05;
        positions[i * 3 + 2] = z;
      }
      m.updateVerticesData(VertexBuffer.PositionKind, positions);
      m.refreshBoundingInfo();
    },
  };
}

export function buildBoat(scene: Scene, spec: BoatSpec, hull: [number, number, number]): BoatModel {
  const id = `${spec.id}-${serial++}`;
  const mats = materials(scene);
  const hullColor: RGBA = [hull[0], hull[1], hull[2], 1];
  const shell = new Geo();
  const deck = new Geo();
  const body = new Geo();
  const glass = new Geo();
  const H = buildHull(shell, deck, spec, hullColor);
  if (spec.kind === "lancha") lanchaParts(body, glass, spec, H);
  else if (spec.kind === "pesca") pescaParts(body, glass, spec, H, hullColor);
  else boteParts(body, spec, H);
  const root = new TransformNode(`barco-${id}`, scene);
  const meshes: Mesh[] = [];
  const add = (g: Geo, name: string, mat: PBRMaterial, colors: boolean): Mesh | null => {
    const m = g.toMesh(`barco-${name}-${id}`, scene, colors);
    if (!m) return null;
    m.material = mat;
    m.parent = root;
    m.isPickable = false;
    // longe da câmera não desenha (como a marina): sem isso, os onze barcos
    // custavam umas 80 chamadas de desenho a mais até do outro lado do mapa
    m.addLODLevel(BOAT_DRAW_FAR, null);
    meshes.push(m);
    return m;
  };
  add(shell, "casco", spec.kind === "pesca" ? mats.matte : mats.paint, true);
  add(deck, "conves", mats.matte, true);
  add(body, "pecas", spec.kind === "pesca" ? mats.matte : mats.paint, true);
  const glassMesh = add(glass, "vidro", mats.glass, false);
  if (glassMesh) meshes.splice(meshes.indexOf(glassMesh), 1);
  // a esteira fica fora do casco: só gira com o barco (não inclina com a onda)
  const esteira = wakeMesh(scene, `barco-esteira-${id}`, spec);
  const wake = esteira.mesh;
  wake.material = mats.foam;
  wake.setEnabled(false);
  let visible = true;
  return {
    root,
    meshes,
    update(_dt, s) {
      const v = boatSpeed(s);
      const on = visible && s.u > 1.2;
      wake.setEnabled(on);
      if (!on) return;
      wake.visibility = Math.min(1, (v - 1.2) / 6);
      // mais rápido, rastro mais comprido
      esteira.place(s, 0.5 + Math.min(1, v / spec.top) * 0.8);
    },
    setVisible(on) {
      visible = on;
      root.setEnabled(on);
      if (!on) wake.setEnabled(false);
    },
    dispose() {
      wake.dispose();
      root.dispose(false, false);
    },
  };
}

/**
 * Onde o piloto senta, no referencial do barco (x para a direita, z para a
 * proa; y é o assento). Barco de pesca: dentro da casaria (não aparece).
 */
export function pilotSeat(spec: BoatSpec): { x: number; y: number; z: number } | null {
  const d = spec.deck;
  if (spec.kind === "lancha") return { x: 0.45, y: d + 0.57, z: -0.3 - 1.2 };
  if (spec.kind === "bote") return { x: 0, y: d + 0.3, z: -spec.length / 2 + 0.32 * spec.length - 0.1 };
  return null;
}
