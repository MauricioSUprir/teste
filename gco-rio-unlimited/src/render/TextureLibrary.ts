import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import type { Scene } from "@babylonjs/core/scene";
import { assetUrl } from "../core/assets";

/** Conjuntos PBR disponíveis em public/textures (CC0, Poly Haven; ver assets/licenses.md). */
export type SurfaceName = "areia" | "asfalto" | "concreto" | "calcada" | "pedra" | "mata" | "casca" | "madeira";

export interface SurfaceOptions {
  /** Tamanho em metros que uma repetição da textura cobre (a geometria usa UV em metros). */
  tile: number;
  tint?: Color3;
  /** Intensidade do relevo (normal map). */
  bump?: number;
  /** Reflexo do céu (0 a 1+): pisos foscos ficam melhores com valores baixos. */
  env?: number;
  roughness?: number;
  /**
   * Usa a oclusão de ambiente da foto. Em superfícies grandes e repetidas ela
   * escurece demais a luz do céu, então fica desligada por padrão.
   */
  ao?: boolean;
}

/**
 * Carrega texturas fotográficas por perfil (512 px no celular, 1024 px no PC)
 * e monta materiais PBR completos: cor, relevo e oclusão/rugosidade/metal.
 */
export class TextureLibrary {
  readonly folder: string;

  constructor(private readonly scene: Scene, highRes: boolean) {
    this.folder = highRes ? "1k" : "512";
  }

  url(file: string): string {
    return assetUrl(`textures/${this.folder}/${file}`);
  }

  texture(file: string, tile: number, linear = false): Texture {
    const t = new Texture(this.url(file), this.scene, { noMipmap: false, invertY: true, gammaSpace: !linear });
    t.uScale = 1 / tile;
    t.vScale = 1 / tile;
    t.anisotropicFilteringLevel = 8;
    return t;
  }

  /** Material PBR completo para uma superfície (a geometria precisa de UV em metros). */
  surface(name: SurfaceName, o: SurfaceOptions): PBRMaterial {
    const m = new PBRMaterial(`sup-${name}-${o.tile}`, this.scene);
    m.albedoTexture = this.texture(`${name}_diff.webp`, o.tile);
    m.albedoColor = o.tint ?? Color3.White();
    const nor = this.texture(`${name}_nor.webp`, o.tile, true);
    nor.level = o.bump ?? 1;
    m.bumpTexture = nor;
    // normais no padrão OpenGL num mundo de mão esquerda (mesma regra do carregador glTF)
    m.invertNormalMapX = true;
    m.invertNormalMapY = false;
    m.metallicTexture = this.texture(`${name}_arm.webp`, o.tile, true);
    m.useAmbientOcclusionFromMetallicTextureRed = o.ao ?? false;
    m.useRoughnessFromMetallicTextureGreen = true;
    m.useMetallnessFromMetallicTextureBlue = true;
    m.metallic = 1;
    m.roughness = o.roughness ?? 1;
    m.environmentIntensity = o.env ?? 0.6;
    return m;
  }
}
