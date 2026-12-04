import { CreateCylinder } from "@babylonjs/core/Meshes/Builders/cylinderBuilder";
import { CreateIcoSphere } from "@babylonjs/core/Meshes/Builders/icoSphereBuilder";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexBuffer } from "@babylonjs/core/Buffers/buffer";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { RawTexture } from "@babylonjs/core/Materials/Textures/rawTexture";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import type { Scene } from "@babylonjs/core/scene";
import { createRng, smoothstep } from "../../core/math";
import { addWet, addWind } from "../../render/weatherMaterials";

/** Forma de uma copa em gomos (medidas em metros, árvore de escala 1). */
export interface CrownShape {
  /** Altura do centro da copa. */
  cy: number;
  rx: number;
  ry: number;
  rz: number;
  /** Quantos gomos (cachos de folhagem) saltam da copa. */
  lobes: number;
  /** Quanto cada gomo salta (fração do raio). */
  bump: number;
  /** Quanto a parte de baixo é achatada (0 redonda, 1 chata). */
  flatBottom: number;
  seed: number;
}

/** Direções e tamanhos dos gomos de uma copa (mais para cima e para os lados que para baixo). */
export function crownLobes(shape: CrownShape): Array<{ d: [number, number, number]; a: number; k: number }> {
  const rng = createRng(shape.seed);
  const out: Array<{ d: [number, number, number]; a: number; k: number }> = [];
  for (let i = 0; i < shape.lobes; i++) {
    // espalhados em volta (ângulo de ouro) com um pouco de acaso
    const t = i * 2.39996 + rng.range(-0.35, 0.35);
    const y = rng.range(-0.2, 0.92);
    const r = Math.sqrt(1 - y * y);
    out.push({ d: [Math.cos(t) * r, y, Math.sin(t) * r], a: shape.bump * rng.range(0.65, 1), k: rng.range(5, 9) });
  }
  return out;
}

/**
 * Raio da copa na direção `d` (vetor unitário), já com os gomos e a base
 * achatada, e quanto o ponto está "num gomo" (0 a 1, para a sombra entre
 * gomos). Função pura: a malha e os testes usam a mesma conta.
 */
export function crownRadius(shape: CrownShape, lobes: ReturnType<typeof crownLobes>, d: readonly [number, number, number]): { r: number; lobe: number } {
  let sum = 0;
  for (const l of lobes) {
    const c = d[0] * l.d[0] + d[1] * l.d[1] + d[2] * l.d[2];
    if (c > 0) sum += l.a * Math.pow(c, l.k);
  }
  // rugas pequenas: folhagem não é lisa
  const ripple = 0.035 * Math.sin(d[0] * 13 + shape.seed) * Math.sin(d[2] * 11 - shape.seed) + 0.02 * Math.sin(d[1] * 17 + d[0] * 7);
  const r = 1 - shape.bump * 0.3 + sum + ripple;
  return { r, lobe: Math.min(1, sum / Math.max(1e-6, shape.bump)) };
}

/**
 * Copa em gomos: uma esfera só, sem facetas, deformada em cachos de folhagem.
 * As normais apontam para fora do centro da copa (luz macia, como numa copa de
 * verdade, em vez das faces chapadas do icosaedro) e a cor de cada vértice
 * guarda a sombra embaixo da copa e entre os gomos (multiplica a cor de cada
 * árvore nas instâncias finas).
 */
