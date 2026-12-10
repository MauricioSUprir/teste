// Teste de ponta a ponta dos prédios públicos (v0.11.0): quatro hospitais,
// quatro delegacias e o presídio pela cidade e pelos bairros. Quem cai ferido
// acorda no hospital mais perto; preso com alerta baixo vai para a delegacia
// mais perto; com 3 estrelas ou mais, para o presídio. Ícones no mapa.
// v0.16.0: vans Mutirão na cidade e uma ambulância parada em cada hospital
// (entra, dirige, o giroflex pisca e apaga quando sai).
// Uso: npm run build && node tests/e2e/civico.mjs
import { chromium } from "playwright";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve("dist");
const OUT = path.resolve("tests/e2e/output");
const PORT = 4346;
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
const city = () => page.evaluate(() => window.__gco.city());
const simWait = async (s) => {
  const t0 = await page.evaluate(() => window.__gco.simTime());
  await until((a) => window.__gco.simTime() > a.t0 + a.s, { t0, s }, 120_000);
};

await page.goto(`http://localhost:${PORT}/?test=1&autostart=1&dynres=0&quality=low`);
await until(() => window.__gco?.state() === "playing" && window.__gco.cityReady(), null, 300_000);
check("cidade ligada", true);

// ---- 1. os prédios públicos existem, cada um com a sua saída
const sites = await page.evaluate(() => window.__gco.civic());
const byName = Object.fromEntries(sites.map((s) => [s.name, s]));
const count = (k) => sites.filter((s) => s.kind === k).length;
check("quatro hospitais, quatro delegacias e um presídio", count("hospital") === 4 && count("delegacia") === 4 && count("presidio") === 1, sites.map((s) => s.name).join(", "));
const perf = await page.evaluate(() => ({ civic: window.__gco.stats().civic, load: window.__gco.load() }));
const phase = perf.load.phases.find?.((p) => /prédios públicos/.test(p.name));
console.log(`   prédios públicos: ${perf.civic.triangles} triângulos em ${perf.civic.meshes} malhas; montagem ${phase ? `${phase.ms.toFixed(0)} ms` : "?"} de ${perf.load.total.toFixed(0)} ms`);

/** Derruba o jogador em (x, z) e espera ele voltar; devolve a ida, a posição, a tela de aviso e o estado. */
const goDown = async (where, how, stars = 0) => {
  await page.evaluate((w) => window.__gco.teleport(w.x, w.z, 0), where);
  await simWait(0.5);
  const before = await city();
  const shown = await page.evaluate(
    (a) => {
      window.__gco.setWanted(a.stars);
      if (a.how === "hospital") window.__gco.hurtPlayer(500);
      else window.__gco.arrestPlayer();
      const d = document.querySelector(".down");
      return { visible: !d.classList.contains("hidden"), title: d.querySelector("h2").textContent, text: d.querySelector("p").textContent };
    },
    { how, stars },
  );
  const trip = await page.evaluate(() => window.__gco.lastTrip());
  await until((t) => {
    const p = window.__gco.player();
    const c = window.__gco.city();
    return c.health === 100 && c.wanted === 0 && Math.hypot(p.x - t.exit.x, p.z - t.exit.z) < 2;
  }, trip, 180_000);
  await simWait(0.6);
  const me = await page.evaluate(() => window.__gco.player());
  const after = await city();
  const wall = await page.evaluate(() => window.__gco.wallGap());
  return { trip, shown, me, before, after, wall };
};

/** Captura do prédio: o jogador vai uns metros para a rua e vira de frente para a fachada. */
const shootFacade = async (exit, file, back = 12) => {
  await page.evaluate((a) => window.__gco.teleport(a.e.x + Math.sin(a.e.yaw) * a.back, a.e.z + Math.cos(a.e.yaw) * a.back, a.e.yaw + Math.PI), { e: exit, back });
  await simWait(1.2);
  await page.screenshot({ path: path.join(OUT, file) });
};

