// Teste de ponta a ponta do capítulo 3 da história ("Centro Antigo", v0.34.0).
// Três partes (uma por job no CI, cada uma com o jogo carregado de novo):
//   capitulo (padrão): com os capítulos 1 e 2 feitos, a Dona Zélia passa "A
//     Contadora" (o sedã cinza sai da lotérica e anda pelas ruas de verdade; o
//     jogador vai atrás; a Contadora desce na padaria e conversa com o Seu
//     Abílio); "A planta" (o sedã do gerente sai do banco, encostar, ele para
//     e foge a pé, pegar a pasta, despistar, levar ao Dedé); "Carro-forte"
//     (quatro vigilantes armados, os uniformes, o carro-forte com a polícia
//     atrás, o sítio); e "A equipe" (sem o acordo do capítulo 2 o Russo não
//     aparece; o Cação; o Dedé na varanda; a planta na mesa).
//   silencioso (story3b): jogo gravado com a equipe pronta; o carro-forte no
//     sítio, a frente do banco, a porta só de madrugada, 40 s de vigia do lado
//     do Dedé, os malotes, o alarme e a volta ao sítio; a faixa do fim do
//     capítulo e o progresso depois de recarregar.
//   marra (story3c): o carro-forte já na porta do banco, render o caixa com a
//     pistola, segurar 30 s com a polícia em peso, os malotes e a fuga.
// O sedã da Contadora anda uns 2,4 km pelas ruas (uns 4 min de jogo; no CI,
// sem placa de vídeo, levaria horas): o teste segue um trecho de verdade e
// depois usa o atalho de testes que põe o carro a uns 40 m do destino (o fim
// do caminho e a freada são os de sempre). O trajeto inteiro, do começo ao
// fim, é conferido no teste de unidade tests/unit/traffic-drive.test.ts.
// Uso: npm run build && node tests/e2e/story3.mjs   (GCO_PARTE=silencioso|marra)
import { chromium } from "playwright";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";

const PARTE = process.env.GCO_PARTE ?? "capitulo";
const ROOT = path.resolve(process.env.DIST ?? "dist");
const OUT = path.resolve(process.env.GCO_OUT ?? "tests/e2e/output");
const PORT = Number(process.env.GCO_PORT ?? 4393);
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
const f1 = (n) => (typeof n === "number" ? n.toFixed(1) : String(n));
const CH1 = ["primeiro-dia", "desmanche", "entrega-no-morro", "taxa-de-protecao", "primeiro-assalto"];
const CH2 = ["carga-na-serra", "mare-cheia", "armazem", "recado", "esconderijo"];
const CH3 = ["a-contadora", "a-planta", "carro-forte", "a-equipe", "mare-alta"];
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 960, height: 540 }, deviceScaleFactor: 1 });
const page = await ctx.newPage();
page.setDefaultTimeout(120_000); // CI lento: clique e espera com folga
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => {
  if (m.type() === "error" && !/getBoundingBoxRenderer|getOutlineRenderer/.test(m.text())) errors.push(m.text());
});
const until = (fn, arg, timeout = 120_000) => page.waitForFunction(fn, arg, { timeout, polling: 200 });
const ok = (p) => p.then(() => true, () => false);
const gco = (fn, arg) => page.evaluate(fn, arg);
const st = () => gco(() => window.__gco.story());
const shot = (name) => page.screenshot({ path: path.join(OUT, `historia3-${name}.png`), timeout: 120_000 }).catch(() => null);
const tp = (x, z, yaw) => gco(([a, b, y]) => window.__gco.teleport(a, b, y), [x, z, yaw]);
const step = (id, i, timeout = 120_000) => ok(until(([m, k]) => window.__gco.story().active === m && window.__gco.story().step === k, [id, i], timeout));
const done = (id, timeout = 120_000) => ok(until((m) => window.__gco.story().done.includes(m), id, timeout));
const money = () => gco(() => window.__gco.city().money);
const wanted = () => gco(() => window.__gco.city().wanted);
const simTime = () => gco(() => window.__gco.simTime());
const simWait = async (s) => {
  const t0 = await simTime();
  await until((a) => window.__gco.simTime() > a.t0 + a.s, { t0, s }, 600_000);
};
const press = async (key) => {
  await page.keyboard.press(key);
  await page.waitForTimeout(150);
};
const group = async (id) => (await st()).groups.find((g) => g.id === id) ?? null;
const contact = async (id) => (await st()).contacts.find((c) => c.id === id);
const storyCar = async (id) => (await st()).cars.find((c) => c.id === id) ?? null;
const carInfo = async (id) => {
  const c = await storyCar(id);
  return c ? { ...c, ...(await gco((cid) => window.__gco.vehicle(cid), c.car)), drive: c.drive } : null;
};
/** Fica a `d` metros na frente do contato, olhando para ele, e espera o aviso de falar com ele. */
const faceContact = async (id, d = 2.2) => {
  const at = (q) => {
    const p = q.person ?? q.home;
    return [p.x + Math.sin(q.yaw) * d, p.z + Math.cos(q.yaw) * d, q.yaw + Math.PI];
  };
  let c = await contact(id);
  await tp(...at(c));
  await until((cid) => !!window.__gco.story().contacts.find((q) => q.id === cid).person, id, 120_000).catch(() => null);
  c = await contact(id);
  await tp(...at(c));
  await until((cid) => window.__gco.focus() === `historia-${cid}`, id, 30_000).catch(() => null);
  return c;
};
/** Começa a missão do contato com E; devolve o aviso que estava na tela. */
const startWith = async (id, mission) => {
  await faceContact(id, id === "zelia" ? 1.9 : 2.2);
  const prompt = await gco(() => document.querySelector(".prompt span")?.textContent ?? "");
  await press("KeyE");
  await until((m) => window.__gco.story().active === m && !!window.__gco.story().talk, mission, 20_000).catch(() => null);
  return prompt;
};
const skipTalk = async () => {
  await gco(() => window.__gco.storySkip());
  await until(() => !window.__gco.story().talk, null, 30_000).catch(() => null);
};
/** Vai até a próxima escolha e escolhe a opção que bate com `re`; devolve as opções que havia. */
const choose = async (re) => {
  for (let i = 0; i < 60; i++) {
    const v = (await st()).talk?.view;
    if (!v || v.kind === "escolha") break;
    await press("KeyE");
    await page.waitForTimeout(150);
  }
  const v = (await st()).talk?.view;
  const opts = v?.kind === "escolha" ? v.options : [];
  const i = opts.findIndex((o) => re.test(o));
  if (i >= 0) {
    await press(`Digit${i + 1}`);
    await until((t) => window.__gco.story().talk?.view.text === t || window.__gco.story().talk?.view.kind !== "escolha" || !window.__gco.story().talk, opts[i], 20_000).catch(() => null);
  }
  return opts;
};
/** Situação do jogador (detalhe das verificações que falham no CI); com `carId`, também a do carro. */
const diag = (carId = null) =>
  gco((cid) => {
    const g = window.__gco;
    const s = g.story();
    const c = g.city();
    const p = g.player();
    const car = g.car();
    const k = cid ? g.carCond(cid) : null;
    const extra = k ? ` · carro ${cid}: y ${k.y.toFixed(2)} ia ${k.ai} destruído ${k.wrecked} vivo ${k.present}` : "";
    return `${g.state()} · passo ${s.step} · conversa ${s.talking} · balcão ${g.commerce().panel ?? "-"} · vida ${c.health} · alerta ${c.wanted} · prisão ${c.arrest.toFixed(2)} · viaturas ${c.policeCars} · ${car ? "no carro" : "a pé"} · foco ${g.focus() ?? "-"} · câmera ${g.camera().yaw.toFixed(2)} · (${p.x.toFixed(1)}, ${p.y.toFixed(2)}, ${p.z.toFixed(1)})${extra}`;
  }, carId);
