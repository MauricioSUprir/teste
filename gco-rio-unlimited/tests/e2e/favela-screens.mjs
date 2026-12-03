// Capturas de referência das comunidades (não é teste de aprovação).
// Uso: npm run build && node tests/e2e/favela-screens.mjs
// GCO_DIST (pasta do build), GCO_OUT (saída), GCO_QUALITY, GCO_PREFIX e GCO_HOUR mudam o padrão.
import { chromium } from "playwright";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(process.env.GCO_DIST ?? "dist");
const OUT = path.resolve(process.env.GCO_OUT ?? "tests/e2e/output");
const PREFIX = process.env.GCO_PREFIX ?? "favela";
fs.mkdirSync(OUT, { recursive: true });
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".wasm": "application/wasm", ".svg": "image/svg+xml", ".webp": "image/webp", ".png": "image/png", ".jpg": "image/jpeg", ".glb": "model/gltf-binary", ".json": "application/json", ".mp4": "video/mp4" };
const server = http.createServer((req, res) => {
  const u = decodeURIComponent((req.url ?? "/").split("?")[0]);
  const file = path.join(ROOT, u === "/" ? "index.html" : u);
  fs.readFile(file, (err, data) => (err ? res.writeHead(404).end() : (res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] ?? "application/octet-stream" }), res.end(data))));
}).listen(4341);
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
page.on("pageerror", (e) => console.log("ERRO:", e.message));
await page.goto(`http://localhost:4341/?test=1&autostart=1&dynres=0&quality=${process.env.GCO_QUALITY ?? "high"}`);
await page.waitForFunction(() => window.__gco?.state() === "playing" && window.__gco.cityReady(), null, { timeout: 400_000 });
await page.evaluate((h) => { document.querySelector(".hint")?.classList.add("hidden"); window.__gco.setHour(h); }, Number(process.env.GCO_HOUR ?? 10));
const shot = async (name) => {
  await page.waitForTimeout(Number(process.env.GCO_WAIT ?? 5000));
  await page.screenshot({ path: path.join(OUT, `${PREFIX}-${name}.png`), timeout: 300_000 });
  console.log("captura:", name);
};
// [nome, posição da câmera, alvo] ou [nome, x, z, yaw] (jogador no chão, câmera normal)
const SHOTS = process.env.GCO_SHOTS ? JSON.parse(process.env.GCO_SHOTS) : [
  ["vista-da-cidade", [-262, 34, 118], [-392, 14, 236]],
  ["vista-do-alto", [-468, 52, 214], [-330, 8, 222]],
  ["vista-da-praia", [-215, 4, -60], [-390, 22, 225]],
  ["rua-de-baixo", -338, 196, Math.PI],
  ["beco", -348.3, 224.8, -1.59],
  ["ladeira", -346.2, 149, -0.42],
  ["rua-do-alto", -390.2, 171.5, 0.27],
  ["leste-de-longe", [262, 30, 110], [400, 12, 240]],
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
