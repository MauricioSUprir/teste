// GIDEON Core — Bancada Virtual (módulo 65, parte 1, decisão 031): montar um circuito com ESP32 arrastando peças e ligando fios,
// rodar programas prontos com os pinos que o dono ligou, ver o que acende/apita/gira, conferir erros (curto, LED sem resistor,
// sensor no pino errado) e gerar o código Arduino. Tudo simulado no aparelho; a revisão pela GIDEON é opcional (rota nexus/conversa).
const NS = "http://www.w3.org/2000/svg";
const el = (tag, props = {}, filhos = []) => { const e = Object.assign(document.createElement(tag), props); e.append(...filhos.filter((f) => f != null)); return e; };
const sv = (tag, at = {}, filhos = []) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(at)) if (v != null) e.setAttribute(k, v); e.append(...filhos.filter((f) => f != null)); return e; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// ---------- placa ESP32 (DevKit de 30 pinos, simplificada) ----------
const PLACA = { x: 70, y: 110, w: 150, h: 330 };
const PINOS_ESQ = ["3V3", "GND", "15", "2", "4", "5", "18", "19", "21", "22", "23"];
const PINOS_DIR = ["VIN", "GND2", "13", "12", "14", "27", "26", "25", "33", "32", "35", "34"];
const ADC = new Set(["32", "33", "34", "35"]), SO_ENTRADA = new Set(["34", "35"]);
const nomePino = (p) => (p === "GND2" ? "GND" : p === "VIN" ? "VIN (5 V)" : /^\d+$/.test(p) ? `GPIO ${p}` : p);
const ehGnd = (id) => id === "placa:GND" || id === "placa:GND2";
const ehVcc = (id) => id === "placa:3V3" || id === "placa:VIN";
const gpioDe = (id) => { const m = /^placa:(\d+)$/.exec(id); return m ? m[1] : null; };

// ---------- peças ----------
const CATALOGO = {
  led: { nome: "LED", w: 74, h: 64, pinos: [["mais", "+"], ["menos", "−"]],
    explica: "Luzinha que acende quando a corrente passa do + (perna maior) para o − (perna menor). Precisa SEMPRE de um resistor (220 Ω) no caminho, senão queima. Ligue: GPIO → resistor → + do LED; − do LED → GND." },
  resistor: { nome: "Resistor 220 Ω", w: 86, h: 40, pinos: [["a", "1"], ["b", "2"]],
    explica: "Segura a corrente para proteger o LED e o pino da placa. Não tem lado certo. Fica no meio do caminho: entre o GPIO e o + do LED (ou entre o − e o GND)." },
  botao: { nome: "Botão", w: 70, h: 60, pinos: [["a", "1"], ["b", "2"]],
    explica: "Fecha o contato enquanto está apertado. Jeito mais simples: um lado no GPIO e o outro no GND (o programa usa o resistor interno, INPUT_PULLUP). Toque no botão desenhado para apertar." },
  buzzer: { nome: "Buzzer", w: 70, h: 64, pinos: [["mais", "+"], ["menos", "−"]],
    explica: "Apito (buzzer ativo): faz som quando recebe energia no +. Ligue: GPIO → + do buzzer; − → GND." },
  pot: { nome: "Potenciômetro", w: 132, h: 70, pinos: [["vcc", "VCC"], ["sinal", "SINAL"], ["gnd", "GND"]],
    explica: "Botão de girar que muda uma tensão de 0 a 3,3 V. Ligue VCC no 3V3, GND no GND e o SINAL num pino que lê valores (ADC): 32, 33, 34 ou 35." },
  luz: { nome: "Sensor de luz", w: 132, h: 70, pinos: [["vcc", "VCC"], ["gnd", "GND"], ["ao", "AO"]],
    explica: "Módulo com LDR: quanto mais luz, maior o valor. Ligue VCC no 3V3, GND no GND e o AO (saída analógica) em 32, 33, 34 ou 35." },
  temp: { nome: "Sensor de temperatura (DHT11)", w: 140, h: 70, pinos: [["vcc", "VCC"], ["gnd", "GND"], ["dados", "DADOS"]],
    explica: "Mede temperatura e umidade e manda pelo fio DADOS. Ligue VCC no 3V3, GND no GND e DADOS num GPIO comum (ex.: 4). Não use 34 ou 35: eles só leem." },
  ima: { nome: "Sensor de porta (reed)", w: 92, h: 60, pinos: [["a", "1"], ["b", "2"]],
    explica: "Interruptor que fecha quando o ímã está perto (porta fechada). Ligue como um botão: um lado no GPIO e o outro no GND. Toque no ímã desenhado para aproximar ou afastar." },
  servo: { nome: "Servo motor", w: 132, h: 70, pinos: [["vcc", "VCC"], ["gnd", "GND"], ["sinal", "SINAL"]],
    explica: "Motor que vai para um ângulo de 0 a 180°. Ligue VCC no VIN (5 V), GND no GND e SINAL num GPIO (ex.: 13). No 3V3 ele pode tremer." },
};
const ORDEM_PALETA = ["led", "resistor", "botao", "buzzer", "pot", "luz", "temp", "ima", "servo"];

// ---------- programas prontos (usam os pinos que o dono ligou) ----------
const PROGRAMAS = {
  pisca: { nome: "Pisca LED", precisa: ["led"], explica: "O LED acende e apaga a cada meio segundo. É o 'olá mundo' da eletrônica." },
  botao_led: { nome: "Botão acende o LED", precisa: ["botao", "led"], explica: "Enquanto o botão está apertado, o LED fica aceso." },
  luz_noturna: { nome: "Luz noturna", precisa: ["luz", "led"], explica: "Quando a luz do ambiente fica abaixo de 30%, o LED acende." },
  alarme_temp: { nome: "Alarme de temperatura", precisa: ["temp", "buzzer"], explica: "Se a temperatura passar de 28 °C, o buzzer apita (e o LED acende, se tiver um ligado)." },
  porta: { nome: "Alarme de porta", precisa: ["ima", "buzzer"], explica: "Se a porta ficar aberta (ímã longe) por mais de 5 segundos, o buzzer apita." },
  servo_pot: { nome: "Servo segue o potenciômetro", precisa: ["pot", "servo"], explica: "Girando o potenciômetro, o servo vai junto, de 0 a 180°." },
};

// exemplos montados: peças, posições e fios certos para cada programa
const EXEMPLOS = {
  pisca: { pecas: [["led1", "led", 420, 150], ["r1", "resistor", 300, 170]], fios: [["placa:2", "r1:a"], ["r1:b", "led1:mais"], ["led1:menos", "placa:GND"]] },
  botao_led: { pecas: [["led1", "led", 430, 150], ["r1", "resistor", 300, 170], ["bt1", "botao", 320, 330]], fios: [["placa:2", "r1:a"], ["r1:b", "led1:mais"], ["led1:menos", "placa:GND"], ["placa:4", "bt1:a"], ["bt1:b", "placa:GND"]] },
  luz_noturna: { pecas: [["led1", "led", 430, 150], ["r1", "resistor", 300, 170], ["luz1", "luz", 320, 320]], fios: [["placa:2", "r1:a"], ["r1:b", "led1:mais"], ["led1:menos", "placa:GND"], ["luz1:vcc", "placa:3V3"], ["luz1:gnd", "placa:GND2"], ["luz1:ao", "placa:34"]] },
  alarme_temp: { pecas: [["tp1", "temp", 320, 140], ["bz1", "buzzer", 330, 320]], fios: [["tp1:vcc", "placa:3V3"], ["tp1:gnd", "placa:GND"], ["tp1:dados", "placa:4"], ["bz1:mais", "placa:26"], ["bz1:menos", "placa:GND2"]] },
  porta: { pecas: [["im1", "ima", 320, 160], ["bz1", "buzzer", 330, 320]], fios: [["im1:a", "placa:4"], ["im1:b", "placa:GND"], ["bz1:mais", "placa:26"], ["bz1:menos", "placa:GND2"]] },
  servo_pot: { pecas: [["pt1", "pot", 310, 140], ["sv1", "servo", 330, 320]], fios: [["pt1:vcc", "placa:3V3"], ["pt1:gnd", "placa:GND"], ["pt1:sinal", "placa:32"], ["sv1:vcc", "placa:VIN"], ["sv1:gnd", "placa:GND2"], ["sv1:sinal", "placa:13"]] },
};

