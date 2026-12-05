import "@babylonjs/core/Meshes/instancedMesh";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { VertexBuffer } from "@babylonjs/core/Buffers/buffer";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import type { InstancedMesh } from "@babylonjs/core/Meshes/instancedMesh";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import { CreateSphere } from "@babylonjs/core/Meshes/Builders/sphereBuilder";
import { CreateCylinder } from "@babylonjs/core/Meshes/Builders/cylinderBuilder";
import { CreateLathe } from "@babylonjs/core/Meshes/Builders/latheBuilder";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { Color3, Color4 } from "@babylonjs/core/Maths/math.color";
import { Matrix, Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Scene } from "@babylonjs/core/scene";
import { type CarMaterials, mergeData, meshFrom, partData } from "./carModel";
import { type MotoSpec, type MotoStyle, profileAt } from "./specs";

/**
 * Modelo 3D de moto gerado por código (v0.12.0): quadro, tanque, banco,
 * carenagem (na esportiva), motor, escapamento, garfo com guidão, balança
 * traseira, rodas e, nas motos do trânsito, um piloto de capacete.
 *
 * Como nos carros, cada parte é um molde desenhado por instâncias.
 * Eixos da moto: +Z para a frente, +X para a direita, +Y para cima; origem no
 * chão, no meio do entre-eixos. A moto inteira (e o piloto) deita em volta do
 * eixo Z, na linha de contato dos pneus com o chão.
 */
export interface MotoMasters {
  spec: MotoSpec;
  /** Partes presas ao quadro. */
  body: Mesh[];
  /** Pintura (tanque, carenagem, rabeta): recebe a cor de cada moto. */
  paint: Mesh;
  paintDent: Mesh;
  /** Partes que viram com o guidão (garfo, mesa, guidão, para-lama da frente). */
  fork: Mesh[];
  /** Balança traseira (sobe e desce com a roda de trás). */
  arm: Mesh;
  tire: Mesh;
  rim: Mesh;
  headGlow: Mesh;
  tailGlow: Mesh;
  /** Piloto das motos do trânsito (roupa) e o capacete (com cor). */
  rider: Mesh[];
  helmet: Mesh;
  geo: MotoGeo;
}

/** Pontos da moto (no espaço dela) usados para montar e animar. */
export interface MotoGeo {
  /** Inclinação do garfo para trás (rad). */
  rake: number;
  /** Comprimento do garfo, do eixo da roda até a mesa. */
  forkLen: number;
  /** Topo do garfo (mesa). */
  head: Vector3;
  /** Eixo da balança traseira. */
  pivot: Vector3;
  /** Quadril do piloto sentado. */
  hip: Vector3;
  /** Ponto médio das manoplas (no espaço do garfo). */
  grips: Vector3;
  /** Pedaleiras do piloto (lado direito; o esquerdo é espelhado). */
  peg: Vector3;
  /** Meia largura entre as manoplas (onde a mão segura). */
  gripHalf: number;
  /** Inclinação do tronco do piloto para a frente (rad). */
  torsoLean: number;
}

interface RiderMaterials {
  jacket: PBRMaterial;
  pants: PBRMaterial;
  helmet: PBRMaterial;
}

const riderMats = new WeakMap<Scene, RiderMaterials>();
function riderMaterials(scene: Scene): RiderMaterials {
  let m = riderMats.get(scene);
  if (m) return m;
  const pbr = (name: string, c: Color3, metal: number, rough: number) => {
    const p = new PBRMaterial(name, scene);
    p.albedoColor = c;
    p.metallic = metal;
    p.roughness = rough;
    return p;
  };
  const helmet = pbr("moto-capacete", Color3.White(), 0.1, 0.25);
  helmet.clearCoat.isEnabled = true;
  m = { jacket: pbr("moto-jaqueta", new Color3(0.05, 0.055, 0.07), 0, 0.75), pants: pbr("moto-calca", new Color3(0.08, 0.1, 0.16), 0, 0.85), helmet };
  riderMats.set(scene, m);
  return m;
}

// ---------------------------------------------------------------------------
// peças

/** Tubo (cilindro) de `a` até `b`. */
function tube(scene: Scene, a: Vector3, b: Vector3, d: number, seg = 8): VertexData {
  const dir = b.subtract(a);
  const len = dir.length();
  dir.scaleInPlace(1 / Math.max(len, 1e-6));
  const m = CreateCylinder("p", { height: 1, diameter: 1, tessellation: seg }, scene);
  const q = new Quaternion();
  Quaternion.FromUnitVectorsToRef(Vector3.Up(), dir, q);
  const vd = VertexData.ExtractFromMesh(m, true, true);
  vd.transform(Matrix.Compose(new Vector3(d, len, d), q, a.add(b).scaleInPlace(0.5)));
  m.dispose();
  return vd;
}

const block = (scene: Scene, c: Vector3, size: Vector3, rot = Vector3.Zero()) => partData(CreateBox("p", { size: 1 }, scene), c, size, rot);
const blob = (scene: Scene, c: Vector3, size: Vector3, rot = Vector3.Zero(), seg = 10) => partData(CreateSphere("p", { diameter: 1, segments: seg }, scene), c, size, rot);

/**
 * Casca fechada ao longo de Z: em cada posição um anel simétrico (meio anel
 * do lado +X espelhado), com tampas nas duas pontas.
 */
