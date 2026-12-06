import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { ShaderMaterial } from "@babylonjs/core/Materials/shaderMaterial";
import { Effect } from "@babylonjs/core/Materials/effect";
import { Constants } from "@babylonjs/core/Engines/constants";
import { Vector4 } from "@babylonjs/core/Maths/math.vector";
import type { Scene } from "@babylonjs/core/scene";
import type { QualityLevel } from "./quality";

/**
 * Brilho das luzes da rua à noite, o passo "luz + neblina" do passe visual
 * (v0.29.0):
 * - **halo**: um brilho redondo em volta de cada lâmpada, virado para a
 *   câmera. De longe a cidade fica pontilhada de luz, mesmo no perfil Baixo
 *   (que não tem luz de verdade nem bloom);
 * - **cone**: o facho de luz que se vê no ar úmido, da luminária até o chão.
 *   Quase some com o tempo seco e aparece forte com chuva ou neblina.
 *
 * Tudo é um desenho só para o mapa inteiro (um para os halos, outro para os
 * cones): os vértices de quem está longe ou de dia viram um ponto fora da
 * tela no próprio shader, sem custo de pixel. Somam luz (aditivo), passam por
 * trás das paredes (teste de profundidade) e não escondem nada (não gravam
 * profundidade).
 */

/** Um ponto de luz com brilho no ar. */
export interface GlowPoint {
  /** Centro da lâmpada. */
  x: number;
  y: number;
  z: number;
  /** Para onde o facho aponta (normalizado). */
  dx: number;
  dy: number;
  dz: number;
  /** Cor (0 a 1). */
  r: number;
  g: number;
  b: number;
  /** Raio do halo (m). */
  halo: number;
  /** Comprimento do cone até o chão (m); 0 sem cone. */
  cone: number;
  /** Raio do cone no chão (m). */
  coneRadius: number;
}

/** Lados de cada cone. */
export const CONE_SIDES = 10;
/** Raio do cone junto da lâmpada (m). */
export const CONE_TOP = 0.2;

export interface GlowMeshData {
  positions: number[];
  normals: number[];
  uvs: number[];
  colors: number[];
  indices: number[];
}

/** Quatro vértices por halo, todos no centro da lâmpada; o canto vai em `uv` (−1 a 1) e o raio em `color.a`. */
export function haloData(points: readonly GlowPoint[]): GlowMeshData {
  const d: GlowMeshData = { positions: [], normals: [], uvs: [], colors: [], indices: [] };
  for (const p of points) {
    const base = d.positions.length / 3;
    for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
      d.positions.push(p.x, p.y, p.z);
      d.normals.push(0, 1, 0);
      d.uvs.push(u, v);
      d.colors.push(p.r, p.g, p.b, p.halo);
    }
    d.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  return d;
}

/**
 * Cone aberto da lâmpada até o chão: um anel em cima (raio `CONE_TOP`) e um
 * embaixo (`coneRadius`, a `cone` metros na direção do facho). `uv.x` = 0 em
 * cima e 1 embaixo; a normal aponta para fora da superfície.
 */
export function coneData(points: readonly GlowPoint[]): GlowMeshData {
  const d: GlowMeshData = { positions: [], normals: [], uvs: [], colors: [], indices: [] };
  const S = CONE_SIDES;
  for (const p of points) {
    if (p.cone <= 0) continue;
    // base perpendicular ao facho
    let tx = 0;
    let ty = 0;
    let tz = 0;
    if (Math.abs(p.dy) < 0.9) {
      // t = dir × y
      tx = -p.dz;
      tz = p.dx;
    } else {
      // t = dir × x
      ty = p.dz;
      tz = -p.dy;
    }
    const tl = Math.hypot(tx, ty, tz);
    tx /= tl;
    ty /= tl;
    tz /= tl;
    const bx = p.dy * tz - p.dz * ty;
    const by = p.dz * tx - p.dx * tz;
    const bz = p.dx * ty - p.dy * tx;
    const base = d.positions.length / 3;
    const L = p.cone;
    const slope = p.coneRadius - CONE_TOP;
    for (let k = 0; k < 2; k++) {
      const r = k === 0 ? CONE_TOP : p.coneRadius;
      const cx = p.x + p.dx * L * k;
      const cy = p.y + p.dy * L * k;
      const cz = p.z + p.dz * L * k;
      for (let s = 0; s < S; s++) {
        const a = (s / S) * Math.PI * 2;
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        const rx = tx * ca + bx * sa;
        const ry = ty * ca + by * sa;
        const rz = tz * ca + bz * sa;
        d.positions.push(cx + rx * r, cy + ry * r, cz + rz * r);
        // normal da superfície do cone: para fora e contra o facho
        const nx = rx * L - p.dx * slope;
        const ny = ry * L - p.dy * slope;
        const nz = rz * L - p.dz * slope;
        const nl = Math.hypot(nx, ny, nz) || 1;
        d.normals.push(nx / nl, ny / nl, nz / nl);
        d.uvs.push(k, 0);
        d.colors.push(p.r, p.g, p.b, 1);
      }
    }
    for (let s = 0; s < S; s++) {
      const a = base + s;
      const b = base + ((s + 1) % S);
      d.indices.push(a, a + S, b + S, a, b + S, b);
    }
  }
  return d;
}

