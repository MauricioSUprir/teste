// Teste de ponta a ponta da frota nova (v0.19.0): picape Caçamba, esportivo
// Relâmpago, perua Viajante, scooter Cometa e moto de trilha Poeira.
// Confere que aparecem estacionados e no trânsito, que cada um dá para
// dirigir (acelera, fica de pé, freia), que na moto o piloto senta com as mãos
// no guidão e os pés no lugar (na scooter, no assoalho), que o esportivo é o
// que mais acelera e que nada dá erro na página.
// Uso: npm run build && node tests/e2e/frota.mjs
import { chromium } from "playwright";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve("dist");
const OUT = path.resolve("tests/e2e/output");
const PORT = 4370;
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
const page = await browser.newPage({ viewport: { width: 960, height: 540 }, deviceScaleFactor: 1 });
page.setDefaultTimeout(120_000); // CI lento: clique e espera com folga
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => {
  if (m.type() === "error" && !/getBoundingBoxRenderer|getOutlineRenderer/.test(m.text())) errors.push(m.text());
});
const until = (fn, arg, timeout = 180_000) => page.waitForFunction(fn, arg, { timeout, polling: 200 });
const ok = (p) => p.then(() => true, () => false);
const gco = (fn, arg) => page.evaluate(fn, arg);
const car = () => gco(() => window.__gco.car());
const shot = (name) => page.screenshot({ path: path.join(OUT, `frota-${name}.png`) });
const simWait = async (s) => {
  const t0 = await gco(() => window.__gco.simTime());
  await until((a) => window.__gco.simTime() > a.t0 + a.s, { t0, s }, 240_000);
};
const f2 = (n) => (typeof n === "number" ? n.toFixed(2) : String(n));
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

await page.goto(`http://localhost:${PORT}/?test=1&autostart=1&dynres=0&quality=low`);
await until(() => window.__gco?.state() === "playing" && window.__gco.cityReady(), null, 400_000);
await gco(() => {
  document.querySelector(".hint")?.classList.add("hidden");
  window.__gco.setHour(14);
});

// 1. estacionados pela cidade: os modelos novos aparecem entre os comuns
const NEW_CARS = ["Caçamba", "Relâmpago", "Viajante"];
const NEW_MOTOS = ["Cometa", "Poeira"];
const parked = await gco(() => {
  const n = {};
  for (const c of window.__gco.cars()) n[c.model] = (n[c.model] ?? 0) + 1;
  return n;
});
const total = Object.values(parked).reduce((s, k) => s + k, 0);
check(
  "estacionados: picape e perua aparecem, e pelo menos uma moto nova",
  (parked["Caçamba"] ?? 0) > 0 && (parked["Viajante"] ?? 0) > 0 && NEW_MOTOS.some((m) => (parked[m] ?? 0) > 0),
  Object.entries(parked).map(([k, v]) => `${k} ${v}`).join(", "),
);
check("o esportivo é raro (no máximo 1 em 10 estacionados)", (parked["Relâmpago"] ?? 0) <= Math.ceil(total / 10), `${parked["Relâmpago"] ?? 0} de ${total}`);

// 2. dirigir cada carro novo na avenida (virado para −x), um de cada vez
const W = -Math.PI / 2;
const START = { x: 194, z: 27.6 };
const parkedAway = [];
const clearLane = async (id) => {
  // tira o veículo do teste da frente (para trás do ponto de partida)
  const k = parkedAway.length;
  parkedAway.push(id);
  await gco((a) => window.__gco.moveVehicle(a.id, a.x, a.z, a.yaw), { id, x: START.x + 14 + k * 8, z: START.z, yaw: W });
};
const accel = {};
for (const [idx, name] of [[5, "Caçamba"], [6, "Relâmpago"], [7, "Viajante"]]) {
  await gco((a) => window.__gco.teleport(a.x, a.z, a.y), { x: START.x, z: START.z, y: W });
  await simWait(1.2);
  const id = await gco((i) => window.__gco.spawnCar(i, 2, true), idx);
  await simWait(1.2);
  let c = await car();
  check(`${name}: entra no carro`, !!c && c.model === name && !c.moto, c ? c.model : "a pé");
  check(`${name}: parado nas quatro rodas`, !!c && c.contacts === 4 && c.upY > 0.98, c ? `rodas ${c.contacts}, upY ${f2(c.upY)}` : "");
  await page.keyboard.down("KeyW");
  await simWait(2.5);
  c = await car();
  await page.keyboard.up("KeyW");
  accel[name] = c?.kmh ?? 0;
  check(`${name}: acelera reto e de pé`, !!c && c.kmh > 20 && c.upY > 0.97 && c.contacts >= 3, c ? `${f2(c.kmh)} km/h, upY ${f2(c.upY)}, rodas ${c.contacts}` : "");
  if (idx === 5) await shot("cacamba");
  // segura o S até a velocidade para a frente cair a zero; com o S ainda apertado o carro
  // começa a dar ré, então a condição usa a velocidade com sinal (não perde o momento da parada)
  await page.keyboard.down("KeyS");
  const stopped = await ok(until(() => (window.__gco.car()?.speed ?? 9) < 0.5, null, 180_000));
  await page.keyboard.up("KeyS");
  c = await car();
  check(`${name}: freia e para`, stopped && !!c && c.speed < 0.6, c ? `parou: ${stopped}, depois de soltar ${f2(c.speed * 3.6)} km/h` : "");
  await gco(() => window.__gco.exitCar());
  await simWait(0.6);
  check(`${name}: sai do carro`, !(await car()));
  await clearLane(id);
}
check(
  "o Relâmpago é o que mais acelera",
  accel["Relâmpago"] > accel["Caçamba"] && accel["Relâmpago"] > accel["Viajante"],
  Object.entries(accel).map(([k, v]) => `${k} ${f2(v)} km/h`).join(", "),
);

