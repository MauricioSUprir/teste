import { Constants } from "@babylonjs/core/Engines/constants";
import type { SpotLight } from "@babylonjs/core/Lights/spotLight";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { DynamicTexture } from "@babylonjs/core/Materials/Textures/dynamicTexture";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import { CreateCylinder } from "@babylonjs/core/Meshes/Builders/cylinderBuilder";
import { CreateDisc } from "@babylonjs/core/Meshes/Builders/discBuilder";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import { PhysicsMotionType } from "@babylonjs/core/Physics/v2/IPhysicsEnginePlugin";
import { PhysicsBody } from "@babylonjs/core/Physics/v2/physicsBody";
import { PhysicsShapeBox, PhysicsShapeContainer } from "@babylonjs/core/Physics/v2/physicsShape";
import type { PhysicsEngine } from "@babylonjs/core/Physics/v2/physicsEngine";
import { PhysicsRaycastResult } from "@babylonjs/core/Physics/physicsRaycastResult";
import type { Scene } from "@babylonjs/core/scene";
import type { AmbientAudio } from "../audio/AmbientAudio";
import { WEAPONS } from "../combat/ballistics";
import type { CombatSystem } from "../combat/CombatSystem";
import { MASK } from "../physics/Physics";
import type { FxSource } from "../vehicles/carFx";
import { type HeliModel, buildHeli } from "./heliModel";
import {
  HELI,
  HELI_TEXT,
  type HeliState,
  type P3,
  canShoot,
  fallStep,
  flightY,
  flyStep,
  gunSpread,
  gunWait,
  heliSees,
  heliWanted,
  hitHeli,
  inLight,
  leavePoint,
  lightStep,
  newHeli,
  orbitAdvance,
  orbitPoint,
  orbitRadius,
  smokeLevel,
  spawnPoint,
} from "./heliRules";

export interface HeliContext {
  scene: Scene;
  physics: PhysicsEngine;
  combat: CombatSystem;
  audio: AmbientAudio;
  /** Onde está o jogador (os pés, ou o carro que ele dirige). */
  playerPos(): Vector3;
  camera(): { pos: Vector3; dir: Vector3; yaw: number };
  /** Altura do chão (sem os prédios). */
  ground(x: number, z: number): number;
  /** 0 = dia, 1 = noite. */
  night(): number;
  wanted(): number;
  /** O jogador está dentro de uma loja, banco, casa (ninguém vê de cima). */
  inside(): boolean;
  toast(message: string): void;
  addShadow(m: Mesh): void;
  /** Luz de verdade do holofote (null sem a iluminação agrupada: só o facho e o círculo). */
  spotlight(): SpotLight | null;
  /** O helicóptero bateu no chão: explosão, quem estiver perto se fere. */
  crashed(at: Vector3): void;
  /** O jogador derrubou o helicóptero (crime contra a polícia). */
  downed(): void;
  /** Rodando os testes: os números aleatórios. */
  rnd(): number;
}

/** O holofote de verdade fica a esta altura acima do círculo, apontado para baixo (cabe no agrupamento de luzes). */
const SPOT_UP = 24;
/** Fumaça do motor saindo na hora de cair e no destroço. */
const FX_NONE: readonly FxSource[] = [];

/**
 * Polícia aérea (v0.26.0): um helicóptero da polícia que entra com 3
 * estrelas ou mais. Chega de longe, dá voltas em cima do jogador acima dos
 * prédios e, vendo o jogador, não deixa o alerta baixar; à noite procura com
 * o holofote (quem corre muito sai do facho). Com 4 estrelas, um atirador
 * na porta atira. Dá para derrubá-lo a tiro: solta fumaça, gira, cai e
 * explode (crime contra a polícia); depois de um tempo vem outro. Com o
 * alerta abaixo de 3, vai embora.
 */
