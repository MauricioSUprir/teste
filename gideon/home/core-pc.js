// GIDEON Core — PC ao vivo (ideias 3 e 6 das "surreais", decisão 034): 🩻 Raio-X do PC e 🖐️ Minority Report.
// Fala DIRETO com o GIDEON PC 2.6 pela ponte local (http://127.0.0.1:47322): nada passa pela internet nem pelo Supabase,
// então funciona no navegador do próprio PC onde o GIDEON PC está aberto. O pareamento usa o código da janela dele.
// Raio-X: CPU por núcleo, memória, discos, rede, bateria e os programas que mais gastam, num PC 3D transparente.
// Minority Report: a câmera lê a mão (MediaPipe, no próprio PC; a imagem não sai dele) e a ponte mexe o mouse de verdade.
import * as THREE from "./vendor/three-core.js";
import { interpretar, leitorMaos, LIGACOES } from "./core-gestos.js";

const PONTE = "http://127.0.0.1:47322";
const el = (tag, props = {}, filhos = []) => { const e = Object.assign(document.createElement(tag), props); e.append(...filhos.filter((f) => f != null)); return e; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerTok = () => { try { return localStorage.getItem("gideon_ponte") || ""; } catch { return ""; } };
const gravarTok = (t) => { try { if (t) localStorage.setItem("gideon_ponte", t); else localStorage.removeItem("gideon_ponte"); } catch {} };
const num = (v, d = 0) => Number(v || 0).toLocaleString("pt-BR", { minimumFractionDigits: d, maximumFractionDigits: d });
const taxa = (b) => (b < 1024 ? `${num(b)} B/s` : b < 1048576 ? `${num(b / 1024)} KB/s` : `${num(b / 1048576, 1)} MB/s`);
const duracao = (s) => { const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60); return d ? `${d} d ${h} h` : h ? `${h} h ${m} min` : `${m} min`; };

async function ponte(rota, corpo, tempo = 4000) {
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), tempo);
  try {
    const r = await fetch(`${PONTE}/${rota}`, { method: corpo ? "POST" : "GET", headers: { "Content-Type": "application/json", "x-gideon-ponte": lerTok() },
      body: corpo ? JSON.stringify(corpo) : undefined, signal: ctl.signal, cache: "no-store" });
    const j = await r.json().catch(() => ({}));
    return { ...j, status: r.status };
  } finally { clearTimeout(timer); }
}

// ---------- estado ----------
let ui = null, deps = null, aberto = false, aba = "raiox", conexao = "procurando", versaoPC = null, timerRx = 0;
const rx = { dados: null, hist: [], r3: null, cpu: 0, nucleos: [], mem: 0, rede: [0, 0], disco: 0, usoDisco: 0, procs: [] };

