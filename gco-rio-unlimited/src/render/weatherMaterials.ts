import { MaterialPluginBase } from "@babylonjs/core/Materials/materialPluginBase";
import { ShaderLanguage } from "@babylonjs/core/Materials/shaderLanguage";
import type { Material } from "@babylonjs/core/Materials/material";
import type { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import type { UniformBuffer } from "@babylonjs/core/Materials/uniformBuffer";
import { PRAIA, SHORE_SHIFT } from "../world/orla/praia";

/**
 * Efeitos do clima nos materiais, feitos no próprio shader (custo quase zero
 * na CPU): chão molhado com poças e respingos de chuva, árvores balançando no
 * vento e ondas no mar. Todos leem os mesmos valores globais, atualizados
 * pelo jogo a cada quadro.
 *
 * Só no WebGL2 (o padrão do jogo): no WebGPU, que ainda é experimental aqui,
 * os materiais ficam sem esses efeitos.
 */
export const WEATHER_UNIFORMS = {
  /** Segundos desde o início (anima vento, ondas e respingos). */
  time: 0,
  /** Chão molhado, 0 a 1. */
  wet: 0,
  /** Intensidade da chuva, 0 a 1 (respingos nas poças). */
  rain: 0,
  /** Vento, 0 a 1. */
  wind: 0.25,
  /** Só para depuração: pinta a máscara de poças. */
  debug: 0,
  /** Nadador (x, z, força 0 a 1): espuma em volta de quem nada. */
  swimmer: [0, 0, 0] as [number, number, number],
};

function glslOnly(m: Material): boolean {
  return m.shaderLanguage === ShaderLanguage.GLSL;
}

// ---------------------------------------------------------------------------
// chão molhado

export interface WetOptions {
  /** Poças nas superfícies planas: 0 nenhuma, 1 muitas (asfalto). */
  puddles?: number;
  /** Quanto a cor escurece molhada (1 = nada; 0,55 = asfalto). */
  darken?: number;
  /** Fração do efeito nas superfícies verticais (paredes). */
  vertical?: number;
  /**
   * Faixa sempre molhada pelo mar (areia da beira), em z do mundo: começa em
   * `shore[0]` e fica toda molhada (escura e brilhante) a partir de `shore[1]`.
   */
  shore?: readonly [number, number];
}

const WET_DEFS = /* glsl */ `
float gcoWetMask=0.0;
float gcoPuddle=0.0;
float gcoShoreWet=0.0;
float gcoHash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float gcoNoise(vec2 p){vec2 i=floor(p);vec2 f=fract(p);f=f*f*(3.0-2.0*f);
float a=gcoHash(i);float b=gcoHash(i+vec2(1.0,0.0));float c=gcoHash(i+vec2(0.0,1.0));float d=gcoHash(i+vec2(1.0,1.0));
return mix(mix(a,b,f.x),mix(c,d,f.x),f.y);}
vec2 gcoRipple(vec2 p,float t,float density){
vec2 cell=floor(p);vec2 f=fract(p)-0.5;float h=gcoHash(cell);
if(gcoHash(cell+11.7)>density)return vec2(0.0);
vec2 c=(vec2(gcoHash(cell+3.1),gcoHash(cell+7.7))-0.5)*0.35;
float age=fract(t*0.9+h);vec2 d=f-c;float r=length(d)+1e-4;
float x=(r-age*0.42)*34.0;
float ring=(x>-3.1416&&x<3.1416)?sin(x):0.0;
float fade=(1.0-age)*(1.0-age);
return d/r*ring*fade;}
`;

const WET_MAIN = /* glsl */ `
{
float gcoUp=smoothstep(0.75,0.97,normalW.y);
float gcoW=gcoWetParams.x;
vec2 gcoP=vPositionW.xz;
float gcoN=gcoNoise(gcoP*0.21)*0.62+gcoNoise(gcoP*0.63+17.0)*0.38;
float gcoT0=0.7-0.08*gcoWetOpts.x*gcoW;
gcoPuddle=step(0.01,gcoWetOpts.x)*gcoUp*smoothstep(gcoT0,gcoT0+0.035,gcoN)*smoothstep(0.3,0.85,gcoW);
if(gcoWetShore.x>0.5){gcoShoreWet=gcoUp*(1.0-smoothstep(gcoWetShore.z,gcoWetShore.y,vPositionW.z));}
gcoWetMask=max(gcoW*mix(gcoWetOpts.z,1.0,gcoUp),gcoShoreWet);
surfaceAlbedo*=mix(1.0,0.82,gcoShoreWet);
surfaceAlbedo*=mix(1.0,gcoWetOpts.y,gcoWetMask);
surfaceAlbedo*=mix(1.0,0.35,gcoPuddle);
normalW=normalize(mix(normalW,vec3(0.0,1.0,0.0),gcoPuddle*0.9));
if(gcoWetParams.w>0.5){surfaceAlbedo=vec3(gcoPuddle,gcoWetMask,gcoUp);}
if(gcoWetParams.y>0.02&&gcoPuddle>0.05){
vec2 gcoR=gcoRipple(gcoP*2.4,gcoWetParams.z,gcoWetParams.y)+gcoRipple(gcoP*3.7+0.37,gcoWetParams.z*1.13+0.5,gcoWetParams.y);
normalW=normalize(normalW+vec3(gcoR.x,0.0,gcoR.y)*0.3*gcoPuddle);
}
}
`;

// o molhado geral baixa a rugosidade pela CPU (vale também para os reflexos
// em tela); aqui só as poças viram espelho
const WET_ROUGH = /* glsl */ `
metallicRoughness.g=mix(metallicRoughness.g,0.03,gcoPuddle);
metallicRoughness.g=mix(metallicRoughness.g,0.2,gcoShoreWet*0.85);
`;

class WetPlugin extends MaterialPluginBase {
  static readonly all: WetPlugin[] = [];
  private readonly baseEnv: number;
  private readonly baseRough: number;

  constructor(
    private readonly mat: PBRMaterial,
    private readonly opts: Required<Omit<WetOptions, "shore">> & Pick<WetOptions, "shore">,
  ) {
    super(mat, "GcoMolhado", 210, undefined, true, true);
    this.baseEnv = mat.environmentIntensity;
    this.baseRough = mat.roughness ?? 1;
    WetPlugin.all.push(this);
  }

  override getClassName(): string {
    return "GcoWetPlugin";
  }

  override isCompatible(lang: ShaderLanguage): boolean {
    return lang === ShaderLanguage.GLSL;
  }

  override getUniforms() {
    return {
      ubo: [
        { name: "gcoWetParams", size: 4, type: "vec4" },
        { name: "gcoWetOpts", size: 4, type: "vec4" },
        { name: "gcoWetShore", size: 4, type: "vec4" },
      ],
      fragment: "uniform vec4 gcoWetParams;\nuniform vec4 gcoWetOpts;\nuniform vec4 gcoWetShore;",
    };
  }

  override bindForSubMesh(ubo: UniformBuffer): void {
    const u = WEATHER_UNIFORMS;
    ubo.updateFloat4("gcoWetParams", u.wet, u.rain, u.time, u.debug);
    ubo.updateFloat4("gcoWetOpts", this.opts.puddles, this.opts.darken, this.opts.vertical, 0);
    const sh = this.opts.shore;
    ubo.updateFloat4("gcoWetShore", sh ? 1 : 0, sh?.[0] ?? 0, sh?.[1] ?? 0, 0);
  }

  override getCustomCode(shaderType: string): Record<string, string> | null {
    if (shaderType !== "fragment") return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: WET_DEFS,
      CUSTOM_FRAGMENT_BEFORE_LIGHTS: WET_MAIN,
      CUSTOM_FRAGMENT_UPDATE_METALLICROUGHNESS: WET_ROUGH,
    };
  }

  /** Molhado: superfície mais lisa e reflexo do céu mais forte. */
  applyWet(wet: number): void {
    const k = wet * Math.max(this.opts.vertical, this.opts.puddles > 0 ? 1 : 0.8);
    this.mat.environmentIntensity = this.baseEnv + (Math.max(this.baseEnv, 1.25) - this.baseEnv) * k;
    this.mat.roughness = this.baseRough * (1 - 0.62 * k);
  }
}

