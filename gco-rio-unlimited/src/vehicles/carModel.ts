import "@babylonjs/core/Meshes/instancedMesh";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { VertexBuffer } from "@babylonjs/core/Buffers/buffer";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import { CreateSphere } from "@babylonjs/core/Meshes/Builders/sphereBuilder";
import { CreateCylinder } from "@babylonjs/core/Meshes/Builders/cylinderBuilder";
import { CreateLathe } from "@babylonjs/core/Meshes/Builders/latheBuilder";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { Color3, Color4 } from "@babylonjs/core/Maths/math.color";
import { Matrix, Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Scene } from "@babylonjs/core/scene";
import { type CarSpec, profileAt } from "./specs";

/**
 * Modelo 3D de carro gerado por código a partir das medidas e dos perfis do
 * modelo: carroceria "esculpida" por seções transversais (capô, para-brisa,
 * teto, porta-malas e caixas de roda), vidros, colunas, faróis, lanternas,
 * grade, para-choques, retrovisores e rodas com pneu e liga leve.
 *
 * Cada parte é um molde (malha mestra) desenhado por instâncias: todos os
 * carros do mesmo modelo saem numa só chamada de desenho por parte, cada um
 * com a sua cor de pintura.
 *
 * Eixos do carro: +Z para a frente, +X para a direita, +Y para cima; origem
 * no chão, no meio do entre-eixos.
 */
export interface CarMasters {
  spec: CarSpec;
  /** Partes da carroceria (todas presas ao nó do carro). */
  body: Mesh[];
  /** Pintura: recebe a cor de cada carro. */
  paint: Mesh;
  /** A mesma pintura amassada (frente e traseira afundadas, mossas nas laterais): carro batido. */
  paintDent: Mesh;
  tire: Mesh;
  rim: Mesh;
  /** Brilho dos faróis e lanternas (só no carro dirigido, à noite ou ao frear). */
  headGlow: Mesh;
  tailGlow: Mesh;
}

export interface CarMaterials {
  paint: PBRMaterial;
  glass: PBRMaterial;
  trim: PBRMaterial;
  chrome: PBRMaterial;
  lensHead: PBRMaterial;
  lensTail: PBRMaterial;
  plate: PBRMaterial;
  rubber: PBRMaterial;
  alloy: PBRMaterial;
  glowHead: PBRMaterial;
  glowTail: PBRMaterial;
}

export function createCarMaterials(scene: Scene): CarMaterials {
  const pbr = (name: string, color: Color3, metallic: number, roughness: number) => {
    const m = new PBRMaterial(name, scene);
    m.albedoColor = color;
    m.metallic = metallic;
    m.roughness = roughness;
    return m;
  };
  // tinta metálica com verniz: base com flocos (metal + rugosidade média) e
  // camada transparente lisa por cima, que dá o reflexo nítido do céu
  const paint = pbr("carro-pintura", Color3.White(), 0.45, 0.38);
  paint.clearCoat.isEnabled = true;
  paint.clearCoat.intensity = 1;
  paint.clearCoat.roughness = 0.04;
  paint.environmentIntensity = 1.1;
  const glass = pbr("carro-vidro", new Color3(0.015, 0.02, 0.025), 0, 0.04);
  glass.environmentIntensity = 1.35;
  const trim = pbr("carro-plastico", new Color3(0.03, 0.03, 0.032), 0, 0.62);
  const chrome = pbr("carro-cromado", new Color3(0.85, 0.86, 0.88), 1, 0.12);
  const lensHead = pbr("carro-farol", new Color3(0.75, 0.78, 0.8), 0.6, 0.08);
  lensHead.clearCoat.isEnabled = true;
  const lensTail = pbr("carro-lanterna", new Color3(0.55, 0.02, 0.02), 0, 0.12);
  lensTail.emissiveColor = new Color3(0.18, 0, 0);
  lensTail.clearCoat.isEnabled = true;
  const plate = pbr("carro-placa", new Color3(0.9, 0.9, 0.86), 0, 0.5);
  const rubber = pbr("carro-pneu", new Color3(0.035, 0.035, 0.038), 0, 0.88);
  // liga leve: metal acetinado (reflete o céu sem virar um espelho escuro)
  const alloy = pbr("carro-roda", new Color3(0.86, 0.87, 0.89), 0.75, 0.32);
  const glowHead = pbr("carro-farol-aceso", Color3.Black(), 0, 1);
  glowHead.emissiveColor = new Color3(1, 0.96, 0.85);
  glowHead.emissiveIntensity = 3;
  const glowTail = pbr("carro-lanterna-acesa", Color3.Black(), 0, 1);
  glowTail.emissiveColor = new Color3(1, 0.05, 0.03);
  glowTail.emissiveIntensity = 2.5;
  return { paint, glass, trim, chrome, lensHead, lensTail, plate, rubber, alloy, glowHead, glowTail };
}

