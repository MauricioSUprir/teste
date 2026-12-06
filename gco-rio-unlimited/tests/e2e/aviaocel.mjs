// Teste de ponta a ponta do avião no celular (v0.33.1): num celular deitado
// emulado (toque de verdade), dentro do jatinho aparecem os botões Subir e
// Descer, sem cobrir os outros e com tamanho de dedo; segurando Subir na
// cabeceira da pista o avião acelera, decola e sobe sem estolar; Descer abaixa
// o nariz; fora do avião os dois botões somem.
// Uso: npm run build && node tests/e2e/aviaocel.mjs
import { chromium, devices } from "playwright";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve("dist");
const OUT = path.resolve("tests/e2e/output");
const PORT = 4352;
fs.mkdirSync(OUT, { recursive: true });
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".wasm": "application/wasm", ".svg": "image/svg+xml" };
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
const ctx = await browser.newContext({ ...devices["Pixel 7 landscape"] });
const page = await ctx.newPage();
page.setDefaultTimeout(120_000);
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => {
  if (m.type() === "error" && !/getBoundingBoxRenderer|getOutlineRenderer/.test(m.text())) errors.push(m.text());
});
const until = (fn, arg, timeout = 180_000) => page.waitForFunction(fn, arg, { timeout, polling: 200 });
const ok = (p) => p.then(() => true, () => false);
const gco = (fn, arg) => page.evaluate(fn, arg);
const f2 = (n) => (typeof n === "number" ? n.toFixed(2) : String(n));
const jet = async () => (await gco(() => window.__gco.planes())).find((a) => a.model === "albatroz");
const desc = (a) => `v ${f2(a.speed)} m/s, alt ${f2(a.alt)} m, nariz ${f2(a.pitch)}, no chão ${a.onGround}${a.crashed ? `, batida: ${a.crashed}` : ""}`;
const STALL = 52; // Albatroz 7

// toque de verdade (o Chromium gera os pointer events de toque, como no aparelho)
const cdp = await ctx.newCDPSession(page);
const center = async (sel) => {
  const b = await page.locator(sel).boundingBox();
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
};
const touchDown = (p) => cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: p.x, y: p.y, id: 1 }] });
const touchUp = () => cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });

await page.goto(`http://localhost:${PORT}/?test=1&autostart=1&dynres=0&hora=10`);
await until(() => window.__gco?.state() === "playing" && window.__gco.cityReady() && window.__gco.charactersReady(), null, 400_000);
await gco(() => window.__gco.setHour(10.5));

// 1. a pé: Subir e Descer não aparecem
const shown = (sel) => gco((s) => { const el = document.querySelector(s); return !!el && getComputedStyle(el).display !== "none"; }, sel);
check("a pé, os botões Subir e Descer não aparecem", !(await shown(".t-climb")) && !(await shown(".t-dive")) && (await shown("#touch")));

// 2. no jatinho, na cabeceira oeste da pista 09
await gco(() => {
  window.__gco.enterPlane("albatroz");
  window.__gco.placePlane(-3350, 70, Math.PI / 2);
});
await ok(until(() => getComputedStyle(document.querySelector(".t-climb")).display !== "none", null, 60_000));
const lay = await gco(() => {
  const all = [...document.querySelectorAll("#touch .tbtns .tbtn, #touch .t-pause")].filter((b) => getComputedStyle(b).display !== "none");
  const r = all.map((b) => ({ a: b.dataset.a ?? "pausa", label: b.querySelector("span")?.textContent ?? "", ...b.getBoundingClientRect().toJSON() }));
  const hit = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
  const overlaps = [];
  for (let i = 0; i < r.length; i++) for (let j = i + 1; j < r.length; j++) if (hit(r[i], r[j])) overlaps.push(`${r[i].a}×${r[j].a}`);
  const inside = r.every((b) => b.top >= 0 && b.left >= 0 && b.bottom <= innerHeight && b.right <= innerWidth);
  const climb = r.find((b) => b.a === "climb");
  const dive = r.find((b) => b.a === "dive");
  return { names: r.map((b) => `${b.a}:${b.label}`), overlaps, inside, climb, dive };
});
check(
  "no avião, aparecem Subir e Descer, sem cobrir os outros botões, dentro da tela e com tamanho de dedo",
  !!lay.climb && !!lay.dive && lay.climb.label === "Subir" && lay.dive.label === "Descer" && lay.overlaps.length === 0 && lay.inside && Math.min(lay.climb.width, lay.dive.width) >= 44,
  `${lay.names.join(", ")}${lay.overlaps.length ? `; sobrepostos: ${lay.overlaps.join(", ")}` : ""}; Subir ${f2(lay.climb?.width)} px`,
);
await page.screenshot({ path: path.join(OUT, "aviaocel-1-botoes.png") });

