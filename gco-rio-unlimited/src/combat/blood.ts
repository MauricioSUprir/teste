import "@babylonjs/core/Meshes/thinInstanceMesh";
import { DynamicTexture } from "@babylonjs/core/Materials/Textures/dynamicTexture";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { CreatePlane } from "@babylonjs/core/Meshes/Builders/planeBuilder";
import { CreateGround } from "@babylonjs/core/Meshes/Builders/groundBuilder";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";
import { createRng } from "../core/math";

/** Quantas gotas no ar e manchas no chão ao mesmo tempo, por perfil. */
export function bloodBudget(level: string): { drops: number; splats: number; pools: number } {
  if (level === "low") return { drops: 48, splats: 20, pools: 4 };
  if (level === "medium") return { drops: 80, splats: 36, pools: 6 };
  return { drops: 128, splats: 56, pools: 8 };
}

interface Particle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  max: number;
  size: number;
  /** névoa: quase não cai, cresce e some */
  mist: boolean;
  /** gota pesada: deixa mancha onde cai */
  stain: number;
  ground: number;
  shade: number;
}

interface Splat {
  x: number;
  y: number;
  z: number;
  rot: number;
  sx: number;
  sz: number;
  age: number;
  /** some depois de tanto tempo (s) */
  ttl: number;
}

interface Pool {
  key: string;
  x: number;
  y: number;
  z: number;
  rot: number;
  age: number;
  size: number;
  /** <0: ainda no lugar; >=0: sumindo há tanto tempo */
  fading: number;
}

const GRAVITY = 9.8;
/** Tempo que uma mancha fica no chão antes de começar a sumir (s). */
const SPLAT_TTL = 70;
const FADE = 5;

/**
 * Sangue: gotas que saem do ferimento na direção do tiro e caem com a
 * gravidade, uma névoa fina no ponto atingido, manchas que ficam no chão onde
 * as gotas caem, rastro de quem foge ferido e a poça que cresce debaixo de
 * quem morreu.
 *
 * Tudo em três malhas com cópias leves (uma chamada de desenho cada); nenhuma
 * malha é criada durante o jogo. As gotas no ar não recebem luz (são pequenas
 * e rápidas), então acompanham a claridade do dia por `setLight`; as manchas
 * e poças recebem luz de verdade (sol, postes, faróis) e brilham molhadas.
 */
export class BloodFx {
  private readonly drops: Mesh;
  private readonly splats: Mesh;
  private readonly pools: Mesh;
  private readonly dropMat: StandardMaterial;
  private readonly particles: Particle[] = [];
  private readonly splatList: Splat[] = [];
  private readonly poolList: Pool[] = [];
  private readonly dropMatrix: Float32Array;
  private readonly dropColor: Float32Array;
  private readonly splatMatrix: Float32Array;
  private readonly splatColor: Float32Array;
  private readonly poolMatrix: Float32Array;
  private readonly poolColor: Float32Array;
  private readonly budget: { drops: number; splats: number; pools: number };
  private splatNext = 0;
  private splatsDirty = false;
  private readonly rng = createRng(4242);

