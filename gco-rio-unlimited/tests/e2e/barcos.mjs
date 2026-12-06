// Teste de ponta a ponta dos barcos (v0.24.0): a marina do Cais (píer com
// rampa, dedos e seis barcos amarrados), a colônia de pescadores (três botes
// no raso) e os dois barcos da IA ao largo. Descer a rampa a pé, ver o aviso,
// entrar pelo E na lancha, piloto sentado, painel de barco; dar ré e sair da
// vaga no teclado; em mar aberto: velocidade, bico levantado, deitar na curva,
// seguir a onda; encalhar no raso e sair de ré; bater no píer (casco estraga,
// não atravessa); sair no píer (em terra) e perto da praia (na água, nadando),
// voltar a bordo pela água; mar aberto não deixa pular; fuga da polícia pelo
// mar (o alerta some mais rápido); afundar e o barco voltar para a vaga; os
// barcos da IA andando; mapa com a marina; sem erros.
// Uso: npm run build && node tests/e2e/barcos.mjs
import { chromium } from "playwright";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve("dist");
const OUT = path.resolve("tests/e2e/output");
const PORT = Number(process.env.GCO_PORT ?? 4386);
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
const page = await browser.newPage({ viewport: { width: 960, height: 540 }, deviceScaleFactor: 1 });
page.setDefaultTimeout(120_000); // CI lento: clique e espera com folga
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => {
  if (m.type() === "error" && !/getBoundingBoxRenderer|getOutlineRenderer/.test(m.text())) errors.push(m.text());
});
const until = (fn, arg, timeout = 180_000) => page.waitForFunction(fn, arg, { timeout, polling: 200 });
const ok = (p) => p.then(() => true, () => false);
const gco = (fn, arg) => page.evaluate(fn, arg);
const toast = () => gco(() => document.querySelector(".toast")?.textContent ?? "");
const shot = (name) => page.screenshot({ path: path.join(OUT, `barcos-${name}.png`) });
const simWait = async (s) => {
  const t0 = await gco(() => window.__gco.simTime());
  await until((a) => window.__gco.simTime() > a.t0 + a.s, { t0, s }, 300_000);
};
const f2 = (n) => (typeof n === "number" ? n.toFixed(2) : String(n));
const boats = () => gco(() => window.__gco.boats());
const driven = async () => (await boats()).find((b) => b.driven) ?? null;
const home = async (id) => (await boats()).find((b) => b.home === id);
const desc = (b) => (b ? `${b.model} x ${b.x.toFixed(1)} z ${b.z.toFixed(1)} rumo ${f2(b.yaw)} v ${f2(b.speed)} m/s, bico ${f2(b.pitch)}, banda ${f2(b.roll)}, y ${f2(b.y)} (água ${f2(b.surface)}, fundo ${f2(b.depth)} m), casco ${Math.round(b.hull)}${b.aground ? ", ENCALHADO" : ""}` : "sem barco");
const input = (o) => gco((v) => window.__gco.boatInput(v), o);
const place = (x, z, yaw) => gco((a) => window.__gco.placeBoat(a.x, a.z, a.yaw), { x, z, yaw });
const hud = () =>
  gco(() => {
    const el = document.querySelector(".speedo");
    return {
      on: !el.classList.contains("hidden"),
      boat: el.classList.contains("barco"),
      name: el.querySelector(".car-name")?.textContent ?? "",
      gear: el.querySelector(".gear")?.textContent ?? "",
      kmh: Number(el.querySelector(".spd b")?.textContent ?? "0"),
      gasHidden: getComputedStyle(el.querySelector(".gas")).display === "none",
      hullLabel: el.querySelector(".lataria em")?.textContent ?? "",
    };
  });
const player = () => gco(() => window.__gco.player());

await page.goto(`http://localhost:${PORT}/?test=1&autostart=1&dynres=0&quality=low&hora=10`);
await until(() => window.__gco?.state() === "playing" && window.__gco.cityReady(), null, 400_000);
await gco(() => window.__gco.setHour(10.5));
await gco(() => window.__gco.setWeather("limpo"));

