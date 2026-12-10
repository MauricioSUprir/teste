// Teste de ponta a ponta das comunidades novas nos morros (v0.22.0): o Morro do
// Guindaste (oeste, das Jararacas) e o Morro do Sino (leste, dos Carcarás), cada
// um com a sua estrada de acesso subindo pelo pé. De carro, sobe-se a Estrada do
// Guindaste pelo asfalto; a pé, entra-se pela entrada da estrada sem degrau; ao
// chegar aparece de quem é a área; as Jararacas (de roxo) avisam, abrem fogo,
// podem perder o ponto e o retomam com o tempo; no Sino, os Carcarás.
// Uso: npm run build && node tests/e2e/morros.mjs
import { chromium } from "playwright";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve("dist");
const OUT = path.resolve("tests/e2e/output");
const PORT = 4380;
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
/**
 * Espera `s` segundos de jogo. Se o tempo de jogo parar (aconteceu uma vez no
 * CI, logo depois de descer do carro, sem causa achada), sai com o estado do
 * jogo para dar para ver o que houve.
 */
const simWait = async (s) => {
  const t0 = await gco(() => window.__gco.simTime());
  try {
    await until((a) => window.__gco.simTime() > a.t0 + a.s, { t0, s }, 240_000);
  } catch (e) {
    const d = await gco(
      () =>
        new Promise((r) => {
          // o navegador ainda desenha quadros? (requestAnimationFrame em até 3 s)
          let frames = 0;
          const t = performance.now();
          const f = () => (++frames, performance.now() - t < 3000 ? requestAnimationFrame(f) : 0);
          requestAnimationFrame(f);
          setTimeout(() => r({ state: window.__gco.state(), sim: window.__gco.simTime(), hidden: document.hidden, frames, player: window.__gco.player() }), 3200);
        }),
    ).catch((x) => ({ erro: String(x) }));
    throw new Error(`tempo de jogo parado: ${s} s pedidos a partir de ${t0.toFixed(1)}; ${JSON.stringify(d)}`, { cause: e });
  }
};
const shot = (name) => page.screenshot({ path: path.join(OUT, `morros-${name}.png`) });
const fac = () => gco(() => window.__gco.factions());
const point = async (id) => (await fac()).points.find((p) => p.id === id);
const fav = (x, z) => gco(([x, z]) => window.__gco.favela(x, z), [x, z]);
const region = (x, z, look) => gco(([x, z, look]) => window.__gco.region(x, z, look), [x, z, look]);
const me = () => gco(() => window.__gco.player());
const f1 = (n) => (typeof n === "number" ? n.toFixed(1) : String(n));
const rgb = (c) => (Array.isArray(c) ? { r: c[0], g: c[1], b: c[2] } : (c ?? { r: 0, g: 0, b: 0 }));
const purple = (c) => rgb(c).b > rgb(c).g + 0.1 && rgb(c).r > rgb(c).g + 0.05;
const orange = (c) => rgb(c).r > rgb(c).b + 0.1;
const toasts = () => gco(() => window.__toasts.slice());
const sawToast = (re, timeout = 60_000) => ok(until((s) => window.__toasts.some((t) => new RegExp(s).test(t)), re.source, timeout));
const clearToasts = () => gco(() => (window.__toasts.length = 0));
const goTo = async (spot) => {
  await gco((a) => window.__gco.teleport(a.x, a.z, a.yaw), spot);
  await simWait(0.5);
};
/** Um lugar no caminho do ponto, a mais ou menos `d` metros dele. */
const spotNear = async (p, d, spread = 3) => {
  const at = await gco(
    ({ p, d, spread }) => {
      const ok = (x, z) => {
        const at = window.__gco.favela(x, z).at;
        return at?.inside && at.path ? { x, z, yaw: Math.atan2(p.x - x, p.z - z) } : null;
      };
      for (let k = 0; k <= spread; k++)
        for (const dd of k ? [d + k, d - k] : [d])
          for (const sg of [1, -1]) {
            const r = ok(p.x + p.tx * dd * sg, p.z + p.tz * dd * sg);
            if (r) return r;
          }
      const a0 = Math.atan2(p.tx, p.tz);
      for (let k = 0; k <= spread; k++)
        for (const dd of k ? [d + k, d - k] : [d])
          for (let i = 1; i < 36; i++) {
            const a = a0 + Math.ceil(i / 2) * (i % 2 ? 1 : -1) * (Math.PI / 18);
            const r = ok(p.x + Math.sin(a) * dd, p.z + Math.cos(a) * dd);
            if (r) return r;
          }
      return null;
    },
    { p, d, spread },
  );
  if (!at) throw new Error(`sem caminho a ${d} m do ${p.name}`);
  return at;
};
const calmPolice = () =>
  gco(() => {
    window.__gco.policeClear();
    window.__gco.setWanted(0);
  });

