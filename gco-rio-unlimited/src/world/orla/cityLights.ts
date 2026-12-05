import { ClusteredLightContainer } from "@babylonjs/core/Lights/Clustered/clusteredLightContainer";
import { SpotLight } from "@babylonjs/core/Lights/spotLight";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Scene } from "@babylonjs/core/scene";
import type { QualityLevel } from "../../render/quality";
import { type LightBudget, cullLights, lightBudget } from "./lightCull";
import type { GlowPoint } from "../../render/lightGlows";

/** Um ponto de luz da cidade (poste, vitrine...): um facho apontado para o chão. */
export interface CityLightSpec {
  position: Vector3;
  /** Para onde o facho aponta (não precisa estar normalizado). */
  direction: Vector3;
  color: Color3;
  /** Intensidade à noite, com a luz inteira. */
  intensity: number;
  /** Alcance (m): a luz não passa daqui. */
  range: number;
  /** Abertura total do facho (rad). */
  angle: number;
  /** Abertura do miolo com luz uniforme (rad); daí até `angle` ela esmaece. */
  inner: number;
  /** Acesa de dia também (luz de dentro das lojas). */
  always?: boolean;
  /**
   * Brilho no ar (v0.29.0): halo em volta da lâmpada (raio em m) e o facho
   * até o chão (comprimento e raio embaixo, em m; 0 sem facho).
   */
  glow?: { halo: number; cone: number; coneRadius: number };
}

/**
 * Luzes de verdade da cidade à noite: cada poste e cada vitrine ilumina o
 * chão, as árvores, os carros e as pessoas em volta, e brilha no asfalto
 * molhado.
 *
 * Usa a iluminação agrupada (clustered) do Babylon: centenas de luzes custam
 * como uma só para os materiais (a tela é dividida em blocos e cada pixel só
 * calcula as luzes que o alcançam). Ainda assim só as mais próximas da câmera
 * ficam acesas (orçamento por perfil); as distantes ficam com o brilho pintado
 * no chão, que custa quase nada. Ligar e desligar essas luzes não recompila
 * nenhum material.
 *
 * No perfil Baixo, ou se o aparelho não suporta (WebGL sem textura de ponto
 * flutuante com mistura), não cria nada.
 */
export class CityLights {
  private readonly specs: CityLightSpec[] = [];
  private readonly budget: LightBudget | null;
  private lights: SpotLight[] = [];
  private container: ClusteredLightContainer | null = null;
  private xs = new Float32Array(0);
  private zs = new Float32Array(0);
  private target = new Float32Array(0);
  /** Peso atual de cada luz (0 a 1), suavizado no tempo. */
  private current = new Float32Array(0);
  private night = 0;
  private timer = 0;
  private readonly lastCam = new Vector3(1e9, 0, 1e9);
  private lit = 0;
  private litAlways = 0;

  constructor(
    private readonly scene: Scene,
    level: QualityLevel,
  ) {
    this.budget = lightBudget(level);
  }

  /** Registra um ponto de luz; devolve o índice dele. */
  add(spec: CityLightSpec): number {
    this.specs.push(spec);
    return this.specs.length - 1;
  }

  get count(): number {
    return this.specs.length;
  }

  /** Há luz de verdade (e não só o brilho pintado)? */
  get real(): boolean {
    return this.container !== null;
  }

  /** Quantas luzes estão acesas agora. */
  get active(): number {
    return this.lit;
  }

  /** Dessas, quantas são de dentro das lojas (acesas também de dia). */
  get activeIndoor(): number {
    return this.litAlways;
  }

  /**
   * Quanto o ponto `i` está iluminado por luz de verdade (0 a 1). O brilho
   * pintado no chão usa o complemento, para não somar duas vezes.
   */
  weight(i: number): number {
    return this.current[i] ?? 0;
  }

  /** Pontos com brilho no ar (halo e facho), para `LightGlows`. */
  glowPoints(): GlowPoint[] {
    const out: GlowPoint[] = [];
    for (const s of this.specs) {
      if (!s.glow) continue;
      const d = s.direction.normalizeToNew();
      out.push({
        x: s.position.x, y: s.position.y, z: s.position.z,
        dx: d.x, dy: d.y, dz: d.z,
        r: s.color.r, g: s.color.g, b: s.color.b,
        halo: s.glow.halo, cone: s.glow.cone, coneRadius: s.glow.coneRadius,
      });
    }
    return out;
  }

