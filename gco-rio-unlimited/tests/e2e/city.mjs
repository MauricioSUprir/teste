// Teste de ponta a ponta da cidade viva: pedestres, trânsito, combate,
// polícia e hospital. Espera por condições (o tempo da simulação aqui é
// mais lento que o real, por não haver placa de vídeo).
// Uso: npm run build && node tests/e2e/city.mjs
import { chromium } from "playwright";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve("dist");
const OUT = path.resolve("tests/e2e/output");
const PORT = 4327;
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
const page = await browser.newPage({ viewport: { width: 640, height: 360 }, deviceScaleFactor: 1 });
page.setDefaultTimeout(120_000); // CI lento: clique e espera com folga
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => {
  if (m.type() === "error" && !/getBoundingBoxRenderer|getOutlineRenderer/.test(m.text())) errors.push(m.text());
});
const until = (fn, arg, timeout = 180_000) => page.waitForFunction(fn, arg, { timeout, polling: 200 });
const city = () => page.evaluate(() => window.__gco.city());

await page.goto(`http://localhost:${PORT}/?test=1&autostart=1&dynres=0&quality=low`);
await until(() => window.__gco?.state() === "playing" && window.__gco.cityReady(), null, 300_000);
check("personagens carregados e cidade ligada", true);
await page.evaluate(() => window.__gco.teleport(-10, 34, Math.PI / 2));

// pedestres e trânsito
await until(() => window.__gco.city().people >= 4 && window.__gco.city().traffic >= 3);
let c = await city();
check("pedestres e carros do trânsito em volta do jogador", c.people >= 4 && c.traffic >= 3, `${c.people} pessoas, ${c.traffic} carros`);
const p0 = await page.evaluate(() => window.__gco.nearestPerson());
await page.waitForTimeout(6000);
const p1 = await page.evaluate((id) => window.__gco.personPos(id), p0.id);
check("pedestres andam pelas calçadas", p1 && Math.hypot(p1.x - p0.x, p1.z - p0.z) > 0.5, p1 ? `${Math.hypot(p1.x - p0.x, p1.z - p0.z).toFixed(1)} m` : "sumiu");
c = await city();
check("carros do trânsito andando", c.trafficMoving >= 1, `${c.trafficMoving} em movimento`);
// ninguém atravessa ninguém (v0.10.1): em várias amostras, duas pessoas de pé
// nunca ficam a menos de 0,5 m uma da outra (os corpos têm 0,3 m de raio)
let closestPair = Infinity;
let pairNote = "";
for (let k = 0; k < 12; k++) {
  const ps = (await page.evaluate(() => window.__gco.people())).filter((q) => q.alive && !q.lying);
  for (let i = 0; i < ps.length; i++)
    for (let j = i + 1; j < ps.length; j++) {
      const a = ps[i];
      const b = ps[j];
      if (Math.abs(a.y - b.y) > 1.5) continue;
      const d = Math.hypot(a.x - b.x, a.z - b.z);
      if (d < closestPair) {
        closestPair = d;
        pairNote = `${a.role}/${a.state} e ${b.role}/${b.state}`;
      }
    }
  await page.evaluate(() => window.__gco.simTime()).then((t0) => until((t) => window.__gco.simTime() > t + 0.4, t0, 30_000));
}
check("pessoas de pé não se atravessam", closestPair > 0.5, `par mais perto a ${closestPair.toFixed(2)} m (${pairNote})`);
// de propósito: duas pessoas andando postas no mesmo ponto se afastam logo
const two = (await page.evaluate(() => window.__gco.people())).filter((q) => q.alive && !q.lying && q.role === "pedestre" && q.state === "andar").slice(0, 2);
if (two.length === 2) {
  await page.evaluate(([a, b]) => {
    window.__gco.placePerson(a.id, a.x, a.z);
    window.__gco.placePerson(b.id, a.x + 0.05, a.z);
  }, two);
  await page.evaluate(() => window.__gco.simTime()).then((t0) => until((t) => window.__gco.simTime() > t + 0.3, t0, 30_000));
  const after = (await page.evaluate(() => window.__gco.people())).filter((q) => q.id === two[0].id || q.id === two[1].id);
  const d = after.length === 2 ? Math.hypot(after[0].x - after[1].x, after[0].z - after[1].z) : 0;
  check("duas pessoas postas no mesmo ponto se separam", d >= 0.6, `${d.toFixed(2)} m depois de 0,3 s`);
} else check("duas pessoas postas no mesmo ponto se separam", false, "não havia dois pedestres andando");
// o jogador não entra em quem está sentado na cadeira de praia: é barrado
await page.evaluate(() => window.__gco.teleport(0, -12, Math.PI));
const seated = await page.evaluate(() => window.__gco.spawnBather("cadeira"));
if (seated) {
  const sp0 = await page.evaluate((id) => window.__gco.personPos(id), seated);
  await page.evaluate((p) => window.__gco.teleport(p.x + 0.1, p.z, Math.PI), sp0);
  await page.evaluate(() => window.__gco.simTime()).then((t0) => until((t) => window.__gco.simTime() > t + 0.5, t0, 30_000));
  const me = await page.evaluate(() => window.__gco.player());
  const sp1 = (await page.evaluate(() => window.__gco.people())).find((q) => q.id === seated);
  const dd = sp1 ? Math.hypot(me.x - sp1.x, me.z - sp1.z) : 0;
  // se a pessoa continuou sentada, ela não saiu do lugar: quem saiu foi o jogador
  const stayed = sp1 && sp1.state === "parado" ? Math.hypot(sp1.x - sp0.x, sp1.z - sp0.z) < 0.05 : true;
  check("o jogador não entra em quem está sentado (é barrado, e a pessoa fica na cadeira)", dd >= 0.55 && stayed, `${dd.toFixed(2)} m entre os dois, ${sp1?.state ?? "sumiu"}`);
} else check("o jogador não entra em quem está sentado (é barrado, e a pessoa fica na cadeira)", false, "não deu para pôr alguém na cadeira");
await page.evaluate(() => window.__gco.teleport(-10, 34, Math.PI / 2));
// som: motor dos carros em volta (vozes presas aos carros mais próximos)
// (o som só toca para carros a menos de 55 m; se nenhum passou perto, o jogador
// vai até a calçada ao lado do carro mais próximo, sem depender do acaso)
let heard = await until(() => window.__gco.audio().traffic >= 1, null, 45_000).then(() => true, () => false);
let near = await page.evaluate(() => window.__gco.nearestTraffic());
if (!heard && near) {
  await page.evaluate((n) => window.__gco.teleport(n.x + Math.cos(n.yaw) * 6, n.z - Math.sin(n.yaw) * 6, n.yaw), near);
  heard = await until(() => window.__gco.audio().traffic >= 1, null, 60_000).then(() => true, () => false);
  near = await page.evaluate(() => window.__gco.nearestTraffic());
}
const snd = await page.evaluate(() => window.__gco.audio());
check("motor dos carros do trânsito soando perto do jogador", snd.ctx !== "none" && snd.traffic >= 1, `áudio ${snd.ctx}, ${snd.traffic} vozes, carro mais perto a ${near ? near.d.toFixed(0) : "?"} m`);