const leaveCar = async () => {
  if (!(await gco(() => !!window.__gco.car()))) return;
  await press("KeyE");
  await until(() => !window.__gco.car(), null, 20_000).catch(() => null);
};
/**
 * Do carro-forte entregue até a conversa na varanda. A varanda fica a uns 4,7 m da
 * porteira e o passo conta a 4 m: descendo do carro pelo lado certo, o jogador já
 * está perto e a conversa começa sozinha (o passo "ir" passa direto).
 */
const toVaranda = async () => {
  await ok(until(() => window.__gco.story().active === "mare-alta" && window.__gco.story().step >= 17, null, 120_000));
  await groupUp("dede-sitio", 1);
  const s = await st();
  if (s.step === 17 && s.target) await tp(s.target.x, s.target.z + 1.5, Math.PI);
  await step("mare-alta", 18);
};
/** Entra no carro da missão pela porta (E perto dele). */
const board = async (id) => {
  for (const a of [Math.PI / 2, -Math.PI / 2, 0, Math.PI]) {
    const c = await carInfo(id);
    if (!c) return false;
    const ang = c.yaw + a;
    const r = c.model === "Forte" ? 2.9 : 2.4;
    await tp(c.x + Math.sin(ang) * r, c.z + Math.cos(ang) * r, ang + Math.PI);
    if (await ok(until((cid) => window.__gco.focus() === `carro-${cid}`, c.car, 8_000))) {
      await press("KeyE");
      if (await ok(until(() => !!window.__gco.car(), null, 20_000))) return true;
    }
    console.log(`  (entrar no ${id} pelo lado ${a.toFixed(2)} não deu: carro em (${f1(c.x)}, ${f1(c.z)}) · ${await diag(c.car)})`);
  }
  return false;
};
/** Mata quem sobrou de uma turma (como se o jogador tivesse atirado). */
const killGroup = async (id) => {
  const g = await group(id);
  for (const m of g?.members ?? []) if (m.alive && !m.gone) await gco((pid) => window.__gco.hurtPerson(pid, 999), m.id);
};
/** Espera a turma aparecer inteira (cada um com o seu boneco). */
const groupUp = (id, n, timeout = 120_000) =>
  ok(until(([gid, k]) => (window.__gco.story().groups.find((g) => g.id === gid)?.members ?? []).filter((m) => m.alive && !m.gone).length >= k, [id, n], timeout));
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
/** Aviso na tela quando o jogador olha para algo (o "E"). */
const promptText = () => gco(() => document.querySelector(".prompt span")?.textContent ?? "");
/** Vai até o alvo do passo (tentando os quatro lados) e espera o aviso de ação; devolve o texto do aviso. */
const actionAt = async (back = 1.2) => {
  const s = await st();
  for (const a of [Math.PI, 0, Math.PI / 2, -Math.PI / 2]) {
    // de pé a `back` m do alvo, olhando para ele
    await tp(s.target.x - Math.sin(a) * back, s.target.z - Math.cos(a) * back, a);
    if (await ok(until(() => window.__gco.focus() === "historia-acao", null, 10_000))) return await promptText();
  }
  return "";
};
/**
 * Do lado de um carro da história, pelos lados do próprio carro (a 1,9 m do
 * meio: o aviso da missão aparece até 2,2 m), olhando para ele; devolve o
 * texto do aviso de ação.
 */
