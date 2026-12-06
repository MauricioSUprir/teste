import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { describe, expect, it } from "vitest";
import { ACCESSORY_KINDS, HATS, buildAccessories, measureFrame } from "../../src/characters/accessories";
import { BUILDS, type Build, deformBody, forwardOf, regionOffset } from "../../src/characters/build";
import { GARMENT_KINDS, SHAPED_KINDS, buildGarments, inGarment } from "../../src/characters/garments";
import { randomLook } from "../../src/characters/looks";
import { GeoBuilder, dominantBones, toLocal, windingOf } from "../../src/characters/shapes";
import { STYLE_BODIES, STYLE_IDS, STYLE_NAMES, STYLE_WEIGHTS, type StyleId, styledLook } from "../../src/characters/styles";
import { createRng } from "../../src/core/math";
import { loadGlbBody } from "./helpers/glb";

const BODIES = { m: loadGlbBody("public/personagens/homem.glb"), f: loadGlbBody("public/personagens/mulher.glb") };
const joints = (b: "m" | "f") => {
  const m = new Map<string, Vector3>();
  for (const [k, v] of BODIES[b].joints) m.set(k, new Vector3(v.x, v.y, v.z));
  return m;
};

/** Corpo, roupas e medidas de um biotipo (o mesmo caminho do jogo, sem cena). */
function variant(b: "m" | "f", build: Build) {
  const src = BODIES[b];
  const j = joints(b);
  const fwd = forwardOf(j);
  const pos = deformBody(src.body, build, j, fwd, b === "f");
  const body = { ...src.body, pos };
  const dom = dominantBones(body);
  const wind = windingOf(src.body);
  const garments = buildGarments(body, dom, j, wind);
  const frame = measureFrame({ body, dominant: dom, joints: j, wind, eyes: src.eyes, brows: src.brows });
  return { body, dom, j, fwd, wind, garments, frame };
}
const V = {
  m: Object.fromEntries(BUILDS.map((k) => [k, variant("m", k)])) as Record<Build, ReturnType<typeof variant>>,
  f: Object.fromEntries(BUILDS.map((k) => [k, variant("f", k)])) as Record<Build, ReturnType<typeof variant>>,
};

/** Confere pesos (somam 1, ossos existem) e o sentido dos triângulos (igual ao do corpo). */
function checkMesh(vd: { positions: ArrayLike<number> | null; normals: ArrayLike<number> | null; indices: ArrayLike<number> | null; matricesIndices: ArrayLike<number> | null; matricesWeights: ArrayLike<number> | null }, bones: number, wind: number) {
  const P = vd.positions!;
  const N = vd.normals!;
  const I = vd.indices!;
  const nv = P.length / 3;
  expect(I.length).toBeGreaterThan(0);
  for (let i = 0; i < nv; i++) {
    let s = 0;
    for (let k = 0; k < 4; k++) {
      s += vd.matricesWeights![i * 4 + k]!;
      expect(vd.matricesIndices![i * 4 + k]!).toBeLessThan(bones);
    }
    expect(s).toBeCloseTo(1, 3);
  }
  let agree = 0;
  let total = 0;
  for (let f = 0; f < I.length; f += 3) {
    const [a, b, c] = [I[f]!, I[f + 1]!, I[f + 2]!];
    const u = [P[b * 3]! - P[a * 3]!, P[b * 3 + 1]! - P[a * 3 + 1]!, P[b * 3 + 2]! - P[a * 3 + 2]!];
    const v = [P[c * 3]! - P[a * 3]!, P[c * 3 + 1]! - P[a * 3 + 1]!, P[c * 3 + 2]! - P[a * 3 + 2]!];
    const g = [u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!];
    const n = [N[a * 3]! + N[b * 3]! + N[c * 3]!, N[a * 3 + 1]! + N[b * 3 + 1]! + N[c * 3 + 1]!, N[a * 3 + 2]! + N[b * 3 + 2]! + N[c * 3 + 2]!];
    const d = g[0]! * n[0]! + g[1]! * n[1]! + g[2]! * n[2]!;
    if (Math.abs(d) < 1e-12) continue;
    total++;
    if (Math.sign(d) === wind) agree++;
  }
  expect(agree / total).toBeGreaterThan(0.97);
}

