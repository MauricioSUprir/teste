// Fotos de antes e depois do passe visual (v0.29.0), sempre nos mesmos pontos e horas.
// Não é teste de aprovação: tira as fotos e anota triângulos e chamadas de desenho de cada uma.
// Uso: npm run build && GCO_OUT=pasta node tests/e2e/visual-screens.mjs
// Variáveis: GCO_DIST (padrão dist), GCO_QUALITY (padrão high), GCO_ONLY (nomes separados por vírgula),
// GCO_AB=1 (tira também a mesma foto sem a sujeira dos materiais; GCO_AB=brilho: sem o brilho dos postes).
import { chromium } from "playwright";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(process.env.GCO_DIST ?? "dist");
const OUT = path.resolve(process.env.GCO_OUT ?? "tests/e2e/output/visual");
fs.mkdirSync(OUT, { recursive: true });
const PORT = Number(process.env.GCO_PORT ?? 4371);
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".wasm": "application/wasm", ".svg": "image/svg+xml", ".webp": "image/webp", ".glb": "model/gltf-binary", ".json": "application/json", ".woff2": "font/woff2", ".png": "image/png", ".jpg": "image/jpeg", ".ktx2": "image/ktx2", ".mp4": "video/mp4", ".webm": "video/webm" };
const server = http
  .createServer((req, res) => {
    const u = decodeURIComponent((req.url ?? "/").split("?")[0]);
    const file = path.join(ROOT, u === "/" ? "index.html" : u);
    fs.readFile(file, (err, data) => (err ? res.writeHead(404).end() : (res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] ?? "application/octet-stream" }), res.end(data))));
  })
  .listen(PORT);