/** Material PBR (fluxo metálico) que escurece e brilha com chuva. */
export function addWet(mat: PBRMaterial, opts: WetOptions = {}): void {
  if (!glslOnly(mat) || mat.pluginManager?.getPlugin("GcoMolhado")) return;
  new WetPlugin(mat, { puddles: opts.puddles ?? 0, darken: opts.darken ?? 0.6, vertical: opts.vertical ?? 0.35, shore: opts.shore });
}

/** Atualiza o brilho dos materiais molhados (chamar quando `wet` mudar). */
export function applyWetness(wet: number): void {
  for (const p of WetPlugin.all) p.applyWet(wet);
}

// ---------------------------------------------------------------------------
// vento

export interface WindOptions {
  /** Altura (no modelo) em que o deslocamento atinge `amplitude`. */
  height: number;
  /** Deslocamento em metros no topo com vento máximo. */
  amplitude: number;
  /** Tremor das folhas (0 = nenhum). */
  flutter?: number;
}

const WIND_MAIN = /* glsl */ `
{
vec3 gcoO=finalWorld[3].xyz;
float gcoS=length(finalWorld[1].xyz);
float gcoH=clamp(positionUpdated.y/gcoWindOpts.x,0.0,1.6);
float gcoPh=dot(gcoO.xz,vec2(0.13,0.071));
float gcoT=gcoWindParams.y;
float gcoWd=gcoWindParams.x;
vec2 gcoDir=normalize(vec2(0.35,1.0));
float gcoGust=0.55+0.45*sin(gcoT*0.31+gcoPh*0.4);
float gcoSway=sin(gcoT*1.25+gcoPh)*0.55+sin(gcoT*2.1+gcoPh*1.7)*0.2+0.6*gcoGust;
float gcoA=gcoWindOpts.y*gcoS*gcoWd*gcoH*gcoH;
vec3 gcoOff=vec3(gcoDir.x,0.0,gcoDir.y)*gcoSway*gcoA;
float gcoR=length(positionUpdated.xz);
gcoOff.y+=sin(gcoT*6.5+gcoPh*3.0+gcoR*2.3+positionUpdated.x*1.7)*gcoWindOpts.z*gcoWd*gcoR*gcoS*0.1;
worldPos.xyz+=gcoOff;
vPositionW=worldPos.xyz;
}
`;

