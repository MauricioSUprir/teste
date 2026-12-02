import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import { CreateSphere } from "@babylonjs/core/Meshes/Builders/sphereBuilder";
import { CreatePlane } from "@babylonjs/core/Meshes/Builders/planeBuilder";
import { CreateGround } from "@babylonjs/core/Meshes/Builders/groundBuilder";
import { VertexBuffer } from "@babylonjs/core/Buffers/buffer";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { DynamicTexture } from "@babylonjs/core/Materials/Textures/dynamicTexture";
import { Constants } from "@babylonjs/core/Engines/constants";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { DirectionalLight } from "@babylonjs/core/Lights/directionalLight";
import type { Camera } from "@babylonjs/core/Cameras/camera";
import type { Scene } from "@babylonjs/core/scene";
import { SkyMaterial } from "@babylonjs/materials/sky/skyMaterial";
import { Atmosphere } from "@babylonjs/addons/atmosphere/atmosphere";
import { createRng, lerp, smoothstep } from "../core/math";
import { cloudTexture, glowTexture } from "../world/orla/textures";
import type { SunState } from "./sun";

const DEG = Math.PI / 180;

/**
 * Céu do jogo. Nos perfis Médio para cima usa a atmosfera física do Babylon
 * (dispersão de Rayleigh/Mie, pôr do sol real, névoa atmosférica nos prédios);
 * no Baixo usa um céu analítico mais barato. Por cima: nuvens, estrelas e o
 * disco do sol (fonte dos raios de luz).
 */
export class Sky {
  readonly atmosphere: Atmosphere | null = null;
  /** Céu analítico: visível no modo básico; no modo físico só alimenta os reflexos. */
  readonly skybox: Mesh;
  private readonly skyMat: SkyMaterial;
  readonly clouds: Mesh;
  private readonly cloudMat: StandardMaterial;
  readonly stars: Mesh;
  private readonly starMat: StandardMaterial;
  readonly sunDisc: Mesh;
  private readonly sunMat: StandardMaterial;
  private cloudDrift = 0;

  constructor(scene: Scene, sun: DirectionalLight, usePhysical: boolean, cloudRes: number) {
    this.skyMat = new SkyMaterial("mat-ceu", scene);
    this.skyMat.backFaceCulling = false;
    this.skyMat.useSunPosition = true;
    this.skyMat.turbidity = 5;
    this.skyMat.rayleigh = 1.8;
    this.skyMat.mieCoefficient = 0.004;
    this.skyMat.mieDirectionalG = 0.85;
    this.skybox = CreateBox("ceu", { size: 900 }, scene);
    this.skybox.material = this.skyMat;
    this.skybox.infiniteDistance = true;
    this.skybox.isPickable = false;

    if (usePhysical && Atmosphere.IsSupported(scene.getEngine())) {
      this.atmosphere = new Atmosphere("atmosfera", scene, [sun], {
        exposure: 1.1,
        isLinearSpaceLight: false,
        aerialPerspectiveIntensity: 1.6,
        aerialPerspectiveSaturation: 1.05,
        diffuseSkyIrradianceIntensity: 1.0,
        multiScatteringIntensity: 1.2,
        groundAlbedo: { r: 0.32, g: 0.3, b: 0.27 },
      });
      this.skybox.setEnabled(false);
    }

    // Nuvens, estrelas e sol são desenhados depois do céu (grupo 1), sem limpar a
    // profundidade: ficam atrás dos prédios, mas na frente do céu físico.
    scene.setRenderingAutoClearDepthStencil(1, false, false, false);

    // nuvens: camada plana alta que acompanha a câmera; a perspectiva as
    // acumula no horizonte como no céu real. Bordas somem por transparência.
    const R = 1050;
    this.clouds = CreateGround("nuvens", { width: 2 * R, height: 2 * R, subdivisions: 24 }, scene);
    this.clouds.position.y = 330;
    this.clouds.infiniteDistance = true;
    this.clouds.isPickable = false;
    const pos = this.clouds.getVerticesData(VertexBuffer.PositionKind)!;
    const colors: number[] = [];
    for (let i = 0; i < pos.length; i += 3) {
      const d = Math.hypot(pos[i]!, pos[i + 2]!) / R;
      colors.push(1, 1, 1, 1 - smoothstep(0.55, 0.98, d));
    }
    this.clouds.setVerticesData(VertexBuffer.ColorKind, colors);
    this.clouds.hasVertexAlpha = true;
    this.cloudMat = new StandardMaterial("nuvens", scene);
    const ct = cloudTexture(scene, cloudRes);
    ct.uScale = ct.vScale = 2.2;
    // sem iluminação, a cor final = cor difusa × textura: dá para tingir as nuvens
    this.cloudMat.diffuseTexture = ct;
    this.cloudMat.opacityTexture = ct;
    this.cloudMat.disableLighting = true;
    this.cloudMat.backFaceCulling = false;
    this.cloudMat.fogEnabled = false;
    this.cloudMat.disableDepthWrite = true;
    this.clouds.material = this.cloudMat;
    this.clouds.alphaIndex = -10;
    this.clouds.renderingGroupId = 1;

    // estrelas: pontos numa textura, visíveis só à noite
    this.stars = CreateSphere("estrelas", { diameter: 880, segments: 16, sideOrientation: Mesh.BACKSIDE }, scene);
    this.stars.infiniteDistance = true;
    this.stars.isPickable = false;
    this.starMat = new StandardMaterial("estrelas", scene);
    // a textura das estrelas só é gerada na primeira vez que anoitece
    this.starMat.disableLighting = true;
    this.starMat.fogEnabled = false;
    this.starMat.disableDepthWrite = true;
    this.stars.material = this.starMat;
    this.stars.alphaIndex = -20;
    this.stars.renderingGroupId = 1;

    // disco do sol (brilho e fonte dos raios de luz)
    this.sunDisc = CreatePlane("sol-disco", { size: 60 }, scene);
    this.sunDisc.billboardMode = Mesh.BILLBOARDMODE_ALL;
    this.sunDisc.isPickable = false;
    this.sunMat = new StandardMaterial("sol-disco", scene);
    const gt = glowTexture(scene);
    this.sunMat.diffuseTexture = gt;
    this.sunMat.opacityTexture = gt;
    this.sunMat.disableLighting = true;
    this.sunMat.fogEnabled = false;
    this.sunMat.alphaMode = Constants.ALPHA_ADD;
    this.sunMat.disableDepthWrite = true;
    this.sunDisc.material = this.sunMat;
    this.sunDisc.renderingGroupId = 1;
  }

