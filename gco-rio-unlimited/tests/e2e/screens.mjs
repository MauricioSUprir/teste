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
  ["11-calcadao", [-30, 1.7, 4], [40, 6, 8], 9.5],
  ["12-avenida", [-58, 1.7, 34], [20, 8, 22], 10],
  ["13-rua-transversal", [71, 1.7, 40], [72, 14, 118], 10.5],
  ["14-fim-de-tarde", [120, 28, -85], [-40, 12, 30], 16.4],
  ["15-por-do-sol", [210, 3, -36], [-300, 22, -12], 17.7],
  ["16-noite", [-40, 2.5, -22], [60, 12, 32], 19.6],
  // bairro em grade (etapa 2)
  ["18-bairro-aereo", [-280, 150, -90], [30, 0, 250], 10],
  ["19-rua-comercial", [-110, 1.7, 196.5], [40, 7, 199], 10.5],
  ["20-cruzamento", [52, 8, 252], [74, 0, 274], 11],
  ["21-transversal-morro", [71, 1.7, 212], [71, 22, 430], 9.5],
  ["22-encosta", [-160, 1.7, 334], [-20, 8, 337], 16.8],
  ["23-bairro-noite", [-60, 2.2, 268], [60, 8, 274], 19.8],
];
const only = process.env.GCO_VIEWS ? new Set(process.env.GCO_VIEWS.split(",")) : null;
for (const [name, pos, target, hour] of views.filter(([n]) => !only || only.has(n.slice(0, 2)))) {
  await page.evaluate(([p, t, h]) => { window.__gco.setHour(h); window.__gco.photo(p, t); }, [pos, target, hour]);
  await page.waitForTimeout(Number(process.env.GCO_WAIT ?? 9000));
  await page.screenshot({ path: path.join(OUT, `${name}.png`), timeout: 240_000 });
  console.log("captura:", name);
}
await page.evaluate(() => { window.__gco.photo(null); window.__gco.setHour(9); });
await page.waitForTimeout(5000);
await page.screenshot({ path: path.join(OUT, "17-personagem.png") });
await browser.close();
server.close();
