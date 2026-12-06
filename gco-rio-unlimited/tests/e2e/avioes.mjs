// Teste de ponta a ponta dos aviões novos (v0.19.1): o bimotor turboélice
// Garça 10 (na frente do hangar 2) e o avião de linha Fragata 190 (vaga 2 do
// pátio), pilotáveis, e os aviões de linha da IA nos portões. Confere que
// estão nas vagas, que dá para entrar pelo aviso, que cada um decola da pista
// 09 antes do fim, sobe e recolhe o trem, que o jogador desce pela porta e que
// nada dá erro na página.
// Uso: npm run build && node tests/e2e/avioes.mjs
import { chromium } from "playwright";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve("dist");
const OUT = path.resolve("tests/e2e/output");
const PORT = 4372;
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
const shot = (name) => page.screenshot({ path: path.join(OUT, `avioes-${name}.png`) });
const simWait = async (s) => {
  const t0 = await gco(() => window.__gco.simTime());
  await until((a) => window.__gco.simTime() > a.t0 + a.s, { t0, s }, 240_000);
};
const f2 = (n) => (typeof n === "number" ? n.toFixed(2) : String(n));
const planes = () => gco(() => window.__gco.planes());
const plane = async (model) => (await planes()).find((a) => a.model === model);
const hud = () =>
  gco(() => {
    const el = document.querySelector(".speedo");
    return { on: !el.classList.contains("hidden"), name: el.querySelector(".car-name")?.textContent ?? "", gear: el.querySelector(".gear")?.textContent ?? "" };
  });
const desc = (a) => `v ${f2(a.speed)} m/s, alt ${f2(a.alt)} m, nariz ${f2(a.pitch)}, trem ${f2(a.gear)}, x ${a.x.toFixed(0)} z ${a.z.toFixed(0)}${a.crashed ? `, batida: ${a.crashed}` : ""}`;
const RUNWAY_END = -1600;
/** Piso da pista (m). */
const FLOOR = 3.19;

await page.goto(`http://localhost:${PORT}/?test=1&autostart=1&dynres=0&quality=low&hora=10`);
await until(() => window.__gco?.state() === "playing" && window.__gco.cityReady(), null, 400_000);
await gco(() => window.__gco.setHour(10.5));

// 1. os aviões novos nas vagas, e os aviões de linha da IA
{
  const g = await plane("garca");
  const f = await plane("fragata");
  check(
    "Garça na frente do hangar 2 e Fragata na vaga 2 do pátio, parados",
    !!g && !!f && Math.hypot(g.x + 1695, g.z - 222) < 1 && Math.hypot(f.x + 2110, f.z - 362) < 1 && g.onGround && f.onGround && !g.crashed && !f.crashed,
    `Garça (${g?.x}, ${g?.z}), Fragata (${f?.x}, ${f?.z})`,
  );
  const t = await gco(() => window.__gco.traffic());
  const liners = t.filter((p) => p.model === "fragata");
  const parked = t.filter((p) => p.phase === "portao");
  check(
    "IA: dois aviões de linha e um jatinho; os parados com o nariz na linha do portão",
    t.length === 3 && liners.length === 2 && t.some((p) => p.model === "albatroz") && parked.length >= 1 && parked.every((p) => Math.hypot(p.x - p.gateX, p.z - p.gateZ) < 0.5 && p.onGround),
    t.map((p) => `${p.model} ${p.phase} (${p.x.toFixed(0)}, ${p.z.toFixed(1)}) portão (${p.gateX}, ${p.gateZ.toFixed(1)})`).join(" | "),
  );
}

// 2. Fragata: chega pela porta da frente, vê o aviso e entra pelo E
// (de frente para o avião: o aviso só aparece olhando para ele)
await gco(() => window.__gco.teleport(-2105, 349, Math.atan2(-2110 + 2105, 362 - 349)));
const focused = await ok(until(() => document.querySelector(".prompt span")?.textContent?.includes("Pilotar o Fragata 190"), null, 60_000));
check("aviso para pilotar perto da porta do avião de linha", focused, await gco(() => document.querySelector(".prompt span")?.textContent ?? ""));
await page.keyboard.press("KeyE");
const entered = await ok(until(() => window.__gco.planes().some((a) => a.driven && a.model === "fragata"), null, 20_000));
await simWait(0.5);
{
  const h = await hud();
  check("entra no Fragata pelo E (painel de voo)", entered && h.on && h.name.startsWith("Fragata 190") && h.gear === "SOLO", JSON.stringify(h));
}
await shot("1-fragata");