// ---- 2. ferido no Centro Antigo: acorda no hospital de lá (não na orla)
const dc = byName["Delegacia Central"];
let r = await goDown({ x: dc.exit.x, z: dc.exit.z }, "hospital");
check("ferido no Centro Antigo: acorda no Hospital do Centro Antigo", r.trip.name === "Hospital do Centro Antigo" && r.trip.kind === "hospital", `${r.trip.name}, em (${r.me.x.toFixed(0)}, ${r.me.z.toFixed(0)})`);
check("a tela de aviso diz o nome do hospital e a conta", r.shown.visible && r.shown.title === "HOSPITALIZADO" && r.shown.text.includes("Hospital do Centro Antigo") && r.shown.text.includes("R$ 100"), r.shown.text);
check("a conta do hospital é paga (R$ 100)", r.after.money === Math.max(0, r.before.money - 100), `R$ ${r.before.money} → ${r.after.money}`);
check("acorda no pátio, fora do prédio, de frente para a rua", r.wall >= 1 && Math.hypot(r.me.x - r.trip.exit.x, r.me.z - r.trip.exit.z) < 2, `a ${r.wall.toFixed(1)} m da parede`);
// e sai andando
const p0 = r.me;
await page.keyboard.down("KeyW");
await simWait(2);
await page.keyboard.up("KeyW");
const p1 = await page.evaluate(() => window.__gco.player());
check("depois do hospital, sai andando (não fica preso)", Math.hypot(p1.x - p0.x, p1.z - p0.z) > 1.5, `${Math.hypot(p1.x - p0.x, p1.z - p0.z).toFixed(1)} m em 2 s`);
await shootFacade(r.trip.exit, "civico-hospital-centro.png", 11);

// ---- 3. preso com 1 estrela no Jardim do Alto: delegacia mais perto, paga fiança, perde a reserva
const ps = byName["Pronto-Socorro do Alto"];
r = await goDown({ x: ps.exit.x, z: ps.exit.z }, "preso", 1);
check("preso com 1 estrela no Jardim do Alto: vai para a Delegacia do Jardim", r.trip.name === "Delegacia do Jardim" && r.trip.kind === "delegacia", `${r.trip.name}, em (${r.me.x.toFixed(0)}, ${r.me.z.toFixed(0)})`);
check("tela de aviso: PRESO, nome da delegacia e a fiança", r.shown.title === "PRESO" && r.shown.text.includes("Delegacia do Jardim") && r.shown.text.includes("Fiança"), r.shown.text);
check("fiança de R$ 150 e munição de reserva apreendida (a pistola fica)", r.after.money === Math.max(0, r.before.money - 150) && r.after.reserve === 0 && r.after.ammo <= 6, `R$ ${r.before.money} → ${r.after.money}, munição ${r.after.ammo} + ${r.after.reserve}`);
check("sai no pátio da delegacia, fora do prédio", r.wall >= 1, `a ${r.wall.toFixed(1)} m da parede`);
// a viatura parada no pátio, na altura do piso (não afundou nem ficou no ar)
const parked = await page.evaluate(() => window.__gco.parkedPolice());
const pj = parked.find((c) => c.site === "Delegacia do Jardim");
check("uma viatura parada em cada delegacia", parked.length === 4 && parked.every((c) => c.present), parked.map((c) => `${c.site} (${c.x.toFixed(0)}, ${c.z.toFixed(0)})`).join(", "));
check("a viatura da Delegacia do Jardim está no pátio, no chão", !!pj && Math.hypot(pj.x - r.trip.exit.x, pj.z - r.trip.exit.z) < 12 && Math.abs(pj.y - r.trip.exit.y) < 0.6, pj ? `a ${Math.hypot(pj.x - r.trip.exit.x, pj.z - r.trip.exit.z).toFixed(1)} m da saída, altura ${pj.y.toFixed(2)} (piso ${r.trip.exit.y.toFixed(2)})` : "nenhuma");
await shootFacade(r.trip.exit, "civico-delegacia-jardim.png", 10);

// ---- 4. preso com 3 estrelas na orla: presídio do Cais Velho, perde toda a munição
await page.evaluate(() => window.__gco.setMoney(1000));
r = await goDown({ x: 0, z: 118 }, "preso", 3);
check("preso com 3 estrelas: vai para o Presídio do Cais Velho (mesmo longe)", r.trip.name === "Presídio do Cais Velho" && r.trip.kind === "presidio", `${r.trip.name}, em (${r.me.x.toFixed(0)}, ${r.me.z.toFixed(0)})`);
check("tela de aviso: advogado e toda a munição apreendida", r.shown.text.includes("Presídio do Cais Velho") && r.shown.text.includes("Advogado") && r.shown.text.includes("toda a munição"), r.shown.text);
check("advogado de R$ 400, sem munição e de mãos vazias", r.after.money === Math.max(0, r.before.money - 400) && r.after.ammo === 0 && r.after.reserve === 0 && r.after.weapon === "punhos", `R$ ${r.before.money} → ${r.after.money}, ${r.after.weapon}, munição ${r.after.ammo} + ${r.after.reserve}`);
check("sai na frente da portaria, fora da muralha", r.wall >= 1, `a ${r.wall.toFixed(1)} m da parede`);
await shootFacade(r.trip.exit, "civico-presidio.png", 11);

