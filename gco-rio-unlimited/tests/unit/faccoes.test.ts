import { describe, expect, it } from "vitest";
import { createOrlaLayout } from "../../src/world/orla/layout";
import { COMMUNITIES, createFavelaLayout } from "../../src/world/favela/layout";
import { createRegion } from "../../src/world/regiao/regiao";
import { POINT, createFactionPoints, pointFits, pointFootprint, walkPath } from "../../src/world/favela/points";
import {
  FACTIONS,
  FACTION_RULES,
  HOME_FACTION,
  PLAYER_FACTION,
  type RivalWatch,
  freshWatch,
  loadFactions,
  pointLoot,
  provokeWatch,
  shouldRetake,
  stepWatch,
  territory,
  territoryLine,
} from "../../src/city/factionRules";

const layout = createOrlaLayout(2026);
// o relevo em volta é o da região (com as estradas), como no jogo
const fav = createFavelaLayout(layout, createRegion(layout).height);
const points = createFactionPoints(fav);

/** Lugares da história no Morro do Sabiá (capítulo 1): a entrada do meio e a laje do Bigode. */
const STORY_SPOTS = [
  { x: -310, z: 198 },
  { x: -446, z: 222 },
];

describe("facções: pontos nas comunidades", () => {
  it("três pontos em cada comunidade, sempre os mesmos", () => {
    const n = COMMUNITIES.length;
    expect(n).toBe(4);
    expect(points).toHaveLength(3 * n);
    for (let si = 0; si < n; si++) expect(points.filter((p) => p.side === si)).toHaveLength(3);
    expect(createFactionPoints(fav)).toEqual(points);
    expect(new Set(points.map((p) => p.id)).size).toBe(3 * n);
    expect(new Set(points.map((p) => p.name)).size).toBe(3 * n);
    // os das comunidades da cidade não mudaram de lugar (o salvamento e a história dependem deles)
    expect(points.slice(0, 6).map((p) => [p.id, Math.round(p.x * 10) / 10, Math.round(p.z * 10) / 10])).toEqual([
      ["ponto-0-0", -323.5, 271.6],
      ["ponto-0-1", -390.3, 171.2],
      ["ponto-0-2", -453.3, 291],
      ["ponto-1-0", 323, 197.6],
      ["ponto-1-1", 400, 294.9],
      ["ponto-1-2", 440.3, 175.8],
    ]);
    for (const p of points) expect(p.name.startsWith("Ponto ")).toBe(true);
  });

  it("cada ponto fica dentro da sua comunidade, num caminho largo (entrada ou rua)", () => {
    for (const p of points) {
      expect(fav.which(p.x, p.z)).toBe(p.side);
      expect(Math.sign(p.x)).toBe(fav.sides[p.side]!.side);
      const path = fav.sides[p.side]!.paths[p.path]!;
      expect(["entrada", "rua"]).toContain(path.kind);
      expect(p.y).toBeCloseTo(fav.surface(p.x, p.z), 5);
    }
  });

  it("tudo do ponto cabe no próprio caminho: sem tampar beco, sem casa em cima", () => {
    for (const p of points) {
      expect(pointFits(fav, p)).toBe(true);
      for (const f of pointFootprint(p)) {
        const at = fav.pathAt(f.x, f.z, 0.05);
        expect(at?.path).toBe(p.path);
        expect(fav.houseAt(f.x, f.z, 0)).toBe(false);
      }
    }
  });

  it("o ponto ocupa só uma beira: sobra largura para passar de carro", () => {
    for (const p of points) {
      const path = fav.sides[p.side]!.paths[p.path]!;
      const free = path.width - POINT.depth - POINT.wallInset;
      expect(free).toBeGreaterThanOrEqual(4.2);
      // a mureta fica encostada na beira (do eixo até ela, quase a meia largura)
      const d = Math.hypot(p.wall.x - p.x, p.wall.z - p.z);
      expect(d).toBeGreaterThan(path.width / 2 - 0.6);
      expect(d).toBeLessThan(path.width / 2);
    }
  });

  it("três membros em cada ponto, no piso do caminho, e o olheiro mais para baixo", () => {
    for (const p of points) {
      expect(p.posts).toHaveLength(3);
      expect(p.posts.filter((m) => m.lookout)).toHaveLength(1);
      for (const m of p.posts) {
        expect(fav.pathAt(m.x, m.z, 0)).not.toBeNull();
        expect(Math.hypot(m.x - p.x, m.z - p.z)).toBeLessThan(10);
      }
      const look = p.posts.find((m) => m.lookout)!;
      const others = p.posts.filter((m) => !m.lookout);
      // o olheiro fica onde o piso é mais baixo (de onde sobe quem chega)
      for (const o of others) expect(fav.surface(look.x, look.z)).toBeLessThan(fav.surface(o.x, o.z) + 0.05);
      // e os membros não ficam um em cima do outro
      for (let i = 0; i < 3; i++) for (let k = i + 1; k < 3; k++) expect(Math.hypot(p.posts[i]!.x - p.posts[k]!.x, p.posts[i]!.z - p.posts[k]!.z)).toBeGreaterThan(1.2);
    }
  });

  it("pontos espaçados e longe dos lugares da história", () => {
    for (let i = 0; i < points.length; i++) {
      for (let k = i + 1; k < points.length; k++) expect(Math.hypot(points[i]!.x - points[k]!.x, points[i]!.z - points[k]!.z)).toBeGreaterThanOrEqual(POINT.minGap);
      for (const s of STORY_SPOTS) expect(Math.hypot(points[i]!.x - s.x, points[i]!.z - s.z)).toBeGreaterThan(40);
    }
  });

  it("percorrer o caminho dá pontos em cima do eixo, com direção unitária", () => {
    const path = fav.sides[0]!.paths[0]!;
    const w = walkPath(path);
    expect(w.length).toBeGreaterThan(200);
    for (const s of [0, 30, 100, w.length]) {
      const q = w.at(s);
      expect(Math.hypot(q.tx, q.tz)).toBeCloseTo(1, 5);
      expect(fav.pathAt(q.x, q.z, 0.01)).not.toBeNull();
    }
  });
});