// 1. barcos nas vagas: seis na marina, três na colônia, dois da IA; todos boiando
{
  const all = await boats();
  const parked = all.filter((b) => !b.ai);
  const marina = parked.filter((b) => b.place === "marina");
  const colonia = parked.filter((b) => b.place === "colonia");
  const ai = all.filter((b) => b.ai);
  const floating = parked.every((b) => Math.abs(b.y - b.surface) < 0.8 && !b.aground && b.visible && b.depth > 0.6);
  check("seis barcos na marina, três na colônia e dois da IA", marina.length === 6 && colonia.length === 3 && ai.length === 2, `${marina.length} + ${colonia.length} + ${ai.length}`);
  check("todos boiando na vaga (na água, sem encalhar)", floating, parked.filter((b) => !(Math.abs(b.y - b.surface) < 0.8 && !b.aground && b.visible && b.depth > 0.6)).map(desc).join(" | "));
  check("lancha, barco de pesca e bote", new Set(parked.map((b) => b.kind)).size === 3, [...new Set(parked.map((b) => b.model))].join(", "));
}

// 2. o píer: piso de madeira acima da água; a rampa desce do cais
const deckY = await gco(() => window.__gco.floorAt(-872, -90));
const rampY = await gco(() => window.__gco.floorAt(-872, -48));
const quayY = await gco(() => window.__gco.floorAt(-872, -36));
check("piso do píer acima da água e rampa entre o cais e o piso", deckY > 0.8 && deckY < 1.4 && rampY > deckY && rampY < quayY, `cais ${f2(quayY)}, rampa ${f2(rampY)}, píer ${f2(deckY)}`);
await gco(() => window.__gco.photo([-846, 14, -20], [-874, 0, -84]));
await simWait(0.6);
await shot("1-marina");
await gco(() => window.__gco.photo(null));

// 3. a pé: do cais, desce a rampa e anda pelo píer sem cair na água
await gco((y) => window.__gco.teleport(-872, -36, Math.PI, y + 0.15), quayY);
await simWait(0.5);
await page.keyboard.down("KeyW");
await simWait(6);
await page.keyboard.up("KeyW");
await simWait(0.4);
{
  const p = await player();
  check("desce a rampa e anda pelo píer (sem cair na água)", p.z < -52 && p.y > deckY - 0.3 && !p.swimming && Math.abs(p.x + 872) < 1.6, `x ${f2(p.x)} y ${f2(p.y)} z ${f2(p.z)}${p.swimming ? " nadando" : ""}`);
}

// 4. perto da lancha da vaga marina-0: aviso e E
await gco((y) => window.__gco.teleport(-873.1, -68.5, -Math.PI / 2, y + 0.15), deckY);
await gco(() => window.__gco.setYaw(-Math.PI / 2));
const focused = await ok(until(() => window.__gco.focus()?.startsWith("barco-") && document.querySelector(".prompt span")?.textContent?.includes("Pilotar a Lancha Arraia 26"), null, 60_000));
check("aviso para pilotar perto da lancha", focused, await gco(() => document.querySelector(".prompt span")?.textContent ?? ""));
await page.keyboard.press("KeyE");
const entered = await ok(until(() => window.__gco.boats().some((b) => b.driven && b.home === "marina-0"), null, 20_000));
await simWait(0.5);
const h1 = await hud();
check("entra na lancha pelo E (painel de barco: sem gasolina, casco)", entered && h1.on && h1.boat && h1.name === "Lancha Arraia 26" && h1.gear === "MAR" && h1.gasHidden && h1.hullLabel === "Casco", JSON.stringify(h1));
{
  const pilot = await gco(() => window.__gco.boatPilot());
  const b = await driven();
  check("piloto sentado no console da lancha", pilot.parented && pilot.visible && Math.hypot(pilot.x - b.x, pilot.z - b.z) < 2.5 && pilot.y > b.y - 1.2 && pilot.y < b.y + 1.5, `piloto (${f2(pilot.x)}, ${f2(pilot.y)}, ${f2(pilot.z)}), barco (${f2(b.x)}, ${f2(b.y)}, ${f2(b.z)})`);
}

// 5. teclado: S dá ré e tira o barco da vaga (a proa estava virada para o píer)
{
  const b0 = await driven();
  await page.keyboard.down("KeyS");
  await simWait(8);
  await page.keyboard.up("KeyS");
  const b1 = await driven();
  check("S dá ré e tira a lancha da vaga", b1.x < b0.x - 2.5 && b1.u < 0 && b1.hull === 100, `${f2(b0.x)} → ${f2(b1.x)}, ${desc(b1)}`);
  // fora da vaga: W acelera e D vira para a direita (a proa vai para o mar, longe dos dedos do píer)
  await page.keyboard.down("KeyW");
  await page.keyboard.down("KeyD");
  await simWait(2.5);
  await page.keyboard.up("KeyD");
  await page.keyboard.up("KeyW");
  const b2 = await driven();
  check("W acelera e D vira para a direita, para o mar", b2.u > 1 && b2.yaw > b1.yaw + 0.15 && b2.hull === 100, `rumo ${f2(b1.yaw)} → ${f2(b2.yaw)}, ${desc(b2)}`);
  // termina a curva devagar até a proa apontar para o sul e segue reto, por
  // fora das pontas dos dedos (sem isso a lancha embalada bate no dedo de baixo)
  await input({ throttle: 0.5, steer: 1 });
  await until(() => {
    const b = window.__gco.boats().find((x) => x.driven);
    return !b || b.yaw > 2.95 || b.yaw < -2.9;
  }, null, 300_000).catch(() => {});
  await input({ throttle: 0.6, steer: 0 });
  await simWait(4);
  const b3 = await driven();
  await shot("2-saindo-da-vaga");
  await input({ throttle: 0, steer: 0 });
  check("sai da marina para o sul sem encostar no píer", b3.z < b2.z - 15 && b3.x < -876 && b3.hull === 100, desc(b3));
}

