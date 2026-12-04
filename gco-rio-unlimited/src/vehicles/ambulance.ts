import { Color3 } from "@babylonjs/core/Maths/math.color";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import { CreatePlane } from "@babylonjs/core/Meshes/Builders/planeBuilder";
import { CreateRibbon } from "@babylonjs/core/Meshes/Builders/ribbonBuilder";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { DynamicTexture } from "@babylonjs/core/Materials/Textures/dynamicTexture";
import type { Scene } from "@babylonjs/core/scene";
import { FONT_DISPLAY } from "../ui/fonts";
import { plan } from "./carModel";
import { profileAt } from "./specs";
import type { Vehicle } from "./Vehicle";

/** Branco da ambulância (a lataria inteira). */
export const AMBULANCE_WHITE: readonly [number, number, number] = [0.94, 0.95, 0.93];

/** Giroflex de uma ambulância: as lâmpadas que acendem e apagam. */
export interface AmbulanceLights {
  /** Lâmpadas do grupo A (vermelhas na frente, vermelha de trás à esquerda). */
  a: Mesh[];
  /** Lâmpadas do grupo B (brancas na frente, vermelha de trás à direita). */
  b: Mesh[];
}

/**
 * Pintura da ambulância "Socorro" (v0.16.0): faixa vermelha na cintura, faixa
 * fina em cima, a palavra AMBULÂNCIA dos dois lados do baú e giroflex
 * vermelho e branco no teto da cabine e nos cantos de trás. Sem emblemas de
 * verdade (nada de cruz vermelha nem siglas de serviço real).
 */
export class AmbulanceLivery {
  private readonly mats: { red: PBRMaterial; lens: PBRMaterial; lampRed: StandardMaterial; lampWhite: StandardMaterial; word: StandardMaterial; bar: PBRMaterial };

  constructor(private readonly scene: Scene) {
    const pbr = (name: string, hex: string, rough: number, metal = 0, twoSided = false) => {
      const m = new PBRMaterial(name, scene);
      if (twoSided) {
        m.backFaceCulling = false;
        m.twoSidedLighting = true;
      }
      m.albedoColor = Color3.FromHexString(hex);
      m.roughness = rough;
      m.metallic = metal;
      return m;
    };
    const lamp = (name: string, c: Color3) => {
      const m = new StandardMaterial(name, scene);
      m.disableLighting = true;
      m.emissiveColor = c;
      return m;
    };
    const tex = new DynamicTexture("ambulancia-texto", { width: 1024, height: 160 }, scene, true);
    const g = tex.getContext() as CanvasRenderingContext2D;
    g.clearRect(0, 0, 1024, 160);
    g.fillStyle = "#c4161c";
    g.font = `900 132px ${FONT_DISPLAY}`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText("AMBULÂNCIA", 512, 86, 1000);
    tex.hasAlpha = true;
    tex.update();
    const word = new StandardMaterial("ambulancia-palavra", scene);
    word.diffuseTexture = tex;
    word.useAlphaFromDiffuseTexture = true;
    word.backFaceCulling = false;
    this.mats = {
      red: pbr("ambulancia-faixa", "#C4161C", 0.4, 0.1, true),
      lens: pbr("ambulancia-lente", "#8a8f96", 0.25, 0.3),
      bar: pbr("ambulancia-barra", "#1a1c20", 0.45),
      lampRed: lamp("ambulancia-luz-vermelha", new Color3(1, 0.06, 0.04)),
      lampWhite: lamp("ambulancia-luz-branca", new Color3(1, 0.97, 0.9)),
      word,
    };
  }

