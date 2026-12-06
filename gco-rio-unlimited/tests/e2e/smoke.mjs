// Teste de fumaça de ponta a ponta: abre o jogo compilado (dist/) num Chromium
// headless e verifica andar, pular, agachar, câmera e interação.
// Uso: npm run build && npm run test:e2e
import { chromium } from "playwright";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve("dist");
const OUT = path.resolve("tests/e2e/output");
const PORT = 4321;
const QUALITY = process.env.GCO_QUALITY ?? "low";
fs.mkdirSync(OUT, { recursive: true });

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".wasm": "application/wasm", ".svg": "image/svg+xml" };
const server = http.createServer((req, res) => {
  const url = decodeURIComponent((req.url ?? "/").split("?")[0]);
  const file = path.join(ROOT, url === "/" ? "index.html" : url);
  if (!file.startsWith(ROOT)) return res.writeHead(403).end();
  fs.readFile(file, (err, data) => {
    if (err) return res.writeHead(404).end();
    res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] ?? "application/octet-stream" });
    res.end(data);
  });
});
await new Promise((r) => server.listen(PORT, r));

const results = [];
const check = (name, ok, detail = "") => {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASSOU" : "FALHOU"}  ${name}${detail ? `  (${detail})` : ""}`);
};

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
page.setDefaultTimeout(120_000); // CI lento: clique e espera com folga
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
// Renderizadores opcionais que a cena consulta mas o jogo não usa (caixa envolvente e contorno).
const OPTIONAL = /getBoundingBoxRenderer|getOutlineRenderer/;
page.on("console", (m) => {
  // erros e avisos de módulo do motor ausente contam como falha
  const t = m.text();
  if (m.type() === "error" || (/requires a side-effect import/.test(t) && !OPTIONAL.test(t))) errors.push(t);
});

const T = 180_000;
const api = (fn, arg) => page.evaluate(fn, arg);
const shot = (name) => page.screenshot({ path: path.join(OUT, name) });

try {
  const t0 = Date.now();
  await page.goto(`http://localhost:${PORT}/?test=1&autostart=1&quality=${QUALITY}`);
  await page.waitForFunction(() => window.__gco?.state() === "playing", null, { timeout: T });
  check("jogo carrega e entra em modo jogando", true, `${((Date.now() - t0) / 1000).toFixed(1)} s`);
  const stats = await api(() => window.__gco.stats());
  check("orla construída", stats.buildings > 40 && stats.colliders > 100, `${stats.buildings} prédios, ${stats.colliders} colisores, ${stats.meshes} malhas, ${stats.renderer}`);

  await page.waitForFunction(() => window.__gco.player().grounded, null, { timeout: T });
  const p0 = await api(() => window.__gco.player());
  check("personagem apoiado no chão", p0.grounded && Math.abs(p0.y - 0.15) < 0.3, `y=${p0.y.toFixed(2)}`);
  await shot("01-terceira-pessoa.png");

  // andar para a frente
  await page.keyboard.down("KeyW");
  await page.waitForFunction((s) => Math.hypot(window.__gco.player().x - s.x, window.__gco.player().z - s.z) > 3, p0, { timeout: T });
  const pRun = await api(() => window.__gco.player());
  await page.keyboard.down("ShiftLeft");
  await page.waitForFunction(() => window.__gco.player().speed > 6, null, { timeout: T });
  const pSprint = await api(() => window.__gco.player());
  await page.keyboard.up("ShiftLeft");
  await page.keyboard.up("KeyW");
  check("andar/correr desloca o personagem", true, `${Math.hypot(pRun.x - p0.x, pRun.z - p0.z).toFixed(1)} m`);
  check("sprint acelera acima de 6 m/s", pSprint.speed > 6, `${pSprint.speed.toFixed(1)} m/s`);
  await page.waitForFunction(() => window.__gco.player().speed < 0.5, null, { timeout: T });

  // pular
  const before = await api(() => window.__gco.player());
  await page.keyboard.press("Space");
  await page.waitForFunction((y) => window.__gco.player().y > y + 0.4, before.y, { timeout: T });
  check("pulo sobe mais de 40 cm", true);
  await page.waitForFunction(() => window.__gco.player().grounded, null, { timeout: T });

  // agachar
  await page.keyboard.press("KeyC");
  await page.waitForFunction(() => window.__gco.player().crouched, null, { timeout: T });
  check("agachar", true);
  await page.keyboard.press("KeyC");
  await page.waitForFunction(() => !window.__gco.player().crouched, null, { timeout: T });

  // câmera em primeira pessoa
  await page.keyboard.press("KeyV");
  await page.waitForFunction(() => window.__gco.camera().fp > 0.95, null, { timeout: T });
  check("troca para primeira pessoa", true);
  await shot("02-primeira-pessoa.png");
  await page.keyboard.press("KeyV");
  await page.waitForFunction(() => window.__gco.camera().fp < 0.05, null, { timeout: T });

  // interação com quiosque
  const kiosk = (await api(() => window.__gco.kiosks()))[1];
  await api((k) => window.__gco.teleport(k.x, k.z + 2.2, Math.PI), kiosk);
  await page.waitForFunction((id) => window.__gco.focus() === id, kiosk.id, { timeout: T });
  await page.keyboard.press("KeyE");
  await page.waitForFunction(() => /água de coco/.test(document.querySelector(".toast")?.textContent ?? ""), null, { timeout: T });
  check("interação com quiosque mostra mensagem", true, kiosk.id);
  await api(() => window.__gco.setYaw(Math.PI * 0.85));
  await page.waitForTimeout(2500);
  await shot("03-quiosque.png");

  // vista da avenida
  await api(() => window.__gco.teleport(-60, 31.5, Math.PI / 2 + 0.25));
  await page.waitForTimeout(4000);
  await shot("04-avenida.png");

  check("nenhum erro no console", errors.length === 0, errors.slice(0, 3).join(" | "));
} catch (err) {
  check("execução sem exceções", false, String(err).slice(0, 300));
  await shot("erro.png").catch(() => undefined);
  if (errors.length) console.log("Erros do navegador:", errors.slice(0, 5));
} finally {
  await browser.close();
  server.close();
}

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} verificações passaram. Capturas em ${path.relative(process.cwd(), OUT)}/`);
process.exit(failed.length ? 1 : 0);
