// Capturas da moto para a documentação (v0.12.0): pilotando na curva, motos paradas,
// moto do trânsito e queda. Uso: npm run build && node tests/e2e/moto-fotos.mjs
import { chromium } from "playwright";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve("dist");
const OUT = path.resolve("tests/e2e/output");
const PORT = 4349;
fs.mkdirSync(OUT, { recursive: true });
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".wasm": "application/wasm", ".svg": "image/svg+xml" };
const server = http.createServer((req, res) => {
  const url = decodeURIComponent((req.url ?? "/").split("?")[0]);
  const file = path.join(ROOT, url === "/" ? "index.html" : url);
  if (!file.startsWith(ROOT)) return res.writeHead(403).end();
  fs.readFile(file, (err, data) => (err ? res.writeHead(404).end() : (res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] ?? "application/octet-stream" }), res.end(data))));
});
await new Promise((r) => server.listen(PORT, r));
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
const until = (fn, arg, timeout = 300_000) => page.waitForFunction(fn, arg, { timeout, polling: 200 });
const ok = (p) => p.then(() => true, () => false);
const gco = (fn, arg) => page.evaluate(fn, arg);
const simWait = async (s) => {
  const t0 = await gco(() => window.__gco.simTime());
  await until((a) => window.__gco.simTime() > a.t0 + a.s, { t0, s });
};
const shot = (name) => page.screenshot({ path: path.join(OUT, `moto-foto-${name}.png`) });
await page.goto(`http://localhost:${PORT}/?test=1&autostart=1&dynres=0&quality=${process.env.GCO_QUALITY ?? "high"}`);
await until(() => window.__gco?.state() === "playing" && window.__gco.cityReady(), null, 600_000);
await gco(() => {
  document.querySelector(".hint")?.classList.add("hidden");
  window.__gco.setHour(16);
});
const W = -Math.PI / 2;
// 1. motos paradas na beira da calçada (sem piloto, no descanso)
await gco((y) => window.__gco.teleport(150, 29.2, y), W);
await simWait(0.4);
await gco(() => window.__gco.spawnMoto(0, 4, false));
await gco((y) => window.__gco.teleport(152.4, 29.2, y), W);
await simWait(0.4);
await gco(() => window.__gco.spawnMoto(1, 3, false));
await gco((y) => window.__gco.teleport(140, 20, y), W);
await simWait(1.5);
await gco(() => window.__gco.photo([143.2, 1.5, 25.6], [147.6, 0.55, 29.2], false));
await simWait(0.5);
await shot("paradas");
await gco(() => window.__gco.photo(null));
// 2. pilotando a Faísca: embala e deita na curva para a esquerda
await gco((y) => window.__gco.teleport(200, 27.6, y), W);
await simWait(0.5);
await gco(() => window.__gco.spawnMoto(0, 0, true));
await simWait(0.8);
await page.keyboard.down("KeyW");
await simWait(2.6);
await page.keyboard.up("KeyW");
await page.keyboard.down("KeyA");
await ok(until(() => (window.__gco.car()?.lean ?? 0) < -0.55, null, 60_000));
await shot("curva");
await page.keyboard.up("KeyA");
await page.keyboard.down("KeyS");
await ok(until(() => Math.abs(window.__gco.car()?.speed ?? 0) < 0.5, null, 60_000));
await page.keyboard.up("KeyS");
await gco(() => window.__gco.exitCar());
await simWait(0.5);
// 3. moto do trânsito, com piloto de capacete
await gco((y) => window.__gco.teleport(120, 27.6, y), W);
await simWait(0.5);
const tid = await gco(() => window.__gco.trafficMoto(1, 30, 60));
await simWait(1.2);
const t = await gco((i) => window.__gco.trafficCars().find((c) => c.id === i) ?? null, tid);
if (t) {
  const fx = Math.sin(t.yaw), fz = Math.cos(t.yaw);
  const rx = Math.cos(t.yaw), rz = -Math.sin(t.yaw);
  // a câmera fica um pouco à frente, do lado direito, mirando onde a moto vai estar
  const ax = t.x + fx * 2, az = t.z + fz * 2;
  await gco((o) => window.__gco.photo(o.pos, o.tgt, false), { pos: [ax + rx * 3.6 + fx * 2.6, t.y + 1.3, az + rz * 3.6 + fz * 2.6], tgt: [ax, t.y + 0.7, az] });
  await simWait(0.15);
  await shot("transito");
  await gco(() => window.__gco.photo(null));
}
// 4. queda: a Faísca bate num carro parado
await gco((y) => window.__gco.teleport(172, 27.6, y), W);
await simWait(0.4);
await gco(() => window.__gco.spawnCar(1, 4, false));
await gco((y) => window.__gco.teleport(196, 27.6, y), W);
await simWait(0.4);
await gco(() => window.__gco.spawnMoto(0, 2, true));
await simWait(0.8);
await page.keyboard.down("KeyW");
// no perfil Alto o navegador sem placa de vídeo é bem mais lento: espera mais
const fell = await ok(until(() => !window.__gco.car(), null, 600_000));
await page.keyboard.up("KeyW");
await simWait(1.5);
if (fell) {
  const p = await gco(() => window.__gco.player());
  await gco((o) => window.__gco.photo([o.x + 3.2, o.y + 1.8, o.z + 4.2], [o.x, o.y + 0.4, o.z], false), p);
  await simWait(0.15);
  await shot("queda");
} else console.log("a moto não bateu: sem foto da queda");
await browser.close();
server.close();
console.log("capturas em", OUT);
