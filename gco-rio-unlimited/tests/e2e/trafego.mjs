// Teste de ponta a ponta dos aviões da IA (v0.15.1) no aeroporto grande: três
// jatinhos com portão próprio saem de ré, taxiam pelo pátio e pela paralela,
// esperam antes da pista, decolam rumo leste, dão a volta pelo mar, pousam
// vindos do oeste e voltam de nariz para o portão. Um de cada vez na pista, e
// ninguém usa a pista com o jogador nela.
// Uso: npm run build && node tests/e2e/trafego.mjs
import { chromium } from "playwright";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve("dist");
const OUT = path.resolve("tests/e2e/output");
const PORT = 4352;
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

const toast = () => gco(() => document.querySelector(".toast")?.textContent ?? "");
const shot = (name) => page.screenshot({ path: path.join(OUT, `trafego-${name}.png`) });
const simWait = async (s) => {
  const t0 = await gco(() => window.__gco.simTime());
  await until((a) => window.__gco.simTime() > a.t0 + a.s, { t0, s }, 240_000);
};

const RUNWAY = { x0: -3400, x1: -1600, z: 70, half: 22.5 };
const FLOOR = 3.5 - 0.35 + 0.04;
const GATES = [-2435, -2365, -2225];
const traffic = () => gco(() => window.__gco.traffic());
const onRunway = (p) => p.x >= RUNWAY.x0 - 8 && p.x <= RUNWAY.x1 + 8 && Math.abs(p.z - RUNWAY.z) <= RUNWAY.half + 8;
const desc = (p) => `${p.id} ${p.phase}${p.blocked ? " (parado)" : ""}: x ${p.x.toFixed(0)} y ${p.y.toFixed(1)} z ${p.z.toFixed(0)}, v ${p.v.toFixed(1)} m/s, trem ${p.gear.toFixed(2)}`;

await page.goto(`http://localhost:${PORT}/?test=1&autostart=1&dynres=0&quality=low&hora=10`);
await until(() => window.__gco?.state() === "playing" && window.__gco.cityReady(), null, 400_000);
await gco(() => window.__gco.setHour(10.5));

// 1. começo: três aviões, um no circuito (no ar) e dois parados nos portões
{
  const t = await traffic();
  const air = t.filter((p) => p.phase === "decolagem" && !p.onGround);
  // cada um na vaga do seu portão (o nariz na linha de parada: o avião de linha fica mais para trás que o jatinho)
  const gates = t.filter((p) => p.phase === "portao" && GATES.includes(p.gateX) && Math.hypot(p.x - p.gateX, p.z - p.gateZ) < 0.5 && p.onGround);
  check("três aviões da IA: um no circuito e dois nos portões", t.length === 3 && air.length === 1 && gates.length === 2, t.map(desc).join(" | "));
}

// vigia de tudo: no máximo um avião usando a pista (baixo, em cima dela)
await gco(() => {
  window.__pista = { max: 0, worst: "" };
  window.__amostras = [];
  const R = { x0: -3400, x1: -1600, z: 70, half: 22.5 };
  window.__vigia = setInterval(() => {
    const t = window.__gco.traffic();
    const on = t.filter((p) => (p.phase === "decolagem" || p.phase === "pouso") && p.y < 3.19 + 60 && p.x >= R.x0 - 8 && p.x <= R.x1 + 8 && Math.abs(p.z - R.z) <= R.half + 8);
    if (on.length > window.__pista.max) window.__pista = { max: on.length, worst: on.map((p) => `${p.id} ${p.phase} x ${p.x.toFixed(0)}`).join(", ") };
    window.__amostras.push(t.map((p) => ({ id: p.id, phase: p.phase, x: p.x, y: p.y, z: p.z, yaw: p.yaw, v: p.v, onGround: p.onGround, gear: p.gear, blocked: p.blocked })));
    if (window.__amostras.length > 4000) window.__amostras.shift();
  }, 100);
});

