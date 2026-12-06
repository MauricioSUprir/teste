import type { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { smoothstep } from "../../core/math";
import { addWet } from "../../render/weatherMaterials";
import { addGrime } from "../../render/grimeMaterials";
import type { OrlaKit } from "../orla/kit";
import { WATER_Y } from "../orla/sea";
import type { FavelaLayout } from "../favela/layout";
import { Geo, type RGBA, type V3 } from "../favela/geo";
import { TERRAIN_GRID, terrainNormal } from "../favela/terrain";
import { HILL_TINT } from "../favela/buildFavela";
import { createNoise2 } from "./ruido";
import { LAGOA_BANK, lagoaDist, lagoaE } from "./plano";
import { SHOULDER_FLAT } from "./rede";
import type { Region } from "./regiao";
import { PRAIA } from "../orla/praia";

/**
 * Malha do relevo da região inteira: 10 m entre vértices na área jogável
 * (a mesma grade das comunidades, para a emenda com a malha fina delas) e
 * cada vez mais espaçada longe, até a serra no horizonte. Encosta íngreme
 * (costão, corte de estrada) vira pedra; a faixa plana ao lado das estradas
 * é de terra. Dividida em pedaços de ~600 m para a câmera só desenhar o que
 * está na frente. Serve também de colisão.
 */

/** Área com a grade fina (m). Fora dela os vértices vão se espaçando. */
const FINE = { x0: -1400, x1: 1400, z0: TERRAIN_GRID.z0 - 340, z1: 1200 } as const;
/** Até onde vai o relevo (horizonte). No oeste vai mais longe: o aeroporto fica lá. */
const FAR = { x: 3200, xWest: 5600, z: 3400 } as const;
/**
 * Planície do aeroporto (v0.15.0): de `x0` até a grade fina, vértices a cada
 * `step` m (o chão ali é quase todo plano; a grade fina custaria o dobro).
 */
const WEST = { x0: -3760, step: 20 } as const;
/** A areia da praia cobre |x| ≤ PRAIA.half e z ≤ 0: ali não tem relevo. */
const SAND_HALF = PRAIA.half;
const TILE = 600;
/** Inclinação (altura por metro) a partir da qual a encosta é pedra. */
const ROCK_SLOPE = 1.15;
/** A partir daqui a textura do mato é projetada de lado (sem listras na ladeira). */
const STEEP = 0.55;

const DIRT: RGBA = [0.62, 0.54, 0.44, 1];
const DEEP_GREEN: RGBA = [0.4, 0.74, 0.36, 1];
const DRY: RGBA = [0.72, 0.9, 0.5, 1];
/** Barranco (corte de estrada, encosta íngreme): terra vermelha com pouco mato. */
const EARTH: RGBA = [0.74, 0.52, 0.38, 1];

/** Eixo da grade: passo fixo entre a0 e a1, crescendo para fora até `far`. */
function axis(a0: number, a1: number, step: number, farLo: number, farHi: number): number[] {
  const out: number[] = [];
  for (let v = a0; v <= a1 + 1e-6; v += step) out.push(Math.round(v * 1000) / 1000);
  let s = step;
  let v = a1;
  while (v < farHi) {
    s = Math.min(200, s * 1.3);
    v = Math.min(farHi, v + s);
    out.push(v);
  }
  s = step;
  v = a0;
  const lo: number[] = [];
  while (v > farLo) {
    s = Math.min(200, s * 1.3);
    v = Math.max(farLo, v - s);
    lo.push(v);
  }
  return [...lo.reverse(), ...out];
}

export interface BuiltRelief {
  material: PBRMaterial;
  /** Triângulos desenháveis (para o painel de desempenho). */
  triangles: number;
  meshes: number;
}

export function buildRelief(kit: OrlaKit, region: Region, fav: FavelaLayout): BuiltRelief {
  const { scene, textures, collision } = kit;
  // fav.height = relevo da região fora das comunidades (createFavelaLayout recebe region.height)
  const height = fav.height;
  const west: number[] = [];
  for (let x = WEST.x0; x < FINE.x0 - 1e-6; x += WEST.step) west.push(x);
  const fineXs = axis(FINE.x0, FINE.x1, TERRAIN_GRID.step, FINE.x0, FAR.x);
  const xs = [...axis(WEST.x0, WEST.x0, WEST.step, -FAR.xWest, WEST.x0).slice(0, -1), ...west, ...fineXs];
  const zs = axis(FINE.z0, FINE.z1, TERRAIN_GRID.step, FINE.z0, FAR.z);
  const nx = xs.length;
  const nz = zs.length;
  const hs = new Float32Array(nx * nz);
  for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) hs[k * nx + i] = height(xs[i]!, zs[k]!);
  const H = (i: number, k: number) => hs[k * nx + i]!;

  // normais por diferença central com os vizinhos da grade (na emenda com as
  // comunidades o passo é 10 m dos dois lados: a mesma conta da malha fina)
  const normals: V3[] = new Array(nx * nz);
  for (let k = 0; k < nz; k++) {
    for (let i = 0; i < nx; i++) {
      const i0 = Math.max(0, i - 1);
      const i1 = Math.min(nx - 1, i + 1);
      const k0 = Math.max(0, k - 1);
      const k1 = Math.min(nz - 1, k + 1);
      const dx = (H(i1, k) - H(i0, k)) / (xs[i1]! - xs[i0]!);
      const dz = (H(i, k1) - H(i, k0)) / (zs[k1]! - zs[k0]!);
      const l = Math.hypot(dx, 1, dz);
      normals[k * nx + i] = [-dx / l, 1 / l, -dz / l];
    }
  }

  // cor do mato: manchas de mata fechada e de capim seco; terra perto das vias
  const patch = createNoise2(kit.layout.seed + 301);
  const colorAt = (x: number, z: number, y: number, n: V3, cut: number): RGBA => {
    const p = 0.5 + 0.5 * patch(x / 140, z / 140);
    const dry = smoothstep(0.62, 0.85, 0.5 + 0.5 * patch(x / 60 + 31, z / 60 - 7));
    // variação miúda de brilho: quebra a repetição da textura vista do alto
    const k = 0.9 + 0.2 * (0.5 + 0.5 * patch(x / 23 - 11, z / 23 + 5));
    let r = HILL_TINT[0] + (DEEP_GREEN[0] - HILL_TINT[0]) * p;
    let g = HILL_TINT[1] + (DEEP_GREEN[1] - HILL_TINT[1]) * p;
    let b = HILL_TINT[2] + (DEEP_GREEN[2] - HILL_TINT[2]) * p;
    r += (DRY[0] - r) * dry * 0.6;
    g += (DRY[1] - g) * dry * 0.6;
    b += (DRY[2] - b) * dry * 0.6;
    // talude de estrada (corte ou aterro): quanto mais íngreme, mais terra
    // vermelha à mostra; encosta natural íngreme continua com mato
    const grade = Math.sqrt(Math.max(0, 1 / (n[1] * n[1]) - 1));
    // (o capim toma conta de boa parte do talude: terra pura só no corte fundo)
    const earth = smoothstep(0.35, 1.1, grade) * smoothstep(0.8, 6, cut) * 0.6;
    r += (EARTH[0] - r) * earth;
    g += (EARTH[1] - g) * earth;
    b += (EARTH[2] - b) * earth;
    // acostamento de terra e beira d'água
    const q = region.net.roadAt(x, z, 40);
    let dirt = 0;
    if (q) {
      const road = region.net.roads[q.r]!;
      dirt = 1 - smoothstep(SHOULDER_FLAT - 5, SHOULDER_FLAT + 1, q.d - road.hw - road.sidewalk);
    }
    dirt = Math.max(dirt, 1 - smoothstep(WATER_Y + 0.6, WATER_Y + 2.2, y));
    return [(r + (DIRT[0] - r) * dirt) * k, (g + (DIRT[1] - g) * dirt) * k, (b + (DIRT[2] - b) * dirt) * k, 1];
  };
  // quanto a estrada mexeu no relevo em cada vértice (corte ou aterro, m)
  const cuts = new Float32Array(nx * nz);
  for (let k = 0; k < nz; k++) {
    for (let i = 0; i < nx; i++) {
      const x = xs[i]!;
      const z = zs[k]!;
      cuts[k * nx + i] = fav.inside(x, z) ? 0 : Math.abs(H(i, k) - region.terrain.natural(x, z));
    }
  }
  const colors: RGBA[] = new Array(nx * nz);
  for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) colors[k * nx + i] = colorAt(xs[i]!, zs[k]!, H(i, k), normals[k * nx + i]!, cuts[k * nx + i]!);

  const hole = (x0: number, x1: number, z0: number, z1: number) =>
    (x0 >= -SAND_HALF - 1e-6 && x1 <= SAND_HALF + 1e-6 && z1 <= TERRAIN_GRID.z0 + 1e-6) ||
    fav.rects.some((r) => x0 >= r.x0 - 1e-6 && x1 <= r.x1 + 1e-6 && z0 >= r.z0 - 1e-6 && z1 <= r.z1 + 1e-6);

  interface Tile {
    grass: Geo;
    rock: Geo;
    /** Muro de arrimo: onde o corte da estrada fica quase vertical. */
    wall: Geo;
    map: Map<number, number>;
  }
  const tiles = new Map<number, Tile>();
  const tileOf = (x: number, z: number): Tile => {
    const tx = Math.max(-9, Math.min(3, Math.floor(x / TILE + 0.5)));
    const tz = Math.max(-1, Math.min(3, Math.floor(z / TILE)));
    const key = tx * 100 + tz;
    let t = tiles.get(key);
    if (!t) tiles.set(key, (t = { grass: new Geo(), rock: new Geo(), wall: new Geo(), map: new Map() }));
    return t;
  };
  const WHITE: RGBA = [1, 1, 1, 1];

  // margem da Lagoa das Garças: o barranco (6 m) e a beira são miúdos para a
  // grade de 10 m (a malha cortava a margem e o boneco tropeçava nela). As
  // células perto da margem viram 4×4 células de 2,5 m; onde encostam numa
  // célula normal, os vértices da emenda seguem a reta dela (sem fresta).
  const SUB = 4;
  const fine = new Uint8Array((nx - 1) * (nz - 1));
  for (let k = 0; k + 1 < nz; k++) {
    for (let i = 0; i + 1 < nx; i++) {
      if (lagoaE((xs[i]! + xs[i + 1]!) / 2, (zs[k]! + zs[k + 1]!) / 2) > 2) continue;
      const near = [[i, k], [i + 1, k], [i, k + 1], [i + 1, k + 1]].some(([a, b]) => Math.abs(lagoaDist(xs[a]!, zs[b]!)) < LAGOA_BANK + 8);
      if (near) fine[k * (nx - 1) + i] = 1;
    }
  }
  const isFine = (i: number, k: number) => i >= 0 && k >= 0 && i + 1 < nx && k + 1 < nz && fine[k * (nx - 1) + i] === 1;
  const fineCell = (i: number, k: number) => {
    const x0 = xs[i]!;
    const x1 = xs[i + 1]!;
    const z0 = zs[k]!;
    const z1 = zs[k + 1]!;
    const t = tileOf((x0 + x1) / 2, (z0 + z1) / 2);
    const step = (x1 - x0) / SUB;
    const ids: number[] = [];
    for (let b = 0; b <= SUB; b++) {
      for (let a = 0; a <= SUB; a++) {
        const x = x0 + ((x1 - x0) * a) / SUB;
        const z = z0 + ((z1 - z0) * b) / SUB;
        const u = a / SUB;
        const w = b / SUB;
        let y: number;
        if ((a === 0 || a === SUB) && (b === 0 || b === SUB)) y = H(i + a / SUB, k + b / SUB);
        else if (a === 0 && !isFine(i - 1, k)) y = H(i, k) + (H(i, k + 1) - H(i, k)) * w;
        else if (a === SUB && !isFine(i + 1, k)) y = H(i + 1, k) + (H(i + 1, k + 1) - H(i + 1, k)) * w;
        else if (b === 0 && !isFine(i, k - 1)) y = H(i, k) + (H(i + 1, k) - H(i, k)) * u;
        else if (b === SUB && !isFine(i, k + 1)) y = H(i, k + 1) + (H(i + 1, k + 1) - H(i, k + 1)) * u;
        else y = height(x, z);
        const n = terrainNormal(height, x, z, step);
        const cut = Math.abs(y - region.terrain.natural(x, z));
        ids.push(t.grass.vertex([x, y, z], n, x, z, colorAt(x, z, y, n, cut)));
      }
    }
    for (let b = 0; b < SUB; b++) {
      for (let a = 0; a < SUB; a++) {
        const v0 = ids[b * (SUB + 1) + a]!;
        const v1 = ids[b * (SUB + 1) + a + 1]!;
        const v2 = ids[(b + 1) * (SUB + 1) + a]!;
        const v3 = ids[(b + 1) * (SUB + 1) + a + 1]!;
        t.grass.indices.push(v0, v1, v2, v1, v3, v2);
      }
    }
  };

  for (let k = 0; k + 1 < nz; k++) {
    for (let i = 0; i + 1 < nx; i++) {
      const x0 = xs[i]!;
      const x1 = xs[i + 1]!;
      const z0 = zs[k]!;
      const z1 = zs[k + 1]!;
      if (hole(x0, x1, z0, z1)) continue;
      if (isFine(i, k)) {
        fineCell(i, k);
        continue;
      }
      const ids = [k * nx + i, k * nx + i + 1, (k + 1) * nx + i, (k + 1) * nx + i + 1] as const;
      const h = ids.map((id) => hs[id]!);
      const slope = Math.max(Math.abs(h[1]! - h[0]!), Math.abs(h[3]! - h[2]!)) / (x1 - x0) + Math.max(Math.abs(h[2]! - h[0]!), Math.abs(h[3]! - h[1]!)) / (z1 - z0);
      const t = tileOf((x0 + x1) / 2, (z0 + z1) / 2);
      let ax = 0;
      let ay = 0;
      let az = 0;
      for (const id of ids) {
        ax += Math.abs(normals[id]![0]);
        ay += Math.abs(normals[id]![1]);
        az += Math.abs(normals[id]![2]);
      }
      // projeção da textura pelo lado mais exposto da célula (média das normais)
      const proj = (x: number, y: number, z: number): [number, number] => (ay >= ax && ay >= az ? [x, z] : ax > az ? [z, y] : [x, y]);
      // pedra: paredão natural (costão, Pedra do Farol); talude de estrada só se for quase vertical
      const cut = Math.max(cuts[ids[0]]!, cuts[ids[1]]!, cuts[ids[2]]!, cuts[ids[3]]!);
      if (slope * 0.75 > (cut > 1 ? ROCK_SLOPE * 1.5 : ROCK_SLOPE)) {
        // pedra (ou muro de arrimo, no corte da estrada): vértices próprios,
        // textura projetada de lado (não estica no paredão)
        // o muro fica só junto da via (até ~10 m além da faixa plana); corte
        // mais alto na encosta é pedra, senão viram placas de concreto no morro
        const byRoad = cut > 1 && region.net.clearance((x0 + x1) / 2, (z0 + z1) / 2) < SHOULDER_FLAT + 10;
        const geo = byRoad ? t.wall : t.rock;
        const v = ids.map((id, c) => {
          const x = c % 2 === 0 ? x0 : x1;
          const z = c < 2 ? z0 : z1;
          const [u, w] = proj(x, hs[id]!, z);
          // muro: manchas de umidade e limo (quebra o concreto liso visto de longe)
          const m = geo === t.wall ? 0.5 + 0.5 * patch(x / 9 + 3, (hs[id]! + z) / 9) : 0;
          const col: RGBA = geo === t.wall ? [0.95 - 0.25 * m, 0.95 - 0.17 * m, 0.92 - 0.3 * m, 1] : WHITE;
          return geo.vertex([x, hs[id]!, z], normals[id]!, u, w, col);
        });
        geo.indices.push(v[0]!, v[1]!, v[2]!, v[1]!, v[3]!, v[2]!);
        continue;
      }
      if (slope * 0.75 > STEEP) {
        // encosta íngreme com mato/terra: vértices próprios e textura projetada
        // de lado (vista de cima ela esticaria em listras ladeira abaixo)
        const v = ids.map((id, c) => {
          const x = c % 2 === 0 ? x0 : x1;
          const z = c < 2 ? z0 : z1;
          const [u, w] = proj(x, hs[id]!, z);
          return t.grass.vertex([x, hs[id]!, z], normals[id]!, u, w, colors[id]!);
        });
        t.grass.indices.push(v[0]!, v[1]!, v[2]!, v[1]!, v[3]!, v[2]!);
        continue;
      }
      const v = ids.map((id, c) => {
        let local = t.map.get(id);
        if (local === undefined) {
          const x = c % 2 === 0 ? x0 : x1;
          const z = c < 2 ? z0 : z1;
          local = t.grass.vertex([x, hs[id]!, z], normals[id]!, x, z, colors[id]!);
          t.map.set(id, local);
        }
        return local;
      });
      // mesma ordem de triângulos da malha antiga (face para cima)
      t.grass.indices.push(v[0]!, v[1]!, v[2]!, v[1]!, v[3]!, v[2]!);
    }
  }

  const grassMat = textures.surface("mata", { tile: 22, env: 0.25 });
  const rockMat = textures.surface("pedra", { tile: 18, env: 0.3, tint: new Color3(0.82, 0.8, 0.78) });
  const wallMat = textures.surface("concreto", { tile: 4, env: 0.35, tint: new Color3(0.78, 0.76, 0.72) });
  addWet(wallMat, { darken: 0.68, vertical: 1 });
  addGrime(wallMat, "parede");
  let triangles = 0;
  let meshes = 0;
  let n = 0;
  for (const t of tiles.values()) {
    for (const [geo, mat, name] of [[t.grass, grassMat, "morro"], [t.rock, rockMat, "costao"], [t.wall, wallMat, "muro-arrimo"]] as const) {
      const m = geo.toMesh(`${name}-${n}`, scene, true);
      if (!m) continue;
      m.material = mat;
      // pedaço de 600 m: some quando a névoa já o apagou (perfil Baixo; o céu
      // desse perfil também recebe a névoa, então não sobra silhueta)
      kit.register(m, { far: kit.ranges.fogCut });
      collision.addMesh(m);
      triangles += geo.indices.length / 3;
      meshes++;
    }
    n++;
  }
  return { material: grassMat, triangles, meshes };
}
