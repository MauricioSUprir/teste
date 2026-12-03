import { CreateGround } from "@babylonjs/core/Meshes/Builders/groundBuilder";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { VertexBuffer } from "@babylonjs/core/Buffers/buffer";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import type { Texture } from "@babylonjs/core/Materials/Textures/texture";
import { lerp, smoothstep } from "../../core/math";
import { ORLA_HALF_LENGTH } from "./layout";
import type { OrlaKit } from "./kit";
import { foamTexture, waterNormalTexture } from "./textures";
import { addWaves } from "../../render/weatherMaterials";

const WATER_Y = -0.42;

/** Mar: degradê de profundidade (turquesa na beira, azul fundo ao longe), duas camadas de ondas e espuma. */
export function buildWater(kit: OrlaKit): void {
  const { scene } = kit;
  const W = 3200;
  const D = 1500;
  const centerZ = -40 - D / 2;
  // Malha com vértices suficientes para as ondas: linhas mais juntas perto da
  // praia (2 m) e cada vez mais espaçadas mar adentro.
  const water = seaGrid(kit, W, D);
  water.position.set(0, WATER_Y, centerZ);

  // cor por profundidade: vértices perto da praia mais claros
  const pos = water.getVerticesData(VertexBuffer.PositionKind)!;
  const colors: number[] = [];
  const shallow = new Color3(0.13, 0.62, 0.6); // turquesa da paleta, escurecido pela água
  const mid = new Color3(0.03, 0.3, 0.36);
  const deep = new Color3(0.01, 0.1, 0.17);
  for (let i = 0; i < pos.length; i += 3) {
    const wz = pos[i + 2]! + centerZ;
    const d = Math.max(0, -wz - 50); // distância da arrebentação
    const t1 = smoothstep(0, 60, d);
    const t2 = smoothstep(60, 600, d);
    const c = Color3.Lerp(Color3.Lerp(shallow, mid, t1), deep, t2);
    colors.push(c.r, c.g, c.b, 1);
  }
  water.setVerticesData(VertexBuffer.ColorKind, colors);

  // 256 px bastam (a textura se repete a cada 14 m e 5 m); 512 custava 4× mais para gerar
  const size = 256;
  const n1 = waterNormalTexture(scene, 0, size);
  n1.uScale = W / 14;
  n1.vScale = D / 14;
  n1.level = 0.5;
  const mat = new PBRMaterial("agua", scene);
  mat.albedoColor = Color3.White();
  mat.metallic = 0;
  mat.roughness = 0.04;
  mat.bumpTexture = n1;
  mat.environmentIntensity = 1.15;
  mat.specularIntensity = 1;
  // segunda camada de ondas (mapa de detalhe) andando em outra direção
  const n2 = waterNormalTexture(scene, 1, size);
  if (kit.high) {
    const det = packDetailFromNormal(n2);
    det.uScale = W / 5;
    det.vScale = D / 5;
    mat.detailMap.texture = det;
    mat.detailMap.isEnabled = true;
    mat.detailMap.diffuseBlendLevel = 0;
    mat.detailMap.roughnessBlendLevel = 0;
    mat.detailMap.bumpLevel = 0.7;
  }
  water.material = mat;
  // ondas de verdade (deslocam os vértices); sem elas, o mar fica só com o relevo das texturas
  addWaves(mat);
  water.alwaysSelectAsActiveMesh = true;
  kit.register(water, { receive: kit.profile.level !== "low" });

  // espuma da arrebentação: faixa ao longo da praia que vai e volta
  const foam = CreateGround("espuma", { width: 2 * ORLA_HALF_LENGTH + 240, height: 6 }, scene);
  foam.position.set(0, WATER_Y + 0.06, -51.5);
  const foamTex = foamTexture(scene);
  foamTex.uScale = (2 * ORLA_HALF_LENGTH + 240) / 30;
  const foamMat = new PBRMaterial("espuma", scene);
  foamMat.albedoTexture = foamTex;
  foamMat.useAlphaFromAlbedoTexture = true;
  foamMat.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHABLEND;
  foamMat.metallic = 0;
  foamMat.roughness = 0.7;
  foamMat.environmentIntensity = 0.8;
  foam.material = foamMat;
  foam.alphaIndex = 1;
  kit.register(foam, { receive: false });

  const detail = mat.detailMap.texture as Texture | null;
  kit.updaters.push((_dt, t) => {
    n1.uOffset = t * 0.0016;
    n1.vOffset = t * 0.0027;
    if (detail) {
      detail.uOffset = -t * 0.011;
      detail.vOffset = t * 0.006;
    }
    // vai e vem da onda na areia
    const swash = Math.sin(t * 0.55) * 0.5 + Math.sin(t * 0.21 + 1.3) * 0.5;
    foam.position.z = lerp(-52.8, -49.6, swash * 0.5 + 0.5);
    foamTex.vOffset = t * 0.03;
    foamMat.alpha = 0.5 + swash * 0.15;
  });
}

/**
 * O mapa de detalhe do Babylon espera: R difuso (0,5 neutro), G normal Y,
 * B rugosidade (0,5 neutro), A normal X. Reaproveita o normal map gerado.
 */
function packDetailFromNormal(normal: ReturnType<typeof waterNormalTexture>): ReturnType<typeof waterNormalTexture> {
  const ctx = normal.getContext() as CanvasRenderingContext2D;
  const { width, height } = normal.getSize();
  const img = ctx.getImageData(0, 0, width, height);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const nx = d[i]!;
    const ny = d[i + 1]!;
    d[i] = 128;
    d[i + 1] = ny;
    d[i + 2] = 128;
    d[i + 3] = nx;
  }
  ctx.putImageData(img, 0, 0);
  normal.hasAlpha = true;
  normal.update(false, false);
  return normal;
}

/**
 * Plano do mar em coordenadas locais (centro na origem, como o CreateGround):
 * colunas a cada 4 m (8 m nos perfis leves) e linhas a partir da praia com
 * espaçamento crescente (2 m → ~40 m). UV de 0 a 1, como o plano original.
 */
function seaGrid(kit: OrlaKit, W: number, D: number): Mesh {
  const colStep = kit.high ? 4 : 8;
  const cols = Math.round(W / colStep);
  const zs: number[] = [0];
  let step = kit.high ? 2 : 3;
  while (zs[zs.length - 1]! < D) {
    zs.push(Math.min(D, zs[zs.length - 1]! + step));
    step = Math.min(40, step * 1.035);
  }
  const positions: number[] = [];
  const uvs: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];
  for (let r = 0; r < zs.length; r++) {
    // a linha 0 é a da praia (borda +Z do plano)
    const z = D / 2 - zs[r]!;
    for (let c = 0; c <= cols; c++) {
      const x = -W / 2 + (c / cols) * W;
      positions.push(x, 0, z);
      normals.push(0, 1, 0);
      uvs.push(c / cols, 1 - zs[r]! / D);
    }
  }
  const row = cols + 1;
  for (let r = 0; r < zs.length - 1; r++) {
    for (let c = 0; c < cols; c++) {
      const a = r * row + c;
      const b = a + row;
      // mesma ordem de vértices do CreateGround (face para cima)
      indices.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  const vd = new VertexData();
  vd.positions = positions;
  vd.normals = normals;
  vd.uvs = uvs;
  vd.indices = indices;
  const m = new Mesh("mar", kit.scene);
  vd.applyToMesh(m);
  return m;
}