// 2. o avião do meio sai do portão de ré (pushback): anda para o sul com o nariz para o norte
await gco(() => window.__gco.trafficSpeed(6));
await gco(() => window.__gco.photo([-2330, 40, 250], [-2365, 4, 340]));
const pushed = await ok(until(() => {
  const p = window.__gco.traffic()[1];
  return p.phase === "taxi" && p.z < 352 && p.z > 335;
}, null, 300_000));
{
  const p = (await traffic())[1];
  check("sai do portão de ré, com o nariz para o terminal", pushed && Math.abs(Math.atan2(Math.sin(p.yaw), Math.cos(p.yaw))) < 0.15 && Math.abs(p.x - GATES[1]) < 1, desc(p));
}
await shot("1-pushback");

// 3. taxia até o ponto de espera, antes da pista
await gco(() => window.__gco.photo(null));
const held = await ok(until(() => {
  const p = window.__gco.traffic()[1];
  return p.phase === "espera-pista" || p.phase === "decolagem";
}, null, 900_000));
{
  const p = (await traffic())[1];
  const s = await gco(() => window.__amostras.map((a) => a[1]).filter((q) => q.phase === "taxi" && q.onGround));
  // no pátio, rumo oeste, sempre na faixa de saída (z 300)
  const lane = s.filter((q) => q.z > 220 && q.z < 330 && Math.abs(Math.cos(q.yaw)) < 0.05);
  const laneOk = lane.length > 5 && lane.every((q) => Math.abs(q.z - 300) < 0.6);
  check("taxia pela faixa de saída do pátio e pela paralela até o ponto de espera", held && laneOk && (p.phase === "decolagem" || (Math.abs(p.x + 3400) < 1 && p.z > 92)), `${desc(p)}; ${lane.length} amostras na faixa`);
}

// 4. com o jogador na pista, ninguém decola
await gco(() => {
  window.__gco.trafficSpeed(0);
  window.__gco.trafficForce(1, "espera-pista");
  // os outros dois ficam no portão: só o jogador pode segurar a decolagem
  window.__gco.trafficForce(0, "portao");
  window.__gco.trafficForce(2, "portao");
  window.__gco.teleport(-3000, 70, 0);
  window.__gco.trafficSpeed(6);
});
await simWait(4);
{
  const p = (await traffic())[1];
  check("com o jogador na pista, o avião fica no ponto de espera", p.phase === "espera-pista", desc(p));
}
await gco(() => window.__gco.teleport(-2985, 400, 0));
await shot("2-espera");

// 5. jogador fora da pista: entra, corre e decola rumo leste
const lift = await ok(until(() => {
  const p = window.__gco.traffic()[1];
  return p.phase === "decolagem" && !p.onGround && p.y > 3.19 + 15;
}, null, 600_000));
{
  const p = (await traffic())[1];
  check("decola da pista 09 rumo leste", lift && onRunway(p) && Math.sin(p.yaw) > 0.98, desc(p));
}
// foto com o tráfego parado (o avião anda rápido no teste acelerado)
await gco(() => {
  window.__gco.trafficSpeed(0);
  const p = window.__gco.traffic()[1];
  window.__gco.photo([p.x - 40, p.y + 6, 40], [p.x, p.y + 2, 70], false);
});
await page.waitForTimeout(2500);
await shot("3-decolagem");
await gco(() => {
  window.__gco.photo(null);
  window.__gco.trafficSpeed(6);
});
const up = await ok(until(() => {
  const p = window.__gco.traffic()[1];
  return !p.onGround && p.gear < 0.05 && p.y > 150;
}, null, 600_000));
check("sobe e recolhe o trem", up, desc((await traffic())[1]));