// ---------- tela ----------
function criarUI() {
  const css = el("style", { textContent: `
  #pcvivo { position:fixed; inset:0; z-index:4; display:flex; flex-direction:column; background:radial-gradient(ellipse at 40% 40%, #07122a, #02040a); color:var(--g-texto); font:14px/1.45 var(--g-fonte); }
  #pcvivo[hidden], #pcvivo [hidden] { display:none !important; }
  .pv-topo { display:flex; align-items:center; justify-content:space-between; gap:10px; flex-wrap:wrap; padding:max(14px, env(safe-area-inset-top)) 16px 8px; }
  .pv-topo h2 { margin:0; font:700 13px var(--g-fonte-titulo); letter-spacing:.18em; }
  .pv-abas { display:flex; gap:4px; padding:4px; background:rgba(4,8,20,.94); border:1px solid var(--g-borda); border-radius:12px; }
  .pv-abas button { background:transparent; border:0; border-radius:9px; padding:8px 12px; color:var(--g-texto-2); font:600 12.5px/1 var(--g-fonte); cursor:pointer; white-space:nowrap; }
  .pv-abas button[aria-selected="true"] { background:var(--g-botao); color:#fff; }
  .pv-fechar { background:rgba(10,12,30,.8); border:1px solid var(--g-borda-forte); border-radius:50%; width:36px; height:36px; color:var(--g-texto); cursor:pointer; }
  .pv-corpo { flex:1; display:flex; min-height:0; }
  .pv-palco { position:relative; flex:1; min-width:0; touch-action:none; cursor:grab; }
  .pv-palco canvas { display:block; width:100%; height:100%; }
  .pv-rotulo { position:absolute; left:0; top:0; pointer-events:none; font:600 11px var(--g-fonte); color:#dff1ff; white-space:nowrap; text-shadow:0 0 6px #000, 0 0 3px #000; transform:translate(-50%, -150%); }
  .pv-rotulo small { color:#9fb3cc; font-weight:500; }
  .pv-lado { width:380px; overflow-y:auto; padding:0 16px 24px; }
  .pv-lado .g-cartao, .pv-unico .g-cartao { padding:12px 14px; margin-bottom:12px; }
  .pv-lado h3, .pv-unico h3 { margin:0 0 8px; font:700 11px var(--g-fonte-titulo); letter-spacing:.16em; text-transform:uppercase; }
  .pv-num { display:flex; justify-content:space-between; gap:10px; padding:4px 0; border-top:1px solid rgba(28,58,82,.45); font-size:13px; }
  .pv-num:first-of-type { border-top:0; } .pv-num b { font-weight:700; color:#fff; }
  .pv-barra { height:6px; border-radius:6px; background:#0c1a30; overflow:hidden; margin:3px 0 6px; } .pv-barra i { display:block; height:100%; border-radius:6px; }
  .pv-graf { width:100%; height:54px; display:block; }
  .pv-procs { width:100%; border-collapse:collapse; font-size:12.5px; } .pv-procs td { padding:3px 2px; border-top:1px solid rgba(28,58,82,.4); }
  .pv-procs td:nth-child(n+2) { text-align:right; color:var(--g-texto-2); white-space:nowrap; } .pv-procs .bola { display:inline-block; width:8px; height:8px; border-radius:50%; margin-right:6px; }
  .pv-dica { font-size:13px; padding:4px 0; }
  .pv-unico { flex:1; overflow-y:auto; padding:8px 16px 24px; display:flex; justify-content:center; }
  .pv-unico > div { width:min(760px, 100%); }
  .pv-conexao input { width:9.5em; font:700 22px var(--g-fonte); letter-spacing:.2em; text-align:center; background:rgba(6,10,24,.85); color:#fff; border:1px solid var(--g-borda-forte); border-radius:10px; padding:8px; }
  .pv-conexao ol { padding-left:20px; display:grid; gap:5px; margin:6px 0 10px; }
  .pv-linha { display:flex; flex-wrap:wrap; gap:8px; align-items:center; }
  .pv-cam { position:relative; width:100%; max-width:480px; aspect-ratio:4/3; border-radius:14px; overflow:hidden; border:1px solid var(--g-borda-forte); background:#000; }
  .pv-cam video, .pv-cam canvas { position:absolute; inset:0; width:100%; height:100%; object-fit:cover; transform:scaleX(-1); }
  .pv-cam .pv-camestado { position:absolute; left:8px; right:8px; bottom:6px; font:700 11px var(--g-fonte-titulo, system-ui); letter-spacing:.1em; text-transform:uppercase; color:#7fc6ff; text-shadow:0 0 6px #000; transform:none; }
  .pv-gestos { display:grid; grid-template-columns:repeat(auto-fill, minmax(210px, 1fr)); gap:6px 14px; font-size:13px; margin:4px 0 2px; }
  .pv-ctl label { display:flex; justify-content:space-between; font-size:13px; margin-top:8px; } .pv-ctl input[type=range] { width:100%; accent-color:#2fc6ff; }
  .pv-mr-corpo { display:grid; grid-template-columns:minmax(0, 1fr) 300px; gap:14px; align-items:start; }
  .pv-stats { font-size:12.5px; color:var(--g-texto-2); margin-top:8px; }
  @media (max-width: 860px) { .pv-corpo { flex-direction:column; overflow-y:auto; } .pv-palco { flex:0 0 50vh; } .pv-lado { width:auto; overflow:visible; } .pv-mr-corpo { grid-template-columns:1fr; } }` });
  const fechar = el("button", { className: "pv-fechar", textContent: "✕", ariaLabel: "Fechar o PC ao vivo", onclick: () => fecharPC() });
  const abas = el("div", { className: "pv-abas", role: "tablist" }, [["raiox", "🩻 Raio-X"], ["mr", "🖐️ Minority Report"]].map(([id, nome]) => {
    const b = el("button", { role: "tab", textContent: nome, onclick: () => trocarAba(id) }); b.dataset.aba = id; return b; }));
  const topo = el("div", { className: "pv-topo" }, [el("h2", { textContent: "🖥️ PC AO VIVO" }), abas, fechar]);

  // conexão com a ponte (procurar, parear)
  const msgCon = el("div"), codigo = el("input", { inputMode: "numeric", maxLength: 7, placeholder: "000 000", ariaLabel: "Código de pareamento" });
  const btnParear = el("button", { className: "btn", textContent: "🔗 Parear", onclick: () => parear(codigo.value) });
  codigo.addEventListener("keydown", (e) => { if (e.key === "Enter") parear(codigo.value); });
  const caixaCodigo = el("div", { className: "pv-linha" }, [codigo, btnParear]);
  const conexaoCard = el("div", { className: "g-cartao pv-conexao" }, [el("h3", { textContent: "Ligar o PC ao vivo" }), msgCon, caixaCodigo]);
  const telaConexao = el("div", { className: "pv-unico" }, [el("div", {}, [conexaoCard])]);

  // Raio-X
  const palco = el("div", { className: "pv-palco", ariaLabel: "PC em 3D: arraste para girar" });
  const lado = el("div", { className: "pv-lado" });
  const telaRaiox = el("div", { className: "pv-corpo" }, [palco, lado]);

  // Minority Report
  const video = el("video", { playsInline: true, muted: true }), mao = el("canvas", { width: 320, height: 240 }), camEstado = el("div", { className: "pv-camestado", textContent: "desligado" });
  const cam = el("div", { className: "pv-cam" }, [video, mao, camEstado]);
  const vaga = el("div", {}, [cam]);
  const btnMR = el("button", { className: "btn grande", textContent: "▶ Ligar o Minority Report", onclick: () => (mr.ligado ? desligarMR("desligado por você") : ligarMR()) });
  const temPip = "documentPictureInPicture" in window;
  const chkFlut = el("input", { type: "checkbox", checked: temPip, disabled: !temPip });
  const area = el("input", { type: "range", min: 40, max: 90, value: Math.round(mr.caixa * 100) }), suave = el("input", { type: "range", min: 1, max: 10, value: mr.suave });
  area.addEventListener("input", () => { mr.caixa = area.value / 100; guardarMR(); });
  suave.addEventListener("input", () => { mr.suave = Number(suave.value); guardarMR(); });
  const stats = el("div", { className: "pv-stats" });
  const telaMR = el("div", { className: "pv-unico" }, [el("div", {}, [
    el("div", { className: "g-cartao" }, [el("h3", { textContent: "🖐️ Minority Report: sua mão é o mouse" }),
      el("p", { className: "g-apoio", textContent: "A câmera do PC lê a sua mão aqui mesmo (nada da imagem sai do PC) e o GIDEON PC mexe o mouse de verdade, em qualquer programa." }),
      el("div", { className: "pv-gestos" }, ["☝️ apontar = mover o mouse", "🤏 pinça rápida (polegar + indicador) = clique", "🤏 segurar a pinça e mexer = arrastar",
        "🤌 pinça do polegar com o dedo médio = clique direito", "✌️ dois dedos subindo ou descendo = rolar (como arrastar a tela do celular)", "✊ punho = pausa (a mão descansa)"].map((t) => el("div", { textContent: t }))),
      el("p", { className: "g-apoio", textContent: "Para PARAR na hora: leve o mouse de verdade ao canto de cima, à esquerda, ou aperte Desligar." })]),
    el("div", { className: "pv-mr-corpo" }, [
      el("div", {}, [vaga, stats]),
      el("div", { className: "g-cartao pv-ctl" }, [btnMR,
        el("label", {}, [el("span", {}, [chkFlut, " Janela flutuante"])]),
        el("p", { className: "g-apoio", textContent: temPip ? "A câmera vai para uma janelinha por cima de tudo, e o controle continua enquanto você usa outros programas." : "Este navegador não tem janela flutuante: deixe esta janela visível (pode ser pequena, num canto). No Chrome ou no Edge funciona." }),
        el("label", {}, ["Área da mão", el("span", { textContent: "menor = mexe menos a mão" })]), area,
        el("label", {}, ["Suavidade", el("span", { textContent: "maior = menos tremido" })]), suave]),
    ])])]);

  const raiz = el("section", { id: "pcvivo", hidden: true, ariaLabel: "PC ao vivo" }, [topo, telaConexao, telaRaiox, telaMR]);
  document.head.append(css); document.body.append(raiz);
  return { raiz, abas, msgCon, caixaCodigo, codigo, telaConexao, telaRaiox, telaMR, palco, lado, video, mao, cam, vaga, camEstado, btnMR, chkFlut, stats, rotulos: [] };
}

function trocarAba(id) {
  aba = id;
  ui.abas.querySelectorAll("button").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.aba === id)));
  mostrar();
}
function mostrar() {
  const ok = conexao === "ok";
  ui.telaConexao.hidden = ok;
  ui.telaRaiox.hidden = !ok || aba !== "raiox";
  ui.telaMR.hidden = !ok || aba !== "mr";
  clearInterval(timerRx);
  if (ok && aba === "raiox" && aberto) { montar3D(); buscarRaiox(); timerRx = setInterval(buscarRaiox, 1000); if (!rx.rodando) { rx.rodando = true; requestAnimationFrame(quadro3D); } }
}

