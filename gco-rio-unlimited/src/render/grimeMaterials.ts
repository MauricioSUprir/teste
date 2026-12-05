import { MaterialPluginBase } from "@babylonjs/core/Materials/materialPluginBase";
import { ShaderLanguage } from "@babylonjs/core/Materials/shaderLanguage";
import { RawTexture } from "@babylonjs/core/Materials/Textures/rawTexture";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import { Constants } from "@babylonjs/core/Engines/constants";
import { ToHalfFloat } from "@babylonjs/core/Misc/halfFloat";
import type { BaseTexture } from "@babylonjs/core/Materials/Textures/baseTexture";
import type { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import type { UniformBuffer } from "@babylonjs/core/Materials/uniformBuffer";
import type { Scene } from "@babylonjs/core/scene";

/**
 * Sujeira de cidade nos materiais (passe visual da v0.29.0), feita no próprio
 * shader a partir da posição no mundo: cada parede, rua e telhado fica
 * diferente sem baixar nenhuma imagem nova.
 *
 * - `parede`: manchas grandes, escorrido embaixo das linhas dos andares,
 *   umidade subindo no rodapé (a altura do chão vem de um mapa de alturas
 *   pequeno, feito no carregamento) e rachaduras finas de perto.
 * - `asfalto`: tom que varia, remendos retangulares, manchas de óleo e
 *   rachaduras.
 * - `piso`: calçada, concreto e pátios: encardido, manchas pequenas
 *   (chiclete, pingos) e rachaduras.
 * - `telhado`: limo e mancha escura; `ferrugem` (0 a 1) para telha de metal.
 *
 * Roda antes do molhado da chuva (que escurece por cima). Só no WebGL2, como
 * os outros efeitos de material.
 */
export type GrimeKind = "parede" | "asfalto" | "piso" | "telhado";

export interface GrimeOptions {
  /** Força geral, 0 a 1 (as casas da favela já vêm sujas na textura: menos). */
  amount?: number;
  /** Ferrugem nos telhados de metal, 0 a 1. */
  rust?: number;
}

const KIND_ID: Record<GrimeKind, number> = { parede: 1, asfalto: 2, piso: 3, telhado: 4 };

/** Área coberta pelo mapa de alturas do chão (o mapa inteiro, com folga). */
export const GROUND_MAP_AREA = { x0: -3600, x1: 1400, z0: -320, z1: 1220, cell: 10 } as const;

export const GRIME_STATE = {
  /** Liga e desliga a sujeira toda (configuração e comparação de fotos). */
  on: 1,
};

const GRIME_DEFS = /* glsl */ `
float gcgRough=0.0;
float gcgHash(vec2 p){p=fract(p*vec2(233.34,851.73));p+=dot(p,p+23.45);return fract(p.x*p.y);}
float gcgNoise(vec2 p){vec2 i=floor(p);vec2 f=fract(p);f=f*f*(3.0-2.0*f);
float a=gcgHash(i);float b=gcgHash(i+vec2(1.0,0.0));float c=gcgHash(i+vec2(0.0,1.0));float d=gcgHash(i+vec2(1.0,1.0));
return mix(mix(a,b,f.x),mix(c,d,f.x),f.y);}
float gcgFbm(vec2 p){return gcgNoise(p)*0.55+gcgNoise(p*2.07+13.1)*0.3+gcgNoise(p*4.31+7.7)*0.15;}
float gcgCrack(vec2 p,float w){float n=(gcgNoise(p)+0.5*gcgNoise(p*2.13+5.3)+0.3*gcgNoise(p*5.7+1.9))/1.8;float r=abs(n-0.5);
float fw=fwidth(n)+1e-5;return (1.0-smoothstep(w,w+fw,r))*clamp(w*2.0/fw,0.0,1.0);}
`;

const GRIME_MAIN = /* glsl */ `
if(gcgOpts.w>0.5){
float gK=gcgOpts.x;float gA=gcgOpts.y;
vec3 gP=vPositionW;
float gNear=1.0-smoothstep(45.0,140.0,length(gP-vEyePosition.xyz));
float gUp=normalW.y;
vec3 gTint=vec3(1.0);
float gR=0.0;
if(gK<1.5){
float gVert=1.0-smoothstep(0.45,0.8,abs(gUp));
if(gVert>0.001){
vec2 gTan=normalize(vec2(-normalW.z,normalW.x)+vec2(1e-5));
float gu=dot(gP.xz,gTan);float gv=gP.y;
vec2 gG=texture2D(gcgGround,(gP.xz-gcgMap.xy)*gcgMap.zw).rg;
float gh=gv-gG.x;
float gFlat=1.0-smoothstep(0.22,0.6,gG.y);
float gS=gcgFbm(vec2(gu,gv)*vec2(0.11,0.16)+3.7);
float gStain=smoothstep(0.5,0.78,gS);
float gEdge=0.6+0.55*gcgNoise(vec2(gu*0.8,1.3))+0.3*gcgNoise(vec2(gu*3.1,7.0));
float gDamp=gFlat*(1.0-smoothstep(gEdge*0.45,gEdge,gh))*step(-0.4,gh);
float gFloor=floor(gh/3.0);
float gFl=fract(gh/3.0);
float gSt=gcgNoise(vec2(gu*1.7,gv*0.05+gcgHash(vec2(gFloor,3.0))*9.0));
float gStreak=smoothstep(0.6,0.9,gSt)*smoothstep(0.1,0.92,gFl)*step(1.2,gh);
// rachadura fina, rara e só de perto (de longe vira rabisco)
float gCr=gcgCrack(vec2(gu,gv)*1.3,0.007)*smoothstep(0.7,0.86,gcgNoise(vec2(gu,gv)*0.23+11.0))*(1.0-smoothstep(12.0,40.0,length(gP-vEyePosition.xyz)));
vec3 gW=vec3(1.0);
gW=mix(gW,vec3(0.8,0.78,0.72),gStain*0.8);
gW=mix(gW,vec3(0.7,0.69,0.64),gStreak*0.75);
gW=mix(gW,vec3(0.56,0.58,0.48),gDamp*0.85);
gW*=1.0-gCr*0.32;
gTint=mix(gTint,gW,gVert);
gR+=(gStain*0.05-gDamp*0.12)*gVert;
}
float gTop=smoothstep(0.6,0.9,gUp);
if(gTop>0.001){
float gM=smoothstep(0.48,0.8,gcgFbm(gP.xz*0.2+5.0));
gTint*=mix(vec3(1.0),vec3(0.72,0.73,0.66),gM*gTop);
}
}else if(gK<2.5){
vec2 q=gP.xz;
gTint*=0.88+0.24*gcgFbm(q*0.045);
vec2 gCell=floor(q/vec2(4.3,2.7));vec2 gF=fract(q/vec2(4.3,2.7));
float gPatch=step(0.9,gcgHash(gCell+0.37))*step(0.08,gF.x)*step(gF.x,0.92)*step(0.12,gF.y)*step(gF.y,0.88);
gTint*=mix(1.0,0.74+0.36*gcgHash(gCell+9.1),gPatch);
float gOil=smoothstep(0.6,0.82,gcgFbm(q*0.3+2.0))*0.32;
gTint*=1.0-gOil;
float gCr=max(gcgCrack(q*0.55,0.010),gcgCrack(q*1.7+4.0,0.012)*0.55)*smoothstep(0.45,0.72,gcgNoise(q*0.08+1.0))*gNear;
gTint*=1.0-gCr*0.48*(1.0-gPatch);
gR+=-gOil*0.4-gPatch*0.05;
}else if(gK<3.5){
vec2 q=gP.xz+gP.y*vec2(0.7,-0.4);
float gD=smoothstep(0.45,0.85,gcgFbm(q*0.14+8.0));
gTint*=mix(vec3(1.0),vec3(0.76,0.74,0.69),gD*0.8);
float gSp=smoothstep(0.86,0.95,gcgNoise(q*3.3))*gNear;
gTint*=1.0-gSp*0.35;
float gCr=gcgCrack(q*0.8+2.0,0.008)*smoothstep(0.62,0.8,gcgNoise(q*0.15+3.0))*gNear;
gTint*=1.0-gCr*0.3;
gR+=gD*0.05;
}else{
vec2 q=gP.xz;
float gM=smoothstep(0.46,0.8,gcgFbm(q*0.25+1.0));
gTint*=mix(vec3(1.0),vec3(0.64,0.66,0.56),gM*0.9);
float gRu=smoothstep(0.55,0.85,gcgFbm(vec2(dot(q,vec2(0.7,0.7))*0.9,gP.y*1.6)));
gTint*=mix(vec3(1.0),vec3(0.86,0.6,0.42),gRu*gcgOpts.z);
gR+=gM*0.06;
}
surfaceAlbedo*=mix(vec3(1.0),gTint,gA);
gcgRough=gR*gA;
}
`;

const GRIME_ROUGH = /* glsl */ `
metallicRoughness.g=clamp(metallicRoughness.g+gcgRough,0.02,1.0);
`;

// ---------------------------------------------------------------------------
// mapa de alturas do chão (altura e inclinação, meio-float, filtrado)

let groundTex: RawTexture | null = null;
let groundReady = false;
const GW = Math.ceil((GROUND_MAP_AREA.x1 - GROUND_MAP_AREA.x0) / GROUND_MAP_AREA.cell) + 1;
const GH = Math.ceil((GROUND_MAP_AREA.z1 - GROUND_MAP_AREA.z0) / GROUND_MAP_AREA.cell) + 1;

function groundTexture(scene: Scene): RawTexture {
  if (groundTex && groundTex.getScene() === scene) return groundTex;
  // começa "muito abaixo" (sem umidade de rodapé) até o mapa de verdade chegar
  const data = new Uint16Array(GW * GH * 2);
  const far = ToHalfFloat(-1000);
  for (let i = 0; i < GW * GH; i++) data[i * 2] = far;
  groundTex = new RawTexture(data, GW, GH, Constants.TEXTUREFORMAT_RG, scene, false, false, Texture.BILINEAR_SAMPLINGMODE, Constants.TEXTURETYPE_HALF_FLOAT);
  groundTex.wrapU = Texture.CLAMP_ADDRESSMODE;
  groundTex.wrapV = Texture.CLAMP_ADDRESSMODE;
  groundTex.name = "gco-chao-alturas";
  groundReady = false;
  return groundTex;
}

/** Alturas do chão em grade (puro, para testes): [altura, inclinação] por célula. */
export function sampleGroundGrid(
  ground: (x: number, z: number) => number,
  area: { readonly x0: number; readonly x1: number; readonly z0: number; readonly z1: number; readonly cell: number } = GROUND_MAP_AREA,
): { w: number; h: number; data: Float32Array } {
  const w = Math.ceil((area.x1 - area.x0) / area.cell) + 1;
  const h = Math.ceil((area.z1 - area.z0) / area.cell) + 1;
  const hs = new Float32Array(w * h);
  for (let j = 0; j < h; j++) {
    const z = area.z0 + j * area.cell;
    for (let i = 0; i < w; i++) hs[j * w + i] = ground(area.x0 + i * area.cell, z);
  }
  const data = new Float32Array(w * h * 2);
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const k = j * w + i;
      const hx = Math.abs(hs[j * w + Math.min(w - 1, i + 1)]! - hs[j * w + Math.max(0, i - 1)]!);
      const hz = Math.abs(hs[Math.min(h - 1, j + 1) * w + i]! - hs[Math.max(0, j - 1) * w + i]!);
      data[k * 2] = hs[k]!;
      data[k * 2 + 1] = Math.max(hx, hz) / (2 * area.cell);
    }
  }
  return { w, h, data };
}

