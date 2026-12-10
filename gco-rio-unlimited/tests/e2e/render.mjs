// Teste do vigia da imagem (a cena 3D vazia no iPhone, com a interface
// funcionando). Roda como no celular: sem guardar o quadro desenhado
// (?pdb=0), então uma imagem que não foi desenhada aparece vazia na leitura.
// 1. jogo normal: o vigia confere a imagem e não mexe em nada;
// 2. erro numa parte do jogo a cada quadro: a cena continua desenhando, o erro
//    aparece na tela e vai para o relatório;
// 3. efeito de imagem que não compila na placa de vídeo: o plano B passa para
//    os efeitos simples, a imagem volta e a escolha fica guardada;
// 4. nada desenha: depois de tentar tudo, aparece o aviso com o relatório.
// Uso: npm run build && node tests/e2e/render.mjs
import { chromium, devices } from "playwright";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve("dist");
const PORT = 4336;
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".wasm": "application/wasm", ".svg": "image/svg+xml", ".mp4": "video/mp4", ".webm": "video/webm", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".glb": "model/gltf-binary", ".ktx2": "image/ktx2", ".json": "application/json" };
const server = http.createServer((req, res) => {
  const url = decodeURIComponent((req.url ?? "/").split("?")[0]);
  const file = path.join(ROOT, url === "/" ? "index.html" : url);
  if (!file.startsWith(ROOT)) return res.writeHead(403).end();
  fs.readFile(file, (err, data) => (err ? res.writeHead(404).end() : (res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] ?? "application/octet-stream" }), res.end(data))));
});
await new Promise((r) => server.listen(PORT, r));
const BASE = `http://localhost:${PORT}/`;
const OUT = "tests/e2e/output";
fs.mkdirSync(OUT, { recursive: true });
const results = [];
const check = (name, ok, detail = "") => {
  results.push(ok);
  console.log(`${ok ? "PASSOU" : "FALHOU"}  ${name}${detail ? `  (${detail})` : ""}`);
};
const browser = await chromium.launch();
const T = 600_000;

async function open(query) {
  const ctx = await browser.newContext({ ...devices["iPhone 13 landscape"] });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(`${BASE}?test=1&autostart=1&pdb=0&dynres=0&${query}`);
  await page.waitForFunction(() => window.__gco?.state() === "playing", null, { timeout: T });
  return { ctx, page, errors };
}
const wd = (page) => page.evaluate(() => window.__gco.watchdog());
// As capturas são só para conferir a olho: sem placa de vídeo (CI) e com a
// cena pesada, um quadro pode passar de 30 s; a captura não derruba o teste.
const shot = (page, name) =>
  page.screenshot({ path: `${OUT}/${name}`, timeout: 120_000 }).catch((e) => console.log(`(captura ${name} não saiu: ${e.message.split("\n")[0]})`));