// ---------- conexão com o GIDEON PC ----------
const noCelular = () => /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
function mostrarConexao(estado, extra) {
  conexao = estado;
  const m = ui.msgCon; m.replaceChildren();
  ui.caixaCodigo.hidden = estado !== "parear";
  if (estado === "procurando") m.append(el("p", { textContent: "Procurando o GIDEON PC neste computador…" }));
  else if (estado === "sem_pc") {
    m.append(...[
      extra ? el("p", { className: "aviso", textContent: extra }) : null,
      noCelular() ? el("p", { className: "aviso", textContent: "Isto funciona no navegador do próprio PC (onde o GIDEON PC está aberto), não no celular." }) : null,
      el("p", { textContent: "Não achei o GIDEON PC 2.6 aberto neste computador. Para ligar:" }),
      el("ol", {}, [
        el("li", {}, ["Baixe a versão 2.6 em ", el("a", { href: "pc/", textContent: "gideon-home.onrender.com/pc" }), ", salve por cima do arquivo antigo e abra (dois cliques)."]),
        el("li", { textContent: "Abra este Core no navegador do MESMO computador." }),
        el("li", { textContent: "Se o navegador perguntar se o site pode acessar aparelhos da rede local, toque em Permitir (é só o próprio PC)." })]),
      el("button", { className: "btn", textContent: "🔄 Tentar de novo", onclick: () => conectar() })].filter(Boolean));
  } else if (estado === "parear") {
    m.append(el("p", { textContent: `GIDEON PC ${versaoPC ?? ""} encontrado. Digite o código de 6 números que aparece na janela preta dele ("Código para parear"):` }));
    if (extra) m.append(el("p", { className: "aviso", textContent: extra }));
    setTimeout(() => ui.codigo.focus(), 50);
  }
  mostrar();
}
async function conectar() {
  mostrarConexao("procurando");
  let e;
  try { e = await ponte("estado", null, 2500); } catch { mostrarConexao("sem_pc"); return; }
  if (e.status === 403) { mostrarConexao("sem_pc", "O GIDEON PC recusou esta página (só aceita o site do GIDEON)."); return; }
  versaoPC = e.versao;
  if (!e.pareado) { mostrarConexao("parear"); return; }
  mostrarConexao("ok");
}
async function parear(valor) {
  const codigo = String(valor || "").replace(/\D/g, "");
  if (codigo.length !== 6) { mostrarConexao("parear", "O código tem 6 números."); return; }
  try {
    const r = await ponte("parear", { codigo });
    if (r.token) { gravarTok(r.token); ui.codigo.value = ""; conectar(); }
    else mostrarConexao("parear", r.erro === "código errado" ? "Código errado. Confira na janela do GIDEON PC (ele muda depois de cada pareamento)." : r.erro || "Não deu certo.");
  } catch { mostrarConexao("sem_pc", "A conexão com o GIDEON PC caiu."); }
}

// ---------- Raio-X: números ----------
const corUso = (p) => { // azul → âmbar → vermelho
  const c = new THREE.Color(), t = clamp(p / 100, 0, 1);
  return t < 0.55 ? c.setRGB(0.2 + t * 1.4, 0.65 + t * 0.2, 1 - t * 1.3) : c.setRGB(1, 0.76 - (t - 0.55) * 1.15, 0.28 - (t - 0.55) * 0.3);
};
const cssCor = (c) => `rgb(${Math.round(c.r * 255)},${Math.round(c.g * 255)},${Math.round(c.b * 255)})`;
async function buscarRaiox() {
  if (!aberto || conexao !== "ok" || aba !== "raiox") return;
  try {
    const d = await ponte("raiox", null, 6000);
    if (d.status === 401) { gravarTok(""); mostrarConexao("parear", "O pareamento venceu ou foi apagado: pareie de novo."); return; }
    if (d.erro) { ui.lado.replaceChildren(el("div", { className: "g-cartao" }, [el("p", { className: "aviso", textContent: d.erro })])); return; }
    rx.dados = d; rx.hist.push(d.cpu.total); if (rx.hist.length > 90) rx.hist.shift();
    painelRaiox(d);
  } catch { clearInterval(timerRx); mostrarConexao("sem_pc", "A conexão com o GIDEON PC caiu."); }
}
function diagnostico(d) {
  const dicas = [], media = rx.hist.slice(-5).reduce((a, b) => a + b, 0) / Math.max(1, Math.min(5, rx.hist.length)), top = d.processos[0];
  if (media > 85) dicas.push(["🔥", `CPU no limite (${num(media)}%).${top ? ` Quem mais gasta: ${top.nome} (${num(top.cpu, 1)}%).` : ""}`]);
  else if (media > 60) dicas.push(["🟠", `CPU trabalhando bastante (${num(media)}%).`]);
  if (d.memoria.pct > 90) { const m = [...d.processos].sort((a, b) => b.mem_mb - a.mem_mb)[0]; dicas.push(["🧠", `Memória quase cheia (${num(d.memoria.pct)}%).${m ? ` Maior: ${m.nome} (${num(m.mem_mb)} MB).` : ""} Fechar abas e programas ajuda.`]); }
  else if (d.memoria.pct > 80) dicas.push(["🟠", `Memória alta (${num(d.memoria.pct)}%).`]);
  for (const k of d.discos) if (k.usado_pct > 90) dicas.push(["💾", `Disco ${k.nome} quase cheio (${num(k.usado_pct)}%).`]);
  if (d.bateria && !d.bateria.na_tomada && d.bateria.pct < 20) dicas.push(["🔋", `Bateria baixa (${d.bateria.pct}%).`]);
  if (d.taxas.rede_desce > 5 * 1048576) dicas.push(["🌐", `Baixando rápido: ${taxa(d.taxas.rede_desce)}.`]);
  if (!dicas.length) dicas.push(["✅", "Tudo tranquilo."]);
  return dicas;
}
function painelRaiox(d) {
  const barra = (pct) => el("div", { className: "pv-barra" }, [el("i", { style: `width:${clamp(pct, 0, 100)}%; background:${cssCor(corUso(pct))}` })]);
  const linha = (rot, val, sub) => el("div", { className: "pv-num" }, [el("span", { textContent: rot }), el("span", {}, [el("b", { textContent: val }), sub ? ` ${sub}` : null])]);
  const graf = el("canvas", { className: "pv-graf", width: 340, height: 54 });
  const g = graf.getContext("2d"); g.strokeStyle = "#4fc3ff"; g.lineWidth = 2; g.fillStyle = "rgba(79,195,255,.12)"; g.beginPath();
  rx.hist.forEach((v, i) => { const x = (i / 89) * 340, y = 52 - (v / 100) * 50; i ? g.lineTo(x, y) : g.moveTo(x, y); });
  g.stroke(); g.lineTo(((rx.hist.length - 1) / 89) * 340, 54); g.lineTo(0, 54); g.fill();
  const procs = d.processos.slice(0, 8);
  ui.lado.replaceChildren(
    el("div", { className: "g-cartao" }, [el("h3", { textContent: `Agora · ${d.computador}` }),
      linha("⚙️ CPU", `${num(d.cpu.total)}%`, `${d.cpu.nucleos.length} núcleos${d.cpu.mhz ? ` · ${num(d.cpu.mhz / 1000, 1)} GHz` : ""}`), barra(d.cpu.total), graf,
      linha("🧠 Memória", `${num(d.memoria.usada_gb, 1)} de ${num(d.memoria.total_gb, 1)} GB`, `(${num(d.memoria.pct)}%)`), barra(d.memoria.pct),
      linha("🌐 Rede", `↓ ${taxa(d.taxas.rede_desce)}`, `↑ ${taxa(d.taxas.rede_sobe)}`),
      linha("💽 Disco agora", `lê ${taxa(d.taxas.disco_leitura)}`, `grava ${taxa(d.taxas.disco_escrita)}`),
      d.bateria ? linha("🔋 Bateria", `${d.bateria.pct}%`, d.bateria.na_tomada ? "na tomada" : "na bateria") : null,
      linha("⏱️ Ligado há", duracao(d.ligado_ha_s), `· ${d.n_processos} programas`)]),
    el("div", { className: "g-cartao" }, [el("h3", { textContent: "Diagnóstico" }), ...diagnostico(d).map(([i, t]) => el("div", { className: "pv-dica", textContent: `${i} ${t}` }))]),
    el("div", { className: "g-cartao" }, [el("h3", { textContent: "Programas que mais gastam" }),
      el("table", { className: "pv-procs" }, [el("tbody", {}, procs.map((p) => el("tr", {}, [
        el("td", {}, [el("span", { className: "bola", style: `background:${cssCor(corUso(Math.min(100, p.cpu * 4)))}` }), p.nome]),
        el("td", { textContent: `${num(p.cpu, 1)}%` }), el("td", { textContent: `${num(p.mem_mb)} MB` })])))])]),
    el("div", { className: "g-cartao" }, [el("h3", { textContent: "Discos" }), ...d.discos.flatMap((k) => [linha(`💾 ${k.nome}`, `${num(k.usado_pct)}% usado`, `de ${num(k.total_gb)} GB`), barra(k.usado_pct)])]),
  );
}