function shell(
  ts: number[],
  z: (t: number) => number,
  ring: (t: number) => Array<[number, number]>,
): VertexData {
  const pos: number[] = [];
  const idx: number[] = [];
  const rings = ts.map((t) => {
    const half = ring(t);
    return [...half, ...half.slice(1, -1).reverse().map(([x, y]) => [-x, y] as [number, number])];
  });
  const M = rings[0]!.length;
  ts.forEach((t, i) => {
    for (const [x, y] of rings[i]!) pos.push(x, y, z(t));
  });
  for (let i = 0; i + 1 < ts.length; i++) {
    for (let j = 0; j < M; j++) {
      const a = i * M + j;
      const b = i * M + ((j + 1) % M);
      const c = a + M;
      const d = b + M;
      idx.push(a, c, b, b, c, d);
    }
  }
  // tampas (vértices próprios, para a quina ficar marcada)
  // a tampa de trás olha para −Z e a da frente para +Z
  for (const [k, back] of [[0, true], [ts.length - 1, false]] as const) {
    const ring0 = rings[k]!;
    const zz = z(ts[k]!);
    const base = pos.length / 3;
    const cy = ring0.reduce((s, p) => s + p[1], 0) / M;
    pos.push(0, cy, zz);
    for (const [x, y] of ring0) pos.push(x, y, zz);
    for (let j = 0; j < M; j++) {
      const a = base + 1 + j;
      const b = base + 1 + ((j + 1) % M);
      if (back) idx.push(base, a, b);
      else idx.push(base, b, a);
    }
  }
  const vd = new VertexData();
  vd.positions = pos;
  vd.indices = idx;
  const normals: number[] = [];
  VertexData.ComputeNormals(pos, idx, normals);
  vd.normals = normals;
  vd.uvs = new Array((pos.length / 3) * 2).fill(0);
  return vd;
}

/** Anel arredondado de largura `w`, de `yb` (baixo) a `yt` (alto); `belly` estreita a parte de baixo. */
function roundRing(w: number, yb: number, yt: number, belly = 0.6): Array<[number, number]> {
  const h = Math.max(0.01, yt - yb);
  const out: Array<[number, number]> = [];
  const n = 9;
  for (let i = 0; i <= n; i++) {
    // de baixo (−90°) até em cima (+90°), mais cheio no meio
    const a = -Math.PI / 2 + (Math.PI * i) / n;
    const s = Math.sin(a);
    const c = Math.cos(a);
    const wy = s < 0 ? w * (belly + (1 - belly) * c) : w;
    out.push([Math.max(0, Math.pow(c, 0.7) * wy), yb + h * (0.5 + 0.5 * Math.sign(s) * Math.pow(Math.abs(s), 0.85))]);
  }
  out[0]![0] = 0;
  out[n]![0] = 0;
  return out;
}

const stationsLin = (n: number) => Array.from({ length: n }, (_, i) => i / (n - 1));