// [nome, câmera [x, altura sobre o chão, z], alvo [x, altura sobre o chão, z], hora, clima, abs (alturas absolutas)]
const SHOTS = [
  ["01-calcadao", [-30, 1.7, 4], [40, 6, 8], 9.5, "limpo"],
  ["02-avenida", [-58, 1.7, 34], [20, 8, 22], 10, "limpo"],
  ["03-rua-comercial", [-110, 1.7, 196.5], [40, 7, 199], 10.5, "limpo"],
  ["04-encosta", [-160, 1.7, 334], [-20, 8, 337], 16.8, "limpo"],
  ["05-cais-velho", [-1056, 1.7, 110], [-1060, 6, 260], 15, "limpo"],
  ["06-centro-antigo", [1058, 1.7, 60], [1060, 8, 180], 11, "limpo"],
  ["07-industria", [-1290, 1.7, 476], [-1100, 6, 470], 14, "limpo"],
  ["08-vila-aurora", [-480, 1.7, 586], [-300, 6, 580], 9, "limpo"],
  ["09-favela-do-alto", [-468, 52, 214], [-330, 8, 222], 16, "limpo", true],
  ["10-bairro-noite", [-60, 2.2, 268], [60, 8, 274], 19.8, "limpo"],
  ["11-orla-noite", [-40, 2.5, -22], [60, 12, 32], 19.6, "limpo"],
  ["12-centro-chuva-noite", [1058, 1.7, 60], [1060, 8, 180], 21, "chuva"],
  ["13-avenida-noite", [-58, 1.7, 34], [20, 8, 22], 21.5, "limpo"],
  ["14-favela-noite", [-468, 52, 214], [-330, 8, 222], 22, "limpo", true],
];
const only = process.env.GCO_ONLY?.split(",").filter(Boolean);
// GCO_AB=1 ou "sujeira": sem a sujeira; GCO_AB=brilho: sem o halo e o facho dos postes; "sujeira,brilho": as duas
const AB_KINDS = { sujeira: { fn: "grime", label: "sujeira" }, brilho: { fn: "glows", label: "brilho" } };
const AB = (process.env.GCO_AB ?? "").split(",").filter(Boolean).map((k) => AB_KINDS[k] ?? AB_KINDS.sujeira);

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
const errors = [];
page.on("pageerror", (e) => (errors.push(e.message), console.log("ERRO:", e.message)));
page.on("console", (m) => m.type() === "error" && (errors.push(m.text()), console.log("console:", m.text())));
await page.goto(`http://localhost:${PORT}/?test=1&autostart=1&dynres=0&quality=${process.env.GCO_QUALITY ?? "high"}`, { waitUntil: "commit", timeout: 300_000 });
// o SwiftShader demora vários minutos para abrir o jogo no perfil Alto: mostra o andamento
const t0 = Date.now();
const progress = setInterval(async () => {
  const st = await page.evaluate(() => ({ state: window.__gco?.state?.(), ready: window.__gco?.cityReady?.(), load: document.querySelector(".loading, #loading, .carregando")?.textContent?.slice(0, 80) })).catch((e) => ({ erro: e.message.slice(0, 80) }));
  console.log(`carregando ${Math.round((Date.now() - t0) / 1000)} s`, JSON.stringify(st));
}, 30_000);
await page.waitForFunction(() => window.__gco?.state() === "playing" && window.__gco.cityReady(), null, { timeout: 1_800_000, polling: 1000 });
clearInterval(progress);
console.log(`abriu em ${Math.round((Date.now() - t0) / 1000)} s`);
await page.evaluate(() => document.querySelector(".hint")?.classList.add("hidden"));

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
// espera o jogo voltar a desenhar liso depois de trocar de lugar ou de hora (SwiftShader trava uns segundos)
// No perfil Alto cada quadro pode levar mais de 0,5 s no SwiftShader: além de
// "liso", aceita o tempo de quadro estável (duas medidas parecidas) e desiste em 90 s.
const settle = async () => {
  const t = Date.now();
  let last = Infinity;
  for (let i = 0; i < 240 && Date.now() - t < 90_000; i++) {
    const ms = await page.evaluate(() => new Promise((res) => { const s = performance.now(); let n = 0; const f = () => (++n >= 5 ? res((performance.now() - s) / 5) : requestAnimationFrame(f)); requestAnimationFrame(f); }));
    if (ms < 500 || Math.abs(ms - last) < last * 0.15) return ms;
    last = ms;
    await wait(500);
  }
  return last;
};
const report = [];
for (const [name, cam, tgt, hour, weather, abs] of SHOTS) {
  if (only && !only.includes(name)) continue;
  await page.evaluate(([c, h, w]) => {
    const g = window.__gco;
    g.teleport(c[0], c[2], 0);
    g.setHour(h);
    g.setWeather(w);
  }, [cam, hour, weather]);
  await wait(800);
  const pos = await page.evaluate(([c, t, a]) => {
    const g = window.__gco;
    const y = (p) => (a ? p[1] : g.region(p[0], p[2]).ground + p[1]);
    const cp = [c[0], y(c), c[2]];
    const tp = [t[0], y(t), t[2]];
    g.photo(cp, tp, true);
    return { cp, tp };
  }, [cam, tgt, abs]);
  await wait(3000);
  const frameMs = await settle();
  await wait(Number(process.env.GCO_WAIT ?? 2500));
  await page.screenshot({ path: path.join(OUT, `${name}.jpg`), quality: 86, timeout: 300_000 });
  for (const ab of AB) {
    // a mesma foto sem o efeito (comparação no mesmo jogo): sujeira dos materiais ou brilho dos postes
    await page.evaluate((k) => window.__gco[k](false), ab.fn);
    await wait(1500);
    await page.screenshot({ path: path.join(OUT, `${name}-sem-${ab.label}.jpg`), quality: 86, timeout: 300_000 });
    await page.evaluate((k) => window.__gco[k](true), ab.fn);
  }
  const rs = await page.evaluate(() => window.__gco.renderStats());
  report.push({ name, ...pos, hour, weather, frameMs, ...rs });
  console.log("captura:", name, JSON.stringify(rs));
}
await page.evaluate(() => window.__gco.photo(null));
fs.writeFileSync(path.join(OUT, "relatorio.json"), JSON.stringify({ errors, report }, null, 1));
console.log(errors.length ? `erros: ${errors.length}` : "sem erros no console");
await browser.close();
server.close();