// 6. mar aberto: acelerador no fundo, bico levantado e velocidade de lancha
await place(-300, -160, Math.PI);
await input({ throttle: 1, steer: 0 });
await simWait(9);
{
  const samples = [];
  for (let i = 0; i < 8; i++) {
    await simWait(0.25);
    samples.push(await driven());
  }
  const b = samples.at(-1);
  const h = await hud();
  const wave = Math.max(...samples.map((s) => Math.abs(s.y - s.surface)));
  check("lancha passa de 60 km/h e planeia (bico para cima)", b.speed > 16 && b.pitch > 0.015 && h.kmh > 60, `${desc(b)}, painel ${h.kmh} km/h`);
  check("o casco segue a onda", wave < 0.7, `maior diferença ${f2(wave)} m`);
  // esteira (v0.24.0): espuma em cima da onda, atrás da popa, e não uma placa presa ao barco
  const wk = await gco(() => {
    const g = window.__gco;
    const b = g.boats().find((x) => x.driven);
    const m = g.scene().meshes.find((x) => x.name.startsWith("barco-esteira-") && x.isEnabled() && Math.hypot(x.getVerticesData("position")[0] - b.x, x.getVerticesData("position")[2] - b.z) < 60);
    if (!m) return null;
    const p = m.getVerticesData("position");
    let worst = 0;
    let sum = 0;
    let behind = 0;
    const f = { x: Math.sin(b.yaw), z: Math.cos(b.yaw) };
    for (let i = 0; i < p.length; i += 3) {
      // a onda anda entre o quadro desenhado e esta leitura: compara pela média
      const d = Math.abs(p[i + 1] - 0.05 - g.seaAt(p[i], p[i + 2]).surface);
      worst = Math.max(worst, d);
      sum += d;
      if ((p[i] - b.x) * f.x + (p[i + 2] - b.z) * f.z < 0) behind++;
    }
    return { worst, mean: sum / (p.length / 3), behind, n: p.length / 3, vis: m.visibility };
  });
  check("esteira de espuma em cima da onda, atrás da popa", !!wk && wk.mean < 0.1 && wk.worst < 0.35 && wk.behind === wk.n && wk.vis > 0.9, wk ? `${wk.n} pontos, desvio da onda médio ${f2(wk.mean)} m (maior ${f2(wk.worst)}), atrás ${wk.behind}, visível ${f2(wk.vis)}` : "sem esteira");
  await shot("3-planando");
}

// 7. curva fechada: deita para dentro da curva
await input({ throttle: 1, steer: 1 });
{
  const y0 = (await driven()).yaw;
  await simWait(1.6);
  const b = await driven();
  let turned = b.yaw - y0;
  if (turned < -Math.PI) turned += Math.PI * 2;
  check("curva para a direita deita para dentro (banda para a direita)", turned > 0.6 && b.roll > 0.02, `virou ${f2(turned)} rad, ${desc(b)}`);
  await shot("4-curva");
}

// 8. fuga pelo mar: longe da areia e sem a polícia ver, o alerta some bem mais rápido
await place(-300, -300, Math.PI);
await input({ throttle: 0, steer: 0 });
{
  const boost = await gco(() => window.__gco.seaEscape());
  await gco(() => window.__gco.setWanted(1));
  await simWait(2);
  const w = await gco(() => window.__gco.wantedInfo());
  const t0 = await gco(() => window.__gco.simTime());
  const gone = await ok(until(() => window.__gco.wantedInfo().level === 0, null, 120_000));
  const took = (await gco(() => window.__gco.simTime())) - t0 + 2;
  check("no barco ao largo o alerta some 2,5 vezes mais rápido (polícia não tem barco)", boost === 2.5 && w.unseen > 4 && gone && took < 14, `fator ${boost}, 2 s depois sem ser visto ${f2(w.unseen)} s, sumiu em ${f2(took)} s (a pé: 23 s)`);
}