/** Monta os moldes de um modelo de moto. */
export function buildMotoMasters(scene: Scene, spec: MotoSpec, mats: CarMaterials, detail: "high" | "low" = "high"): MotoMasters {
  const hi = detail === "high";
  const sport = spec.style === "esporte";
  // v0.19.0: scooter (rodas pequenas, escudo de pernas e assoalho) e trilha (alta, garfo longo)
  const scoot = spec.style === "scooter";
  const trail = spec.style === "trilha";
  const by = <T>(o: Record<MotoStyle, T>): T => o[spec.style];
  const r = spec.wheelRadius;
  const zf = spec.wheelbase / 2;
  const zr = -zf;
  const rake = by({ rua: 0.47, esporte: 0.42, scooter: 0.45, trilha: 0.47 });
  const forkLen = by({ rua: 0.8, esporte: 0.74, scooter: 0.68, trilha: 0.86 });
  const axis = new Vector3(0, Math.cos(rake), -Math.sin(rake));
  const head = new Vector3(0, r, zf).addInPlace(axis.scale(forkLen));
  const pivot = new Vector3(0, by({ rua: r + 0.12, esporte: r + 0.12, scooter: 0.3, trilha: r + 0.15 }), by({ rua: -0.12, esporte: -0.1, scooter: -0.08, trilha: -0.1 }));
  const sh = spec.seatHeight;
  // articulação do quadril: um pouco acima do banco
  const hip = new Vector3(0, sh + 0.1, spec.seatZ);
  // pedaleiras (na scooter, onde os pés ficam no assoalho)
  const peg = new Vector3(by({ rua: 0.17, esporte: 0.17, scooter: 0.15, trilha: 0.18 }), by({ rua: 0.34, esporte: 0.4, scooter: 0.36, trilha: 0.44 }), by({ rua: -0.16, esporte: -0.3, scooter: 0.1, trilha: -0.12 }));

  const paintParts: VertexData[] = [];
  const trimParts: VertexData[] = [];
  const chromeParts: VertexData[] = [];
  const engineParts: VertexData[] = [];
  const headParts: VertexData[] = [];
  const tailParts: VertexData[] = [];
  const plateParts: VertexData[] = [];
  const glassParts: VertexData[] = [];
  const V = (x: number, y: number, z: number) => new Vector3(x, y, z);

  // ---- quadro (tubos pretos) ----
  const tankBack = V(0, sh - 0.02, by({ rua: -0.2, esporte: -0.14, scooter: -0.2, trilha: -0.12 }));
  // trilha: motor e quadro mais altos (vão livre maior)
  const lift = trail ? 0.08 : 0;
  if (scoot) {
    // scooter: um tubo só, escondido atrás do escudo de pernas e embaixo do assoalho
    trimParts.push(tube(scene, head.add(V(0, -0.04, 0)), V(0, 0.3, 0.2), 0.06));
  } else {
    trimParts.push(tube(scene, head.add(V(0, -0.04, 0)), tankBack, 0.07));
    trimParts.push(tube(scene, head.add(V(0, -0.1, 0.02)), V(0, 0.3 + lift, 0.2), 0.06));
    trimParts.push(tube(scene, V(0, 0.3 + lift, 0.2), V(0, 0.26 + lift, -0.1), 0.05));
    trimParts.push(tube(scene, V(0, 0.26 + lift, -0.1), tankBack, 0.05));
  }
  for (const s of [-1, 1]) {
    // trilhos do banco e amortecedores traseiros (a scooter só tem o da esquerda, no câmbio)
    if (!scoot) trimParts.push(tube(scene, tankBack.add(V(s * 0.06, 0, 0)), V(s * 0.09, sh - 0.08, -0.82), 0.035, 6));
    if (!scoot || s < 0) {
      const shockTop = V(s * 0.11, sh - 0.1, sport ? -0.42 : -0.55);
      const shockBot = V(s * 0.1, r + 0.07, zr + 0.1);
      chromeParts.push(tube(scene, shockTop, shockBot, 0.045, 8));
      trimParts.push(tube(scene, shockTop, shockTop.add(shockBot).scale(0.5), 0.06, 8));
    }
    // pedaleiras (a scooter tem assoalho)
    if (!scoot) {
      trimParts.push(tube(scene, V(s * 0.08, peg.y, peg.z), V(s * peg.x, peg.y, peg.z), 0.035, 6));
      trimParts.push(tube(scene, V(s * (peg.x - 0.02), peg.y, peg.z), V(s * (peg.x + 0.02), peg.y, peg.z), 0.045, 6));
    }
  }

  // ---- motor (bloco escuro, tampas claras) ----
  if (scoot) {
    // scooter: motor e câmbio ficam na balança (lá embaixo); aqui só o miolo, sob o banco
    engineParts.push(block(scene, V(0, 0.42, -0.3), V(0.2, 0.16, 0.3)));
  } else {
    engineParts.push(block(scene, V(0, 0.4 + lift, 0.04), V(trail ? 0.2 : 0.24, 0.26, trail ? 0.3 : 0.36)));
    // cilindro inclinado para a frente, com aletas
    engineParts.push(block(scene, V(0, (sport ? 0.62 : 0.6) + lift, 0.16), V(0.2, 0.22, 0.2), V(0.45, 0, 0)));
    for (let k = 0; k < 4; k++) engineParts.push(block(scene, V(0, (sport ? 0.6 : 0.58) + lift + k * 0.035, 0.17 + k * 0.016), V(0.25, 0.012, 0.22), V(0.45, 0, 0)));
    for (const s of [-1, 1]) {
      const cover = CreateCylinder("p", { height: 0.05, diameter: trail ? 0.19 : 0.22, tessellation: hi ? 16 : 10 }, scene);
      chromeParts.push(partData(cover, V(s * (trail ? 0.11 : 0.13), 0.37 + lift, 0.0), Vector3.One(), V(0, 0, Math.PI / 2)));
    }
    // trilha: protetor de cárter
    if (trail) trimParts.push(block(scene, V(0, 0.33, 0.06), V(0.2, 0.025, 0.36), V(-0.08, 0, 0)));
  }

  // ---- escapamento (lado direito) ----
  const ex0 = V(0.04, sport ? 0.58 : 0.55, sport ? 0.32 : 0.28);
  const ex1 = V(0.12, 0.24, 0.24);
  const ex2 = V(0.16, 0.27, -0.25);
  if (!scoot && !trail) chromeParts.push(tube(scene, ex0, ex1, 0.05), tube(scene, ex1, ex2, 0.05));
  if (scoot) {
    // scooter: curva curta saindo do motor e silencioso gordo do lado direito da roda
    chromeParts.push(tube(scene, V(0.05, 0.28, -0.12), V(0.15, 0.27, -0.34), 0.045));
    engineParts.push(tube(scene, V(0.15, 0.27, -0.34), V(0.16, 0.35, -0.74), 0.1, hi ? 14 : 8));
  } else if (trail) {
    // trilha: o cano sobe pelo lado direito e o silencioso fica alto, embaixo da rabeta
    const t0 = V(0.04, 0.66, 0.3);
    const t1 = V(0.11, 0.5, 0.33);
    const t2 = V(0.15, 0.56, -0.12);
    const t3 = V(0.16, 0.64, -0.32);
    chromeParts.push(tube(scene, t0, t1, 0.05), tube(scene, t1, t2, 0.05), tube(scene, t2, t3, 0.05));
    engineParts.push(tube(scene, t3, V(0.17, 0.8, -0.84), 0.1, hi ? 14 : 8));
  } else if (sport) {
    // ponteira curta e alta
    chromeParts.push(tube(scene, ex2, V(0.17, 0.42, -0.55), 0.05));
    engineParts.push(tube(scene, V(0.17, 0.42, -0.55), V(0.18, 0.52, -0.82), 0.12, hi ? 14 : 8));
  } else {
    chromeParts.push(tube(scene, ex2, V(0.17, 0.33, -0.4), 0.05));
    chromeParts.push(tube(scene, V(0.17, 0.33, -0.4), V(0.18, 0.43, -0.86), 0.1, hi ? 14 : 8));
  }

  // ---- tanque, banco, carenagem e rabeta ----
  if (sport) {
    paintParts.push(blob(scene, V(0, sh + 0.1, 0.12), V(0.36, 0.26, 0.56), V(0.08, 0, 0), hi ? 16 : 10));
    // carenagem lateral (embaixo do tanque) e bolha da frente
    const lowW: Array<[number, number]> = [[0, 0.17], [0.4, 0.19], [0.8, 0.18], [1, 0.16]];
    paintParts.push(
      shell(
        stationsLin(hi ? 14 : 8),
        (t) => -0.02 + t * 0.56,
        (t) => roundRing(profileAt(lowW, t), 0.3 + 0.06 * t, 0.8 - 0.04 * t, 0.7),
      ),
    );
    const capW: Array<[number, number]> = [[0, 0.19], [0.3, 0.18], [0.6, 0.14], [0.85, 0.09], [1, 0.03]];
    const capTop: Array<[number, number]> = [[0, 1.03], [0.25, 1.02], [0.55, 0.95], [0.82, 0.84], [1, 0.73]];
    const capBot: Array<[number, number]> = [[0, 0.52], [0.5, 0.57], [0.85, 0.63], [1, 0.67]];
    paintParts.push(
      shell(
        stationsLin(hi ? 16 : 9),
        (t) => 0.52 + t * (spec.length / 2 - 0.52),
        (t) => roundRing(profileAt(capW, t), profileAt(capBot, t), profileAt(capTop, t), 0.55),
      ),
    );
    // rabeta alta e fina
    const tailW: Array<[number, number]> = [[0, 0.17], [0.6, 0.12], [1, 0.05]];
    // (u = 0 na frente da rabeta, 1 na ponta de trás; a casca vai de trás para a frente)
    paintParts.push(
      shell(
        stationsLin(hi ? 12 : 7),
        (t) => -spec.length / 2 + t * (spec.length / 2 - 0.16),
        (t) => {
          const u = 1 - t;
          return roundRing(profileAt(tailW, u), 0.6 + 0.2 * u, sh - 0.02 + 0.09 * u, 0.5);
        },
      ),
    );
    trimParts.push(block(scene, V(0, sh + 0.01, -0.36), V(0.26, 0.07, 0.4), V(-0.06, 0, 0)));
    // para-brisa
    glassParts.push(block(scene, V(0, 1.03, 0.6), V(0.24, 0.012, 0.2), V(-1.1, 0, 0)));
    // barriga do motor
    trimParts.push(block(scene, V(0, 0.27, 0.12), V(0.3, 0.05, 0.5)));
    // faróis na carenagem
    for (const s of [-1, 1]) headParts.push(blob(scene, V(s * 0.08, 0.8, spec.length / 2 - 0.12), V(0.12, 0.06, 0.18), V(0.3, s * 0.35, 0), 8));
  } else if (scoot) {
    // escudo de pernas inclinado como a coluna de direção, atrás da roda da frente,
    // e a "gravata" na frente dele (com o farol)
    paintParts.push(blob(scene, V(0, 0.62, 0.29), V(0.46, 0.66, 0.1), V(-0.42, 0, 0), hi ? 14 : 9));
    paintParts.push(blob(scene, V(0, 0.7, 0.355), V(0.22, 0.52, 0.09), V(-0.42, 0, 0), hi ? 12 : 8));
    // assoalho: saia pintada e tapete de borracha por cima
    paintParts.push(block(scene, V(0, 0.27, 0.11), V(0.36, 0.1, 0.54)));
    trimParts.push(block(scene, V(0, 0.33, 0.1), V(0.32, 0.02, 0.5)));
    // corpo de trás: cobre o motor e sobe até o banco (fica acima da roda de trás)
    const bw: Array<[number, number]> = [[0, 0.07], [0.25, 0.15], [0.7, 0.18], [1, 0.16]];
    const bb: Array<[number, number]> = [[0, 0.62], [0.3, 0.52], [0.55, 0.45], [0.75, 0.3], [1, 0.28]];
    const z0 = -(spec.length / 2 - 0.04);
    paintParts.push(
      shell(
        stationsLin(hi ? 14 : 8),
        (t) => z0 + t * (-0.12 - z0),
        (t) => roundRing(profileAt(bw, t), profileAt(bb, t), sh - 0.05, 0.75),
      ),
    );
    // banco comprido
    trimParts.push(block(scene, V(0, sh - 0.005, -0.42), V(0.3, 0.1, 0.66)));
    // farol na gravata
    headParts.push(blob(scene, V(0, 0.865, 0.335), V(0.17, 0.1, 0.07), V(-0.42, 0, 0), 10));
  } else if (trail) {
    // tanque estreito, abas do radiador, laterais de número e rabeta alta e fina
    paintParts.push(blob(scene, V(0, sh + 0.02, 0.1), V(0.24, 0.18, 0.4), V(0.1, 0, 0), hi ? 14 : 9));
    for (const s of [-1, 1]) {
      // abas do radiador: placas retas descendo do tanque para a frente
      paintParts.push(block(scene, V(s * 0.135, sh - 0.06, 0.17), V(0.025, 0.24, 0.32), V(0.35, 0, s * 0.12)));
      paintParts.push(block(scene, V(s * 0.12, sh - 0.1, -0.45), V(0.025, 0.17, 0.32), V(-0.1, 0, 0)));
    }
    const tailW: Array<[number, number]> = [[0, 0.12], [0.4, 0.1], [1, 0.05]];
    paintParts.push(
      shell(
        stationsLin(hi ? 12 : 7),
        (t) => -(spec.length / 2 - 0.02) + t * (spec.length / 2 - 0.14),
        (t) => {
          const u = 1 - t;
          return roundRing(profileAt(tailW, u), 0.78 + 0.14 * u, sh - 0.02 + 0.08 * u, 0.6);
        },
      ),
    );
    // banco reto e comprido (sobe por cima do tanque)
    trimParts.push(block(scene, V(0, sh + 0.01, -0.3), V(0.22, 0.07, 0.86)));
    // placa da frente com o farol pequeno
    paintParts.push(block(scene, head.add(V(0, -0.14, 0.16)), V(0.22, 0.28, 0.035), V(-0.45, 0, 0)));
    headParts.push(blob(scene, head.add(V(0, -0.12, 0.2)), V(0.1, 0.07, 0.05), Vector3.Zero(), 8));
  } else {
    paintParts.push(blob(scene, V(0, sh + 0.08, 0.04), V(0.32, 0.24, 0.52), V(0.1, 0, 0), hi ? 16 : 10));
    // tampas laterais e rabeta fina
    const tailW: Array<[number, number]> = [[0, 0.15], [0.35, 0.14], [1, 0.07]];
    paintParts.push(
      shell(
        stationsLin(hi ? 12 : 7),
        (t) => -(spec.length / 2 - 0.02) + t * (spec.length / 2 - 0.14),
        (t) => {
          const u = 1 - t;
          return roundRing(profileAt(tailW, u), 0.52 + 0.2 * u, sh - 0.04 - 0.02 * u, 0.6);
        },
      ),
    );
    trimParts.push(block(scene, V(0, sh + 0.0, -0.48), V(0.27, 0.08, 0.62), V(-0.03, 0, 0)));
    // farol redondo na carenagem pequena da frente
    trimParts.push(blob(scene, head.add(V(0, -0.1, 0.13)), V(0.24, 0.24, 0.2), Vector3.Zero(), 10));
    headParts.push(blob(scene, head.add(V(0, -0.1, 0.22)), V(0.17, 0.17, 0.06), Vector3.Zero(), 10));
  }
  // para-lama de trás (em cima da roda; na trilha a própria rabeta faz esse papel)
  for (let k = 0; k < (trail ? 0 : 5); k++) {
    const a = 0.3 + (k / 4) * 1.2;
    const c = V(0, r + Math.sin(a) * (r + 0.05), zr + Math.cos(a) * (r + 0.05) * -1);
    trimParts.push(block(scene, c, V(sport ? 0.17 : 0.12, 0.012, 0.13), V(a + Math.PI / 2, 0, 0)));
  }
  // lanterna e placa
  const tailZ = -spec.length / 2 + 0.06;
  const tailY = by({ rua: 0.72, esporte: 0.86, scooter: 0.67, trilha: 0.88 });
  // na scooter a lanterna fica na ponta do corpo de trás
  const tailLightZ = scoot ? -(spec.length / 2 - 0.04) - 0.012 : tailZ + 0.02;
  tailParts.push(block(scene, V(0, tailY, tailLightZ), V(sport ? 0.14 : 0.12, 0.05, 0.04)));
  plateParts.push(block(scene, V(0, by({ rua: 0.58, esporte: 0.62, scooter: 0.5, trilha: 0.7 }), tailZ + 0.06), V(0.19, 0.12, 0.01), V(-0.25, 0, 0)));
  trimParts.push(block(scene, V(0, by({ rua: 0.64, esporte: 0.72, scooter: 0.56, trilha: 0.78 }), tailZ + 0.12), V(0.05, 0.16, 0.05), V(-0.5, 0, 0)));

  // ---- garfo, mesa, guidão e para-lama da frente (no espaço do garfo: +Y ao longo do garfo, origem na mesa) ----
  const forkChrome: VertexData[] = [];
  const forkTrim: VertexData[] = [];
  const off = 0.035; // avanço do eixo
  for (const s of [-1, 1]) {
    forkChrome.push(tube(scene, V(s * 0.085, 0.06, off), V(s * 0.085, -forkLen * 0.55, off), 0.045, 10));
    forkTrim.push(tube(scene, V(s * 0.085, -forkLen * 0.5, off), V(s * 0.085, -forkLen + 0.02, off), 0.06, 10));
  }
  forkTrim.push(block(scene, V(0, 0.02, off - 0.01), V(0.25, 0.05, 0.09)));
  forkTrim.push(block(scene, V(0, -0.14, off - 0.01), V(0.24, 0.04, 0.08)));
  const gw = sport ? 0.3 : spec.width / 2 - 0.04;
  // scooter: coluna de direção alta e guidão recuado (o piloto senta reto, mais atrás)
  const grips = by({ rua: V(0, 0.16, -0.12), esporte: V(0, 0.0, -0.08), scooter: V(0, 0.26, -0.2), trilha: V(0, 0.14, -0.12) });
  if (sport) {
    for (const s of [-1, 1]) forkChrome.push(tube(scene, V(s * 0.1, 0.0, -0.01), V(s * gw, grips.y - 0.01, grips.z), 0.03, 8));
  } else {
    forkChrome.push(tube(scene, V(0, 0.06, 0), V(0, grips.y, grips.z * 0.4), 0.035, 8));
    for (const s of [-1, 1]) forkChrome.push(tube(scene, V(0, grips.y, grips.z * 0.4), V(s * gw, grips.y + 0.02, grips.z), 0.03, 8));
  }
  for (const s of [-1, 1]) {
    forkTrim.push(tube(scene, V(s * (gw - 0.11), grips.y, grips.z), V(s * (gw + 0.01), grips.y + 0.01, grips.z), 0.042, 8));
    // retrovisores
    const base = V(s * (gw - 0.12), grips.y + 0.02, grips.z + 0.02);
    const top = base.add(V(s * 0.08, sport ? 0.06 : 0.22, sport ? 0.12 : 0.04));
    forkChrome.push(tube(scene, base, top, 0.015, 5));
    forkTrim.push(block(scene, top.add(V(s * 0.03, 0.02, 0)), V(0.12, 0.07, 0.025)));
  }
  // para-lama da frente: em arco por cima da roda, no espaço do garfo
  const axleLocal = V(0, -forkLen, off);
  // trilha: para-lama alto, preso embaixo da mesa (quase reto, ponta para cima)
  if (trail) {
    forkTrim.push(block(scene, V(0, -0.3, 0.12), V(0.17, 0.02, 0.3), V(rake, 0, 0)));
    forkTrim.push(block(scene, V(0, -0.32, 0.33), V(0.16, 0.02, 0.16), V(rake - 0.3, 0, 0)));
  }
  for (let k = 0; k < (trail ? 0 : 6); k++) {
    // ângulo no espaço do garfo = ângulo na moto + inclinação do garfo
    const a = 0.55 + (k / 5) * 1.3 + rake;
    const c = axleLocal.add(V(0, Math.sin(a) * (r + 0.05), Math.cos(a) * (r + 0.05)));
    forkTrim.push(block(scene, c, V(sport ? 0.15 : 0.12, 0.012, 0.12), V(-(a + Math.PI / 2), 0, 0)));
  }

  // ---- balança traseira (no espaço do eixo dela: +Z para trás até a roda) ----
  const armLen = Math.hypot(pivot.y - r, pivot.z - zr);
  const armParts: VertexData[] = [];
  if (scoot) {
    // scooter: o motor e o câmbio (CVT) balançam junto com a roda: caixa grande do lado esquerdo
    armParts.push(block(scene, V(0, 0, -0.08), V(0.24, 0.2, 0.22)));
    armParts.push(block(scene, V(-0.11, 0.02, -armLen * 0.55), V(0.1, 0.17, armLen * 0.95)));
    armParts.push(block(scene, V(0.09, 0, -armLen / 2), V(0.035, 0.06, armLen + 0.06)));
  } else {
    for (const s of [-1, 1]) armParts.push(block(scene, V(s * 0.085, 0, -armLen / 2), V(0.04, 0.07, armLen + 0.06)));
    armParts.push(block(scene, V(0, 0, -0.05), V(0.2, 0.06, 0.08)));
    // corrente (lado esquerdo)
    armParts.push(block(scene, V(-0.12, 0.02, -armLen / 2), V(0.02, 0.09, armLen * 0.95)));
  }

  // ---- rodas ----
  const tw = spec.wheelWidth;
  const ri = r * 0.7;
  const tireShape = [
    V(ri, -tw / 2 + 0.008, 0),
    V(r * 0.86, -tw / 2, 0),
    V(r * 0.95, -tw * 0.4, 0),
    V(r * 0.99, -tw * 0.18, 0),
    V(r, 0, 0),
    V(r * 0.99, tw * 0.18, 0),
    V(r * 0.95, tw * 0.4, 0),
    V(r * 0.86, tw / 2, 0),
    V(ri, tw / 2 - 0.008, 0),
  ];
  const tire = CreateLathe(`moto-${spec.id}-pneu`, { shape: tireShape, tessellation: hi ? 32 : 18, sideOrientation: Mesh.DOUBLESIDE }, scene);
  tire.rotation.z = -Math.PI / 2;
  tire.bakeCurrentTransformIntoVertices();
  tire.material = mats.rubber;
  const rimParts: VertexData[] = [];
  const band = CreateLathe("p", { shape: [V(ri + 0.004, tw / 2 - 0.006, 0), V(ri - 0.012, tw / 2 - 0.01, 0), V(ri - 0.012, -tw / 2 + 0.01, 0), V(ri + 0.004, -tw / 2 + 0.006, 0)], tessellation: hi ? 32 : 18 }, scene);
  rimParts.push(partData(band, Vector3.Zero(), Vector3.One(), V(0, 0, -Math.PI / 2)));
  const hub = CreateCylinder("p", { height: Math.max(0.1, tw * 0.9), diameter: 0.1, tessellation: 12 }, scene);
  rimParts.push(partData(hub, Vector3.Zero(), Vector3.One(), V(0, 0, Math.PI / 2)));
  if (sport || scoot) {
    // liga leve de 3 raios duplos
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2 + (k % 2) * 0.18;
      rimParts.push(partData(CreateBox("p", { size: 1 }, scene), V(0, Math.cos(a) * ri * 0.52, Math.sin(a) * ri * 0.52), V(0.025, ri * 0.92, 0.035), V(-a, 0, 0)));
    }
  } else {
    // raios de arame, cruzados de um lado e do outro
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2;
      const s = k % 2 ? 1 : -1;
      const inner = V(s * 0.04, Math.cos(a + 0.3) * 0.045, Math.sin(a + 0.3) * 0.045);
      const outer = V(0, Math.cos(a) * (ri - 0.01), Math.sin(a) * (ri - 0.01));
      rimParts.push(tube(scene, inner, outer, 0.006, 4));
    }
  }
  // disco de freio
  const disc = CreateCylinder("p", { height: 0.006, diameter: ri * 1.25, tessellation: 20 }, scene);
  rimParts.push(partData(disc, V(-0.07, 0, 0), Vector3.One(), V(0, 0, Math.PI / 2)));
  const rim = meshFrom(`moto-${spec.id}-aro`, mergeData(rimParts), scene);
  rim.material = sport || scoot ? mats.alloy : mats.chrome;

  // ---- piloto (trânsito): sentado, mãos nas manoplas, pés nas pedaleiras ----
  const rm = riderMaterials(scene);
  const torsoLean = by({ rua: 0.3, esporte: 0.85, scooter: 0.18, trilha: 0.32 });
  const shoulder = hip.add(V(0, Math.cos(torsoLean) * 0.52, Math.sin(torsoLean) * 0.52));
  const gripWorld = (s: number) => head.add(rotX(V(s * (gw - 0.05), grips.y, grips.z), -rake));
  const knee = (s: number) => V(s * (trail ? 0.2 : 0.17), hip.y + by({ rua: -0.02, esporte: 0.02, scooter: -0.04, trilha: -0.06 }), hip.z + by({ rua: 0.4, esporte: 0.32, scooter: 0.4, trilha: 0.36 }));
  const jacket: VertexData[] = [];
  const pants: VertexData[] = [];
  jacket.push(blob(scene, hip.add(shoulder).scale(0.5).addInPlace(V(0, 0.02, 0)), V(0.38, 0.6, 0.25), V(torsoLean, 0, 0), 10));
  for (const s of [-1, 1]) {
    const sh0 = shoulder.add(V(s * 0.19, -0.04, 0));
    const g = gripWorld(s);
    const elbow = sh0.add(g).scale(0.5).addInPlace(V(s * 0.06, -0.06, -0.02));
    jacket.push(tube(scene, sh0, elbow, 0.1, 8), tube(scene, elbow, g, 0.085, 8));
    jacket.push(blob(scene, g, V(0.08, 0.08, 0.1), Vector3.Zero(), 6));
    const h0 = hip.add(V(s * 0.11, 0, 0));
    pants.push(tube(scene, h0, knee(s), 0.16, 8));
    const foot = V(s * (peg.x + 0.02), peg.y + 0.04, peg.z - 0.02);
    pants.push(tube(scene, knee(s), foot, 0.12, 8));
    pants.push(block(scene, foot.add(V(0, -0.02, 0.07)), V(0.1, 0.08, 0.24)));
  }
  pants.push(blob(scene, hip.add(V(0, 0.02, -0.02)), V(0.36, 0.2, 0.3), Vector3.Zero(), 8));
  const helmetC = shoulder.add(V(0, 0.2, 0.08 + Math.sin(torsoLean) * 0.06));
  const helmet = meshFrom(`moto-${spec.id}-capacete`, mergeData([blob(scene, helmetC, V(0.28, 0.29, 0.31), Vector3.Zero(), hi ? 14 : 8)]), scene);
  helmet.material = rm.helmet;
  helmet.registerInstancedBuffer(VertexBuffer.ColorKind, 4);
  helmet.instancedBuffers.color = new Color4(1, 1, 1, 1);
  jacket.push(block(scene, helmetC.add(V(0, -0.01, 0.14)), V(0.22, 0.09, 0.04), V(-0.2, 0, 0))); // viseira escura
  const riderJacket = meshFrom(`moto-${spec.id}-piloto-jaqueta`, mergeData(jacket), scene);
  riderJacket.material = rm.jacket;
  const riderPants = meshFrom(`moto-${spec.id}-piloto-calca`, mergeData(pants), scene);
  riderPants.material = rm.pants;

  // ---- moldes ----
  const paint = meshFrom(`moto-${spec.id}-pintura`, mergeData(paintParts), scene);
  paint.material = mats.paint;
  paint.registerInstancedBuffer(VertexBuffer.ColorKind, 4);
  paint.instancedBuffers.color = new Color4(1, 1, 1, 1);
  const paintDent = dentedMoto(paint);
  paintDent.material = mats.paint;
  paintDent.registerInstancedBuffer(VertexBuffer.ColorKind, 4);
  paintDent.instancedBuffers.color = new Color4(1, 1, 1, 1);
  const named = (n: string, parts: VertexData[], mat: PBRMaterial) => {
    const m = meshFrom(`moto-${spec.id}-${n}`, mergeData(parts), scene);
    m.material = mat;
    return m;
  };
  const body = [
    paint,
    named("quadro", trimParts, mats.trim),
    named("cromado", chromeParts, mats.chrome),
    named("motor", engineParts, mats.trim),
    named("farol", headParts, mats.lensHead),
    named("lanterna", tailParts, mats.lensTail),
    named("placa", plateParts, mats.plate),
  ];
  if (glassParts.length) body.push(named("parabrisa", glassParts, mats.glass));
  const fork = [named("garfo", forkChrome, mats.chrome), named("garfo-preto", forkTrim, mats.trim)];
  const arm = named("balanca", armParts, mats.trim);
  const glowAt = sport
    ? [-1, 1].map((s) => blob(scene, V(s * 0.08, 0.8, spec.length / 2 - 0.1), V(0.1, 0.05, 0.16), V(0.3, s * 0.35, 0), 6))
    : scoot
      ? [blob(scene, V(0, 0.868, 0.345), V(0.15, 0.085, 0.05), V(-0.42, 0, 0), 8)]
      : trail
        ? [blob(scene, head.add(V(0, -0.12, 0.215)), V(0.085, 0.06, 0.04), Vector3.Zero(), 8)]
        : [blob(scene, head.add(V(0, -0.1, 0.235)), V(0.15, 0.15, 0.05), Vector3.Zero(), 8)];
  const headGlow = named("farol-aceso", glowAt, mats.glowHead);
  const tailGlow = named("lanterna-acesa", [block(scene, V(0, tailY, tailLightZ - 0.015), V(sport ? 0.13 : 0.11, 0.045, 0.03))], mats.glowTail);
  for (const m of [...body, paintDent, ...fork, arm, tire, rim, headGlow, tailGlow, riderJacket, riderPants, helmet]) {
    m.isPickable = false;
    m.isVisible = false;
  }
  return {
    spec,
    body,
    paint,
    paintDent,
    fork,
    arm,
    tire,
    rim,
    headGlow,
    tailGlow,
    rider: [riderJacket, riderPants],
    helmet,
    geo: { rake, forkLen, head, pivot, hip, grips, peg, gripHalf: gw - 0.05, torsoLean },
  };
}