export class PoliceHeli {
  /** Sorteia sozinho com o alerta alto (nos testes, só quando o teste liga). */
  auto: boolean;
  state: HeliState | null = null;
  /** A tripulação está vendo o jogador agora. */
  sees = false;
  /** O jogador está no facho do holofote (à noite). */
  lit = false;
  /** Nada no meio entre o helicóptero e o jogador. */
  clear = false;
  /** Círculo do holofote no chão. */
  aim = { x: 0, z: 0 };
  /** Contas para os testes. */
  shots = 0;
  hits = 0;
  /** Tiros do atirador que acertaram o jogador. */
  playerHits = 0;
  private model: HeliModel | null = null;
  private body: PhysicsBody | null = null;
  private beam: Mesh | null = null;
  private pool: Mesh | null = null;
  private spot: SpotLight | null | undefined = undefined;
  private wait = 0;
  private respawn = 0;
  private topTimer = 0;
  private ring = 0;
  private radius: number = HELI.orbitR;
  private lastTop = -1e9;
  private losTimer = 0;
  private flyY = 60;
  private leaveTo: P3 | null = null;
  private warnedGun = false;
  private time = 0;
  private readonly lastPlayer = new Vector3();
  private readonly playerVel = new Vector3();
  private readonly ray = new PhysicsRaycastResult();
  private readonly ra = new Vector3();
  private readonly rb = new Vector3();
  private readonly poolAt = new Vector3();
  private readonly poolNormal = new Vector3(0, 1, 0);
  private fx: FxSource[] = [];

  constructor(
    private readonly ctx: HeliContext,
    auto: boolean,
  ) {
    this.auto = auto;
  }

  /** Corpo de colisão: a cabine e a cauda (as balas acertam; o rotor não). */
  private makeBody(m: HeliModel): PhysicsBody {
    const scene = this.ctx.scene;
    const shape = new PhysicsShapeContainer(scene);
    // cada peça leva o filtro também: o raio bate na peça, e uma peça sem
    // filtro contava como cenário (o raio da altura dos prédios batia no
    // próprio helicóptero e ele subia sem parar)
    const part = (size: Vector3, at: Vector3) => {
      const box = new PhysicsShapeBox(Vector3.Zero(), Quaternion.Identity(), size, scene);
      box.filterMembershipMask = MASK.vehicle;
      shape.addChild(box, at);
    };
    part(new Vector3(1.8, 1.9, 4.5), new Vector3(0, 1.7, 0.2));
    part(new Vector3(0.5, 0.7, 3.9), new Vector3(0, 2.15, -3.7));
    part(new Vector3(0.9, 0.7, 2.2), new Vector3(0, 2.65, -0.6));
    shape.filterMembershipMask = MASK.vehicle;
    const body = new PhysicsBody(m.root, PhysicsMotionType.ANIMATED, false, scene);
    body.shape = shape;
    body.disablePreStep = false;
    return body;
  }

  /** Facho de luz (cone do holofote até o chão) e o círculo claro no chão. */
  private makeLight(): void {
    const scene = this.ctx.scene;
    const beamMat = new StandardMaterial("heli-facho", scene);
    beamMat.disableLighting = true;
    beamMat.emissiveColor = new Color3(1, 0.96, 0.86);
    beamMat.alpha = 0.06;
    beamMat.alphaMode = Constants.ALPHA_ADD;
    beamMat.backFaceCulling = false;
    beamMat.disableDepthWrite = true;
    // cone com a ponta no farol (em cima, +Y) e a boca no chão (embaixo)
    const beam = CreateCylinder("heli-facho", { height: 1, diameterTop: 0, diameterBottom: 2, tessellation: 24, cap: 0 }, scene);
    beam.material = beamMat;
    beam.isPickable = false;
    beam.rotationQuaternion = Quaternion.Identity();
    beam.isVisible = false;
    const tex = new DynamicTexture("heli-circulo-textura", { width: 128, height: 128 }, scene, true);
    const g = tex.getContext() as CanvasRenderingContext2D;
    const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, "rgba(255,250,235,1)");
    grad.addColorStop(0.55, "rgba(255,245,225,0.75)");
    grad.addColorStop(1, "rgba(255,240,215,0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
    tex.hasAlpha = true;
    tex.update();
    const poolMat = new StandardMaterial("heli-circulo", scene);
    poolMat.disableLighting = true;
    poolMat.emissiveTexture = tex;
    poolMat.opacityTexture = tex;
    poolMat.alphaMode = Constants.ALPHA_ADD;
    poolMat.backFaceCulling = false;
    poolMat.disableDepthWrite = true;
    poolMat.zOffset = -2;
    const pool = CreateDisc("heli-circulo", { radius: 1, tessellation: 32 }, scene);
    pool.material = poolMat;
    pool.isPickable = false;
    pool.rotationQuaternion = Quaternion.Identity();
    pool.isVisible = false;
    this.beam = beam;
    this.pool = pool;
  }

