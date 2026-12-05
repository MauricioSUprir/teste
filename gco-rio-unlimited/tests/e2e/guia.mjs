// Teste de ponta a ponta do guia (v0.10.1): rota pelas ruas no minimapa,
// marcador do destino na tela com a distância, mapa grande (M) com destino
// marcado por clique, e o guia seguindo o alvo da missão.
// Uso: npm run build && node tests/e2e/guia.mjs
import { chromium } from "playwright";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve("dist");
const OUT = path.resolve("tests/e2e/output");
const PORT = 4345;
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
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => {
  if (m.type() === "error" && !/getBoundingBoxRenderer|getOutlineRenderer/.test(m.text())) errors.push(m.text());
});
const until = (fn, arg, timeout = 180_000) => page.waitForFunction(fn, arg, { timeout, polling: 200 });
const ok = (p) => p.then(() => true, () => false);
const guide = () => page.evaluate(() => window.__gco.guide());
const simWait = async (s) => {
  const t0 = await page.evaluate(() => window.__gco.simTime());
  await until((a) => window.__gco.simTime() > a.t0 + a.s, { t0, s }, 120_000);
};
const mark = () =>
  page.evaluate(() => {
    const el = document.querySelector(".guia-marca");
    if (!el || el.classList.contains("hidden")) return null;
    const r = el.querySelector(".ic").getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, dist: el.querySelector("b").textContent, label: el.querySelector("small").textContent, edge: el.classList.contains("borda") };
  });
/** Pixels do minimapa com a cor dada (r, g, b), com tolerância. */
const minimapPixels = (rgb) =>
  page.evaluate((c) => {
    const cv = document.querySelector(".minimap");
    const d = cv.getContext("2d").getImageData(0, 0, cv.width, cv.height).data;
    let n = 0;
    for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - c[0]) < 40 && Math.abs(d[i + 1] - c[1]) < 40 && Math.abs(d[i + 2] - c[2]) < 40 && d[i + 3] > 200) n++;
    return n;
  }, rgb);

await page.goto(`http://localhost:${PORT}/?test=1&autostart=1&dynres=0&quality=low`);
await until(() => window.__gco?.state() === "playing" && window.__gco.cityReady(), null, 300_000);
check("cidade ligada", true);
await page.evaluate(() => window.__gco.teleport(-10, 34, Math.PI / 2));
await simWait(0.5);

// ---- 1. sem missão e sem destino: o guia leva ao contato com missão mais perto
let gd = await guide();
check("sem missão, o guia leva ao contato com missão mais perto", gd.dest?.kind === "contato" && gd.remaining > 0 && gd.pts >= 2, gd.dest ? `${gd.dest.label}, ${gd.remaining.toFixed(0)} m` : "sem destino");

// ---- 2. mapa grande: M abre, o jogo para por baixo
await page.keyboard.press("KeyM");
const opened = await ok(until(() => window.__gco.state() === "paused" && window.__gco.guide().mapOpen && !document.querySelector("#mapa").classList.contains("hidden"), null, 30_000));
const pauseHidden = await page.evaluate(() => document.querySelector("#pause").classList.contains("hidden"));
check("M abre o mapa grande e o jogo fica parado (sem o menu de pausa por cima)", opened && pauseHidden);
await page.waitForTimeout(400);
await page.screenshot({ path: path.join(OUT, "guia-mapa.png") });

// afasta até ver a cidade toda e marca um destino no Centro Antigo
await page.click("[data-mapa=menos]");
await page.click("[data-mapa=menos]");
const target = { x: 1070, z: 205 };
const at = await page.evaluate((t) => window.__gcoMap.toScreen(t.x, t.z), target);
await page.mouse.click(at.x, at.y);
await page.waitForTimeout(300);
gd = await guide();
const wpOff = gd.waypoint ? Math.hypot(gd.waypoint.x - target.x, gd.waypoint.z - target.z) : Infinity;
check("clique no mapa marca o destino ali", wpOff < 15, gd.waypoint ? `(${gd.waypoint.x.toFixed(0)}, ${gd.waypoint.z.toFixed(0)}), ${wpOff.toFixed(1)} m do clique` : "nada marcado");
const straight = Math.hypot(target.x + 10, target.z - 34);
check("o guia passa a levar ao destino marcado, pelas ruas (mais longo que a reta)", gd.dest?.kind === "destino" && gd.remaining > straight && gd.remaining < straight * 3, `${gd.remaining?.toFixed(0)} m pelo caminho, ${straight.toFixed(0)} m em linha reta`);
const topText = await page.evaluate(() => document.querySelector(".mapa-destino").textContent);
check("o mapa diz para onde vai e quanto falta", /Destino marcado/.test(topText) && /km|m pelo caminho/.test(topText), topText);
await page.waitForTimeout(400);
await page.screenshot({ path: path.join(OUT, "guia-mapa-destino.png") });