describe("15 estilos de gente (v0.18.0)", () => {
  it("são 15 estilos, cada um com nome, corpos e lugar onde aparece", () => {
    expect(STYLE_IDS.length).toBe(15);
    expect(new Set(STYLE_IDS).size).toBe(15);
    const placed = new Set<StyleId>();
    for (const w of Object.values(STYLE_WEIGHTS)) for (const k of Object.keys(w)) placed.add(k as StyleId);
    for (const s of STYLE_IDS) {
      expect(STYLE_NAMES[s].length).toBeGreaterThan(2);
      expect(STYLE_BODIES[s].length).toBeGreaterThan(0);
      expect(placed.has(s)).toBe(true);
    }
  });

  it("cada estilo monta aparências válidas e com a cara dele", () => {
    for (const s of STYLE_IDS) {
      for (const body of STYLE_BODIES[s]) {
        for (let seed = 1; seed <= 40; seed++) {
          const l = styledLook(createRng(seed * 13 + s.length), s, body);
          expect(l.style).toBe(s);
          expect(l.body).toBe(body);
          for (const g of [l.top, l.bottom, ...(l.layers ?? []).map((q) => q.kind)]) if (g) expect(GARMENT_KINDS).toContain(g);
          for (const a of l.acc ?? []) expect(ACCESSORY_KINDS).toContain(a.kind);
          expect(BUILDS).toContain(l.build);
          for (const c of [l.topColor, l.bottomColor, l.shoeColor, ...(l.layers ?? []).map((q) => q.color), ...(l.acc ?? []).map((q) => q.color)]) for (const x of c) {
            expect(x).toBeGreaterThanOrEqual(0);
            expect(x).toBeLessThanOrEqual(1.3);
          }
          expect(l.height).toBeGreaterThan(0.85);
          expect(l.height).toBeLessThan(1.05);
          // no máximo um chapéu por cabeça e um par de óculos
          expect((l.acc ?? []).filter((a) => HATS.has(a.kind)).length).toBeLessThanOrEqual(1);
          expect((l.acc ?? []).filter((a) => a.kind.startsWith("oculos")).length).toBeLessThanOrEqual(1);
          const acc = new Set((l.acc ?? []).map((a) => a.kind));
          const layers = new Set((l.layers ?? []).map((a) => a.kind));
          if (s === "policia") expect(acc.has("quepe") && layers.has("colete") && l.shoeKind === "bota").toBe(true);
          if (s === "operario") expect(acc.has("faixa") && layers.has("colete") && l.shoeKind === "bota").toBe(true);
          if (s === "executivo") expect(layers.has("jaqueta")).toBe(true);
          if (s === "entregador") expect(acc.has("mochila-termica")).toBe(true);
          if (s === "estudante") expect(acc.has("mochila")).toBe(true);
          if (s === "vestido") expect(l.bottom).toBe("vestido");
          if (s === "praia") expect(l.top).toBeNull();
          if (s === "idoso" || s === "idosa") expect(l.hairColor).toBe(4);
        }
      }
    }
  });

  it("na rua aparece de tudo; na praia, roupa de banho; policial e atendente de uniforme", () => {
    const count = (ctx: "rua" | "praia" | "policia" | "atendente") => {
      const c = new Map<string, number>();
      for (let seed = 0; seed < 3000; seed++) {
        const l = randomLook(createRng(9000 + seed * 31), ctx);
        c.set(l.style!, (c.get(l.style!) ?? 0) + 1);
      }
      return c;
    };
    const rua = count("rua");
    for (const s of Object.keys(STYLE_WEIGHTS.rua)) expect(rua.get(s) ?? 0, s).toBeGreaterThan(20);
    expect([...rua.entries()].sort((a, b) => b[1] - a[1])[0]![0]).toBe("casual");
    expect(new Set(count("praia").keys())).toEqual(new Set(["praia", "saida-praia"]));
    expect([...count("policia").keys()]).toEqual(["policia"]);
    expect([...count("atendente").keys()]).toEqual(["atendente"]);
    // biotipos: todos aparecem na rua
    const builds = new Set<string>();
    for (let seed = 0; seed < 300; seed++) builds.add(randomLook(createRng(seed), "rua").build!);
    expect(builds).toEqual(new Set(BUILDS));
  });

  it("o protagonista continua igual (aparência fixa, sem estilo)", () => {
    const l = randomLook(createRng(1), "jogador");
    expect(l).toEqual({ body: "m", skin: 2, hair: "Hair_SimpleParted", hairColor: 0, beard: false, top: "camiseta", bottom: "calca", shoes: true, topColor: [0.0, 0.56, 0.4], bottomColor: [0.12, 0.18, 0.3], shoeColor: [0.95, 0.95, 0.94], height: 0.98 });
  });
});