// ---------- estado ----------
let ui = null, deps = null, aberto = false, antes = 0, tempo = 0, portaAbertaDesde = null;
let est = carregar() ?? { programa: "botao_led", pecas: [], fios: [], entradas: { luz: 70, temp: 24, pot: 30 }, apertado: {}, imaPerto: {} };
let pendente = null, selecao = null, arrasto = null, painelAba = "controles";
function carregar() { try { const j = JSON.parse(localStorage.getItem("gideon_bancada") || "null"); return j && Array.isArray(j.pecas) ? j : null; } catch { return null; } }
function guardar() { try { localStorage.setItem("gideon_bancada", JSON.stringify({ ...est, apertado: {} })); } catch { /* sem armazenamento */ } }

// ---------- geometria dos pinos ----------
function posPino(id) {
  const [dono, p] = id.split(":");
  if (dono === "placa") {
    const esq = PINOS_ESQ.indexOf(p);
    if (esq >= 0) return [PLACA.x, PLACA.y + 30 + esq * 27];
    const dir = PINOS_DIR.indexOf(p); return [PLACA.x + PLACA.w, PLACA.y + 30 + dir * 25];
  }
  const peca = est.pecas.find((x) => x.id === dono); if (!peca) return null;
  const c = CATALOGO[peca.tipo], i = c.pinos.findIndex(([k]) => k === p), n = c.pinos.length;
  return [peca.x + (c.w * (i + 1)) / (n + 1), peca.y + c.h];
}
const todosPinos = () => [...PINOS_ESQ.map((p) => "placa:" + p), ...PINOS_DIR.map((p) => "placa:" + p), ...est.pecas.flatMap((pc) => CATALOGO[pc.tipo].pinos.map(([k]) => `${pc.id}:${k}`))];