await page.goto(`http://localhost:${PORT}/?test=1&autostart=1&dynres=0&quality=low`);
await until(() => window.__gco?.state() === "playing" && window.__gco.cityReady(), null, 400_000);
await gco(() => {
  document.querySelector(".hint")?.classList.add("hidden");
  window.__gco.setHour(14);
  window.__toasts = [];
  // direto da fonte: dois avisos no mesmo quadro (CI lento) não se perdem
  window.__gco.onToast((t) => window.__toasts.push(t));
});

// ---- 1. quatro comunidades, as estradas de acesso e os pontos das facções
const info = await fav(0, 0);
const names = info.sides.map((s) => s.name);
check(
  "quatro comunidades: Sabiá e Pedra Alta (cidade), Guindaste e Sino (morros), todas com casas",
  names.join("|") === "Morro do Sabiá|Comunidade da Pedra Alta|Morro do Guindaste|Morro do Sino" && info.sides.every((s) => s.houses > 550),
  info.sides.map((s) => `${s.name} ${s.houses} casas, ${s.paths.length} caminhos`).join("; "),
);
const rG = await region(-796, 220);
const rS = await region(796, 220);
check(
  "Estrada do Guindaste e Estrada do Sino passam pelo pé das comunidades",
  rG.at?.road === "guindaste" && rG.at.d < rG.at.hw && rS.at?.road === "sino" && rS.at.d < rS.at.hw,
  `${rG.at?.name} a ${f1(rG.at?.d)} m do eixo; ${rS.at?.name} a ${f1(rS.at?.d)} m`,
);
let F = await fac();
const own = (side) => F.points.filter((p) => p.side === side);
check(
  "doze pontos: três das Jararacas no Guindaste e três dos Carcarás no Sino (além dos seis de antes)",
  F.points.length === 12 && own(2).length === 3 && own(2).every((p) => p.owner === "jararacas") && own(3).length === 3 && own(3).every((p) => p.owner === "carcaras"),
  F.points.map((p) => `${p.name} (${p.owner})`).join(", "),
);
check("pichação das Jararacas nos pontos delas", own(2).every((p) => p.tag === "ponto-pichacao-jararacas"), own(2).map((p) => p.tag).join(", "));
check(
  "no mapa, três pontos roxos (Jararacas) e seis laranja (Carcarás)",
  F.markers.filter((m) => m.kind === "faccao-jararacas").length === 3 && F.markers.filter((m) => m.kind === "faccao-carcaras").length === 6,
  F.markers.map((m) => m.kind).join(", "),
);

