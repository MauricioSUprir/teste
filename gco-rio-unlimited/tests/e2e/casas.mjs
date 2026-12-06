// Teste de ponta a ponta dos imóveis e esconderijos (v0.20.0): três imóveis à
// venda (placa VENDE-SE, porta trancada), compra com o dinheiro na mão e o
// resto do banco (e recusa sem dinheiro), porta destrancada depois de comprar,
// cama (não dá para dormir com a polícia atrás; dormindo passam 8 horas, a
// vida enche e o jogo salva), armário (guardar e pegar munição e colete), a
// polícia perdendo o rastro mais rápido com o jogador escondido em casa, o
// ícone no mapa virando "esconderijo" e tudo continuando lá depois de recarregar.
// Uso: npm run build && node tests/e2e/casas.mjs
import { chromium } from "playwright";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve("dist");
const OUT = path.resolve("tests/e2e/output");
const PORT = 4374;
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
const simWait = async (s) => {
  const t0 = await gco(() => window.__gco.simTime());
  await until((a) => window.__gco.simTime() > a.t0 + a.s, { t0, s }, 240_000);
};
const shot = (name) => page.screenshot({ path: path.join(OUT, `casas-${name}.png`) });
const toast = () => gco(() => document.querySelector(".toast")?.textContent ?? "");
const homes = () => gco(() => window.__gco.homes());
const f2 = (n) => (typeof n === "number" ? n.toFixed(2) : String(n));
const boot = async () => {
  await until(() => window.__gco?.state() === "playing" && window.__gco.cityReady(), null, 400_000);
  await gco(() => {
    document.querySelector(".hint")?.classList.add("hidden");
    window.__gco.setHour(14);
  });
};
const openPanel = async () => {
  await page.keyboard.press("KeyE");
  return ok(until(() => !!window.__gco.commerce().panel, null, 15_000));
};
const closePanel = async () => {
  await page.keyboard.press("KeyE");
  await until(() => !window.__gco.commerce().panel, null, 10_000).catch(() => null);
};
/** Quanto o jogador entrou pela porta (metros para dentro; negativo = na calçada). */
const inward = async (h) => {
  const me = await gco(() => window.__gco.player());
  return (me.x - h.door.x) * Math.sin(h.inwardYaw) + (me.z - h.door.z) * Math.cos(h.inwardYaw) - 0.9;
};
const goTo = async (spot, yaw) => {
  await gco((a) => window.__gco.teleport(a.x, a.z, a.yaw), { ...spot, yaw });
  await simWait(0.6);
};

await page.goto(`http://localhost:${PORT}/?test=1&autostart=1&dynres=0&quality=low`);
await boot();

// ---- 1. três imóveis à venda, trancados e com a placa
let hs = await homes();
check(
  "três imóveis à venda (um de cada preço), trancados e com a placa VENDE-SE",
  hs.list.length === 3 && hs.list.every((h) => h.locked && !h.owned && h.plaque) && hs.list[0].price < hs.list[1].price && hs.list[1].price < hs.list[2].price,
  hs.list.map((h) => `${h.name} R$ ${h.price}${h.locked ? " trancado" : ""}${h.plaque ? " placa" : ""}`).join(", "),
);
check("no mapa os três aparecem como imóvel à venda", hs.markers.length === 3 && hs.markers.every((m) => m.kind === "imovel"), hs.markers.map((m) => m.kind).join(", "));
const H = hs.list[0]; // a quitinete (a mais barata)

// ---- 2. a porta trancada não deixa entrar
await goTo(H.door, H.inwardYaw);
await shot("fachada");
await page.keyboard.down("KeyW");
await simWait(2.5);
await page.keyboard.up("KeyW");
let depth = await inward(H);
hs = await homes();
check("trancado: andando contra a porta, o jogador fica na calçada", depth < 0.05, `${f2(depth)} m para dentro, porta aberta ${f2(hs.list[0].doorOpen)}`);
await goTo(H.door, H.inwardYaw);
let focus = await gco(() => window.__gco.focus());
check("na porta aparece o aviso de compra", focus === `${H.id}-venda`, `foco: ${focus}`);

