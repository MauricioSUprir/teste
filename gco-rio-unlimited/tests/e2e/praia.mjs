// Teste de ponta a ponta da praia maior (v0.23.0): areia mais larga (a beira
// 30 m mais longe) e de ponta a ponta, quiosques novos nas pontas, quadras de
// vôlei e de pelada com gente jogando. Perto de uma quadra a partida começa
// (4 no vôlei, 6 na pelada) e a bola anda; um tiro para o jogo (todo mundo
// foge e a bola cai na areia); longe, os jogadores saem de cena e, na volta,
// começa outro jogo. Também: o chute da pelada (a perna recua e vai para a
// frente) e nenhum boneco sem corpo depois de gente entrar e sair de cena.
// Uso: npm run build && node tests/e2e/praia.mjs
import { chromium } from "playwright";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve("dist");
const OUT = path.resolve("tests/e2e/output");
const PORT = 4384;
fs.mkdirSync(OUT, { recursive: true });
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".wasm": "application/wasm", ".svg": "image/svg+xml" };
const server = http.createServer((req, res) => {
  const url = decodeURIComponent((req.url ?? "/").split("?")[0]);
  const file = path.join(ROOT, url === "/" ? "index.html" : url);
  if (!file.startsWith(ROOT)) return res.writeHead(403).end();
  fs.readFile(file, (err, data) => (err ? res.writeHead(404).end() : (res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] ?? "application/octet-stream" }), res.end(data))));
});
await new Promise((r) => server.listen(PORT, r));
const results = [];
const check = (name, ok, detail = "") => {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASSOU" : "FALHOU"}  ${name}${detail ? `  (${detail})` : ""}`);
};
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 960, height: 540 }, deviceScaleFactor: 1 });
page.setDefaultTimeout(120_000); // CI lento: clique e espera com folga
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => {
  if (m.type() === "error" && !/getBoundingBoxRenderer|getOutlineRenderer/.test(m.text())) errors.push(m.text());
});
const until = (fn, arg, timeout = 180_000) => page.waitForFunction(fn, arg, { timeout, polling: 200 });
const ok = (p) => p.then(() => true, () => false);
const gco = (fn, arg) => page.evaluate(fn, arg);
const simWait = async (s) => {
  const t0 = await gco(() => window.__gco.simTime());
  await until((a) => window.__gco.simTime() > a.t0 + a.s, { t0, s }, 240_000);
};
const shot = (name) => page.screenshot({ path: path.join(OUT, `praia-${name}.png`), timeout: 120_000 });
const court = (id) => gco((id) => window.__gco.sports().find((s) => s.id === id), id);
const me = () => gco(() => window.__gco.player());
const f1 = (n) => (typeof n === "number" ? n.toFixed(1) : String(n));
const goTo = async (x, z, yaw = Math.PI) => {
  await gco((a) => window.__gco.teleport(a.x, a.z, a.yaw), { x, z, yaw });
  await simWait(0.5);
};
/** Corpos de gente sem malha (a geometria compartilhada do biotipo descartada). */
const bodiesWithoutMesh = () =>
  gco(() =>
    window.__gco
      .scene()
      .meshes.filter((m) => /^(p|h|pm|f)\d+:Super[Hh]ero_(Male|Female)$/.test(m.name))
      .filter((m) => m.getTotalVertices() === 0)
      .map((m) => m.name),
  );

await page.goto(`http://localhost:${PORT}/?test=1&autostart=1&dynres=0&quality=low&hora=11`);
await until(() => window.__gco?.state() === "playing" && window.__gco.cityReady() && window.__gco.player().grounded, null, 600_000);

// ---- 1. areia mais larga: a 70 m do calçadão ainda é areia seca
await goTo(40, -70);
let p = await me();
check("a 70 m do calçadão o jogador anda na areia seca (a beira ficou 30 m mais longe)", p.grounded && !p.swimming && p.waterDepth < 0.05, `z ${f1(p.z)}, fundura ${f1(p.waterDepth)}`);

