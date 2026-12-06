// Teste da interface: título, configurações, relatório do aparelho, pausa,
// teste de desempenho e controles de toque num celular emulado.
// Uso: npm run build && node tests/e2e/ui.mjs
import { chromium, devices } from "playwright";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve("dist");
const OUT = path.resolve("tests/e2e/output");
fs.mkdirSync(OUT, { recursive: true });
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".wasm": "application/wasm", ".svg": "image/svg+xml" };
const server = http.createServer((req, res) => {
  const u = (req.url ?? "/").split("?")[0];
  const file = path.join(ROOT, u === "/" ? "index.html" : u);
  fs.readFile(file, (err, data) => (err ? res.writeHead(404).end() : (res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] ?? "application/octet-stream" }), res.end(data))));
}).listen(4324);
const BASE = "http://localhost:4324/";
const T = 300_000;
const results = [];
const check = (name, ok, detail = "") => {
  results.push(ok);
  console.log(`${ok ? "PASSOU" : "FALHOU"}  ${name}${detail ? `  (${detail})` : ""}`);
};
const browser = await chromium.launch();
const visible = (page, sel, timeout = T) => page.waitForSelector(`${sel}:not(.hidden)`, { timeout });

try {
  // ---------- computador ----------
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.setDefaultTimeout(120_000); // CI lento: clique e espera com folga
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(`${BASE}?test=1&quality=low`);
  await visible(page, "#title");
  check("tela de título aparece", true);
  await page.waitForFunction(() => window.__gco.ready(), null, { timeout: T });
  await page.waitForSelector('#title [data-act="play"]:not([disabled])', { timeout: T });
  check("botão Jogar libera quando os gráficos ficam prontos", true);
  await page.screenshot({ path: path.join(OUT, "20-titulo.png") });

  await page.click('#title [data-act="device"]');
  await visible(page, "#device");
  const report = await page.textContent("#device .report");
  check("relatório do aparelho", /Placa de vídeo/.test(report) && /Renderizador em uso: WebGL2/.test(report));
  await page.screenshot({ path: path.join(OUT, "21-aparelho.png") });
  await page.click('[data-act="close-device"]');

  await page.click('#title [data-act="settings"]');
  await visible(page, "#settings");
  await page.selectOption('[data-k="quality"]', "medium");
  await page.waitForFunction(() => window.__gco.stats().quality === "medium", null, { timeout: T });
  check("trocar qualidade nas configurações", true, "Baixo → Médio");
  await page.screenshot({ path: path.join(OUT, "22-configuracoes.png") });
  await page.click('[data-act="close-settings"]');

  await page.click('#title [data-act="play"]');
  await page.waitForFunction(() => window.__gco.state() === "playing", null, { timeout: T });
  await page.keyboard.press("KeyP");
  await page.waitForFunction(() => window.__gco.state() === "paused", null, { timeout: T });
  await visible(page, "#pause");
  await page.screenshot({ path: path.join(OUT, "23-pausa.png") });
  const hint = await page.evaluate(() => document.querySelector(".hint")?.textContent ?? "");
  check("dica do começo cita armas (K ou clique, botão direito, Q, R)", /K ou clique socar\/atirar/.test(hint) && /Q arma/.test(hint) && /R recarregar/.test(hint), hint.slice(0, 80));
  // tela de Controles: começa pelo teclado e explica armas, compras e falas
  await page.click('#pause [data-act="controls"]');
  await visible(page, "#controls");
  const ctl = await page.evaluate(() => {
    const secs = [...document.querySelectorAll("#controls section")];
    const text = document.querySelector("#controls").textContent;
    return { first: secs[0]?.dataset.dev, n: secs.length, text };
  });
  const need = ["trocar de arma", "mirar", "recarregar", "socar ou atirar", "R3", "LB / L1", "1 a 9", "passar para a próxima fala", "Desistir da missão", "Freio"];
  const missing = need.filter((t) => !ctl.text.includes(t));
  check("tela de Controles atualizada: teclado primeiro, com armas, controle, compras e falas", ctl.first === "teclado" && ctl.n >= 6 && missing.length === 0, missing.length ? `faltam: ${missing.join(", ")}` : `${ctl.n} seções`);
  await page.screenshot({ path: path.join(OUT, "23b-controles.png") });
  await page.click('[data-act="close-controls"]');
  await visible(page, "#pause");
  await page.waitForTimeout(500);
  await page.click('#pause [data-act="resume"]');
  await page.waitForFunction(() => window.__gco.state() === "playing", null, { timeout: T });
  check("pausar e continuar", true);
  // celular virando: a tela muda de tamanho e às vezes o aviso de "resize"
  // não vem (ou vem antes). Muda o canvas sem aviso e espera a imagem acompanhar.
  for (const [w, h] of [["40%", "100%"], ["100%", "45%"], ["100%", "100%"]]) {
    await page.evaluate(([a, b]) => Object.assign(document.getElementById("game").style, { width: a, height: b }), [w, h]);
    const fit = await page
      .waitForFunction(() => {
        const s = window.__gco.screen();
        return Math.abs(s.renderW / s.renderH - s.cssW / s.cssH) < 0.02;
      }, null, { timeout: 5000 })
      .then(() => true)
      .catch(() => false);
    const s = await page.evaluate(() => window.__gco.screen());
    check(`tela muda de tamanho sem aviso (${w} × ${h}): a imagem não fica achatada`, fit, `canvas ${s.cssW}×${s.cssH}, imagem ${s.renderW}×${s.renderH}`);
  }
  check("sem erros de página", errors.length === 0, errors.slice(0, 2).join(" | "));
  await page.close();

  // ---------- abertura em vídeo ----------
  const pi = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  pi.setDefaultTimeout(120_000); // CI lento: clique e espera com folga
  const introErrors = [];
  pi.on("pageerror", (e) => introErrors.push(e.message));
  await pi.goto(`${BASE}?test=1&intro=1&quality=low`);
  await pi.waitForSelector("#intro .gate", { timeout: T });
  await pi.screenshot({ path: path.join(OUT, "25-abertura-botao.png") });
  await pi.click("#intro .gate");
  // lê o arquivo no mesmo instante em que vê o vídeo tocando: no CI lento a abertura pode acabar
  // (e tirar o <video> da página) entre a espera e uma leitura separada
  const srcHandle = await pi.waitForFunction(() => {
    const v = document.querySelector("#intro video");
    return v && v.currentTime > 1.5 ? (v.currentSrc || "?").split("/").pop() : false;
  }, null, { timeout: T });
  const src = await srcHandle.jsonValue();
  check("abertura: vídeo toca depois do toque", true, src);
  await pi.screenshot({ path: path.join(OUT, "26-abertura-video.png") });
  await visible(pi, "#title");
  const logoOk = await pi.evaluate(() => {
    const img = document.querySelector("#title .logo-img");
    return !!img && img.complete && img.naturalWidth > 500 && !document.querySelector("#intro");
  });
  check("abertura termina e abre o título com o logo oficial", logoOk, introErrors.join(" | "));
  await pi.waitForFunction(() => window.__gco?.ready(), null, { timeout: T });
  await pi.screenshot({ path: path.join(OUT, "27-titulo-logo.png") });
  // os personagens podem terminar de carregar durante a abertura: vida, dinheiro e minimapa precisam aparecer mesmo assim
  await pi.waitForFunction(() => window.__gco.charactersReady(), null, { timeout: T });
  await pi.click('#title [data-act="play"]');
  await pi.waitForFunction(() => window.__gco.state() === "playing", null, { timeout: T });
  const vitals = await pi.evaluate(() => !document.querySelector(".status .vitals").classList.contains("hidden") && !document.querySelector(".minimap").classList.contains("hidden"));
  check("depois da abertura: vida, dinheiro, arma e minimapa aparecem no jogo", vitals);
  await pi.close();

  // ---------- teste de desempenho ----------
  const bench = await browser.newPage({ viewport: { width: 960, height: 540 } });
  bench.setDefaultTimeout(120_000); // CI lento: clique e espera com folga
  await bench.goto(`${BASE}?test=1&quality=low&benchmark=1`);
  // 25 s de jogo com passo de no máximo 0,1 s: sem placa de vídeo (~1 quadro/s)
  // passam ~250 quadros, uns 5 minutos; folga de 12 minutos
  await visible(bench, "#device", 720_000);
  const benchReport = await bench.textContent("#device .report");
  const fps = /média ([\d.]+) FPS/.exec(benchReport)?.[1];
  check("teste de desempenho gera relatório", !!fps, `média ${fps} FPS neste servidor sem GPU`);
  await bench.close();

  // ---------- celular emulado ----------
  const ctx = await browser.newContext({ ...devices["Pixel 7"] });
  const phone = await ctx.newPage();
  phone.setDefaultTimeout(120_000); // CI lento: clique e espera com folga
  await phone.goto(`${BASE}?test=1&autostart=1`);
  await phone.waitForFunction(() => window.__gco?.state() === "playing" && window.__gco.player().grounded, null, { timeout: T });
  await visible(phone, "#touch");
  const q = await phone.evaluate(() => window.__gco.stats().quality);
  check("celular: controles de toque visíveis e perfil Baixo automático", q === "low", `perfil ${q}`);
  const y0 = (await phone.evaluate(() => window.__gco.player())).y;
  const jumpBox = await phone.locator('.tbtn[data-a="jump"]').boundingBox();
  await phone.touchscreen.tap(jumpBox.x + jumpBox.width / 2, jumpBox.y + jumpBox.height / 2);
  await phone.waitForFunction((y) => window.__gco.player().y > y + 0.3, y0, { timeout: T });
  check("celular: botão Pular funciona", true);
  // analógico virtual: arrasta o dedo para cima na metade esquerda
  const p0 = await phone.evaluate(() => window.__gco.player());
  await phone.evaluate(() => {
    const zone = document.querySelector(".joy-zone");
    const r = zone.getBoundingClientRect();
    const x = r.left + r.width / 2;
    const y = r.top + r.height / 2;
    const ev = (type, dy) => new PointerEvent(type, { pointerId: 7, pointerType: "touch", clientX: x, clientY: y + dy, bubbles: true });
    zone.dispatchEvent(ev("pointerdown", 0));
    zone.dispatchEvent(ev("pointermove", -60));
  });
  await phone.waitForFunction((p) => Math.hypot(window.__gco.player().x - p.x, window.__gco.player().z - p.z) > 2, p0, { timeout: T });
  check("celular: analógico virtual move o personagem", true);
  await phone.screenshot({ path: path.join(OUT, "24-celular.png") });
  await ctx.close();

  // ---------- celular deitado: HUD sem sobreposição e imagem com resolução de verdade ----------
  const ctxL = await browser.newContext({ ...devices["Pixel 7 landscape"] });
  const land = await ctxL.newPage();
  land.setDefaultTimeout(120_000); // CI lento: clique e espera com folga
  await land.goto(`${BASE}?test=1&autostart=1`);
  await land.waitForFunction(() => window.__gco?.state() === "playing" && window.__gco.charactersReady(), null, { timeout: T });
  await land.waitForFunction(() => !document.querySelector(".status .vitals").classList.contains("hidden"), null, { timeout: T });
  const lay = await land.evaluate(() => {
    const r = (sel) => document.querySelector(sel).getBoundingClientRect();
    const boxes = { status: r(".status"), mapa: r(".minimap"), botoes: r(".tbtns"), pausa: r(".t-pause") };
    const hit = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
    const names = Object.keys(boxes);
    const overlaps = [];
    for (let i = 0; i < names.length; i++) for (let j = i + 1; j < names.length; j++) if (hit(boxes[names[i]], boxes[names[j]])) overlaps.push(`${names[i]}×${names[j]}`);
    const inside = Object.values(boxes).every((b) => b.top >= 0 && b.left >= 0 && b.bottom <= innerHeight && b.right <= innerWidth);
    const c = document.getElementById("game");
    return { overlaps, inside, ratio: c.width / innerWidth };
  });
  check("celular deitado: vida, minimapa, botões e pausa sem sobreposição e dentro da tela", lay.overlaps.length === 0 && lay.inside, lay.overlaps.join(", "));
  check("celular: imagem renderizada com mais de 1 pixel por ponto (não borra)", lay.ratio >= 1.1, `${lay.ratio.toFixed(2)} pixels por ponto`);
  // botões: apertar não tira nenhum do lugar; não se sobrepõem; todos dentro da tela
  const btns = await land.evaluate(async () => {
    const all = [...document.querySelectorAll("#touch .tbtns .tbtn")].filter((b) => getComputedStyle(b).display !== "none");
    const rect = (b) => { const r = b.getBoundingClientRect(); return { l: r.left, t: r.top, w: r.width, h: r.height, r: r.right, b: r.bottom }; };
    const before = all.map(rect);
    const moved = [];
    for (let i = 0; i < all.length; i++) {
      const b = all[i];
      const r = before[i];
      const ev = (type) => new PointerEvent(type, { pointerId: 40 + i, pointerType: "touch", clientX: r.l + r.w / 2, clientY: r.t + r.h / 2, bubbles: true, cancelable: true });
      b.dispatchEvent(ev("pointerdown"));
      await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)));
      const during = all.map(rect);
      b.dispatchEvent(ev("pointerup"));
      during.forEach((d, j) => {
        const o = before[j];
        if (Math.abs(d.l - o.l) > 0.5 || Math.abs(d.t - o.t) > 0.5 || Math.abs(d.w - o.w) > 0.5) moved.push(`${b.dataset.a}→${all[j].dataset.a}`);
      });
    }
    const overlaps = [];
    for (let i = 0; i < before.length; i++) for (let j = i + 1; j < before.length; j++) {
      const a = before[i], c = before[j];
      if (a.l < c.r && c.l < a.r && a.t < c.b && c.t < a.b) overlaps.push(`${all[i].dataset.a}×${all[j].dataset.a}`);
    }
    const inside = before.every((r) => r.l >= 0 && r.t >= 0 && r.r <= innerWidth && r.b <= innerHeight);
    const minSize = Math.min(...before.map((r) => Math.min(r.w, r.h)));
    return { n: all.length, moved, overlaps, inside, minSize };
  });
  check("celular: apertar um botão não mexe nenhum botão do lugar", btns.n >= 7 && btns.moved.length === 0, btns.moved.slice(0, 4).join(", ") || `${btns.n} botões`);
  check("celular: botões sem sobreposição, dentro da tela e com tamanho de dedo", btns.overlaps.length === 0 && btns.inside && btns.minSize >= 36, `${btns.overlaps.join(", ")} menor ${btns.minSize.toFixed(0)} px`);
  await land.screenshot({ path: path.join(OUT, "28-celular-deitado.png") });
  // tela de Controles no celular: começa pela seção Celular e cabe na tela (com rolagem)
  await land.click(".t-pause");
  await visible(land, "#pause");
  await land.click('#pause [data-act="controls"]');
  await visible(land, "#controls");
  const mctl = await land.evaluate(() => {
    const card = document.querySelector("#controls .card").getBoundingClientRect();
    const first = document.querySelector("#controls section")?.dataset.dev;
    return { first, inside: card.top >= 0 && card.bottom <= innerHeight + 1 && card.left >= 0 && card.right <= innerWidth + 1 };
  });
  check("celular: tela de Controles começa pela seção Celular e cabe na tela", mctl.first === "celular" && mctl.inside, `primeira: ${mctl.first}`);
  await land.screenshot({ path: path.join(OUT, "28b-celular-controles.png") });
  await ctxL.close();
} catch (err) {
  check("execução sem exceções", false, String(err).slice(0, 300));
} finally {
  await browser.close();
  server.close();
}
const failed = results.filter((r) => !r).length;
console.log(`\n${results.length - failed}/${results.length} verificações de interface passaram.`);
process.exit(failed ? 1 : 0);
