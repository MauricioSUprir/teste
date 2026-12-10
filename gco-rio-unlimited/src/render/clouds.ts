import { ShaderMaterial } from "@babylonjs/core/Materials/shaderMaterial";
import { Effect } from "@babylonjs/core/Materials/effect";
import { RawTexture } from "@babylonjs/core/Materials/Textures/rawTexture";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import { Constants } from "@babylonjs/core/Engines/constants";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Vector2, Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Scene } from "@babylonjs/core/scene";
import { valueNoise } from "../world/orla/textures";

/** Altura da camada de nuvens acima da câmera (m). */
export const CLOUD_HEIGHT = 330;
/** Lado do ladrilho de ruído no mundo (m): nuvens de 150 a 400 m, várias no céu ao mesmo tempo. */
export const CLOUD_TILE = 1300;

/**
 * Distribuição da forma das nuvens (`cloudNoiseData` com a semente 51):
 * valor abaixo do qual fica cada fração do céu (0, 2%, 10%, 20%... 98%, 100%).
 */
const SHAPE_QUANTILES: ReadonlyArray<readonly [number, number]> = [
  [0, 0.08],
  [0.02, 0.175],
  [0.1, 0.243],
  [0.2, 0.287],
  [0.3, 0.327],
  [0.4, 0.372],
  [0.5, 0.412],
  [0.6, 0.453],
  [0.7, 0.49],
  [0.8, 0.55],
  [0.9, 0.662],
  [0.98, 0.778],
  [1, 0.85],
];

/**
 * Limiar de densidade para a cobertura (0 céu limpo a 1 fechado): escolhido
 * para que a fração do céu com nuvem seja a própria cobertura (nublado 0,62
 * cobre uns 60% do céu; chuva, 85%). Função pura.
 */
export function cloudThreshold(cover: number): number {
  const q = 1 - Math.min(1, Math.max(0, cover));
  let v = SHAPE_QUANTILES[SHAPE_QUANTILES.length - 1]![1];
  for (let i = 1; i < SHAPE_QUANTILES.length; i++) {
    const [q1, v1] = SHAPE_QUANTILES[i]!;
    if (q <= q1) {
      const [q0, v0] = SHAPE_QUANTILES[i - 1]!;
      v = v0 + ((v1 - v0) * (q - q0)) / Math.max(1e-6, q1 - q0);
      break;
    }
  }
  // a nuvem só aparece de fato um pouco acima do limiar (borda macia)
  return v - 0.05;
}

/**
 * Ruído repetível em 4 canais, um por oitava (4, 8, 16 e 32 células por
 * ladrilho): uma leitura de textura já dá quatro oitavas de fBm.
 */
export function cloudNoiseData(size: number, seed = 51): Uint8Array {
  const oct = [valueNoise(seed, 4), valueNoise(seed + 1, 8), valueNoise(seed + 2, 16), valueNoise(seed + 3, 32)];
  const out = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      const i = (y * size + x) * 4;
      for (let k = 0; k < 4; k++) out[i + k] = Math.round(oct[k]!(u, v) * 255);
    }
  }
  return out;
}

const VERTEX = /* glsl */ `
precision highp float;
attribute vec3 position;
attribute vec4 color;
uniform mat4 world;
uniform mat4 viewProjection;
varying vec3 vWorld;
varying vec3 vDir;
varying float vFade;
void main() {
  vec4 w = world * vec4(position, 1.0);
  vWorld = w.xyz;
  // a camada acompanha a câmera: a posição local já é a direção de quem olha
  vDir = vec3(position.x, ${CLOUD_HEIGHT.toFixed(1)}, position.z);
  vFade = color.a;
  gl_Position = viewProjection * w;
}`;

