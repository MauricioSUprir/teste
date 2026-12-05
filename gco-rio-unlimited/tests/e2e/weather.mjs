// Teste do realismo (Etapa 3): relógio andando, clima (chuva, chão molhado,
// aderência dos pneus, tempestade com raio), faróis à noite, reflexos em tela
// e luzes da cidade (postes e vitrines com luz de verdade à noite).
// Uso: npm run build && node tests/e2e/weather.mjs
import { chromium } from "playwright";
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
}).listen(4333);
const BASE = "http://localhost:4333/";
const T = 400_000;
const results = [];
const check = (name, ok, detail = "") => {
  results.push(ok);
  console.log(`${ok ? "PASSOU" : "FALHOU"}  ${name}${detail ? `  (${detail})` : ""}`);
};
const browser = await chromium.launch();

async function open(query) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.setDefaultTimeout(120_000); // CI lento: clique e espera com folga
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  // erro de compilação de shader aparece no console (não derruba a página)
  page.on("console", (m) => m.type() === "error" && /shader|compile|Unable to/i.test(m.text()) && errors.push(m.text().slice(0, 200)));
  await page.goto(`${BASE}?test=1&autostart=1&cidade=0&${query}`);
  await page.waitForFunction(() => window.__gco?.state() === "playing", null, { timeout: T });
  return { page, errors };
}