describe("facções: regras", () => {
  const R = FACTION_RULES;
  const base = { onFoot: true, armed: false, seen: true, carSpeed: 0, rival: true, dt: 0.1 };
  const run = (s: RivalWatch, dist: number, secs: number, extra: Partial<typeof base> = {}) => {
    let st = s;
    let warns = 0;
    let fires = 0;
    for (let t = 0; t < secs; t += 0.1) {
      const r = stepWatch(st, { ...base, ...extra, dist });
      st = r.s;
      if (r.warn) warns++;
      if (r.fire) fires++;
    }
    return { s: st, warns, fires };
  };

  it("três facções fictícias: os Tubarões aliados no Sabiá, os Carcarás na Pedra Alta e no Sino, as Jararacas no Guindaste", () => {
    expect(HOME_FACTION).toEqual(["tubaroes", "carcaras", "jararacas", "carcaras"]);
    expect(HOME_FACTION).toHaveLength(COMMUNITIES.length);
    expect(FACTIONS.tubaroes.relation).toBe("aliada");
    expect(FACTIONS.carcaras.relation).toBe("rival");
    expect(FACTIONS.jararacas.relation).toBe("rival");
    expect(PLAYER_FACTION).toBe("tubaroes");
    const css = Object.values(FACTIONS).map((f) => f.css);
    expect(new Set(css).size).toBe(css.length);
    // cada facção com as suas falas (o aviso dos Carcarás fala de Carcará, o das Jararacas não)
    for (const f of Object.values(FACTIONS)) expect(f.lines.length).toBeGreaterThanOrEqual(3);
    expect(FACTIONS.jararacas.lines.some((l) => l.includes("Carcará"))).toBe(false);
    expect(FACTIONS.jararacas.the).toBe("as Jararacas");
  });

  it("rival: avisa uma vez quando o jogador chega a pé", () => {
    const r = run(freshWatch(), R.warn - 2, 1);
    expect(r.warns).toBe(1);
    expect(r.s.aggro).toBe(false);
    // ficou na distância do aviso, sem chegar perto demais: não atiram
    expect(run(freshWatch(), R.close + 4, 20).fires).toBe(0);
  });

  it("rival: perto demais por alguns segundos, abrem fogo", () => {
    const early = run(freshWatch(), R.close - 2, R.closeTime - 0.6);
    expect(early.s.aggro).toBe(false);
    const late = run(freshWatch(), R.close - 2, R.closeTime + 0.3);
    expect(late.s.aggro).toBe(true);
    expect(late.fires).toBe(1);
  });

  it("rival: arma na mão à vista deles, abrem fogo na hora", () => {
    expect(run(freshWatch(), R.armed - 3, 0.1, { armed: true }).s.aggro).toBe(true);
    // fora de vista não conta
    expect(run(freshWatch(), R.armed - 3, 2, { armed: true, seen: false }).s.aggro).toBe(false);
    // longe também não
    expect(run(freshWatch(), R.armed + 5, 2, { armed: true }).s.aggro).toBe(false);
  });

  it("rival: de carro andando passa; parado na boca do ponto, vira alvo", () => {
    expect(run(freshWatch(), 6, 8, { onFoot: false, carSpeed: 10 }).s.aggro).toBe(false);
    expect(run(freshWatch(), 6, R.closeTime + 0.5, { onFoot: false, carSpeed: 0 }).s.aggro).toBe(true);
    // de carro não tem aviso falado
    expect(run(freshWatch(), 6, 2, { onFoot: false, carSpeed: 10 }).warns).toBe(0);
  });

  it("aliado: nunca abre fogo sozinho, só depois de atacado", () => {
    const a = run(freshWatch(), 3, 30, { rival: false, armed: true });
    expect(a.s.aggro).toBe(false);
    expect(a.warns).toBe(0);
    expect(provokeWatch(freshWatch()).aggro).toBe(true);
  });

  it("a raiva passa sem ver o jogador por um tempo (ou com ele longe), e o aviso volta", () => {
    const angry = provokeWatch(freshWatch());
    expect(run(angry, 30, R.calmAfter - 1, { seen: false }).s.aggro).toBe(true);
    expect(run(angry, 30, R.calmAfter + 0.5, { seen: false }).s.aggro).toBe(false);
    expect(run(angry, R.spawnOut + 5, 0.2).s.aggro).toBe(false);
    // vendo o jogador, a raiva continua
    expect(run(angry, 30, R.calmAfter * 2).s.aggro).toBe(true);
    // calmo de novo: chegou perto, avisam outra vez
    const calm = run(angry, R.spawnOut + 5, 0.2).s;
    expect(run(calm, R.warn - 1, 0.5).warns).toBe(1);
  });

  it("caixa do ponto entre R$ 600 e R$ 1.200, mudando a cada tomada", () => {
    const seen = new Set<number>();
    for (let i = 0; i < 6; i++) {
      for (let t = 0; t < 6; t++) {
        const v = pointLoot(i, t);
        expect(v).toBeGreaterThanOrEqual(600);
        expect(v).toBeLessThanOrEqual(1200);
        expect(v % 100).toBe(0);
        seen.add(v);
      }
      expect(pointLoot(i, 0)).not.toBe(pointLoot(i, 1));
    }
    expect(seen.size).toBeGreaterThanOrEqual(5);
  });

  it("território: de quem é a comunidade, ou em disputa", () => {
    expect(territory(["carcaras", "carcaras", "carcaras"])).toBe("carcaras");
    expect(territory(["carcaras", "tubaroes", "carcaras"])).toBe("disputa");
    expect(territory([])).toBeNull();
    expect(territoryLine("Comunidade da Pedra Alta", "carcaras")).toBe("Comunidade da Pedra Alta · área dos Carcarás (rivais)");
    expect(territoryLine("Morro do Sabiá", "tubaroes")).toBe("Morro do Sabiá · área dos Tubarões (aliados)");
    expect(territoryLine("Comunidade da Pedra Alta", "disputa")).toBe("Comunidade da Pedra Alta · área em disputa entre os Tubarões e os Carcarás");
    expect(territoryLine("Morro do Guindaste", "jararacas")).toBe("Morro do Guindaste · área das Jararacas (rivais)");
    expect(territoryLine("Morro do Guindaste", "disputa", "jararacas")).toBe("Morro do Guindaste · área em disputa entre os Tubarões e as Jararacas");
  });

  it("retomada: só depois do tempo, com o jogador longe, e só de ponto que mudou de dono", () => {
    const t = 1000;
    expect(shouldRetake("tubaroes", "carcaras", t, t + R.retakeAfter - 1, 500)).toBe(false);
    expect(shouldRetake("tubaroes", "carcaras", t, t + R.retakeAfter, R.retakeFar - 1)).toBe(false);
    expect(shouldRetake("tubaroes", "carcaras", t, t + R.retakeAfter, R.retakeFar)).toBe(true);
    expect(shouldRetake("carcaras", "carcaras", t, t + 1e6, 1e4)).toBe(false);
  });

  it("salvamento: aceita só pontos que existem e valores válidos", () => {
    const ids = ["ponto-1-0", "ponto-1-1", "ponto-2-0"];
    expect(loadFactions(null, ids)).toEqual({ owners: {}, takenAt: {}, times: {}, clock: 0 });
    const s = loadFactions(
      {
        owners: { "ponto-1-0": "tubaroes", "ponto-1-1": "policia", "ponto-2-0": "jararacas", velho: "tubaroes" },
        takenAt: { "ponto-1-0": 5000, "ponto-1-1": -3 },
        times: { "ponto-1-0": 2.7 },
        clock: 1200,
      },
      ids,
    );
    expect(s.owners).toEqual({ "ponto-1-0": "tubaroes", "ponto-2-0": "jararacas" });
    // tomado "no futuro" (relógio voltou): fica no relógio salvo
    expect(s.takenAt).toEqual({ "ponto-1-0": 1200 });
    expect(s.times).toEqual({ "ponto-1-0": 2 });
    expect(s.clock).toBe(1200);
    expect(loadFactions({ clock: "x", owners: 3 }, ids).clock).toBe(0);
  });
});