// ---- 2. o chute da pelada: a perna recua e depois vai para a frente
const kicker = await gco(() => window.__gco.spawnBather("conversa"));
await simWait(1.5);
const kick = kicker
  ? await gco(
      (id) =>
        new Promise((done) => {
          const sc = window.__gco.scene();
          const out = [];
          let started = false;
          const fwd = (b) => (b.foot[0] - b.hips[0]) * Math.sin(b.yaw) + (b.foot[2] - b.hips[2]) * Math.cos(b.yaw);
          const obs = sc.onAfterRenderObservable.add(() => {
            const b = window.__gco.personBones(id);
            if (!b?.foot) return;
            if (!started) {
              out.push({ k: -1, f: fwd(b) });
              window.__gco.kickPerson(id);
              started = true;
              return;
            }
            out.push({ k: b.kick, f: fwd(b) });
            if (b.kick < 0 || out.length > 60) {
              sc.onAfterRenderObservable.remove(obs);
              done(out);
            }
          });
        }),
      kicker,
    )
  : [];
if (kick.length > 2) {
  const rest = kick[0].f;
  let iMin = 0;
  let iMax = 0;
  kick.forEach((s, i) => {
    if (s.f < kick[iMin].f) iMin = i;
    if (s.f > kick[iMax].f) iMax = i;
  });
  check(
    "no chute a perna recua e depois vai para a frente",
    kick[iMin].f < rest - 0.15 && kick[iMax].f > rest + 0.3 && iMin < iMax,
    `pé em relação ao quadril: parado ${f1(rest)} m, recuo ${f1(kick[iMin].f)}, chute ${f1(kick[iMax].f)} (${kick.length} quadros)`,
  );
} else check("no chute a perna recua e depois vai para a frente", false, `sem amostras (${kicker})`);

// ---- 3. quiosques novos nas pontas da areia
const kiosks = await gco(() => window.__gco.kiosks());
const ends = kiosks.filter((k) => Math.abs(k.x) > 300);
check("quatro quiosques novos nas pontas da areia", ends.length === 4, ends.map((k) => `${k.name} (${f1(k.x)})`).join(", "));
const farol = ends.find((k) => /Farol/.test(k.name)) ?? ends[0];
if (farol) {
  await goTo(farol.x, farol.z + 2.2, Math.PI);
  const focused = await ok(until((id) => window.__gco.focus() === id, farol.id, 60_000));
  if (focused) await page.keyboard.press("KeyE");
  const bought = focused && (await ok(until((n) => (document.querySelector(".toast")?.textContent ?? "").startsWith(n), farol.name, 30_000)));
  const said = await gco(() => document.querySelector(".toast")?.textContent ?? "");
  check(`no ${farol.name}, na ponta leste, o quiosque atende (água de coco)`, bought, `${focused ? "em foco" : "sem foco"}; aviso: ${said}`);
  await shot("quiosque-ponta");
}

// ---- 4. vôlei: perto da quadra, 4 jogadores e a bola no ar
const V = "volei-1";
await goTo(-120, -30, Math.PI);
const volleyOn = await ok(until((id) => window.__gco.sports().find((s) => s.id === id)?.players === 4, V, 120_000));
let v = await court(V);
check("perto da quadra de vôlei a partida começa com 4 jogadores", volleyOn && v.active && !v.stopped, `${v?.players} jogadores`);
const ballYs = [];
for (let i = 0; i < 20 && ballYs.filter((y) => y > 1.5).length === 0; i++) {
  await simWait(0.3);
  v = await court(V);
  if (v.ball) ballYs.push(v.ball[1]);
}
const touched = await ok(until((id) => (window.__gco.sports().find((s) => s.id === id)?.stats?.toque ?? 0) >= 3, V, 240_000));
v = await court(V);
check("a bola sobe e os jogadores tocam nela", Math.max(...ballYs) > 1.5 && touched, `bola até ${f1(Math.max(...ballYs))} m; toques ${v.stats.toque}, placar ${v.score.join("×")}, t ${f1(v.t)} s`);
const crewV = await gco((id) => window.__gco.sportsCrew(id), V);
const peopleV = await gco((ids) => window.__gco.people().filter((q) => ids.includes(q.id)), crewV);
check("quem joga está em pé e vivo na areia", peopleV.length === 4 && peopleV.every((q) => q.alive && q.role === "esporte"), peopleV.map((q) => `${q.id} ${q.state}`).join(", "));
await gco((pos) => window.__gco.photo(pos.p, pos.t, true), { p: [-104, 6, -36], t: [-120, 1, -56] });
await simWait(1);
await shot("volei");
await gco(() => window.__gco.photo(null, null, false));