/** Preenche o mapa de alturas do chão (chamar depois de montar o mundo). */
export function setGrimeGround(scene: Scene, ground: (x: number, z: number) => number): void {
  const tex = groundTexture(scene);
  const g = sampleGroundGrid(ground);
  const half = new Uint16Array(g.data.length);
  for (let i = 0; i < g.data.length; i++) half[i] = ToHalfFloat(g.data[i]!);
  tex.update(half);
  groundReady = true;
}

export function grimeGroundReady(): boolean {
  return groundReady;
}

class GrimePlugin extends MaterialPluginBase {
  private readonly tex: RawTexture;

  constructor(
    mat: PBRMaterial,
    private readonly kind: GrimeKind,
    private readonly opts: Required<GrimeOptions>,
  ) {
    super(mat, "GcoSujeira", 205, undefined, true, true);
    this.tex = groundTexture(mat.getScene());
  }

  override getClassName(): string {
    return "GcoGrimePlugin";
  }

  override isCompatible(lang: ShaderLanguage): boolean {
    return lang === ShaderLanguage.GLSL;
  }

  override getUniforms() {
    return {
      ubo: [
        { name: "gcgOpts", size: 4, type: "vec4" },
        { name: "gcgMap", size: 4, type: "vec4" },
      ],
      fragment: "uniform vec4 gcgOpts;\nuniform vec4 gcgMap;",
    };
  }

