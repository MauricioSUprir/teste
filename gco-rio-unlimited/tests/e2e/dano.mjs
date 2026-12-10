// Teste de ponta a ponta do carro estragado e da gasolina (v0.11.1): batida
// amassa, fumaça, fogo e explosão (quem fica dentro vai para o hospital),
// explosão fere quem está perto, tiro estraga a lataria, tanque vazio, posto
// enche e cobra, oficina conserta, viatura e carro do trânsito pegando fogo
// saem do controle da IA, e o posto aparece no mapa.
// Uso: npm run build && node tests/e2e/dano.mjs
import { chromium } from "playwright";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve("dist");
const OUT = path.resolve("tests/e2e/output");
const PORT = 4347;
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
const city = () => gco(() => window.__gco.city());
const cond = (id) => gco((i) => window.__gco.carCond(i), id);
const fx = () => gco(() => window.__gco.carFx());
const toast = () => gco(() => document.querySelector(".toast")?.textContent ?? "");
const shot = (name) => page.screenshot({ path: path.join(OUT, `dano-${name}.png`) });
const simWait = async (s) => {
  const t0 = await gco(() => window.__gco.simTime());
  await until((a) => window.__gco.simTime() > a.t0 + a.s, { t0, s }, 240_000);
};
const hud = () =>
  gco(() => {
    const sp = document.querySelector(".speedo");
    const gas = sp.querySelector(".gas");
    const lat = sp.querySelector(".lataria");
    return { visible: !sp.classList.contains("hidden"), gas: gas.querySelector("b").style.width, low: gas.classList.contains("baixo"), lat: lat.querySelector("b").style.width, nivel: lat.dataset.nivel };
  });
const f1 = (n) => (typeof n === "number" ? n.toFixed(1) : String(n));

const URL = `http://localhost:${PORT}/?test=1&autostart=1&dynres=0&quality=low`;
await page.goto(URL);
// começa sem progresso salvo de outras rodadas
await gco(() => {
  localStorage.removeItem("gco.comercio");
  localStorage.removeItem("gco.progresso");
});
await page.reload();
await until(() => window.__gco?.state() === "playing" && window.__gco.cityReady(), null, 400_000);
await gco(() => {
  document.querySelector(".hint")?.classList.add("hidden");
  window.__gco.setHour(14);
  window.__gco.setMoney(2000);
});
check("cidade ligada", true);

// ---- 1. painel do carro: gasolina e lataria
const W = -Math.PI / 2; // de frente para −x, pela avenida
await gco((y) => window.__gco.teleport(150, 27.6, y), W);
await simWait(0.5);
const bId = await gco(() => window.__gco.spawnCar(0, 2, false)); // carro parado 4 m à frente
await gco((y) => window.__gco.teleport(172, 27.6, y), W);
await simWait(0.3);
const aId = await gco(() => window.__gco.spawnCar(1, 4, true));
const aModel = (await gco(() => window.__gco.car())).model;
await simWait(1);
let h = await hud();
check("painel do carro mostra gasolina e lataria cheias", h.visible && h.gas === "100%" && h.lat === "100%" && h.nivel === "ok", JSON.stringify(h));

// ---- 2. batida forte: os dois carros amassam
const b0 = await cond(bId);
await gco(() => window.__gco.pushCar(28));
const crashed = await ok(until((i) => window.__gco.carCond(i).health < 100, bId, 90_000));
await simWait(1.5);
let a = await cond(aId);
let b = await cond(bId);
h = await hud();
check(
  "batida a 100 km/h amassa os dois carros; o outro conta como estrago do jogador",
  crashed && a.health < 100 && b.health < 100 && b.byPlayer && parseFloat(h.lat) < 100,
  `meu ${aModel}: ${f1(a.health)} (${a.state}, tranco ${f1(a.lastImpact)} m/s) · outro: ${f1(b0.health)} → ${f1(b.health)} (${b.state}) · painel ${h.lat}`,
);
await shot("batida");

// ---- 3. fumaça: motor fraco, aviso e fumaça cinza
await gco(() => window.__gco.setCar({ health: 30 }));
let t = await toast();
const smoke = await ok(until(() => window.__gco.carFx().fumaca > 0, null, 60_000));
a = await cond(aId);
h = await hud();
check("lataria abaixo de 35: solta fumaça e avisa para ir à oficina", smoke && a.state === "fumaca" && /fumaça/.test(t) && /oficina/.test(t) && h.nivel === "ruim", `${a.state} · "${t}" · ${JSON.stringify(await fx())} · painel ${h.nivel}`);
await shot("fumaca");

