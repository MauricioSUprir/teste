// Teste de ponta a ponta da moto (v0.12.0): motos paradas na rua, subir na
// Faísca (piloto sentado com as mãos no guidão e os pés nas pedaleiras),
// acelerar de pé sobre duas rodas, deitar na curva, frear, bater num carro e
// cair (o piloto é arremessado e se machuca), subir de novo na moto caída,
// moto do trânsito com piloto e tomar a moto de um piloto.
// Uso: npm run build && node tests/e2e/moto.mjs
import { chromium } from "playwright";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve("dist");
const OUT = path.resolve("tests/e2e/output");
const PORT = 4348;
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
const veh = (id) => gco((i) => window.__gco.vehicle(i), id);
const toast = () => gco(() => document.querySelector(".toast")?.textContent ?? "");
const shot = (name) => page.screenshot({ path: path.join(OUT, `moto-${name}.png`) });
const simWait = async (s) => {
  const t0 = await gco(() => window.__gco.simTime());
  await until((a) => window.__gco.simTime() > a.t0 + a.s, { t0, s }, 240_000);
};
const f2 = (n) => (typeof n === "number" ? n.toFixed(2) : String(n));
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
// boneco a pé de pé: pés no chão e quadril na altura de quem está em pé
// (com a pose de repouso torta, o parado aparecia agachado no ar: pés a 1,1 m)
const standing = async () => {
  const s = await gco(() => ({ r: window.__gco.rider(), p: window.__gco.player() }));
  const feet = Math.max(s.r.feet[0][1], s.r.feet[1][1]) - s.p.y;
  const hips = s.r.hips[1] - s.p.y;
  return { ok: feet < 0.25 && hips > 0.7 && hips < 1.15, info: `pés a ${f2(feet)} m do chão, quadril a ${f2(hips)} m` };
};

await page.goto(`http://localhost:${PORT}/?test=1&autostart=1&dynres=0&quality=low`);
await until(() => window.__gco?.state() === "playing" && window.__gco.cityReady(), null, 400_000);
await gco(() => {
  document.querySelector(".hint")?.classList.add("hidden");
  window.__gco.setHour(14);
});

// 1. motos estacionadas pela cidade
const parked = await gco(() => window.__gco.cars().filter((c) => c.model === "Faísca" || c.model === "Ventania").length);
check("há motos estacionadas na rua", parked > 0, `${parked}`);

// 2. sobe na Faísca, na avenida, virada para −x
const W = -Math.PI / 2;
await gco((y) => window.__gco.teleport(194, 27.6, y), W);
await simWait(1.5);
const st0 = await standing();
check("a pé, parado: de pé, com os pés no chão", st0.ok, st0.info);
const id = await gco(() => window.__gco.spawnMoto(0, 0, true));
await simWait(1.2);
let c = await car();
check("subiu na moto", !!c && c.moto && c.model === "Faísca", c ? `${c.model}` : "a pé");
const r = await gco(() => window.__gco.rider());
const handMiss = Math.max(dist(r.hands[0], r.grips[0]), dist(r.hands[1], r.grips[1]));
const footMiss = Math.max(dist(r.feet[0], r.pegs[0]), dist(r.feet[1], r.pegs[1]));
check("piloto sentado e visível", r.seated && r.visible && dist(r.hips, r.seat) < 0.05, `quadril a ${f2(dist(r.hips, r.seat))} m do banco`);
check("mãos no guidão e pés nas pedaleiras", handMiss < 0.1 && footMiss < 0.15, `mãos ${f2(handMiss)} m, pés ${f2(footMiss)} m`);
check("parada: de pé no descanso, duas rodas no chão", c.upY > 0.97 && c.contacts === 2, `upY ${f2(c.upY)}, rodas ${c.contacts}`);
await shot("1-parada");