class WindPlugin extends MaterialPluginBase {
  constructor(
    mat: Material,
    private readonly opts: Required<WindOptions>,
  ) {
    super(mat, "GcoVento", 200, undefined, true, true);
  }

  override getClassName(): string {
    return "GcoWindPlugin";
  }

  override isCompatible(lang: ShaderLanguage): boolean {
    return lang === ShaderLanguage.GLSL;
  }

  override getUniforms() {
    return {
      ubo: [
        { name: "gcoWindParams", size: 4, type: "vec4" },
        { name: "gcoWindOpts", size: 4, type: "vec4" },
      ],
      vertex: "uniform vec4 gcoWindParams;\nuniform vec4 gcoWindOpts;",
    };
  }

  override bindForSubMesh(ubo: UniformBuffer): void {
    const u = WEATHER_UNIFORMS;
    ubo.updateFloat4("gcoWindParams", u.wind, u.time, 0, 0);
    ubo.updateFloat4("gcoWindOpts", this.opts.height, this.opts.amplitude, this.opts.flutter, 0);
  }

  override getCustomCode(shaderType: string): Record<string, string> | null {
    if (shaderType !== "vertex") return null;
    return { CUSTOM_VERTEX_UPDATE_WORLDPOS: WIND_MAIN };
  }
}

/** Balanço no vento (malhas com instâncias finas ou comuns). */
export function addWind(mat: Material, opts: WindOptions): void {
  if (!glslOnly(mat) || mat.pluginManager?.getPlugin("GcoVento")) return;
  new WindPlugin(mat, { height: opts.height, amplitude: opts.amplitude, flutter: opts.flutter ?? 0 });
}

// ---------------------------------------------------------------------------
// ondas do mar (ondas de Gerstner: a crista fica mais estreita que o vale)

/** [direção x, direção z, comprimento (m), amplitude (m), inclinação] */
export const SEA_WAVES: ReadonlyArray<readonly [number, number, number, number, number]> = [
  [0.18, 1, 64, 0.34, 0.55],
  [-0.4, 1, 33, 0.17, 0.6],
  [0.62, 1, 18, 0.08, 0.6],
  [-0.75, 1, 9.5, 0.035, 0.5],
];

function waveGlsl(): string {
  let code = "";
  for (const [dx, dz, len, amp, q] of SEA_WAVES) {
    const l = Math.hypot(dx, dz);
    const k = (2 * Math.PI) / len;
    const c = Math.sqrt(9.8 / k);
    // ondas curtas somem com a distância da câmera (evita cintilação)
    code += `{vec2 D=vec2(${(dx / l).toFixed(4)},${(dz / l).toFixed(4)});float k=${k.toFixed(5)};
float A=${amp.toFixed(4)}*gcoAmp*(1.0-smoothstep(${(len * 7).toFixed(1)},${(len * 14).toFixed(1)},gcoCam));
float f=k*(dot(D,gcoP-vec2(0.0,${SHORE_SHIFT.toFixed(1)}))-${c.toFixed(4)}*gcoT);float cf=cos(f);float sf=sin(f);
gcoD+=vec3(${q.toFixed(2)}*A*D.x*cf,A*sf,${q.toFixed(2)}*A*D.y*cf);
gcoN+=vec3(-D.x*k*A*cf,-${q.toFixed(2)}*k*A*sf,-D.y*k*A*cf);}
`;
  }
  return code;
}