/** Distâncias (m) até onde se desenham halos e cones, por perfil. */
export function glowRanges(level: QualityLevel, viewDistance: number): { halo: number; cone: number } {
  const cone = level === "low" ? 70 : level === "medium" ? 140 : 210;
  return { halo: Math.min(900, viewDistance), cone };
}

Effect.ShadersStore["gcoHaloVertexShader"] = /* glsl */ `
precision highp float;
attribute vec3 position;
attribute vec2 uv;
attribute vec4 color;
uniform mat4 view;
uniform mat4 projection;
uniform vec3 cameraPosition;
// x noite, y ganho do brilho largo (umidade), z distância máxima, w densidade da névoa
uniform vec4 params;
varying vec2 vUv;
varying vec3 vCol;
varying float vA;
void main(void){
  float d=distance(position,cameraPosition);
  float fade=(1.0-smoothstep(params.z*0.6,params.z,d))*smoothstep(0.8,3.0,d);
  float fd=d*params.w;
  float a=fade*params.x*exp(-fd*fd);
  vec4 vp=view*vec4(position,1.0);
  // um pouco mais perto da câmera: a própria luminária não corta o halo
  vp.xyz*=max(0.0,1.0-0.7/max(d,1.0));
  // de longe cresce um pouco: a lâmpada distante continua sendo um ponto de luz
  vp.xy+=uv*color.a*(1.0+d*0.006);
  gl_Position=a>0.002?projection*vp:vec4(0.0,0.0,2.0,1.0);
  vUv=uv;
  vCol=color.rgb;
  vA=a;
}`;

Effect.ShadersStore["gcoHaloFragmentShader"] = /* glsl */ `
precision highp float;
uniform vec4 params;
varying vec2 vUv;
varying vec3 vCol;
varying float vA;
void main(void){
  float r2=dot(vUv,vUv);
  if(r2>=1.0)discard;
  float core=exp(-r2*16.0);
  float wide=1.0-sqrt(r2);
  wide*=wide;
  float a=(core*1.4+wide*0.28*params.y)*vA;
  gl_FragColor=vec4(vCol*a,a);
}`;

Effect.ShadersStore["gcoConeVertexShader"] = /* glsl */ `
precision highp float;
attribute vec3 position;
attribute vec3 normal;
attribute vec2 uv;
attribute vec4 color;
uniform mat4 viewProjection;
uniform vec3 cameraPosition;
// x noite, y força (umidade), z distância máxima, w densidade da névoa
uniform vec4 params;
varying vec3 vPos;
varying vec3 vNormal;
varying float vT;
varying vec3 vCol;
varying float vA;
void main(void){
  float d=distance(position,cameraPosition);
  float fd=d*params.w;
  float a=(1.0-smoothstep(params.z*0.55,params.z,d))*params.x*params.y*exp(-fd*fd);
  gl_Position=a>0.002?viewProjection*vec4(position,1.0):vec4(0.0,0.0,2.0,1.0);
  vPos=position;
  vNormal=normal;
  vT=uv.x;
  vCol=color.rgb;
  vA=a;
}`;

Effect.ShadersStore["gcoConeFragmentShader"] = /* glsl */ `
precision highp float;
uniform vec3 cameraPosition;
varying vec3 vPos;
varying vec3 vNormal;
varying float vT;
varying vec3 vCol;
varying float vA;
void main(void){
  vec3 toCam=cameraPosition-vPos;
  float d=length(toCam);
  // olhando de frente para a parede do cone atravessa-se mais "ar iluminado"
  // que na borda: borda macia, sem contorno de cone
  float facing=abs(dot(normalize(vNormal),toCam/d));
  float edge=facing*facing;
  // mais forte junto da lâmpada, some antes de tocar o chão
  float along=pow(1.0-vT,1.7);
  // de perto (debaixo do poste) quase não se vê o facho
  float near=smoothstep(0.8,4.0,d);
  float a=edge*along*near*vA*0.2;
  if(a<0.002)discard;
  gl_FragColor=vec4(vCol*a,a);
}`;

