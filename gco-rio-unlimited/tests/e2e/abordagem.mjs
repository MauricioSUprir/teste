// Abordagem (v0.36.0), de ponta a ponta: o jogador é a vítima de um assalto
// na rua. Um assaltante chega andando, puxa a arma e manda passar o dinheiro.
//  1. Entregar: o dinheiro sai da carteira e ele foge; um soco na fuga e ele
//     larga o dinheiro no chão (bater nele não é crime).
//  2. Não responder: ele atira; atirar nele com a arma apontada é legítima
//     defesa (um tiro na cabeça derruba, sem alerta).
//  3. Reagir com um soco: ele atira de volta; o jogador se afasta e ele desiste.
//  4. Reagir com tiros no corpo: ferido, ele foge (sem alerta: o último tiro
//     saiu com a arma apontada); atirar nele depois, fugindo, é crime.
// Uso: npm run build && node tests/e2e/abordagem.mjs
import { chromium } from "playwright";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(process.env.DIST ?? "dist");
const OUT = path.resolve("tests/e2e/output");
const PORT = Number(process.env.GCO_PORT ?? 4396);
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
const hold = async () => (await street())?.holdup ?? null;
const simNow = () => gco(() => window.__gco.simTime());
const simWait = async (s) => {
  const t0 = await simNow();
  await until((a) => window.__gco.simTime() > a.t0 + a.s, { t0, s }, 300_000);
};
const shot = (name) => page.screenshot({ path: path.join(OUT, `abordagem-${name}.png`), timeout: 120_000 }).catch(() => null);
const person = (id) => gco((i) => window.__gco.people().find((p) => p.id === i) ?? null, id);
const city = () => gco(() => window.__gco.city());
const logT = async () => (await street())?.log.at(-1)?.t ?? 0;
/** Espera o acontecimento `event` da abordagem depois de `after` (tempo de jogo, com teto de relógio). */
const sawLog = (event, after, timeout = 300_000) =>
  ok(until((a) => (window.__gco.street()?.log ?? []).some((l) => l.kind === "abordagem" && l.event === a.event && l.t >= a.after), { event, after }, timeout));
const lastLog = async (event) => ((await street())?.log ?? []).filter((l) => l.kind === "abordagem" && l.event === event).pop() ?? null;
const sawToast = (re, timeout = 60_000) => ok(until((s) => window.__toasts.some((t) => new RegExp(s).test(t)), re.source, timeout));
const f1 = (n) => (typeof n === "number" ? n.toFixed(1) : String(n));
const SPOT = [-10, 34, Math.PI / 2];
/** Dinheiro pego do chão (avisos "+ R$ N") a partir do aviso `from` (quem morre deixa cair uns trocados). */
const pickedSince = (from) => gco((f) => window.__toasts.slice(f).reduce((a, t) => a + Number(/^\+ R\$ (\d+)/.exec(t)?.[1] ?? 0), 0), from);

await page.goto(`http://localhost:${PORT}/?test=1&autostart=1&dynres=0&quality=low`);
await until(() => window.__gco?.state() === "playing" && window.__gco.cityReady(), null, 400_000);
await gco(() => {
  document.querySelector(".hint")?.classList.add("hidden");
  window.__gco.setHour(14);
  window.__toasts = [];
  window.__gco.onToast((t) => window.__toasts.push(t));
});
check("personagens carregados e cidade ligada", true);

/**
 * Começa a abordagem com o jogador parado na avenida (espera ter um pedestre
 * perto o bastante ou uma calçada de onde o assaltante chegue).
 */
const begin = async (money) => {
  await gco(([x, z, y]) => window.__gco.teleport(x, z, y), SPOT);
  await gco((m) => {
    window.__gco.setMoney(m);
    window.__gco.setHealth(100);
    window.__gco.clearWanted();
  }, money);
  await simWait(2);
  const t0 = Date.now();
  while (Date.now() - t0 < 300_000) {
    if (await gco(() => window.__gco.streetStart("abordagem"))) return true;
    await simWait(1.5);
  }
  return false;
};
/** Espera ele apontar a arma (fase "ameacando"). */
const threatened = async (after) => {
  const saw = await sawLog("abordou", after);
  return { saw, h: await hold() };
};
/**
 * Tiro de pistola do jogador no assaltante (pelo mesmo caminho do tiro do
 * jogo): no peito ou, com `head`, na cabeça (dano x3).
 */
const shootMugger = async (id, head = false) => {
  const me = await gco(() => window.__gco.player());
  const m = await person(id);
  if (!m) return null;
  const y = head ? m.height * 0.93 : 1.2;
  return gco((a) => window.__gco.shootAt(a.from, a.to), { from: [me.x, me.y + 1.4, me.z], to: [m.x, m.y + y, m.z] });
};

