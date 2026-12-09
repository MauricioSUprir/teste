// Fotos do capítulo 2 (v0.27.0): a escolta do caminhão, a entrega na borracharia,
// a perseguição de lancha, o pátio do depósito, o Moreira no píer e o sítio.
import { chromium } from "playwright";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
const ROOT = path.resolve(process.env.DIST ?? "dist");
const OUT = process.env.GCO_OUT;
fs.mkdirSync(OUT, { recursive: true });
const PORT = Number(process.env.PORT ?? 4395);
const ONLY = (process.env.ONLY ?? "").split(",").filter(Boolean);
const want = (n) => !ONLY.length || ONLY.includes(n);
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".wasm": "application/wasm", ".svg": "image/svg+xml", ".webp": "image/webp", ".glb": "model/gltf-binary", ".json": "application/json", ".woff2": "font/woff2", ".png": "image/png", ".jpg": "image/jpeg", ".ktx2": "image/ktx2", ".mp4": "video/mp4", ".webm": "video/webm" };
const server = http
  .createServer((req, res) => {
    const file = path.join(ROOT, (req.url ?? "/").split("?")[0] === "/" ? "index.html" : decodeURIComponent((req.url ?? "/").split("?")[0]));
    fs.readFile(file, (err, data) => (err ? res.writeHead(404).end() : (res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] ?? "application/octet-stream" }), res.end(data))));
  })
  .listen(PORT);
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
page.on("pageerror", (e) => console.log("ERRO:", e.message));
await page.goto(`http://localhost:${PORT}/?test=1&autostart=1&dynres=0&quality=${process.env.Q ?? "high"}&hora=11`);
await page.evaluate(() => {
  for (const k of ["gco.historia", "gco.progresso", "gco.comercio"]) localStorage.removeItem(k);
});
await page.reload();
await page.waitForFunction(() => window.__gco?.state() === "playing" && window.__gco.cityReady() && window.__gco.player().grounded, null, { timeout: 900_000 });
const gco = (fn, arg) => page.evaluate(fn, arg);
const until = (fn, arg, timeout = 300_000) => page.waitForFunction(fn, arg, { timeout, polling: 250 });
const ok = (p) => p.then(() => true, () => false);
const st = () => gco(() => window.__gco.story());
const tp = (x, z, yaw) => gco(([a, b, y]) => window.__gco.teleport(a, b, y), [x, z, yaw]);
const simWait = async (s) => {
  const t0 = await gco(() => window.__gco.simTime());
  await until((a) => window.__gco.simTime() > a.t0 + a.s, { t0, s }, 900_000);
};
const snap = async (n) => {
  await page.screenshot({ path: path.join(OUT, n + ".jpg"), quality: 84, timeout: 300_000 });
  console.log("captura:", n);
};
const hud = (on) =>
  gco((v) => {
    document.querySelector("#hud")?.classList.toggle("hidden", !v);
    document.querySelector(".hint")?.classList.add("hidden");
  }, on);
const keep = () => gco(() => window.__gco.setHealth(100));
const photo = async (pos, target, settle = 2500) => {
  await gco(([p, t]) => window.__gco.photo(p, t, true), [pos, target]);
  await page.waitForTimeout(settle);
};
const skipTalk = async () => {
  await gco(() => window.__gco.storySkip());
  await until(() => !window.__gco.story().talk, null, 60_000).catch(() => null);
};
const step = (id, i, timeout = 300_000) => ok(until(([m, k]) => window.__gco.story().active === m && window.__gco.story().step === k, [id, i], timeout));
const group = async (id) => (await st()).groups.find((g) => g.id === id) ?? null;
const groupUp = (id, n) => ok(until(([gid, k]) => (window.__gco.story().groups.find((g) => g.id === gid)?.members ?? []).filter((m) => m.alive && !m.gone).length >= k, [id, n]));
const killGroup = async (id) => {
  const g = await group(id);
  for (const m of g?.members ?? []) if (m.alive && !m.gone) await gco((pid) => window.__gco.hurtPerson(pid, 999), m.id);
};
const begin = async (id) => {
  await gco((m) => window.__gco.storyStart(m), id);
  await until((m) => window.__gco.story().active === m, id, 60_000).catch(() => null);
  await skipTalk();
};
const CH1 = ["primeiro-dia", "desmanche", "entrega-no-morro", "taxa-de-protecao", "primeiro-assalto"];
await gco(() => {
  window.__gco.setWeather("limpo");
  window.__gco.setHour(15.5);
});
await gco((ids) => window.__gco.storyDone(ids), CH1);
await hud(false);

