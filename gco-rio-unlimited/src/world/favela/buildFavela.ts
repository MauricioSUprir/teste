import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { VertexBuffer } from "@babylonjs/core/Buffers/buffer";
import { Constants } from "@babylonjs/core/Engines/constants";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Material } from "@babylonjs/core/Materials/material";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import { type Rng, createRng, smoothstep } from "../../core/math";
import { addWet } from "../../render/weatherMaterials";
import type { OrlaKit } from "../orla/kit";
import { ORLA_HALF_LENGTH } from "../orla/layout";
import { STREET_LIGHT_INTENSITY } from "../orla/props";
import { glowTexture } from "../orla/textures";
import { FAVELA, type FavelaLayout, type FavelaPath, type FavelaPathKind, type FavelaSide } from "./layout";
import { Geo, type RGBA, type V3 } from "./geo";
import { DOOR_BAY, HOUSE_MODULE, type HouseFinish, PLAIN_UV, houseTextures } from "./textures";
import { TERRAIN_GRID, terrainNormal } from "./terrain";

/** Cores de tinta das casas (sRGB): tons claros e gastos de sol. */
const PAINT = ["#F2D7A6", "#E8B4A0", "#A8D5C2", "#F4E285", "#B9D3EA", "#E7A1A1", "#D9E8B0", "#F0C38E", "#C9B8E0", "#EDEAE2"].map((h) => {
  const c = Color3.FromHexString(h).toLinearSpace();
  return [c.r, c.g, c.b, 1] as RGBA;
});
const DOORS: RGBA[] = [[0.07, 0.07, 0.08, 1], [0.2, 0.08, 0.04, 1], [0.05, 0.12, 0.26, 1], [0.05, 0.16, 0.08, 1], [0.26, 0.13, 0.06, 1], [0.72, 0.72, 0.7, 1], [0.5, 0.1, 0.06, 1]];
const TANK_BLUE: RGBA = [0.05, 0.2, 0.55, 1];
const TANK_OLD: RGBA = [0.42, 0.42, 0.4, 1];
const RUST: RGBA = [0.22, 0.1, 0.05, 1];
const WIRE: RGBA = [0.03, 0.03, 0.03, 1];
/** Verde do morro (igual ao da malha grossa, para a emenda não aparecer). */
export const HILL_TINT: RGBA = [0.55, 0.95, 0.5, 1];
const DIRT: RGBA = [0.74, 0.58, 0.42, 1];
/** Quanto o piso de cada tipo de caminho fica acima do eixo calculado. */
const PATH_LIFT: Record<FavelaPathKind, number> = { rua: 0.06, entrada: 0.07, ladeira: 0.075, beco: 0.08 };
const PRIORITY: Record<FavelaPathKind, number> = { rua: 3, entrada: 2, ladeira: 1, beco: 0 };

export interface BuiltFavela {
  /** Postes (para testes e depuração). */
  poles: number;
  houses: number;
  farHouses: number;
}

/**
 * Monta as comunidades a partir do layout: terreno detalhado (com colisão),
 * ruas, ladeiras e escadarias, casas com laje, puxadinho, caixa d'água, porta
 * e calçadinha, postes com fiação e luz, e casinhas espalhadas pelos morros em
 * volta (só de enfeite, sem colisão). Tudo mesclado por material e por lado.
 */
