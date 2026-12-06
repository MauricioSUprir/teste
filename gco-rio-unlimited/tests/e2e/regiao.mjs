// Teste de ponta a ponta da região nova: anda na estrada, sobe a Estrada do
// Mirante de carro, corre na via expressa, nada no mar do cais, confere os
// prédios dos bairros (parede do sobrado, piso da praça) e bate no limite do
// mapa. Os tempos são do relógio da simulação (o teste espera por
// condições, não por segundos).
// Uso: npm run build && node tests/e2e/regiao.mjs
import { chromium } from "playwright";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(process.env.GCO_DIST ?? "dist");
const OUT = path.resolve("tests/e2e/output");
const PORT = 4343;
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
await page.goto(`http://localhost:${PORT}/?test=1&autostart=1&dynres=0&quality=low`);
await page.waitForFunction(() => window.__gco?.state() === "playing" && window.__gco.player().grounded, null, { timeout: 300_000 });
const until = (fn, arg, timeout = 120_000) => page.waitForFunction(fn, arg, { timeout, polling: 100 });
const player = () => page.evaluate(() => window.__gco.player());
const car = () => page.evaluate(() => window.__gco.car());
const region = (x, z, look) => page.evaluate(([a, b, l]) => window.__gco.region(a, b, l), [x, z, look]);
const sim = async (seconds) => {
  // espera `seconds` do relógio da simulação (o passo fixo da física)
  const t0 = await page.evaluate(() => window.__gco.simTime());
  await until((t) => window.__gco.simTime() >= t, t0 + seconds, 180_000);
};

const info = await region();
check("região montada: estradas, encontros e relevo", info.roads >= 26 && info.junctions >= 30 && info.reliefTriangles > 50_000, `${info.roads} vias, ${info.junctions} encontros, ${info.reliefTriangles} triângulos de relevo, ${Math.round(info.length)} m de asfalto`);

// 1) a pé, na saída da Estrada do Mirante (fora da cidade)
await page.evaluate(() => window.__gco.teleport(71, 360, 0));
await until(() => window.__gco.player().grounded);
await sim(1);
let p = await player();
let r = await region(p.x, p.z);
check("a pé na Estrada do Mirante: fica em pé no asfalto", p.grounded && r.at?.road === "mirante" && Math.abs(p.y - r.at.y) < 0.35, `y=${p.y.toFixed(2)} asfalto=${r.at?.y.toFixed(2)}`);

