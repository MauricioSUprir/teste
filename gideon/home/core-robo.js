// GIDEON Core — Digital Robot (módulo 77, parte 1, decisão 029): um robô 100% virtual com rodas, LIDAR, câmera e para-choque,
// andando num ambiente com obstáculos. Mostra falhas (roda fraca, sensor com ruído, setor cego, rodas escorregando), monta o próprio
// mapa com o LIDAR e compara estratégias de controle (reativo, seguir parede e planejar rota com A*). Roda inteiro no aparelho.
import * as THREE from "./vendor/three-core.js";

const el = (tag, props = {}, filhos = []) => { const e = Object.assign(document.createElement(tag), props); e.append(...filhos.filter((f) => f != null)); return e; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const relAng = (a) => Math.atan2(Math.sin(a), Math.cos(a)); // ângulo entre -π e π
const num = (n, c = 1) => Number(n).toLocaleString("pt-BR", { minimumFractionDigits: c, maximumFractionDigits: c });

// números aleatórios com semente: a comparação das estratégias usa exatamente o mesmo ruído para todas
function rng(semente) {
  let a = semente >>> 0;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// ---------- mundo: arena de 12 x 12 m ----------
const TAM = 12, CEL = 0.2, NG = Math.round(TAM / CEL);
const R = { raio: 0.25, eixo: 0.42, vmax: 0.9, alcance: 4, raios: 36 };
const caixa = (x, y, w, h) => ({ t: "c", x, y, w, h });
const pilar = (x, y, r) => ({ t: "p", x, y, r });
const BORDAS = [caixa(-0.4, -0.4, TAM + 0.8, 0.4), caixa(-0.4, TAM, TAM + 0.8, 0.4), caixa(-0.4, 0, 0.4, TAM), caixa(TAM, 0, 0.4, TAM)];
const AMBIENTES = {
  sala: { nome: "Sala", inicio: [1.2, 1.2, 0.8], alvo: [10.6, 10.4],
    obst: () => [caixa(3, 2.4, 3.2, 1.1), caixa(7.6, 5.6, 1.1, 3.6), caixa(1.6, 7.2, 3.6, 0.7), pilar(6.2, 3.8, 0.4), pilar(9.4, 2.8, 0.35), pilar(4.6, 9.8, 0.45), caixa(9.2, 9.6, 0.6, 2.4)] },
  labirinto: { nome: "Labirinto", inicio: [1.1, 1.1, 1.57], alvo: [10.9, 10.9],
    obst: () => [caixa(2.2, 0, 0.3, 8.6), caixa(4.6, 3.4, 0.3, 8.6), caixa(7, 0, 0.3, 8.6), caixa(9.4, 3.4, 0.3, 8.6)] },
  armazem: { nome: "Armazém", inicio: [1, 6, 0], alvo: [11.1, 6.2],
    obst: () => [caixa(3, 0.9, 0.8, 4.1), caixa(3, 6.3, 0.8, 4.8), caixa(5.8, 0.9, 0.8, 1.3), caixa(5.8, 3.5, 0.8, 7.6), caixa(8.6, 0.9, 0.8, 7.5), caixa(8.6, 9.7, 0.8, 1.4),
      caixa(4.3, 3.6, 0.6, 0.6), caixa(7.1, 7.4, 0.6, 0.6), caixa(10.1, 2.6, 0.6, 0.6)] },
  aleatorio: { nome: "Aleatório", inicio: [1.1, 1.1, 0.8], alvo: [10.9, 10.9],
    obst: (rand) => {
      const o = [];
      for (let tent = 0; o.length < 14 && tent < 400; tent++) {
        const p = rand() < 0.45 ? pilar(1 + rand() * 10, 1 + rand() * 10, 0.25 + rand() * 0.4) : caixa(0.6 + rand() * 9.8, 0.6 + rand() * 9.8, 0.4 + rand() * 1.9, 0.4 + rand() * 1.9);
        if (distObst(p, 1.1, 1.1) > 1.3 && distObst(p, 10.9, 10.9) > 1.3 && (p.t === "p" || (p.x + p.w < TAM - 0.3 && p.y + p.h < TAM - 0.3))) o.push(p);
      }
      return o;
    } },
};
function distObst(o, x, y) { // distância até a superfície do obstáculo (negativa = dentro)
  if (o.t === "p") return Math.hypot(x - o.x, y - o.y) - o.r;
  const dx = Math.max(o.x - x, 0, x - (o.x + o.w)), dy = Math.max(o.y - y, 0, y - (o.y + o.h));
  if (dx === 0 && dy === 0) return -Math.min(x - o.x, o.x + o.w - x, y - o.y, o.y + o.h - y);
  return Math.hypot(dx, dy);
}
function normalObst(o, x, y) { // para onde empurrar o robô para fora
  if (o.t === "p") { const dx = x - o.x, dy = y - o.y, n = Math.hypot(dx, dy) || 1; return [dx / n, dy / n]; }
  const cx = clamp(x, o.x, o.x + o.w), cy = clamp(y, o.y, o.y + o.h);
  if (cx !== x || cy !== y) { const dx = x - cx, dy = y - cy, n = Math.hypot(dx, dy) || 1; return [dx / n, dy / n]; }
  const m = [[x - o.x, -1, 0], [o.x + o.w - x, 1, 0], [y - o.y, 0, -1], [o.y + o.h - y, 0, 1]].sort((a, b) => a[0] - b[0])[0];
  return [m[1], m[2]];
}
function lancarRaio(obst, x, y, ang, max) { // LIDAR: distância até o primeiro obstáculo nessa direção
  const dx = Math.cos(ang), dy = Math.sin(ang); let melhor = max;
  for (const o of obst) {
    if (o.t === "p") {
      const fx = x - o.x, fy = y - o.y, b = fx * dx + fy * dy, c = fx * fx + fy * fy - o.r * o.r, disc = b * b - c;
      if (disc >= 0) { const t = -b - Math.sqrt(disc); if (t > 0 && t < melhor) melhor = t; }
      continue;
    }
    let t0 = -Infinity, t1 = Infinity;
    if (Math.abs(dx) < 1e-9) { if (x < o.x || x > o.x + o.w) continue; } else { let a = (o.x - x) / dx, b = (o.x + o.w - x) / dx; if (a > b) [a, b] = [b, a]; t0 = Math.max(t0, a); t1 = Math.min(t1, b); }
    if (Math.abs(dy) < 1e-9) { if (y < o.y || y > o.y + o.h) continue; } else { let a = (o.y - y) / dy, b = (o.y + o.h - y) / dy; if (a > b) [a, b] = [b, a]; t0 = Math.max(t0, a); t1 = Math.min(t1, b); }
    if (t1 >= t0 && t0 > 0 && t0 < melhor) melhor = t0;
  }
  return melhor;
}

// ---------- simulação ----------
const ESTRATEGIAS = { manual: "Dirigir na mão", reativo: "Reativo (vai e desvia)", parede: "Seguir parede", rota: "Planejar rota (A*)" };
function novaSim(conf, semente = 7) {
  const amb = AMBIENTES[conf.ambiente];
  const obstMapa = amb.obst(rng(conf.sementeMapa));
  const [x, y, th] = amb.inicio;
  return { conf, amb, rand: rng(semente), obst: [...BORDAS, ...obstMapa], obstMapa, x, y, th, ex: x, ey: y, eth: th, alvo: [...(conf.alvo ?? amb.alvo)],
    grade: new Float32Array(NG * NG), lidar: new Float32Array(R.raios).fill(R.alcance), t: 0, dist: 0, colisoes: 0, emContato: false,
    chegou: null, parado: false, rota: [], ultimoPlano: -9, modo: "ir", dHit: 0, tHit: 0, status: "Pronto", rastro: [], v: 0, giro: 0, devagar: 0, preso: false };
}
const angRaio = (i) => (i / R.raios) * Math.PI * 2; // 0 = frente do robô, sentido anti-horário
function minEntre(s, centro, meia) { // menor distância do LIDAR num setor (relativo à frente do robô)
  let m = R.alcance;
  for (let i = 0; i < R.raios; i++) if (Math.abs(relAng(angRaio(i) - centro)) <= meia && s.lidar[i] < m) m = s.lidar[i];
  return m;
}
function rodas(v, w) { // velocidade e giro → velocidade de cada roda (esquerda, direita)
  let e = v - (w * R.eixo) / 2, d = v + (w * R.eixo) / 2;
  const k = Math.max(Math.abs(e), Math.abs(d)) / R.vmax; if (k > 1) { e /= k; d /= k; }
  return [e, d];
}
function lerLidar(s) {
  const f = s.conf.falhas;
  for (let i = 0; i < R.raios; i++) {
    const a = relAng(angRaio(i));
    let d = lancarRaio(s.obst, s.x, s.y, s.th + a, R.alcance);
    if (f.cego && a > -1.2 && a < -0.15) d = R.alcance; // setor cego: frente-direita não vê nada
    if (f.ruido) { d *= 1 + (s.rand() - 0.5) * 0.3; if (s.rand() < 0.05) d = 0.3 + s.rand() * R.alcance; }
    s.lidar[i] = clamp(d, 0.05, R.alcance);
  }
}
const marcar = (s, x, y, v) => { const i = Math.floor(x / CEL), j = Math.floor(y / CEL); if (i < 0 || j < 0 || i >= NG || j >= NG) return; const k = j * NG + i; s.grade[k] = clamp(s.grade[k] + v, -1, 1.5); };
function mapear(s) { // o mapa é montado com a posição que o robô ACHA que tem (odometria): se ela erra, o mapa entorta
  for (let i = 0; i < R.raios; i++) {
    const a = s.eth + angRaio(i), d = s.lidar[i], c = Math.cos(a), sn = Math.sin(a);
    for (let r = 0; r < d - CEL * 0.6; r += CEL * 0.5) marcar(s, s.ex + c * r, s.ey + sn * r, -0.12);
    if (d < R.alcance - 0.01) marcar(s, s.ex + c * d, s.ey + sn * d, 0.25); // precisa ver de novo para virar parede (ruído não cria parede falsa)
  }
}
function passo(s, dt, manual) {
  let pedido = [0, 0];
  if (!s.parado) pedido = s.conf.estrategia === "manual" ? (manual ? manual() : [0, 0]) : CONTROLES[s.conf.estrategia](s, dt);
  const [ve, vd] = pedido.map((v) => clamp(v, -R.vmax, R.vmax));
  // os sensores das rodas (encoders) medem a roda de verdade: a roda fraca aparece; o escorregão e o empurrão da parede, não
  const me = ve * (s.conf.falhas.roda ? 0.55 : 1), md = vd;
  let re = me, rd = md;
  if (s.conf.falhas.escorrega) { re *= 1 + (s.rand() - 0.5) * 0.5; rd *= 1 + (s.rand() - 0.5) * 0.5; }
  const v = (re + rd) / 2, w = (rd - re) / R.eixo, x0 = s.x, y0 = s.y;
  s.th = relAng(s.th + w * dt); s.x += v * Math.cos(s.th) * dt; s.y += v * Math.sin(s.th) * dt;
  let bateu = false;
  for (const o of s.obst) { const d = distObst(o, s.x, s.y); if (d < R.raio) { bateu = true; const [nx, ny] = normalObst(o, s.x, s.y); s.x += nx * (R.raio - d); s.y += ny * (R.raio - d); } }
  if (bateu && !s.emContato) s.colisoes++;
  s.emContato = bateu;
  s.dist += Math.hypot(s.x - x0, s.y - y0); s.v = v; s.giro = w;
  const vm = (me + md) / 2, wm = (md - me) / R.eixo; // odometria
  s.eth = relAng(s.eth + wm * dt); s.ex += vm * Math.cos(s.eth) * dt; s.ey += vm * Math.sin(s.eth) * dt;
  const antes = s.t; s.t += dt;
  if (Math.floor(s.t / 0.1) !== Math.floor(antes / 0.1)) {
    lerLidar(s); mapear(s);
    const ult = s.rastro[s.rastro.length - 1];
    if (!ult || Math.hypot(ult[0] - s.x, ult[1] - s.y) > 0.08) { s.rastro.push([s.x, s.y]); if (s.rastro.length > 700) s.rastro.shift(); }
  }
  // chegou? o robô decide pela posição que ACHA que tem; a avaliação usa a posição de verdade
  const dReal = Math.hypot(s.alvo[0] - s.x, s.alvo[1] - s.y);
  if (s.conf.estrategia === "manual") { if (dReal < 0.45 && s.chegou === null) { s.chegou = s.t; s.status = `Chegou em ${num(s.t)} s`; } return; }
  if (!s.parado && Math.hypot(s.alvo[0] - s.ex, s.alvo[1] - s.ey) < 0.3) {
    s.parado = true;
    if (dReal < 0.5) { s.chegou = s.t; s.status = `Chegou em ${num(s.t)} s`; }
    else s.status = `Parou achando que chegou, mas está a ${num(dReal)} m do alvo (erro da odometria)`;
  }
  s.devagar = Math.abs(v) < 0.04 ? s.devagar + dt : 0;
  s.preso = !s.parado && s.devagar > 8;
  if (s.preso) s.status = "Parece preso: quase parado há mais de 8 s";
}

// ---------- estratégias de controle (todas usam só o que o robô sente: odometria e LIDAR) ----------
function ctlReativo(s) { // campo de forças: o alvo puxa, os obstáculos perto empurram
  const gx = s.alvo[0] - s.ex, gy = s.alvo[1] - s.ey, dg = Math.hypot(gx, gy) || 1;
  const ux = gx / dg, uy = gy / dg; let fx = ux, fy = uy;
  for (let i = 0; i < R.raios; i++) {
    const d = s.lidar[i]; if (d >= 1.3) continue;
    const a = s.eth + angRaio(i), cx = Math.cos(a), cy = Math.sin(a), k = 0.9 * (1 / d - 1 / 1.3);
    fx -= cx * k; fy -= cy * k;
    // empurrão de lado (para contornar em vez de travar na frente do obstáculo), para o lado que fica mais perto do alvo
    let tx = -cy, ty = cx; if (tx * ux + ty * uy < 0) { tx = -tx; ty = -ty; }
    fx += tx * k * 0.7; fy += ty * k * 0.7;
  }
  const err = relAng(Math.atan2(fy, fx) - s.eth), frente = minEntre(s, 0, 0.35);
  if (!s.preso) s.status = "Indo para o alvo e desviando";
  if (frente < 0.55 || Math.abs(err) > 2.3) { // de cara com o obstáculo ou força para trás: gira sempre para o mesmo lado (o mais livre), senão treme no lugar
    if (!s.giroFixo) { const esq = minEntre(s, 0.9, 0.5), dir = minEntre(s, -0.9, 0.5), aG = relAng(Math.atan2(gy, gx) - s.eth); s.giroFixo = esq > dir + 0.2 ? 1 : dir > esq + 0.2 ? -1 : aG >= 0 ? 1 : -1; }
    return rodas(frente > 0.55 ? 0.15 : 0, 1.6 * s.giroFixo);
  }
  s.giroFixo = 0;
  return rodas(R.vmax * 0.8 * Math.max(0, Math.cos(err)) * clamp((frente - 0.3) / 0.8, 0, 1), clamp(2.5 * err, -2.5, 2.5));
}
function ctlParede(s) { // vai reto para o alvo; se bater, contorna o obstáculo pelo lado que vira para o alvo (ideia do algoritmo "Bug")
  const gx = s.alvo[0] - s.ex, gy = s.alvo[1] - s.ey, dg = Math.hypot(gx, gy), aG = relAng(Math.atan2(gy, gx) - s.eth);
  const frente = minEntre(s, 0, 0.4);
  if (s.modo === "ir") {
    if (frente < 0.65) { // bateu: escolhe o lado (obstáculo à direita = vira à esquerda); se a última volta demorou, troca
      s.modo = "contornar"; s.dHit = dg; s.tHit = s.t;
      s.lado = s.trocarLado ? -(s.lado || 1) : (aG >= 0 ? 1 : -1); s.trocarLado = false;
    } else { if (!s.preso) s.status = "Indo reto para o alvo"; return rodas(R.vmax * 0.85 * Math.max(0.15, Math.cos(aG)), clamp(2.2 * aG, -2.2, 2.2)); }
  }
  const L = s.lado || 1; // 1 = obstáculo do lado direito; -1 = do lado esquerdo
  if (!s.preso) s.status = `Contornando o obstáculo pela ${L > 0 ? "esquerda" : "direita"} (parede do lado ${L > 0 ? "direito" : "esquerdo"})`;
  const livre = minEntre(s, aG, 0.22) > Math.min(dg, 1.6);
  if (livre && dg < s.dHit - 0.3 && s.t - s.tHit > 1) { s.modo = "ir"; return [0, 0]; }
  if (s.t - s.tHit > 25) { s.modo = "ir"; s.trocarLado = true; return [0, 0]; } // volta longa demais: na próxima batida, tenta o outro lado
  if (frente < 0.5) return rodas(0.05, 1.6 * L);
  const lado = Math.min(minEntre(s, -L * Math.PI / 2, 0.3), minEntre(s, -L * 0.75, 0.25) * 0.8);
  return rodas(R.vmax * 0.6, clamp(-2.2 * L * (lado - 0.5), -1.8, 1.8));
}
const celula = (x, y) => [clamp(Math.floor(x / CEL), 0, NG - 1), clamp(Math.floor(y / CEL), 0, NG - 1)];
function planejar(s) { // A* na grade que o robô montou; lugar ainda não visto conta como livre (otimista)
  // parede vista + 1 célula = proibido; até 3 células da parede = permitido, mas caro (a rota prefere o meio do corredor)
  const bloq = new Uint8Array(NG * NG), custo = new Float32Array(NG * NG);
  for (let j = 0; j < NG; j++) for (let i = 0; i < NG; i++) {
    if (i === 0 || j === 0 || i === NG - 1 || j === NG - 1) bloq[j * NG + i] = 1;
    if (s.grade[j * NG + i] > 0.35) for (let dj = -3; dj <= 3; dj++) for (let di = -3; di <= 3; di++) {
      const a = i + di, b = j + dj, d2 = di * di + dj * dj; if (a < 0 || b < 0 || a >= NG || b >= NG || d2 > 10) continue;
      if (d2 <= 2) bloq[b * NG + a] = 1; else custo[b * NG + a] = Math.max(custo[b * NG + a], d2 <= 5 ? 4 : 1.5);
    }
  }
  const [si, sj] = celula(s.ex, s.ey), [gi, gj] = celula(s.alvo[0], s.alvo[1]), ini = sj * NG + si, fim = gj * NG + gi;
  for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const a = si + di, b = sj + dj; if (a > 0 && b > 0 && a < NG - 1 && b < NG - 1) bloq[b * NG + a] = 0; } // saindo de perto da parede
  bloq[fim] = 0;
  const g = new Float32Array(NG * NG).fill(Infinity), de = new Int32Array(NG * NG).fill(-1), fechado = new Uint8Array(NG * NG);
  const h = (k) => { const dx = Math.abs((k % NG) - gi), dy = Math.abs(Math.floor(k / NG) - gj); return Math.max(dx, dy) + 0.414 * Math.min(dx, dy); };
  const pilha = [[h(ini), ini]]; g[ini] = 0;
  const sobe = (i) => { while (i > 0) { const p = (i - 1) >> 1; if (pilha[p][0] <= pilha[i][0]) break; [pilha[p], pilha[i]] = [pilha[i], pilha[p]]; i = p; } };
  const desce = () => { const top = pilha[0], ult = pilha.pop(); if (pilha.length) { pilha[0] = ult; let i = 0; for (;;) { const a = 2 * i + 1, b = a + 1; let m = i; if (a < pilha.length && pilha[a][0] < pilha[m][0]) m = a; if (b < pilha.length && pilha[b][0] < pilha[m][0]) m = b; if (m === i) break; [pilha[m], pilha[i]] = [pilha[i], pilha[m]]; i = m; } } return top; };
  while (pilha.length) {
    const [, k] = desce(); if (fechado[k]) continue; fechado[k] = 1;
    if (k === fim) break;
    const ci = k % NG, cj = Math.floor(k / NG);
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      if (!di && !dj) continue;
      const a = ci + di, b = cj + dj; if (a < 0 || b < 0 || a >= NG || b >= NG) continue;
      const n = b * NG + a; if (bloq[n] || fechado[n]) continue;
      if (di && dj && (bloq[cj * NG + a] || bloq[b * NG + ci])) continue; // não corta quina
      const ng = g[k] + (di && dj ? 1.414 : 1) * (1 + custo[n]);
      if (ng < g[n]) { g[n] = ng; de[n] = k; pilha.push([ng + h(n), n]); sobe(pilha.length - 1); }
    }
  }
  if (!fechado[fim]) return [];
  const rota = []; for (let k = fim; k !== -1; k = de[k]) rota.push([((k % NG) + 0.5) * CEL, (Math.floor(k / NG) + 0.5) * CEL]);
  rota.reverse(); rota[rota.length - 1] = [...s.alvo];
  return rota;
}
function ctlRota(s) {
  if (s.t - s.ultimoPlano > 0.5 || !s.rota.length) { s.rota = planejar(s); s.ultimoPlano = s.t; }
  if (!s.rota.length) { if (!s.preso) s.status = "Sem caminho conhecido: girando para olhar em volta"; return rodas(0, 1.2); }
  while (s.rota.length > 1 && Math.hypot(s.rota[0][0] - s.ex, s.rota[0][1] - s.ey) < 0.55) s.rota.shift();
  const [px, py] = s.rota[0], err = relAng(Math.atan2(py - s.ey, px - s.ex) - s.eth), frente = minEntre(s, 0, 0.35);
  if (!s.preso) s.status = "Seguindo a rota planejada (replaneja a cada 0,5 s)";
  return rodas(R.vmax * 0.85 * Math.max(0, Math.cos(err)) ** 2 * clamp((frente - 0.28) / 0.6, 0.15, 1), clamp(3 * err, -2.5, 2.5));
}
const CONTROLES = { reativo: ctlReativo, parede: ctlParede, rota: ctlRota };