export function buildFavela(kit: OrlaKit, fav: FavelaLayout, terrainMat: Material): BuiltFavela {
  const { scene, textures, collision } = kit;
  const size = kit.high ? 1024 : 512;
  const detail = kit.high ? new Texture(textures.url("reboco_detalhe.webp"), scene, { gammaSpace: false }) : null;
  if (detail) {
    detail.uScale = 6;
    detail.vScale = 3;
  }
  const houseMats = new Map<HouseFinish, PBRMaterial>();
  for (const finish of ["reboco", "tijolo"] as const) {
    const t = houseTextures(scene, finish, size, finish === "reboco" ? 71 : 83);
    const m = new PBRMaterial(`casas-${finish}`, scene);
    m.albedoTexture = t.albedo;
    m.metallicTexture = t.metalRough;
    m.useRoughnessFromMetallicTextureGreen = true;
    m.useMetallnessFromMetallicTextureBlue = true;
    m.useRoughnessFromMetallicTextureAlpha = false;
    m.metallic = 1;
    m.roughness = 1;
    m.bumpTexture = t.normal;
    t.normal.level = 0.9;
    m.invertNormalMapX = true;
    m.emissiveTexture = t.emissive;
    m.emissiveColor = Color3.White();
    m.emissiveIntensity = 0;
    m.environmentIntensity = 0.8;
    if (detail) {
      m.detailMap.texture = detail;
      m.detailMap.isEnabled = true;
      m.detailMap.diffuseBlendLevel = 0.3;
      m.detailMap.roughnessBlendLevel = 0.25;
      m.detailMap.bumpLevel = 0.7;
    }
    addWet(m, { darken: 0.78, vertical: 0.6 });
    houseMats.set(finish, m);
  }
  const matSlab = textures.surface("concreto", { tile: 3, env: 0.35, tint: new Color3(0.78, 0.77, 0.74) });
  addWet(matSlab, { puddles: 0.6, darken: 0.65 });
  const matAsphalt = textures.surface("asfalto", { tile: 7, env: 0.3, tint: new Color3(0.86, 0.85, 0.83) });
  addWet(matAsphalt, { puddles: 1, darken: 0.55 });
  const matConcrete = textures.surface("concreto", { tile: 2.2, env: 0.35, tint: new Color3(0.9, 0.88, 0.85) });
  addWet(matConcrete, { puddles: 0.7, darken: 0.6 });
  const plain = (name: string, roughness: number, metallic = 0) => {
    const m = kit.pbr(name, Color3.White(), roughness);
    m.metallic = metallic;
    return m;
  };
  const matTank = plain("caixas-dagua", 0.42);
  const matDoor = plain("portas", 0.45, 0.6);
  const matIron = plain("ferro-fios", 0.65, 0.3);
  const matPole = kit.pbr("postes-favela", new Color3(0.52, 0.52, 0.5), 0.85);
  const matLamp = kit.pbr("lampadas-favela", new Color3(1, 0.95, 0.85), 0.35);
  matLamp.emissiveColor = new Color3(1, 0.7, 0.4);
  matLamp.emissiveIntensity = 0.05;
  const emissive = [...houseMats.values()];
  kit.lightingHooks.push((day) => {
    const night = Math.max(0, 1 - day * 1.6);
    for (const m of emissive) m.emissiveIntensity = night * 1.7;
    matLamp.emissiveIntensity = 0.05 + night * 6;
  });

  const out: BuiltFavela = { poles: 0, houses: 0, farHouses: 0 };
  const pools: LightPool[] = [];
  const add = (g: Geo, name: string, mat: Material, colors: boolean, opts: { cast?: boolean; collide?: boolean; visible?: boolean } = {}): Mesh | null => {
    const m = g.toMesh(name, scene, colors);
    if (!m) return null;
    m.material = mat;
    kit.register(m, { cast: opts.cast });
    if (opts.collide) collision.addMesh(m);
    if (opts.visible === false) m.isVisible = false;
    return m;
  };

  fav.sides.forEach((side, si) => {
    const rng = createRng(kit.layout.seed + 4000 + si * 17);
    const tag = side.side < 0 ? "oeste" : "leste";
    const g = {
      reboco: new Geo(),
      tijolo: new Geo(),
      slab: new Geo(),
      tank: new Geo(),
      door: new Geo(),
      iron: new Geo(),
      pole: new Geo(),
      lamp: new Geo(),
      asphalt: new Geo(),
      concrete: new Geo(),
      floor: new Geo(),
      terrain: new Geo(),
    };
    buildTerrain(g.terrain, fav, si);
    buildPaths(side, g, rng);
    out.houses += buildHouses(kit, side, g, rng);
    out.poles += buildPoles(kit, fav, side, g, rng, pools);

    add(g.terrain, `favela-terreno-${tag}`, terrainMat, true, { collide: true });
    add(g.reboco, `favela-casas-reboco-${tag}`, houseMats.get("reboco")!, true, { cast: true });
    add(g.tijolo, `favela-casas-tijolo-${tag}`, houseMats.get("tijolo")!, true, { cast: true });
    add(g.slab, `favela-lajes-${tag}`, matSlab, false, { cast: true });
    add(g.tank, `favela-caixas-${tag}`, matTank, true, { cast: true });
    add(g.door, `favela-portas-${tag}`, matDoor, true);
    add(g.iron, `favela-ferro-${tag}`, matIron, true);
    add(g.pole, `favela-postes-${tag}`, matPole, false, { cast: true });
    add(g.lamp, `favela-lampadas-${tag}`, matLamp, false);
    add(g.asphalt, `favela-ruas-${tag}`, matAsphalt, false);
    add(g.concrete, `favela-cimento-${tag}`, matConcrete, false);
    // piso de colisão dos caminhos (rampa lisa; a escadaria é só visual)
    add(g.floor, `favela-piso-${tag}`, matConcrete, false, { collide: true, visible: false });
  });

  out.farHouses = buildFarHouses(kit, fav, houseMats, matTank);
  buildLightPools(kit, fav, pools);
  return out;
}

// ---------------------------------------------------------------------------
// Brilho pintado no chão sob os postes (onde não há luz de verdade)

/**
 * Poça de luz de cada poste, uma malha que acompanha o morro (o chão aqui é
 * inclinado: um quadrado plano ficaria enterrado ou flutuando). Aparece só à
 * noite e some onde a luz de verdade já ilumina, como na cidade; no perfil
 * Baixo (sem luzes de verdade) é ela que mostra a rua à noite.
 */
