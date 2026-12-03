// Teste de ponta a ponta da história (capítulo 1): contatos no mundo,
// conversa com E, marcadores, as três missões, carro da missão, turma hostil,
// falha (hospital), desistir pela pausa, recompensa gravada, e a interface
// (objetivo, legendas, faixa) sem cobrir o resto do HUD no PC e no celular.
// Uso: npm run build && node tests/e2e/story.mjs
import { chromium, devices } from "playwright";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve("dist");
const OUT = path.resolve("tests/e2e/output");
const PORT = 4337;
fs.mkdirSync(OUT, { recursive: true });
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".wasm": "application/wasm", ".svg": "image/svg+xml", ".webp": "image/webp", ".png": "image/png", ".jpg": "image/jpeg", ".glb": "model/gltf-binary", ".ktx2": "image/ktx2", ".json": "application/json", ".mp4": "video/mp4", ".webm": "video/webm" };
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
const URL = `http://localhost:${PORT}/?test=1&autostart=1&dynres=0&quality=low`;

async function open(ctxOpts, query = "") {
  const ctx = await browser.newContext(ctxOpts);
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error" && !/getBoundingBoxRenderer|getOutlineRenderer/.test(m.text())) errors.push(m.text());
  });
  await page.goto(URL + query);
  // começa sem progresso de outras rodadas
  await page.evaluate(() => {
    for (const k of ["gco.historia", "gco.progresso", "gco.comercio"]) localStorage.removeItem(k);
  });
  await page.reload();
  await page.waitForFunction(() => window.__gco?.state() === "playing" && window.__gco.cityReady(), null, { timeout: 400_000, polling: 250 });
  await page.evaluate(() => {
    document.querySelector(".hint")?.classList.add("hidden");
    window.__gco.setHour(14);
  });
  return { ctx, page, errors };
}

/** Retângulos de elementos visíveis da interface (para conferir que não se cobrem). */
const rects = (page, sels) =>
  page.evaluate((list) => {
    const out = {};
    for (const s of list) {
      const el = document.querySelector(s);
      if (!el || el.classList.contains("hidden") || getComputedStyle(el).display === "none" || getComputedStyle(el).visibility === "hidden") continue;
      const r = el.getBoundingClientRect();
      if (r.width && r.height) out[s] = { x: r.left, y: r.top, w: r.width, h: r.height };
    }
    return out;
  }, sels);
const overlaps = (a, b) => a && b && a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const overlapList = (r, pairs) => pairs.filter(([a, b]) => overlaps(r[a], r[b])).map(([a, b]) => `${a} × ${b}`);

