// Teste de ponta a ponta do capítulo 4 da história ("A serra e o aeroporto", v0.35.0).
// Quatro partes (uma por job no CI, cada uma com o jogo carregado de novo):
//   capitulo (padrão): com os capítulos 1 a 3 feitos, a Lia e o Garça no hangar
//     2 do aeroporto; "A piloto" (portão de serviço, os cobradores do Vando, a
//     escolha de pagar a dívida dela); "Transferência" (o Dedé some da
//     lanchonete, a viatura pintada sai da Delegacia Central com ele dentro,
//     encostar nela, a escolta armada, soltar o Dedé, despistar, o sítio).
//   serra (story4b): jogo gravado depois da Transferência; "Cerco" (cinco
//     armados no sítio, os malotes, a caminhonete, levar ao Dedé) e "A serra"
//     (a blitz do Brandão na Via Expressa Serra-Mar: duas viaturas atravessadas
//     e os policiais abrindo fogo; o portão de serviço; os malotes no hangar).
//   voo (story4c): o Garça pego antes da hora e largado na pista volta para a
//     vaga quando a missão começa; o final "sumir" (embarcar no Garça pelo E,
//     decolar e voar para o mar aberto) e, com o jogo carregado de novo, o
//     final "dividir" (passar por cima do quiosque da Dona Zélia e depois o mar).
//   ficar (story4d): o final "ficar" (os seguranças do Vando na borracharia,
//     a conversa com ele, a cadeira), a faixa do fim da história e o que fica
//     gravado (a Lia e o Vando foram embora de vez).
// Atalhos de teste (o resto é o caminho normal da missão):
//   - o Garça é levado parado do hangar à cabeceira da pista 09 (placePlane):
//     taxiar 1,5 km pelo pátio levaria muito tempo no CI sem placa de vídeo;
//     a decolagem e o voo são de verdade, com o piloto automático do teste
//     mandando os mesmos comandos do teclado (flightInput);
//   - os carros da missão são levados até o destino (moveCar), como nos
//     capítulos 2 e 3, e quem atira é derrubado de uma vez (hurtPerson).
// Uso: npm run build && node tests/e2e/story4.mjs   (GCO_PARTE=serra|voo|ficar)
import { chromium } from "playwright";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";

const PARTE = process.env.GCO_PARTE ?? "capitulo";
const ROOT = path.resolve(process.env.DIST ?? "dist");
const OUT = path.resolve(process.env.GCO_OUT ?? "tests/e2e/output");
const PORT = Number(process.env.GCO_PORT ?? 4394);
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
const CH4 = ["a-piloto", "transferencia", "cerco", "a-serra", "o-voo"];
/** Pontos do capítulo 4 (src/story/chapter4.ts). */
const LIA_SPOT = { x: -1712, z: 226 };
const GARCA_VAGA = { x: -1695, z: 222 };
const BLITZ = { x: -934.3, z: 636.8 };
const BLITZ_YAW = 0.909;
const MAR_SUL = { x: -2400, z: -450 };
const MAR_ORLA = { x: 0, z: -450 };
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
const shot = (name) => page.screenshot({ path: path.join(OUT, `historia4-${name}.png`), timeout: 120_000 }).catch(() => null);
const tp = (x, z, yaw) => gco(([a, b, y]) => window.__gco.teleport(a, b, y), [x, z, yaw]);
const step = (id, i, timeout = 120_000) => ok(until(([m, k]) => window.__gco.story().active === m && window.__gco.story().step === k, [id, i], timeout));
const done = (id, timeout = 120_000) => ok(until((m) => window.__gco.story().done.includes(m), id, timeout));
const money = () => gco(() => window.__gco.city().money);
const wanted = () => gco(() => window.__gco.city().wanted);
const health = () => gco(() => window.__gco.city().health);
const simTime = () => gco(() => window.__gco.simTime());
const simWait = async (s) => {
  const t0 = await simTime();
  await until((a) => window.__gco.simTime() > a.t0 + a.s, { t0, s }, 600_000);
};
/**
 * Espera um tiro acertar o jogador por até `s` segundos de jogo (não de relógio: no CI
 * cada segundo de jogo leva dezenas de segundos). Devolve se acertou e o tempo de jogo.
 */
