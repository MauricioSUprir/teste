import { CreatePlane } from "@babylonjs/core/Meshes/Builders/planeBuilder";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { DynamicTexture } from "@babylonjs/core/Materials/Textures/dynamicTexture";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Matrix, Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Scene } from "@babylonjs/core/scene";

/** Cores de toalha de praia (a textura listrada é tingida por cada uma). */
export const TOWEL_COLORS = ["#E8623A", "#00B8C8", "#F2B134", "#7A4FC9", "#2E9E5B", "#D94A8C", "#3B6FD9", "#F25C54"] as const;

export interface TowelSpot {
  x: number;
  y: number;
  z: number;
  yaw: number;
  color: number;
}

/**
 * Toalhas debaixo de quem está deitado na areia: uma malha só (instâncias
 * finas), refeita quando muda quem está deitado. Listras numa textura pequena.
 */
export class Towels {
  private readonly mesh: Mesh;
  private key = "";

  constructor(scene: Scene) {
    this.mesh = CreatePlane("toalhas", { width: 0.95, height: 1.9 }, scene);
    // deitada no chão (o plano nasce de pé, virado para −z)
    this.mesh.rotation.x = Math.PI / 2;
    this.mesh.bakeCurrentTransformIntoVertices();
    const tex = new DynamicTexture("toalha-listras", { width: 32, height: 128 }, scene, true);
    const ctx = tex.getContext() as CanvasRenderingContext2D;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, 32, 128);
    ctx.fillStyle = "#b9b9b9";
    for (let y = 8; y < 128; y += 22) ctx.fillRect(0, y, 32, 7);
    ctx.fillStyle = "#e6e6e6";
    ctx.fillRect(0, 0, 32, 4);
    ctx.fillRect(0, 124, 32, 4);
    tex.update();
    const mat = new StandardMaterial("toalha", scene);
    mat.diffuseTexture = tex;
    mat.specularColor = Color3.Black();
    mat.backFaceCulling = false;
    this.mesh.material = mat;
    this.mesh.receiveShadows = true;
    this.mesh.isPickable = false;
    this.mesh.alwaysSelectAsActiveMesh = true;
    this.mesh.thinInstanceCount = 0;
    this.mesh.isVisible = false;
  }

  /** Quantas toalhas estão na areia agora. */
  get count(): number {
    return this.mesh.thinInstanceCount;
  }

  set(spots: readonly TowelSpot[]): void {
    const key = spots.map((s) => `${s.x.toFixed(2)},${s.z.toFixed(2)}`).join("|");
    if (key === this.key) return;
    this.key = key;
    const m = new Float32Array(spots.length * 16);
    const c = new Float32Array(spots.length * 4);
    const tmp = new Matrix();
    spots.forEach((s, i) => {
      Matrix.ComposeToRef(Vector3.OneReadOnly, Quaternion.RotationYawPitchRoll(s.yaw, 0, 0), new Vector3(s.x, s.y, s.z), tmp);
      tmp.copyToArray(m, i * 16);
      const col = Color3.FromHexString(TOWEL_COLORS[s.color % TOWEL_COLORS.length]!);
      c.set([col.r, col.g, col.b, 1], i * 4);
    });
    this.mesh.thinInstanceSetBuffer("matrix", m, 16, false);
    this.mesh.thinInstanceSetBuffer("color", c, 4, false);
    this.mesh.thinInstanceCount = spots.length;
    this.mesh.isVisible = spots.length > 0;
  }

  dispose(): void {
    this.mesh.material?.dispose(true, true);
    this.mesh.dispose();
  }
}
