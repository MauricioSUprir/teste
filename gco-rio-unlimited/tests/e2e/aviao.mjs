// Teste de ponta a ponta dos aviões (v0.15.0): o jatinho Albatroz 7 no pátio e
// o monomotor Bem-te-vi 4 na frente do hangar; entrar pelo E, painel de voo,
// manete no teclado, não sair andando, sair parado; decolar da pista 09,
// recolher o trem, subir, fazer curva, passar pelo limite do mar sem bater
// na parede invisível e cair na água (o avião some e o jogador vai para o
// hospital); depois o avião volta para a vaga.
// Uso: npm run build && node tests/e2e/aviao.mjs
import { chromium } from "playwright";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve("dist");
const OUT = path.resolve("tests/e2e/output");
const PORT = 4351;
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
const shot = (name) => page.screenshot({ path: path.join(OUT, `aviao-${name}.png`) });
const simWait = async (s) => {
  const t0 = await gco(() => window.__gco.simTime());
  await until((a) => window.__gco.simTime() > a.t0 + a.s, { t0, s }, 240_000);
};
const f2 = (n) => (typeof n === "number" ? n.toFixed(2) : String(n));


const planes = () => gco(() => window.__gco.planes());
const jet = async () => (await planes()).find((a) => a.model === "albatroz");
const mono = async () => (await planes()).find((a) => a.model === "bemtevi");
const hud = () =>
  gco(() => {
    const el = document.querySelector(".speedo");
    return { on: !el.classList.contains("hidden"), plane: el.classList.contains("aviao"), name: el.querySelector(".car-name")?.textContent ?? "", gear: el.querySelector(".gear")?.textContent ?? "", fuelHidden: getComputedStyle(el.querySelector(".carro-estado")).display === "none" };
  });
const desc = (a) => `v ${f2(a.speed)} m/s, alt ${f2(a.alt)} m, nariz ${f2(a.pitch)}, asas ${f2(a.roll)}, trem ${f2(a.gear)}, x ${a.x.toFixed(0)} z ${a.z.toFixed(0)}${a.crashed ? `, batida: ${a.crashed}` : ""}`;

await page.goto(`http://localhost:${PORT}/?test=1&autostart=1&dynres=0&quality=low&hora=10`);
await until(() => window.__gco?.state() === "playing" && window.__gco.cityReady(), null, 400_000);
await gco(() => window.__gco.setHour(10.5));

// 1. os dois aviões nas vagas
{
  const j = await jet();
  const m = await mono();
  check("jatinho no pátio e monomotor na frente do hangar", !!j && !!m && Math.hypot(j.x + 2000, j.z - 352) < 1 && Math.abs(m.x + 1825) < 1 && Math.abs(m.z - 220) < 1 && j.onGround && m.onGround && !j.crashed && !m.crashed, `jatinho (${j?.x}, ${j?.z}), monomotor (${m?.x}, ${m?.z})`);
}

// 2. chegar perto, ver o aviso e entrar pelo E
await gco(() => window.__gco.teleport(-1995, 349, -Math.PI / 2));
const focused = await ok(until(() => window.__gco.focus()?.startsWith("aviao-") && document.querySelector(".prompt span")?.textContent?.includes("Pilotar o Albatroz 7"), null, 60_000));
const promptText = await gco(() => document.querySelector(".prompt span")?.textContent ?? "");
check("aviso para pilotar perto do jatinho", focused, promptText);
await page.keyboard.press("KeyE");
const entered = await ok(until(() => window.__gco.planes().some((a) => a.driven && a.model === "albatroz"), null, 20_000));
await simWait(0.5);
const h1 = await hud();
check("entra no jatinho pelo E (painel de voo sem gasolina e lataria)", entered && h1.on && h1.plane && h1.name.startsWith("Albatroz 7") && h1.gear === "SOLO" && h1.fuelHidden, JSON.stringify(h1));
await shot("1-entrou");

// 3. manete no teclado: W sobe, S desce
await page.keyboard.down("KeyW");
await simWait(0.8);
await page.keyboard.up("KeyW");
const thrUp = (await jet()).throttle;
await page.keyboard.down("KeyS");
await simWait(0.5);
await page.keyboard.up("KeyS");
const thrDown = (await jet()).throttle;
check("W aumenta e S diminui o manete", thrUp > 0.4 && thrDown < thrUp - 0.2, `manete ${f2(thrUp)} → ${f2(thrDown)}`);

// 4. andando não sai; parado sai pela porta
await gco(() => window.__gco.flightInput({ throttle: 1, pitch: 0, roll: 0, yaw: 0, brake: false }));
await until(() => window.__gco.planes().find((a) => a.driven).speed > 4, null, 240_000);
await gco(() => window.__gco.flightInput({ throttle: -1, pitch: 0, roll: 0, yaw: 0, brake: false }));
await page.keyboard.press("KeyE");
await simWait(0.3);
const still = (await jet()).driven;
const t1 = await toast();
check("andando, E não tira do avião", still && /Pare o avião/.test(t1), t1);
await gco(() => window.__gco.flightInput({ throttle: -1, pitch: 0, roll: 0, yaw: 0, brake: true }));
await until(() => window.__gco.planes().find((a) => a.driven).speed < 0.5, null, 240_000);
await gco(() => window.__gco.flightInput(null));
await page.keyboard.press("KeyE");
await simWait(0.5);
{
  const j = await jet();
  const p = await gco(() => window.__gco.player());
  const d = Math.hypot(p.x - j.x, p.z - j.z);
  check("parado, E desce do jatinho ao lado da porta", !j.driven && d > 2 && d < 8 && Math.abs(p.y - 3.2) < 0.6, `a ${f2(d)} m do trem, pés a ${f2(p.y)} m`);
}