function buildLightPools(kit: OrlaKit, fav: FavelaLayout, pools: readonly LightPool[]): void {
  if (!pools.length) return;
  const { scene } = kit;
  const N = 7;
  const R = 6.5;
  const g = new Geo();
  for (const p of pools) {
    const base = g.positions.length / 3;
    for (let k = 0; k < N; k++) {
      for (let i = 0; i < N; i++) {
        const u = i / (N - 1);
        const v = k / (N - 1);
        const x = p.x + (u * 2 - 1) * R;
        const z = p.z + (v * 2 - 1) * R;
        g.vertex([x, fav.surface(x, z) + 0.09, z], [0, 1, 0], u, v, [1, 1, 1, 1]);
      }
    }
    for (let k = 0; k + 1 < N; k++) {
      for (let i = 0; i + 1 < N; i++) {
        const a = base + k * N + i;
        g.indices.push(a, a + 1, a + N, a + 1, a + N + 1, a + N);
      }
    }
  }
  const mesh = g.toMesh("favela-luz-postes", scene, true);
  if (!mesh) return;
  const mat = new StandardMaterial("favela-luz-postes", scene);
  mat.diffuseTexture = glowTexture(scene);
  mat.diffuseTexture.hasAlpha = true;
  mat.useAlphaFromDiffuseTexture = true;
  mat.emissiveColor = new Color3(1, 0.72, 0.42);
  mat.disableLighting = true;
  mat.alphaMode = Constants.ALPHA_ADD;
  mat.alpha = 0;
  mat.zOffset = -3;
  mat.zOffsetUnits = -6;
  mat.backFaceCulling = true;
  mesh.material = mat;
  mesh.hasVertexAlpha = true;
  mesh.isPickable = false;
  mesh.isVisible = false;
  kit.register(mesh, { receive: false });
  // alfa por poste (no alfa da cor dos vértices): some onde há luz de verdade
  const colors = Float32Array.from(mesh.getVerticesData(VertexBuffer.ColorKind)!);
  mesh.setVerticesData(VertexBuffer.ColorKind, colors, true); // atualizável (o alfa muda)
  const per = N * N;
  let night = 0;
  kit.lightingHooks.push((day) => {
    night = Math.max(0, 1 - day * 1.6);
    mat.alpha = night * 0.7;
    mesh.isVisible = night > 0.02;
  });
  kit.updaters.push(() => {
    if (!kit.cityLights.real || night <= 0.02) return;
    let changed = false;
    for (let i = 0; i < pools.length; i++) {
      const a = 1 - kit.cityLights.weight(pools[i]!.light);
      const at = (i * per) * 4 + 3;
      if (Math.abs(colors[at]! - a) > 0.02 || (a === 0) !== (colors[at] === 0)) {
        for (let j = 0; j < per; j++) colors[(i * per + j) * 4 + 3] = a;
        changed = true;
      }
    }
    if (changed) mesh.updateVerticesData(VertexBuffer.ColorKind, colors);
  });
}

// ---------------------------------------------------------------------------
// Terreno detalhado (2,5 m), com a borda presa na malha grossa do morro

function buildTerrain(g: Geo, fav: FavelaLayout, si: number): void {
  const r = fav.rects[si]!;
  const S = TERRAIN_GRID.fine;
  const C = TERRAIN_GRID.step;
  const nx = Math.round((r.x1 - r.x0) / S);
  const nz = Math.round((r.z1 - r.z0) / S);
  const L = ORLA_HALF_LENGTH;
  // vértices da borda: interpolados entre os da malha grossa (sem frestas)
  const coarseH = (x: number, z: number) => fav.height(x, z);
  const coarseN = (x: number, z: number) => terrainNormal(fav.height, x, z, C);
  const onEdge = (i: number, k: number) => i === 0 || k === 0 || i === nx || k === nz;
  const lerpEdge = <T>(x: number, z: number, f: (x: number, z: number) => T, mix: (a: T, b: T, t: number) => T): T => {
    const ax = TERRAIN_GRID.x0 + Math.floor((x - TERRAIN_GRID.x0) / C + 1e-6) * C;
    const az = TERRAIN_GRID.z0 + Math.floor((z - TERRAIN_GRID.z0) / C + 1e-6) * C;
    if (Math.abs(x - ax) < 1e-6) return Math.abs(z - az) < 1e-6 ? f(x, z) : mix(f(x, az), f(x, az + C), (z - az) / C);
    return mix(f(ax, z), f(ax + C, z), (x - ax) / C);
  };
  const base = g.vertexCount;
  const row = nx + 1;
  // alturas primeiro: as normais de dentro saem dos vizinhos da própria grade
  const hs = new Float32Array(row * (nz + 1));
  for (let k = 0; k <= nz; k++) {
    for (let i = 0; i <= nx; i++) {
      const x = r.x0 + i * S;
      const z = r.z0 + k * S;
      hs[k * row + i] = onEdge(i, k) ? lerpEdge(x, z, coarseH, (a, b, t) => a + (b - a) * t) : fav.height(x, z);
    }
  }
  for (let k = 0; k <= nz; k++) {
    for (let i = 0; i <= nx; i++) {
      const x = r.x0 + i * S;
      const z = r.z0 + k * S;
      const y = hs[k * row + i]!;
      let n: V3;
      if (onEdge(i, k)) {
        n = lerpEdge(x, z, coarseN, (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t] as V3);
      } else {
        const dx = (hs[k * row + i + 1]! - hs[k * row + i - 1]!) / (2 * S);
        const dz = (hs[(k + 1) * row + i]! - hs[(k - 1) * row + i]!) / (2 * S);
        const l = Math.hypot(dx, 1, dz);
        n = [-dx / l, 1 / l, -dz / l];
      }
      // terra batida entre as casas; verde no alto e nas bordas (igual ao morro)
      const u = Math.abs(x) - L;
      const edge = Math.min(FAVELA.u1 - u, z - FAVELA.z0, FAVELA.z1 - z);
      const green = Math.max(smoothstep(150, 214, u), 1 - smoothstep(2, FAVELA.blend, edge), onEdge(i, k) ? 1 : 0);
      const c: RGBA = [DIRT[0] + (HILL_TINT[0] - DIRT[0]) * green, DIRT[1] + (HILL_TINT[1] - DIRT[1]) * green, DIRT[2] + (HILL_TINT[2] - DIRT[2]) * green, 1];
      g.vertex([x, y, z], n, x, z, c);
    }
  }
  for (let k = 0; k < nz; k++) {
    for (let i = 0; i < nx; i++) {
      const a = base + k * row + i;
      // (i,k), (i+1,k), (i,k+1) é a ordem da face de cima no Babylon
      g.indices.push(a, a + 1, a + row, a + 1, a + row + 1, a + row);
    }
  }
}

