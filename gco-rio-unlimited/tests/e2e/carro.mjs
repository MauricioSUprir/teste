// Roubo de carro na rua (v0.37.0), de ponta a ponta: um ladrão armado rende
// o motorista de um carro do trânsito, tira ele do carro e foge dirigindo.
//  1. O carro para, o ladrão anda até a porta, saca a arma e aponta; o
//     motorista desce e o ladrão sai dirigindo (aviso e marca no minimapa).
//  2. Parado na frente do carro roubado, o carro para e o botão de usar vira
//     "Tirar o ladrão": ele desce e foge a pé (não é crime); levar o carro de
//     volta até o dono dá a recompensa e o carro volta para o trânsito.
//  3. O carro roubado estraga (fumaça): o ladrão larga o carro e foge a pé; o
//     jogador vai para longe e o dono desiste de esperar.
//  3b. Tiro no ladrão entrando, com o motorista já fora: o carro fica do lado
//     do dono, que pega de volta sem recompensa (só quem leva o carro ganha).
//  4. Atirar no ladrão enquanto ele aponta para o motorista é defesa (sem
//     alerta); o motorista ainda dentro segue viagem.
//  5. Sem ninguém atrás, o ladrão escapa com o carro.
// Uso: npm run build && node tests/e2e/carro.mjs
import { chromium } from "playwright";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(process.env.DIST ?? "dist");
const OUT = path.resolve("tests/e2e/output");
const PORT = Number(process.env.GCO_PORT ?? 4397);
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
const page = await browser.newPage({ viewport: { width: 640, height: 360 }, deviceScaleFactor: 1 });
page.setDefaultTimeout(120_000); // CI lento: clique e espera com folga
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => {
  if (m.type() === "error" && !/getBoundingBoxRenderer|getOutlineRenderer/.test(m.text())) errors.push(m.text());
});
const until = (fn, arg, timeout = 240_000) => page.waitForFunction(fn, arg, { timeout, polling: 200 });
const ok = (p) => p.then(() => true, () => false);
const gco = (fn, arg) => page.evaluate(fn, arg);
const street = () => gco(() => window.__gco.street());
const jack = async () => (await street())?.carjack ?? null;
const simNow = () => gco(() => window.__gco.simTime());
const simWait = async (s) => {
  const t0 = await simNow();
  await until((a) => window.__gco.simTime() > a.t0 + a.s, { t0, s }, 300_000);
};
const shot = (name) => page.screenshot({ path: path.join(OUT, `carro-${name}.png`), timeout: 120_000 }).catch(() => null);
const person = (id) => gco((i) => window.__gco.people().find((p) => p.id === i) ?? null, id);
const city = () => gco(() => window.__gco.city());
const car = (id) => gco((i) => window.__gco.vehicle(i), id);
const inTraffic = (id) => gco((i) => window.__gco.trafficCars().some((c) => c.id === i), id);
const logT = async () => (await street())?.log.at(-1)?.t ?? 0;
/** Espera o acontecimento `event` do roubo de carro depois de `after` (tempo de jogo, com teto de relógio). */
const sawLog = (event, after, timeout = 300_000) =>
  ok(until((a) => (window.__gco.street()?.log ?? []).some((l) => l.kind === "carro" && l.event === a.event && l.t >= a.after), { event, after }, timeout));
const sawToast = (re, timeout = 60_000) => ok(until((s) => window.__toasts.some((t) => new RegExp(s).test(t)), re.source, timeout));
const f1 = (n) => (typeof n === "number" ? n.toFixed(1) : String(n));
const SPOT = [-10, 34, Math.PI / 2];

await page.goto(`http://localhost:${PORT}/?test=1&autostart=1&dynres=0&quality=low`);
await until(() => window.__gco?.state() === "playing" && window.__gco.cityReady(), null, 400_000);
await gco(() => {
  document.querySelector(".hint")?.classList.add("hidden");
  window.__gco.setHour(14);
  window.__toasts = [];
  window.__gco.onToast((t) => window.__toasts.push(t));
});
check("personagens carregados e cidade ligada", true);