  constructor(
    private readonly scene: Scene,
    level: string,
  ) {
    this.budget = bloodBudget(level);
    const b = this.budget;

    // gotas e névoa: quadrados virados para a câmera, esticados na direção do movimento
    this.drops = CreatePlane("sangue-gotas", { size: 1 }, scene);
    const dm = new StandardMaterial("sangue-gotas", scene);
    dm.diffuseTexture = dropTexture(scene);
    dm.diffuseTexture.hasAlpha = true;
    dm.useAlphaFromDiffuseTexture = true;
    dm.disableLighting = true;
    dm.emissiveColor = new Color3(1, 1, 1);
    dm.backFaceCulling = false;
    dm.disableDepthWrite = true;
    this.drops.material = dm;
    this.dropMat = dm;
    this.dropMatrix = new Float32Array(b.drops * 16);
    this.dropColor = new Float32Array(b.drops * 4);
    this.drops.thinInstanceSetBuffer("matrix", this.dropMatrix, 16, false);
    this.drops.thinInstanceSetBuffer("color", this.dropColor, 4, false);
    this.drops.thinInstanceCount = 0;
    this.drops.alwaysSelectAsActiveMesh = true;

    // manchas no chão
    this.splats = CreateGround("sangue-manchas", { width: 1, height: 1 }, scene);
    this.splats.material = decalMaterial(scene, "sangue-manchas", splatTexture(scene));
    this.splatMatrix = new Float32Array(b.splats * 16);
    this.splatColor = new Float32Array(b.splats * 4);
    this.splats.thinInstanceSetBuffer("matrix", this.splatMatrix, 16, false);
    this.splats.thinInstanceSetBuffer("color", this.splatColor, 4, false);
    this.splats.thinInstanceCount = 0;
    this.splats.alwaysSelectAsActiveMesh = true;

    // poças debaixo dos corpos
    this.pools = CreateGround("sangue-pocas", { width: 1, height: 1 }, scene);
    this.pools.material = decalMaterial(scene, "sangue-pocas", poolTexture(scene));
    this.poolMatrix = new Float32Array(b.pools * 16);
    this.poolColor = new Float32Array(b.pools * 4);
    this.pools.thinInstanceSetBuffer("matrix", this.poolMatrix, 16, false);
    this.pools.thinInstanceSetBuffer("color", this.poolColor, 4, false);
    this.pools.thinInstanceCount = 0;
    this.pools.alwaysSelectAsActiveMesh = true;

    for (const m of [this.drops, this.splats, this.pools]) {
      m.isPickable = false;
      m.doNotSyncBoundingInfo = true;
      m.isVisible = false;
    }
  }

  /** Quantas gotas no ar, manchas e poças existem agora (testes). */
  get stats(): { drops: number; splats: number; pools: number } {
    return { drops: this.particles.length, splats: this.splatList.length, pools: this.poolList.length };
  }

  /** Claridade (0 noite, 1 dia) para as gotas, que não recebem luz. */
  setLight(k: number): void {
    const v = 0.28 + 0.72 * Math.max(0, Math.min(1, k));
    this.dropMat.emissiveColor.set(v, v, v);
  }

  /**
   * Ferimento de bala em `at`: o sangue sai pelo outro lado na direção `dir`
   * (normalizada), um pouco volta para trás, e fica uma névoa no ar.
   * `ground` é a altura do chão debaixo da pessoa.
   */
  wound(at: Vector3, dir: Vector3, ground: number, power = 1): void {
    const r = () => this.rng.next();
    const n = Math.round(14 * power);
    for (let i = 0; i < n; i++) {
      const back = i < n * 0.25;
      const sp = back ? 0.8 + r() * 1.4 : 1.8 + r() * 3.4 * power;
      const s = back ? -0.6 : 1;
      this.emit(
        at,
        (dir.x * s + (r() - 0.5) * 0.9) * sp,
        (dir.y * s + 0.15 + r() * 0.5) * sp,
        (dir.z * s + (r() - 0.5) * 0.9) * sp,
        0.4 + r() * 0.5,
        0.012 + r() * 0.03,
        false,
        // cerca de uma em cada três gotas deixa mancha onde cai
        !back && r() < 0.35 ? 0.1 + r() * 0.26 * power : 0,
        ground,
      );
    }
    // névoa
    for (let i = 0; i < 3; i++) {
      this.emit(at, dir.x * 0.9 + (r() - 0.5) * 0.5, 0.1 + r() * 0.2, dir.z * 0.9 + (r() - 0.5) * 0.5, 0.25 + r() * 0.2, 0.05 + r() * 0.035, true, 0, ground);
    }
    // mancha logo atrás de quem foi atingido (o grosso cai ali)
    const fx = dir.x;
    const fz = dir.z;
    const fl = Math.hypot(fx, fz) || 1;
    const dist = 0.35 + r() * 0.6;
    this.splat(at.x + (fx / fl) * dist, ground, at.z + (fz / fl) * dist, 0.32 + r() * 0.3 * power, Math.atan2(fx, fz));
  }

