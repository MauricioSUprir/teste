// Teste de ponta a ponta do lado oeste e do meio (v0.13.0): bairros novos
// montados (zona industrial, Vila Aurora, Sítios do Vale, Lagoa das Garças),
// nadar na lagoa e sair pela borda de pedra, carro barrado na beira da água,
// abastecer no posto da zona industrial, parede do galpão e cerca do sítio
// segurando quem anda contra elas. Espera por condições do relógio da
// simulação, não por segundos.
// Uso: npm run build && node tests/e2e/oeste.mjs
import { chromium } from "playwright";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(process.env.GCO_DIST ?? "dist");
const OUT = path.resolve("tests/e2e/output");
const PORT = 4351;
fs.mkdirSync(OUT, { recursive: true });
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".wasm": "application/wasm", ".svg": "image/svg+xml", ".webp": "image/webp", ".glb": "model/gltf-binary", ".json": "application/json", ".mp4": "video/mp4" };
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
await page.goto(`http://localhost:${PORT}/?test=1&autostart=1&dynres=0&quality=low&hora=11`);
await page.waitForFunction(() => window.__gco?.state() === "playing" && window.__gco.player().grounded, null, { timeout: 300_000 });
const until = (fn, arg, timeout = 120_000) => page.waitForFunction(fn, arg, { timeout, polling: 100 });
const ok = (p) => p.then(() => true).catch(() => false);
const player = () => page.evaluate(() => window.__gco.player());
const car = () => page.evaluate(() => window.__gco.car());
const sim = async (seconds) => {
  const t0 = await page.evaluate(() => window.__gco.simTime());
  await until((t) => window.__gco.simTime() >= t, t0 + seconds, 180_000);
};
const teleport = async (x, z, yaw) => {
  await page.evaluate(([a, b, c]) => window.__gco.teleport(a, b, c), [x, z, yaw]);
  await until(() => window.__gco.player().grounded || window.__gco.player().swimming);
};
// a mesma conta de plano.ts (LAGOA, lagoaE)
const LAGOA = { x: -682, z: 884, rx: 112, rz: 40, water: 38.35 };
const lagoaE = (x, z) => Math.hypot((x - LAGOA.x) / LAGOA.rx, (z - LAGOA.z) / LAGOA.rz);
const f1 = (v) => v.toFixed(1);

// ---- 1. bairros novos montados
const info = await page.evaluate(() => window.__gco.region());
const lots = await page.evaluate(() => window.__gco.lots());
const by = (k) => lots.filter((l) => l.kind === k);
const count = Object.fromEntries(["galpao", "fabrica", "deposito", "sitio", "casa", "igreja", "padaria", "borracharia", "posto"].map((k) => [k, by(k).length]));
check(
  "zona industrial: galpões, fábricas, depósitos, posto e borracharia",
  count.galpao >= 5 && count.fabrica >= 2 && count.deposito >= 2 && count.posto === 1 && count.borracharia === 1 && info.bairros.containers >= 150,
  `${count.galpao} galpões, ${count.fabrica} fábricas, ${count.deposito} depósitos, ${info.bairros.containers} contêineres no total`,
);
const vila = lots.filter((l) => l.district === "vila");
check(
  "Vila Aurora: casas, capela no largo e a padaria",
  vila.filter((l) => l.kind === "casa").length >= 40 && vila.some((l) => l.kind === "igreja") && vila.some((l) => l.kind === "padaria"),
  `${vila.length} lotes · ${by("padaria")[0]?.name}`,
);
check("Sítios do Vale: sítios cercados ao longo da estrada", count.sitio >= 5, `${count.sitio} sítios`);
check("Lagoa das Garças: parque com bancos e árvores", info.bairros.lagoaBenches >= 10, `${info.bairros.lagoaBenches} bancos`);

// ---- 2. nadar na lagoa: entra andando pela margem sul (longe do píer)
const sx = LAGOA.x + 30;
const sz = LAGOA.z - LAGOA.rz * 1.13 * Math.sqrt(1 - (30 / (LAGOA.rx * 1.13)) ** 2);
await teleport(sx, sz, 0);
await page.keyboard.down("KeyW");
let p = await player();
for (let i = 0; i < 60 && !p.swimming; i++) {
  await sim(0.25);
  p = await player();
}
await sim(1.5);
p = await player();
await page.keyboard.up("KeyW");
check("entra andando na lagoa e nada quando dá pé fundo", p.swimming && lagoaE(p.x, p.z) < 1 && Math.abs(p.sea - LAGOA.water) < 0.01, `e ${f1(lagoaE(p.x, p.z))}, fundura ${p.waterDepth.toFixed(2)} m, superfície ${p.sea.toFixed(2)}`);
const cam = await page.evaluate(() => window.__gco.cameraPose());
check("a câmera fica acima da água da lagoa", cam.y > LAGOA.water + 0.2, `câmera em y ${cam.y.toFixed(2)}`);
// mais para o meio: fundo
await teleport(LAGOA.x + 40, LAGOA.z, 0);
await sim(1.5);
p = await player();
// boiando = os pés ficam ~1,1–1,3 m abaixo da linha d'água (o peito na superfície)
check("no meio da lagoa: fundo de mais de 2 m, boiando", p.swimming && p.waterDepth > 2 && p.sea - p.y > 0.8 && p.sea - p.y < 1.6, `fundura ${p.waterDepth.toFixed(2)} m, pés ${(p.sea - p.y).toFixed(2)} m abaixo da água`);
// volta nadando para a margem sul e sobe pela borda de pedra (começa a ~15 m
// da beira, ainda no fundo: atravessar a lagoa inteira demora no navegador de teste)
await teleport(LAGOA.x + 40, LAGOA.z - LAGOA.rz * 0.55, Math.PI);
await sim(1);
await page.evaluate(() => window.__gco.setYaw(Math.PI));
p = await player();
const swimStart = p.swimming;
await page.keyboard.down("KeyW");
for (let i = 0; i < 160 && (p.swimming || lagoaE(p.x, p.z) < 1.06); i++) {
  await sim(0.25);
  p = await player();
}
await page.keyboard.up("KeyW");
check("sai da lagoa nadando e sobe pela borda de pedra (sem ficar preso no raso)", swimStart && !p.swimming && lagoaE(p.x, p.z) > 1.03 && p.y > LAGOA.water, `e ${lagoaE(p.x, p.z).toFixed(3)}, y ${p.y.toFixed(2)}`);