// clique de novo no alfinete: tira; outro clique: põe de novo
await page.mouse.click(at.x, at.y);
await page.waitForTimeout(200);
const cleared = (await guide()).waypoint === null;
await page.mouse.click(at.x, at.y);
await page.waitForTimeout(200);
check("clique no alfinete tira o destino (e outro clique põe de novo)", cleared && (await guide()).waypoint !== null);

// arrastar move o mapa (e não marca destino); afastado de tudo o mapa fica parado, então aproxima antes
await page.click("[data-mapa=mais]");
await page.click("[data-mapa=mais]");
const before = await page.evaluate(() => window.__gcoMap.toScreen(0, 0));
await page.mouse.move(480, 270);
await page.mouse.down();
await page.mouse.move(380, 250, { steps: 5 });
await page.mouse.up();
const after = await page.evaluate(() => window.__gcoMap.toScreen(0, 0));
const wp2 = (await guide()).waypoint;
check("arrastar move o mapa sem marcar destino", Math.abs(after.x - before.x + 100) < 6 && wp2 && Math.hypot(wp2.x - target.x, wp2.z - target.z) < 15, `moveu ${(after.x - before.x).toFixed(0)} px`);

// M fecha e o jogo volta
await page.keyboard.press("KeyM");
const closed = await ok(until(() => window.__gco.state() === "playing" && document.querySelector("#mapa").classList.contains("hidden"), null, 30_000));
check("M de novo fecha o mapa e o jogo continua", closed);

// ---- 3. no jogo: rota no minimapa e marcador na tela
await simWait(0.6);
const pink = await minimapPixels([255, 79, 163]);
check("a rota aparece no minimapa (na cor do destino marcado)", pink > 30, `${pink} pixels`);
// olhando para o destino, o marcador fica dentro da tela, com a distância
const face = await page.evaluate((t) => {
  const p = window.__gco.player();
  return Math.atan2(t.x - p.x, t.z - p.z);
}, target);
await page.evaluate((y) => window.__gco.setYaw(y), face);
await simWait(0.4);
let mk = await mark();
check("marcador do destino na tela, com nome e distância", !!mk && !mk.edge && /^\d+(,\d)? (m|km)$/.test(mk.dist) && /destino/i.test(mk.label), mk ? `${mk.label} · ${mk.dist} em (${mk.x.toFixed(0)}, ${mk.y.toFixed(0)})` : "não apareceu");
await page.screenshot({ path: path.join(OUT, "guia-marcador.png") });
// de costas: o marcador vai para a borda, com a seta
await page.evaluate((y) => window.__gco.setYaw(y + Math.PI), face);
await simWait(0.4);
mk = await mark();
const vp = page.viewportSize();
const onEdge = mk && (mk.x < 80 || mk.x > vp.width - 80 || mk.y < 90 || mk.y > vp.height - 90);
check("de costas para o destino, o marcador fica preso na borda com a seta", !!mk && mk.edge && onEdge, mk ? `(${mk.x.toFixed(0)}, ${mk.y.toFixed(0)})` : "sumiu");
await page.screenshot({ path: path.join(OUT, "guia-marcador-borda.png") });

// ---- 4. andando pela rota, a distância diminui
const route = await page.evaluate(() => window.__gco.guideRoute());
const r0 = (await guide()).remaining;
// um ponto da rota uns 300 m à frente
let acc = 0;
let ahead = route[route.length - 1];
for (let i = 1; i < route.length; i++) {
  acc += Math.hypot(route[i].x - route[i - 1].x, route[i].z - route[i - 1].z);
  if (acc > 300) {
    ahead = route[i];
    break;
  }
}
await page.evaluate((p) => window.__gco.teleport(p.x, p.z, 0), ahead);
await simWait(0.6);
const r1 = (await guide()).remaining;
check("andando 300 m pela rota, falta uns 300 m a menos", r1 < r0 - 220 && r1 > r0 - 380, `${r0.toFixed(0)} → ${r1.toFixed(0)} m`);