// ---------- estado e interface ----------
const conf = { ambiente: "sala", estrategia: "rota", velocidade: 1, alvo: null, sementeMapa: 11, falhas: { roda: false, ruido: false, cego: false, escorrega: false } };
let ui = null, r3 = null, deps = null, aberto = false, rodando = true, sim = null, antes = 0, acumulado = 0, ultimoPainel = 0;
const teclas = { frente: 0, tras: 0, esq: 0, dir: 0 };
const manual = () => rodas((teclas.frente - teclas.tras) * 0.8, (teclas.esq - teclas.dir) * 2);

function criarUI() {
  const css = el("style", { textContent: `
  #robo { position:fixed; inset:0; z-index:4; display:flex; flex-direction:column; background:radial-gradient(ellipse at 40% 40%, #08142e, #02040a); color:var(--g-texto); font:14px/1.45 var(--g-fonte); }
  #robo[hidden] { display:none; }
  #robo .rb-topo { position:static; pointer-events:auto; display:flex; align-items:flex-end; justify-content:space-between; gap:10px; flex-wrap:wrap; padding:max(14px, env(safe-area-inset-top)) 16px 8px; }
  #robo .rb-topo h2 { margin:8px 0 0; }
  .rb-corpo { flex:1; display:flex; min-height:0; }
  .rb-palco { position:relative; flex:1; min-width:0; background:#030713; touch-action:none; }
  .rb-palco canvas { position:absolute; inset:0; width:100%; height:100%; display:block; }
  .rb-pip { position:absolute; border:1px solid rgba(47,198,255,.55); border-radius:8px; pointer-events:none; box-shadow:0 0 18px rgba(47,198,255,.25); }
  .rb-pip span { position:absolute; left:8px; top:6px; font:700 9.5px var(--g-fonte-titulo); letter-spacing:.14em; text-transform:uppercase; color:var(--g-ciano); text-shadow:0 0 6px #000; }
  .rb-status { position:absolute; left:12px; top:10px; max-width:calc(100% - 24px); font-size:12.5px; color:var(--g-texto); background:rgba(4,10,18,.7); border:1px solid var(--g-borda); border-radius:10px; padding:5px 10px; pointer-events:none; }
  .rb-pad { position:absolute; left:14px; bottom:14px; display:grid; grid-template-columns:repeat(3, 48px); grid-template-rows:repeat(2, 48px); gap:6px; }
  .rb-pad[hidden] { display:none; }
  .rb-pad button { border-radius:12px; border:1px solid var(--g-borda-forte); background:rgba(10,16,40,.8); color:var(--g-texto); font-size:20px; cursor:pointer; touch-action:none; user-select:none; }
  .rb-pad button:active, .rb-pad button.ativo { background:rgba(31,91,255,.45); }
  .rb-lado { width:370px; overflow-y:auto; padding:0 16px 24px; }
  .rb-lado .g-cartao { padding:12px 14px; margin-bottom:12px; }
  .rb-lado h3 { margin:0 0 8px; font:700 11px var(--g-fonte-titulo); letter-spacing:.16em; text-transform:uppercase; }
  .rb-num { display:grid; grid-template-columns:repeat(4, 1fr); gap:8px; } .rb-num b { display:block; font:800 20px var(--g-fonte-titulo); }
  .rb-campos { display:grid; grid-template-columns:1fr 1fr; gap:8px; }
  .rb-campos label { font-size:12px; color:var(--g-texto-2); display:flex; flex-direction:column; gap:3px; }
  .rb-campos select { background:rgba(6,10,24,.85); color:var(--g-texto); border:1px solid var(--g-borda-forte); border-radius:8px; padding:6px; font:inherit; }
  .rb-falhas { display:grid; grid-template-columns:1fr 1fr; gap:6px 10px; font-size:13px; } .rb-falhas label { display:flex; gap:6px; align-items:center; cursor:pointer; }
  #rb-mapa { width:100%; aspect-ratio:1; border-radius:10px; display:block; cursor:crosshair; background:#050a16; image-rendering:pixelated; }
  .rb-legenda { display:flex; gap:10px; flex-wrap:wrap; font-size:12px; color:var(--g-texto-2); margin-top:6px; }
  .rb-legenda i { display:inline-block; width:10px; height:10px; border-radius:2px; margin-right:4px; vertical-align:-1px; }
  .rb-tabela { width:100%; border-collapse:collapse; font-size:13px; margin-top:8px; } .rb-tabela th, .rb-tabela td { text-align:left; padding:5px 4px; border-top:1px solid rgba(28,58,82,.5); }
  .rb-tabela th { font:700 10px var(--g-fonte-titulo); letter-spacing:.1em; text-transform:uppercase; color:var(--g-texto-2); }
  .rb-tabela .melhor td { color:var(--g-ciano); }
  @media (max-width: 760px) { .rb-corpo { flex-direction:column; overflow-y:auto; } .rb-palco { flex:0 0 48vh; } .rb-lado { width:auto; overflow:visible; } .rb-num b { font-size:17px; } }` });
  const fechar = el("button", { textContent: "✕", ariaLabel: "Fechar o robô virtual", onclick: () => fecharRobo() });
  fechar.style.cssText = "background:rgba(10,12,30,.8); border:1px solid var(--g-borda-forte); border-radius:50%; width:36px; height:36px; color:var(--g-texto); cursor:pointer";
  const btnRodar = el("button", { className: "btn", textContent: "⏸ Pausar", onclick: () => { rodando = !rodando; btnRodar.textContent = rodando ? "⏸ Pausar" : "▶ Continuar"; } });
  const pad = el("div", { className: "rb-pad", hidden: true });
  for (const [txt, k, col, lin, rot] of [["▲", "frente", 2, 1, "frente"], ["◀", "esq", 1, 2, "virar à esquerda"], ["▼", "tras", 2, 2, "ré"], ["▶", "dir", 3, 2, "virar à direita"]]) {
    const b = el("button", { textContent: txt, ariaLabel: rot }); b.style.gridColumn = col; b.style.gridRow = lin;
    const on = (e) => { e.preventDefault(); teclas[k] = 1; b.classList.add("ativo"); }, off = () => { teclas[k] = 0; b.classList.remove("ativo"); };
    b.addEventListener("pointerdown", on); b.addEventListener("pointerup", off); b.addEventListener("pointerleave", off); b.addEventListener("pointercancel", off);
    pad.append(b);
  }
  const pip = el("div", { className: "rb-pip" }, [el("span", { textContent: "câmera do robô" })]);
  const status = el("div", { className: "rb-status", textContent: "Pronto" });
  const palco = el("div", { className: "rb-palco" }, [el("canvas", { id: "rb-3d" }), status, pip, pad]);
  const sel = (rotulo, chave, opcoes, aoMudar) => {
    const s = el("select", {}, opcoes.map(([v, t]) => el("option", { value: String(v), textContent: t, selected: String(conf[chave]) === String(v) })));
    s.addEventListener("change", () => { conf[chave] = typeof conf[chave] === "number" ? Number(s.value) : s.value; aoMudar?.(); });
    return el("label", {}, [rotulo, s]);
  };
  const falha = (chave, texto) => { const c = el("input", { type: "checkbox", checked: conf.falhas[chave] }); c.addEventListener("change", () => { conf.falhas[chave] = c.checked; }); return el("label", {}, [c, texto]); };
  const resultado = el("div");
  const btnComparar = el("button", { className: "btn", textContent: "⚖️ Comparar as 3 estratégias", onclick: () => comparar(resultado, btnComparar) });
  const num4 = (id, rot) => el("div", {}, [el("span", { className: "g-apoio", textContent: rot }), el("b", { id, textContent: "—" })]);
  const lado = el("div", { className: "rb-lado" }, [
    el("section", { className: "g-cartao" }, [el("h3", { textContent: "Robô agora" }),
      el("div", { className: "rb-num" }, [num4("rb-tempo", "tempo"), num4("rb-dist", "andou"), num4("rb-bat", "batidas"), num4("rb-erro", "erro da posição")])]),
    el("section", { className: "g-cartao" }, [el("h3", { textContent: "Ambiente e controle" }),
      el("div", { className: "rb-campos" }, [
        sel("Ambiente", "ambiente", Object.entries(AMBIENTES).map(([k, a]) => [k, a.nome]), () => { conf.alvo = null; recomecar(); }),
        sel("Estratégia", "estrategia", Object.entries(ESTRATEGIAS), () => recomecar()),
        sel("Velocidade", "velocidade", [[1, "normal"], [2, "2x"], [4, "4x"]]),
      ]),
      el("div", { className: "acoes" }, [btnRodar, el("button", { className: "btn", textContent: "↺ Recomeçar", onclick: () => { if (conf.ambiente === "aleatorio") conf.sementeMapa = Math.floor(Math.random() * 1e6); recomecar(); } }),
        el("button", { className: "btn", textContent: "🎯 Alvo aleatório", onclick: alvoAleatorio })])]),
    el("section", { className: "g-cartao" }, [el("h3", { textContent: "Falhas (ligue e veja o que acontece)" }),
      el("div", { className: "rb-falhas" }, [falha("roda", "Roda esquerda fraca"), falha("ruido", "Sensor com ruído"), falha("cego", "Setor cego no LIDAR"), falha("escorrega", "Rodas escorregando")])]),
    el("section", { className: "g-cartao" }, [el("h3", { textContent: "Mapa que o robô montou" }),
      el("canvas", { id: "rb-mapa", width: 240, height: 240, title: "Toque num lugar livre para mudar o alvo" }),
      el("div", { className: "rb-legenda" }, [el("span", {}, [el("i", { style: "background:#2fc6ff" }), "parede que ele viu"]), el("span", {}, [el("i", { style: "background:#123156" }), "chão livre"]),
        el("span", {}, [el("i", { style: "background:#ffcf6e" }), "rota e onde ele acha que está"]), el("span", {}, [el("i", { style: "background:#3ddc97" }), "alvo"]),
        el("span", { textContent: "· contorno branco = o mundo de verdade · toque para mudar o alvo" })])]),
    el("section", { className: "g-cartao" }, [el("h3", { textContent: "Comparar estratégias" }),
      el("p", { className: "g-apoio", textContent: "Roda as 3 estratégias automáticas no mesmo ambiente, com o mesmo alvo e as mesmas falhas, e mostra quem chegou, em quanto tempo e quantas vezes bateu." }),
      el("div", { className: "acoes" }, [btnComparar]), resultado]),
    el("section", { className: "g-cartao" }, [el("h3", { textContent: "Como ler" }),
      el("p", { className: "g-apoio", textContent: "As linhas que saem do robô são o LIDAR: 36 feixes de laser medindo a distância até as paredes (laranja = perto). A telinha mostra a câmera da frente. O robô só sabe onde está somando o giro das rodas (odometria); quando a roda escorrega ou ele bate, essa conta erra: o anel laranja mostra onde ele ACHA que está, e o mapa sai torto. Dirigir na mão: setas ou W A S D, ou os botões na tela." })]),
  ]);
  const raiz = el("section", { id: "robo", hidden: true }, [
    el("header", { className: "rb-topo" }, [el("div", {}, [el("span", { className: "g-barra" }), el("h2", { className: "g-titulo" }, ["Digital ", el("em", { textContent: "Robot" })])]),
      el("div", { className: "acoes" }, [fechar])]),
    el("div", { className: "rb-corpo" }, [palco, lado]),
  ]);
  document.head.append(css); document.body.append(raiz);
  const mapa = raiz.querySelector("#rb-mapa");
  mapa.addEventListener("click", (e) => { // tocar no mapa muda o alvo
    const r = mapa.getBoundingClientRect(), x = ((e.clientX - r.left) / r.width) * TAM, y = (1 - (e.clientY - r.top) / r.height) * TAM;
    if (sim.obst.some((o) => distObst(o, x, y) < R.raio + 0.1)) return;
    mudarAlvo([x, y]);
  });
  return { raiz, palco, pad, pip, status, mapa, canvas3d: raiz.querySelector("#rb-3d"), q: (id) => raiz.querySelector("#" + id) };
}
function mudarAlvo(a) {
  conf.alvo = a; sim.alvo = [...a]; sim.parado = false; sim.chegou = null; sim.preso = false; sim.devagar = 0; sim.rota = []; sim.ultimoPlano = -9; sim.modo = "ir"; sim.status = "Novo alvo";
  colocarAlvo3D();
}
function alvoAleatorio() {
  for (let t = 0; t < 200; t++) {
    const x = 0.8 + Math.random() * (TAM - 1.6), y = 0.8 + Math.random() * (TAM - 1.6);
    if (Math.hypot(x - sim.x, y - sim.y) > 4 && !sim.obst.some((o) => distObst(o, x, y) < 0.6)) { mudarAlvo([x, y]); return; }
  }
}
function recomecar() {
  sim = novaSim(conf); acumulado = 0;
  if (ui) ui.pad.hidden = conf.estrategia !== "manual";
  montar3D();
}