describe("tipos de corpo", () => {
  it("cabeça, mãos e pés não mudam; o original (forte) não muda nada", () => {
    const j = joints("m");
    const v = { x: 0, y: 1.1, z: 0.1 };
    const n = { x: 0, y: 0, z: 1 };
    for (const b of BUILDS) for (const bone of ["Head", "hand_l", "foot_r", "ball_l", "index_01_l"]) expect(regionOffset(b, bone, v, n, j, [0, 1], false)).toBe(0);
    for (const bone of ["spine_01", "upperarm_l", "thigh_r", "pelvis"]) expect(regionOffset("forte", bone, v, n, j, [0, 1], false)).toBe(0);
    for (const sex of ["m", "f"] as const) {
      const src = BODIES[sex].body.pos;
      const forte = V[sex].forte.body.pos;
      for (let i = 0; i < src.length; i++) expect(forte[i]).toBe(src[i]);
      const dom = dominantBones(BODIES[sex].body);
      for (const b of BUILDS) {
        const pos = V[sex][b].body.pos;
        for (let i = 0; i < dom.length; i++) {
          if (dom[i] !== "Head" && !dom[i]!.startsWith("hand_") && !dom[i]!.startsWith("ball_")) continue;
          // só os vértices presos 100% a esses ossos ficam exatamente no lugar
          if (BODIES[sex].body.mw[i * 4]! < 0.999) continue;
          expect(pos[i * 3]).toBeCloseTo(src[i * 3]!, 6);
          expect(pos[i * 3 + 1]).toBeCloseTo(src[i * 3 + 1]!, 6);
        }
      }
    }
  });

  it("gordo tem barriga na frente; magro tem braços e peito mais finos", () => {
    for (const sex of ["m", "f"] as const) {
      const base = V[sex].forte;
      const front = (pos: ArrayLike<number>, y0: number, y1: number) => {
        let z = -Infinity;
        for (let i = 0; i < pos.length / 3; i++) {
          const y = pos[i * 3 + 1]!;
          if (y < y0 || y > y1 || Math.abs(pos[i * 3]!) > 0.1) continue;
          z = Math.max(z, toLocal(base.frame.basis, pos[i * 3]!, pos[i * 3 + 2]!)[1]);
        }
        return z;
      };
      const pelvis = base.j.get("pelvis")!.y;
      const s2 = base.j.get("spine_02")!.y;
      const belly = (b: Build) => front(V[sex][b].body.pos, pelvis + 0.05, s2);
      expect(belly("gordo") - belly("forte")).toBeGreaterThan(sex === "m" ? 0.06 : 0.04);
      expect(belly("medio")).toBeGreaterThan(belly("forte"));
      // braço: distância média dos vértices do braço até o osso
      const armR = (b: Build) => {
        const pos = V[sex][b].body.pos;
        const ua = base.j.get("upperarm_l")!;
        const la = base.j.get("lowerarm_l")!;
        let s = 0;
        let n = 0;
        for (let i = 0; i < base.dom.length; i++) {
          if (base.dom[i] !== "upperarm_l") continue;
          const p = new Vector3(pos[i * 3]!, pos[i * 3 + 1]!, pos[i * 3 + 2]!);
          const t = Vector3.Dot(p.subtract(ua), la.subtract(ua)) / la.subtract(ua).lengthSquared();
          s += Vector3.Distance(p, ua.add(la.subtract(ua).scale(t)));
          n++;
        }
        return s / n;
      };
      expect(armR("magro")).toBeLessThan(armR("forte") - 0.01);
      expect(armR("gordo")).toBeGreaterThan(armR("forte") + 0.01);
    }
  });
});

