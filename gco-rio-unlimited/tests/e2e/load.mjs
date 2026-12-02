// Mede o carregamento: bytes baixados, tempo até a tela de título e duração
// de cada fase (motor, física, orla, texturas, shaders), com rede e CPU
// simuladas. Uso: npm run build && node tests/e2e/load.mjs
//
// Atenção: este servidor não tem GPU. A fase "texturas e shaders" inclui a
// compilação de shaders por software (SwiftShader), muito mais lenta que numa
// placa de vídeo real. As fases de CPU (construção da orla) e a rede são
// representativas.
import { chromium, devices } from "playwright";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const ROOT = path.resolve("dist");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".wasm": "application/wasm", ".svg": "image/svg+xml", ".webp": "image/webp" };
const COMPRESS = new Set([".html", ".js", ".css", ".wasm", ".svg"]);
// servidor com gzip, como uma hospedagem estática comum
const server = http.createServer((req, res) => {
  const u = decodeURIComponent((req.url ?? "/").split("?")[0]);
  const file = path.join(ROOT, u === "/" ? "index.html" : u);
  if (!file.startsWith(ROOT)) return res.writeHead(403).end();
  fs.readFile(file, (err, data) => {
    if (err) return res.writeHead(404).end();
    const ext = path.extname(file);
    const headers = { "Content-Type": TYPES[ext] ?? "application/octet-stream", "Cache-Control": "no-cache" };
    if (COMPRESS.has(ext) && /gzip/.test(req.headers["accept-encoding"] ?? "")) {
      res.writeHead(200, { ...headers, "Content-Encoding": "gzip" });
      return res.end(zlib.gzipSync(data, { level: 6 }));
    }
    res.writeHead(200, headers);
    res.end(data);
  });
}).listen(4330);

const SCENARIOS = [
  { name: "PC, internet boa (50 Mbps)", quality: "high", ctx: { viewport: { width: 1280, height: 720 } }, net: { down: 50e6, up: 10e6, rtt: 20 }, cpu: 1 },
  { name: "PC, internet média (10 Mbps)", quality: "high", ctx: { viewport: { width: 1280, height: 720 } }, net: { down: 10e6, up: 2e6, rtt: 40 }, cpu: 1 },
  { name: "Celular 4G (9 Mbps) e CPU 4x mais lenta", quality: "auto", ctx: { ...devices["Pixel 7"] }, net: { down: 9e6, up: 1.5e6, rtt: 85 }, cpu: 4 },
];

const only = process.env.GCO_SCENARIO ? Number(process.env.GCO_SCENARIO) : null;
const browser = await chromium.launch();
const results = [];
for (const sc of SCENARIOS.filter((_, i) => only === null || i === only)) {
  const context = await browser.newContext(sc.ctx);
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await cdp.send("Network.enable");
  await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
  await cdp.send("Network.emulateNetworkConditions", {
    offline: false,
    latency: sc.net.rtt,
    downloadThroughput: sc.net.down / 8,
    uploadThroughput: sc.net.up / 8,
  });
  if (sc.cpu > 1) await cdp.send("Emulation.setCPUThrottlingRate", { rate: sc.cpu });
  const sizes = new Map();
  cdp.on("Network.responseReceived", (e) => sizes.set(e.requestId, { url: e.response.url, bytes: 0 }));
  cdp.on("Network.loadingFinished", (e) => {
    const r = sizes.get(e.requestId);
    if (r) r.bytes = e.encodedDataLength;
  });
  const t0 = Date.now();
  const q = sc.quality === "auto" ? "" : `&quality=${sc.quality}`;
  await page.goto(`http://localhost:4330/?test=1${q}`);
  await page.waitForFunction(() => window.__gco?.state() === "title", null, { timeout: 600_000 });
  const wall = (Date.now() - t0) / 1000;
  await page.waitForFunction(() => window.__gco.ready(), null, { timeout: 600_000 });
  const wallReady = (Date.now() - t0) / 1000;
  const load = await page.evaluate(() => window.__gco.load());
  const quality = await page.evaluate(() => window.__gco.stats().quality);
  const list = [...sizes.values()].filter((r) => r.bytes > 0);
  const total = list.reduce((s, r) => s + r.bytes, 0);
  const biggest = list.sort((a, b) => b.bytes - a.bytes).slice(0, 5).map((r) => `${path.basename(r.url)} ${(r.bytes / 1024).toFixed(0)} KB`);
  results.push({ sc, wall, wallReady, load, total, count: list.length, biggest, quality });
  await context.close();
}
await browser.close();
server.close();

for (const r of results) {
  console.log(`\n== ${r.sc.name} (perfil ${r.quality}) ==`);
  console.log(`Tela de título: ${r.wall.toFixed(1)} s | pronto para jogar: ${r.wallReady.toFixed(1)} s | baixado: ${(r.total / 1048576).toFixed(2)} MB em ${r.count} arquivos`);
  console.log(`Fases: ${r.load.phases.map((p) => `${p.name} ${(p.ms / 1000).toFixed(2)}s`).join(" | ")}`);
  console.log(`Maiores: ${r.biggest.join(", ")}`);
}
