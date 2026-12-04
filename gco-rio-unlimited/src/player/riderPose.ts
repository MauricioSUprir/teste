import { Matrix, Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { TransformNode } from "@babylonjs/core/Meshes/transformNode";

/**
 * Pose de piloto de moto por cima da animação de dirigir (v0.12.0): o corpo
 * é encaixado no banco, o tronco inclina para a frente e braços e pernas são
 * dobrados (cinemática inversa de dois ossos) até as manoplas e as pedaleiras.
 * Roda depois que as animações foram aplicadas no quadro.
 */

export interface RiderTargets {
  /** Onde fica o quadril (articulação da bacia) sentado no banco. */
  hip: Vector3;
  /** Manoplas (esquerda, direita) e pedaleiras (esquerda, direita), no mundo. */
  grips: [Vector3, Vector3];
  pegs: [Vector3, Vector3];
  /** Eixos da moto no mundo (já deitada). */
  forward: Vector3;
  up: Vector3;
  right: Vector3;
  /** Inclinação do tronco para a frente (rad, 0 = de pé). */
  torsoLean: number;
}

const INV = new Matrix();
const Q = new Quaternion();

/** Recalcula as matrizes do mundo de uma cadeia de ossos, de cima para baixo. */
function refresh(nodes: readonly TransformNode[]): void {
  for (const n of nodes) n.computeWorldMatrix(true);
}

/**
 * Gira `bone` (no espaço do pai dele) para que a direção dele até `ref`
 * (um descendente) aponte para `dir` no mundo.
 */
export function aimBone(bone: TransformNode, ref: TransformNode, dir: Vector3, chain: readonly TransformNode[]): void {
  refresh(chain);
  const parent = bone.parent as TransformNode | null;
  const cur = ref.getAbsolutePosition().subtract(bone.getAbsolutePosition());
  if (cur.lengthSquared() < 1e-10 || dir.lengthSquared() < 1e-10) return;
  if (parent) parent.getWorldMatrix().invertToRef(INV);
  else INV.copyFrom(Matrix.IdentityReadOnly);
  const a = Vector3.TransformNormal(cur, INV).normalize();
  const b = Vector3.TransformNormal(dir, INV).normalize();
  Quaternion.FromUnitVectorsToRef(a, b, Q);
  const rq = bone.rotationQuaternion ?? Quaternion.FromEulerVector(bone.rotation);
  bone.rotationQuaternion = Q.multiply(rq);
}

/**
 * Dois ossos (ombro-cotovelo-mão, quadril-joelho-pé): dobra a articulação do
 * meio na direção de `pole` para a ponta chegar em `target` (ou o mais perto
 * possível, com o membro esticado).
 */
export function twoBoneIK(a: TransformNode, b: TransformNode, c: TransformNode, target: Vector3, pole: Vector3, above: readonly TransformNode[]): void {
  const chain = [...above, a, b, c];
  refresh(chain);
  const pa = a.getAbsolutePosition().clone();
  const l1 = Vector3.Distance(pa, b.getAbsolutePosition());
  const l2 = Vector3.Distance(b.getAbsolutePosition(), c.getAbsolutePosition());
  const toT = target.subtract(pa);
  const len = toT.length();
  if (len < 1e-4) return;
  const n = toT.scale(1 / len);
  const d = Math.min(Math.max(len, 0.02), l1 + l2 - 1e-3);
  const p = pole.subtract(pa);
  p.subtractInPlace(n.scale(Vector3.Dot(p, n)));
  if (p.lengthSquared() < 1e-8) p.copyFrom(Vector3.Up());
  p.normalize();
  const x = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
  const mid = pa.add(n.scale(x)).addInPlace(p.scale(h));
  aimBone(a, b, mid.subtract(pa), chain);
  refresh(chain);
  aimBone(b, c, target.subtract(b.getAbsolutePosition()), chain);
  refresh(chain);
}

/** Ossos do esqueleto usados (nomes do modelo de personagem). */
export const RIDER_BONES = ["root", "pelvis", "spine_01", "spine_02", "spine_03", "neck_01", "clavicle_l", "upperarm_l", "lowerarm_l", "hand_l", "clavicle_r", "upperarm_r", "lowerarm_r", "hand_r", "thigh_l", "calf_l", "foot_l", "thigh_r", "calf_r", "foot_r"] as const;

/**
 * Encaixa o corpo na moto. `body` é o nó do personagem (filho do banco);
 * `bones` os ossos pelo nome. Devolve quanto o quadril estava fora do lugar
 * antes do ajuste (m), para os testes.
 */
export function poseRider(body: TransformNode, bones: ReadonlyMap<string, TransformNode>, t: RiderTargets): number {
  const get = (n: string) => bones.get(n);
  const pelvis = get("pelvis");
  if (!pelvis) return -1;
  const top = (n: TransformNode) => {
    const out: TransformNode[] = [];
    for (let p: TransformNode | null = n; p; p = p.parent as TransformNode | null) out.unshift(p);
    return out;
  };
  // 1. quadril no banco: anda com o corpo inteiro (no espaço do banco)
  refresh(top(pelvis));
  const off = t.hip.subtract(pelvis.getAbsolutePosition());
  const miss = off.length();
  const parent = body.parent as TransformNode | null;
  if (parent) {
    parent.getWorldMatrix().invertToRef(INV);
    body.position.addInPlace(Vector3.TransformNormal(off, INV));
  } else body.position.addInPlace(off);

  // 2. tronco inclinado para a frente
  const s1 = get("spine_01");
  const neck = get("neck_01");
  if (s1 && neck) {
    const dir = t.up.scale(Math.cos(t.torsoLean)).addInPlace(t.forward.scale(Math.sin(t.torsoLean)));
    aimBone(s1, neck, dir, top(s1));
  }

  // 3. braços até as manoplas, cotovelos para fora e para baixo
  for (const [k, side] of [["l", -1], ["r", 1]] as const) {
    const ua = get(`upperarm_${k}`);
    const la = get(`lowerarm_${k}`);
    const hand = get(`hand_${k}`);
    if (!ua || !la || !hand) continue;
    const grip = t.grips[k === "l" ? 0 : 1];
    const sh = (refresh(top(ua)), ua.getAbsolutePosition().clone());
    const pole = sh.add(t.right.scale(side * 0.6)).addInPlace(t.up.scale(-0.5)).addInPlace(t.forward.scale(-0.15));
    twoBoneIK(ua, la, hand, grip.subtract(t.forward.scale(0.04)), pole, top(ua).slice(0, -1));
  }

  // 4. pernas até as pedaleiras, joelhos para a frente e um pouco para fora
  for (const [k, side] of [["l", -1], ["r", 1]] as const) {
    const th = get(`thigh_${k}`);
    const ca = get(`calf_${k}`);
    const ft = get(`foot_${k}`);
    if (!th || !ca || !ft) continue;
    const peg = t.pegs[k === "l" ? 0 : 1];
    const hp = (refresh(top(th)), th.getAbsolutePosition().clone());
    const pole = hp.add(t.forward.scale(1)).addInPlace(t.right.scale(side * 0.3)).addInPlace(t.up.scale(0.25));
    // tornozelo um pouco acima e atrás da pedaleira (o peito do pé apoia nela)
    twoBoneIK(th, ca, ft, peg.add(t.up.scale(0.08)).addInPlace(t.forward.scale(-0.06)), pole, top(th).slice(0, -1));
  }
  return miss;
}