  /** Põe o helicóptero no ar agora (longe, atrás da câmera). */
  spawn(): boolean {
    if (this.state) return false;
    const p = this.ctx.playerPos();
    const cam = this.ctx.camera();
    const at = spawnPoint({ x: p.x, y: p.y, z: p.z }, cam.yaw, () => this.ctx.rnd());
    at.y = Math.max(at.y, this.top(at.x, at.z) + HELI.clearance + 20);
    if (!this.model) {
      this.model = buildHeli(this.ctx.scene);
      for (const m of this.model.meshes) this.ctx.addShadow(m);
      this.body = this.makeBody(this.model);
      this.makeLight();
    }
    this.model.setVisible(true);
    this.state = newHeli(at, p);
    this.flyY = at.y;
    this.radius = HELI.orbitR;
    this.leaveTo = null;
    this.warnedGun = false;
    this.wait = 2.5;
    this.aim = { x: p.x + 20, z: p.z + 20 };
    this.lastPlayer.copyFrom(p);
    this.playerVel.setAll(0);
    this.sync();
    this.ctx.toast(HELI_TEXT.chegou);
    return true;
  }

  /** Tira o helicóptero (testes, ou foi embora). */
  remove(): void {
    this.state = null;
    this.model?.setVisible(false);
    if (this.model) this.model.root.position.set(0, -800, 0);
    if (this.beam) this.beam.isVisible = false;
    if (this.pool) this.pool.isVisible = false;
    const spot = this.spot;
    if (spot) spot.setEnabled(false);
    this.sees = false;
    this.lit = false;
    this.fx = [];
    this.ctx.audio.updateRotor(null, 0);
  }

  /** É o corpo do helicóptero? (as balas do jogador) */
  owns(body: unknown): boolean {
    return !!this.body && body === this.body;
  }

  /** Bala no helicóptero. */
  hit(byPlayer: boolean): void {
    const s = this.state;
    if (!s) return;
    this.hits++;
    if (hitHeli(s) && byPlayer) {
      this.ctx.toast(HELI_TEXT.abatido);
      this.ctx.downed();
    }
  }

  /** Fontes de fumaça e fogo (a fumaça dos carros desenha). */
  fxSources(): readonly FxSource[] {
    return this.state ? this.fx : FX_NONE;
  }

  /** Topo do que houver embaixo de (x, z): prédio, morro, chão. */
  private top(x: number, z: number): number {
    this.ra.set(x, 420, z);
    this.rb.set(x, -60, z);
    this.ctx.physics.raycastToRef(this.ra, this.rb, this.ray, { collideWith: MASK.world });
    // por garantia: batendo no próprio helicóptero, procura de novo por baixo dele
    if (this.ray.hasHit && this.body && this.ray.body === this.body) {
      this.ra.y = this.ray.hitPointWorld.y - 5;
      this.ctx.physics.raycastToRef(this.ra, this.rb, this.ray, { collideWith: MASK.world });
    }
    return this.ray.hasHit ? this.ray.hitPointWorld.y : this.ctx.ground(x, z);
  }

  /** Nada do cenário entre o helicóptero e o jogador (testa nos dois sentidos). */
  private lineOfSight(from: Vector3, to: Vector3): boolean {
    const mask = { collideWith: MASK.world };
    this.ctx.physics.raycastToRef(from, to, this.ray, mask);
    if (this.ray.hasHit && (!this.ray.body || this.ray.body.getMotionType() === PhysicsMotionType.STATIC)) return false;
    this.ctx.physics.raycastToRef(to, from, this.ray, mask);
    return !(this.ray.hasHit && (!this.ray.body || this.ray.body.getMotionType() === PhysicsMotionType.STATIC));
  }

