// Crimes na rua (v0.25.0), de ponta a ponta: um trombadinha rouba um
// pedestre e foge; com o policial atrás, é preso; sem policial, o jogador
// derruba o ladrão com um soco (não é crime), ele larga a bolsa e o dinheiro
// fica para o jogador. Dois pedestres saem no soco e um foge. Com o sorteio
// ligado, acontece sozinho.
// Uso: npm run build && node tests/e2e/rua.mjs
import { chromium } from "playwright";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve("dist");
const OUT = path.resolve("tests/e2e/output");
const PORT = Number(process.env.GCO_PORT ?? 4388);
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
const simWait = async (s) => {
  const t0 = await gco(() => window.__gco.simTime());
  await until((a) => window.__gco.simTime() > a.t0 + a.s, { t0, s }, 300_000);
};
const shot = (name) => page.screenshot({ path: path.join(OUT, `rua-${name}.png`), timeout: 120_000 }).catch(() => null);
const person = (id) => gco((i) => window.__gco.people().find((p) => p.id === i) ?? null, id);
const sawLog = (event, after = 0, timeout = 240_000) => ok(until((a) => (window.__gco.street()?.log ?? []).some((l) => l.event === a.event && l.t >= a.after), { event, after }, timeout));
const lastLog = async (event) => ((await street())?.log ?? []).filter((l) => l.event === event).pop() ?? null;
const sawToast = (re, timeout = 60_000) => ok(until((s) => window.__toasts.some((t) => new RegExp(s).test(t)), re.source, timeout));
const f1 = (n) => (typeof n === "number" ? n.toFixed(1) : String(n));

await page.goto(`http://localhost:${PORT}/?test=1&autostart=1&dynres=0&quality=low`);
await until(() => window.__gco?.state() === "playing" && window.__gco.cityReady(), null, 400_000);
await gco(() => {
  document.querySelector(".hint")?.classList.add("hidden");
  window.__gco.setHour(14);
  // guarda todos os avisos (um novo apaga o anterior na tela)
  window.__toasts = [];
  // direto da fonte: dois avisos no mesmo quadro (CI lento) não se perdem
  window.__gco.onToast((t) => window.__toasts.push(t));
});
check("personagens carregados e cidade ligada", true);

// nos testes o sorteio fica desligado (os outros testes não podem ter assalto do nada)
let st = await street();
check("nos testes, sem crime de rua sozinho", !!st && st.auto === false && !st.robbery && !st.fight, st ? `sorteio ${st.auto}` : "sem sistema");

// avenida da cidade, com gente andando
await gco(() => window.__gco.teleport(-10, 34, Math.PI / 2));
await until(() => window.__gco.city().people >= 6, null, 240_000).catch(() => null);

/** Começa um crime de rua (espera ter gente perto o bastante). */
/**
 * Começa o acontecimento perto do jogador. Com `spots`, se ninguém serve ali
 * (todo mundo ainda assustado com o acontecimento anterior, no CI lento),
 * troca de calçada de tempos em tempos (pedestres novos aparecem em volta).
 */
const start = async (kind, cop, spots = []) => {
  const t0 = Date.now();
  let moved = Date.now();
  let k = 0;
  // tempo real folgado: no CI (SwiftShader) os pedestres assustados levam minutos para voltar a andar
  while (Date.now() - t0 < 480_000) {
    if (await gco((a) => window.__gco.streetStart(a.kind, a.cop), { kind, cop })) return true;
    if (spots.length && Date.now() - moved > 60_000) {
      const [x, z, yaw] = spots[k++ % spots.length];
      await gco(([a, b, y]) => window.__gco.teleport(a, b, y), [x, z, yaw]);
      moved = Date.now();
      await simWait(3);
    }
    await simWait(1.5);
  }
  return false;
};