// combate: chega perto do pedestre mais próximo, num lugar com a linha de tiro
// livre, mira e atira até ele cair. Antes o jogador ia sempre para 5 m a oeste
// do pedestre, sem olhar o que havia no meio: no CI do commit bed4e50, com um
// pedestre andando na calçada, as 14 balas bateram em algo antes dele
const target = await page.evaluate(() => window.__gco.nearestPerson());
let shotSpot = null;
for (const [ox, oz] of [[-5, 0], [5, 0], [0, -5], [0, 5], [-3.5, -3.5], [3.5, -3.5], [-3.5, 3.5], [3.5, 3.5]]) {
  const tp = await page.evaluate((id) => window.__gco.personPos(id), target.id);
  if (!tp?.alive) break;
  await page.evaluate(([x, z, yaw]) => window.__gco.teleport(x, z, yaw), [tp.x + ox, tp.z + oz, Math.atan2(-ox, -oz)]);
  const lof = await page.evaluate((id) => window.__gco.lineOfFire(id), target.id);
  if (lof?.clear) {
    shotSpot = { ox, oz };
    break;
  }
  console.log(`   linha de tiro de (${ox}, ${oz}) bloqueada: ${JSON.stringify(lof)}`);
}
await page.evaluate(() => window.__gco.simTime()).then((t0) => until((t) => window.__gco.simTime() > t + 0.3, t0, 30_000));
let shots = 0;
check("jogador começa de mãos vazias", (await city()).weapon === "punhos", (await city()).weapon);
await page.evaluate(() => window.__gco.setArmed(true));
const ammoBefore = await city();
// segura a mira (botão direito), espera a câmera ir para o ombro e atira
await page.mouse.move(320, 180);
await page.mouse.down({ button: "right" });
await page.waitForTimeout(700);
for (; shots < 16; shots++) {
  const tp = await page.evaluate((id) => window.__gco.personPos(id), target.id);
  if (!tp || !tp.alive) break;
  await page.evaluate((t) => window.__gco.aimAt(t.x, t.y + 1.25, t.z), tp);
  await page.waitForTimeout(200);
  await page.evaluate((t) => window.__gco.aimAt(t.x, t.y + 1.25, t.z), await page.evaluate((id) => window.__gco.personPos(id), target.id) ?? tp);
  await page.mouse.down({ button: "left" });
  await page.mouse.up({ button: "left" });
  await page.waitForTimeout(350);
}
await page.mouse.up({ button: "right" });
c = await city();
const dead = await page.evaluate((id) => window.__gco.personPos(id), target.id);
const lofEnd = dead?.alive ? await page.evaluate((id) => window.__gco.lineOfFire(id), target.id) : null;
check("tiro de pistola derruba um pedestre", !dead || !dead.alive, `${shots} disparos, ${shotSpot ? `de (${shotSpot.ox}, ${shotSpot.oz}) m do alvo` : "nenhum lugar com a linha livre"}${lofEnd ? `; linha no fim: ${JSON.stringify(lofEnd)}` : ""}`);
check("munição gasta", c.ammo + c.reserve < ammoBefore.ammo + ammoBefore.reserve, `${ammoBefore.ammo + ammoBefore.reserve} → ${c.ammo + c.reserve} balas`);
check("crime aumenta o alerta da polícia", c.wanted >= 1, `alerta ${c.wanted}`);
await page.screenshot({ path: path.join(OUT, "cidade-tiro.png"), timeout: 120_000 });