// 6. dá a volta pelo mar e pousa vindo do oeste, um de cada vez na pista
const td = await ok(until(() => {
  const p = window.__gco.traffic()[1];
  return p.phase === "pouso" && p.onGround && p.x > -3400 && p.x < -3000;
}, null, 1_500_000));
{
  const p = (await traffic())[1];
  const s = await gco(() => window.__amostras.map((a) => a[1]));
  const overSea = s.some((q) => !q.onGround && q.z < -600);
  const finalWest = s.some((q) => q.phase === "pouso" && !q.onGround && q.x < -3500 && Math.abs(q.z - 70) < 2);
  check("volta pelo mar e pousa vindo do oeste, tocando no começo da pista", td && overSea && finalWest && Math.abs(p.z - 70) < 1, `${desc(p)}; passou pelo mar: ${overSea}, reta final pelo oeste: ${finalWest}`);
}
await gco(() => {
  window.__gco.trafficSpeed(0);
  const p = window.__gco.traffic()[1];
  window.__gco.photo([p.x + 30, 8, 100], [p.x, 4, 70], false);
});
await page.waitForTimeout(2500);
await shot("4-pouso");
await gco(() => {
  window.__gco.photo(null);
  window.__gco.trafficSpeed(6);
});

// 7. sai da pista e entra de nariz no portão
const home = await ok(until(() => window.__gco.traffic()[1].phase === "portao", null, 900_000));
{
  const p = (await traffic())[1];
  const s = await gco(() => window.__amostras.map((a) => a[1]).filter((q) => q.phase === "pouso" && q.onGround));
  const lane = s.filter((q) => q.z > 220 && q.z < 330 && Math.abs(Math.cos(q.yaw)) < 0.05);
  const laneOk = lane.length > 3 && lane.every((q) => Math.abs(q.z - 250) < 0.6);
  check("volta pela faixa de chegada e para de nariz no portão", home && laneOk && p.gateX === GATES[1] && Math.hypot(p.x - p.gateX, p.z - p.gateZ) < 0.5 && Math.abs(Math.sin(p.yaw)) < 0.01 && Math.cos(p.yaw) > 0.99, `${desc(p)}; ${lane.length} amostras na faixa`);
}
await gco(() => window.__gco.photo([-2330, 30, 300], [-2380, 4, 360]));
await shot("5-portao");
await gco(() => window.__gco.photo(null));

// 8. o ciclo segue sozinho: um volta do circuito e outro sai do portão ao mesmo tempo
await gco(() => {
  window.__pousos = new Set();
  window.__vigiaPouso = setInterval(() => {
    for (const p of window.__gco.traffic()) if (p.phase === "pouso" && p.onGround && p.x < -3000) window.__pousos.add(p.id);
  }, 100);
  window.__gco.trafficForce(0, "decolagem", 1500);
  window.__gco.trafficForce(2, "taxi");
});
const cycled = await ok(until(() => window.__pousos.size >= 2, null, 1_800_000));
const pista = await gco(() => window.__pista);
check("mais de um avião pousou, e nunca dois ao mesmo tempo na pista", cycled && pista.max <= 1, `máximo na pista: ${pista.max}${pista.worst ? ` (${pista.worst})` : ""}`);

// 9. no chão, nenhum avião encosta em outro
{
  const s = await gco(() => window.__amostras);
  let worst = Infinity;
  for (const t of s) {
    for (let i = 0; i < t.length; i++) for (let j = i + 1; j < t.length; j++) {
      const a = t[i];
      const b = t[j];
      if (!a.onGround || !b.onGround) continue;
      worst = Math.min(worst, Math.hypot(a.x - b.x, a.z - b.z));
    }
  }
  check("no chão, os aviões ficam a mais de 25 m um do outro", worst > 25, `menor distância ${worst.toFixed(1)} m`);
}

check("sem erros no console", errors.length === 0, errors.slice(0, 3).join(" | "));
await gco(() => {
  clearInterval(window.__vigia);
  clearInterval(window.__vigiaPouso);
});
await browser.close();
server.close();
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} verificações passaram`);
process.exit(failed.length ? 1 : 0);
