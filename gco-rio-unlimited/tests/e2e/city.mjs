// Teste de ponta a ponta da cidade viva: pedestres, trânsito, combate,
// polícia e hospital. Espera por condições (o tempo da simulação aqui é
// mais lento que o real, por não haver placa de vídeo).
// Uso: npm run build && node tests/e2e/city.mjs
import { chromium } from "playwright";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve("dist");
const OUT = path.resolve("tests/e2e/output");
const PORT = 4327;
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
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => {
  if (m.type() === "error" && !/getBoundingBoxRenderer|getOutlineRenderer/.test(m.text())) errors.push(m.text());
});
const until = (fn, arg, timeout = 180_000) => page.waitForFunction(fn, arg, { timeout, polling: 200 });
const city = () => page.evaluate(() => window.__gco.city());

await page.goto(`http://localhost:${PORT}/?test=1&autostart=1&dynres=0&quality=low`);
await until(() => window.__gco?.state() === "playing" && window.__gco.cityReady(), null, 300_000);
check("personagens carregados e cidade ligada", true);
await page.evaluate(() => window.__gco.teleport(-10, 34, Math.PI / 2));

// pedestres e trânsito
await until(() => window.__gco.city().people >= 4 && window.__gco.city().traffic >= 3);
let c = await city();
check("pedestres e carros do trânsito em volta do jogador", c.people >= 4 && c.traffic >= 3, `${c.people} pessoas, ${c.traffic} carros`);
const p0 = await page.evaluate(() => window.__gco.nearestPerson());
await page.waitForTimeout(6000);
const p1 = await page.evaluate((id) => window.__gco.personPos(id), p0.id);
check("pedestres andam pelas calçadas", p1 && Math.hypot(p1.x - p0.x, p1.z - p0.z) > 0.5, p1 ? `${Math.hypot(p1.x - p0.x, p1.z - p0.z).toFixed(1)} m` : "sumiu");
c = await city();
check("carros do trânsito andando", c.trafficMoving >= 1, `${c.trafficMoving} em movimento`);

// combate: chega perto do pedestre mais próximo, mira e atira até ele cair
const target = await page.evaluate(() => window.__gco.nearestPerson());
await page.evaluate((t) => window.__gco.teleport(t.x - 5, t.z, Math.PI / 2), target);
await page.waitForTimeout(600);
let shots = 0;
const ammoBefore = await city();
// segura a mira (botão direito), espera a câmera ir para o ombro e atira
await page.mouse.move(320, 180);
await page.mouse.down({ button: "right" });
await page.waitForTimeout(700);
for (; shots < 16; shots++) {
  const tp = await page.evaluate((id) => window.__gco.personPos(id), target.id);
  if (!tp || !tp.alive) break;
  await page.evaluate((t) => window.__gco.aimAt(t.x, t.y + 1.25, t.z), tp);
  await page.waitForTimeout(200);
  await page.evaluate((t) => window.__gco.aimAt(t.x, t.y + 1.25, t.z), await page.evaluate((id) => window.__gco.personPos(id), target.id) ?? tp);
  await page.mouse.down({ button: "left" });
  await page.mouse.up({ button: "left" });
  await page.waitForTimeout(350);
}
await page.mouse.up({ button: "right" });
c = await city();
const dead = await page.evaluate((id) => window.__gco.personPos(id), target.id);
check("tiro de pistola derruba um pedestre", !dead || !dead.alive, `${shots} disparos`);
check("munição gasta", c.ammo + c.reserve < ammoBefore.ammo + ammoBefore.reserve, `${ammoBefore.ammo + ammoBefore.reserve} → ${c.ammo + c.reserve} balas`);
check("crime aumenta o alerta da polícia", c.wanted >= 1, `alerta ${c.wanted}`);
await page.screenshot({ path: path.join(OUT, "cidade-tiro.png"), timeout: 120_000 });

// polícia: alerta 2 → viaturas chegam e policiais descem
await page.evaluate(() => window.__gco.setWanted(2));
await until(() => window.__gco.city().policeCars >= 1);
check("viatura sai para perseguir", true);
await until(() => window.__gco.city().police >= 1 || window.__gco.city().health < 100, null, 240_000);
c = await city();
check("policiais chegam (ou já atiram no jogador)", c.police >= 1 || c.health < 100, `${c.police} policiais, vida ${c.health}`);
await page.screenshot({ path: path.join(OUT, "cidade-policia.png"), timeout: 120_000 });

// hospital: vida zerada → volta no hospital, sem alerta e com a conta paga
const before = (await city()).money;
await page.evaluate(() => window.__gco.hurtPlayer(500));
await until(() => window.__gco.city().health === 100 && window.__gco.city().wanted === 0, null, 120_000);
c = await city();
const pos = await page.evaluate(() => window.__gco.player());
check("morto: volta no hospital com vida cheia, alerta zerado e conta paga", c.money <= before && Math.hypot(pos.x + 40, pos.z - 131) < 3, `R$ ${before} → ${c.money}`);
check("nenhum erro no console", errors.length === 0, errors.slice(0, 3).join(" | "));

await browser.close();
server.close();
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} verificações da cidade passaram.`);
process.exit(failed ? 1 : 0);