/** Halos e cones de todas as luzes de rua do mapa. */
export class LightGlows {
  private readonly halo: Mesh | null;
  private readonly cone: Mesh | null;
  private readonly haloMat: ShaderMaterial | null = null;
  private readonly coneMat: ShaderMaterial | null = null;
  private readonly haloParams = new Vector4(0, 1, 900, 0);
  private readonly coneParams = new Vector4(0, 1, 200, 0);
  private night = 0;
  /** Força do halo e do cone (para fotos de antes e depois). */
  static enabled = true;

  constructor(
    private readonly scene: Scene,
    points: readonly GlowPoint[],
    ranges: { halo: number; cone: number },
  ) {
    this.haloParams.z = ranges.halo;
    this.coneParams.z = ranges.cone;
    const halos = points.filter((p) => p.halo > 0);
    this.halo = halos.length ? this.makeMesh("brilho-postes", haloData(halos)) : null;
    if (this.halo) {
      this.haloMat = new ShaderMaterial("brilho-postes", scene, { vertex: "gcoHalo", fragment: "gcoHalo" }, {
        attributes: ["position", "uv", "color"],
        uniforms: ["view", "projection", "cameraPosition", "params"],
        needAlphaBlending: true,
      });
      this.setup(this.halo, this.haloMat);
    }
    const cones = points.filter((p) => p.cone > 0);
    this.cone = cones.length ? this.makeMesh("facho-postes", coneData(cones)) : null;
    if (this.cone) {
      this.coneMat = new ShaderMaterial("facho-postes", scene, { vertex: "gcoCone", fragment: "gcoCone" }, {
        attributes: ["position", "normal", "uv", "color"],
        uniforms: ["viewProjection", "cameraPosition", "params"],
        needAlphaBlending: true,
      });
      this.setup(this.cone, this.coneMat);
    }
  }

  private makeMesh(name: string, data: GlowMeshData): Mesh {
    const vd = new VertexData();
    vd.positions = data.positions;
    vd.normals = data.normals;
    vd.uvs = data.uvs;
    vd.colors = data.colors;
    vd.indices = data.indices;
    const m = new Mesh(name, this.scene);
    vd.applyToMesh(m);
    m.alwaysSelectAsActiveMesh = true;
    m.doNotSyncBoundingInfo = true;
    m.isPickable = false;
    m.hasVertexAlpha = true;
    m.setEnabled(false);
    return m;
  }

  private setup(m: Mesh, mat: ShaderMaterial): void {
    mat.backFaceCulling = false;
    mat.disableDepthWrite = true;
    mat.alphaMode = Constants.ALPHA_ONEONE;
    m.material = mat;
  }

  /** Quantos halos e cones existem. */
  get counts(): { halos: number; cones: number } {
    return {
      halos: (this.halo?.getTotalVertices() ?? 0) / 4,
      cones: (this.cone?.getTotalVertices() ?? 0) / (CONE_SIDES * 2),
    };
  }

  /** 0 = dia, 1 = noite (como os postes). */
  setNight(night: number): void {
    this.night = night;
  }

  /**
   * `humidity` 0 a 1 (chuva, chão molhado, neblina): o cone aparece mais e o
   * halo fica mais largo. `fogDensity`: a névoa da cena (EXP2) apaga as luzes
   * distantes junto com o resto.
   */
  update(humidity: number, fogDensity: number): void {
    const night = LightGlows.enabled ? this.night : 0;
    const on = night > 0.01;
    for (const m of [this.halo, this.cone]) if (m && m.isEnabled(false) !== on) m.setEnabled(on);
    if (!on) return;
    const h = Math.min(1, Math.max(0, humidity));
    this.haloParams.x = night;
    this.haloParams.y = 0.6 + h * 1.6;
    this.haloParams.w = fogDensity;
    this.coneParams.x = night;
    this.coneParams.y = 0.3 + h * 0.9;
    this.coneParams.w = fogDensity;
    this.haloMat?.setVector4("params", this.haloParams);
    this.coneMat?.setVector4("params", this.coneParams);
  }

  dispose(): void {
    this.halo?.dispose();
    this.cone?.dispose();
    this.haloMat?.dispose();
    this.coneMat?.dispose();
  }
}