// ---------- Raio-X: o PC em 3D ----------
const geoCaixa = new THREE.CylinderGeometry(Math.SQRT1_2, Math.SQRT1_2, 1, 4, 1).rotateY(Math.PI / 4); // prisma quadrado 1 x 1 x 1
const geoBorda = new THREE.EdgesGeometry(geoCaixa);
function bloco(w, h, d, cor, opac = 0.3) {
  const g = new THREE.Group();
  const m = new THREE.Mesh(geoCaixa, new THREE.MeshBasicMaterial({ color: cor, transparent: true, opacity: opac, depthWrite: false, blending: THREE.AdditiveBlending }));
  const l = new THREE.LineSegments(geoBorda, new THREE.LineBasicMaterial({ color: cor, transparent: true, opacity: 0.9 }));
  m.scale.set(w, h, d); l.scale.set(w, h, d); g.add(m, l); g.userData = { m, l }; return g;
}
const GW = 4, GH = 6, GD = 5; // gabinete (largura x altura x fundo)
function montar3D() {
  if (rx.r3) { ajustar3D(); return; }
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  // o composer converte a cor de fundo para sRGB duas vezes: valores bem baixos saem quase pretos, como o resto do Core
  const fundo = new THREE.Color().setRGB(0.0006, 0.0012, 0.0035);
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5)); renderer.setClearColor(fundo, 1);
  ui.palco.append(renderer.domElement);
  const cena = new THREE.Scene(); cena.fog = new THREE.FogExp2(fundo, 0.028);
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 200);
  const composer = new THREE.EffectComposer(renderer); composer.addPass(new THREE.RenderPass(cena, camera));
  const bloom = new THREE.UnrealBloomPass(new THREE.Vector2(256, 256), 0.55, 0.35, 0.22); composer.addPass(bloom); composer.addPass(new THREE.OutputPass());

  // gabinete de vidro, placa-mãe com trilhas e chão em grade
  const gab = bloco(GW, GH, GD, 0x1d6fd6, 0.05); gab.position.y = GH / 2; cena.add(gab);
  const placa = new THREE.Mesh(new THREE.PlaneGeometry(GD * 0.86, GH * 0.86), new THREE.MeshBasicMaterial({ color: 0x06213f, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }));
  placa.rotation.y = Math.PI / 2; placa.position.set(-GW / 2 + 0.06, GH / 2, 0); cena.add(placa);
  const trilhas = [];
  for (let i = 0; i < 26; i++) { // trilhas em "L" na placa
    const y0 = 0.6 + Math.random() * (GH - 1.2), z0 = -GD / 2 + 0.4 + Math.random() * (GD - 0.8), y1 = clamp(y0 + (Math.random() - 0.5) * 3, 0.5, GH - 0.5), z1 = clamp(z0 + (Math.random() - 0.5) * 3, -GD / 2 + 0.3, GD / 2 - 0.3);
    trilhas.push(-GW / 2 + 0.08, y0, z0, -GW / 2 + 0.08, y0, z1, -GW / 2 + 0.08, y0, z1, -GW / 2 + 0.08, y1, z1);
  }
  const geoT = new THREE.BufferGeometry(); geoT.setAttribute("position", new THREE.BufferAttribute(new Float32Array(trilhas), 3));
  const matT = new THREE.LineBasicMaterial({ color: 0x2a8cff, transparent: true, opacity: 0.35 }); cena.add(new THREE.LineSegments(geoT, matT));
  const chao = new THREE.PolarGridHelper(9, 16, 6, 64, 0x0f3460, 0x0a2240); cena.add(chao);

  // CPU: chip com uma torre de luz por núcleo, saindo da placa
  const xPlaca = -GW / 2 + 0.1, cpu = bloco(0.18, 1.5, 1.5, 0x3fa0ff, 0.25); cpu.position.set(xPlaca + 0.09, GH * 0.7, -0.4); cena.add(cpu);
  const nucleosG = new THREE.Group(); cena.add(nucleosG);
  const calor = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), new THREE.MeshBasicMaterial({ color: 0xff7a2a, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
  calor.position.copy(cpu.position).add(new THREE.Vector3(0.6, 0, 0)); cena.add(calor);
  // memória: 4 pentes; a parte acesa sobe com o uso
  const pentes = [0, 1, 2, 3].map((i) => {
    const g = new THREE.Group(), casco = bloco(0.95, 1.7, 0.07, 0x2f6fb0, 0.08), luz = bloco(0.9, 1.6, 0.05, 0x40d0ff, 0.55);
    g.add(casco, luz); g.position.set(xPlaca + 0.5, GH * 0.7, 0.75 + i * 0.28); cena.add(g); return { luz };
  });
  // disco: prato girando (velocidade = leitura + gravação) e anel do espaço usado
  const disco = new THREE.Group(); disco.position.set(0.2, 1.1, 1.2); cena.add(disco);
  const prato = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 0.06, 48), new THREE.MeshBasicMaterial({ color: 0x0d3a66, transparent: true, opacity: 0.7 }));
  const raios = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.CylinderGeometry(0.85, 0.85, 0.06, 8)), new THREE.LineBasicMaterial({ color: 0x5ab8ff }));
  const anel = new THREE.Mesh(new THREE.RingGeometry(0.95, 1.08, 64, 1, 0, 0.01), new THREE.MeshBasicMaterial({ color: 0x40d0ff, side: THREE.DoubleSide, transparent: true, opacity: 0.9 }));
  anel.rotation.x = -Math.PI / 2; anel.position.y = 0.05; disco.add(prato, raios, anel);
  // ventoinha no fundo: gira com a CPU
  const vent = new THREE.Group(); vent.position.set(0, GH * 0.72, -GD / 2 + 0.08); cena.add(vent);
  vent.add(new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.04, 8, 48), new THREE.MeshBasicMaterial({ color: 0x3fa0ff })));
  const pas = new THREE.Group(); vent.add(pas);
  for (let i = 0; i < 5; i++) { const p = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.75), new THREE.MeshBasicMaterial({ color: 0x2a7fe0, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false })); p.position.set(0, 0.42, 0); const h = new THREE.Group(); h.rotation.z = (i / 5) * Math.PI * 2; p.rotation.y = 0.5; h.add(p); pas.add(h); }
  // rede: cabo de luz saindo por cima; partículas descem (download, ciano) e sobem (upload, âmbar)
  const NP = 90, posR = new Float32Array(NP * 3), corR = new Float32Array(NP * 3), faseR = Float32Array.from({ length: NP }, () => Math.random());
  const caboX = -GW / 2 + 0.5, caboZ = -GD / 2 + 0.5;
  const geoCabo = new THREE.BufferGeometry(); geoCabo.setAttribute("position", new THREE.BufferAttribute(new Float32Array([caboX, GH, caboZ, caboX, GH + 5, caboZ]), 3));
  cena.add(new THREE.Line(geoCabo, new THREE.LineBasicMaterial({ color: 0x1d5fa8, transparent: true, opacity: 0.6 })));
  const geoR = new THREE.BufferGeometry(); geoR.setAttribute("position", new THREE.BufferAttribute(posR, 3)); geoR.setAttribute("color", new THREE.BufferAttribute(corR, 3));
  const particulas = new THREE.Points(geoR, new THREE.PointsMaterial({ size: 0.13, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); cena.add(particulas);
  // programas: bolhas em órbita, ligadas à CPU por um fio que acende com o uso
  const procs = Array.from({ length: 8 }, () => {
    const b = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), new THREE.MeshBasicMaterial({ color: 0x40a0ff, transparent: true, opacity: 0.45, depthWrite: false, blending: THREE.AdditiveBlending }));
    const geoF = new THREE.BufferGeometry(); geoF.setAttribute("position", new THREE.BufferAttribute(new Float32Array(17 * 3), 3));
    const fio = new THREE.Line(geoF, new THREE.LineBasicMaterial({ color: 0x40a0ff, transparent: true, opacity: 0.3, depthWrite: false, blending: THREE.AdditiveBlending }));
    cena.add(b, fio); const r = el("div", { className: "pv-rotulo" }); ui.palco.append(r); return { b, fio, r, cpu: 0, mem: 0, nome: "" };
  });

  const vista = { yaw: 0.9, pitch: 0.32, dist: 17, arrastando: null, ultimoToque: 0 };
  const c = ui.palco;
  c.addEventListener("pointerdown", (e) => { vista.arrastando = { x: e.clientX, y: e.clientY }; c.setPointerCapture(e.pointerId); c.style.cursor = "grabbing"; });
  c.addEventListener("pointermove", (e) => { if (!vista.arrastando) return; vista.yaw -= (e.clientX - vista.arrastando.x) * 0.008; vista.pitch = clamp(vista.pitch + (e.clientY - vista.arrastando.y) * 0.005, -0.1, 1.2); vista.arrastando = { x: e.clientX, y: e.clientY }; vista.ultimoToque = performance.now(); });
  const soltar = () => { vista.arrastando = null; c.style.cursor = ""; };
  c.addEventListener("pointerup", soltar); c.addEventListener("pointercancel", soltar);
  c.addEventListener("wheel", (e) => { e.preventDefault(); vista.dist = clamp(vista.dist + e.deltaY * 0.01, 9, 30); }, { passive: false });
  rx.r3 = { renderer, cena, camera, composer, bloom, nucleosG, nucleos: [], calor, pentes, disco, prato, raios, anel, anelPct: -1, pas, posR, corR, faseR, geoR, caboX, caboZ, procs, vista, matT, t0: performance.now(), tAnt: performance.now() };
  new ResizeObserver(ajustar3D).observe(ui.palco); ajustar3D();
}
function ajustar3D() {
  const r = rx.r3; if (!r) return;
  const w = ui.palco.clientWidth || 1, h = ui.palco.clientHeight || 1;
  r.renderer.setSize(w, h, false); r.composer.setSize(w, h); r.bloom.resolution.set(Math.round(w / 2), Math.round(h / 2));
  r.camera.aspect = w / h; r.camera.updateProjectionMatrix();
}
function nucleos3D(n) { // uma torre por núcleo, em grade sobre o chip
  const r = rx.r3; r.nucleosG.clear(); r.nucleos = [];
  const lados = Math.ceil(Math.sqrt(n)), passo = 1.3 / lados, tam = passo * 0.72, x0 = -GW / 2 + 0.28;
  for (let i = 0; i < n; i++) {
    const b = bloco(1, tam, tam, 0x40a0ff, 0.22), col = i % lados, lin = Math.floor(i / lados);
    b.position.set(x0, GH * 0.7 + 0.65 - passo / 2 - lin * passo, -0.4 - 0.65 + passo / 2 + col * passo);
    r.nucleosG.add(b); r.nucleos.push({ b, v: 0 });
  }
}
const _v = new THREE.Vector3();
function quadro3D(agora) {
  const r = rx.r3;
  if (!r || !aberto || aba !== "raiox" || conexao !== "ok") { rx.rodando = false; return; }
  requestAnimationFrame(quadro3D);
  if (document.hidden) return;
  const dt = Math.min(0.1, (agora - r.tAnt) / 1000), t = (agora - r.t0) / 1000; r.tAnt = agora;
  const d = rx.dados, k = 1 - Math.pow(0.02, dt); // suaviza a mudança dos números
  if (d) {
    if (r.nucleos.length !== d.cpu.nucleos.length) nucleos3D(d.cpu.nucleos.length);
    rx.cpu += (d.cpu.total - rx.cpu) * k; rx.mem += (d.memoria.pct - rx.mem) * k;
    rx.disco += (Math.log10(1 + d.taxas.disco_leitura + d.taxas.disco_escrita) - rx.disco) * k;
    rx.rede[0] += (Math.log10(1 + d.taxas.rede_desce) - rx.rede[0]) * k; rx.rede[1] += (Math.log10(1 + d.taxas.rede_sobe) - rx.rede[1]) * k;
    r.nucleos.forEach((n, i) => {
      n.v += ((d.cpu.nucleos[i] ?? 0) - n.v) * k;
      const comp = 0.08 + 1.6 * n.v / 100, cor = corUso(n.v);
      n.b.scale.x = comp; n.b.position.x = -GW / 2 + 0.28 + comp / 2;
      n.b.userData.m.material.color.copy(cor); n.b.userData.l.material.color.copy(cor);
    });
    r.calor.scale.setScalar(0.5 + rx.cpu / 90); r.calor.material.opacity = clamp((rx.cpu - 40) / 600, 0, 0.1);
    r.pentes.forEach((p, i) => { const parte = clamp(rx.mem / 25 - i, 0, 1); p.luz.scale.y = Math.max(0.001, parte); p.luz.position.y = -0.5 * (1 - parte) * 1.6; p.luz.visible = parte > 0.01; const cor = corUso(rx.mem); p.luz.userData.m.material.color.copy(cor); p.luz.userData.l.material.color.copy(cor); });
    const usado = d.discos[0]?.usado_pct ?? 0;
    if (Math.abs(usado - r.anelPct) > 0.4) { r.anelPct = usado; r.anel.geometry.dispose(); r.anel.geometry = new THREE.RingGeometry(0.95, 1.08, 64, 1, 0, Math.max(0.01, (usado / 100) * Math.PI * 2)); r.anel.material.color.copy(corUso(usado)); }
    d.processos.slice(0, 8).forEach((p, i) => { const q = r.procs[i]; q.cpu += (p.cpu - q.cpu) * k; q.mem = p.mem_mb; q.nome = p.nome; });
  }
  r.prato.rotation.y += dt * (0.2 + rx.disco * 1.6); r.raios.rotation.y = r.prato.rotation.y;
  r.pas.rotation.z -= dt * (1 + rx.cpu / 9);
  r.matT.opacity = 0.25 + 0.25 * Math.sin(t * 2) * (rx.cpu / 100);
  // rede: metade das partículas desce (download), metade sobe (upload); mais tráfego = mais rápidas e acesas
  for (let i = 0; i < r.faseR.length; i++) {
    const desce = i % 2 === 0, forca = desce ? rx.rede[0] : rx.rede[1], vel = 0.04 + forca * 0.09;
    r.faseR[i] = (r.faseR[i] + dt * vel) % 1;
    const f = desce ? 1 - r.faseR[i] : r.faseR[i], brilho = clamp((forca - 1.5) / 5, 0.05, 1);
    r.posR.set([r.caboX + Math.sin(i * 7.1) * 0.06, GH + f * 5, r.caboZ + Math.cos(i * 3.3) * 0.06], i * 3);
    r.corR.set(desce ? [0.25 * brilho, 0.85 * brilho, 1 * brilho] : [1 * brilho, 0.7 * brilho, 0.25 * brilho], i * 3);
  }
  r.geoR.attributes.position.needsUpdate = true; r.geoR.attributes.color.needsUpdate = true;
  // programas em órbita
  const centroCPU = new THREE.Vector3(-GW / 2 + 0.6, GH * 0.7, -0.4), w = ui.palco.clientWidth, h = ui.palco.clientHeight;
  r.procs.forEach((q, i) => {
    const a = (i / 8) * Math.PI * 2 + t * 0.12, raio = 4.6 + (i % 2) * 0.7, s = 0.14 + 0.5 * Math.sqrt(clamp(q.cpu, 0, 100) / 100) + 0.12 * Math.min(1, q.mem / 3000);
    q.b.position.set(Math.cos(a) * raio, GH + 1.2 + Math.sin(t * 0.7 + i) * 0.35 + (i % 3) * 0.5, Math.sin(a) * raio);
    q.b.scale.setScalar(s); q.b.visible = q.fio.visible = !!q.nome;
    const cor = corUso(Math.min(100, q.cpu * 2)); q.b.material.color.copy(cor); q.fio.material.color.copy(cor); q.fio.material.opacity = clamp(0.08 + q.cpu / 30, 0.08, 0.8);
    const meio = q.b.position.clone().add(centroCPU).multiplyScalar(0.5).add(new THREE.Vector3(0, 2.2, 0));
    const curva = new THREE.QuadraticBezierCurve3(q.b.position, meio, centroCPU), arr = q.fio.geometry.attributes.position.array;
    for (let j = 0; j <= 16; j++) { curva.getPoint(j / 16, _v); arr[j * 3] = _v.x; arr[j * 3 + 1] = _v.y; arr[j * 3 + 2] = _v.z; }
    q.fio.geometry.attributes.position.needsUpdate = true;
  });
  // câmera girando devagar (para enquanto o dono arrasta)
  const v = r.vista; if (!v.arrastando && agora - v.ultimoToque > 2500) v.yaw += dt * 0.12;
  r.camera.position.set(Math.cos(v.yaw) * Math.cos(v.pitch) * v.dist, GH * 0.55 + Math.sin(v.pitch) * v.dist, Math.sin(v.yaw) * Math.cos(v.pitch) * v.dist);
  r.camera.lookAt(0, GH * 0.62, 0); r.camera.updateMatrixWorld();
  r.procs.forEach((q) => { // nomes dos programas em cima das bolhas
    _v.copy(q.b.position); _v.y += q.b.scale.x + 0.1; _v.project(r.camera);
    const vis = q.nome && _v.z < 1 && Math.abs(_v.x) < 1.1 && Math.abs(_v.y) < 1.1;
    q.r.style.display = vis ? "block" : "none";
    if (vis) { q.r.style.left = `${(_v.x + 1) / 2 * w}px`; q.r.style.top = `${(1 - _v.y) / 2 * h}px`; const txt = `${q.nome} ${num(q.cpu, 1)}%`; if (q.r.dataset.t !== txt) { q.r.dataset.t = txt; q.r.replaceChildren(q.nome, " ", el("small", { textContent: `${num(q.cpu, 1)}%` })); } }
  });
  r.bloom.strength = 0.5 + rx.cpu / 900;
  r.composer.render();
}