/** Gira `v` em volta do eixo X (mesma convenção do Babylon: +ângulo leva +Y para +Z). */
function rotX(v: Vector3, a: number): Vector3 {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return new Vector3(v.x, v.y * c - v.z * s, v.y * s + v.z * c);
}

/** Pintura amassada: tanque e carenagem com mossas e a frente um pouco afundada. */
function dentedMoto(paint: Mesh): Mesh {
  const pos = paint.getVerticesData(VertexBuffer.PositionKind)!.slice();
  const idx = paint.getIndices()!.slice();
  for (let i = 0; i < pos.length; i += 3) {
    const x = pos[i]!;
    const y = pos[i + 1]!;
    const z = pos[i + 2]!;
    const wob = Math.sin(x * 23 + y * 7.1) * Math.sin(z * 13.3 - y * 5.7);
    const dent = Math.max(0, wob) * 0.025;
    pos[i] = x - Math.sign(x) * dent;
    pos[i + 1] = y - dent * 0.6;
    pos[i + 2] = z - Math.max(0, z - 0.6) * 0.12;
  }
  const normals: number[] = [];
  VertexData.ComputeNormals(pos, idx, normals);
  const vd = new VertexData();
  vd.positions = pos;
  vd.indices = idx;
  vd.normals = normals;
  vd.uvs = paint.getVerticesData(VertexBuffer.UVKind) ?? new Array((pos.length / 3) * 2).fill(0);
  const m = new Mesh(`${paint.name}-amassada`, paint.getScene());
  vd.applyToMesh(m);
  return m;
}

