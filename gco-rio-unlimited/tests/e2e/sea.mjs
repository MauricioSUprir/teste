// Teste de ponta a ponta do mar: entrar andando, nadar boiando com as ondas,
// câmera fora d'água, sem arma nadando, voltar à praia e carro barrado na
// beira. Espera por quadros (o tempo da simulação aqui é mais lento que o real).
// Uso: npm run build && node tests/e2e/sea.mjs
import { chromium } from "playwright";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve("dist");
const OUT = path.resolve("tests/e2e/output");
const PORT = 4329;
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
const page = await browser.newPage({ viewport: { width: 640, height: 360 }, deviceScaleFactor: 1 });
page.setDefaultTimeout(120_000); // CI lento: clique e espera com folga
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => {
  if (m.type() === "error" && !/getBoundingBoxRenderer|getOutlineRenderer/.test(m.text())) errors.push(m.text());
});
const frames = (n) => page.evaluate((n) => new Promise((res) => { let k = 0; const f = () => (++k >= n ? res(k) : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);
const player = () => page.evaluate(() => window.__gco.player());

await page.goto(`http://localhost:${PORT}/?test=1&autostart=1&dynres=0&quality=low&hora=11`);
await page.waitForFunction(() => window.__gco?.state() === "playing" && window.__gco.charactersReady() && window.__gco.cityReady(), null, { timeout: 300_000, polling: 200 });

// praia com gente: banhistas fazendo coisas diferentes, cangas na areia
await page.evaluate(() => window.__gco.teleport(5, -30, Math.PI));
await page.waitForFunction(() => (window.__gco.beach()?.bathers ?? 0) >= 6, null, { timeout: 150_000, polling: 300 }).catch(() => null);
const beach = await page.evaluate(() => window.__gco.beach());
const kinds = Object.keys(beach?.byActivity ?? {}).filter((k) => k !== "?");
check("gente na praia fazendo coisas diferentes", (beach?.bathers ?? 0) >= 5 && kinds.length >= 3, `${beach?.bathers} banhistas: ${JSON.stringify(beach?.byActivity)}`);
check("toalhas e cangas na areia", (beach?.towels ?? 0) >= 1, `${beach?.towels} toalhas, ${beach?.chairs} cadeiras ocupadas`);

// da areia para dentro do mar, andando (sem parede invisível na beira).
// Na praia maior (v0.23.0) a beira fica 30 m mais longe: tudo aqui andou -30 em z.
await page.evaluate(() => window.__gco.teleport(5, -75, Math.PI));
await frames(8);
await page.keyboard.down("KeyW");
let p = await player();
let wadeSlow = false;
for (let i = 0; i < 40 && !p.swimming; i++) {
  await frames(6);
  p = await player();
  if (p.waterDepth > 0.6 && p.waterDepth < 1.2 && p.speed < 3.6) wadeSlow = true;
}
check("anda mar adentro e começa a nadar quando dá pé fundo", p.swimming && p.z < -96, `z ${p.z.toFixed(1)}, fundura ${p.waterDepth.toFixed(2)} m`);
check("água pela cintura deixa o passo mais lento", wadeSlow);
const anim = await page.evaluate(() => window.__gco.avatarAnim());
check("animação de nado", /^Swim_/.test(anim?.base ?? ""), anim?.base);
await page.keyboard.up("KeyW");

// boiando: os pés acompanham a superfície (que sobe e desce com as ondas)
await page.evaluate(() => window.__gco.teleport(5, -150, Math.PI));
await frames(40);
const gaps = [];
const ys = [];
for (let i = 0; i < 12; i++) {
  await frames(5);
  p = await player();
  gaps.push(p.sea - p.y);
  ys.push(p.y);
}
const gapMin = Math.min(...gaps);
const gapMax = Math.max(...gaps);
check("boia com as ondas: corpo segue a linha d'água", gapMin > 0.9 && gapMax < 1.5 && Math.max(...ys) - Math.min(...ys) > 0.02, `pés ${gapMin.toFixed(2)}–${gapMax.toFixed(2)} m abaixo da superfície`);
const cam = await page.evaluate(() => {
  const c = window.__gco.scene().activeCamera.globalPosition;
  return { y: c.y, x: c.x, z: c.z };
});
check("câmera não afunda", cam.y > p.sea + 0.2, `câmera ${cam.y.toFixed(2)}, mar ${p.sea.toFixed(2)}`);
await page.evaluate(() => window.__gco.setArmed(true));
await frames(4);
await page.mouse.down({ button: "right" });
await frames(4);
const armed = await page.evaluate(() => ({ aiming: window.__gco.city().aiming, pistol: window.__gco.avatarAnim().pistol }));
await page.mouse.up({ button: "right" });
check("nadando não dá para mirar nem segurar arma", !armed.aiming && !armed.pistol, JSON.stringify(armed));
await page.evaluate(() => window.__gco.setArmed(false));
await page.screenshot({ path: path.join(OUT, "mar-nadando.png"), timeout: 120_000 });

// limite do mar: boia de contenção longe da praia
await page.evaluate(() => window.__gco.teleport(5, -350, Math.PI));
await page.keyboard.down("KeyW");
await frames(60);
await page.keyboard.up("KeyW");
p = await player();
check("mar tem limite lá longe (−360 m)", p.z > -361, `z ${p.z.toFixed(1)}`);

// volta à praia: nada (rápido) até dar pé e sai da água andando
await page.evaluate(() => window.__gco.teleport(5, -104, 0));
await frames(6);
const startSwim = (await player()).swimming;
await page.keyboard.down("ShiftLeft");
await page.keyboard.down("KeyW");
for (let i = 0; i < 150 && (p = await player()).z < -88; i++) await frames(6);
await page.keyboard.up("KeyW");
await page.keyboard.up("ShiftLeft");
await frames(4);
p = await player();
check("volta nadando e sai andando na areia", startSwim && !p.swimming && p.z > -90 && p.grounded, `começou nadando: ${startSwim}, z ${p.z.toFixed(1)}`);

// carro não entra no mar
await page.evaluate(() => window.__gco.teleport(30, -74, Math.PI));
await frames(5);
await page.evaluate(() => window.__gco.spawnCar(1, 4, true));
await frames(10);
await page.keyboard.down("KeyW");
await frames(120);
await page.keyboard.up("KeyW");
const car = await page.evaluate(() => window.__gco.car());
check("carro para na beira d'água (não entra no mar)", car && car.z > -91, car ? `z ${car.z.toFixed(1)}` : "sem carro");
await page.evaluate(() => window.__gco.exitCar());
check("nenhum erro no console", errors.length === 0, errors.slice(0, 3).join(" | "));

await browser.close();
server.close();
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} verificações do mar passaram.`);
process.exit(failed ? 1 : 0);
