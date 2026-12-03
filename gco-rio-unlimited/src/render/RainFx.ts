import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { ShaderMaterial } from "@babylonjs/core/Materials/shaderMaterial";
import { Effect } from "@babylonjs/core/Materials/effect";
import { Constants } from "@babylonjs/core/Engines/constants";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Vector2, Vector3, Vector4 } from "@babylonjs/core/Maths/math.vector";
import type { Camera } from "@babylonjs/core/Cameras/camera";
import type { Scene } from "@babylonjs/core/scene";
import { createRng } from "../core/math";

Effect.ShadersStore["gcoChuvaVertexShader"] = /* glsl */ `
precision highp float;
attribute vec3 position;
attribute vec2 uv;
attribute vec2 uv2;
uniform mat4 viewProjection;
uniform vec3 camPos;
uniform vec4 params;
uniform vec3 boxSize;
uniform vec2 wind;
varying vec2 vUV;
varying float vAlpha;
void main(void){
  float on=step(uv2.x,params.y);
  vec3 vel=vec3(wind.x,-params.z,wind.y);
  // cada gota cai numa caixa presa ao mundo e "dá a volta" em torno da câmera:
  // andar não arrasta a chuva junto
  vec3 p=position*boxSize+vel*(params.x+uv2.y*3.0);
  vec3 rel=mod(p-camPos+boxSize*0.5,boxSize)-boxSize*0.5;
  vec3 center=camPos+rel;
  vec3 dir=normalize(vel);
  vec3 toCam=normalize(camPos-center);
  vec3 side=normalize(cross(dir,toCam));
  float dist=length(rel);
  float width=0.006+dist*0.0011;
  vec3 wp=center+dir*(uv.y-0.5)*params.w+side*uv.x*width;
  gl_Position=viewProjection*vec4(wp,1.0)*on;
  vAlpha=on*smoothstep(0.5,2.5,dist)*(1.0-smoothstep(boxSize.x*0.32,boxSize.x*0.5,dist));
  vUV=uv;
}`;

Effect.ShadersStore["gcoChuvaFragmentShader"] = /* glsl */ `
precision highp float;
uniform vec3 color;
uniform float opacity;
varying vec2 vUV;
varying float vAlpha;
void main(void){
  float edge=1.0-abs(vUV.x)*2.0;
  float tail=smoothstep(0.0,0.4,vUV.y)*smoothstep(1.0,0.8,vUV.y);
  float a=opacity*vAlpha*edge*tail;
  if(a<0.003)discard;
  gl_FragColor=vec4(color,a);
}`;

/**
 * Chuva: milhares de riscos finos desenhados de uma vez só (uma chamada de
 * desenho). A posição de cada gota é calculada no shader, então não custa
 * nada na CPU. A quantidade visível acompanha a intensidade da chuva.
 */
export class RainFx {
  private readonly mesh: Mesh;
  private readonly mat: ShaderMaterial;
  private time = 0;
  private readonly box = new Vector3(44, 26, 44);
  private intensity = 0;

  constructor(scene: Scene, count: number) {
    const rng = createRng(4242);
    const positions: number[] = [];
    const uvs: number[] = [];
    const uv2s: number[] = [];
    const indices: number[] = [];
    for (let i = 0; i < count; i++) {
      const sx = rng.next();
      const sy = rng.next();
      const sz = rng.next();
      const thin = rng.next();
      const phase = rng.next();
      const base = i * 4;
      for (const [cx, cy] of [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 1]] as const) {
        positions.push(sx, sy, sz);
        uvs.push(cx, cy);
        uv2s.push(thin, phase);
      }
      indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
    const vd = new VertexData();
    vd.positions = positions;
    vd.uvs = uvs;
    vd.uvs2 = uv2s;
    vd.indices = indices;
    this.mesh = new Mesh("chuva", scene);
    vd.applyToMesh(this.mesh);
    this.mesh.alwaysSelectAsActiveMesh = true;
    this.mesh.isPickable = false;
    this.mesh.doNotSyncBoundingInfo = true;
    this.mat = new ShaderMaterial("chuva", scene, { vertex: "gcoChuva", fragment: "gcoChuva" }, {
      attributes: ["position", "uv", "uv2"],
      uniforms: ["viewProjection", "camPos", "params", "boxSize", "wind", "color", "opacity"],
      needAlphaBlending: true,
    });
    this.mat.backFaceCulling = false;
    this.mat.disableDepthWrite = true;
    this.mat.alphaMode = Constants.ALPHA_COMBINE;
    this.mesh.material = this.mat;
    this.mesh.setEnabled(false);
  }

  /**
   * `rain` 0 a 1; `wind` 0 a 1; `light` = luz ambiente (as gotas refletem o céu:
   * claras de dia, quase invisíveis à noite fora das luzes).
   */
  update(dt: number, camera: Camera, rain: number, wind: number, light: number): void {
    this.time += dt;
    this.intensity = rain;
    const on = rain > 0.01;
    if (this.mesh.isEnabled() !== on) this.mesh.setEnabled(on);
    if (!on) return;
    const m = this.mat;
    const speed = 9 + rain * 3;
    m.setVector3("camPos", camera.globalPosition);
    // riscos mais longos com chuva forte (gota rápida + borrão de movimento)
    m.setVector4("params", new Vector4(this.time, Math.min(1, rain * 1.1), speed, 0.5 + rain * 0.35));
    m.setVector3("boxSize", this.box);
    m.setVector2("wind", new Vector2(1.4 + wind * 4, 2.2 + wind * 6));
    const k = Math.min(1, 0.25 + light * 0.9);
    m.setColor3("color", new Color3(0.72, 0.76, 0.82).scale(k));
    m.setFloat("opacity", 0.32 + rain * 0.2);
  }

  get active(): boolean {
    return this.intensity > 0.01;
  }

  dispose(): void {
    this.mesh.dispose();
    this.mat.dispose();
  }
}