describe("roupas novas", () => {
  it("todas as peças saem para os dois corpos e os quatro biotipos, com pesos e faces certas", () => {
    for (const sex of ["m", "f"] as const) {
      for (const b of BUILDS) {
        const v = V[sex][b];
        for (const k of GARMENT_KINDS) {
          const vd = v.garments.get(k)!;
          expect(vd.indices!.length, `${sex} ${b} ${k}`).toBeGreaterThan(SHAPED_KINDS.has(k) ? 300 : 60);
          if (SHAPED_KINDS.has(k)) checkMesh(vd, BODIES[sex].body.bones.length, v.wind);
        }
      }
    }
  });

  it("jaqueta aberta na frente, colete sem manga, bota sobe pela canela, chinelo só na sola", () => {
    const j = joints("m");
    const spine = j.get("spine_02")!;
    const [fx, fz] = forwardOf(j);
    const front = new Vector3(spine.x + fx * 0.12, spine.y, spine.z + fz * 0.12);
    const backP = new Vector3(spine.x - fx * 0.12, spine.y, spine.z - fz * 0.12);
    expect(inGarment("jaqueta", "spine_02", front, j)).toBe(false);
    expect(inGarment("jaqueta", "spine_02", backP, j)).toBe(true);
    expect(inGarment("camiseta", "spine_02", front, j)).toBe(true);
    const arm = j.get("upperarm_l")!;
    expect(inGarment("jaqueta", "upperarm_l", arm, j)).toBe(true);
    expect(inGarment("colete", "upperarm_l", arm, j)).toBe(false);
    const calf = j.get("calf_l")!;
    const foot = j.get("foot_l")!;
    const shin = Vector3.Lerp(calf, foot, 0.7);
    expect(inGarment("bota", "calf_l", shin, j)).toBe(true);
    expect(inGarment("tenis", "calf_l", shin, j)).toBe(false);
    expect(inGarment("chinelo", "foot_l", new Vector3(foot.x, 0.005, foot.z), j)).toBe(true);
    expect(inGarment("chinelo", "foot_l", new Vector3(foot.x, 0.06, foot.z), j)).toBe(false);
    for (const k of SHAPED_KINDS) expect(inGarment(k, "pelvis", j.get("pelvis")!, j)).toBe(false);
  });

  it("saia e vestido envolvem o quadril e as coxas (nada do corpo fura o pano parado)", () => {
    for (const sex of ["m", "f"] as const) {
      for (const b of BUILDS) {
        const v = V[sex][b];
        for (const k of ["saia", "vestido"] as const) {
          const P = v.garments.get(k)!.positions!;
          let top = -Infinity;
          let hem = Infinity;
          for (let i = 1; i < P.length; i += 3) {
            top = Math.max(top, P[i]!);
            hem = Math.min(hem, P[i]!);
          }
          expect(top).toBeGreaterThan(v.j.get("pelvis")!.y + 0.05);
          expect(hem).toBeLessThan(v.j.get("thigh_l")!.y - 0.15);
          // raio do pano por altura e ângulo; o corpo (quadril e coxas) fica por dentro
          const segs = 24;
          const cloth = new Map<string, number>();
          for (let i = 0; i < P.length / 3; i++) {
            const [lx, lz] = toLocal(v.frame.basis, P[i * 3]!, P[i * 3 + 2]!);
            const key = `${Math.round(P[i * 3 + 1]! * 200)}:${Math.floor(((Math.atan2(lz, lx) + Math.PI) / (Math.PI * 2)) * segs) % segs}`;
            cloth.set(key, Math.max(cloth.get(key) ?? 0, Math.hypot(lx, lz)));
          }
          const rings = [...new Set([...cloth.keys()].map((q) => Number(q.split(":")[0])))].sort((a, c) => a - c);
          let worst = 0;
          const pos = v.body.pos;
          for (let i = 0; i < pos.length / 3; i++) {
            const bone = v.dom[i]!;
            if (bone !== "pelvis" && !bone.startsWith("thigh_")) continue;
            const y = pos[i * 3 + 1]! * 200;
            const ring = rings.find((r) => Math.abs(r - y) < 1.5);
            if (ring === undefined || ring / 200 > top - 0.02) continue;
            const [lx, lz] = toLocal(v.frame.basis, pos[i * 3]!, pos[i * 3 + 2]!);
            const s = Math.floor(((Math.atan2(lz, lx) + Math.PI) / (Math.PI * 2)) * segs) % segs;
            const r = cloth.get(`${ring}:${s}`);
            if (r === undefined) continue;
            worst = Math.max(worst, Math.hypot(lx, lz) - r);
          }
          expect(worst, `${sex} ${b} ${k}`).toBeLessThan(0.012);
        }
      }
    }
  });

  it("o avental fica na frente do corpo, do peito até as coxas", () => {
    for (const sex of ["m", "f"] as const) {
      for (const b of BUILDS) {
        const v = V[sex][b];
        const P = v.garments.get("avental")!.positions!;
        let minZ = Infinity;
        let top = -Infinity;
        let low = Infinity;
        for (let i = 0; i < P.length / 3; i++) {
          minZ = Math.min(minZ, toLocal(v.frame.basis, P[i * 3]!, P[i * 3 + 2]!)[1]);
          top = Math.max(top, P[i * 3 + 1]!);
          low = Math.min(low, P[i * 3 + 1]!);
        }
        expect(minZ).toBeGreaterThan(0);
        expect(top).toBeGreaterThan(v.j.get("spine_02")!.y);
        expect(low).toBeLessThan(v.j.get("thigh_l")!.y - 0.1);
      }
    }
  });
});