// ---------------------------------------------------------------------------
// Caminhos: ruas e ladeiras (piso liso) e becos (escadaria)

type Pt = { x: number; z: number; h: number };

/** Corta `d` metros do começo de uma polilinha. */
function trimStart(pts: Pt[], d: number): Pt[] {
  let left = d;
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i]!;
    const b = pts[i + 1]!;
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    if (len >= left) {
      const t = left / len;
      return [{ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, h: a.h + (b.h - a.h) * t }, ...pts.slice(i + 1)];
    }
    left -= len;
  }
  return pts.slice(-1);
}

function distToPath(p: FavelaPath, x: number, z: number): number {
  let best = Infinity;
  for (let i = 0; i + 1 < p.pts.length; i++) {
    const [ax, az] = p.pts[i]!;
    const [bx, bz] = p.pts[i + 1]!;
    const dx = bx - ax;
    const dz = bz - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    best = Math.min(best, Math.hypot(x - (ax + dx * t), z - (az + dz * t)));
  }
  return best;
}

function buildPaths(side: FavelaSide, g: Record<"asphalt" | "concrete" | "floor", Geo>, rng: Rng): void {
  for (const p of side.paths) {
    let pts: Pt[] = p.pts.map(([x, z], i) => ({ x, z, h: p.heights[i]! + PATH_LIFT[p.kind] }));
    // a ponta que chega noutro caminho mais largo para na borda dele (o piso
    // dele cobre o encontro; sem isso um ficaria por cima do outro)
    const cut = (end: Pt): number => {
      let d = 0;
      for (const o of side.paths) {
        if (o === p || PRIORITY[o.kind] <= PRIORITY[p.kind]) continue;
        if (distToPath(o, end.x, end.z) < 1.2) d = Math.max(d, o.width / 2 + 0.05);
      }
      return d;
    };
    const c0 = cut(pts[0]!);
    const c1 = cut(pts[pts.length - 1]!);
    if (c0 > 0) pts = trimStart(pts, c0);
    if (c1 > 0) pts = trimStart([...pts].reverse(), c1).reverse();
    if (pts.length < 2) continue;
    const hw = p.width / 2;
    const top = p.kind === "rua" || p.kind === "entrada" ? g.asphalt : g.concrete;
    if (p.kind === "beco") stairs(g.concrete, pts, hw, rng);
    else ribbon(top, g.concrete, pts, hw);
    // colisão: rampa lisa na mesma largura
    ribbon(g.floor, null, pts, hw);
  }
}

/** Seções transversais (ponto esquerdo e direito) de uma polilinha. */
function sections(pts: Pt[], hw: number): Array<{ l: V3; r: V3; px: number; pz: number; v: number }> {
  let v = 0;
  return pts.map((p, i) => {
    const a = pts[Math.max(0, i - 1)]!;
    const b = pts[Math.min(pts.length - 1, i + 1)]!;
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const len = Math.hypot(dx, dz) || 1;
    // perpendicular à direita de quem anda no sentido da polilinha
    const px = dz / len;
    const pz = -dx / len;
    if (i > 0) v += Math.hypot(p.x - pts[i - 1]!.x, p.z - pts[i - 1]!.z);
    return { l: [p.x - px * hw, p.h, p.z - pz * hw] as V3, r: [p.x + px * hw, p.h, p.z + pz * hw] as V3, px, pz, v };
  });
}

function faceNormal(a: V3, b: V3, c: V3): V3 {
  const ux = b[0] - a[0];
  const uy = b[1] - a[1];
  const uz = b[2] - a[2];
  const vx = c[0] - a[0];
  const vy = c[1] - a[1];
  const vz = c[2] - a[2];
  let n: V3 = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
  if (n[1] < 0) n = [-n[0], -n[1], -n[2]];
  const l = Math.hypot(n[0], n[1], n[2]) || 1;
  return [n[0] / l, n[1] / l, n[2] / l];
}

const down = (p: V3, d: number): V3 => [p[0], p[1] - d, p[2]];
const SKIRT = 1.1;

/** Piso liso ao longo da polilinha, com bordas descendo até a terra. */
function ribbon(top: Geo, skirt: Geo | null, pts: Pt[], hw: number): void {
  const s = sections(pts, hw);
  for (let i = 0; i + 1 < s.length; i++) {
    const a = s[i]!;
    const b = s[i + 1]!;
    top.quad(a.l, a.r, b.r, b.l, faceNormal(a.l, a.r, b.l), [-hw, a.v, hw, a.v, hw, b.v, -hw, b.v]);
    if (!skirt) continue;
    const nl: V3 = [-(a.px + b.px) / 2, 0, -(a.pz + b.pz) / 2];
    const nr: V3 = [-nl[0], 0, -nl[2]];
    skirt.quad(a.l, b.l, down(b.l, SKIRT), down(a.l, SKIRT), nl, [a.v, a.l[1], b.v, b.l[1], b.v, b.l[1] - SKIRT, a.v, a.l[1] - SKIRT]);
    skirt.quad(a.r, b.r, down(b.r, SKIRT), down(a.r, SKIRT), nr, [a.v, a.r[1], b.v, b.r[1], b.v, b.r[1] - SKIRT, a.v, a.r[1] - SKIRT]);
  }
}