// 9. raso: de frente para a praia, encalha; de ré sai
await place(120, -175, 0);
await input({ throttle: 0.7, steer: 0 });
const aground = await ok(until(() => window.__gco.boats().find((b) => b.driven)?.aground, null, 300_000));
await simWait(1);
{
  const b = await driven();
  const t = await toast();
  const sand = await gco(() => window.__gco.seaAt(120, -60));
  check("de frente para a praia, encalha no raso (não sobe na areia)", aground && b.aground && b.depth > 0 && Math.abs(b.speed) < 2.5 && /Encalhou/.test(t), `${desc(b)}, aviso "${t}", areia seca em z −60: fundo ${f2(sand.depth)}`);
  await shot("5-encalhado");
  // de ré até soltar do fundo (a onda muda onde ele parou: pode levar mais ou menos)
  await input({ throttle: -1, steer: 0 });
  const r0 = await gco(() => window.__gco.simTime());
  await ok(until((a) => {
    const q = window.__gco.boats().find((x) => x.driven);
    return !q || !q.aground || window.__gco.simTime() > a.r0 + 15;
  }, { r0 }, 300_000));
  const took = (await gco(() => window.__gco.simTime())) - r0;
  const b2 = await driven();
  check("de ré sai do raso", !b2.aground && b2.z < b.z - 3 && took < 15, `${f2(b.z)} → ${f2(b2.z)} em ${f2(took)} s, ${desc(b2)}`);
}

// 10. bater no píer: o casco estraga e o barco não atravessa a passarela
await gco(() => window.__gco.damageBoat(-100));
await place(-846, -110, -Math.PI / 2);
await input({ throttle: 1, steer: 0 });
await simWait(5);
await input({ throttle: 0, steer: 0 });
await simWait(1.5);
{
  const b = (await driven()) ?? (await home("marina-0"));
  const hap = await gco(() => window.__gco.haptics().log.length);
  check("bate no píer: casco estraga e não atravessa a passarela", b.hull < 100 && b.x > -871 && b.hull > 0, `${desc(b)}, vibrações ${hap}`);
}

// 11. sair perto do píer: desce na passarela (em terra firme, sem nadar)
await gco(() => window.__gco.exitBoat());
await simWait(1);
{
  const p = await player();
  const b = await home("marina-0");
  check("sai no píer: desce em terra firme", !b.driven && !p.swimming && p.y > deckY - 0.3 && Math.abs(p.x + 872) < 2.2, `jogador x ${f2(p.x)} y ${f2(p.y)} z ${f2(p.z)}${p.swimming ? " nadando" : ""}`);
}

// 12. perto da praia, sair joga na água (nadando) e dá para voltar a bordo pela água
await gco(() => window.__gco.enterBoat("marina-0"));
await place(250, -200, 0);
await input({ throttle: 0, steer: 0 });
await simWait(0.5);
await gco(() => window.__gco.exitBoat());
await simWait(2);
{
  const p = await player();
  check("longe do píer, sai na água e nada", p.swimming && !(await driven()), `jogador x ${f2(p.x)} z ${f2(p.z)}${p.swimming ? " nadando" : ""}`);
  const b = await home("marina-0");
  await gco((a) => window.__gco.setYaw(Math.atan2(a.bx - a.px, a.bz - a.pz)), { bx: b.x, bz: b.z, px: p.x, pz: p.z });
  const f = await ok(until(() => window.__gco.focus()?.startsWith("barco-"), null, 20_000));
  await page.keyboard.press("KeyE");
  const back = await ok(until(() => window.__gco.boats().some((q) => q.driven && q.home === "marina-0"), null, 15_000));
  check("volta a bordo pela água (E perto do barco)", f && back, await gco(() => window.__gco.focus()));
}

// 13. mar aberto: não deixa pular (passando do limite de nado não daria para voltar)
await place(0, -700, Math.PI);
await simWait(0.5);
await gco(() => window.__gco.exitBoat());
await simWait(0.5);
{
  const t = await toast();
  check("mar aberto: não deixa sair do barco", !!(await driven()) && /Longe demais/.test(t), t);
}