// ---- 5. chegou no destino: ele some
await page.evaluate((t) => window.__gco.teleport(t.x + 3, t.z + 3, 0), (await guide()).waypoint);
const arrived = await ok(until(() => window.__gco.guide().waypoint === null, null, 60_000));
const toast = await page.evaluate(() => document.querySelector(".toast")?.textContent ?? "");
check("ao chegar, o destino marcado some e o jogo avisa", arrived && /chegou/i.test(toast), toast);

// ---- 6. com missão: o guia leva ao alvo da missão
// (como no teste da história: vai até a Dona Zélia e espera ela aparecer)
const zh = (await page.evaluate(() => window.__gco.story())).contacts.find((c) => c.id === "zelia").home;
await page.evaluate(([x, z]) => window.__gco.teleport(x, z + 2, Math.PI), [zh.x, zh.z]);
await ok(until(() => !!window.__gco.story().contacts.find((c) => c.id === "zelia").person, null, 120_000));
const started = await page.evaluate(() => window.__gco.storyStart("primeiro-dia"));
// passa a conversa de abertura da missão
for (let i = 0; i < 40 && (await page.evaluate(() => !!window.__gco.story().talk)); i++) {
  await page.evaluate(() => window.__gco.storySkip());
  await page.waitForTimeout(150);
}
await ok(until(() => window.__gco.guide().dest?.kind === "alvo", null, 60_000));
gd = await guide();
check("com missão em andamento, o guia leva ao alvo da missão (o Cação, no Pé na Areia)", started && gd.dest?.kind === "alvo" && gd.dest.label === "Cação" && gd.remaining > 30, gd.dest ? `${gd.dest.label}, ${gd.remaining?.toFixed(0)} m` : "sem destino");
const yellow = await minimapPixels([255, 209, 46]);
check("a rota da missão aparece no minimapa (amarela)", yellow > 30, `${yellow} pixels`);
await page.screenshot({ path: path.join(OUT, "guia-missao.png") });

// ---- 7. celular: tocar no minimapa abre o mapa
// fecha o jogo do computador antes: com dois jogos rodando juntos, a máquina do
// CI não dava conta e o toque no minimapa passava dos 30 s
await page.close();
const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
const mp = await ctx.newPage();
mp.setDefaultTimeout(120_000);
mp.on("pageerror", (e) => errors.push(e.message));
await mp.goto(`http://localhost:${PORT}/?test=1&autostart=1&dynres=0&quality=low&touch=1`);
await mp.waitForFunction(() => window.__gco?.state() === "playing" && window.__gco.cityReady() && !document.querySelector(".minimap").classList.contains("hidden"), null, { timeout: 300_000, polling: 250 });
await mp.tap(".minimap");
const mOpen = await mp.waitForFunction(() => window.__gco.guide().mapOpen && !document.querySelector("#mapa").classList.contains("hidden"), null, { timeout: 30_000, polling: 200 }).then(() => true, () => false);
// toque no mapa marca o destino
const mAt = await mp.evaluate(() => window.__gcoMap.toScreen(-200, 300));
await mp.touchscreen.tap(mAt.x, mAt.y);
// espera o toque chegar ao jogo (no CI, com a máquina ocupada, 300 ms fixos às vezes não bastavam)
await mp.waitForFunction(() => !!window.__gco.guide().waypoint, null, { timeout: 30_000, polling: 200 }).catch(() => {});
const mwp = await mp.evaluate(() => window.__gco.guide().waypoint);
check("celular: tocar no minimapa abre o mapa, e um toque marca o destino", mOpen && !!mwp && Math.hypot(mwp.x + 200, mwp.z - 300) < 20, mwp ? `(${mwp.x.toFixed(0)}, ${mwp.z.toFixed(0)})` : "nada marcado");
await mp.screenshot({ path: path.join(OUT, "guia-mapa-celular.png") });
await mp.tap("[data-mapa=voltar]");
const mBack = await mp.waitForFunction(() => window.__gco.state() === "playing", null, { timeout: 30_000, polling: 200 }).then(() => true, () => false);
check("celular: \"Voltar ao jogo\" fecha o mapa", mBack);
await ctx.close();

check("nenhum erro no console", errors.length === 0, errors.slice(0, 3).join(" | "));
await browser.close();
server.close();
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} verificações passaram`);
process.exit(failed ? 1 : 0);
