// Teste de ponta a ponta das facções nas comunidades (v0.21.0): seis pontos
// (três dos Tubarões no Morro do Sabiá, três dos Carcarás na Pedra Alta) com
// pichação e ícone no mapa na cor de quem manda; no ponto rival os membros
// entram em cena, avisam, abrem fogo em quem chega perto demais (ou atira por
// perto); derrubando todos o ponto é tomado (pichação e ícone mudam, caixa na
// mesa com dinheiro e balas); os novos donos são aliados e não atiram; tudo
// continua depois de recarregar; com o tempo os Carcarás retomam o ponto (com o
// jogador longe); e os aliados só atiram se forem atacados.
// Uso: npm run build && node tests/e2e/faccoes.mjs
import { chromium } from "playwright";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve("dist");
const OUT = path.resolve("tests/e2e/output");
const PORT = 4378;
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
// Espera `s` segundos de jogo. Perto dos membros da facção o CI chega a levar
// uns 50 s de relógio por segundo de jogo (5 s passaram de 240 s duas vezes),
// então a espera é longa; se o jogo parar de andar, o erro diz o estado.
const simWait = async (s) => {
  const t0 = await gco(() => window.__gco.simTime());
  const w0 = Date.now();
  if (await ok(until((a) => window.__gco.simTime() > a.t0 + a.s, { t0, s }, 600_000))) return;
  const i = await gco((t) => ({ state: window.__gco.state(), dt: window.__gco.simTime() - t }), t0);
  throw new Error(`esperando ${s} s de jogo: em ${Math.round((Date.now() - w0) / 1000)} s de relógio o jogo andou ${i.dt.toFixed(2)} s (estado ${i.state})`);
};
const shot = (name) => page.screenshot({ path: path.join(OUT, `faccoes-${name}.png`) });
const fac = () => gco(() => window.__gco.factions());
const point = async (id) => (await fac()).points.find((p) => p.id === id);
const f1 = (n) => (typeof n === "number" ? n.toFixed(1) : String(n));
const rgb = (c) => (Array.isArray(c) ? { r: c[0], g: c[1], b: c[2] } : (c ?? { r: 0, g: 0, b: 0 }));
const boot = async () => {
  await until(() => window.__gco?.state() === "playing" && window.__gco.cityReady(), null, 400_000);
  await gco(() => {
    document.querySelector(".hint")?.classList.add("hidden");
    window.__gco.setHour(14);
    // guarda todos os avisos que aparecem (um aviso novo apaga o anterior na tela)
    window.__toasts = [];
    // direto da fonte: dois avisos no mesmo quadro (CI lento) não se perdem
    window.__gco.onToast((t) => window.__toasts.push(t));
  });
};
const toasts = () => gco(() => window.__toasts.slice());
const sawToast = (re, timeout = 60_000) => ok(until((s) => window.__toasts.some((t) => new RegExp(s).test(t)), re.source, timeout));
const clearToasts = () => gco(() => (window.__toasts.length = 0));
/** Um lugar no caminho do ponto, a mais ou menos `d` metros dele (seguindo a direção do caminho). */
const spotNear = async (p, d, spread = 3) => {
  const at = await gco(
    ({ p, d, spread }) => {
      const ok = (x, z) => {
        const at = window.__gco.favela(x, z).at;
        return at?.inside && at.path ? { x, z, yaw: Math.atan2(p.x - x, p.z - z) } : null;
      };
      // primeiro seguindo o caminho em linha reta; se ele faz curva, em volta do ponto
      for (let k = 0; k <= spread; k++) {
        for (const dd of k ? [d + k, d - k] : [d]) {
          for (const sg of [1, -1]) {
            const r = ok(p.x + p.tx * dd * sg, p.z + p.tz * dd * sg);
            if (r) return r;
          }
        }
      }
      const a0 = Math.atan2(p.tx, p.tz);
      for (let k = 0; k <= spread; k++) {
        for (const dd of k ? [d + k, d - k] : [d]) {
          for (let i = 1; i < 36; i++) {
            const a = a0 + Math.ceil(i / 2) * (i % 2 ? 1 : -1) * (Math.PI / 18);
            const r = ok(p.x + Math.sin(a) * dd, p.z + Math.cos(a) * dd);
            if (r) return r;
          }
        }
      }
      return null;
    },
    { p, d, spread },
  );
  if (!at) throw new Error(`sem caminho a ${d} m do ${p.name}`);
  return at;
};
const goTo = async (spot) => {
  await gco((a) => window.__gco.teleport(a.x, a.z, a.yaw), spot);
  await simWait(0.5);
};
/** Saca (ou guarda) a pistola com Q, que troca entre punhos e pistola. */
const arm = async (want) => {
  for (let i = 0; i < 3; i++) {
    if ((await gco(() => window.__gco.city().weapon)) === (want ? "pistola" : "punhos")) return true;
    await page.keyboard.press("KeyQ");
    await simWait(0.2);
  }
  return (await gco(() => window.__gco.city().weapon)) === (want ? "pistola" : "punhos");
};
const calmPolice = () =>
  gco(() => {
    window.__gco.policeClear();
    window.__gco.setWanted(0);
  });