// ---- 4. fogo: o motor morre, e depois de alguns segundos o carro explode com o jogador dentro
const tripBefore = await gco(() => window.__gco.lastTrip());
const blastsBefore = (await fx()).estouros;
await gco(() => window.__gco.setCar({ health: 0 }));
t = await toast();
const fire = await ok(until(() => window.__gco.carFx().fogo > 0, null, 60_000));
await shot("fogo");
a = await cond(aId);
// pegando fogo, acelerar não adianta
await page.keyboard.down("KeyW");
await simWait(1.5);
const kmhOnFire = (await gco(() => window.__gco.car()))?.kmh ?? 0;
await page.keyboard.up("KeyW");
check("lataria zerada: pega fogo, avisa e o motor não puxa mais", fire && a.state === "fogo" && /pegou fogo/.test(t) && Math.abs(kmhOnFire) < 8, `${a.state} · "${t}" · ${f1(kmhOnFire)} km/h acelerando · ${JSON.stringify(await fx())}`);
const blew = await ok(
  until(
    (before) => {
      const tr = window.__gco.lastTrip();
      return tr && tr !== before && JSON.stringify(tr) !== JSON.stringify(before) && tr.reason === "hospital";
    },
    tripBefore,
    300_000,
  ),
);
a = await cond(aId);
const fxAfter = await fx();
const trip = await gco(() => window.__gco.lastTrip());
check(
  "uns segundos pegando fogo e explode; quem ficou dentro vai para o hospital",
  blew && a.wrecked && a.state === "destruido" && a.present && fxAfter.estouros > blastsBefore,
  `${a.state}, ${a.present ? "ficou na rua" : "sumiu"} · ${trip?.name ?? "?"} · estouros ${blastsBefore} → ${fxAfter.estouros}`,
);
// carcaça: queimada, fumaça preta, sem "Entrar"
await until((tr) => {
  const p = window.__gco.player();
  return Math.hypot(p.x - tr.exit.x, p.z - tr.exit.z) < 3 && window.__gco.city().health === 100;
}, trip, 180_000).catch(() => null);
await gco((c) => window.__gco.teleport(c.x + 2.4, c.z + 2.4, Math.atan2(-2.4, -2.4)), a);
await simWait(1.5);
const prompt = await gco(() => document.querySelector(".prompt span")?.textContent ?? "");
const wreckFx = await fx();
check("carro queimado fica como cenário (sem entrar) e solta fumaça preta", !new RegExp(`Entrar no ${aModel}`).test(prompt) && wreckFx.preta > 0, `aviso: "${prompt}" · ${JSON.stringify(wreckFx)}`);
await gco((c) => window.__gco.photo([c.x + 7, c.y + 3.2, c.z + 6], [c.x, c.y + 0.6, c.z]), a);
await simWait(0.6);
await shot("carcaca");
await gco(() => window.__gco.photo(null));

// ---- 5. explosão fere quem está a pé perto
await gco((y) => window.__gco.teleport(100, 27.6, y), W);
await simWait(0.6);
const cId = await gco(() => window.__gco.spawnCar(2, 3, false)); // 4 m à frente
await simWait(0.4);
const hp0 = (await city()).health;
await gco((i) => window.__gco.explodeCar(i), cId);
await simWait(0.4);
const hp1 = (await city()).health;
check("explosão a 4 m fere quem está a pé (sem matar)", hp0 === 100 && hp1 < 70 && hp1 > 0, `vida ${hp0} → ${f1(hp1)}`);
await shot("explosao");

// ---- 6. tiros estragam o carro; com muitos (40), ele pega fogo e explode
await gco((y) => window.__gco.teleport(60, 27.6, y), W);
await simWait(0.6);
const dId = await gco(() => window.__gco.spawnCar(0, 5, false)); // em x = 56
await simWait(0.5);
const d0 = await cond(dId);
const me = await gco(() => window.__gco.player());
const shoot = (n) =>
  gco(
    (a) => {
      const out = [];
      for (let i = 0; i < a.n; i++) out.push(window.__gco.shootAt([a.me.x - 0.6, a.me.y + 1.3, a.me.z], [a.d.x, a.d.y + 0.7, a.d.z]).target);
      return out;
    },
    { n, me, d: d0 },
  );
