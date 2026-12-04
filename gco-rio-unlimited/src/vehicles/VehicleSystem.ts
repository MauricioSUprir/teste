import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import type { PhysicsEngine } from "@babylonjs/core/Physics/v2/physicsEngine";
import type { Scene } from "@babylonjs/core/scene";
import { createRng } from "../core/math";
import type { QualityProfile } from "../render/quality";
import type { ParkingSpot } from "../world/roads";
import { type CarMasters, buildCarMasters, createCarMaterials } from "./carModel";
import { CAR_COLORS, CAR_SPECS } from "./specs";
import { type DriveInput, Vehicle } from "./Vehicle";

/** Quantos carros estacionados, por perfil (cada um custa triângulos e sombra). */
const PARKED_BY_PROFILE: Record<QualityProfile["level"], number> = { low: 14, medium: 22, high: 32, ultra: 40, cinematic: 40 };
/** Carros parados num raio deste tamanho em volta do carro do jogador viram dinâmicos (podem ser empurrados). */
const WAKE_RADIUS = 32;

/**
 * Frota da cidade: modelos, carros estacionados, o carro dirigido pelo
 * jogador e a troca entre estacionado (cinemático) e simulado (dinâmico).
 */
export class VehicleSystem {
  readonly vehicles: Vehicle[] = [];
  readonly masters: CarMasters[];
  driven: Vehicle | null = null;
  private headlights = false;
  /** Próximo número de carro novo (os nomes não se repetem mesmo depois de tirar carros). */
  private seq = 1000;

  constructor(
    private readonly scene: Scene,
    private readonly physics: PhysicsEngine,
    profile: QualityProfile,
    spots: ParkingSpot[],
    seed: number,
  ) {
    const mats = createCarMaterials(scene);
    const detail = profile.level === "low" ? "low" : "high";
    this.masters = CAR_SPECS.map((s) => buildCarMasters(scene, s, mats, detail));
    // vagas ocupadas: espalhadas pela cidade, sempre as mesmas para a mesma semente
    const rng = createRng(seed + 41);
    const want = PARKED_BY_PROFILE[profile.level];
    const chosen = spots
      .map((s) => ({ s, k: rng.next() }))
      .sort((a, b) => a.k - b.k)
      .slice(0, want)
      .map((e) => e.s);
    chosen.forEach((spot, i) => {
      const masters = this.masters[rng.int(0, this.masters.length - 1)]!;
      const color = CAR_COLORS[rng.int(0, CAR_COLORS.length - 1)]!;
      this.vehicles.push(new Vehicle(`v${i}`, scene, masters, color, new Vector3(spot.x, 0, spot.z), spot.yaw));
    });
  }

  /** Moldes que projetam sombra (as instâncias entram junto). */
  get shadowCasters(): AbstractMesh[] {
    return this.masters.flatMap((m) => [m.paint, ...m.body.filter((b) => b !== m.paint), m.tire, m.rim]);
  }

  /** Coloca um carro novo (ex.: perto do jogador para testes). */
  /** Tira um carro da cidade (trânsito que saiu de cena). */
  remove(v: Vehicle): void {
    const i = this.vehicles.indexOf(v);
    if (i >= 0) this.vehicles.splice(i, 1);
    if (this.driven === v) this.driven = null;
    v.dispose();
  }

  spawn(specIndex: number, color: number | readonly [number, number, number], position: Vector3, yaw: number): Vehicle {
    const rgb = typeof color === "number" ? CAR_COLORS[color % CAR_COLORS.length]! : color;
    const v = new Vehicle(`v${this.seq++}`, this.scene, this.masters[specIndex % this.masters.length]!, rgb, position, yaw);
    this.vehicles.push(v);
    return v;
  }

  /** Carro mais próximo de um ponto (para entrar), dentro do raio. */
  nearest(p: Vector3, radius: number): Vehicle | null {
    let best: Vehicle | null = null;
    let bd = radius;
    for (const v of this.vehicles) {
      const d = Vector3.Distance(p, v.position);
      if (d < bd) {
        bd = d;
        best = v;
      }
    }
    return best;
  }

  enter(v: Vehicle): void {
    this.driven = v;
    v.driven = true;
    v.setDynamic(true);
    v.setLights(this.headlights);
  }

  exit(): Vehicle | null {
    const v = this.driven;
    if (!v) return null;
    v.driven = false;
    v.input.throttle = 0;
    v.input.steer = 0;
    v.input.handbrake = false;
    v.setLights(false);
    this.driven = null;
    return v;
  }

  setDriveInput(input: DriveInput): void {
    if (!this.driven) return;
    Object.assign(this.driven.input, input);
  }

  setHeadlights(on: boolean): void {
    if (on === this.headlights) return;
    this.headlights = on;
    for (const v of this.vehicles) if (v === this.driven || v.ai) v.setLights(on);
  }

  get headlightsOn(): boolean {
    return this.headlights;
  }

  /** Passo fixo: acorda/estaciona carros perto do jogador e simula os dinâmicos. */
  fixedStep(dt: number, playerPos: Vector3): void {
    const focus = this.driven?.position ?? playerPos;
    for (const v of this.vehicles) {
      if (v === this.driven || v.pilot) {
        // viatura perseguindo: a IA dirige pela física, sempre simulada
        if (!v.dynamic) v.setDynamic(true);
        v.fixedStep(dt, this.physics);
        continue;
      }
      if (v.ai && !v.dynamic) continue; // trânsito/polícia: a IA move o carro
      const near = Vector3.Distance(focus, v.position) < WAKE_RADIUS && !!this.driven;
      // estaciona de novo só quando estiver parado (não congela no meio de uma batida)
      if (near) v.setDynamic(true);
      else if (v.dynamic && Math.abs(v.speed) < 0.15 && v.body.getAngularVelocity().length() < 0.1) v.setDynamic(false);
      v.fixedStep(dt, this.physics);
    }
  }

  update(dt: number): void {
    for (const v of this.vehicles) v.update(dt);
    this.driven?.setLights(this.headlights);
  }
}