// ---------- elétrica: redes (fios + chaves fechadas) ----------
function redes(fechadas = true) {
  const pai = new Map(); const raiz = (a) => { while (pai.get(a) !== a) { pai.set(a, pai.get(pai.get(a))); a = pai.get(a); } return a; };
  for (const p of todosPinos()) pai.set(p, p);
  const unir = (a, b) => { if (!pai.has(a) || !pai.has(b)) return; const ra = raiz(a), rb = raiz(b); if (ra !== rb) pai.set(ra, rb); };
  unir("placa:GND", "placa:GND2");
  for (const f of est.fios) unir(f.a, f.b);
  if (fechadas) for (const pc of est.pecas) if ((pc.tipo === "botao" && est.apertado[pc.id]) || (pc.tipo === "ima" && est.imaPerto[pc.id])) unir(`${pc.id}:a`, `${pc.id}:b`);
  const grupos = new Map();
  for (const p of pai.keys()) { const r = raiz(p); if (!grupos.has(r)) grupos.set(r, []); grupos.get(r).push(p); }
  const de = new Map(); for (const g of grupos.values()) for (const p of g) de.set(p, g);
  return (p) => de.get(p) ?? [p];
}
const temGpio = (rede) => rede.map(gpioDe).filter(Boolean);
// caminho de saída (LED, buzzer): GPIO ou energia no +, GND no −; resistor no meio conta
function caminhoSaida(R, pc, precisaResistor) {
  const mais = R(`${pc.id}:mais`), menos = R(`${pc.id}:menos`);
  const resistoresDe = (rede) => rede.filter((p) => /^r\w*:/.test(p) && est.pecas.find((x) => x.id === p.split(":")[0])?.tipo === "resistor");
  const outro = (p) => `${p.split(":")[0]}:${p.endsWith(":a") ? "b" : "a"}`;
  let gpio = temGpio(mais)[0] ?? null, viaRes = false, fixo = mais.some(ehVcc);
  if (!gpio && !fixo) for (const r of resistoresDe(mais)) { const o = R(outro(r)); if (temGpio(o)[0]) { gpio = temGpio(o)[0]; viaRes = true; break; } if (o.some(ehVcc)) { fixo = true; viaRes = true; } }
  let terra = menos.some(ehGnd), resTerra = false;
  if (!terra) for (const r of resistoresDe(menos)) if (R(outro(r)).some(ehGnd)) { terra = true; resTerra = true; }
  const invertido = !gpio && !fixo && mais.some(ehGnd) && (temGpio(menos).length > 0 || menos.some(ehVcc));
  return { gpio, fixo, terra, temResistor: viaRes || resTerra, invertido, precisaResistor };
}
function analisar() { // estado de cada peça + lista de avisos
  const R = redes(false), avisos = [], info = {};
  const vistos = new Set();
  for (const p of todosPinos()) { const rede = R(p), chave = rede.join("|"); if (vistos.has(chave)) continue; vistos.add(chave);
    if (rede.some(ehVcc) && rede.some(ehGnd)) avisos.push(["erro", "Curto-circuito: a energia (3V3/VIN) está ligada direto no GND. Isso pode queimar a placa. Desfaça esse fio."]);
    if (rede.includes("placa:3V3") && rede.includes("placa:VIN")) avisos.push(["erro", "3V3 e VIN ligados juntos: são tensões diferentes (3,3 V e 5 V). Separe."]);
    const gs = temGpio(rede); if (gs.length > 1) avisos.push(["aviso", `Os pinos ${gs.map((g) => "GPIO " + g).join(" e ")} estão ligados entre si: um atrapalha o outro.`]);
    if (gs.length && (rede.some(ehVcc) || rede.some(ehGnd)) && !rede.some((x) => /:(a|b)$/.test(x) && ["botao", "ima"].includes(est.pecas.find((pc) => pc.id === x.split(":")[0])?.tipo)))
      avisos.push(["aviso", `O GPIO ${gs[0]} está ligado direto em ${rede.some(ehVcc) ? "energia" : "GND"}: se o programa mandar o contrário, o pino pode queimar.`]);
  }
  for (const pc of est.pecas) {
    const c = CATALOGO[pc.tipo], r = (k) => R(`${pc.id}:${k}`), nome = `${c.nome} (${pc.id})`;
    if (pc.tipo === "resistor") { // não tem lado certo; só avisa se ficou com uma ponta solta
      const soltos = ["a", "b"].filter((k) => r(k).length === 1).length;
      if (soltos === 1) avisos.push(["aviso", `${nome} com uma ponta solta: ele precisa estar no meio do caminho (ex.: GPIO → resistor → LED).`]);
      continue;
    }
    if (pc.tipo === "led" || pc.tipo === "buzzer") {
      const s = caminhoSaida(R, pc, pc.tipo === "led");
      info[pc.id] = s;
      if (s.invertido) avisos.push(["erro", `${nome} parece ligado ao contrário: o + (perna maior) vai para o pino/resistor e o − para o GND.`]);
      else if (!s.gpio && !s.fixo) avisos.push(["aviso", `${nome}: o + não chega em nenhum GPIO (nem passando pelo resistor).`]);
      if (!s.terra && (s.gpio || s.fixo)) avisos.push(["aviso", `${nome}: falta ligar o − no GND.`]);
      if (s.gpio && SO_ENTRADA.has(s.gpio)) avisos.push(["erro", `${nome} está no GPIO ${s.gpio}, que só lê (entrada). Use outro, ex.: 2.`]);
      if (pc.tipo === "led" && (s.gpio || s.fixo) && s.terra && !s.temResistor) avisos.push(["erro", `${nome} sem resistor: coloque um resistor de 220 Ω no caminho, senão o LED e o pino podem queimar.`]);
      if (s.fixo && s.terra) avisos.push(["info", `${nome} está ligado direto na energia: fica sempre ${pc.tipo === "led" ? "aceso" : "apitando"}, o programa não controla.`]);
      if (s.gpio && s.terra && !SO_ENTRADA.has(s.gpio) && (s.temResistor || pc.tipo === "buzzer")) avisos.push(["ok", `${nome} no GPIO ${s.gpio}${pc.tipo === "led" ? ", com resistor" : ""}.`]);
    } else if (pc.tipo === "botao" || pc.tipo === "ima") {
      const a = r("a"), b = r("b"), gA = temGpio(a)[0], gB = temGpio(b)[0], gpio = gA ?? gB, outroLado = gA ? b : a;
      const modo = outroLado.some(ehGnd) ? "gnd" : outroLado.some(ehVcc) ? "vcc" : null;
      info[pc.id] = { gpio, modo };
      if (!gpio) avisos.push(["aviso", `${nome}: ligue um dos lados num GPIO (ex.: 4).`]);
      else if (!modo) avisos.push(["aviso", `${nome}: ligue o outro lado no GND.`]);
      else avisos.push(["ok", `${nome} no GPIO ${gpio} ${modo === "gnd" ? "com GND (INPUT_PULLUP)" : "com 3V3 (INPUT_PULLDOWN)"}.`]);
    } else {
      const sinalK = { pot: "sinal", luz: "ao", temp: "dados", servo: "sinal" }[pc.tipo], gpio = temGpio(r(sinalK))[0] ?? null;
      const vcc = r("vcc"), energia = vcc.includes("placa:VIN") ? 5 : vcc.includes("placa:3V3") ? 3.3 : 0, terra = r("gnd").some(ehGnd);
      info[pc.id] = { gpio, energia, terra };
      if (!energia || !terra) avisos.push(["aviso", `${nome} sem energia: ligue VCC no ${pc.tipo === "servo" ? "VIN (5 V)" : "3V3"} e GND no GND.`]);
      if (!gpio) avisos.push(["aviso", `${nome}: ligue o ${c.pinos.find(([k]) => k === sinalK)[1]} num GPIO.`]);
      else if ((pc.tipo === "pot" || pc.tipo === "luz") && !ADC.has(gpio)) avisos.push(["erro", `${nome} está no GPIO ${gpio}, que não lê valores analógicos. Use 32, 33, 34 ou 35.`]);
      else if ((pc.tipo === "temp" || pc.tipo === "servo") && SO_ENTRADA.has(gpio)) avisos.push(["erro", `${nome} está no GPIO ${gpio}, que só lê; ${pc.tipo === "servo" ? "o servo precisa receber comando" : "o DHT11 precisa conversar nos dois sentidos"}. Use outro, ex.: ${pc.tipo === "servo" ? 13 : 4}.`]);
      if (pc.tipo === "servo" && energia === 3.3) avisos.push(["aviso", `${nome} no 3V3: pode tremer ou reiniciar a placa. Ligue o VCC do servo no VIN (5 V).`]);
      if (pc.tipo !== "servo" && energia === 5) avisos.push(["aviso", `${nome} no VIN (5 V): o sinal pode passar de 3,3 V e forçar o pino do ESP32. Prefira o 3V3.`]);
      if (energia && terra && gpio && !avisos.some(([t, m]) => t === "erro" && m.startsWith(nome))) avisos.push(["ok", `${nome} no GPIO ${gpio}, com energia.`]);
    }
  }
  return { avisos, info };
}
// a peça funciona? (sem erro de ligação que a impeça)
function pronta(pc, info) {
  const s = info[pc.id]; if (!s) return false;
  if (pc.tipo === "led" || pc.tipo === "buzzer") return !!(s.gpio && s.terra && !SO_ENTRADA.has(s.gpio));
  if (pc.tipo === "botao" || pc.tipo === "ima") return !!(s.gpio && s.modo);
  if (pc.tipo === "pot" || pc.tipo === "luz") return !!(s.gpio && ADC.has(s.gpio) && s.energia && s.terra);
  return !!(s.gpio && !SO_ENTRADA.has(s.gpio) && s.energia && s.terra);
}

// ---------- simulação ----------
function simular(dt) {
  tempo += dt;
  const { avisos, info } = analisar(), prog = PROGRAMAS[est.programa];
  const achar = (tipo) => est.pecas.find((pc) => pc.tipo === tipo && pronta(pc, info)) ?? null;
  const falta = prog.precisa.filter((t) => !achar(t));
  const curto = avisos.some(([t, m]) => t === "erro" && m.startsWith("Curto"));
  const saida = {}; // id da peça → ligado/ângulo
  for (const pc of est.pecas) { const s = info[pc.id]; if ((pc.tipo === "led" || pc.tipo === "buzzer") && s?.fixo && s.terra) saida[pc.id] = true; }
  let leitura = "";
  if (!falta.length && !curto) {
    const L = (t) => achar(t);
    const botao = L("botao") && !!est.apertado[L("botao").id], ima = L("ima") && !!est.imaPerto[L("ima").id];
    const liga = (tipo, v) => { const pc = L(tipo); if (pc) saida[pc.id] = v; };
    if (est.programa === "pisca") liga("led", Math.floor(tempo * 2) % 2 === 0);
    if (est.programa === "botao_led") { liga("led", botao); leitura = botao ? "botão: apertado" : "botão: solto"; }
    if (est.programa === "luz_noturna") { liga("led", est.entradas.luz < 30); leitura = `luz: ${est.entradas.luz}% (acende abaixo de 30%)`; }
    if (est.programa === "alarme_temp") { const q = est.entradas.temp > 28; liga("buzzer", q); liga("led", q); leitura = `temperatura: ${est.entradas.temp} °C (alarme acima de 28 °C)`; }
    if (est.programa === "porta") {
      if (ima) portaAbertaDesde = null; else portaAbertaDesde ??= tempo;
      const aberta = portaAbertaDesde == null ? 0 : tempo - portaAbertaDesde;
      liga("buzzer", aberta > 5); leitura = ima ? "porta: fechada (ímã perto)" : `porta: aberta há ${aberta.toFixed(1)} s (apita depois de 5 s)`;
    }
    if (est.programa === "servo_pot") { const a = Math.round(est.entradas.pot * 1.8); liga("servo", a); leitura = `potenciômetro: ${est.entradas.pot}% → servo em ${a}°`; }
  }
  return { avisos, info, falta, curto, saida, leitura };
}