// 1. a escolta armada em volta do caminhão baú, no acostamento da via expressa
if (want("1")) {
  await begin("carga-na-serra");
  await step("carga-na-serra", 1);
  const yawT = 1.261;
  const T = { x: -696.4, z: 744.9 };
  await tp(T.x - Math.sin(yawT) * 30, T.z - Math.cos(yawT) * 30, yawT);
  await step("carga-na-serra", 2);
  await groupUp("escolta", 3);
  await keep();
  // do lado da pista, um pouco alto, olhando o caminhão e os três
  const sx = Math.cos(yawT);
  const sz = -Math.sin(yawT);
  await photo([T.x - sx * 13 - Math.sin(yawT) * 11, 0, T.z - sz * 13 - Math.cos(yawT) * 11], [T.x, 0, T.z], 600);
  const y = await gco(([x, z]) => window.__gco.groundAt?.(x, z) ?? null, [T.x, T.z]);
  const gy = typeof y === "number" ? y : (await gco(() => window.__gco.player())).y;
  await photo([T.x - sx * 13 - Math.sin(yawT) * 11, gy + 4.2, T.z - sz * 13 - Math.cos(yawT) * 11], [T.x, gy + 1.4, T.z], 2500);
  await keep();
  await snap("1-escolta");
  await gco(() => window.__gco.photo(null));
  await killGroup("escolta");
  await step("carga-na-serra", 3);
  // 2. o caminhão entregue na frente da borracharia
  await gco(() => window.__gco.storyAbort());
}
if (want("2")) {
  // (o caminhão de lado na frente da borracharia, com o Vando)
  await gco((ids) => window.__gco.storyDone(ids), CH1);
  await begin("carga-na-serra");
  await step("carga-na-serra", 1);
  await tp(-696.4 - Math.sin(1.261) * 18, 744.9 - Math.cos(1.261) * 18, 1.261);
  await step("carga-na-serra", 2);
  await groupUp("escolta", 3);
  await killGroup("escolta");
  await step("carga-na-serra", 3);
  let boarded = false;
  for (const a of [Math.PI / 2, -Math.PI / 2, 0, Math.PI]) {
    const b = (await st()).cars.find((c) => c.id === "bau");
    const ang = 1.261 + a;
    await tp(b.x + Math.sin(ang) * 2.6, b.z + Math.cos(ang) * 2.6, ang + Math.PI);
    if (await ok(until((id) => window.__gco.focus() === `carro-${id}`, b.car, 8_000))) {
      await page.keyboard.press("KeyE");
      boarded = await ok(until(() => !!window.__gco.car(), null, 20_000));
      if (boarded) break;
    }
  }
  await step("carga-na-serra", 4);
  await gco(() => window.__gco.clearWanted());
  await until(() => !!window.__gco.story().target, null, 60_000).catch(() => null);
  const s = await st();
  const v = s.contacts.find((c) => c.id === "vando");
  await gco(([x, z, y]) => window.__gco.moveCar(x, z, y), [s.target.x, s.target.z, v.yaw + Math.PI / 2]);
  await simWait(2);
  const c = await gco(() => window.__gco.car());
  const fx = Math.sin(v.yaw);
  const fz = Math.cos(v.yaw);
  // da rua, olhando o caminhão parado e a borracharia atrás
  await photo([c.x + fx * 13 + Math.cos(v.yaw) * 6, c.y + 3.2, c.z + fz * 13 - Math.sin(v.yaw) * 6], [c.x - fx * 3, c.y + 1.5, c.z - fz * 3], 3000);
  await snap("2-entrega");
  await gco(() => window.__gco.photo(null));
  await page.keyboard.press("KeyE");
  await until(() => !window.__gco.car(), null, 20_000).catch(() => null);
  await step("carga-na-serra", 6);
  await skipTalk();
  await until(() => window.__gco.story().done.includes("carga-na-serra"), null, 60_000).catch(() => null);
}