// ---- 2. de carro, subindo a Estrada do Guindaste
await goTo({ x: -796, z: 64, yaw: 0 });
await gco(() => window.__gco.spawnCar(1, 4, true));
await until(() => window.__gco.car() !== null);
await until(() => { const c = window.__gco.car(); return c && c.contacts === 4 && Math.abs(c.speed) < 0.3; });
let c = await gco(() => window.__gco.car());
const y0 = c.y;
check("o carro assenta nas 4 rodas na estrada", c.contacts === 4 && c.upY > 0.95, `y=${f1(c.y)}`);
// piloto simples (o mesmo de regiao.mjs): mira um ponto à frente na própria via
const follow = async (road, stop, maxSim = 120, speed = 10) => {
  let held = null;
  const hold = async (key) => {
    if (held === key) return;
    if (held) await page.keyboard.up(held);
    if (key) await page.keyboard.down(key);
    held = key;
  };
  let gas = false;
  const deadline = Date.now() + 25 * 60_000;
  const t0 = await gco(() => window.__gco.simTime());
  let off = 0;
  while (Date.now() < deadline) {
    const st = await gco((id) => {
      const c = window.__gco.car();
      const r = window.__gco.region(c.x, c.z, Math.max(14, Math.abs(c.speed) * 1.2));
      return { c, r: r.at && r.at.road === id ? r.at : null, t: window.__gco.simTime() };
    }, road);
    if (!st.r || stop(st.c) || st.t - t0 > maxSim) break;
    off = Math.max(off, st.r.d - st.r.hw);
    const want = Math.atan2(st.r.ahead.x - st.c.x, st.r.ahead.z - st.c.z);
    let d = want - st.c.yaw;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    await hold(d > 0.06 ? "KeyD" : d < -0.06 ? "KeyA" : null);
    const wantGas = st.c.speed < speed;
    if (wantGas !== gas) {
      if (wantGas) await page.keyboard.down("KeyW");
      else await page.keyboard.up("KeyW");
      gas = wantGas;
    }
    await page.waitForTimeout(60);
  }
  await hold(null);
  if (gas) await page.keyboard.up("KeyW");
  return off;
};
const off = await follow("guindaste", (car) => car.z > 300);
c = await gco(() => window.__gco.car());
let r = await region(c.x, c.z);
check(
  "sobe a Estrada do Guindaste pelo asfalto, ao lado da comunidade, sem capotar",
  c.z > 290 && c.y > y0 + 5 && r.at?.road === "guindaste" && c.upY > 0.9 && off < 1.5,
  `de z=64 a z=${f1(c.z)}, subiu ${f1(c.y - y0)} m, maior saída da pista ${f1(Math.max(0, off))} m`,
);
await shot("estrada");
await page.keyboard.down("KeyS");
await ok(until(() => Math.abs(window.__gco.car().speed) < 0.5, null, 60_000));
await page.keyboard.up("KeyS");
await gco(() => window.__gco.exitCar());
await simWait(1);

// ---- 3. a pé, da estrada para dentro pela entrada de baixo (sem degrau)
const G = info.sides[2];
const entrada = G.paths.filter((p) => p.kind === "entrada").sort((a, b) => a.a[1] - b.a[1])[0];
const ex = entrada.b[0] - entrada.a[0];
const ez = entrada.b[1] - entrada.a[1];
const eL = Math.hypot(ex, ez);
const start = { x: entrada.a[0] - (ex / eL) * 5, z: entrada.a[1] - (ez / eL) * 5, yaw: Math.atan2(ex, ez) };
await clearToasts();
await goTo(start);
const p0 = await me();
await page.keyboard.down("KeyW");
await simWait(5);
await page.keyboard.up("KeyW");
await simWait(0.5);
const p1 = await me();
const at1 = (await fav(p1.x, p1.z)).at;
check(
  "a pé, entra da estrada na comunidade pela entrada (sem parede nem degrau)",
  at1.inside && at1.path && Math.hypot(p1.x - p0.x, p1.z - p0.z) > 7 && Math.abs(p1.y - at1.surface) < 0.6 && p1.grounded,
  `andou ${f1(Math.hypot(p1.x - p0.x, p1.z - p0.z))} m, ${at1.path ? `no caminho ${at1.path.path} da comunidade ${at1.path.side}` : "fora do caminho"}, pés ${f1(p1.y)} e piso ${f1(at1.surface)}`,
);
check("ao entrar: aviso de que o Morro do Guindaste é área das Jararacas", await sawToast(/^Morro do Guindaste · área das Jararacas \(rivais\)$/, 20_000), (await toasts()).join(" | "));
await shot("entrada");

