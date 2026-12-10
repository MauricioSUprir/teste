// Abertura da história e jogo novo (v0.10.0), de ponta a ponta:
// 1. jogo salvo: a tela de título mostra "Continuar" e "Novo jogo"; o novo
//    jogo pergunta antes e lista exatamente o que vai ser apagado; confirmado,
//    zera história, dinheiro, banco, roupa e garagem, e começa pela abertura;
// 2. a abertura: sobrevoo com narração e faixas de cinema, HUD escondido,
//    jogador parado, E passa um trecho, Espaço pula tudo, a câmera volta para
//    o jogador e fica gravado que a abertura já passou (não repete ao recarregar);
// 3. sem jogo salvo: só "Jogar".
// Nos outros testes a abertura não roda (só com ?prologo=1).
// Uso: npm run build && node tests/e2e/abertura.mjs
import { chromium } from "playwright";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve("dist");
const OUT = path.resolve("tests/e2e/output");
const PORT = 4344;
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
const BASE = `http://localhost:${PORT}/?test=1&dynres=0&quality=low&prologo=1`;

try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  // cliques e capturas esperam tanto quanto o resto do teste: no CI a tela de
  // título pode passar mais de 30 s sem desenhar um quadro (falhou assim na e850b0f)
  page.setDefaultTimeout(120_000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error" && !/getBoundingBoxRenderer|getOutlineRenderer/.test(m.text())) errors.push(m.text());
  });
  const until = (fn, arg, timeout = 120_000) => page.waitForFunction(fn, arg, { timeout, polling: 200 });
  const gco = (fn, arg) => page.evaluate(fn, arg);
  const st = () => gco(() => window.__gco.story());
  const shot = (name) => page.screenshot({ path: path.join(OUT, `abertura-${name}.png`) });
  const visible = (sel) => gco((s) => { const el = document.querySelector(s); return !!el && !el.classList.contains("hidden") && getComputedStyle(el).display !== "none"; }, sel);
  const titleReady = () => until(() => window.__gco?.state() === "title" && !document.querySelector('#title [data-act="play"]').disabled, null, 400_000);

  // ---------- 1. jogo salvo: Continuar e Novo jogo
  await page.goto(BASE);
  await titleReady();
  const garage = (await gco(() => window.__gco.places())).find((p) => p.kind === "garagem");
  await gco((gid) => {
    localStorage.setItem("gco.historia", JSON.stringify({ v: 2, done: ["primeiro-dia", "desmanche"], flags: ["aliviou-toninho"], prologue: true }));
    localStorage.setItem("gco.progresso", JSON.stringify({ money: 1234 }));
    localStorage.setItem("gco.comercio", JSON.stringify({ bank: 300, outfit: 2, garages: { [gid]: { spec: "trilha", color: [0.6, 0.1, 0.1] } } }));
  }, garage.id);
  await page.reload();
  await titleReady();
  const near = (c) => Math.hypot(c.x - garage.center.x, c.z - garage.center.z) < 12;
  const garageCars = (await gco(() => window.__gco.cars())).filter(near).map((c) => c.id);
  const btns = await gco(() => [...document.querySelectorAll("#title .menu button")].filter((b) => !b.classList.contains("hidden")).map((b) => b.textContent));
  check("com jogo salvo: \"Continuar\" e \"Novo jogo\" na tela de título", btns[0] === "Continuar" && btns.includes("Novo jogo"), btns.join(" | "));
  const shop0 = await gco(() => window.__gco.commerce());
  check("o jogo salvo foi carregado (banco, roupa e carro na garagem)", shop0.bank === 300 && shop0.outfit === 2 && Object.keys(shop0.garages).length === 1 && garageCars.length === 1, JSON.stringify({ bank: shop0.bank, outfit: shop0.outfit, garages: shop0.garages }));
  await shot("titulo-continuar");
  await page.click('#title [data-act="new-game"]');
  await until(() => !document.querySelector("#novo").classList.contains("hidden"), null, 10_000).catch(() => null);
  const items = await gco(() => [...document.querySelectorAll("#novo li")].map((li) => li.textContent));
  const txt = items.join(" / ");
  // 20 = todas as missões do livro (capítulos 1 a 4, src/story/book.ts): muda a cada capítulo novo
  check(
    "Novo jogo pergunta antes e lista o que será apagado",
    /Missões concluídas: 2 de 20/.test(txt) && /abertura/.test(txt) && /1 escolha/.test(txt) && /R\$ 1\.234 \(volta para R\$ 500\)/.test(txt) && /Saldo no banco: R\$ 300/.test(txt) && /carro guardado/.test(txt) && /roupa/.test(txt),
    txt,
  );
  await shot("novo-jogo");
  // voltar não apaga nada
  await page.click('#novo [data-act="close-new"]');
  await until(() => !document.querySelector("#title").classList.contains("hidden"), null, 10_000).catch(() => null);
  const still = await gco(() => JSON.parse(localStorage.getItem("gco.historia")));
  check("\"Voltar\" não apaga nada", still.done.length === 2 && (await visible("#title")), JSON.stringify(still));
  await page.click('#title [data-act="new-game"]');
  await page.click('#novo [data-act="confirm-new"]');
  await until(() => window.__gco.state() === "playing", null, 20_000).catch(() => null);
  let s = await st();
  const city = await gco(() => window.__gco.city());
  const shop1 = await gco(() => window.__gco.commerce());
  const saved = await gco(() => ({ h: JSON.parse(localStorage.getItem("gco.historia")), p: JSON.parse(localStorage.getItem("gco.progresso")), c: JSON.parse(localStorage.getItem("gco.comercio")) }));
  check(
    "confirmado: história, dinheiro, banco, roupa e garagem zerados (na memória e no aparelho)",
    s.done.length === 0 && s.flags.length === 0 && city.money === 500 && shop1.bank === 0 && shop1.outfit === 0 && Object.keys(shop1.garages).length === 0 &&
      saved.h.done.length === 0 && saved.p.money === 500 && saved.c.bank === 0 && Object.keys(saved.c.garages).length === 0,
    JSON.stringify({ done: s.done, money: city.money, bank: shop1.bank, outfit: shop1.outfit, garages: shop1.garages, saved }),
  );
  const left = (await gco(() => window.__gco.cars())).filter((c) => garageCars.includes(c.id));
  check("o carro que estava guardado saiu da cidade", garageCars.length === 1 && left.length === 0, `${garageCars.join(",")} → ${left.map((c) => c.id).join(",") || "saiu"}`);

  // ---------- 2. a abertura
  check("o jogo novo começa pela abertura", !!s.talk?.prologue && s.talk.view.kind === "narracao" && s.talk.piece === 0, JSON.stringify(s.talk));
  await page.waitForTimeout(1500);
  const ui = await gco(() => ({
    cena: document.querySelector("#ui, body > div")?.classList.contains("em-cena") || !!document.querySelector(".em-cena"),
    abertura: !!document.querySelector(".narracao.abertura:not(.hidden)"),
    texto: document.querySelector(".narracao .dito")?.textContent ?? "",
    pular: document.querySelector(".pular:not(.hidden) span")?.textContent ?? "",
    hud: getComputedStyle(document.querySelector(".status")).opacity,
    mapa: getComputedStyle(document.querySelector(".minimap")).opacity,
  }));
  check("narração da abertura na tela, faixas de cinema e HUD escondido", ui.cena && ui.abertura && ui.texto.length > 5 && ui.hud === "0" && ui.mapa === "0", JSON.stringify(ui));
  check("a tela diz como passar e como pular", /E.*continuar/.test(ui.pular) && /Espaço.*pular abertura/.test(ui.pular), ui.pular);
  const cam0 = await gco(() => window.__gco.cameraPose());
  const me0 = await gco(() => window.__gco.player());
  check("a câmera da abertura começa longe do jogador, sobre o mar", Math.hypot(cam0.x - me0.x, cam0.z - me0.z) > 100 && cam0.z < -100, `câmera em (${cam0.x.toFixed(0)}, ${cam0.y.toFixed(0)}, ${cam0.z.toFixed(0)})`);
  await shot("mar");
  // as teclas de andar não mexem o jogador (1 s do relógio do jogo)
  const t1 = await gco(() => window.__gco.simTime());
  await page.keyboard.down("KeyW");
  await until((t) => window.__gco.simTime() > t + 1, t1, 60_000).catch(() => null);
  await page.keyboard.up("KeyW");
  const me1 = await gco(() => window.__gco.player());
  check("durante a abertura o jogador fica parado", Math.hypot(me1.x - me0.x, me1.z - me0.z) < 0.2, `andou ${Math.hypot(me1.x - me0.x, me1.z - me0.z).toFixed(2)} m`);
  // E: completa o texto e passa para o próximo trecho (outro lugar da cidade)
  await page.keyboard.press("KeyE");
  await page.waitForTimeout(200);
  await page.keyboard.press("KeyE");
  await until(() => window.__gco.story().talk?.piece === 1, null, 20_000).catch(() => null);
  await page.waitForTimeout(1200);
  s = await st();
  const cam1 = await gco(() => window.__gco.cameraPose());
  check("E passa para o próximo trecho, com a câmera em outro lugar (estrada da serra)", s.talk?.piece === 1 && Math.hypot(cam1.x - cam0.x, cam1.z - cam0.z) > 150 && cam1.y > 60, `trecho ${s.talk?.piece}, câmera em (${cam1.x.toFixed(0)}, ${cam1.y.toFixed(0)}, ${cam1.z.toFixed(0)})`);
  await shot("serra");
  // Espaço pula o resto
  await page.keyboard.press("Space");
  await until(() => !window.__gco.story().talk && window.__gco.story().scene === 0, null, 30_000).catch(() => null);
  s = await st();
  const cam2 = await gco(() => window.__gco.cameraPose());
  const me2 = await gco(() => window.__gco.player());
  const flag = await gco(() => JSON.parse(localStorage.getItem("gco.historia")).prologue);
  check("Espaço pula a abertura: a câmera volta para o jogador e fica gravado", !s.talk && s.scene === 0 && s.prologue && flag === true && Math.hypot(cam2.x - me2.x, cam2.z - me2.z) < 8, `câmera a ${Math.hypot(cam2.x - me2.x, cam2.z - me2.z).toFixed(1)} m, gravado: ${flag}`);
  const back = await gco(() => ({ cena: !!document.querySelector(".em-cena"), hud: getComputedStyle(document.querySelector(".status")).opacity, pular: !!document.querySelector(".pular:not(.hidden)") }));
  check("depois da abertura o HUD volta e as faixas somem", !back.cena && back.hud === "1" && !back.pular, JSON.stringify(back));
  await page.waitForTimeout(800);
  await shot("depois");
  // anda de novo
  await page.keyboard.down("KeyW");
  await until(([x, z]) => { const p = window.__gco.player(); return Math.hypot(p.x - x, p.z - z) > 0.5; }, [me2.x, me2.z], 60_000).catch(() => null);
  await page.keyboard.up("KeyW");
  const me3 = await gco(() => window.__gco.player());
  check("depois da abertura o jogador anda", Math.hypot(me3.x - me2.x, me3.z - me2.z) > 0.5, `andou ${Math.hypot(me3.x - me2.x, me3.z - me2.z).toFixed(2)} m`);

  // recarrega: Continuar não repete a abertura
  await page.reload();
  await titleReady();
  const btn2 = await gco(() => document.querySelector('#title [data-act="play"]').textContent);
  await page.click('#title [data-act="play"]');
  await until(() => window.__gco.state() === "playing", null, 20_000).catch(() => null);
  await page.waitForTimeout(500);
  s = await st();
  check("recarregou: \"Continuar\" volta ao jogo sem repetir a abertura", btn2 === "Continuar" && !s.talk && s.prologue, `${btn2}, conversa: ${JSON.stringify(s.talk)}`);

  // ---------- 3. sem jogo salvo: só "Jogar" (e começa pela abertura)
  await gco(() => { for (const k of ["gco.historia", "gco.progresso", "gco.comercio"]) localStorage.removeItem(k); });
  await page.reload();
  await titleReady();
  const btn3 = await gco(() => [...document.querySelectorAll("#title .menu button")].filter((b) => !b.classList.contains("hidden")).map((b) => b.textContent));
  check("sem jogo salvo: \"Jogar\" e nada de \"Novo jogo\"", btn3[0] === "Jogar" && !btn3.includes("Novo jogo") && !btn3.includes("Continuar"), btn3.join(" | "));
  await page.click('#title [data-act="play"]');
  await until(() => !!window.__gco.story().talk?.prologue, null, 20_000).catch(() => null);
  check("\"Jogar\" num aparelho sem jogo salvo começa pela abertura", !!(await st()).talk?.prologue);
  // pausa: "Pular abertura" no menu
  await page.keyboard.press("Escape");
  await until(() => window.__gco.state() === "paused", null, 20_000).catch(() => null);
  const pauseSkip = await visible('#pause [data-act="skip-prologue"]');
  check("na pausa aparece \"Pular abertura\"", pauseSkip);
  if (pauseSkip) await page.click('#pause [data-act="skip-prologue"]');
  await until(() => window.__gco.state() === "playing" && !window.__gco.story().talk, null, 20_000).catch(() => null);
  s = await st();
  check("\"Pular abertura\" na pausa volta ao jogo sem a abertura", (await gco(() => window.__gco.state())) === "playing" && !s.talk && s.prologue);

  const errs = await gco(() => window.__gco.errors());
  check("sem erros", errors.length === 0 && errs.length === 0, [...errors, ...errs].slice(0, 3).join(" | "));
  await ctx.close();
} catch (e) {
  check("execução sem exceção", false, String(e).slice(0, 300));
} finally {
  await browser.close();
  server.close();
}
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} verificações da abertura passaram`);
process.exit(failed.length ? 1 : 0);
