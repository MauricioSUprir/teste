// Prepara os personagens para a web a partir dos pacotes CC0 da Quaternius:
//   - corpos (masculino e feminino) com esqueleto: texturas 1024 px em WebP,
//     malha compactada (KHR_mesh_quantization);
//   - penteados, barba e sobrancelhas (malhas estáticas, presas ao osso da
//     cabeça no jogo);
//   - animações: só as usadas pelo jogo, sem o boneco de manequim, com
//     quadros-chave redundantes removidos. O redirecionamento para os corpos
//     é feito no jogo (src/characters/retarget.ts).
//
// Uso:
//   node tools/pipeline/characters.mjs <pasta "Universal Base Characters[Standard]"> <AnimationLibrary_Godot_Standard.glb>
//   ONLY_ANIM=1 node tools/pipeline/characters.mjs - <AnimationLibrary_Godot_Standard.glb>   (só as animações)
// Saída: public/personagens/{homem,mulher,cabelos,animacoes}.glb
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { dedup, prune, quantize, resample, textureCompress, weld, mergeDocuments, unpartition } from "@gltf-transform/functions";
import sharp from "sharp";
import fs from "node:fs";
import path from "node:path";

const [packDir, animGlb] = process.argv.slice(2);
if (!packDir || !animGlb) {
  console.error("uso: node tools/pipeline/characters.mjs <pasta do pacote> <animações .glb>");
  process.exit(1);
}
const OUT = path.resolve("public/personagens");
fs.mkdirSync(OUT, { recursive: true });
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);

/**
 * Lê um .gltf do pacote corrigindo os nomes de textura que não existem no
 * disco (ex.: "T_Hair_1_Normal_png.png"). Mapas de relevo vêm da pasta
 * "Normals Unity - Godot" (convenção OpenGL, a do glTF).
 */
async function readPack(file) {
  const dir = path.dirname(file);
  const json = JSON.parse(fs.readFileSync(file, "utf8"));
  const texDirs = [dir, path.join(packDir, "Base Characters/Textures"), path.join(packDir, "Hairstyles/Origin at 0/glTF (Godot)")];
  const normalDirs = [path.join(packDir, "Base Characters/Textures/Normals Unity - Godot"), path.join(packDir, "Hairstyles/Textures/Normals Unity - Godot")];
  const resources = {};
  for (const b of json.buffers ?? []) resources[b.uri] = new Uint8Array(fs.readFileSync(path.join(dir, decodeURIComponent(b.uri))));
  for (const img of json.images ?? []) {
    const want = decodeURIComponent(img.uri).replace(/_png\.png$/, ".png");
    const dirs = /normal/i.test(want) ? [...normalDirs, ...texDirs] : texDirs;
    const found = dirs.map((d) => path.join(d, want)).find((f) => fs.existsSync(f));
    if (!found) throw new Error(`textura não encontrada: ${img.uri}`);
    resources[img.uri] = new Uint8Array(fs.readFileSync(found));
  }
  return io.readJSON({ json, resources });
}

const webp = (size) =>
  textureCompress({ encoder: sharp, targetFormat: "webp", resize: [size, size], quality: 82 });

async function write(doc, name) {
  await doc.transform(unpartition());
  const file = path.join(OUT, name);
  await io.write(file, doc);
  console.log(`${name}: ${(fs.statSync(file).size / 1024).toFixed(0)} KB`);
}

// ONLY_ANIM=1: refaz só animacoes.glb (sem precisar do pacote dos corpos; use "-" no lugar da pasta)
if (process.env.ONLY_ANIM !== "1") {
// ---- corpos ----
for (const [src, out] of [["Superhero_Male_FullBody", "homem.glb"], ["Superhero_Female_FullBody", "mulher.glb"]]) {
  const doc = await readPack(path.join(packDir, "Base Characters/Godot - UE", `${src}.gltf`));
  // a versão "Light" tem a roupa íntima clara (por cima dela o jogo veste as roupas)
  const light = path.join(packDir, "Base Characters/Textures", src.includes("Female") ? "T_Superhero_Female_Light_BaseColor.png" : "T_Superhero_Male_Ligh.png");
  for (const t of doc.getRoot().listTextures()) {
    if (/Superhero_(Male|Female)(_Dark)?(_BaseColor)?\.png$/i.test(t.getURI()) && fs.existsSync(light)) {
      t.setImage(fs.readFileSync(light));
    }
  }
  // posição fica em float: o jogo gera as roupas a partir dos vértices do corpo
  await doc.transform(dedup(), weld(), webp(1024), quantize({ quantizeNormal: 10, quantizeTexcoord: 12, pattern: /^(NORMAL|TEXCOORD_0)$/ }), prune());
  await write(doc, out);
}

// ---- cabelos, barba e sobrancelhas ----
// Usa a versão "presa ao osso da cabeça" e converte cada malha para o espaço
// local da cabeça (vértice × inversa da pose do osso). No jogo a malha é presa
// ao osso "Head" do corpo, então serve em qualquer corpo e acompanha a cabeça.
{
  const dir = path.join(packDir, "Hairstyles/Rigged to Head Bone/glTF (Godot -Unreal)");
  const files = fs.readdirSync(dir).filter((f) => f.endsWith(".gltf")).sort();
  const docs = [];
  for (const f of files) {
    const doc = await readPack(path.join(dir, f));
    const root = doc.getRoot();
    const skin = root.listSkins()[0];
    const joints = skin.listJoints();
    const head = joints.findIndex((j) => j.getName() === "Head");
    const ibm = skin.getInverseBindMatrices().getElement(head, []);
    const xf = (m, x, y, z, w) => [m[0] * x + m[4] * y + m[8] * z + m[12] * w, m[1] * x + m[5] * y + m[9] * z + m[13] * w, m[2] * x + m[6] * y + m[10] * z + m[14] * w];
    const meshNode = root.listNodes().find((n) => n.getMesh());
    for (const prim of meshNode.getMesh().listPrimitives()) {
      const pos = prim.getAttribute("POSITION");
      const nor = prim.getAttribute("NORMAL");
      for (let i = 0; i < pos.getCount(); i++) {
        const v = pos.getElement(i, []);
        pos.setElement(i, xf(ibm, v[0], v[1], v[2], 1));
        if (nor) {
          const n = nor.getElement(i, []);
          const t = xf(ibm, n[0], n[1], n[2], 0);
          const l = Math.hypot(...t) || 1;
          nor.setElement(i, t.map((c) => c / l));
        }
      }
      for (const a of ["JOINTS_0", "WEIGHTS_0"]) prim.setAttribute(a, null);
    }
    meshNode.setSkin(null);
    const scene = root.listScenes()[0];
    // nó da malha direto na cena, sem o esqueleto do cabelo
    for (const c of scene.listChildren()) scene.removeChild(c);
    meshNode.setTranslation([0, 0, 0]).setRotation([0, 0, 0, 1]).setScale([1, 1, 1]);
    scene.addChild(meshNode);
    skin.dispose();
    for (const n of root.listNodes()) if (n !== meshNode) n.dispose();
    await doc.transform(prune());
    docs.push(doc);
  }
  const main = docs[0];
  for (const d of docs.slice(1)) mergeDocuments(main, d);
  const root = main.getRoot();
  const [scene, ...others] = root.listScenes();
  for (const sc of others) {
    for (const n of sc.listChildren()) scene.addChild(n);
    sc.dispose();
  }
  await main.transform(dedup(), weld(), webp(512), quantize({ quantizeNormal: 10, quantizeTexcoord: 12, pattern: /^(NORMAL|TEXCOORD_0)$/ }), prune());
  await write(main, "cabelos.glb");
}
}

