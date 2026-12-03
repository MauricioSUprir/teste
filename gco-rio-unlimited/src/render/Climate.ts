import type { Camera } from "@babylonjs/core/Cameras/camera";
import type { Scene } from "@babylonjs/core/scene";
import { smoothstep } from "../core/math";
import { Weather, type WeatherKind, type WeatherParams } from "../world/sky-time";
import { Vehicle } from "../vehicles/Vehicle";
import type { Environment } from "./Environment";
import type { QualityProfile } from "./quality";
import { RainFx } from "./RainFx";
import { WEATHER_UNIFORMS, applyWetness, setWaveCamera } from "./weatherMaterials";

export interface Strike {
  /** Distância do raio em metros (o trovão chega depois). */
  distance: number;
}

/**
 * Clima no jogo: estado (céu limpo, nublado, chuva, tempestade), chuva,
 * chão molhado, vento, relâmpagos e aderência dos pneus. O Environment cuida
 * da luz; este módulo decide o que está acontecendo.
 */
export class Climate {
  readonly weather: Weather;
  private readonly rain: RainFx | null;
  private nextStrike = 10;
  private wetApplied = -1;
  private applyAt = 0;
  private readonly rnd: () => number;
  /** Avisado quando o chão molha ou seca (liga os reflexos em tela). */
  onWet: ((wet: number) => void) | null = null;

  constructor(scene: Scene, private readonly env: Environment, profile: QualityProfile, opts: { auto: boolean; start: WeatherKind; seed: number }) {
    let s = opts.seed >>> 0;
    this.rnd = () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
    this.weather = new Weather(this.rnd, opts.auto, opts.start);
    if (opts.start !== "limpo") this.weather.set(opts.start, true);
    const drops = { low: 1800, medium: 3500, high: 6000, ultra: 8000, cinematic: 9000 }[profile.level];
    // a chuva usa um shader GLSL próprio: no WebGPU (experimental) fica desligada
    this.rain = scene.getEngine().isWebGPU ? null : new RainFx(scene, drops);
    this.apply(this.weather.params);
  }

  get params(): WeatherParams {
    return this.weather.params;
  }

  /** Troca o clima (pelas configurações ou pelos testes). */
  set(kind: WeatherKind | "auto", instant = false): void {
    this.weather.auto = kind === "auto";
    if (kind !== "auto") this.weather.set(kind, instant);
    if (instant) {
      this.apply(this.weather.params);
      this.env.refreshProbe();
    }
  }

  /**
   * `advance` = o clima evolui (falso na pausa). Devolve um raio quando cai um
   * (o jogo toca o trovão).
   */
  update(dt: number, camera: Camera, advance: boolean): Strike | null {
    const u = WEATHER_UNIFORMS;
    u.time += dt;
    const p = advance ? this.weather.update(dt) : this.weather.params;
    u.rain = p.rain;
    u.wind = p.wind;
    u.wet = p.wet;
    const cam = camera.globalPosition;
    setWaveCamera(cam.x, cam.z);
    this.env.sky.windSpeed = p.wind;
    this.rain?.update(dt, camera, p.rain, p.wind, this.env.ambientLevel);
    this.applyAt -= dt;
    if (this.applyAt <= 0) {
      this.applyAt = 0.2;
      this.apply(p);
    }
    if (!advance || p.storm < 0.35) return null;
    this.nextStrike -= dt;
    if (this.nextStrike > 0) return null;
    this.nextStrike = (4 + this.rnd() * 14) / p.storm;
    const distance = 250 + this.rnd() * 2300;
    this.env.lightning(Math.min(1, 1.25 - distance / 2600));
    // às vezes o raio aparece no céu, mais ou menos na direção em que se olha
    if (distance < 1600 && this.rnd() < 0.75) {
      const fwd = camera.getForwardRay().direction;
      const yaw = Math.atan2(fwd.x, fwd.z) + (this.rnd() - 0.5) * 1.8;
      this.env.sky.strike(camera, yaw, this.rnd);
    }
    return { distance };
  }

  private apply(p: WeatherParams): void {
    this.env.setWeather(p.cloud, p.rain);
    if (Math.abs(p.wet - this.wetApplied) > 0.01) {
      this.wetApplied = p.wet;
      applyWetness(p.wet);
      this.onWet?.(p.wet);
      // asfalto molhado: ~25% menos aderência; com poça, mais ainda
      Vehicle.roadGrip = 1 - 0.27 * smoothstep(0, 1, p.wet);
    }
  }

  /** Força um raio agora (testes e capturas). */
  forceStrike(camera: Camera): Strike {
    this.env.lightning(1);
    const fwd = camera.getForwardRay().direction;
    this.env.sky.strike(camera, Math.atan2(fwd.x, fwd.z), this.rnd);
    return { distance: 600 };
  }

  dispose(): void {
    this.rain?.dispose();
  }
}