const shotWithin = async (gid, s = 40) => {
  await gco(() => window.__gco.setHealth(100));
  const t0 = await simTime();
  await until((a) => window.__gco.city().health < 100 || window.__gco.simTime() > a.t0 + a.s, { t0, s }, 900_000).catch(() => null);
  const t = (await simTime()) - t0;
  const hp = await health();
  const p = await gco(() => window.__gco.player());
  const g = (await st()).groups.find((x) => x.id === gid);
  const near = (g?.members ?? []).filter((m) => m.alive).map((m) => `${m.name} a ${Math.hypot(m.x - p.x, m.z - p.z).toFixed(1)} m${m.aggro ? "" : " (calmo)"}`).join(", ");
  return { hit: hp < 100, detail: `vida ${hp} depois de ${t.toFixed(1)} s de jogo · ${near || "ninguém vivo"}` };
};
const press = async (key) => {
  await page.keyboard.press(key);
  await page.waitForTimeout(150);
};
const group = async (id) => (await st()).groups.find((g) => g.id === id) ?? null;
const contact = async (id) => (await st()).contacts.find((c) => c.id === id);
/** Vai para perto do lugar de um contato (o boneco só existe com o jogador por perto). */
const nearHome = async (id) => {
  const c = await contact(id);
  await tp(c.home.x + 7, c.home.z, -Math.PI / 2);
  await simWait(3);
};
const storyCar = async (id) => (await st()).cars.find((c) => c.id === id) ?? null;
const carInfo = async (id) => {
  const c = await storyCar(id);
  return c ? { ...c, ...(await gco((cid) => window.__gco.vehicle(cid), c.car)), drive: c.drive } : null;
};
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const angle = (a) => Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));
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
const leaveCar = async () => {
  if (!(await gco(() => !!window.__gco.car()))) return;
  await press("KeyE");
  await until(() => !window.__gco.car(), null, 20_000).catch(() => null);
};
/** Entra no carro da missão pela porta (E perto dele). */
const board = async (id) => {
  for (const a of [Math.PI / 2, -Math.PI / 2, 0, Math.PI]) {
    const c = await carInfo(id);
    if (!c) return false;
    const ang = c.yaw + a;
    await tp(c.x + Math.sin(ang) * 2.4, c.z + Math.cos(ang) * 2.4, ang + Math.PI);
    if (await ok(until((cid) => window.__gco.focus() === `carro-${cid}`, c.car, 8_000))) {
      await press("KeyE");
      if (await ok(until(() => !!window.__gco.car(), null, 20_000))) return true;
    }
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
/** Aviso na tela quando o jogador olha para algo (o "E"). */
const promptText = () => gco(() => document.querySelector(".prompt span")?.textContent ?? "");
/** Vai até o alvo do passo (tentando os quatro lados) e espera o aviso de ação; devolve o texto do aviso. */
const actionAt = async (back = 1.2) => {
  const s = await st();
  for (const a of [Math.PI, 0, Math.PI / 2, -Math.PI / 2]) {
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
/** Segue um carro da história a `d` metros atrás dele (ou `side` metros ao lado), teleportando o jogador a cada quadro. */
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
/** Faixa do fim de capítulo na tela (espera até 2 min). */
const chapterBanner = async () => {
  await ok(until(() => document.querySelector(".faixa.capitulo:not(.hidden)"), null, 120_000));
  return gco(() => document.querySelector(".faixa.capitulo:not(.hidden)")?.textContent ?? "");
};

/** O avião da missão (story().planes) com o estado de voo (planes()). */
const storyPlane = async (id) => {
  const p = (await st()).planes.find((q) => q.id === id);
  if (!p) return null;
  const a = await gco((pid) => window.__gco.planes().find((q) => q.id === pid) ?? null, p.plane);
  return a ? { ...a, story: p } : null;
};
/** O avião do jogo pelo id (depois da missão ele sai da lista da história, mas segue voando). */
const planeNow = (pid) => gco((id) => window.__gco.planes().find((q) => q.id === id) ?? null, pid);
/** Embarca no avião da missão como o jogador: de pé do lado dele, espera o aviso "Pilotar" e aperta E. */
const boardPlane = async (id) => {
  for (const [dx, dz] of [[-3, 0], [3, 0], [0, -4], [0, 4]]) {
    const a = await storyPlane(id);
    if (!a) return "";
    await tp(a.x + dx, a.z + dz, Math.atan2(-dx, -dz));
    if (await ok(until((pid) => window.__gco.focus() === pid, a.id, 8_000))) {
      const prompt = await promptText();
      await press("KeyE");
      if (await ok(until((pid) => window.__gco.planes().find((q) => q.id === pid)?.driven, a.id, 20_000))) return prompt;
    }
  }
  return "";
};
/**
 * Piloto automático do teste (no lugar do teclado): corrida e rotação na pista
 * (como em tests/e2e/avioes.mjs), depois sobe e voa para cada ponto da lista,
 * segurando a altura pedida acima do chão. Antes de virar, confere se o ponto
 * está fora do círculo da curva; se não está, segue reto até dar a volta.
 * Fases em window.__fase: corrida, rotacao, subida, rumo, batida.
 */
const autopilot = (planeId, legs) =>
  gco(
    ([pid, ls]) => {
      const g = window.__gco;
      clearInterval(window.__piloto);
      window.__fase = "corrida";
      window.__legs = ls;
      window.__leg = 0;
      window.__minAlt = Infinity;
      const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
      const set = (o) => g.flightInput({ throttle: 0, pitch: 0, roll: 0, yaw: 0, brake: false, ...o });
      window.__piloto = setInterval(() => {
        const a = g.planes().find((p) => p.id === pid);
        if (!a) return;
        if (a.crashed) {
          window.__fase = `batida: ${a.crashed}`;
          clearInterval(window.__piloto);
          g.flightInput(null);
          return;
        }
        const hold = (p) => clamp((p - a.pitch) * 4, -1, 1);
        const f = window.__fase;
        if (f === "corrida") {
          set({ throttle: 1 });
          if (a.speed > 36 * 0.92) window.__fase = "rotacao";
          return;
        }
        if (f === "rotacao") {
          set({ throttle: 1, pitch: 0.6 });
          if (!a.onGround && a.alt > 12) window.__fase = "subida";
          return;
        }
        if (f === "subida" && a.alt > 60) window.__fase = "rumo";
        if (window.__fase === "rumo") window.__minAlt = Math.min(window.__minAlt, a.alt);
        const L = window.__legs[Math.min(window.__leg, window.__legs.length - 1)];
        const dx = L.x - a.x;
        const dz = L.z - a.z;
        let e = Math.atan2(dx, dz) - a.yaw;
        e = Math.atan2(Math.sin(e), Math.cos(e));
        const bank = window.__fase === "subida" ? 0.25 : 0.6;
        const v = Math.max(a.speed, 25);
        const R = (v * v) / (9.8 * Math.tan(bank));
        const sg = Math.sign(e) || 1;
        // centro do círculo da curva para o lado do ponto: com o ponto dentro dele, a curva não chega lá
        const cx = a.x + Math.cos(a.yaw) * R * sg;
        const cz = a.z - Math.sin(a.yaw) * R * sg;
        const inside = Math.hypot(L.x - cx, L.z - cz) < R * 1.05;
        const rollT = inside ? 0 : clamp(e * 1.5, -bank, bank);
        const pT = clamp((L.alt - a.alt) * 0.004, -0.08, 0.16);
        set({ throttle: 1, pitch: hold(pT), roll: clamp((rollT - a.roll) * 3, -1, 1) });
        if (L.r && Math.hypot(dx, dz) < L.r && window.__leg < window.__legs.length - 1) window.__leg++;
      }, 30);
    },
    [planeId, legs],
  );
const stopAutopilot = () =>
  gco(() => {
    clearInterval(window.__piloto);
    window.__gco.flightInput(null);
  });
const phase = () => gco(() => window.__fase);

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

// ============================================================ capítulo: missões 16 e 17
async function capitulo() {
  await boot();
  await gco((ids) => window.__gco.storyDone(ids), [...CH1, ...CH2, ...CH3]);
  let s = await st();
  check("com os capítulos 1 a 3 feitos, o Dedé libera o capítulo 4", s.available.join() === "a-piloto", s.available.join(", "));
  // a Lia, contato novo, fica na frente do hangar 2, do lado do Garça parado na vaga
  await faceContact("lia");
  const pL = await promptText();
  const lia = await contact("lia");
  const garca = await gco((v) => window.__gco.planes().find((p) => p.model === "garca" && Math.hypot(p.x - v.x, p.z - v.z) < 6) ?? null, GARCA_VAGA);
  check(
    "a Lia Guedes atende na frente do hangar 2, do lado do Garça parado na vaga",
    !!lia?.person && pL === "Conversar com Lia Guedes" && dist(lia.home, LIA_SPOT) < 2 && !!garca && garca.onGround && !garca.crashed,
    `${pL} · Lia em (${f1(lia?.home.x)}, ${f1(lia?.home.z)}) · Garça ${garca ? `em (${f1(garca.x)}, ${f1(garca.z)})` : "não está na vaga"}`,
  );
  await shot("1-lia");

  // ---------------------------------------------------------- 16. A piloto
  const p16 = await startWith("dede", "a-piloto");
  const faixa = await gco(() => document.querySelector(".faixa:not(.hidden)")?.textContent ?? "");
  check("o Dedé passa \"A piloto\", com a faixa do capítulo 4", p16 === "Falar com Dedé (missão: A piloto)" && /A piloto/.test(faixa) && /A serra e o aeroporto/.test(faixa), `${p16} · ${faixa}`);
  await skipTalk();
  await step("a-piloto", 1);
  s = await st();
  check("objetivo: o portão de serviço do aeroporto", /portão de serviço/.test(s.objective ?? "") && !!s.target && dist(s.target, { x: -1702, z: 430 }) < 3, s.objective);
  await tp(s.target.x, s.target.z, Math.PI);
  await step("a-piloto", 2);
  s = await st();
  check("passou o portão: procurar a Lia no hangar 2", /hangar 2/.test(s.objective ?? "") && dist(s.target, LIA_SPOT) < 3, s.objective);
  await tp(s.target.x + 4, s.target.z + 16, Math.PI);
  await step("a-piloto", 3);
  const cobUp = await groupUp("cobradores", 3);
  const cob = await group("cobradores");
  check(
    "três cobradores do Vando em cima da Lia, que partem para cima do jogador",
    cobUp && cob.members.length === 3 && cob.members.every((m) => dist(m, LIA_SPOT) < 12),
    cob?.members.map((m) => `${m.name} a ${f1(dist(m, LIA_SPOT))} m`).join(" · "),
  );
  await shot("2-cobradores");
  await killGroup("cobradores");
  await step("a-piloto", 4);
  s = await st();
  check("expulsou os cobradores; a Lia continua viva: falar com ela", /Fale com a Lia/.test(s.objective ?? "") && !(await contact("lia")).dead, s.objective);
  // com R$ 6.000 no bolso, dá para pagar a dívida dela
  await gco(() => window.__gco.setMoney(6000));
  await faceContact("lia");
  await step("a-piloto", 5);
  const o16 = await choose(/Pagar R\$ 5\.000/);
  await skipTalk();
  const ok16 = await done("a-piloto");
  s = await st();
  check(
    "com R$ 6.000, a opção de pagar R$ 5.000 da dívida dela aparece; paga e ganha R$ 800",
    ok16 && o16.length === 2 && s.flags.includes("lia-paga") && (await money()) === 6000 - 5000 + 800,
    `${o16.join(" | ")} · R$ 6000 → ${await money()}`,
  );
  check("depois dela, só a missão da Dona Zélia (Transferência)", s.available.join() === "transferencia", s.available.join(", "));

  // ---------------------------------------------------------- 17. Transferência
  // os tiros nos cobradores deixaram alerta: com polícia atrás, ninguém passa missão
  await gco(() => window.__gco.clearWanted());
  await page.waitForTimeout(500);
  const m1 = await money();
  const p17 = await startWith("zelia", "transferencia");
  check("a Dona Zélia passa \"Transferência\"", p17 === "Falar com Dona Zélia (missão: Transferência)", p17);
  await skipTalk();
  await step("transferencia", 1);
  s = await st();
  // olha de perto: longe, ninguém aparece de qualquer jeito
  await nearHome("dede");
  const dedeAway = await contact("dede");
  check("preso, o Dedé some da calçada da lanchonete (vista de perto); objetivo: a frente da Delegacia Central", !dedeAway.person && /Delegacia Central/.test(s.objective ?? "") && !!s.target, `na lanchonete: ${!!dedeAway.person} · ${s.objective}`);
  await tp(s.target.x + 20, s.target.z + 25, Math.PI);
  await step("transferencia", 2);
  await until(() => window.__gco.story().cars.some((c) => c.id === "viatura"), null, 30_000).catch(() => null);
  const v0 = await carInfo("viatura");
  check(
    "a viatura do Dedé (sedã branco com faixas e giroflex) sai da delegacia pelas ruas",
    !!v0 && v0.model === "Sereno" && v0.upY > 0.95 && v0.drive === "indo",
    v0 ? `${v0.model} em (${f1(v0.x)}, ${f1(v0.z)}), em pé ${f1(v0.upY)}, ${v0.drive}` : "sem viatura",
  );
  // encosta nela (5 m do lado) até o passo terminar
  await follow("viatura", 0, 5);
  const caught = await step("transferencia", 3, 240_000);
  await stopFollow();
  await shot("3-viatura");
  const v1 = await carInfo("viatura");
  check("encostar 3 s na viatura em movimento: alcançada", caught && !!v1 && dist(v0, v1) > 5, v1 ? `a viatura andou ${f1(dist(v0, v1))} m` : "sem viatura");
  const escUp = await groupUp("escolta", 2);
  await simWait(2);
  const v2 = await carInfo("viatura");
  const esc = await group("escolta");
  const w17 = await wanted();
  check(
    "a viatura para; os dois policiais da escolta descem armados e partem para cima (alerta 3)",
    escUp && !!v2 && Math.abs(v2.speed) < 1.5 && esc.members.length === 2 && esc.members.every((m) => m.armed && m.aggro) && w17 >= 3,
    `${f1(v2?.speed)} m/s · ${esc?.members.map((m) => `${m.name} ${m.armed}/${m.aggro}`).join(" · ")} · alerta ${w17}`,
  );
  const hit = await shotWithin("escolta");
  check("os policiais da escolta atiram no jogador (a vida cai)", hit.hit, hit.detail);
  await gco(() => window.__gco.setHealth(100));
  await killGroup("escolta");
  await step("transferencia", 4);
  const pS = await actionAtCar("viatura");
  check("do lado da viatura parada: \"Soltar o Dedé\"", pS === "Soltar o Dedé", pS);
  await press("KeyE");
  await step("transferencia", 5);
  // o Dedé desce e já sai andando pelos becos ("Te encontro no sítio"): o passo de despistar
  // libera a turma dele (fica marcada como fora), então vale ver que ele existe, vivo, e se afasta
  const solto = await ok(until(() => (window.__gco.story().groups.find((g) => g.id === "dede-solto")?.members ?? []).some((m) => m.alive), null, 30_000));
  s = await st();
  const dso = (await group("dede-solto"))?.members[0];
  await simWait(3);
  const dso2 = (await group("dede-solto"))?.members[0];
  const andou = dso && dso2 ? Math.hypot(dso2.x - dso.x, dso2.z - dso.z) : 0;
  check(
    "o Dedé sai do banco de trás e vai embora a pé; objetivo: despistar a polícia",
    solto && s.kind === "despistar" && !!dso2?.alive && andou > 1,
    `${s.kind} · ${s.objective} · Dedé ${dso2 ? `${dso2.state} vivo ${dso2.alive} fora ${dso2.gone} vida ${dso2.health} andou ${andou.toFixed(1)} m` : "sem boneco"}`,
  );
  await shot("4-solto");
  await gco(() => window.__gco.clearWanted());
  await step("transferencia", 6);
  s = await st();
  check("despistou: encontrar o Dedé no Sítio do Durval", /Sítio do Durval/.test(s.objective ?? "") && !!s.target, s.objective);
  await tp(s.target.x, s.target.z, 0);
  await step("transferencia", 7);
  const ds = await groupUp("dede-sitio", 1);
  s = await st();
  await tp(s.target.x, s.target.z + 1.5, Math.PI);
  await step("transferencia", 8);
  await skipTalk();
  const ok17 = await done("transferencia");
  s = await st();
  check("o Dedé espera na varanda do sítio; Transferência concluída: R$ 3.000", ds && ok17 && (await money()) === m1 + 3000, `R$ ${m1} → ${await money()}`);
  check("depois: o Cação passa a próxima (Cerco)", s.available.join() === "cerco", s.available.join(", "));
  await nearHome("dede");
  const back = await ok(until(() => !!window.__gco.story().contacts.find((c) => c.id === "dede").person, null, 60_000));
  check("o Dedé volta para a calçada da lanchonete (visto de perto)", back, "");
}

// ============================================================ serra: missões 18 e 19
async function serra() {
  await boot({ v: 2, done: [...CH1, ...CH2, ...CH3, "a-piloto", "transferencia"], flags: ["equipe-cacao", "jeito-silencioso", "lia-parte"], prologue: true });
  let s = await st();
  check("jogo gravado depois da Transferência: só falta o Cerco", s.available.join() === "cerco", s.available.join(", "));

  // ---------------------------------------------------------- 18. Cerco
  const m0 = await money();
  const p18 = await startWith("cacao", "cerco");
  check("o Cação passa \"Cerco\"", p18 === "Falar com Cação (missão: Cerco)", p18);
  await skipTalk();
  await step("cerco", 1);
  s = await st();
  check("objetivo: correr para o Sítio do Durval", /Sítio do Durval/.test(s.objective ?? "") && !!s.target, s.objective);
  const porteira = s.target;
  await tp(porteira.x + 25, porteira.z + 25, -Math.PI * 0.75);
  await step("cerco", 2);
  const cUp = await groupUp("cerco", 5);
  const cerco = await group("cerco");
  check(
    "cinco homens do Vando armados revirando o sítio, que partem para cima",
    cUp && cerco.members.length === 5 && cerco.members.every((m) => m.armed && m.aggro && dist(m, porteira) < 20),
    cerco?.members.map((m) => `${m.name} ${m.armed}/${m.aggro} a ${f1(dist(m, porteira))} m`).join(" · "),
  );
  const hit = await shotWithin("cerco");
  check("os homens do Vando atiram no jogador (a vida cai)", hit.hit, hit.detail);
  await gco(() => window.__gco.setHealth(100));
  await shot("5-cerco");
  await killGroup("cerco");
  await step("cerco", 3);
  const pM = await actionAt();
  check("na varanda: \"Pegar os malotes\"", pM === "Pegar os malotes", pM);
  await press("KeyE");
  await step("cerco", 4);
  const w18 = await wanted();
  const cam = await carInfo("caminhonete");
  check(
    "a polícia sobe a estrada (alerta 2); a caminhonete do sítio está em pé na beira da estrada",
    w18 >= 2 && !!cam && cam.model === "Trilha" && cam.upY > 0.95 && dist(cam, { x: -367, z: 881.6 }) < 6,
    `alerta ${w18} · ${cam ? `${cam.model} em (${f1(cam.x)}, ${f1(cam.z)}), em pé ${f1(cam.upY)}` : "sem caminhonete"}`,
  );
  const b18 = await board("caminhonete");
  await step("cerco", 5);
  s = await st();
  check("na caminhonete: levar ao Dedé sem polícia atrás (marcador só depois de despistar)", b18 && s.kind === "levar" && !s.target, s.objective);
  await gco(() => window.__gco.clearWanted());
  await until(() => !!window.__gco.story().target, null, 30_000).catch(() => null);
  s = await st();
  check("despistou: o marcador aparece na Lanchonete Matriz", /Lanchonete Matriz/.test(s.objective ?? "") && !!s.target, s.objective);
  await gco(([x, z]) => window.__gco.moveCar(x, z, 0), [s.target.x, s.target.z]);
  await step("cerco", 6);
  await leaveCar();
  await step("cerco", 7);
  await faceContact("dede");
  await step("cerco", 8);
  await skipTalk();
  const ok18 = await done("cerco");
  s = await st();
  check("Cerco concluído: R$ 2.500 e a caminhonete fica com o Dedé (sai do jogo)", ok18 && (await money()) === m0 + 2500 && !s.cars.some((c) => c.id === "caminhonete"), `R$ ${m0} → ${await money()}`);
  check("depois: o Dedé passa a próxima (A serra)", s.available.join() === "a-serra", s.available.join(", "));

  // ---------------------------------------------------------- 19. A serra
  await page.waitForTimeout(500);
  const m1 = await money();
  const p19 = await startWith("dede", "a-serra");
  check("o Dedé passa \"A serra\"", p19 === "Falar com Dedé (missão: A serra)", p19);
  await skipTalk();
  await step("a-serra", 1);
  const b19 = await board("caminhonete");
  await step("a-serra", 2);
  s = await st();
  check("na caminhonete com os malotes: descer a serra pela Via Expressa Serra-Mar", b19 && /Serra-Mar/.test(s.objective ?? "") && !!s.target && dist(s.target, BLITZ) < 3, s.objective);
  await until(() => window.__gco.story().cars.filter((c) => /^blitz-/.test(c.id)).length === 2, null, 30_000).catch(() => null);
  const bz = [await carInfo("blitz-1"), await carInfo("blitz-2")];
  check(
    "a blitz: duas viaturas atravessadas na pista, uma de cada lado do meio",
    bz.every((c) => !!c && c.model === "Sereno" && c.upY > 0.95 && dist(c, BLITZ) < 4.5 && angle(c.yaw - BLITZ_YAW) > 1.0),
    bz.map((c) => (c ? `${c.model} a ${f1(dist(c, BLITZ))} m do meio, ${f1(angle(c.yaw - BLITZ_YAW))} rad da pista` : "sem viatura")).join(" · "),
  );
  // chega pela faixa da direita de quem desce, 25 m antes da blitz, de frente
  // para ela (no eixo da via tem a mureta do meio: o carro posto em cima dela
  // é jogado para o alto e pega fogo)
  const fx = Math.sin(BLITZ_YAW);
  const fz = Math.cos(BLITZ_YAW);
  await gco(([x, z, y]) => window.__gco.moveCar(x, z, y), [BLITZ.x + fx * 25 - fz * 5, BLITZ.z + fz * 25 + fx * 5, BLITZ_YAW + Math.PI]);
  await step("a-serra", 3);
  const bUp = await groupUp("blitz", 4);
  const bl = await group("blitz");
  const w19 = await wanted();
  check(
    "o Inspetor Brandão e três policiais na blitz abrem fogo (alerta 3)",
    bUp && bl.members.some((m) => m.name === "Inspetor Brandão") && bl.members.every((m) => m.armed && m.aggro) && w19 >= 3,
    `${bl?.members.map((m) => `${m.name} ${m.armed}/${m.aggro}`).join(" · ")} · alerta ${w19}`,
  );
  // parado a 25 m da blitz: os tiros acertam o jogador ou a lataria da caminhonete
  // em até 20 s de jogo (não de relógio, como em shotWithin: no CI os 90 s de
  // relógio de antes davam uns 3 a 5 s de jogo). Até a v0.35.0 os policiais da
  // blitz não atiravam (a linha de visão batia na própria caminhonete); o que
  // às vezes baixava a lataria era outra coisa (provavelmente as viaturas
  // encostando, não medido). Parado mais que uns
  // 10 s de jogo, as viaturas prendem o jogador: por isso o limite curto.
  const cam0 = await carInfo("caminhonete");
  await gco(() => window.__gco.setHealth(100));
  const tB0 = await simTime();
  await until(
    ([cid, h0, t0, s]) => window.__gco.city().health < 100 || (window.__gco.vehicle(cid)?.health ?? h0) < h0 || window.__gco.simTime() > t0 + s,
    [cam0.car, cam0.health, tB0, 20],
    900_000,
  ).catch(() => null);
  const tB = (await simTime()) - tB0;
  const cam1 = await carInfo("caminhonete");
  const hpB = await health();
  const blB = (await group("blitz"))?.members ?? [];
  const firedB = blB.reduce((n, m) => n + (m.shots ?? 0), 0);
  const shotBlitz = firedB > 0 && (hpB < 100 || (cam1?.health ?? cam0.health) < cam0.health);
  const cB = cam1 ?? cam0;
  const nearB = blB.filter((m) => m.alive).map((m) => `${m.name} a ${f1(Math.hypot(m.x - cB.x, m.z - cB.z))} m, ${m.shots} tiros`).join(", ");
  check(
    "os policiais da blitz atiram e acertam (a vida ou a lataria da caminhonete cai)",
    shotBlitz,
    `vida ${hpB} · lataria ${f1(cam0.health)} → ${f1(cam1?.health)} em ${tB.toFixed(1)} s de jogo · ${nearB || "ninguém vivo"}`,
  );
  await gco(() => window.__gco.setHealth(100));
  await shot("6-blitz");
  const c0 = await gco(() => window.__gco.car());
  await page.keyboard.down("KeyW");
  await simWait(2);
  await page.keyboard.up("KeyW");
  const c1 = await gco(() => window.__gco.car());
  check("a caminhonete acelera na direção da blitz (W)", !!c1 && Math.hypot(c1.x - c0.x, c1.z - c0.z) > 3, c1 ? `${f1(Math.hypot(c1.x - c0.x, c1.z - c0.z))} m em 2 s` : "-");
  // com a polícia atrás o marcador some ("Despiste a polícia antes da entrega");
  // depois de despistar aparece o portão de serviço do aeroporto
  const sw = await st();
  await gco(() => window.__gco.clearWanted());
  await until(() => !!window.__gco.story().target, null, 30_000).catch(() => null);
  s = await st();
  check(
    "furar a blitz: o portão do aeroporto só aparece depois de despistar",
    sw.kind === "levar" && !sw.target && /Despiste a polícia/.test(sw.objective ?? "") && !!s.target && /portão de serviço/.test(s.objective ?? ""),
    `${sw.objective} → ${s.objective}`,
  );
  await gco(([x, z]) => window.__gco.moveCar(x, z, 0), [s.target.x, s.target.z]);
  await step("a-serra", 4);
  await leaveCar();
  await step("a-serra", 5);
  // do portão ao hangar 2 é longe: o Dedé só aparece com o jogador por perto
  await nearHome("lia");
  const dh = await groupUp("dede-hangar", 1);
  s = await st();
  check("no hangar, o Dedé já espera com a Lia; levar os malotes até ela", dh && /Lia/.test(s.objective ?? ""), s.objective);
  await faceContact("lia");
  await step("a-serra", 6);
  await skipTalk();
  const ok19 = await done("a-serra");
  s = await st();
  check("A serra concluída: R$ 4.000; falta o voo, com a Lia", ok19 && (await money()) === m1 + 4000 && s.available.join() === "o-voo", `R$ ${m1} → ${await money()} · ${s.available.join(", ")}`);
}

/** Jogo gravado antes do voo final. */
const SAVE_VOO = { v: 2, done: [...CH1, ...CH2, ...CH3, "a-piloto", "transferencia", "cerco", "a-serra"], flags: ["equipe-cacao", "jeito-silencioso", "lia-parte"], prologue: true };

/** Começa "O voo" com a Lia e escolhe o final `re`; devolve as opções. */
const startVoo = async (re) => {
  const p = await startWith("lia", "o-voo");
  const opts = await choose(re);
  await skipTalk();
  return { p, opts };
};

/** Embarca no Garça e decola da cabeceira 09; voa pelos pontos `legs`. Devolve o aviso de embarque. */
const takeOff = async (legs) => {
  const prompt = await boardPlane("garca");
  await gco(() => window.__gco.placePlane(-3350, 70, Math.PI / 2));
  const a = await storyPlane("garca");
  await autopilot(a.id, legs);
  return prompt;
};

// ============================================================ voo: finais "sumir" e "dividir"
async function voo() {
  await boot(SAVE_VOO);
  let s = await st();
  check("jogo gravado depois da Serra: só falta o voo", s.available.join() === "o-voo", s.available.join(", "));

  // o jogador pega o Garça antes da hora e larga na cabeceira da pista
  const park = await gco((v) => window.__gco.planes().find((p) => p.model === "garca" && Math.hypot(p.x - v.x, p.z - v.z) < 6) ?? null, GARCA_VAGA);
  await tp(park.x - 3, park.z, Math.PI / 2);
  const took = await ok(until((pid) => window.__gco.focus() === pid, park.id, 20_000));
  await press("KeyE");
  await ok(until((pid) => window.__gco.planes().find((q) => q.id === pid)?.driven, park.id, 20_000));
  await gco(() => {
    window.__gco.placePlane(-3350, 70, Math.PI / 2);
    window.__gco.exitPlane(true);
  });
  const left = await gco((pid) => window.__gco.planes().find((q) => q.id === pid), park.id);
  check("antes do voo, o jogador pega o Garça da vaga e larga na cabeceira da pista", took && !left.driven && dist(left, { x: -3350, z: 70 }) < 3, `(${f1(left.x)}, ${f1(left.z)})`);

  // ---------------------------------------------------------- 20. O voo: sumir
  const m0 = await money();
  const { p, opts } = await startVoo(/^Sumir/);
  s = await st();
  check(
    "a Lia passa \"O voo\" e pergunta o que fazer com o dinheiro: sumir, dividir ou ficar",
    p === "Falar com Lia Guedes (missão: O voo)" && opts.length === 3 && s.flags.includes("final-sumir"),
    `${p} · ${opts.join(" | ")}`,
  );
  await step("o-voo", 1);
  s = await st();
  const g0 = await storyPlane("garca");
  const dh = await groupUp("dede-hangar", 1);
  check(
    "sumir: subir no Garça, que voltou para a vaga do hangar 2 (o Dedé se despede ali do lado)",
    /Suba no Garça/.test(s.objective ?? "") && !!g0 && g0.id === park.id && dist(g0, GARCA_VAGA) < 6 && g0.onGround && !g0.crashed && dh,
    g0 ? `${s.objective} · Garça a ${f1(dist(g0, GARCA_VAGA))} m da vaga (o mesmo: ${g0.id === park.id})` : "sem avião",
  );
  const prompt = await takeOff([{ x: MAR_SUL.x, z: MAR_SUL.z, alt: 140 }]);
  const flew = await step("o-voo", 2);
  check("pelo E do lado do avião: \"Pilotar o Garça 10\"; objetivo: decolar e voar para o mar", prompt === "Pilotar o Garça 10" && flew && /mar aberto/.test((await st()).objective ?? ""), `${prompt} · ${(await st()).objective}`);
  const up = await ok(until(() => /^(subida|rumo|batida)/.test(window.__fase), null, 900_000));
  const a1 = await storyPlane("garca");
  check("o Garça corre na pista e decola", up && !!a1 && !a1.onGround && !a1.crashed, `${await phase()} · altura ${f1(a1?.alt)} m, ${f1(a1?.speed)} m/s`);
  const okV = await done("o-voo", 1_500_000);
  const a2 = await planeNow(a1?.id ?? park.id);
  const ground = a2 ? await gco(([x, z]) => window.__gco.flightGround(x, z), [a2.x, a2.z]) : null;
  check(
    "voou para o sul, por cima do mar, acima de 80 m: O voo concluído com R$ 40.000",
    okV && (await money()) === m0 + 40000 && !!a2 && !a2.crashed && a2.alt >= 80 && dist(a2, MAR_SUL) < 340 && !!ground?.water,
    `${await phase()} · (${f1(a2?.x)}, ${f1(a2?.z)}) a ${f1(a2 && dist(a2, MAR_SUL))} m do ponto, altura ${f1(a2?.alt)} m, água ${ground?.water} · R$ ${m0} → ${await money()}`,
  );
  await shot("7-sumir");
  const cap = await chapterBanner();
  check("a faixa do fim do capítulo 4: fim da história", /Capítulo 4: A serra e o aeroporto concluído/i.test(cap) && /Fim da história/.test(cap), cap);
  await stopAutopilot();
  s = await st();
  check("a Lia foi embora (no avião); as vinte missões feitas", !(await contact("lia")).person && CH4.every((id) => s.done.includes(id)) && s.done.length === 20, `${s.done.length} missões`);

  // ---------------------------------------------------------- 20. O voo: dividir (jogo carregado de novo)
  await boot(SAVE_VOO);
  const m1 = await money();
  await startVoo(/^Dividir/);
  await step("o-voo", 3);
  s = await st();
  check("dividir: os passos do sumir são pulados; subir no Garça", s.flags.includes("final-dividir") && /Suba no Garça/.test(s.objective ?? ""), `passo ${s.step} · ${s.objective}`);
  const zel = (await contact("zelia")).home;
  await takeOff([
    // 140 m acima do chão: o avião bate nos prédios (tests/e2e/aviao.mjs) e há torres na orla
    { x: zel.x, z: zel.z, alt: 140, r: 100 },
    { x: MAR_ORLA.x, z: MAR_ORLA.z, alt: 140 },
  ]);
  const st4 = await step("o-voo", 4);
  s = await st();
  check("no Garça: passar por cima do Quiosque Onda Verde, com o marcador na Dona Zélia", st4 && /Quiosque Onda Verde/.test(s.objective ?? "") && !!s.target && dist(s.target, zel) < 3, s.objective);
  const over = await step("o-voo", 5, 1_500_000);
  const a3 = await storyPlane("garca");
  check(
    "passou por cima do quiosque (a Lia joga a mochila): agora o mar aberto",
    over && !!a3 && !a3.crashed && /mar aberto/.test((await st()).objective ?? ""),
    `${await phase()} · a ${f1(a3 && dist(a3, zel))} m do quiosque, altura ${f1(a3?.alt)} m`,
  );
  await shot("8-orla");
  const okD = await done("o-voo", 1_500_000);
  const a4 = a3 ? await planeNow(a3.id) : null;
  s = await st();
  check(
    "dividir: voou para o mar na frente da orla; O voo concluído com R$ 40.000",
    okD && (await money()) === m1 + 40000 && s.flags.includes("final-dividir") && !!a4 && !a4.crashed && dist(a4, MAR_ORLA) < 340,
    `${await phase()} · a ${f1(a4 && dist(a4, MAR_ORLA))} m do ponto, altura ${f1(a4?.alt)} m · R$ ${m1} → ${await money()}`,
  );
  await stopAutopilot();
}

// ============================================================ ficar: o final na borracharia
async function ficar() {
  await boot(SAVE_VOO);
  const m0 = await money();
  const { opts } = await startVoo(/^Ficar/);
  await step("o-voo", 6);
  let s = await st();
  const vando = await contact("vando");
  check(
    "ficar: os passos do avião são pulados; ir à Borracharia do Zeca",
    opts.length === 3 && s.flags.includes("final-ficar") && /Borracharia do Zeca/.test(s.objective ?? "") && !!s.target && !!vando,
    `passo ${s.step} · ${s.objective}`,
  );
  // na rua, na frente da borracharia (como quem chega de carro); 14 m adiante fica o
  // terreno do outro lado, mais alto e atrás de um barranco, de onde os seguranças
  // não enxergam o jogador (proteção de verdade: o tiro não passa)
  await tp(s.target.x + 8, s.target.z + 3, Math.PI);
  await step("o-voo", 7);
  const gUp = await groupUp("guardas", 4);
  const vUp = await groupUp("vando-final", 1);
  const gd = await group("guardas");
  const vAway = await contact("vando");
  check(
    "quatro seguranças armados do Vando na frente da borracharia; o Vando sentado lá no fundo",
    gUp && vUp && gd.members.every((m) => m.armed && m.aggro) && !vAway.person,
    `${gd?.members.map((m) => `${m.name} ${m.armed}/${m.aggro}`).join(" · ")} · contato do Vando no lugar de sempre: ${!!vAway.person}`,
  );
  const hit = await shotWithin("guardas");
  check("os seguranças atiram no jogador (a vida cai)", hit.hit, hit.detail);
  await gco(() => window.__gco.setHealth(100));
  await shot("9-borracharia");
  await killGroup("guardas");
  await step("o-voo", 8);
  s = await st();
  check("derrubou os seguranças: encarar o Vando no fundo da borracharia", /Encare o Vando/.test(s.objective ?? ""), s.objective);
  await tp(s.target.x, s.target.z + 1.5, Math.PI);
  await step("o-voo", 9);
  s = await st();
  // o Vando assiste ao tiroteio sentado: não pode ter fugido (antes, o barulho dos tiros
  // fazia ele correr e a conversa acontecia sem ninguém em cena)
  const vg = (await group("vando-final"))?.members?.[0];
  check(
    "a conversa com o Vando, em cena: ele continuou no fundo da borracharia durante o tiroteio",
    s.talk?.partner === "Vando" && s.talk?.cinema === true && !!vg && vg.alive && !vg.gone && vg.state !== "fugir",
    `parceiro ${s.talk?.partner ?? "nenhum"} · cena ${s.talk?.cinema} · Vando ${vg ? `${vg.gone ? "sumiu" : "no lugar"} (${vg.state})` : "?"} · ${s.talk?.view.who ?? ""}: ${(s.talk?.view.text ?? "").slice(0, 50)}`,
  );
  const ov = await choose(/taxa da orla acabou/);
  await skipTalk();
  await step("o-voo", 10);
  const pC = await actionAt();
  check("a escolha fica gravada; do lado da cadeira: \"Sentar na cadeira do Vando\"", ov.length === 2 && (await st()).flags.includes("taxa-acabou") && pC === "Sentar na cadeira do Vando", `${ov.join(" | ")} · ${pC}`);
  await press("KeyE");
  await step("o-voo", 11);
  await shot("10-cadeira");
  await skipTalk();
  const okF = await done("o-voo");
  check("O voo (ficar) concluído: R$ 40.000", okF && (await money()) === m0 + 40000, `R$ ${m0} → ${await money()}`);
  const cap = await chapterBanner();
  check("a faixa do fim do capítulo 4: fim da história", /Capítulo 4: A serra e o aeroporto concluído/i.test(cap) && /Fim da história/.test(cap), cap);
  await simWait(3);
  check("o Vando e a Lia foram embora de vez", !(await contact("vando")).person && !(await contact("lia")).person, "");
  await page.reload();
  await until(() => window.__gco?.state() === "playing" && window.__gco.cityReady(), null, 400_000);
  s = await st();
  const z = await contact("zelia");
  await faceContact("zelia", 1.9);
  const zOk = (await promptText()) === "Conversar com Dona Zélia";
  check(
    "depois de recarregar: as vinte missões e as escolhas continuam; nenhuma sobrando; o Vando e a Lia não voltam; a Dona Zélia continua no quiosque",
    CH4.every((id) => s.done.includes(id)) && s.done.length === 20 && s.flags.includes("final-ficar") && s.flags.includes("taxa-acabou") && s.available.length === 0 && !(await contact("vando")).person && !(await contact("lia")).person && !!z && zOk,
    `${s.done.length} missões · ${s.flags.join(", ")}`,
  );
}

try {
  if (PARTE === "serra") await serra();
  else if (PARTE === "voo") await voo();
  else if (PARTE === "ficar") await ficar();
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
console.log(`\n${results.length - failed.length}/${results.length} verificações do capítulo 4 (${PARTE}) passaram`);
process.exit(failed.length ? 1 : 0);