await shoot(10);
await gco(() => window.__gco.clearWanted());
let dc = await cond(dId);
// v0.12.1: lataria mais forte, 2,5 pontos por bala (era 3,5) e fogo com 40 tiros (era 30)
check("10 tiros amassam a lataria (2,5 pontos cada) e contam como estrago do jogador", Math.abs(d0.health - dc.health - 25) < 0.5 && dc.byPlayer, `${f1(d0.health)} → ${f1(dc.health)} (${dc.state})`);
await shoot(29);
await gco(() => window.__gco.clearWanted());
const at39 = (await cond(dId)).state;
await shoot(1);
await gco(() => window.__gco.clearWanted());
dc = await cond(dId);
const shotFire = dc.state === "fogo";
// o jogador se afasta antes de explodir. Explode com 8 s de jogo pegando fogo;
// no CI lento isso chega a levar uns 4 min de relógio (a primeira explosão
// levou 211 s), então a espera é longa e o registro mostra quanto queimou.
await gco((y) => window.__gco.teleport(95, 27.6, y), W);
const tFire = await gco(() => window.__gco.simTime());
const shotBlew = await ok(until((i) => { const c = window.__gco.carCond(i); return !c || c.wrecked; }, dId, 600_000));
const dEnd = await cond(dId);
const burnt = await gco((t) => window.__gco.simTime() - t, tFire);
const cw = await city();
check("39 tiros ainda não; 40 tiros: pega fogo e explode (crime do jogador)", at39 !== "fogo" && shotFire && shotBlew && !!dEnd?.wrecked, `depois de 39 tiros: ${at39}; de 40: ${dc.state} · ${dEnd ? `queimou ${f1(dEnd.burning)} s de jogo, ${dEnd.state}` : "carro sumiu"} (${f1(burnt)} s de jogo esperando) · alerta ${cw.wanted}`);
await gco(() => window.__gco.clearWanted());

// ---- 7. tanque vazio: o motor morre e o carro anda só no embalo
// num trecho da rua sem carro parado na frente: os carros das partes 1 a 4
// (o amassado e a carcaça) ficam onde pararam, perto de x = 122–127 (v0.35.0:
// carro estacionado não desliza mais; antes eles saíam do caminho sozinhos)
const x7 = await gco((xs) => {
  const cars = window.__gco.cars();
  return xs.find((x) => !cars.some((c) => c.x > x - 36 && c.x < x + 3 && Math.abs(c.z - 27.6) < 4)) ?? xs[0];
}, [200, 230, 260, 132]);
await gco(([x, y]) => window.__gco.teleport(x, 27.6, y), [x7, W]);
await simWait(0.5);
const eId = await gco(() => window.__gco.spawnCar(1, 6, true));
await simWait(0.6);
await gco(() => window.__gco.setCar({ fuel: 0.0006 }));
await page.keyboard.down("KeyW");
const empty = await ok(until(() => window.__gco.carCond().fuel === 0, null, 60_000));
t = await toast();
const kmhAt = (await gco(() => window.__gco.car()))?.kmh ?? 0;
await simWait(3);
const kmhEmpty = (await gco(() => window.__gco.car()))?.kmh ?? 0;
await page.keyboard.up("KeyW");
h = await hud();
check(
  "tanque vazio: avisa, o motor morre (acelerando, o carro não ganha velocidade)",
  empty && /Acabou a gasolina/.test(t) && Math.abs(kmhEmpty) <= Math.abs(kmhAt) + 1 && h.gas === "0%" && h.low,
  `"${t}" · ${f1(kmhAt)} → ${f1(kmhEmpty)} km/h com o pé no acelerador · painel ${h.gas}${h.low ? " (piscando)" : ""} · rua em x = ${x7}`,
);