// 3. a perseguição de lancha em mar aberto
if (want("3")) {
  await gco((ids) => window.__gco.storyDone(ids), [...CH1, "carga-na-serra"]);
  await begin("mare-cheia");
  await step("mare-cheia", 1);
  await tp(-436, -80, Math.PI);
  await step("mare-cheia", 2);
  await until(() => window.__gco.story().boats.some((b) => b.id === "arraia"), null, 60_000).catch(() => null);
  const ar = (await st()).boats.find((b) => b.id === "arraia");
  const arB = await gco((id) => window.__gco.boats().find((q) => q.id === id), ar.boat);
  await tp(arB.x + 2.5, arB.z + 4, Math.PI);
  await until((id) => window.__gco.focus() === id, ar.boat, 30_000).catch(() => null);
  await page.keyboard.press("KeyE");
  await step("mare-cheia", 3, 60_000);
  await until(() => window.__gco.story().boats.some((b) => b.id === "cavala"), null, 60_000).catch(() => null);
  await gco(() => window.__gco.placeBoat(-250, -270, Math.PI / 2));
  await simWait(2);
  await gco(() => {
    window.__chase = true;
    const loop = () => {
      if (!window.__chase) return;
      const g = window.__gco;
      const all = g.boats();
      const me = all.find((b) => b.driven);
      const c = g.story().boats.find((b) => b.id === "cavala");
      const t = c && all.find((b) => b.id === c.boat);
      if (me && t) {
        // atrás dela, 12 m, um pouco para o lado: a foto pega as duas
        const tx = t.x - Math.sin(t.yaw) * 10 - Math.cos(t.yaw) * 5;
        const tz = t.z - Math.cos(t.yaw) * 10 + Math.sin(t.yaw) * 5;
        let d = Math.atan2(tx - me.x, tz - me.z) - me.yaw;
        while (d > Math.PI) d -= 2 * Math.PI;
        while (d < -Math.PI) d += 2 * Math.PI;
        const far = Math.hypot(tx - me.x, tz - me.z);
        g.boatInput({ throttle: far > 14 ? 1 : 0.7, steer: Math.max(-1, Math.min(1, d * 2.2)) });
      }
      requestAnimationFrame(loop);
    };
    loop();
  });
  // espera chegar perto (sem alcançar: a 14 m por 3 s alcança)
  await until(() => {
    const g = window.__gco;
    const all = g.boats();
    const me = all.find((b) => b.driven);
    const c = g.story().boats.find((b) => b.id === "cavala");
    const t = c && all.find((b) => b.id === c.boat);
    return !!me && !!t && Math.hypot(me.x - t.x, me.z - t.z) < 26;
  }, null, 600_000).catch(() => null);
  const both = await gco(() => {
    const g = window.__gco;
    const all = g.boats();
    const me = all.find((b) => b.driven);
    const c = g.story().boats.find((b) => b.id === "cavala");
    return { me, t: all.find((b) => b.id === c.boat) };
  });
  const mx = (both.me.x + both.t.x) / 2;
  const mz = (both.me.z + both.t.z) / 2;
  // do lado de terra (norte), baixo, olhando as duas lanchas
  await gco(([p, t]) => window.__gco.photo(p, t, true), [[mx - 14, 4.5, mz + 26], [mx, 0.8, mz]]);
  await page.waitForTimeout(900);
  await snap("3-lancha");
  await gco(() => {
    window.__chase = false;
    window.__gco.boatInput({ throttle: 0, steer: 0 });
    window.__gco.photo(null);
  });
  await gco(() => window.__gco.storyAbort());
}

