import { ShaderStore } from "@babylonjs/core/Engines/shaderStore";
// carregados aqui (e não sob demanda pelo Babylon) para poder ajustar os shaders antes do primeiro uso
import "@babylonjs/core/Shaders/screenSpaceReflection2.fragment";
import "@babylonjs/core/Shaders/screenSpaceReflection2Blur.fragment";
import "@babylonjs/core/Shaders/screenSpaceReflection2BlurCombiner.fragment";

const MARK = "/*gco*/";
/** Distância máxima (m) em que o chão molhado ainda recebe reflexo em tela. */
export const SSR_MAX_RANGE = 160;

interface Patch {
  key: string;
  anchor: string;
  /** Texto novo; `$` é o trecho original (âncora). */
  replace: string;
}

const PATCHES: Patch[] = [
  {
    // 1) Só o chão reflete: pixels cuja normal não aponta para cima saem sem reflexo,
    // e também os muito distantes (a neblina já esconde; evita riscos no morro ao fundo)
    // e os sem nada no buffer de geometria (normal zerada: só há algo transparente ali,
    // como a água rasa; sem este teste o reflexo saía preto).
    // As normais do buffer de geometria estão no espaço da câmera: "cima" vem da matriz view.
    key: "screenSpaceReflection2PixelShader",
    anchor: "vec3 csPosition=computeViewPosFromUVDepth(vUV,depth,projection,invProjectionMatrix);",
    replace:
      `$${MARK}if(length(csNormal)<0.5||length(csPosition)>${SSR_MAX_RANGE.toFixed(1)}||dot(normalize(csNormal),normalize((view*vec4(0.0,1.0,0.0,0.0)).xyz))<0.6){\n` +
      "#ifdef SSR_USE_BLUR\ngl_FragColor=vec4(0.);\n#else\ngl_FragColor=colorFull;\n#endif\nreturn;}\n",
  },
  {
    // 2) Desfoque: amostras vazias (sem reflexo) não entram na média. Sem isso,
    // a borda do reflexo escurece onde encosta numa parede ou no céu.
    key: "screenSpaceReflection2BlurPixelShader",
    anchor: "accumulator+=TEXTUREFUNC(textureSampler,offsetUV,0.0)*coefficient;denominator+=coefficient;",
    replace:
      `${MARK}vec4 gcoS=TEXTUREFUNC(textureSampler,offsetUV,0.0);float gcoK=step(1e-6,dot(gcoS,vec4(1.0)))*coefficient;` +
      "accumulator+=gcoS*gcoK;denominator+=gcoK;",
  },
  {
    // 3) Composição: onde não há reflexo, a imagem fica intacta (não mistura preto).
    key: "screenSpaceReflection2BlurCombinerPixelShader",
    anchor: "vec3 SSR=texture2D(textureSampler,vUV).rgb;vec4 color=texture2D(mainSampler,vUV);",
    replace: `$${MARK}if(dot(texture2D(textureSampler,vUV),vec4(1.0))<1e-5){gl_FragColor=color;return;}`,
  },
];

/**
 * Ajustes nos shaders de reflexo em tela do Babylon (SSR), para refletir só o
 * chão molhado. O Babylon calcula reflexo em toda superfície (todo material
 * tem F0 = 0,04), o que gasta processamento em paredes e morros e deixava um
 * contorno escuro nas bordas contra o céu.
 *
 * Tudo ou nada: se algum shader do Babylon mudou e um ajuste não encaixa,
 * nada é alterado e devolve falso (os reflexos ficam desligados, em vez de
 * aparecerem com defeito).
 */
export function patchSsrFloorOnly(): boolean {
  const store = ShaderStore.ShadersStore;
  const out: Array<[string, string]> = [];
  for (const p of PATCHES) {
    const src = store[p.key];
    if (!src) return false;
    if (src.includes(MARK)) continue;
    const at = src.indexOf(p.anchor);
    if (at < 0 || src.indexOf(p.anchor, at + 1) >= 0) return false;
    out.push([p.key, src.slice(0, at) + p.replace.replace("$", p.anchor) + src.slice(at + p.anchor.length)]);
  }
  for (const [k, v] of out) store[k] = v;
  return true;
}