// 3. acelera em linha reta
await page.keyboard.down("KeyW");
await simWait(3);
c = await car();
check("acelera em pé sobre duas rodas", c.kmh > 25 && c.upY > 0.97 && c.contacts === 2, `${f2(c.kmh)} km/h, upY ${f2(c.upY)}, rodas ${c.contacts}`);
// 4. curva curta para a esquerda (para o meio da avenida; à direita fica a
// calçada): deita para dentro da curva, sem cair
await page.keyboard.up("KeyW");
await page.keyboard.down("KeyA");
const tTurn = await gco(() => window.__gco.simTime());
await ok(until(() => (window.__gco.car()?.lean ?? 0) < -0.3, null, 30_000));
c = await car();
await page.keyboard.up("KeyA");
const turned = (await gco(() => window.__gco.simTime())) - tTurn;
let maxLean = c?.lean ?? 0;
let minUp = c?.upY ?? 0;
const yawRate = c?.yawRate ?? 0;
await shot("2-curva");
// volta o guidão para o outro lado pelo mesmo tempo e endireita (o canteiro do meio fica a ~1,5 m)
await page.keyboard.down("KeyD");
await simWait(Math.max(0.1, turned));
await page.keyboard.up("KeyD");
c = (await car()) ?? c;
if (c) minUp = Math.min(minUp, c.upY);
check("na curva para a esquerda a moto deita para a esquerda", maxLean < -0.2 && yawRate < -0.1, `inclinação ${f2(maxLean)} rad, giro ${f2(yawRate)} rad/s`);
check("na curva o corpo físico continua de pé", !!c && minUp > 0.93, `upY mínimo ${f2(minUp)}`);
// 5. freia até parar
await page.keyboard.down("KeyS");
await ok(until(() => Math.abs(window.__gco.car()?.speed ?? 0) < 0.5, null, 60_000));
await page.keyboard.up("KeyS");
c = await car();
check("freia e para de pé", !!c && Math.abs(c.speed) < 0.6 && c.upY > 0.95, c ? `${f2(c.kmh)} km/h, upY ${f2(c.upY)}` : "caiu");
await gco(() => window.__gco.exitCar());
await simWait(0.5);
const off = await gco(() => ({ car: window.__gco.car(), r: window.__gco.rider() }));
check("desce da moto", !off.car && !off.r.seated && off.r.visible);
const st1 = await standing();
check("depois de descer, de pé no chão (não fica na pose de piloto)", st1.ok, st1.info);
const parkedLean = (await veh(id)).lean;
check("parada sem piloto, apoia no descanso (inclina para a esquerda)", parkedLean < -0.1, `${f2(parkedLean)} rad`);

// 6. batida: carro parado na frente, a Faísca acelera e bate nele
await gco((y) => window.__gco.teleport(172, 27.6, y), W);
await simWait(0.4);
await gco(() => window.__gco.spawnCar(1, 4, false));
await gco((y) => window.__gco.teleport(196, 27.6, y), W);
await simWait(0.4);
const id2 = await gco(() => window.__gco.spawnMoto(0, 2, true));
await simWait(0.8);
const hp0 = await gco(() => window.__gco.city().health);
await page.keyboard.down("KeyW");
const fell = await ok(until(() => !window.__gco.car(), null, 120_000));
await page.keyboard.up("KeyW");
const msg = await toast();
await simWait(0.3);
await shot("3-queda");
const hp1 = await gco(() => window.__gco.city().health);
let m = await veh(id2);
check("bateu e caiu da moto", fell && m.fallen, `caída ${m.fallen}, tranco ${f2(m.lastImpact)}`);
check("o piloto se machuca e o aviso aparece", hp1 < hp0 && /caiu da moto/i.test(msg), `vida ${f2(hp0)} → ${f2(hp1)}, aviso "${msg}"`);
await simWait(2.5);
m = await veh(id2);
check("a moto fica deitada no chão", m.upY < 0.75, `upY ${f2(m.upY)}`);
const st2 = await standing();
check("o piloto jogado fica de pé no chão, fora do carro", st2.ok, st2.info);
await shot("4-deitada");

// 7. sobe de novo: quem sobe levanta a moto
await ok(until(() => window.__gco.city().health > 0, null, 10_000));
// do lado esquerdo dela, olhando para ela (a interação pede estar de frente)
const side = { x: m.x - Math.cos(m.yaw) * 1.4, z: m.z + Math.sin(m.yaw) * 1.4 };
await gco((o) => window.__gco.teleport(o.x, o.z, o.yaw), { ...side, yaw: m.yaw + Math.PI / 2 });
await simWait(0.4);
const focus = await gco(() => window.__gco.focus());
await page.keyboard.press("KeyE");
await ok(until(() => !!window.__gco.car(), null, 20_000));
await simWait(1.2);
c = await car();
check("sobe de novo e a moto levanta", !!c && c.id === id2 && !c.fallen && c.upY > 0.95, c ? `upY ${f2(c.upY)}` : `foco ${focus}`);
if (c) await gco(() => window.__gco.exitCar());
await simWait(0.5);