// 3. segurando Subir: acelera, decola e sobe sem estolar
await gco((stall) => {
  window.__voo = { minAr: Infinity, estol: 0, desceu: 0, ultimo: null };
  window.__amostra = setInterval(() => {
    const a = window.__gco.planes().find((p) => p.model === "albatroz");
    const v = window.__voo;
    if (!a.onGround && a.alt > 3) {
      v.minAr = Math.min(v.minAr, a.speed);
      if (a.speed < stall * 0.97) v.estol++;
      if (v.ultimo !== null && a.alt < v.ultimo - 0.5) v.desceu++;
      v.ultimo = a.alt;
    }
  }, 100);
}, STALL);
await touchDown(await center(".t-climb"));
const pressed = await gco(() => document.querySelector(".t-climb").classList.contains("pressed"));
const tookOff = await ok(until(() => { const a = window.__gco.planes().find((p) => p.model === "albatroz"); return a.crashed || (!a.onGround && a.alt > 15); }, null, 900_000));
let j = await jet();
check("segurando Subir (toque): o jatinho acelera na pista e decola sozinho", pressed && tookOff && !j.crashed && !j.onGround, `${pressed ? "botão apertado" : "botão NÃO apertado"}; ${desc(j)}`);
await page.screenshot({ path: path.join(OUT, "aviaocel-2-decolou.png") });
const climbed = await ok(until(() => { const a = window.__gco.planes().find((p) => p.model === "albatroz"); return a.crashed || a.alt > 150; }, null, 900_000));
j = await jet();
const voo = await gco(() => window.__voo);
check(
  "continuando a segurar, sobe a mais de 150 m sem estolar e sem perder altura",
  climbed && !j.crashed && j.alt > 150 && voo.estol === 0 && voo.desceu === 0,
  `${desc(j)}; menor velocidade no ar ${f2(voo.minAr)} m/s (estol ${STALL}); amostras em estol ${voo.estol}, descendo ${voo.desceu}`,
);
await page.screenshot({ path: path.join(OUT, "aviaocel-3-subindo.png") });
await touchUp();
check("soltando Subir, o botão volta", !(await gco(() => document.querySelector(".t-climb").classList.contains("pressed"))));

// 4. Descer: o nariz desce
const p0 = (await jet()).pitch;
await touchDown(await center(".t-dive"));
const dove = await ok(until((p) => { const a = window.__gco.planes().find((q) => q.model === "albatroz"); return a.crashed || a.pitch < Math.min(p, 0) - 0.15; }, p0, 300_000));
await touchUp();
j = await jet();
check("segurando Descer, o nariz desce", dove && !j.crashed && j.pitch < Math.min(p0, 0) - 0.15, `nariz ${f2(p0)} → ${f2(j.pitch)}; ${desc(j)}`);

// 5. fora do avião (teste: força a saída) os botões somem
await gco(() => {
  clearInterval(window.__amostra);
  window.__gco.exitPlane(true);
});
const gone = await ok(until(() => getComputedStyle(document.querySelector(".t-climb")).display === "none" && getComputedStyle(document.querySelector(".t-dive")).display === "none", null, 60_000));
check("fora do avião, Subir e Descer somem", gone);

check("sem erros no console", errors.length === 0, errors.slice(0, 3).join(" | "));
const passed = results.filter((r) => r.ok).length;
console.log(`\n${passed}/${results.length} verificações do avião no celular passaram.`);
await browser.close();
server.close();
process.exit(passed === results.length ? 0 : 1);
