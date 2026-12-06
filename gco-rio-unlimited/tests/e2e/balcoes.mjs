// Teste de ponta a ponta do comércio de balcão (v0.17.0): lojas de balcão nos
// bairros novos (compra pela calçada, atendente atrás do balcão, assalto),
// lotérica e caixas eletrônicos 24h (saque e depósito), ambulantes com
// carrinho no calçadão e nas praças (compra e assalto), ícones no mapa.
// Uso: npm run build && node tests/e2e/balcoes.mjs
import { chromium } from "playwright";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve("dist");
const OUT = path.resolve("tests/e2e/output");
const PORT = 4364;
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
  await until((a) => window.__gco.simTime() > a.t0 + a.s, { t0, s }, 120_000);
};
const shot = (name) => page.screenshot({ path: path.join(OUT, `balcoes-${name}.png`) });

await page.goto(`http://localhost:${PORT}/?test=1&autostart=1&dynres=0&quality=low`);
await until(() => window.__gco?.state() === "playing" && window.__gco.cityReady(), null, 300_000);
check("cidade ligada", true);

// ---- 1. quantos balcões há e onde
const counters = await gco(() => window.__gco.counters());
const stats = await gco(() => window.__gco.balcoesStats());
const kinds = (k) => counters.filter((c) => c.kind === k);
const shops = counters.filter((c) => c.kind !== "atm" && c.kind !== "ambulante");
check(
  "12 lojas de balcão nos cinco bairros, 8 caixas 24h e 10 ambulantes",
  shops.length === 12 && kinds("atm").length === 8 && kinds("ambulante").length === 10 && stats.shops === 12 && stats.carts === 10 && stats.atms === 8 && new Set(shops.map((c) => c.district)).size === 5,
  `${shops.length} lojas (${[...new Set(shops.map((c) => c.district))].join(", ")}), ${kinds("atm").length} caixas, ${kinds("ambulante").length} ambulantes; montados ${stats.shops}/${stats.atms}/${stats.carts}`,
);
const byName = Object.fromEntries(counters.map((c) => [c.name, c]));

/** Vai até o balcão: chega perto, espera o atendente aparecer e vira de frente para ele. */
const goCounter = async (c) => {
  const face = c.clerk ?? c.at;
  await gco((a) => window.__gco.teleport(a.x, a.z, Math.atan2(a.fx - a.x, a.fz - a.z)), { x: c.x, z: c.z, fx: face.x, fz: face.z });
  let clerk = null;
  if (c.clerk) {
    await until((id) => !!window.__gco.clerk(id), c.id, 150_000).catch(() => null);
    clerk = await gco((id) => window.__gco.clerk(id), c.id);
  }
  await simWait(0.4);
  return clerk;
};
const openPanel = async () => {
  await page.keyboard.press("KeyE");
  return ok(until(() => !!window.__gco.commerce().panel, null, 15_000));
};
const closePanel = async () => {
  await page.keyboard.press("KeyE");
  await until(() => !window.__gco.commerce().panel, null, 10_000).catch(() => null);
};

// ---- 2. bar do Centro Antigo: o atendente atrás do balcão, compra pela calçada
const bar = byName["Bar do Arlindo"];
const clerk = await goCounter(bar);
check("o atendente do Bar do Arlindo aparece atrás do balcão, no piso da loja", !!clerk && clerk.alive && Math.hypot(clerk.x - bar.clerk.x, clerk.z - bar.clerk.z) < 0.3 && Math.abs(clerk.y - bar.clerk.y) < 0.3, clerk ? `(${clerk.x.toFixed(1)}, ${clerk.y.toFixed(2)}, ${clerk.z.toFixed(1)})` : "não apareceu");
await gco(() => {
  window.__gco.setHealth(40);
  window.__gco.setMoney(500);
});
const focus = await gco(() => window.__gco.focus());
check("aviso de compra na calçada em frente ao balcão", focus === bar.id, `foco: ${focus}`);
let opened = await openPanel();
const title = await gco(() => window.__gco.commerce().panel);
check("o painel do bar abre com E", opened && title === "Bar do Arlindo", `painel: ${title}`);
await page.keyboard.press("Digit3");
await simWait(0.2);
let c0 = await gco(() => window.__gco.city());
check("comprar no bar: paga e recupera vida", c0.money < 500 && c0.health > 40, `R$ ${c0.money}, vida ${c0.health}`);
await shot("bar-painel");
await closePanel();
// o atendente parado de verdade (animação tocando), e não na pose de repouso (braços abertos em "T")
const posed = await gco((id) => window.__gco.clerk(id), bar.id);
check("o atendente está animado, não de braços abertos", !!posed && /Idle/.test(posed.anim ?? "") && posed.weight > 0.9, posed ? `${posed.anim}, peso ${posed.weight.toFixed(2)}` : "sumiu");

