// GIDEON Core — Invention Lab (módulo 64, parte 1, decisão 030): a ideia de um aparelho vira conceito, peças, ligações,
// caixa em 3D com as peças dentro, simulador das regras, código inicial e a lista do que é hipótese x o que já foi validado.
// Quem monta o projeto é a IA (rota nexus/invencao-criar); o 3D e o simulador rodam no aparelho.
import * as THREE from "./vendor/three-core.js";

const el = (tag, props = {}, filhos = []) => { const e = Object.assign(document.createElement(tag), props); e.append(...filhos.filter((f) => f != null)); return e; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const fmt = (n) => Number(n).toLocaleString("pt-BR", { maximumFractionDigits: 1 });
const COR_TIPO = { controlador: "#2fc6ff", sensor: "#3ddc97", atuador: "#ffcf6e", tela: "#4fa3ff", energia: "#ff8f6b", comunicacao: "#9fe8ff", estrutura: "#7f95b8" };
const NOME_TIPO = { controlador: "controlador", sensor: "sensor", atuador: "atuador", tela: "tela", energia: "energia", comunicacao: "comunicação", estrutura: "estrutura" };
const COR_SINAL = { energia: "#ff6b6b", terra: "#9aa4b2", dados: "#2fc6ff", digital: "#2fc6ff", "analógico": "#3ddc97", i2c: "#ffcf6e", spi: "#4fa3ff", uart: "#9fe8ff" };
const ICONE_SAIDA = { notificacao: "📱", led: "💡", tela: "🖥️", som: "🔊", motor: "⚙️" };
const EXEMPLOS = ["um aparelho que monitora o quarto: temperatura, umidade e barulho, e avisa no celular",
  "um lembrete que avisa quando a planta precisa de água", "um alarme que avisa se a porta ficou aberta", "uma luz que acende sozinha quando alguém passa no corredor à noite"];

let ui = null, r3 = null, deps = null, aberto = false, inv = null, aba = "conceito", disparadas = new Set(), valores = {}, antes = 0;

// ---------- interface ----------
function criarUI() {
  const css = el("style", { textContent: `
  #invencao { position:fixed; inset:0; z-index:4; display:flex; flex-direction:column; background:radial-gradient(ellipse at 40% 40%, #08142e, #02040a); color:var(--g-texto); font:14px/1.45 var(--g-fonte); }
  #invencao[hidden] { display:none; }
  #invencao .iv-topo { position:static; pointer-events:auto; display:flex; align-items:flex-end; justify-content:space-between; gap:10px; flex-wrap:wrap; padding:max(14px, env(safe-area-inset-top)) 16px 8px; }
  #invencao .iv-topo h2 { margin:8px 0 0; }
  .iv-corpo { flex:1; display:flex; min-height:0; }
  .iv-palco { position:relative; flex:1; min-width:0; background:#030713; touch-action:none; }
  .iv-palco canvas { position:absolute; inset:0; width:100%; height:100%; display:block; }
  .iv-rot { position:absolute; left:0; top:0; transform:translate(-50%, -130%); font:700 10px var(--g-fonte-titulo); letter-spacing:.08em; color:var(--g-texto); background:rgba(4,10,18,.72); border:1px solid var(--g-borda); border-radius:6px; padding:2px 6px; pointer-events:none; white-space:nowrap; }
  .iv-rot.destaque { border-color:var(--g-ciano); color:#fff; box-shadow:0 0 10px rgba(47,198,255,.4); }
  .iv-dica { position:absolute; left:12px; bottom:12px; font-size:12px; color:var(--g-texto-2); background:rgba(4,10,18,.65); border:1px solid var(--g-borda); border-radius:10px; padding:5px 10px; pointer-events:none; max-width:calc(100% - 24px); }
  .iv-lado { width:400px; overflow-y:auto; padding:0 16px 24px; }
  .iv-lado .g-cartao { padding:12px 14px; margin-bottom:12px; }
  .iv-lado h3 { margin:0 0 8px; font:700 11px var(--g-fonte-titulo); letter-spacing:.16em; text-transform:uppercase; }
  .iv-lado textarea, .iv-lado select { width:100%; box-sizing:border-box; background:rgba(6,10,24,.85); color:var(--g-texto); border:1px solid var(--g-borda-forte); border-radius:10px; padding:8px 10px; font:inherit; }
  .iv-ex { display:flex; flex-wrap:wrap; gap:6px; margin-top:8px; }
  .iv-ex button { background:rgba(10,12,30,.6); border:1px solid var(--g-borda); color:var(--g-texto-2); border-radius:999px; padding:5px 10px; font:12px var(--g-fonte); cursor:pointer; text-align:left; }
  .iv-abas { position:sticky; top:0; z-index:1; display:flex; gap:4px; padding:4px; margin:0 0 12px; background:rgba(4,8,20,.94); border:1px solid var(--g-borda); border-radius:12px; overflow-x:auto; scrollbar-width:none; }
  .iv-abas button { flex:1 0 auto; background:transparent; border:0; border-radius:9px; padding:8px 9px; color:var(--g-texto-2); font:600 12.5px/1 var(--g-fonte); cursor:pointer; white-space:nowrap; }
  .iv-abas button[aria-selected="true"] { background:var(--g-botao); color:#fff; }
  .iv-peca { display:flex; gap:10px; align-items:flex-start; padding:8px 0; border-top:1px solid rgba(28,58,82,.5); cursor:pointer; } .iv-peca:first-child { border-top:0; }
  .iv-peca i { flex:0 0 10px; height:10px; border-radius:3px; margin-top:5px; }
  .iv-peca small, .iv-lig small { color:var(--g-texto-2); }
  .iv-lig { display:grid; grid-template-columns:1fr auto 1fr; gap:6px; align-items:center; padding:6px 0; border-top:1px solid rgba(28,58,82,.5); font-size:13px; } .iv-lig:first-child { border-top:0; }
  .iv-lig b { font-weight:600; } .iv-lig .seta { font:700 11px var(--g-fonte-titulo); padding:2px 6px; border-radius:6px; text-align:center; }
  .iv-entrada { margin:8px 0 12px; } .iv-entrada label { display:flex; justify-content:space-between; font-size:13px; } .iv-entrada input { width:100%; accent-color:#2fc6ff; }
  .iv-saidas { display:grid; grid-template-columns:1fr 1fr; gap:8px; }
  .iv-saida { border:1px solid var(--g-borda); border-radius:10px; padding:8px 10px; background:rgba(6,10,24,.6); transition:.2s; } .iv-saida b { display:block; font-size:13px; }
  .iv-saida small { color:var(--g-texto-2); } .iv-saida.ligada { border-color:#ffcf6e; background:rgba(255,207,110,.12); box-shadow:0 0 14px rgba(255,207,110,.25); }
  .iv-regra { font-size:12.5px; color:var(--g-texto-2); padding:3px 0; } .iv-regra.ok { color:var(--ok, #3ddc97); }
  .iv-codigo { max-height:340px; overflow:auto; background:#050a16; border:1px solid var(--g-borda); border-radius:10px; padding:10px; font:12px/1.45 ui-monospace, SFMono-Regular, Menlo, monospace; white-space:pre; color:#cfe6ff; }
  .iv-val li { margin:6px 0; } .iv-val ul { padding-left:18px; margin:4px 0 10px; }
  .iv-val .linha-val { display:flex; gap:8px; align-items:flex-start; justify-content:space-between; }
  .iv-val .linha-val button { flex:0 0 auto; font-size:11.5px; padding:4px 8px; border-radius:8px; border:1px solid var(--g-borda-forte); background:rgba(10,16,40,.8); color:var(--g-texto); cursor:pointer; }
  .iv-selo { display:inline-block; font:700 10px var(--g-fonte-titulo); letter-spacing:.1em; text-transform:uppercase; padding:3px 8px; border-radius:6px; border:1px solid rgba(255,207,110,.5); color:#ffcf6e; margin-left:6px; vertical-align:2px; }
  .iv-selo.ok { border-color:rgba(61,220,151,.5); color:#3ddc97; }
  @media (max-width: 760px) { .iv-corpo { flex-direction:column; overflow-y:auto; } .iv-palco { flex:0 0 42vh; } .iv-lado { width:auto; overflow:visible; } }` });
  const fechar = el("button", { textContent: "✕", ariaLabel: "Fechar o Invention Lab", onclick: () => fecharInvencao() });
  fechar.style.cssText = "background:rgba(10,12,30,.8); border:1px solid var(--g-borda-forte); border-radius:50%; width:36px; height:36px; color:var(--g-texto); cursor:pointer";
  const ideia = el("textarea", { rows: 3, placeholder: "Descreva o aparelho que você quer inventar: o que ele faz e para quem." });
  const btnInventar = el("button", { className: "btn ok", textContent: "💡 Inventar" });
  const msgNova = el("p", { className: "g-apoio" });
  btnInventar.addEventListener("click", () => inventar(ideia, btnInventar, msgNova));
  const lista = el("select", { ariaLabel: "Minhas invenções" });
  lista.addEventListener("change", () => { if (lista.value) abrirProjeto(Number(lista.value)); });
  const apagar = el("button", { className: "btn perigo", textContent: "Apagar", onclick: async () => {
    if (!inv || !confirm(`Apagar a invenção "${inv.titulo}"?`)) return;
    await deps.nexus("invencao-apagar", { id: inv.id }).catch(() => {}); inv = null; await carregarLista(true);
  } });
  const abas = el("div", { className: "iv-abas" }), conteudo = el("div");
  abas.setAttribute("role", "tablist");
  for (const [id, nome] of [["conceito", "Conceito"], ["pecas", "Peças"], ["ligacoes", "Ligações"], ["simular", "Simular"], ["codigo", "Código"], ["validacao", "Validação"]]) {
    const b = el("button", { type: "button", textContent: nome, onclick: () => { aba = id; desenharAba(); } }); b.dataset.aba = id; b.setAttribute("role", "tab"); abas.append(b);
  }
  const projeto = el("section", { className: "g-cartao", hidden: true }, [el("h3", {}, [el("span", { id: "iv-titulo" }), el("span", { id: "iv-selo", className: "iv-selo" })]), abas, conteudo]);
  const lado = el("div", { className: "iv-lado" }, [
    el("section", { className: "g-cartao" }, [el("h3", { textContent: "Nova invenção" }), ideia,
      el("div", { className: "iv-ex" }, EXEMPLOS.map((t) => el("button", { type: "button", textContent: t.length > 52 ? t.slice(0, 50) + "…" : t, title: t, onclick: () => { ideia.value = t; ideia.focus(); } }))),
      el("div", { className: "acoes" }, [btnInventar]), msgNova]),
    el("section", { className: "g-cartao" }, [el("h3", { textContent: "Minhas invenções" }), lista, el("div", { className: "acoes" }, [apagar])]),
    projeto,
  ]);
  const palco = el("div", { className: "iv-palco" }, [el("canvas", { id: "iv-3d" }), el("div", { id: "iv-rotulos" }),
    el("div", { className: "iv-dica", textContent: "Modelo conceitual (não é peça para fabricar): arraste para girar · toque numa peça da lista para destacar" })]);
  const raiz = el("section", { id: "invencao", hidden: true }, [
    el("header", { className: "iv-topo" }, [el("div", {}, [el("span", { className: "g-barra" }), el("h2", { className: "g-titulo" }, ["Invention ", el("em", { textContent: "Lab" })])]),
      el("div", { className: "acoes" }, [fechar])]),
    el("div", { className: "iv-corpo" }, [palco, lado]),
  ]);
  document.head.append(css); document.body.append(raiz);
  return { raiz, palco, lista, apagar, projeto, abas, conteudo, canvas3d: raiz.querySelector("#iv-3d"), rotulos: raiz.querySelector("#iv-rotulos"),
    titulo: raiz.querySelector("#iv-titulo"), selo: raiz.querySelector("#iv-selo"), ideia };
}

async function inventar(caixa, botao, msg) {
  const texto = caixa.value.trim();
  if (texto.length < 6) { msg.textContent = "Descreva a ideia com um pouco mais de detalhe."; caixa.focus(); return; }
  botao.disabled = true; msg.className = "g-apoio carregando"; msg.textContent = "A GIDEON está projetando (uns 30 a 60 s)";
  try {
    const novo = await deps.nexus("invencao-criar", { ideia: texto });
    caixa.value = ""; msg.className = "g-apoio"; msg.textContent = "Pronto. Tudo começa como hipótese: teste e marque o que funcionar.";
    aba = "conceito"; await carregarLista(false); mostrar(novo);
  } catch (e) { msg.className = "erro"; msg.textContent = "Não deu: " + e.message; }
  botao.disabled = false;
}
async function carregarLista(abrirPrimeira) {
  const { invencoes = [] } = await deps.nexus("invencoes").catch(() => ({ invencoes: [] }));
  ui.lista.replaceChildren(...(invencoes.length ? invencoes.map((x) => el("option", { value: String(x.id), textContent: x.titulo, selected: inv?.id === x.id }))
    : [el("option", { value: "", textContent: "Nenhuma ainda: descreva uma ideia acima" })]));
  ui.apagar.disabled = !invencoes.length;
  if (abrirPrimeira) { if (invencoes.length) await abrirProjeto(invencoes[0].id); else { ui.projeto.hidden = true; montar3D(); } }
}
async function abrirProjeto(id) {
  try { mostrar(await deps.nexus("invencao", { id })); } catch (e) { ui.projeto.hidden = false; ui.conteudo.replaceChildren(el("p", { className: "erro", textContent: "Não consegui abrir: " + e.message })); }
}
function mostrar(dado) {
  inv = dado; disparadas = new Set(); valores = {};
  for (const e of inv.dados.simulacao?.entradas ?? []) valores[e.id] = e.valor;
  ui.projeto.hidden = false; ui.titulo.textContent = inv.titulo;
  [...ui.lista.options].forEach((o) => { o.selected = Number(o.value) === inv.id; });
  atualizarSelo(); desenharAba(); montar3D();
}
function atualizarSelo() {
  const feitos = new Set((inv.validado ?? []).map((v) => v.texto)), n = feitos.size;
  const h = (inv.dados.validacao?.hipoteses ?? []).filter((x) => !feitos.has(x)).length; // hipóteses que ainda faltam testar
  ui.selo.className = "iv-selo" + (n ? " ok" : "");
  ui.selo.textContent = n ? `${n} validado${n > 1 ? "s" : ""} · ${h} hipótese${h === 1 ? "" : "s"}` : "tudo hipótese";
}

// ---------- abas ----------
function desenharAba() {
  for (const b of ui.abas.children) b.setAttribute("aria-selected", String(b.dataset.aba === aba));
  const d = inv.dados, c = ui.conteudo;
  if (aba === "conceito") {
    c.replaceChildren(
      el("p", {}, [el("b", { textContent: "Problema: " }), d.conceito.problema || "—"]),
      el("p", {}, [el("b", { textContent: "Como funciona: " }), d.conceito.como_funciona || "—"]),
      el("p", {}, [el("b", { textContent: "Quem usa: " }), d.conceito.quem_usa || "—"]),
      d.requisitos.length ? el("div", {}, [el("b", { textContent: "Requisitos" }), el("ul", {}, d.requisitos.map((r) => el("li", { textContent: r })))]) : "",
      el("p", { className: "g-apoio", textContent: `Ideia original: "${inv.ideia}"` }));
  } else if (aba === "pecas") {
    c.replaceChildren(...d.pecas.map((p) => {
      const linha = el("div", { className: "iv-peca", onclick: () => destacar(p.id) }, [el("i", { style: `background:${COR_TIPO[p.tipo]}` }),
        el("div", {}, [el("b", { textContent: `${p.qtd > 1 ? p.qtd + "× " : ""}${p.nome}` }), el("div", {}, [el("small", { textContent: `${NOME_TIPO[p.tipo]} · ${p.funcao}` })])])]);
      return linha;
    }), el("p", { className: "g-apoio", textContent: "Peças comuns de loja de eletrônica. Modelo e quantidade são sugestão: confira antes de comprar." }));
  } else if (aba === "ligacoes") {
    const nome = (id) => d.pecas.find((p) => p.id === id)?.nome ?? id;
    c.replaceChildren(...(d.ligacoes.length ? d.ligacoes.map((l) => el("div", { className: "iv-lig" }, [
      el("span", {}, [el("b", { textContent: nome(l.de) }), el("br"), el("small", { textContent: l.pino_de || "—" })]),
      el("span", { className: "seta", textContent: `${l.sinal} →`, style: `color:${COR_SINAL[l.sinal] ?? "#2fc6ff"}; border:1px solid ${COR_SINAL[l.sinal] ?? "#2fc6ff"}55` }),
      el("span", {}, [el("b", { textContent: nome(l.para) }), el("br"), el("small", { textContent: l.pino_para || "—" })])]))
      : [el("p", { className: "g-apoio", textContent: "Sem ligações nesta versão." })]),
      el("p", { className: "aviso", textContent: "⚠️ Hipótese: confira cada pino na folha de dados (datasheet) da peça antes de ligar. Ligue sempre sem energia e use fonte USB ou pilhas, nunca a tomada direto." }));
  } else if (aba === "simular") desenharSimulador(c);
  else if (aba === "codigo") {
    const copiar = el("button", { className: "btn", textContent: "📋 Copiar", onclick: async () => { try { await navigator.clipboard.writeText(d.codigo.texto); copiar.textContent = "✅ Copiado"; } catch { copiar.textContent = "Não deu para copiar"; } setTimeout(() => { copiar.textContent = "📋 Copiar"; }, 1800); } });
    const baixar = el("button", { className: "btn", textContent: "⬇️ Baixar", onclick: () => { const a = el("a", { href: URL.createObjectURL(new Blob([d.codigo.texto], { type: "text/plain" })), download: d.codigo.arquivo }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); } });
    c.replaceChildren(el("p", { className: "g-apoio", textContent: `${d.codigo.linguagem} · ${d.codigo.arquivo} · código inicial, ainda não testado: compile no Arduino IDE e teste por partes.` }),
      el("div", { className: "acoes" }, [copiar, baixar]), el("pre", { className: "iv-codigo", textContent: d.codigo.texto || "(sem código nesta versão)" }));
  } else if (aba === "validacao") desenharValidacao(c);
}
const passou = (v, op, x) => op === ">" ? v > x : op === "<" ? v < x : op === ">=" ? v >= x : op === "<=" ? v <= x : Math.abs(v - x) < 1e-9;
function avaliar() { // quais regras valem agora e quais saídas ligam (sem eval: só os 5 operadores)
  const sim = inv.dados.simulacao, ligadas = new Map();
  sim.regras.forEach((r, i) => { if (passou(valores[r.entrada], r.op, r.valor)) { disparadas.add(i); if (!ligadas.has(r.saida)) ligadas.set(r.saida, []); ligadas.get(r.saida).push(r.texto || "ligou"); } });
  return ligadas;
}
function desenharSimulador(c) {
  const sim = inv.dados.simulacao;
  if (!sim.entradas.length || !sim.regras.length) { c.replaceChildren(el("p", { className: "g-apoio", textContent: "Esta invenção não tem regras para simular." })); return; }
  const saidasEl = el("div", { className: "iv-saidas" }), regrasEl = el("div"), botoes = el("div", { className: "acoes" });
  const nomeE = (id) => sim.entradas.find((e) => e.id === id)?.nome ?? id, nomeS = (id) => sim.saidas.find((s) => s.id === id)?.nome ?? id;
  const atualizar = () => {
    const ligadas = avaliar();
    saidasEl.replaceChildren(...sim.saidas.map((s) => el("div", { className: "iv-saida" + (ligadas.has(s.id) ? " ligada" : "") }, [
      el("b", { textContent: `${ICONE_SAIDA[s.tipo] ?? "•"} ${s.nome}` }), el("small", { textContent: ligadas.has(s.id) ? ligadas.get(s.id).join(" · ") : "desligado" })])));
    regrasEl.replaceChildren(el("b", { textContent: `Regras testadas: ${disparadas.size} de ${sim.regras.length}` }),
      ...sim.regras.map((r, i) => el("div", { className: "iv-regra" + (disparadas.has(i) ? " ok" : ""), textContent: `${disparadas.has(i) ? "✓" : "○"} se ${nomeE(r.entrada)} ${r.op} ${fmt(r.valor)} → ${nomeS(r.saida)}${r.texto ? ` ("${r.texto}")` : ""}` })));
    const jaTem = (inv.validado ?? []).some((v) => v.texto === LOGICA);
    botoes.replaceChildren(...[el("button", { className: "btn", textContent: "▶ Testar sozinho", onclick: varrer }),
      disparadas.size === sim.regras.length && !jaTem ? el("button", { className: "btn ok", textContent: "✅ Marcar a lógica como testada", onclick: () => validar(LOGICA) }) : null,
      jaTem ? el("span", { className: "iv-selo ok", textContent: "lógica testada" }) : null].filter(Boolean));
    acenderSaidas(ligadas.size > 0);
  };
  const entradas = sim.entradas.map((e) => {
    const passo = (e.max - e.min) / 100 > 1 ? 1 : Number(((e.max - e.min) / 100).toPrecision(2));
    const valor = el("span", { textContent: `${fmt(valores[e.id])} ${e.unidade}` });
    const r = el("input", { type: "range", min: e.min, max: e.max, step: passo, value: valores[e.id], ariaLabel: e.nome });
    r.addEventListener("input", () => { valores[e.id] = Number(r.value); valor.textContent = `${fmt(valores[e.id])} ${e.unidade}`; atualizar(); });
    return el("div", { className: "iv-entrada" }, [el("label", {}, [el("span", { textContent: e.nome }), valor]), r]);
  });
  async function varrer() { // passa cada entrada do mínimo ao máximo, para disparar todas as regras
    for (const e of sim.entradas) {
      const original = valores[e.id];
      for (let k = 0; k <= 20; k++) { valores[e.id] = e.min + ((e.max - e.min) * k) / 20; sincronizar(); atualizar(); await new Promise((ok) => setTimeout(ok, 45)); if (!aberto || aba !== "simular") return; }
      valores[e.id] = original; sincronizar(); atualizar();
    }
  }
  const sincronizar = () => entradas.forEach((div, i) => { const e = sim.entradas[i]; div.querySelector("input").value = valores[e.id]; div.querySelector("label span:last-child").textContent = `${fmt(valores[e.id])} ${e.unidade}`; });
  c.replaceChildren(el("p", { className: "g-apoio", textContent: "Mexa nos sensores e veja o aparelho reagir. Isso testa só a LÓGICA das regras, não as peças de verdade." }),
    ...entradas, saidasEl, el("div", { style: "margin-top:10px" }, [regrasEl]), botoes);
  atualizar();
}
const LOGICA = "Lógica das regras testada no simulador do Invention Lab";
async function validar(texto, desfazer = false) {
  try { inv = await deps.nexus("invencao-validar", { id: inv.id, item: texto, desfazer }); atualizarSelo(); desenharAba(); }
  catch (e) { alert("Não consegui salvar: " + e.message); }
}
function desenharValidacao(c) {
  const v = inv.dados.validacao, feitos = inv.validado ?? [], ok = new Set(feitos.map((x) => x.texto));
  const quando = (iso) => new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
  c.replaceChildren(el("div", { className: "iv-val" }, [
    el("b", { textContent: "✅ Validado (testado de verdade)" }),
    feitos.length ? el("ul", {}, feitos.map((x) => el("li", {}, [el("div", { className: "linha-val" }, [el("span", { textContent: `${x.texto} (${quando(x.quando)})` }),
      el("button", { textContent: "desfazer", onclick: () => validar(x.texto, true) })])]))) : el("p", { className: "g-apoio", textContent: "Nada ainda. Teste no simulador ou na vida real e marque aqui." }),
    el("b", { textContent: "🧪 Hipóteses (ainda não testadas)" }),
    el("ul", {}, v.hipoteses.filter((h) => !ok.has(h)).map((h) => el("li", {}, [el("div", { className: "linha-val" }, [el("span", { textContent: h }),
      el("button", { textContent: "testei, funcionou", onclick: () => validar(h) })])]))),
    v.testes.length ? el("div", {}, [el("b", { textContent: "📋 Próximos testes (na ordem)" }), el("ol", {}, v.testes.map((t) => el("li", { textContent: t })))]) : null,
    v.riscos.length ? el("div", {}, [el("b", { textContent: "⚠️ Cuidados" }), el("ul", {}, v.riscos.map((t) => el("li", { textContent: t })))]) : null,
  ]));
}

// ---------- 3D: caixa transparente com as peças dentro e os fios entre elas ----------
const aditivo = (extra = {}) => ({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, ...extra });
const geoCaixa = new THREE.CylinderGeometry(Math.SQRT1_2, Math.SQRT1_2, 1, 4, 1).rotateY(Math.PI / 4);
const geoBorda = new THREE.EdgesGeometry(geoCaixa);
const TAM_TIPO = { controlador: [0.42, 0.12, 0.32], sensor: [0.2, 0.2, 0.2], atuador: [0.18, 0.22, 0.18], tela: [0.36, 0.08, 0.24], energia: [0.3, 0.26, 0.22], comunicacao: [0.22, 0.08, 0.16], estrutura: [0.3, 0.06, 0.3] };
function montar3D() {
  if (!ui) return;
  if (!r3) {
    let renderer = null, composer = null;
    try {
      renderer = new THREE.WebGLRenderer({ canvas: ui.canvas3d, antialias: true, powerPreference: "high-performance" });
      renderer.setClearColor(0x030713, 1); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.95;
    } catch (e) { console.warn("invenção 3D:", e); }
    const cena = new THREE.Scene(), camera = new THREE.PerspectiveCamera(42, 1, 0.05, 100);
    cena.fog = new THREE.FogExp2(0x030713, 0.04);
    if (renderer) try {
      composer = new THREE.EffectComposer(renderer);
      composer.addPass(new THREE.RenderPass(cena, camera));
      composer.addPass(new THREE.UnrealBloomPass(new THREE.Vector2(256, 256), 0.75, 0.5, 0.24));
      composer.addPass(new THREE.OutputPass());
    } catch (e) { composer = null; }
    const base = new THREE.PolarGridHelper(3.2, 12, 6, 64, 0x1f5bff, 0x123156); base.position.y = -0.9; base.material.transparent = true; base.material.opacity = 0.5; cena.add(base);
    const N = 300, pp = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) { pp[i * 3] = (Math.random() - 0.5) * 16; pp[i * 3 + 1] = (Math.random() - 0.3) * 8; pp[i * 3 + 2] = (Math.random() - 0.5) * 16; }
    cena.add(new THREE.Points(new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(pp, 3)), new THREE.PointsMaterial({ color: 0x3d7bff, size: 0.03, ...aditivo({ opacity: 0.45 }) })));
    r3 = { renderer, composer, cena, camera, grupo: null, yaw: 0.7, pitch: 0.45, dist: 5.2, auto: true, t0: performance.now(), pecas: new Map(), destaque: null, brilho: 0 };
    let x0 = null, y0 = null;
    ui.canvas3d.addEventListener("pointerdown", (e) => { x0 = e.clientX; y0 = e.clientY; r3.auto = false; ui.canvas3d.setPointerCapture(e.pointerId); });
    ui.canvas3d.addEventListener("pointermove", (e) => { if (x0 === null) return; r3.yaw -= (e.clientX - x0) * 0.008; r3.pitch = clamp(r3.pitch + (e.clientY - y0) * 0.004, -0.2, 1.2); x0 = e.clientX; y0 = e.clientY; });
    ui.canvas3d.addEventListener("pointerup", () => { x0 = null; });
    ui.canvas3d.addEventListener("wheel", (e) => { e.preventDefault(); r3.dist = clamp(r3.dist + Math.sign(e.deltaY) * 0.4, 2.5, 10); }, { passive: false });
  }
  if (r3.grupo) r3.cena.remove(r3.grupo);
  r3.pecas = new Map(); r3.destaque = null; ui.rotulos.replaceChildren();
  const g = new THREE.Group(); r3.grupo = g; r3.cena.add(g);
  if (!inv) { ajustar3D(); return; }
  const cx = inv.dados.caixa, maior = Math.max(cx.largura_mm, cx.altura_mm, cx.profundidade_mm), k = 2.6 / maior;
  const W = cx.largura_mm * k, H = cx.altura_mm * k, D = cx.profundidade_mm * k;
  r3.caixaTam = [W, H, D];
  const casca = new THREE.Mesh(geoCaixa, new THREE.MeshBasicMaterial({ color: 0x0b2346, transparent: true, opacity: 0.22, depthWrite: false })); casca.scale.set(W, H, D);
  const borda = new THREE.LineSegments(geoBorda, new THREE.LineBasicMaterial({ color: 0x4fa3ff })); borda.scale.set(W, H, D);
  g.add(casca, borda);
  // medidas da caixa
  ui.rotulos.append(el("div", { className: "iv-rot", textContent: `${fmt(cx.largura_mm)} × ${fmt(cx.altura_mm)} × ${fmt(cx.profundidade_mm)} mm` }));
  r3.rotMedida = { el: ui.rotulos.lastChild, pos: new THREE.Vector3(0, H / 2 + 0.25, 0) };
  // aberturas nas faces
  for (const a of cx.aberturas) {
    const anel = new THREE.Mesh(new THREE.RingGeometry(0.07, 0.11, 28), new THREE.MeshBasicMaterial({ color: 0x3ddc97, side: THREE.DoubleSide, ...aditivo({ opacity: 0.9 }) }));
    const u = (a.x - 0.5), v = (a.y - 0.5);
    if (a.face === "frente") anel.position.set(u * W, v * H, D / 2 + 0.002);
    else if (a.face === "tras") anel.position.set(u * W, v * H, -D / 2 - 0.002);
    else if (a.face === "esquerda") { anel.position.set(-W / 2 - 0.002, v * H, u * D); anel.rotation.y = Math.PI / 2; }
    else if (a.face === "direita") { anel.position.set(W / 2 + 0.002, v * H, u * D); anel.rotation.y = Math.PI / 2; }
    else { anel.position.set(u * W, H / 2 + 0.002, v * D); anel.rotation.x = Math.PI / 2; }
    g.add(anel);
  }
  // peças: blocos coloridos no lugar indicado (sem posição: em fila no fundo)
  const semPos = inv.dados.pecas.filter((p) => !cx.posicoes.some((q) => q.peca === p.id));
  inv.dados.pecas.forEach((p) => {
    const pos = cx.posicoes.find((q) => q.peca === p.id) ?? { x: (semPos.indexOf(p) + 1) / (semPos.length + 1), y: 0.15, z: 0.88 };
    const [sx, sy, sz] = TAM_TIPO[p.tipo] ?? TAM_TIPO.estrutura, escala = Math.min(W, D) * 0.68;
    const cor = new THREE.Color(COR_TIPO[p.tipo] ?? "#7f95b8");
    const tam = [Math.min(sx * escala, W * 0.8), Math.min(sy * escala, H * 0.7), Math.min(sz * escala, D * 0.8)];
    const centro = new THREE.Vector3((pos.x - 0.5) * (W - tam[0]), (pos.y - 0.5) * (H - tam[1]), (pos.z - 0.5) * (D - tam[2]));
    const m = new THREE.Mesh(geoCaixa, new THREE.MeshBasicMaterial({ color: cor.clone().multiplyScalar(0.35) })); m.scale.set(...tam); m.position.copy(centro);
    const b = new THREE.LineSegments(geoBorda, new THREE.LineBasicMaterial({ color: cor })); b.scale.set(...tam); b.position.copy(centro);
    g.add(m, b);
    const rot = el("div", { className: "iv-rot", textContent: p.nome.length > 22 ? p.nome.slice(0, 21) + "…" : p.nome }); ui.rotulos.append(rot);
    r3.pecas.set(p.id, { m, b, centro, cor, tam, rot });
  });
  // fios: curvas entre as peças, na cor do tipo de sinal
  for (const l of inv.dados.ligacoes) {
    const a = r3.pecas.get(l.de), z = r3.pecas.get(l.para); if (!a || !z) continue;
    const meio = a.centro.clone().add(z.centro).multiplyScalar(0.5); meio.y += 0.25;
    const curva = new THREE.QuadraticBezierCurve3(a.centro, meio, z.centro);
    g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(curva.getPoints(24)), new THREE.LineBasicMaterial({ color: new THREE.Color(COR_SINAL[l.sinal] ?? "#2fc6ff"), ...aditivo({ opacity: 0.85 }) })));
  }
  ajustar3D();
}
function destacar(id) {
  if (!r3) return;
  r3.destaque = r3.destaque === id ? null : id;
  for (const [pid, p] of r3.pecas) { p.rot.classList.toggle("destaque", pid === r3.destaque); p.b.material.color.copy(pid === r3.destaque ? new THREE.Color(0xffffff) : p.cor); }
}
function acenderSaidas(ligado) { r3 && (r3.brilho = ligado ? 1 : 0); }
function ajustar3D() {
  if (!r3?.renderer || !ui) return;
  const w = ui.palco.clientWidth, h = ui.palco.clientHeight; if (!w || !h) return;
  r3.renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); r3.renderer.setSize(w, h, false); r3.composer?.setSize(w, h);
  r3.camera.aspect = w / h; r3.camera.updateProjectionMatrix();
  if (w / h < 1) r3.dist = Math.max(r3.dist, 6.4);
}
const v3 = new THREE.Vector3();
function desenhar3D(dt) {
  if (!r3?.renderer) return;
  const t = (performance.now() - r3.t0) / 1000;
  if (r3.auto) r3.yaw += dt * 0.25;
  r3.camera.position.set(Math.sin(r3.yaw) * Math.cos(r3.pitch) * r3.dist, Math.sin(r3.pitch) * r3.dist, Math.cos(r3.yaw) * Math.cos(r3.pitch) * r3.dist);
  r3.camera.lookAt(0, 0, 0);
  // o controlador pisca quando o simulador liga alguma saída; a peça destacada pulsa
  for (const [id, p] of r3.pecas) {
    const pulso = id === r3.destaque ? 0.6 + Math.sin(t * 6) * 0.25 : 0.35;
    const ativo = r3.brilho && (inv?.dados.pecas.find((x) => x.id === id)?.tipo === "atuador" || inv?.dados.pecas.find((x) => x.id === id)?.tipo === "controlador");
    p.m.material.color.copy(p.cor).multiplyScalar(ativo ? 0.75 + Math.sin(t * 8) * 0.2 : pulso);
  }
  if (r3.composer) r3.composer.render(); else r3.renderer.render(r3.cena, r3.camera);
  // rótulos das peças acompanham o 3D
  const w = ui.palco.clientWidth, h = ui.palco.clientHeight;
  const por = (pos, elR) => { v3.copy(pos).applyMatrix4(r3.grupo.matrixWorld).project(r3.camera); elR.style.display = v3.z > 1 ? "none" : ""; elR.style.left = `${(v3.x * 0.5 + 0.5) * w}px`; elR.style.top = `${(-v3.y * 0.5 + 0.5) * h}px`; };
  for (const p of r3.pecas.values()) por(p.centro.clone().setY(p.centro.y + p.tam[1] / 2), p.rot);
  if (r3.rotMedida) por(r3.rotMedida.pos, r3.rotMedida.el);
}
function laco(agora) {
  if (!aberto) return;
  const dt = Math.min((agora - antes) / 1000, 0.05); antes = agora;
  desenhar3D(dt);
  requestAnimationFrame(laco);
}
// teclas comuns não vazam para o Core enquanto o Invention Lab está aberto (só o Esc, que fecha)
addEventListener("keydown", (e) => {
  if (!aberto || e.key === "Escape" || e.key === "Tab" || e.target.closest?.("input, textarea, select")) return;
  if (e.key.length === 1 || e.key.startsWith("Arrow")) e.stopImmediatePropagation();
}, true);
addEventListener("resize", () => { if (aberto) ajustar3D(); });

// ---------- abrir e fechar ----------
export async function abrirInvencao(d) {
  deps = d; ui ??= criarUI();
  ui.raiz.hidden = false; aberto = true; deps?.pausar?.(true);
  montar3D();
  requestAnimationFrame(() => { ajustar3D(); antes = performance.now(); requestAnimationFrame(laco); });
  if (!inv) await carregarLista(true); else await carregarLista(false);
  if (d?.ideia) { ui.ideia.value = d.ideia; ui.ideia.focus(); }
}
export function fecharInvencao() { if (!ui) return; ui.raiz.hidden = true; aberto = false; deps?.pausar?.(false); }
export const invencaoAberta = () => aberto;
