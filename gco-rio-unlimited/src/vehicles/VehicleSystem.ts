import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import type { PhysicsEngine } from "@babylonjs/core/Physics/v2/physicsEngine";
import type { Scene } from "@babylonjs/core/scene";
import { createRng } from "../core/math";
import type { QualityProfile } from "../render/quality";
import type { ParkingSpot } from "../world/roads";
import { type CarMasters, buildCarMasters, createCarMaterials } from "./carModel";
import { type MotoMasters, buildMotoMasters } from "./motoModel";
import { type CarState, burnStep } from "./condition";
import { CAR_COLORS, CAR_SPECS, CITY_CAR_WEIGHTS, CITY_MOTO_WEIGHTS, MOTO_COLORS, MOTO_SPECS, VAN, pickWeighted } from "./specs";
import { type DriveInput, Vehicle } from "./Vehicle";

/** Quantos carros estacionados, por perfil (cada um custa triângulos e sombra). */
const PARKED_BY_PROFILE: Record<QualityProfile["level"], number> = { low: 14, medium: 22, high: 32, ultra: 40, cinematic: 40 };
/** Fração das vagas ocupadas por motos (v0.12.0). */
const MOTO_SHARE = 0.25;
/** Carros parados num raio deste tamanho em volta do carro do jogador viram dinâmicos (podem ser empurrados). */
const WAKE_RADIUS = 32;
/** Explosão: raio (m) em que empurra e estraga os carros em volta. */
export const BLAST_RADIUS = 8;

/** Avisos da frota para o jogo (som, efeitos, painel, dano em quem está perto). */
export interface FleetEvents {
  hit?(v: Vehicle, jolt: number): void;
  /** Uma moto caiu (batida forte). */
  fell?(v: Vehicle, jolt: number): void;
  state?(v: Vehicle, from: CarState): void;
  exploded?(v: Vehicle): void;
  empty?(v: Vehicle): void;
}

/**
 * Frota da cidade: modelos, carros estacionados, o carro dirigido pelo
 * jogador e a troca entre estacionado (cinemático) e simulado (dinâmico).
 */
/** Carro de uma vaga: o sorteado, ou a van numa de cada sete. */
const pickCar = (drawn: number, i: number): number => (i % 7 === 3 ? VAN : drawn);

