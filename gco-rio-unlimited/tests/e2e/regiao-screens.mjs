// Capturas de referência da região nova (estradas, rotatória, costões, bairros).
// Não é teste de aprovação. Uso: npm run build && node tests/e2e/regiao-screens.mjs
// GCO_DIST, GCO_OUT, GCO_QUALITY, GCO_PREFIX, GCO_HOUR, GCO_WAIT e GCO_SHOTS mudam o padrão.
import { chromium } from "playwright";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(process.env.GCO_DIST ?? "dist");
const OUT = path.resolve(process.env.GCO_OUT ?? "tests/e2e/output");
const PREFIX = process.env.GCO_PREFIX ?? "regiao";
fs.mkdirSync(OUT, { recursive: true });
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".wasm": "application/wasm", ".svg": "image/svg+xml", ".webp": "image/webp", ".png": "image/png", ".jpg": "image/jpeg", ".glb": "model/gltf-binary", ".json": "application/json", ".mp4": "video/mp4" };
const server = http.createServer((req, res) => {
  const u = decodeURIComponent((req.url ?? "/").split("?")[0]);
  const file = path.join(ROOT, u === "/" ? "index.html" : u);
  fs.readFile(file, (err, data) => (err ? res.writeHead(404).end() : (res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] ?? "application/octet-stream" }), res.end(data))));
}).listen(4342);
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
page.on("pageerror", (e) => console.log("ERRO:", e.message));
page.on("console", (m) => m.type() === "error" && console.log("console:", m.text()));
const t0 = Date.now();
await page.goto(`http://localhost:4342/?test=1&autostart=1&dynres=0&quality=${process.env.GCO_QUALITY ?? "high"}`);
await page.waitForFunction(() => window.__gco?.state() === "playing" && window.__gco.cityReady(), null, { timeout: 400_000 });
console.log("pronto em", ((Date.now() - t0) / 1000).toFixed(1), "s");
await page.evaluate((h) => { document.querySelector(".hint")?.classList.add("hidden"); window.__gco.setHour(h); }, Number(process.env.GCO_HOUR ?? 10));
const shot = async (name) => {
  await page.waitForTimeout(Number(process.env.GCO_WAIT ?? 5000));
  await page.screenshot({ path: path.join(OUT, `${PREFIX}-${name}.png`), timeout: 300_000 });
  console.log("captura:", name);
};
// [nome, posição da câmera, alvo] ou [nome, x, z, yaw] (jogador no chão, câmera normal)
const SHOTS = process.env.GCO_SHOTS ? JSON.parse(process.env.GCO_SHOTS) : [
  ["visao-geral", [0, 300, -420], [0, 40, 520]],
  ["mirante-cotovelos", [40, 150, 380], [-60, 50, 560]],
  ["rotatoria", [80, 120, 760], [0, 46, 842]],
  ["via-expressa", [-420, 80, 760], [-820, 40, 660]],
  ["costao-leste", [330, 26, -20], [640, 30, -40]],
  ["costao-oeste", [-320, 22, 0], [-640, 10, 50]],
  ["porto-do-alto", [-760, 140, -160], [-1060, 0, 200]],
  ["centro-do-alto", [780, 120, -120], [1060, 5, 220]],
  ["saida-mirante", 71, 352, 0],
  ["cotovelo-chao", -110, 514, -1.4],
  ["fim-da-praia-oeste", -360, -25, -1.57],
  ["fim-da-praia-leste", 325, -20, 1.57],
];
for (const s of SHOTS) {
  if (Array.isArray(s[1])) {
    await page.evaluate(([p, t]) => window.__gco.photo(p, t), [s[1], s[2]]);
  } else {
    await page.evaluate(([x, z, yaw]) => { window.__gco.photo(null); window.__gco.teleport(x, z, yaw); }, [s[1], s[2], s[3]]);
  }
  await shot(s[0]);
}
await browser.close();
server.close();