// 5. monomotor: entra, acelera (hélice) e sai
check("entra no monomotor", await gco(() => window.__gco.enterPlane("bemtevi")), "");
await gco(() => window.__gco.flightInput({ throttle: 1, pitch: 0, roll: 0, yaw: 0, brake: true }));
await simWait(2);
{
  const m = await mono();
  const h = await hud();
  check("monomotor: motor gira e o trem fica baixado", m.engine > 0.5 && m.gear === 1 && h.name.startsWith("Bem-te-vi 4"), `motor ${f2(m.engine)}, trem ${m.gear}, painel ${h.name}`);
}
await shot("2-monomotor");
await gco(() => window.__gco.flightInput({ throttle: -1, pitch: 0, roll: 0, yaw: 0, brake: true }));
await until(() => window.__gco.planes().find((a) => a.driven).speed < 0.5, null, 120_000);
await gco(() => {
  window.__gco.flightInput(null);
  window.__gco.exitPlane();
});
check("desce do monomotor", !(await mono()).driven, "");

// 6. jatinho: decolar da cabeceira oeste da pista 09 e voar (piloto automático do teste)
await gco(() => {
  window.__gco.enterPlane("albatroz");
  window.__gco.placePlane(-3350, 70, Math.PI / 2);
});
await gco(() => {
  const g = window.__gco;
  window.__fase = "corrida";
  let t0 = g.simTime();
  const set = (o) => g.flightInput({ throttle: 0, pitch: 0, roll: 0, yaw: 0, brake: false, ...o });
  const next = (f) => {
    window.__fase = f;
    t0 = g.simTime();
  };
  window.__piloto = setInterval(() => {
    const a = g.planes().find((p) => p.model === "albatroz");
    const t = g.simTime() - t0;
    const hold = (p) => Math.max(-1, Math.min(1, (p - a.pitch) * 4));
    if (a.crashed) {
      window.__fase = "batida";
      clearInterval(window.__piloto);
      g.flightInput(null);
      return;
    }
    const f = window.__fase;
    if (f === "corrida") {
      set({ throttle: 1 });
      if (a.speed > 46) next("rotacao");
    } else if (f === "rotacao") {
      set({ pitch: 0.6 });
      if (!a.onGround && a.alt > 12) next("subida");
    } else if (f === "subida") {
      set({ pitch: hold(0.14) });
      if (a.alt > 150) {
        window.__yaw0 = a.yaw;
        next("curva");
      }
    } else if (f === "curva") {
      set({ pitch: hold(0.06), roll: a.roll < 0.45 ? 0.6 : 0 });
      // vira até 0,7 rad (antes eram 9 s fixos, que davam ~0,50 rad: no limite da verificação)
      const turned = Math.abs(Math.atan2(Math.sin(a.yaw - window.__yaw0), Math.cos(a.yaw - window.__yaw0)));
      if (turned > 0.7 || t > 30) next("mar");
    } else if (f === "mar") {
      set({ pitch: hold(0.02) });
      if (a.z < -420) next("mergulho");
    } else if (f === "mergulho") set({ pitch: hold(-0.45) });
  }, 30);
});
const phase = (name, timeout = 900_000) => ok(until((n) => window.__fase === n || window.__fase === "batida", name, timeout));
await phase("rotacao");
check("corre na pista até a velocidade de decolar", (await jet()).onGround, desc(await jet()));
await phase("subida");
{
  const j = await jet();
  check("decola (nariz para cima, sai do chão)", !j.onGround && j.alt > 12 && !j.crashed, desc(j));
}
await shot("3-decolagem");
await phase("curva");
{
  const j = await jet();
  const h = await hud();
  check("sobe a 150 m e recolhe o trem (painel: VOO e altitude)", j.alt > 150 && j.gear < 0.05 && h.gear === "VOO" && / · 1[5-9]\d m$/.test(h.name), `${desc(j)}, painel ${h.name} ${h.gear}`);
}
await phase("mar");
{
  const j = await jet();
  const y0 = await gco(() => window.__yaw0);
  const turned = Math.abs(Math.atan2(Math.sin(j.yaw - y0), Math.cos(j.yaw - y0)));
  check("curva inclinando as asas", turned > 0.5 && !j.crashed, `virou ${f2(turned)} rad, ${desc(j)}`);
}
await shot("4-curva");
await phase("mergulho");
{
  const j = await jet();
  check("passa sobre o limite do mar sem bater na parede invisível", j.z < -420 && !j.crashed, desc(j));
}
await phase("batida");
await simWait(1);
{
  const j = await jet();
  const c = await gco(() => window.__gco.city());
  check("cai na água: o avião é destruído e o jogador sai e se fere", j.crashed === "caiu na água" && !j.driven && c.health <= 0, `${desc(j)}, vida ${c.health}`);
}
await shot("5-queda");

// 7. destruído, volta para a vaga depois de um tempo com o jogador longe
const back = await ok(
  until(() => {
    const a = window.__gco.planes().find((p) => p.model === "albatroz");
    return !a.crashed && Math.hypot(a.x + 2000, a.z - 352) < 1;
  }, null, 900_000),
);
check("o jatinho destruído volta para a vaga", back, desc(await jet()));

check("sem erros no console", errors.length === 0, errors.slice(0, 3).join(" | "));
await browser.close();
server.close();
const failed = results.filter((x) => !x.ok);
console.log(`\n${results.length - failed.length}/${results.length} verificações passaram`);
process.exit(failed.length ? 1 : 0);