export class VehicleSystem {
  readonly vehicles: Vehicle[] = [];
  readonly masters: CarMasters[];
  /** Moldes das motos (Faísca, Ventania, Cometa, Poeira). */
  readonly motoMasters: MotoMasters[];
  driven: Vehicle | null = null;
  /** Quem quer saber de batidas, fogo, explosões e tanque vazio. */
  events: FleetEvents = {};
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
    this.motoMasters = MOTO_SPECS.map((s) => buildMotoMasters(scene, s, mats, detail));
    // vagas ocupadas: espalhadas pela cidade, sempre as mesmas para a mesma semente
    const rng = createRng(seed + 41);
    const want = PARKED_BY_PROFILE[profile.level];
    const chosen = spots
      .map((s) => ({ s, k: rng.next() }))
      .sort((a, b) => a.k - b.k)
      .slice(0, want)
      .map((e) => e.s);
    chosen.forEach((spot, i) => {
      const moto = rng.next() < MOTO_SHARE;
      // a Faísca (moto pequena) é a mais comum na rua; carros de passeio
      // sorteados com pesos (o esportivo é raro) e, de cada sete vagas, uma
      // com van (um número do gerador por vaga, como antes: o resto da cidade fica igual)
      const masters = moto ? this.motoMasters[pickWeighted(CITY_MOTO_WEIGHTS, rng.next())]! : this.masters[pickCar(pickWeighted(CITY_CAR_WEIGHTS, rng.next()), i)]!;
      const palette = moto ? MOTO_COLORS : CAR_COLORS;
      const color = palette[rng.int(0, palette.length - 1)]!;
      // parado na rua: de um quarto a quase cheio
      this.track(new Vehicle(`v${i}`, scene, masters, color, new Vector3(spot.x, 0, spot.z), spot.yaw, 0.25 + rng.next() * 0.6));
    });
  }

  /** Moldes que projetam sombra (as instâncias entram junto). */
  get shadowCasters(): AbstractMesh[] {
    return [
      ...this.masters.flatMap((m) => [m.paint, m.paintDent, ...m.body.filter((b) => b !== m.paint), m.tire, m.rim]),
      ...this.motoMasters.flatMap((m) => [m.paintDent, ...m.body, ...m.fork, m.arm, m.tire, m.rim, ...m.rider, m.helmet]),
    ];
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
    return this.track(v);
  }

  /** Coloca uma moto nova (0 Faísca, 1 Ventania, 2 Cometa, 3 Poeira). */
  spawnMoto(index: number, color: number | readonly [number, number, number], position: Vector3, yaw: number): Vehicle {
    const rgb = typeof color === "number" ? MOTO_COLORS[color % MOTO_COLORS.length]! : color;
    const v = new Vehicle(`m${this.seq++}`, this.scene, this.motoMasters[index % this.motoMasters.length]!, rgb, position, yaw);
    return this.track(v);
  }

  /** Coloca um veículo pelo id do modelo (garagem e missões): carro ou moto. */
  spawnById(id: string, color: readonly [number, number, number], position: Vector3, yaw: number): Vehicle {
    const moto = this.motoMasters.findIndex((m) => m.spec.id === id);
    if (moto >= 0) return this.spawnMoto(moto, color, position, yaw);
    return this.spawn(Math.max(0, this.masters.findIndex((m) => m.spec.id === id)), color, position, yaw);
  }

  /** Entra na frota e passa os avisos do carro adiante. */
  private track(v: Vehicle): Vehicle {
    v.onFall = (c, j) => this.events.fell?.(c, j);
    v.onHit = (c, j) => this.events.hit?.(c, j);
    v.onState = (c, from) => this.events.state?.(c, from);
    v.onEmpty = (c) => this.events.empty?.(c);
    this.vehicles.push(v);
    return v;
  }

  /**
   * Explosão de um carro: ele pula, os carros em volta são empurrados e se
   * estragam (quanto mais perto, mais), e pode haver explosão em cadeia.
   */
  explode(v: Vehicle): void {
    v.cond.health = 0;
    v.cond.wrecked = true;
    v.syncState();
    if (!v.dynamic && !v.ai) v.setDynamic(true);
    if (v.dynamic) v.body.applyImpulse(new Vector3(0, v.spec.mass * 5.5, 0), v.position.add(new Vector3(0.3, 0.2, 0.4)));
    for (const o of this.vehicles) {
      if (o === v) continue;
      const dx = o.position.x - v.position.x;
      const dz = o.position.z - v.position.z;
      const d = Math.hypot(dx, dz);
      if (d > BLAST_RADIUS) continue;
      const k = 1 - d / BLAST_RADIUS;
      if (o.dynamic) {
        const n = d > 0.1 ? 1 / d : 0;
        o.body.applyImpulse(new Vector3(dx * n * 4, 2.5, dz * n * 4).scaleInPlace(o.spec.mass * k), o.position);
      }
      o.damage(6 + 14 * k);
    }
    this.events.exploded?.(v);
  }

  /** O carro dono de um corpo físico (tiro que acertou), se for de um carro. */
  byBody(body: unknown): Vehicle | null {
    for (const v of this.vehicles) if (v.body === body) return v;
    return null;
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
    // a física liga antes: ligar depois desfaria a pose de pé (o corpo voltaria deitado)
    v.setDynamic(true);
    // moto caída: quem sobe levanta
    if (v.fallen) v.raise();
    this.driven = v;
    v.driven = true;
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
    // fogo: conta até explodir (carros parados longe também queimam)
    for (let i = this.vehicles.length - 1; i >= 0; i--) {
      const v = this.vehicles[i]!;
      if (v.cond.health <= 0 && !v.cond.wrecked && burnStep(v.cond, dt)) this.explode(v);
    }
    for (const v of this.vehicles) {
      if (v === this.driven || v.pilot) {
        // viatura perseguindo: a IA dirige pela física, sempre simulada
        if (!v.dynamic) v.setDynamic(true);
        v.fixedStep(dt, this.physics);
        continue;
      }
      if (v.ai && !v.dynamic) continue; // trânsito/polícia: a IA move o carro
      const near = Vector3.Distance(focus, v.position) < WAKE_RADIUS && !!this.driven;
      // estaciona de novo só quando estiver parado (não congela no meio de uma
      // batida nem no balanço da suspensão: conta a velocidade toda, não só a
      // para a frente)
      if (near) v.setDynamic(true);
      else if (v.dynamic && v.body.getLinearVelocity().length() < 0.15 && v.body.getAngularVelocity().length() < 0.1) v.setDynamic(false);
      v.fixedStep(dt, this.physics);
    }
  }

  update(dt: number): void {
    for (const v of this.vehicles) v.update(dt);
    this.driven?.setLights(this.headlights);
  }
}