// ---------------------------------------------------------------------------
// geometria

const smooth = (e0: number, e1: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

/** Forma em planta: retângulo de cantos arredondados (superelipse); meia largura relativa em t (0 = trás, 1 = frente). */
export const plan = (t: number): number => Math.pow(Math.max(0, 1 - Math.pow(Math.abs(2 * t - 1), 5)), 1 / 5);

/** Estações ao longo do carro, mais densas nas pontas (onde a forma muda mais). */
function stations(t0: number, t1: number, n: number): number[] {
  return Array.from({ length: n }, (_, i) => t0 + (t1 - t0) * (0.5 - 0.5 * Math.cos((Math.PI * i) / (n - 1))));
}

/** Arco de pontos (centro, raio, ângulos) em XY. */
function arc(out: Array<[number, number]>, cx: number, cy: number, r: number, a0: number, a1: number, steps: number) {
  for (let i = 1; i <= steps; i++) {
    const a = a0 + ((a1 - a0) * i) / steps;
    out.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
  }
}

/**
 * Malha "esculpida": cada estação é um anel (meio anel do lado +X,
 * espelhado). `classify` decide a parte de cada faixa entre dois pontos do
 * anel; uma malha por parte.
 */
function loft(
  ts: number[],
  ring: (t: number) => { pts: Array<[number, number]>; kinds: string[] },
  z: (t: number) => number,
  classify: (kind: string, t: number) => string | null,
): Map<string, VertexData> {
  const rings = ts.map((t) => ring(t));
  // anel completo: lado +X (de baixo para cima) e depois o lado -X (de cima para baixo)
  const full = rings.map((r) => [...r.pts, ...r.pts.slice(0, -1).reverse().map(([x, y]) => [-x, y] as [number, number])]);
  const kindsFull = rings[0]!.kinds.concat([...rings[0]!.kinds].reverse());
  const M = full[0]!.length;
  const positions: number[] = [];
  ts.forEach((t, i) => {
    for (const [x, y] of full[i]!) positions.push(x, y, z(t));
  });
  const parts = new Map<string, number[]>();
  for (let i = 0; i + 1 < ts.length; i++) {
    const tm = (ts[i]! + ts[i + 1]!) / 2;
    for (let j = 0; j + 1 < M; j++) {
      const kind = kindsFull[j]!;
      const part = classify(kind, tm);
      if (!part) continue;
      const a = i * M + j;
      const b = a + 1;
      const c = a + M;
      const d = c + 1;
      const idx = parts.get(part) ?? [];
      idx.push(a, c, b, b, c, d);
      parts.set(part, idx);
    }
  }
  const out = new Map<string, VertexData>();
  for (const [part, indices] of parts) {
    // cada parte com os próprios vértices (sem misturar normais entre materiais)
    const map = new Map<number, number>();
    const pos: number[] = [];
    const ind: number[] = [];
    for (const v of indices) {
      let n = map.get(v);
      if (n === undefined) {
        n = pos.length / 3;
        map.set(v, n);
        pos.push(positions[v * 3]!, positions[v * 3 + 1]!, positions[v * 3 + 2]!);
      }
      ind.push(n);
    }
    const vd = new VertexData();
    vd.positions = pos;
    vd.indices = ind;
    const normals: number[] = [];
    VertexData.ComputeNormals(pos, ind, normals);
    vd.normals = normals;
    vd.uvs = new Array((pos.length / 3) * 2).fill(0);
    out.set(part, vd);
  }
  return out;
}

/** Peça simples (caixa/esfera) já posicionada, como VertexData. */
export function partData(mesh: Mesh, pos: Vector3, scale = Vector3.One(), rot = Vector3.Zero()): VertexData {
  const m = Matrix.Compose(scale, Quaternion.RotationYawPitchRoll(rot.y, rot.x, rot.z), pos);
  const vd = VertexData.ExtractFromMesh(mesh, true, true);
  vd.transform(m);
  mesh.dispose();
  return vd;
}

export function mergeData(list: VertexData[]): VertexData {
  const base = list[0]!;
  if (list.length > 1) base.merge(list.slice(1), true);
  return base;
}

export function meshFrom(name: string, vd: VertexData, scene: Scene): Mesh {
  const m = new Mesh(name, scene);
  if (!vd.uvs && vd.positions) vd.uvs = new Array((vd.positions.length / 3) * 2).fill(0);
  vd.applyToMesh(m);
  return m;
}

/** Monta os moldes de um modelo de carro. */
export function buildCarMasters(scene: Scene, spec: CarSpec, mats: CarMaterials, detail: "high" | "low" = "high"): CarMasters {
  const L = spec.length;
  const W = spec.width;
  const r = spec.wheelRadius;
  const z = (t: number) => -L / 2 + t * L;
  const belt = (t: number) => profileAt(spec.profile.belt, t);
  const axles = [-spec.wheelbase / 2, spec.wheelbase / 2];
  const archR = r + 0.055;
  const hi = detail === "high";

  // ---- carroceria (abaixo da linha de cintura) ----
  const bottom = (t: number) => {
    let y = spec.clearance + 0.16 * smooth(0.09, 0, t) + 0.13 * smooth(0.92, 1, t);
    const zz = z(t);
    for (const az of axles) {
      const dz = zz - az;
      if (Math.abs(dz) < archR) y = Math.max(y, r + Math.sqrt(archR * archR - dz * dz) - 0.03);
    }
    return y;
  };
  const bed = spec.bed;
  const inBed = (t: number) => !!bed && t >= bed.t0 && t <= bed.t1;
  const bodyRing = (t: number) => {
    const w = Math.max(0.015, (W / 2) * plan(t));
    const yb = bottom(t);
    const yt = Math.max(yb + 0.04, belt(t));
    const h = yt - yb;
    const rb = Math.min(0.07, h / 4, w * 0.3);
    // na caçamba a borda de cima é quase reta (a parede é fina)
    const rt = inBed(t) ? Math.min(0.035, h / 3, w * 0.3) : Math.min(0.17, h / 3, w * 0.45);
    const pts: Array<[number, number]> = [[0, yb]];
    const kinds: string[] = [];
    pts.push([w - rb, yb]);
    kinds.push("fundo");
    arc(pts, w - rb, yb + rb, rb, -Math.PI / 2, 0, 2);
    kinds.push("fundo", "fundo");
    // lateral levemente abaulada e recolhida no alto (como a lataria real)
    pts.push([w, yb + rb + (h - rb - rt) * 0.45]);
    pts.push([w - 0.012, yt - rt]);
    kinds.push("lado", "lado");
    arc(pts, w - rt - 0.012, yt - rt, rt, 0, Math.PI / 2, hi ? 4 : 2);
    for (let k = 0; k < (hi ? 4 : 2); k++) kinds.push("ombro");
    if (bed) {
      // picape: três pontos a mais em todo anel (o loft pede o mesmo número).
      // Na caçamba: topo da parede, parede de dentro até o assoalho e o
      // assoalho até o meio; fora dela os três ficam no próprio topo.
      const xa = w - rt - 0.012;
      const xi = Math.max(0.01, xa - bed.wall);
      const open = inBed(t);
      const yf = open ? Math.min(bed.floor, yt - 0.05) : yt;
      pts.push([xi, yt], [xi, yf], [0, yf]);
      kinds.push("topo", "cacamba", "cacamba");
    } else {
      pts.push([0, yt]);
      kinds.push("topo");
    }
    return { pts, kinds };
  };
  // na picape, estações coladas nas pontas da caçamba (a tampa e a parede da cabine saem retas)
  const bodyTs = stations(0, 1, hi ? 60 : 30);
  if (bed) {
    const e = 0.0005;
    bodyTs.push(bed.t0 - e, bed.t0 + e, bed.t1 - e, bed.t1 + e);
    bodyTs.sort((a, b) => a - b);
  }
  const bodyParts = loft(bodyTs, bodyRing, z, (kind, t) => {
    if (kind === "fundo") return "fundo";
    // a caçamba por dentro é revestida (plástico preto); fora dela, o mesmo topo pintado
    if (kind === "cacamba") return inBed(t) ? "fundo" : "pintura";
    return "pintura";
  });

  // ---- habitáculo: vidros, colunas e teto ----
  const roofPts = spec.profile.roof;
  const tg0 = roofPts[0]![0];
  const tg1 = roofPts[roofPts.length - 1]![0];
  const [tp0, tp1] = spec.profile.roofPanel;
  const tB = (tp0 + tp1) / 2 + 0.03; // coluna do meio (B)
  const tumble = spec.tumble ?? 0.3;
  const win = spec.windows;
  const greenRing = (t: number) => {
    const yb = belt(t) - 0.012;
    const yt = Math.max(yb + 0.004, profileAt(roofPts, t));
    const h = yt - yb;
    const wb = Math.max(0.2, (W / 2) * plan(t) - 0.06);
    const wt = Math.max(0.2, wb - h * tumble);
    const rc = Math.min(0.11, h / 2, wt * 0.4);
    const pts: Array<[number, number]> = [[wb, yb]];
    const kinds: string[] = [];
    if (win) {
      // van: janela até uma altura e lataria daí até o teto
      const yw = Math.min(yb + win.height, yt - rc - 0.002);
      pts.push([wb - (yw - yb) * tumble, yw]);
      kinds.push("lado");
      pts.push([wt + rc * 0.3, yt - rc]);
      kinds.push("alto");
    } else {
      pts.push([wt + rc * 0.3, yt - rc]);
      kinds.push("lado");
    }
    arc(pts, wt - rc * 0.7, yt - rc, rc, 0, Math.PI / 2, 3);
    kinds.push("canto", "canto", "canto");
    pts.push([0, yt]);
    kinds.push("topo");
    return { pts, kinds };
  };
  const greenParts = loft(stations(tg0, tg1, hi ? 44 : 22), greenRing, z, (kind, t) => {
    if (kind === "canto" || kind === "alto") return "pintura"; // colunas A e C e bordas do teto
    if (kind === "topo") return t >= tp0 && t <= tp1 ? "pintura" : "vidro";
    // van: vidro só nas janelas
    if (win) return win.spans.some(([a, b]) => t >= a && t <= b) ? "vidro" : "pintura";
    // laterais: vidro, com a coluna B em preto e a coluna C pintada
    if (Math.abs(t - tB) < 0.014) return "plastico";
    if (spec.pillars?.some((tp) => Math.abs(t - tp) < 0.012)) return "plastico";
    if (t < tp0 + 0.01 && spec.body !== "hatch") return "pintura";
    return "vidro";
  });
  // o habitáculo é um meio anel: o "fundo" dele fica escondido dentro da carroceria

  // ---- peças ----
  const paintExtra: VertexData[] = [];
  const trimParts: VertexData[] = [];
  const headParts: VertexData[] = [];
  const tailParts: VertexData[] = [];
  const plateParts: VertexData[] = [];
  const box = () => CreateBox("p", { size: 1 }, scene);
  const sphere = (seg: number) => CreateSphere("p", { diameter: 1, segments: seg }, scene);
  const wAt = (t: number) => (W / 2) * plan(t);

  // faróis e lanternas embutidos nos cantos
  const tH = 0.955;
  const tT = 0.035;
  for (const s of [-1, 1]) {
    // faróis e lanternas embutidos: lentes achatadas que mal saem da lataria
    headParts.push(partData(sphere(hi ? 12 : 6), new Vector3(s * (wAt(tH) - 0.27), belt(tH) - 0.085, z(tH) - 0.035), new Vector3(0.46, 0.11, 0.3), new Vector3(0, s * 0.42, 0)));
    tailParts.push(partData(box(), new Vector3(s * (wAt(tT + 0.012) - 0.22), belt(0.06) - 0.085, z(tT) + 0.012), new Vector3(0.4, 0.1, 0.06), new Vector3(0, -s * 0.38, 0)));
    trimParts.push(partData(box(), new Vector3(s * (wAt(tT + 0.012) - 0.22), belt(0.06) - 0.085, z(tT) + 0.022), new Vector3(0.43, 0.125, 0.05), new Vector3(0, -s * 0.38, 0)));
  }
  // grade, para-choques e soleiras em plástico preto
  const yNose = spec.clearance + 0.26;
  trimParts.push(partData(box(), new Vector3(0, yNose + 0.07, z(0.993) - 0.07), new Vector3(W * 0.42, 0.15, 0.16)));
  trimParts.push(partData(box(), new Vector3(0, spec.clearance + 0.17, z(0.985) - 0.02), new Vector3(W * 0.7, 0.07, 0.2)));
  trimParts.push(partData(box(), new Vector3(0, spec.clearance + 0.19, z(0.015) + 0.02), new Vector3(W * 0.7, 0.07, 0.2)));
  for (const s of [-1, 1]) {
    trimParts.push(partData(box(), new Vector3(s * (W / 2 - 0.04), spec.clearance + 0.05, 0), new Vector3(0.05, 0.08, spec.wheelbase - 2 * archR - 0.05)));
    // caixa de roda: parede interna escura atrás de cada roda
    for (const az of axles) {
      // a parede da caixa de roda para abaixo da lataria (o capô do esportivo é
      // baixo) e, na caçamba, abaixo do assoalho
      const tAx = (az + L / 2) / L;
      const y1 = Math.min(2 * r + 0.13, belt(tAx) - 0.06, inBed(tAx) ? bed!.floor - 0.01 : Infinity);
      trimParts.push(partData(box(), new Vector3(s * (spec.track / 2 - spec.wheelWidth / 2 - 0.06), (0.03 + y1) / 2, az), new Vector3(0.02, y1 - 0.03, 2 * archR)));
    }
    // retrovisores (pintados) na base da coluna A
    const tm = Math.min(tg1 - 0.03, 0.73);
    paintExtra.push(partData(box(), new Vector3(s * (wAt(tm) + 0.07), belt(tm) + 0.1, z(tm)), new Vector3(0.14, 0.1, 0.2)));
    trimParts.push(partData(box(), new Vector3(s * (wAt(tm) + 0.01), belt(tm) + 0.08, z(tm) + 0.02), new Vector3(0.06, 0.05, 0.08)));
  }
  // fundo do carro
  trimParts.push(partData(box(), new Vector3(0, spec.clearance + 0.02, 0), new Vector3(W - 0.2, 0.03, L * 0.86)));
  // placas (frente e traseira)
  plateParts.push(partData(box(), new Vector3(0, yNose - 0.02, z(1) - 0.035), new Vector3(0.44, 0.13, 0.03)));
  plateParts.push(partData(box(), new Vector3(0, belt(0.03) - 0.22, z(0) + 0.05), new Vector3(0.44, 0.13, 0.03)));

  const paintData = mergeData([bodyParts.get("pintura")!, greenParts.get("pintura")!, ...paintExtra]);
  const paint = meshFrom(`carro-${spec.id}-pintura`, paintData, scene);
  paint.material = mats.paint;
  paint.registerInstancedBuffer(VertexBuffer.ColorKind, 4);
  paint.instancedBuffers.color = new Color4(1, 1, 1, 1);
  const paintDent = dentedCopy(paint, spec);
  paintDent.material = mats.paint;
  paintDent.registerInstancedBuffer(VertexBuffer.ColorKind, 4);
  paintDent.instancedBuffers.color = new Color4(1, 1, 1, 1);
  const glass = meshFrom(`carro-${spec.id}-vidros`, greenParts.get("vidro")!, scene);
  glass.material = mats.glass;
  const trimList = [...trimParts, bodyParts.get("fundo")!];
  if (greenParts.get("plastico")) trimList.push(greenParts.get("plastico")!);
  const trim = meshFrom(`carro-${spec.id}-plastico`, mergeData(trimList), scene);
  trim.material = mats.trim;
  const head = meshFrom(`carro-${spec.id}-farois`, mergeData(headParts), scene);
  head.material = mats.lensHead;
  const tail = meshFrom(`carro-${spec.id}-lanternas`, mergeData(tailParts), scene);
  tail.material = mats.lensTail;
  const plates = meshFrom(`carro-${spec.id}-placas`, mergeData(plateParts), scene);
  plates.material = mats.plate;

  // brilho de faróis/lanternas (um pouco à frente das lentes)
  const headGlow = meshFrom(`carro-${spec.id}-farol-aceso`, mergeData([-1, 1].map((s) => partData(sphere(8), new Vector3(s * (wAt(tH) - 0.27), belt(tH) - 0.085, z(tH) - 0.02), new Vector3(0.36, 0.08, 0.28), new Vector3(0, s * 0.42, 0)))), scene);
  headGlow.material = mats.glowHead;
  const tailGlow = meshFrom(`carro-${spec.id}-lanterna-acesa`, mergeData([-1, 1].map((s) => partData(box(), new Vector3(s * (wAt(tT + 0.012) - 0.22), belt(0.06) - 0.085, z(tT) + 0.004), new Vector3(0.38, 0.085, 0.05), new Vector3(0, -s * 0.38, 0)))), scene);
  tailGlow.material = mats.glowTail;

  // ---- roda: pneu com ombro arredondado e aro de liga leve com 5 raios ----
  const tw = spec.wheelWidth;
  const ri = r * 0.68;
  const tireShape = [
    new Vector3(ri, -tw / 2 + 0.01, 0),
    new Vector3(r * 0.86, -tw / 2, 0),
    new Vector3(r * 0.95, -tw / 2 + 0.012, 0),
    new Vector3(r * 0.99, -tw / 2 + 0.035, 0),
    new Vector3(r, -tw / 4, 0),
    new Vector3(r, tw / 4, 0),
    new Vector3(r * 0.99, tw / 2 - 0.035, 0),
    new Vector3(r * 0.95, tw / 2 - 0.012, 0),
    new Vector3(r * 0.86, tw / 2, 0),
    new Vector3(ri, tw / 2 - 0.01, 0),
  ];
  const tire = CreateLathe(`carro-${spec.id}-pneu`, { shape: tireShape, tessellation: hi ? 32 : 18, sideOrientation: Mesh.DOUBLESIDE }, scene);
  // eixo do torno (Y) vira o eixo da roda (X); face externa da roda em +X
  tire.rotation.z = -Math.PI / 2;
  tire.bakeCurrentTransformIntoVertices();
  tire.material = mats.rubber;
  const rimParts: VertexData[] = [];
  const dish = CreateLathe("p", {
    shape: [new Vector3(ri + 0.004, tw / 2 - 0.02, 0), new Vector3(ri - 0.01, tw / 2 - 0.035, 0), new Vector3(ri * 0.94, tw / 2 - 0.07, 0), new Vector3(ri * 0.94, -tw / 2 + 0.03, 0)],
    tessellation: hi ? 32 : 18,
  }, scene);
  rimParts.push(partData(dish, Vector3.Zero(), Vector3.One(), new Vector3(0, 0, -Math.PI / 2)));
  const hub = CreateCylinder("p", { height: 0.06, diameter: ri * 0.42, tessellation: 12 }, scene);
  rimParts.push(partData(hub, new Vector3(tw / 2 - 0.05, 0, 0), Vector3.One(), new Vector3(0, 0, Math.PI / 2)));
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2;
    // raio da roda: do cubo até o aro, no plano da face externa
    const spoke = box();
    rimParts.push(partData(spoke, new Vector3(tw / 2 - 0.045, Math.cos(a) * ri * 0.55, Math.sin(a) * ri * 0.55), new Vector3(0.04, ri * 0.86, 0.11), new Vector3(-a, 0, 0)));
  }
  const disc = CreateCylinder("p", { height: 0.025, diameter: ri * 1.55, tessellation: 20 }, scene);
  rimParts.push(partData(disc, new Vector3(-0.01, 0, 0), Vector3.One(), new Vector3(0, 0, Math.PI / 2)));
  const rim = meshFrom(`carro-${spec.id}-aro`, mergeData(rimParts), scene);
  rim.material = mats.alloy;

  const body = [paint, glass, trim, head, tail, plates];
  for (const m of [...body, paintDent, tire, rim, headGlow, tailGlow]) {
    m.isPickable = false;
    // o molde não aparece; só as instâncias
    m.isVisible = false;
  }
  return { spec, body, paint, paintDent, tire, rim, headGlow, tailGlow };
}