/**
 * Vai e vem na areia: perto da praia o nível do mar sobe e desce alguns
 * centímetros (a areia tem 2% de inclinação: a linha d'água anda ~3 m), com
 * fase diferente ao longo da praia. Mesma conta no shader e na CPU.
 */
/** Onde as ondas vão amansando até a beira (z, mesma conta no shader e na CPU). */
export const WAVE_CALM = { from: -130 + SHORE_SHIFT, to: -56 + SHORE_SHIFT } as const;

export const SWASH = { amp: 0.07, from: -95 + SHORE_SHIFT, to: -60 + SHORE_SHIFT, w1: 0.55, k1: 0.021, w2: 0.23, k2: -0.013, ph2: 1.3 } as const;

export function swashAmplitude(wind: number): number {
  return SWASH.amp * (0.75 + wind * 0.9);
}

export const WAVE_MAIN = /* glsl */ `
{
vec2 gcoP=worldPos.xz;
float gcoT=gcoWaveParams.y;
float gcoCam=distance(gcoP,gcoWaveCam.xz);
float gcoAmp=gcoWaveParams.x*(0.05+0.95*(1.0-smoothstep(${WAVE_CALM.from.toFixed(1)},${WAVE_CALM.to.toFixed(1)},gcoP.y)));
vec3 gcoD=vec3(0.0);vec3 gcoN=vec3(0.0,1.0,0.0);
${waveGlsl()}
gcoD.y+=gcoWaveParams.z*smoothstep(${SWASH.from.toFixed(1)},${SWASH.to.toFixed(1)},gcoP.y)*(0.6*sin(${SWASH.w1}*gcoT+gcoP.x*${SWASH.k1})+0.4*sin(${SWASH.w2}*gcoT+${SWASH.ph2}+gcoP.x*${SWASH.k2}));
worldPos.xyz+=gcoD;
vPositionW=worldPos.xyz;
vNormalW=normalize(gcoN);
}
`;

/**
 * Espuma na beira e em volta do nadador, no próprio shader da água. A altura
 * da areia vem de quem cria a água (`sandGlsl`: função GLSL `gcoSandH(z)`):
 * onde a água fica rasa (< 7 cm) vira espuma rendada, e a borda some aos
 * poucos (sem linha dura entre mar e areia).
 */
function shoreFragment(sandGlsl: string): Record<string, string> {
  return {
    CUSTOM_FRAGMENT_DEFINITIONS: `${sandGlsl}\nfloat gcoFoam=0.0;`,
    CUSTOM_FRAGMENT_UPDATE_ALPHA: /* glsl */ `
{
float gcoTf=gcoWaveParams.y;
// a areia só existe na praia (|x| até ${PRAIA.half} m); fora dela (costões, cais) a água é funda
float gBeach=1.0-smoothstep(${(PRAIA.half - 15).toFixed(1)},${(PRAIA.half + 5).toFixed(1)},abs(vPositionW.x));
float gcoDep=mix(1.0,vPositionW.y-gcoSandH(vPositionW.z),gBeach);
vec2 gq=vPositionW.xz;
float gn=sin(gq.x*1.7+sin(gq.y*2.3+gcoTf*0.7)*1.3)*sin(gq.y*3.1-gcoTf*0.9+sin(gq.x*0.9)*1.7);
gn=gn*0.5+0.5;
float gEdge=1.0-smoothstep(0.0,0.07,gcoDep);
float gS=0.0;
if(gcoSwim.z>0.0){
  float d=distance(gq,gcoSwim.xy);
  // anel rendado em volta do corpo (o corpo cobre o meio)
  gS=gcoSwim.z*smoothstep(0.1,0.5,d)*(1.0-smoothstep(0.75,1.6,d));
}
gcoFoam=clamp(smoothstep(0.25,0.8,gn+gEdge*0.6)*gEdge+smoothstep(0.5,0.9,gn+gS*0.3)*gS,0.0,1.0);
surfaceAlbedo=mix(surfaceAlbedo,vec3(0.93,0.96,0.97),gcoFoam*0.85);
alpha=mix(alpha,1.0,gcoFoam*0.8)*smoothstep(0.0,0.018,gcoDep);
}
`,
    CUSTOM_FRAGMENT_UPDATE_METALLICROUGHNESS: "metallicRoughness.g=mix(metallicRoughness.g,0.7,gcoFoam);",
  };
}