  /** Copia o estado para o modelo. */
  private sync(): void {
    const s = this.state;
    const m = this.model;
    if (!s || !m) return;
    const r = m.root;
    r.position.set(s.x, s.y, s.z);
    if (!r.rotationQuaternion) r.rotationQuaternion = Quaternion.Identity();
    Quaternion.RotationYawPitchRollToRef(s.yaw, s.pitch, s.roll, r.rotationQuaternion);
    // o corpo de colisão vai junto agora (senão fica um quadro atrás, 1 a 2 m
    // longe do modelo voando, e a bala passava do lado)
    if (this.body) {
      r.computeWorldMatrix(true);
      // (o Havok tem isso; a interface comum não declara)
      const plugin = this.ctx.physics.getPhysicsPlugin() as unknown as { setPhysicsBodyTransformation?: (b: PhysicsBody, n: typeof r) => void };
      plugin.setPhysicsBodyTransformation?.(this.body, r);
    }
  }

  /** Ponto do modelo (espaço do helicóptero) no mundo. */
  private world(local: Vector3, out: Vector3): Vector3 {
    const r = this.model!.root;
    r.computeWorldMatrix(true);
    return Vector3.TransformCoordinatesToRef(local, r.getWorldMatrix(), out);
  }

  update(dt: number): void {
    const ctx = this.ctx;
    this.time += dt;
    this.respawn -= dt;
    const level = ctx.wanted();
    const p = ctx.playerPos();
    // velocidade do jogador (para mirar onde ele vai estar)
    if (dt > 0) {
      const k = Math.min(1, dt * 3);
      const vx = (p.x - this.lastPlayer.x) / dt;
      const vz = (p.z - this.lastPlayer.z) / dt;
      // teleporte (testes, hospital): não conta como velocidade
      if (Math.hypot(vx, vz) < 80) {
        this.playerVel.x += (vx - this.playerVel.x) * k;
        this.playerVel.z += (vz - this.playerVel.z) * k;
      }
    }
    this.lastPlayer.copyFrom(p);
    if (!this.state) {
      this.sees = false;
      if (this.auto && heliWanted(level) && this.respawn <= 0) this.spawn();
      if (!this.state) return;
    }
    const s = this.state!;
    const dist = Math.hypot(s.x - p.x, s.z - p.z);
    // alerta baixou: vai embora
    if ((s.phase === "chegando" || s.phase === "rodando") && !heliWanted(level)) {
      s.phase = "indo";
      s.t = 0;
      this.leaveTo = leavePoint(s, p);
      ctx.toast(HELI_TEXT.foi);
    }
    switch (s.phase) {
      case "chegando":
      case "rodando": {
        // alto (por cima dos prédios), fecha a volta: fica no alcance da pistola
        const want = orbitRadius(this.flyY - p.y);
        this.radius += Math.max(-6 * dt, Math.min(6 * dt, want - this.radius));
        if (s.phase === "rodando") s.orbit = orbitAdvance(s.orbit, dt, this.radius);
        const o = orbitPoint(p, s.orbit, this.radius);
        // mira um pouco à frente de quem foge de carro
        const lead = Math.min(1.6, dist / 40);
        const tx = o.x + this.playerVel.x * lead;
        const tz = o.z + this.playerVel.z * lead;
        // altura: acima dos prédios do ponto da volta e de onde ele está passando (4 vezes por segundo)
        this.topTimer -= dt;
        if (this.topTimer <= 0) {
          this.topTimer = 0.25;
          const ax = s.x + s.vx * 2;
          const az = s.z + s.vz * 2;
          let top = Math.max(this.top(tx, tz), this.top(ax, az), this.top(s.x, s.z));
          // e em volta, a 12 m (o rotor tem 5,3 m): um prédio ao lado também conta
          // (4 pontos por vez, alternando a cada 45°: 8 direções a cada meio segundo)
          this.ring = (this.ring + 1) % 2;
          for (let k = 0; k < 4; k++) {
            const a = (k + this.ring * 0.5) * (Math.PI / 2);
            top = Math.max(top, this.top(s.x + Math.cos(a) * 12, s.z + Math.sin(a) * 12));
          }
          // o máximo das últimas medidas (as 8 direções valem juntas)
          const now = top;
          top = Math.max(now, this.lastTop);
          this.lastTop = now;
          this.flyY = flightY(Math.max(ctx.ground(tx, tz), ctx.ground(s.x, s.z)), top);
        }
        const fast = s.phase === "chegando" || dist > HELI.orbitR * 1.6;
        flyStep(s, { x: tx, y: this.flyY, z: tz }, fast ? HELI.cruise : HELI.orbitSpeed * 1.8 + Math.hypot(this.playerVel.x, this.playerVel.z), dt, p);
        if (s.phase === "chegando" && Math.hypot(s.x - tx, s.z - tz) < 30) {
          s.phase = "rodando";
          s.t = 0;
        }
        break;
      }
      case "indo": {
        const to = this.leaveTo ?? leavePoint(s, p);
        flyStep(s, to, HELI.cruise, dt);
        if (dist > HELI.leaveDist) this.remove();
        break;
      }
      case "caindo": {
        if (fallStep(s, this.top(s.x, s.z), dt)) {
          this.sync();
          ctx.crashed(new Vector3(s.x, s.y, s.z));
        }
        break;
      }
      case "destrocado": {
        s.t += dt;
        if (s.t > HELI.wreckTime && dist > 120) {
          this.remove();
          this.respawn = HELI.respawn;
        }
        break;
      }
    }
    if (!this.state) return;
    this.sync();
    const m = this.model!;
    const night = ctx.night();
    const dark = night > 0.35;
    const searching = s.phase === "chegando" || s.phase === "rodando";
    // vista: nada no meio (5 vezes por segundo)
    this.losTimer -= dt;
    if (this.losTimer <= 0) {
      this.losTimer = 0.2;
      const eye = this.world(m.lamp, this.ra.clone());
      const target = new Vector3(p.x, p.y + 1.1, p.z);
      this.clear = searching && dist < HELI.seeRange + 20 && !ctx.inside() && this.lineOfSight(eye, target);
    }
    // holofote: o círculo vai atrás do jogador
    if (searching) this.aim = lightStep(this.aim, p, dt);
    this.lit = dark && searching && this.clear && inLight(this.aim, p);
    this.sees = heliSees({ dist: Math.hypot(dist, s.y - p.y), clear: this.clear, night: dark, lit: this.lit, phase: s.phase });
    this.updateLight(dark && searching, p);
    // atirador da porta (4 estrelas)
    this.wait -= dt;
    if (canShoot({ level, phase: s.phase, dist: Math.hypot(dist, s.y - p.y), sees: this.sees, wait: this.wait })) this.shoot(p);
    // rotor, luzes, fumaça, som
    m.update(dt, s.rotor, this.time, s.phase !== "destrocado", dark && searching);
    const smoke = smokeLevel(s.health);
    this.fx = s.phase === "caindo" ? [{ node: m.root, local: m.engine, kind: "fogo", amount: 1 }] : s.phase === "destrocado" ? [{ node: m.root, local: m.engine, kind: s.t < 12 ? "fogo" : "queimado", amount: Math.max(0.3, 1 - s.t / HELI.wreckTime) }] : smoke > 0 ? [{ node: m.root, local: m.engine, kind: "fumaca", amount: smoke }] : [];
    const cam = ctx.camera();
    ctx.audio.listenerY = cam.pos.y;
    ctx.audio.updateRotor(s.phase === "destrocado" ? null : { x: s.x, y: s.y, z: s.z }, s.rotor);
  }