export function lobedCrown(name: string, scene: Scene, subdivisions: number, shape: CrownShape, shade = 1): Mesh {
  const m = CreateIcoSphere(name, { radius: 1, subdivisions, flat: false, updatable: true }, scene);
  const pos = m.getVerticesData(VertexBuffer.PositionKind)!;
  const dirs: number[] = [];
  const colors: number[] = [];
  const lobes = crownLobes(shape);
  for (let i = 0; i < pos.length; i += 3) {
    const len = Math.hypot(pos[i]!, pos[i + 1]!, pos[i + 2]!) || 1;
    const d: [number, number, number] = [pos[i]! / len, pos[i + 1]! / len, pos[i + 2]! / len];
    const { r, lobe } = crownRadius(shape, lobes, d);
    const flat = d[1] < 0 ? 1 - shape.flatBottom * Math.min(1, -d[1] * 1.6) : 1;
    pos[i] = d[0] * r * shape.rx;
    pos[i + 1] = shape.cy + d[1] * r * shape.ry * flat;
    pos[i + 2] = d[2] * r * shape.rz;
    // normal "de folhagem": a do elipsoide da copa
    const nx = d[0] / shape.rx;
    const ny = d[1] / shape.ry;
    const nz = d[2] / shape.rz;
    const nl = Math.hypot(nx, ny, nz) || 1;
    dirs.push(nx / nl, ny / nl, nz / nl);
    const ao = (0.5 + 0.5 * smoothstep(-0.8, 0.75, d[1])) * (0.78 + 0.22 * lobe) * shade;
    colors.push(ao, ao, ao, 1);
  }
  m.updateVerticesData(VertexBuffer.PositionKind, pos);
  const geo: number[] = [];
  VertexData.ComputeNormals(pos, m.getIndices()!, geo);
  const normals = geo.map((g, i) => g * 0.45 + dirs[i]! * 0.55);
  for (let i = 0; i < normals.length; i += 3) {
    const l = Math.hypot(normals[i]!, normals[i + 1]!, normals[i + 2]!) || 1;
    normals[i] = normals[i]! / l;
    normals[i + 1] = normals[i + 1]! / l;
    normals[i + 2] = normals[i + 2]! / l;
  }
  m.updateVerticesData(VertexBuffer.NormalKind, normals);
  m.setVerticesData(VertexBuffer.ColorKind, colors, false);
  // UV em metros aproximados (o relevo das folhas na textura não estica)
  const uvs = m.getVerticesData(VertexBuffer.UVKind);
  if (uvs) {
    for (let i = 0; i < uvs.length; i += 2) {
      uvs[i] = uvs[i]! * 2 * Math.PI * Math.max(shape.rx, shape.rz) * 0.5;
      uvs[i + 1] = uvs[i + 1]! * Math.PI * shape.ry * 0.5;
    }
    m.setVerticesData(VertexBuffer.UVKind, uvs, false);
  }
  return m;
}

/** Tronco com galhos subindo para dentro da copa (um pedaço só). */
export function branchedTrunk(
  name: string,
  scene: Scene,
  o: { height: number; r0: number; r1: number; branches: number; branchFrom: number; branchTo: { y: number; r: number }; seed: number; tessellation?: number },
): Mesh {
  const tess = o.tessellation ?? 6;
  const parts: Mesh[] = [];
  const trunk = CreateCylinder(`${name}-t`, { height: o.height, diameterTop: o.r1 * 2, diameterBottom: o.r0 * 2, tessellation: tess }, scene);
  trunk.position.y = o.height / 2 - 0.4;
  parts.push(trunk);
  const rng = createRng(o.seed);
  for (let i = 0; i < o.branches; i++) {
    const a = (i / o.branches) * Math.PI * 2 + rng.range(-0.5, 0.5);
    const from = new Vector3(0, o.branchFrom + rng.range(-0.4, 0.6), 0);
    const to = new Vector3(Math.cos(a) * o.branchTo.r, o.branchTo.y + rng.range(-0.5, 0.5), Math.sin(a) * o.branchTo.r);
    const dir = to.subtract(from);
    const len = dir.length();
    const b = CreateCylinder(`${name}-g${i}`, { height: len, diameterTop: o.r1 * 0.7, diameterBottom: o.r1 * 1.15, tessellation: 5 }, scene);
    dir.normalize();
    const axis = Vector3.Cross(Vector3.Up(), dir);
    const angle = Math.acos(Math.min(1, Math.max(-1, Vector3.Dot(Vector3.Up(), dir))));
    b.rotationQuaternion = axis.lengthSquared() > 1e-8 ? Quaternion.RotationAxis(axis.normalize(), angle) : Quaternion.Identity();
    b.position.copyFrom(from.add(to).scale(0.5));
    parts.push(b);
  }
  for (const p of parts) p.bakeCurrentTransformIntoVertices();
  const merged = Mesh.MergeMeshes(parts, true, true)!;
  merged.name = name;
  return merged;
}

/** Copa menor (o miolo da copa com folhas em cartões, que ficam por fora dele). */
export function scaledCrown(shape: CrownShape, k: number): CrownShape {
  return { ...shape, rx: shape.rx * k, ry: shape.ry * k, rz: shape.rz * k };
}

/**
 * Cacho de folhas para os cartões da copa: textura RGBA (tamanho x tamanho)
 * com folhas pontudas desenhadas num círculo, mais juntas no meio, cada uma
 * com a nervura e uma metade mais clara (folha dobrada). A cor é quase
 * cinza: o verde vem de cada árvore. Fora das folhas o alfa é 0 e a cor é a
 * média (a filtragem não escurece a borda). Função pura.
 */
