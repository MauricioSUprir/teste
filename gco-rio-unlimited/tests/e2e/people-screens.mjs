// Capturas de referência das pessoas (qualidade alta). Não é teste de aprovação.
// Uso: npm run build && node tests/e2e/people-screens.mjs
import { chromium } from "playwright";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve("dist");
const OUT = path.resolve(process.env.GCO_OUT ?? "tests/e2e/output");
fs.mkdirSync(OUT, { recursive: true });
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".wasm": "application/wasm", ".svg": "image/svg+xml" };
const server = http.createServer((req, res) => {
  const file = path.join(ROOT, decodeURIComponent((req.url ?? "/").split("?")[0]) === "/" ? "index.html" : decodeURIComponent((req.url ?? "/").split("?")[0]));
  fs.readFile(file, (err, data) => (err ? res.writeHead(404).end() : (res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] ?? "application/octet-stream" }), res.end(data))));
}).listen(4326);
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
await page.goto(`http://localhost:4326/?test=1&autostart=1&dynres=0&quality=${process.env.GCO_QUALITY ?? "high"}`);
await page.waitForFunction(() => window.__gco?.state() === "playing" && window.__gco.charactersReady(), null, { timeout: 300_000 });
await page.evaluate(() => document.querySelector(".hint")?.classList.add("hidden"));
const n = await page.evaluate(() => window.__gco.showcase([
  { ctx: "rua", seed: 11, clip: "Idle_Loop", x: -20, z: 4, yaw: -2.6 },
  { ctx: "rua", seed: 22, clip: "Walk_Loop", x: -18.6, z: 4.4, yaw: -2.9 },
  { ctx: "rua", seed: 35, clip: "Idle_Talking_Loop", x: -17.2, z: 3.8, yaw: 2.8 },
  { ctx: "praia", seed: 47, clip: "Dance_Loop", x: -15.8, z: 4.2, yaw: 3.1 },
  { ctx: "policia", seed: 58, clip: "Pistol_Idle_Loop", x: -14.4, z: 3.9, yaw: -2.9 },
  { ctx: "jogador", seed: 1, clip: "Jog_Fwd_Loop", x: -13, z: 4.3, yaw: 2.9 },
]));
console.log("pessoas:", n);
await page.evaluate(() => { window.__gco.setHour(10); window.__gco.photo([-16.5, 1.5, -1.8], [-16.5, 1.0, 4]); });
await page.waitForTimeout(Number(process.env.GCO_WAIT ?? 8000));
await page.screenshot({ path: path.join(OUT, "40-pessoas.png"), timeout: 240_000 });
await page.evaluate(() => window.__gco.photo([-18.9, 1.55, 2.6], [-19.6, 1.35, 4.1]));
await page.waitForTimeout(Number(process.env.GCO_WAIT ?? 8000));
await page.screenshot({ path: path.join(OUT, "41-pessoa-detalhe.png"), timeout: 240_000 });
console.log("erros:", errors.length ? errors.slice(0, 5) : "nenhum");
await browser.close();
server.close();
