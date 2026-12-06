// Teste de ponta a ponta da vibração (v0.12.1). Um controle de videogame de
// mentira (Gamepad API com vibrationActuator) dirige um carro com o gatilho e
// bate num carro parado; depois o jogador desce pelo botão do controle e leva
// dano. Confere o comando de vibração que o jogo manda ao controle, a opção
// de desligar, o teclado (não vibra o controle) e, num celular emulado, o
// navigator.vibrate. Confere também a lataria mais forte numa batida real.
// A vibração em si (o motor do controle ou do celular) não dá para sentir
// aqui: o teste confere o comando que chega ao navegador.
// Uso: npm run build && node tests/e2e/vibra.mjs
import { chromium, devices } from "playwright";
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
const f1 = (n) => (typeof n === "number" ? n.toFixed(1) : String(n));
const f2 = (n) => (typeof n === "number" ? n.toFixed(2) : String(n));

// controle e vibração de mentira, antes de o jogo carregar
const fakes = () => {
  const calls = { pad: [], phone: [] };
  window.__fake = calls;
  const buttons = Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 }));
  const pad = {
    id: "Controle de teste (STANDARD GAMEPAD)",
    index: 0,
    connected: true,
    mapping: "standard",
    timestamp: 0,
    axes: [0, 0, 0, 0],
    buttons,
    vibrationActuator: {
      type: "dual-rumble",
      effects: ["dual-rumble"],
      playEffect: (type, p) => {
        calls.pad.push({ type, ...p });
        return Promise.resolve("complete");
      },
      reset: () => Promise.resolve("complete"),
    },
  };
  window.__pad = pad;
  window.__padOn = false;
  window.__press = (i, on, value = on ? 1 : 0) => {
    buttons[i] = { pressed: on, touched: on, value };
  };
  Object.defineProperty(Navigator.prototype, "getGamepads", { configurable: true, value: () => (window.__padOn ? [pad, null, null, null] : [null, null, null, null]) });
  Object.defineProperty(Navigator.prototype, "vibrate", { configurable: true, value: (p) => (calls.phone.push(p), true) });
};

const browser = await chromium.launch();
const errors = [];
const watch = (page) => {
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error" && !/getBoundingBoxRenderer|getOutlineRenderer/.test(m.text())) errors.push(m.text());
  });
};
const tools = (page) => {
  const until = (fn, arg, timeout = 180_000) => page.waitForFunction(fn, arg, { timeout, polling: 200 });
  const gco = (fn, arg) => page.evaluate(fn, arg);
  const simWait = async (s) => {
    const t0 = await gco(() => window.__gco.simTime());
    await until((a) => window.__gco.simTime() > a.t0 + a.s, { t0, s }, 240_000);
  };
  return { until, gco, simWait, ok: (p) => p.then(() => true, () => false) };
};