try {
  // ---------- relógio e clima (qualidade média: tem farol, não tem reflexo em tela) ----------
  const { page, errors } = await open("quality=medium&relogio=1&clima=chuva");
  const h0 = await page.evaluate(() => window.__gco.clock());
  await page.waitForTimeout(4000);
  const h1 = await page.evaluate(() => window.__gco.clock());
  // dia de 24 min: 1 s real = 1 min de jogo (o teste tolera quedas de quadro)
  check("relógio anda sozinho", h1 > h0 && h1 - h0 < 0.2, `${h0.toFixed(3)} → ${h1.toFixed(3)} h`);
  const hud = await page.evaluate(() => document.querySelector(".status .clock")?.textContent ?? "");
  check("relógio e clima no HUD", /^\d\d:\d\d/.test(hud) && /chuva/i.test(hud), hud);

  let w = await page.evaluate(() => window.__gco.weather());
  check("pedido pela URL: chuva com chão molhado", w.kind === "chuva" && w.rain > 0.5 && w.wet === 1, `chuva ${w.rain}, molhado ${w.wet}`);
  check("pneus aderem menos no molhado", w.grip < 0.8, `aderência ${w.grip.toFixed(2)}`);
  const rainOn = await page.evaluate(() => window.__gco.scene().getMeshByName("chuva")?.isEnabled() ?? false);
  check("gotas de chuva desenhadas", rainOn);
  const plugins = await page.evaluate(() =>
    window.__gco.scene().materials.filter((m) => ["GcoMolhado", "GcoVento", "GcoOndas"].some((n) => m.pluginManager?.getPlugin?.(n))).length,
  );
  check("materiais com molhado, vento e ondas", plugins >= 20, `${plugins} materiais`);
  await page.screenshot({ path: path.join(OUT, "70-clima-chuva.png") });

  await page.evaluate(() => window.__gco.setWeather("limpo", true));
  await page.waitForTimeout(500);
  w = await page.evaluate(() => window.__gco.weather());
  const rainOff = await page.evaluate(() => !window.__gco.scene().getMeshByName("chuva")?.isEnabled());
  check("céu limpo: seco, aderência normal, sem gotas", w.wet === 0 && w.grip === 1 && rainOff);

  await page.evaluate(() => window.__gco.setWeather("tempestade", true));
  const before = await page.evaluate(() => window.__gco.env().hemi.intensity);
  // o traço do raio dura 0,28 s de jogo: mede no 1º quadro desenhado depois
  // dele (o passo de um quadro é no máximo 0,1 s), e não depois de um tempo
  // real qualquer, que numa máquina rápida já passa da vida do raio
  const { after, bolt } = await page.evaluate(
    () =>
      new Promise((res) => {
        const sc = window.__gco.scene();
        window.__gco.strike();
        const read = () => ({ after: window.__gco.env().hemi.intensity, bolt: !!sc.meshes.find((m) => m.name === "raio" && !m.isDisposed()) });
        sc.onAfterRenderObservable.addOnce(() => res(read()));
        setTimeout(() => res(read()), 60_000);
      }),
  );
  check("raio clareia a cena", after > before + 0.3, `${before.toFixed(2)} → ${after.toFixed(2)}`);
  check("raio desenhado no céu", bolt);

  // faróis: de dia apagados; à noite acendem e iluminam a rua
  await page.evaluate(() => {
    window.__gco.setWeather("limpo", true);
    window.__gco.setHour(13);
    window.__gco.teleport(-120, 27.5, Math.PI / 2);
    window.__gco.spawnCar(1, 4, true);
  });
  await page.waitForTimeout(1500);
  const dayLight = await page.evaluate(() => window.__gco.headlight()?.intensity ?? -1);
  await page.evaluate(() => window.__gco.setHour(21.5));
  await page.waitForTimeout(1500);
  const nightLight = await page.evaluate(() => window.__gco.headlight());
  check("farol apagado de dia, aceso à noite", dayLight === 0 && (nightLight?.intensity ?? 0) > 0, `dia ${dayLight}, noite ${nightLight?.intensity}`);
  const midLights = await page.evaluate(() => window.__gco.cityLights());
  check("luzes da cidade no médio: de verdade, dentro do orçamento", midLights.real && midLights.active > 0 && midLights.active <= 32, JSON.stringify(midLights));
  await page.screenshot({ path: path.join(OUT, "71-farol-noite.png") });
  await page.evaluate(() => window.__gco.exitCar());
  await page.waitForTimeout(500);
  check("farol apaga ao sair do carro", (await page.evaluate(() => window.__gco.headlight()?.intensity)) === 0);
  check("sem erros de página (média)", errors.length === 0, errors.slice(0, 2).join(" | "));
  await page.close();

  // ---------- reflexos em tela (só no alto) ----------
  const hi = await open("quality=high&clima=chuva");
  const r1 = await hi.page.evaluate(() => window.__gco.weather().reflections);
  await hi.page.evaluate(() => {
    window.__gco.setHour(17.5);
    window.__gco.photo([-60, 1.7, 30], [-30, 0, 34]);
  });
  await hi.page.waitForTimeout(3000);
  await hi.page.screenshot({ path: path.join(OUT, "72-reflexo-chuva.png"), timeout: 180_000 });
  await hi.page.evaluate(() => window.__gco.setWeather("limpo", true));
  const r2 = await hi.page.evaluate(() => window.__gco.weather().reflections);
  check("reflexos ligam com chão molhado e desligam no seco", r1 === true && r2 === false);

  // ---------- luzes da cidade (alto) ----------
  const effects = () => hi.page.evaluate(() => Object.keys(window.__gco.scene().getEngine()._compiledEffects).length);
  // o render por software leva segundos por quadro: espera a seleção de luzes rodar
  const lightsAt = async (h) => {
    await hi.page.evaluate((hh) => window.__gco.setHour(hh), h);
    let l;
    for (let t = 0; t < 40; t++) {
      await hi.page.waitForTimeout(1500);
      l = await hi.page.evaluate(() => window.__gco.cityLights());
      // as luzes de dentro das lojas ficam acesas também de dia
      if ((h > 19 || h < 5) === l.active - l.indoor > 0) break;
    }
    return l;
  };
  await hi.page.evaluate(() => window.__gco.photo([-60, 1.7, 30], [-30, 0.5, 34]));
  const day = await lightsAt(13);
  const night = await lightsAt(21);
  check("postes e vitrines viram luzes de verdade (alto)", night.real && night.count >= 300, `${night.count} pontos de luz`);
  check("luzes da rua apagadas de dia, acesas à noite (até 72 perto da câmera)", day.active - day.indoor === 0 && night.active > 10 && night.active <= 72, `dia ${day.active - day.indoor} (+${day.indoor} dentro das lojas), noite ${night.active}`);
  await hi.page.screenshot({ path: path.join(OUT, "73-rua-noite.png"), timeout: 180_000 });
  // a 1ª noite compila os materiais do céu noturno; depois, alternar não pode compilar nada
  const e0 = await effects();
  await lightsAt(13);
  await lightsAt(21);
  const e1 = await effects();
  check("alternar dia e noite não recompila materiais", e1 === e0, `${e0} → ${e1} efeitos`);
  check("sem erros de página nem de shader (alto)", hi.errors.length === 0, hi.errors.slice(0, 2).join(" | "));
  await hi.page.close();
} catch (e) {
  check("execução sem exceção", false, String(e).slice(0, 300));
} finally {
  await browser.close();
  server.close();
}
const ok = results.every(Boolean);
console.log(ok ? `\nTODOS OS ${results.length} TESTES PASSARAM` : `\n${results.filter((r) => !r).length} FALHA(S)`);
process.exit(ok ? 0 : 1);