// comparação justa: mesma semente de ruído, mesmo ambiente, alvo e falhas; até 2 minutos simulados cada
async function comparar(saida, botao) {
  botao.disabled = true; saida.replaceChildren(el("p", { className: "g-apoio carregando", textContent: "Rodando as 3 estratégias" }));
  const res = [];
  for (const est of ["reativo", "parede", "rota"]) {
    const s = novaSim({ ...conf, estrategia: est, falhas: { ...conf.falhas } }, 1234);
    let n = 0;
    while (s.t < 120 && !s.parado) { passo(s, 0.05); if (++n % 300 === 0) await new Promise((ok) => setTimeout(ok)); }
    res.push({ est, chegou: s.chegou, tempo: s.t, dist: s.dist, bat: s.colisoes, longe: Math.hypot(s.alvo[0] - s.x, s.alvo[1] - s.y), parado: s.parado });
  }
  const ok = res.filter((r) => r.chegou !== null).sort((a, b) => a.chegou - b.chegou || a.bat - b.bat);
  const melhor = ok[0]?.est;
  saida.replaceChildren(el("table", { className: "rb-tabela" }, [
    el("tr", {}, ["Estratégia", "Chegou?", "Tempo", "Andou", "Batidas"].map((t) => el("th", { textContent: t }))),
    ...res.map((r) => el("tr", { className: r.est === melhor ? "melhor" : "" }, [el("td", { textContent: ESTRATEGIAS[r.est] }),
      el("td", { textContent: r.chegou !== null ? "sim" : r.parado ? `parou a ${num(r.longe)} m` : `não (a ${num(r.longe)} m)` }),
      el("td", { textContent: `${num(r.chegou ?? r.tempo, 0)} s` }), el("td", { textContent: `${num(r.dist)} m` }), el("td", { textContent: String(r.bat) })])),
  ]), el("p", { className: "g-apoio", textContent: melhor ? `Melhor aqui: ${ESTRATEGIAS[melhor]}.` : "Nenhuma chegou em 2 minutos: experimente outro ambiente ou desligue as falhas." }));
  ui.lastComparacao = res; botao.disabled = false;
  return res;
}