// ---- 8. posto: parado embaixo da cobertura, enche o tanque e cobra
const postos = await gco(() => window.__gco.postos());
const po = postos[0];
await gco(() => window.__gco.setCar({ fuel: 0.1 }));
const m0 = (await city()).money;
const c0 = await cond(eId);
await gco((p) => window.__gco.moveCar(p.cx, p.cz, Math.PI / 2), po);
const filled = await ok(until(() => {
  const c = window.__gco.carCond();
  return c && c.fuel > c.tank - 0.1;
}, null, 60_000));
const m1 = (await city()).money;
const c1 = await cond(eId);
t = await toast();
const want = Math.ceil((c0.tank - c0.fuel) * 6.2);
check(
  `posto (${po.name}): parado embaixo da cobertura, enche o tanque e cobra R$ 6,20 o litro`,
  filled && Math.abs(m0 - m1 - want) <= 1 && t.includes(po.name) && /tanque cheio/.test(t),
  `${f1(c0.fuel)} → ${f1(c1.fuel)} L de ${c1.tank} · R$ ${m0} → ${m1} (esperado −${want}) · "${t}"`,
);
await shot("posto");
// sem dinheiro: põe o que dá
await gco(() => window.__gco.moveCar(132, 27.6, -Math.PI / 2));
await simWait(0.5);
await gco(() => {
  window.__gco.setCar({ fuel: 0.2 });
  window.__gco.setMoney(31);
});
await gco((p) => window.__gco.moveCar(p.cx, p.cz, Math.PI / 2), po);
await until(() => window.__gco.city().money < 31, null, 60_000).catch(() => null);
const c2 = await cond(eId);
const m2 = (await city()).money;
t = await toast();
check("com pouco dinheiro, põe o que dá e não cobra a mais", m2 >= 0 && m2 < 31 && c2.fuel < c2.tank - 1 && /dinheiro só deu/.test(t), `R$ 31 → ${m2} · ${f1(c2.fuel)} L · "${t}"`);
await gco(() => window.__gco.setMoney(2000));
await gco(() => window.__gco.exitCar());
await simWait(1);

// ---- 9. oficina: conserta o carro estragado no elevador
const places = await gco(() => window.__gco.places());
const shop = places.find((p) => p.kind === "oficina");
const outside = async (p, dist = 2.2) => {
  const dx = p.center.x - p.door.x;
  const dz = p.center.z - p.door.z;
  const L = Math.hypot(dx, dz);
  await gco(([x, z, y]) => window.__gco.teleport(x, z, y), [p.door.x - (dx / L) * (dist - 1.2), p.door.z - (dz / L) * (dist - 1.2), Math.atan2(dx / L, dz / L)]);
};
await outside(shop, 0.2);
await simWait(0.3);
const fId = await gco(() => window.__gco.spawnCar(0, 0, false));
await simWait(0.6);
await gco((i) => window.__gco.setCar({ id: i, health: 40 }), fId);
const s = shop.service;
await gco(([x, z, y]) => window.__gco.teleport(x, z, y), [s.x, s.z, Math.atan2(shop.center.x - s.x, shop.center.z - s.z)]);
const fixPrompt = await ok(until(() => /Consertar/.test(document.querySelector(".prompt span")?.textContent ?? ""), null, 30_000));
const pr = await gco(() => document.querySelector(".prompt span")?.textContent ?? "");
const mf0 = (await city()).money;
await page.keyboard.press("KeyE");
await simWait(0.5);
const mf1 = (await city()).money;
const fc = await cond(fId);
t = await toast();
const paintNext = await ok(until(() => /Pintar/.test(document.querySelector(".prompt span")?.textContent ?? ""), null, 15_000));
check(
  "oficina: carro amassado no elevador, o balcão oferece conserto (R$ 4 por ponto) e conserta",
  fixPrompt && /R\$ 240/.test(pr) && mf0 - mf1 === 240 && fc.health === 100 && fc.state === "inteiro" && /consertado/.test(t) && paintNext,
  `"${pr}" · R$ ${mf0} → ${mf1} · lataria ${fc.health} (${fc.state}) · "${t}" · depois: ${paintNext ? "Pintar" : "?"}`,
);
await shot("oficina");