/** Começa o roubo de carro com o jogador parado na avenida (espera ter um carro do trânsito a 18–60 m). */
const begin = async () => {
  await gco(() => window.__gco.streetClear());
  await gco(([x, z, y]) => window.__gco.teleport(x, z, y), SPOT);
  await gco(() => {
    window.__gco.setHealth(100);
    window.__gco.clearWanted();
  });
  await simWait(2);
  const t0 = Date.now();
  while (Date.now() - t0 < 300_000) {
    const t = await logT();
    if (await gco(() => window.__gco.streetStart("carro"))) return { t, j: await jack() };
    // o trânsito nasce a 60–150 m e o jogador está parado: vai para a calçada,
    // 28 m atrás de um carro do trânsito, e tenta de novo na mesma hora
    const started = await gco(() => {
      const g = window.__gco;
      const p = g.player();
      const cars = g.trafficCars().filter((c) => !c.moto && !c.police && !c.goal && Math.abs(c.y - p.y) < 6);
      const c = cars.sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0];
      if (!c) return false;
      const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw);
      g.teleport(c.x + Math.cos(c.yaw) * 7 - fx * 28, c.z - Math.sin(c.yaw) * 7 - fz * 28, c.yaw);
      return g.streetStart("carro");
    });
    if (started) return { t, j: await jack() };
    await simWait(1.5);
  }
  return null;
};

// ---- 1. rende o motorista e sai dirigindo ----
const s1 = await begin();
check("começa: um carro do trânsito perto para e o ladrão vem até ele", !!s1?.j && s1.j.phase === "chegando" && (s1.j.carState === "chegou" || s1.j.carState === "indo"), s1 ? `${s1.j.car} (${s1.j.carId}), fase ${s1.j.phase}, carro ${s1.j.carState}` : "não começou");
const carId = s1?.j?.carId;
const rendeu = await sawLog("rendeu", s1?.t ?? 0);
await simWait(0.6);
const j1 = await jack();
const thief1 = j1?.thief ? await person(j1.thief) : null;
const c1 = carId ? await car(carId) : null;
check(
  "na porta: saca a arma e aponta para o motorista (corpo e braços), com o carro parado",
  rendeu && j1?.phase === "rendendo" && j1.gun && thief1?.base === "Pistol_Idle_Loop" && thief1?.upper === "Pistol_Aim_Neutral" && Math.abs(c1?.speed ?? 9) < 0.5,
  `fase ${j1?.phase}, arma ${j1?.gun}, corpo ${thief1?.base}/${thief1?.upper}, carro ${f1(c1?.speed)} m/s`,
);
check("aviso de roubo de carro com o nome do carro", await sawToast(/^Roubo de carro! Um ladrão armado está rendendo o motorista do /), "");
await shot("1-rendendo");
const desceu = await sawLog("desceu", s1?.t ?? 0);
const j1b = await jack();
const owner = j1b?.owner ? await person(j1b.owner) : null;
check("o motorista desce do carro", desceu && !!owner && owner.alive, owner ? `dono ${owner.id} a ${f1(Math.hypot(owner.x - c1.x, owner.z - c1.z))} m do carro` : "sem dono");
const levou = await sawLog("levou", s1?.t ?? 0);
await simWait(2);
const j1c = await jack();
const c1b = carId ? await car(carId) : null;
const moved = c1 && c1b ? Math.hypot(c1b.x - c1.x, c1b.z - c1.z) : 0;
check("o ladrão entra e sai dirigindo o carro", levou && j1c?.phase === "fugindo" && j1c.thief === null && j1c.carState === "indo" && moved > 2, `fase ${j1c?.phase}, andou ${f1(moved)} m, carro ${j1c?.carState}`);
check("o carro roubado aparece no minimapa", ((await street())?.markers ?? []).some((m) => c1b && Math.hypot(m.x - c1b.x, m.z - c1b.z) < 8));
check("aviso: fugiu com o carro, bata nele para ele largar", await sawToast(/^O ladrão fugiu com o .*Bata no carro/));
check("ser testemunha do roubo não dá alerta", (await city()).wanted === 0);