  /** Um tiro do atirador na porta do lado do jogador. */
  private shoot(p: Vector3): void {
    const s = this.state!;
    const m = this.model!;
    // porta do lado em que o jogador está
    const right = (p.x - s.x) * Math.cos(s.yaw) - (p.z - s.z) * Math.sin(s.yaw) >= 0;
    const door = new Vector3(right ? m.door.x : -m.door.x, m.door.y, m.door.z);
    const muzzle = this.world(door, new Vector3());
    const target = new Vector3(p.x, p.y + 1.0, p.z);
    const dir = target.subtract(muzzle).normalize();
    const dist = Vector3.Distance(muzzle, target);
    const spread = gunSpread(dist, Math.hypot(this.playerVel.x, this.playerVel.z));
    const r = this.ctx.combat.fire(muzzle, dir, { ...WEAPONS.pistola, range: HELI.gunRange + 20, damage: HELI.gunDamage }, { byPlayer: false, shooterId: "helicoptero", spread, rnd: () => this.ctx.rnd(), muzzle });
    this.shots++;
    if (r.target?.id === "jogador") this.playerHits++;
    this.wait = gunWait(() => this.ctx.rnd());
    if (!this.warnedGun) {
      this.warnedGun = true;
      this.ctx.toast(HELI_TEXT.atirador);
    }
  }

