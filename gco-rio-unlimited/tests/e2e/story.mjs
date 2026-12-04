// Teste de ponta a ponta da história (capítulo 1): contatos no mundo,
// conversa em cena com E (câmera de cinema, texto aos poucos, escolhas com
// números e o que elas mudam), marcadores, as três missões, carro da missão,
// turma hostil, falha (hospital), desistir pela pausa, recompensa gravada,
// bate-papo com tópicos depois do capítulo, e a interface (objetivo,
// conversa, faixa) sem cobrir o resto do HUD no PC e no celular.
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
      const cs = el && getComputedStyle(el);
      if (!el || el.classList.contains("hidden") || cs.display === "none" || cs.visibility === "hidden" || cs.opacity === "0") continue;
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
  /** Vista da conversa agora (null fora dela). */
  const view = async () => (await st()).talk?.view ?? null;
  /**
   * Passa as falas com E até aparecer uma escolha (ou a conversa acabar).
   * Só aperta E fora da escolha, para não confirmar uma opção sem querer.
   */
  const toChoice = async () => {
    for (let i = 0; i < 40; i++) {
      const v = await view();
      if (!v || v.kind === "escolha") return v;
      await press("KeyE");
      await page.waitForTimeout(200);
    }
    return view();
  };
  /** Escolhe a opção `n` (1, 2, 3…) com a tecla do número e espera a resposta aparecer. */
  const pick = async (n) => {
    const v = await view();
    await press(`Digit${n}`);
    await until((t) => window.__gco.story().talk?.view.text === t || !window.__gco.story().talk, v.options[n - 1], 20_000).catch(() => null);
    return view();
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
  await until(() => window.__gco.story().scene > 0.99, null, 30_000).catch(() => null);
  s = await st();
  const faixa = await gco(() => (document.querySelector(".faixa:not(.hidden)") ? document.querySelector(".faixa").textContent : ""));
  const cena = await gco(() => ({ on: !!document.querySelector(".em-cena"), narr: document.querySelector(".narracao:not(.hidden)")?.textContent ?? "" }));
  check(
    "E começa a missão em cena: faixa, faixas de cinema e a narração da missão",
    s.active === "primeiro-dia" && /Primeiro dia/.test(faixa) && !!s.talk?.cinema && s.talk.partner === "zelia" && s.talk.view.kind === "narracao" && cena.on && cena.narr.length > 10,
    `faixa: ${faixa} | narração: ${cena.narr.slice(0, 50)}`,
  );
  const cam = await gco(() => window.__gco.cameraPose());
  const me = await gco(() => window.__gco.player());
  check("a câmera da cena sai das costas do jogador (plano aberto, mais alto)", cam.y > me.y + 3 && Math.hypot(cam.x - me.x, cam.z - me.z) > 3, `câmera a ${(cam.y - me.y).toFixed(1)} m de altura`);
  const r1 = await rects(page, [".narracao", ".dialogo", ".faixa", ".objetivo", ".prompt", ".status", ".minimap", ".toast"]);
  await shot("conversa");
  const ov1 = overlapList(r1, [[".narracao", ".faixa"], [".dialogo", ".faixa"], [".narracao", ".toast"], [".dialogo", ".toast"]]);
  const hud1 = [".status", ".minimap", ".objetivo", ".prompt"].filter((k) => r1[k]);
  check("PC: na cena, narração e faixa não se cobrem e o HUD some", ov1.length === 0 && hud1.length === 0, ov1.join(", ") || hud1.join(", ") || Object.keys(r1).join(" "));
  // E mostra a fala inteira; outro E passa para a próxima. O E precisa chegar
  // com a fala ainda aparecendo: se ela já apareceu inteira (o teste levou
  // tempo para tirar a captura), um E passa para a próxima fala e o teste
  // tenta nela, logo no começo.
  let t0 = "";
  let revealed = null;
  for (let i = 0; i < 4 && !revealed; i++) {
    const q = (await st()).talk;
    if (!q || q.view.kind === "escolha") break;
    const txt = q.view.text;
    if (q.shown < txt.length - 12) {
      t0 = txt;
      const before = q.shown;
      await press("KeyE");
      await until((t) => { const r = window.__gco.story().talk; return !!r && (r.view.text !== t || r.shown >= t.length); }, t0, 30_000).catch(() => null);
      const r = (await st()).talk;
      revealed = { ok: r?.view.text === t0 && r.shown >= t0.length, note: `${before} → ${r?.shown}/${t0.length} letras` };
    } else {
      await press("KeyE");
      await until((t) => window.__gco.story().talk?.view.text !== t, txt, 30_000).catch(() => null);
    }
  }
  check("E mostra a fala inteira de uma vez", !!revealed?.ok, revealed?.note ?? "nenhuma fala pega ainda aparecendo");
  await press("KeyE");
  await until((t) => window.__gco.story().talk?.view.text !== t, t0, 30_000).catch(() => null);
  s = await st();
  check("outro E passa para a próxima fala", !!s.talk && s.talk.view.text !== t0 && s.active === "primeiro-dia" && s.step === 0, `${t0.slice(0, 30)} → ${s.talk?.view.text?.slice(0, 30)}`);
  // primeira escolha: as opções na tela, com o número de cada uma
  let v = await toChoice();
  const opts = await gco(() => [...document.querySelectorAll(".escolhas:not(.hidden) button")].map((b) => b.textContent));
  check(
    "escolha de resposta na tela, com números",
    v?.kind === "escolha" && v.options.length >= 2 && opts.length === v.options.length && opts.every((o, i) => o === `${i + 1}${v.options[i]}`),
    opts.join(" | "),
  );
  await shot("escolha");
  const want = v.options[1];
  v = await pick(2);
  check("a tecla 2 escolhe a segunda resposta, que o jogador fala", v?.kind === "fala" && v.who === "Você" && v.text === want, `${v?.who}: ${v?.text}`);
  await page.waitForTimeout(600);
  await shot("fala-do-jogador");
  // vai até o fim da conversa (as outras escolhas com 1)
  for (let i = 0; i < 6 && (await st()).step === 0; i++) {
    v = await toChoice();
    if (v?.kind === "escolha") await pick(1);
  }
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
  check(
    "chegou de carro ao Boteco Saideira: o Seu Aníbal está na porta e conversa em cena",
    s.step === 3 && !!ani.person && s.talk?.view.who === "Seu Aníbal" && s.talk.partner === "anibal" && s.talk.cinema,
    ani.person ? `Aníbal em (${ani.person.x.toFixed(1)}, ${ani.person.z.toFixed(1)}), ${s.talk?.view.who}, cena: ${s.talk?.cinema}` : "Aníbal não apareceu",
  );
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
  // a escolha muda a briga: "Calma…" faz um dos três desistir
  v = await toChoice();
  const calma = v?.kind === "escolha" ? v.options.findIndex((o) => /^Calma/.test(o)) : -1;
  const pagar = v?.kind === "escolha" && v.options.some((o) => /Pagar a taxa: R\$ 200/.test(o));
  check("Cação pergunta e há a opção de pagar a taxa (com R$ 200 no bolso)", calma >= 0 && pagar, v?.options?.join(" | "));
  if (calma >= 0) await pick(calma + 1);
  for (let i = 0; i < 6 && (await st()).step === 0; i++) {
    v = await toChoice();
    if (v?.kind === "escolha") await pick(1);
  }
  await step("taxa-de-protecao", 1).catch(() => null);
  await page.waitForTimeout(800);
  s = await st();
  const calm = s.groups.find((g) => g.id === "tubaroes");
  check(
    "escolheu \"Calma\": um Tubarão vai embora andando e só dois brigam",
    !!calm && calm.members.filter((m) => m.gone).length === 1 && calm.members.filter((m) => !m.gone && m.hostile).length === 2,
    calm ? calm.members.map((m) => `${m.gone ? "foi" : m.state}${m.hostile ? "/hostil" : ""}`).join(", ") : "sem turma",
  );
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
  await until(() => !!window.__gco.story().talk, null, 20_000).catch(() => null);
  s = await st();
  check("depois do capítulo: \"Conversar com Dona Zélia\" abre um bate-papo (sem missão)", p3 === "Conversar com Dona Zélia" && s.talk?.view.who === "Dona Zélia" && !s.active, `${p3} · ${s.talk?.view.text?.slice(0, 50)}`);
  v = await toChoice();
  const topics = v?.options ?? [];
  check("o bate-papo tem assuntos e um jeito de encerrar", topics.includes("Como anda o bairro?") && topics.includes("Até mais, Dona Zélia."), topics.join(" | "));
  v = await pick(topics.indexOf("Como anda o bairro?") + 1);
  v = await toChoice();
  check("depois de falar de um assunto, ele sai da lista", v?.kind === "escolha" && !v.options.includes("Como anda o bairro?") && v.options.includes("Até mais, Dona Zélia."), v?.options?.join(" | "));
  if (v?.kind === "escolha") await pick(v.options.indexOf("Até mais, Dona Zélia.") + 1);
  for (let i = 0; i < 6 && (await st()).talk; i++) await toChoice();
  await until(() => !window.__gco.story().talk && window.__gco.story().scene === 0, null, 30_000).catch(() => null);
  s = await st();
  check("\"Até mais\" encerra o bate-papo e a câmera volta", !s.talk && s.scene === 0, JSON.stringify(s.talk?.view ?? null));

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
  await mp.waitForFunction(() => !!document.querySelector(".narracao:not(.hidden)"), null, { timeout: 30_000, polling: 200 }).catch(() => null);
  const useLit = await mp.evaluate(() => document.querySelector(".t-use")?.classList.contains("ready") ?? false);
  // o botão Usar passa a conversa: mostra o texto inteiro, depois a próxima, até a primeira fala
  for (let i = 0; i < 8 && (await mst()).talk?.view.kind === "narracao"; i++) {
    await mp.tap(".t-use");
    await mp.waitForTimeout(300);
  }
  await mp.waitForFunction(() => window.__gco.story().talk?.view.kind === "fala", null, { timeout: 30_000, polling: 200 }).catch(() => null);
  const kbd = await mp.evaluate(() => document.querySelector(".conversa kbd")?.textContent ?? "");
  check("celular: o botão Usar acende e passa a conversa; a fala mostra \"Usar\"", useLit && kbd === "Usar" && (await mst()).talk?.view.kind === "fala", `tecla: ${kbd}, botão aceso: ${useLit}, agora: ${(await mst()).talk?.view.kind}`);
  // na cena só fica o botão Usar; a conversa não cobre ele
  const sels = [".dialogo", ".faixa", ".objetivo", ".status", ".minimap", ".toast", ".prompt", ".t-use", ".t-jump", ".t-fire", ".t-sprint", ".t-crouch", ".t-weapon", ".t-camera", ".t-pause"];
  const mr1 = await rects(mp, sels);
  await mp.screenshot({ path: path.join(OUT, "historia-celular-conversa.png") });
  const mo1 = overlapList(mr1, [[".dialogo", ".t-use"], [".dialogo", ".faixa"], [".dialogo", ".toast"]]);
  const left = [".t-jump", ".t-fire", ".t-sprint", ".t-crouch", ".t-weapon", ".t-camera", ".status", ".minimap"].filter((k) => mr1[k]);
  check("celular: na cena só o botão Usar fica, e a conversa não cobre ele", mo1.length === 0 && !!mr1[".dialogo"] && !!mr1[".t-use"] && left.length === 0, mo1.join(", ") || left.join(", ") || `conversa em x ${mr1[".dialogo"]?.x.toFixed(0)}–${(mr1[".dialogo"]?.x + mr1[".dialogo"]?.w).toFixed(0)}`);
  // escolha pelo toque
  for (let i = 0; i < 12 && (await mst()).talk?.view.kind !== "escolha"; i++) {
    await mp.tap(".t-use");
    await mp.waitForTimeout(300);
  }
  const mv = (await mst()).talk?.view;
  if (mv?.kind === "escolha") await mp.tap('.escolhas [data-escolha="2"]');
  await mp.waitForFunction((t) => window.__gco.story().talk?.view.text === t, mv?.options?.[2], { timeout: 20_000, polling: 200 }).catch(() => null);
  const mv2 = (await mst()).talk?.view;
  check("celular: tocar numa resposta escolhe ela", mv?.kind === "escolha" && mv2?.who === "Você" && mv2.text === mv.options[2], `${mv2?.who}: ${mv2?.text}`);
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
