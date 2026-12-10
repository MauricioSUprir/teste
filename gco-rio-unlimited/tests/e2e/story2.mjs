// Teste de ponta a ponta do capítulo 2 da história ("Cais Velho", v0.27.0):
// com o capítulo 1 feito, o Vando e o Cação liberam as missões novas; o
// caminhão baú parado na via expressa com a escolta armada (que atira),
// dirigir o caminhão com a polícia atrás até a borracharia; a lancha do
// contrabando que foge pelo mar (alcançar, ela para, passar de um barco para
// o outro e levar à Colônia); o depósito de contêineres com seis armados, a
// guarita e o caderno; o recado do Moreira no píer da Lagoa (entregar o
// Moreira: os capangas abrem fogo); e a chave do sítio, com a rede (dormir e
// salvar) e o baú (guardar munição e colete). No fim, a faixa do capítulo e
// o progresso gravado depois de recarregar.
// Uso: npm run build && node tests/e2e/story2.mjs
import { chromium } from "playwright";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve("dist");
const OUT = path.resolve("tests/e2e/output");
const PORT = Number(process.env.GCO_PORT ?? 4391);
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
const shot = (name) => page.screenshot({ path: path.join(OUT, `historia2-${name}.png`), timeout: 120_000 }).catch(() => null);
const tp = (x, z, yaw) => gco(([a, b, y]) => window.__gco.teleport(a, b, y), [x, z, yaw]);
const step = (id, i, timeout = 120_000) => ok(until(([m, k]) => window.__gco.story().active === m && window.__gco.story().step === k, [id, i], timeout));
const done = (id, timeout = 120_000) => ok(until((m) => window.__gco.story().done.includes(m), id, timeout));
const money = () => gco(() => window.__gco.city().money);
const wanted = () => gco(() => window.__gco.city().wanted);
const simTime = () => gco(() => window.__gco.simTime());
const simWait = async (s) => {
  const t0 = await simTime();
  await until((a) => window.__gco.simTime() > a.t0 + a.s, { t0, s }, 300_000);
};
const press = async (key) => {
  await page.keyboard.press(key);
  await page.waitForTimeout(150);
};
const group = async (id) => (await st()).groups.find((g) => g.id === id) ?? null;
const contact = async (id) => (await st()).contacts.find((c) => c.id === id);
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
/** Vai até a escolha e escolhe a opção que bate com `re`. */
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
    await until((t) => window.__gco.story().talk?.view.text === t || !window.__gco.story().talk, opts[i], 20_000).catch(() => null);
  }
  return opts;
};
const leaveCar = async () => {
  if (!(await gco(() => !!window.__gco.car()))) return;
  await press("KeyE");
  await until(() => !window.__gco.car(), null, 20_000).catch(() => null);
};
/** Mata quem sobrou de uma turma (como se o jogador tivesse atirado). */
const killGroup = async (id) => {
  const g = await group(id);
  for (const m of g?.members ?? []) if (m.alive && !m.gone) await gco((pid) => window.__gco.hurtPerson(pid, 999), m.id);
};
/** Espera a turma aparecer inteira (cada um com o seu boneco). */
const groupUp = (id, n, timeout = 120_000) =>
  ok(until(([gid, k]) => (window.__gco.story().groups.find((g) => g.id === gid)?.members ?? []).filter((m) => m.alive && !m.gone).length >= k, [id, n], timeout));
const boatOf = async (mid) => {
  const b = (await st()).boats.find((q) => q.id === mid);
  if (!b) return null;
  return { ...b, ...(await gco((bid) => window.__gco.boats().find((q) => q.id === bid), b.boat)) };
};
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

