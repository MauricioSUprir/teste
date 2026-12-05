import { type BodyData, type V3, lerp } from "./shapes";

/**
 * Tipos de corpo (biotipos). O modelo original é atlético ("forte"); os outros
 * saem dele empurrando cada vértice ao longo da normal: barriga, peito,
 * braços, quadril e coxas. A distância de cada região é misturada pelos pesos
 * do esqueleto, então não aparece degrau entre uma região e outra. Cabeça,
 * mãos e pés não mudam (o cabelo, os olhos e os sapatos continuam encaixados).
 */
export type Build = "magro" | "medio" | "forte" | "gordo";
export const BUILDS: readonly Build[] = ["magro", "medio", "forte", "gordo"];

interface Region {
  chest: number;
  /** Barriga: máximo na frente, na altura do umbigo. */
  belly: number;
  torso: number;
  hips: number;
  upperarm: number;
  lowerarm: number;
  thigh: number;
  calf: number;
  neck: number;
}

const ZERO: Region = { chest: 0, belly: 0, torso: 0, hips: 0, upperarm: 0, lowerarm: 0, thigh: 0, calf: 0, neck: 0 };
/** Quanto cada região sai (+) ou entra (−), em metros. */
export const BUILD_OFFSETS: Record<Build, Region> = {
  forte: ZERO,
  medio: { chest: -0.01, belly: 0.024, torso: 0.002, hips: 0.008, upperarm: -0.011, lowerarm: -0.006, thigh: -0.003, calf: -0.003, neck: -0.003 },
  magro: { chest: -0.016, belly: -0.006, torso: -0.008, hips: -0.006, upperarm: -0.016, lowerarm: -0.009, thigh: -0.013, calf: -0.008, neck: -0.006 },
  gordo: { chest: 0.014, belly: 0.085, torso: 0.024, hips: 0.032, upperarm: 0.017, lowerarm: 0.008, thigh: 0.025, calf: 0.01, neck: 0.012 },
};

type Joints = { get(name: string): V3 | undefined };

function along(v: V3, a: V3, b: V3): number {
  const abx = b.x - a.x;
  const aby = b.y - a.y;
  const abz = b.z - a.z;
  const l2 = abx * abx + aby * aby + abz * abz || 1;
  return ((v.x - a.x) * abx + (v.y - a.y) * aby + (v.z - a.z) * abz) / l2;
}

/**
 * Deslocamento (m) de um vértice influenciado por `bone`, ao longo da normal.
 * `fwd` é a frente do corpo no plano do chão. Função pura.
 */
export function regionOffset(build: Build, bone: string, v: V3, n: V3, j: Joints, fwd: [number, number], female: boolean): number {
  const R = BUILD_OFFSETS[build];
  if (R === ZERO) return 0;
  const J = (name: string): V3 => j.get(name) ?? { x: 0, y: 0, z: 0 };
  const side = bone.endsWith("_l") ? "l" : "r";
  const bellyAmt = () => {
    const pelvis = J("pelvis");
    const y0 = lerp(pelvis.y, J("spine_02").y, 0.6);
    const g = Math.exp(-(((v.y - y0) / 0.11) ** 2));
    const front = Math.max(0, Math.min(1, (n.x * fwd[0] + n.z * fwd[1] + 0.25) / 1.25)) ** 1.5;
    return R.belly * g * front * (female ? 0.7 : 1);
  };
  switch (bone) {
    case "pelvis":
      return R.hips + bellyAmt();
    case "spine_01":
    case "spine_02":
      return R.torso + bellyAmt();
    case "spine_03":
      return R.chest + R.torso * 0.5 + bellyAmt();
    case "neck_01":
      return R.neck;
    case "clavicle_l":
    case "clavicle_r":
      return R.chest * 0.7;
    case "upperarm_l":
    case "upperarm_r":
      return R.upperarm;
    case "lowerarm_l":
    case "lowerarm_r":
      return R.lowerarm * (1 - 0.5 * Math.max(0, Math.min(1, along(v, J(`lowerarm_${side}`), J(`hand_${side}`)))));
    case "thigh_l":
    case "thigh_r":
      return R.thigh * (1 - 0.55 * Math.max(0, Math.min(1, along(v, J(`thigh_${side}`), J(`calf_${side}`)))));
    case "calf_l":
    case "calf_r":
      return R.calf * (1 - 0.8 * Math.max(0, Math.min(1, along(v, J(`calf_${side}`), J(`foot_${side}`)))));
    default:
      // cabeça, mãos, dedos e pés ficam como estão
      return 0;
  }
}

/** Posições do corpo com o biotipo aplicado (as normais continuam as mesmas). */
export function deformBody(d: BodyData, build: Build, j: Joints, fwd: [number, number], female: boolean): Float32Array {
  const out = Float32Array.from(d.pos as ArrayLike<number>);
  if (build === "forte") return out;
  const nv = d.pos.length / 3;
  const v = { x: 0, y: 0, z: 0 };
  const n = { x: 0, y: 0, z: 0 };
  for (let i = 0; i < nv; i++) {
    v.x = d.pos[i * 3]!;
    v.y = d.pos[i * 3 + 1]!;
    v.z = d.pos[i * 3 + 2]!;
    n.x = d.nor[i * 3]!;
    n.y = d.nor[i * 3 + 1]!;
    n.z = d.nor[i * 3 + 2]!;
    let off = 0;
    for (let k = 0; k < 4; k++) {
      const w = d.mw[i * 4 + k]!;
      if (w <= 0) continue;
      off += w * regionOffset(build, d.bones[d.mi[i * 4 + k]!] ?? "", v, n, j, fwd, female);
    }
    out[i * 3] = v.x + n.x * off;
    out[i * 3 + 1] = v.y + n.y * off;
    out[i * 3 + 2] = v.z + n.z * off;
  }
  return out;
}

/** Frente do corpo (no plano do chão), do tornozelo para a ponta do pé. */
export function forwardOf(j: Joints): [number, number] {
  let x = 0;
  let z = 0;
  for (const s of ["l", "r"]) {
    const f = j.get(`foot_${s}`);
    const b = j.get(`ball_${s}`);
    if (f && b) {
      x += b.x - f.x;
      z += b.z - f.z;
    }
  }
  const l = Math.hypot(x, z);
  return l > 1e-6 ? [x / l, z / l] : [0, 1];
}