// ---------- código Arduino gerado com os pinos do dono ----------
function gerarCodigo(info) {
  const pino = (tipo) => { const pc = est.pecas.find((x) => x.tipo === tipo && pronta(x, info)); return pc ? info[pc.id].gpio : null; };
  const modo = (tipo) => { const pc = est.pecas.find((x) => x.tipo === tipo && pronta(x, info)); return pc ? info[pc.id].modo : null; };
  const p = est.programa, falta = PROGRAMAS[p].precisa.filter((t) => !pino(t));
  if (falta.length) return `// Ligue primeiro: ${falta.map((t) => CATALOGO[t].nome).join(", ")}.\n// Depois o código aparece aqui com os pinos que você escolheu.`;
  const cab = `// ${PROGRAMAS[p].nome} — gerado pela Bancada Virtual da GIDEON para o SEU circuito.\n// Placa: ESP32 DevKit. Teste com cuidado: ligue tudo com a placa desligada do USB.\n`;
  const leBotao = (t) => modo(t) === "gnd" ? `digitalRead(PINO_${t.toUpperCase()}) == LOW` : `digitalRead(PINO_${t.toUpperCase()}) == HIGH`;
  const modoPino = (t) => modo(t) === "gnd" ? "INPUT_PULLUP" : "INPUT_PULLDOWN";
  if (p === "pisca") return cab + `const int PINO_LED = ${pino("led")};\n\nvoid setup() {\n  pinMode(PINO_LED, OUTPUT);\n}\n\nvoid loop() {\n  digitalWrite(PINO_LED, HIGH);  // acende\n  delay(500);\n  digitalWrite(PINO_LED, LOW);   // apaga\n  delay(500);\n}\n`;
  if (p === "botao_led") return cab + `const int PINO_BOTAO = ${pino("botao")};\nconst int PINO_LED = ${pino("led")};\n\nvoid setup() {\n  pinMode(PINO_BOTAO, ${modoPino("botao")});\n  pinMode(PINO_LED, OUTPUT);\n}\n\nvoid loop() {\n  bool apertado = ${leBotao("botao")};\n  digitalWrite(PINO_LED, apertado ? HIGH : LOW);\n}\n`;
  if (p === "luz_noturna") return cab + `const int PINO_LUZ = ${pino("luz")};  // pino analógico (ADC)\nconst int PINO_LED = ${pino("led")};\n\nvoid setup() {\n  pinMode(PINO_LED, OUTPUT);\n  Serial.begin(115200);\n}\n\nvoid loop() {\n  int bruto = analogRead(PINO_LUZ);          // 0 a 4095\n  int luz = map(bruto, 0, 4095, 0, 100);     // em %\n  Serial.println(luz);\n  digitalWrite(PINO_LED, luz < 30 ? HIGH : LOW);\n  delay(200);\n}\n`;
  if (p === "alarme_temp") { const led = pino("led");
    return cab + `#include "DHT.h"   // instale a biblioteca "DHT sensor library" (Adafruit)\n\nconst int PINO_DHT = ${pino("temp")};\nconst int PINO_BUZZER = ${pino("buzzer")};\n${led ? `const int PINO_LED = ${led};\n` : ""}DHT dht(PINO_DHT, DHT11);\n\nvoid setup() {\n  pinMode(PINO_BUZZER, OUTPUT);\n${led ? "  pinMode(PINO_LED, OUTPUT);\n" : ""}  dht.begin();\n  Serial.begin(115200);\n}\n\nvoid loop() {\n  float t = dht.readTemperature();\n  if (isnan(t)) { Serial.println("Falha ao ler o DHT11"); delay(2000); return; }\n  bool quente = t > 28.0;\n  digitalWrite(PINO_BUZZER, quente ? HIGH : LOW);\n${led ? "  digitalWrite(PINO_LED, quente ? HIGH : LOW);\n" : ""}  Serial.println(t);\n  delay(2000);  // o DHT11 mede no máximo a cada 1 a 2 s\n}\n`; }
  if (p === "porta") return cab + `const int PINO_PORTA = ${pino("ima")};\nconst int PINO_BUZZER = ${pino("buzzer")};\nunsigned long abertaDesde = 0;\n\nvoid setup() {\n  pinMode(PINO_PORTA, ${modoPino("ima")});\n  pinMode(PINO_BUZZER, OUTPUT);\n}\n\nvoid loop() {\n  bool fechada = ${leBotao("ima").replace("PINO_IMA", "PINO_PORTA")};  // ímã perto = contato fechado\n  if (fechada) abertaDesde = 0;\n  else if (abertaDesde == 0) abertaDesde = millis();\n  bool alarme = abertaDesde != 0 && millis() - abertaDesde > 5000;\n  digitalWrite(PINO_BUZZER, alarme ? HIGH : LOW);\n  delay(50);\n}\n`;
  if (p === "servo_pot") return cab + `#include <ESP32Servo.h>   // instale a biblioteca "ESP32Servo"\n\nconst int PINO_POT = ${pino("pot")};    // pino analógico (ADC)\nconst int PINO_SERVO = ${pino("servo")};\nServo servo;\n\nvoid setup() {\n  servo.attach(PINO_SERVO);\n}\n\nvoid loop() {\n  int bruto = analogRead(PINO_POT);          // 0 a 4095\n  int angulo = map(bruto, 0, 4095, 0, 180);\n  servo.write(angulo);\n  delay(20);\n}\n`;
  return "";
}

