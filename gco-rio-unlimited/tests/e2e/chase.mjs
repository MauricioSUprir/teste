// Perseguição policial de carro (v0.9.3), de ponta a ponta: com alerta, a
// viatura vem pelas ruas, passa a dirigir pela física perto do jogador e
// acompanha o carro dele sem descer ninguém; quando o jogador para, ela freia
// e os policiais descem; parado no carro, a polícia prende. Com alerta 3, a
// polícia monta um bloqueio atravessado na rua à frente. A pé, parado e
// desarmado perto da viatura, os policiais descem e prendem.
// Os tempos são do relógio da simulação: o teste espera por condições.
// Uso: npm run build && node tests/e2e/chase.mjs
import { chromium } from "playwright";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve("dist");
const OUT = path.resolve("tests/e2e/output");
const PORT = 4331;
fs.mkdirSync(OUT, { recursive: true });
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".wasm": "application/wasm", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".mp4": "video/mp4", ".ogg": "audio/ogg", ".mp3": "audio/mpeg" };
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
const until = (fn, arg, timeout = 240_000) => page.waitForFunction(fn, arg, { timeout, polling: 150 });
const ok = (p) => p.then(() => true, () => false);
const police = () => page.evaluate(() => window.__gco.police());
const car = () => page.evaluate(() => window.__gco.car());
const fmt = (list) => list.map((c) => `${c.mode} ${c.d.toFixed(0)} m ${(c.speed * 3.6).toFixed(0)} km/h${c.los === null ? "" : c.los ? " vê" : " não vê"}`).join("; ") || "nenhuma";

await page.goto(`http://localhost:${PORT}/?test=1&autostart=1&dynres=0&quality=low`);
await until(() => window.__gco?.state() === "playing" && window.__gco.cityReady(), null, 300_000);
check("personagens carregados e cidade ligada", true);

// avenida da cidade, olhando para -X, com uma reta longa pela frente
await page.evaluate(() => window.__gco.teleport(150, 27.6, -Math.PI / 2));
await page.waitForTimeout(400);
await page.evaluate(() => window.__gco.spawnCar(1, 4, true));
await until(() => { const c = window.__gco.car(); return c && c.contacts === 4 && Math.abs(c.speed) < 0.3; });

// ---- 1. alerta: a viatura aparece e vem pelas ruas até o jogador
await page.evaluate(() => window.__gco.setWanted(1));
const came = await ok(until(() => window.__gco.police().length > 0, null, 60_000));
let list = await police();
check("com alerta, uma viatura aparece", came, fmt(list));
// tempo real folgado: no CI (SwiftShader) a viatura anda devagar em tempo real
const close = await ok(until(() => { window.__gco.setWanted(Math.max(1, window.__gco.city().wanted)); return window.__gco.police().some((c) => c.d < 60); }, null, 480_000));
list = await police();
check("a viatura vem pelas ruas até perto do jogador", close, fmt(list));
await page.screenshot({ path: path.join(OUT, "perseguicao-chegando.png") });
await page.evaluate(() => { window.__gco.clearWanted(); window.__gco.policeClear(); });

// ---- 2. o jogador foge de carro com uma viatura logo atrás
await page.keyboard.down("KeyW");
await until(() => window.__gco.car().speed > 5, null, 120_000);
const start = await car();
const placed = await page.evaluate((c) => window.__gco.policeAt(c.x + 42, c.z, -Math.PI / 2), start);
await page.evaluate(() => window.__gco.setWanted(1));
const pursuing = await ok(until(() => window.__gco.police().some((c) => c.mode === "perseguir"), null, 120_000));
list = await police();
const chaser = list.find((c) => c.mode === "perseguir");
check("viatura atrás e com o jogador à vista: passa a dirigir pela física", placed && pursuing && !!chaser && chaser.dynamic, fmt(list));
let minSpeed = Infinity;
let maxD = 0;
let deployed = false;
let samples = 0;
const t0 = await page.evaluate(() => window.__gco.simTime());
for (;;) {
  const s = await page.evaluate(() => ({ t: window.__gco.simTime(), car: window.__gco.car(), police: window.__gco.police() }));
  const chasing = s.police.filter((c) => c.mode === "perseguir" || c.mode === "rota");
  if (s.police.some((c) => c.mode === "parada" || c.mode === "parando")) deployed = true;
  const near = chasing.reduce((m, c) => Math.min(m, c.d), Infinity);
  if (Number.isFinite(near)) maxD = Math.max(maxD, near);
  const pc = s.police.find((c) => c.mode === "perseguir");
  if (pc && s.car.speed > 8) minSpeed = Math.min(minSpeed, pc.speed);
  samples++;
  // reta de ~180 m: solta o acelerador antes do fim
  if (s.car.x < -20 || s.t - t0 > 14) break;
  await page.waitForTimeout(250);
}
await page.keyboard.up("KeyW");
list = await police();
check("jogador em movimento: nenhum policial desce", !deployed, fmt(list));
check("a viatura acompanha a fuga (fica perto)", maxD < 75, `mais longe: ${maxD.toFixed(0)} m em ${samples} amostras`);
check("a viatura corre junto (não fica parada atrás)", minSpeed > 5 && Number.isFinite(minSpeed), `mais devagar: ${(minSpeed * 3.6).toFixed(0)} km/h`);
await page.screenshot({ path: path.join(OUT, "perseguicao-fuga.png") });

