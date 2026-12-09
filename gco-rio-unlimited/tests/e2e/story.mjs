// Teste de ponta a ponta da história (capítulo 1: Dívida): contatos no mundo,
// conversa em cena com E (câmera de cinema que enxerga quem fala, texto aos
// poucos, escolhas com números e o que elas mudam), as cinco missões
// (cobrança, desmanche, entrega no morro de moto, taxa de proteção e o
// assalto ao mercado), alerta da polícia, falha (hospital), desistir pela
// pausa, recompensa gravada, bate-papo depois do capítulo e a interface
// (objetivo, conversa, faixa) sem cobrir o resto do HUD no PC e no celular.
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
  page.setDefaultTimeout(120_000); // CI lento: clique e espera com folga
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
  const wanted = () => gco(() => window.__gco.city().wanted);
  const press = async (key) => {
    await page.keyboard.press(key);
    await page.waitForTimeout(150);
  };
  /** Vista da conversa agora (null fora dela). */
  const view = async () => (await st()).talk?.view ?? null;
  /** Textos que passaram pela conversa (para conferir falas que dependem das escolhas). */
  let heard = [];
  /**
   * Passa as falas com E até aparecer uma escolha (ou a conversa acabar).
   * Só aperta E fora da escolha, para não confirmar uma opção sem querer.
   */
  const toChoice = async () => {
    for (let i = 0; i < 60; i++) {
      const v = await view();
      if (v?.text) heard.push(v.text);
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
  /** Vai até a escolha e escolhe a opção que bate com `re` (devolve as opções que havia). */
  const choose = async (re) => {
    const v = await toChoice();
    const opts = v?.kind === "escolha" ? v.options : [];
    const i = opts.findIndex((o) => re.test(o));
    if (i >= 0) await pick(i + 1);
    return opts;
  };
  /** Pula o resto da conversa (escolhas padrão) e espera ela sair da tela. */
  const skipTalk = async () => {
    await gco(() => window.__gco.storySkip());
    await until(() => !window.__gco.story().talk, null, 30_000).catch(() => null);
  };
  const contact = async (id) => (await st()).contacts.find((c) => c.id === id);
  /**
   * Fica a `d` metros na frente do contato, olhando para ele, e espera ele
   * aparecer (e, com `focus`, o aviso de falar com ele).
   */
  const faceContact = async (id, d = 1.9, focus = false) => {
    let c = await contact(id);
    const at = (q) => {
      const p = q.person ?? q.home;
      return [p.x + Math.sin(q.yaw) * d, p.z + Math.cos(q.yaw) * d, q.yaw + Math.PI];
    };
    await tp(...at(c));
    await until((cid) => !!window.__gco.story().contacts.find((q) => q.id === cid).person, id, 120_000).catch(() => null);
    c = await contact(id);
    await tp(...at(c));
    if (focus) await until((cid) => window.__gco.focus() === `historia-${cid}`, id, 30_000).catch(() => null);
    return c;
  };
  /** Começa a missão do contato com E (e espera a conversa abrir). */
  const startWith = async (id, mission) => {
    await faceContact(id, id === "zelia" ? 1.9 : 2.2, true);
    const prompt = await gco(() => document.querySelector(".prompt span")?.textContent ?? "");
    await press("KeyE");
    await until((m) => window.__gco.story().active === m && !!window.__gco.story().talk, mission, 20_000).catch(() => null);
    return prompt;
  };
  /** Chega no alvo do passo: a pé (teleporte) ou dirigindo (leva o carro). */
  const reach = async (dx = 0, dz = 1) => {
    const t = (await st()).target;
    if (!t) return null;
    if (await gco(() => !!window.__gco.car())) await gco(([x, z]) => window.__gco.moveCar(x, z, 0), [t.x + dx, t.z + dz]);
    else await tp(t.x + dx, t.z + dz, Math.atan2(-dx, -dz));
    return t;
  };
  /** Entra no veículo da missão com E (chega por um lado livre: dentro da borracharia tem parede). */
  const board = async (mid) => {
    const c = (await st()).cars.find((q) => q.id === mid);
    if (!c) return null;
    for (const a of [0, Math.PI / 2, -Math.PI / 2, Math.PI]) {
      const x = c.x + Math.sin(a) * 2.3;
      const z = c.z + Math.cos(a) * 2.3;
      await tp(x, z, a + Math.PI);
      const ok = await until((id) => window.__gco.focus() === `carro-${id}`, c.car, 8_000).then(() => true, () => false);
      if (ok) break;
    }
    await press("KeyE");
    await until(() => !!window.__gco.car(), null, 20_000).catch(() => null);
    return c;
  };
  const leaveCar = async () => {
    if (!(await gco(() => !!window.__gco.car()))) return;
    await press("KeyE");
    await until(() => !window.__gco.car(), null, 20_000).catch(() => null);
  };
  /** A câmera da cena enxerga a cabeça de quem conversa (nenhuma parede no meio)? */
  const camSees = async (p) => {
    const cam = await gco(() => window.__gco.cameraPose());
    return gco(([a, b]) => window.__gco.lineClear(a, b), [cam, { x: p.x, y: p.y + 1.5, z: p.z }]);
  };
  const objText = () => gco(() => document.querySelector(".objetivo:not(.hidden)")?.textContent ?? "");
  const line = async () => (await st()).line;
  const places = await gco(() => window.__gco.places());
  const placeNamed = (name) => places.find((p) => p.name === name);

  // ---------- contatos no mundo
  let s = await st();
  const zHome = s.contacts.find((c) => c.id === "zelia").home;
  await tp(zHome.x - 6, zHome.z + 9, Math.PI);
  await until(() => !!window.__gco.story().contacts.find((c) => c.id === "zelia").person, null, 120_000).catch(() => null);
  s = await st();
  const zel = s.contacts.find((c) => c.id === "zelia");
  check("Dona Zélia aparece no quiosque com o losango de missão", !!zel.person && s.markers.diamonds.includes("zelia") && s.available.includes("primeiro-dia"), zel.person ? `em (${zel.person.x.toFixed(1)}, ${zel.person.z.toFixed(1)})` : "não apareceu");
  // o Dedé (capítulo 3) e a Lia (capítulo 4) já ficam no lugar deles, mas só passam missão depois
  check(
    "capítulo 1 novo: quatro contatos (Zélia, Aníbal, Cação, Vando), mais o Dedé e a Lia dos capítulos 3 e 4, e só a primeira missão liberada",
    s.contacts.map((c) => c.id).join() === "zelia,anibal,cacao,vando,dede,lia" && s.available.join() === "primeiro-dia",
    `${s.contacts.map((c) => c.id).join(", ")} · ${s.available.join(", ")}`,
  );
  const toastHint = await gco(() => document.querySelector(".toast")?.textContent ?? "");
  check("aviso de primeira vez aponta para a Dona Zélia", /Dona Zélia tem serviço/.test(toastHint), toastHint.slice(0, 80));
  const people = await gco(() => window.__gco.people());
  check("a Dona Zélia não conta como pedestre (não entra nos testes de briga)", (await gco(() => window.__gco.nearestPerson()))?.role !== "contato" && people.some((p) => p.role === "contato"));

  // ---------- Missão 1: Primeiro dia (com E de verdade)
  const m0 = await money();
  const prompt = await startWith("zelia", "primeiro-dia");
  check("aviso para falar com ela e o nome da missão", prompt === "Falar com Dona Zélia (missão: Primeiro dia)", prompt);
  await until(() => window.__gco.story().scene > 0.99, null, 30_000).catch(() => null);
  s = await st();
  const faixa = await gco(() => (document.querySelector(".faixa:not(.hidden)") ? document.querySelector(".faixa").textContent : ""));
  const cena = await gco(() => ({ on: !!document.querySelector(".em-cena"), narr: document.querySelector(".narracao:not(.hidden)")?.textContent ?? "" }));
  check(
    "E começa a missão em cena: faixa do capítulo Dívida, faixas de cinema e a narração da missão",
    s.active === "primeiro-dia" && /Primeiro dia/.test(faixa) && /Dívida/.test(faixa) && !!s.talk?.cinema && s.talk.partner === "zelia" && s.talk.view.kind === "narracao" && cena.on && cena.narr.length > 10,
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
  let obj = await objText();
  check("fim da conversa: objetivo de encontrar o Cação no Pé na Areia, marcador e alvo", s.step === 1 && /Encontre o Cação na porta do Boteco Pé na Areia/.test(obj) && s.markers.beam && s.markers.ring && !!s.target, `${obj} | alvo ${s.target ? `(${s.target.x.toFixed(0)}, ${s.target.z.toFixed(0)})` : "nenhum"}`);
  await page.waitForTimeout(400);
  await shot("objetivo");

  // o Cação na porta do boteco: a conversa dele em cena, o Seu Toninho chega
  await faceContact("cacao", 2.2);
  await step("primeiro-dia", 2).catch(() => null);
  await until(() => window.__gco.story().scene > 0.99, null, 30_000).catch(() => null);
  s = await st();
  const cac = s.contacts.find((c) => c.id === "cacao");
  const ton = s.groups.find((g) => g.id === "toninho");
  check(
    "no Pé na Areia: o Cação conversa em cena e o Seu Toninho está na porta do boteco",
    s.step === 2 && s.talk?.partner === "cacao" && s.talk.cinema && !!ton && ton.members[0].alive && !ton.members[0].gone && Math.hypot(ton.members[0].x - cac.person.x, ton.members[0].z - cac.person.z) < 6,
    ton ? `Toninho a ${Math.hypot(ton.members[0].x - cac.person.x, ton.members[0].z - cac.person.z).toFixed(1)} m do Cação` : "sem Toninho",
  );
  check("a câmera da conversa enxerga o Cação (nenhuma parede no meio)", await camSees(cac.person));
  check("o Sereno do Cação aparece estacionado", s.cars.some((c) => c.id === "sereno"), s.cars.map((c) => c.id).join(", "));
  await shot("cacao");
  await skipTalk();
  await step("primeiro-dia", 3).catch(() => null);
  // o Toninho só tem metade: a escolha fica gravada
  await until(() => !!window.__gco.story().talk, null, 20_000).catch(() => null);
  s = await st();
  check("o Seu Toninho fala com o jogador (parceiro da cena é ele)", s.talk?.partner === "Seu Toninho", `${s.talk?.partner}`);
  const tOpts = await choose(/^Paga a metade/);
  await skipTalk();
  await step("primeiro-dia", 4).catch(() => null);
  s = await st();
  check("escolha com o Toninho: aliviar a metade fica gravado", tOpts.length === 2 && s.flags.includes("aliviou-toninho") && !s.flags.includes("apertou-toninho"), `${tOpts.join(" | ")} → ${s.flags.join(", ")}`);
  obj = await objText();
  check("depois: cobrar a Dona Ivone no Quiosque Pôr do Sol", /Cobre a Dona Ivone, no Quiosque Pôr do Sol/.test(obj), obj);
  // a Dona Ivone no quiosque dela
  await reach(0, 0);
  await step("primeiro-dia", 5).catch(() => null);
  await until(() => !!window.__gco.story().talk, null, 20_000).catch(() => null);
  s = await st();
  const ivo = s.groups.find((g) => g.id === "ivone");
  check("no Pôr do Sol: a Dona Ivone espera no quiosque e conversa em cena", !!ivo && !ivo.members[0].gone && s.talk?.partner === "Dona Ivone" && s.talk.cinema, ivo ? `${ivo.members[0].state} em (${ivo.members[0].x.toFixed(1)}, ${ivo.members[0].z.toFixed(1)})` : "sem Ivone");
  await skipTalk();
  await step("primeiro-dia", 6).catch(() => null);
  // o balcão do Lanches do Calçadão
  await reach(0, 0);
  await until(() => window.__gco.focus() === "historia-acao", null, 30_000).catch(() => null);
  const p2 = await gco(() => document.querySelector(".prompt span")?.textContent ?? "");
  check("no balcão do Lanches, a ação da missão ganha do balcão comum", p2 === "Recolher a taxa do Lanches do Calçadão", p2);
  await press("KeyE");
  await step("primeiro-dia", 7).catch(() => null);
  s = await st();
  const sereno = s.cars.find((c) => c.id === "sereno");
  check("recolheu: fala do atendente e o objetivo aponta o Sereno na rua de trás", s.step === 7 && /Atendente/.test(s.line?.who ?? "") && /rua de trás do Lanches/.test(s.objective ?? "") && !!s.target && Math.hypot(s.target.x - sereno.x, s.target.z - sereno.z) < 1, `${s.line?.who}: ${s.objective}`);
  await board("sereno");
  await step("primeiro-dia", 8).catch(() => null);
  s = await st();
  const vHome = s.contacts.find((c) => c.id === "vando").home;
  check("no Sereno: levar o dinheiro ao Vando, na Borracharia do Zeca (lá no oeste)", /Leve o dinheiro ao Vando, na Borracharia do Zeca/.test(s.objective ?? "") && Math.hypot(vHome.x, vHome.z) > 800, `${s.objective} · Vando em (${vHome.x.toFixed(0)}, ${vHome.z.toFixed(0)})`);
  // chega de carro, desce e vai a pé até o Vando
  const vYaw = s.contacts.find((c) => c.id === "vando").yaw;
  await gco(([x, z]) => window.__gco.moveCar(x, z, 0), [vHome.x + Math.sin(vYaw) * 9, vHome.z + Math.cos(vYaw) * 9]);
  await page.waitForTimeout(800);
  await leaveCar();
  const van = await faceContact("vando", 2.2);
  await step("primeiro-dia", 9).catch(() => null);
  await until(() => window.__gco.story().scene > 0.99, null, 30_000).catch(() => null);
  const meV = await gco(() => window.__gco.player());
  check("o Vando fica de pé no chão da borracharia (na altura do jogador)", !!van.person && Math.abs(van.person.y - meV.y) < 0.5, van.person ? `Vando y ${van.person.y.toFixed(2)}, jogador y ${meV.y.toFixed(2)}` : "não apareceu");
  check("a câmera da conversa enxerga o Vando dentro da borracharia", await camSees(van.person));
  await shot("vando");
  heard = [];
  for (let i = 0; i < 6 && (await st()).step === 9 && (await st()).talk; i++) {
    v = await toChoice();
    if (v?.kind === "escolha") await pick(1);
  }
  check("o Vando cobra a metade do Toninho (a escolha muda a conversa)", heard.some((t) => /metade do Toninho/.test(t)), heard.slice(0, 4).join(" / "));
  await done("primeiro-dia").catch(() => null);
  s = await st();
  const m1 = await money();
  const saved = await gco(() => JSON.parse(localStorage.getItem("gco.historia") ?? "{}"));
  check("Primeiro dia concluído: R$ 200, faixa e progresso gravado (versão 2)", s.done.includes("primeiro-dia") && m1 === m0 + 200 && saved.v === 2 && saved.done?.includes("primeiro-dia") && !s.active, `R$ ${m0} → ${m1}, gravado: ${JSON.stringify(saved).slice(0, 120)}`);
  await page.waitForTimeout(300);
  await shot("missao-concluida");

  // ---------- Missão 2: desmanche (falha no hospital, nova tentativa, alarme e entrega limpa)
  await page.waitForTimeout(600);
  const pD = await startWith("vando", "desmanche");
  check("o Vando passa a próxima: \"Falar com Vando (missão: Desmanche)\"", pD === "Falar com Vando (missão: Desmanche)", pD);
  await skipTalk();
  await step("desmanche", 1).catch(() => null);
  s = await st();
  const padaria = placeNamed("Padaria Flor do Morro");
  const alvo1 = s.cars.find((c) => c.id === "alvo");
  check("Desmanche: o Sereno azul aparece perto da Padaria Flor do Morro", !!alvo1 && !!padaria && Math.hypot(alvo1.x - padaria.center.x, alvo1.z - padaria.center.z) < 60, alvo1 ? `${alvo1.car} em (${alvo1.x.toFixed(0)}, ${alvo1.z.toFixed(0)})` : "sem carro");
  await gco(() => window.__gco.hurtPlayer(999));
  await until(() => !window.__gco.story().active, null, 30_000).catch(() => null);
  const fail = await gco(() => document.querySelector(".faixa:not(.hidden)")?.textContent ?? "");
  check("cair no hospital faz a missão falhar com o motivo", !(await st()).active && /falhou/i.test(fail) && /hospital/.test(fail), fail);
  await shot("missao-falhou");
  await until(() => window.__gco.city().health > 50, null, 120_000).catch(() => null);
  await startWith("vando", "desmanche");
  await skipTalk();
  await step("desmanche", 1).catch(() => null);
  s = await st();
  const alvo2 = s.cars.find((c) => c.id === "alvo");
  const allCars = await gco(() => window.__gco.cars());
  const oldStill = !!alvo1 && alvo2?.car !== alvo1.car && allCars.some((c) => c.id === alvo1.car);
  check("nova tentativa: o Sereno azul volta para a vaga (sem carro repetido)", !!alvo2 && !oldStill, `antes ${alvo1?.car}, agora ${alvo2?.car}; o antigo ${oldStill ? "continua na cidade" : "saiu"}`);
  check("objetivo de roubar o carro aponta para ele", /Roube o Sereno azul/.test(s.objective ?? "") && !!s.target && Math.hypot(s.target.x - alvo2.x, s.target.z - alvo2.z) < 1, s.objective);
  await board("alvo");
  await step("desmanche", 2).catch(() => null);
  await until(() => /alarme/i.test(window.__gco.story().line?.text ?? ""), null, 20_000).catch(() => null);
  s = await st();
  check("entrou: o alarme dispara e a polícia vem (alerta 1)", (await wanted()) >= 1 && /alarme disparou/i.test(s.line?.text ?? "") && /Despiste a polícia antes da entrega/.test(s.objective ?? "") && !s.target, `alerta ${await wanted()} · ${s.line?.text?.slice(0, 40)} · ${s.objective}`);
  await shot("alarme");
  // com polícia atrás, a borracharia não aceita a entrega
  await gco(() => window.__gco.clearWanted());
  await until(() => !!window.__gco.story().target, null, 20_000).catch(() => null);
  const dentro = (await st()).target;
  await gco(() => window.__gco.setWanted(1));
  await gco(([x, z]) => window.__gco.moveCar(x, z, 0), [dentro.x, dentro.z]);
  await page.waitForTimeout(2000);
  const stillWanted = (await st()).step === 2;
  await gco(() => window.__gco.clearWanted());
  await step("desmanche", 3).catch(() => null);
  check("com polícia atrás a entrega não vale; sem polícia, o carro entra na borracharia", stillWanted && (await st()).step === 3 && Math.hypot(dentro.x - vHome.x, dentro.z - vHome.z) < 15, `entrega em (${dentro.x.toFixed(0)}, ${dentro.z.toFixed(0)})`);
  await leaveCar();
  await step("desmanche", 4).catch(() => null);
  const mD = await money();
  await skipTalk();
  await done("desmanche").catch(() => null);
  await page.waitForTimeout(500);
  const carsAfter = await gco(() => window.__gco.cars());
  check("Desmanche concluído: R$ 500 e o Sereno azul some (virou peça)", (await st()).done.includes("desmanche") && (await money()) === mD + 500 && !carsAfter.some((c) => c.id === alvo2.car), `R$ ${mD} → ${await money()}`);

  // ---------- Missão 3: entrega no morro (a Faísca, a blitz e o Bigode)
  await page.waitForTimeout(600);
  await startWith("vando", "entrega-no-morro");
  await skipTalk();
  await step("entrega-no-morro", 1).catch(() => null);
  s = await st();
  const fa = s.cars.find((c) => c.id === "faisca");
  const faV = fa ? await gco((id) => window.__gco.vehicle(id), fa.car) : null;
  check(
    "a Faísca do Zeca é uma moto, de pé, dentro da borracharia",
    !!faV && faV.moto && faV.model === "Faísca" && !faV.fallen && faV.upY > 0.9 && Math.hypot(faV.x - vHome.x, faV.z - vHome.z) < 9 && Math.abs(faV.y - meV.y) < 1.5,
    faV ? `${faV.model}, moto ${faV.moto}, em (${faV.x.toFixed(1)}, ${faV.y.toFixed(1)}, ${faV.z.toFixed(1)}), upY ${faV.upY.toFixed(2)}` : "sem moto",
  );
  await gco(([x, z, y]) => window.__gco.teleport(x, z, y), [fa.x + 3, fa.z + 3, Math.atan2(-3, -3)]);
  await page.waitForTimeout(800);
  await shot("faisca");
  await board("faisca");
  await step("entrega-no-morro", 2).catch(() => null);
  check("subiu na Faísca: objetivo de ir ao Morro do Sabiá", (await gco(() => window.__gco.car()?.moto)) === true && (await st()).step === 2, (await st()).objective);
  await reach(0, 0);
  await step("entrega-no-morro", 3).catch(() => null);
  await until(() => /Blitz/.test(window.__gco.story().line?.text ?? ""), null, 20_000).catch(() => null);
  s = await st();
  check("na entrada do morro: blitz, alerta 2 e objetivo de despistar", (await wanted()) >= 2 && /Blitz/.test(s.line?.text ?? "") && /despiste/i.test(s.objective ?? ""), `alerta ${await wanted()} · ${s.line?.text?.slice(0, 40)} · ${s.objective}`);
  await gco(() => window.__gco.clearWanted());
  await step("entrega-no-morro", 4).catch(() => null);
  s = await st();
  check("despistou: a laje do Bigode, na Rua da Mangueira, a pé", /Bigode/.test(s.objective ?? "") && !!s.target, s.objective);
  await leaveCar();
  await reach(0, 1.5);
  await step("entrega-no-morro", 5).catch(() => null);
  await until(() => window.__gco.story().scene > 0.99, null, 30_000).catch(() => null);
  s = await st();
  const big = s.groups.find((g) => g.id === "bigode");
  check("na laje: o Bigode espera e conversa em cena", !!big && !big.members[0].gone && s.talk?.partner === "Bigode" && s.talk.cinema, big ? `${big.members[0].state}, parceiro ${s.talk?.partner}` : "sem Bigode");
  if (big) check("a câmera da conversa enxerga o Bigode", await camSees({ x: big.members[0].x, y: (await gco(() => window.__gco.player())).y, z: big.members[0].z }));
  await shot("bigode");
  const mE = await money();
  await skipTalk();
  await done("entrega-no-morro").catch(() => null);
  check("Entrega no morro concluída: R$ 350", (await st()).done.includes("entrega-no-morro") && (await money()) === mE + 350, `R$ ${mE} → ${await money()}`);

  // ---------- Missão 4: taxa de proteção (desistir pela pausa; depois avisar a Dona Zélia)
  await page.waitForTimeout(600);
  const pT = await startWith("cacao", "taxa-de-protecao");
  check("o Cação passa a missão dele: \"Falar com Cação (missão: Taxa de proteção)\"", pT === "Falar com Cação (missão: Taxa de proteção)", pT);
  await skipTalk();
  await step("taxa-de-protecao", 1).catch(() => null);
  // a pausa precisa estar aberta e o botão à vista (no CI, um Esc pode cair numa fala ou num quadro lento)
  const pauseOpen = () =>
    gco(() => {
      const b = document.querySelector('[data-act="abort-mission"]');
      return window.__gco.state() === "paused" && !!b && b.offsetParent !== null;
    });
  for (let i = 0; i < 6 && !(await pauseOpen()); i++) {
    if ((await gco(() => window.__gco.state())) !== "paused") await press("Escape");
    await until(() => window.__gco.state() === "paused", null, 20_000).catch(() => null);
  }
  const abortBtn = await gco(() => {
    const b = document.querySelector('[data-act="abort-mission"]');
    return b && !b.classList.contains("hidden") ? b.textContent : "";
  });
  check("pausa mostra \"Desistir da missão\"", /Desistir da missão \(Taxa de proteção\)/.test(abortBtn), abortBtn);
  await page.screenshot({ path: path.join(OUT, "historia-pausa.png") });
  await page.click('[data-act="abort-mission"]', { timeout: 90_000 });
  await until(() => window.__gco.state() === "playing" && !window.__gco.story().active, null, 20_000).catch(() => null);
  const fail2 = await gco(() => document.querySelector(".faixa:not(.hidden)")?.textContent ?? "");
  check("desistiu: missão falha e o jogo volta", !(await st()).active && /desistiu/.test(fail2), fail2);
  await page.waitForTimeout(600);
  await startWith("cacao", "taxa-de-protecao");
  await skipTalk();
  await step("taxa-de-protecao", 1).catch(() => null);
  await reach(0, 0);
  await step("taxa-de-protecao", 2).catch(() => null);
  const ivOpts = await choose(/^Espera aqui\. Vou falar com a Dona Zélia/);
  check(
    "a Dona Ivone não paga mais: quebrar, pagar por ela (com R$ 300 no bolso) ou chamar a Dona Zélia",
    ivOpts.some((o) => /Quebrar o quiosque/.test(o)) && ivOpts.some((o) => /Pagar a taxa dela: R\$ 300/.test(o)) && ivOpts.some((o) => /Dona Zélia/.test(o)),
    ivOpts.join(" | "),
  );
  await skipTalk();
  await until(() => window.__gco.story().kind === "ir", null, 20_000).catch(() => null);
  s = await st();
  check("escolheu chamar a Dona Zélia: o passo de quebrar o quiosque é pulado", s.flags.includes("avisou-zelia") && /Dona Zélia/.test(s.objective ?? "") && (await wanted()) === 0, `${s.objective} · passo ${s.step}`);
  await faceContact("zelia");
  await until(() => window.__gco.story().kind === "conversa" && !!window.__gco.story().talk, null, 30_000).catch(() => null);
  check("a Dona Zélia conversa sobre a Ivone", (await st()).talk?.partner === "zelia");
  await skipTalk();
  await until(() => /Cação/.test(window.__gco.story().objective ?? ""), null, 20_000).catch(() => null);
  await faceContact("cacao", 2.2);
  await until(() => window.__gco.story().kind === "conversa" && !!window.__gco.story().talk, null, 30_000).catch(() => null);
  heard = [];
  const mT = await money();
  for (let i = 0; i < 8 && (await st()).talk; i++) {
    v = await toChoice();
    if (v?.kind === "escolha") await pick(1);
  }
  await done("taxa-de-protecao").catch(() => null);
  check("o Cação desconfia do dinheiro (cheiro de coco) e a missão acaba: R$ 300", heard.some((t) => /cheiro de coco/.test(t)) && (await st()).done.includes("taxa-de-protecao") && (await money()) === mT + 300, `${heard.find((t) => /coco/.test(t))?.slice(0, 50) ?? heard.slice(-2).join(" / ")} · R$ ${mT} → ${await money()}`);

  // ---------- Missão 5: primeiro assalto (o mercado, a fuga e a entrega ao Vando)
  await page.waitForTimeout(600);
  await startWith("cacao", "primeiro-assalto");
  heard = [];
  await choose(/^Entendi/);
  check("a dica do Toninho aparece (porque aliviou a metade dele)", heard.some((t) => /viatura da esquina do mercado/.test(t)), heard.slice(0, 3).join(" / "));
  await skipTalk();
  await step("primeiro-assalto", 1).catch(() => null);
  await reach(0, 0);
  await step("primeiro-assalto", 2).catch(() => null);
  await page.waitForTimeout(800);
  s = await st();
  const mercado = placeNamed("Mercado Sol Nascente");
  const cg = s.groups.find((g) => g.id === "cacao");
  const fuga = s.cars.find((c) => c.id === "fuga");
  check(
    "no mercado: o Cação vigia na rua (e saiu do boteco) e o Trilha da fuga está perto",
    !!cg && !cg.members[0].gone && !s.contacts.find((c) => c.id === "cacao").person && !!fuga && Math.hypot(fuga.x - mercado.center.x, fuga.z - mercado.center.z) < 40,
    `${cg ? `Cação ${cg.members[0].state}` : "sem Cação"} · ${fuga ? `Trilha a ${Math.hypot(fuga.x - mercado.center.x, fuga.z - mercado.center.z).toFixed(0)} m` : "sem carro"}`,
  );
  check("objetivo do assalto: sacar a pistola e mirar no atendente", /Assalte o caixa/.test(s.objective ?? ""), s.objective);
  // o assalto de verdade: pistola na mão e a mira no atendente
  const sv = mercado.service;
  await tp(sv.x, sv.z, Math.atan2(mercado.center.x - sv.x, mercado.center.z - sv.z));
  await until((id) => !!window.__gco.clerk(id), mercado.id, 150_000).catch(() => null);
  const clerk = await gco((id) => window.__gco.clerk(id), mercado.id);
  if (clerk) await tp(sv.x, sv.z, Math.atan2(clerk.x - sv.x, clerk.z - sv.z));
  await gco(() => window.__gco.setArmed(true));
  await page.mouse.move(640, 360);
  await page.mouse.down({ button: "right" });
  const tA = Date.now();
  while (Date.now() - tA < 150_000 && (await st()).step === 2) {
    const c = await gco((id) => window.__gco.clerk(id), mercado.id);
    if (c) await gco((q) => window.__gco.aimAt(q.x, q.y + 1.1, q.z), c);
    await page.waitForTimeout(150);
  }
  await page.mouse.up({ button: "right" });
  s = await st();
  check("assaltou o caixa: o passo termina, a polícia vem e o Cação some na rua", s.kind === "entrar" && (await wanted()) >= 2 && !!s.groups.find((g) => g.id === "cacao")?.members[0].gone, `passo ${s.step} ${s.kind}, alerta ${await wanted()}`);
  check("sem o aperto no Toninho, o assalto não chama a polícia em peso (passo de alerta 3 pulado)", s.step === 4 && (await wanted()) < 3, `passo ${s.step}, alerta ${await wanted()}`);
  await shot("assalto");
  await gco(() => window.__gco.setArmed(false));
  await board("fuga");
  await until(() => window.__gco.story().kind === "despistar", null, 20_000).catch(() => null);
  await gco(() => window.__gco.clearWanted());
  await until(() => window.__gco.story().kind === "levar", null, 20_000).catch(() => null);
  s = await st();
  check("despistou: levar o Trilha para dentro da borracharia", /Borracharia do Zeca/.test(s.objective ?? "") && !!s.target, s.objective);
  await reach(0, 0);
  await until(() => window.__gco.story().kind === "sair", null, 20_000).catch(() => null);
  await leaveCar();
  await until(() => window.__gco.story().kind === "conversa" && !!window.__gco.story().talk, null, 30_000).catch(() => null);
  const mA = await money();
  const vOpts = await choose(/^Os do Cais/);
  await skipTalk();
  await done("primeiro-assalto").catch(() => null);
  s = await st();
  check("o Vando fala sobre os do Cais e a escolha fica gravada; assalto concluído: R$ 700", vOpts.length === 3 && s.flags.includes("sabe-dos-do-cais") && s.done.includes("primeiro-assalto") && (await money()) === mA + 700, `${vOpts.join(" | ")} · R$ ${mA} → ${await money()}`);
  await until(() => document.querySelector(".faixa.capitulo:not(.hidden)"), null, 120_000).catch(() => null);
  const cap = await gco(() => document.querySelector(".faixa.capitulo:not(.hidden)")?.textContent ?? "");
  const avail = (await st()).available;
  check("fim do capítulo 1 (Dívida) na tela, anunciando o capítulo 2, e as duas primeiras missões dele liberadas (Vando e Cação)", /Capítulo 1: Dívida concluído/i.test(cap) && /capítulo 2/i.test(cap) && avail.join() === "carga-na-serra,mare-cheia", `${cap} · ${avail.join(", ")}`);
  await shot("capitulo");

  // sem missão: a conversa vira bate-papo (e lembra do mercado)
  await page.waitForTimeout(500);
  await faceContact("zelia", 1.9, true);
  const p3 = await gco(() => document.querySelector(".prompt span")?.textContent ?? "");
  await press("KeyE");
  await until(() => !!window.__gco.story().talk, null, 20_000).catch(() => null);
  s = await st();
  check("depois do capítulo: \"Conversar com Dona Zélia\" abre um bate-papo (sem missão)", p3 === "Conversar com Dona Zélia" && s.talk?.view.who === "Dona Zélia" && !s.active, `${p3} · ${s.talk?.view.text?.slice(0, 50)}`);
  heard = [];
  v = await toChoice();
  const topics = v?.options ?? [];
  check("o bate-papo lembra do assalto e tem assuntos e um jeito de encerrar", heard.some((t) => /mercado/i.test(t)) && topics.includes("Como anda o bairro?") && topics.includes("Até mais, Dona Zélia."), `${heard[0]?.slice(0, 40)} · ${topics.join(" | ")}`);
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
  const ids = ["primeiro-dia", "desmanche", "entrega-no-morro", "taxa-de-protecao", "primeiro-assalto"];
  check("depois de recarregar: as cinco missões e as escolhas continuam", ids.every((id) => s.done.includes(id)) && s.flags.includes("aliviou-toninho") && s.flags.includes("avisou-zelia"), `${s.done.join(", ")} · ${s.flags.join(", ")}`);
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
  // escolha pelo toque (a última opção, para não ser a que o Usar confirmaria)
  for (let i = 0; i < 12 && (await mst()).talk?.view.kind !== "escolha"; i++) {
    await mp.tap(".t-use");
    await mp.waitForTimeout(300);
  }
  const mv = (await mst()).talk?.view;
  const last = mv?.kind === "escolha" ? mv.options.length - 1 : -1;
  if (last >= 1) await mp.tap(`.escolhas [data-escolha="${last}"]`);
  await mp.waitForFunction((t) => window.__gco.story().talk?.view.text === t, mv?.options?.[last], { timeout: 20_000, polling: 200 }).catch(() => null);
  const mv2 = (await mst()).talk?.view;
  check("celular: tocar numa resposta escolhe ela", last >= 1 && mv2?.who === "Você" && mv2.text === mv.options[last], `${mv2?.who}: ${mv2?.text}`);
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
