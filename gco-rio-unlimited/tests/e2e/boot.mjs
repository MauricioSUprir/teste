// Teste da partida do jogo no celular: nada de tela preta muda. O servidor
// daqui simula os problemas: arquivo do jogo que não chega (uma vez ou
// sempre, como depois de uma atualização do site), vídeo de abertura travado,
// placa de vídeo desligada pelo aparelho e navegador sem WebGL.
// Uso: npm run build && node tests/e2e/boot.mjs
import { chromium, devices } from "playwright";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve("dist");
const PORT = 4335;
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".wasm": "application/wasm", ".svg": "image/svg+xml", ".mp4": "video/mp4", ".webm": "video/webm" };
// o que o servidor faz de errado em cada cenário
const mode = { entry404: 0, stallVideo: false };
const held = [];
const server = http.createServer((req, res) => {
  const url = decodeURIComponent((req.url ?? "/").split("?")[0]);
  if (/^\/assets\/index-[\w-]+\.js$/.test(url) && mode.entry404 > 0) {
    mode.entry404--;
    return res.writeHead(404).end();
  }
  if (mode.stallVideo && /^\/intro\/.*\.(mp4|webm)$/.test(url)) return void held.push(res); // nunca responde
  const file = path.join(ROOT, url === "/" ? "index.html" : url);
  if (!file.startsWith(ROOT)) return res.writeHead(403).end();
  fs.readFile(file, (err, data) => (err ? res.writeHead(404).end() : (res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] ?? "application/octet-stream" }), res.end(data))));
});
await new Promise((r) => server.listen(PORT, r));
const BASE = `http://localhost:${PORT}/`;
const results = [];
const check = (name, ok, detail = "") => {
  results.push(ok);
  console.log(`${ok ? "PASSOU" : "FALHOU"}  ${name}${detail ? `  (${detail})` : ""}`);
};
const visible = (page, sel) => page.evaluate((s) => { const e = document.querySelector(s); return !!e && !e.classList.contains("hidden") && !e.hidden && getComputedStyle(e).display !== "none"; }, sel);
const browser = await chromium.launch();
const phone = () => browser.newContext({ ...devices["Pixel 7"] });