// ---- 5. com 1 estrela na orla: a delegacia da cidade
const plan = await page.evaluate(() => [window.__gco.planTrip("preso", 0, 118, 1), window.__gco.planTrip("hospital", 0, 118, 0)]);
check("na orla, a delegacia e o hospital da cidade", plan[0].name === "Delegacia da Orla" && plan[1].name === "Hospital da Orla", `${plan[0].name}, ${plan[1].name}`);

// ---- 6. o hospital da orla visto da rua (captura)
const ho = byName["Hospital da Orla"];
await shootFacade(ho.exit, "civico-hospital-orla.png", 7);

// ---- 7. no mapa grande: legenda e ícone na porta de cada um
await page.keyboard.press("KeyM");
const opened = await ok(until(() => window.__gco.state() === "paused" && !document.querySelector("#mapa").classList.contains("hidden"), null, 30_000));
const legend = await page.evaluate(() => document.querySelector("#mapa .mapa-legenda").textContent);
check("legenda do mapa: hospital, delegacia e presídio", opened && /Hospital/.test(legend) && /Delegacia/.test(legend) && /Presídio/.test(legend));
await page.waitForTimeout(600);
/** Pixels perto de (x, z) no mapa grande com a cor dada (r, g, b). */
const iconPixels = (x, z, rgb) =>
  page.evaluate(
    (a) => {
      const cv = document.querySelector("#mapa canvas");
      const r = cv.getBoundingClientRect();
      const s = window.__gcoMap.toScreen(a.x, a.z);
      const k = cv.width / r.width;
      const cx = Math.round((s.x - r.left) * k);
      const cy = Math.round((s.y - r.top) * k);
      const R = Math.round(12 * k);
      const d = cv.getContext("2d").getImageData(cx - R, cy - R, 2 * R, 2 * R).data;
      let n = 0;
      for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - a.c[0]) < 40 && Math.abs(d[i + 1] - a.c[1]) < 40 && Math.abs(d[i + 2] - a.c[2]) < 40) n++;
      return n;
    },
    { x, z, c: rgb },
  );
const hosp = byName["Hospital da Orla"];
const deleg = byName["Delegacia da Orla"];
const hPix = await iconPixels(hosp.exit.x, hosp.exit.z, [255, 107, 107]);
const dPix = await iconPixels(deleg.exit.x, deleg.exit.z, [111, 155, 255]);
check("no mapa, o ícone vermelho do hospital e o azul da delegacia na porta de cada um", hPix > 8 && dPix > 8, `${hPix} e ${dPix} pixels`);
await page.screenshot({ path: path.join(OUT, "civico-mapa.png") });
await page.keyboard.press("KeyM");
await ok(until(() => window.__gco.state() === "playing", null, 30_000));

// ---- 8. van Mutirão (parada e no trânsito) e ambulância Socorro parada em cada hospital (v0.16.0)
// (1 em cada 7 carros estacionados e 1 em cada 8 do trânsito; no perfil Baixo há poucos carros)
// o trânsito nasce e some com o tempo: espera (até 2 min) uma van rodando
await page
  .waitForFunction(() => {
    const moving = new Set(window.__gco.trafficCars().map((t) => t.id));
    return window.__gco.cars().some((c) => c.model === "Mutirão" && moving.has(c.id));
  }, null, { timeout: 120_000, polling: 500 })
  .catch(() => null);