// ---------- desenho (SVG) ----------
const COR_FIO = ["#2fc6ff", "#ffcf6e", "#3ddc97", "#4fa3ff", "#9fe8ff", "#ff9f6b"];
function corFio(f, i) { return [f.a, f.b].some(ehVcc) ? "#ff5a5a" : [f.a, f.b].some(ehGnd) ? "#8a97ab" : COR_FIO[i % COR_FIO.length]; }
function desenhar(estado) {
  const g = ui.svg, filhos = [];
  // grade da bancada
  filhos.push(sv("rect", { x: 0, y: 0, width: 900, height: 600, fill: "url(#bv-grade)" }));
  // placa
  filhos.push(sv("rect", { x: PLACA.x, y: PLACA.y, width: PLACA.w, height: PLACA.h, rx: 10, fill: "#0b2346", stroke: "#2fc6ff", "stroke-width": 1.5 }),
    sv("rect", { x: PLACA.x + 40, y: PLACA.y + 14, width: 70, height: 50, rx: 4, fill: "#081a33", stroke: "#4fa3ff" }),
    sv("text", { x: PLACA.x + PLACA.w / 2, y: PLACA.y + 44, "text-anchor": "middle", class: "bv-t forte" }, ["ESP32"]),
    sv("rect", { x: PLACA.x + PLACA.w / 2 - 14, y: PLACA.y + PLACA.h - 8, width: 28, height: 14, rx: 3, fill: "#9aa4b2" }),
    sv("text", { x: PLACA.x + PLACA.w / 2, y: PLACA.y + PLACA.h + 22, "text-anchor": "middle", class: "bv-t" }, ["USB"]));
  PINOS_ESQ.forEach((p) => { const [x, y] = posPino("placa:" + p); filhos.push(sv("text", { x: x + 12, y: y + 4, class: "bv-t" }, [nomePino(p).replace("GPIO ", "")])); });
  PINOS_DIR.forEach((p) => { const [x, y] = posPino("placa:" + p); filhos.push(sv("text", { x: x - 12, y: y + 4, "text-anchor": "end", class: "bv-t" }, [p === "GND2" ? "GND" : p])); });
  // peças
  for (const pc of est.pecas) {
    const c = CATALOGO[pc.tipo], sel = selecao?.peca === pc.id, ligado = estado.saida[pc.id];
    const grupo = sv("g", { class: "bv-peca", "data-peca": pc.id, transform: `translate(${pc.x},${pc.y})` });
    grupo.append(sv("rect", { width: c.w, height: c.h, rx: 10, fill: "#081a33", stroke: sel ? "#ffffff" : "#4fa3ff", "stroke-width": sel ? 2 : 1 }));
    const cx = c.w / 2;
    if (pc.tipo === "led") grupo.append(sv("circle", { cx, cy: 24, r: 13, fill: ligado ? "#ff4d4d" : "#4a1620", stroke: "#ff8080", filter: ligado ? "url(#bv-brilho)" : null }));
    if (pc.tipo === "resistor") { grupo.append(sv("rect", { x: 18, y: 12, width: c.w - 36, height: 12, rx: 6, fill: "#c9a56b" })); for (const [k, cor] of [[30, "#ff0000"], [40, "#ff0000"], [50, "#8b4513"]]) grupo.append(sv("rect", { x: k, y: 12, width: 4, height: 12, fill: cor })); }
    if (pc.tipo === "botao") grupo.append(sv("circle", { cx, cy: 24, r: 14, fill: est.apertado[pc.id] ? "#2fc6ff" : "#123156", stroke: "#2fc6ff", "data-acao": "botao", style: "cursor:pointer" }));
    if (pc.tipo === "buzzer") { grupo.append(sv("circle", { cx, cy: 24, r: 14, fill: "#111", stroke: "#9aa4b2" }), sv("circle", { cx, cy: 24, r: 3, fill: "#9aa4b2" }));
      if (ligado) for (let k = 0; k < 3; k++) grupo.append(sv("path", { d: `M ${cx + 18 + k * 7} 12 q 6 12 0 24`, fill: "none", stroke: "#ffcf6e", "stroke-width": 2, opacity: 0.4 + 0.6 * ((Math.floor(tempo * 8) + k) % 3 === 0 ? 1 : 0.3) })); }
    if (pc.tipo === "pot") grupo.append(sv("circle", { cx, cy: 26, r: 16, fill: "#123156", stroke: "#4fa3ff" }), sv("line", { x1: cx, y1: 26, x2: cx + 14 * Math.cos(Math.PI * (0.75 + 1.5 * est.entradas.pot / 100)), y2: 26 + 14 * Math.sin(Math.PI * (0.75 + 1.5 * est.entradas.pot / 100)), stroke: "#ffcf6e", "stroke-width": 3 }));
    if (pc.tipo === "luz") grupo.append(sv("circle", { cx, cy: 26, r: 13, fill: `rgba(255,230,140,${0.15 + 0.85 * est.entradas.luz / 100})`, stroke: "#ffcf6e" }), sv("path", { d: `M ${cx - 7} 20 l 4 4 l -4 4 l 4 4 M ${cx + 3} 20 l 4 4 l -4 4 l 4 4`, stroke: "#5a3a10", fill: "none" }));
    if (pc.tipo === "temp") grupo.append(sv("rect", { x: cx - 16, y: 10, width: 32, height: 30, rx: 4, fill: "#2f7fc6" }), sv("text", { x: cx, y: 31, "text-anchor": "middle", class: "bv-t forte" }, [`${est.entradas.temp}°`]));
    if (pc.tipo === "ima") { const perto = est.imaPerto[pc.id];
      grupo.append(sv("rect", { x: 10, y: 14, width: 34, height: 18, rx: 4, fill: "#e8edf5" }),
        sv("g", { "data-acao": "ima", style: "cursor:pointer" }, [sv("rect", { x: perto ? 48 : 60, y: 12, width: 26, height: 22, rx: 4, fill: "#ff5a5a" }), sv("text", { x: perto ? 61 : 73, y: 28, "text-anchor": "middle", class: "bv-t forte" }, ["N"])])); }
    if (pc.tipo === "servo") { const ang = typeof ligado === "number" ? ligado : 90;
      grupo.append(sv("rect", { x: cx - 24, y: 10, width: 48, height: 30, rx: 4, fill: "#1f5bff" }), sv("circle", { cx, cy: 18, r: 5, fill: "#fff" }),
        sv("line", { x1: cx, y1: 18, x2: cx + 22 * Math.cos(Math.PI + (ang * Math.PI) / 180), y2: 18 + 22 * Math.sin(Math.PI + (ang * Math.PI) / 180), stroke: "#fff", "stroke-width": 5, "stroke-linecap": "round" })); }
    grupo.append(sv("text", { x: cx, y: c.h - 18, "text-anchor": "middle", class: "bv-t" }, [`${c.nome.split(" (")[0]}`]));
    c.pinos.forEach(([k, rot], i) => grupo.append(sv("text", { x: (c.w * (i + 1)) / (c.pinos.length + 1), y: c.h - 5, "text-anchor": "middle", class: "bv-t mini" }, [rot])));
    filhos.push(grupo);
  }
  // fios
  est.fios.forEach((f, i) => {
    const a = posPino(f.a), b = posPino(f.b); if (!a || !b) return;
    const sel = selecao?.fio === i, meio = Math.max(a[1], b[1]) + 40;
    filhos.push(sv("path", { d: `M ${a[0]} ${a[1]} C ${a[0]} ${meio}, ${b[0]} ${meio}, ${b[0]} ${b[1]}`, fill: "none", stroke: corFio(f, i), "stroke-width": sel ? 5 : 3, "stroke-linecap": "round", class: "bv-fio", "data-fio": i, opacity: 0.92 }));
  });
  // pinos (por cima, para clicar)
  for (const p of todosPinos()) {
    const [x, y] = posPino(p), ativo = pendente === p;
    filhos.push(sv("circle", { cx: x, cy: y, r: 13, fill: "transparent", class: "bv-pino", "data-pino": p }), // área de toque (dedo)
      sv("circle", { cx: x, cy: y, r: ativo ? 8 : 6, fill: ehVcc(p) ? "#ff5a5a" : ehGnd(p) ? "#8a97ab" : "#ffcf6e", stroke: ativo ? "#ffffff" : "#02040a", "stroke-width": 2, class: "bv-pino", "data-pino": p }));
  }
  if (estado.curto) filhos.push(sv("text", { x: 450, y: 40, "text-anchor": "middle", class: "bv-t alerta" }, ["⚡ CURTO-CIRCUITO"]));
  g.replaceChildren(ui.defs, ...filhos);
}

