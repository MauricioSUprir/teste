// Polícia aérea (v0.26.0), de ponta a ponta: com 3 estrelas o helicóptero
// da polícia chega de longe e dá voltas em cima do jogador, acima dos
// prédios, vendo o jogador (o alerta não baixa); com 4 estrelas o atirador da
// porta abre fogo; à noite procura com o holofote, e quem sai do facho some
// da vista até o facho achar de novo; a tiros o helicóptero cai, explode e
// conta como crime contra a polícia; com o alerta zerado, vai embora.
// Uso: npm run build && node tests/e2e/heli.mjs
import { chromium } from "playwright";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve("dist");
const OUT = path.resolve("tests/e2e/output");
const PORT = Number(process.env.GCO_PORT ?? 4389);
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
const heli = () => gco(() => window.__gco.heli());
const simTime = () => gco(() => window.__gco.simTime());
const simWait = async (s) => {
  const t0 = await simTime();
  await until((a) => window.__gco.simTime() > a.t0 + a.s, { t0, s }, 300_000);
};
const shot = (name) => page.screenshot({ path: path.join(OUT, `heli-${name}.png`), timeout: 120_000 }).catch(() => null);
const sawToast = (re, timeout = 60_000) => ok(until((s) => window.__toasts.some((t) => new RegExp(s).test(t)), re.source, timeout));
const f1 = (n) => (typeof n === "number" ? n.toFixed(1) : String(n));
/**
 * Espera a condição no helicóptero, tirando as viaturas e os policiais a pé
 * de tempos em tempos (o teste é do helicóptero: o jogador parado na areia
 * seria preso antes).
 */
const heliUntil = (fn, timeout = 300_000) =>
  ok(
    until(
      (src) => {
        const g = window.__gco;
        window.__lastClear ??= 0;
        if (g.simTime() - window.__lastClear > 2) {
          window.__lastClear = g.simTime();
          g.policeClear();
          g.despawnPolice();
          // o atirador não pode matar o jogador no meio do teste
          if (window.__heal) g.setHealth(100);
        }
        // eslint-disable-next-line no-new-func
        return new Function("h", `return (${src})(h)`)(g.heli());
      },
      fn.toString(),
      timeout,
    ),
  );
const keepWanted = (n) => gco((k) => window.__gco.setWanted(k), n);

await page.goto(`http://localhost:${PORT}/?test=1&autostart=1&dynres=0&quality=low`);
await until(() => window.__gco?.state() === "playing" && window.__gco.cityReady(), null, 400_000);
await gco(() => {
  document.querySelector(".hint")?.classList.add("hidden");
  window.__gco.setHour(14);
  window.__toasts = [];
  // direto da fonte: dois avisos no mesmo quadro (CI lento) não se perdem
  window.__gco.onToast((t) => window.__toasts.push(t));
});
check("cidade ligada", true);

// nos testes o helicóptero só vem quando o teste liga
check("nos testes, sem helicóptero sozinho", (await heli()) === null);
// areia da praia: céu aberto em volta
await gco(() => window.__gco.teleport(30, -20, Math.PI));
await simWait(1);
await gco(() => window.__gco.setWanted(2));
await gco(() => window.__gco.heliAuto(true));
await simWait(2);
check("com 2 estrelas, não vem", (await heli()) === null);

// ---- 1. três estrelas: chega e dá voltas ----
await keepWanted(3);
const came = await heliUntil((h) => !!h);
let h = await heli();
check("com 3 estrelas, o helicóptero entra longe e alto", came && !!h && h.phase === "chegando" && h.dist > 300 && h.y > 60, h ? `${f1(h.dist)} m, altura ${f1(h.y)} m` : "não veio");
check("aviso do helicóptero", await sawToast(/Helicóptero da polícia no ar/, 30_000));
const marker = await gco(() => window.__gco.heliMarker());
check("ícone no minimapa", !!marker && Math.abs(marker.x - h.x) < 30, marker ? `(${f1(marker.x)}, ${f1(marker.z)})` : "sem ícone");
const t0 = await simTime();
const arrived = await heliUntil((h) => h?.phase === "rodando");
const t1 = await simTime();
h = await heli();
check("chega voando e passa a rodar em cima do jogador", arrived && h.dist < 75, `${f1(t1 - t0)} s; a ${f1(h?.dist)} m`);
// algumas voltas: perto, acima de tudo, com o rotor girando
let worstLow = 999;
let worstHigh = 0;
let far = 0;
for (let i = 0; i < 8; i++) {
  await keepWanted(3);
  await heliUntil(() => true);
  await simWait(1.5);
  h = await heli();
  if (!h) break;
  worstLow = Math.min(worstLow, h.above);
  worstHigh = Math.max(worstHigh, h.above);
  far = Math.max(far, h.dist);
}
check("rodando: fica perto do jogador (até 46 m), alto mas não demais (rotor girando)", far < 80 && worstLow > 25 && worstHigh < 90 && h?.rotor > 0.9, `até ${f1(far)} m; de ${f1(worstLow)} a ${f1(worstHigh)} m acima do chão; rotor ${f1(h?.rotor)}`);
h = await heli();
const seen = await gco(() => window.__gco.policeSeen());
check("de dia, vendo o jogador de cima: a polícia não perde o rastro", h?.sees === true && h?.clear === true && seen, `vê ${h?.sees}, linha livre ${h?.clear}, polícia vendo ${seen}`);
check("de dia, sem facho de luz", h?.beam === false);
await shot("1-rodando");