/** Escadaria de beco: degraus de ~17 cm onde a rampa é forte, rampa onde é suave. */
function stairs(geo: Geo, pts: Pt[], hw: number, rng: Rng): void {
  const riserTarget = rng.range(0.15, 0.19);
  let prevY = pts[0]!.h;
  let v = 0;
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i]!;
    const b = pts[i + 1]!;
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const len = Math.hypot(dx, dz) || 1;
    const fx = dx / len;
    const fz = dz / len;
    const px = fz;
    const pz = -fx;
    const at = (s: number, lat: number, y: number): V3 => [a.x + fx * s + px * lat, y, a.z + fz * s + pz * lat];
    const rise = b.h - a.h;
    const n = Math.abs(rise) / len < 0.08 ? 0 : Math.max(1, Math.round(Math.abs(rise) / riserTarget));
    const riser = (s: number, y0: number, y1: number) => {
      if (Math.abs(y1 - y0) < 0.005) return;
      // o espelho do degrau olha para quem vem de baixo
      const up = y1 > y0;
      const nrm: V3 = up ? [-fx, 0, -fz] : [fx, 0, fz];
      const lo = Math.min(y0, y1);
      const hi = Math.max(y0, y1);
      geo.quad(at(s, -hw, lo), at(s, hw, lo), at(s, hw, hi), at(s, -hw, hi), nrm, [-hw, lo, hw, lo, hw, hi, -hw, hi]);
    };
    const sideWalls = (s0: number, s1: number, y0: number, y1: number) => {
      for (const sgn of [-1, 1]) {
        const nrm: V3 = [px * sgn, 0, pz * sgn];
        geo.quad(at(s0, sgn * hw, y0), at(s1, sgn * hw, y1), at(s1, sgn * hw, y1 - SKIRT), at(s0, sgn * hw, y0 - SKIRT), nrm, [v + s0, y0, v + s1, y1, v + s1, y1 - SKIRT, v + s0, y0 - SKIRT]);
      }
    };
    if (n === 0) {
      riser(0, prevY, a.h);
      const p0 = at(0, -hw, a.h);
      const p1 = at(0, hw, a.h);
      const p2 = at(len, hw, b.h);
      const p3 = at(len, -hw, b.h);
      geo.quad(p0, p1, p2, p3, faceNormal(p0, p1, p3), [-hw, v, hw, v, hw, v + len, -hw, v + len]);
      sideWalls(0, len, a.h, b.h);
      prevY = b.h;
    } else {
      for (let k = 0; k < n; k++) {
        const s0 = (len * k) / n;
        const s1 = (len * (k + 1)) / n;
        const y = a.h + (rise * (k + 0.5)) / n;
        riser(s0, prevY, y);
        geo.quad(at(s0, -hw, y), at(s0, hw, y), at(s1, hw, y), at(s1, -hw, y), [0, 1, 0], [-hw, v + s0, hw, v + s0, hw, v + s1, -hw, v + s1]);
        sideWalls(s0, s1, y, y);
        prevY = y;
      }
    }
    v += len;
  }
  // último degrau até o fim (onde o beco encontra a rua)
  const a = pts[pts.length - 2]!;
  const b = pts[pts.length - 1]!;
  const len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
  const fx = (b.x - a.x) / len;
  const fz = (b.z - a.z) / len;
  if (Math.abs(b.h - prevY) > 0.005) {
    const up = b.h > prevY;
    const lo = Math.min(prevY, b.h);
    const hi = Math.max(prevY, b.h);
    const px = fz;
    const pz = -fx;
    geo.quad([b.x - px * hw, lo, b.z - pz * hw], [b.x + px * hw, lo, b.z + pz * hw], [b.x + px * hw, hi, b.z + pz * hw], [b.x - px * hw, hi, b.z - pz * hw], up ? [-fx, 0, -fz] : [fx, 0, fz], [-hw, lo, hw, lo, hw, hi, -hw, hi]);
  }
}

// ---------------------------------------------------------------------------
// Casas

/**
 * Paredes de uma caixa de casa com a fachada em módulos: cada face tem um
 * número inteiro de vãos (as quinas caem entre janelas) e os andares batem
 * com o piso `ref` em todas as faces. Devolve o centro da porta (na frente).
 */