export function leafClusterData(size: number, seed = 17, leaves = 230): Uint8Array {
  const rng = createRng(seed);
  const out = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    out[i * 4] = 150;
    out[i * 4 + 1] = 158;
    out[i * 4 + 2] = 132;
  }
  for (let n = 0; n < leaves; n++) {
    const a = rng.range(0, Math.PI * 2);
    const rr = Math.pow(rng.next(), 0.6) * 0.4;
    const cx = 0.5 + Math.cos(a) * rr;
    const cy = 0.5 + Math.sin(a) * rr;
    // as folhas de fora apontam para fora (o cacho abre como um leque)
    const ang = a + rng.range(-0.8, 0.8);
    const len = rng.range(0.045, 0.07);
    const wid = len * rng.range(0.32, 0.45);
    const shade = rng.range(0.6, 1);
    const fold = rng.range(0.08, 0.22);
    const ca = Math.cos(ang);
    const sa = Math.sin(ang);
    const R = len * size + 1;
    const px0 = Math.max(0, Math.floor(cx * size - R));
    const px1 = Math.min(size - 1, Math.ceil(cx * size + R));
    const py0 = Math.max(0, Math.floor(cy * size - R));
    const py1 = Math.min(size - 1, Math.ceil(cy * size + R));
    for (let py = py0; py <= py1; py++) {
      for (let px = px0; px <= px1; px++) {
        const u = (px + 0.5) / size - cx;
        const v = (py + 0.5) / size - cy;
        const lx = (u * ca + v * sa) / len;
        const ly = (-u * sa + v * ca) / wid;
        if (lx < -1 || lx > 1) continue;
        const half = Math.pow(1 - lx * lx, 0.75);
        if (Math.abs(ly) > half) continue;
        let g = shade * (ly > 0 ? 1 : 1 - fold) * (0.86 + 0.14 * lx);
        if (Math.abs(ly) < 0.1) g *= 0.8;
        g *= 0.88 + 0.12 * (1 - Math.abs(ly) / Math.max(half, 1e-3));
        const i = (py * size + px) * 4;
        out[i] = Math.round(Math.min(1, g * 0.94) * 255);
        out[i + 1] = Math.round(Math.min(1, g) * 255);
        out[i + 2] = Math.round(Math.min(1, g * 0.8) * 255);
        out[i + 3] = 255;
      }
    }
  }
  return out;
}

/** Um cartão de folhas: centro, normal (para onde o cartão olha), tangente e lado (m). */
export interface LeafCard {
  c: [number, number, number];
  n: [number, number, number];
  t: [number, number, number];
  size: number;
}

/**
 * Onde ficam os cartões de folhas de uma copa: espalhados pela superfície
 * dos gomos (menos embaixo), virados para fora com um pouco de acaso e
 * girados cada um para um lado. Função pura.
 */
export function leafCardLayout(shape: CrownShape, count: number, seed: number): LeafCard[] {
  const rng = createRng(seed);
  const lobes = crownLobes(shape);
  const out: LeafCard[] = [];
  const norm = (v: [number, number, number]): [number, number, number] => {
    const l = Math.hypot(v[0], v[1], v[2]) || 1;
    return [v[0] / l, v[1] / l, v[2] / l];
  };
  for (let i = 0; i < count; i++) {
    // espiral de ouro: cobre a copa por igual; embaixo, menos cartões
    const y = 1 - (1.75 * (i + 0.5)) / count + rng.range(-0.04, 0.04);
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    const t = i * 2.39996 + rng.range(-0.3, 0.3);
    const d: [number, number, number] = [Math.cos(t) * r, y, Math.sin(t) * r];
    const { r: rad } = crownRadius(shape, lobes, d);
    const flat = d[1] < 0 ? 1 - shape.flatBottom * Math.min(1, -d[1] * 1.6) : 1;
    const inset = rng.range(0.84, 0.98);
    const c: [number, number, number] = [d[0] * rad * shape.rx * inset, shape.cy + d[1] * rad * shape.ry * flat * inset, d[2] * rad * shape.rz * inset];
    const n = norm([d[0] + rng.range(-0.55, 0.55), d[1] + rng.range(-0.4, 0.55), d[2] + rng.range(-0.55, 0.55)]);
    // tangente: qualquer direção no plano do cartão (giro do cartão)
    const a: [number, number, number] = Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    const t0 = norm([n[1] * a[2] - n[2] * a[1], n[2] * a[0] - n[0] * a[2], n[0] * a[1] - n[1] * a[0]]);
    const b0: [number, number, number] = [n[1] * t0[2] - n[2] * t0[1], n[2] * t0[0] - n[0] * t0[2], n[0] * t0[1] - n[1] * t0[0]];
    const spin = rng.range(0, Math.PI * 2);
    const cs = Math.cos(spin);
    const sn = Math.sin(spin);
    const tt: [number, number, number] = [t0[0] * cs + b0[0] * sn, t0[1] * cs + b0[1] * sn, t0[2] * cs + b0[2] * sn];
    out.push({ c, n, t: tt, size: rng.range(0.55, 0.72) * (shape.rx + shape.rz) * 0.75 });
  }
  return out;
}