// ---------- Minority Report ----------
const mr = { ligado: false, fluxo: null, pip: null, leitor: null, ultimoT: -1, fila: [], emVoo: false, falhas: 0, est: null, caixa: 0.6, suave: 5,
  stats: { mov: 0, cliques: 0, rolar: 0, ms: 0, n: 0 } };
try { const g = JSON.parse(localStorage.getItem("gideon_mr") || "{}"); if (g.caixa) mr.caixa = clamp(g.caixa, 0.4, 0.9); if (g.suave) mr.suave = clamp(g.suave, 1, 10); } catch {}
function guardarMR() { try { localStorage.setItem("gideon_mr", JSON.stringify({ caixa: mr.caixa, suave: mr.suave })); } catch {} }
function filtro1e() { // filtro "1 euro": parado = firme (sem tremer); rápido = acompanha sem atraso
  let x = null, dx = 0, tAnt = 0;
  const a = (fc, dt) => 1 / (1 + 1 / (2 * Math.PI * fc * dt));
  return (v, t, minCorte, beta) => {
    if (x === null) { x = v; tAnt = t; return v; }
    const dt = Math.max(1e-3, (t - tAnt) / 1000); tAnt = t;
    dx += a(1, dt) * ((v - x) / dt - dx);
    x += a(minCorte + beta * Math.abs(dx), dt) * (v - x); return x;
  };
}
const novoEstado = () => ({ fx: filtro1e(), fy: filtro1e(), cur: null, enviado: null, hist: [], modo: "livre", pinca: null, med: null, vDesde: 0, rolar: null, semMao: 0, texto: "" });
mr.est = novoEstado();
function estadoMR(t, ms = 0) {
  const e = mr.est, agora = performance.now();
  if (!ms && agora < (e.avisoAte || 0)) return; // um aviso curto (clique) ainda está na tela
  e.avisoAte = ms ? agora + ms : 0;
  if (e.texto === t) return; e.texto = t; if (ui) ui.camEstado.textContent = t;
}