try {
  await page.goto(`http://localhost:${PORT}/?test=1&autostart=1&dynres=0&quality=low`);
  await page.evaluate(() => {
    for (const k of ["gco.historia", "gco.progresso", "gco.comercio"]) localStorage.removeItem(k);
  });
  await page.reload();
  await until(() => window.__gco?.state() === "playing" && window.__gco.cityReady(), null, 400_000);
  await gco(() => {
    document.querySelector(".hint")?.classList.add("hidden");
    window.__gco.setHour(14);
    window.__toasts = [];
    // direto da fonte: dois avisos no mesmo quadro (CI lento) não se perdem
    window.__gco.onToast((t) => window.__toasts.push(t));
  });
  const sawToast = (re, timeout = 30_000) => ok(until((src) => window.__toasts.some((t) => new RegExp(src).test(t)), re.source, timeout));

  // ---------- capítulo 1 feito: o capítulo 2 abre
  await gco((ids) => window.__gco.storyDone(ids), CH1);
  let s = await st();
  check("com o capítulo 1 feito, o Vando e o Cação liberam as missões do capítulo 2", s.available.join() === "carga-na-serra,mare-cheia", s.available.join(", "));

  // ============================================================ 6. Carga na serra
  const m0 = await money();
  await faceContact("vando");
  s = await st();
  check("o Vando, na borracharia, com o losango de missão", s.markers.diamonds.includes("vando"), `losangos ${s.markers.diamonds.join(", ")}`);
  const p6 = await startWith("vando", "carga-na-serra");
  const faixa6 = await gco(() => document.querySelector(".faixa:not(.hidden)")?.textContent ?? "");
  check("o Vando passa a missão: \"Carga na serra\", com a faixa do capítulo 2", p6 === "Falar com Vando (missão: Carga na serra)" && /Carga na serra/.test(faixa6) && /Cais Velho/.test(faixa6), `${p6} · ${faixa6}`);
  await skipTalk();
  await step("carga-na-serra", 1);
  s = await st();
  check("objetivo: o caminhão parado na via expressa, na altura da Lagoa", /caminhão parado na via expressa/.test(s.objective ?? "") && !!s.target && Math.hypot(s.target.x + 696.4, s.target.z - 744.9) < 1, `${s.objective}`);
  // chega a pé, 18 m atrás do caminhão, no acostamento
  const yawT = 1.261;
  await tp(-696.4 - Math.sin(yawT) * 18, 744.9 - Math.cos(yawT) * 18, yawT);
  await step("carga-na-serra", 2);
  const escUp = await groupUp("escolta", 3);
  s = await st();
  const bau = s.cars.find((c) => c.id === "bau");
  const carInfo = bau ? await gco((id) => window.__gco.vehicle(id), bau.car) : null;
  check("o caminhão baú aparece no acostamento, no lugar certo, em pé", !!bau && carInfo?.model === "Baú" && Math.hypot(bau.x + 696.4, bau.z - 744.9) < 2 && carInfo.upY > 0.95, bau ? `${carInfo?.model} em (${f1(bau.x)}, ${f1(bau.z)}), em pé ${f1(carInfo?.upY)}` : "sem caminhão");
  let esc = await group("escolta");
  check(
    "a escolta: três dos do Cais armados em volta do caminhão, que partem para cima (atiram)",
    escUp && esc.members.length === 3 && esc.members.every((m) => m.armed && m.aggro && dist(m, bau) < 12),
    esc ? esc.members.map((m) => `${m.name}: arma ${m.armed}, ataque ${m.aggro}, a ${f1(dist(m, bau))} m`).join(" · ") : "sem escolta",
  );
  await gco(() => window.__gco.setHealth(100));
  const shotAt = await ok(until(() => window.__gco.city().health < 100, null, 90_000));
  check("a escolta atira no jogador (a vida cai)", shotAt, `vida ${await gco(() => window.__gco.city().health)}`);
  await gco(() => window.__gco.setHealth(100));
  await shot("1-escolta");
  await killGroup("escolta");
  await step("carga-na-serra", 3);
  s = await st();
  check("sem a escolta: subir no caminhão", s.kind === "entrar" && /Suba no caminhão/.test(s.objective ?? ""), s.objective);
  // entra pela porta (E perto do caminhão)
  let boarded = false;
  for (const a of [Math.PI / 2, -Math.PI / 2, 0, Math.PI]) {
    const b = (await st()).cars.find((c) => c.id === "bau");
    const ang = yawT + a;
    await tp(b.x + Math.sin(ang) * 2.6, b.z + Math.cos(ang) * 2.6, ang + Math.PI);
    if (await ok(until((id) => window.__gco.focus() === `carro-${id}`, b.car, 8_000))) {
      await press("KeyE");
      boarded = await ok(until(() => !!window.__gco.car(), null, 20_000));
      if (boarded) break;
    }
  }
  await step("carga-na-serra", 4);
  s = await st();
  const w4 = await wanted();
  check("no caminhão: a polícia vem atrás (rastreador) e o marcador some até despistar", boarded && s.kind === "levar" && w4 >= 2 && !s.target && /Despiste a polícia/.test(s.objective ?? ""), `alerta ${w4} · ${s.objective}`);
  // dirige de verdade: acelera pelo acostamento
  await gco(() => window.__gco.policeClear?.());
  const c0 = await gco(() => window.__gco.car());
  await page.keyboard.down("KeyW");
  await simWait(3);
  const c1 = await gco(() => window.__gco.car());
  await page.keyboard.up("KeyW");
  check("o caminhão anda (acelera com W)", c1 && Math.hypot(c1.x - c0.x, c1.z - c0.z) > 6, c1 ? `${f1(Math.hypot(c1.x - c0.x, c1.z - c0.z))} m em 3 s, ${f1(c1.speed ?? 0)} m/s` : "-");
  await shot("2-caminhao");
  await gco(() => window.__gco.clearWanted());
  await until(() => !!window.__gco.story().target, null, 30_000).catch(() => null);
  s = await st();
  check("despistou: o marcador volta, na frente da Borracharia do Zeca", /Borracharia do Zeca/.test(s.objective ?? "") && !!s.target, s.objective);
  // para de lado, na beira da calçada (de frente, o baú de 7,4 m entraria no telhado da borracharia)
  const vYaw = (await contact("vando")).yaw;
  await gco(([x, z, y]) => window.__gco.moveCar(x, z, y), [s.target.x, s.target.z, vYaw + Math.PI / 2]);
  await step("carga-na-serra", 5);
  const parked = await gco(() => window.__gco.car());
  check("o caminhão para na frente da borracharia, inteiro e em pé", !!parked && parked.upY > 0.95 && parked.health > 50, parked ? `lataria ${parked.health}, em pé ${f1(parked.upY)}` : "-");
  await simWait(1);
  await shot("2b-entrega");
  await leaveCar();
  await step("carga-na-serra", 6);
  await skipTalk();
  const ok6 = await done("carga-na-serra");
  s = await st();
  check("Carga na serra concluída: R$ 900 e o caminhão desmontado (sai do jogo)", ok6 && (await money()) === m0 + 900 && !s.cars.some((c) => c.id === "bau"), `R$ ${m0} → ${await money()}`);
  check("depois dela, só a missão do Cação (o armazém pede as duas)", s.available.join() === "mare-cheia", s.available.join(", "));

  // ============================================================ 7. Maré cheia
  await page.waitForTimeout(500);
  const m1 = await money();
  const p7 = await startWith("cacao", "mare-cheia");
  check("o Cação passa a missão \"Maré cheia\"", p7 === "Falar com Cação (missão: Maré cheia)", p7);
  await skipTalk();
  await step("mare-cheia", 1);
  await tp(-436, -80, Math.PI);
  await step("mare-cheia", 2);
  const cacUp = await groupUp("cacao", 1);
  await until(() => window.__gco.story().boats.some((b) => b.id === "arraia"), null, 30_000).catch(() => null);
  let arraia = await boatOf("arraia");
  const cg = await group("cacao");
  const depthA = arraia ? await gco(([x, z]) => window.__gco.seaAt(x, z).depth, [arraia.x, arraia.z]) : 0;
  check(
    "na Colônia: o Cação espera na areia e a lancha do Seu Didi boia ao lado dos barcos",
    cacUp && dist(cg.members[0], { x: -436, z: -86 }) < 4 && !!arraia && !arraia.ai && depthA > 0.8 && !arraia.sunk,
    `Cação a ${cg ? f1(dist(cg.members[0], { x: -436, z: -86 })) : "-"} m; lancha em (${f1(arraia?.x)}, ${f1(arraia?.z)}), fundura ${f1(depthA)} m`,
  );
  // entra na lancha com E (de perto, no raso)
  await tp(arraia.x + 2.5, arraia.z + 4, Math.PI);
  const focusBoat = await ok(until((id) => window.__gco.focus() === id, arraia.boat, 20_000));
  const boatPrompt = await gco(() => document.querySelector(".prompt span")?.textContent ?? "");
  await press("KeyE");
  await step("mare-cheia", 3, 30_000);
  s = await st();
  arraia = await boatOf("arraia");
  check("E pilota a lancha da missão; o passo vira alcançar a lancha dos do Cais", focusBoat && /^Pilotar a .*Arraia/.test(boatPrompt) && arraia?.driven && s.kind === "alcancar", `${boatPrompt} · passo ${s.kind}`);
  await until(() => window.__gco.story().boats.some((b) => b.id === "cavala"), null, 30_000).catch(() => null);
  let cav = await boatOf("cavala");
  check("a lancha do contrabando aparece longe, no leste, já fugindo (com marcador)", !!cav && cav.ai && cav.x > 150 && !!s.target, cav ? `(${f1(cav.x)}, ${f1(cav.z)}) a ${f1(cav.speed)} m/s` : "não apareceu");
  // a rota dela é toda no mar fundo
  const routeDepth = await gco(() => [[260, -330], [-120, -300], [-420, -260], [-700, -220], [-980, -175]].map(([x, z]) => window.__gco.seaAt(x, z).depth));
  check("a rota da fuga é toda em mar aberto (mais de 4 m de fundura)", routeDepth.every((d) => d > 4), routeDepth.map(f1).join(" · "));
  // leva a Arraia ao mar aberto, na frente da fuga, e persegue com o acelerador (a 1, ela é mais rápida)
  await gco(() => window.__gco.placeBoat(-250, -270, Math.PI / 2));
  await simWait(2);
  cav = await boatOf("cavala");
  const fleeSpeed = cav?.speed ?? 0;
  await gco(() => {
    window.__chase = true;
    const loop = () => {
      if (!window.__chase) return;
      const g = window.__gco;
      const all = g.boats();
      const me = all.find((b) => b.driven);
      const c = g.story().boats.find((b) => b.id === "cavala");
      const t = c && all.find((b) => b.id === c.boat);
      if (me && t) {
        // mira 8 m ao lado da lancha deles (bombordo), um pouco à frente
        const tx = t.x + Math.sin(t.yaw) * 4 - Math.cos(t.yaw) * 8;
        const tz = t.z + Math.cos(t.yaw) * 4 + Math.sin(t.yaw) * 8;
        let d = Math.atan2(tx - me.x, tz - me.z) - me.yaw;
        while (d > Math.PI) d -= 2 * Math.PI;
        while (d < -Math.PI) d += 2 * Math.PI;
        const far = Math.hypot(tx - me.x, tz - me.z);
        g.boatInput({ throttle: far > 20 ? 1 : 0.62, steer: Math.max(-1, Math.min(1, d * 2.2)) });
      }
      requestAnimationFrame(loop);
    };
    loop();
  });
  // tempo real folgado: no CI (SwiftShader) a perseguição alcança, mas leva mais de 5 min de relógio
  const tChase = Date.now();
  const caught = await ok(until(() => window.__gco.story().kind === "entrar", null, 900_000));
  const chaseS = Math.round((Date.now() - tChase) / 1000);
  await gco(() => {
    window.__chase = false;
    window.__gco.boatInput({ throttle: 0, steer: 0 });
  });
  s = await st();
  cav = await boatOf("cavala");
  check(
    "perseguindo com a lancha (mais rápida a toda), dá para encostar 3 s e alcançar",
    caught && s.step === 4,
    `fuga a ${f1(fleeSpeed)} m/s · passo ${s.step} ${s.kind} · lancha deles em (${f1(cav?.x)}, ${f1(cav?.z)}) · ${chaseS} s de relógio`,
  );
  await shot("3-lancha");
  const stopped = await ok(until(() => {
    const c = window.__gco.story().boats.find((b) => b.id === "cavala");
    return !!c && !c.ai && Math.abs(c.speed) < 2.5;
  }, null, 60_000));
  s = await st();
  check("alcançada: os do Cais desligam o motor e pulam na água (a lancha para)", stopped && /Pularam na água/.test(s.line?.text ?? (await gco(() => window.__toasts.join(" | ")))) !== null, `${s.line?.text ?? ""}`);
  // para do lado dela e passa de uma lancha para a outra com E
  cav = await boatOf("cavala");
  const sx = Math.cos(cav.yaw);
  const sz = -Math.sin(cav.yaw);
  await gco(([x, z, y]) => window.__gco.placeBoat(x, z, y), [cav.x + sx * 4.6, cav.z + sz * 4.6, cav.yaw]);
  await simWait(0.5);
  await press("KeyE");
  const switched = await step("mare-cheia", 5, 30_000);
  const swToast = await sawToast(/passou para/, 10_000);
  cav = await boatOf("cavala");
  arraia = await boatOf("arraia");
  check("E do lado da outra lancha passa para ela (sem descer no mar)", switched && swToast && cav?.driven && !arraia?.driven, `passou ${switched}, aviso ${swToast}`);
  s = await st();
  check("levar a lancha com a carga até a Colônia", /Leve a lancha com a carga até a Colônia/.test(s.objective ?? "") && !!s.target, s.objective);
  await gco(() => window.__gco.placeBoat(-440, -110, 0));
  await step("mare-cheia", 6);
  await press("KeyE");
  await step("mare-cheia", 7, 30_000);
  await tp(-436, -89, Math.PI);
  await step("mare-cheia", 8);
  s = await st();
  check("desceu e foi a pé: o Cação conversa na areia", s.kind === "conversa" && !!s.talk, `${s.kind} · ${s.talk?.partner}`);
  await skipTalk();
  const ok7 = await done("mare-cheia");
  s = await st();
  check("Maré cheia concluída: R$ 800; a lancha do Seu Didi fica no mar até o jogador ir embora", ok7 && (await money()) === m1 + 800 && s.leftoverBoats >= 1, `R$ ${m1} → ${await money()} · barcos deixados ${s.leftoverBoats}`);
  check("depois das duas: o armazém do Vando", s.available.join() === "armazem", s.available.join(", "));

  // ============================================================ 8. Armazém
  await page.waitForTimeout(500);
  const m2 = await money();
  await startWith("vando", "armazem");
  s = await st();
  check("longe da Colônia, a lancha deixada no mar some", s.leftoverBoats === 0 || (await ok(until(() => window.__gco.story().leftoverBoats === 0, null, 20_000))), `${(await st()).leftoverBoats}`);
  await skipTalk();
  await step("armazem", 1);
  s = await st();
  check("objetivo: o depósito Armazéns Gerais Oeste, no Distrito Industrial", /Armazéns Gerais Oeste/.test(s.objective ?? "") && !!s.target, s.objective);
  const gate = s.target;
  await tp(gate.x, gate.z + 6, Math.PI);
  await step("armazem", 2);
  const patioUp = await groupUp("patio", 6);
  let pat = await group("patio");
  check(
    "no pátio: seis dos do Cais armados, dentro do depósito, partindo para cima",
    patioUp && pat.members.length === 6 && pat.members.every((m) => m.armed && m.aggro && dist(m, gate) < 32),
    pat ? pat.members.map((m) => `${f1(dist(m, gate))} m`).join(" · ") : "sem turma",
  );
  await gco(() => window.__gco.setHealth(100));
  const shotAt2 = await ok(until(() => window.__gco.city().health < 100, null, 90_000));
  check("os do pátio atiram no jogador", shotAt2, `vida ${await gco(() => window.__gco.city().health)}`);
  await gco(() => window.__gco.setHealth(100));
  await shot("4-patio");
  await killGroup("patio");
  await step("armazem", 3);
  s = await st();
  check("pátio limpo: revistar a guarita perto do portão", /Revista a guarita/.test(s.objective ?? "") && !!s.target, s.objective);
  await tp(s.target.x, s.target.z + 0.8, Math.PI);
  const focusG = await ok(until(() => window.__gco.focus() === "historia-acao", null, 30_000));
  const pG = await gco(() => document.querySelector(".prompt span")?.textContent ?? "");
  check("na guarita: \"Revistar a guarita\"", focusG && pG === "Revistar a guarita", pG);
  await press("KeyE");
  await step("armazem", 4);
  await skipTalk();
  await step("armazem", 5);
  const w8 = await wanted();
  s = await st();
  check("o caderno do \"Insp. B.\" e as sirenes: despistar a polícia (alerta 2)", w8 >= 2 && /Despiste/.test(s.objective ?? ""), `alerta ${w8}`);
  await gco(() => window.__gco.clearWanted());
  await step("armazem", 6);
  await faceContact("vando");
  await step("armazem", 7);
  const opts8 = await choose(/desconto/);
  await skipTalk();
  const ok8 = await done("armazem");
  s = await st();
  check("Armazém concluído: R$ 1.500 e a escolha do desconto gravada", ok8 && (await money()) === m2 + 1500 && s.flags.includes("pediu-desconto"), `${opts8.join(" | ")} · R$ ${m2} → ${await money()}`);
  check("depois: só a missão da Dona Zélia (o recado)", s.available.join() === "recado", s.available.join(", "));

  // ============================================================ 9. Recado
  await page.waitForTimeout(500);
  const m3 = await money();
  await faceContact("zelia", 1.9);
  s = await st();
  check("a Dona Zélia, no quiosque, com o losango de missão", s.markers.diamonds.includes("zelia"), `losangos ${s.markers.diamonds.join(", ")}`);
  const p9 = await startWith("zelia", "recado");
  check("a Dona Zélia passa a missão \"Recado\"", p9 === "Falar com Dona Zélia (missão: Recado)", p9);
  await skipTalk();
  await step("recado", 1);
  s = await st();
  check("objetivo: o píer da Lagoa das Garças, a pé", /píer da Lagoa das Garças/.test(s.objective ?? "") && !!s.target && Math.hypot(s.target.x + 682, s.target.z - 835) < 1, s.objective);
  await tp(-682, 832, 0);
  await step("recado", 2);
  await ok(until(() => window.__gco.story().scene > 0.99, null, 30_000));
  const morUp = await groupUp("moreira", 1);
  const capUp = await groupUp("capangas", 2);
  s = await st();
  const mor = await group("moreira");
  check(
    "no píer: o Moreira e os dois capangas esperam; a conversa é com o Moreira, em cena",
    morUp && capUp && s.talk?.partner === "Moreira" && s.talk.cinema && dist(mor.members[0], { x: -682, z: 837 }) < 4,
    `parceiro ${s.talk?.partner}, Moreira a ${mor ? f1(dist(mor.members[0], { x: -682, z: 837 })) : "-"} m`,
  );
  const capMid = await group("capangas");
  check("os capangas estão armados mas quietos durante a conversa", capMid.members.every((m) => m.armed && !m.aggro), capMid.members.map((m) => `${m.armed}/${m.aggro}`).join(" "));
  await shot("5-moreira");
  const opts9 = await choose(/^Eu vou contar/);
  await skipTalk();
  await step("recado", 3);
  s = await st();
  let cap9 = await group("capangas");
  check("entregou o Moreira: os capangas abrem fogo e o Moreira vai embora", s.flags.includes("entregou-moreira") && s.kind === "expulsar" && cap9.members.every((m) => m.aggro), `${opts9.join(" | ")} · ${s.objective}`);
  await killGroup("capangas");
  await step("recado", 4);
  await faceContact("vando");
  await step("recado", 5);
  await skipTalk();
  const ok9 = await done("recado");
  check("Recado concluído: R$ 600", ok9 && (await money()) === m3 + 600, `R$ ${m3} → ${await money()}`);

  // ============================================================ 10. Esconderijo
  await page.waitForTimeout(500);
  const m4 = await money();
  // os tiros no píer chamaram a polícia: com ela atrás, ninguém passa missão
  const w9 = await wanted();
  await gco(() => window.__gco.clearWanted());
  const p10 = await startWith("zelia", "esconderijo");
  check("despistada a polícia do píer, a Dona Zélia passa a missão \"Esconderijo\"", p10 === "Falar com Dona Zélia (missão: Esconderijo)", `alerta depois do píer ${w9} · ${p10}`);
  await skipTalk();
  await step("esconderijo", 1);
  s = await st();
  check("objetivo: o Sítio do Durval, nos Sítios do Vale (marcador na porteira)", /Sítio do Durval/.test(s.objective ?? "") && !!s.target, `${s.objective} · (${f1(s.target?.x)}, ${f1(s.target?.z)})`);
  const porteira = s.target;
  await tp(porteira.x, porteira.z, 0);
  await step("esconderijo", 2);
  s = await st();
  await tp(s.target.x, s.target.z + 1.6, Math.PI);
  const focusP = await ok(until(() => window.__gco.focus() === "historia-acao", null, 30_000));
  const pP = await gco(() => document.querySelector(".prompt span")?.textContent ?? "");
  check("na varanda: \"Abrir a casa com a chave da Dona Zélia\"", focusP && pP === "Abrir a casa com a chave da Dona Zélia", pP);
  await press("KeyE");
  await step("esconderijo", 3);
  await skipTalk();
  const ok10 = await done("esconderijo");
  await ok(until(() => document.querySelector(".faixa.capitulo:not(.hidden)"), null, 120_000));
  const cap = await gco(() => document.querySelector(".faixa.capitulo:not(.hidden)")?.textContent ?? "");
  s = await st();
  check("Esconderijo concluído: R$ 300 e a faixa do fim do capítulo 2", ok10 && (await money()) === m4 + 300 && /Capítulo 2: Cais Velho concluído/i.test(cap) && /capítulo 3/i.test(cap), `R$ ${m4} → ${await money()} · ${cap}`);
  check("capítulo 2 inteiro feito; o capítulo 3 abre com a Dona Zélia (A Contadora)", CH2.every((id) => s.done.includes(id)) && s.available.join() === "a-contadora", `${s.done.join(", ")} · liberadas: ${s.available.join(", ")}`);

  // ---------- o esconderijo: rede e baú
  check("o esconderijo fica marcado (rede e baú na varanda)", !!s.hideout && !!s.hideoutBau && dist(s.hideout, porteira) < 15, s.hideout ? `rede (${f1(s.hideout.x)}, ${f1(s.hideout.z)})` : "sem esconderijo");
  await gco(() => window.__gco.setHealth(40));
  const h0 = await gco(() => window.__gco.clock());
  await tp(s.hideout.x, s.hideout.z + 1.2, Math.PI);
  const focusR = await ok(until(() => window.__gco.focus() === "historia-esconderijo-rede", null, 30_000));
  const pR = await gco(() => document.querySelector(".prompt span")?.textContent ?? "");
  await press("KeyE");
  const slept = await sawToast(/dormiu 8 horas/, 20_000);
  const h1 = await gco(() => window.__gco.clock());
  const hp = await gco(() => window.__gco.city().health);
  check("a rede: dormir 8 horas enche a vida e salva", focusR && /Deitar na rede/.test(pR) && slept && Math.abs(((h1 - h0 + 24) % 24) - 8) < 0.6 && hp === 100, `${pR} · ${f1(h0)} h → ${f1(h1)} h · vida ${hp}`);
  await shot("6-rede");
  await tp(s.hideoutBau.x, s.hideoutBau.z + 1.2, Math.PI);
  const focusB = await ok(until(() => window.__gco.focus() === "historia-esconderijo-bau", null, 30_000));
  await press("KeyE");
  const panel = await ok(until(() => /Baú · Esconderijo do sítio/.test(document.querySelector(".painel:not(.hidden), .panel:not(.hidden)")?.textContent ?? document.body.innerText), null, 20_000));
  check("o baú abre o painel de guardar munição e colete", focusB && panel);
  await shot("7-bau");
  await press("Escape");

  // ---------- recarrega: o capítulo continua feito e o esconderijo também
  await page.reload();
  await until(() => window.__gco?.state() === "playing" && window.__gco.cityReady(), null, 400_000);
  s = await st();
  check("depois de recarregar: as dez missões, a escolha do Moreira e o esconderijo continuam", [...CH1, ...CH2].every((id) => s.done.includes(id)) && s.flags.includes("entregou-moreira") && !!s.hideout, `${s.done.length} missões · ${s.flags.join(", ")}`);
  const errs = await gco(() => window.__gco.errors());
  check("sem erros no console", errors.length === 0 && errs.length === 0, [...errors, ...errs].slice(0, 3).join(" | "));
} catch (e) {
  check("execução sem exceção", false, String(e).slice(0, 300));
} finally {
  await browser.close();
  server.close();
}
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} verificações do capítulo 2 passaram`);
process.exit(failed.length ? 1 : 0);
