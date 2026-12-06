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
/**
 * Camadas de colisão: o cenário está em todas; o personagem só na 2 e os
 * carros só na 4. Raios com `collideWith: MASK.world` enxergam só o cenário.
 */
export const MASK = { world: 1, character: 2, vehicle: 4, vehicleOnly: 8, personOnly: 16 } as const;
export const FIXED_STEP = 1 / 60;

/** Inicializa o Havok (WebAssembly) e liga a física à cena em passo fixo. */
let havokBinary: Promise<ArrayBuffer> | null = null;

/**
 * Começa a baixar o módulo de física (WebAssembly) já no início do
 * carregamento, em paralelo com o resto. Chamar quantas vezes quiser.
 */
export function startHavokDownload(): Promise<ArrayBuffer> {
  havokBinary ??= fetch(havokWasmUrl).then((r) => {
    if (!r.ok) throw new Error(`Falha ao baixar a física (${r.status})`);
    return r.arrayBuffer();
  });
  return havokBinary;
}

export async function initPhysics(scene: Scene): Promise<PhysicsEngine> {
  const wasmBinary = await startHavokDownload();
  const havok = await HavokPhysics({ wasmBinary, locateFile: () => havokWasmUrl } as Parameters<typeof HavokPhysics>[0]);
  scene.enablePhysics(GRAVITY, new HavokPlugin(true, havok));
  const engine = scene.getPhysicsEngine() as PhysicsEngine;
  engine.setTimeStep(FIXED_STEP);
  return engine;
}

/**
 * Toda a geometria estática de colisão num único corpo composto: barato para
 * o Havok e independente das malhas visuais (que podem ser mescladas/LOD).
 *
 * As formas são só registradas como dados; os objetos físicos nascem em
 * `build()`. Assim a cidade é montada enquanto a física ainda está baixando.
 */
/** Lado do pedaço de mapa de cada forma composta da colisão estática (m). */
const STATIC_CELL = 100;

export class StaticCollision {
  private readonly boxes: Array<{ center: Vector3; size: Vector3; rotY: number }> = [];
  private readonly cylinders: Array<{ base: Vector3; height: number; radius: number }> = [];
  private readonly meshes: Mesh[] = [];
  /** Paredes que só os carros enxergam (ex.: o carro não entra no mar, a pessoa entra). */
  private readonly vehicleBoxes: Array<{ center: Vector3; size: Vector3 }> = [];
  /** Paredes que só seguram gente (ex.: em cima do balcão): a mira, os tiros e os carros passam. */
  private readonly personBoxes: Array<{ center: Vector3; size: Vector3; rotY: number }> = [];
  private built = false;
  /** Quantos pedaços de colisão estática foram criados (diagnóstico). */
  cellCount = 0;

  constructor(private readonly scene: Scene) {}

  get count(): number {
    return this.boxes.length + this.cylinders.length + this.meshes.length;
  }

  addBox(center: Vector3, size: Vector3, rotY = 0): void {
    this.boxes.push({ center: center.clone(), size: size.clone(), rotY });
  }

  addCylinder(base: Vector3, height: number, radius: number): void {
    this.cylinders.push({ base: base.clone(), height, radius });
  }

  /** Caixa que bloqueia só veículos: pessoas passam, e raios da câmera e das rodas não a veem. */
  addVehicleBarrier(center: Vector3, size: Vector3): void {
    this.vehicleBoxes.push({ center: center.clone(), size: size.clone() });
  }

  /** Caixa que segura só o jogador a pé: raios (mira, tiros, câmera) e veículos não a veem. */
  addPersonBarrier(center: Vector3, size: Vector3, rotY = 0): void {
    this.personBoxes.push({ center: center.clone(), size: size.clone(), rotY });
  }

  /** Malha estática com colisão própria (ex.: areia com relevo). */
  addMesh(mesh: Mesh): void {
    this.meshes.push(mesh);
  }

  /** Cria os objetos físicos. Requer a física já iniciada (initPhysics). */
  build(): void {
    if (this.built) return;
    this.built = true;
    const scene = this.scene;
    // Uma forma composta por pedaço do mapa (100 × 100 m): no Havok, juntar
    // filhos numa forma composta custa mais a cada filho (n²); milhares de
    // caixas numa forma só levavam segundos no carregamento.
    const cells = new Map<string, PhysicsShapeContainer>();
    const cellAt = (x: number, z: number): PhysicsShapeContainer => {
      const k = `${Math.floor(x / STATIC_CELL)}:${Math.floor(z / STATIC_CELL)}`;
      let c = cells.get(k);
      if (!c) cells.set(k, (c = new PhysicsShapeContainer(scene)));
      return c;
    };
    for (const b of this.boxes) {
      const shape = new PhysicsShapeBox(Vector3.Zero(), Quaternion.Identity(), b.size, scene);
      cellAt(b.center.x, b.center.z).addChild(shape, b.center, Quaternion.RotationYawPitchRoll(b.rotY, 0, 0));
    }
    for (const c of this.cylinders) {
      const shape = new PhysicsShapeCylinder(Vector3.Zero(), new Vector3(0, c.height, 0), c.radius, scene);
      cellAt(c.base.x, c.base.z).addChild(shape, c.base, Quaternion.Identity());
    }
    for (const shape of cells.values()) {
      const body = new PhysicsBody(new TransformNode("static-collision", scene), PhysicsMotionType.STATIC, false, scene);
      body.shape = shape;
    }
    this.cellCount = cells.size;
    if (this.vehicleBoxes.length) {
      const only = new PhysicsShapeContainer(scene);
      for (const b of this.vehicleBoxes) {
        // o filtro vai em cada caixa: o controlador de personagem testa contra a forma-folha
        const box = new PhysicsShapeBox(Vector3.Zero(), Quaternion.Identity(), b.size, scene);
        box.filterMembershipMask = MASK.vehicleOnly;
        box.filterCollideMask = MASK.vehicle;
        only.addChild(box, b.center, Quaternion.Identity());
      }
      only.filterMembershipMask = MASK.vehicleOnly;
      only.filterCollideMask = MASK.vehicle;
      const vb = new PhysicsBody(new TransformNode("barreira-carros", scene), PhysicsMotionType.STATIC, false, scene);
      vb.shape = only;
    }
    if (this.personBoxes.length) {
      const only = new PhysicsShapeContainer(scene);
      for (const b of this.personBoxes) {
        const box = new PhysicsShapeBox(Vector3.Zero(), Quaternion.Identity(), b.size, scene);
        box.filterMembershipMask = MASK.personOnly;
        box.filterCollideMask = MASK.character;
        only.addChild(box, b.center, Quaternion.RotationYawPitchRoll(b.rotY, 0, 0));
      }
      only.filterMembershipMask = MASK.personOnly;
      only.filterCollideMask = MASK.character;
      const pb = new PhysicsBody(new TransformNode("barreira-gente", scene), PhysicsMotionType.STATIC, false, scene);
      pb.shape = only;
    }
    for (const mesh of this.meshes) {
      const mb = new PhysicsBody(mesh, PhysicsMotionType.STATIC, false, scene);
      mb.shape = new PhysicsShapeMesh(mesh, scene);
    }
  }
}

/** Raio contra a física (usado pela câmera para não atravessar paredes). */
export function raycast(engine: PhysicsEngine, from: Vector3, to: Vector3, out: PhysicsRaycastResult): boolean {
  engine.raycastToRef(from, to, out, { collideWith: MASK.world });
  return out.hasHit;
}

export { PhysicsRaycastResult };