const actionAtCar = async (id, side = 1.9) => {
  for (const a of [Math.PI / 2, -Math.PI / 2]) {
    const c = await carInfo(id);
    if (!c) return "";
    const ang = c.yaw + a;
    await tp(c.x + Math.sin(ang) * side, c.z + Math.cos(ang) * side, ang + Math.PI);
    if (await ok(until(() => window.__gco.focus() === "historia-acao", null, 10_000))) return await promptText();
  }
  return "";
};
/**
 * Segue um carro da história a `d` metros atrás dele (ou `side` metros ao
 * lado), teleportando o jogador a cada quadro, como se fosse atrás dele.
 */
const follow = (id, d, side = 0) =>
  gco(
    ([cid, back, lat]) => {
      window.__follow = true;
      const loop = () => {
        if (!window.__follow) return;
        const g = window.__gco;
        const c = g.story().cars.find((q) => q.id === cid);
        const v = c && g.vehicle(c.car);
        if (v) g.teleport(v.x - Math.sin(v.yaw) * back + Math.cos(v.yaw) * lat, v.z - Math.cos(v.yaw) * back - Math.sin(v.yaw) * lat, v.yaw);
        requestAnimationFrame(loop);
      };
      loop();
    },
    [id, d, side],
  );
const stopFollow = () => gco(() => (window.__follow = false));

/** Abre o jogo, apaga o que estava gravado (ou grava `save`) e espera a cidade. */
const boot = async (save = null) => {
  await page.goto(`http://localhost:${PORT}/?test=1&autostart=1&dynres=0&quality=low`);
  await page.evaluate((sv) => {
    for (const k of ["gco.historia", "gco.progresso", "gco.comercio"]) localStorage.removeItem(k);
    if (sv) localStorage.setItem("gco.historia", JSON.stringify(sv));
  }, save);
  await page.reload();
  await until(() => window.__gco?.state() === "playing" && window.__gco.cityReady(), null, 400_000);
  await gco(() => {
    document.querySelector(".hint")?.classList.add("hidden");
    window.__gco.setHour(14);
    window.__toasts = [];
    window.__gco.onToast((t) => window.__toasts.push(t));
  });
};
/** O Banco Maré Alta da primeira fileira da orla (há outro com o mesmo nome mais para dentro). */
const bancoMareAlta = async () => (await gco(() => window.__gco.places())).find((p) => p.kind === "banco" && p.name === "Banco Maré Alta" && p.row === 0) ?? null;