// sangue: gotas e manchas no chão (o quadrado vermelho antigo não existe mais) e poça debaixo do corpo
const blood = await page.evaluate(() => ({ ...window.__gco.blood(), oldSquare: !!window.__gco.scene().getMeshByName("fx-sangue") }));
check("tiro faz sangrar: gotas e manchas no chão, sem o quadrado vermelho", blood.splats >= 1 && !blood.oldSquare, `${blood.drops} gotas no ar, ${blood.splats} manchas`);
await until(() => window.__gco.blood().pools >= 1, null, 120_000).catch(() => null);
check("poça de sangue debaixo de quem morreu", (await page.evaluate(() => window.__gco.blood())).pools >= 1);

// briga: soco num pedestre de sangue quente → ele vem e bate de volta.
// Antes, o alerta do tiro (2 estrelas) é zerado: com ele, os policiais atiram
// no jogador, e tiro perto faz até quem está brigando fugir (é a regra do jogo).
// Pelas mesmas regras, quem está deitado na toalha ou já ferido (vida 44 ou
// menos, que cai abaixo de 30 com o soco) foge em vez de brigar: fica de fora.
await page.evaluate(() => { window.__gco.setArmed(false); window.__gco.clearWanted(); });
const fighter = await page.evaluate(() => {
  const pl = window.__gco.player();
  return window.__gco.people().filter((p) => p.alive && (p.role === "pedestre" || p.role === "banhista") && p.temper < 0.6 && !p.lying && p.health > 44).map((p) => ({ ...p, d: Math.hypot(p.x - pl.x, p.z - pl.z) })).sort((a, b) => a.d - b.d)[0] ?? null;
});
if (fighter) {
  await page.evaluate((f) => window.__gco.teleport(f.x - 1.2, f.z, Math.PI / 2), fighter);
  const hp0 = await page.evaluate(() => window.__gco.playerHealth());
  await page.evaluate((id) => window.__gco.punchPerson(id), fighter.id);
  const hit = await until((h) => window.__gco.playerHealth() < h, hp0, 150_000).then(() => true, () => false);
  const st = await page.evaluate((id) => window.__gco.people().find((p) => p.id === id)?.state, fighter.id);
  const who = `${fighter.role} ${fighter.id} (estado ${fighter.state}, vida ${fighter.health}, gênio ${fighter.temper.toFixed(2)}, ${fighter.lying ? "deitado" : fighter.activity ?? "de pé"}, a ${fighter.d.toFixed(1)} m)`;
  check("pessoa socada revida e machuca o jogador", hit, `${who}; estado ${st}, vida ${hp0} → ${await page.evaluate(() => window.__gco.playerHealth())}`);
  // jogador saca a arma: quem estava brigando foge. Se a briga já tinha acabado
  // (o navegador sem GPU é lento e a briga tem duração), soca de novo para recomeçar.
  const inFight = (id) => ["brigar", "atingido"].includes(window.__gco.people().find((p) => p.id === id)?.state);
  if (!(await page.evaluate(inFight, fighter.id))) {
    const f2 = await page.evaluate((id) => window.__gco.personPos(id), fighter.id);
    if (f2) await page.evaluate((f) => window.__gco.teleport(f.x - 1.2, f.z, Math.PI / 2), f2);
    await page.evaluate((id) => window.__gco.punchPerson(id), fighter.id);
    await until(inFight, fighter.id, 30_000).catch(() => null);
  }
  const stArm = await page.evaluate((id) => window.__gco.people().find((p) => p.id === id)?.state, fighter.id);
  await page.evaluate(() => window.__gco.setArmed(true));
  const fled = await until((id) => window.__gco.people().find((p) => p.id === id)?.state === "fugir", fighter.id, 120_000).then(() => true, () => false);
  check("com a arma na mão, quem brigava foge", fled, `estado ao sacar: ${stArm}, depois: ${await page.evaluate((id) => window.__gco.people().find((p) => p.id === id)?.state, fighter.id)}`);
} else check("pessoa socada revida e machuca o jogador", false, "nenhum pedestre por perto");