// ---- 3. carro barrado na beira da lagoa
await teleport(LAGOA.x - 40, LAGOA.z - LAGOA.rz * 1.45, 0);
await page.evaluate(() => window.__gco.spawnCar(1, 4, true));
await until(() => window.__gco.car() !== null);
await page.evaluate(([x, z]) => window.__gco.moveCar(x, z, 0), [LAGOA.x - 40, LAGOA.z - LAGOA.rz * 1.3]);
await until(() => { const c = window.__gco.car(); return c && c.contacts === 4 && Math.abs(c.speed) < 0.3; });
await page.keyboard.down("KeyW");
await sim(6);
await page.keyboard.up("KeyW");
let c = await car();
check("carro não entra na lagoa (barreira na beira)", lagoaE(c.x, c.z) > 1 && c.y > LAGOA.water - 0.5, `e ${lagoaE(c.x, c.z).toFixed(3)}, y ${c.y.toFixed(2)}`);

// ---- 4. posto da zona industrial: abastece e cobra
const postos = await page.evaluate(() => window.__gco.postos());
const po = postos.find((q) => q.id.startsWith("posto-regiao"));
check("posto de estrada na lista de postos (abastecer e mapa)", !!po, po ? `${po.name} em (${f1(po.cx)}, ${f1(po.cz)})` : "não achou");
if (po) {
  await page.evaluate(() => window.__gco.setCar({ fuel: 0.1 }));
  const m0 = (await page.evaluate(() => window.__gco.city())).money;
  await page.evaluate((q) => window.__gco.moveCar(q.cx, q.cz, Math.PI / 2), po);
  const filled = await ok(until(() => { const k = window.__gco.carCond(); return k && k.fuel > k.tank - 0.1; }, null, 60_000));
  const m1 = (await page.evaluate(() => window.__gco.city())).money;
  c = await car();
  check(`${po.name} (zona industrial): enche o tanque e cobra`, filled && m1 < m0 && !!c, `R$ ${m0} → ${m1} · ${c ? `carro em y ${c.y.toFixed(2)}` : "sem carro"}`);
}
if (await car()) {
  await page.evaluate(() => window.__gco.exitCar());
  await until(() => window.__gco.car() === null);
}

// ---- 5. paredes e cercas seguram quem anda contra elas
const walkInto = async (l, fromFront, label) => {
  // ponto `fromFront` m à frente da fachada (ou da cerca), olhando para o lote
  const fx = Math.sin(l.yaw);
  const fz = Math.cos(l.yaw);
  const x = l.x + fx * (l.d / 2 + fromFront);
  const z = l.z + fz * (l.d / 2 + fromFront);
  await teleport(x, z, l.yaw + Math.PI);
  await page.keyboard.down("KeyW");
  await sim(4);
  await page.keyboard.up("KeyW");
  const q = await player();
  // quanto entrou para dentro do lote, contado da linha da frente
  const into = l.d / 2 - ((q.x - l.x) * fx + (q.z - l.z) * fz);
  check(label, into < 0.3, `${into.toFixed(2)} m para dentro da linha da frente`);
};
const galpao = by("galpao")[0];
if (galpao) await walkInto(galpao, 3, "galpão: a parede da frente segura quem anda contra ela");
const sitio = by("sitio").find((l) => l.w > 30) ?? by("sitio")[0];
if (sitio) {
  // de lado (fora da porteira): anda contra a cerca lateral
  const rx = Math.cos(sitio.yaw);
  const rz = -Math.sin(sitio.yaw);
  const x = sitio.x + rx * (sitio.w / 2 + 2.5);
  const z = sitio.z + rz * (sitio.w / 2 + 2.5);
  const yaw = Math.atan2(-rx, -rz);
  await teleport(x, z, yaw);
  await page.keyboard.down("KeyW");
  await sim(4);
  await page.keyboard.up("KeyW");
  const q = await player();
  const side = (q.x - sitio.x) * rx + (q.z - sitio.z) * rz;
  check("sítio: a cerca de madeira segura quem anda contra ela", side > sitio.w / 2 - 0.3, `${(sitio.w / 2 - side).toFixed(2)} m para dentro da cerca`);
}
const padaria = by("padaria")[0];
if (padaria) await walkInto(padaria, 2, "padaria: a vitrine segura quem anda contra ela");

check("sem erros no console", errors.length === 0, errors.slice(0, 3).join(" | "));
await page.screenshot({ path: path.join(OUT, "oeste.png") });
await browser.close();
server.close();
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} passaram`);
process.exit(failed.length ? 1 : 0);
