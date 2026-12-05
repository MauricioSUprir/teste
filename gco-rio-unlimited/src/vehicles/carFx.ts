import { ParticleSystem } from "@babylonjs/core/Particles/particleSystem";
import type { Particle } from "@babylonjs/core/Particles/particle";
import { DynamicTexture } from "@babylonjs/core/Materials/Textures/dynamicTexture";
import { Color4 } from "@babylonjs/core/Maths/math.color";
import { type Matrix, Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import type { Scene } from "@babylonjs/core/scene";
import type { Vehicle } from "./Vehicle";

/** Até quantos carros soltam fumaça ou fogo ao mesmo tempo (os mais perto da câmera). */
const MAX_SOURCES = 6;
/** Carros mais longe que isto não soltam nada (m). */
const FX_RANGE = 140;
/** Depois de explodir, o carro solta fumaça preta por este tempo (s). */
const WRECK_SMOKE = 45;

interface Source {
  /** Peça que leva o ponto (a raiz do carro, do helicóptero). */
  node: TransformNode;
  /** Ponto do capô (espaço do carro) de onde sai a fumaça. */
  local: Vector3;
}

/** Outra coisa estragada que solta fumaça ou fogo (o helicóptero da polícia, v0.26.0). */
export interface FxSource {
  node: TransformNode;
  local: Vector3;
  kind: "fumaca" | "fogo" | "queimado";
  /** Quanto sai (0 a 1). */
  amount: number;
}

/**
 * Fumaça, fogo e explosão dos carros (v0.11.1). Cinco sistemas de partículas
 * para a cidade inteira (fumaça cinza, fumaça preta, chamas, bola de fogo e a
 * fumaça do estouro), cada um uma chamada de desenho: as partículas nascem no capô dos carros
 * estragados mais perto da câmera.
 */
export class CarFx {
  private readonly gray: ParticleSystem;
  private readonly black: ParticleSystem;
  private readonly fire: ParticleSystem;
  private readonly blast: ParticleSystem;
  private readonly blastSmoke: ParticleSystem;
  private graySrc: Source[] = [];
  private blackSrc: Source[] = [];
  private fireSrc: Source[] = [];
  /** Quando cada carro explodiu (tempo do jogo), para a fumaça do carro queimado ir acabando. */
  private readonly wreckedAt = new Map<Vehicle, number>();
  private time = 0;
  private readonly tmp = new Vector3();
  private readonly scale: number;
  private readonly all: ParticleSystem[];
  /** Explosões desde o começo (testes). */
  private blasts = 0;
  /** Outras fontes de fumaça e fogo além dos carros (o helicóptero da polícia). */
  extra: () => readonly FxSource[] = () => [];

  constructor(
    private readonly scene: Scene,
    level: string,
  ) {
    this.scale = level === "low" ? 0.6 : level === "medium" ? 0.8 : 1;
    const tex = puffTexture(scene);
    const make = (name: string, capacity: number): ParticleSystem => {
      const ps = new ParticleSystem(name, Math.round(capacity * this.scale), scene);
      ps.particleTexture = tex;
      ps.emitter = Vector3.Zero();
      ps.isLocal = false;
      ps.emitRate = 0;
      ps.updateSpeed = 1 / 60;
      return ps;
    };
    // fumaça cinza: motor soltando fumaça
    this.gray = make("carro-fumaca", 220);
    this.gray.blendMode = ParticleSystem.BLENDMODE_STANDARD;
    this.gray.minLifeTime = 1.6;
    this.gray.maxLifeTime = 2.8;
    this.gray.minSize = 0.7;
    this.gray.maxSize = 1.15;
    this.gray.addSizeGradient(0, 0.5);
    this.gray.addSizeGradient(1, 3.2);
    this.gray.color1 = new Color4(0.66, 0.66, 0.66, 0.62);
    this.gray.color2 = new Color4(0.52, 0.52, 0.54, 0.55);
    this.gray.colorDead = new Color4(0.45, 0.45, 0.45, 0);
    this.gray.minEmitPower = 0.8;
    this.gray.maxEmitPower = 1.6;
    this.gray.gravity = new Vector3(0.25, 0.9, 0.1);
    this.gray.minAngularSpeed = -0.6;
    this.gray.maxAngularSpeed = 0.6;
    // fumaça preta: pegando fogo e carro queimado
    this.black = make("carro-fumaca-preta", 300);
    this.black.blendMode = ParticleSystem.BLENDMODE_STANDARD;
    this.black.minLifeTime = 2.2;
    this.black.maxLifeTime = 3.6;
    this.black.minSize = 1.0;
    this.black.maxSize = 1.6;
    this.black.addSizeGradient(0, 0.6);
    this.black.addSizeGradient(1, 3.8);
    this.black.color1 = new Color4(0.09, 0.085, 0.08, 0.75);
    this.black.color2 = new Color4(0.16, 0.15, 0.14, 0.6);
    this.black.colorDead = new Color4(0.2, 0.2, 0.2, 0);
    this.black.minEmitPower = 1.2;
    this.black.maxEmitPower = 2.2;
    this.black.gravity = new Vector3(0.3, 1.1, 0.15);
    this.black.minAngularSpeed = -0.5;
    this.black.maxAngularSpeed = 0.5;
    // chamas
    this.fire = make("carro-fogo", 200);
    this.fire.blendMode = ParticleSystem.BLENDMODE_ADD;
    this.fire.minLifeTime = 0.35;
    this.fire.maxLifeTime = 0.8;
    this.fire.minSize = 0.5;
    this.fire.maxSize = 1.0;
    this.fire.addSizeGradient(0, 1);
    this.fire.addSizeGradient(1, 0.35);
    this.fire.color1 = new Color4(1, 0.62, 0.18, 0.9);
    this.fire.color2 = new Color4(1, 0.38, 0.08, 0.85);
    this.fire.colorDead = new Color4(0.4, 0.06, 0.02, 0);
    this.fire.minEmitPower = 1.5;
    this.fire.maxEmitPower = 2.8;
    this.fire.gravity = new Vector3(0, 1.6, 0);
    // estouro: bola de fogo densa que cresce e sobe (clara no começo, depois
    // laranja e vermelho-escuro), e a fumaça preta que fica depois
    this.blast = make("carro-explosao", 130);
    this.blast.blendMode = ParticleSystem.BLENDMODE_ADD;
    this.blast.createSphereEmitter(1.1, 1);
    this.blast.minLifeTime = 0.8;
    this.blast.maxLifeTime = 1.5;
    this.blast.minSize = 1.8;
    this.blast.maxSize = 3.2;
    this.blast.addSizeGradient(0, 0.55);
    this.blast.addSizeGradient(0.25, 1.3);
    this.blast.addSizeGradient(1, 1.1);
    this.blast.addColorGradient(0, new Color4(1, 0.95, 0.75, 1));
    this.blast.addColorGradient(0.3, new Color4(1, 0.62, 0.18, 0.95));
    this.blast.addColorGradient(0.7, new Color4(0.75, 0.22, 0.05, 0.6));
    this.blast.addColorGradient(1, new Color4(0.2, 0.04, 0.01, 0));
    this.blast.minEmitPower = 1;
    this.blast.maxEmitPower = 3.2;
    this.blast.gravity = new Vector3(0, 2.6, 0);
    this.blast.minAngularSpeed = -1;
    this.blast.maxAngularSpeed = 1;
    this.blastSmoke = make("carro-explosao-fumaca", 70);
    this.blastSmoke.blendMode = ParticleSystem.BLENDMODE_STANDARD;
    this.blastSmoke.createSphereEmitter(1.4, 1);
    this.blastSmoke.minLifeTime = 2.6;
    this.blastSmoke.maxLifeTime = 4.5;
    this.blastSmoke.minSize = 2.4;
    this.blastSmoke.maxSize = 3.8;
    this.blastSmoke.addSizeGradient(0, 0.5);
    this.blastSmoke.addSizeGradient(1, 2.4);
    this.blastSmoke.color1 = new Color4(0.1, 0.09, 0.08, 0.8);
    this.blastSmoke.color2 = new Color4(0.18, 0.16, 0.14, 0.7);
    this.blastSmoke.colorDead = new Color4(0.2, 0.2, 0.2, 0);
    this.blastSmoke.minEmitPower = 1;
    this.blastSmoke.maxEmitPower = 2.5;
    this.blastSmoke.gravity = new Vector3(0.2, 1.6, 0);

    this.feed(this.gray, () => this.graySrc, 0.25);
    this.feed(this.black, () => this.blackSrc, 0.35);
    this.feed(this.fire, () => this.fireSrc, 0.45);
    this.all = [this.gray, this.black, this.fire, this.blast, this.blastSmoke];
    for (const ps of this.all) ps.start();
  }

  /** As partículas nascem no capô de um dos carros da lista (sorteado a cada partícula). */
  private feed(ps: ParticleSystem, list: () => Source[], spread: number): void {
    ps.startPositionFunction = (_m: Matrix, out: Vector3, _p: Particle | null) => {
      const src = list();
      const s = src[Math.floor(Math.random() * src.length)];
      if (!s) {
        out.set(0, -1000, 0);
        return;
      }
      this.tmp.set(s.local.x + (Math.random() - 0.5) * spread * 2, s.local.y, s.local.z + (Math.random() - 0.5) * spread * 2);
      Vector3.TransformCoordinatesToRef(this.tmp, s.node.getWorldMatrix(), out);
    };
    ps.startDirectionFunction = (_m: Matrix, out: Vector3) => {
      out.set((Math.random() - 0.5) * 0.5, 1, (Math.random() - 0.5) * 0.5);
    };
  }

  /** Estouro no ponto do carro. */
  explode(at: Vector3): void {
    (this.blast.emitter as Vector3).copyFrom(at).addInPlaceFromFloats(0, 0.8, 0);
    (this.blastSmoke.emitter as Vector3).copyFrom(at).addInPlaceFromFloats(0, 1, 0);
    this.blast.manualEmitCount = Math.round(110 * this.scale);
    this.blastSmoke.manualEmitCount = Math.round(55 * this.scale);
    this.blasts++;
  }

  /** Marca a hora da explosão (a fumaça do carro queimado vai diminuindo depois). */
  wrecked(v: Vehicle): void {
    this.wreckedAt.set(v, this.time);
  }

  /** Escolhe os carros que soltam fumaça/fogo (os mais perto) e ajusta quanto sai. */
  update(dt: number, vehicles: readonly Vehicle[], cam: Vector3): void {
    this.time += dt;
    // as partículas andam no tempo do jogo (o Babylon usa o tempo real do quadro,
    // que num aparelho travando pode ser de 1 s e mataria as chamas no mesmo quadro)
    const step = Math.min(dt, 0.1) / Math.max(0.01, this.scene.getAnimationRatio());
    for (const ps of this.all) ps.updateSpeed = step;
    const near: Array<{ v: Vehicle; d: number }> = [];
    for (const v of vehicles) {
      if (v.state === "inteiro" || v.state === "amassado") continue;
      const d = Vector3.Distance(v.position, cam);
      if (d > FX_RANGE) continue;
      if (v.state === "destruido" && this.time - (this.wreckedAt.get(v) ?? -1e9) > WRECK_SMOKE) continue;
      near.push({ v, d });
    }
    near.sort((a, b) => a.d - b.d);
    this.graySrc = [];
    this.blackSrc = [];
    this.fireSrc = [];
    let gray = 0;
    let black = 0;
    let fire = 0;
    for (const { v } of near.slice(0, MAX_SOURCES)) {
      const s = { node: v.root, local: hood(v) };
      if (v.state === "fumaca") {
        this.graySrc.push(s);
        // mais fumaça perto de pegar fogo
        gray += 16 + 26 * (1 - v.cond.health / 35);
      } else if (v.state === "fogo") {
        this.fireSrc.push(s);
        this.blackSrc.push(s);
        fire += 50;
        black += 24;
      } else {
        // queimado: fumaça preta que vai acabando
        const left = 1 - (this.time - (this.wreckedAt.get(v) ?? this.time)) / WRECK_SMOKE;
        this.blackSrc.push(s);
        black += 6 + 20 * Math.max(0, left);
      }
    }
    for (const e of this.extra()) {
      const s = { node: e.node, local: e.local };
      if (e.kind === "fumaca") {
        this.graySrc.push(s);
        gray += 40 * e.amount;
      } else if (e.kind === "fogo") {
        this.fireSrc.push(s);
        this.blackSrc.push(s);
        fire += 60 * e.amount;
        black += 40 * e.amount;
      } else {
        this.blackSrc.push(s);
        black += 26 * e.amount;
      }
    }
    this.gray.emitRate = gray * this.scale;
    this.black.emitRate = black * this.scale;
    this.fire.emitRate = fire * this.scale;
  }

  /** Para testes: quantas partículas estão vivas em cada sistema. */
  counts(): { fumaca: number; preta: number; fogo: number; explosao: number; estouros: number } {
    return { fumaca: this.gray.getActiveCount(), preta: this.black.getActiveCount(), fogo: this.fire.getActiveCount(), explosao: this.blast.getActiveCount() + this.blastSmoke.getActiveCount(), estouros: this.blasts };
  }
}

/** Ponto do capô, no espaço do carro: em cima do motor, na frente. */
function hood(v: Vehicle): Vector3 {
  return new Vector3(0, v.spec.height * 0.62, v.spec.length * 0.33);
}

/** Bolinha macia (branca, transparente nas bordas) para todas as partículas. */
function puffTexture(scene: Scene): DynamicTexture {
  const size = 64;
  const t = new DynamicTexture("carro-fumaca-textura", { width: size, height: size }, scene, true);
  const ctx = t.getContext() as CanvasRenderingContext2D;
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.45, "rgba(255,255,255,0.6)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  t.hasAlpha = true;
  t.update();
  return t;
}