try {
  // ---------- 1. normal: a tela de partida some quando o jogo começa
  {
    const ctx = await phone();
    const page = await ctx.newPage();
    // a tela de partida está no próprio HTML: aparece antes de qualquer arquivo do jogo
    const html = await (await fetch(BASE)).text();
    await page.goto(BASE);
    await page.waitForFunction(() => /Toque para entrar/.test(document.body.innerText), null, { timeout: 120_000 });
    check("tela de partida aparece na hora e some quando o jogo começa", /id="boot"[^>]*>.*Carregando/.test(html) && !(await visible(page, "#boot")));
    await ctx.close();
  }

  // ---------- 2. arquivo do jogo não chega uma vez (site atualizado): tenta de novo sozinho
  {
    mode.entry404 = 1;
    const ctx = await phone();
    const page = await ctx.newPage();
    await page.goto(BASE);
    const ok = await page.waitForFunction(() => /Toque para entrar/.test(document.body.innerText), null, { timeout: 120_000 }).then(() => true, () => false);
    check("arquivo que falhou uma vez: recarrega sozinho com a versão nova", ok && /[?&]r=/.test(page.url()), page.url().replace(BASE, "/"));
    await ctx.close();
  }

  // ---------- 3. arquivo nunca chega: explica e oferece tentar de novo (sem recarregar sem parar)
  {
    mode.entry404 = 99;
    const ctx = await phone();
    const page = await ctx.newPage();
    await page.goto(BASE);
    await page.waitForFunction(() => /Não foi possível baixar/.test(document.querySelector("#boot")?.innerText ?? ""), null, { timeout: 60_000 }).catch(() => null);
    const txt = await page.evaluate(() => document.querySelector("#boot .msg")?.textContent ?? "");
    const btn = await visible(page, "#boot button");
    check("arquivo que nunca chega: mensagem e botão Tentar de novo", /Não foi possível baixar/.test(txt) && btn, txt);
    await page.screenshot({ path: "tests/e2e/output/partida-erro.png" });
    mode.entry404 = 0;
    await ctx.close();
  }

  // ---------- 4. vídeo de abertura travado: pula sozinho e mostra o carregamento
  {
    mode.stallVideo = true;
    const ctx = await phone();
    const page = await ctx.newPage();
    await page.goto(BASE);
    await page.waitForFunction(() => /Toque para entrar/.test(document.body.innerText), null, { timeout: 120_000 });
    const vp = page.viewportSize();
    await page.touchscreen.tap(vp.width / 2, vp.height / 2);
    const t0 = Date.now();
    const closed = await page.waitForFunction(() => !document.querySelector("#intro"), null, { timeout: 40_000 }).then(() => true, () => false);
    const secs = (Date.now() - t0) / 1000;
    const next = (await visible(page, "#loading")) || (await visible(page, "#title"));
    check("vídeo travado: a abertura é pulada e volta o carregamento ou o título", closed && next && secs >= 7, `${secs.toFixed(0)} s`);
    mode.stallVideo = false;
    for (const r of held.splice(0)) r.destroy();
    await ctx.close();
  }

  // ---------- 5. placa de vídeo desligada pelo aparelho: aviso; some se voltar; recarregar no Baixo
  {
    const ctx = await phone();
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(`${BASE}?test=1&autostart=1&quality=medium`);
    await page.waitForFunction(() => window.__gco?.state() === "playing", null, { timeout: 300_000 });
    await page.evaluate(() => {
      window.__lose = window.__gco.scene().getEngine()._gl.getExtension("WEBGL_lose_context");
      window.__lose.loseContext();
    });
    const shown = await page.waitForFunction(() => !document.querySelector("#gpu-lost").classList.contains("hidden"), null, { timeout: 15_000 }).then(() => true, () => false);
    await page.screenshot({ path: "tests/e2e/output/partida-gpu.png" });
    check("placa de vídeo desligada: aviso na tela", shown);
    await page.evaluate(() => window.__lose.restoreContext());
    const gone = await page.waitForFunction(() => document.querySelector("#gpu-lost").classList.contains("hidden"), null, { timeout: 60_000 }).then(() => true, () => false);
    const f0 = await page.evaluate(() => window.__gco.scene().getFrameId());
    await page.waitForTimeout(5000);
    const f1 = await page.evaluate(() => window.__gco.scene().getFrameId());
    check("placa de vídeo volta: aviso some e o jogo volta a desenhar", gone && f1 > f0 && errors.length === 0, `${f1 - f0} quadros depois de voltar${errors.length ? `, erro: ${errors[0].slice(0, 120)}` : ""}`);
    // de novo, agora escolhendo recarregar no Baixo
    await page.evaluate(() => window.__gco.scene().getEngine()._gl.getExtension("WEBGL_lose_context").loseContext());
    await page.waitForFunction(() => !document.querySelector("#gpu-lost").classList.contains("hidden"), null, { timeout: 15_000 });
    await Promise.all([page.waitForURL(/[?&]r=/, { timeout: 30_000 }), page.tap("#gpu-lost [data-act=reload-low]")]);
    const q = await page.evaluate(() => JSON.parse(localStorage.getItem("gco.settings") ?? "{}").quality);
    check("Recarregar no Baixo: recarrega e guarda a qualidade Baixa", q === "low", `qualidade guardada: ${q}`);
    await ctx.close();
  }

  // ---------- 7. página que caiu (falta de memória no Ultra): a próxima abre mais leve e avisa
  {
    const ctx = await phone();
    const page = await ctx.newPage();
    const title = () => page.waitForFunction(() => window.__gco && !document.querySelector("#title").classList.contains("hidden"), null, { timeout: 300_000 });
    const notice = () => page.evaluate(() => { const e = document.querySelector("#title .aviso"); return e && !e.classList.contains("hidden") ? e.textContent : null; });
    const stored = (k) => page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? "null"), k);
    // como se a última vez tivesse caído no Ultra (sessão aberta, sem fechar)
    await page.goto(`${BASE}nada`);
    await page.evaluate(() => {
      localStorage.setItem("gco.settings", JSON.stringify({ version: 1, quality: "ultra" }));
      localStorage.setItem("gco.sessao", JSON.stringify({ open: true, level: "ultra", postFx: "completo" }));
    });
    await page.goto(`${BASE}?test=1&guarda=1&intro=0`);
    await title();
    const msg = await notice();
    const q = (await stored("gco.settings"))?.quality;
    const mark = await stored("gco.sessao");
    await page.screenshot({ path: "tests/e2e/output/partida-caiu.png" });
    check("caiu no Ultra: abre na qualidade automática e avisa na tela de início", q === "auto" && /fechou sozinho/.test(msg ?? "") && /Ultra/.test(msg ?? ""), `qualidade ${q}; aviso: ${msg}`);
    check("sessão marcada como aberta com o nível em uso", mark?.open === true && mark?.level !== "ultra", JSON.stringify(mark));
    // recarregar do jeito normal não conta como queda; Ultra no celular fica com as sombras do Alto
    await page.goto(`${BASE}?test=1&guarda=1&intro=0&quality=ultra`);
    await title();
    const msg2 = await notice();
    const sh = await page.evaluate(() => {
      const sg = window.__gco.scene().lights.flatMap((l) => [...(l.getShadowGenerators?.()?.values() ?? [])]).find(Boolean);
      return sg ? { size: sg.getShadowMap().getSize().width, cascades: sg.numCascades } : null;
    });
    check("recarregar normal não conta como queda", msg2 === null, `aviso: ${msg2}`);
    check("Ultra no celular: sombras no máximo do Alto (2048, 3 cascatas)", sh?.size === 2048 && sh?.cascades === 3, JSON.stringify(sh));
    // modo seguro pelo endereço
    await page.goto(`${BASE}?seguro=1&test=1&guarda=1&intro=0`);
    await title();
    const msg3 = await notice();
    const q3 = (await stored("gco.settings"))?.quality;
    check("?seguro=1: qualidade Baixa guardada e aviso na tela de início", q3 === "low" && /Modo seguro/.test(msg3 ?? ""), `qualidade ${q3}; aviso: ${msg3}`);
    await ctx.close();
  }

  // ---------- 6. navegador sem WebGL: explica em vez de ficar preto
  {
    const nogl = await chromium.launch({ args: ["--disable-webgl", "--disable-webgl2", "--disable-3d-apis"] });
    const ctx = await nogl.newContext({ ...devices["Pixel 7"] });
    const page = await ctx.newPage();
    await page.goto(`${BASE}?intro=0`);
    const fatal = await page.waitForFunction(() => !document.querySelector("#fatal")?.classList.contains("hidden") || !document.querySelector("#boot")?.classList.contains("hidden") && /navegador|começar/.test(document.querySelector("#boot").innerText), null, { timeout: 60_000 }).then(() => true, () => false);
    const txt = await page.evaluate(() => (document.querySelector("#fatal:not(.hidden)") ?? document.querySelector("#boot"))?.innerText.split("\n").slice(0, 2).join(" / "));
    const retry = (await visible(page, "#fatal [data-act=retry]")) || (await visible(page, "#boot button"));
    check("sem WebGL: mensagem de erro e botão Tentar de novo", fatal && retry, txt);
    await page.screenshot({ path: "tests/e2e/output/partida-sem-webgl.png" });
    await nogl.close();
  }
} catch (e) {
  check("execução sem exceção", false, String(e).slice(0, 300));
} finally {
  for (const r of held) r.destroy();
  await browser.close();
  server.close();
}
const failed = results.filter((r) => !r).length;
console.log(`\n${results.length - failed}/${results.length} verificações da partida passaram.`);
process.exit(failed ? 1 : 0);