try {
  // ============================================================ PC
  const { ctx, page, errors } = await open({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const until = (fn, arg, timeout = 120_000) => page.waitForFunction(fn, arg, { timeout, polling: 200 });
  const gco = (fn, arg) => page.evaluate(fn, arg);
  const st = () => gco(() => window.__gco.story());
  const shot = (name) => page.screenshot({ path: path.join(OUT, `historia-${name}.png`) });
  const tp = (x, z, yaw) => gco(([a, b, y]) => window.__gco.teleport(a, b, y), [x, z, yaw]);
  const step = (id, i) => until(([m, k]) => window.__gco.story().active === m && window.__gco.story().step === k, [id, i]);
  const done = (id) => until((m) => window.__gco.story().done.includes(m), id);
  const money = () => gco(() => window.__gco.city().money);
  const press = async (key) => {
    await page.keyboard.press(key);
    await page.waitForTimeout(150);
  };
  /** Fica a `d` metros da Dona Zélia, olhando para ela (do lado do calçadão). */
  const faceZelia = async (d = 1.9) => {
    const z = (await st()).contacts.find((c) => c.id === "zelia");
    const p = z.person ?? z.home;
    await tp(p.x, p.z + d, Math.PI);
  };

  // ---------- contatos no mundo
  let s = await st();
  const zHome = s.contacts.find((c) => c.id === "zelia").home;
  await tp(zHome.x - 6, zHome.z + 9, Math.PI);
  await until(() => !!window.__gco.story().contacts.find((c) => c.id === "zelia").person, null, 120_000).catch(() => null);
  s = await st();
  const zel = s.contacts.find((c) => c.id === "zelia");
  check("Dona Zélia aparece no quiosque com o losango de missão", !!zel.person && s.markers.diamonds.includes("zelia") && s.available.includes("primeiro-dia"), zel.person ? `em (${zel.person.x.toFixed(1)}, ${zel.person.z.toFixed(1)})` : "não apareceu");
  const toastHint = await gco(() => document.querySelector(".toast")?.textContent ?? "");
  check("aviso de primeira vez aponta para a Dona Zélia", /Dona Zélia tem serviço/.test(toastHint), toastHint.slice(0, 80));
  const people = await gco(() => window.__gco.people());
  check("a Dona Zélia não conta como pedestre (não entra nos testes de briga)", (await gco(() => window.__gco.nearestPerson()))?.role !== "contato" && people.some((p) => p.role === "contato"));

  // ---------- Missão 1: Primeiro dia (com E de verdade)
  await faceZelia();
  await until(() => window.__gco.focus() === "historia-zelia", null, 30_000).catch(() => null);
  const prompt = await gco(() => document.querySelector(".prompt span")?.textContent ?? "");
  check("aviso para falar com ela e o nome da missão", prompt === "Falar com Dona Zélia (missão: Primeiro dia)", prompt);
  await press("KeyE");
  await until(() => window.__gco.story().active === "primeiro-dia", null, 20_000).catch(() => null);
  s = await st();
  const faixa = await gco(() => (document.querySelector(".faixa:not(.hidden)") ? document.querySelector(".faixa").textContent : ""));
  const leg1 = await gco(() => document.querySelector(".legenda:not(.hidden)")?.textContent ?? "");
  check("E começa a missão: faixa e primeira fala na tela", s.active === "primeiro-dia" && /Primeiro dia/.test(faixa) && /Dona Zélia/.test(leg1) && s.talking, `faixa: ${faixa} | legenda: ${leg1.slice(0, 60)}`);
  const r1 = await rects(page, [".legenda", ".faixa", ".objetivo", ".prompt", ".status", ".minimap", ".toast"]);
  await shot("conversa");
  const ov1 = overlapList(r1, [[".legenda", ".prompt"], [".legenda", ".minimap"], [".legenda", ".faixa"], [".objetivo", ".status"], [".objetivo", ".minimap"], [".faixa", ".status"], [".legenda", ".toast"], [".objetivo", ".toast"]]);
  check("PC: legenda, faixa e objetivo não cobrem o resto da tela", ov1.length === 0, ov1.join(", ") || Object.keys(r1).join(" "));
  // E passa a fala
  const line0 = s.line?.text;
  await press("KeyE");
  await until((t) => window.__gco.story().line?.text !== t, line0, 15_000).catch(() => null);
  s = await st();
  check("E passa para a próxima fala", s.line?.text !== line0 && s.active === "primeiro-dia" && s.step === 0, `${line0?.slice(0, 30)} → ${s.line?.text?.slice(0, 30)}`);
  for (let i = 0; i < 6 && (await st()).step === 0; i++) await press("KeyE");
  await step("primeiro-dia", 1).catch(() => null);
  s = await st();
  const obj = await gco(() => document.querySelector(".objetivo:not(.hidden)")?.textContent ?? "");
  check("fim da conversa: objetivo do banco, marcador e alvo no minimapa", s.step === 1 && /Banco Maré Alta/.test(obj) && s.markers.beam && s.markers.ring && !!s.target, `${obj} | alvo ${s.target ? `(${s.target.x.toFixed(0)}, ${s.target.z.toFixed(0)})` : "nenhum"}`);
  await page.waitForTimeout(400);
  await shot("objetivo-banco");

  const places = await gco(() => window.__gco.places());
  const bank = places.find((p) => p.kind === "banco" && p.name === "Banco Maré Alta" && p.center.z < 120);
  const out = (p, k) => {
    const dx = p.door.x - p.center.x;
    const dz = p.door.z - p.center.z;
    const L = Math.hypot(dx, dz);
    return { x: p.door.x + (dx / L) * k, z: p.door.z + (dz / L) * k, yaw: Math.atan2(-dx, -dz) };
  };
  // de carro não vale: o passo pede a pé
  let o = out(bank, 0);
  await tp(o.x, o.z, o.yaw);
  await step("primeiro-dia", 2).catch(() => null);
  check("chegou à porta do banco a pé", (await st()).step === 2);
  await tp(bank.service.x, bank.service.z, Math.atan2(bank.center.x - bank.service.x, bank.center.z - bank.service.z));
  await until(() => window.__gco.focus() === "historia-acao", null, 30_000).catch(() => null);
  const p2 = await gco(() => document.querySelector(".prompt span")?.textContent ?? "");
  check("no caixa, a ação da missão ganha do balcão comum", p2 === "Depositar o envelope da Dona Zélia", p2);
  await shot("caixa-do-banco");
  await press("KeyE");
  await step("primeiro-dia", 3).catch(() => null);
  s = await st();
  check("depositou: fala do caixa e objetivo de sair", s.step === 3 && /Caixa do banco/.test(s.line?.who ?? ""), `${s.line?.who}: ${s.line?.text?.slice(0, 40)}`);
  o = out(bank, 2.8);
  await tp(o.x, o.z, o.yaw + Math.PI);
  await step("primeiro-dia", 4).catch(() => null);
  // a fala do Cação entra depois da fala do caixa, que dura o tempo de leitura
  // no relógio do jogo: no CI sem placa de vídeo isso passa de 60 s de
  // relógio de parede. O estado é lido no mesmo instante em que a fala aparece.
  s =
    (await until(() => { const q = window.__gco.story(); return q.line?.who === "Cação" ? q : null; }, null, 300_000)
      .then((h) => h.jsonValue())
      .catch(() => null)) ?? (await st());
  const olheiro = s.groups.find((g) => g.id === "olheiro");
  check("na saída o Cação aparece, fala e foge", s.step === 4 && !!olheiro && olheiro.members[0].state === "fugir" && /Cação/.test(s.line?.who ?? ""), olheiro ? `${olheiro.members[0].state}, fala: ${s.line?.who}` : "sem olheiro");
  await shot("olheiro");
  const m0 = await money();
  await faceZelia(2.4);
  await step("primeiro-dia", 5).catch(() => null);
  await gco(() => window.__gco.storySkip());
  await done("primeiro-dia").catch(() => null);
  s = await st();
  const m1 = await money();
  const saved = await gco(() => JSON.parse(localStorage.getItem("gco.historia") ?? "{}"));
  check("Primeiro dia concluído: R$ 100, faixa e progresso gravado", s.done.includes("primeiro-dia") && m1 === m0 + 100 && saved.done?.includes("primeiro-dia") && !s.active, `R$ ${m0} → ${m1}, gravado: ${JSON.stringify(saved)}`);
  await page.waitForTimeout(300);
  await shot("missao-concluida");

  // ---------- Missão 2: falha no hospital e nova tentativa
  await page.waitForTimeout(600);
  await faceZelia();
  await until(() => window.__gco.focus() === "historia-zelia", null, 30_000).catch(() => null);
  await press("KeyE");
  await until(() => window.__gco.story().active === "entrega-no-morro", null, 20_000).catch(() => null);
  s = await st();
  const car1 = s.cars.find((c) => c.id === "trilha");
  check("Entrega no morro: o Trilha da Dona Zélia aparece estacionado", !!car1 && Math.hypot(car1.x - 19.5, car1.z - 120) < 40, car1 ? `${car1.car} em (${car1.x.toFixed(1)}, ${car1.z.toFixed(1)})` : "sem carro");
  await gco(() => window.__gco.storySkip());
  await step("entrega-no-morro", 1).catch(() => null);
  await gco(() => window.__gco.hurtPlayer(999));
  await until(() => !window.__gco.story().active, null, 30_000).catch(() => null);
  const fail = await gco(() => document.querySelector(".faixa:not(.hidden)")?.textContent ?? "");
  check("cair no hospital faz a missão falhar com o motivo", !(await st()).active && /falhou/i.test(fail) && /hospital/.test(fail), fail);
  await shot("missao-falhou");
  await until(() => window.__gco.city().health > 50, null, 120_000).catch(() => null);
  await faceZelia();
  await until(() => window.__gco.focus() === "historia-zelia", null, 30_000).catch(() => null);
  await press("KeyE");
  await until(() => window.__gco.story().active === "entrega-no-morro", null, 20_000).catch(() => null);
  s = await st();
  const car2 = s.cars.find((c) => c.id === "trilha");
  // o total de carros da cidade muda sozinho (trânsito, polícia, oficinas):
  // confere que o Trilha da tentativa anterior saiu (ou é o mesmo carro)
  const allCars = await gco(() => window.__gco.cars());
  const oldStill = !!car1 && car2?.car !== car1.car && allCars.some((c) => c.id === car1.car);
  check("nova tentativa: o Trilha volta para a vaga (sem carro repetido)", !!car2 && !oldStill, `antes ${car1?.car}, agora ${car2?.car}; o antigo ${oldStill ? "continua na cidade" : "saiu"}`);
  await gco(() => window.__gco.storySkip());
  await step("entrega-no-morro", 1).catch(() => null);
  s = await st();
  check("objetivo de entrar no carro aponta para ele", /Entre no Trilha/.test(s.objective ?? "") && !!s.target && Math.hypot(s.target.x - car2.x, s.target.z - car2.z) < 1, s.objective);
  // entra com E
  await tp(car2.x, car2.z + 2.3, Math.PI);
  await until((id) => window.__gco.focus() === `carro-${id}`, car2.car, 30_000).catch(() => null);
  await press("KeyE");
  await step("entrega-no-morro", 2).catch(() => null);
  s = await st();
  const timer = await gco(() => document.querySelector(".objetivo .timer:not(.hidden)")?.textContent ?? "");
  check("entrou: objetivo do boteco com o relógio correndo", s.step === 2 && s.timeLeft > 100 && /^\d:\d\d$/.test(timer), `${s.objective} · ${timer}`);
  await shot("relogio");
  // saiu do carro: o objetivo manda voltar
  await press("KeyE");
  await until(() => /Volte para o Trilha/.test(window.__gco.story().objective ?? ""), null, 20_000).catch(() => null);
  check("fora do carro: \"Volte para o Trilha da Dona Zélia\"", /Volte para o Trilha da Dona Zélia/.test((await st()).objective ?? ""), (await st()).objective);
  await tp(car2.x, car2.z + 2.3, Math.PI);
  await until((id) => window.__gco.focus() === `carro-${id}`, car2.car, 30_000).catch(() => null);
  await press("KeyE");
  await until(() => !!window.__gco.car(), null, 20_000).catch(() => null);
  const bar = places.find((p) => p.name === "Boteco Saideira");
  o = out(bar, 2.8);
  await gco(([x, z]) => window.__gco.moveCar(x, z, Math.PI / 2), [o.x, o.z]);
  await step("entrega-no-morro", 3).catch(() => null);
  s = await st();
  const ani = s.contacts.find((c) => c.id === "anibal");
  check("chegou de carro ao Boteco Saideira: o Seu Aníbal está na porta e fala", s.step === 3 && !!ani.person && /Seu Aníbal/.test(s.line?.who ?? ""), ani.person ? `Aníbal em (${ani.person.x.toFixed(1)}, ${ani.person.z.toFixed(1)}), ${s.line?.who}` : "Aníbal não apareceu");
  const cityAtBar = await gco(() => window.__gco.people().filter((p) => p.alive));
  const nearBar = cityAtBar.filter((p) => Math.hypot(p.x - o.x, p.z - o.z) < 130).length;
  check("dirigindo, a cidade ganha vida em volta do carro (não só onde o jogador desceu)", nearBar >= 3, `${nearBar} pessoas a menos de 130 m do boteco`);
  await page.waitForTimeout(500);
  await shot("boteco");
  await gco(() => window.__gco.storySkip());
  await step("entrega-no-morro", 4).catch(() => null);
  const m2 = await money();
  await gco(() => window.__gco.moveCar(19.5, 16, Math.PI / 2));
  await step("entrega-no-morro", 5).catch(() => null);
  await gco(() => window.__gco.storySkip());
  await done("entrega-no-morro").catch(() => null);
  check("Entrega no morro concluída: R$ 150", (await st()).done.includes("entrega-no-morro") && (await money()) === m2 + 150, `R$ ${m2} → ${await money()}`);
  await press("KeyE"); // sai do carro
  await until(() => !window.__gco.car(), null, 20_000).catch(() => null);

  // ---------- Missão 3: desistir pela pausa, depois expulsar os Tubarões
  await page.waitForTimeout(600);
  await faceZelia();
  await until(() => window.__gco.focus() === "historia-zelia", null, 30_000).catch(() => null);
  await press("KeyE");
  await until(() => window.__gco.story().active === "taxa-de-protecao", null, 20_000).catch(() => null);
  s = await st();
  const first = s.groups.find((g) => g.id === "tubaroes");
  check("Taxa de proteção: o Cação chega com dois Tubarões", !!first && first.members.length === 3 && first.members.every((m) => m.alive), first ? first.members.map((m) => m.state).join(", ") : "sem turma");
  await press("Escape");
  await until(() => window.__gco.state() === "paused", null, 20_000).catch(() => null);
  const abortBtn = await gco(() => {
    const b = document.querySelector('[data-act="abort-mission"]');
    return b && !b.classList.contains("hidden") ? b.textContent : "";
  });
  check("pausa mostra \"Desistir da missão\"", /Desistir da missão \(Taxa de proteção\)/.test(abortBtn), abortBtn);
  await page.screenshot({ path: path.join(OUT, "historia-pausa.png") });
  await page.click('[data-act="abort-mission"]');
  await until(() => window.__gco.state() === "playing" && !window.__gco.story().active, null, 20_000).catch(() => null);
  const fail2 = await gco(() => document.querySelector(".faixa:not(.hidden)")?.textContent ?? "");
  check("desistiu: missão falha, o jogo volta e a turma vai embora", !(await st()).active && /desistiu/.test(fail2), fail2);
  await page.waitForTimeout(600);
  await faceZelia();
  await until(() => window.__gco.focus() === "historia-zelia", null, 30_000).catch(() => null);
  await press("KeyE");
  await until(() => window.__gco.story().active === "taxa-de-protecao", null, 20_000).catch(() => null);
  s = await st();
  const grp = s.groups.find((g) => g.id === "tubaroes");
  const ids = new Set((await gco(() => window.__gco.people())).map((p) => p.id));
  check("nova tentativa: a turma anterior saiu de cena (não aparecem dois Cação)", !!grp && first.members.every((m) => !ids.has(m.id)), grp ? `${grp.members.length} novos` : "sem turma");
  // câmera virada para o calçadão, de onde a turma chega (só para a captura)
  await gco(() => window.__gco.setYaw(0.5));
  await page.waitForTimeout(2500);
  await shot("tubaroes-chegando");
  await gco(() => window.__gco.storySkip());
  await step("taxa-de-protecao", 1).catch(() => null);
  await page.waitForTimeout(800);
  s = await st();
  const g2 = s.groups.find((g) => g.id === "tubaroes");
  const objFight = await gco(() => document.querySelector(".objetivo span")?.textContent ?? "");
  check("expulsar: os três partem para a briga e aparecem no minimapa", s.step === 1 && g2.members.every((m) => m.hostile) && objFight === "Expulse os Tubarões: 0 de 3" && s.minimap.enemies.length === 3, `${g2.members.map((m) => m.state).join(", ")} · ${objFight} · ${s.minimap.enemies.length} no minimapa`);
  await gco(() => window.__gco.setYaw(0.5));
  await page.waitForTimeout(600);
  await shot("briga");
  // três socos em cada um (cada soco do jogador tira 14): com a vida abaixo de 60 eles fogem
  for (const m of g2.members) {
    for (let i = 0; i < 3; i++) {
      await gco((id) => window.__gco.hurtPerson(id, 14), m.id);
      await page.waitForTimeout(250);
    }
  }
  await until(() => window.__gco.story().step >= 2 || !window.__gco.story().active, null, 60_000).catch(() => null);
  s = await st();
  check("três socos em cada um: os Tubarões fogem e o passo termina", s.step >= 2 || s.done.includes("taxa-de-protecao"), `passo ${s.step}, ${s.groups[0]?.members.map((m) => `${m.state}/${m.health}`).join(", ")}`);
  await gco(() => window.__gco.clearWanted());
  await faceZelia(2);
  await step("taxa-de-protecao", 4).catch(() => null);
  const m3 = await money();
  await gco(() => window.__gco.storySkip());
  await done("taxa-de-protecao").catch(() => null);
  check("Taxa de proteção concluída: R$ 400", (await st()).done.includes("taxa-de-protecao") && (await money()) === m3 + 400, `R$ ${m3} → ${await money()}`);
  await until(() => document.querySelector(".faixa.capitulo:not(.hidden)"), null, 120_000).catch(() => null);
  const cap = await gco(() => document.querySelector(".faixa.capitulo:not(.hidden)")?.textContent ?? "");
  check("fim do capítulo 1 na tela e nenhuma missão sobrando", /Capítulo 1: Maré Alta concluído/i.test(cap) && (await st()).available.length === 0, cap);
  await shot("capitulo");
  // sem missão: a conversa vira bate-papo
  await page.waitForTimeout(500);
  await faceZelia();
  await until(() => window.__gco.focus() === "historia-zelia", null, 30_000).catch(() => null);
  const p3 = await gco(() => document.querySelector(".prompt span")?.textContent ?? "");
  await press("KeyE");
  await page.waitForTimeout(300);
  s = await st();
  check("depois do capítulo: \"Conversar com Dona Zélia\" e uma fala solta", p3 === "Conversar com Dona Zélia" && !!s.line && !s.line.block && !s.active, `${p3} · ${s.line?.text?.slice(0, 50)}`);

  // recarrega: o progresso continua
  await page.reload();
  await page.waitForFunction(() => window.__gco?.state() === "playing" && window.__gco.cityReady(), null, { timeout: 400_000, polling: 250 });
  s = await st();
  check("depois de recarregar: as três missões continuam feitas", ["primeiro-dia", "entrega-no-morro", "taxa-de-protecao"].every((id) => s.done.includes(id)), s.done.join(", "));
  const errs = await gco(() => window.__gco.errors());
  check("PC: sem erros", errors.length === 0 && errs.length === 0, [...errors, ...errs].slice(0, 3).join(" | "));
  await ctx.close();

  // ============================================================ celular deitado
  const mob = await open({ ...devices["iPhone 13 landscape"] });
  const mp = mob.page;
  const mst = () => mp.evaluate(() => window.__gco.story());
  const mz = (await mst()).contacts.find((c) => c.id === "zelia").home;
  await mp.evaluate(([x, z]) => window.__gco.teleport(x, z + 2, Math.PI), [mz.x, mz.z]);
  await mp.waitForFunction(() => !!window.__gco.story().contacts.find((c) => c.id === "zelia").person, null, { timeout: 120_000, polling: 250 }).catch(() => null);
  await mp.evaluate(() => window.__gco.storyStart("primeiro-dia"));
  await mp.waitForFunction(() => !!document.querySelector(".legenda:not(.hidden)"), null, { timeout: 30_000, polling: 200 }).catch(() => null);
  const kbd = await mp.evaluate(() => document.querySelector(".legenda kbd")?.textContent ?? "");
  const useLit = await mp.evaluate(() => document.querySelector(".t-use")?.classList.contains("ready") ?? false);
  check("celular: a legenda mostra \"Usar\" para passar e o botão Usar acende", kbd === "Usar" && useLit, `tecla: ${kbd}, botão aceso: ${useLit}`);
  // medido logo que a fala aparece, com a faixa da missão ainda na tela
  const sels = [".legenda", ".faixa", ".objetivo", ".status", ".minimap", ".toast", ".prompt", ".t-use", ".t-jump", ".t-fire", ".t-sprint", ".t-crouch", ".t-weapon", ".t-camera", ".t-pause"];
  const mr1 = await rects(mp, sels);
  await mp.screenshot({ path: path.join(OUT, "historia-celular-conversa.png") });
  const pairsTalk = [".t-use", ".t-jump", ".t-fire", ".t-sprint", ".t-crouch", ".t-weapon", ".t-camera", ".status", ".minimap", ".toast"].map((b) => [".legenda", b]);
  const mo1 = overlapList(mr1, [...pairsTalk, [".faixa", ".status"], [".faixa", ".minimap"]]);
  check("celular: legenda e faixa não cobrem botões nem o painel", mo1.length === 0 && !!mr1[".legenda"] && !!mr1[".faixa"], mo1.join(", ") || `legenda em x ${mr1[".legenda"]?.x.toFixed(0)}–${(mr1[".legenda"]?.x + mr1[".legenda"]?.w).toFixed(0)}`);
  await mp.evaluate(() => window.__gco.storySkip());
  await mp.waitForFunction(() => window.__gco.story().step === 1 && !!document.querySelector(".objetivo:not(.hidden) span:not(.hidden)"), null, { timeout: 30_000, polling: 200 }).catch(() => null);
  // a faixa some (conta o tempo do jogo: num aparelho lento demora mais)
  await mp.waitForFunction(() => !document.querySelector(".faixa:not(.hidden)"), null, { timeout: 60_000, polling: 250 }).catch(() => null);
  await mp.screenshot({ path: path.join(OUT, "historia-celular-objetivo.png") });
  const mr2 = await rects(mp, sels);
  const mo2 = overlapList(mr2, [".status", ".minimap", ".t-use", ".t-jump", ".t-sprint", ".t-camera", ".t-pause", ".toast", ".prompt"].map((b) => [".objetivo", b]));
  check("celular: objetivo embaixo do minimapa, sem cobrir nada", mo2.length === 0 && !!mr2[".objetivo"], mo2.join(", ") || `objetivo em y ${mr2[".objetivo"]?.y.toFixed(0)}`);
  const merrs = await mp.evaluate(() => window.__gco.errors());
  check("celular: sem erros", mob.errors.length === 0 && merrs.length === 0, [...mob.errors, ...merrs].slice(0, 3).join(" | "));
  await mob.ctx.close();
} catch (e) {
  check("execução sem exceção", false, String(e).slice(0, 300));
} finally {
  await browser.close();
  server.close();
}
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} verificações da história passaram`);
process.exit(failed.length ? 1 : 0);
