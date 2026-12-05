// Teste de ponta a ponta dos estabelecimentos: entrar andando pela porta,
// vidro que bloqueia, atendente, compra, banco, roupa, assalto, garagem que
// guarda o carro (mesmo recarregando a página) e pintura na oficina.
// Uso: npm run build && node tests/e2e/interiors.mjs
import { chromium } from "playwright";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve("dist");
const OUT = path.resolve("tests/e2e/output");
const PORT = 4334;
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
const until = (fn, arg, timeout = 120_000) => page.waitForFunction(fn, arg, { timeout, polling: 200 });
const gco = (fn, arg) => page.evaluate(fn, arg);
const shot = (name) => page.screenshot({ path: path.join(OUT, `interiores-${name}.png`) });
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
});

const places = await gco(() => window.__gco.places());
const kinds = new Set(places.map((p) => p.kind));
check("estabelecimentos de vários tipos pela cidade", places.length >= 20 && kinds.size >= 10, `${places.length} lugares, ${kinds.size} tipos`);
const byKind = (k) => places.find((p) => p.kind === k);

/** Fica de frente para a porta, do lado de fora, olhando para dentro. */
const outside = async (p, dist = 2.2, side = 0) => {
  const dx = p.center.x - p.door.x;
  const dz = p.center.z - p.door.z;
  const L = Math.hypot(dx, dz);
  const [ox, oz] = [dx / L, dz / L];
  // `side` anda ao longo da fachada (para parar na frente do vidro)
  const x = p.door.x - ox * (dist - 1.2) + oz * side;
  const z = p.door.z - oz * (dist - 1.2) - ox * side;
  await gco(([a, b, y]) => window.__gco.teleport(a, b, y), [x, z, Math.atan2(ox, oz)]);
};
const walk = async (ms) => {
  await page.keyboard.down("KeyW");
  await page.waitForTimeout(ms);
  await page.keyboard.up("KeyW");
};
/** Anda para a frente até `fn(arg)` ficar verdadeiro (o navegador sem GPU roda a ~1 quadro/s). */
const walkUntil = async (fn, arg, timeout) => {
  await page.keyboard.down("KeyW");
  const ok = await until(fn, arg, timeout).then(() => true, () => false);
  await page.keyboard.up("KeyW");
  return ok;
};

// ---------------- entrar andando pela porta
const shop = byKind("lanchonete");
await outside(shop);
await page.waitForTimeout(400);
await walkUntil((id) => window.__gco.placeState().current === id, shop.id, 45_000);
let st = await gco(() => window.__gco.placeState());
check("entra andando pela porta da lanchonete", st.current === shop.id, `dentro de: ${st.current}`);
check("porta de vidro abriu com o jogador perto", (await gco((id) => window.__gco.places().find((q) => q.id === id).doorOpen, shop.id)) > 0.3);
await until(() => window.__gco.placeState().indoor > 0.6, null, 45_000).catch(() => null);
st = await gco(() => window.__gco.placeState());
check("exposição se adapta ao entrar", st.indoor > 0.6, `interior ${st.indoor.toFixed(2)}`);

// ---------------- vidro bloqueia (anda contra a vitrine, longe da porta)
const glassShop = byKind("padaria");
const shopW = await gco((id) => {
  const q = window.__gco.places().find((p) => p.id === id);
  return q;
}, glassShop.id);
await outside(shopW, 2.6, 2.4);
await page.waitForTimeout(300);
await walk(3000);
st = await gco(() => window.__gco.placeState());
const pf = await gco(() => window.__gco.player());
check("a vitrine de vidro bloqueia a passagem", st.current !== glassShop.id, `jogador em (${pf.x.toFixed(1)}, ${pf.z.toFixed(1)}), dentro de: ${st.current}`);