await page.goto(`http://localhost:${PORT}/?test=1&autostart=1&dynres=0&quality=low`);
await boot();
const me0 = await gco(() => window.__gco.player());
const away = { x: me0.x, z: me0.z, yaw: 0 };

// ---- 1. seis pontos, três de cada facção, pichação e mapa na cor do dono
let F = await fac();
const own = (side) => F.points.filter((p) => p.side === side);
check(
  "três pontos dos Tubarões no Sabiá e três dos Carcarás na Pedra Alta (doze ao todo, com os morros novos da v0.22.0)",
  F.points.length === 12 && own(0).every((p) => p.owner === "tubaroes") && own(1).every((p) => p.owner === "carcaras") && own(0).length === 3 && own(1).length === 3,
  F.points.map((p) => `${p.name} (${p.owner})`).join(", "),
);
check("pichação de cada ponto na cor de quem manda", F.points.every((p) => p.tag === `ponto-pichacao-${p.owner}`), F.points.map((p) => p.tag).join(", "));
check(
  "no mapa, três pontos azuis (aliados), seis laranja e três roxos (rivais)",
  F.markers.filter((m) => m.kind === "faccao-tubaroes").length === 3 && F.markers.filter((m) => m.kind === "faccao-carcaras").length === 6 && F.markers.filter((m) => m.kind === "faccao-jararacas").length === 3,
  F.markers.map((m) => m.kind).join(", "),
);
check("ninguém nos pontos com o jogador longe (membros só entram em cena perto)", F.points.every((p) => p.phase === "longe" && p.members.length === 0));
const P = F.points.find((p) => p.id === "ponto-1-0") ?? own(1)[0];

// ---- 2. chegando perto do ponto rival: os membros aparecem, de laranja e armados
const far40 = await spotNear(P, 40);
await goTo(far40);
const spawned = await ok(until((id) => window.__gco.factions().points.find((p) => p.id === id).members.length === 3, P.id, 60_000));
let p = await point(P.id);
check(
  "a 40 m do ponto rival entram três membros, vivos, de arma e camiseta laranja",
  spawned && p.phase === "ativo" && p.members.every((m) => m.alive && m.gun && rgb(m.top).r > rgb(m.top).b),
  `${p.phase}, ${p.members.length} membros, ${p.members.filter((m) => m.gun).length} armados, a ${f1(p.dist)} m`,
);
check("ao entrar na comunidade: aviso de que é área dos Carcarás", await sawToast(/Pedra Alta · área dos Carcarás \(rivais\)/, 20_000), (await toasts()).join(" | "));
check("de longe, sem aviso nem tiro", !p.aggro && !p.warned);

// ---- 3. mais perto: o olheiro avisa para ir embora (sem atirar)
await goTo(await spotNear(P, 19));
const warned = await sawToast(/^Carcarás: «/, 30_000);
p = await point(P.id);
check("a uns 20 m, os Carcarás mandam ir embora, sem atirar", warned && p.warned && !p.aggro, `aviso ${warned}, a ${f1(p.dist)} m, ${(await toasts()).slice(-1)[0] ?? ""}`);

// ---- 4. perto demais por alguns segundos: abrem fogo e acertam
await gco(() => window.__gco.setHealth(100));
await goTo(await spotNear(P, 8, 2));
// tempo real folgado: no CI (SwiftShader) os "uns segundos" de jogo podem levar
// minutos (levou 131 s numa rodada e passou dos 180 s em outras três)
const fired = await ok(until((id) => window.__gco.factions().points.find((q) => q.id === id).aggro, P.id, 480_000));
const firedToast = fired && (await sawToast(/^Os Carcarás abriram fogo!/, 20_000));
check("perto demais por uns segundos, abrem fogo (aviso na tela)", fired && firedToast, `a ${f1((await point(P.id)).dist)} m${fired ? "" : ", NÃO ABRIRAM FOGO A TEMPO"}${fired && !firedToast ? ", SEM O AVISO" : ""}`);
const hit = await ok(until(() => window.__gco.city().health < 100, null, 60_000));
const hp = await gco(() => window.__gco.city().health);
await gco(() => window.__gco.setHealth(100));
p = await point(P.id);
check("os membros atiram e acertam o jogador", hit && p.members.every((m) => m.aggro), `vida ${f1(hp)}, membros com raiva ${p.members.filter((m) => m.aggro).length}`);
await shot("tiroteio");