// ---- 3. o jogador para: a viatura freia e os policiais descem
// (segurando S, o carro freia e depois dá ré: com poucos quadros por segundo
// a velocidade pode pular de +2 para −2 entre duas leituras, então basta
// ter parado ou começado a dar ré)
await page.keyboard.down("KeyS");
const braked = await ok(until(() => window.__gco.car().speed < 1, null, 120_000));
await page.keyboard.up("KeyS");
// v0.11.1: antes a viatura encostava e empurrava o carro freado (CI vermelho
// só com "Timeout"); agora diz como ficaram o carro e a viatura
const atStop = await car();
check("segurando S, o carro para (a viatura não empurra)", braked, `carro ${(atStop.speed * 3.6).toFixed(0)} km/h, ${atStop.contacts} rodas no chão; ${fmt(await police())}`);
const down = await ok(until(() => window.__gco.police().some((c) => c.mode === "parada" && c.officers > 0), null, 180_000));
list = await police();
const stopped = list.find((c) => c.mode === "parada");
check("parou o carro: a viatura para perto e os policiais descem", down && !!stopped && stopped.d < 40, fmt(list));
await page.screenshot({ path: path.join(OUT, "perseguicao-parada.png") });

// ---- 4. parado dentro do carro com a polícia em volta: preso
let arrestMax = 0;
const arrested = await ok(until(() => {
  window.__gco.__arrestMax = Math.max(window.__gco.__arrestMax ?? 0, window.__gco.city().arrest);
  return window.__gco.car() === null && window.__gco.city().wanted === 0;
}, null, 240_000));
arrestMax = await page.evaluate(() => window.__gco.__arrestMax ?? 0);
const st = await page.evaluate(() => ({ city: window.__gco.city(), car: window.__gco.car(), people: window.__gco.people().filter((p) => p.role === "policial") }));
console.log(`   alerta ${st.city.wanted}, prisão máx ${arrestMax.toFixed(2)}, carro ${st.car ? `${st.car.speed.toFixed(1)} m/s` : "fora"}, policiais: ${st.people.map((p) => `${p.state} ${st.car ? Math.hypot(p.x - st.car.x, p.z - st.car.z).toFixed(0) : "?"} m`).join(", ")}`);
const me = await page.evaluate(() => window.__gco.player());
// v0.11.0: sai na porta da delegacia mais perto (ou do presídio, com 3 estrelas), fora do prédio
const trip = await page.evaluate(() => window.__gco.lastTrip());
const jail = trip?.exit ?? { x: NaN, z: NaN };
const wallGap = await page.evaluate(() => window.__gco.wallGap());
check("parado no carro com policial do lado: preso (sai na porta da delegacia ou do presídio)", arrested && trip?.reason === "preso" && (trip.kind === "delegacia" || trip.kind === "presidio") && Math.hypot(me.x - jail.x, me.z - jail.z) < 12 && wallGap >= 1, `${trip?.name ?? "?"}: em (${me.x.toFixed(0)}, ${me.z.toFixed(0)}), a ${wallGap.toFixed(1)} m da parede`);