// ---------------- atendente e compra no balcão
const goCounter = async (p) => {
  const s = p.service;
  // primeiro chega no balcão (o pessoal de dentro só aparece com o jogador por perto)
  await gco(([a, b, y]) => window.__gco.teleport(a, b, y), [s.x, s.z, Math.atan2(p.center.x - s.x, p.center.z - s.z)]);
  if (p.kind !== "garagem" && p.kind !== "oficina") await until((id) => !!window.__gco.clerk(id), p.id, 150_000).catch(() => null);
  const c = await gco((id) => window.__gco.clerk(id), p.id);
  if (c) await gco(([a, b, y]) => window.__gco.teleport(a, b, y), [s.x, s.z, Math.atan2(c.x - s.x, c.z - s.z)]);
  await page.waitForTimeout(700);
  return c;
};
const clerk = await goCounter(shop);
check("atendente atrás do balcão", !!clerk && clerk.alive, clerk ? `(${clerk.x.toFixed(1)}, ${clerk.z.toFixed(1)}) ${clerk.anim}` : "não apareceu");
await gco(() => {
  window.__gco.setHealth(40);
  window.__gco.setMoney(500);
});
const focus = await gco(() => window.__gco.focus());
check("aviso de compra no balcão", focus === `${shop.id}-balcao`, `foco: ${focus}`);
await page.keyboard.press("KeyE");
await until(() => !!window.__gco.commerce().panel, null, 10_000).catch(() => null);
const panelVisible = await page.evaluate(() => !document.querySelector(".painel")?.classList.contains("hidden") && document.querySelectorAll(".painel li").length);
check("painel do balcão abre com E", !!panelVisible, `${panelVisible} opções`);
await shot("painel-lanchonete");
await page.keyboard.press("Digit1");
await page.waitForTimeout(400);
let c0 = await gco(() => window.__gco.city());
check("comprar lanche: paga e recupera vida", c0.money < 500 && c0.health > 40, `R$ ${c0.money}, vida ${c0.health}`);
await page.keyboard.press("KeyE");
await page.waitForTimeout(300);
check("E fecha o painel", !(await gco(() => window.__gco.commerce().panel)));

// ---------------- banco: depositar e sacar
const bank = byKind("banco");
await goCounter(bank);
await gco(() => window.__gco.setMoney(1000));
await page.keyboard.press("KeyE");
await until(() => !!window.__gco.commerce().panel, null, 10_000).catch(() => null);
await page.keyboard.press("Digit1"); // depositar R$ 100
await page.waitForTimeout(300);
let cm = await gco(() => window.__gco.commerce());
c0 = await gco(() => window.__gco.city());
check("depositar R$ 100 no banco", cm.bank === 100 && c0.money === 900, `conta R$ ${cm.bank}, mão R$ ${c0.money}`);
await page.keyboard.press("Digit3"); // depositar tudo
await page.waitForTimeout(300);
await page.keyboard.press("Digit4"); // sacar R$ 100
await page.waitForTimeout(300);
cm = await gco(() => window.__gco.commerce());
c0 = await gco(() => window.__gco.city());
check("depositar tudo e sacar R$ 100", cm.bank === 900 && c0.money === 100, `conta R$ ${cm.bank}, mão R$ ${c0.money}`);
await shot("banco");
await page.keyboard.press("KeyE");

// ---------------- loja de roupas: trocar de roupa
const clothes = byKind("roupas");
await goCounter(clothes);
await gco(() => window.__gco.setMoney(500));
const top0 = await gco(() => window.__gco.outfit());
await page.keyboard.press("KeyE");
await until(() => !!window.__gco.commerce().panel, null, 10_000).catch(() => null);
await page.keyboard.press("Digit1");
await until(() => window.__gco.outfit().index === 1, null, 20_000).catch(() => null);
const top1 = await gco(() => window.__gco.outfit());
check("comprar roupa troca a roupa do protagonista", top1.index === 1 && JSON.stringify(top1.top) !== JSON.stringify(top0.top), `roupa ${top1.index}, camiseta ${JSON.stringify(top1.top)}`);
await page.keyboard.press("KeyE");