// ---- 3. não dá para pular o balcão (o balcão e a barreira de cima seguram)
const fwd = { x: Math.sin(bar.at.yaw), z: Math.cos(bar.at.yaw) };
await gco((a) => window.__gco.teleport(a.x, a.z, a.yaw + Math.PI), { x: bar.x, z: bar.z, yaw: bar.at.yaw });
await simWait(0.3);
await page.keyboard.down("KeyW");
for (let i = 0; i < 6; i++) {
  await page.keyboard.press("Space");
  await simWait(0.5);
}
await page.keyboard.up("KeyW");
await simWait(0.5);
const me = await gco(() => window.__gco.player());
// distância da frente do balcão (positivo: do lado da calçada)
const front = (me.x - bar.at.x) * fwd.x + (me.z - bar.at.z) * fwd.z - 0.31;
check("andando e pulando contra o balcão, o jogador fica do lado de fora", front > 0.1, `${front.toFixed(2)} m na frente do balcão`);

// ---- 4. lotérica: saque e depósito no balcão; caixa 24h no pilar
const lot = byName["Lotérica Aurora"];
await goCounter(lot);
await gco(() => window.__gco.setMoney(1000));
const bank0 = (await gco(() => window.__gco.commerce())).bank;
opened = await openPanel();
await page.keyboard.press("Digit1"); // depositar R$ 100
await simWait(0.2);
let cm = await gco(() => window.__gco.commerce());
c0 = await gco(() => window.__gco.city());
check("lotérica: depositar R$ 100", opened && cm.bank === bank0 + 100 && c0.money === 900, `conta R$ ${bank0} → ${cm.bank}, mão R$ ${c0.money}`);
await shot("loterica");
await closePanel();
const atm = byName["Caixa 24h · Lotérica Aurora"];
await goCounter(atm);
const fa = await gco(() => window.__gco.focus());
opened = await openPanel();
await page.keyboard.press("Digit4"); // sacar R$ 100
await simWait(0.2);
cm = await gco(() => window.__gco.commerce());
c0 = await gco(() => window.__gco.city());
check("caixa 24h no pilar da lotérica: sacar R$ 100", fa === atm.id && opened && cm.bank === bank0 && c0.money === 1000, `foco ${fa}, conta R$ ${cm.bank}, mão R$ ${c0.money}`);
await closePanel();

// ---- 5. caixa eletrônico da calçada da orla
const orlaAtm = kinds("atm").find((c) => c.district === "orla");
await goCounter(orlaAtm);
const fo = await gco(() => window.__gco.focus());
opened = await openPanel();
const t2 = await gco(() => window.__gco.commerce().panel);
await page.keyboard.press("Digit1");
await simWait(0.2);
cm = await gco(() => window.__gco.commerce());
check("caixa 24h na calçada da orla: abre e deposita", fo === orlaAtm.id && opened && /Caixa 24h/.test(t2 ?? "") && cm.bank === bank0 + 100, `${t2}, conta R$ ${cm.bank}`);
await closePanel();
await gco((a) => window.__gco.teleport(a.x - Math.sin(a.yaw) * 4, a.z - Math.cos(a.yaw) * 4, a.yaw), { x: orlaAtm.at.x, z: orlaAtm.at.z, yaw: orlaAtm.at.yaw + Math.PI });
await simWait(1);
await shot("caixa-orla");

// ---- 6. ambulante do calçadão: compra
const pip = byName["Pipoca do Tião"];
const vendor = await goCounter(pip);
await gco(() => {
  window.__gco.setHealth(50);
  window.__gco.setMoney(200);
});
check("o ambulante aparece atrás do carrinho, no calçadão", !!vendor && vendor.alive && Math.hypot(vendor.x - pip.clerk.x, vendor.z - pip.clerk.z) < 0.3, vendor ? `(${vendor.x.toFixed(1)}, ${vendor.z.toFixed(1)})` : "não apareceu");
await simWait(0.6);
const vposed = await gco((id) => window.__gco.clerk(id), pip.id);
check("o ambulante está animado, não de braços abertos", !!vposed && /Idle/.test(vposed.anim ?? "") && vposed.weight > 0.9, vposed ? `${vposed.anim}, peso ${vposed.weight.toFixed(2)}` : "sumiu");
const fv = await gco(() => window.__gco.focus());
opened = await openPanel();
await page.keyboard.press("Digit1");
await simWait(0.2);
c0 = await gco(() => window.__gco.city());
check("comprar pipoca no carrinho: paga e recupera vida", fv === pip.id && opened && c0.money === 194 && c0.health > 50, `foco ${fv}, R$ ${c0.money}, vida ${c0.health}`);
await closePanel();
await gco((a) => window.__gco.teleport(a.x + Math.sin(a.yaw) * 3.5, a.z + Math.cos(a.yaw) * 3.5, a.yaw + Math.PI), { x: pip.x, z: pip.z, yaw: Math.atan2(pip.x - pip.clerk.x, pip.z - pip.clerk.z) });
await simWait(1);
await shot("ambulante-orla");