const fleet = await page.evaluate(() => {
  const moving = new Set(window.__gco.trafficCars().map((t) => t.id));
  const cars = window.__gco.cars();
  const vans = cars.filter((c) => c.model === "Mutirão");
  return { total: cars.length, parked: vans.filter((c) => !moving.has(c.id)).length, traffic: vans.filter((c) => moving.has(c.id)).length, trafficCars: moving.size };
});
check("vans Mutirão na cidade: estacionadas e no trânsito", fleet.parked >= 1 && fleet.parked + fleet.traffic >= 2, `${fleet.parked} estacionadas, ${fleet.traffic} no trânsito (de ${fleet.trafficCars}), ${fleet.total} veículos`);
const ambs = await page.evaluate(() => window.__gco.parkedAmbulances());
check("uma ambulância parada em cada hospital", ambs.length === 4 && ambs.every((a) => a.present && a.spec === "socorro" && !a.driven && a.lights === "off"), ambs.map((a) => `${a.site} (${a.x.toFixed(0)}, ${a.z.toFixed(0)})`).join(", "));
const near = ambs.map((a) => {
  const h = byName[a.site];
  return { a, d: Math.hypot(a.x - h.exit.x, a.z - h.exit.z), dy: a.y - h.exit.y };
});
check("cada ambulância na frente do seu hospital, no chão", near.every((n) => n.d < 22 && n.dy > -0.6 && n.dy < 0.8), near.map((n) => `${n.a.site}: ${n.d.toFixed(1)} m, Δy ${n.dy.toFixed(2)}`).join("; "));
// entra na ambulância do Hospital do Cais pelo lado da rua e sai dirigindo: giroflex pisca
const ac = ambs.find((a) => a.site === "Hospital do Cais");
// o lado da rua: o mais longe do prédio (a ambulância fica de lado para a fachada)
const hc = byName["Hospital do Cais"];
const sideOf = (a, k) => ({ x: a.x - Math.cos(a.yaw) * 2.6 * k, z: a.z + Math.sin(a.yaw) * 2.6 * k });
const kStreet = Math.hypot(sideOf(ac, 1).x - hc.x, sideOf(ac, 1).z - hc.z) > Math.hypot(sideOf(ac, -1).x - hc.x, sideOf(ac, -1).z - hc.z) ? 1 : -1;
const door = { ...sideOf(ac, kStreet), yaw: ac.yaw + (kStreet * Math.PI) / 2 };
await page.evaluate((a) => window.__gco.teleport(a.x, a.z, a.yaw), door);
await simWait(0.6);
await shootFacade({ x: ac.x, y: ac.y, z: ac.z, yaw: ac.yaw - Math.PI / 2 }, "civico-ambulancia.png", 9);
await page.evaluate((a) => window.__gco.teleport(a.x, a.z, a.yaw), door);
await simWait(0.6);
await page.keyboard.press("KeyE");
const inAmb = await ok(until(() => window.__gco.parkedAmbulances().some((a) => a.site === "Hospital do Cais" && a.driven), null, 30_000));
check("dá para entrar na ambulância", inAmb);
const phases = new Set();
for (let i = 0; i < 12; i++) {
  phases.add(await page.evaluate(() => window.__gco.parkedAmbulances().find((a) => a.site === "Hospital do Cais").lights));
  await page.waitForTimeout(120);
}
check("giroflex piscando com o jogador dentro (os dois lados)", phases.has("a") && phases.has("b"), [...phases].join(", "));
await page.keyboard.down("KeyW");
await simWait(3);
await page.keyboard.up("KeyW");
const ac2 = await page.evaluate(() => window.__gco.parkedAmbulances().find((a) => a.site === "Hospital do Cais"));
check("a ambulância anda", Math.hypot(ac2.x - ac.x, ac2.z - ac.z) > 4, `${Math.hypot(ac2.x - ac.x, ac2.z - ac.z).toFixed(1)} m em 3 s`);
await page.screenshot({ path: path.join(OUT, "civico-ambulancia-dirigindo.png") });
// freia antes de sair: o jogo não deixa sair de um carro a mais de 6 m/s (no CI
// da v0.16.0 a saída era recusada com a ambulância ainda embalada)
await page.keyboard.down("KeyS");
await until(() => Math.abs(window.__gco.carCond()?.speed ?? 0) < 2, null, 30_000).catch(() => null);
await page.keyboard.up("KeyS");
await page.evaluate(() => window.__gco.exitCar());
const offAfter = await ok(until(() => window.__gco.parkedAmbulances().find((a) => a.site === "Hospital do Cais").lights === "off", null, 20_000));
check("fora da ambulância, o giroflex apaga", offAfter);

check("nenhum erro no console", errors.length === 0, errors.slice(0, 3).join(" | "));

await browser.close();
server.close();
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} verificações dos prédios públicos passaram.`);
process.exit(failed ? 1 : 0);