function houseWalls(geo: Geo, x: number, z: number, w: number, d: number, yaw: number, y0: number, y1: number, ref: number, color: RGBA, rng: Rng): { x: number; z: number } {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  const X = [c, -s] as const;
  const Z = [s, c] as const;
  let door = { x, z };
  const faces: Array<[number, number, number, number]> = [
    [0, 1, w, d],
    [0, -1, w, d],
    [1, 0, d, w],
    [-1, 0, d, w],
  ];
  faces.forEach(([lx, lz, width, depth], fi) => {
    const nx = X[0] * lx + Z[0] * lz;
    const nz = X[1] * lx + Z[1] * lz;
    const cx = x + nx * (depth / 2);
    const cz = z + nz * (depth / 2);
    // "direita" de quem olha a face de fora
    const tx = -nz;
    const tz = nx;
    const bays = Math.max(1, Math.round(width / HOUSE_MODULE.bay));
    let off: number;
    if (fi === 0) {
      const j = rng.int(0, bays - 1);
      off = (((DOOR_BAY - j) % 4) + 4) % 4 / 4;
      const sd = ((j + 0.5) * width) / bays - width / 2;
      door = { x: cx + tx * sd, z: cz + tz * sd };
    } else off = rng.int(0, 3) / 4;
    const u0 = off;
    const u1 = off + bays / 4;
    const v0 = (y0 - ref) / HOUSE_MODULE.height;
    const v1 = (y1 - ref) / HOUSE_MODULE.height;
    const hw = width / 2;
    geo.quad([cx - tx * hw, y0, cz - tz * hw], [cx + tx * hw, y0, cz + tz * hw], [cx + tx * hw, y1, cz + tz * hw], [cx - tx * hw, y1, cz - tz * hw], [nx, 0, nz], [u0, v0, u1, v0, u1, v1, u0, v1], color);
  });
  return door;
}

function tank(geo: Geo, x: number, y: number, z: number, rng: Rng): void {
  const col = rng.chance(0.15) ? TANK_OLD : TANK_BLUE;
  const k = rng.range(0.85, 1.1);
  const c: RGBA = [col[0] * k, col[1] * k, col[2] * k, 1];
  geo.prism(x, y, z, 0.5, 0.72, 10, c, false, 0.6);
  geo.prism(x, y + 0.72, z, 0.63, 0.12, 10, [c[0] * 0.85, c[1] * 0.85, c[2] * 0.85, 1], true, 0.52);
}

function buildHouses(kit: OrlaKit, side: FavelaSide, g: Record<"reboco" | "tijolo" | "slab" | "tank" | "door" | "iron", Geo>, rng: Rng): number {
  const { collision } = kit;
  for (const h of side.houses) {
    const color: RGBA = h.brick ? [rng.range(0.9, 1.04), rng.range(0.9, 1.02), rng.range(0.88, 1), 1] : PAINT[h.color % PAINT.length]!;
    const walls = h.brick ? g.tijolo : g.reboco;
    const door = houseWalls(walls, h.x, h.z, h.w, h.d, h.yaw, h.base, h.top, h.door, color, rng);
    const fx = Math.sin(h.yaw);
    const fz = Math.cos(h.yaw);
    collision.addBox(new Vector3(h.x, (h.base + h.top) / 2, h.z), new Vector3(h.w, h.top - h.base, h.d), h.yaw);
    // laje (passa um pouco das paredes)
    g.slab.box(h.x, h.top - 0.07, h.z, h.w + 0.3, 0.22, h.d + 0.3, h.yaw, undefined, { bottom: true });
    // porta e calçadinha até o caminho
    g.door.box(door.x + fx * 0.03, h.door + 0.06, door.z + fz * 0.03, 0.95, 2.1, 0.1, h.yaw, rng.pick(DOORS));
    if (h.step > 0) {
      // topo junto do piso do caminho (que fica uns centímetros acima do eixo)
      const cx = door.x + fx * (h.step / 2);
      const cz = door.z + fz * (h.step / 2);
      g.slab.box(cx, h.door - 0.75, cz, 1.4, 0.83, h.step, h.yaw);
      collision.addBox(new Vector3(cx, h.door - 0.335, cz), new Vector3(1.4, 0.83, h.step), h.yaw);
    }
    let roof = h.top + 0.15;
    let roofX = h.x;
    let roofZ = h.z;
    let roofW = h.w;
    let roofD = h.d;
    if (h.extra) {
      // puxadinho de tijolo em cima da laje
      const e = h.extra;
      const cx = h.x + Math.cos(h.yaw) * e.dx + fx * e.dz;
      const cz = h.z - Math.sin(h.yaw) * e.dx + fz * e.dz;
      const y0 = h.top + 0.15;
      const y1 = y0 + 2.7;
      houseWalls(g.tijolo, cx, cz, e.w, e.d, h.yaw, y0, y1, y0, [1, 1, 1, 1], rng);
      g.slab.box(cx, y1 - 0.07, cz, e.w + 0.24, 0.2, e.d + 0.24, h.yaw, undefined, { bottom: true });
      collision.addBox(new Vector3(cx, (y0 + y1) / 2, cz), new Vector3(e.w, y1 - y0, e.d), h.yaw);
      roof = y1 + 0.13;
      roofX = cx;
      roofZ = cz;
      roofW = e.w;
      roofD = e.d;
    } else if (rng.chance(0.45)) {
      // ferros de espera nos cantos (a casa ainda vai crescer)
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
        const lx = a * (h.w / 2 - 0.12);
        const lz = b * (h.d / 2 - 0.12);
        const px = h.x + Math.cos(h.yaw) * lx + fx * lz;
        const pz = h.z - Math.sin(h.yaw) * lx + fz * lz;
        const len = rng.range(0.4, 0.95);
        g.iron.beam([px, roof, pz], [px + rng.range(-0.05, 0.05), roof + len, pz + rng.range(-0.05, 0.05)], 0.045, RUST);
      }
    }
    if (h.tank) {
      const lx = rng.range(-1, 1) * Math.max(0, roofW / 2 - 0.8);
      const lz = rng.range(-1, 1) * Math.max(0, roofD / 2 - 0.8);
      tank(g.tank, roofX + Math.cos(h.yaw) * lx + fx * lz, roof, roofZ - Math.sin(h.yaw) * lx + fz * lz, rng);
    }
  }
  return side.houses.length;
}

