import fs from "node:fs";
import type { BodyData, V3 } from "../../../src/characters/shapes";

/**
 * Leitor mínimo de .glb para os testes: tira do arquivo do personagem a malha
 * do corpo (posições, normais, pesos, índices), os nomes dos ossos e a posição
 * de cada osso na pose de repouso — os mesmos dados que o jogo usa.
 */
export interface GlbBody {
  body: BodyData;
  joints: Map<string, V3>;
  eyes: Float32Array | null;
  brows: Float32Array | null;
}

const COMP: Record<number, number> = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 };
const NCOMP: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };

export function loadGlbBody(file: string): GlbBody {
  const b = fs.readFileSync(file);
  const jsonLen = b.readUInt32LE(12);
  const j = JSON.parse(b.subarray(20, 20 + jsonLen).toString());
  const binStart = 20 + jsonLen + 8;
  const read = (ai: number): number[] => {
    const a = j.accessors[ai];
    const v = j.bufferViews[a.bufferView];
    const n = NCOMP[a.type]!;
    const size = COMP[a.componentType]!;
    const stride = v.byteStride ?? n * size;
    const off = binStart + (v.byteOffset ?? 0) + (a.byteOffset ?? 0);
    const out: number[] = [];
    for (let i = 0; i < a.count; i++) {
      for (let k = 0; k < n; k++) {
        const p = off + i * stride + k * size;
        const ct = a.componentType;
        let x = ct === 5126 ? b.readFloatLE(p) : ct === 5125 ? b.readUInt32LE(p) : ct === 5123 ? b.readUInt16LE(p) : ct === 5121 ? b.readUInt8(p) : ct === 5122 ? b.readInt16LE(p) : b.readInt8(p);
        if (a.normalized && ct === 5121) x /= 255;
        if (a.normalized && ct === 5123) x /= 65535;
        if (a.normalized && ct === 5122) x = Math.max(x / 32767, -1);
        if (a.normalized && ct === 5120) x = Math.max(x / 127, -1);
        out.push(x);
      }
    }
    return out;
  };
  const skin = j.skins[0];
  const bones: string[] = skin.joints.map((ni: number) => j.nodes[ni].name);
  const ibm = read(skin.inverseBindMatrices);
  const joints = new Map<string, V3>();
  bones.forEach((name, i) => {
    const m = ibm.slice(i * 16, i * 16 + 16);
    const t = invertTranslation(m);
    joints.set(name, t);
  });
  // a malha maior é o corpo; olhos e sobrancelhas pelos nomes dos nós
  const meshNodes = j.nodes.filter((n: { mesh?: number }) => n.mesh !== undefined);
  const prim = (n: { mesh: number }) => j.meshes[n.mesh].primitives[0];
  const count = (n: { mesh: number }) => j.accessors[prim(n).attributes.POSITION].count;
  const bodyNode = meshNodes.slice().sort((x: { mesh: number }, y: { mesh: number }) => count(y) - count(x))[0];
  const p = prim(bodyNode);
  const body: BodyData = {
    pos: Float32Array.from(read(p.attributes.POSITION)),
    nor: Float32Array.from(read(p.attributes.NORMAL)),
    uv: p.attributes.TEXCOORD_0 !== undefined ? Float32Array.from(read(p.attributes.TEXCOORD_0)) : null,
    mi: read(p.attributes.JOINTS_0),
    mw: read(p.attributes.WEIGHTS_0),
    idx: read(p.indices),
    bones,
  };
  const part = (re: RegExp, not?: RegExp) => {
    const n = meshNodes.find((q: { name: string }) => re.test(q.name) && !(not && not.test(q.name)) && q !== bodyNode);
    return n ? Float32Array.from(read(prim(n).attributes.POSITION)) : null;
  };
  return { body, joints, eyes: part(/eye/i, /brow/i), brows: part(/brow/i) };
}

/** Translação da inversa de uma matriz afim 4×4 (coluna principal, glTF). */
function invertTranslation(m: number[]): V3 {
  // m = [R | t]; inversa: [Rᵀ' | -R⁻¹ t]. R pode ter escala: resolve o sistema 3×3.
  const a = [
    [m[0]!, m[4]!, m[8]!],
    [m[1]!, m[5]!, m[9]!],
    [m[2]!, m[6]!, m[10]!],
  ];
  const t = [m[12]!, m[13]!, m[14]!];
  const det =
    a[0]![0]! * (a[1]![1]! * a[2]![2]! - a[1]![2]! * a[2]![1]!) - a[0]![1]! * (a[1]![0]! * a[2]![2]! - a[1]![2]! * a[2]![0]!) + a[0]![2]! * (a[1]![0]! * a[2]![1]! - a[1]![1]! * a[2]![0]!);
  const inv = [
    [(a[1]![1]! * a[2]![2]! - a[1]![2]! * a[2]![1]!) / det, (a[0]![2]! * a[2]![1]! - a[0]![1]! * a[2]![2]!) / det, (a[0]![1]! * a[1]![2]! - a[0]![2]! * a[1]![1]!) / det],
    [(a[1]![2]! * a[2]![0]! - a[1]![0]! * a[2]![2]!) / det, (a[0]![0]! * a[2]![2]! - a[0]![2]! * a[2]![0]!) / det, (a[0]![2]! * a[1]![0]! - a[0]![0]! * a[1]![2]!) / det],
    [(a[1]![0]! * a[2]![1]! - a[1]![1]! * a[2]![0]!) / det, (a[0]![1]! * a[2]![0]! - a[0]![0]! * a[2]![1]!) / det, (a[0]![0]! * a[1]![1]! - a[0]![1]! * a[1]![0]!) / det],
  ];
  const x = -(inv[0]![0]! * t[0]! + inv[0]![1]! * t[1]! + inv[0]![2]! * t[2]!);
  const y = -(inv[1]![0]! * t[0]! + inv[1]![1]! * t[1]! + inv[1]![2]! * t[2]!);
  const z = -(inv[2]![0]! * t[0]! + inv[2]![1]! * t[1]! + inv[2]![2]! * t[2]!);
  return { x, y, z };
}
