// Capturas de referência dos carros (qualidade alta). Não é teste de aprovação.
// Uso: npm run build && node tests/e2e/cars-screens.mjs
import { chromium } from "playwright";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve("dist");
const OUT = path.resolve(process.env.GCO_OUT ?? "tests/e2e/output");
fs.mkdirSync(OUT, { recursive: true });
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".wasm": "application/wasm", ".svg": "image/svg+xml" };
const server = http.createServer((req, res) => {
  const file = path.join(ROOT, (req.url ?? "/").split("?")[0] === "/" ? "index.html" : decodeURIComponent((req.url ?? "/").split("?")[0]));
  fs.readFile(file, (err, data) => (err ? res.writeHead(404).end() : (res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] ?? "application/octet-stream" }), res.end(data))));
}).listen(4325);
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
page.on("pageerror", (e) => console.log("ERRO:", e.message));
await page.goto(`http://localhost:4325/?test=1&autostart=1&dynres=0&quality=${process.env.GCO_QUALITY ?? "high"}`);
await page.waitForFunction(() => window.__gco?.state() === "playing" && window.__gco.player().grounded, null, { timeout: 300_000 });
await page.evaluate(() => document.querySelector(".hint")?.classList.add("hidden"));
const shot = async (name) => {
  await page.waitForTimeout(Number(process.env.GCO_WAIT ?? 7000));
  await page.screenshot({ path: path.join(OUT, `${name}.png`), timeout: 240_000 });
  console.log("captura:", name);
};
// três modelos lado a lado na rua de trás da orla, olhando para +X
await page.evaluate(() => {
  const g = window.__gco;
  g.setHour(10.5);
  const specs = [[0, 4], [1, 5], [2, 1]];
  specs.forEach(([s, c], i) => { g.teleport(-140 + i * 7, 115.2, Math.PI / 2); g.spawnCar(s, c, false); });
  g.teleport(-160, 112, Math.PI / 2);
});
await page.evaluate(() => window.__gco.photo([-138, 1.9, 109.5], [-128, 0.6, 119]));
await shot("30-carros-tres-modelos");
await page.evaluate(() => window.__gco.photo([-131.5, 1.2, 114.5], [-127.5, 0.7, 119.2]));
await shot("31-carro-detalhe");
await page.evaluate(() => { window.__gco.setHour(17.4); window.__gco.photo([-124, 1.5, 125], [-133, 0.5, 119]); });
await shot("32-carros-fim-de-tarde");
await page.evaluate(() => { window.__gco.setHour(20); window.__gco.photo([-150, 1.6, 113], [-128, 0.8, 119]); });
await shot("33-carros-noite");
// dirigindo (câmera de perseguição)
await page.evaluate(() => { const g = window.__gco; g.photo(null); g.setHour(9.5); g.teleport(120, 27.6, -Math.PI / 2); g.spawnCar(1, 0, true); });
await page.keyboard.down("KeyW");
await page.waitForFunction(() => window.__gco.car()?.speed > 9, null, { timeout: 240_000 });
await page.keyboard.up("KeyW");
await shot("34-dirigindo");
await browser.close();
server.close();