  /** Cria as luzes depois que todos os módulos registraram seus pontos. */
  build(): boolean {
    const n = this.specs.length;
    this.xs = new Float32Array(this.specs.map((s) => s.position.x));
    this.zs = new Float32Array(this.specs.map((s) => s.position.z));
    this.target = new Float32Array(n);
    this.current = new Float32Array(n);
    if (!this.budget || n === 0) return false;
    const container = new ClusteredLightContainer("luzes-cidade", [], this.scene);
    if (!container.isSupported) {
      container.dispose();
      return false;
    }
    // nenhuma luz da cidade alcança mais que isso (limite de segurança da seleção por blocos)
    container.maxRange = 40;
    this.lights = this.specs.map((s, i) => {
      const l = new SpotLight(`luz-${i}`, s.position.clone(), s.direction.normalizeToNew(), s.angle, 2, this.scene, true);
      l.innerAngle = s.inner;
      l.range = s.range;
      l.diffuse = s.color.clone();
      l.specular = s.color.clone();
      l.intensity = 0;
      l.shadowEnabled = false;
      l.setEnabled(false);
      container.addLight(l);
      return l;
    });
    this.container = container;
    return true;
  }

  /**
   * Luz que anda (o holofote do helicóptero da polícia, v0.26.0), no mesmo
   * agrupamento das luzes da cidade: não muda a conta de luzes dos materiais
   * (nada recompila). Quem pediu liga, apaga e move. Null sem a iluminação
   * agrupada (perfil Baixo ou aparelho sem suporte).
   */
  addMoving(name: string, angle: number, range: number, color: Color3): SpotLight | null {
    if (!this.container) return null;
    const l = new SpotLight(name, Vector3.Zero(), new Vector3(0, -1, 0), angle, 2, this.scene, true);
    l.innerAngle = angle * 0.6;
    l.range = Math.min(range, this.container.maxRange);
    l.diffuse = color.clone();
    l.specular = color.clone();
    l.intensity = 0;
    l.shadowEnabled = false;
    l.setEnabled(false);
    this.container.addLight(l);
    return l;
  }

  /** Quanto é noite agora (0 = dia, 1 = noite). */
  get nightLevel(): number {
    return this.night;
  }

  /** 0 = dia, 1 = noite. */
  setNight(night: number): void {
    this.night = night;
  }

  update(dt: number): void {
    if (!this.container || !this.budget) return;
    const cam = this.scene.activeCamera;
    if (!cam) return;
    const p = cam.globalPosition;
    this.timer -= dt;
    // escolhe as luzes de novo a cada 0,15 s, ou logo se a câmera saltou
    if (this.timer <= 0 || Math.abs(p.x - this.lastCam.x) + Math.abs(p.z - this.lastCam.z) > 25) {
      this.timer = 0.15;
      this.lastCam.copyFrom(p);
      cullLights(this.xs, this.zs, p.x, p.z, this.budget, this.target);
    }
    const on = this.night > 0.005;
    // a câmera pode ter saltado (teleporte, foto): sem suavizar nesse caso
    const step = dt > 0.5 ? 1 : dt * 3;
    let lit = 0;
    let litAlways = 0;
    for (let i = 0; i < this.lights.length; i++) {
      const always = this.specs[i]!.always === true;
      const t = on || always ? this.target[i]! : 0;
      let c = this.current[i]!;
      if (c !== t) {
        c = t > c ? Math.min(t, c + step) : Math.max(t, c - step);
        this.current[i] = c;
      }
      const l = this.lights[i]!;
      const enabled = c > 0.002;
      if (l.isEnabled(false) !== enabled) l.setEnabled(enabled);
      if (enabled) {
        l.intensity = this.specs[i]!.intensity * (always ? 1 : this.night) * c;
        lit++;
        if (always) litAlways++;
      }
    }
    this.lit = lit;
    this.litAlways = litAlways;
  }
}

/** Cores de luz usadas na cidade. */
export const LIGHT_COLORS = {
  /** postes: branco quente (LED de rua morno) */
  street: new Color3(1, 0.8, 0.56),
  /** vitrines: branco morno e branco frio */
  shopWarm: new Color3(1, 0.84, 0.64),
  shopCool: new Color3(0.86, 0.92, 1),
};