// ---------- 3D ----------
const aditivo = (extra = {}) => ({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, ...extra });
const P = (x, y, h = 0) => new THREE.Vector3(x - TAM / 2, h, TAM / 2 - y);
const geoCaixa = new THREE.CylinderGeometry(Math.SQRT1_2, Math.SQRT1_2, 1, 4, 1).rotateY(Math.PI / 4); // prisma quadrado 1 x 1 x 1
function montar3D() {
  if (!ui) return;
  if (!r3) {
    let renderer = null, composer = null;
    try {
      renderer = new THREE.WebGLRenderer({ canvas: ui.canvas3d, antialias: true, powerPreference: "high-performance" });
      renderer.setClearColor(0x030713, 1); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.95;
    } catch (e) { console.warn("robô 3D:", e); }
    const cena = new THREE.Scene(), camera = new THREE.PerspectiveCamera(48, 1, 0.1, 200), camRobo = new THREE.PerspectiveCamera(78, 4 / 3, 0.05, 40);
    cena.fog = new THREE.FogExp2(0x030713, 0.028);
    if (renderer) try {
      composer = new THREE.EffectComposer(renderer);
      composer.addPass(new THREE.RenderPass(cena, camera));
      composer.addPass(new THREE.UnrealBloomPass(new THREE.Vector2(256, 256), 0.7, 0.45, 0.25));
      composer.addPass(new THREE.OutputPass());
    } catch (e) { console.warn("sem bloom no robô:", e); composer = null; }
    // robô: corpo, rodas, LIDAR girando, câmera e seta da frente
    const robo = new THREE.Group();
    const corpo = new THREE.Mesh(new THREE.CylinderGeometry(R.raio, R.raio, 0.14, 36), new THREE.MeshBasicMaterial({ color: 0x0c2244 })); corpo.position.y = 0.11;
    const aro = new THREE.Mesh(new THREE.TorusGeometry(R.raio, 0.012, 8, 48), new THREE.MeshBasicMaterial({ color: 0x2fc6ff })); aro.rotation.x = Math.PI / 2; aro.position.y = 0.18;
    const rodasM = [-1, 1].map((lado) => { const r = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.05, 18), new THREE.MeshBasicMaterial({ color: 0x1b3a66 })); r.rotation.x = Math.PI / 2; r.position.set(0, 0.085, lado * (R.eixo / 2)); return r; });
    const raiosRoda = rodasM.map((r) => { const l = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.CylinderGeometry(0.086, 0.086, 0.052, 6)), new THREE.LineBasicMaterial({ color: 0x4fa3ff })); l.rotation.x = Math.PI / 2; l.position.copy(r.position); return l; });
    const torre = new THREE.Group(); torre.position.y = 0.22;
    torre.add(new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.07, 20), new THREE.MeshBasicMaterial({ color: 0x14305a })));
    const feixe = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.09, 8), new THREE.MeshBasicMaterial({ color: 0xffcf6e })); feixe.rotation.z = Math.PI / 2; feixe.position.set(0.06, 0.01, 0); torre.add(feixe);
    const cam = new THREE.Mesh(geoCaixa, new THREE.MeshBasicMaterial({ color: 0x2fc6ff })); cam.scale.set(0.06, 0.06, 0.1); cam.position.set(0.22, 0.2, 0);
    const seta = new THREE.Mesh(new THREE.CylinderGeometry(0, 0.07, 0.16, 3), new THREE.MeshBasicMaterial({ color: 0x3ddc97 })); seta.rotation.z = -Math.PI / 2; seta.position.set(0.1, 0.19, 0);
    robo.add(corpo, aro, ...rodasM, ...raiosRoda, torre, cam, seta);
    cena.add(robo);
    // onde o robô ACHA que está (odometria)
    const fantasma = new THREE.Mesh(new THREE.TorusGeometry(R.raio * 1.1, 0.02, 6, 40), new THREE.MeshBasicMaterial({ color: 0xffcf6e, ...aditivo({ opacity: 0.85 }) })); fantasma.rotation.x = Math.PI / 2;
    cena.add(fantasma);
    // LIDAR: um traço por feixe (cor pela distância) e um ponto onde bateu
    const lg = new THREE.BufferGeometry();
    lg.setAttribute("position", new THREE.BufferAttribute(new Float32Array(R.raios * 6), 3)); lg.setAttribute("color", new THREE.BufferAttribute(new Float32Array(R.raios * 6), 3));
    const lidarLinhas = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ vertexColors: true, ...aditivo({ opacity: 0.8 }) }));
    const pg = new THREE.BufferGeometry(); pg.setAttribute("position", new THREE.BufferAttribute(new Float32Array(R.raios * 3), 3));
    const lidarPontos = new THREE.Points(pg, new THREE.PointsMaterial({ color: 0xffcf6e, size: 0.09, ...aditivo({ opacity: 0.95 }) }));
    cena.add(lidarLinhas, lidarPontos);
    // rota planejada e rastro
    const linha = (cor, n, op) => { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setDrawRange(0, 0); const l = new THREE.Line(g, new THREE.LineBasicMaterial({ color: cor, ...aditivo({ opacity: op }) })); cena.add(l); return l; };
    const rotaL = linha(0xffcf6e, 400, 0.9), rastroL = linha(0x2fc6ff, 700, 0.45);
    // alvo: anel + facho de luz
    const alvo = new THREE.Group();
    const anelAlvo = new THREE.Mesh(new THREE.RingGeometry(0.28, 0.36, 40), new THREE.MeshBasicMaterial({ color: 0x3ddc97, side: THREE.DoubleSide, ...aditivo({ opacity: 0.9 }) })); anelAlvo.rotation.x = -Math.PI / 2; anelAlvo.position.y = 0.02;
    const facho = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.22, 2.6, 20, 1, true), new THREE.MeshBasicMaterial({ color: 0x3ddc97, side: THREE.DoubleSide, ...aditivo({ opacity: 0.16 }) })); facho.position.y = 1.3;
    alvo.add(anelAlvo, facho); cena.add(alvo);
    // poeira
    const N = 400, pp = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) { pp[i * 3] = (Math.random() - 0.5) * 30; pp[i * 3 + 1] = Math.random() * 8; pp[i * 3 + 2] = (Math.random() - 0.5) * 30; }
    cena.add(new THREE.Points(new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(pp, 3)), new THREE.PointsMaterial({ color: 0x3d7bff, size: 0.04, ...aditivo({ opacity: 0.45 }) })));
    r3 = { renderer, composer, cena, camera, camRobo, robo, rodasM, raiosRoda, torre, fantasma, lidarLinhas, lidarPontos, rotaL, rastroL, alvo, anelAlvo, arena: null, yaw: -0.55, pitch: 0.95, dist: 14.5, alvoDist: 14.5, t0: performance.now(), giroRoda: 0 };
    let x0 = null, y0 = null; // girar arrastando, aproximar com a rodinha
    ui.canvas3d.addEventListener("pointerdown", (e) => { x0 = e.clientX; y0 = e.clientY; ui.canvas3d.setPointerCapture(e.pointerId); });
    ui.canvas3d.addEventListener("pointermove", (e) => { if (x0 === null) return; r3.yaw -= (e.clientX - x0) * 0.008; r3.pitch = clamp(r3.pitch + (e.clientY - y0) * 0.004, 0.25, 1.4); x0 = e.clientX; y0 = e.clientY; });
    ui.canvas3d.addEventListener("pointerup", () => { x0 = null; });
    ui.canvas3d.addEventListener("wheel", (e) => { e.preventDefault(); r3.alvoDist = clamp(r3.alvoDist + Math.sign(e.deltaY) * 1.2, 5, 22); }, { passive: false });
  }
  // arena: chão com grade, obstáculos com contorno brilhante
  if (r3.arena) r3.cena.remove(r3.arena);
  const a = new THREE.Group(); r3.arena = a; r3.cena.add(a);
  const chao = new THREE.Mesh(new THREE.PlaneGeometry(TAM, TAM), new THREE.MeshBasicMaterial({ color: 0x050d1e })); chao.rotation.x = -Math.PI / 2; a.add(chao);
  const gl = []; for (let i = 0; i <= TAM; i++) { gl.push(i - TAM / 2, 0.005, -TAM / 2, i - TAM / 2, 0.005, TAM / 2, -TAM / 2, 0.005, i - TAM / 2, TAM / 2, 0.005, i - TAM / 2); }
  a.add(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(new Float32Array(gl), 3)), new THREE.LineBasicMaterial({ color: 0x1f5bff, ...aditivo({ opacity: 0.22 }) })));
  const borda = [P(0, 0, 0.01), P(TAM, 0, 0.01), P(TAM, TAM, 0.01), P(0, TAM, 0.01), P(0, 0, 0.01)];
  a.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(borda), new THREE.LineBasicMaterial({ color: 0x2fc6ff })));
  const matCorpo = new THREE.MeshBasicMaterial({ color: 0x0b2346, transparent: true, opacity: 0.82 }), matBorda = new THREE.LineBasicMaterial({ color: 0x4fa3ff });
  const geoBordaCaixa = new THREE.EdgesGeometry(geoCaixa);
  for (const o of sim.obstMapa) {
    if (o.t === "c") {
      const alt = Math.min(0.7, 0.35 + Math.min(o.w, o.h) * 0.25), p = P(o.x + o.w / 2, o.y + o.h / 2, alt / 2);
      const m = new THREE.Mesh(geoCaixa, matCorpo); m.scale.set(o.w, alt, o.h); m.position.copy(p);
      const b = new THREE.LineSegments(geoBordaCaixa, matBorda); b.scale.copy(m.scale); b.position.copy(p); a.add(m, b);
    } else {
      const alt = 0.8, geo = new THREE.CylinderGeometry(o.r, o.r, alt, 28), p = P(o.x, o.y, alt / 2);
      const m = new THREE.Mesh(geo, matCorpo); m.position.copy(p);
      const b = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 30), matBorda); b.position.copy(p); a.add(m, b);
    }
  }
  colocarAlvo3D();
  ajustar3D();
}
function colocarAlvo3D() { if (r3 && sim) r3.alvo.position.copy(P(sim.alvo[0], sim.alvo[1])); }
function ajustar3D() {
  if (!r3?.renderer || !ui) return;
  const w = ui.palco.clientWidth, h = ui.palco.clientHeight; if (!w || !h) return;
  r3.renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); r3.renderer.setSize(w, h, false); r3.composer?.setSize(w, h);
  r3.camera.aspect = w / h; r3.camera.updateProjectionMatrix();
  if (w / h < 1) r3.alvoDist = Math.max(r3.alvoDist, 17); // tela em pé: um pouco mais longe para caber a arena
  const pw = Math.round(clamp(w * 0.3, 130, 300)), ph = Math.round(pw * 0.72);
  r3.pipTam = [pw, ph]; Object.assign(ui.pip.style, { width: pw + "px", height: ph + "px", right: "12px", top: "12px" });
  ui.status.style.maxWidth = `calc(100% - ${pw + 36}px)`;
}
const cPerto = new THREE.Color(0xffcf6e), cLonge = new THREE.Color(0x2fc6ff), tmp = new THREE.Color();
function desenhar3D(dt) {
  if (!r3?.renderer || !sim) return;
  const s = sim, t = (performance.now() - r3.t0) / 1000;
  r3.robo.position.copy(P(s.x, s.y)); r3.robo.rotation.y = s.th;
  r3.giroRoda += (s.v / 0.085) * dt; for (const r of r3.raiosRoda) r.rotation.y = r3.giroRoda;
  r3.torre.rotation.y += dt * 9;
  const erro = Math.hypot(s.ex - s.x, s.ey - s.y);
  r3.fantasma.visible = erro > 0.12; r3.fantasma.position.copy(P(s.ex, s.ey, 0.03));
  // LIDAR
  const lp = r3.lidarLinhas.geometry.attributes.position, lc = r3.lidarLinhas.geometry.attributes.color, pp = r3.lidarPontos.geometry.attributes.position;
  let np = 0;
  for (let i = 0; i < R.raios; i++) {
    const a = s.th + angRaio(i), d = s.lidar[i], o = P(s.x, s.y, 0.22), f = P(s.x + Math.cos(a) * d, s.y + Math.sin(a) * d, 0.22);
    lp.setXYZ(i * 2, o.x, o.y, o.z); lp.setXYZ(i * 2 + 1, f.x, f.y, f.z);
    tmp.copy(cLonge).lerp(cPerto, clamp(1 - d / 2, 0, 1)).multiplyScalar(d < R.alcance - 0.01 ? 0.9 : 0.25);
    lc.setXYZ(i * 2, tmp.r * 0.3, tmp.g * 0.3, tmp.b * 0.3); lc.setXYZ(i * 2 + 1, tmp.r, tmp.g, tmp.b);
    if (d < R.alcance - 0.01) pp.setXYZ(np++, f.x, f.y, f.z);
  }
  lp.needsUpdate = lc.needsUpdate = pp.needsUpdate = true; r3.lidarPontos.geometry.setDrawRange(0, np);
  // rota (no "mundo" que o robô acha que existe) e rastro (onde ele passou de verdade)
  const rp = r3.rotaL.geometry.attributes.position, rota = s.conf.estrategia === "rota" ? [[s.ex, s.ey], ...s.rota] : [];
  rota.slice(0, 400).forEach(([x, y], i) => { const v = P(x, y, 0.05); rp.setXYZ(i, v.x, v.y, v.z); });
  rp.needsUpdate = true; r3.rotaL.geometry.setDrawRange(0, Math.min(400, rota.length));
  const tp = r3.rastroL.geometry.attributes.position;
  s.rastro.forEach(([x, y], i) => { const v = P(x, y, 0.03); tp.setXYZ(i, v.x, v.y, v.z); });
  tp.needsUpdate = true; r3.rastroL.geometry.setDrawRange(0, s.rastro.length);
  r3.anelAlvo.scale.setScalar(1 + Math.sin(t * 3) * 0.12);
  // câmera em órbita, puxando um pouco para o robô
  r3.dist += (r3.alvoDist - r3.dist) * Math.min(1, dt * 5);
  const foco = P(s.x, s.y).multiplyScalar(0.35);
  r3.camera.position.set(foco.x + Math.sin(r3.yaw) * Math.cos(r3.pitch) * r3.dist, Math.sin(r3.pitch) * r3.dist, foco.z + Math.cos(r3.yaw) * Math.cos(r3.pitch) * r3.dist);
  r3.camera.lookAt(foco);
  if (r3.composer) r3.composer.render(); else r3.renderer.render(r3.cena, r3.camera);
  // telinha: a câmera da frente do robô
  const [pw, ph] = r3.pipTam ?? [200, 144], W = ui.palco.clientWidth, H = ui.palco.clientHeight;
  r3.camRobo.aspect = pw / ph; r3.camRobo.updateProjectionMatrix();
  r3.camRobo.position.copy(P(s.x + Math.cos(s.th) * 0.27, s.y + Math.sin(s.th) * 0.27, 0.2));
  r3.camRobo.lookAt(P(s.x + Math.cos(s.th) * 3, s.y + Math.sin(s.th) * 3, 0.12));
  r3.robo.visible = r3.lidarLinhas.visible = r3.lidarPontos.visible = false;
  const ren = r3.renderer; ren.setScissorTest(true); ren.setScissor(W - pw - 12, H - ph - 12, pw, ph); ren.setViewport(W - pw - 12, H - ph - 12, pw, ph);
  ren.render(r3.cena, r3.camRobo);
  ren.setScissorTest(false); ren.setViewport(0, 0, W, H);
  r3.robo.visible = r3.lidarLinhas.visible = r3.lidarPontos.visible = true;
}

