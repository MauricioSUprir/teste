// Teste de ponta a ponta dos 15 estilos de gente (v0.18.0): tipos de corpo
// (magro, médio, forte, gordo), roupas novas (jaqueta, colete, avental, saia,
// vestido, bota, chinelo) e acessórios (bonés, chapéu, capacete, quepe,
// óculos, mochilas, bolsa, corrente, faixa refletiva). Monta uma vitrine com
// todos os estilos, confere as peças, a animação e o custo de desenho, e
// confere a mistura de estilos nas pessoas da cidade, na praia, na polícia e
// atrás dos balcões.
// Uso: npm run build && node tests/e2e/bonecos.mjs
import { chromium } from "playwright";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve("dist");
const OUT = path.resolve("tests/e2e/output");
const PORT = 4368;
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
const until = (fn, arg, timeout = 180_000) => page.waitForFunction(fn, arg, { timeout, polling: 250 });
const ok = (p) => p.then(() => true, () => false);
const gco = (fn, arg) => page.evaluate(fn, arg);
const simWait = async (s) => {
  const t0 = await gco(() => window.__gco.simTime());
  await until((a) => window.__gco.simTime() > a.t0 + a.s, { t0, s }, 180_000);
};

await page.goto(`http://localhost:${PORT}/?test=1&autostart=1&dynres=0&quality=low&hora=10`);
await until(() => window.__gco?.state() === "playing" && window.__gco.cityReady() && window.__gco.charactersReady(), null, 300_000);
check("cidade ligada", true);