// 14. afundar: casco no fim, bate e afunda; o jogador cai na água
await gco(() => window.__gco.damageBoat(97));
await place(-846, -110, -Math.PI / 2);
await input({ throttle: 1, steer: 0 });
// tempo real folgado: no CI (SwiftShader) 25 m a toda pode passar de 30 s
const sank = await ok(until(() => window.__gco.boats().find((b) => b.home === "marina-0")?.sunk, null, 120_000));
await input(null);
await simWait(1.5);
{
  const b = await home("marina-0");
  const p = await player();
  const t = await toast();
  check("casco zerado: o barco afunda e some; o jogador cai na água ou, junto do píer, fica em pé nele", sank && b.sunk && !b.visible && !b.driven && (p.swimming ? p.y < 0.5 : p.y > deckY - 0.4), `${desc(b)}${sank ? "" : ", NÃO AFUNDOU A TEMPO"}${b.visible ? ", AINDA VISÍVEL" : ""}${b.driven ? ", AINDA PILOTADO" : ""}, jogador y ${f2(p.y)} (píer ${f2(deckY)})${p.swimming ? " nadando" : ""}, aviso "${t}"`);
}

// 15. barcos da IA andam ao largo (com o jogador perto)
await gco(() => window.__gco.teleport(-100, 30, Math.PI));
await simWait(1);
{
  const a0 = (await boats()).filter((b) => b.ai);
  await simWait(10);
  const a1 = (await boats()).filter((b) => b.ai);
  const moved = a0.map((b, i) => Math.hypot(a1[i].x - b.x, a1[i].z - b.z));
  check("os dois barcos da IA andam ao largo e boiam", moved.every((d) => d > 20) && a1.every((b) => Math.abs(b.y - b.surface) < 0.8 && !b.aground && b.z < -150), `${moved.map((d) => f2(d)).join(" m, ")} m · ${a1.map(desc).join(" | ")}`);
}

// 16. o barco afundado volta para a vaga (jogador longe, 30 s)
const backHome = await ok(
  until(() => {
    const b = window.__gco.boats().find((q) => q.home === "marina-0");
    return !b.sunk && b.visible && b.hull === 100 && Math.hypot(b.x + 878.4, b.z + 68.5) < 1;
  }, null, 240_000),
);
check("a lancha afundada volta para a vaga", backHome, desc(await home("marina-0")));

// 17. o bote da colônia: entra pela água rasa e anda
await gco(() => window.__gco.enterBoat("colonia-0"));
await input({ throttle: 1, steer: 0 });
await simWait(4);
{
  const b = await driven();
  const pilot = await gco(() => window.__gco.boatPilot());
  check("bote da colônia: piloto sentado atrás, anda", b?.model === "siri" && b.speed > 4 && pilot.parented && pilot.visible, desc(b));
  await shot("6-bote");
}
// 17b. pedra da ponta oeste (v0.24.0: antes não tinha colisão; a colônia ficava dentro dela)
await input({ throttle: 0, steer: 0 });
// em z = −115, ao sul dos botes fundeados (em z = −100 o bote batia no colonia-1, não na pedra)
await place(-385, -115, -Math.PI / 2);
await input({ throttle: 1, steer: 0 });
// até a primeira batida (seguindo a toda, batia de novo até afundar)
for (let i = 0; i < 30 && (await driven())?.hull === 100; i++) await simWait(0.5);
await input({ throttle: 0, steer: 0 });
await simWait(1);
{
  const b = await driven();
  const rockTop = await gco(() => window.__gco.floorAt(-490, -100, 60));
  // a pedra corta a água em x ≈ −449 nessa altura: parou junto dela, não antes
  check("bote bate na pedra da ponta e não atravessa; o jogador também não", !!b && b.x > -455 && b.x < -435 && b.hull < 100 && rockTop !== null && rockTop > 5, `${desc(b)}, topo da pedra ${rockTop === null ? "sem colisão" : f2(rockTop)}`);
}
await input(null);
await gco(() => window.__gco.exitBoat(true));

// 18. mapa: marina e colônia na legenda e no mapa
await gco(() => window.__gco.openMap());
// o mapa pausa o jogo: espera ele abrir (não o tempo do jogo)
await ok(until(() => window.__gco.state() === "paused" && !document.querySelector("#mapa").classList.contains("hidden"), null, 30_000));
{
  const legend = await gco(() => document.querySelector("#mapa")?.textContent ?? "");
  check("mapa com os barcos na legenda", /Barcos \(marina e colônia\)/.test(legend), legend.match(/Barcos[^A-Z]*/)?.[0] ?? "sem Barcos");
}
await shot("7-mapa");
await page.keyboard.press("Escape");

check("sem erros no console", errors.length === 0, errors.slice(0, 3).join(" | "));
await browser.close();
server.close();
const failed = results.filter((x) => !x.ok);
console.log(`\n${results.length - failed.length}/${results.length} verificações passaram`);
process.exit(failed.length ? 1 : 0);