// ---------- painel ----------
function criarUI() {
  const css = el("style", { textContent: `
  #bancada { position:fixed; inset:0; z-index:4; display:flex; flex-direction:column; background:radial-gradient(ellipse at 40% 40%, #08142e, #02040a); color:var(--g-texto); font:14px/1.45 var(--g-fonte); }
  #bancada[hidden] { display:none; }
  #bancada .bv-topo { position:static; pointer-events:auto; display:flex; align-items:flex-end; justify-content:space-between; gap:10px; flex-wrap:wrap; padding:max(14px, env(safe-area-inset-top)) 16px 8px; }
  #bancada .bv-topo h2 { margin:8px 0 0; }
  .bv-corpo { flex:1; display:flex; min-height:0; }
  .bv-palco { position:relative; flex:1; min-width:0; touch-action:none; }
  .bv-palco svg { width:100%; height:100%; display:block; user-select:none; -webkit-user-select:none; }
  .bv-t { font:600 11px var(--g-fonte); fill:#cfe6ff; pointer-events:none; } .bv-t.forte { font-weight:800; fill:#fff; } .bv-t.mini { font-size:9.5px; fill:#9fb3cc; }
  .bv-t.alerta { font:800 18px var(--g-fonte-titulo); fill:#ff5a5a; letter-spacing:.1em; }
  .bv-pino { cursor:crosshair; } .bv-fio { cursor:pointer; } .bv-peca { cursor:grab; }
  .bv-dica { position:absolute; left:12px; bottom:12px; font-size:12px; color:var(--g-texto-2); background:rgba(4,10,18,.75); border:1px solid var(--g-borda); border-radius:10px; padding:5px 10px; pointer-events:none; max-width:calc(100% - 24px); }
  .bv-lado { width:390px; overflow-y:auto; padding:0 16px 24px; }
  .bv-lado .g-cartao { padding:12px 14px; margin-bottom:12px; }
  .bv-lado h3 { margin:0 0 8px; font:700 11px var(--g-fonte-titulo); letter-spacing:.16em; text-transform:uppercase; }
  .bv-lado select { width:100%; background:rgba(6,10,24,.85); color:var(--g-texto); border:1px solid var(--g-borda-forte); border-radius:10px; padding:8px; font:inherit; }
  .bv-paleta { display:flex; flex-wrap:wrap; gap:6px; } .bv-paleta button { background:rgba(10,12,30,.6); border:1px solid var(--g-borda); color:var(--g-texto); border-radius:999px; padding:6px 10px; font:12.5px var(--g-fonte); cursor:pointer; }
  .bv-paleta button:hover { border-color:var(--g-acento); }
  .bv-aviso { font-size:13px; padding:5px 0; border-top:1px solid rgba(28,58,82,.5); } .bv-aviso:first-child { border-top:0; }
  .bv-aviso.erro { color:#ff8080; } .bv-aviso.aviso { color:#ffcf6e; } .bv-aviso.ok { color:#3ddc97; } .bv-aviso.info { color:#9fe8ff; }
  .bv-ctl { margin:8px 0; } .bv-ctl label { display:flex; justify-content:space-between; font-size:13px; } .bv-ctl input[type=range] { width:100%; accent-color:#2fc6ff; }
  .bv-leitura { font:600 13px var(--g-fonte); color:var(--g-ciano); margin:6px 0; }
  .bv-codigo { max-height:300px; overflow:auto; background:#050a16; border:1px solid var(--g-borda); border-radius:10px; padding:10px; font:12px/1.45 ui-monospace, SFMono-Regular, Menlo, monospace; white-space:pre; color:#cfe6ff; }
  .bv-abas { display:flex; gap:4px; padding:4px; margin:0 0 10px; background:rgba(4,8,20,.94); border:1px solid var(--g-borda); border-radius:12px; overflow-x:auto; scrollbar-width:none; }
  .bv-abas button { flex:1 0 auto; background:transparent; border:0; border-radius:9px; padding:8px 9px; color:var(--g-texto-2); font:600 12.5px/1 var(--g-fonte); cursor:pointer; white-space:nowrap; }
  .bv-abas button[aria-selected="true"] { background:var(--g-botao); color:#fff; }
  @media (max-width: 760px) { .bv-corpo { flex-direction:column; overflow-y:auto; } .bv-palco { flex:0 0 52vh; } .bv-lado { width:auto; overflow:visible; } }` });
  const fechar = el("button", { textContent: "✕", ariaLabel: "Fechar a bancada virtual", onclick: () => fecharBancada() });
  fechar.style.cssText = "background:rgba(10,12,30,.8); border:1px solid var(--g-borda-forte); border-radius:50%; width:36px; height:36px; color:var(--g-texto); cursor:pointer";
  const svg = document.createElementNS(NS, "svg"); svg.setAttribute("viewBox", "0 0 900 600"); svg.setAttribute("preserveAspectRatio", "xMidYMid meet");
  const defs = sv("defs", {}, [
    sv("pattern", { id: "bv-grade", width: 20, height: 20, patternUnits: "userSpaceOnUse" }, [sv("circle", { cx: 10, cy: 10, r: 1, fill: "#1b3a66" })]),
    sv("filter", { id: "bv-brilho", x: "-80%", y: "-80%", width: "260%", height: "260%" }, [sv("feGaussianBlur", { stdDeviation: 5, result: "b" }), sv("feMerge", {}, [sv("feMergeNode", { in: "b" }), sv("feMergeNode", { in: "SourceGraphic" })])]),
  ]);
  const programa = el("select", { ariaLabel: "Programa da placa" }, Object.entries(PROGRAMAS).map(([k, p]) => el("option", { value: k, textContent: p.nome, selected: k === est.programa })));
  programa.addEventListener("change", () => { est.programa = programa.value; portaAbertaDesde = null; guardar(); atualizarPainel(true); });
  const explicaProg = el("p", { className: "g-apoio" });
  const btnExemplo = el("button", { className: "btn", textContent: "🧩 Montar exemplo", onclick: () => { const ex = EXEMPLOS[est.programa];
    est.pecas = ex.pecas.map(([id, tipo, x, y]) => ({ id, tipo, x, y })); est.fios = ex.fios.map(([a, b]) => ({ a, b })); est.apertado = {}; est.imaPerto = {}; selecao = null; pendente = null; guardar(); atualizarPainel(true); } });
  const btnLimpar = el("button", { className: "btn perigo", textContent: "Limpar bancada", onclick: () => { if (!est.pecas.length || confirm("Tirar todas as peças e fios?")) { est.pecas = []; est.fios = []; selecao = null; pendente = null; guardar(); atualizarPainel(true); } } });
  const paleta = el("div", { className: "bv-paleta" }, ORDEM_PALETA.map((t) => el("button", { type: "button", textContent: "+ " + CATALOGO[t].nome.split(" (")[0], onclick: () => adicionar(t) })));
  const selecionado = el("div");
  const abas = el("div", { className: "bv-abas" }), conteudo = el("div");
  for (const [id, nome] of [["controles", "Controles"], ["verificacao", "Verificação"], ["codigo", "Código"], ["fios", "Fios"]]) {
    const b = el("button", { type: "button", textContent: nome, onclick: () => { painelAba = id; atualizarPainel(true); } }); b.dataset.aba = id; abas.append(b);
  }
  const lado = el("div", { className: "bv-lado" }, [
    el("section", { className: "g-cartao" }, [el("h3", { textContent: "Programa da placa" }), programa, explicaProg, el("div", { className: "acoes" }, [btnExemplo, btnLimpar])]),
    el("section", { className: "g-cartao" }, [el("h3", { textContent: "Peças" }), paleta, selecionado]),
    el("section", { className: "g-cartao" }, [abas, conteudo]),
  ]);
  const palco = el("div", { className: "bv-palco" }, [svg, el("div", { className: "bv-dica", textContent: "Toque num pino e depois em outro para ligar um fio · arraste as peças · toque num fio para apagar" })]);
  const raiz = el("section", { id: "bancada", hidden: true }, [
    el("header", { className: "bv-topo" }, [el("div", {}, [el("span", { className: "g-barra" }), el("h2", { className: "g-titulo" }, ["Bancada ", el("em", { textContent: "Virtual" })])]), el("div", { className: "acoes" }, [fechar])]),
    el("div", { className: "bv-corpo" }, [palco, lado]),
  ]);
  document.head.append(css); document.body.append(raiz);
  ligarEventos(svg);
  return { raiz, svg, defs, programa, explicaProg, selecionado, abas, conteudo };
}
function adicionar(tipo) {
  const c = CATALOGO[tipo], n = est.pecas.filter((p) => p.tipo === tipo).length + 1;
  let id = tipo.slice(0, 2) + n; while (est.pecas.some((p) => p.id === id)) id += "x";
  // procura um lugar livre à direita da placa
  for (let k = 0; k < 40; k++) {
    const x = 300 + (k % 4) * 140, y = 90 + Math.floor(k / 4) * 120;
    if (!est.pecas.some((p) => Math.abs(p.x - x) < 120 && Math.abs(p.y - y) < 100)) { est.pecas.push({ id, tipo, x, y }); break; }
  }
  selecao = { peca: id }; guardar(); atualizarPainel(true);
}
function pontoSvg(e) { const pt = ui.svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY; return pt.matrixTransform(ui.svg.getScreenCTM().inverse()); }
function ligarEventos(svg) {
  svg.addEventListener("pointerdown", (e) => {
    const alvo = e.target;
    const pino = alvo.closest?.("[data-pino]")?.dataset.pino;
    if (pino) { // ligar fios: primeiro pino, depois o segundo
      if (pendente && pendente !== pino) {
        if (!est.fios.some((f) => (f.a === pendente && f.b === pino) || (f.a === pino && f.b === pendente))) est.fios.push({ a: pendente, b: pino });
        pendente = null; guardar();
      } else pendente = pendente === pino ? null : pino;
      selecao = null; atualizarPainel(true); return;
    }
    const acao = alvo.closest?.("[data-acao]")?.dataset.acao, pecaId = alvo.closest?.("[data-peca]")?.dataset.peca;
    if (acao === "botao" && pecaId) { est.apertado[pecaId] = true; svg.setPointerCapture(e.pointerId); arrasto = { soltarBotao: pecaId }; atualizarPainel(); return; }
    if (acao === "ima" && pecaId) { est.imaPerto[pecaId] = !est.imaPerto[pecaId]; guardar(); atualizarPainel(); return; }
    const fio = alvo.closest?.("[data-fio]")?.dataset.fio;
    if (fio != null) { selecao = { fio: Number(fio) }; pendente = null; atualizarPainel(true); return; }
    if (pecaId) { const p = pontoSvg(e), pc = est.pecas.find((x) => x.id === pecaId); arrasto = { id: pecaId, dx: p.x - pc.x, dy: p.y - pc.y }; selecao = { peca: pecaId }; svg.setPointerCapture(e.pointerId); atualizarPainel(true); return; }
    pendente = null; selecao = null; atualizarPainel(true);
  });
  svg.addEventListener("pointermove", (e) => {
    if (!arrasto?.id) return;
    const p = pontoSvg(e), pc = est.pecas.find((x) => x.id === arrasto.id), c = CATALOGO[pc.tipo];
    pc.x = clamp(p.x - arrasto.dx, 0, 900 - c.w); pc.y = clamp(p.y - arrasto.dy, 0, 600 - c.h - 30); atualizarPainel();
  });
  const soltar = () => { if (arrasto?.soltarBotao) { est.apertado[arrasto.soltarBotao] = false; atualizarPainel(); } if (arrasto?.id) guardar(); arrasto = null; };
  svg.addEventListener("pointerup", soltar); svg.addEventListener("pointercancel", soltar);
}