// ---- 1. a vitrine: os 15 estilos, mais os quatro biotipos lado a lado
const STYLES = ["praia", "saida-praia", "casual", "esporte", "social", "executivo", "operario", "entregador", "estudante", "idoso", "idosa", "vestido", "rua", "atendente", "policia"];
const Z = 4;
const list = STYLES.map((style, i) => ({ ctx: "rua", style, seed: 5 + i * 7, clip: "Idle_Loop", x: -28 + i * 1.3, z: Z, yaw: Math.PI, ...(style === "policia" ? { body: "f" } : {}) }));
for (const [i, build] of ["magro", "medio", "forte", "gordo"].entries()) list.push({ ctx: "rua", style: "casual", body: "m", build, seed: 3, clip: "Idle_Loop", x: -26 + i * 1.3, z: Z + 3, yaw: Math.PI });
// câmera fixa olhando a vitrine: mede as chamadas de desenho antes e depois
const cam = [[-19, 3.2, Z - 9], [-19, 1, Z + 1]];
await gco((c) => window.__gco.photo(c[0], c[1], true), cam);
await gco(() => window.__gco.renderStats());
await simWait(1.5);
const draws = () => gco(() => window.__gco.renderStats().drawsNow);
// referência: seis pessoas do jeito antigo (camiseta, calça, tênis e cabelo), na fileira de trás
const OLD = 6;
const old = Array.from({ length: OLD }, (_, i) => ({ ctx: "jogador", seed: 1, clip: "Idle_Loop", x: -24 + i * 1.3, z: Z + 6, yaw: Math.PI }));
const d0 = await draws();
await gco((l) => window.__gco.showcase(l), old);
await simWait(2);
const d1 = await draws();
const n = await gco((l) => window.__gco.showcase(l), list);
await simWait(2);
const d2 = await draws();
const vit = (await gco(() => window.__gco.vitrine())).slice(OLD);
check("vitrine montada: 15 estilos e 4 biotipos", n === list.length && vit.length === list.length && new Set(vit.map((v) => v.style)).size === 15, `${vit.length} pessoas`);
const byStyle = Object.fromEntries(vit.slice(0, 15).map((v) => [v.style, v]));
check("todas as peças ligadas e com material", vit.every((v) => v.enabled), vit.filter((v) => !v.enabled).map((v) => v.style).join(", "));
// cada camada e cada conjunto de acessórios vira uma malha
const pieceOk = vit.every((v) => v.layers.every((k) => v.meshes.includes(`roupa-${k}`)) && (v.acc.length > 0) === v.meshes.includes("acessorios"));
check("camadas (jaqueta, colete, avental) e acessórios montados em cada pessoa", pieceOk, vit.map((v) => `${v.style}:${[...v.layers, ...v.acc].join("+") || "-"}`).join(" "));
const has = (s, part) => byStyle[s]?.meshes.includes(part);
check(
  "uniformes: policial de colete, quepe e bota; operário de colete, faixa e bota; executivo de paletó",
  has("policia", "roupa-colete") && byStyle.policia.acc.includes("quepe") && has("policia", "roupa-bota") && has("operario", "roupa-colete") && byStyle.operario.acc.includes("faixa") && has("operario", "roupa-bota") && has("executivo", "roupa-jaqueta"),
);
check(
  "vestido e saia de pano; entregador com mochila térmica; estudante com mochila",
  has("vestido", "roupa-vestido") && byStyle.entregador.acc.includes("mochila-termica") && byStyle.estudante.acc.includes("mochila"),
  `vestido: ${byStyle.vestido.meshes.filter((m) => m.startsWith("roupa")).join(", ")}`,
);
// com chapéu, o cabelo fica raspado por baixo (a policial usa quepe)
check("com chapéu ou quepe o cabelo fica curto por baixo", has("policia", "Hair_BuzzedFemale") && !has("policia", "Hair_Buns"), byStyle.policia.meshes.filter((m) => m.startsWith("Hair")).join(", "));
const builds = vit.slice(15);
const depth = Object.fromEntries(builds.map((v) => [v.build, v.size.z]));
const width = Object.fromEntries(builds.map((v) => [v.build, v.size.x]));
check(
  "biotipos: o gordo tem barriga (corpo mais fundo), o magro é mais fino que o forte",
  depth.gordo > depth.forte + 0.04 && depth.medio > depth.forte && width.magro < width.forte,
  `fundo: magro ${depth.magro.toFixed(3)}, médio ${depth.medio.toFixed(3)}, forte ${depth.forte.toFixed(3)}, gordo ${depth.gordo.toFixed(3)} m`,
);
const weights = await gco(() => window.__gco.vitrine().map((v) => v.weight));
check("todos animados (nada de pose de boneco parado em T)", weights.every((w) => w > 0.95), weights.map((w) => w.toFixed(2)).join(" "));
// cada malha custa uma chamada na imagem e outras nas sombras; os estilos
// acrescentam no máximo uma camada e uma malha de acessórios por pessoa
const oldPer = (d1 - d0) / OLD;
const newPer = (d2 - d1) / list.length;
const meshes = vit.reduce((s, v) => s + v.meshes.length, 0) / vit.length;
check("custo de desenho: no máximo 35% a mais por pessoa que o boneco antigo", newPer <= oldPer * 1.35 && meshes <= 9, `antigo ${oldPer.toFixed(1)}, novo ${newPer.toFixed(1)} chamadas por pessoa; ${meshes.toFixed(1)} malhas por pessoa`);
await page.screenshot({ path: path.join(OUT, "bonecos-vitrine.png") });
await gco(() => window.__gco.photo(null));