// ---- 3. sem dinheiro, não compra
await gco(() => {
  window.__gco.setMoney(300);
  window.__gco.setBank(200);
});
let opened = await openPanel();
let title = await gco(() => window.__gco.commerce().panel);
check("o painel de venda abre com E", opened && /à venda/.test(title ?? ""), `painel: ${title}`);
await page.keyboard.press("Digit1");
await simWait(0.2);
hs = await homes();
let c0 = await gco(() => window.__gco.city());
let cm = await gco(() => window.__gco.commerce());
check("sem dinheiro (mão + banco) não compra e não cobra nada", !hs.list[0].owned && hs.list[0].locked && c0.money === 300 && cm.bank === 200, `mão R$ ${c0.money}, banco R$ ${cm.bank}`);

// ---- 4. compra: o que tem na mão e o resto do banco
await gco(() => {
  window.__gco.setMoney(1000);
  window.__gco.setBank(800);
});
await page.keyboard.press("Digit1");
await simWait(0.3);
hs = await homes();
c0 = await gco(() => window.__gco.city());
cm = await gco(() => window.__gco.commerce());
check(
  `comprou a ${H.name}: R$ 1.000 da mão e R$ ${H.price - 1000} do banco`,
  hs.list[0].owned && c0.money === 0 && cm.bank === 800 - (H.price - 1000),
  `mão R$ ${c0.money}, banco R$ ${cm.bank}`,
);
check("comprado: destranca e a placa sai; os outros continuam à venda", !hs.list[0].locked && !hs.list[0].plaque && hs.list[1].locked && hs.list[1].plaque && hs.list[2].locked);
check("no mapa o comprado vira esconderijo", hs.markers.filter((m) => m.kind === "esconderijo").length === 1 && hs.markers.filter((m) => m.kind === "imovel").length === 2, hs.markers.map((m) => m.kind).join(", "));
await closePanel();
focus = await gco(() => window.__gco.focus());
check("o aviso de compra some (não dá para comprar de novo)", focus !== `${H.id}-venda`, `foco: ${focus}`);

// ---- 5. agora a porta abre e dá para entrar
await goTo(H.door, H.inwardYaw);
await page.keyboard.down("KeyW");
await simWait(3);
await page.keyboard.up("KeyW");
await simWait(0.5);
depth = await inward(H);
let ps = await gco(() => window.__gco.placeState());
hs = await homes();
check("comprado: o jogador entra andando", depth > 1 && ps.current === H.id && ps.indoor > 0.5, `${f2(depth)} m para dentro, lugar ${ps.current}, dentro ${f2(ps.indoor)}`);
check("dentro de casa conta como esconderijo", hs.inOwnHome && hs.hiding, `em casa ${hs.inOwnHome}, escondido ${hs.hiding}`);
await gco((a) => window.__gco.setYaw(a.yaw + Math.PI * 0.15), { yaw: H.inwardYaw });
await simWait(0.5);
await shot("dentro");

// ---- 6. a cama: com a polícia atrás não dorme; sem ela, 8 horas, vida cheia, jogo salvo
await goTo(H.bed, H.inwardYaw + Math.PI / 2);
focus = await gco(() => window.__gco.focus());
check("perto da cama aparece o aviso de dormir", focus === `${H.id}-cama`, `foco: ${focus}`);
await gco(() => window.__gco.setWanted(2));
let h0 = await gco(() => window.__gco.clock());
await page.keyboard.press("KeyE");
await simWait(0.2);
let t = await toast();
let h1 = await gco(() => window.__gco.clock());
check("com a polícia atrás não dá para dormir", /polícia/.test(t) && Math.abs(h1 - h0) < 0.5, `aviso: "${t}", relógio ${f2(h0)} → ${f2(h1)}`);
await gco(() => {
  window.__gco.policeClear();
  window.__gco.clearWanted();
  window.__gco.setHealth(30);
});
await simWait(0.5);
h0 = await gco(() => window.__gco.clock());
await page.keyboard.press("KeyE");
await simWait(0.3);
t = await toast();
h1 = await gco(() => window.__gco.clock());
const hp = await gco(() => window.__gco.playerHealth());
const passed = (((h1 - h0) % 24) + 24) % 24;
check("dormir: passam 8 horas e a vida enche", Math.abs(passed - 8) < 0.2 && hp >= 100 && /dormiu/.test(t), `${f2(h0)}h → ${f2(h1)}h, vida ${hp}, aviso: "${t}"`);
let saved = await gco(() => JSON.parse(localStorage.getItem("gco.comercio") ?? "{}"));
check("dormir salva o jogo (o imóvel fica gravado)", Array.isArray(saved.homes) && saved.homes.includes(H.id), JSON.stringify(saved.homes));
await gco(() => window.__gco.setHour(14));