// ---- 5. um tiro para o jogo: todo mundo foge e a bola cai na areia
const pl = await me();
await gco((a) => window.__gco.shootAt([a.x, a.y + 1.4, a.z], [a.x, a.y + 40, a.z - 5]), pl);
const halted = await ok(until((id) => window.__gco.sports().find((s) => s.id === id)?.stopped, V, 60_000));
// o tiro dá alerta: zera para a polícia não entrar no meio do teste
await gco(() => window.__gco.clearWanted());
await simWait(2);
v = await court(V);
const fled = await gco((ids) => window.__gco.people().filter((q) => ids.includes(q.id) && q.state === "fugir").length, crewV);
check("com um tiro perto o jogo para e quem jogava foge", halted && v.players === 0 && fled >= 3, `parado ${v.stopped}, jogando ${v.players}, fugindo ${fled}`);
check("a bola cai e fica na areia", !!v.ball && v.ball[1] < 0.4, v.ball ? `bola a ${f1(v.ball[1])} m` : "sem bola");

// ---- 6. longe, a quadra esvazia; na volta, outro jogo
await goTo(-120, 120, 0);
const emptied = await ok(until((id) => !window.__gco.sports().find((s) => s.id === id)?.active && window.__gco.sportsCrew(id).length === 0, V, 60_000));
const still = await gco((ids) => window.__gco.people().filter((q) => ids.includes(q.id)).length, crewV);
check("longe da quadra os jogadores saem de cena", emptied && still === 0, `${still} ainda em cena`);
await goTo(-120, -30, Math.PI);
const again = await ok(until((id) => window.__gco.sports().find((s) => s.id === id)?.players === 4, V, 120_000));
v = await court(V);
const crewV2 = await gco((id) => window.__gco.sportsCrew(id), V);
check("na volta começa outro jogo, com gente nova", again && !v.stopped && crewV2.every((id) => !crewV.includes(id)), `${v.players} jogadores (${crewV2.join(", ")})`);

// ---- 7. pelada: 6 jogadores, a bola rola e eles trocam passes
const F = "futebol-oeste";
await goTo(-430, -25, Math.PI);
const soccerOn = await ok(until((id) => window.__gco.sports().find((s) => s.id === id)?.players === 6, F, 120_000));
let f = await court(F);
check("na pelada entram 6 jogadores (3 contra 3)", soccerOn && f.active, `${f?.players} jogadores`);
const ball0 = f.ball;
const passed = await ok(until((id) => (window.__gco.sports().find((s) => s.id === id)?.stats?.passe ?? 0) >= 2, F, 300_000));
f = await court(F);
const rolled = ball0 && f.ball ? Math.hypot(f.ball[0] - ball0[0], f.ball[2] - ball0[2]) : 0;
check("a bola rola e eles trocam passes", passed && rolled > 1, `passes ${f.stats.passe}, chutes ${f.stats.chute}, gols ${f.stats.gol}; bola andou ${f1(rolled)} m`);
await gco((pos) => window.__gco.photo(pos.p, pos.t, true), { p: [-430, 14, -22], t: [-430, 0, -48] });
await simWait(1);
await shot("pelada");
await gco(() => window.__gco.photo(null, null, false));

// ---- 8. ninguém sem corpo depois de tanta gente entrar e sair de cena
const broken = await bodiesWithoutMesh();
check("nenhum boneco sem corpo (só roupa e cabelo)", broken.length === 0, broken.slice(0, 5).join(", "));

check("sem erros na página", errors.length === 0, errors.slice(0, 3).join(" | "));

await browser.close();
server.close();
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} verificações passaram`);
process.exit(failed.length ? 1 : 0);