// ---- 5. derrubando os três, o ponto é tomado
for (const m of p.members) await gco((id) => window.__gco.hurtPerson(id, 999), m.id);
const taken = await ok(until((id) => window.__gco.factions().points.find((q) => q.id === id).phase === "tomado", P.id, 30_000));
await calmPolice();
F = await fac();
p = F.points.find((q) => q.id === P.id);
check(
  "derrubou os três: ponto tomado, agora dos Tubarões, pichação azul",
  taken && p.owner === "tubaroes" && p.tag === "ponto-pichacao-tubaroes" && p.times === 1,
  `${p.phase}, dono ${p.owner}, ${p.tag}, tomado ${p.times}x`,
);
check("aviso de ponto tomado", await sawToast(new RegExp(`^${P.name} tomado! Agora é dos Tubarões`), 20_000));
check("no mapa o ponto fica azul", F.markers.some((m) => Math.hypot(m.x - P.x, m.z - P.z) < 0.5 && m.kind === "faccao-tubaroes"));
check("o caixa aparece na mesa", p.stash && p.stashVisible);

// ---- 6. pegar o caixa: dinheiro e balas
const n = { x: P.tz * P.edge, z: -P.tx * P.edge };
const cands = [1, -1].map((sg) => ({ x: p.stashAt.x + n.x * 1.3 * sg, z: p.stashAt.z + n.z * 1.3 * sg }));
const stand = cands.sort((a, b) => Math.hypot(a.x - P.x, a.z - P.z) - Math.hypot(b.x - P.x, b.z - P.z))[0];
await gco(() => window.__gco.setMoney(1000));
const g0 = await gco(() => window.__gco.gear());
await goTo({ ...stand, yaw: Math.atan2(p.stashAt.x - stand.x, p.stashAt.z - stand.z) });
const focused = await ok(until((id) => window.__gco.focus() === `faccao-caixa-${id}`, P.id, 15_000));
await shot("caixa");
await page.keyboard.press("KeyE");
await simWait(0.3);
const money = await gco(() => window.__gco.city().money);
const g1 = await gco(() => window.__gco.gear());
p = await point(P.id);
check(
  "pegou o caixa: R$ 600 a R$ 1.200 e 30 balas, e o caixa some da mesa",
  focused && money - 1000 >= 600 && money - 1000 <= 1200 && g1.reserve - g0.reserve === 30 && !p.stash && !p.stashVisible,
  `foco ${focused}, +R$ ${money - 1000}, +${g1.reserve - g0.reserve} balas, caixa ${p.stash}`,
);
check("aviso do caixa", await sawToast(new RegExp(`^Caixa do ${P.name}: \\+R\\$`), 20_000), (await toasts()).slice(-1)[0] ?? "");

// ---- 7. voltando depois: os novos donos são aliados (azuis, não atiram, cumprimentam)
await goTo(away);
const cleared = await ok(until((id) => window.__gco.factions().points.find((q) => q.id === id).phase === "longe", P.id, 30_000));
await goTo(await spotNear(P, 40, 6));
const back = await ok(until((id) => window.__gco.factions().points.find((q) => q.id === id).members.length === 3, P.id, 60_000));
p = await point(P.id);
check(
  "longe os membros saem; na volta, três Tubarões de azul no ponto",
  cleared && back && p.phase === "ativo" && p.members.every((m) => m.alive && rgb(m.top).b > rgb(m.top).r),
  `${p.members.length} membros, ${p.members.map((m) => (rgb(m.top).b > rgb(m.top).r ? "azul" : "outra cor")).join("/")}`,
);
await clearToasts();
const drawn = await arm(true);
await goTo(await spotNear(P, 4, 3));
const greeted = await sawToast(/^Tubarões: «/, 30_000);
await simWait(5);
p = await point(P.id);
const armed = await gco(() => window.__gco.city().weapon);
check(
  "de arma na mão do lado deles, os aliados não atiram e ainda cumprimentam",
  drawn && armed === "pistola" && greeted && !p.aggro && p.members.every((m) => !m.aggro) && !(await toasts()).some((t) => /abriram fogo/.test(t)),
  `arma ${armed}, a ${f1(p.dist)} m, cumprimento ${greeted}`,
);
await shot("aliados");
await arm(false);