// ---- 2. parar o carro roubado e tirar o ladrão; devolver ao dono ----
/** Fica parado na frente do carro, no caminho dele, até ele parar perto (o trânsito freia para quem está na frente). */
const blockCar = async (id) => {
  for (let tries = 0; tries < 6; tries++) {
    const v = await car(id);
    if (!v) return false;
    const fx = Math.sin(v.yaw);
    const fz = Math.cos(v.yaw);
    const d = 9 + Math.max(0, v.speed) * 1.2;
    await gco((a) => window.__gco.teleport(a.x, a.z, a.yaw), { x: v.x + fx * d, z: v.z + fz * d, yaw: v.yaw + Math.PI });
    const stopped = await ok(
      until(
        (i) => {
          const c = window.__gco.vehicle(i);
          const p = window.__gco.player();
          return !!c && Math.abs(c.speed) < 0.5 && Math.hypot(c.x - p.x, c.z - p.z) < 4.6;
        },
        id,
        90_000,
      ),
    );
    if (stopped) {
      // o trânsito para com o meio do carro a uns 3,8 m de quem está na frente; o
      // botão de usar pega a 3,4 m: chega na quina da frente, ainda no caminho dele
      const c = await car(id);
      const cx = Math.sin(c.yaw);
      const cz = Math.cos(c.yaw);
      await gco((a) => window.__gco.teleport(a.x, a.z, a.yaw), { x: c.x + cx * 2.7 + Math.cos(c.yaw) * 1.1, z: c.z + cz * 2.7 - Math.sin(c.yaw) * 1.1, yaw: c.yaw + Math.PI });
      return true;
    }
  }
  return false;
};
const blocked = carId ? await blockCar(carId) : false;
await simWait(0.5);
const prompt2 = await gco(() => window.__gco.usePrompt());
check("na frente do carro roubado, o carro para e o botão vira 'Tirar o ladrão'", blocked && /^Tirar o ladrão do /.test(prompt2 ?? ""), `${prompt2}`);
const t2 = await logT();
const used = await gco(() => window.__gco.use());
const largou2 = await sawLog("largou", t2, 60_000);
await simWait(1.5);
const j2 = await jack();
const thief2 = j2?.thief ? await person(j2.thief) : null;
const c2 = carId ? await car(carId) : null;
check("tirar o ladrão: ele desce e foge a pé, e o jogador fica com o carro", largou2 && /^Você tirou o ladrão do /.test(used ?? "") && !!thief2 && thief2.alive && thief2.state === "fugir" && c2?.driven === true, `${used}; ladrão ${thief2?.state}; dirigindo ${c2?.driven}`);
check("tirar o ladrão do carro roubado não é crime", (await city()).wanted === 0, `alerta ${(await city()).wanted}`);
check("aviso: leve o carro de volta ao dono", await sawToast(/^O ladrão largou o .*Leve o carro de volta/));
const own2 = j2?.owner ? await person(j2.owner) : null;
check("o dono espera no lugar (marcado no minimapa)", !!own2 && ((await street())?.markers ?? []).some((m) => Math.hypot(m.x - own2.x, m.z - own2.z) < 1), own2 && c2 ? `dono a ${f1(Math.hypot(own2.x - c2.x, own2.z - c2.z))} m` : "sem dono");
await shot("2-dono-esperando");
const money2 = (await city()).money;
const reward = j2?.reward ?? 0;
// leva o carro até o lado do dono e para
if (own2 && c2) {
  await gco((a) => window.__gco.moveCar(a.x, a.z, a.yaw), { x: own2.x + 4, z: own2.z, yaw: c2.yaw });
  await gco(() => window.__gco.pushCar(0));
}
const devolveu = await sawLog("devolveu", t2, 60_000);
await simWait(1);
const c2b = carId ? await car(carId) : null;
const money2b = (await city()).money;
check("devolver: o dono pega o carro de volta e paga a recompensa", devolveu && money2b - money2 === reward && reward >= 120 && reward <= 350, `R$ ${money2} → ${money2b} (recompensa R$ ${reward})`);
check("o jogador desce e o carro volta para o trânsito com o dono", c2b?.driven === false && (await inTraffic(carId)) && (await jack()) === null, `dirigindo ${c2b?.driven}, no trânsito ${await inTraffic(carId)}`);
check("aviso da recompensa", await sawToast(new RegExp(`^O dono pegou o .* de volta: R\\$ ${reward} de recompensa`)));