// ---- animações ----
{
  const KEEP = new Set([
    "Idle_Loop", "Idle_Talking_Loop", "Walk_Loop", "Walk_Formal_Loop", "Jog_Fwd_Loop", "Sprint_Loop",
    "Crouch_Idle_Loop", "Crouch_Fwd_Loop", "Jump_Start", "Jump_Loop", "Jump_Land", "Driving_Loop",
    "Sitting_Idle_Loop", "Sitting_Talking_Loop", "Pistol_Idle_Loop", "Pistol_Aim_Neutral", "Pistol_Aim_Up",
    "Pistol_Aim_Down", "Pistol_Shoot", "Pistol_Reload", "Punch_Jab", "Punch_Cross", "Hit_Chest", "Hit_Head",
    "Death01", "Dance_Loop", "Interact", "Roll", "Swim_Idle_Loop", "Swim_Fwd_Loop",
    // praia: levantar da areia (quem estava sentado e leva um susto) e mexer na areia ajoelhado
    "Sitting_Exit", "Fixing_Kneeling",
  ]);
  const doc = await io.read(animGlb);
  const root = doc.getRoot();
  for (const a of root.listAnimations()) if (!KEEP.has(a.getName())) a.dispose();
  // o esqueleto só precisa das rotações (e da posição do quadril/raiz):
  // escala e posição dos outros ossos são constantes da pose de repouso
  let dropped = 0;
  for (const a of root.listAnimations()) {
    for (const ch of a.listChannels()) {
      const name = ch.getTargetNode()?.getName() ?? "";
      const pathKind = ch.getTargetPath();
      if (pathKind === "scale" || (pathKind === "translation" && name !== "DEF-hips" && name !== "root")) {
        ch.getSampler()?.dispose();
        ch.dispose();
        dropped++;
      }
    }
  }
  console.log(`canais removidos (escala/posição constantes): ${dropped}`);
  // sem o manequim: só o esqueleto (nós) e as animações
  for (const n of root.listNodes()) {
    if (n.getMesh()) n.setMesh(null);
    if (n.getSkin()) n.setSkin(null);
  }
  for (const m of root.listMeshes()) m.dispose();
  for (const s of root.listSkins()) s.dispose();
  await doc.transform(resample({ tolerance: 0.001 }), dedup(), prune({ keepLeaves: true, propertyTypes: ["accessor", "animationSampler", "animationChannel", "buffer"] }), prune({ keepLeaves: true }));
  // acessores que ficaram sem dono depois de reamostrar (o prune não os pega)
  let orphans = 0;
  for (const a of root.listAccessors()) {
    if (a.listParents().every((p) => p.propertyType === "Root")) {
      a.dispose();
      orphans++;
    }
  }
  console.log(`animações mantidas: ${root.listAnimations().length}; acessores órfãos removidos: ${orphans}`);
  await write(doc, "animacoes.glb");
  // segunda passada: relê o arquivo e tira acessores sem dono (sobras da reamostragem)
  const again = await io.read(path.join(OUT, "animacoes.glb"));
  const used = new Set(again.getRoot().listAnimations().flatMap((a) => a.listSamplers().flatMap((s) => [s.getInput(), s.getOutput()])));
  let removed = 0;
  for (const a of again.getRoot().listAccessors()) {
    if (!used.has(a)) {
      a.dispose();
      removed++;
    }
  }
  console.log(`acessores sem uso removidos: ${removed}`);
  await write(again, "animacoes.glb");
}