let ultimoEstado = null;
function ajustarVista() { // enquadra a placa e as peças (no celular fica bem maior que a bancada inteira)
  let x0 = PLACA.x - 45, y0 = PLACA.y - 40, x1 = PLACA.x + PLACA.w + 60, y1 = PLACA.y + PLACA.h + 45;
  for (const pc of est.pecas) { const c = CATALOGO[pc.tipo]; x0 = Math.min(x0, pc.x - 20); y0 = Math.min(y0, pc.y - 20); x1 = Math.max(x1, pc.x + c.w + 20); y1 = Math.max(y1, pc.y + c.h + 70); }
  if (x1 - x0 < 420) x1 = x0 + 420;
  ui.svg.setAttribute("viewBox", `${Math.max(0, x0)} ${Math.max(0, y0)} ${Math.min(900, x1) - Math.max(0, x0)} ${Math.min(600, y1) - Math.max(0, y0)}`);
}
function atualizarPainel(painelTodo = false) {
  const estado = simular(0); ultimoEstado = estado;
  if (painelTodo && !arrasto) ajustarVista();
  desenhar(estado);
  if (!painelTodo && painelAba !== "controles") return;
  const prog = PROGRAMAS[est.programa];
  ui.programa.value = est.programa;
  ui.explicaProg.textContent = prog.explica + (estado.falta.length ? ` Falta ligar: ${estado.falta.map((t) => CATALOGO[t].nome).join(", ")} (ou toque em "Montar exemplo").` : "");
  // peça ou fio selecionado
  if (selecao?.peca) { const pc = est.pecas.find((x) => x.id === selecao.peca); const c = pc && CATALOGO[pc.tipo];
    ui.selecionado.replaceChildren(...(c ? [el("p", {}, [el("b", { textContent: c.nome + ": " }), c.explica]), el("div", { className: "acoes" }, [el("button", { className: "btn perigo", textContent: "Remover peça", onclick: () => {
      est.fios = est.fios.filter((f) => !f.a.startsWith(pc.id + ":") && !f.b.startsWith(pc.id + ":")); est.pecas = est.pecas.filter((x) => x.id !== pc.id); selecao = null; guardar(); atualizarPainel(true); } })])] : [])); }
  else if (selecao?.fio != null && est.fios[selecao.fio]) { const f = est.fios[selecao.fio];
    ui.selecionado.replaceChildren(el("p", { className: "g-apoio", textContent: `Fio: ${rotuloPino(f.a)} ↔ ${rotuloPino(f.b)}` }), el("div", { className: "acoes" }, [el("button", { className: "btn perigo", textContent: "Apagar fio", onclick: () => { est.fios.splice(selecao.fio, 1); selecao = null; guardar(); atualizarPainel(true); } })])); }
  else ui.selecionado.replaceChildren(el("p", { className: "g-apoio", textContent: pendente ? `Fio começando em ${rotuloPino(pendente)}: toque no outro pino.` : "Toque numa peça para ver o que ela faz." }));
  for (const b of ui.abas.children) b.setAttribute("aria-selected", String(b.dataset.aba === painelAba));
  const c = ui.conteudo;
  if (painelAba === "controles") {
    const ctl = (chave, nome, unidade, min, max) => { const v = el("span", { textContent: `${est.entradas[chave]} ${unidade}` }), r = el("input", { type: "range", min, max, value: est.entradas[chave], ariaLabel: nome }); r.dataset.chave = chave; r.dataset.unidade = unidade;
      r.addEventListener("input", () => { est.entradas[chave] = Number(r.value); v.textContent = `${r.value} ${unidade}`; guardar(); atualizarPainel(); }); return el("div", { className: "bv-ctl" }, [el("label", {}, [el("span", { textContent: nome }), v]), r]); };
    const tem = (t) => est.pecas.some((p) => p.tipo === t);
    const itens = [el("div", { className: "bv-leitura", textContent: estado.curto ? "⚡ Curto-circuito: a placa desligaria. Veja a Verificação." : estado.falta.length ? "Monte o circuito para o programa rodar." : estado.leitura || "Rodando." })];
    if (tem("luz")) itens.push(ctl("luz", "Luz do ambiente", "%", 0, 100));
    if (tem("temp")) itens.push(ctl("temp", "Temperatura", "°C", 0, 50));
    if (tem("pot")) itens.push(ctl("pot", "Potenciômetro", "%", 0, 100));
    if (tem("botao")) itens.push(el("p", { className: "g-apoio", textContent: "Botão: segure o botão desenhado na bancada." }));
    if (tem("ima")) itens.push(el("p", { className: "g-apoio", textContent: "Porta: toque no ímã vermelho para aproximar (fechar) ou afastar (abrir)." }));
    if (painelTodo || c.dataset.aba !== "controles") { c.replaceChildren(...itens); c.dataset.aba = "controles"; }
    else { c.firstChild?.replaceWith(itens[0]); c.querySelectorAll("input[type=range]").forEach((r) => { const k = r.dataset.chave; if (k && Number(r.value) !== est.entradas[k] && document.activeElement !== r) { r.value = est.entradas[k]; r.previousSibling.lastChild.textContent = `${est.entradas[k]} ${r.dataset.unidade}`; } }); }
  } else if (painelAba === "verificacao") {
    const resp = el("div");
    const revisar = el("button", { className: "btn", textContent: "🧠 Pedir revisão da GIDEON", onclick: async () => {
      revisar.disabled = true; resp.replaceChildren(el("p", { className: "g-apoio carregando", textContent: "A GIDEON está olhando o circuito" }));
      try { const r = await deps.nexus("conversa", { texto: descricaoCircuito() }); resp.replaceChildren(el("p", { textContent: r.resposta || "…" })); }
      catch (e) { resp.replaceChildren(el("p", { className: "erro", textContent: "Não deu: " + e.message })); }
      revisar.disabled = false; } });
    const ordem = { erro: 0, aviso: 1, info: 2, ok: 3 }, lista = [...estado.avisos].sort((a, b) => ordem[a[0]] - ordem[b[0]]);
    const icone = { erro: "❌", aviso: "⚠️", info: "ℹ️", ok: "✅" };
    c.replaceChildren(...(lista.length ? lista.map(([t, m]) => el("div", { className: "bv-aviso " + t, textContent: `${icone[t]} ${m}` })) : [el("p", { className: "g-apoio", textContent: "Coloque peças e ligue fios para a verificação começar." })]),
      el("div", { className: "acoes" }, [revisar]), resp);
    c.dataset.aba = "verificacao";
  } else if (painelAba === "codigo") {
    const codigo = gerarCodigo(estado.info);
    const copiar = el("button", { className: "btn", textContent: "📋 Copiar", onclick: async () => { try { await navigator.clipboard.writeText(codigo); copiar.textContent = "✅ Copiado"; } catch { copiar.textContent = "Não deu"; } } });
    c.replaceChildren(el("p", { className: "g-apoio", textContent: "Código para o Arduino IDE, com os pinos que VOCÊ ligou. Se mudar um fio, o código muda junto." }), el("div", { className: "acoes" }, [copiar]), el("pre", { className: "bv-codigo", textContent: codigo }));
    c.dataset.aba = "codigo";
  } else if (painelAba === "fios") {
    c.replaceChildren(...(est.fios.length ? est.fios.map((f, i) => el("div", { className: "bv-aviso" }, [`${rotuloPino(f.a)} ↔ ${rotuloPino(f.b)} `,
      el("button", { className: "btn", textContent: "apagar", style: "padding:3px 8px; font-size:12px", onclick: () => { est.fios.splice(i, 1); selecao = null; guardar(); atualizarPainel(true); } })])) : [el("p", { className: "g-apoio", textContent: "Nenhum fio ainda." })]));
    c.dataset.aba = "fios";
  }
}
function rotuloPino(id) {
  const [dono, p] = id.split(":");
  if (dono === "placa") return `ESP32 ${nomePino(p)}`;
  const pc = est.pecas.find((x) => x.id === dono), c = pc && CATALOGO[pc.tipo];
  return c ? `${c.nome.split(" (")[0]} ${pc.id} ${c.pinos.find(([k]) => k === p)?.[1] ?? p}` : id;
}
function descricaoCircuito() {
  return `Revise este circuito da minha Bancada Virtual (ESP32 DevKit). Programa: ${PROGRAMAS[est.programa].nome}.\n` +
    `Peças: ${est.pecas.map((p) => `${CATALOGO[p.tipo].nome} (${p.id})`).join(", ") || "nenhuma"}.\n` +
    `Fios: ${est.fios.map((f) => `${rotuloPino(f.a)} ↔ ${rotuloPino(f.b)}`).join("; ") || "nenhum"}.\n` +
    "Aponte, em até 6 itens curtos, erros de ligação, riscos de queimar algo e o que melhorar. Não abra telas nem use ferramentas: só responda.";
}