// ---- 7. o armário: guarda e pega munição e colete
await goTo(H.stash, H.inwardYaw);
focus = await gco(() => window.__gco.focus());
check("perto do armário aparece o aviso", focus === `${H.id}-armario`, `foco: ${focus}`);
await gco(() => window.__gco.setGear(100, 60));
opened = await openPanel();
title = await gco(() => window.__gco.commerce().panel);
check("o armário abre com E", opened && /Armário/.test(title ?? ""), `painel: ${title}`);
await page.keyboard.press("Digit1");
await simWait(0.2);
await page.keyboard.press("Digit3");
await simWait(0.2);
let g = await gco(() => window.__gco.gear());
hs = await homes();
check("guardou 100 balas e o colete (60)", g.reserve === 0 && g.armor === 0 && hs.stash.ammo === 100 && hs.stash.armor === 60, `com você ${g.reserve} balas e colete ${g.armor}; no armário ${hs.stash.ammo} e ${hs.stash.armor}`);
await shot("armario");
await page.keyboard.press("Digit2");
await simWait(0.2);
await page.keyboard.press("Digit4");
await simWait(0.2);
g = await gco(() => window.__gco.gear());
hs = await homes();
check("pegou a munição e vestiu o colete de volta", g.reserve === 100 && g.armor === 60 && hs.stash.ammo === 0 && hs.stash.armor === 0, `com você ${g.reserve} balas e colete ${g.armor}; no armário ${hs.stash.ammo} e ${hs.stash.armor}`);
// deixa 100 balas guardadas para conferir depois de recarregar
await page.keyboard.press("Digit1");
await simWait(0.2);
await closePanel();

// ---- 8. escondido em casa, a polícia perde o rastro mais rápido
await goTo(H.center, H.inwardYaw);
await gco(() => {
  window.__gco.policeClear();
  window.__gco.setWanted(1);
});
const a = await gco(() => ({ t: window.__gco.simTime(), ...window.__gco.homes() }));
await simWait(2);
const b = await gco(() => ({ t: window.__gco.simTime(), ...window.__gco.homes() }));
const rate = (b.unseen - a.unseen) / (b.t - a.t);
check("em casa, o alerta some umas 4 vezes mais rápido", b.hiding && b.wanted === 1 && rate > 2.5, `escondido ${b.hiding}, ${f2(rate)} s de alerta por segundo`);
const lost = await ok(until(() => window.__gco.homes().wanted === 0, null, 120_000));
check("e some de vez em poucos segundos (sozinho, sem sair de casa)", lost);

// ---- 9. depois de recarregar continua seu (porta aberta, placa fora, armário)
await page.reload();
await boot();
hs = await homes();
const H2 = hs.list.find((h) => h.id === H.id);
check(
  "recarregou: o esconderijo continua seu, destrancado e com as balas no armário",
  !!H2 && H2.owned && !H2.locked && !H2.plaque && hs.stash.ammo === 100 && hs.list.filter((h) => h.locked).length === 2,
  H2 ? `seu ${H2.owned}, trancado ${H2.locked}, armário ${hs.stash.ammo} balas` : "sumiu",
);
check("sem erros na página", errors.length === 0, errors.slice(0, 3).join(" | "));

await browser.close();
server.close();
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} verificações passaram`);
process.exit(failed.length ? 1 : 0);
