// Capturas de referência da cidade viva (qualidade alta). Não é teste de aprovação.
// Uso: npm run build && node tests/e2e/city-screens.mjs
import { chromium } from "playwright";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve("dist");
const OUT = path.resolve(process.env.GCO_OUT ?? "tests/e2e/output");
fs.mkdirSync(OUT, { recursive: true });
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".wasm": "application/wasm", ".svg": "image/svg+xml" };
const server = http.createServer((req, res) => {
  const u = decodeURIComponent((req.url ?? "/").split("?")[0]);
  const file = path.join(ROOT, u === "/" ? "index.html" : u);
  fs.readFile(file, (err, data) => (err ? res.writeHead(404).end() : (res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] ?? "application/octet-stream" }), res.end(data))));
}).listen(4328);
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
page.on("pageerror", (e) => console.log("ERRO:", e.message));
await page.goto(`http://localhost:4328/?test=1&autostart=1&dynres=0&quality=${process.env.GCO_QUALITY ?? "high"}`);
await page.waitForFunction(() => window.__gco?.state() === "playing" && window.__gco.cityReady(), null, { timeout: 400_000 });
await page.evaluate(() => { document.querySelector(".hint")?.classList.add("hidden"); window.__gco.setHour(16.2); window.__gco.teleport(-60, 34, Math.PI / 2); });
await page.waitForFunction(() => window.__gco.city().people >= 12 && window.__gco.city().traffic >= 6, null, { timeout: 900_000, polling: 1000 });
const shot = async (name) => {
  await page.waitForTimeout(Number(process.env.GCO_WAIT ?? 4000));
  await page.screenshot({ path: path.join(OUT, `${name}.png`), timeout: 300_000 });
  console.log("captura:", name, JSON.stringify(await page.evaluate(() => window.__gco.city())));
};
await shot("50-cidade-viva");
await page.evaluate(() => window.__gco.photo([-75, 9, 18], [-40, 0.8, 32]));
await shot("51-avenida-com-transito");
await page.evaluate(() => window.__gco.photo(null));
await page.evaluate(() => window.__gco.setWanted(2));
await page.waitForFunction(() => window.__gco.city().police >= 1, null, { timeout: 900_000, polling: 1000 });
await page.waitForTimeout(3000);
await shot("52-policia");
await browser.close();
server.close();