  get physical(): boolean {
    return this.atmosphere !== null;
  }

  /** Atualiza cores conforme a posição do sol. */
  setSun(s: SunState): void {
    const toSun = new Vector3(-s.direction.x, -s.direction.y, -s.direction.z);
    this.skyMat.sunPosition = toSun.scale(100);
    this.skyMat.luminance = lerp(0.2, 1, s.dayFactor);

    const sunset = smoothstep(28 * DEG, 2 * DEG, s.elevation) * smoothstep(-8 * DEG, 1 * DEG, s.elevation);
    const day = s.dayFactor;
    const white = new Color3(1, 1, 1);
    const orange = new Color3(1.0, 0.55, 0.32);
    const pink = new Color3(0.95, 0.5, 0.6);
    const night = new Color3(0.1, 0.12, 0.18);
    let c = Color3.Lerp(night, white, day);
    c = Color3.Lerp(c, Color3.Lerp(orange, pink, 0.35), sunset * 0.85);
    this.cloudMat.diffuseColor = c.scale(lerp(0.18, 1, day));
    this.cloudMat.emissiveColor = Color3.Black();
    this.cloudMat.alpha = lerp(0.5, 0.95, day);

    this.starMat.alpha = Math.max(0, 1 - day * 2.5);
    if (this.starMat.alpha > 0.01 && !this.starMat.emissiveTexture) {
      const st = starTexture(this.stars.getScene());
      this.starMat.emissiveTexture = st;
      this.starMat.opacityTexture = st;
    }
    this.stars.setEnabled(this.starMat.alpha > 0.01);

    this.sunMat.diffuseColor = Color3.Lerp(new Color3(1, 0.92, 0.75), new Color3(1, 0.5, 0.2), sunset).scale(smoothstep(-3 * DEG, 2 * DEG, s.elevation));
    this.sunMat.emissiveColor = Color3.Black();
    this.sunDisc.setEnabled(s.elevation > -3 * DEG);
  }

  /** Mantém o disco do sol na direção do sol e faz as nuvens andarem. */
  update(dt: number, camera: Camera, s: SunState): void {
    const toSun = new Vector3(-s.direction.x, -s.direction.y, -s.direction.z);
    this.sunDisc.position.copyFrom(camera.globalPosition.add(toSun.scale(420)));
    this.cloudDrift += dt * 0.0009;
    const ct = this.cloudMat.diffuseTexture as DynamicTexture;
    ct.uOffset = this.cloudDrift;
    ct.vOffset = this.cloudDrift * 0.35;
  }

  /** Durante a captura do reflexo do céu, mostra o céu analítico (a atmosfera não é uma malha). */
  enableForProbe(on: boolean): void {
    if (this.physical) this.skybox.setEnabled(on);
  }

  dispose(): void {
    this.atmosphere?.dispose();
    this.skybox.dispose();
    this.clouds.dispose();
    this.stars.dispose();
    this.sunDisc.dispose();
  }
}

function starTexture(scene: Scene): DynamicTexture {
  const W = 2048;
  const H = 1024;
  const tex = new DynamicTexture("estrelas", { width: W, height: H }, scene, true);
  const ctx = tex.getContext() as CanvasRenderingContext2D;
  ctx.fillStyle = "rgba(0,0,0,0)";
  ctx.clearRect(0, 0, W, H);
  const rng = createRng(99);
  for (let i = 0; i < 2200; i++) {
    const x = rng.range(0, W);
    const y = rng.range(0, H * 0.46); // só no hemisfério de cima
    const r = rng.chance(0.05) ? 1.1 : 0.55;
    const a = rng.range(0.25, 0.95);
    ctx.fillStyle = `rgba(255, ${rng.int(225, 255)}, ${rng.int(200, 255)}, ${a})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  tex.update(false);
  tex.hasAlpha = true;
  return tex;
}