// 8. moto do trânsito, com piloto
await gco((y) => window.__gco.teleport(172, 27.6, y), W);
await simWait(0.5);
const tid = await gco(() => window.__gco.trafficMoto(1, 25, 70));
await simWait(1.5);
const tm = await gco((i) => window.__gco.trafficCars().find((t) => t.id === i) ?? null, tid);
check("moto do trânsito com piloto, na rua", !!tm && tm.moto && tm.rider && Math.abs(tm.y - tm.ground) < 0.6, tm ? `${f2(tm.speed)} m/s, altura ${f2(tm.y - tm.ground)}` : `${tid}`);

// 9. toma a moto: fica na frente dela até ela parar, encosta e aperta E
let jack = "sem moto";
if (tm) {
  // a pé uns 20 m na frente dela, na faixa por onde ela vai passar (a IA
  // freia para não atropelar). A moto nasce num lugar sorteado: perto de um
  // cruzamento ela vira a esquina, e numa rua curva a linha reta à frente
  // sai da faixa. Então espera ela sair da curva, põe o jogador no caminho
  // dela e, se não parar, tenta de novo (até 4 vezes).
  let stopped = false;
  let tries = 0;
  while (!stopped && tries < 4) {
    tries++;
    // fora da curva e com rua bastante pela frente (perto do fim, ela já vai virar)
    await ok(until((i) => {
      const t = window.__gco.trafficCars().find((t) => t.id === i);
      const a = window.__gco.trafficAhead(i, 20);
      return !!t && !t.turning && !!a && a.along >= 12;
    }, tid, 120_000));
    const ahead = await gco((i) => window.__gco.trafficAhead(i, 20), tid);
    console.log(`  tentativa ${tries}: jogador ${ahead ? f2(ahead.along) : "?"} m à frente da moto, na faixa`);
    if (ahead) await gco((a) => window.__gco.teleport(a.x, a.z, a.yaw + Math.PI), ahead);
    // até 15 s de jogo para ela chegar e frear (a 5,5 m/s, 20 m levam uns 4 s). Antes era
    // 50 s de relógio: no CI lento isso dava 1 ou 2 s de jogo, ela nem chegava, e as 4
    // tentativas recomeçavam do zero
    const t0 = await gco(() => window.__gco.simTime());
    await ok(until((a) => {
      const t = window.__gco.trafficCars().find((t) => t.id === a.i);
      return !t || t.speed < 0.5 || window.__gco.simTime() > a.t0 + 15;
    }, { i: tid, t0 }, 600_000));
    stopped = await gco((i) => { const t = window.__gco.trafficCars().find((t) => t.id === i); return !!t && t.speed < 0.5; }, tid);
  }
  console.log(`  moto parou na frente do jogador: ${stopped} (tentativa ${tries})`);
  const s = await veh(tid);
  // encosta na diagonal da frente, do lado esquerdo (ainda no caminho: ela não arranca), olhando para ela
  const px = s.x + Math.sin(s.yaw) * 2 - Math.cos(s.yaw) * 1.2;
  const pz = s.z + Math.cos(s.yaw) * 2 + Math.sin(s.yaw) * 1.2;
  await gco((o) => window.__gco.teleport(o.x, o.z, o.yaw), { x: px, z: pz, yaw: Math.atan2(s.x - px, s.z - pz) });
  await simWait(0.4);
  const pre = await gco((i) => ({ focus: window.__gco.focus(), t: window.__gco.trafficCars().find((t) => t.id === i) }), tid);
  console.log(`  antes de apertar E: foco ${pre.focus}, moto a ${f2(pre.t?.speed)} m/s`);
  const people0 = await gco(() => window.__gco.city().people);
  await page.keyboard.press("KeyE");
  await ok(until(() => !!window.__gco.car(), null, 120_000));
  await simWait(0.6);
  const after = await gco((i) => ({ car: window.__gco.car(), v: window.__gco.vehicle(i), people: window.__gco.city().people, r: window.__gco.rider() }), tid);
  jack = `parou ${stopped} (tentativa ${tries}), dirigindo ${after.car?.id ?? "nada"}, piloto do trânsito ${after.v.rider}, pessoas ${people0} → ${after.people}`;
  check("toma a moto do piloto (ele desce e foge)", after.car?.id === tid && !after.v.rider && after.r.seated && after.people > people0, jack);
  await shot("5-tomada");
} else check("toma a moto do piloto (ele desce e foge)", false, jack);

check("sem erros no console", errors.length === 0, errors.slice(0, 3).join(" | "));
await browser.close();
server.close();
const failed = results.filter((x) => !x.ok);
console.log(`\n${results.length - failed.length}/${results.length} verificações passaram`);
process.exit(failed.length ? 1 : 0);
