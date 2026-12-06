// Capturas de referência do carro estragado e do posto (v0.11.1). Não é teste
// de aprovação. Uso: npm run build && node tests/e2e/dano-fotos.mjs
// GCO_DIST, GCO_OUT, GCO_QUALITY, GCO_PREFIX e GCO_PORT mudam o padrão.
import { chromium } from "playwright";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(process.env.GCO_DIST ?? "dist");
const OUT = path.resolve(process.env.GCO_OUT ?? "tests/e2e/output");
const PREFIX = process.env.GCO_PREFIX ?? "dano-foto";
const PORT = Number(process.env.GCO_PORT ?? 4348);
fs.mkdirSync(OUT, { recursive: true });
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".wasm": "application/wasm", ".svg": "image/svg+xml", ".webp": "image/webp", ".png": "image/png", ".jpg": "image/jpeg", ".glb": "model/gltf-binary", ".json": "application/json", ".mp4": "video/mp4" };
const server = http.createServer((req, res) => {
  const u = decodeURIComponent((req.url ?? "/").split("?")[0]);
  const file = path.join(ROOT, u === "/" ? "index.html" : u);
  fs.readFile(file, (err, data) => (err ? res.writeHead(404).end() : (res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] ?? "application/octet-stream" }), res.end(data))));
}).listen(PORT);
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
page.on("pageerror", (e) => console.log("ERRO:", e.message));
page.on("console", (m) => m.type() === "error" && console.log("console:", m.text()));
const gco = (fn, arg) => page.evaluate(fn, arg);
const until = (fn, arg, timeout = 300_000) => page.waitForFunction(fn, arg, { timeout, polling: 100 });
const simWait = async (s) => {
  const t0 = await gco(() => window.__gco.simTime());
  await until((a) => window.__gco.simTime() > a.t0 + a.s, { t0, s });
};
const shot = async (name, clip) => {
  await page.screenshot({ path: path.join(OUT, `${PREFIX}-${name}.png`), timeout: 300_000, clip });
  console.log("captura:", name, JSON.stringify(await gco(() => window.__gco.carFx())));
};

await page.goto(`http://localhost:${PORT}/?test=1&autostart=1&dynres=0&quality=${process.env.GCO_QUALITY ?? "high"}`);
await until(() => window.__gco?.state() === "playing" && window.__gco.cityReady(), null, 400_000);
await gco(() => {
  localStorage.removeItem("gco.comercio");
  document.querySelector(".hint")?.classList.add("hidden");
  window.__gco.setHour(15);
  window.__gco.setMoney(3000);
});

// três carros lado a lado na avenida: inteiro, amassado e soltando fumaça
const W = -Math.PI / 2;
const ids = [];
for (const x of [154, 146, 138]) {
  await gco(([px, y]) => window.__gco.teleport(px, 27.6, y), [x, W]);
  await simWait(0.2);
  ids.push(await gco(() => window.__gco.spawnCar(1, 4, false)));
}
await gco((y) => window.__gco.teleport(120, 36, y), W);
await gco((i) => {
  window.__gco.setCar({ id: i[1], health: 55 });
  window.__gco.setCar({ id: i[2], health: 12 });
}, ids);
await gco(() => window.__gco.photo([124, 2.6, 22.8], [143, 0.8, 27.6], true));
await simWait(3);
await shot("lado-a-lado");
// o amassado de perto (frente)
await gco(() => window.__gco.photo([139.2, 1.5, 30.2], [142.2, 0.6, 27.6], true));
await simWait(0.5);
await shot("amassado-frente");
// pega fogo
await gco((i) => window.__gco.setCar({ id: i[2], health: 0 }), ids);
await gco(() => window.__gco.photo([127.6, 2.3, 22.6], [134, 1.1, 27.6], true));
await simWait(3);
await shot("fogo");
await gco(() => window.__gco.photo([126.4, 2.9, 22.4], [134, 1.8, 27.6], true));
// explode: captura logo depois do estouro
const before = (await gco(() => window.__gco.carFx())).estouros;
await until((b) => window.__gco.carFx().estouros > b, before, 1_200_000);
await shot("explosao");
await simWait(0.4);
await shot("explosao-2");
await simWait(4);
await gco(() => window.__gco.photo([128.6, 2.7, 22.4], [134, 0.6, 27.6], true));
await simWait(0.5);
await shot("carcaca");

// painel: dirigindo com pouca gasolina e lataria baixa
await gco((y) => window.__gco.teleport(100, 27.6, y), W);
await gco(() => window.__gco.photo(null));
await simWait(0.3);
await gco(() => window.__gco.spawnCar(0, 2, true));
await gco(() => window.__gco.setCar({ health: 45, fuel: 0.1 }));
await simWait(1);
await shot("painel", { x: 1020, y: 520, width: 260, height: 200 });

// posto: carro embaixo da cobertura, o tanque enche
const po = (await gco(() => window.__gco.postos()))[1];
await gco((p) => window.__gco.moveCar(p.cx, p.cz, Math.PI / 2), po);
await until(() => /tanque cheio/.test(document.querySelector(".toast")?.textContent ?? ""), null, 120_000).catch(() => console.log("sem aviso do posto"));
await shot("posto");

// à noite: carro pegando fogo
await gco(() => window.__gco.setHour(21));
await gco((y) => window.__gco.teleport(60, 27.6, y), W);
await gco(() => window.__gco.exitCar());
await simWait(0.5);
const night = await gco(() => window.__gco.spawnCar(2, 1, false));
await gco((i) => window.__gco.setCar({ id: i, health: 0 }), night);
const c = await gco((i) => window.__gco.carCond(i), night);
await gco((p) => window.__gco.photo([p.x + 6, 2.2, p.z + 5], [p.x, 1, p.z], true), c);
await simWait(3);
await shot("fogo-noite");

await browser.close();
server.close();