// ---- 8. recarregando, o ponto continua tomado
await goTo(away);
await page.reload();
await boot();
p = await point(P.id);
check("recarregou: o ponto continua dos Tubarões", p.owner === "tubaroes" && p.times === 1 && p.takenAt !== null && p.tag === "ponto-pichacao-tubaroes", `dono ${p.owner}, tomado ${p.times}x`);

// ---- 9. com o tempo (e o jogador longe), os Carcarás retomam
check("o jogador está longe do ponto (mais de 160 m)", p.dist > 160, `${f1(p.dist)} m`);
await gco(() => window.__gco.factionsAdvance(14 * 60));
await simWait(2);
p = await point(P.id);
check("antes de 15 minutos de jogo o ponto não volta", p.owner === "tubaroes", `dono ${p.owner}`);
await gco(() => window.__gco.factionsAdvance(70));
const retaken = await ok(until((id) => window.__gco.factions().points.find((q) => q.id === id).owner === "carcaras", P.id, 30_000));
F = await fac();
p = F.points.find((q) => q.id === P.id);
check(
  "depois de 15 minutos, os Carcarás retomam (pichação e mapa laranja de novo)",
  retaken && p.tag === "ponto-pichacao-carcaras" && F.markers.some((m) => Math.hypot(m.x - P.x, m.z - P.z) < 0.5 && m.kind === "faccao-carcaras"),
  `dono ${p.owner}, ${p.tag}`,
);
check("aviso da retomada", await sawToast(new RegExp(`^Os Carcarás retomaram o ${P.name}`), 20_000));

// ---- 10. ponto aliado: arma na mão não provoca; bater num membro, sim
const A = F.points.find((q) => q.side === 0);
await goTo(await spotNear(A, 40, 6));
check("ao entrar no Sabiá: área dos Tubarões (aliados)", await sawToast(/· área dos Tubarões \(aliados\)/, 20_000));
await ok(until((id) => window.__gco.factions().points.find((q) => q.id === id).members.length === 3, A.id, 60_000));
const drawnA = await arm(true);
await goTo(await spotNear(A, 9, 3));
await simWait(5);
let a = await point(A.id);
check("no ponto aliado, de arma na mão a 9 m, ninguém atira", drawnA && a.phase === "ativo" && !a.aggro, `pistola ${drawnA}, a ${f1(a.dist)} m, ${a.members.length} membros`);
await gco((id) => window.__gco.hurtPerson(id, 30), a.members[0].id);
await simWait(0.3);
a = await point(A.id);
check("bateu num aliado: o ponto inteiro abre fogo", a.aggro && a.members.every((m) => m.aggro), `com raiva ${a.members.filter((m) => m.aggro).length}`);
check("aviso de ataque aos aliados", await sawToast(/^Você atacou os Tubarões\. O .+ abriu fogo!/, 20_000));
await arm(false);
await goTo(away);
await gco(() => window.__gco.setHealth(100));
await calmPolice();
const calm = await ok(until((id) => window.__gco.factions().points.find((q) => q.id === id).phase === "longe", A.id, 30_000));
check("longe, o ponto aliado sai de cena", calm);

// ---- 11. tiro do jogador perto de um ponto rival: abrem fogo
const B = F.points.find((q) => q.side === 1 && q.id !== P.id);
await goTo(await spotNear(B, 38, 4));
await ok(until((id) => window.__gco.factions().points.find((q) => q.id === id).members.length === 3, B.id, 60_000));
let b = await point(B.id);
check("a uns 38 m de outro ponto rival, desarmado: sem tiro", !b.aggro, `a ${f1(b.dist)} m`);
const me = await gco(() => window.__gco.player());
await gco((m) => window.__gco.shootAt([m.x, m.y + 1.5, m.z], [m.x + 0.5, m.y + 40, m.z + 0.5]), me);
await simWait(0.3);
b = await point(B.id);
check("um tiro para o alto ali perto: os Carcarás abrem fogo", b.aggro, `a ${f1(b.dist)} m`);
await goTo(away);
await gco(() => window.__gco.setHealth(100));
await calmPolice();

check("sem erros na página", errors.length === 0, errors.slice(0, 3).join(" | "));

await browser.close();
server.close();
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} verificações passaram`);
process.exit(failed.length ? 1 : 0);
