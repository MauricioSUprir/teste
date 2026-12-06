// Teste de direção de ponta a ponta: entra num carro, acelera, vira, freia,
// dá ré e sai. Os tempos são do relógio da simulação (a física avança em
// passo fixo), então o teste espera por condições, não por segundos.
// Uso: npm run build && node tests/e2e/drive.mjs
import { chromium } from "playwright";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve("dist");
const OUT = path.resolve("tests/e2e/output");
const PORT = 4324;
fs.mkdirSync(OUT, { recursive: true });
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".wasm": "application/wasm", ".svg": "image/svg+xml" };
const server = http.createServer((req, res) => {
  const url = decodeURIComponent((req.url ?? "/").split("?")[0]);
  const file = path.join(ROOT, url === "/" ? "index.html" : url);
  if (!file.startsWith(ROOT)) return res.writeHead(403).end();
  fs.readFile(file, (err, data) => (err ? res.writeHead(404).end() : (res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] ?? "application/octet-stream" }), res.end(data))));
});
await new Promise((r) => server.listen(PORT, r));

const results = [];
const check = (name, ok, detail = "") => {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASSOU" : "FALHOU"}  ${name}${detail ? `  (${detail})` : ""}`);
};
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 640, height: 360 }, deviceScaleFactor: 1 });
page.setDefaultTimeout(120_000); // CI lento: clique e espera com folga
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => {
  if (m.type() === "error" && !/getBoundingBoxRenderer|getOutlineRenderer/.test(m.text())) errors.push(m.text());
});
await page.goto(`http://localhost:${PORT}/?test=1&autostart=1&dynres=0&quality=low`);
await page.waitForFunction(() => window.__gco?.state() === "playing" && window.__gco.player().grounded, null, { timeout: 300_000 });

const car = () => page.evaluate(() => window.__gco.car());
const until = (fn, arg, timeout = 120_000) => page.waitForFunction(fn, arg, { timeout, polling: 100 });

// carros estacionados existem e estão parados no chão
const parked = await page.evaluate(() => window.__gco.cars());
check("carros estacionados pela cidade", parked.length >= 10 && parked.every((c) => Math.abs(c.y) < 0.3), `${parked.length} carros`);

// avenida, pista da cidade, olhando para -X, com 200 m de reta pela frente
await page.evaluate(() => { window.__gco.teleport(150, 27.6, -Math.PI / 2); });
await page.waitForTimeout(500);
await page.evaluate(() => window.__gco.spawnCar(1, 4, true));
await until(() => window.__gco.car() !== null);
// assenta na suspensão
await until(() => { const c = window.__gco.car(); return c && c.contacts === 4 && Math.abs(c.speed) < 0.3; });
let c = await car();
check("entra no carro e ele assenta nas 4 rodas", c.contacts === 4 && c.upY > 0.98 && Math.abs(c.y) < 0.15, `y=${c.y.toFixed(3)} rodas=${c.contacts}`);
const hud = await page.evaluate(() => !document.querySelector(".speedo").classList.contains("hidden"));
check("painel do carro aparece", hud);

const x0 = c.x;
await page.keyboard.down("KeyW");
await until(() => window.__gco.car().speed > 14);
c = await car();
await page.keyboard.up("KeyW");
check("acelera acima de 50 km/h em linha reta", c.kmh > 50 && Math.abs(c.z - 27.6) < 0.6 && c.upY > 0.98, `${c.kmh.toFixed(0)} km/h, marcha ${c.gear}, desvio ${(c.z - 27.6).toFixed(2)} m`);
check("anda para a frente (sentido -X)", c.x < x0 - 10, `${(x0 - c.x).toFixed(1)} m`);
await page.keyboard.down("KeyS");
await until(() => Math.abs(window.__gco.car().speed) < 1);
c = await car();
check("freia até parar", Math.abs(c.speed) < 1 && c.upY > 0.98, `${c.kmh.toFixed(1)} km/h`);
await until(() => window.__gco.car().speed < -2);
c = await car();
check("dá ré segurando o freio parado", c.speed < -2 && c.gear === -1, `${c.speed.toFixed(1)} m/s, marcha ${c.gear}`);
await page.keyboard.up("KeyS");
await until(() => Math.abs(window.__gco.car().speed) < 0.5);
// curva à direita saindo do lugar (como numa esquina)
const yaw0 = (await car()).yaw;
await page.keyboard.down("KeyW");
await page.keyboard.down("KeyD");
await until((y0) => { const d = window.__gco.car().yaw - y0; return Math.atan2(Math.sin(d), Math.cos(d)) > 0.5; }, yaw0);
await page.keyboard.up("KeyD");
await page.keyboard.up("KeyW");
c = await car();
check("vira à direita sem capotar, com as rodas no chão", c.upY > 0.95 && c.contacts >= 3, `giro ${(c.yaw - yaw0).toFixed(2)} rad, rodas ${c.contacts}`);
await page.keyboard.down("KeyS");
await until(() => Math.abs(window.__gco.car().speed) < 0.5);
await page.keyboard.up("KeyS");
await page.screenshot({ path: path.join(OUT, "dirigindo.png"), timeout: 120_000 });
await page.keyboard.press("KeyE");
await until(() => window.__gco.car() === null);
const p = await page.evaluate(() => window.__gco.player());
check("sai do carro e fica em pé ao lado", Math.abs(p.y) < 0.5, `y=${p.y.toFixed(2)}`);
const gone = await page.evaluate(() => document.querySelector(".speedo").classList.contains("hidden"));
check("painel some ao sair", gone);
check("nenhum erro no console", errors.length === 0, errors.slice(0, 3).join(" | "));

await browser.close();
server.close();
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} verificações de direção passaram.`);
process.exit(failed ? 1 : 0);
