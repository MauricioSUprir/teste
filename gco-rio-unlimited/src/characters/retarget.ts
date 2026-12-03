import { Animation } from "@babylonjs/core/Animations/animation";
import { AnimationGroup } from "@babylonjs/core/Animations/animationGroup";
import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import type { Scene } from "@babylonjs/core/scene";

/**
 * Redirecionamento de animações entre esqueletos com a mesma estrutura mas
 * nomes e pose de repouso diferentes (animações da Universal Animation Library,
 * ossos "DEF-*", para os corpos Universal Base Characters, ossos estilo Unreal).
 *
 * Para cada osso: a rotação animada é a rotação de repouso da origem seguida de
 * um desvio D. O mesmo desvio é aplicado sobre a pose de repouso do destino:
 *   D = Rorig⁻¹ · Lorig(t)      Ldest(t) = Rdest · D
 * O quadril também leva a posição (subir/descer e balançar), em escala pela
 * diferença de altura entre os dois esqueletos.
 */

/** Ossos da biblioteca de animações → ossos dos corpos. */
export const BONE_MAP: Readonly<Record<string, string>> = (() => {
  const m: Record<string, string> = {
    root: "root",
    "DEF-hips": "pelvis",
    "DEF-spine.001": "spine_01",
    "DEF-spine.002": "spine_02",
    "DEF-spine.003": "spine_03",
    "DEF-neck": "neck_01",
    "DEF-head": "Head",
  };
  for (const [side, s] of [["L", "l"], ["R", "r"]] as const) {
    m[`DEF-shoulder.${side}`] = `clavicle_${s}`;
    m[`DEF-upper_arm.${side}`] = `upperarm_${s}`;
    m[`DEF-forearm.${side}`] = `lowerarm_${s}`;
    m[`DEF-hand.${side}`] = `hand_${s}`;
    m[`DEF-thigh.${side}`] = `thigh_${s}`;
    m[`DEF-shin.${side}`] = `calf_${s}`;
    m[`DEF-foot.${side}`] = `foot_${s}`;
    m[`DEF-toe.${side}`] = `ball_${s}`;
    for (const f of ["index", "middle", "pinky", "ring"]) {
      for (let i = 1; i <= 3; i++) m[`DEF-f_${f}.0${i}.${side}`] = `${f}_0${i}_${s}`;
    }
    for (let i = 1; i <= 3; i++) m[`DEF-thumb.0${i}.${side}`] = `thumb_0${i}_${s}`;
  }
  return m;
})();

export interface RestPose {
  rotation: Quaternion;
  position: Vector3;
}

export function restPoseOf(nodes: Iterable<TransformNode>): Map<string, RestPose> {
  const out = new Map<string, RestPose>();
  for (const n of nodes) {
    out.set(n.name, {
      rotation: (n.rotationQuaternion ?? Quaternion.FromEulerVector(n.rotation)).clone(),
      position: n.position.clone(),
    });
  }
  return out;
}

/** Rotação redirecionada (função pura, testável). */
export function retargetRotation(srcRest: Quaternion, srcAnim: Quaternion, dstRest: Quaternion): Quaternion {
  const delta = Quaternion.Inverse(srcRest).multiply(srcAnim);
  return dstRest.multiply(delta).normalize();
}

/** Posição redirecionada do quadril (função pura, testável). */
export function retargetPosition(srcRest: Vector3, srcAnim: Vector3, dstRest: Vector3, scale: number): Vector3 {
  return dstRest.add(srcAnim.subtract(srcRest).scale(scale));
}

/**
 * Cria um grupo de animação para o esqueleto de destino.
 * `dstNodes` mapeia o nome do osso de destino para o nó animado.
 */
export function retargetGroup(
  scene: Scene,
  source: AnimationGroup,
  srcRest: Map<string, RestPose>,
  dstRest: Map<string, RestPose>,
  dstNodes: Map<string, TransformNode>,
  name: string,
): AnimationGroup {
  const group = new AnimationGroup(name, scene);
  const hipsScale = (() => {
    const s = srcRest.get("DEF-hips")?.position.length() ?? 1;
    const d = dstRest.get("pelvis")?.position.length() ?? 1;
    return d / s;
  })();
  for (const ta of source.targetedAnimations) {
    const srcName = (ta.target as TransformNode).name;
    const dstName = BONE_MAP[srcName];
    const node = dstName ? dstNodes.get(dstName) : undefined;
    const sr = srcRest.get(srcName);
    const dr = dstName ? dstRest.get(dstName) : undefined;
    if (!node || !sr || !dr) continue;
    const a = ta.animation;
    const anim = new Animation(`${name}-${dstName}-${a.targetProperty}`, a.targetProperty, a.framePerSecond, a.dataType, a.loopMode);
    if (a.targetProperty === "rotationQuaternion") {
      anim.setKeys(a.getKeys().map((k) => ({ frame: k.frame, value: retargetRotation(sr.rotation, k.value as Quaternion, dr.rotation) })));
    } else if (a.targetProperty === "position") {
      if (srcName !== "DEF-hips" && srcName !== "root") continue;
      anim.setKeys(a.getKeys().map((k) => ({ frame: k.frame, value: retargetPosition(sr.position, k.value as Vector3, dr.position, hipsScale) })));
    } else continue;
    group.addTargetedAnimation(anim, node);
  }
  group.normalize(source.from, source.to);
  return group;
}