// ---------------- assalto: apontar a pistola para o atendente
const target = byKind("padaria");
const tc = await goCounter(target);
await gco(() => {
  window.__gco.setArmed(true);
  window.__gco.clearWanted();
});
await page.mouse.move(480, 270);
await page.mouse.down({ button: "right" });
const t0 = Date.now();
let robbed = false;
let progress = 0;
// 3,5 s de jogo com a mira no atendente; sem placa de vídeo isso leva dezenas de quadros
while (Date.now() - t0 < 120_000) {
  const c = await gco((id) => window.__gco.clerk(id), target.id);
  if (c) await gco((q) => window.__gco.aimAt(q.x, q.y + 1.1, q.z), c);
  const d = await gco(() => window.__gco.commerce());
  progress = Math.max(progress, d.robbing);
  if (d.closed.includes(target.id)) {
    robbed = true;
    break;
  }
  await page.waitForTimeout(150);
}
await page.mouse.up({ button: "right" });
const after = await gco(() => window.__gco.city());
const tcAfter = await gco((id) => window.__gco.clerk(id), target.id);
check("assalto: atendente se abaixa e entrega o dinheiro", !!tc && robbed && !!tcAfter && tcAfter.cower > 0, tc ? `animação ${tcAfter?.anim}, cower ${tcAfter?.cower?.toFixed(1)}, mira ${robbed ? "completa" : `${progress.toFixed(1)} de 3,5 s`} em ${((Date.now() - t0) / 1000).toFixed(0)} s` : "sem atendente");
check("assalto sobe o alerta da polícia", after.wanted >= 2, `alerta ${after.wanted}`);
await shot("assalto");
const prompt = await gco(() => document.querySelector(".prompt span")?.textContent ?? "");
check("loja assaltada fica fechada", /fechado/i.test(prompt), prompt);
await gco(() => {
  window.__gco.setArmed(false);
  window.__gco.clearWanted();
});

// ---------------- garagem: carro guardado continua lá depois de recarregar
const garage = byKind("garagem");
await outside(garage, 0.2);
await page.waitForTimeout(300);
// carro novo 4 m à frente (dentro da garagem), sem entrar nele
await gco(() => window.__gco.spawnCar(2, 5, false));
await until((id) => !!window.__gco.commerce().garages[id], garage.id, 30_000).catch(() => null);
cm = await gco(() => window.__gco.commerce());
check("carro parado dentro da garagem fica guardado", !!cm.garages[garage.id], cm.garages[garage.id] ?? "nada guardado");

// ---------------- oficina: pintar o carro no elevador
const shopCar = byKind("oficina");
await outside(shopCar, 0.2);
await page.waitForTimeout(300);
await gco(() => window.__gco.spawnCar(0, 0, false));
await page.waitForTimeout(500);
await goCounter(shopCar);
await gco(() => window.__gco.setMoney(300));
await until(() => /Pintar/.test(document.querySelector(".prompt span")?.textContent ?? ""), null, 15_000).catch(() => null);
const carsBefore = await gco(() => window.__gco.cars());
await page.keyboard.press("KeyE");
await page.waitForTimeout(500);
c0 = await gco(() => window.__gco.city());
const toast = await gco(() => document.querySelector(".toast")?.textContent ?? "");
check("oficina pinta o carro e cobra", c0.money === 180 && /pintado/.test(toast), `${toast} · R$ ${c0.money} · ${carsBefore.length} carros`);
await shot("oficina");

// ---------------- recarrega: dinheiro no banco, roupa e carro na garagem continuam
await page.reload();
await until(() => window.__gco?.state() === "playing" && window.__gco.cityReady(), null, 400_000);
cm = await gco(() => window.__gco.commerce());
const cars = await gco(() => window.__gco.cars());
const gp = places.find((p) => p.id === garage.id).carSpot;
const parked = cars.find((v) => Math.hypot(v.x - gp.x, v.z - gp.z) < 3);
check("depois de recarregar: conta no banco e roupa continuam", cm.bank === 900 && cm.outfit === 1, `conta R$ ${cm.bank}, roupa ${cm.outfit}`);
check("depois de recarregar: carro continua na garagem", !!cm.garages[garage.id] && !!parked, parked ? `${parked.model} em (${parked.x.toFixed(1)}, ${parked.z.toFixed(1)})` : "carro sumiu");

check("sem erros no console", errors.length === 0, errors.slice(0, 3).join(" | "));
await browser.close();
server.close();
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} verificações passaram`);
process.exit(failed.length ? 1 : 0);
