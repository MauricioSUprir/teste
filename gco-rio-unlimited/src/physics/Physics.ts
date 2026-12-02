import "@babylonjs/core/Physics/joinedPhysicsEngineComponent";
import "@babylonjs/core/Physics/v2/physicsEngineComponent";
import { Vector3, Quaternion } from "@babylonjs/core/Maths/math.vector";
import { HavokPlugin } from "@babylonjs/core/Physics/v2/Plugins/havokPlugin";
import { PhysicsBody } from "@babylonjs/core/Physics/v2/physicsBody";
import {
  PhysicsShapeBox,
  PhysicsShapeContainer,
  PhysicsShapeCylinder,
  PhysicsShapeMesh,
} from "@babylonjs/core/Physics/v2/physicsShape";
import { PhysicsMotionType } from "@babylonjs/core/Physics/v2/IPhysicsEnginePlugin";
import { PhysicsRaycastResult } from "@babylonjs/core/Physics/physicsRaycastResult";
import type { PhysicsEngine } from "@babylonjs/core/Physics/v2/physicsEngine";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";
import HavokPhysics from "@babylonjs/havok";
import havokWasmUrl from "@babylonjs/havok/lib/esm/HavokPhysics.wasm?url";

export const GRAVITY = new Vector3(0, -9.81, 0);
/** Camadas de colisão: o cenário está em todas; o personagem só na camada 2. */
export const MASK = { world: 1, character: 2 } as const;
export const FIXED_STEP = 1 / 60;

/** Inicializa o Havok (WebAssembly) e liga a física à cena em passo fixo. */
export async function initPhysics(scene: Scene): Promise<PhysicsEngine> {
  const havok = await HavokPhysics({ locateFile: () => havokWasmUrl });
  scene.enablePhysics(GRAVITY, new HavokPlugin(true, havok));
  const engine = scene.getPhysicsEngine() as PhysicsEngine;
  engine.setTimeStep(FIXED_STEP);
  return engine;
}

/**
 * Toda a geometria estática de colisão num único corpo composto: barato para
 * o Havok e independente das malhas visuais (que podem ser mescladas/LOD).
 */
export class StaticCollision {
  private readonly container: PhysicsShapeContainer;
  private readonly node: TransformNode;
  private body: PhysicsBody | null = null;
  count = 0;

  constructor(private readonly scene: Scene) {
    this.node = new TransformNode("static-collision", scene);
    this.container = new PhysicsShapeContainer(scene);
  }

  addBox(center: Vector3, size: Vector3, rotY = 0): void {
    const shape = new PhysicsShapeBox(Vector3.Zero(), Quaternion.Identity(), size, this.scene);
    this.container.addChild(shape, center, Quaternion.RotationYawPitchRoll(rotY, 0, 0));
    this.count++;
  }

  addCylinder(base: Vector3, height: number, radius: number): void {
    const shape = new PhysicsShapeCylinder(Vector3.Zero(), new Vector3(0, height, 0), radius, this.scene);
    this.container.addChild(shape, base, Quaternion.Identity());
    this.count++;
  }

  /** Malha estática com colisão própria (ex.: areia com relevo). */
  addMesh(mesh: Mesh): void {
    const body = new PhysicsBody(mesh, PhysicsMotionType.STATIC, false, this.scene);
    body.shape = new PhysicsShapeMesh(mesh, this.scene);
    this.count++;
  }

  build(): void {
    this.body = new PhysicsBody(this.node, PhysicsMotionType.STATIC, false, this.scene);
    this.body.shape = this.container;
  }
}

/** Raio contra a física (usado pela câmera para não atravessar paredes). */
export function raycast(engine: PhysicsEngine, from: Vector3, to: Vector3, out: PhysicsRaycastResult): boolean {
  engine.raycastToRef(from, to, out, { collideWith: MASK.world });
  return out.hasHit;
}

export { PhysicsRaycastResult };
