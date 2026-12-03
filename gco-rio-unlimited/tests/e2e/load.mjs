// Mede o carregamento: bytes baixados, tempo até a tela de título e duração
// de cada fase (motor, física, orla, texturas, shaders), com rede e CPU
// simuladas. Mede a primeira visita e a volta do jogador (cache do navegador).
// Uso: npm run build && node tests/e2e/load.mjs
//   GCO_SCENARIO=2      só um cenário (0, 1 ou 2)
//   GCO_CACHE=padrao    simula o Render sem regras (max-age=0: o navegador
//                       confere cada arquivo de novo); sem isso, usa as regras
//                       de deploy/cache-headers.json, como no site público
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
import crypto from "node:crypto";

const ROOT = path.resolve("dist");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".wasm": "application/wasm", ".svg": "image/svg+xml", ".webp": "image/webp", ".png": "image/png", ".mp4": "video/mp4", ".webm": "video/webm" };
const COMPRESS = new Set([".html", ".js", ".css", ".wasm", ".svg"]);
const RULES = process.env.GCO_CACHE === "padrao" ? [] : JSON.parse(fs.readFileSync("deploy/cache-headers.json", "utf8")).rules;
const RENDER_DEFAULT = "public, max-age=0";
function cacheControl(urlPath) {
  // "/assets/*" vale para tudo que começa assim; "/" ou "/index.html" só para o próprio endereço (como no Render)
  const hits = (p) => (p.endsWith("*") ? urlPath.startsWith(p.slice(0, -1)) : urlPath === p);
  for (const r of RULES) if (r.name.toLowerCase() === "cache-control" && hits(r.path)) return r.value;
  return RENDER_DEFAULT;
}
// servidor com gzip, ETag e 304, como a CDN do Render
const hits = { total: 0, notModified: 0 };
const server = http.createServer((req, res) => {
  const u = decodeURIComponent((req.url ?? "/").split("?")[0]);
  const file = path.join(ROOT, u === "/" ? "index.html" : u);
  if (!file.startsWith(ROOT)) return res.writeHead(403).end();
  fs.readFile(file, (err, data) => {
    if (err) return res.writeHead(404).end();
    hits.total++;
    const ext = path.extname(file);
    const etag = `W/"${crypto.createHash("md5").update(data).digest("hex")}"`;
    const headers = { "Content-Type": TYPES[ext] ?? "application/octet-stream", "Cache-Control": cacheControl(u), ETag: etag };
    if (req.headers["if-none-match"] === etag) {
      hits.notModified++;
      return res.writeHead(304, headers).end();
    }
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

/** Abre o jogo numa aba nova (o cache do navegador é o do contexto) e mede. */
async function visit(context, sc) {
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await cdp.send("Network.enable");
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
  const before = { ...hits };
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
  const biggest = list.sort((a, b) => b.bytes - a.bytes).slice(0, 5).map((r) => `${path.basename(r.url.split("?")[0])} ${(r.bytes / 1024).toFixed(0)} KB`);
  const server = { total: hits.total - before.total, notModified: hits.notModified - before.notModified };
  await page.close();
  return { wall, wallReady, load, total, count: list.length, biggest, quality, server };
}

for (const sc of SCENARIOS.filter((_, i) => only === null || i === only)) {
  const context = await browser.newContext(sc.ctx);
  const first = await visit(context, sc);
  const again = await visit(context, sc);
  results.push({ sc, first, again });
  await context.close();
}
await browser.close();
server.close();

console.log(`Regras de cache: ${RULES.length ? "deploy/cache-headers.json" : "padrão do Render (max-age=0)"}`);
for (const r of results) {
  console.log(`\n== ${r.sc.name} (perfil ${r.first.quality}) ==`);
  for (const [label, v] of [["1ª visita", r.first], ["volta   ", r.again]]) {
    console.log(`${label}: título ${v.wall.toFixed(1)} s | pronto ${v.wallReady.toFixed(1)} s | baixado ${(v.total / 1048576).toFixed(2)} MB | pedidos ao servidor ${v.server.total} (${v.server.notModified} só conferidos)`);
  }
  console.log(`Fases (1ª visita): ${r.first.load.phases.map((p) => `${p.name} ${(p.ms / 1000).toFixed(2)}s`).join(" | ")}`);
  console.log(`Maiores: ${r.first.biggest.join(", ")}`);
}