// 3. decolar da cabeceira 09 (piloto automático do teste) e subir
const takeoff = async (model) => {
  await gco((m) => {
    const g = window.__gco;
    g.placePlane(-3350, 70, Math.PI / 2);
    window.__fase = "corrida";
    window.__saiu = null;
    const spec = { garca: 36, fragata: 54 }[m];
    const set = (o) => g.flightInput({ throttle: 0, pitch: 0, roll: 0, yaw: 0, brake: false, ...o });
    clearInterval(window.__piloto);
    window.__piloto = setInterval(() => {
      const a = g.planes().find((p) => p.model === m);
      const hold = (p) => Math.max(-1, Math.min(1, (p - a.pitch) * 4));
      if (a.crashed) {
        window.__fase = "batida";
        clearInterval(window.__piloto);
        g.flightInput(null);
        return;
      }
      if (!a.onGround && window.__saiu === null) window.__saiu = a.x;
      const f = window.__fase;
      if (f === "corrida") {
        set({ throttle: 1 });
        if (a.speed > spec * 0.92) window.__fase = "rotacao";
      } else if (f === "rotacao") {
        set({ throttle: 1, pitch: 0.6 });
        if (!a.onGround && a.alt > 12) window.__fase = "subida";
      } else if (f === "subida") {
        set({ throttle: 1, pitch: hold(0.12) });
        if (a.alt > 140) window.__fase = "alto";
      } else set({ throttle: 0.7, pitch: hold(0.02) });
    }, 30);
  }, model);
  const phase = (name, timeout = 900_000) => ok(until((n) => window.__fase === n || window.__fase === "batida", name, timeout));
  await phase("rotacao");
  const run = await plane(model);
  check(`${model}: corre na pista até a velocidade de decolar`, run.onGround && !run.crashed, desc(run));
  await phase("subida");
  const up = await plane(model);
  const left = await gco(() => window.__saiu);
  check(`${model}: decola antes do fim da pista (sobram mais de 300 m)`, !up.onGround && !up.crashed && left !== null && left < RUNWAY_END - 300, `saiu do chão em x ${left?.toFixed(0)} (fim da pista em x ${RUNWAY_END}); ${desc(up)}`);
  await phase("alto");
  await simWait(2);
  const hi = await plane(model);
  const h = await hud();
  // altura sobre a pista (depois do fim dela o chão sobe para o morro, e a altura sobre o chão cai)
  check(`${model}: sobe acima de 140 m e recolhe o trem`, hi.y - FLOOR > 140 && hi.gear < 0.3 && !hi.crashed && h.gear === "VOO", `${f2(hi.y - FLOOR)} m sobre a pista, ${desc(hi)}, painel ${h.gear}`);
  await gco(() => clearInterval(window.__piloto));
  return left;
};
const fragataRun = await takeoff("fragata");
await shot("2-fragata-voando");

// 4. de volta ao chão (o teste põe o avião parado no pátio) e desce pela porta
const land = async (model, x, z, yaw) => {
  await gco((a) => {
    window.__gco.flightInput(null);
    window.__gco.placePlane(a.x, a.z, a.yaw);
  }, { x, z, yaw });
  await simWait(0.5);
  await gco(() => window.__gco.exitPlane());
  await simWait(0.6);
  const a = await plane(model);
  const p = await gco(() => window.__gco.player());
  const d = Math.hypot(p.x - a.x, p.z - a.z);
  return { a, p, d };
};
{
  const { a, p, d } = await land("fragata", -2110, 330, Math.PI);
  check("Fragata parado: o jogador desce pela porta da frente", !a.driven && d > 10 && d < 16 && Math.abs(p.y - 3.2) < 0.6, `a ${f2(d)} m do trem, pés a ${f2(p.y)} m`);
}

// 5. Garça: entra (perto da porta de trás), motor e hélices, decola e sobe
await gco(() => window.__gco.teleport(-1692, 225.5, Math.atan2(-1695 + 1692, 222 - 225.5)));
const focusG = await ok(until(() => document.querySelector(".prompt span")?.textContent?.includes("Pilotar o Garça 10"), null, 60_000));
check("aviso para pilotar perto do bimotor", focusG, await gco(() => document.querySelector(".prompt span")?.textContent ?? ""));
await page.keyboard.press("KeyE");
const enteredG = await ok(until(() => window.__gco.planes().some((a) => a.driven && a.model === "garca"), null, 20_000));
await gco(() => window.__gco.flightInput({ throttle: 1, pitch: 0, roll: 0, yaw: 0, brake: true }));
await simWait(2);
{
  const g = await plane("garca");
  const h = await hud();
  const au = await gco(() => window.__gco.audio());
  check("Garça: entra, o motor gira (som de hélice ligado) e o trem fica baixado", enteredG && g.engine > 0.5 && g.gear === 1 && h.name.startsWith("Garça 10") && au.engine, `motor ${f2(g.engine)}, trem ${g.gear}, painel ${h.name}, som ${JSON.stringify(au)}`);
}
await shot("3-garca");
const garcaRun = await takeoff("garca");
check("o Garça precisa de menos pista que o Fragata", garcaRun < fragataRun, `Garça saiu do chão em x ${garcaRun?.toFixed(0)}, Fragata em x ${fragataRun?.toFixed(0)}`);
{
  const { a, d } = await land("garca", -1695, 210, Math.PI);
  check("Garça parado: o jogador desce pela porta de trás", !a.driven && d > 2 && d < 5, `a ${f2(d)} m do trem`);
}

check("sem erros no console", errors.length === 0, errors.slice(0, 3).join(" | "));
await browser.close();
server.close();
const failed = results.filter((x) => !x.ok);
console.log(`\n${results.length - failed.length}/${results.length} verificações passaram`);
process.exit(failed.length ? 1 : 0);