  /** Soco: um pouco de sangue (nariz, boca). */
  punch(at: Vector3, dir: Vector3, ground: number): void {
    const r = () => this.rng.next();
    for (let i = 0; i < 5; i++) {
      const sp = 1 + r() * 1.6;
      this.emit(at, (dir.x + (r() - 0.5) * 0.8) * sp, (0.3 + r() * 0.4) * sp, (dir.z + (r() - 0.5) * 0.8) * sp, 0.45 + r() * 0.3, 0.01 + r() * 0.016, false, i === 0 ? 0.08 + r() * 0.08 : 0, ground);
    }
  }

  /** Pingo no chão (rastro de quem anda ferido). */
  drip(x: number, ground: number, z: number): void {
    this.splat(x + (this.rng.next() - 0.5) * 0.2, ground, z + (this.rng.next() - 0.5) * 0.2, 0.05 + this.rng.next() * 0.07, this.rng.next() * Math.PI * 2);
  }

  /** Começa a poça debaixo de quem morreu (cresce devagar). */
  pool(key: string, x: number, ground: number, z: number): void {
    if (this.poolList.some((p) => p.key === key)) return;
    if (this.poolList.length >= this.budget.pools) {
      // a mais antiga cede o lugar
      const oldest = this.poolList.reduce((a, b) => (b.age > a.age ? b : a));
      this.poolList.splice(this.poolList.indexOf(oldest), 1);
    }
    this.poolList.push({ key, x, y: ground, z, rot: this.rng.next() * Math.PI * 2, age: 0, size: 1.5 + this.rng.next() * 0.6, fading: -1 });
  }

  /** O corpo saiu de cena: a poça some aos poucos. */
  endPool(key: string): void {
    const p = this.poolList.find((q) => q.key === key);
    if (p && p.fading < 0) p.fading = 0;
  }

  private emit(at: Vector3, vx: number, vy: number, vz: number, life: number, size: number, mist: boolean, stain: number, ground: number): void {
    if (this.particles.length >= this.budget.drops) this.particles.shift();
    this.particles.push({ x: at.x, y: at.y, z: at.z, vx, vy, vz, life, max: life, size, mist, stain, ground, shade: mist ? 0.55 : 0.75 + this.rng.next() * 0.35 });
  }

  private splat(x: number, ground: number, z: number, size: number, rot: number): void {
    const s: Splat = { x, y: ground, z, rot, sx: size * (0.8 + this.rng.next() * 0.5), sz: size * (0.8 + this.rng.next() * 0.5), age: 0, ttl: SPLAT_TTL };
    if (this.splatList.length < this.budget.splats) this.splatList.push(s);
    else {
      this.splatList[this.splatNext] = s;
      this.splatNext = (this.splatNext + 1) % this.budget.splats;
    }
    this.splatsDirty = true;
  }

  update(dt: number): void {
    this.updateDrops(dt);
    this.updateSplats(dt);
    this.updatePools(dt);
  }