/** Posição (no espaço da moto) das duas rodas: da frente e de trás. */
export function motoWheelMounts(spec: MotoSpec): Vector3[] {
  return [new Vector3(0, 0, spec.wheelbase / 2), new Vector3(0, 0, -spec.wheelbase / 2)];
}

/**
 * Nós de uma moto na cena: o corpo que deita, o garfo que vira com o guidão,
 * as rodas que giram e sobem e descem, e o banco onde o piloto senta.
 */
export class MotoRig {
  /** Tudo o que deita junto (moto e piloto). */
  readonly lean: TransformNode;
  /** Quadril do piloto (o jogador senta aqui). */
  readonly seat: TransformNode;
  readonly instances: InstancedMesh[] = [];
  readonly frontSpin: TransformNode;
  readonly rearSpin: TransformNode;
  private readonly steerNode: TransformNode;
  private readonly front: TransformNode;
  private readonly rear: TransformNode;
  private readonly arm: TransformNode;
  private readonly rider: InstancedMesh[] = [];
  private readonly helmet: InstancedMesh;
  /** Manoplas e pedaleiras (esquerda, direita): onde o piloto apoia mãos e pés. */
  private readonly gripNodes: [TransformNode, TransformNode];
  private readonly pegNodes: [TransformNode, TransformNode];
  /** Inclinação atual (rad, + para a direita) e esterço do guidão (rad). */
  leanAngle = 0;

