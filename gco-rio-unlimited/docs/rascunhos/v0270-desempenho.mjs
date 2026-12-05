// Custo do capítulo 2 (v0.27.0): carregar, malhas, triângulos, desenho; no pátio do depósito com os seis armados, contra o mesmo lugar sem a missão.
import { chromium } from "playwright";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
const ROOT = path.resolve(process.env.DIST);
const PORT = Number(process.env.PORT ?? 4386);
const Q = process.env.Q ?? "high";
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".wasm": "application/wasm", ".svg": "image/svg+xml", ".webp": "image/webp", ".glb": "model/gltf-binary", ".json": "application/json", ".woff2": "font/woff2" };
const server = http.createServer((req, res) => {
  const file = path.join(ROOT, (req.url ?? "/").split("?")[0] === "/" ? "index.html" : decodeURIComponent((req.url ?? "/").split("?")[0]));
  fs.readFile(file, (err, data) => (err ? res.writeHead(404).end() : (res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] ?? "application/octet-stream" }), res.end(data))));
}).listen(PORT);
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
page.on("pageerror", (e) => console.log("ERRO:", e.message));
const t0 = Date.now();
await page.goto(`http://localhost:${PORT}/?test=1&autostart=1&dynres=0&quality=${Q}&hora=11`);
await page.waitForFunction(() => window.__gco?.state() === "playing" && window.__gco.cityReady() && window.__gco.player().grounded, null, { timeout: 600_000 });
const load = (Date.now() - t0) / 1000;
const tot = await page.evaluate(() => {
  const ms = window.__gco.scene().meshes;
  let tris = 0;
  for (const m of ms) tris += (m.getTotalIndices?.() ?? 0) / 3;
  return { meshes: ms.length, tris: Math.round(tris) };
});
const stats = async () => {
  await page.evaluate(() => window.__gco.renderStats());
  await page.waitForTimeout(2500);
  const s = await page.evaluate(() => window.__gco.renderStats());
  const n = await page.evaluate(() => window.__gco.people().length);
  return `${s.active} ativas, ${(s.tris / 1e6).toFixed(2)} M tri, ${s.drawsNow} draws, ${n} pessoas`;
};
const at = async (x, z, yaw, wait = 6000) => {
  await page.evaluate(([x, z, yaw]) => window.__gco.teleport(x, z, yaw), [x, z, yaw]);
  await page.waitForTimeout(wait);
  return stats();
};
const inicio = await at(0, 60, 0);
const avenida = await at(-10, 34, Math.PI / 2, 20000);
let patio = "-";
const CH = ["primeiro-dia", "desmanche", "entrega-no-morro", "taxa-de-protecao", "primeiro-assalto", "carga-na-serra", "mare-cheia"];
await page.evaluate((ids) => window.__gco.storyDone(ids), CH);
if (await page.evaluate(() => window.__gco.story().available.includes("armazem"))) {
  await page.evaluate(() => window.__gco.storyStart("armazem"));
  await page.evaluate(() => window.__gco.storySkip());
  await page.waitForFunction(() => window.__gco.story().active === "armazem" && window.__gco.story().step === 1 && !window.__gco.story().talk, null, { timeout: 300_000 });
  const gate = await page.evaluate(() => window.__gco.story().target);
  await page.evaluate((g) => window.__gco.teleport(g.x, g.z + 6, Math.PI), gate);
  await page.waitForFunction(() => (window.__gco.story().groups.find((g) => g.id === "patio")?.members ?? []).filter((m) => m.alive && !m.gone).length >= 6, null, { timeout: 300_000 });
  await page.evaluate(() => window.__gco.setHealth(100));
  patio = await stats();
  await page.evaluate(() => { window.__gco.setHealth(100); window.__gco.storyAbort(); window.__gco.clearWanted(); });
  await page.waitForTimeout(4000);
  patio += " | sem a missão: " + (await stats());
} else {
  const p = { x: 0, z: 0 };
  patio = "sem o capítulo 2";
}
console.log(JSON.stringify({ Q, load: load.toFixed(1), ...tot, inicio, avenida, patio }));
await browser.close();
server.close();