/** Assalto: mira no atendente (ou no ambulante) até ele entregar o dinheiro. */
const rob = async (c) => {
  await goCounter(c);
  await gco(() => {
    window.__gco.setArmed(true);
    window.__gco.clearWanted();
  });
  const money0 = (await gco(() => window.__gco.city())).money;
  await page.mouse.move(480, 270);
  await page.mouse.down({ button: "right" });
  const t0 = Date.now();
  let robbed = false;
  let progress = 0;
  while (Date.now() - t0 < 120_000) {
    const q = await gco((id) => window.__gco.clerk(id), c.id);
    if (q) await gco((p) => window.__gco.aimAt(p.x, p.y + 1.1, p.z), q);
    const d = await gco(() => window.__gco.commerce());
    progress = Math.max(progress, d.robbing);
    if (d.closed.includes(c.id)) {
      robbed = true;
      break;
    }
    await page.waitForTimeout(150);
  }
  await page.mouse.up({ button: "right" });
  const q = await gco((id) => window.__gco.clerk(id), c.id);
  const after = await gco(() => window.__gco.city());
  // o dinheiro cai na frente do balcão: anda em cima para pegar
  await gco((a) => window.__gco.teleport(a.x, a.z, 0), c);
  await simWait(1.5);
  const picked = (await gco(() => window.__gco.city())).money - money0;
  const prompt = await gco(() => window.__gco.focus());
  return { robbed, progress, cower: q?.cower ?? 0, wanted: after.wanted, picked, prompt, secs: (Date.now() - t0) / 1000 };
};

// ---- 7. assalto ao ambulante e a uma loja de balcão
const dog = byName["Dogão do Calçadão"];
let r = await rob(dog);
check("assalto ao ambulante: ele se abaixa, entrega pouco dinheiro e a polícia é chamada", r.robbed && r.cower > 0 && r.wanted >= 2 && r.picked >= 40 && r.picked <= 150, `mira ${r.robbed ? "completa" : `${r.progress.toFixed(1)} s`}, R$ ${r.picked} no chão, alerta ${r.wanted}`);
const praca = byName["Bar da Praça"];
r = await rob(praca);
check("assalto ao Bar da Praça (Vila Aurora): o atendente entrega o caixa", r.robbed && r.cower > 0 && r.wanted >= 2 && r.picked >= 120 && r.picked <= 380, `mira ${r.robbed ? "completa" : `${r.progress.toFixed(1)} s`}, R$ ${r.picked} no chão, alerta ${r.wanted}`);
const closedPrompt = await gco((id) => {
  window.__gco.clearWanted();
  return window.__gco.commerce().closed.includes(id);
}, praca.id);
check("depois do assalto, o bar fica fechado", closedPrompt);
await gco(() => window.__gco.setArmed(false));

// ---- 8. ambulante numa praça (Largo da Matriz) e a fachada de uma loja de balcão
const mat = byName["Pipoca da Matriz"];
const vm = await goCounter(mat);
check("ambulante no Largo da Matriz, na praça", !!vm && vm.alive && Math.abs(vm.y - mat.clerk.y) < 0.4, vm ? `(${vm.x.toFixed(1)}, ${vm.y.toFixed(2)}, ${vm.z.toFixed(1)})` : "não apareceu");
const arl = byName["Bar do Arlindo"];
await gco((a) => window.__gco.teleport(a.x + Math.sin(a.yaw) * 9, a.z + Math.cos(a.yaw) * 9, a.yaw + Math.PI), { x: arl.at.x, z: arl.at.z, yaw: arl.at.yaw });
await simWait(1.2);
await shot("bar-fachada");

// ---- 9. no mapa grande: legenda com lotérica, caixa 24h e ambulante
await page.keyboard.press("KeyM");
opened = await ok(until(() => window.__gco.state() === "paused" && !document.querySelector("#mapa").classList.contains("hidden"), null, 30_000));
const legend = await gco(() => document.querySelector("#mapa .mapa-legenda").textContent);
check("legenda do mapa: lotérica, caixa eletrônico 24h e ambulante", opened && /Lotérica/.test(legend) && /Caixa eletrônico 24h/.test(legend) && /Ambulante/.test(legend));
await page.keyboard.press("KeyM");

check("nenhum erro no console", errors.length === 0, errors.slice(0, 3).join(" | "));
await browser.close();
server.close();
const passed = results.filter((r) => r.ok).length;
console.log(`\n${passed}/${results.length} verificações do comércio de balcão passaram.`);
process.exit(passed === results.length ? 0 : 1);