// 2) de carro, subindo o começo do Mirante
await page.evaluate(() => window.__gco.spawnCar(1, 4, true));
await until(() => window.__gco.car() !== null);
await until(() => { const c = window.__gco.car(); return c && c.contacts === 4 && Math.abs(c.speed) < 0.3; });
let c = await car();
const y0 = c.y;
check("carro assenta nas 4 rodas na estrada", c.contacts === 4 && c.upY > 0.95, `y=${c.y.toFixed(2)}`);
// piloto simples: mira num ponto à frente na própria via (no eixo ou deslocado
// `lane` m para a direita, na faixa) e segura a velocidade `speed` (m/s)
// segue a via até `stop` ou até acabar o tempo (no CI lento o jogo anda a ~1
// quadro por segundo: um número fixo de passos acabava antes do cotovelo).
// O limite é em tempo de jogo (`maxSim` s): um limite de relógio (8 min)
// acabava antes do cotovelo quando a máquina do CI era mais lenta (no commit
// 99b8b89, 198 m em 480 s; na rodada seguinte, 334 m em 334 s). O relógio
// (25 min) fica só como trava, dentro dos 40 min do job.
const follow = async (road, stop, maxSim = 120, { speed = 11, lane = 0 } = {}) => {
  let held = null;
  const hold = async (key) => {
    if (held === key) return;
    if (held) await page.keyboard.up(held);
    if (key) await page.keyboard.down(key);
    held = key;
  };
  let gas = false;
  const deadline = Date.now() + 25 * 60_000;
  const t0 = await page.evaluate(() => window.__gco.simTime());
  while (Date.now() < deadline) {
    const st = await page.evaluate((id) => {
      const c = window.__gco.car();
      // olha mais longe quanto mais rápido (a 80 km/h, ~27 m)
      const r = window.__gco.region(c.x, c.z, Math.max(14, Math.abs(c.speed) * 1.2));
      return { c, r: r.at && r.at.road === id ? r.at : null, t: window.__gco.simTime() };
    }, road);
    if (!st.r || stop(st.c, st.r) || st.t - t0 > maxSim) break;
    // direita de quem anda no sentido da via: (dz, -dx)
    const dx = st.r.ahead.x - st.r.axis.x;
    const dz = st.r.ahead.z - st.r.axis.z;
    const L = Math.hypot(dx, dz) || 1;
    const tx = st.r.ahead.x + (dz / L) * lane;
    const tz = st.r.ahead.z - (dx / L) * lane;
    const want = Math.atan2(tx - st.c.x, tz - st.c.z);
    let d = want - st.c.yaw;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    await hold(d > 0.06 ? "KeyD" : d < -0.06 ? "KeyA" : null);
    const wantGas = st.c.speed < speed;
    if (wantGas !== gas) {
      if (wantGas) await page.keyboard.down("KeyW");
      else await page.keyboard.up("KeyW");
      gas = wantGas;
    }
    await page.waitForTimeout(60);
  }
  await hold(null);
  if (gas) await page.keyboard.up("KeyW");
  return (await page.evaluate(() => window.__gco.simTime())) - t0;
};
let off = 0;
const watchOff = setInterval(async () => {
  try {
    const st = await page.evaluate(() => { const c = window.__gco.car(); const r = c && window.__gco.region(c.x, c.z); return r?.at ? r.at.d - r.at.hw : 99; });
    off = Math.max(off, st);
  } catch {}
}, 250);
// até o primeiro cotovelo (curva fechada de 18 m de raio) e um pouco depois dele
const climbSim = await follow("mirante", (car, at) => at.s > 330);
clearInterval(watchOff);
c = await car();
r = await region(c.x, c.z);
check("sobe o Mirante pelo asfalto, fazendo as curvas e o primeiro cotovelo", c.y > y0 + 4 && r.at?.road === "mirante" && r.at.s > 300 && c.upY > 0.9, `subiu ${(c.y - y0).toFixed(1)} m, s=${r.at?.s.toFixed(0)} m, maior saída da pista ${Math.max(0, off).toFixed(1)} m, ${climbSim.toFixed(0)} s de jogo`);
await page.keyboard.down("KeyS");
// parou ou já começou a dar ré (com poucos quadros, a velocidade pula o zero)
await until(() => window.__gco.car().speed < 1);
await page.keyboard.up("KeyS");

// 3) via expressa: reta longa, velocidade alta, sem sair da pista. O carro
// nasce na faixa da direita (o eixo é a mureta do canteiro), virado no sentido
// da via, e o piloto segue a faixa acelerando até passar de 80 km/h.
const LANE = 6.4; // centro da faixa de fora: canteiro 1,3 m + faixa 3,5 m + meia faixa
const v0 = (await region(-700, 755)).at;
{
  const dx = v0.ahead.x - v0.axis.x;
  const dz = v0.ahead.z - v0.axis.z;
  const L = Math.hypot(dx, dz);
  const sx = v0.axis.x + (dz / L) * LANE;
  const sz = v0.axis.z - (dx / L) * LANE;
  await page.evaluate(([x, z, yaw]) => window.__gco.moveCar(x, z, yaw), [sx, sz, Math.atan2(dx, dz)]);
}
await until(() => { const c = window.__gco.car(); return c.contacts === 4 && Math.abs(c.speed) < 0.3; });
let laneWorst = 0;
// velocidade medida na hora em que passa do alvo (depois o piloto solta o
// acelerador e o carro perde um pouco até a leitura seguinte; numa máquina
// lenta essa perda já derrubava os 80 km/h)
let topKmh = 0;
await follow("via-oeste", (car, at) => {
  laneWorst = Math.max(laneWorst, Math.abs(at.d - LANE));
  topKmh = Math.max(topKmh, car.kmh);
  return car.speed > 22.5;
}, 120, { speed: 30, lane: LANE });
c = await car();
r = await region(c.x, c.z);
check("via expressa: passa de 80 km/h na faixa", topKmh > 80 && r.at?.road === "via-oeste" && r.at.d > 1.3 && r.at.d < r.at.hw, `${Math.round(topKmh)} km/h, ${r.at?.d.toFixed(1)} m do eixo, maior desvio da faixa ${laneWorst.toFixed(1)} m`);
await page.keyboard.down("KeyS");
// parou ou já começou a dar ré (com poucos quadros, a velocidade pula o zero)
await until(() => window.__gco.car().speed < 1);
await page.keyboard.up("KeyS");
await page.evaluate(() => window.__gco.exitCar());
await until(() => window.__gco.car() === null);