// ---- 3. o carro estraga: larga e foge; o dono desiste ----
const s3 = await begin();
const car3 = s3?.j?.carId;
const levou3 = await sawLog("levou", s3?.t ?? 0);
// longe do dono (do lado dele, o dono pegaria o carro largado na hora)
await ok(until(() => (window.__gco.street()?.carjack?.carToOwner ?? 0) > 20, null, 90_000));
await gco((i) => window.__gco.setCar({ id: i, health: 20 }), car3);
const largou3 = await sawLog("largou", s3?.t ?? 0, 60_000);
await simWait(2);
const j3 = await jack();
const c3 = car3 ? await car(car3) : null;
const thief3 = j3?.thief ? await person(j3.thief) : null;
check("carro estragado (fumaça): o ladrão larga e foge a pé", levou3 && largou3 && !!thief3 && thief3.state === "fugir", `ladrão ${thief3?.state}`);
// (parado e longe de quem dirige, o carro volta a ficar estacionado, sem física, como todo carro parado)
check("o carro fica parado, fora do trânsito (dá para entrar)", !!c3 && !c3.driven && !(await inTraffic(car3)) && Math.abs(c3.speed) < 1, `${f1(c3?.speed)} m/s, no trânsito ${await inTraffic(car3)}`);
const t3 = await logT();
await gco(() => window.__gco.teleport(-10 + 400, 34, Math.PI / 2));
const foi3 = await sawLog("dono-foi", t3, 120_000);
check("o jogador vai para longe e o dono desiste de esperar", foi3 && (await jack()) === null);

// ---- 3b. tiro no ladrão entrando, com o motorista já fora: o dono pega o carro de volta, sem recompensa ----
const s6 = await begin();
const money6 = (await city()).money;
const t6 = s6?.t ?? 0;
// enquanto ele entra: o jogador na diagonal da porta, com a linha livre até ele (o tiro não passa pelo carro), atira
// no peito; repete a cada 0,25 s se errar, até ele sair da fase "entrando"
const shot6 = await ok(
  page.waitForFunction(
    () => {
      const g = window.__gco;
      const w = (window.__shot6 ??= { n: 0, at: 0 });
      const j = g.street()?.carjack;
      if (!j || j.phase !== "entrando" || !j.thief) return w.n > 0;
      const now = performance.now();
      if (w.n >= 4 || now - w.at < 250) return false;
      const t = g.people().find((p) => p.id === j.thief);
      const v = g.vehicle(j.carId);
      if (!t || !v) return false;
      const sx = Math.cos(v.yaw);
      const sz = -Math.sin(v.yaw);
      const fx = Math.sin(v.yaw);
      const fz = Math.cos(v.yaw);
      const tgt = { x: t.x, y: t.y + 1.2, z: t.z };
      for (const [a, b] of [[4, 4], [5, 2.5], [2.5, 5], [6, 0.5], [3, 6.5]]) {
        const px = t.x + sx * a + fx * b;
        const pz = t.z + sz * a + fz * b;
        if (!g.lineClear({ x: px, y: t.y + 1.4, z: pz }, tgt)) continue;
        g.teleport(px, pz, Math.atan2(t.x - px, t.z - pz));
        const p = g.player();
        g.shootAt([p.x, p.y + 1.4, p.z], [tgt.x, tgt.y, tgt.z]);
        w.n++;
        w.at = now;
        return false;
      }
      return false;
    },
    null,
    { polling: "raf", timeout: 300_000 },
  ),
);
const shots6 = await gco(() => window.__shot6?.n ?? 0);
const stop6 = (await sawLog("desistiu", t6, 20_000)) || (await sawLog("morto", t6, 5_000));
const pegou6 = await sawLog("pegou", t6, 30_000);
await simWait(1);
check(
  "tiro no ladrão entrando: o dono, do lado, pega o carro de volta sem recompensa e sem alerta",
  shot6 && stop6 && pegou6 && (await city()).money === money6 && (await city()).wanted === 0 && (await jack()) === null,
  `tiro ${shot6} (${shots6}), parou ${stop6}, pegou ${pegou6}, R$ ${money6} → ${(await city()).money}, alerta ${(await city()).wanted}`,
);
check("aviso: o dono pegou o carro de volta (sem recompensa)", await sawToast(/^O dono pegou o .* de volta$/));