// ---- 4. as Jararacas: de roxo, avisam, abrem fogo
const J = own(2).find((p) => p.id === "ponto-2-0") ?? own(2)[0];
await goTo(await spotNear(J, 40));
const spawned = await ok(until((id) => window.__gco.factions().points.find((p) => p.id === id).members.length === 3, J.id, 60_000));
let p = await point(J.id);
check(
  "a 40 m de um ponto das Jararacas entram três membros armados, de camiseta roxa",
  spawned && p.phase === "ativo" && p.members.every((m) => m.alive && m.gun && purple(m.top)),
  `${p.phase}, ${p.members.length} membros, cores ${p.members.map((m) => JSON.stringify(rgb(m.top))).join(" ")}`,
);
await clearToasts();
await goTo(await spotNear(J, 19));
const warned = await sawToast(/^Jararacas: «/, 30_000);
p = await point(J.id);
const warnLine = (await toasts()).find((t) => t.startsWith("Jararacas:")) ?? "";
check("a uns 20 m, as Jararacas mandam ir embora, com fala delas, sem atirar", warned && p.warned && !p.aggro && !/Carcará/.test(warnLine), warnLine);
await gco(() => window.__gco.setHealth(100));
await goTo(await spotNear(J, 8, 2));
const fired = await ok(until((id) => window.__gco.factions().points.find((q) => q.id === id).aggro, J.id, 60_000));
check("perto demais por uns segundos, abrem fogo", fired && (await sawToast(/^As Jararacas abriram fogo!/, 20_000)), (await toasts()).slice(-1)[0] ?? "");
await shot("jararacas");
await gco(() => window.__gco.setHealth(100));

// ---- 5. tomar o ponto e a retomada pelas Jararacas
p = await point(J.id);
for (const m of p.members) await gco((id) => window.__gco.hurtPerson(id, 999), m.id);
const taken = await ok(until((id) => window.__gco.factions().points.find((q) => q.id === id).phase === "tomado", J.id, 30_000));
await calmPolice();
await gco(() => window.__gco.setHealth(100));
F = await fac();
p = F.points.find((q) => q.id === J.id);
check(
  "derrubou os três: o ponto fica dos Tubarões (pichação e mapa azuis)",
  taken && p.owner === "tubaroes" && p.tag === "ponto-pichacao-tubaroes" && F.markers.some((m) => Math.hypot(m.x - J.x, m.z - J.z) < 0.5 && m.kind === "faccao-tubaroes"),
  `${p.phase}, dono ${p.owner}, ${p.tag}`,
);
check("aviso de ponto tomado", await sawToast(new RegExp(`^${J.name} tomado!`), 20_000), (await toasts()).slice(-2).join(" | "));
// longe (na orla) e com o tempo, as Jararacas retomam
await goTo({ x: 0, z: 60, yaw: 0 });
await ok(until((id) => window.__gco.factions().points.find((q) => q.id === id).phase === "longe", J.id, 60_000));
await clearToasts();
await gco(() => window.__gco.factionsAdvance(15 * 60 + 5));
await simWait(1);
F = await fac();
p = F.points.find((q) => q.id === J.id);
check(
  "15 minutos depois, com o jogador longe, as Jararacas retomam o ponto",
  p.owner === "jararacas" && p.tag === "ponto-pichacao-jararacas" && (await sawToast(/^As Jararacas retomaram o /, 10_000)),
  `dono ${p.owner}, ${(await toasts()).join(" | ")}`,
);

// ---- 6. no Morro do Sino, os Carcarás
const K = own(3).find((q) => q.id === "ponto-3-1") ?? own(3)[0];
await clearToasts();
await goTo(await spotNear(K, 40));
const spawnedK = await ok(until((id) => window.__gco.factions().points.find((p) => p.id === id).members.length === 3, K.id, 60_000));
p = await point(K.id);
check(
  "no Sino, a 40 m de um ponto, entram três Carcarás armados, de laranja",
  spawnedK && p.members.every((m) => m.alive && m.gun && orange(m.top)),
  `${p.members.length} membros, ${p.members.map((m) => (orange(m.top) ? "laranja" : "outra cor")).join("/")}`,
);
check("aviso de que o Morro do Sino é área dos Carcarás", await sawToast(/^Morro do Sino · área dos Carcarás \(rivais\)$/, 20_000), (await toasts()).join(" | "));
const meK = await me();
const atK = (await fav(meK.x, meK.z)).at;
check("o jogador fica de pé no piso do Sino", meK.grounded && Math.abs(meK.y - atK.surface) < 0.6, `pés ${f1(meK.y)}, piso ${f1(atK.surface)}`);
await shot("sino");
await goTo({ x: 0, z: 60, yaw: 0 });

check("sem erros na página", errors.length === 0, errors.slice(0, 3).join(" | "));

await browser.close();
server.close();
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} verificações passaram`);
process.exit(failed.length ? 1 : 0);