// 4) trânsito nas vias novas: carros da IA seguindo a curva e a rampa do asfalto
await page.evaluate(() => window.__gco.teleport(30, 760, 0));
await until(() => window.__gco.player().grounded);
await until(() => window.__gco.trafficCars().filter((c) => c.road).length >= 3, undefined, 240_000);
let worst = 0;
let moving = 0;
const roadsSeen = new Set();
for (let i = 0; i < 8; i++) {
  await sim(1.5);
  const cars = (await page.evaluate(() => window.__gco.trafficCars())).filter((c) => c.road);
  for (const tc of cars) {
    worst = Math.max(worst, Math.abs(tc.y - tc.ground));
    if (tc.speed > 2) moving++;
    roadsSeen.add(tc.road);
  }
}
check("trânsito nas estradas novas, na altura do asfalto", roadsSeen.size >= 1 && moving > 0 && worst < 0.6, `vias: ${[...roadsSeen].join(", ")}; maior diferença de altura ${worst.toFixed(2)} m`);

// 5) pedestres nas calçadas do Cais Velho
await page.evaluate(() => window.__gco.teleport(-1060, 255, 0));
await until(() => window.__gco.player().grounded);
await until(() => {
  const f = window.__gco.player();
  return window.__gco.pedestrians().filter((q) => Math.hypot(q.x - f.x, q.z - f.z) < 120).length >= 2;
}, undefined, 240_000);
await sim(3);
const peds = await page.evaluate(() => {
  const f = window.__gco.player();
  return window.__gco.pedestrians().filter((q) => Math.hypot(q.x - f.x, q.z - f.z) < 120);
});
const pedWorst = Math.max(...peds.map((q) => Math.abs(q.y - q.ground)));
check("pedestres andando nas calçadas do bairro novo", peds.length >= 2 && pedWorst < 0.5, `${peds.length} pessoas, maior diferença do piso ${pedWorst.toFixed(2)} m`);

// 6) mar do Cais Velho: fundo, dá para nadar
await page.evaluate(() => window.__gco.teleport(-1000, -75, Math.PI));
await until(() => window.__gco.player().swimming, undefined, 60_000);
p = await player();
check("nada no mar do cais (fundo do relevo, não da praia)", p.swimming && p.waterDepth > 1.5, `fundura ${p.waterDepth.toFixed(1)} m`);

// 7) bairros: prédios montados, parede do sobrado segura e o piso da praça é chão firme
const b = (await region()).bairros;
check("prédios, cais e árvores dos bairros montados", b && b.buildings > 400 && b.containers > 300 && b.trees > 300, b ? `${b.buildings} prédios, ${b.containers} contêineres, ${b.trees} árvores, ${b.triangles} triângulos em ${b.meshes} malhas` : "sem dados");
await page.evaluate(() => window.__gco.teleport(926, 120, Math.PI / 2));
await until(() => window.__gco.player().grounded);
await page.keyboard.down("KeyW");
await sim(4);
await page.keyboard.up("KeyW");
p = await player();
r = await region(p.x, p.z);
check("Rua Direita: a fachada do sobrado segura quem anda contra ela", r.at?.road === "direita" && r.at.d < r.at.hw + 3.8, `${r.at?.d.toFixed(1)} m do eixo (asfalto ${r.at?.hw} m + calçada 3 m)`);
await page.evaluate(() => window.__gco.teleport(1042, 204, 0));
await until(() => window.__gco.player().grounded);
await sim(1);
p = await player();
r = await region(p.x, p.z);
check("praça do largo: anda no piso de pedra (não afunda até o chão de baixo)", p.grounded && p.y > r.at.y - 0.15, `pé ${p.y.toFixed(2)}, asfalto ao lado ${r.at.y.toFixed(2)}`);