// ---- 2. quatro estrelas: o atirador da porta ----
await gco(() => window.__gco.setHealth(100));
await keepWanted(4);
const shots0 = h?.shots ?? 0;
const pHits0 = h?.playerHits ?? 0;
await gco(() => (window.__heal = true));
// parado embaixo dele, uns 30% dos tiros acertam. Em 15 tiros, errar todos
// acontece (0,5%: aconteceu uma vez no CI); então, sem nenhum acerto, ele
// continua atirando até 45 (errar todos: 1 em 10 milhões).
await gco((b) => (window.__base = b), { shots: shots0, hits: pHits0 });
const fired = await heliUntil((h) => (h?.shots ?? 0) >= 3);
check("aviso do atirador", await sawToast(/abriu fogo/, 20_000));
const fired15 = await heliUntil((h) => {
  const n = (h?.shots ?? 0) - window.__base.shots;
  return n >= 15 && ((h?.playerHits ?? 0) > window.__base.hits || n >= 45);
}, 900_000);
h = await heli();
await gco(() => (window.__heal = false));
check("com 4 estrelas, o atirador abre fogo e acerta parte dos tiros", fired && fired15 && h.playerHits - pHits0 >= 1 && h.playerHits - pHits0 < h.shots - shots0, `${h?.shots - shots0} tiros, ${h?.playerHits - pHits0} no jogador`);
await gco(() => window.__gco.setHealth(100));

// ---- 3. noite: o holofote ----
await keepWanted(3);
await gco(() => window.__gco.setHour(23));
const lit = await heliUntil((h) => h?.beam && h?.lit);
h = await heli();
const lights = await gco(() => window.__gco.cityLights());
check("à noite, o facho do holofote acha o jogador e ele é visto", lit && h.sees, `facho ${h?.beam}, no jogador ${h?.lit}, vê ${h?.sees}`);
check("luz de verdade no chão (só com as luzes da cidade de verdade)", lights.real ? h.realLight : !h.realLight, `luzes reais ${lights.real}, holofote ${h?.realLight}`);
await shot("2-holofote");
// o jogador corre para longe do facho (35 m): sai da vista até o facho chegar
await gco(() => {
  const p = window.__gco.player();
  window.__gco.teleport(p.x + 35, p.z, Math.PI);
});
await simWait(0.3);
h = await heli();
const lost = h && !h.lit && !h.sees;
const found = await heliUntil((h) => h?.lit && h?.sees);
h = await heli();
check("fora do facho, a tripulação não vê; o facho vai atrás e acha de novo", lost && found, `perdeu ${lost}; achou ${found}`);

// ---- 4. derrubar a tiros ----
await gco(() => window.__gco.setHour(14));
await keepWanted(3);
await heliUntil((h) => h?.phase === "rodando" && h.dist < 70);
const health0 = (await heli()).health;
let r = null;
let hits = 0;
for (let i = 0; i < 30; i++) {
  // atira com a linha livre (rodando, às vezes um prédio da avenida fica no meio e segura a bala)
  await heliUntil((h) => h?.clear === true || h?.phase !== "rodando", 120_000);
  r = await gco(() => window.__gco.heliShoot(1));
  hits += r?.hits ?? 0;
  if (r?.phase === "caindo") break;
  await simWait(0.15);
}
check("as balas do jogador acertam o helicóptero", hits >= 10, `${hits} acertos; vida ${health0} → ${r?.health}`);
check("com uns 15 tiros ele cai", r?.phase === "caindo", r?.phase ?? "-");
check("aviso: você derrubou o helicóptero", await sawToast(/derrubou o helicóptero/, 20_000));
let c = await gco(() => window.__gco.city());
check("derrubar o helicóptero é crime contra a polícia (alerta sobe)", c.wanted >= 4, `alerta ${c.wanted}`);
const fell = await heliUntil((h) => h?.phase === "destrocado", 120_000);
h = await heli();
check("cai girando e vira destroço no chão (explosão)", fell && h.above < 4 && h.rotor === 0, `${f1(h?.above)} m acima do chão`);
check("sem ícone no minimapa depois de cair", (await gco(() => window.__gco.heliMarker())) === null);
await simWait(1);
await shot("3-destrocado");

// ---- 5. alerta zerado: vai embora ----
await gco(() => window.__gco.heliClear());
await gco(() => window.__gco.setHealth(100));
await keepWanted(3);
await gco(() => window.__gco.heliSpawn());
await heliUntil((h) => h?.phase === "rodando");
await gco(() => {
  window.__gco.clearWanted();
  window.__gco.policeClear();
});
await simWait(0.5);
h = await heli();
check("sem alerta, vai embora", h?.phase === "indo", h?.phase ?? "sumiu");
check("aviso: o helicóptero foi embora", await sawToast(/foi embora/, 20_000));
const gone = await heliUntil((h) => h === null, 240_000);
check("e some longe", gone);

check("sem erros no console", errors.length === 0, errors.slice(0, 3).join(" | "));
const passed = results.filter((r) => r.ok).length;
console.log(`\n${passed}/${results.length} verificações passaram`);
await browser.close();
server.close();
process.exit(passed === results.length ? 0 : 1);
