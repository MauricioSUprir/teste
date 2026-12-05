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
import { CLOUD_HEIGHT, CloudShader, cloudThreshold } from "./clouds";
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
  /** Nuvens com volume (WebGL); no WebGPU fica a camada antiga, com textura. */
  private readonly cloudShader: CloudShader | null = null;
  readonly stars: Mesh;
  private readonly starMat: StandardMaterial;
  readonly sunDisc: Mesh;
  private readonly sunMat: StandardMaterial;
  private cloudDrift = 0;
  /** Céu encoberto: cúpula cinza por cima do céu, opaca com chuva forte. */
  readonly overcast: Mesh;
  private readonly overcastMat: StandardMaterial;
  /** Raio (aparece por uma fração de segundo na tempestade). */
  private bolt: Mesh | null = null;
  private readonly boltMat: StandardMaterial;
  private boltLife = 0;
  /** Brilho da cidade no céu à noite (luz dos postes rebatida na umidade e nas nuvens). */
  readonly cityGlow: Mesh;
  private readonly glowMat: StandardMaterial;
  /** Lua cheia: nasce quando o sol se põe, do lado oposto. */
  readonly moon: Mesh;
  private readonly moonMat: StandardMaterial;
  private readonly moonHalo: Mesh;
  private readonly haloMat: StandardMaterial;
  private cloudCover = 0;
  private flash = 0;
  private dayFactor = 1;
  private sunsetAmount = 0;

  constructor(scene: Scene, sun: DirectionalLight, usePhysical: boolean, cloudRes: number) {
    this.skyMat = new SkyMaterial("mat-ceu", scene);
    this.skyMat.backFaceCulling = false;
    this.skyMat.useSunPosition = true;
    this.skyMat.turbidity = 5;
    this.skyMat.rayleigh = 1.8;
    this.skyMat.mieCoefficient = 0.004;
    this.skyMat.mieDirectionalG = 0.85;
    // esfera (não caixa): cresce até perto do fim da visão sem cantos recortados
    this.skybox = CreateSphere("ceu", { diameter: 900, segments: 16, sideOrientation: Mesh.BACKSIDE }, scene);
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
    this.clouds.position.y = CLOUD_HEIGHT;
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
    if (!scene.getEngine().isWebGPU) {
      this.cloudShader = new CloudShader(scene);
      this.clouds.material = this.cloudShader.material;
    }
    this.clouds.alphaIndex = -10;
    this.clouds.renderingGroupId = 1;

    // céu encoberto: cúpula com degradê (mais clara no horizonte, como nos dias
    // de chuva); abaixo do horizonte some, para o mar e a cidade aparecerem
    this.overcast = CreateSphere("ceu-encoberto", { diameter: 860, segments: 24, sideOrientation: Mesh.BACKSIDE }, scene);
    this.overcast.infiniteDistance = true;
    this.overcast.isPickable = false;
    const op = this.overcast.getVerticesData(VertexBuffer.PositionKind)!;
    const oc: number[] = [];
    for (let i = 0; i < op.length; i += 3) {
      const h = op[i + 1]! / 430;
      const shade = lerp(1.12, 0.78, smoothstep(0, 0.6, h));
      oc.push(shade, shade, shade, smoothstep(-0.12, 0.02, h));
    }
    this.overcast.setVerticesData(VertexBuffer.ColorKind, oc);
    this.overcast.hasVertexAlpha = true;
    this.overcastMat = new StandardMaterial("ceu-encoberto", scene);
    this.overcastMat.disableLighting = true;
    this.overcastMat.fogEnabled = false;
    this.overcastMat.disableDepthWrite = true;
    this.overcastMat.backFaceCulling = false;
    this.overcastMat.alpha = 0;
    this.overcast.material = this.overcastMat;
    this.overcast.alphaIndex = -15;
    this.overcast.renderingGroupId = 1;
    this.overcast.setEnabled(false);

    // brilho da cidade: cúpula somada ao céu, âmbar no horizonte e azul-marinho
    // no alto; mais forte sobre a cidade (Z+) que sobre o mar (Z-)
    this.cityGlow = CreateSphere("brilho-cidade", { diameter: 850, segments: 32, sideOrientation: Mesh.BACKSIDE }, scene);
    this.cityGlow.infiniteDistance = true;
    this.cityGlow.isPickable = false;
    const gp = this.cityGlow.getVerticesData(VertexBuffer.PositionKind)!;
    const gc: number[] = [];
    for (let i = 0; i < gp.length; i += 3) {
      const h = gp[i + 1]! / 425;
      const side = lerp(0.42, 1, smoothstep(-0.75, 0.55, gp[i + 2]! / 425));
      const horizon = Math.exp(-Math.max(0, h) * 7.5) * side;
      const top = smoothstep(0.02, 0.7, h);
      // valores altos de propósito: o ACES comprime muito os tons escuros
      gc.push(
        0.62 * horizon + 0.07 * top,
        0.4 * horizon + 0.09 * top,
        0.21 * horizon + 0.17 * top,
        smoothstep(-0.1, 0.01, h),
      );
    }
    this.cityGlow.setVerticesData(VertexBuffer.ColorKind, gc);
    this.cityGlow.hasVertexAlpha = true;
    this.glowMat = new StandardMaterial("brilho-cidade", scene);
    this.glowMat.disableLighting = true;
    this.glowMat.fogEnabled = false;
    this.glowMat.disableDepthWrite = true;
    this.glowMat.backFaceCulling = false;
    this.glowMat.alphaMode = Constants.ALPHA_ADD;
    this.glowMat.emissiveColor = new Color3(1, 1, 1);
    this.glowMat.alpha = 0;
    this.cityGlow.material = this.glowMat;
    this.cityGlow.alphaIndex = -12;
    this.cityGlow.renderingGroupId = 1;
    this.cityGlow.setEnabled(false);

    // lua: disco com mares (manchas escuras) e um halo fraco em volta
    this.moon = CreatePlane("lua", { size: 16 }, scene);
    this.moon.billboardMode = Mesh.BILLBOARDMODE_ALL;
    this.moon.isPickable = false;
    this.moonMat = new StandardMaterial("lua", scene);
    const mt = moonTexture(scene);
    // sem iluminação: cor final = cor emissiva × textura difusa (a emissiva seria somada)
    this.moonMat.diffuseTexture = mt;
    this.moonMat.opacityTexture = mt;
    this.moonMat.emissiveColor = new Color3(1, 0.98, 0.94);
    this.moonMat.disableLighting = true;
    this.moonMat.fogEnabled = false;
    this.moonMat.disableDepthWrite = true;
    this.moon.material = this.moonMat;
    this.moon.alphaIndex = -11;
    this.moon.renderingGroupId = 1;
    this.moon.setEnabled(false);
    this.moonHalo = CreatePlane("lua-halo", { size: 120 }, scene);
    this.moonHalo.billboardMode = Mesh.BILLBOARDMODE_ALL;
    this.moonHalo.isPickable = false;
    this.haloMat = new StandardMaterial("lua-halo", scene);
    const ht = glowTexture(scene);
    this.haloMat.diffuseTexture = ht;
    this.haloMat.opacityTexture = ht;
    this.haloMat.emissiveColor = new Color3(0.55, 0.62, 0.8);
    this.haloMat.disableLighting = true;
    this.haloMat.fogEnabled = false;
    this.haloMat.disableDepthWrite = true;
    this.haloMat.alphaMode = Constants.ALPHA_ADD;
    this.moonHalo.material = this.haloMat;
    this.moonHalo.alphaIndex = -11;
    this.moonHalo.renderingGroupId = 1;
    this.moonHalo.setEnabled(false);

    this.boltMat = new StandardMaterial("raio", scene);
    this.boltMat.disableLighting = true;
    this.boltMat.emissiveColor = new Color3(0.85, 0.9, 1);
    this.boltMat.fogEnabled = false;
    this.boltMat.alphaMode = Constants.ALPHA_ADD;
    this.boltMat.disableDepthWrite = true;
    this.boltMat.backFaceCulling = false;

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
    this.dayFactor = day;
    this.sunsetAmount = sunset;
    const cover = this.cloudCover;
    let c = Color3.Lerp(night, white, day);
    c = Color3.Lerp(c, Color3.Lerp(orange, pink, 0.35), sunset * 0.85 * (1 - cover * 0.8));
    // nuvens de chuva: cinza-chumbo
    c = Color3.Lerp(c, new Color3(0.42, 0.45, 0.5).scale(lerp(0.25, 1, day)), smoothstep(0.3, 1, cover));
    // à noite as nuvens são iluminadas por baixo pela cidade (cinza-alaranjado),
    // mais ainda quando o céu está fechado
    const cityLit = 1 - smoothstep(0, 0.4, day);
    const glowOnClouds = Color3.Lerp(new Color3(0.07, 0.056, 0.05), new Color3(0.15, 0.112, 0.085), smoothstep(0.3, 1, cover));
    this.cloudMat.diffuseColor = c.scale(lerp(0.18, 1, day)).add(glowOnClouds.scale(cityLit));
    this.cloudMat.emissiveColor = Color3.Black();
    this.cloudMat.alpha = Math.min(1, lerp(0.5, 0.95, day) + cover * 0.5);
    if (this.cloudShader) this.lightClouds(this.cloudShader, s, toSun, sunset, cityLit);
    this.applyOvercast();

    // na cidade, o brilho das luzes apaga as estrelas mais fracas
    this.starMat.alpha = Math.max(0, 1 - day * 2.5) * (1 - smoothstep(0.3, 0.8, cover)) * 0.75;
    if (this.starMat.alpha > 0.01 && !this.starMat.emissiveTexture) {
      const st = starTexture(this.stars.getScene());
      this.starMat.emissiveTexture = st;
      this.starMat.opacityTexture = st;
    }
    this.stars.setEnabled(this.starMat.alpha > 0.01);

    // brilho da cidade e lua
    // com céu fechado as nuvens rebatem mais luz da cidade
    const glow = cityLit * lerp(0.72, 1, smoothstep(0.2, 1, cover));
    this.glowMat.alpha = glow;
    this.cityGlow.setEnabled(glow > 0.01);
    const toMoon = new Vector3(s.direction.x, s.direction.y, s.direction.z);
    this.moonDir.copyFrom(toMoon);
    const moonUp = smoothstep(-2 * DEG, 4 * DEG, Math.asin(Math.max(-1, Math.min(1, toMoon.y))));
    const moonA = moonUp * cityLit * (1 - smoothstep(0.3, 0.8, cover));
    this.moonMat.alpha = moonA;
    this.haloMat.alpha = moonA * 0.16;
    this.moon.setEnabled(moonA > 0.01);
    this.moonHalo.setEnabled(moonA > 0.01);

    this.sunMat.diffuseColor = Color3.Lerp(new Color3(1, 0.92, 0.75), new Color3(1, 0.5, 0.2), sunset).scale(smoothstep(-3 * DEG, 2 * DEG, s.elevation));
    this.sunMat.emissiveColor = Color3.Black();
    this.sunDisc.setEnabled(s.elevation > -3 * DEG && cover < 0.85);
    this.sunMat.alpha = 1 - smoothstep(0.35, 0.85, cover);
  }

  /**
   * Cores das nuvens com volume: sol (branco ao meio-dia, laranja no fim da
   * tarde, cinza com chuva), céu por cima e luz de baixo (de dia o chão; à
   * noite a cidade, alaranjada). Valores lineares, antes do ACES.
   */
  private lightClouds(cs: CloudShader, s: SunState, toSun: Vector3, sunset: number, cityLit: number): void {
    const day = s.dayFactor;
    const gray = smoothstep(0.3, 1, this.cloudCover);
    cs.sunDir.copyFrom(toSun).normalize();
    const sunUp = smoothstep(-4 * DEG, 6 * DEG, s.elevation);
    const sunC = Color3.Lerp(new Color3(1.3, 1.24, 1.12), new Color3(1.35, 0.66, 0.36), sunset);
    cs.sunCol.copyFrom(sunC.scale(sunUp * (1 - gray * 0.75)));
    let top = Color3.Lerp(new Color3(0.74, 0.8, 0.92), new Color3(0.5, 0.53, 0.58), gray);
    let bot = Color3.Lerp(new Color3(0.5, 0.54, 0.62), new Color3(0.3, 0.32, 0.36), gray);
    top = Color3.Lerp(new Color3(0.03, 0.035, 0.05), top, day);
    bot = Color3.Lerp(new Color3(0.03, 0.03, 0.04), bot, day);
    // fim da tarde: base rosada
    const warm = sunset * 0.6 * (1 - gray * 0.7);
    top = Color3.Lerp(top, new Color3(0.62, 0.48, 0.52), warm);
    bot = Color3.Lerp(bot, new Color3(0.4, 0.3, 0.36), warm);
    // à noite a cidade acende as nuvens por baixo (mais com o céu fechado)
    const glow = new Color3(0.16, 0.1, 0.065).scale(cityLit * lerp(0.7, 1.2, gray));
    cs.ambTop.copyFrom(top.add(glow.scale(0.4)));
    cs.ambBottom.copyFrom(bot.add(glow));
    let haze = Color3.Lerp(new Color3(0.03, 0.035, 0.05), new Color3(0.72, 0.8, 0.92), day);
    haze = Color3.Lerp(haze, new Color3(0.95, 0.62, 0.45), warm);
    cs.haze.copyFrom(Color3.Lerp(haze, new Color3(0.55, 0.57, 0.6).scale(lerp(0.08, 1, day)), gray));
    cs.threshold = cloudThreshold(this.cloudCover);
    cs.opacity = lerp(0.88, 0.97, day);
  }

  /** Cobertura de nuvens (0 a 1): chamado quando o clima muda. */
  setCloudCover(cover: number): void {
    this.cloudCover = cover;
  }

  /** Clarão do relâmpago (0 a 1), por quadro. */
  setFlash(f: number): void {
    if (f === this.flash) return;
    this.flash = f;
    this.applyOvercast();
  }

  private applyOvercast(): void {
    const cover = this.cloudCover;
    const day = this.dayFactor;
    const a = smoothstep(0.25, 0.95, cover) * 0.96;
    // de dia cinza claro; ao entardecer, cinza quente; à noite quase preto
    let col = Color3.Lerp(new Color3(0.035, 0.04, 0.05), new Color3(0.6, 0.63, 0.67), day);
    // à noite, a camada de nuvens reflete a luz alaranjada da cidade
    col = col.add(new Color3(0.1, 0.072, 0.052).scale(1 - smoothstep(0, 0.4, day)));
    col = Color3.Lerp(col, new Color3(0.62, 0.5, 0.45), this.sunsetAmount * 0.5);
    col = Color3.Lerp(col, new Color3(0.82, 0.86, 1), this.flash * 0.85);
    this.overcastMat.emissiveColor = col;
    this.overcastMat.alpha = Math.min(1, a + this.flash * 0.3 * a);
    this.overcast.setEnabled(this.overcastMat.alpha > 0.01);
    this.cloudMat.emissiveColor = new Color3(0.7, 0.75, 0.9).scale(this.flash * 0.6);
    if (this.cloudShader) this.cloudShader.flash = this.flash;
  }

  /**
   * Desenha um raio caindo longe, na direção `yaw` (radianos) a partir da
   * câmera. O traço é gerado por deslocamento do ponto médio (zigue-zague).
   */
  strike(camera: Camera, yaw: number, rnd: () => number): void {
    this.bolt?.dispose();
    const dist = 380 + rnd() * 300;
    const base = camera.globalPosition.add(new Vector3(Math.sin(yaw) * dist, 0, Math.cos(yaw) * dist));
    let pts = [new Vector3(0, 300, 0), new Vector3((rnd() - 0.5) * 60, -10, (rnd() - 0.5) * 60)];
    let spread = 55;
    for (let k = 0; k < 6; k++) {
      const next: Vector3[] = [pts[0]!];
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1]!;
        const b = pts[i]!;
        const mid = Vector3.Center(a, b).add(new Vector3((rnd() - 0.5) * spread, (rnd() - 0.5) * spread * 0.3, (rnd() - 0.5) * spread));
        next.push(mid, b);
      }
      pts = next;
      spread *= 0.55;
    }
    // fita virada para a câmera (largura ~2,5 m vista de longe)
    const positions: number[] = [];
    const indices: number[] = [];
    const toCam = camera.globalPosition.subtract(base);
    toCam.y = 0;
    toCam.normalize();
    const side = Vector3.Cross(toCam, Vector3.Up()).normalize();
    pts.forEach((p, i) => {
      const w = 1.4 * (1 - (i / pts.length) * 0.5);
      positions.push(p.x - side.x * w, p.y, p.z - side.z * w, p.x + side.x * w, p.y, p.z + side.z * w);
      if (i > 0) {
        const a = (i - 1) * 2;
        indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    });
    const m = new Mesh("raio", camera.getScene());
    m.setVerticesData(VertexBuffer.PositionKind, positions);
    m.setIndices(indices);
    m.position.copyFrom(base);
    m.material = this.boltMat;
    m.isPickable = false;
    m.renderingGroupId = 1;
    m.alphaIndex = -5;
    this.bolt = m;
    this.boltLife = 0.28;
  }

  /**
   * Leva as cúpulas do céu (feitas com ~450 m de raio) para perto do fim da
   * visão da câmera. Elas são desenhadas com teste de profundidade contra o
   * cenário: a 450 m, os morros mais longe ficavam atrás delas e ganhavam o
   * brilho alaranjado da cidade, as estrelas e o sol por cima.
   */
  fitFar(maxZ: number): void {
    this.farScale = Math.max(1, (maxZ * 0.9) / 450);
    // o céu do perfil Baixo (450 m) fica por fora das estrelas (440 m) e do brilho (425 m)
    for (const m of [this.skybox, this.overcast, this.cityGlow, this.stars, this.sunDisc, this.moon, this.moonHalo]) {
      m.scaling.setAll(this.farScale);
    }
  }

  private farScale = 1;

  /** Mantém o disco do sol na direção do sol e faz as nuvens andarem. */
  update(dt: number, camera: Camera, s: SunState): void {
    const toSun = new Vector3(-s.direction.x, -s.direction.y, -s.direction.z);
    const far = this.farScale;
    this.sunDisc.position.copyFrom(camera.globalPosition.add(toSun.scale(420 * far)));
    if (this.moon.isEnabled(false)) {
      this.moon.position.copyFrom(camera.globalPosition.add(this.moonDir.scale(415 * far)));
      this.moonHalo.position.copyFrom(camera.globalPosition.add(this.moonDir.scale(418 * far)));
    }
    this.cloudDrift += dt * this.cloudSpeed;
    const ct = this.cloudMat.diffuseTexture as DynamicTexture;
    ct.uOffset = this.cloudDrift;
    ct.vOffset = this.cloudDrift * 0.35;
    if (this.cloudShader) {
      // vento do mar para a serra: de 4 a 13 m/s conforme o vento do clima
      const ms = (this.cloudSpeed / 0.0009) * 6;
      this.cloudShader.drift.x += dt * ms * 0.34;
      this.cloudShader.drift.y += dt * ms * 0.94;
    }
    if (this.bolt) {
      this.boltLife -= dt;
      // pisca duas vezes antes de sumir
      this.boltMat.alpha = this.boltLife > 0.18 ? 1 : this.boltLife > 0.12 ? 0.25 : this.boltLife / 0.12;
      if (this.boltLife <= 0) {
        this.bolt.dispose();
        this.bolt = null;
      }
    }
  }

  /** Deixa o vento acelerar as nuvens. */
  set windSpeed(w: number) {
    this.cloudSpeed = 0.0009 * (0.6 + w * 1.6);
  }
  private cloudSpeed = 0.0009;
  private readonly moonDir = new Vector3(0, 1, 0);

  /** Durante a captura do reflexo do céu, mostra o céu analítico (a atmosfera não é uma malha). */
  enableForProbe(on: boolean): void {
    if (this.physical) this.skybox.setEnabled(on);
  }

  dispose(): void {
    this.atmosphere?.dispose();
    this.skybox.dispose();
    this.clouds.dispose();
    this.cloudShader?.dispose();
    this.overcast.dispose();
    this.cityGlow.dispose();
    this.moon.dispose();
    this.moonHalo.dispose();
    this.bolt?.dispose();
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

/** Lua cheia desenhada: disco com escurecimento na borda e mares (manchas escuras). */
function moonTexture(scene: Scene): DynamicTexture {
  const S = 256;
  const tex = new DynamicTexture("lua", { width: S, height: S }, scene, true);
  const ctx = tex.getContext() as CanvasRenderingContext2D;
  ctx.clearRect(0, 0, S, S);
  const R = S * 0.36;
  const c = S / 2;
  const disc = ctx.createRadialGradient(c - R * 0.12, c - R * 0.1, R * 0.1, c, c, R);
  disc.addColorStop(0, "rgb(255,253,244)");
  disc.addColorStop(0.75, "rgb(236,232,220)");
  disc.addColorStop(1, "rgb(196,192,182)");
  ctx.fillStyle = disc;
  ctx.beginPath();
  ctx.arc(c, c, R, 0, Math.PI * 2);
  ctx.fill();
  // mares: manchas acinzentadas sobrepostas, só dentro do disco
  ctx.save();
  ctx.beginPath();
  ctx.arc(c, c, R - 1, 0, Math.PI * 2);
  ctx.clip();
  const rng = createRng(31);
  const maria: Array<[number, number, number]> = [
    [-0.28, -0.3, 0.3], [0.12, -0.38, 0.22], [0.3, -0.05, 0.2], [-0.05, 0.05, 0.26],
    [-0.38, 0.12, 0.18], [0.2, 0.32, 0.14], [-0.15, 0.42, 0.1],
  ];
  for (const [mx, my, mr] of maria) {
    for (let k = 0; k < 5; k++) {
      const x = c + (mx + rng.range(-0.06, 0.06)) * R;
      const y = c + (my + rng.range(-0.06, 0.06)) * R;
      const r = mr * R * rng.range(0.55, 1);
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, "rgba(120,122,128,0.32)");
      g.addColorStop(1, "rgba(120,122,128,0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
  tex.update(false);
  tex.hasAlpha = true;
  return tex;
}