// ---- 1. entregar o dinheiro ----
let started = await begin(1000);
let h = await hold();
check("a abordagem começa: um assaltante vem andando até o jogador", started && h?.phase === "chegando" && h.dist > 8, h ? `${h.mugger} a ${f1(h.dist)} m, pede R$ ${h.demand}` : "não começou");
check("ele pede entre R$ 80 e R$ 300", !!h && h.demand >= 80 && h.demand <= 300, h ? `R$ ${h.demand}` : "");
const t1 = await logT();
let th = await threatened(t1);
h = th.h;
check("de perto, ele puxa a arma e aponta (para a uns 2 m)", th.saw && h?.phase === "ameacando" && h.gun && h.dist < 3.4, h ? `fase ${h.phase}, ${f1(h.dist)} m, arma ${h.gun}` : "");
await simWait(1);
const pose = await person(h?.mugger ?? "");
check("parado na frente do jogador, de arma apontada (corpo e braços)", pose?.base === "Pistol_Idle_Loop" && pose?.upper === "Pistol_Aim_Neutral", pose ? `${pose.base} / ${pose.upper}` : "sumiu");
check("aviso de assalto com o valor", (await sawToast(/Assalto!/, 30_000)) && (await sawToast(new RegExp(`Passa R\\$ ${h?.demand ?? 0}`), 30_000)), (await gco(() => window.__toasts.slice(-2))).join(" | "));
const prompt = await gco(() => window.__gco.streetPrompt());
const focus1 = await gco(() => window.__gco.focus());
check("o botão de usar vira 'Entregar R$ ...'", prompt === `Entregar R$ ${h?.demand} ao assaltante` && focus1 === "rua-assaltante", `${prompt}; alvo ${focus1}`);
await shot("1-arma-apontada");
const demand1 = h?.demand ?? 0;
const mugger1 = h?.mugger ?? "";
const money1 = (await city()).money;
await gco(() => window.__gco.streetPay());
const took = await sawLog("levou", t1, 120_000);
await simWait(1);
let c = await city();
const m1 = await person(mugger1);
check("entregou: o dinheiro sai da carteira", took && money1 - c.money === demand1, `R$ ${money1} → ${c.money} (pedido R$ ${demand1})`);
check("aviso: você entregou", await sawToast(new RegExp(`Você entregou R\\$ ${demand1}`), 20_000));
const focus2 = await gco(() => window.__gco.focus());
check("depois de entregar, o botão 'Entregar' some", focus2 !== "rua-assaltante" && (await gco(() => window.__gco.streetPrompt())) === null, `alvo ${focus2}`);
h = await hold();
check("ele guarda a arma e foge correndo", !!m1 && m1.state === "fugir" && h?.gun === false, m1 ? `${m1.state} (${m1.base}), arma ${h?.gun}` : "sumiu");
check("no minimapa, o assaltante fugindo", ((await street())?.markers?.length ?? 0) >= 1);
check("ser assaltado não dá alerta", c.wanted === 0, `alerta ${c.wanted}`);
const punch = await gco((id) => window.__gco.punchAt(id), mugger1);
const dropped = await sawLog("largou", t1, 60_000);
const drop = await lastLog("largou");
check("um soco na fuga: ele larga o dinheiro no chão", punch?.hit === mugger1 && dropped && !!drop, `${punch ? `soco em ${punch.hit}` : "sem soco"}; ${drop ? `em (${f1(drop.x)}, ${f1(drop.z)})` : "não largou"}`);
await simWait(1);
c = await city();
check("bater no assaltante em fuga não é crime", c.wanted === 0, `alerta ${c.wanted}`);
const before = c.money;
if (drop) await gco((d) => window.__gco.teleport(d.x, d.z, 0), drop);
const got = await ok(until((m) => window.__gco.city().money > m, before, 60_000));
c = await city();
check("pegando o dinheiro de volta", got && c.money - before === demand1, `R$ ${before} → ${c.money}`);
await gco(() => window.__gco.streetClear());

// ---- 2. não responde: ele atira; um tiro na cabeça dele é legítima defesa ----
started = await begin(800);
const t2 = await logT();
th = await threatened(t2);
const mugger2 = th.h?.mugger ?? "";
check("segunda abordagem: arma apontada", started && th.saw, th.h ? `${f1(th.h.dist)} m` : "não começou");
// 8 s de jogo sem entregar
const fired = await sawLog("atirou", t2, 400_000);
check("sem resposta, ele atira", fired && (await sawToast(/assaltante atirou/, 20_000)));
await simWait(1.5);
h = await hold();
c = await city();
check("os tiros saem (e acertam o jogador ou passam perto)", (h?.shots ?? 0) >= 1, `${h?.shots ?? 0} tiros, vida ${c.health}`);
await shot("2-atirando");
await gco(() => window.__gco.setHealth(100));
h = await hold();
const phase2 = h?.phase;
const hs = await shootMugger(mugger2, true);
await simWait(0.5);
const killed = !!(await lastLog("morto"));
c = await city();
check("um tiro na cabeça derruba o assaltante", killed && hs?.target === mugger2, `fase antes ${phase2}; ${hs?.target ? `acertou ${hs.target}` : "errou"}; ${(await person(mugger2))?.alive === false ? "morto" : "vivo"}`);
check("com a arma apontada para ele, atirar e matar não dá alerta (legítima defesa)", c.wanted === 0, `alerta ${c.wanted}`);
check("aviso: o assaltante caiu", await sawToast(/O assaltante caiu/, 20_000));
await shot("3-caido");
await gco(() => window.__gco.streetClear());