  constructor(
    id: string,
    scene: Scene,
    private readonly masters: MotoMasters,
    root: TransformNode,
  ) {
    const g = masters.geo;
    const spec = masters.spec;
    this.lean = new TransformNode(`moto-deita-${id}`, scene);
    this.lean.parent = root;
    this.seat = new TransformNode(`moto-banco-${id}`, scene);
    this.seat.parent = this.lean;
    this.seat.position.copyFrom(g.hip);
    const forkNode = new TransformNode(`moto-garfo-${id}`, scene);
    forkNode.parent = this.lean;
    forkNode.position.copyFrom(g.head);
    forkNode.rotation.x = -g.rake;
    this.steerNode = new TransformNode(`moto-guidao-${id}`, scene);
    this.steerNode.parent = forkNode;
    for (const m of masters.fork) this.add(m, this.steerNode);
    const anchor = (name: string, parent: TransformNode, p: Vector3) => {
      const n = new TransformNode(`moto-${name}-${id}`, scene);
      n.parent = parent;
      n.position.copyFrom(p);
      return n;
    };
    this.gripNodes = [
      anchor("manopla-e", this.steerNode, new Vector3(-g.gripHalf, g.grips.y, g.grips.z)),
      anchor("manopla-d", this.steerNode, new Vector3(g.gripHalf, g.grips.y, g.grips.z)),
    ];
    this.pegNodes = [anchor("pedal-e", this.lean, new Vector3(-g.peg.x, g.peg.y, g.peg.z)), anchor("pedal-d", this.lean, new Vector3(g.peg.x, g.peg.y, g.peg.z))];
    this.front = new TransformNode(`moto-roda-f-${id}`, scene);
    this.front.parent = this.steerNode;
    this.front.position.set(0, -g.forkLen, 0.035);
    this.frontSpin = new TransformNode(`moto-roda-f-giro-${id}`, scene);
    this.frontSpin.parent = this.front;
    this.arm = new TransformNode(`moto-balanca-${id}`, scene);
    this.arm.parent = this.lean;
    this.arm.position.copyFrom(g.pivot);
    this.add(masters.arm, this.arm);
    this.rear = new TransformNode(`moto-roda-t-${id}`, scene);
    this.rear.parent = this.lean;
    this.rear.position.set(0, spec.wheelRadius, -spec.wheelbase / 2);
    this.rearSpin = new TransformNode(`moto-roda-t-giro-${id}`, scene);
    this.rearSpin.parent = this.rear;
    for (const spin of [this.frontSpin, this.rearSpin]) for (const m of [masters.tire, masters.rim]) this.add(m, spin);
    for (const m of masters.rider) this.rider.push(this.add(m, this.lean));
    this.helmet = this.add(masters.helmet, this.lean);
    this.rider.push(this.helmet);
    this.setRider(false);
    this.pose(0, 0, 0, 0);
  }