// ============================================================ capítulo: missões 11 a 14
async function capitulo() {
  await boot();
  await gco((ids) => window.__gco.storyDone(ids), [...CH1, ...CH2]);
  let s = await st();
  check("com os capítulos 1 e 2 feitos, a Dona Zélia libera o capítulo 3", s.available.join() === "a-contadora", s.available.join(", "));
  // o Dedé, contato novo, atende na calçada da Lanchonete Matriz
  await faceContact("dede");
  const pD = await promptText();
  const dede = await contact("dede");
  check("o Dedé Fechadura atende na calçada da Lanchonete Matriz, no Centro Antigo", !!dede?.person && pD === "Conversar com Dedé", `${pD} · em (${f1(dede?.home.x)}, ${f1(dede?.home.z)})`);

  // ---------------------------------------------------------- 11. A Contadora
  const m0 = await money();
  const p11 = await startWith("zelia", "a-contadora");
  const faixa = await gco(() => document.querySelector(".faixa:not(.hidden)")?.textContent ?? "");
  check("a Dona Zélia passa \"A Contadora\", com a faixa do capítulo 3", p11 === "Falar com Dona Zélia (missão: A Contadora)" && /A Contadora/.test(faixa) && /Centro Antigo/.test(faixa), `${p11} · ${faixa}`);
  const o11 = await choose(/conhece essa Contadora/);
  await skipTalk();
  await step("a-contadora", 1);
  s = await st();
  check("a escolha fica gravada; objetivo: esperar na frente da Lotérica Trevo da Sorte", o11.length === 3 && s.flags.includes("conhece-neide") && /Lotérica Trevo da Sorte/.test(s.objective ?? "") && !!s.target, `${o11.join(" | ")} · ${s.objective}`);
  await tp(s.target.x, s.target.z + 8, Math.PI);
  await step("a-contadora", 2);
  await until(() => window.__gco.story().cars.some((c) => c.id === "neide"), null, 30_000).catch(() => null);
  let neide = await carInfo("neide");
  check(
    "o sedã cinza da Contadora aparece na vaga, em pé, e sai pelas ruas",
    !!neide && neide.model === "Brisa" && dist(neide, { x: 1060.6, z: 145 }) < 6 && neide.upY > 0.95 && neide.drive === "indo",
    neide ? `${neide.model} em (${f1(neide.x)}, ${f1(neide.z)}), em pé ${f1(neide.upY)}, ${neide.drive}` : "sem carro",
  );
  s = await st();
  check("objetivo: seguir o sedã de longe, com o marcador nele", /Siga o sedã cinza da Contadora/.test(s.objective ?? "") && !!s.target, s.objective);
  // vai atrás dela de verdade por um trecho, a uns 45 m
  const goal = { x: -290.3, z: 637.7 };
  const n0 = await carInfo("neide");
  await follow("neide", 45);
  await simWait(12);
  const n1 = await carInfo("neide");
  s = await st();
  check(
    // o caminho pelas ruas pode começar se afastando da padaria (o caminho inteiro é conferido no teste de unidade)
    "o sedã anda pelas ruas, ainda indo; a 45 m não tem dica (distância boa)",
    !!n1 && dist(n0, n1) > 40 && n1.drive === "indo" && s.active === "a-contadora" && s.step === 2 && !/\(/.test(s.objective ?? ""),
    n1 ? `andou ${f1(dist(n0, n1))} m em 12 s; faltava ${f1(dist(n0, goal))} m, falta ${f1(dist(n1, goal))} m · ${s.objective}` : "sem carro",
  );
  await shot("1-seguir");
  // longe demais: a dica pede para chegar mais perto
  await stopFollow();
  await follow("neide", 100);
  await simWait(0.6);
  const far = (await st()).objective ?? "";
  // perto demais (por pouco tempo: colado por 5 s ela percebe)
  await stopFollow();
  await follow("neide", 9);
  await simWait(0.6);
  const near = (await st()).objective ?? "";
  await stopFollow();
  await follow("neide", 45);
  await simWait(1);
  s = await st();
  check("as dicas mudam com a distância: \"chegue mais perto\" a 100 m, \"perto demais\" a 9 m, e a missão segue", /chegue mais perto/.test(far) && /perto demais/.test(near) && s.step === 2, `${far} · ${near}`);
  // atalho de testes: o carro pula para perto da padaria; o jogador vai junto, atrás dele (no mesmo quadro)
  await stopFollow();
  const warped = await gco(([gx, gz]) => {
    window.__gco.teleport(gx + 30, gz + 40, Math.PI);
    return window.__gco.storyWarpDrive("neide");
  }, [goal.x, goal.z]);
  await follow("neide", 40);
  const arrived = await step("a-contadora", 3, 300_000);
  await stopFollow();
  neide = await carInfo("neide");
  check(
    "perto do destino, o sedã freia e para na frente da Padaria Aurora (o passo termina)",
    warped && arrived && !!neide && dist(neide, goal) < 30 && Math.abs(neide.speed) < 0.5,
    neide ? `atalho ${warped} · parou a ${f1(dist(neide, goal))} m do destino, ${f1(neide.speed)} m/s` : "sem carro",
  );
  s = await st();
  check("objetivo: chegar a pé perto da padaria", s.kind === "ir" && /a pé perto da Padaria Aurora/.test(s.objective ?? ""), s.objective);
  const conv = await groupUp("conversa", 2);
  const escuta = s.target;
  await tp(escuta.x + 8, escuta.z - 6, 0);
  await simWait(6);
  const cg = await group("conversa");
  // a padaria olha para -z: a escuta fica 6 m ao lado da porta, ao longo da fachada (em -x)
  const porta = { x: escuta.x + 6, z: escuta.z + 0.3 };
  check(
    "a Contadora desce do carro e vai conversar com o Seu Abílio na porta da padaria",
    conv && cg.members.map((m) => m.name).join() === "Neide,Seu Abílio" && cg.members.every((m) => dist(m, porta) < 3),
    cg ? cg.members.map((m) => `${m.name} a ${f1(dist(m, porta))} m da porta`).join(" · ") : "sem turma",
  );
  await tp(escuta.x, escuta.z, Math.PI);
  await step("a-contadora", 4);
  const pE = await actionAt();
  check("rente à parede da padaria: \"Ouvir a conversa\"", pE === "Ouvir a conversa", pE);
  await shot("2-padaria");
  await press("KeyE");
  await step("a-contadora", 5);
  s = await st();
  const heard = s.talk?.view.text ?? "";
  await skipTalk();
  const ok11 = await done("a-contadora");
  check("ouviu o plano do depósito de sexta e do cofre do Maré Alta; A Contadora concluída: R$ 700", ok11 && (await money()) === m0 + 700, `${heard.slice(0, 60)} · R$ ${m0} → ${await money()}`);
  s = await st();
  check("depois dela, só a missão do Cação (A planta)", s.available.join() === "a-planta", s.available.join(", "));

  // ---------------------------------------------------------- 12. A planta
  await page.waitForTimeout(500);
  const m1 = await money();
  const p12 = await startWith("cacao", "a-planta");
  check("o Cação passa \"A planta\"", p12 === "Falar com Cação (missão: A planta)", p12);
  const o12 = await choose(/contar pro Vando/);
  await skipTalk();
  await step("a-planta", 1);
  s = await st();
  const banco = await bancoMareAlta();
  check("objetivo: a frente do Banco Maré Alta da avenida da praia", !!banco && /Banco Maré Alta/.test(s.objective ?? "") && !!s.target && dist(s.target, banco.door) < 25, `${o12.length} opções · ${s.objective}`);
  await tp(s.target.x, s.target.z, Math.PI / 2);
  await step("a-planta", 2);
  await until(() => window.__gco.story().cars.some((c) => c.id === "otavio"), null, 30_000).catch(() => null);
  const o0 = await carInfo("otavio");
  check(
    "o sedã preto do gerente sai da vaga na frente do banco, pelas ruas",
    !!o0 && o0.model === "Brisa" && dist(o0, { x: -116, z: 32.4 }) < 8 && o0.upY > 0.95 && o0.drive === "indo",
    o0 ? `(${f1(o0.x)}, ${f1(o0.z)}), ${o0.drive}` : "sem carro",
  );
  // encosta nele (5 m do lado) até o passo terminar
  await follow("otavio", 0, 5);
  const caught = await step("a-planta", 3, 240_000);
  await stopFollow();
  const o1 = await carInfo("otavio");
  check("encostar 2 s no sedã em movimento: alcançado", caught && !!o1 && dist(o0, o1) > 5, o1 ? `o sedã andou ${f1(dist(o0, o1))} m` : "sem carro");
  await simWait(3);
  const o2 = await carInfo("otavio");
  // quem foge conta como expulso assim que corre: confere o boneco fugindo, não a turma "de pé"
  const fg = await ok(until(() => (window.__gco.story().groups.find((g) => g.id === "otavio-foge")?.members ?? []).some((m) => m.alive && m.state === "fugir"), null, 60_000));
  const ota = (await group("otavio-foge"))?.members[0];
  const w12 = await wanted();
  check(
    "o gerente freia, para, pula do carro e foge a pé; a polícia vem (alerta 2)",
    !!o2 && Math.abs(o2.speed) < 1 && fg && w12 >= 2,
    `${f1(o2?.speed)} m/s · ${o2?.drive} · gerente ${ota ? `${ota.state} a ${f1(dist(ota, o2))} m do carro` : "sem boneco"} · alerta ${w12}`,
  );
  const pP = await actionAtCar("otavio");
  check("do lado do sedã parado: \"Pegar a pasta do gerente\"", pP === "Pegar a pasta do gerente", pP);
  await shot("3-pasta");
  await press("KeyE");
  await step("a-planta", 4);
  await skipTalk();
  await step("a-planta", 5);
  await gco(() => window.__gco.clearWanted());
  await step("a-planta", 6);
  s = await st();
  check("despistou: levar a planta ao Dedé, a pé, na Lanchonete Matriz", /Dedé Fechadura/.test(s.objective ?? "") && !!s.target, s.objective);
  await faceContact("dede");
  await step("a-planta", 7);
  const o12b = await choose(/Quanto você quer/);
  await skipTalk();
  const ok12 = await done("a-planta");
  s = await st();
  check("o Dedé pede um terço (escolha gravada); A planta concluída: R$ 1.200", ok12 && s.flags.includes("dede-parte") && s.flags.includes("cacao-sabe") && (await money()) === m1 + 1200, `${o12b.join(" | ")} · R$ ${m1} → ${await money()}`);
  check("depois: o Dedé passa a próxima (Carro-forte)", s.available.join() === "carro-forte", s.available.join(", "));

  // ---------------------------------------------------------- 13. Carro-forte
  await page.waitForTimeout(500);
  const m2 = await money();
  const p13 = await startWith("dede", "carro-forte");
  check("o Dedé passa \"Carro-forte\"", p13 === "Falar com Dedé (missão: Carro-forte)", p13);
  await skipTalk();
  await step("carro-forte", 1);
  s = await st();
  check("objetivo: o depósito Logística Maré Alta, no Distrito Industrial", /Logística Maré Alta/.test(s.objective ?? "") && !!s.target, s.objective);
  const portao = s.target;
  await tp(portao.x, portao.z, 0);
  await step("carro-forte", 2);
  const vigUp = await groupUp("vigias", 4);
  await until(() => window.__gco.story().cars.some((c) => c.id === "forte"), null, 30_000).catch(() => null);
  const forte = await carInfo("forte");
  const vig = await group("vigias");
  check(
    "no pátio: o carro-forte (em pé) e quatro vigilantes armados que partem para cima",
    vigUp && !!forte && forte.model === "Forte" && forte.upY > 0.95 && dist(forte, portao) < 20 && vig.members.length === 4 && vig.members.every((m) => m.armed && m.aggro),
    `${forte ? `${forte.model} a ${f1(dist(forte, portao))} m do portão, em pé ${f1(forte.upY)}` : "sem carro-forte"} · ${vig?.members.map((m) => `${m.armed}/${m.aggro}`).join(" ")}`,
  );
  await gco(() => window.__gco.setHealth(100));
  const shotAt = await ok(until(() => window.__gco.city().health < 100, null, 90_000));
  check("os vigilantes atiram no jogador (a vida cai)", shotAt, `vida ${await gco(() => window.__gco.city().health)}`);
  await gco(() => window.__gco.setHealth(100));
  await shot("4-deposito");
  await killGroup("vigias");
  await step("carro-forte", 3);
  const pU = await actionAt();
  check("no contêiner do portão: \"Pegar os uniformes\"", pU === "Pegar os uniformes", pU);
  await press("KeyE");
  await step("carro-forte", 4);
  const boarded = await board("forte");
  await step("carro-forte", 5);
  s = await st();
  const w13 = await wanted();
  check("no carro-forte: o rastreador chama a polícia e o marcador some até despistar", boarded && s.kind === "levar" && w13 >= 2 && !s.target, `alerta ${w13} · ${s.objective}`);
  await gco(() => window.__gco.policeClear?.());
  const c0 = await gco(() => window.__gco.car());
  await page.keyboard.down("KeyW");
  await simWait(3);
  const c1 = await gco(() => window.__gco.car());
  await page.keyboard.up("KeyW");
  check("o carro-forte anda (acelera com W), pesado e em pé", !!c1 && c1.model === "Forte" && Math.hypot(c1.x - c0.x, c1.z - c0.z) > 4 && c1.upY > 0.95, c1 ? `${f1(Math.hypot(c1.x - c0.x, c1.z - c0.z))} m em 3 s, ${f1(c1.speed ?? 0)} m/s` : "-");
  await shot("5-carro-forte");
  await gco(() => window.__gco.clearWanted());
  await until(() => !!window.__gco.story().target, null, 30_000).catch(() => null);
  s = await st();
  check("despistou: o marcador volta, na porteira do Sítio do Durval", /Sítio do Durval/.test(s.objective ?? "") && !!s.target, s.objective);
  await gco(([x, z]) => window.__gco.moveCar(x, z, 0), [s.target.x, s.target.z]);
  await step("carro-forte", 6);
  await leaveCar();
  await step("carro-forte", 7);
  await skipTalk();
  const ok13 = await done("carro-forte");
  s = await st();
  check("Carro-forte concluído: R$ 2.000 e o carro-forte guardado no galpão (sai do jogo)", ok13 && (await money()) === m2 + 2000 && !s.cars.some((c) => c.id === "forte"), `R$ ${m2} → ${await money()}`);

  // ---------------------------------------------------------- 14. A equipe
  await page.waitForTimeout(500);
  const m3 = await money();
  const p14 = await startWith("dede", "a-equipe");
  check("o Dedé passa \"A equipe\"", p14 === "Falar com Dedé (missão: A equipe)", p14);
  const team = await choose(/^O Cação/);
  const how = await choose(/^Silencioso/);
  await skipTalk();
  s = await st();
  check(
    "sem o acordo com o Moreira (capítulo 2), o Russo não é opção; escolhe o Cação e o jeito silencioso",
    team.length === 2 && !team.some((o) => /Russo/.test(o)) && how.length === 2 && s.flags.includes("equipe-cacao") && s.flags.includes("jeito-silencioso"),
    `${team.join(" | ")} · ${how.join(" | ")}`,
  );
  await step("a-equipe", 1);
  check("objetivo: chamar o Cação no Pé na Areia", /Cação/.test((await st()).objective ?? ""), (await st()).objective);
  await faceContact("cacao");
  await step("a-equipe", 2);
  await skipTalk();
  const toSitio = await step("a-equipe", 5);
  s = await st();
  check("sem o Russo, os passos dele são pulados: encontrar o Dedé no sítio", toSitio && /Sítio do Durval/.test(s.objective ?? ""), `passo ${s.step} · ${s.objective}`);
  await tp(s.target.x, s.target.z, 0);
  await step("a-equipe", 6);
  const dsUp = await groupUp("dede-sitio", 1);
  const dedeAway = await contact("dede");
  check("o Dedé espera na varanda do sítio (e não está na lanchonete)", dsUp && !dedeAway.person, `na lanchonete: ${!!dedeAway.person}`);
  const pM = await actionAt();
  check("na mesa da varanda: \"Abrir a planta na mesa\"", pM === "Abrir a planta na mesa", pM);
  await press("KeyE");
  await step("a-equipe", 7);
  await shot("6-planta");
  await skipTalk();
  const ok14 = await done("a-equipe");
  s = await st();
  check("A equipe concluída: R$ 300; falta o Maré Alta", ok14 && (await money()) === m3 + 300 && s.available.join() === "mare-alta", `R$ ${m3} → ${await money()} · ${s.available.join(", ")}`);
}

// ============================================================ Maré Alta em silêncio (de madrugada)
async function silencioso() {
  await boot({ v: 2, done: [...CH1, ...CH2, ...CH3.slice(0, 4)], flags: ["conhece-neide", "cacao-sabe", "dede-parte", "equipe-cacao", "jeito-silencioso"], prologue: true });
  let s = await st();
  check("jogo gravado com a equipe pronta: só falta o Maré Alta", s.available.join() === "mare-alta" && s.flags.includes("jeito-silencioso"), `${s.available.join(", ")} · ${s.flags.join(", ")}`);
  const m0 = await money();
  const p = await startWith("dede", "mare-alta");
  check("o Dedé passa \"Maré Alta\"", p === "Falar com Dedé (missão: Maré Alta)", p);
  await skipTalk();
  await step("mare-alta", 1);
  s = await st();
  check("em silêncio: pegar o carro-forte no sítio", /carro-forte no Sítio do Durval/.test(s.objective ?? ""), s.objective);
  await tp(s.target.x + 8, s.target.z, -Math.PI / 2);
  await until(() => window.__gco.story().cars.some((c) => c.id === "forte-sitio"), null, 30_000).catch(() => null);
  await step("mare-alta", 2);
  const fs0 = await carInfo("forte-sitio");
  check("o carro-forte está na beira da estrada dos Sítios, em pé", !!fs0 && fs0.model === "Forte" && fs0.upY > 0.95 && dist(fs0, { x: -367, z: 881.6 }) < 6, fs0 ? `(${f1(fs0.x)}, ${f1(fs0.z)}) em pé ${f1(fs0.upY)}` : "sem carro");
  const b1 = await board("forte-sitio");
  await step("mare-alta", 3);
  s = await st();
  const banco = await bancoMareAlta();
  check("de uniforme no carro-forte: levar até a frente do banco", b1 && /frente do Banco Maré Alta/.test(s.objective ?? "") && !!s.target && (await wanted()) === 0, s.objective);
  await gco(([x, z]) => window.__gco.moveCar(x, z, -1.57), [s.target.x, s.target.z]);
  await step("mare-alta", 4);
  await leaveCar();
  await step("mare-alta", 5);
  // de dia o banco tem gente demais: a porta não vale
  s = await st();
  await tp(s.target.x, s.target.z, Math.PI);
  await simWait(2);
  s = await st();
  check("de dia, a porta do banco não conta: \"(só das 0h às 5h)\"", s.step === 5 && /só das 0h às 5h/.test(s.objective ?? ""), s.objective);
  await gco(() => window.__gco.setHour(2));
  const night = await step("mare-alta", 6, 30_000);
  check("de madrugada (2h), entra pela porta da frente", night, `passo ${(await st()).step}`);
  const dcUp = await groupUp("dede-cofre", 1);
  s = await st();
  const dc = await group("dede-cofre");
  check("o Dedé já está atrás do balcão, do lado do cofre", dcUp && dist(dc.members[0], s.target) < 3, dc ? `a ${f1(dist(dc.members[0], s.target))} m` : "sem Dedé");
  await tp(s.target.x + 1, s.target.z + 1, Math.PI);
  await simWait(2);
  const t1 = (await st()).objective ?? "";
  await shot("7-cofre");
  const vigia = await step("mare-alta", 7, 900_000);
  const t0 = t1.match(/(\d+) s$/)?.[1];
  check("de vigia do lado do Dedé: o relógio conta 40 s e o cofre abre", vigia && Number(t0) <= 39 && Number(t0) >= 30, `${t1}`);
  const pM = await actionAt(1.2);
  check("\"Pegar os malotes\"", pM === "Pegar os malotes", pM);
  await press("KeyE");
  await step("mare-alta", 8);
  const w = await wanted();
  check("o alarme silencioso chama a polícia (alerta 2)", w >= 2, `alerta ${w}`);
  const b2 = await board("forte-sitio");
  await step("mare-alta", 9);
  s = await st();
  check("de volta ao carro-forte: levar os malotes ao sítio, sem polícia atrás", b2 && s.kind === "levar" && !s.target, `${s.objective} · ${await diag()}`);
  await gco(() => window.__gco.clearWanted());
  await until(() => !!window.__gco.story().target, null, 30_000).catch(() => null);
  s = await st();
  check("sem alerta, o marcador do sítio volta", !!s.target, `${s.objective} · ${await diag()}`);
  if (!s.target) return;
  await gco(([x, z]) => window.__gco.moveCar(x, z, 0), [s.target.x, s.target.z]);
  await step("mare-alta", 16);
  await leaveCar();
  await toVaranda();
  s = await st();
  check("na varanda, a conversa final é com o Dedé", s.talk?.partner === "Dedé" || /Dedé|malotes/.test(s.talk?.view.text ?? s.talk?.view.who ?? ""), `${s.talk?.view.who ?? ""}: ${(s.talk?.view.text ?? "").slice(0, 50)}`);
  await skipTalk();
  const okM = await done("mare-alta");
  await ok(until(() => document.querySelector(".faixa.capitulo:not(.hidden)"), null, 120_000));
  const cap = await gco(() => document.querySelector(".faixa.capitulo:not(.hidden)")?.textContent ?? "");
  check("Maré Alta concluída: R$ 15.000 e a faixa do fim do capítulo 3, anunciando o 4", okM && (await money()) === m0 + 15000 && /Capítulo 3: Centro Antigo concluído/i.test(cap) && /capítulo 4/i.test(cap), `R$ ${m0} → ${await money()} · ${cap}`);
  await shot("8-fim");
  await page.reload();
  await until(() => window.__gco?.state() === "playing" && window.__gco.cityReady(), null, 400_000);
  s = await st();
  // desde a v0.35.0 o capítulo 4 começa depois da Maré Alta, com a Lia ("A piloto")
  check(
    "depois de recarregar: as quinze missões e as escolhas continuam; só falta o capítulo 4 (A piloto)",
    [...CH1, ...CH2, ...CH3].every((id) => s.done.includes(id)) && s.flags.includes("jeito-silencioso") && s.available.join() === "a-piloto",
    `${s.done.length} missões · ${s.flags.join(", ")} · disponível: ${s.available.join(", ") || "nada"}`,
  );
}

// ============================================================ Maré Alta na marra (de dia)
async function marra() {
  await boot({ v: 2, done: [...CH1, ...CH2, ...CH3.slice(0, 4)], flags: ["dede-parte", "equipe-sozinho", "jeito-marra"], prologue: true });
  let s = await st();
  check("jogo gravado com o jeito na marra: só falta o Maré Alta", s.available.join() === "mare-alta" && s.flags.includes("jeito-marra"), s.available.join(", "));
  const m0 = await money();
  await startWith("dede", "mare-alta");
  await skipTalk();
  const first = await step("mare-alta", 10);
  s = await st();
  check("na marra, os passos do silencioso são pulados: entrar no banco a pé", first && /Entre no Banco Maré Alta/.test(s.objective ?? "") && !/só das/.test(s.objective ?? ""), `passo ${s.step} · ${s.objective}`);
  await tp(s.target.x, s.target.z + 6, Math.PI);
  await until(() => window.__gco.story().cars.some((c) => c.id === "forte-banco"), null, 30_000).catch(() => null);
  const fb = await carInfo("forte-banco");
  check("o carro-forte da fuga já está na frente do banco", !!fb && fb.model === "Forte" && fb.upY > 0.95 && dist(fb, { x: -130, z: 32.4 }) < 6, fb ? `(${f1(fb.x)}, ${f1(fb.z)})` : "sem carro");
  await tp(s.target.x, s.target.z, Math.PI);
  await step("mare-alta", 11);
  await groupUp("dede-cofre", 1);
  s = await st();
  check("objetivo: render o caixa com a pistola", /Renda o caixa/.test(s.objective ?? ""), s.objective);
  // o assalto de verdade: pistola na mão e a mira no atendente do banco
  const banco = await bancoMareAlta();
  const sv = banco.service;
  await tp(sv.x, sv.z, Math.atan2(banco.center.x - sv.x, banco.center.z - sv.z));
  await until((id) => !!window.__gco.clerk(id), banco.id, 150_000).catch(() => null);
  const clerk = await gco((id) => window.__gco.clerk(id), banco.id);
  if (clerk) await tp(sv.x, sv.z, Math.atan2(clerk.x - sv.x, clerk.z - sv.z));
  await gco(() => window.__gco.setArmed(true));
  await page.mouse.move(480, 270);
  await page.mouse.down({ button: "right" });
  const tA = Date.now();
  while (Date.now() - tA < 150_000 && (await st()).step === 11) {
    const c = await gco((id) => window.__gco.clerk(id), banco.id);
    if (c) await gco((q) => window.__gco.aimAt(q.x, q.y + 1.1, q.z), c);
    await page.waitForTimeout(150);
  }
  await page.mouse.up({ button: "right" });
  s = await st();
  const w = await wanted();
  check("rendeu o caixa: segurar o banco 30 s, com a polícia em peso (alerta 4)", !!clerk && s.kind === "ficar" && w >= 4 && /30 s/.test(s.objective ?? ""), `passo ${s.step} ${s.kind} · alerta ${w} · ${s.objective}`);
  await shot("9-assalto");
  // fica perto do cofre; a vida é reposta (o teste confere o relógio, não a mira contra a polícia)
  await tp(s.target.x + 1, s.target.z + 1, Math.PI);
  await gco(() => {
    window.__keep = setInterval(() => {
      window.__gco.setHealth(100);
      window.__gco.policeClear?.();
    }, 500);
  });
  const held = await step("mare-alta", 13, 900_000);
  await gco(() => clearInterval(window.__keep));
  check("segurou 30 s: pegar os malotes", held, `passo ${(await st()).step}`);
  const pM = await actionAt(1.2);
  check("\"Pegar os malotes\" (na marra)", pM === "Pegar os malotes", pM);
  await press("KeyE");
  await step("mare-alta", 14);
  const b = await board("forte-banco");
  await step("mare-alta", 15);
  s = await st();
  check("a fuga no carro-forte: levar ao sítio sem polícia atrás", b && s.kind === "levar" && (await wanted()) >= 2 && !s.target, s.objective);
  await gco(() => window.__gco.clearWanted());
  await until(() => !!window.__gco.story().target, null, 30_000).catch(() => null);
  s = await st();
  check("sem alerta, o marcador do sítio volta", !!s.target, `${s.objective} · ${await diag()}`);
  if (!s.target) return;
  await gco(([x, z]) => window.__gco.moveCar(x, z, 0), [s.target.x, s.target.z]);
  await step("mare-alta", 16);
  await leaveCar();
  await toVaranda();
  await skipTalk();
  const okM = await done("mare-alta");
  // na marra o caixa foi rendido de verdade: o dinheiro dele cai no balcão e
  // entra na carteira junto com os R$ 15.000 da missão (o caixa do banco tem
  // de R$ 1.200 a R$ 2.600)
  const m2 = await money();
  check("Maré Alta na marra concluída: R$ 15.000 (fora o dinheiro do caixa rendido)", okM && m2 >= m0 + 15000 && m2 - m0 - 15000 <= 2600, `R$ ${m0} → ${m2} (caixa: R$ ${m2 - m0 - 15000})`);
}

try {
  if (PARTE === "silencioso") await silencioso();
  else if (PARTE === "marra") await marra();
  else await capitulo();
  const errs = await gco(() => window.__gco.errors());
  check("sem erros no console", errors.length === 0 && errs.length === 0, [...errors, ...errs].slice(0, 3).join(" | "));
} catch (e) {
  check("execução sem exceção", false, String(e).slice(0, 300));
} finally {
  await browser.close();
  server.close();
}
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} verificações do capítulo 3 (${PARTE}) passaram`);
process.exit(failed.length ? 1 : 0);