class WavePlugin extends MaterialPluginBase {
  /** Posição da câmera (as ondas curtas somem de longe). */
  static camX = 0;
  static camZ = 0;
  /**
   * O Babylon lê os pontos de injeção do plugin já dentro do construtor da
   * base (antes de os campos desta classe existirem): o código da espuma
   * passa por aqui nesse instante.
   */
  private static pendingShore: Record<string, string> | null = null;
  private shore: Record<string, string> | null;

  constructor(mat: Material, sandGlsl?: string) {
    const shore = sandGlsl ? shoreFragment(sandGlsl) : null;
    WavePlugin.pendingShore = shore;
    super(mat, "GcoOndas", 200, undefined, true, true);
    WavePlugin.pendingShore = null;
    this.shore = shore;
  }

  override getClassName(): string {
    return "GcoWavePlugin";
  }

  override isCompatible(lang: ShaderLanguage): boolean {
    return lang === ShaderLanguage.GLSL;
  }

  override getUniforms() {
    return {
      ubo: [
        { name: "gcoWaveParams", size: 4, type: "vec4" },
        { name: "gcoWaveCam", size: 4, type: "vec4" },
        { name: "gcoSwim", size: 4, type: "vec4" },
      ],
      vertex: "uniform vec4 gcoWaveParams;\nuniform vec4 gcoWaveCam;\nuniform vec4 gcoSwim;",
      fragment: "uniform vec4 gcoWaveParams;\nuniform vec4 gcoWaveCam;\nuniform vec4 gcoSwim;",
    };
  }

  override bindForSubMesh(ubo: UniformBuffer): void {
    const u = WEATHER_UNIFORMS;
    // vento fraco: mar calmo; tempestade: ondas quase 2× maiores
    ubo.updateFloat4("gcoWaveParams", 0.55 + u.wind * 1.25, u.time, swashAmplitude(u.wind), 0);
    ubo.updateFloat4("gcoWaveCam", WavePlugin.camX, 0, WavePlugin.camZ, 0);
    ubo.updateFloat4("gcoSwim", u.swimmer[0], u.swimmer[1], u.swimmer[2], 0);
  }

  override getCustomCode(shaderType: string): Record<string, string> | null {
    if (shaderType === "vertex") return { CUSTOM_VERTEX_UPDATE_WORLDPOS: WAVE_MAIN };
    return shaderType === "fragment" ? (this.shore ?? WavePlugin.pendingShore) : null;
  }
}

/**
 * Ondas de verdade (a malha precisa de vértices suficientes). Com `sandGlsl`
 * (função `float gcoSandH(float z)`), também espuma na beira e no nadador.
 */
export function addWaves(mat: Material, sandGlsl?: string): boolean {
  if (!glslOnly(mat)) return false;
  new WavePlugin(mat, sandGlsl);
  return true;
}

export function setWaveCamera(x: number, z: number): void {
  WavePlugin.camX = x;
  WavePlugin.camZ = z;
}

/** Altura da superfície do mar (mesma soma do shader; usada por testes e efeitos). */
export function seaOffsetAt(x: number, z: number, t: number, wind: number, camDist = 0): { dx: number; dy: number; dz: number } {
  const amp = (0.55 + wind * 1.25) * (0.05 + 0.95 * (1 - smooth(WAVE_CALM.from, WAVE_CALM.to, z)));
  let dx = 0;
  let dy = 0;
  let dz = 0;
  for (const [wx, wz, len, a0, q] of SEA_WAVES) {
    const l = Math.hypot(wx, wz);
    const Dx = wx / l;
    const Dz = wz / l;
    const k = (2 * Math.PI) / len;
    const c = Math.sqrt(9.8 / k);
    const A = a0 * amp * (1 - smooth(len * 7, len * 14, camDist));
    // fase contada da beira de antes: na praia maior a onda chega igual, 30 m mais longe
    const f = k * (Dx * x + Dz * (z - SHORE_SHIFT) - c * t);
    dx += q * A * Dx * Math.cos(f);
    dy += A * Math.sin(f);
    dz += q * A * Dz * Math.cos(f);
  }
  dy += swashAmplitude(wind) * smooth(SWASH.from, SWASH.to, z) * (0.6 * Math.sin(SWASH.w1 * t + x * SWASH.k1) + 0.4 * Math.sin(SWASH.w2 * t + SWASH.ph2 + x * SWASH.k2));
  return { dx, dy, dz };
}

function smooth(e0: number, e1: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}