// ---------- laço ----------
function laco(agora) {
  if (!aberto) return;
  const dt = Math.min((agora - antes) / 1000, 0.1); antes = agora;
  tempo += dt;
  if (Math.floor(tempo * 10) !== Math.floor((tempo - dt) * 10)) { // 10 vezes por segundo
    const estado = simular(0); ultimoEstado = estado; desenhar(estado);
    if (painelAba === "controles" && ui.conteudo.firstChild?.classList?.contains("bv-leitura")) ui.conteudo.firstChild.textContent = estado.curto ? "⚡ Curto-circuito: a placa desligaria. Veja a Verificação." : estado.falta.length ? "Monte o circuito para o programa rodar." : estado.leitura || "Rodando.";
  }
  requestAnimationFrame(laco);
}
// teclas comuns não vazam para o Core (só o Esc, que fecha); Delete apaga o fio ou a peça selecionada
addEventListener("keydown", (e) => {
  if (!aberto || e.key === "Escape" || e.key === "Tab" || e.target.closest?.("input, textarea, select")) return;
  if ((e.key === "Delete" || e.key === "Backspace") && selecao) {
    if (selecao.fio != null) est.fios.splice(selecao.fio, 1);
    else if (selecao.peca) { est.fios = est.fios.filter((f) => !f.a.startsWith(selecao.peca + ":") && !f.b.startsWith(selecao.peca + ":")); est.pecas = est.pecas.filter((x) => x.id !== selecao.peca); }
    selecao = null; guardar(); atualizarPainel(true); e.preventDefault();
  }
  if (e.key.length === 1 || e.key.startsWith("Arrow") || e.key === "Backspace") e.stopImmediatePropagation();
}, true);

// ---------- abrir e fechar ----------
export function abrirBancada(d) {
  deps = d; ui ??= criarUI();
  ui.raiz.hidden = false; aberto = true; deps?.pausar?.(true);
  atualizarPainel(true);
  antes = performance.now(); requestAnimationFrame(laco);
}
export function fecharBancada() { if (!ui) return; ui.raiz.hidden = true; aberto = false; pendente = null; deps?.pausar?.(false); }
export const bancadaAberta = () => aberto;
// para os testes automáticos
window.__gideonBancada = { estado: () => ({ ...est, resultado: ultimoEstado && { falta: ultimoEstado.falta, curto: ultimoEstado.curto, saida: ultimoEstado.saida, avisos: ultimoEstado.avisos } }),
  exemplo: (p) => { est.programa = p; const ex = EXEMPLOS[p]; est.pecas = ex.pecas.map(([id, tipo, x, y]) => ({ id, tipo, x, y })); est.fios = ex.fios.map(([a, b]) => ({ a, b })); est.apertado = {}; est.imaPerto = {}; atualizarPainel(true); },
  fio: (a, b) => { est.fios.push({ a, b }); atualizarPainel(true); }, apertar: (id, v) => { est.apertado[id] = v; atualizarPainel(); }, ima: (id, v) => { est.imaPerto[id] = v; atualizarPainel(); },
  entrada: (k, v) => { est.entradas[k] = v; atualizarPainel(); }, codigo: () => gerarCodigo(analisar().info) };