// 3. motos novas: piloto sentado, mãos no guidão, pés no lugar, anda de pé
for (const [idx, name] of [[2, "Cometa"], [3, "Poeira"]]) {
  await gco((a) => window.__gco.teleport(a.x, a.z, a.y), { x: START.x, z: START.z, y: W });
  await simWait(1.2);
  const id = await gco((i) => window.__gco.spawnMoto(i, 3, true), idx);
  await simWait(1.2);
  let c = await car();
  check(`${name}: sobe na moto`, !!c && c.moto && c.model === name, c ? c.model : "a pé");
  const r = await gco(() => window.__gco.rider());
  const handMiss = Math.max(dist(r.hands[0], r.grips[0]), dist(r.hands[1], r.grips[1]));
  const footMiss = Math.max(dist(r.feet[0], r.pegs[0]), dist(r.feet[1], r.pegs[1]));
  check(`${name}: piloto sentado no banco`, r.seated && r.visible && dist(r.hips, r.seat) < 0.05, `quadril a ${f2(dist(r.hips, r.seat))} m do banco`);
  check(`${name}: mãos no guidão e pés no apoio`, handMiss < 0.1 && footMiss < 0.15, `mãos ${f2(handMiss)} m, pés ${f2(footMiss)} m`);
  check(`${name}: parada, de pé com as duas rodas no chão`, !!c && c.upY > 0.97 && c.contacts === 2, c ? `upY ${f2(c.upY)}, rodas ${c.contacts}` : "");
  if (idx === 2) await shot("scooter");
  await page.keyboard.down("KeyW");
  await simWait(3);
  c = await car();
  await page.keyboard.up("KeyW");
  check(`${name}: acelera em pé sobre duas rodas`, !!c && c.kmh > 20 && c.upY > 0.97 && c.contacts === 2, c ? `${f2(c.kmh)} km/h, upY ${f2(c.upY)}, rodas ${c.contacts}` : "caiu");
  if (idx === 3) await shot("trilha");
  await page.keyboard.down("KeyS");
  const stopped = await ok(until(() => (window.__gco.car()?.speed ?? 9) < 0.5, null, 180_000));
  await page.keyboard.up("KeyS");
  c = await car();
  check(`${name}: freia e para de pé`, stopped && !!c && c.speed < 0.6 && c.upY > 0.95, c ? `parou: ${stopped}, depois ${f2(c.speed * 3.6)} km/h, upY ${f2(c.upY)}` : "caiu");
  await gco(() => window.__gco.exitCar());
  await simWait(0.6);
  check(`${name}: desce da moto`, !(await car()));
  await clearLane(id);
}

// 4. no trânsito: scooter e trilha com piloto andando, e carros novos rodando
for (const [idx, name] of [[2, "Cometa"], [3, "Poeira"]]) {
  await gco((a) => window.__gco.teleport(a.x, a.z, a.y), { x: START.x, z: START.z, y: W });
  await simWait(0.5);
  const id = await gco((i) => window.__gco.trafficMoto(i, 25, 70), idx);
  if (!id) {
    check(`${name} no trânsito: aparece com piloto e anda`, false, "não achou faixa perto");
    continue;
  }
  const v0 = await gco((i) => window.__gco.vehicle(i), id);
  await simWait(3);
  const v1 = await gco((i) => window.__gco.vehicle(i), id);
  const moved = v0 && v1 ? Math.hypot(v1.x - v0.x, v1.z - v0.z) : 0;
  check(`${name} no trânsito: aparece com piloto e anda`, !!v1 && v1.model === name && v1.rider && moved > 5 && v1.upY > 0.9, v1 ? `${v1.model}, piloto ${v1.rider}, andou ${f2(moved)} m` : "sumiu");
}
// o trânsito sorteia os modelos novos: espera aparecer um carro novo rodando
// (o trânsito se renova devagar com o jogador parado; a proporção é conferida no teste de unidade)
// no CI lento o trânsito em volta quase não se renova: a cada tanto o jogador vai para
// a outra ponta da orla (a mais de 190 m os carros saem e entram outros, sorteados de novo)
const seen = new Set();
const ends = [START, { x: -150, z: START.z }];
for (let i = 0; i < 60 && !NEW_CARS.some((m) => seen.has(m)); i++) {
  if (i > 0 && i % 8 === 0) {
    const e = ends[(i / 8) % 2];
    await gco((a) => window.__gco.teleport(a.x, a.z, a.y), { x: e.x, z: e.z, y: W });
    await simWait(2);
  }
  const models = await gco(() => window.__gco.trafficCars().filter((c) => !c.police).map((c) => window.__gco.vehicle(c.id)?.model ?? ""));
  for (const m of models) seen.add(m);
  await simWait(1.5);
}
check("no trânsito roda carro novo", NEW_CARS.some((m) => seen.has(m)), [...seen].filter(Boolean).join(", "));
check("sem erros na página", errors.length === 0, errors.slice(0, 3).join(" | "));

await browser.close();
server.close();
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} verificações passaram`);
process.exit(failed.length ? 1 : 0);
