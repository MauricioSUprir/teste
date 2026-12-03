import { CreatePlane } from "@babylonjs/core/Meshes/Builders/planeBuilder";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Scene } from "@babylonjs/core/scene";

interface Fx {
  mesh: Mesh;
  life: number;
  max: number;
  grow: number;
  baseScale: number;
}

/**
 * Efeitos de tiro com peças reaproveitadas (sem criar malhas durante o jogo):
 * clarão do cano, rastro da bala, poeira/faísca no cenário e marca na pessoa.
 */
export class CombatEffects {
  private readonly active: Fx[] = [];
  private readonly pools = new Map<string, Mesh[]>();
  private readonly templates = new Map<string, Mesh>();

  constructor(scene: Scene) {
    const unlit = (name: string, color: Color3, alpha: number) => {
      const m = new StandardMaterial(name, scene);
      m.disableLighting = true;
      m.emissiveColor = color;
      m.alpha = alpha;
      m.backFaceCulling = false;
      return m;
    };
    const flash = CreatePlane("fx-clarao", { size: 1 }, scene);
    flash.material = unlit("fx-clarao", new Color3(1, 0.78, 0.35), 0.95);
    flash.billboardMode = Mesh.BILLBOARDMODE_ALL;
    const tracer = CreateBox("fx-rastro", { width: 0.012, height: 0.012, depth: 1 }, scene);
    tracer.material = unlit("fx-rastro", new Color3(1, 0.9, 0.6), 0.75);
    const dust = CreatePlane("fx-poeira", { size: 1 }, scene);
    dust.material = unlit("fx-poeira", new Color3(0.55, 0.52, 0.48), 0.7);
    dust.billboardMode = Mesh.BILLBOARDMODE_ALL;
    const spark = CreatePlane("fx-faisca", { size: 1 }, scene);
    spark.material = unlit("fx-faisca", new Color3(1, 0.85, 0.4), 0.9);
    spark.billboardMode = Mesh.BILLBOARDMODE_ALL;
    const blood = CreatePlane("fx-sangue", { size: 1 }, scene);
    blood.material = unlit("fx-sangue", new Color3(0.45, 0.02, 0.02), 0.85);
    blood.billboardMode = Mesh.BILLBOARDMODE_ALL;
    for (const t of [flash, tracer, dust, spark, blood]) {
      t.isPickable = false;
      t.setEnabled(false);
      this.templates.set(t.name, t);
    }
  }

  private take(name: string): Mesh {
    const pool = this.pools.get(name) ?? [];
    this.pools.set(name, pool);
    const m = pool.pop() ?? (this.templates.get(name)!.clone(`${name}-i`) as Mesh);
    m.setEnabled(true);
    return m;
  }

  private spawn(name: string, at: Vector3, scale: number, life: number, grow = 0): Mesh {
    const m = this.take(name);
    m.position.copyFrom(at);
    m.scaling.setAll(scale);
    this.active.push({ mesh: m, life, max: life, grow, baseScale: scale });
    return m;
  }

  /** Disparo: clarão no cano e rastro até o ponto atingido. */
  shot(muzzle: Vector3, hit: Vector3): void {
    const f = this.spawn("fx-clarao", muzzle, 0.22 + Math.random() * 0.08, 0.05);
    f.rotation.z = Math.random() * Math.PI;
    const len = Vector3.Distance(muzzle, hit);
    if (len > 0.5) {
      const t = this.take("fx-rastro");
      const mid = Vector3.Lerp(muzzle, hit, 0.5);
      t.position.copyFrom(mid);
      t.scaling.set(1, 1, len);
      t.lookAt(hit);
      this.active.push({ mesh: t, life: 0.06, max: 0.06, grow: 0, baseScale: -1 });
    }
  }

  /** Impacto no cenário (poeira + faísca) ou numa pessoa (sangue). */
  impact(at: Vector3, flesh: boolean): void {
    if (flesh) {
      this.spawn("fx-sangue", at, 0.14, 0.35, 0.5);
      return;
    }
    this.spawn("fx-faisca", at, 0.09, 0.06);
    this.spawn("fx-poeira", at, 0.12, 0.45, 0.6);
  }

  update(dt: number): void {
    for (let i = this.active.length - 1; i >= 0; i--) {
      const fx = this.active[i]!;
      fx.life -= dt;
      if (fx.life <= 0) {
        fx.mesh.setEnabled(false);
        const name = fx.mesh.name.replace(/-i$/, "");
        this.pools.get(name)?.push(fx.mesh) ?? this.pools.set(name, [fx.mesh]);
        this.active.splice(i, 1);
        continue;
      }
      if (fx.baseScale > 0 && fx.grow > 0) fx.mesh.scaling.setAll(fx.baseScale * (1 + fx.grow * (1 - fx.life / fx.max) * 3));
    }
  }
}
