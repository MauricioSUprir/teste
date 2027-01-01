// Capturas de referência do cenário em qualidade alta (não é teste de aprovação).
// Uso: npm run build && node tests/e2e/screens.mjs
import { chromium } from "playwright";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve("dist");
const OUT = path.resolve(process.env.GCO_OUT ?? "tests/e2e/output");
const QUALITY = process.env.GCO_QUALITY ?? "high";
fs.mkdirSync(OUT, { recursive: true });
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".wasm": "application/wasm", ".svg": "image/svg+xml" };
const server = http.createServer((req, res) => {
  const file = path.join(ROOT, (req.url ?? "/").split("?")[0] === "/" ? "index.html" : (req.url ?? "/").split("?")[0]);
  fs.readFile(file, (err, data) => (err ? res.writeHead(404).end() : (res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] ?? "application/octet-stream" }), res.end(data))));
}).listen(4323);

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
page.on("pageerror", (e) => console.log("ERRO:", e.message));
await page.goto(`http://localhost:4323/?test=1&autostart=1&dynres=0&quality=${QUALITY}`);
await page.waitForFunction(() => window.__gco?.state() === "playing" && window.__gco.player().grounded, null, { timeout: 300_000 });
await page.evaluate(() => document.querySelector(".hint")?.classList.add("hidden"));

const views = [
  ["10-orla-aerea", [-150, 55, -120], [20, 8, 40], 9],
  ["11-calcadao", [-30, 1.7, 4], [40, 6, 8], 9],
  ["12-avenida", [-58, 1.7, 31.5], [20, 8, 18], 9],
  ["13-rua-transversal", [61, 1.7, 40], [66, 12, 115], 9],
  ["14-fim-de-tarde", [40, 30, -70], [-60, 10, 40], 16.75],
];
for (const [name, pos, target, hour] of views) {
  await page.evaluate(([p, t, h]) => { window.__gco.setHour(h); window.__gco.photo(p, t); }, [pos, target, hour]);
  await page.waitForTimeout(6000);
  await page.screenshot({ path: path.join(OUT, `${name}.png`) });
  console.log("captura:", name);
}
await page.evaluate(() => { window.__gco.photo(null); window.__gco.setHour(9); });
await page.waitForTimeout(5000);
await page.screenshot({ path: path.join(OUT, "15-personagem.png") });
await browser.close();
server.close();