try {
  // ---------- 1 e 2. jogo normal; depois um erro a cada quadro
  {
    const { ctx, page, errors } = await open("quality=medium");
    await page.waitForFunction(() => { const w = window.__gco.watchdog(); return !w.watching || w.tried.length > 0; }, null, { timeout: T });
    const w = await wd(page);
    const blank = await page.evaluate(() => window.__gco.frameBlank());
    check("jogo normal: o vigia leu a imagem e não mexeu em nada", w.samples > 0 && w.blankSamples === 0 && w.tried.length === 0 && !blank, `${w.samples} leituras, ${w.blankSamples} vazias, ${w.setup}`);
    const errs0 = await page.evaluate(() => window.__gco.errors());
    check("jogo normal: nenhum erro registrado", errs0.length === 0 && errors.length === 0, [...errs0, ...errors].slice(0, 2).join(" | "));

    await page.evaluate(() => window.__gco.failUpdate(true));
    const f0 = await page.evaluate(() => window.__gco.scene().getFrameId());
    // o aviso fica 9 s na tela; sem placa de vídeo (CI) 5 quadros podem levar mais que isso,
    // então o aviso é lido assim que aparece (pelo relógio, não por quadro)
    const toast = await page
      .waitForFunction(() => document.querySelector(".toast:not(.hidden)")?.textContent?.includes("Aviso técnico") && document.querySelector(".toast").textContent, null, { timeout: 60_000, polling: 100 })
      .then((h) => h.jsonValue(), () => "");
    await shot(page, "imagem-erro-na-tela.png");
    await page.waitForFunction((f) => window.__gco.scene().getFrameId() > f + 5, f0, { timeout: T });
    const stillDrawing = !(await page.evaluate(() => window.__gco.frameBlank()));
    const errs = await page.evaluate(() => window.__gco.errors());
    await page.evaluate(() => window.__gco.failUpdate(false));
    const counted = /falha de teste.*\(×\d+\)/.test(errs.join("\n"));
    check(
      "erro a cada quadro: a cena continua desenhando e o erro aparece uma vez na tela",
      stillDrawing && counted && /Aviso técnico \(atualização do jogo\)/.test(toast) && errors.filter((e) => /falha de teste/.test(e)).length === 1,
      `${errs[0]?.slice(0, 90) ?? "nenhum erro"} | aviso: ${toast.slice(0, 60)}`,
    );
    await ctx.close();
  }

  // ---------- 3 e 4. efeito que não compila; depois nada desenha
  {
    const { ctx, page, errors } = await open("quality=medium");
    await page.waitForFunction(() => !window.__gco.watchdog().watching, null, { timeout: T });
    await page.evaluate(() => window.__gco.breakRender("bloom"));
    const t0 = Date.now();
    await page.waitForFunction(() => window.__gco.watchdog().notes.some((n) => n.startsWith("a imagem voltou")) || window.__gco.watchdog().gaveUp, null, { timeout: T });
    const secs = ((Date.now() - t0) / 1000).toFixed(0);
    const w = await wd(page);
    const blank = await page.evaluate(() => window.__gco.frameBlank());
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("gco.settings") ?? "{}").postFx);
    const errs = await page.evaluate(() => window.__gco.errors());
    const toast = await page.evaluate(() => document.querySelector(".toast:not(.hidden)")?.textContent ?? "");
    await shot(page, "imagem-plano-b.png");
    check("efeito que não compila: o erro do motor gráfico fica registrado", errs.some((e) => /^motor gráfico:/.test(e)), errs.find((e) => /motor/.test(e))?.slice(0, 100) ?? "nenhum");
    check(
      "plano B: passa para os efeitos simples, a imagem volta e a escolha fica guardada",
      w.tried.length === 1 && /simples/.test(w.tried[0]) && !blank && saved === "simples" && !w.gaveUp,
      `${secs} s; tentado: ${w.tried.join(" | ")}; guardado: ${saved}; aviso: ${toast.slice(0, 70)}`,
    );

    await page.evaluate(() => window.__gco.breakRender("tudo"));
    const shown = await page.waitForFunction(() => !document.querySelector("#render-fail").classList.contains("hidden"), null, { timeout: T }).then(() => true, () => false);
    const w2 = await wd(page);
    const rep = await page.evaluate(() => document.querySelector("#render-fail .report")?.textContent ?? "");
    await shot(page, "imagem-nada-aparece.png");
    check(
      "nada desenha: tenta o resto do plano B e mostra o aviso com o relatório",
      shown && w2.gaveUp && /Vigia da imagem: a imagem não apareceu/.test(rep) && /Erro: motor gráfico/.test(rep),
      `tentado: ${w2.tried.join(" | ")}`,
    );
    const pageErrs = errors.filter((e) => !/falha de teste/.test(e));
    check("sem erros de página (fora os simulados)", pageErrs.length === 0, pageErrs.slice(0, 2).join(" | "));
    await ctx.close();
  }
} catch (e) {
  check("execução sem exceção", false, String(e).slice(0, 300));
} finally {
  await browser.close();
  server.close();
}
const failed = results.filter((r) => !r).length;
console.log(`\n${results.length - failed}/${results.length} verificações do vigia da imagem passaram.`);
process.exit(failed ? 1 : 0);