  private add(m: Mesh, parent: TransformNode): InstancedMesh {
    const inst = m.createInstance(`${m.name}-${this.lean.name}`);
    inst.parent = parent;
    inst.isPickable = false;
    this.instances.push(inst);
    return inst;
  }

  /** Piloto do trânsito sentado (ou não), com o capacete na cor dada. */
  setRider(on: boolean, helmet: readonly [number, number, number] = [0.9, 0.9, 0.9]): void {
    for (const i of this.rider) i.setEnabled(on);
    if (on) this.helmet.instancedBuffers.color = new Color4(helmet[0], helmet[1], helmet[2], 1);
  }

  get hasRider(): boolean {
    return this.helmet.isEnabled();
  }

  /**
   * Pose da moto: inclinação (rad, + direita), esterço, e quanto cada roda
   * desceu em relação ao repouso (m, + para baixo: suspensão esticada).
   */
  pose(lean: number, steer: number, frontDrop: number, rearDrop: number): void {
    this.leanAngle = lean;
    this.lean.rotation.z = -lean;
    this.steerNode.rotation.y = steer;
    const g = this.masters.geo;
    this.front.position.y = -g.forkLen - frontDrop;
    const spec = this.masters.spec;
    const ry = spec.wheelRadius - rearDrop;
    this.rear.position.y = ry;
    // a balança (modelada reta para trás) aponta do eixo dela para o eixo da roda
    this.arm.rotation.x = -Math.atan2(g.pivot.y - ry, g.pivot.z + spec.wheelbase / 2);
  }