const FRAGMENT = /* glsl */ `
precision highp float;
varying vec3 vWorld;
varying vec3 vDir;
varying float vFade;
uniform sampler2D noiseTex;
uniform vec2 uDrift;
uniform float uThreshold;
uniform float uSoft;
uniform vec3 uSunDir;
uniform vec3 uSunCol;
uniform vec3 uAmbTop;
uniform vec3 uAmbBottom;
uniform vec3 uHaze;
uniform float uFlash;
uniform float uOpacity;

// densidade completa: forma (4 oitavas, com redemoinho) + detalhe que rói as bordas
float density(vec2 p) {
  vec2 w = (texture2D(noiseTex, p * 0.5 + vec2(0.13, 0.57)).rg - 0.5) * 0.07;
  vec4 n = texture2D(noiseTex, p + w);
  vec4 m = texture2D(noiseTex, p * 2.71 + w * 1.7 + vec2(0.31, 0.77));
  float base = dot(n, vec4(0.52, 0.27, 0.14, 0.07));
  float detail = dot(m, vec4(0.0, 0.45, 0.35, 0.2));
  return smoothstep(uThreshold, uThreshold + uSoft, base + (detail - 0.5) * 0.22);
}
// só a forma (para a sombra da própria nuvem, mais barata)
float shape(vec2 p) {
  float base = dot(texture2D(noiseTex, p), vec4(0.52, 0.27, 0.14, 0.07));
  return smoothstep(uThreshold, uThreshold + uSoft, base);
}

void main() {
  vec2 p = (vWorld.xz - uDrift) / ${CLOUD_TILE.toFixed(1)};
  float d = density(p);
  if (d < 0.004) discard;
  vec3 view = normalize(vDir);

  // luz do sol atravessando a nuvem: a espessura da própria nuvem e a das
  // vizinhas na direção do sol (de dia o miolo grosso fica cinza, as bordas brilham)
  float flat_ = length(uSunDir.xz);
  vec2 sd = flat_ > 0.001 ? uSunDir.xz / flat_ : vec2(0.0);
  float stepLen = 0.006 + 0.012 * flat_;
  float tau = d * (0.9 + 1.4 * (1.0 - max(uSunDir.y, 0.0)));
  tau += shape(p + sd * stepLen) * 0.6;
  tau += shape(p + sd * stepLen * 2.0) * 0.45;
  tau += shape(p + sd * stepLen * 3.2) * 0.3;
  float T = exp(-tau * 1.2);
  float powder = 1.0 - exp(-d * 3.0);

  // brilho de prata: olhando para o lado do sol, as bordas finas acendem
  float mu = dot(view, uSunDir);
  float g = 0.6;
  float hg = (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * mu, 1.5) * 0.08;

  vec3 col = mix(uAmbTop, uAmbBottom, smoothstep(0.1, 0.9, d));
  col += uSunCol * (T * mix(0.55, 1.0, powder) + hg * T * (1.0 - d));
  // longe, no horizonte, a nuvem se mistura com a névoa do céu
  col = mix(col, uHaze, smoothstep(0.45, 0.98, 1.0 - view.y) * 0.45);
  col += vec3(0.8, 0.85, 1.0) * uFlash * (0.4 + d);

  float a = smoothstep(0.0, 0.4, d) * uOpacity * vFade;
  gl_FragColor = vec4(col, a);
}`;

/**
 * Nuvens com volume (v0.15.0): a mesma camada alta que acompanha a câmera, mas
 * desenhada por um sombreador próprio. A densidade vem de ruído em
 * coordenadas do mundo (as nuvens ficam paradas no céu e passam com o vento,
 * não andam junto com quem voa), e a luz do sol é calculada através da
 * espessura: topo e bordas claros, base cinza-azulada, brilho de prata
 * contra o sol. Substitui o recorte plano com cor única, que de longe parecia
 * papelão e, com a atmosfera física, saía quase preto.
 */
export class CloudShader {
  readonly material: ShaderMaterial;
  private readonly noise: RawTexture;
  readonly drift = new Vector2(0, 0);
  readonly sunDir = new Vector3(0, 1, 0);
  readonly sunCol = new Color3(1, 1, 1);
  readonly ambTop = new Color3(0.7, 0.75, 0.85);
  readonly ambBottom = new Color3(0.5, 0.53, 0.6);
  readonly haze = new Color3(0.7, 0.78, 0.9);
  threshold = cloudThreshold(0.1);
  flash = 0;
  opacity = 0.97;

  constructor(scene: Scene, size = 256) {
    Effect.ShadersStore["gcoNuvensVertexShader"] = VERTEX;
    Effect.ShadersStore["gcoNuvensFragmentShader"] = FRAGMENT;
    this.noise = RawTexture.CreateRGBATexture(cloudNoiseData(size), size, size, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE);
    this.noise.wrapU = Texture.WRAP_ADDRESSMODE;
    this.noise.wrapV = Texture.WRAP_ADDRESSMODE;
    this.noise.name = "nuvens-ruido";
    const m = new ShaderMaterial(
      "nuvens-volume",
      scene,
      { vertex: "gcoNuvens", fragment: "gcoNuvens" },
      {
        attributes: ["position", "color"],
        uniforms: ["world", "viewProjection", "uDrift", "uThreshold", "uSoft", "uSunDir", "uSunCol", "uAmbTop", "uAmbBottom", "uHaze", "uFlash", "uOpacity"],
        samplers: ["noiseTex"],
        needAlphaBlending: true,
      },
    );
    m.setTexture("noiseTex", this.noise);
    m.backFaceCulling = false;
    m.disableDepthWrite = true;
    m.alphaMode = Constants.ALPHA_COMBINE;
    m.onBindObservable.add(() => this.bind());
    this.material = m;
  }

  private bind(): void {
    const e = this.material.getEffect();
    if (!e) return;
    e.setFloat2("uDrift", this.drift.x, this.drift.y);
    e.setFloat("uThreshold", this.threshold);
    e.setFloat("uSoft", 0.16);
    e.setVector3("uSunDir", this.sunDir);
    e.setColor3("uSunCol", this.sunCol);
    e.setColor3("uAmbTop", this.ambTop);
    e.setColor3("uAmbBottom", this.ambBottom);
    e.setColor3("uHaze", this.haze);
    e.setFloat("uFlash", this.flash);
    e.setFloat("uOpacity", this.opacity);
  }

  dispose(): void {
    this.material.dispose();
    this.noise.dispose();
  }
}