export function mrProcessar(lm, agora) { // gestos → comandos do mouse (função separada: os testes usam mãos de mentira)
  const e = mr.est;
  if (!lm) {
    if (!e.semMao) e.semMao = agora;
    if (agora - e.semMao > 1200 && e.modo === "arrasto" && e.cur) { enviar({ acao: "soltar", x: e.cur.x, y: e.cur.y }); e.modo = "livre"; e.pinca = null; }
    if (agora - e.semMao > 400) { if (e.modo !== "arrasto") { e.pinca = null; e.modo = "livre"; } e.med = null; e.rolar = null; }
    estadoMR("mostre a mão para a câmera"); return;
  }
  e.semMao = 0;
  const m = interpretar(lm), k = mr.caixa, ajusta = (v) => clamp((v - (0.5 - k / 2)) / k, 0, 1);
  const corte = 3 / Math.pow(mr.suave, 0.68);
  const pos = { x: e.fx(ajusta(m.cursor.x), agora, corte, 8), y: e.fy(ajusta(m.cursor.y), agora, corte, 8) };
  e.hist.push({ t: agora, ...pos }); while (e.hist.length > 2 && agora - e.hist[0].t > 400) e.hist.shift();
  const antes = (ms) => { for (let i = e.hist.length - 1; i >= 0; i--) if (agora - e.hist[i].t >= ms) return e.hist[i]; return e.hist[0]; }; // fechar a pinça puxa o dedo: usa onde ele estava antes
  e.cur = pos;
  const d = m.dedos, V = d.ind && d.med && !d.anel && !d.mini && m.pincaD > 0.5 && m.pincaMed > 0.5;

  // ✌️ rolar: dois dedos parados 0,2 s; depois subir/descer a mão rola a página
  if (V && !e.pinca && !e.med) {
    if (!e.vDesde) e.vDesde = agora;
    if (!e.rolar && agora - e.vDesde > 200) e.rolar = { y: m.palma.y, acc: 0, ult: 0 };
  } else { e.vDesde = 0; e.rolar = null; }
  if (e.rolar) {
    e.rolar.acc += (m.palma.y - e.rolar.y) * 45; e.rolar.y = m.palma.y; // como no celular: subir a mão empurra a página para cima (desce o conteúdo)
    if (Math.abs(e.rolar.acc) >= 1 && agora - e.rolar.ult > 70) { const n = Math.trunc(e.rolar.acc); e.rolar.acc -= n; e.rolar.ult = agora; enviar({ acao: "rolar", quantidade: n }); mr.stats.rolar++; }
    estadoMR("✌️ rolando"); return;
  }
  // 🤏 polegar + indicador: rápida = clique; segurada ou mexendo = arrastar
  const pincando = e.pinca ? m.pincaD < 0.5 : m.pincaD < 0.33 && m.indLonge;
  if (pincando && !e.pinca) { const p0 = antes(120); e.pinca = { t: agora, x: p0.x, y: p0.y }; e.modo = "pinca"; }
  else if (!pincando && e.pinca) {
    if (e.modo === "arrasto") enviar({ acao: "soltar", x: pos.x, y: pos.y });
    else if (agora - e.pinca.t < 450) { enviar({ acao: "clicar", x: e.pinca.x, y: e.pinca.y }); mr.stats.cliques++; estadoMR("🤏 clique", 600); }
    e.pinca = null; e.modo = "livre";
  }
  if (e.pinca && e.modo === "pinca" && (agora - e.pinca.t > 450 || Math.hypot(pos.x - e.pinca.x, pos.y - e.pinca.y) > 0.04)) {
    enviar({ acao: "apertar", x: e.pinca.x, y: e.pinca.y }); e.modo = "arrasto";
  }
  // 🤌 polegar + médio (rápida): clique direito
  if (!e.pinca) {
    const med = e.med ? m.pincaMed < 0.5 : m.pincaMed < 0.3 && m.pincaD > 0.45;
    if (med && !e.med) { const p0 = antes(120); e.med = { t: agora, x: p0.x, y: p0.y }; }
    else if (!med && e.med) { if (agora - e.med.t < 600) { enviar({ acao: "clicar", botao: "direito", x: e.med.x, y: e.med.y }); mr.stats.cliques++; estadoMR("🤌 clique direito", 600); } e.med = null; }
  }
  // mover: livre ou arrastando; punho = pausa; durante a pinça e o clique direito o cursor fica parado (não treme o clique)
  if (m.forma === "punho" && e.modo !== "arrasto") { estadoMR("✊ pausa"); return; }
  if ((e.modo === "livre" && !e.med) || e.modo === "arrasto") {
    if (!e.enviado || Math.hypot(pos.x - e.enviado.x, pos.y - e.enviado.y) > 0.0012) { e.enviado = pos; enviar({ acao: "mover", x: pos.x, y: pos.y }); }
    estadoMR(e.modo === "arrasto" ? "🤏 arrastando" : "☝️ movendo");
  }
}