// ---------- mapa 2D: o que o robô montou x o mundo de verdade ----------
const grade2d = document.createElement("canvas"); grade2d.width = grade2d.height = NG;
function desenharMapa() {
  if (!ui || !sim) return;
  const c = ui.mapa, g = c.getContext("2d"), W = c.width, k = W / TAM, s = sim;
  const gg = grade2d.getContext("2d"), img = gg.createImageData(NG, NG);
  for (let j = 0; j < NG; j++) for (let i = 0; i < NG; i++) {
    const v = s.grade[j * NG + i], o = ((NG - 1 - j) * NG + i) * 4;
    const [r, gr, b] = v > 0.35 ? [47, 198, 255] : v < -0.2 ? [18, 49, 86] : [5, 10, 22];
    img.data[o] = r; img.data[o + 1] = gr; img.data[o + 2] = b; img.data[o + 3] = 255;
  }
  gg.putImageData(img, 0, 0);
  g.imageSmoothingEnabled = false; g.drawImage(grade2d, 0, 0, W, W);
  const X = (x) => x * k, Y = (y) => W - y * k;
  g.strokeStyle = "rgba(255,255,255,.35)"; g.lineWidth = 1;
  for (const o of s.obstMapa) { g.beginPath(); if (o.t === "c") g.rect(X(o.x), Y(o.y + o.h), o.w * k, o.h * k); else g.arc(X(o.x), Y(o.y), o.r * k, 0, Math.PI * 2); g.stroke(); }
  if (s.rastro.length > 1) { g.strokeStyle = "rgba(47,198,255,.45)"; g.beginPath(); s.rastro.forEach(([x, y], i) => (i ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y)))); g.stroke(); }
  if (s.conf.estrategia === "rota" && s.rota.length) { g.strokeStyle = "#ffcf6e"; g.lineWidth = 2; g.beginPath(); g.moveTo(X(s.ex), Y(s.ey)); for (const [x, y] of s.rota) g.lineTo(X(x), Y(y)); g.stroke(); }
  g.strokeStyle = "#3ddc97"; g.lineWidth = 2; g.beginPath(); g.arc(X(s.alvo[0]), Y(s.alvo[1]), 0.32 * k, 0, Math.PI * 2); g.stroke();
  g.strokeStyle = "#ffcf6e"; g.lineWidth = 1.5; g.beginPath(); g.arc(X(s.ex), Y(s.ey), R.raio * k * 1.2, 0, Math.PI * 2); g.stroke();
  g.fillStyle = "#fff"; g.beginPath(); g.arc(X(s.x), Y(s.y), R.raio * k, 0, Math.PI * 2); g.fill();
  g.strokeStyle = "#0b1a33"; g.lineWidth = 2; g.beginPath(); g.moveTo(X(s.x), Y(s.y)); g.lineTo(X(s.x + Math.cos(s.th) * 0.35), Y(s.y + Math.sin(s.th) * 0.35)); g.stroke();
}
function atualizarPainel() {
  const s = sim;
  ui.q("rb-tempo").textContent = `${num(s.chegou ?? s.t, 0)} s`;
  ui.q("rb-dist").textContent = `${num(s.dist)} m`;
  ui.q("rb-bat").textContent = String(s.colisoes);
  ui.q("rb-erro").textContent = `${Math.round(Math.hypot(s.ex - s.x, s.ey - s.y) * 100)} cm`;
  ui.status.textContent = s.conf.estrategia === "manual" && s.chegou === null ? "Dirija com as setas, W A S D ou os botões" : s.status;
}