/**
 * Cartões de folhas de uma copa (um pedaço só). A normal de cada vértice é a
 * da copa naquele ponto (a luz cai na copa inteira como num volume, não em
 * cada cartão), e a cor do vértice guarda a sombra de baixo da copa.
 */
export function leafCards(name: string, scene: Scene, shape: CrownShape, count: number, seed: number): Mesh {
  const cards = leafCardLayout(shape, count, seed);
  const pos: number[] = [];
  const nrm: number[] = [];
  const uv: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  for (const k of cards) {
    const h = k.size / 2;
    const b: [number, number, number] = [k.n[1] * k.t[2] - k.n[2] * k.t[1], k.n[2] * k.t[0] - k.n[0] * k.t[2], k.n[0] * k.t[1] - k.n[1] * k.t[0]];
    const base = pos.length / 3;
    const corners: Array<[number, number]> = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ];
    for (const [su, sv] of corners) {
      const p: [number, number, number] = [k.c[0] + (k.t[0] * su + b[0] * sv) * h, k.c[1] + (k.t[1] * su + b[1] * sv) * h, k.c[2] + (k.t[2] * su + b[2] * sv) * h];
      pos.push(p[0], p[1], p[2]);
      const ex = p[0] / (shape.rx * shape.rx);
      const ey = (p[1] - shape.cy) / (shape.ry * shape.ry);
      const ez = p[2] / (shape.rz * shape.rz);
      const l = Math.hypot(ex, ey, ez) || 1;
      nrm.push(ex / l, ey / l, ez / l);
      uv.push((su + 1) / 2, (sv + 1) / 2);
      const dy = Math.max(-1, Math.min(1, (p[1] - shape.cy) / shape.ry));
      const ao = 0.55 + 0.45 * smoothstep(-0.9, 0.8, dy);
      col.push(ao, ao, ao, 1);
    }
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  const m = new Mesh(name, scene);
  const vd = new VertexData();
  vd.positions = pos;
  vd.normals = nrm;
  vd.uvs = uv;
  vd.colors = col;
  vd.indices = idx;
  vd.applyToMesh(m, false);
  return m;
}

const leafMaterials = new WeakMap<Scene, Map<string, PBRMaterial>>();

/**
 * Material dos cartões de folhas (um por cena e cor de base, dividido entre
 * as árvores): recorte pelo alfa da textura, dois lados, vento e chuva. A cor
 * de cada árvore (instâncias) multiplica a cor de base.
 */
export function leafCardMaterial(scene: Scene, tint: Color3 = Color3.White()): PBRMaterial {
  let byTint = leafMaterials.get(scene);
  if (!byTint) leafMaterials.set(scene, (byTint = new Map()));
  const key = tint.toHexString();
  const cached = byTint.get(key);
  if (cached) return cached;
  const size = 256;
  const tex = RawTexture.CreateRGBATexture(leafClusterData(size), size, size, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE);
  tex.name = "folhas-cacho";
  tex.hasAlpha = true;
  tex.wrapU = Texture.CLAMP_ADDRESSMODE;
  tex.wrapV = Texture.CLAMP_ADDRESSMODE;
  const m = new PBRMaterial(`folhas-cartoes-${key}`, scene);
  m.albedoTexture = tex;
  m.albedoColor = tint.clone();
  m.useAlphaFromAlbedoTexture = true;
  m.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHATEST;
  m.alphaCutOff = 0.42;
  // dois lados, mas com a mesma normal (a da copa): o verso do cartão não pode
  // virar a luz para dentro da copa e escurecer
  m.backFaceCulling = false;
  m.twoSidedLighting = false;
  m.metallic = 0;
  m.roughness = 0.82;
  m.environmentIntensity = 0.4;
  addWind(m, { height: 7, amplitude: 0.12, flutter: 0.6 });
  addWet(m, { darken: 0.8, vertical: 1 });
  byTint.set(key, m);
  return m;
}