// polícia: alerta 2 → viaturas chegam e policiais descem
await page.evaluate(() => window.__gco.setWanted(2));
await until(() => window.__gco.city().policeCars >= 1);
check("viatura sai para perseguir", true);
const siren = await until(() => window.__gco.audio().siren, null, 60_000).then(() => true, () => false);
check("sirene da viatura tocando", siren);
await until(() => window.__gco.city().police >= 1 || window.__gco.city().health < 100, null, 240_000);
c = await city();
check("policiais chegam (ou já atiram no jogador)", c.police >= 1 || c.health < 100, `${c.police} policiais, vida ${c.health}`);
await page.screenshot({ path: path.join(OUT, "cidade-policia.png"), timeout: 120_000 });

// hospital: vida zerada → volta no hospital, sem alerta e com a conta paga
const before = (await city()).money;
await page.evaluate(() => window.__gco.hurtPlayer(500));
await until(() => window.__gco.city().health === 100 && window.__gco.city().wanted === 0, null, 120_000);
c = await city();
const pos = await page.evaluate(() => window.__gco.player());
const trip = await page.evaluate(() => window.__gco.lastTrip());
const spot = trip?.exit ?? { x: NaN, z: NaN };
check("morto: volta no hospital com vida cheia, alerta zerado e conta paga", c.money <= before && trip?.kind === "hospital" && Math.hypot(pos.x - spot.x, pos.z - spot.z) < 3, `${trip?.name ?? "?"}: R$ ${before} → ${c.money}`);
// v0.11.0: na cidade é o Hospital da Orla; a saída é na calçada, fora dos prédios, e dá para sair andando
const wall = await page.evaluate(() => window.__gco.wallGap());
check("depois do hospital, o jogador está na calçada em frente ao Hospital da Orla", wall >= 1.2 && trip?.name === "Hospital da Orla", `a ${wall.toFixed(1)} m da parede, em (${pos.x.toFixed(0)}, ${pos.z.toFixed(0)})`);
await page.keyboard.down("KeyW");
await page.evaluate(() => window.__gco.simTime()).then((t0) => until((t) => window.__gco.simTime() > t + 2, t0, 60_000));
await page.keyboard.up("KeyW");
const walked = await page.evaluate(() => window.__gco.player());
check("depois do hospital, o jogador sai andando (não fica preso)", Math.hypot(walked.x - pos.x, walked.z - pos.z) > 1.5, `${Math.hypot(walked.x - pos.x, walked.z - pos.z).toFixed(1)} m em 2 s`);
check("nenhum erro no console", errors.length === 0, errors.slice(0, 3).join(" | "));

await browser.close();
server.close();
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} verificações da cidade passaram.`);
process.exit(failed ? 1 : 0);