  private updateDrops(dt: number): void {
    const list = this.particles;
    for (let i = list.length - 1; i >= 0; i--) {
      const p = list[i]!;
      p.life -= dt;
      if (p.mist) {
        const drag = Math.exp(-dt * 4);
        p.vx *= drag;
        p.vz *= drag;
        p.vy = p.vy * drag - 0.3 * dt;
      } else {
        p.vy -= GRAVITY * dt;
        const drag = Math.exp(-dt * 0.6);
        p.vx *= drag;
        p.vz *= drag;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (!p.mist && p.y <= p.ground + 0.02) {
        if (p.stain > 0) this.splat(p.x, p.ground, p.z, p.stain, Math.atan2(p.vx, p.vz));
        list.splice(i, 1);
        continue;
      }
      if (p.life <= 0) list.splice(i, 1);
    }
    const n = list.length;
    this.drops.thinInstanceCount = n;
    this.drops.isVisible = n > 0;
    if (n === 0) return;
    const cam = this.scene.activeCamera;
    if (!cam) return;
    const c = cam.globalPosition;
    const camUp = cam.upVector;
    const m = this.dropMatrix;
    const col = this.dropColor;
    for (let i = 0; i < n; i++) {
      const p = list[i]!;
      // de frente para a câmera
      let fx = c.x - p.x;
      let fy = c.y - p.y;
      let fz = c.z - p.z;
      const fl = Math.hypot(fx, fy, fz) || 1;
      fx /= fl;
      fy /= fl;
      fz /= fl;
      const t = 1 - p.life / p.max;
      let width: number;
      let length: number;
      let ux: number;
      let uy: number;
      let uz: number;
      if (p.mist) {
        width = length = p.size * (1 + t * 2.2);
        ux = camUp.x;
        uy = camUp.y;
        uz = camUp.z;
      } else {
        // gota esticada na direção em que voa (rastro de movimento)
        const speed = Math.hypot(p.vx, p.vy, p.vz);
        width = p.size;
        length = p.size + speed * 0.022;
        ux = p.vx;
        uy = p.vy;
        uz = p.vz;
      }
      // tira a parte que aponta para a câmera
      const d = ux * fx + uy * fy + uz * fz;
      ux -= fx * d;
      uy -= fy * d;
      uz -= fz * d;
      let ul = Math.hypot(ux, uy, uz);
      if (ul < 1e-4) {
        ux = camUp.x;
        uy = camUp.y;
        uz = camUp.z;
        ul = 1;
      }
      ux /= ul;
      uy /= ul;
      uz /= ul;
      // direita = cima × frente
      const rx = uy * fz - uz * fy;
      const ry = uz * fx - ux * fz;
      const rz = ux * fy - uy * fx;
      const o = i * 16;
      m[o] = rx * width;
      m[o + 1] = ry * width;
      m[o + 2] = rz * width;
      m[o + 3] = 0;
      m[o + 4] = ux * length;
      m[o + 5] = uy * length;
      m[o + 6] = uz * length;
      m[o + 7] = 0;
      m[o + 8] = fx;
      m[o + 9] = fy;
      m[o + 10] = fz;
      m[o + 11] = 0;
      m[o + 12] = p.x;
      m[o + 13] = p.y;
      m[o + 14] = p.z;
      m[o + 15] = 1;
      const k = i * 4;
      col[k] = p.shade;
      col[k + 1] = p.shade;
      col[k + 2] = p.shade;
      col[k + 3] = p.mist ? 0.22 * (1 - t) * (1 - t) : Math.min(1, p.life / 0.12);
    }
    this.drops.thinInstanceBufferUpdated("matrix");
    this.drops.thinInstanceBufferUpdated("color");
  }

  private updateSplats(dt: number): void {
    const list = this.splatList;
    let fading = false;
    for (const s of list) {
      s.age += dt;
      if (s.age > s.ttl - FADE) fading = true;
    }
    // manchas vencidas saem da lista (mantém a ordem do anel coerente)
    if (list.some((s) => s.age >= s.ttl)) {
      const keep = list.filter((s) => s.age < s.ttl);
      list.length = 0;
      list.push(...keep);
      this.splatNext = 0;
      this.splatsDirty = true;
    }
    if (!this.splatsDirty && !fading) return;
    this.splatsDirty = false;
    const n = list.length;
    for (let i = 0; i < n; i++) {
      const s = list[i]!;
      // cada mancha um pouco acima da anterior: sem brigar pela profundidade quando se sobrepõem
      writeFlat(this.splatMatrix, i, s.x, s.y + 0.012 + (i % 8) * 0.0015, s.z, s.rot, s.sx, s.sz);
      const a = Math.min(1, (s.ttl - s.age) / FADE) * Math.min(1, s.age * 12 + 0.25);
      this.splatColor.set([1, 1, 1, a], i * 4);
    }
    this.splats.thinInstanceCount = n;
    this.splats.isVisible = n > 0;
    if (n) {
      this.splats.thinInstanceBufferUpdated("matrix");
      this.splats.thinInstanceBufferUpdated("color");
    }
  }

  private updatePools(dt: number): void {
    const list = this.poolList;
    for (let i = list.length - 1; i >= 0; i--) {
      const p = list[i]!;
      p.age += dt;
      if (p.fading >= 0) {
        p.fading += dt;
        if (p.fading >= FADE) list.splice(i, 1);
      }
    }
    const n = list.length;
    this.pools.thinInstanceCount = n;
    this.pools.isVisible = n > 0;
    if (!n) return;
    for (let i = 0; i < n; i++) {
      const p = list[i]!;
      // cresce rápido no começo e devagar depois (como sangue escorrendo)
      const grow = 0.12 + 0.88 * (1 - Math.exp(-p.age / 5));
      const s = p.size * grow;
      writeFlat(this.poolMatrix, i, p.x, p.y + 0.02 + i * 0.002, p.z, p.rot, s, s * 0.82);
      const a = p.fading >= 0 ? 1 - p.fading / FADE : Math.min(1, p.age * 2);
      this.poolColor.set([1, 1, 1, a], i * 4);
    }
    this.pools.thinInstanceBufferUpdated("matrix");
    this.pools.thinInstanceBufferUpdated("color");
  }

  dispose(): void {
    for (const m of [this.drops, this.splats, this.pools]) {
      m.material?.dispose(true, true);
      m.dispose();
    }
  }
}

/** Matriz de uma peça deitada no chão (girada em Y, escalada em X e Z). */
function writeFlat(out: Float32Array, i: number, x: number, y: number, z: number, rot: number, sx: number, sz: number): void {
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  const o = i * 16;
  out[o] = c * sx;
  out[o + 1] = 0;
  out[o + 2] = -s * sx;
  out[o + 3] = 0;
  out[o + 4] = 0;
  out[o + 5] = 1;
  out[o + 6] = 0;
  out[o + 7] = 0;
  out[o + 8] = s * sz;
  out[o + 9] = 0;
  out[o + 10] = c * sz;
  out[o + 11] = 0;
  out[o + 12] = x;
  out[o + 13] = y;
  out[o + 14] = z;
  out[o + 15] = 1;
}

/** Material das manchas: recebe luz e brilha como líquido. */
function decalMaterial(scene: Scene, name: string, tex: DynamicTexture): StandardMaterial {
  const m = new StandardMaterial(name, scene);
  m.diffuseTexture = tex;
  tex.hasAlpha = true;
  m.useAlphaFromDiffuseTexture = true;
  m.specularColor = new Color3(0.55, 0.5, 0.5);
  m.specularPower = 90;
  m.zOffset = -2;
  m.zOffsetUnits = -4;
  m.backFaceCulling = true;
  return m;
}

function canvas(scene: Scene, name: string, size: number): { tex: DynamicTexture; ctx: CanvasRenderingContext2D } {
  const tex = new DynamicTexture(name, { width: size, height: size }, scene, true, Texture.TRILINEAR_SAMPLINGMODE);
  tex.wrapU = Texture.CLAMP_ADDRESSMODE;
  tex.wrapV = Texture.CLAMP_ADDRESSMODE;
  tex.hasAlpha = true;
  const ctx = tex.getContext() as CanvasRenderingContext2D;
  ctx.clearRect(0, 0, size, size);
  return { tex, ctx };
}

/** Gota: círculo macio vermelho-escuro, com um ponto mais claro (reflexo). */
function dropTexture(scene: Scene): DynamicTexture {
  const S = 64;
  const { tex, ctx } = canvas(scene, "sangue-gota", S);
  const g = ctx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  g.addColorStop(0, "rgba(150,14,12,1)");
  g.addColorStop(0.45, "rgba(112,6,8,0.95)");
  g.addColorStop(0.8, "rgba(80,3,5,0.45)");
  g.addColorStop(1, "rgba(60,0,2,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  tex.update(true);
  return tex;
}

/** Contorno irregular: círculo com o raio variando por algumas ondas. */
function blobPath(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, rnd: () => number, wobble: number): void {
  const waves = [1 + Math.floor(rnd() * 3), 3 + Math.floor(rnd() * 3), 6 + Math.floor(rnd() * 4)];
  const amps = [wobble * 0.5, wobble * 0.35, wobble * 0.2].map((a) => a * (0.6 + rnd() * 0.8));
  const phases = waves.map(() => rnd() * Math.PI * 2);
  ctx.beginPath();
  for (let i = 0; i <= 64; i++) {
    const a = (i / 64) * Math.PI * 2;
    let k = 1;
    for (let w = 0; w < 3; w++) k += amps[w]! * Math.sin(a * waves[w]! + phases[w]!);
    const x = cx + Math.cos(a) * r * k;
    const y = cy + Math.sin(a) * r * k;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

/** Respingo: mancha principal, gotas em volta e alguns riscos para fora. */
function splatTexture(scene: Scene): DynamicTexture {
  const S = 256;
  const { tex, ctx } = canvas(scene, "sangue-respingo", S);
  const rng = createRng(31);
  const rnd = () => rng.next();
  const c = S / 2;
  ctx.fillStyle = "rgba(92,4,6,0.94)";
  blobPath(ctx, c, c, S * 0.2, rnd, 0.35);
  ctx.fill();
  // borda mais escura (o sangue seca primeiro na beira)
  ctx.strokeStyle = "rgba(55,1,3,0.6)";
  ctx.lineWidth = 3;
  ctx.stroke();
  for (let i = 0; i < 26; i++) {
    const a = rnd() * Math.PI * 2;
    const d = S * (0.2 + rnd() * 0.26);
    const r = S * (0.008 + rnd() * 0.03) * (1 - d / S);
    ctx.beginPath();
    ctx.arc(c + Math.cos(a) * d, c + Math.sin(a) * d, r, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(${80 + Math.floor(rnd() * 25)},3,5,0.92)`;
    ctx.fill();
  }
  ctx.strokeStyle = "rgba(85,3,5,0.85)";
  ctx.lineCap = "round";
  for (let i = 0; i < 7; i++) {
    const a = rnd() * Math.PI * 2;
    const d0 = S * 0.16;
    const d1 = S * (0.27 + rnd() * 0.17);
    ctx.lineWidth = 2 + rnd() * 4;
    ctx.beginPath();
    ctx.moveTo(c + Math.cos(a) * d0, c + Math.sin(a) * d0);
    ctx.lineTo(c + Math.cos(a) * d1, c + Math.sin(a) * d1);
    ctx.stroke();
  }
  tex.update(true);
  return tex;
}

/** Poça: uma mancha grande e lisa, mais escura no meio. */
function poolTexture(scene: Scene): DynamicTexture {
  const S = 256;
  const { tex, ctx } = canvas(scene, "sangue-poca", S);
  const rng = createRng(77);
  const rnd = () => rng.next();
  const c = S / 2;
  blobPath(ctx, c, c, S * 0.36, rnd, 0.22);
  const g = ctx.createRadialGradient(c, c, 0, c, c, S * 0.46);
  g.addColorStop(0, "rgba(58,1,3,0.97)");
  g.addColorStop(0.7, "rgba(78,2,4,0.95)");
  g.addColorStop(1, "rgba(96,5,6,0.9)");
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = "rgba(45,0,2,0.7)";
  ctx.lineWidth = 4;
  ctx.stroke();
  // pequenas poças satélite
  for (let i = 0; i < 4; i++) {
    const a = rnd() * Math.PI * 2;
    const d = S * (0.36 + rnd() * 0.06);
    blobPath(ctx, c + Math.cos(a) * d, c + Math.sin(a) * d, S * (0.03 + rnd() * 0.04), rnd, 0.3);
    ctx.fillStyle = "rgba(80,2,4,0.92)";
    ctx.fill();
  }
  tex.update(true);
  return tex;
}
