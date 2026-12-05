// Capturas de referência do clima e do ciclo dia/noite (qualidade alta). Não é teste de aprovação.
// Uso: npm run build && node tests/e2e/weather-screens.mjs   (GCO_SHOTS=60,61 escolhe quais)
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
}).listen(4329);
const ONLY = process.env.GCO_SHOTS ? new Set(process.env.GCO_SHOTS.split(",")) : null;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
page.on("pageerror", (e) => console.log("ERRO:", e.message));
page.on("console", (m) => m.type() === "error" && console.log("console:", m.text()));
const cidade = process.env.GCO_CIDADE ?? "1";
await page.goto(`http://localhost:4329/?test=1&autostart=1&dynres=0&cidade=${cidade}&quality=${process.env.GCO_QUALITY ?? "high"}`);
await page.waitForFunction(() => window.__gco?.state() === "playing", null, { timeout: 400_000 });
await page.evaluate(() => document.querySelector(".hint")?.classList.add("hidden"));
if (cidade !== "0") await page.waitForFunction(() => window.__gco.cityReady() && window.__gco.city().traffic >= 6, null, { timeout: 900_000, polling: 1000 });

const views = [
  // [id, nome, hora, clima, câmera, alvo]
  ["60", "rua-sol", 15.5, "limpo", [-70, 6, 22], [-30, 1, 40]],
  ["61", "rua-nublado", 15.5, "nublado", [-70, 6, 22], [-30, 1, 40]],
  ["62", "rua-chuva", 15.5, "chuva", [-70, 6, 22], [-30, 1, 40]],
  ["63", "orla-tempestade", 16.5, "tempestade", [20, 4, 4], [120, 6, -60]],
  ["64", "rua-chuva-noite", 20.5, "chuva", [-70, 4, 24], [-30, 0.5, 40]],
  ["65", "mar-ondas", 10, "limpo", [0, 5, -30], [60, -1, -150]],
  ["66", "mar-ressaca", 17, "tempestade", [0, 5, -30], [60, -1, -150]],
  ["67", "poças-calcadao", 11, "chuva", [10, 2.2, 3], [30, 0, 9]],
];
for (const [id, name, hour, clima, cam, target] of views) {
  if (ONLY && !ONLY.has(id)) continue;
  await page.evaluate(([h, c, p, t]) => {
    window.__gco.setWeather(c, true);
    window.__gco.setHour(h);
    window.__gco.photo(p, t);
  }, [hour, clima, cam, target]);
  await page.waitForTimeout(Number(process.env.GCO_WAIT ?? 5000));
  if (name.includes("tempestade")) {
    await page.evaluate(() => window.__gco.strike());
    await page.waitForTimeout(60);
  }
  await page.screenshot({ path: path.join(OUT, `${id}-${name}.png`), timeout: 300_000 });
  console.log("captura:", id, name, JSON.stringify(await page.evaluate(() => window.__gco.weather())));
}
await browser.close();
server.close();