// ---------- laço ----------
function laco(agora) {
  if (!aberto) return;
  const dt = Math.min((agora - antes) / 1000, 0.05); antes = agora;
  if (rodando && sim) {
    acumulado += dt * conf.velocidade;
    for (let n = 0; acumulado >= 1 / 60 && n < 16; n++) { passo(sim, 1 / 60, manual); acumulado -= 1 / 60; }
    if (acumulado > 0.1) acumulado = 0;
  }
  if (agora - ultimoPainel > 150) { ultimoPainel = agora; desenharMapa(); atualizarPainel(); }
  desenhar3D(dt);
  requestAnimationFrame(laco);
}
// teclado: setas e W A S D dirigem; as outras teclas não vazam para o Core (só o Esc, que fecha)
const TECLAS = { ArrowUp: "frente", w: "frente", W: "frente", ArrowDown: "tras", s: "tras", S: "tras", ArrowLeft: "esq", a: "esq", A: "esq", ArrowRight: "dir", d: "dir", D: "dir" };
addEventListener("keydown", (e) => {
  if (!aberto || e.key === "Escape" || e.key === "Tab" || e.target.closest?.("input, textarea, select")) return;
  if (TECLAS[e.key]) { teclas[TECLAS[e.key]] = 1; e.preventDefault(); }
  if (e.key.length === 1 || e.key.startsWith("Arrow")) e.stopImmediatePropagation();
}, true);
addEventListener("keyup", (e) => { if (TECLAS[e.key]) teclas[TECLAS[e.key]] = 0; }, true);
addEventListener("resize", () => { if (aberto) ajustar3D(); });

// ---------- abrir e fechar ----------
export function abrirRobo(d) {
  deps = d; ui ??= criarUI();
  ui.raiz.hidden = false; aberto = true; deps?.pausar?.(true);
  if (!sim) recomecar(); else montar3D();
  requestAnimationFrame(() => { ajustar3D(); antes = performance.now(); requestAnimationFrame(laco); });
}
export function fecharRobo() { if (!ui) return; ui.raiz.hidden = true; aberto = false; for (const k in teclas) teclas[k] = 0; deps?.pausar?.(false); }
export const roboAberto = () => aberto;
// para os testes automáticos (Playwright)
window.__gideonRobo = { estado: () => sim && { x: sim.x, y: sim.y, t: sim.t, chegou: sim.chegou, colisoes: sim.colisoes, status: sim.status, estrategia: sim.conf.estrategia },
  comparar: () => ui && comparar(el("div"), el("button")), conf };

// só para os testes automáticos fora do navegador
export const _sim = { novaSim, passo, planejar, AMBIENTES, conf };