// 4. o pátio do depósito de contêineres, com os seis armados
if (want("4")) {
  await gco((ids) => window.__gco.storyDone(ids), [...CH1, "carga-na-serra", "mare-cheia"]);
  await begin("armazem");
  await step("armazem", 1);
  const gate = (await st()).target;
  await tp(gate.x, gate.z + 6, Math.PI);
  await step("armazem", 2);
  await groupUp("patio", 6);
  // os armados atiram no passo de expulsar: a vida fica cheia até a foto
  await gco(() => (window.__keep = setInterval(() => window.__gco.setHealth(100), 250)));
  const pat = await group("patio");
  const cx = pat.members.reduce((a, m) => a + m.x, 0) / pat.members.length;
  const cz = pat.members.reduce((a, m) => a + m.z, 0) / pat.members.length;
  const py = (await gco(() => window.__gco.player())).y;
  // de cima do portão, olhando o pátio
  await photo([gate.x + (gate.x - cx) * 0.4, py + 9, gate.z + (gate.z - cz) * 0.4 + 6], [cx, py + 1, cz], 2500);
  console.log("4:", JSON.stringify(await gco(() => ({ p: window.__gco.player(), s: window.__gco.story().step, w: window.__gco.state() }))).slice(0, 300));
  await snap("4-patio");
  await gco(() => clearInterval(window.__keep));
  await gco(() => window.__gco.photo(null));
  await killGroup("patio");
  await gco(() => window.__gco.storyAbort());
  await gco(() => window.__gco.clearWanted());
}

// 5. o Moreira no píer da Lagoa (a conversa em cena, com as escolhas)
if (want("5")) {
  await gco((ids) => window.__gco.storyDone(ids), [...CH1, "carga-na-serra", "mare-cheia", "armazem"]);
  await begin("recado");
  await step("recado", 1);
  // sai da lancha da foto 3 antes de ir para o píer (o passo é a pé)
  await gco(() => window.__gco.exitBoat(true));
  await tp(-682, 832, 0);
  await step("recado", 2);
  await ok(until(() => window.__gco.story().scene > 0.99, null, 60_000));
  await groupUp("capangas", 2);
  await hud(true);
  // avança a conversa até a escolha
  for (let i = 0; i < 80; i++) {
    const v = (await st()).talk?.view;
    if (!v || v.kind === "escolha") break;
    await page.keyboard.press("KeyE");
    await page.waitForTimeout(250);
  }
  await page.waitForTimeout(2500);
  await snap("5-moreira");
  await hud(false);
  await gco(() => window.__gco.storyAbort());
}

// 6. o sítio do Durval: a casa com a varanda (a rede e o baú)
if (want("6")) {
  await gco((ids) => window.__gco.storyDone(ids), [...CH1, "carga-na-serra", "mare-cheia", "armazem", "recado", "esconderijo"]);
  await gco(() => window.__gco.setHour(16.5));
  const s = await st();
  const r = s.hideout;
  if (r) {
    await tp(r.x, r.z + 14, Math.PI);
    await simWait(2);
    const py = (await gco(() => window.__gco.player())).y;
    const b = s.hideoutBau ?? r;
    const mx = (r.x + b.x) / 2;
    const mz = (r.z + b.z) / 2;
    await photo([mx + 7, py + 3.2, mz + 11], [mx, py + 1, mz], 4000);
    await snap("6-sitio");
  } else console.log("sem esconderijo");
}
await browser.close();
server.close();