// ---- 4. defesa: atirar no ladrão rendendo o motorista ----
const s4 = await begin();
const car4 = s4?.j?.carId;
const rendeu4 = await sawLog("rendeu", s4?.t ?? 0);
const j4 = await jack();
let fired = 0;
const t4 = await logT();
for (let i = 0; i < 6; i++) {
  // no mesmo quadro: o jogador na diagonal da frente da porta, com a linha livre até o ladrão, e atira no peito
  const r = await gco(() => {
    const g = window.__gco;
    const j = g.street()?.carjack;
    if (!j || j.phase !== "rendendo" || !j.thief) return null;
    const t = g.people().find((p) => p.id === j.thief);
    const v = g.vehicle(j.carId);
    if (!t || !v) return null;
    const sx = Math.cos(v.yaw);
    const sz = -Math.sin(v.yaw);
    const fx = Math.sin(v.yaw);
    const fz = Math.cos(v.yaw);
    const tgt = { x: t.x, y: t.y + 1.2, z: t.z };
    for (const [a, b] of [[4, 4], [5, 2.5], [2.5, 5], [6, 0.5], [3, 6.5]]) {
      const px = t.x + sx * a + fx * b;
      const pz = t.z + sz * a + fz * b;
      if (!g.lineClear({ x: px, y: t.y + 1.4, z: pz }, tgt)) continue;
      g.teleport(px, pz, Math.atan2(t.x - px, t.z - pz));
      const p = g.player();
      g.shootAt([p.x, p.y + 1.4, p.z], [tgt.x, tgt.y, tgt.z]);
      return true;
    }
    return false;
  });
  if (r === null) break;
  if (r) fired++;
  await simWait(0.3);
}
const ended4 = (await sawLog("desistiu", t4, 30_000)) || (await sawLog("morto", t4, 5_000));
await simWait(1);
check("atirar no ladrão que aponta para o motorista é defesa (sem alerta)", rendeu4 && fired > 0 && ended4 && (await city()).wanted === 0, `${fired} tiros, alerta ${(await city()).wanted}, fase ${j4?.phase}`);
check("o motorista, ainda dentro, segue viagem no trânsito", !!car4 && (await inTraffic(car4)) && (await jack()) === null);

// ---- 5. sem ninguém atrás, ele escapa ----
const s5 = await begin();
const car5 = s5?.j?.carId;
const levou5 = await sawLog("levou", s5?.t ?? 0);
await simWait(1);
const c5 = car5 ? await car(car5) : null;
const t5 = await logT();
// o jogador fica para trás, longe
if (c5) await gco((a) => window.__gco.teleport(a.x, a.z, Math.PI / 2), { x: c5.x + 300, z: c5.z });
const escapou5 = await sawLog("escapou", t5, 60_000);
check("sem ninguém atrás, o ladrão escapa com o carro", levou5 && escapou5 && (await jack()) === null, `começou ${!!s5}, levou ${levou5}, escapou ${escapou5}`);
check("aviso: sumiu com o carro", await sawToast(/^O ladrão sumiu com o /));

check("sem erros no console", errors.length === 0, errors.slice(0, 3).join(" | "));
await browser.close();
server.close();
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} verificações passaram`);
process.exit(failed.length ? 1 : 0);