// ---------------------------------------------------------------------------
// Postes, fiação ("gatos") e luz

function sag(geo: Geo, a: V3, b: V3, drop: number, t = 0.035): void {
  const N = 6;
  let prev = a;
  for (let i = 1; i <= N; i++) {
    const f = i / N;
    const p: V3 = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f - drop * 4 * f * (1 - f), a[2] + (b[2] - a[2]) * f];
    geo.beam(prev, p, t, WIRE);
    prev = p;
  }
}

/** Ponto de luz de um poste: onde a luz cai no chão e o índice da luz de verdade. */
interface LightPool {
  x: number;
  z: number;
  light: number;
}

function buildPoles(kit: OrlaKit, fav: FavelaLayout, side: FavelaSide, g: Record<"pole" | "lamp" | "iron", Geo>, rng: Rng, pools: LightPool[]): number {
  const { collision } = kit;
  const H = 8;
  let count = 0;
  const tops: V3[] = [];
  for (const p of side.paths) {
    if (p.kind !== "rua" && p.kind !== "entrada" && p.kind !== "ladeira") continue;
    let prevTop: V3 | null = null;
    let along = rng.range(4, 12);
    let flip = rng.chance(0.5) ? 1 : -1;
    let walked = 0;
    for (let i = 0; i + 1 < p.pts.length; i++) {
      const [ax, az] = p.pts[i]!;
      const [bx, bz] = p.pts[i + 1]!;
      const len = Math.hypot(bx - ax, bz - az);
      while (along <= walked + len) {
        const t = (along - walked) / len;
        along += rng.range(20, 28);
        const cx = ax + (bx - ax) * t;
        const cz = az + (bz - az) * t;
        const fx = (bx - ax) / len;
        const fz = (bz - az) / len;
        // tenta um lado da rua; se tem casa ali, o outro
        let placed: { x: number; z: number; s: number } | null = null;
        for (const s of [flip, -flip]) {
          const x = cx + fz * s * (p.width / 2 + 0.55);
          const z = cz - fx * s * (p.width / 2 + 0.55);
          if (!fav.inside(x, z) || fav.occupied(x, z, 0.1)) continue;
          placed = { x, z, s };
          break;
        }
        flip = -flip;
        if (!placed) continue;
        const y = fav.height(placed.x, placed.z) - 0.3;
        g.pole.prism(placed.x, y, placed.z, 0.15, H + 0.3, 6, undefined, true, 0.1);
        collision.addCylinder(new Vector3(placed.x, y, placed.z), H + 0.3, 0.16);
        const top: V3 = [placed.x, y + H + 0.3, placed.z];
        // braço com luminária sobre a rua
        const ix = -fz * placed.s;
        const iz = fx * placed.s;
        const arm: V3 = [placed.x + ix * 1.4, top[1] - 0.5, placed.z + iz * 1.4];
        g.pole.beam([placed.x, top[1] - 0.9, placed.z], arm, 0.08);
        g.lamp.box(arm[0], arm[1] - 0.16, arm[2], 0.32, 0.16, 0.6, Math.atan2(ix, iz));
        const light = kit.cityLights.add({
          position: new Vector3(arm[0], arm[1] - 0.25, arm[2]),
          direction: new Vector3(ix * 0.25, -1, iz * 0.25),
          color: new Color3(1, 0.72, 0.42),
          intensity: STREET_LIGHT_INTENSITY * 0.55,
          range: 20,
          angle: 2.3,
          inner: 1.2,
        });
        pools.push({ x: arm[0] + ix * 0.4, z: arm[2] + iz * 0.4, light });
        // travessa com os fios
        const cross1: V3 = [placed.x + fx * 0.7, top[1] - 0.2, placed.z + fz * 0.7];
        const cross2: V3 = [placed.x - fx * 0.7, top[1] - 0.2, placed.z - fz * 0.7];
        g.pole.beam(cross1, cross2, 0.1);
        if (prevTop) {
          for (const [k, dy] of [[0.55, -0.2], [-0.55, -0.2], [0, -0.75]] as const) {
            sag(g.iron, [prevTop[0] + fx * k, prevTop[1] + dy, prevTop[2] + fz * k], [placed.x + fx * k, top[1] + dy, placed.z + fz * k], rng.range(0.4, 0.9));
          }
        }
        prevTop = top;
        tops.push(top);
        count++;
      }
      walked += len;
    }
  }
  // "gatos": fios do poste para as casas em volta
  for (const top of tops) {
    const near = side.houses.filter((h) => Math.hypot(h.x - top[0], h.z - top[2]) < 16);
    for (let k = 0; k < Math.min(near.length, rng.int(1, 4)); k++) {
      const h = rng.pick(near);
      const a = rng.range(0, Math.PI * 2);
      const target: V3 = [h.x + Math.cos(a) * Math.min(h.w, h.d) * 0.45, h.top + 0.1, h.z + Math.sin(a) * Math.min(h.w, h.d) * 0.45];
      sag(g.iron, [top[0], top[1] - rng.range(0.2, 1.2), top[2]], target, rng.range(0.25, 0.7), 0.03);
    }
  }
  return count;
}