describe("acessórios", () => {
  const meshOf = (sex: "m" | "f", b: Build, kind: (typeof ACCESSORY_KINDS)[number]) => buildAccessories([{ kind, color: [0.5, 0.5, 0.5] }], V[sex][b].frame);

  it("todos os acessórios saem com pesos certos, cor por vértice e faces para fora", () => {
    for (const sex of ["m", "f"] as const) {
      for (const b of BUILDS) {
        for (const k of ACCESSORY_KINDS) {
          const vd = meshOf(sex, b, k);
          expect(vd.colors!.length / 4, k).toBe(vd.positions!.length / 3);
          checkMesh(vd, BODIES[sex].body.bones.length, V[sex][b].wind);
        }
      }
    }
  });

  it("chapéus contêm a cabeça inteira acima das sobrancelhas", () => {
    for (const sex of ["m", "f"] as const) {
      const v = V[sex].forte;
      const S = v.frame.skull;
      const pos = v.body.pos;
      for (let i = 0; i < v.dom.length; i++) {
        if (v.dom[i] !== "Head") continue;
        const y = pos[i * 3 + 1]!;
        if (y < S.base) continue;
        const [lx, lz] = toLocal(v.frame.basis, pos[i * 3]!, pos[i * 3 + 2]!);
        const q = ((lx - S.lx) / S.rx) ** 2 + ((lz - S.lz) / S.rz) ** 2 + ((y - S.base) / S.ry) ** 2;
        expect(q).toBeLessThan(1.0001);
      }
      // o domo fica perto da cabeça (não vira um capacete de astronauta)
      expect(S.rx).toBeLessThan(0.14);
      expect(S.rz).toBeLessThan(0.16);
      expect(S.ry).toBeLessThan(0.16);
    }
  });

  it("óculos na frente dos olhos; mochila nas costas; bolsa do lado do quadril", () => {
    for (const sex of ["m", "f"] as const) {
      const v = V[sex].forte;
      const B = v.frame.basis;
      const eyes = BODIES[sex].eyes!;
      let eyeFront = -Infinity;
      for (let i = 0; i < eyes.length; i += 3) eyeFront = Math.max(eyeFront, toLocal(B, eyes[i]!, eyes[i + 2]!)[1]);
      const ext = (vd: { positions: ArrayLike<number> | null }) => {
        const P = vd.positions!;
        const r = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity, z0: Infinity, z1: -Infinity };
        for (let i = 0; i < P.length / 3; i++) {
          const [lx, lz] = toLocal(B, P[i * 3]!, P[i * 3 + 2]!);
          r.x0 = Math.min(r.x0, lx);
          r.x1 = Math.max(r.x1, lx);
          r.y0 = Math.min(r.y0, P[i * 3 + 1]!);
          r.y1 = Math.max(r.y1, P[i * 3 + 1]!);
          r.z0 = Math.min(r.z0, lz);
          r.z1 = Math.max(r.z1, lz);
        }
        return r;
      };
      const sun = ext(meshOf(sex, "forte", "oculos-sol"));
      expect(sun.z1).toBeGreaterThan(eyeFront + 0.005);
      expect(Math.abs((sun.y0 + sun.y1) / 2 - v.frame.eyes.y)).toBeLessThan(0.03);
      for (const k of ["mochila", "mochila-termica"] as const) {
        const m = ext(meshOf(sex, "gordo", k));
        expect(m.z0).toBeLessThan(V[sex].gordo.frame.back.z - 0.1);
      }
      const bag = ext(meshOf(sex, "forte", "bolsa"));
      expect(bag.x1).toBeGreaterThan(v.frame.hip.halfW + 0.03);
      // tudo preso a ossos do corpo: nada fica pendurado no chão
      for (const k of ACCESSORY_KINDS) expect(ext(meshOf(sex, "forte", k)).y0, k).toBeGreaterThan(0.7);
    }
  });
});

describe("GeoBuilder", () => {
  it("corrige o sentido do triângulo pela normal e normaliza os pesos", () => {
    for (const wind of [1, -1] as const) {
      const g = new GeoBuilder(wind, false);
      const n = { x: 0, y: 0, z: 1 };
      const a = g.vert({ x: 0, y: 0, z: 0 }, n, [[0, 2]]);
      const b = g.vert({ x: 1, y: 0, z: 0 }, n, [[0, 1], [1, 1]]);
      const c = g.vert({ x: 0, y: 1, z: 0 }, n, [[2, 1]]);
      g.tri(a, b, c);
      g.tri(a, c, b);
      checkMesh(g.toVertexData(), 3, wind);
      expect(g.MW.slice(4, 8)).toEqual([0.5, 0.5, 0, 0]);
    }
    const g = new GeoBuilder(1, true);
    g.box({ x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }, { x: 0, y: 1, z: 0 }, { x: 0, y: 0, z: 1 }, 1, 1, 1, [[0, 1]], [1, 0, 0]);
    expect(g.vertexCount).toBe(24);
    expect(g.I.length).toBe(36);
    expect(g.C.length).toBe(96);
    checkMesh(g.toVertexData(), 1, 1);
  });
});