  /** Onde o piloto (o jogador) apoia o corpo, no mundo, neste quadro. */
  riderTargets(): { hip: Vector3; grips: [Vector3, Vector3]; pegs: [Vector3, Vector3]; forward: Vector3; up: Vector3; right: Vector3; torsoLean: number } {
    this.lean.computeWorldMatrix(true);
    const m = this.lean.getWorldMatrix();
    const dir = (x: number, y: number, z: number) => Vector3.TransformNormal(new Vector3(x, y, z), m).normalize();
    const at = (n: TransformNode) => {
      for (const p of [n.parent as TransformNode, n]) p.computeWorldMatrix(true);
      return n.getAbsolutePosition().clone();
    };
    this.steerNode.parent && (this.steerNode.parent as TransformNode).computeWorldMatrix(true);
    return {
      hip: at(this.seat),
      grips: [at(this.gripNodes[0]), at(this.gripNodes[1])],
      pegs: [at(this.pegNodes[0]), at(this.pegNodes[1])],
      forward: dir(0, 0, 1),
      up: dir(0, 1, 0),
      right: dir(1, 0, 0),
      torsoLean: this.masters.geo.torsoLean,
    };
  }

  spin(front: number, rear: number): void {
    this.frontSpin.rotation.x = front;
    this.rearSpin.rotation.x = rear;
  }
}
