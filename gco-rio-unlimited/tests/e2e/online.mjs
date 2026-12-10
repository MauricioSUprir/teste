// Teste de ponta a ponta do online (v0.28.0), com o servidor de verdade
// (server/index.mjs numa porta local) e dois jogos abertos ao mesmo tempo
// (Ana e Beto, cada um com o próprio jogo salvo). Confere: o servidor de pé e
// recusando sites de fora; criar a sala pelo menu Online (da pausa) e entrar
// pelo código digitado; a lista e o dono da sala; um vendo o outro na cidade
// (corpo, nome em cima da cabeça, parado e andando, a posição acompanhando);
// carro, moto, barco e avião de um aparecendo para o outro (sem dar para
// entrar no carro do outro); o chat (T, Enter; as teclas não andam com o
// personagem; texto que parece HTML aparece como texto); a hora e o clima do
// dono valendo para a sala; tiro, soco e atropelamento entre jogadores (a
// vida cai no jogo de quem levou, a barra embaixo do nome, quem derrubou quem
// e o placar; o dono desliga o tiro); a polícia online (as estrelas de um
// aparecem para o outro embaixo do nome, no mapa e na lista, com aviso quando
// a polícia começa, aperta, larga ou pega alguém); a carona (E no carro do
// amigo, ir junto, descer, e descer junto quando o amigo sai do carro); o
// assalto em grupo (com o amigo perto, o dinheiro dividido direto na carteira
// e a polícia atrás dos dois; com o amigo longe, sem divisão); sair da sala; o dono saindo e a sala passando
// adiante; código que não existe; o servidor caindo; sem erros no console;
// e, num terceiro jogo (Caio), o caminho pelo menu inicial: Online, Criar sala e Jogar.
// Uso: npm run build && node tests/e2e/online.mjs  (precisa de npm ci --prefix server)
import { chromium } from "playwright";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const ROOT = path.resolve("dist");
const OUT = path.resolve("tests/e2e/output");
const PORT = Number(process.env.GCO_PORT ?? 4392);
const WS_PORT = Number(process.env.GCO_WS_PORT ?? 8792);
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
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// ---- servidor do online
let srvLog = "";
const startServer = () => {
  const p = spawn(process.execPath, [path.join(REPO, "server/index.mjs")], { env: { ...process.env, PORT: String(WS_PORT), ALLOWED_ORIGINS: "https://gco-rio-unlimited.onrender.com" }, stdio: ["ignore", "pipe", "pipe"] });
  p.stdout.on("data", (d) => (srvLog += d));
  p.stderr.on("data", (d) => (srvLog += d));
  return p;
};
let srv = startServer();
// o registro do servidor fica salvo mesmo se o teste parar no meio
process.on("exit", () => {
  try {
    fs.writeFileSync(path.join(OUT, "online-servidor.log"), srvLog);
  } catch {}
});
const health = async () => {
  try {
    const r = await fetch(`http://localhost:${WS_PORT}/saude`);
    return r.ok ? await r.json() : null;
  } catch {
    return null;
  }
};
let h0 = null;
for (let i = 0; i < 50 && !h0; i++) {
  h0 = await health();
  if (!h0) await wait(200);
}
check("servidor do online de pé (/saude)", !!h0?.ok && h0.protocolo === 3, JSON.stringify(h0));
{
  const require = createRequire(path.join(REPO, "server/package.json"));
  const { WebSocket } = require("ws");
  const tryOrigin = (origin) =>
    new Promise((resolve) => {
      const ws = new WebSocket(`ws://localhost:${WS_PORT}`, { headers: { Origin: origin } });
      ws.on("open", () => (ws.close(), resolve("aberto")));
      ws.on("unexpected-response", (_req, res) => resolve(String(res.statusCode)));
      ws.on("error", () => resolve("erro"));
    });
  const bad = await tryOrigin("https://site-de-fora.example");
  const good = await tryOrigin("https://gco-rio-unlimited.onrender.com");
  check("servidor recusa site de fora e aceita o do jogo", bad === "403" && good === "aberto", `fora: ${bad}, jogo: ${good}`);
}