  /** Pinta o veículo (a van "Socorro") e devolve as lâmpadas do giroflex. */
  apply(v: Vehicle): AmbulanceLights {
    const s = v.spec;
    if (s.kind !== "car") throw new Error("a ambulância é sempre a van");
    const L = s.length;
    const z = (t: number) => -L / 2 + t * L;
    const belt = profileAt(s.profile.belt, 0.4);
    const roofT = s.profile.roofPanel[1] - 0.06;
    const roof = profileAt(s.profile.roof, roofT);
    const rearRoof = profileAt(s.profile.roof, 0.08);
    const scene = this.scene;
    const part = (name: string, w: number, h: number, d: number, x: number, y: number, zz: number, m: PBRMaterial | StandardMaterial) => {
      const b = CreateBox(name, { width: w, height: h, depth: d }, scene);
      b.parent = v.root;
      b.position.set(x, y, zz);
      b.material = m;
      b.isPickable = false;
      return b;
    };
    // faixas vermelhas seguindo a lataria (a van é arredondada nas pontas):
    // larga na cintura, de ponta a ponta, e fina perto do teto, só no baú
    const tumble = s.tumble ?? 0.3;
    const halfW = (t: number) => (s.width / 2) * plan(t);
    /** Meia largura da lataria em t na altura y (mesma conta do carModel: carroceria e habitáculo). */
    const sideX = (t: number, y: number) => {
      const yb = profileAt(s.profile.belt, t) - 0.012;
      if (y < yb - 0.1) return halfW(t);
      const yt = Math.max(yb + 0.004, profileAt(s.profile.roof, t));
      const h = yt - yb;
      const wb = Math.max(0.2, halfW(t) - 0.06);
      const wt = Math.max(0.2, wb - h * tumble);
      const rc = Math.min(0.11, h / 2, wt * 0.4);
      const top = wt + rc * 0.3;
      const win = s.windows;
      const yw = win ? Math.min(yb + win.height, yt - rc - 0.002) : yb;
      const xw = wb - (yw - yb) * tumble;
      if (y <= yw) return wb - Math.max(0, y - yb) * tumble;
      return xw + (top - xw) * Math.min(1, (y - yw) / Math.max(1e-3, yt - rc - yw));
    };
    const strip = (name: string, side: number, t0: number, t1: number, y0: number, y1: number) => {
      const paths: Vector3[][] = [[], []];
      for (let i = 0; i <= 24; i++) {
        const t = t0 + ((t1 - t0) * i) / 24;
        paths[0]!.push(new Vector3(side * (sideX(t, y0) + 0.006), y0, z(t)));
        paths[1]!.push(new Vector3(side * (sideX(t, y1) + 0.006), y1, z(t)));
      }
      const r = CreateRibbon(name, { pathArray: paths }, scene);
      r.parent = v.root;
      r.material = this.mats.red;
      r.isPickable = false;
      return r;
    };
    const yTop = profileAt(s.profile.roof, 0.3) - 0.28;
    for (const side of [-1, 1]) {
      strip("ambulancia-faixa", side, 0.03, 0.93, belt - 0.4, belt - 0.16);
      strip("ambulancia-faixa-alta", side, 0.05, 0.64, yTop - 0.045, yTop + 0.045);
      // a palavra no baú, entre a cintura e a faixa de cima (onde a lateral é reta);
      // a frente do plano olha para fora dos dois lados (a palavra lê certo nos dois)
      const wy = belt + 0.42;
      const w = CreatePlane("ambulancia-nome", { width: 2.0, height: 0.32 }, scene);
      w.parent = v.root;
      w.position.set(side * (sideX(0.4, wy) + 0.012), wy, z(0.4));
      w.rotation.y = (-side * Math.PI) / 2;
      w.material = this.mats.word;
      w.isPickable = false;
    }
    // barra do giroflex no teto da cabine: lentes apagadas embaixo, lâmpadas acesas por cima
    part("ambulancia-barra", 1.3, 0.08, 0.3, 0, roof + 0.04, z(roofT), this.mats.bar);
    const a: Mesh[] = [];
    const b: Mesh[] = [];
    const lamps: Array<[number, Mesh[], StandardMaterial]> = [
      [-0.45, a, this.mats.lampRed],
      [-0.15, b, this.mats.lampWhite],
      [0.15, a, this.mats.lampWhite],
      [0.45, b, this.mats.lampRed],
    ];
    for (const [x, group, m] of lamps) {
      part("ambulancia-lente", 0.27, 0.1, 0.24, x, roof + 0.13, z(roofT), this.mats.lens);
      group.push(part("ambulancia-luz", 0.28, 0.11, 0.25, x, roof + 0.13, z(roofT), m));
    }
    // luzes vermelhas nos cantos de cima da traseira
    for (const side of [-1, 1]) {
      const x = side * (sideX(0.03, rearRoof - 0.1) - 0.14);
      part("ambulancia-lente", 0.2, 0.12, 0.08, x, rearRoof - 0.1, z(0.02) + 0.02, this.mats.lens);
      (side < 0 ? a : b).push(part("ambulancia-luz", 0.21, 0.13, 0.09, x, rearRoof - 0.1, z(0.02) + 0.01, this.mats.lampRed));
    }
    setAmbulanceLights({ a, b }, "off");
    return { a, b };
  }
}

/** Liga, desliga ou alterna o giroflex: "off" apaga tudo; "a"/"b" acende um dos grupos. */
export function setAmbulanceLights(l: AmbulanceLights, phase: "off" | "a" | "b"): void {
  for (const m of l.a) m.isVisible = phase === "a";
  for (const m of l.b) m.isVisible = phase === "b";
}

/** Fase do giroflex no tempo t (s): pisca duplo, 2,5 vezes por segundo cada lado. */
export function ambulancePhase(t: number): "a" | "b" | "off" {
  const k = (t * 5) % 2;
  const f = k % 1;
  if (f > 0.75) return "off";
  return k < 1 ? "a" : "b";
}