// ---- 1. assalto com policial: o ladrão rouba, foge e é preso ----
const money0 = (await gco(() => window.__gco.city())).money;
let started = await start("assalto", true);
st = await street();
const r1 = st?.robbery;
check("assalto começa: ladrão e vítima na calçada, policial de patrulha por perto", started && !!r1 && !!r1.cop && r1.phase === "chegando", r1 ? `ladrão ${r1.thief}, vítima ${r1.victim}, policial ${r1.cop}, R$ ${r1.loot}` : "não começou");
const t1 = (await street())?.log.at(-1)?.t ?? 0;
const robbed = await sawLog("roubou", t1, 120_000);
const thief0 = r1 ? await person(r1.thief) : null;
const victim0 = r1 ? await person(r1.victim) : null;
check("o ladrão chega correndo, puxa a bolsa e foge", robbed, thief0 && victim0 ? `ladrão ${thief0.state} (${thief0.base}), vítima ${victim0.state}` : "");
check("aviso de pega ladrão", await sawToast(/Pega ladrão/, 30_000), (await gco(() => window.__toasts.slice(-2))).join(" | "));
await simWait(1.2);
st = await street();
const v1 = r1 ? await person(r1.victim) : null;
check("a vítima leva o tranco e sai correndo", !!v1 && (v1.state === "fugir" || v1.state === "atingido"), v1 ? `${v1.state} (${v1.base})` : "sumiu");
check("o policial larga a patrulha e corre atrás do ladrão", !!st?.robbery?.copPursuing, st?.robbery ? `fase ${st.robbery.phase}` : "sem assalto");
check("no minimapa, o ladrão fugindo", (st?.markers?.length ?? 0) >= 1, JSON.stringify(st?.markers ?? []));
// o ladrão corre de verdade (mais de 3 m/s)
if (r1) {
  const a = await person(r1.thief);
  const s0 = await gco(() => window.__gco.simTime());
  await simWait(1.5);
  const b = await person(r1.thief);
  const s1 = await gco(() => window.__gco.simTime());
  const v = a && b ? Math.hypot(b.x - a.x, b.z - a.z) / (s1 - s0) : 0;
  // (a velocidade é pelo relógio da física, que aqui anda mais devagar que o da cidade)
  check("o ladrão corre pela calçada", v > 3 && b?.base === "Sprint_Loop", `${f1(v)} m/s, ${b?.base}`);
  await shot("1-fuga");
}
const caught = await sawLog("pego", t1, 420_000);
const lastR1 = (await street())?.log.filter((l) => l.kind === "assalto").pop();
const th = r1 ? await person(r1.thief) : null;
const cop = r1 ? await person(r1.cop) : null;
check(
  "o policial alcança o ladrão e prende (ele fica agachado)",
  caught && th?.base === "Crouch_Idle_Loop" && !!cop && Math.hypot(cop.x - th.x, cop.z - th.z) < 2.5,
  `${lastR1?.event ?? "-"}${th ? `, ladrão ${th.state} ${th.base}` : ""}${cop && th ? `, policial a ${f1(Math.hypot(cop.x - th.x, cop.z - th.z))} m` : ""}`,
);
check("aviso: a polícia pegou o ladrão", await sawToast(/polícia pegou o ladrão/, 20_000));
await shot("2-preso");
let c = await gco(() => window.__gco.city());
check("o jogador não ganhou alerta nem dinheiro com isso", c.wanted === 0 && c.money === money0, `alerta ${c.wanted}, R$ ${money0} → ${c.money}`);
// o ladrão preso fica marcado um tempo (depois vai embora com o policial); o teste não espera
await gco(() => window.__gco.streetClear());

// ---- 2. assalto sem policial: o jogador derruba o ladrão e fica com a bolsa ----
await gco(() => window.__gco.teleport(-10, 34, Math.PI / 2));
await simWait(2);
started = await start("assalto", false);
const r2 = (await street())?.robbery;
check("outro assalto, desta vez sem policial", started && !!r2 && !r2.cop, r2 ? `R$ ${r2.loot}` : "não começou");
const t2 = (await street())?.log.at(-1)?.t ?? 0;
const robbed2 = await sawLog("roubou", t2, 120_000);
await simWait(0.8);
const w0 = (await gco(() => window.__gco.city())).wanted;
const hit = r2 && robbed2 ? await gco((id) => window.__gco.punchAt(id), r2.thief) : null;
const dropped = await sawLog("largou", t2, 30_000);
const drop = await lastLog("largou");
check("um soco no ladrão: ele larga a bolsa no chão e foge", robbed2 && hit?.hit === r2?.thief && dropped, `${hit ? `soco em ${hit.hit}, ladrão ${hit.state}` : "sem soco"}; ${drop ? `bolsa em (${f1(drop.x)}, ${f1(drop.z)})` : "não largou"}`);
check("aviso: o ladrão largou a bolsa", await sawToast(/largou a bolsa/, 20_000), (await gco(() => window.__toasts.slice(-1))).join(""));
await simWait(1);
c = await gco(() => window.__gco.city());
check("bater no ladrão não é crime", w0 === 0 && c.wanted === 0, `alerta ${w0} → ${c.wanted}`);
const m1 = c.money;
if (drop) await gco((d) => window.__gco.teleport(d.x, d.z, 0), drop);
const got = await ok(until((m) => window.__gco.city().money > m, m1, 60_000));
c = await gco(() => window.__gco.city());
check("pegando a bolsa, o dinheiro vai para o jogador", got && c.money - m1 === r2?.loot, `R$ ${m1} → ${c.money} (bolsa R$ ${r2?.loot})`);
// prova de que a exceção é só do ladrão: um soco na vítima é agressão (ela mesma vê)
const vic = r2 ? await person(r2.victim) : null;
if (vic?.alive) {
  await gco((id) => window.__gco.punchAt(id), r2.victim);
  await simWait(0.5);
  c = await gco(() => window.__gco.city());
  check("já bater na vítima é crime", c.wanted >= 1, `alerta ${c.wanted}`);
  await gco(() => window.__gco.clearWanted());
} else {
  check("já bater na vítima é crime", false, "vítima sumiu");
}
await gco(() => window.__gco.streetClear());