// ---- 2. a cidade: mistura de estilos na rua, roupa de banho na praia, polícia de uniforme
// (no perfil Baixo há poucos pedestres de cada vez: junta o que aparece em três lugares)
const seen = new Map();
const collect = async () => {
  for (const p of await gco(() => window.__gco.people())) seen.set(p.id, p);
};
const counters = await gco(() => window.__gco.counters());
const spots = [{ x: -19, z: 2, yaw: 0 }, ...["centro", "vila"].map((d) => counters.find((c) => c.district === d && c.kind === "ambulante")).filter(Boolean).map((c) => ({ x: c.x, z: c.z, yaw: 0 }))];
for (const sp of spots) {
  await gco((a) => window.__gco.teleport(a.x, a.z, a.yaw), sp);
  await until(() => window.__gco.people().filter((p) => p.role === "pedestre").length >= 3, null, 120_000).catch(() => null);
  for (let k = 0; k < 4; k++) {
    await simWait(2);
    await collect();
  }
}
const ped = [...seen.values()].filter((p) => p.role === "pedestre");
const pedStyles = new Set(ped.map((p) => p.style));
const pedBuilds = new Set(ped.map((p) => p.build));
check("pedestres de estilos variados (pelo menos 4) e corpos variados (pelo menos 3)", ped.length >= 8 && pedStyles.size >= 4 && pedBuilds.size >= 3, `${ped.length} pedestres; ${[...pedStyles].join(", ")}; ${[...pedBuilds].join(", ")}`);
check("nenhum pedestre de uniforme de polícia ou atendente na rua", ped.every((p) => p.style !== "policia" && p.style !== "atendente" && p.style !== "praia"));
await gco(() => window.__gco.teleport(5, -30, Math.PI));
await until(() => window.__gco.people().filter((p) => p.role === "banhista").length >= 4, null, 150_000).catch(() => null);
await collect();
// polícia a pé: como no chase.mjs, o jogador fica a pé na rua e uma viatura nasce
// na mesma faixa, 40 m atrás; ela para a menos de 22 m e os policiais descem. Junta
// quem desceu e limpa o alerta antes da prisão.
await gco((a) => window.__gco.teleport(a.x, a.z, a.yaw), spots[0]);
await simWait(1);
const me = await gco(() => window.__gco.player());
const lanes = (await gco(() => window.__gco.trafficCars())).filter((c) => !c.police && !c.moto && Math.abs(c.y) < 3).map((c) => ({ ...c, d: Math.hypot(c.x - me.x, c.z - me.z) })).filter((c) => c.d < 200).sort((a, b) => a.d - b.d);
let placed = false;
for (const c of lanes.slice(0, 4)) {
  const f = { x: Math.sin(c.yaw), z: Math.cos(c.yaw) };
  await gco((a) => window.__gco.teleport(a.x, a.z, a.yaw), { x: c.x + f.x * 25, z: c.z + f.z * 25, yaw: c.yaw + Math.PI });
  placed = await gco((a) => window.__gco.policeAt(a.x, a.z, a.yaw), { x: c.x - f.x * 15, z: c.z - f.z * 15, yaw: c.yaw });
  if (placed) break;
}
await gco(() => window.__gco.setWanted(1));
await until(() => window.__gco.people().some((p) => p.role === "policial"), null, 240_000).catch(() => null);
await collect();
await gco(() => { window.__gco.clearWanted(); window.__gco.policeClear(); });
const people = [...seen.values()];
const beach = people.filter((p) => p.role === "banhista");
check("banhistas de roupa de banho ou saída de praia", beach.length > 0 && beach.every((p) => p.style === "praia" || p.style === "saida-praia"), `${beach.length} banhistas: ${[...new Set(beach.map((p) => p.style))].join(", ")}`);
const cops = people.filter((p) => p.role === "policial");
check("policiais de uniforme", cops.length > 0 && cops.every((p) => p.style === "policia"), `${cops.length} policiais (viatura posta perto: ${placed ? "sim" : "não"})`);

// ---- 3. atrás do balcão: atendente de uniforme (às vezes de avental)
const bar = counters.find((c) => c.name === "Bar do Arlindo") ?? counters.find((c) => c.clerk);
await gco((a) => window.__gco.teleport(a.x, a.z, a.yaw), { x: bar.x, z: bar.z, yaw: bar.at.yaw + Math.PI });
const clerkOk = await ok(until(() => window.__gco.people().some((p) => p.role === "atendente"), null, 120_000));
const clerks = (await gco(() => window.__gco.people())).filter((p) => p.role === "atendente");
check("atendentes com o estilo de atendente", clerkOk && clerks.every((p) => p.style === "atendente"), `${clerks.length} atendentes`);

check("nenhum erro no console", errors.length === 0, errors.slice(0, 3).join(" | "));
await browser.close();
server.close();
const passed = results.filter((r) => r.ok).length;
console.log(`\n${passed}/${results.length} verificações dos estilos de gente passaram.`);
process.exit(passed === results.length ? 0 : 1);