// ---- 10. viatura pegando fogo: os policiais largam; carro do trânsito pegando fogo: o motorista larga
await gco((y) => window.__gco.teleport(125, 27.6, y), W);
await simWait(0.5);
await gco(() => window.__gco.setWanted(2));
await gco(() => {
  const p = window.__gco.player();
  window.__gco.policeAt(p.x - 40, p.z, Math.PI / 2);
});
const gotCop = await ok(until(() => window.__gco.police().length > 0, null, 60_000));
const cop = (await gco(() => window.__gco.police()))[0];
if (cop) await gco((i) => window.__gco.setCar({ id: i, health: 0 }), cop.id);
await simWait(1);
const copAfter = cop ? await cond(cop.id) : null;
const copIds = (await gco(() => window.__gco.police())).map((c) => c.id);
check("viatura pegando fogo sai da perseguição e fica parada na rua", gotCop && !!copAfter && copAfter.present && copAfter.state === "fogo" && !copIds.includes(cop.id), cop ? `${copAfter?.state} · ${copAfter?.present ? "na rua" : "sumiu"} · viaturas ativas: ${copIds.length}` : "nenhuma viatura apareceu");
await gco(() => window.__gco.clearWanted());
const traffic = await ok(until(() => window.__gco.trafficCars().length > 0, null, 120_000));
// um carro andando (para ver que ele segue no embalo)
const tc = (await gco(() => window.__gco.trafficCars())).sort((p, q) => Math.abs(q.speed) - Math.abs(p.speed))[0];
const tcSpeed = tc?.speed ?? 0;
if (tc) await gco((i) => window.__gco.setCar({ id: i, health: 0 }), tc.id);
await simWait(0.3);
const tcIds = (await gco(() => window.__gco.trafficCars())).map((c) => c.id);
const tcAfter = tc ? await cond(tc.id) : null;
check(
  "carro do trânsito pegando fogo: o motorista larga o carro, que segue no embalo",
  traffic && !!tcAfter && !tcIds.includes(tc.id) && !tcAfter.ai && tcAfter.present && tcAfter.state === "fogo" && (Math.abs(tcSpeed) < 2 || Math.abs(tcAfter.speed) > 0.5),
  tc ? `${tcAfter?.state} · ${tcAfter?.ai ? "ainda na IA" : "IA largou"} · ${f1(tcSpeed)} → ${f1(tcAfter?.speed)} m/s` : "sem trânsito",
);

// ---- 11. posto no mapa grande (o mais perto: o mapa abre em volta do jogador)
const pl = await gco(() => window.__gco.player());
const near = [...postos].sort((p, q) => Math.hypot(p.cx - pl.x, p.cz - pl.z) - Math.hypot(q.cx - pl.x, q.cz - pl.z))[0];
await page.keyboard.press("KeyM");
const opened = await ok(until(() => window.__gco.state() === "paused" && !document.querySelector("#mapa").classList.contains("hidden"), null, 30_000));
const legend = await gco(() => document.querySelector("#mapa .mapa-legenda").textContent);
await page.waitForTimeout(600);
const pix = await gco(
  (a) => {
    const cv = document.querySelector("#mapa canvas");
    const r = cv.getBoundingClientRect();
    const sp = window.__gcoMap.toScreen(a.x, a.z);
    const k = cv.width / r.width;
    const cx = Math.round((sp.x - r.left) * k);
    const cy = Math.round((sp.y - r.top) * k);
    const R = Math.round(12 * k);
    const d = cv.getContext("2d").getImageData(cx - R, cy - R, 2 * R, 2 * R).data;
    let n = 0;
    for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - 155) < 40 && Math.abs(d[i + 1] - 225) < 40 && Math.abs(d[i + 2] - 93) < 40) n++;
    return n;
  },
  { x: near.cx, z: near.cz },
);
check("postos no mapa grande (C verde) e na legenda", opened && /Posto/.test(legend) && pix > 10, `${pix} pixels verdes no ${near.name} · ${postos.length} postos`);
await shot("mapa");
await page.keyboard.press("Escape");

// ---- 12. garagem lembra a gasolina e a lataria (recarregando a página)
const garage = places.find((p) => p.kind === "garagem");
await outside(garage, 0.2);
await simWait(0.3);
const gId = await gco(() => {
  const id = window.__gco.spawnCar(2, 5, false);
  window.__gco.setCar({ id, health: 52, fuel: 0.3 });
  return id;
});
const stored = await ok(until((pid) => !!window.__gco.commerce().garages[pid], garage.id, 60_000));
await simWait(1);
await page.reload();
await until(() => window.__gco?.state() === "playing" && window.__gco.cityReady(), null, 400_000);
const gBack = await gco((pid) => {
  const id = window.__gco.garageCar(pid);
  return id ? window.__gco.carCond(id) : null;
}, garage.id);
check(
  "garagem: o carro guardado volta com a mesma gasolina e lataria",
  stored && !!gBack && Math.abs(gBack.health - 52) < 1 && Math.abs(gBack.fuel / gBack.tank - 0.3) < 0.02 && gBack.state === "amassado",
  gBack ? `lataria ${f1(gBack.health)} (${gBack.state}), gasolina ${f1(gBack.fuel)} de ${gBack.tank} L · antes ${gId}` : "não voltou",
);

check("sem erros no console", errors.length === 0, errors.slice(0, 3).join(" | "));

await browser.close();
server.close();
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} verificações passaram`);
process.exit(failed.length ? 1 : 0);