// ---- 3. reage com um soco: ele atira de volta; longe, desiste ----
const mark3 = await gco(() => window.__toasts.length);
started = await begin(600);
const t3 = await logT();
th = await threatened(t3);
const mugger3 = th.h?.mugger ?? "";
check("terceira abordagem: arma apontada", started && th.saw, th.h ? `${f1(th.h.dist)} m` : "não começou");
const p3 = await gco((id) => window.__gco.punchAt(id), mugger3);
const reacted = await sawLog("reagiu", t3, 60_000);
h = await hold();
check("reagiu com um soco: ele abre fogo", p3?.hit === mugger3 && reacted && h?.phase === "atirando", `${p3 ? `soco em ${p3.hit}` : "sem soco"}, fase ${h?.phase}`);
await simWait(0.5);
c = await city();
check("o soco com a arma apontada não é agressão", c.wanted === 0, `alerta ${c.wanted}`);
// longe dele (50 m): desiste e foge
const me3 = await gco(() => window.__gco.player());
const mm = await person(mugger3);
if (mm) {
  const dx = me3.x - mm.x;
  const dz = me3.z - mm.z;
  const l = Math.hypot(dx, dz) || 1;
  await gco((a) => window.__gco.teleport(a.x, a.z, 0), { x: mm.x + (dx / l) * 50, z: mm.z + (dz / l) * 50 });
}
await gco(() => window.__gco.setHealth(100));
const gaveUp = await sawLog("desistiu", t3, 120_000);
check("com o jogador longe, ele desiste e foge", gaveUp && (await sawToast(/desistiu/, 20_000)));
h = await hold();
c = await city();
const picked3 = await pickedSince(mark3);
check("o dinheiro ficou com o jogador", c.money === 600 + picked3, `R$ ${c.money}${picked3 ? ` (R$ ${picked3} pegos do chão)` : ""}`);
await gco(() => window.__gco.streetClear());

// ---- 4. reage com tiros no corpo: ferido, ele foge; atirar depois é crime ----
const mark4 = await gco(() => window.__toasts.length);
started = await begin(500);
const t4 = await logT();
th = await threatened(t4);
const mugger4 = th.h?.mugger ?? "";
check("quarta abordagem: arma apontada", started && th.saw, th.h ? `${f1(th.h.dist)} m` : "não começou");
// tiros no peito (34 cada): o primeiro faz ele atirar de volta; abaixo de
// metade da vida, ele foge
const hits4 = [];
let fled4 = false;
for (let i = 0; i < 4 && !fled4; i++) {
  const r = await shootMugger(mugger4);
  hits4.push(r?.target === mugger4 ? "acertou" : "errou");
  await simWait(0.3);
  fled4 = ((await lastLog("desistiu"))?.t ?? -1) >= t4;
}
const m4 = await person(mugger4);
c = await city();
check("ferido, ele foge (vivo)", fled4 && !!m4?.alive && m4.state === "fugir", `${hits4.join(", ")}; ${m4 ? `${m4.alive ? "vivo" : "morto"}, ${m4.state}, vida ${m4.health}` : "sumiu"}`);
check("os tiros com a arma apontada para o jogador não dão alerta", c.wanted === 0, `alerta ${c.wanted}`);
// passada a folga, ele é só alguém fugindo
await simWait(3);
const after4 = await shootMugger(mugger4);
const crime4 = await ok(until(() => window.__gco.city().wanted > 0, null, 60_000));
c = await city();
check("atirar nele já fugindo é crime (a legítima defesa acabou)", crime4, `${after4?.target === mugger4 ? "acertou" : "errou"}; alerta ${c.wanted}`);
const picked4 = await pickedSince(mark4);
check("o dinheiro ficou com o jogador (4)", c.money === 500 + picked4, `R$ ${c.money}${picked4 ? ` (R$ ${picked4} pegos do chão)` : ""}`);

check("sem erros no console", errors.length === 0, errors.slice(0, 3).join(" | "));
const passed = results.filter((r) => r.ok).length;
console.log(`\n${passed}/${results.length} verificações passaram`);
await browser.close();
server.close();
process.exit(passed === results.length ? 0 : 1);