  override getSamplers(samplers: string[]): void {
    samplers.push("gcgGround");
  }

  override getActiveTextures(active: BaseTexture[]): void {
    active.push(this.tex);
  }

  override hasTexture(t: BaseTexture): boolean {
    return t === this.tex;
  }

  override bindForSubMesh(ubo: UniformBuffer): void {
    const a = GROUND_MAP_AREA;
    ubo.updateFloat4("gcgOpts", KIND_ID[this.kind], this.opts.amount, this.opts.rust, GRIME_STATE.on);
    ubo.updateFloat4("gcgMap", a.x0 - a.cell / 2, a.z0 - a.cell / 2, 1 / (GW * a.cell), 1 / (GH * a.cell));
    ubo.setTexture("gcgGround", this.tex);
  }

  override getCustomCode(shaderType: string): Record<string, string> | null {
    if (shaderType !== "fragment") return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: "uniform sampler2D gcgGround;\n" + GRIME_DEFS,
      CUSTOM_FRAGMENT_BEFORE_LIGHTS: GRIME_MAIN,
      CUSTOM_FRAGMENT_UPDATE_METALLICROUGHNESS: GRIME_ROUGH,
    };
  }
}

/** Sujeira de cidade no material (ver `GrimeKind`). */
export function addGrime(mat: PBRMaterial, kind: GrimeKind, opts: GrimeOptions = {}): void {
  if (mat.shaderLanguage !== ShaderLanguage.GLSL || mat.pluginManager?.getPlugin("GcoSujeira")) return;
  new GrimePlugin(mat, kind, { amount: opts.amount ?? 1, rust: opts.rust ?? 0 });
}