// ---- 5. alerta 3: bloqueio atravessado na rua à frente
await page.evaluate(() => { window.__gco.clearWanted(); window.__gco.policeClear(); });
if (await car()) await page.evaluate(() => window.__gco.exitCar?.());
await page.evaluate(() => window.__gco.teleport(150, 27.6, -Math.PI / 2));
await page.waitForTimeout(400);
await page.evaluate(() => window.__gco.spawnCar(1, 4, true));
await until(() => { const c = window.__gco.car(); return c && c.contacts === 4 && Math.abs(c.speed) < 0.3; });
await page.keyboard.down("KeyW");
await until(() => window.__gco.car().speed > 6, null, 120_000);
await page.evaluate(() => window.__gco.setWanted(3));
const built = await ok(until(() => window.__gco.policeRoadblock() || window.__gco.police().some((c) => c.mode === "bloqueio"), null, 60_000));
await page.keyboard.up("KeyW");
list = await police();
const blocks = list.filter((c) => c.mode === "bloqueio");
const me2 = await car();
check("alerta 3: bloqueio com duas viaturas na rua à frente", built && blocks.length === 2, fmt(list));
check("bloqueio longe o bastante para dar tempo de reagir", blocks.every((b) => b.d > 100), blocks.map((b) => `${b.d.toFixed(0)} m`).join(", "));
check("policiais no bloqueio", blocks.reduce((n, b) => n + b.officers, 0) >= 1, `${blocks.reduce((n, b) => n + b.officers, 0)} policiais`);
check("jogador segue de pé no carro", me2 && me2.upY > 0.9, me2 ? `upY ${me2.upY.toFixed(2)}` : "fora do carro");

// ---- 6. a pé, desarmado e parado com a viatura perto: os policiais descem e prendem
await page.keyboard.down("KeyS");
await until(() => Math.abs(window.__gco.car()?.speed ?? 0) < 1, null, 60_000);
await page.keyboard.up("KeyS");
await page.evaluate(() => { window.__gco.clearWanted(); window.__gco.policeClear(); });
await page.evaluate(() => window.__gco.exitCar?.());
await until(() => window.__gco.car() === null, null, 30_000);
const foot = await page.evaluate(() => window.__gco.player());
const placed2 = await page.evaluate((p) => window.__gco.policeAt(p.x + 20, p.z, -Math.PI / 2), foot);
// v0.11.0: a prisão é uma ida nova (lastTrip troca) e o jogador sai na porta dela
await page.evaluate(() => { window.__gco.__tripBefore = window.__gco.lastTrip(); window.__gco.setWanted(1); });
// Espera em tempo de jogo, não de relógio: no CI cada segundo de jogo leva
// vários segundos; em rodadas que passaram, este trecho todo (frear, descer e
// esperar) levou até 4 min 56 s, com 4 min de limite só para a espera.
// Aqui a prisão leva uns 10 s de jogo; sem a polícia ver
// o jogador, o alerta 1 cai sozinho em 23 s. Para cedo se o alerta zerar sem
// prisão. A posição da viatura fica registrada: no CI do commit d2e067d o teste
// falhou com alerta 0 e sem prisão, e não havia dado para saber por quê
// (5 rodadas locais no mesmo build passaram).
const t6 = await page.evaluate(() => window.__gco.simTime());
const trace6 = [];
let onFoot = false;
let last6 = "";
for (let wall = Date.now(); Date.now() - wall < 1_200_000; ) {
  const s = await page.evaluate(() => {
    const t = window.__gco.lastTrip();
    const p = window.__gco.player();
    const wanted = window.__gco.city().wanted;
    const done = !!t && t !== window.__gco.__tripBefore && t.reason === "preso" && Math.hypot(p.x - t.exit.x, p.z - t.exit.z) < 12 && wanted === 0;
    return { t: window.__gco.simTime(), wanted, done, police: window.__gco.police() };
  });
  const now = `${fmt(s.police)}, alerta ${s.wanted}`;
  if (now !== last6) trace6.push(`${(s.t - t6).toFixed(1)} s: ${now}`);
  last6 = now;
  if (s.done) { onFoot = true; break; }
  if (s.wanted === 0 || s.t - t6 > 40) break;
  await ok(until((t) => window.__gco.simTime() > t, s.t + 2, 600_000));
}
const me3 = await page.evaluate(() => window.__gco.player());
const trip3 = await page.evaluate(() => window.__gco.lastTrip());
const waited6 = (await page.evaluate(() => window.__gco.simTime())) - t6;
check(
  "a pé e parado perto da viatura: os policiais descem e prendem",
  placed2 && onFoot,
  `${trip3?.name ?? "?"}: em (${me3.x.toFixed(0)}, ${me3.z.toFixed(0)}), alerta ${(await page.evaluate(() => window.__gco.city().wanted))}, ${waited6.toFixed(1)} s de jogo` +
    (placed2 && onFoot ? "" : `; viatura posta: ${placed2}; ${trace6.slice(-10).join(" | ")}`),
);

check("sem erros no console", errors.length === 0, errors.slice(0, 3).join(" | "));
await browser.close();
server.close();
const passed = results.filter((r) => r.ok).length;
console.log(`\n${passed}/${results.length} verificações da perseguição passaram.`);
process.exit(passed === results.length ? 0 : 1);