// ---- 3. briga na calçada ----
await gco(() => window.__gco.teleport(-10, 34, Math.PI / 2));
await simWait(3);
started = await start("briga", undefined, [
  [150, 34, Math.PI / 2],
  [-150, 34, Math.PI / 2],
  [-10, 34, Math.PI / 2],
]);
const f = (await street())?.fight;
// se não começou, quem estava em volta e em que estado (para entender a falha)
const around = f
  ? ""
  : await gco(() => {
      const me = window.__gco.player();
      const ps = window.__gco.people().filter((p) => p.role === "pedestre" && Math.hypot(p.x - me.x, p.z - me.z) < 60);
      const n = {};
      for (const p of ps) n[p.state] = (n[p.state] ?? 0) + 1;
      return `; em volta (60 m): ${ps.length} pedestres ${JSON.stringify(n)}`;
    });
check("briga começa: dois pedestres se estranham", started && !!f, f ? `${f.a} e ${f.b}` : `não começou${around}`);
const t3 = (await street())?.log.at(-1)?.t ?? 0;
// (o outro pode vir andando de outra calçada até ela)
const punching = await sawLog("comecou-soco", t3, 300_000);
check("encaram e saem no soco; aviso de briga", punching && (await sawToast(/Briga na calçada/, 20_000)));
await simWait(1.5);
st = await street();
const fa = f ? await person(f.a) : null;
const fb = f ? await person(f.b) : null;
check("os dois brigando, um de frente para o outro", fa?.state === "brigar" || fb?.state === "brigar", `${fa?.state}/${fb?.state}, ${fa && fb ? f1(Math.hypot(fa.x - fb.x, fa.z - fb.z)) : "-"} m`);
check("no minimapa, a briga", (st?.markers?.length ?? 0) >= 1);
await shot("3-briga");
const ended = await ok(until((a) => (window.__gco.street()?.log ?? []).some((l) => l.kind === "briga" && l.event.startsWith("acabou") && l.t >= a), t3, 480_000));
const endLog = (await street())?.log.filter((l) => l.kind === "briga").pop();
const ga = f ? await person(f.a) : null;
const gb = f ? await person(f.b) : null;
const loser = endLog?.event === "acabou-a" ? gb : endLog?.event === "acabou-b" ? ga : null;
check(
  "a briga acaba: quem apanhou mais desiste e foge",
  ended && !!loser && loser.health < 30 && (loser.state === "fugir" || !loser.alive),
  `${endLog?.event ?? "-"}; vida ${ga?.health ?? "-"}/${gb?.health ?? "-"}; perdedor ${loser?.state ?? "-"}`,
);
c = await gco(() => window.__gco.city());
check("briga dos outros não dá alerta ao jogador", c.wanted === 0, `alerta ${c.wanted}`);

// ---- 4. sorteio ligado: acontece sozinho ----
await gco(() => window.__gco.teleport(-10, 34, Math.PI / 2));
await simWait(2);
const t4 = await gco(() => window.__gco.street().log.at(-1)?.t ?? 0);
await gco(() => window.__gco.streetAuto(true, 1));
// (sem gente perto o bastante, tenta de novo a cada 6 s; no CI o jogo anda devagar: até 8 min)
const auto = await ok(until((a) => (window.__gco.street()?.log ?? []).some((l) => l.event === "comecou" && l.t > a), t4, 480_000));
st = await street();
check("com o sorteio ligado, um crime de rua começa sozinho e o próximo fica para depois", auto && st.timer > 30, `${st.robbery ? "assalto" : st.fight ? "briga" : "-"}, próximo em ${f1(st.timer)} s`);
await gco(() => window.__gco.streetAuto(false));

check("sem erros no console", errors.length === 0, errors.slice(0, 3).join(" | "));
const passed = results.filter((r) => r.ok).length;
console.log(`\n${passed}/${results.length} verificações passaram`);
await browser.close();
server.close();
process.exit(passed === results.length ? 0 : 1);