// ---------------------------------------------------------------------------
// Casinhas nos morros em volta (cenário: sem colisão, sem porta)

function buildFarHouses(kit: OrlaKit, fav: FavelaLayout, mats: Map<HouseFinish, PBRMaterial>, matTank: Material): number {
  const { scene, profile, layout } = kit;
  const total = { low: 220, medium: 500, high: 1000, ultra: 1400, cinematic: 1400 }[profile.level];
  const L = ORLA_HALF_LENGTH;
  const rng = createRng(layout.seed + 5100);
  // aglomerados: nas encostas além das comunidades e no morro atrás do bairro
  const clusters: Array<{ x: number; z: number; r: number; w: number }> = [];
  for (const s of [-1, 1]) {
    clusters.push({ x: s * (L + 290), z: 210, r: 75, w: 1 });
    clusters.push({ x: s * (L + 370), z: 400, r: 80, w: 0.9 });
    clusters.push({ x: s * (L + 110), z: 420, r: 70, w: 1 });
    clusters.push({ x: s * (L - 150), z: 445, r: 65, w: 0.7 });
  }
  clusters.push({ x: 0, z: 480, r: 70, w: 0.6 });
  const groups = new Map<string, { reboco: Geo; tijolo: Geo; tank: Geo }>();
  const groupOf = (x: number) => {
    const k = x < -L ? "oeste" : x > L ? "leste" : "fundo";
    let gr = groups.get(k);
    if (!gr) groups.set(k, (gr = { reboco: new Geo(), tijolo: new Geo(), tank: new Geo() }));
    return gr;
  };
  const placedPts: Array<[number, number, number]> = [];
  let n = 0;
  for (let tries = 0; tries < total * 12 && n < total; tries++) {
    const c = clusters[rng.int(0, clusters.length - 1)]!;
    const ang = rng.range(0, Math.PI * 2);
    const rad = c.r * Math.sqrt(-2 * Math.log(Math.max(1e-6, rng.next()))) * 0.6;
    const x = c.x + Math.cos(ang) * rad;
    const z = c.z + Math.sin(ang) * rad;
    if (rng.next() > c.w) continue;
    // fora da área jogável e da cidade
    if (fav.inside(x, z) || (Math.abs(x) < L && z < layout.cityEnd + 14) || z < 40) continue;
    const y = fav.height(x, z);
    if (y < 4) continue;
    const gx = (fav.height(x + 3, z) - fav.height(x - 3, z)) / 6;
    const gz = (fav.height(x, z + 3) - fav.height(x, z - 3)) / 6;
    if (Math.hypot(gx, gz) > 0.75) continue;
    const w = rng.range(4, 7);
    const d = rng.range(4, 6.5);
    const r = Math.hypot(w, d) / 2;
    if (placedPts.some(([px, pz, pr]) => Math.hypot(px - x, pz - z) < (pr + r) * 0.8)) continue;
    placedPts.push([x, z, r]);
    // de frente para o morro abaixo
    const yaw = Math.atan2(-gx, -gz) + rng.range(-0.25, 0.25);
    const drop = Math.hypot(gx, gz) * r;
    const base = y - drop - 0.8;
    const floors = rng.pick([1, 2, 2, 3, 3, 4]);
    const top = y + drop * 0.3 + floors * FAVELA.floor;
    const brick = rng.chance(0.4);
    const gr = groupOf(x);
    const geo = brick ? gr.tijolo : gr.reboco;
    const color: RGBA = brick ? [1, 1, 1, 1] : PAINT[rng.int(0, PAINT.length - 1)]!;
    houseWalls(geo, x, z, w, d, yaw, base, top, top - floors * FAVELA.floor, color, rng);
    // laje: a mesma textura num ponto liso, em cinza
    const cs = Math.cos(yaw);
    const sn = Math.sin(yaw);
    const corner = (a: number, b: number): V3 => [x + cs * a * (w / 2) + sn * b * (d / 2), top, z - sn * a * (w / 2) + cs * b * (d / 2)];
    const roofCol: RGBA = brick ? [0.55, 0.55, 0.53, 1] : [0.6, 0.6, 0.58, 1];
    geo.quad(corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1), [0, 1, 0], [PLAIN_UV[0], PLAIN_UV[1], PLAIN_UV[0], PLAIN_UV[1], PLAIN_UV[0], PLAIN_UV[1], PLAIN_UV[0], PLAIN_UV[1]], roofCol);
    if (rng.chance(0.5)) tank(gr.tank, x + rng.range(-1, 1) * (w / 2 - 0.8), top, z + rng.range(-1, 1) * (d / 2 - 0.8), rng);
    n++;
  }
  for (const [k, gr] of groups) {
    for (const finish of ["reboco", "tijolo"] as const) {
      const m = gr[finish].toMesh(`morro-casas-${finish}-${k}`, scene, true);
      if (!m) continue;
      m.material = mats.get(finish)!;
      kit.register(m);
    }
    const t = gr.tank.toMesh(`morro-caixas-${k}`, scene, true);
    if (t) {
      t.material = matTank;
      kit.register(t);
    }
  }
  return n;
}