// 8) limite do mapa: parede invisível em x = 1350
await page.evaluate(() => window.__gco.teleport(1330, 300, Math.PI / 2));
await until(() => window.__gco.player().grounded);
await page.keyboard.down("KeyW");
await sim(4);
await page.keyboard.up("KeyW");
p = await player();
check("limite do mapa segura o jogador", p.x < 1350 && p.x > 1320, `x=${p.x.toFixed(1)}`);

// 9) cidade variada (v0.9.1): tipos de prédio, posto aberto pela esquina, muro da casa, postes das vias novas
const v = await page.evaluate(() => window.__gco.variety());
const n = v.counts;
check(
  "cidade com prédios variados (torre, sobrado, casa, galpão, igreja, posto, jardim)",
  n.torre >= 2 && n.sobrado >= 16 && n.casa >= 10 && n.galpao >= 2 && n.igreja === 1 && n.posto >= 2 && n.jardim >= 8,
  Object.entries(n).map(([k, q]) => `${q} ${k}`).join(", "),
);
const po = v.postos[0];
{
  const f = po.facing;
  const D = po.rect.z1 - po.rect.z0;
  const line = f === -1 ? po.rect.z0 : po.rect.z1;
  const ccz = line - f * (1.6 + Math.min(D * 0.6, 11) / 2); // entre as duas ilhas de bombas
  const edge = po.corner === -1 ? po.rect.x0 : po.rect.x1;
  await page.evaluate(([x, z, yaw]) => window.__gco.teleport(x, z, yaw), [edge + po.corner * 1.5, ccz, po.corner === -1 ? Math.PI / 2 : -Math.PI / 2]);
  await until(() => window.__gco.player().grounded);
  await page.keyboard.down("KeyW");
  await sim(4);
  await page.keyboard.up("KeyW");
  p = await player();
  const inside = (edge - p.x) * po.corner;
  check(`${po.name}: entra a pé pela rua transversal (sem o muro da ponta do quarteirão)`, inside > 2, `${inside.toFixed(1)} m para dentro do lote`);
}
const casa = v.lots.find((l) => l.kind === "casa");
{
  const f = casa.facing;
  const line = f === -1 ? casa.rect.z0 : casa.rect.z1;
  await page.evaluate(([x, z, yaw]) => window.__gco.teleport(x, z, yaw), [casa.x, line + f * 1.6, f === -1 ? 0 : Math.PI]);
  await until(() => window.__gco.player().grounded);
  await page.keyboard.down("KeyW");
  await sim(4);
  await page.keyboard.up("KeyW");
  p = await player();
  const past = (line - p.z) * f;
  check("casa da encosta: o muro da frente segura quem anda contra ele", past < 0.1 && Math.abs(p.x - casa.x) < 1.5, `${past.toFixed(2)} m além da divisa`);
}
const lights = await page.evaluate(() => window.__gco.cityLights());
check("postes de luz nas ruas dos bairros e na via expressa", info.roadLights >= 120 && lights.count >= info.roadLights + 300, `${info.roadLights} postes nas vias novas, ${lights.count} luzes na cidade toda`);

check("sem erros no console", errors.length === 0, errors.slice(0, 3).join(" | "));
await page.screenshot({ path: path.join(OUT, "regiao.png") });
await browser.close();
server.close();
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} passaram`);
process.exit(failed.length ? 1 : 0);