  /** Facho, círculo no chão e a luz de verdade (à noite, procurando). */
  private updateLight(on: boolean, p: Vector3): void {
    const beam = this.beam!;
    const pool = this.pool!;
    if (this.spot === undefined) this.spot = this.ctx.spotlight();
    const spot = this.spot;
    beam.isVisible = on;
    pool.isVisible = on;
    if (!on) {
      if (spot?.isEnabled(false)) spot.setEnabled(false);
      return;
    }
    const lamp = this.world(this.model!.lamp, new Vector3());
    // onde o facho bate: o primeiro obstáculo na linha até o círculo (teto, carro, chão)
    const gy = this.ctx.ground(this.aim.x, this.aim.z);
    const far = new Vector3(this.aim.x, Math.min(gy, p.y) - 2, this.aim.z);
    // começa 1 m à frente do farol (fora do corpo do próprio helicóptero)
    const start = far.subtract(lamp).normalize().addInPlace(lamp);
    this.ctx.physics.raycastToRef(start, far, this.ray, { collideWith: MASK.world | MASK.vehicle });
    if (this.ray.hasHit) {
      this.poolAt.copyFrom(this.ray.hitPointWorld);
      this.poolNormal.copyFrom(this.ray.hitNormalWorld);
    } else {
      this.poolAt.set(this.aim.x, gy, this.aim.z);
      this.poolNormal.set(0, 1, 0);
    }
    const toLamp = lamp.subtract(this.poolAt);
    const len = toLamp.length();
    toLamp.scaleInPlace(1 / Math.max(len, 0.01));
    // cone: centro no meio do caminho, +Y apontando para o farol
    beam.position.copyFrom(this.poolAt).addInPlace(lamp).scaleInPlace(0.5);
    beam.scaling.set(HELI.lightRadius, len, HELI.lightRadius);
    Quaternion.FromUnitVectorsToRef(Vector3.UpReadOnly, toLamp, beam.rotationQuaternion!);
    // círculo: deitado na superfície onde o facho bate
    pool.position.copyFrom(this.poolAt).addInPlace(this.poolNormal.scale(0.06));
    pool.scaling.setAll(HELI.lightRadius * 1.25);
    Quaternion.FromUnitVectorsToRef(new Vector3(0, 0, 1), this.poolNormal, pool.rotationQuaternion!);
    if (spot) {
      spot.position.set(this.poolAt.x, this.poolAt.y + SPOT_UP, this.poolAt.z);
      spot.direction.set(0, -1, 0);
      spot.intensity = 2600 * this.ctx.night();
      if (!spot.isEnabled(false)) spot.setEnabled(true);
    }
  }

  /** Estado para os testes. */
  debug(): null | { phase: string; x: number; y: number; z: number; dist: number; above: number; health: number; sees: boolean; lit: boolean; clear: boolean; aim: { x: number; z: number }; shots: number; hits: number; playerHits: number; rotor: number; beam: boolean; realLight: boolean } {
    const s = this.state;
    if (!s) return null;
    const p = this.ctx.playerPos();
    return {
      phase: s.phase,
      x: s.x,
      y: s.y,
      z: s.z,
      dist: Math.hypot(s.x - p.x, s.z - p.z),
      above: s.y - this.ctx.ground(s.x, s.z),
      health: s.health,
      sees: this.sees,
      lit: this.lit,
      clear: this.clear,
      aim: { ...this.aim },
      shots: this.shots,
      hits: this.hits,
      playerHits: this.playerHits,
      rotor: s.rotor,
      beam: !!this.beam?.isVisible,
      realLight: !!this.spot?.isEnabled(false),
    };
  }

  /** Ícone no minimapa. */
  marker(): { x: number; z: number; yaw: number } | null {
    const s = this.state;
    return s && s.phase !== "destrocado" ? { x: s.x, z: s.z, yaw: s.yaw } : null;
  }
}