function enviar(cmd) {
  if (!mr.ligado && !mr.teste) return;
  const ult = mr.fila[mr.fila.length - 1];
  if (cmd.acao === "mover" && ult?.acao === "mover") mr.fila[mr.fila.length - 1] = cmd; // só o último movimento importa
  else mr.fila.push(cmd);
  if (cmd.acao === "mover") mr.stats.mov++;
  bombear();
}
async function bombear() {
  if (mr.emVoo || !mr.fila.length) return;
  mr.emVoo = true;
  const cmd = mr.fila.shift(), t0 = performance.now();
  try {
    const r = await ponte("mao", cmd, 3000);
    mr.falhas = 0; mr.stats.ms += performance.now() - t0; mr.stats.n++;
    if (r.parado) desligarMR("PARADO: o mouse foi ao canto de cima, à esquerda. Aperte Ligar para voltar.");
    else if (r.desligado) { const l = await ponte("mao", { acao: "ligar" }); if (l.ok) mr.fila.unshift(cmd); } // ficou 2 min parado: religa e repete
    else if (r.status === 401) { desligarMR("O pareamento venceu: pareie de novo."); gravarTok(""); mostrarConexao("parear"); }
    else if (r.status === 409) estadoMR(r.erro || "ocupado");
  } catch { if (++mr.falhas > 4) desligarMR("A ponte com o GIDEON PC caiu."); }
  finally { mr.emVoo = false; if (mr.fila.length) bombear(); }
  if (ui && performance.now() - (mr.statsEm || 0) > 300) { mr.statsEm = performance.now(); atualizarStats(); }
}
function atualizarStats() {
  const s = mr.stats;
  ui.stats.textContent = `⚡ ${s.n ? num(s.ms / s.n, 1) : "—"} ms por comando · ${num(s.mov)} movimentos · ${num(s.cliques)} cliques · ${num(s.rolar)} rolagens`;
}
function desenharMao(lm) {
  const c = ui.mao, g = c.getContext("2d"), k = mr.caixa;
  g.clearRect(0, 0, c.width, c.height);
  g.strokeStyle = "rgba(127,198,255,.35)"; g.setLineDash([6, 6]); g.strokeRect((0.5 - k / 2) * c.width, (0.5 - k / 2) * c.height, k * c.width, k * c.height); g.setLineDash([]);
  if (!lm) return;
  const cor = mr.est.modo === "arrasto" ? "#ffb547" : mr.est.pinca || mr.est.med ? "#7dffb0" : mr.est.rolar ? "#d49bff" : "#7fc6ff";
  g.strokeStyle = cor; g.lineWidth = 2; g.fillStyle = cor;
  for (const [a, b] of LIGACOES) { g.beginPath(); g.moveTo(lm[a].x * c.width, lm[a].y * c.height); g.lineTo(lm[b].x * c.width, lm[b].y * c.height); g.stroke(); }
  g.beginPath(); g.arc(lm[8].x * c.width, lm[8].y * c.height, 6, 0, Math.PI * 2); g.fill();
}
const agendar = (f) => (mr.pip && !mr.pip.closed ? mr.pip : window).requestAnimationFrame(f); // a janela flutuante continua desenhando com o Core escondido
function laco() {
  if (!mr.ligado) return;
  const v = ui.video;
  if (v.readyState >= 2 && v.currentTime !== mr.ultimoT) {
    mr.ultimoT = v.currentTime;
    const agora = performance.now(), lm = mr.leitor.detectForVideo(v, agora).landmarks?.[0] ?? null;
    desenharMao(lm); mrProcessar(lm, agora);
  }
  agendar(laco);
}
async function abrirFlutuante() {
  const pip = await window.documentPictureInPicture.requestWindow({ width: 340, height: 300 });
  const st = pip.document.createElement("style");
  st.textContent = `body { margin:0; background:#02060e; color:#cfe6ff; font:12px system-ui, sans-serif; display:flex; flex-direction:column; height:100vh; }
    .pv-cam { position:relative; flex:1; overflow:hidden; background:#000; } .pv-cam video, .pv-cam canvas { position:absolute; inset:0; width:100%; height:100%; object-fit:cover; transform:scaleX(-1); }
    .pv-camestado { position:absolute; left:8px; right:8px; bottom:6px; font-weight:700; letter-spacing:.1em; text-transform:uppercase; color:#7fc6ff; text-shadow:0 0 6px #000; }
    button { margin:6px; padding:8px; border-radius:10px; border:1px solid #ff6b6b; background:rgba(255,80,80,.12); color:#ffd0d0; font:600 13px system-ui; cursor:pointer; }`;
  const parar = pip.document.createElement("button"); parar.textContent = "■ Desligar o Minority Report"; parar.onclick = () => desligarMR("desligado por você");
  pip.document.head.append(st); pip.document.body.append(ui.cam, parar);
  ui.video.play().catch(() => {});
  pip.addEventListener("pagehide", () => { ui.vaga.append(ui.cam); ui.video.play().catch(() => {}); mr.pip = null; if (mr.ligado) desligarMR("janela flutuante fechada"); });
  return pip;
}
async function ligarMR() {
  if (mr.ligado || mr.ligando) return;
  mr.ligando = true; ui.btnMR.disabled = true;
  try {
    deps?.pararGestos?.(); // os gestos do Core usam a mesma câmera
    if (ui.chkFlut.checked && "documentPictureInPicture" in window) { try { mr.pip = await abrirFlutuante(); } catch (e) { console.warn("janela flutuante:", e); mr.pip = null; } } // precisa ser logo no clique
    estadoMR("ligando a câmera…");
    try { mr.fluxo = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } }, audio: false }); }
    catch (e) { fecharFlutuante(); estadoMR("sem câmera: " + (e.name === "NotAllowedError" ? "permissão negada" : e.message)); return; }
    ui.video.srcObject = mr.fluxo; await ui.video.play().catch(() => {});
    estadoMR("carregando o leitor de mãos…");
    try { mr.leitor = await leitorMaos(); } catch { pararCamera(); fecharFlutuante(); estadoMR("este navegador não conseguiu ler as mãos"); return; }
    const r = await ponte("mao", { acao: "ligar" }).catch(() => null);
    if (!r?.ok) { pararCamera(); fecharFlutuante(); estadoMR(r?.erro || "não consegui falar com o GIDEON PC"); return; }
    mr.ligado = true; mr.est = novoEstado(); mr.fila = []; mr.falhas = 0;
    ui.btnMR.textContent = "■ Desligar o Minority Report"; ui.btnMR.classList.add("perigo");
    estadoMR("mostre a mão para a câmera"); agendar(laco);
  } finally { mr.ligando = false; ui.btnMR.disabled = false; }
}
function pararCamera() { mr.fluxo?.getTracks().forEach((t) => t.stop()); mr.fluxo = null; if (ui) ui.video.srcObject = null; }
function fecharFlutuante() { const p = mr.pip; mr.pip = null; try { p?.close(); } catch {} if (ui && ui.cam.parentElement !== ui.vaga) ui.vaga.append(ui.cam); }
function desligarMR(motivo) {
  const estava = mr.ligado, arrastando = mr.est.modo === "arrasto" ? mr.est.cur : null;
  mr.ligado = false; mr.fila = [];
  if (estava) (async () => { // primeiro solta o botão (se estava arrastando), depois desliga
    if (arrastando) await ponte("mao", { acao: "soltar", ...arrastando }).catch(() => {});
    await ponte("mao", { acao: "desligar" }).catch(() => {});
  })();
  pararCamera(); fecharFlutuante();
  if (ui) { ui.btnMR.textContent = "▶ Ligar o Minority Report"; ui.btnMR.classList.remove("perigo"); desenharMao(null); atualizarStats(); }
  mr.est = novoEstado(); estadoMR(motivo || "desligado", 1);
}
addEventListener("pagehide", () => { if (mr.ligado) fetch(`${PONTE}/mao`, { method: "POST", keepalive: true, headers: { "Content-Type": "application/json", "x-gideon-ponte": lerTok() }, body: JSON.stringify({ acao: "desligar" }) }).catch(() => {}); });

// ---------- abrir e fechar ----------
addEventListener("keydown", (e) => { if (aberto && e.key === "Escape") fecharPC(); });
export function abrirPC(d = {}) {
  deps = d; ui ??= criarUI();
  ui.raiz.hidden = false; aberto = true; deps?.pausar?.(true);
  trocarAba(d.aba === "mr" ? "mr" : d.aba === "raiox" ? "raiox" : aba);
  conectar();
}
export function fecharPC() {
  if (!ui) return;
  ui.raiz.hidden = true; aberto = false; clearInterval(timerRx); deps?.pausar?.(false);
  if (mr.ligado && !mr.pip) desligarMR("desligado ao fechar o PC ao vivo"); // com a janela flutuante, continua (ela tem o botão de desligar)
}
export const pcAberto = () => aberto;
window.__gideonPC = { mr, rx, mrProcessar, interpretar, estado: () => ({ conexao, aba, versaoPC }), testarMR(on) { mr.teste = on; mr.est = novoEstado(); mr.fila = []; } }; // para os testes