// ---- 1. computador com controle
{
  const page = await browser.newPage({ viewport: { width: 960, height: 540 }, deviceScaleFactor: 1 });
  page.setDefaultTimeout(120_000); // CI lento: clique e espera com folga
  watch(page);
  await page.addInitScript(fakes);
  const { until, gco, simWait, ok } = tools(page);
  await page.goto(`http://localhost:${PORT}/?test=1&autostart=1&dynres=0&quality=low`);
  await until(() => window.__gco?.state() === "playing" && window.__gco.cityReady(), null, 400_000);
  await gco(() => {
    document.querySelector(".hint")?.classList.add("hidden");
    window.__gco.setHour(14);
  });
  const hz = await gco(() => window.__gco.haptics());
  check("vibração ligada por padrão", hz.enabled === true, `opção ${hz.enabled ? "ligada" : "desligada"}`);

  // carro parado à frente e o jogador no carro, a 22 m dele
  const W = -Math.PI / 2;
  await gco((y) => window.__gco.teleport(150, 27.6, y), W);
  await simWait(0.5);
  const bId = await gco(() => window.__gco.spawnCar(0, 2, false));
  await gco((y) => window.__gco.teleport(172, 27.6, y), W);
  await simWait(0.3);
  const aId = await gco(() => window.__gco.spawnCar(1, 4, true));
  await simWait(1);
  // o controle aparece e acelera com o gatilho direito (RT)
  await gco(() => {
    window.__padOn = true;
    window.__press(7, true, 1);
  });
  const moved = await ok(until(() => Math.abs(window.__gco.car()?.speed ?? 0) > 3, null, 120_000));
  const dev = (await gco(() => window.__gco.haptics())).device;
  check("o controle dirige: gatilho direito acelera o carro", moved && dev === "gamepad", `último aparelho: ${dev}`);
  const crashed = await ok(until((i) => window.__gco.carCond(i).health < 100, bId, 120_000));
  await gco(() => window.__press(7, false));
  await simWait(0.6);
  const calls = await gco(() => window.__fake);
  const hit = (await gco(() => window.__gco.haptics())).log.find((e) => e.kind === "batida");
  const fx = calls.pad[0];
  check(
    "batida: o controle vibra (dual-rumble, forte e longo conforme o tranco)",
    crashed && !!fx && fx.type === "dual-rumble" && fx.strongMagnitude >= 0.35 && fx.duration >= 90 && hit?.to === "controle" && calls.phone.length === 0,
    fx ? `${fx.type}: forte ${f2(fx.strongMagnitude)}, fraco ${f2(fx.weakMagnitude)}, ${fx.duration} ms · celular: ${calls.phone.length} chamadas` : `nenhum comando ao controle (bateu: ${crashed})`,
  );
  const a = await gco((i) => window.__gco.carCond(i), aId);
  const b = await gco((i) => window.__gco.carCond(i), bId);
  // lataria mais forte (v0.12.1): uma batida dessas tira bem menos que na v0.11.1 (1,1·(j−3)^1,5)
  const old = a.lastImpact > 3 ? 1.1 * (a.lastImpact - 3) ** 1.5 : 0;
  const now = 100 - a.health;
  check(
    "lataria mais forte: a mesma batida estraga menos que antes",
    a.lastImpact > 3.5 && now > 0 && now < old * 0.8,
    `tranco ${f1(a.lastImpact)} m/s: meu carro perdeu ${f1(now)} pontos (antes seriam ${f1(old)}) · o outro ${f1(b.health)}`,
  );

  // desce pelo botão do controle (X / Quadrado) e leva um soco
  const n0 = calls.pad.length;
  await gco(() => window.__press(2, true));
  const out = await ok(until(() => !window.__gco.car(), null, 30_000));
  await gco(() => window.__press(2, false));
  await simWait(0.6);
  await gco(() => window.__gco.hurtPlayer(14));
  await simWait(0.3);
  let c2 = await gco(() => window.__fake);
  const e2 = c2.pad[n0];
  check(
    "a pé, atingido: o controle vibra",
    out && !!e2 && e2.type === "dual-rumble" && e2.strongMagnitude > 0.2 && e2.duration >= 70,
    e2 ? `forte ${f2(e2.strongMagnitude)}, ${e2.duration} ms (desceu pelo controle: ${out})` : `sem comando (desceu: ${out})`,
  );
  // tiro mais forte que soco
  await simWait(1);
  await gco(() => window.__gco.hurtPlayer(30));
  await simWait(0.3);
  c2 = await gco(() => window.__fake);
  const e3 = c2.pad[c2.pad.length - 1];
  check("pancada maior vibra mais forte", c2.pad.length === n0 + 2 && e3.strongMagnitude > e2.strongMagnitude, `${f2(e2.strongMagnitude)} → ${f2(e3?.strongMagnitude)}`);

  // opção desligada: não vibra
  await simWait(1);
  await gco(() => window.__gco.setVibration(false));
  await gco(() => window.__gco.hurtPlayer(14));
  await simWait(0.5);
  const off = (await gco(() => window.__fake)).pad.length;
  const saved = await gco(() => JSON.parse(localStorage.getItem("gco.settings") ?? "{}").vibration);
  await gco(() => window.__gco.setVibration(true));
  check("vibração desligada nas configurações: não vibra (e fica salva)", off === n0 + 2 && saved === false, `${off - n0 - 2} comandos com a opção desligada · salvo: ${saved}`);

  // no teclado, o controle parado não vibra
  await page.keyboard.down("KeyW");
  await simWait(0.3);
  await page.keyboard.up("KeyW");
  await simWait(1);
  await gco(() => window.__gco.hurtPlayer(14));
  await simWait(0.5);
  const kb = await gco(() => ({ n: window.__fake.pad.length, phone: window.__fake.phone.length, dev: window.__gco.haptics().device }));
  check("jogando no teclado: o controle parado não vibra", kb.n === off && kb.phone === 0 && kb.dev === "keyboard", `${kb.n - off} comandos ao controle · último aparelho: ${kb.dev}`);
  await page.screenshot({ path: path.join(OUT, "vibra-pc.png") });
  await page.close();
}

// ---- 2. celular (toque): navigator.vibrate
{
  const ctx = await browser.newContext({ ...devices["Pixel 7"] });
  const page = await ctx.newPage();
  page.setDefaultTimeout(120_000); // CI lento: clique e espera com folga
  watch(page);
  await page.addInitScript(fakes);
  const { until, gco, simWait } = tools(page);
  await page.goto(`http://localhost:${PORT}/?test=1&autostart=1&dynres=0&quality=low`);
  await until(() => window.__gco?.state() === "playing" && window.__gco.cityReady(), null, 400_000);
  await simWait(0.5);
  await gco(() => window.__gco.hurtPlayer(18));
  await simWait(0.5);
  const m = await gco(() => ({ phone: window.__fake.phone, pad: window.__fake.pad.length, log: window.__gco.haptics().log }));
  check(
    "celular: atingido, vibra (navigator.vibrate)",
    m.phone.length === 1 && typeof m.phone[0] === "number" && m.phone[0] >= 40 && m.pad === 0 && m.log[0]?.to === "celular",
    `chamadas: ${JSON.stringify(m.phone)} · controle: ${m.pad}`,
  );
  await page.screenshot({ path: path.join(OUT, "vibra-celular.png") });
  await ctx.close();
}

check("sem erros no console", errors.length === 0, errors.slice(0, 3).join(" | "));
await browser.close();
server.close();
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} verificações da vibração passaram.`);
process.exit(failed ? 1 : 0);