// ---- dois jogos
const browser = await chromium.launch();
const errors = { A: [], B: [], C: [] };
const open = async (who) => {
  const ctx = await browser.newContext({ viewport: { width: 640, height: 360 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  page.setDefaultTimeout(120_000); // CI lento: clique e espera com folga
  page.on("pageerror", (e) => errors[who].push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error" && !/getBoundingBoxRenderer|getOutlineRenderer/.test(m.text())) errors[who].push(m.text());
  });
  await page.goto(`http://localhost:${PORT}/?test=1&autostart=1&dynres=0&quality=low&hora=10&online=ws://localhost:${WS_PORT}`);
  return page;
};
const A = await open("A");
const B = await open("B");
const until = (page, fn, arg, timeout = 60_000) => page.waitForFunction(fn, arg, { timeout, polling: 150 }).then(() => true, () => false);
const g = (page, fn, arg) => page.evaluate(fn, arg);
const on = (page) => g(page, () => window.__gco.online());
const me = (page) => g(page, () => window.__gco.player());
const toastOf = (page) => g(page, () => document.querySelector(".toast")?.textContent ?? "");
// Espera o jogo voltar a rodar liso (depois de ir longe, ele carrega a região
// nova; com a placa de vídeo simulada do teste, isso leva vários segundos).
const settle = async (page) => {
  const t0 = Date.now();
  for (;;) {
    const ms = await page.evaluate(() => new Promise((res) => {
      const s = performance.now();
      let n = 0;
      const f = () => (++n >= 5 ? res((performance.now() - s) / 5) : requestAnimationFrame(f));
      requestAnimationFrame(f);
    }));
    if (ms < 400 || Date.now() - t0 > 120_000) return ms;
    await wait(500);
  }
};
const shot = (page, name) => page.screenshot({ path: path.join(OUT, `online-${name}.png`) });
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const f1 = (n) => (typeof n === "number" ? n.toFixed(1) : String(n));
for (const p of [A, B]) await until(p, () => window.__gco?.state() === "playing" && window.__gco.cityReady() && window.__gco.charactersReady(), null, 600_000);
check("os dois jogos abriram", (await g(A, () => window.__gco.state())) === "playing" && (await g(B, () => window.__gco.state())) === "playing");
for (const p of [A, B]) {
  await g(p, () => window.__gco.setWeather("limpo"));
  await g(p, () => window.__gco.teleport(150, 27.6, -Math.PI / 2));
}

// 1. Ana cria a sala pelo menu (Esc → Online → nome → Criar sala)
const menuOnline = async (page) => {
  await page.keyboard.press("Escape");
  await until(page, () => window.__gco.state() === "paused", null, 60_000);
  await page.click('#pause [data-act="online"]');
  await until(page, () => !document.querySelector("#online").classList.contains("hidden"), null, 30_000);
};
await menuOnline(A);
await A.fill("#online .online-nome", "Ana");
await A.click('#online [data-oact="criar"]');
const created = await until(A, () => /^[A-Z2-9]{5}$/.test(document.querySelector("#online .online-sala b")?.textContent ?? ""), null, 30_000);
const code = await g(A, () => document.querySelector("#online .online-sala b").textContent);
const oa1 = await on(A);
check("Ana cria a sala pelo menu Online: código de 5 letras, Ana comanda a sala", created && oa1?.status === "na-sala" && oa1.code === code && oa1.host === true, `código ${code}, ${oa1?.status}`);
await shot(A, "1-sala-criada");
await A.click('#online [data-oact="jogar"]');
await until(A, () => window.__gco.state() === "playing", null, 10_000);
const badge = await g(A, () => ({ on: !document.querySelector(".online-hud").classList.contains("hidden"), text: document.querySelector(".online-hud").textContent }));
check("selo Online no canto com o código e 1/8", badge.on && badge.text.includes(code) && badge.text.includes("1/8"), badge.text);

// 2. Beto entra digitando o código (minúsculo e com traço)
await menuOnline(B);
await B.fill("#online .online-nome", "Beto");
await B.fill("#online .online-codigo", `${code.slice(0, 2).toLowerCase()}-${code.slice(2).toLowerCase()}`);
await B.click('#online [data-oact="entrar"]');
const joined = await until(B, () => window.__gco.online()?.status === "na-sala", null, 30_000);
const list = await g(B, () => [...document.querySelectorAll("#online .online-lista li")].map((li) => li.textContent));
check("Beto entra pelo código digitado (minúsculo, com traço); a lista mostra os dois", joined && list.length === 2 && list[0].includes("Ana") && list[1].includes("Beto") && list[0].includes("comanda a sala"), list.join(" | "));
await shot(B, "2-entrou");
const toastA = await until(A, () => /Beto entrou na sala/.test(document.querySelector(".toast")?.textContent ?? ""), null, 5000);
check("Ana recebe o aviso: Beto entrou", toastA, await toastOf(A));
await B.click('#online [data-oact="jogar"]');
await until(B, () => window.__gco.state() === "playing", null, 10_000);
const ob = await on(B);
check("Beto não comanda a sala; os dois na mesma sala", ob.host === false && ob.code === code && ob.roster.length === 2);

// 3. um vê o outro: Ana parada em (150, 27,6), Beto 12 m a leste, de frente
await g(A, () => window.__gco.teleport(150, 27.6, -Math.PI / 2));
await g(B, () => window.__gco.teleport(162, 27.6, -Math.PI / 2));
await until(B, () => (window.__gco.online()?.remotes[0]?.buffered ?? 0) > 5 && !!window.__gco.online().remotes[0].avatar, null, 30_000);
await wait(1500);
{
  const ra = (await on(B)).remotes[0];
  const pa = await me(A);
  const rb = (await on(A)).remotes[0];
  const pb = await me(B);
  check("Beto vê a Ana no lugar certo (corpo visível, parado)", ra && ra.name === "Ana" && ra.avatar?.visible && dist(ra, pa) < 0.6 && Math.abs(ra.avatar.y - pa.y) < 0.6 && /Idle/.test(ra.avatar.anim ?? ""), `remota x ${f1(ra?.x)} z ${f1(ra?.z)} vs ${f1(pa.x)} ${f1(pa.z)}; anim ${ra?.avatar?.anim}`);
  check("Ana vê o Beto no lugar certo", rb && rb.name === "Beto" && rb.avatar?.visible && dist(rb, pb) < 0.6, `remoto x ${f1(rb?.x)} z ${f1(rb?.z)} vs ${f1(pb.x)} ${f1(pb.z)}`);
  const tag = await g(B, () => {
    const el = document.querySelector(".online-tag");
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { text: el.textContent, hidden: el.classList.contains("hidden"), color: el.style.color, x: r.x + r.width / 2, y: r.y + r.height };
  });
  check("nome da Ana em cima da cabeça, na cor da vaga, no meio da tela do Beto", tag && tag.text === "Ana" && !tag.hidden && tag.color !== "" && tag.x > 200 && tag.x < 440 && tag.y > 40 && tag.y < 260, JSON.stringify(tag));
  await shot(B, "3-ana-parada");
}

// 4. Ana anda (W): para o Beto a Ana anda também, e para no lugar certo
{
  await A.keyboard.down("KeyW");
  let anim = "";
  let worst = 0;
  for (let i = 0; i < 12; i++) {
    await wait(220);
    const ra = (await on(B)).remotes[0];
    const pa = await me(A);
    if (ra?.avatar?.anim && /Walk|Jog|Sprint/.test(ra.avatar.anim)) anim = ra.avatar.anim;
    worst = Math.max(worst, dist(ra, pa));
  }
  await shot(B, "4-ana-andando");
  await A.keyboard.up("KeyW");
  await wait(1500);
  const ra = (await on(B)).remotes[0];
  const pa = await me(A);
  check("Ana andando aparece andando para o Beto", anim !== "" && dist(pa, { x: 150, z: 27.6 }) > 3, `anim ${anim}, andou ${f1(dist(pa, { x: 150, z: 27.6 }))} m`);
  check("a posição acompanha (atraso de ~0,2 s) e para no lugar certo", worst < 4 && dist(ra, pa) < 0.6, `maior diferença andando ${f1(worst)} m, parada ${dist(ra, pa).toFixed(2)} m`);
}

// 5. carro: Ana entra num carro e anda; o Beto vê o carro (não dá para entrar)
{
  await g(A, () => window.__gco.teleport(150, 27.6, -Math.PI / 2));
  await g(A, () => window.__gco.spawnCar(1, 4, true));
  await A.keyboard.down("KeyW");
  await wait(2200);
  await A.keyboard.up("KeyW");
  await A.keyboard.down("Space");
  await wait(1800);
  await A.keyboard.up("Space");
  await wait(1500);
  const ra = (await on(B)).remotes[0];
  const car = await g(A, () => window.__gco.car());
  check("Beto vê a Ana no carro (o mesmo modelo, no mesmo lugar)", ra?.vehicle?.k === "carro" && ra.car && ra.car.remote && ra.car.inFleet && Math.hypot(ra.car.x - car.x, ra.car.z - car.z) < 1, `remoto ${JSON.stringify(ra?.car)}; carro da Ana x ${f1(car?.x)} z ${f1(car?.z)}`);
  check("no carro, o corpo da Ana não aparece por fora", ra?.avatar && !ra.avatar.visible);
  await shot(B, "5-carro");
  // Beto ao lado do carro da Ana: não aparece "Entrar"
  await g(B, (c) => window.__gco.teleport(c.x + 2.5, c.z + 2.5, Math.atan2(-2.5, -2.5)), ra.car);
  await wait(700);
  const focus = await g(B, () => window.__gco.focus());
  const prompt = await g(B, () => document.querySelector(".prompt")?.classList.contains("hidden") ? "" : document.querySelector(".prompt span")?.textContent ?? "");
  check("Beto não consegue entrar no carro da Ana", !(focus ?? "").startsWith("carro-") && !/Entrar/.test(prompt), `foco ${focus}, aviso "${prompt}"`);
  await g(A, () => window.__gco.exitCar());
  await until(B, () => {
    const r = window.__gco.online()?.remotes[0];
    return !!r && !r.car && !r.vehicle && !!r.avatar?.visible;
  }, null, 30_000);
  const after = (await on(B)).remotes[0];
  check("Ana sai do carro: o carro remoto some e o corpo aparece a pé", !after.car && !after.vehicle && after.avatar?.visible, JSON.stringify({ car: after.car, v: after.vehicle }));
}

// 6. moto: o Beto vê a Ana sentada na moto
{
  await g(B, () => window.__gco.teleport(162, 27.6, -Math.PI / 2));
  await g(A, () => window.__gco.teleport(150, 27.6, -Math.PI / 2));
  await g(A, () => window.__gco.spawnMoto(0, 0, true));
  await A.keyboard.down("KeyW");
  await wait(1500);
  await A.keyboard.up("KeyW");
  await wait(1500);
  const ra = (await on(B)).remotes[0];
  const sat = ra?.car && ra.avatar ? Math.hypot(ra.avatar.x - ra.car.x, ra.avatar.z - ra.car.z) : 99;
  check("Beto vê a Ana na moto, sentada (corpo junto da moto)", ra?.vehicle?.k === "moto" && ra.avatar?.visible && sat < 1.2 && /Driving/.test(ra.avatar.anim ?? ""), `moto ${JSON.stringify(ra?.car)}, corpo a ${f1(sat)} m, anim ${ra?.avatar?.anim}`);
  await shot(B, "6-moto");
  await g(A, () => window.__gco.exitCar());
}

// 6b. carro estacionado: os carros parados são os mesmos nos dois jogos. A Ana
// pega um; no jogo do Beto, o mesmo carro parado some e fica só o da Ana.
{
  const cars = await g(A, () => window.__gco.cars());
  const parked = cars.filter((c) => /^v\d{1,3}$/.test(c.id) && !c.dynamic).sort((a, b) => Math.hypot(a.x - 150, a.z - 27.6) - Math.hypot(b.x - 150, b.z - 27.6))[0];
  const inB = (await g(B, () => window.__gco.cars())).find((c) => c.id === parked?.id);
  const same = !!inB && Math.hypot(inB.x - parked.x, inB.z - parked.z) < 1;
  const entered = await g(A, (id) => window.__gco.enterCarById(id), parked?.id);
  const gone = await until(B, (id) => !window.__gco.cars().some((c) => c.id === id) && !!window.__gco.online()?.remotes[0]?.car, parked?.id, 60_000);
  const rc = (await on(B)).remotes[0]?.car;
  check("Ana pega um carro estacionado: no jogo do Beto, o mesmo carro parado some e fica só o da Ana", same && entered && gone && !!rc && Math.hypot(rc.x - parked.x, rc.z - parked.z) < 2, JSON.stringify({ id: parked?.id, model: parked?.model, igualNosDois: same, entrou: entered, sumiu: gone, remoto: rc }));
  await g(A, () => window.__gco.exitCar());
  await until(B, () => !window.__gco.online()?.remotes[0]?.car, null, 30_000);
}

// 7. barco e avião. Ir para a marina ou o aeroporto faz o jogo da Ana carregar
// a região nova (no teste, com a placa de vídeo simulada, leva alguns
// segundos): o teste espera o estado chegar, em vez de um tempo fixo.
{
  const inBoat = await g(A, () => window.__gco.enterBoat("marina-0"));
  const boat = (await g(A, () => window.__gco.boats())).find((b) => b.driven);
  // Beto vai para perto (na água, a uns 14 m), para ver a lancha de perto
  await g(B, (b) => window.__gco.teleport(b.x + 10, b.z + 10, Math.atan2(-10, -10)), boat);
  const t0 = Date.now();
  const seen = await until(B, (b) => {
    const r = window.__gco.online()?.remotes[0];
    return !!r?.boat && Math.hypot(r.boat.x - b.x, r.boat.z - b.z) < 1.5;
  }, boat, 60_000);
  const ra = (await on(B)).remotes[0];
  check("Beto vê a Ana na lancha (modelo, posição e visível de perto)", inBoat && seen && ra?.vehicle?.k === "barco" && ra.boat?.id === boat.model && ra.boat.visible, `remoto ${JSON.stringify(ra?.boat)}, lancha ${boat?.model} x ${f1(boat?.x)} z ${f1(boat?.z)}, chegou em ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  const mine = (await g(B, () => window.__gco.boats())).find((b) => b.home === "marina-0");
  check("no jogo do Beto, a lancha parada da mesma vaga some (não ficam duas uma dentro da outra)", mine?.sunk === true, JSON.stringify({ home: mine?.home, sunk: mine?.sunk }));
  await shot(B, "6b-lancha");
  await g(A, () => window.__gco.exitBoat(true));
  const inPlane = await g(A, () => window.__gco.enterPlane("albatroz"));
  const plane = (await g(A, () => window.__gco.planes())).find((p) => p.model === "albatroz");
  await g(B, (p) => window.__gco.teleport(p.x + 24, p.z + 24, Math.atan2(-24, -24)), plane);
  const t1 = Date.now();
  const seenPlane = await until(B, (p) => {
    const r = window.__gco.online()?.remotes[0];
    return !!r?.plane && Math.hypot(r.plane.x - p.x, r.plane.z - p.z) < 1.5;
  }, plane, 60_000);
  const rp = (await on(B)).remotes[0];
  check("Beto vê a Ana no avião (modelo, posição e visível de perto)", inPlane && seenPlane && rp?.vehicle?.k === "aviao" && rp.plane?.visible, `remoto ${JSON.stringify(rp?.plane)}, avião x ${f1(plane?.x)} z ${f1(plane?.z)}, chegou em ${((Date.now() - t1) / 1000).toFixed(1)} s`);
  const minePlane = (await g(B, () => window.__gco.planes())).find((p) => p.model === "albatroz");
  check("no jogo do Beto, o avião parado da mesma vaga some", minePlane?.crashed === "levado", JSON.stringify({ crashed: minePlane?.crashed }));
  await shot(B, "6c-aviao");
  await g(A, () => window.__gco.exitPlane(true));
  const gone = await until(B, () => {
    const r = window.__gco.online()?.remotes[0];
    return !!r && !r.plane && !r.vehicle && !!r.avatar?.visible;
  }, null, 60_000);
  const back = (await on(B)).remotes[0];
  check("saindo do avião, o avião remoto some e o corpo aparece a pé", gone, JSON.stringify({ v: back?.vehicle, plane: back?.plane }));
  // os dois de volta à avenida
  await g(A, () => window.__gco.teleport(150, 27.6, -Math.PI / 2));
  await g(B, () => window.__gco.teleport(162, 27.6, -Math.PI / 2));
  await settle(A);
  await settle(B);
}

// 8. chat: T abre, digitar não anda com o personagem, Enter manda; HTML vira texto
{
  await g(A, () => window.__gco.teleport(150, 27.6, -Math.PI / 2));
  await wait(800);
  const before = await me(A);
  await A.keyboard.press("KeyT");
  // o SwiftShader do CI desenha 1 a 2 quadros por segundo: as teclas e a rede chegam com segundos de atraso
  const t0 = Date.now();
  const opened = await until(A, () => document.activeElement?.closest?.(".online-digitar") && !document.querySelector(".online-digitar").classList.contains("hidden"), null, 20_000);
  const tOpen = Date.now() - t0;
  await A.keyboard.type("bora pro píer wasd", { delay: 40 });
  await wait(600);
  const during = await me(A);
  const typed = await g(A, () => document.querySelector(".online-digitar input")?.value ?? null);
  await A.keyboard.press("Enter");
  const t1 = Date.now();
  const got = await until(B, () => [...document.querySelectorAll(".online-chat li")].some((li) => li.textContent === "Ana: bora pro píer wasd"), null, 30_000);
  const tGot = Date.now() - t1;
  const closed = await until(A, () => document.querySelector(".online-digitar").classList.contains("hidden"), null, 10_000);
  check("chat: T abre, Enter manda, o Beto recebe e o campo fecha", opened && got && closed, `abriu ${!!opened} em ${(tOpen / 1000).toFixed(1)} s, chegou ${!!got} em ${(tGot / 1000).toFixed(1)} s, fechou ${!!closed}`);
  if (!got) {
    // diagnóstico (o CI lento já falhou aqui): o que foi digitado, a situação de cada um e o fim do registro do servidor
    const sit = (P) => g(P, () => { const o = window.__gco.online(); return { status: o?.status, erro: o?.error, chat: o?.chat?.slice(-3), toast: document.querySelector(".toast")?.textContent ?? null }; });
    console.log("  chat, diagnóstico:", JSON.stringify({ digitado: typed, ana: await sit(A), beto: await sit(B), saude: await health() }));
    console.log("  servidor (fim):", srvLog.slice(-1500));
  }
  check("digitando no chat, o personagem não anda (W, A, S, D vão para o texto)", dist(before, during) < 0.2, `moveu ${dist(before, during).toFixed(2)} m`);
  const mine = await g(A, () => document.querySelector(".online-chat li:last-child")?.classList.contains("meu"));
  check("a própria mensagem aparece para a Ana também", mine === true);
  await shot(B, "7-chat");
  await g(A, () => window.__gco.onlineSay('<img src=x onerror="window.__xss=1">oi'));
  await until(B, () => (document.querySelector(".online-chat li:last-child")?.textContent ?? "").includes("oi"), null, 5000);
  const xss = await g(B, () => ({ text: document.querySelector(".online-chat li:last-child")?.textContent ?? "", img: !!document.querySelector(".online-chat img"), flag: window.__xss ?? null }));
  check("texto que parece HTML aparece como texto (sem virar imagem nem rodar nada)", xss.text.includes("<img") && !xss.img && xss.flag === null, JSON.stringify(xss));
}

// 9. a hora e o clima do dono valem para a sala
{
  await g(A, () => window.__gco.setHour(21));
  await g(A, () => window.__gco.setWeather("chuva"));
  const t0 = Date.now();
  // quando o dado chega pela rede (o último estado da Ana no jogo do Beto) e quando o jogo do Beto aplica
  const arrived = await until(B, () => {
    const r = window.__gco.online()?.remotes[0];
    return !!r && r.hour !== null && Math.abs(r.hour - 21) < 0.3 && r.weather === "chuva";
  }, null, 60_000);
  const tArrive = ((Date.now() - t0) / 1000).toFixed(1);
  // no CI, com os dois jogos na mesma máquina lenta, aplicar levou 26 s (passou dos 20 de antes)
  const ok = arrived && (await until(B, () => Math.abs(window.__gco.clock() - 21) < 0.3 && window.__gco.weather().kind === "chuva", null, 90_000));
  const took = `chegou em ${tArrive} s, aplicado em ${((Date.now() - t0) / 1000).toFixed(1)} s`;
  check("Beto segue a hora e o clima da Ana (quem comanda a sala)", ok, `hora ${f1(await g(B, () => window.__gco.clock()))}, clima ${await g(B, () => window.__gco.weather().kind)}, ${took}`);
  await g(B, () => window.__gco.setHour(5));
  // o jogo confere a hora da sala a cada 1 s; no CI (SwiftShader) um segundo de jogo pode levar vários
  await until(B, () => Math.abs(window.__gco.clock() - 21) < 0.3, null, 45_000);
  const ha = await g(A, () => window.__gco.clock());
  const hb = await g(B, () => window.__gco.clock());
  check("quem não comanda a sala não muda a hora da sala (e volta para a hora da sala)", Math.abs(ha - 21) < 0.3 && Math.abs(hb - 21) < 0.3, `Ana ${f1(ha)}, Beto ${f1(hb)}`);
}

// 9b. tiro e soco entre jogadores (v0.30.0)
{
  await g(A, () => window.__gco.setHour(10));
  await g(A, () => window.__gco.setWeather("limpo"));
  await g(A, () => window.__gco.teleport(150, 27.6, -Math.PI / 2));
  await g(B, () => window.__gco.teleport(158, 27.6, -Math.PI / 2));
  for (const p of [A, B]) await g(p, () => window.__gco.setHealth(100));
  const roster = (await on(A)).roster;
  const idA = roster.find((r) => r.name === "Ana").id;
  const idB = roster.find((r) => r.name === "Beto").id;
  const remote = (page, id) => g(page, (i) => window.__gco.online()?.remotes.find((r) => r.id === i) ?? null, id);
  const ready = await until(A, (id) => {
    const r = window.__gco.online()?.remotes.find((x) => x.id === id);
    return !!r?.target.active && r.target.registered && Math.hypot(r.x - 158, r.z - 27.6) < 0.6;
  }, idB, 30_000);
  const rb0 = await remote(A, idB);
  check("PvP: o corpo do Beto vira alvo no jogo da Ana (a pé, perto, tiro ligado)", ready && (await on(A)).pvp === true, JSON.stringify(rb0?.target));
  // tiro no corpo: 34 a 8 m
  const s1 = await g(A, (id) => window.__gco.onlineShoot(id), idB);
  const hurt = await until(B, () => window.__gco.playerHealth() < 100, null, 20_000);
  const hp1 = await g(B, () => window.__gco.playerHealth());
  check("PvP: o tiro da Ana acerta o Beto e a vida cai no jogo dele (100 → 66)", s1?.hit === `online-${idB}` && hurt && hp1 === 66, `tiro ${JSON.stringify(s1)}, vida do Beto ${hp1}`);
  const last = await on(B);
  check("PvP: o jogo do Beto sabe quem acertou (para o crédito, se cair)", last.lastHit?.id === idA && last.lastHit.weapon === "pistola" && last.hits.taken === 1, JSON.stringify({ lastHit: last.lastHit, hits: last.hits }));
  const seen = await until(A, (id) => (window.__gco.online()?.remotes.find((x) => x.id === id)?.hp ?? 100) === 66, idB, 20_000);
  const bar = await g(A, () => {
    const el = [...document.querySelectorAll(".online-tag")].find((t) => t.firstElementChild?.textContent === "Beto");
    const b = el?.querySelector(".vida");
    return b ? { hidden: b.classList.contains("hidden"), width: b.firstElementChild.style.width } : null;
  });
  check("PvP: a Ana vê a vida do Beto cair (barra embaixo do nome em 66%)", seen && bar && !bar.hidden && bar.width === "66%", JSON.stringify(bar));
  await shot(A, "9b-tiro");
  // soco: 14. A Ana chega perto antes (o servidor confere a distância com o último lugar que recebeu de cada um)
  await g(A, () => window.__gco.teleport(157.2, 27.6, Math.PI / 2));
  await until(B, (id) => {
    const r = window.__gco.online()?.remotes.find((x) => x.id === id);
    return !!r && Math.hypot(r.x - 157.2, r.z - 27.6) < 0.5;
  }, idA, 20_000);
  const p1 = await g(A, (id) => window.__gco.onlinePunch(id), idB);
  const punched = await until(B, () => window.__gco.playerHealth() === 52, null, 20_000);
  check("PvP: o soco da Ana tira 14 do Beto (66 → 52)", p1?.hit === `online-${idB}` && punched, `soco ${JSON.stringify(p1)}, vida ${await g(B, () => window.__gco.playerHealth())}`);
  // derrubar: o Beto com 10 de vida leva mais um tiro
  await g(B, () => window.__gco.setHealth(10));
  await g(A, () => window.__gco.teleport(150, 27.6, -Math.PI / 2));
  await until(A, (id) => !!window.__gco.online()?.remotes.find((x) => x.id === id)?.target.active, idB, 20_000);
  await until(B, (id) => {
    const r = window.__gco.online()?.remotes.find((x) => x.id === id);
    return !!r && Math.hypot(r.x - 150, r.z - 27.6) < 0.5;
  }, idA, 20_000);
  const s2 = await g(A, (id) => window.__gco.onlineShoot(id), idB);
  const fedA = await until(A, () => (window.__gco.online()?.feed ?? []).includes("Você derrubou Beto a tiro"), null, 30_000);
  const fedB = await until(B, () => (window.__gco.online()?.feed ?? []).includes("Ana derrubou você a tiro"), null, 30_000);
  const ra = (await on(A)).roster;
  check("PvP: o Beto cai e a sala fica sabendo quem derrubou quem", s2?.hit === `online-${idB}` && fedA && fedB, `Ana: ${JSON.stringify((await on(A)).feed)}; Beto: ${JSON.stringify((await on(B)).feed)}`);
  check("PvP: placar da sala (Ana 1 abate, Beto 1 queda)", ra.find((r) => r.id === idA)?.abates === 1 && ra.find((r) => r.id === idB)?.quedas === 1, JSON.stringify(ra));
  // caído: a bala da Ana passa (o corpo não é alvo); o Beto volta do hospital de pé
  const deadTarget = await until(A, (id) => window.__gco.online()?.remotes.find((x) => x.id === id)?.target.active === false, idB, 20_000);
  check("PvP: caído, o corpo do Beto deixa de ser alvo", deadTarget);
  const back = await until(B, () => window.__gco.playerHealth() === 100 && window.__gco.state() === "playing", null, 120_000);
  check("PvP: o Beto volta do hospital com a vida cheia", back, `vida ${await g(B, () => window.__gco.playerHealth())}, estado ${await g(B, () => window.__gco.state())}`);

  // os tiros da Ana chamaram a polícia no jogo dela: sem alerta, para a polícia não atirar nela no meio do teste
  await g(A, () => window.__gco.clearWanted());
  // atropelamento: o Beto vem de carro na direção da Ana, parada na rua
  await g(A, () => window.__gco.teleport(150, 27.6, -Math.PI / 2));
  await g(A, () => window.__gco.setHealth(100));
  await g(B, () => window.__gco.teleport(118, 27.6, Math.PI / 2));
  await settle(B);
  await g(B, () => window.__gco.spawnCar(1, 4, true));
  await B.keyboard.down("KeyW");
  // no CI lento, em 90 s o carro andou só uns 15 m dos 28 até a Ana: espera folgada
  const runOver = await until(A, () => window.__gco.playerHealth() < 100, null, 360_000);
  await B.keyboard.up("KeyW");
  const oA = await on(A);
  const hpA = await g(A, () => window.__gco.playerHealth());
  // rápido, o carro derruba na hora: a queda já saiu (e o "quem acertou" foi usado e limpo); devagar, fica guardado
  const byCar = oA.lastHit?.id === idB && oA.lastHit.weapon === "carro";
  const downByCar = hpA <= 0 && (await until(A, () => (window.__gco.online()?.feed ?? []).includes("Beto derrubou você com o carro"), null, 30_000));
  check("PvP: o carro do Beto atropela a Ana (a vida cai no jogo dela)", runOver && (byCar || downByCar), `vida ${hpA}, ${JSON.stringify(oA.lastHit)}, avisos da Ana ${JSON.stringify((await on(A)).feed)}, carro do Beto ${JSON.stringify(await g(B, () => window.__gco.car()))}`);
  if (hpA <= 0) {
    const fed = await until(B, () => (window.__gco.online()?.feed ?? []).includes("Você derrubou Ana com o carro"), null, 30_000);
    check("PvP: atropelada e caída, o crédito vai para o Beto (com o carro)", fed, JSON.stringify((await on(B)).feed));
  }
  // freia antes de descer: a mais de 6 m/s o jogo não deixa sair do carro (o Beto ficava dirigindo
  // um carro que andava sozinho até parar, e não pegava carona no 9d)
  // S é o freio (o Espaço é o freio de mão, que só trava as rodas de trás)
  // no CI lento (30 a 50 s de relógio por segundo de jogo), 30 s de relógio não davam nem 1 s de freio
  await B.keyboard.down("KeyS");
  await until(B, () => Math.abs(window.__gco.car()?.speed ?? 0) < 2, null, 600_000);
  await B.keyboard.up("KeyS");
  await g(B, () => window.__gco.exitCar());
  const onFoot = await until(B, () => window.__gco.car() === null && !window.__gco.netState()?.v, null, 120_000);
  check("PvP: o Beto freia e desce do carro", onFoot, JSON.stringify(await g(B, () => window.__gco.car())));
  await until(A, () => window.__gco.playerHealth() > 0 && window.__gco.state() === "playing", null, 120_000);
  // atropelada, a Ana acorda no hospital: volta para a rua
  await g(A, () => window.__gco.clearWanted());
  await g(A, () => window.__gco.teleport(150, 27.6, -Math.PI / 2));
  await settle(A);

  // o dono desliga o tiro entre jogadores pela tela Online
  await menuOnline(A);
  const btn = await g(A, () => document.querySelector('#online [data-oact="pvp"]')?.textContent);
  await A.click('#online [data-oact="pvp"]');
  const off = await until(B, () => window.__gco.online()?.pvp === false, null, 20_000);
  const toastOff = await until(B, () => /Ana desligou o tiro entre jogadores/.test(document.querySelector(".toast")?.textContent ?? ""), null, 20_000);
  const label = await g(A, () => document.querySelector("#online .online-pvp span")?.textContent);
  check("PvP: a Ana (dona) desliga o tiro pela tela Online e o Beto recebe o aviso", btn === "Desligar" && off && toastOff && /desligado/.test(label), `botão "${btn}", texto "${label}"`);
  await A.click('#online [data-oact="jogar"]');
  await until(A, () => window.__gco.state() === "playing", null, 30_000);
  await g(B, () => window.__gco.teleport(158, 27.6, -Math.PI / 2));
  await g(B, () => window.__gco.setHealth(100));
  await until(A, (id) => {
    const r = window.__gco.online()?.remotes.find((x) => x.id === id);
    return !!r && !r.vehicle && Math.hypot(r.x - 158, r.z - 27.6) < 0.6;
  }, idB, 30_000);
  const s3 = await g(A, (id) => window.__gco.onlineShoot(id), idB);
  await wait(3000);
  const hp3 = await g(B, () => window.__gco.playerHealth());
  const barOff = await g(A, () => [...document.querySelectorAll(".online-tag .vida")].every((b) => b.classList.contains("hidden")));
  const gap = dist(await me(A), await me(B));
  check("PvP desligado: a bala passa pelo Beto (a 8 m) e ninguém se machuca; sem barra de vida", gap < 12 && s3?.hit !== `online-${idB}` && !s3?.active && hp3 === 100 && barOff, `tiro ${JSON.stringify(s3)}, vida ${hp3}, distância ${f1(gap)} m`);
  // liga de novo (o resto do teste começa como uma sala nova)
  await g(A, () => window.__gco.onlinePvp(true));
  await until(B, () => window.__gco.online()?.pvp === true, null, 20_000);
}

// 9c. polícia online (v0.31.0): as estrelas de cada um aparecem para a sala
{
  const roster = (await on(A)).roster;
  const idA = roster.find((r) => r.name === "Ana").id;
  for (const p of [A, B]) await g(p, () => window.__gco.clearWanted());
  await g(A, () => window.__gco.teleport(150, 27.6, -Math.PI / 2));
  await g(B, () => window.__gco.teleport(158, 27.6, -Math.PI / 2));
  const starsOf = (id) => window.__gco.online()?.remotes.find((r) => r.id === id)?.wanted;
  await until(B, (id) => window.__gco.online()?.remotes.find((r) => r.id === id)?.wanted === 0, idA, 20_000);
  // quantas vezes um aviso já apareceu (o mesmo aviso pode ter saído antes, nos tiros do 9b)
  const count = (page, text) => g(page, (t) => (window.__gco.online()?.feed ?? []).filter((l) => l === t).length, text);
  const fedAgain = async (text, timeout = 120_000) => {
    const n = await count(B, text);
    return () => until(B, ([t, k]) => (window.__gco.online()?.feed ?? []).filter((l) => l === t).length > k, [text, n], timeout);
  };
  const tagStars = () => g(B, () => {
    const el = [...document.querySelectorAll(".online-tag")].find((t) => t.firstElementChild?.textContent === "Ana");
    const s = el?.querySelector(".estrelas");
    return s ? { text: s.textContent, hidden: s.classList.contains("hidden") } : null;
  });

  // a polícia começa a caçar a Ana: 3 estrelas
  const waitStart = await fedAgain("A polícia está atrás de Ana (3 estrelas)");
  await g(A, () => window.__gco.setWanted(3));
  const got = await until(B, (id) => window.__gco.online()?.remotes.find((r) => r.id === id)?.wanted === 3, idA, 120_000);
  const fedStart = await waitStart();
  const toastStart = /A polícia está atrás de Ana/.test(await toastOf(B));
  check("polícia online: as 3 estrelas da Ana chegam no jogo do Beto, com aviso", got && fedStart && toastStart, `estrelas ${await g(B, starsOf, idA)}, aviso ${JSON.stringify((await on(B)).feed.slice(-3))}, toast "${await toastOf(B)}"`);
  const tagOk = await until(B, () => {
    const el = [...document.querySelectorAll(".online-tag")].find((t) => t.firstElementChild?.textContent === "Ana");
    const s = el?.querySelector(".estrelas");
    return !!s && s.textContent === "★★★" && !s.classList.contains("hidden");
  }, null, 120_000);
  const ob = await on(B);
  const mk = ob.markers.find((m) => m.name === "Ana");
  const rost = ob.roster.find((r) => r.id === idA);
  const own = (await on(A)).roster.find((r) => r.id === idA);
  check("polícia online: ★★★ embaixo do nome da Ana, no mapa e na lista da sala (dos dois lados)", tagOk && mk?.wanted === 3 && rost?.wanted === 3 && own?.wanted === 3, JSON.stringify({ tag: await tagStars(), mapa: mk, lista: rost, listaDaAna: own }));
  await shot(B, "9c-estrelas");
  // aperta: 4 estrelas
  const waitUp = await fedAgain("Ana agora tem 4 estrelas");
  await g(A, () => window.__gco.setWanted(4));
  check("polícia online: a Ana sobe para 4 estrelas e o Beto fica sabendo", await waitUp(), JSON.stringify((await on(B)).feed.slice(-3)));
  // larga: sem estrelas
  const waitLost = await fedAgain("Ana despistou a polícia");
  await g(A, () => window.__gco.clearWanted());
  const lost = await waitLost();
  const tagGone = await until(B, () => {
    const el = [...document.querySelectorAll(".online-tag")].find((t) => t.firstElementChild?.textContent === "Ana");
    return !!el?.querySelector(".estrelas")?.classList.contains("hidden");
  }, null, 120_000);
  const mk0 = (await on(B)).markers.find((m) => m.name === "Ana");
  check("polícia online: a Ana despista a polícia; as estrelas somem do nome e do mapa", lost && tagGone && mk0?.wanted === 0, JSON.stringify({ feed: (await on(B)).feed.slice(-3), tag: await tagStars(), mapa: mk0 }));
  // pega: 2 estrelas e a polícia leva a Ana para a delegacia (no CI lento, o aviso chegou
  // logo depois de 90 s de relógio; espera até 5 min)
  await g(A, () => window.__gco.setWanted(2));
  await until(B, (id) => window.__gco.online()?.remotes.find((r) => r.id === id)?.wanted === 2, idA, 120_000);
  const waitBusted = await fedAgain("A polícia pegou Ana", 300_000);
  await g(A, () => window.__gco.arrestPlayer());
  const busted = await waitBusted();
  check("polícia online: a polícia pega a Ana e a sala fica sabendo", busted, `${JSON.stringify((await on(B)).feed.slice(-3))}, viagem ${JSON.stringify(await g(A, () => window.__gco.lastTrip()))}`);
  // a ida para a delegacia termina depois (a tela escurece e a Ana aparece lá): espera ela sair presa
  await until(A, () => window.__gco.state() === "playing" && window.__gco.playerHealth() > 0 && ((window.__gco.netState()?.f ?? 64) & 64) === 0, null, 120_000);
  await g(A, () => window.__gco.clearWanted());
  await g(A, () => window.__gco.teleport(150, 27.6, -Math.PI / 2));
  await settle(A);
}

// 9d. carona (v0.32.0): o Beto sobe no carro da Ana (E), vai junto e desce
// (esperas de 120 s de relógio: no CI lento, a mensagem e o quadro seguinte demoram)
{
  const roster = (await on(A)).roster;
  const idA = roster.find((r) => r.name === "Ana").id;
  const idB = roster.find((r) => r.name === "Beto").id;
  const remote = (page, id) => g(page, (i) => window.__gco.online()?.remotes.find((r) => r.id === i) ?? null, id);
  for (const p of [A, B]) {
    await g(p, () => window.__gco.clearWanted());
    await g(p, () => window.__gco.setHealth(100));
  }
  await g(A, () => window.__gco.teleport(150, 27.6, Math.PI / 2));
  await settle(A);
  await g(A, () => window.__gco.spawnCar(1, 4, true));
  const c0 = await g(A, () => window.__gco.car());
  // o Beto chega do lado do carro, olhando para ele
  await g(B, ([x, z]) => window.__gco.teleport(x, z - 2.6, 0), [c0.x, c0.z]);
  await settle(B);
  const offered = await until(B, (id) => window.__gco.online()?.rideOffer?.id === id && /Pegar carona com Ana/.test(document.querySelector(".prompt span")?.textContent ?? ""), idA, 120_000);
  check("carona: perto do carro da Ana, o Beto vê o aviso \"Pegar carona com Ana\"", offered, JSON.stringify({ oferta: (await on(B)).rideOffer, aviso: await g(B, () => document.querySelector(".prompt span")?.textContent) }));
  await B.keyboard.press("KeyE");
  const rode = await until(B, (id) => window.__gco.online()?.ride?.id === id && window.__gco.online().ride.car, idA, 120_000);
  const told = await until(A, () => (window.__gco.online()?.feed ?? []).includes("Beto pegou carona com você"), null, 120_000);
  check("carona: E sobe no carro da Ana e a Ana recebe o aviso", rode && told, JSON.stringify({ beto: (await on(B)).ride, ana: (await on(A)).feed.slice(-2) }));
  const hidden = await until(A, (id) => {
    const r = window.__gco.online()?.remotes.find((x) => x.id === id);
    const tag = [...document.querySelectorAll(".online-tag")].find((t) => t.firstElementChild?.textContent === "Beto");
    return !!r && r.riding && r.rideWith !== null && !r.target.active && r.avatar && !r.avatar.visible && (!tag || tag.classList.contains("hidden"));
  }, idB, 120_000);
  const listA = (await on(A)).roster.find((r) => r.id === idB);
  const listB = (await on(B)).roster.find((r) => r.id === idB);
  check("carona: no jogo da Ana, o Beto vai dentro do carro (corpo e nome escondidos, não é alvo) e a lista mostra a carona", hidden && listA?.ride === "você" && listB?.ride === "Ana", JSON.stringify({ remoto: await remote(A, idB), listaDaAna: listA, listaDoBeto: listB }));
  // de carona não leva tiro
  const s1 = await g(A, (id) => window.__gco.onlineShoot(id), idB);
  await wait(1500);
  check("carona: o tiro da Ana não acerta quem está de carona", s1?.hit !== `online-${idB}` && (await g(B, () => window.__gco.playerHealth())) === 100, JSON.stringify(s1));
  // a Ana anda: o Beto vai junto (posição e câmera). Sem trânsito na frente:
  // uma van do trânsito parada à frente já travou o carro da Ana aqui (6,8 m em 5 min)
  const cleared = await g(A, () => window.__gco.streetTraffic(false, 150));
  const b0 = await me(B);
  await A.keyboard.down("KeyW");
  const moved = await until(B, ([x0, z0]) => {
    const p = window.__gco.player();
    return Math.hypot(p.x - x0, p.z - z0) > 20;
  }, [b0.x, b0.z], 300_000); // no CI lento, em 60 s o carro andou só 11 m
  await A.keyboard.up("KeyW");
  // S freia (parado, S daria ré: solta logo abaixo de 1,5 m/s)
  await A.keyboard.down("KeyS");
  await until(A, () => Math.abs(window.__gco.car()?.speed ?? 0) < 1.5, null, 600_000);
  await A.keyboard.up("KeyS");
  await g(A, () => window.__gco.streetTraffic(true));
  const carB = (await remote(B, idA))?.car;
  const pB = await me(B);
  const camB = await g(B, () => window.__gco.cameraPose());
  const along = carB ? Math.hypot(pB.x - carB.x, pB.z - carB.z) : null;
  const camGap = carB ? Math.hypot(camB.x - carB.x, camB.z - carB.z) : null;
  const sentB = await g(B, () => window.__gco.netState?.() ?? null);
  check("carona: a Ana dirige e o Beto vai junto (o jogador e a câmera seguem o carro)", moved && along !== null && along < 3 && camGap !== null && camGap < 16, `andou ${f1(dist(pB, b0))} m, jogador a ${f1(along)} m do carro, câmera a ${f1(camGap)} m, estado ${JSON.stringify(sentB && { c: sentB.c, v: sentB.v })}, ${cleared} carros do trânsito tirados da frente`);
  await shot(B, "9d-carona");
  // desce com E, do lado do passageiro
  await settle(B);
  await B.keyboard.press("KeyE");
  const off = await until(B, () => window.__gco.online()?.ride === null, null, 120_000);
  const pOff = await me(B);
  const carNow = (await remote(B, idA))?.car;
  const toldOff = await until(A, () => (window.__gco.online()?.feed ?? []).includes("Beto desceu do seu carro"), null, 120_000);
  const back = await until(A, (id) => {
    const r = window.__gco.online()?.remotes.find((x) => x.id === id);
    return !!r && !r.riding && r.avatar?.visible;
  }, idB, 120_000);
  const gapOff = carNow ? Math.hypot(pOff.x - carNow.x, pOff.z - carNow.z) : null;
  check("carona: E desce ao lado do carro, a Ana recebe o aviso e o Beto volta a aparecer a pé", off && gapOff !== null && gapOff > 0.8 && gapOff < 4.5 && toldOff && back, `a ${f1(gapOff)} m do carro, ${JSON.stringify((await on(A)).feed.slice(-2))}`);
  // a Ana sai do carro com o Beto dentro: o Beto desce junto. Antes, o carro da Ana
  // parado e sem polícia atrás: no CI a Ana ganhou 1 estrela no caminho (atropelou
  // alguém), o carro andava e a carona foi recusada ("Espere o carro parar")
  await g(A, () => window.__gco.clearWanted());
  await until(A, () => Math.abs(window.__gco.car()?.speed ?? 0) < 1, null, 120_000);
  let again = "";
  for (let i = 0; i < 20; i++) {
    again = await g(B, (id) => window.__gco.onlineRide(id), idA);
    if (/De carona com Ana/.test(again)) break;
    await wait(1500);
  }
  await until(B, () => !!window.__gco.online()?.ride, null, 120_000);
  await until(A, (id) => !!window.__gco.online()?.remotes.find((x) => x.id === id)?.riding, idB, 120_000);
  await g(A, () => window.__gco.exitCar());
  const dropped = await until(B, () => window.__gco.online()?.ride === null && /Ana saiu do carro/.test(document.querySelector(".toast")?.textContent ?? ""), null, 120_000);
  const pDrop = await me(B);
  check("carona: a Ana sai do carro e o Beto desce junto, a pé, com aviso", /De carona com Ana/.test(again) && dropped && pDrop.y > -1, `"${again}", Beto em ${f1(pDrop.x)}, ${f1(pDrop.y)}, ${f1(pDrop.z)}, toast "${await toastOf(B)}"`);
}

// 9e. assalto em grupo (v0.33.0): a Ana assalta com o Beto perto; o dinheiro é
// dividido entre os dois e a polícia vai atrás dos dois. Com o Beto longe, não divide.
{
  const roster = (await on(A)).roster;
  const idA = roster.find((r) => r.name === "Ana").id;
  const idB = roster.find((r) => r.name === "Beto").id;
  const money = (page) => g(page, () => window.__gco.city().money);
  const seen = (page, id, x, z) => until(page, ([i, px, pz]) => {
    const r = window.__gco.online()?.remotes.find((q) => q.id === i);
    return !!r && r.x !== null && Math.hypot(r.x - px, r.z - pz) < 6;
  }, [id, x, z], 120_000);
  // onde cada um está e onde vê o outro (para o detalhe, se não se acharem)
  const where = async () => {
    const view = (page, id) => g(page, (i) => {
      const p = window.__gco.player();
      const r = window.__gco.online()?.remotes.find((q) => q.id === i);
      return { eu: [Math.round(p.x), Math.round(p.z)], estado: window.__gco.state(), carro: !!window.__gco.car(), outro: r ? [r.x === null ? null : Math.round(r.x), r.z === null ? null : Math.round(r.z), r.riding ? "de carona" : "a pé"] : null };
    }, id);
    return JSON.stringify({ Ana: await view(A, idB), Beto: await view(B, idA) });
  };
  for (const p of [A, B]) {
    await g(p, () => window.__gco.clearWanted());
    await g(p, () => window.__gco.setHealth(100));
  }
  await g(A, () => window.__gco.teleport(150, 27.6, -Math.PI / 2));
  await g(B, () => window.__gco.teleport(175, 27.6, -Math.PI / 2));
  await settle(A);
  await settle(B);
  const near = (await seen(A, idB, 175, 27.6)) && (await seen(B, idA, 150, 27.6));
  const nearAt = near ? "" : ` ${await where()}`;
  for (const p of [A, B]) await g(p, () => window.__gco.setMoney(1000));
  const rob = await g(A, () => window.__gco.robNow());
  const gotA = await until(A, () => !!window.__gco.online()?.heist, null, 20_000);
  const gotB = await until(B, () => !!window.__gco.online()?.heist, null, 20_000);
  const hA = (await on(A)).heist;
  const hB = (await on(B)).heist;
  const [mA, mB] = [await money(A), await money(B)];
  check(
    "assalto em grupo: a Ana assalta com o Beto a 25 m e o dinheiro é dividido entre os dois (direto na carteira)",
    near && !!rob?.shared && gotA && gotB && hA.total === rob.loot && hA.by === idA && JSON.stringify(hA.ids) === JSON.stringify([idA, idB]) && hA.gain + hB.gain === rob.loot && hA.gain >= hB.gain && hB.gain > 0 && mA === 1000 + hA.gain && mB === 1000 + hB.gain,
    `perto ${near}${nearAt}, assalto ${JSON.stringify(rob)}, Ana ${JSON.stringify(hA && { gain: hA.gain, ids: hA.ids })} R$ ${mA}, Beto ${JSON.stringify(hB && { gain: hB.gain })} R$ ${mB}`,
  );
  const wA = await g(A, () => window.__gco.city().wanted);
  const wB = await until(B, () => window.__gco.city().wanted > 0, null, 10_000);
  const toldB = ((await on(B)).feed ?? []).some((l) => l.startsWith(`Ana assaltou ${rob?.name} com você. Sua parte: `));
  const toldA = ((await on(A)).feed ?? []).some((l) => l.startsWith("Assalto em grupo com Beto: "));
  check("assalto em grupo: a polícia vai atrás dos dois, e cada um recebe o aviso da sua parte", wA > 0 && wB && toldA && toldB, `estrelas Ana ${wA}, Beto ${await g(B, () => window.__gco.city().wanted)}; Ana ${JSON.stringify((await on(A)).feed.slice(-1))}; Beto ${JSON.stringify((await on(B)).feed.slice(-1))}`);
  await shot(B, "9e-assalto");
  // o Beto longe (300 m): a Ana assalta sozinha, o dinheiro cai no balcão e o Beto não ganha nada
  for (const p of [A, B]) await g(p, () => window.__gco.clearWanted());
  await g(B, () => window.__gco.teleport(450, 27.6, -Math.PI / 2));
  await settle(B);
  const far = await seen(A, idB, 450, 27.6);
  for (const p of [A, B]) await g(p, () => window.__gco.setMoney(1000));
  const before = JSON.stringify((await on(B)).heist);
  const rob2 = await g(A, () => window.__gco.robNow());
  await wait(3000);
  const [mA2, mB2] = [await money(A), await money(B)];
  const after = JSON.stringify((await on(B)).heist);
  check("assalto sozinho (o Beto a 300 m): sem divisão, o dinheiro cai no balcão e o Beto não ganha nada", far && !!rob2 && rob2.shared === false && mA2 === 1000 && mB2 === 1000 && before === after, `longe ${far}, assalto ${JSON.stringify(rob2)}, Ana R$ ${mA2}, Beto R$ ${mB2}`);
  for (const p of [A, B]) await g(p, () => window.__gco.clearWanted());
  await g(B, () => window.__gco.teleport(158, 27.6, -Math.PI / 2));
  await settle(B);
}

// 10. Beto sai da sala pelo menu
{
  await menuOnline(B);
  await B.click('#online [data-oact="sair"]');
  const left = await until(B, () => window.__gco.online()?.status === "pronto", null, 20_000);
  const toast = await until(A, () => /Beto saiu da sala/.test(document.querySelector(".toast")?.textContent ?? ""), null, 20_000);
  const oa = await on(A);
  const obb = await on(B);
  check("Beto sai da sala: some para a Ana, que recebe o aviso", left && toast && oa.remotes.length === 0 && obb.remotes.length === 0 && oa.roster.length === 1);
  await B.click('#online [data-oact="voltar"]');
}

// 11. o dono sai: a sala passa para quem fica
{
  await g(B, (c) => window.__gco.onlineStart("Beto", c), code);
  await until(B, () => window.__gco.online()?.status === "na-sala", null, 30_000);
  await until(A, () => window.__gco.online()?.roster.length === 2, null, 20_000);
  await g(A, () => window.__gco.onlineClose());
  const host = await until(B, () => window.__gco.online()?.host === true, null, 20_000);
  const toast = await toastOf(B);
  check("Ana (que comanda) fecha o online: a sala passa para o Beto, com aviso", host && /Agora a sala é sua/.test(toast), toast);
  const oa = await on(A);
  check("Ana fora: desligada, sem jogadores remotos", oa.status === "desligado" && oa.remotes.length === 0);
}

// 12. código que não existe
{
  await menuOnline(A);
  await A.fill("#online .online-codigo", "ZZZZZ");
  await A.click('#online [data-oact="entrar"]');
  const err = await until(A, () => /Não existe sala/.test(document.querySelector("#online .online-status")?.textContent ?? ""), null, 15_000);
  check("código que não existe: aviso na tela", err, await g(A, () => document.querySelector("#online .online-status").textContent));
  await shot(A, "8-codigo-errado");
  await A.click('#online [data-oact="voltar"]');
}

// 13. o servidor cai: quem está na sala recebe o aviso
{
  srv.kill("SIGKILL");
  const ok = await until(B, () => window.__gco.online()?.status === "desligado", null, 15_000);
  const toast = await toastOf(B);
  check("servidor caiu: Beto recebe o aviso e fica desligado", ok && /conexão com o servidor caiu/i.test(toast), toast);
}

check("sem erros no console (Ana)", errors.A.length === 0, errors.A.slice(0, 3).join(" | "));
check("sem erros no console (Beto)", errors.B.length === 0, errors.B.slice(0, 3).join(" | "));

// 14. pelo menu inicial (sem entrar no jogo antes): Online → Criar sala → Jogar.
// O menu abre antes de os gráficos ficarem prontos; o "Jogar" acende quando ficam.
{
  srv = startServer();
  for (let i = 0; i < 50 && !(await health()); i++) await wait(200);
  await A.context().close();
  await B.context().close();
  errors.C = [];
  const ctx = await browser.newContext({ viewport: { width: 640, height: 360 }, deviceScaleFactor: 1 });
  const C = await ctx.newPage();
  C.setDefaultTimeout(120_000); // CI lento: clique e espera com folga
  C.on("pageerror", (e) => errors.C.push(e.message));
  C.on("console", (m) => {
    if (m.type() === "error" && !/getBoundingBoxRenderer|getOutlineRenderer/.test(m.text())) errors.C.push(m.text());
  });
  await C.goto(`http://localhost:${PORT}/?test=1&dynres=0&quality=low&hora=10&online=ws://localhost:${WS_PORT}`);
  const title = await until(C, () => {
    const el = document.querySelector("#title");
    return !!el && !el.classList.contains("hidden") && !!window.__gco;
  }, null, 600_000);
  await C.click('#title [data-act="online"]');
  await C.fill("#online .online-nome", "Caio");
  await C.click('#online [data-oact="criar"]');
  const room = await until(C, () => /^[A-Z2-9]{5}$/.test(document.querySelector("#online .online-sala b")?.textContent ?? ""), null, 30_000);
  const early = await g(C, () => document.querySelector('#online [data-oact="jogar"]')?.disabled === true);
  const lit = await until(C, () => {
    const b = document.querySelector('#online [data-oact="jogar"]');
    return !!b && !b.classList.contains("hidden") && !b.disabled;
  }, null, 600_000);
  await C.click('#online [data-oact="jogar"]');
  const playing = await until(C, () => window.__gco.state() === "playing", null, 30_000);
  const st = await g(C, () => ({ status: window.__gco.online()?.status, badge: !document.querySelector(".online-hud").classList.contains("hidden") }));
  check("pelo menu inicial: Online, Criar sala e Jogar (o botão acende quando o jogo fica pronto)", title && room && lit && playing && st.status === "na-sala" && st.badge, JSON.stringify({ title, room, apagadoNoInicio: early, lit, playing, ...st }));
  check("sem erros no console (Caio)", errors.C.length === 0, errors.C.slice(0, 3).join(" | "));
}
fs.writeFileSync(path.join(OUT, "online-servidor.log"), srvLog);
await browser.close();
server.close();
srv.kill();
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} passaram`);
process.exit(failed ? 1 : 0);