/**
 * Cópia amassada da pintura: a frente afunda até 16 cm (e o capô cai um pouco),
 * a traseira até 10 cm, e as laterais ganham mossas. A deformação depende só
 * da posição de cada vértice, então as quinas continuam fechadas (vértices
 * repetidos na mesma posição andam juntos).
 */
function dentedCopy(paint: Mesh, spec: CarSpec): Mesh {
  const pos = paint.getVerticesData(VertexBuffer.PositionKind)!.slice();
  const idx = paint.getIndices()!.slice();
  const uvs = paint.getVerticesData(VertexBuffer.UVKind);
  const half = spec.length / 2;
  const hw = spec.width / 2;
  for (let i = 0; i < pos.length; i += 3) {
    const x = pos[i]!;
    const y = pos[i + 1]!;
    const z = pos[i + 2]!;
    const wob = Math.sin(x * 9.1 + y * 4.7) * Math.sin(z * 6.3 - y * 3.1);
    const front = Math.max(0, Math.min(1, (z - (half - 0.75)) / 0.75));
    const rear = Math.max(0, Math.min(1, (-half + 0.55 - z) / 0.55));
    const dz = -front * front * (0.16 + 0.04 * wob) + rear * rear * (0.1 + 0.03 * wob);
    const dy = -front * 0.05 * (0.6 + 0.4 * wob);
    let dx = 0;
    // mossas nas portas e para-lamas
    const side = Math.max(0, (Math.abs(x) - (hw - 0.18)) / 0.18);
    if (side > 0) dx = -Math.sign(x) * side * 0.035 * Math.max(0, Math.sin(z * 3.7 + 1.3) * Math.sin(y * 5.9 + 0.4));
    dx -= Math.sign(x) * (front + rear) * 0.03 * Math.abs(wob);
    pos[i] = x + dx;
    pos[i + 1] = y + dy;
    pos[i + 2] = z + dz;
  }
  const normals: number[] = [];
  VertexData.ComputeNormals(pos, idx, normals);
  const vd = new VertexData();
  vd.positions = pos;
  vd.indices = idx;
  vd.normals = normals;
  if (uvs) vd.uvs = uvs;
  const m = new Mesh(`${paint.name}-amassada`, paint.getScene());
  vd.applyToMesh(m);
  return m;
}

/** Altura do chão ao centro da roda com a suspensão em repouso. */
export const wheelCenterY = (spec: CarSpec): number => spec.wheelRadius;

/** Posição (no espaço do carro) de cada roda: dianteira esquerda, dianteira direita, traseira esquerda, traseira direita. */
export function wheelMounts(spec: CarSpec): Vector3[] {
  const x = spec.track / 2;
  const zf = spec.wheelbase / 2;
  return [new Vector3(-x, 0, zf), new Vector3(x, 0, zf), new Vector3(-x, 0, -zf), new Vector3(x, 0, -zf)];
}
