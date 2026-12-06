import type { Action } from "../platform/input/bindings";

/**
 * Conteúdo da tela de Controles e da dica do começo do jogo (função pura).
 *
 * Fica separado do HTML para um teste conferir que toda tecla, botão do mouse
 * e botão do controle de `bindings.ts` aparece aqui. Assim a tela não fica
 * desatualizada quando um comando novo entra no jogo.
 */

export type HelpDevice = "teclado" | "controle" | "celular";

export interface HelpRow {
  /** Teclas ou botões, como aparecem na tela (cada um vira uma "tecla"). */
  keys: string[];
  text: string;
  /** Ações do jogo que esta linha explica (para o teste). */
  actions?: Action[];
}

export interface HelpSection {
  id: string;
  title: string;
  /** Aparelho a que a seção se refere (a do aparelho em uso vem primeiro). */
  device: HelpDevice | "todos";
  rows: HelpRow[];
}

/** Nome na tela de cada `KeyboardEvent.code` usado em `KEY_ACTIONS`. */
export const KEY_LABELS: Readonly<Record<string, string>> = {
  Space: "Espaço",
  ShiftLeft: "Shift",
  ShiftRight: "Shift",
  ControlLeft: "Ctrl",
  Enter: "Enter",
  NumpadEnter: "Enter",
  Escape: "Esc",
};
export const keyLabel = (code: string): string => KEY_LABELS[code] ?? code.replace(/^Key/, "");

/** Nome na tela dos botões do mouse usados em `MOUSE_ACTIONS`. */
export const MOUSE_LABELS: Readonly<Record<number, string>> = { 0: "Clique esquerdo", 2: "Botão direito" };

/** Nome na tela dos botões do mapeamento "standard" (Xbox / PlayStation). */
export const PAD_LABELS: Readonly<Record<number, string>> = {
  0: "A / ✕",
  1: "B / ○",
  2: "X / □",
  3: "Y / △",
  4: "LB / L1",
  5: "RB / R1",
  6: "LT / L2",
  7: "RT / R2",
  8: "Back / Select",
  9: "Start / Options",
  10: "L3",
  11: "R3",
  12: "Direcional ↑",
  13: "Direcional ↓",
};

export const CONTROLS_HELP: readonly HelpSection[] = [
  {
    id: "a-pe",
    title: "A pé: teclado e mouse",
    device: "teclado",
    rows: [
      { keys: ["W A S D", "Setas"], text: "andar" },
      { keys: ["Mouse"], text: "olhar (clique na tela para prender o mouse)" },
      { keys: ["Shift"], text: "correr (segure)", actions: ["sprint"] },
      { keys: ["Z"], text: "alternar entre andar e correr", actions: ["walk"] },
      { keys: ["Espaço"], text: "pular", actions: ["jump"] },
      { keys: ["C", "Ctrl"], text: "agachar", actions: ["crouch"] },
      { keys: ["V"], text: "câmera em 1ª ou 3ª pessoa", actions: ["camera"] },
      { keys: ["E", "F", "Enter"], text: "usar: conversar, entrar no carro, abrir o balcão, passar a fala", actions: ["interact"] },
      { keys: ["Esc", "P"], text: "pausar", actions: ["pause"] },
      { keys: ["M"], text: "mapa: clique marca um destino (de novo no alfinete: tira), arrastar move, roda aproxima", actions: ["map"] },
    ],
  },
  {
    id: "armas",
    title: "Armas: teclado e mouse",
    device: "teclado",
    rows: [
      { keys: ["Q"], text: "trocar de arma (punhos ou pistola)", actions: ["weapon"] },
      { keys: ["K", "Clique esquerdo"], text: "socar ou atirar", actions: ["fire"] },
      { keys: ["Botão direito"], text: "mirar (segure)", actions: ["aim"] },
      { keys: ["R"], text: "recarregar (quando a munição acaba, recarrega sozinha)", actions: ["reload"] },
    ],
  },
  {
    id: "controle",
    title: "Controle (Xbox / PlayStation)",
    device: "controle",
    rows: [
      { keys: ["Analógico esquerdo"], text: "andar (pouco inclinado: devagar; todo: correndo)" },
      { keys: ["Analógico direito"], text: "olhar" },
      { keys: ["A / ✕"], text: "pular", actions: ["jump"] },
      { keys: ["B / ○"], text: "agachar", actions: ["crouch"] },
      { keys: ["X / □"], text: "usar, passar a fala, confirmar no balcão", actions: ["interact"] },
      { keys: ["Y / △"], text: "câmera", actions: ["camera"] },
      { keys: ["RB / R1", "L3"], text: "correr", actions: ["sprint"] },
      { keys: ["LB / L1"], text: "trocar de arma", actions: ["weapon"] },
      { keys: ["LT / L2"], text: "mirar", actions: ["aim"] },
      { keys: ["RT / R2"], text: "socar ou atirar (a mira ajuda a achar o alvo)", actions: ["fire"] },
      { keys: ["R3"], text: "recarregar", actions: ["reload"] },
      { keys: ["Start / Options"], text: "pausar", actions: ["pause"] },
      { keys: ["Back / Select"], text: "mapa (analógico move, gatilhos aproximam, A marca destino, X tira, B volta)", actions: ["map"] },
      { keys: ["Direcional ↑", "Direcional ↓"], text: "escolher no balcão e nos menus" },
    ],
  },
  {
    id: "celular",
    title: "Celular",
    device: "celular",
    rows: [
      { keys: ["Lado esquerdo"], text: "arraste para andar (arrastar pouco: devagar)" },
      { keys: ["Lado direito"], text: "arraste para olhar" },
      { keys: ["Pular", "Correr", "Agachar", "Câmera"], text: "como no nome (Correr: segure)" },
      { keys: ["Usar"], text: "conversar, entrar no carro, abrir o balcão, passar a fala (acende quando há algo perto)" },
      { keys: ["Arma"], text: "trocar entre punhos e pistola" },
      { keys: ["Atirar"], text: "toque para socar ou atirar; segure para mirar (a mira ajuda a achar o alvo)" },
      { keys: ["‖"], text: "pausar (canto de cima)" },
      { keys: ["Minimapa"], text: "toque para abrir o mapa; no mapa, um toque marca o destino, arrastar move, pinça aproxima" },
      { keys: [], text: "A pistola recarrega sozinha quando a munição acaba." },
    ],
  },
  {
    id: "carro",
    title: "Carro",
    device: "todos",
    rows: [
      { keys: ["E"], text: "perto de um carro: entrar · dirigindo: sair (controle: X / □; celular: Usar e Sair)" },
      { keys: ["W", "S"], text: "acelerar · frear (parado, dá ré)" },
      { keys: ["A", "D"], text: "virar" },
      { keys: ["Espaço"], text: "freio de mão" },
      { keys: ["Mouse"], text: "olhar em volta" },
      { keys: ["Controle"], text: "RT / R2 acelera, LT / L2 freia e dá ré, analógico esquerdo vira, A / ✕ freio de mão" },
      { keys: ["Celular"], text: "o analógico acelera e vira; botões Freio e Sair" },
      { keys: [], text: "No painel: gasolina e lataria. Batida e tiro amassam; com a lataria baixa sai fumaça e, zerada, o carro pega fogo e explode em segundos: saia logo." },
      { keys: [], text: "Posto (C no mapa): pare embaixo da cobertura e o tanque enche sozinho. Oficina (O): carro amassado no elevador, o balcão conserta." },
      { keys: [], text: "Moto: os mesmos comandos (E sobe e desce; Espaço trava a roda de trás). Ela deita sozinha na curva; batida forte derruba, e você é jogado longe e se machuca. Moto caída: é só subir de novo." },
    ],
  },
  {
    id: "aviao",
    title: "Avião",
    device: "todos",
    rows: [
      { keys: ["E"], text: "perto do avião no aeroporto: pilotar · parado no chão: sair (controle: X / □; celular: Usar)" },
      { keys: ["W", "S"], text: "manete: mais e menos motor (segurando)" },
      { keys: ["↑", "↓"], text: "nariz: ↑ sobe, ↓ desce (no chão, ↑ levanta o nariz para decolar)" },
      { keys: ["A", "D"], text: "inclinar as asas (o avião vira para o lado da asa baixa); no chão, vira a roda do nariz" },
      { keys: ["←", "→"], text: "leme" },
      { keys: ["Espaço"], text: "freio (no ar, freio aerodinâmico)" },
      { keys: ["Controle"], text: "RT / R2 e LT / L2 no manete, analógico esquerdo inclina e sobe o nariz, A / ✕ freia" },
      { keys: ["Celular"], text: "segure Subir (ou o analógico para cima): acelera, decola e sobe sem perder a sustentação. Descer: menos motor e nariz para baixo. Para os lados inclina. Freio no botão Freio" },
      { keys: [], text: "Decolar: manete no máximo na pista e, com velocidade, puxe o nariz. Pousar: devagar, asas niveladas, nariz um pouco para cima e descendo suave. Batida, pouso duro ou água destroem o avião." },
    ],
  },
  {
    id: "barco",
    title: "Barco",
    device: "todos",
    rows: [
      { keys: ["E"], text: "perto do barco (na marina do Cais ou na colônia de pescadores): pilotar · pilotando: sair (perto do píer, do cais ou da areia, desce em terra; senão pula na água)" },
      { keys: ["W", "S"], text: "acelerar · ré (S com o barco andando para a frente segura)" },
      { keys: ["A", "D"], text: "virar (o barco precisa de água correndo no leme: parado, quase não vira)" },
      { keys: ["Controle"], text: "RT / R2 acelera, LT / L2 dá ré, analógico esquerdo vira" },
      { keys: ["Celular"], text: "o analógico acelera e vira; botão Sair" },
      { keys: [], text: "Três barcos: a lancha Arraia (rápida, deita na curva e levanta o bico), o barco de pesca Garoupa (lento e pesado) e o bote Siri (pequeno, entra no raso). No raso o casco raspa e encalha: dê ré. Batida forte estraga o casco; zerado, o barco afunda." },
      { keys: [], text: "Fuga: no barco, longe da areia e fora da vista da polícia, o alerta some bem mais rápido (a polícia não tem barco)." },
    ],
  },
  {
    id: "lojas-historia",
    title: "Mapa, lojas, banco e história",
    device: "todos",
    rows: [
      { keys: [], text: "Guia: a rota até o destino aparece no minimapa e no mapa (amarela: missão ou próximo contato; rosa: destino que você marcou). O marcador na tela mostra o nome e quanto falta pelo caminho." },
      { keys: ["E"], text: "no balcão ou no caixa: abrir; de novo: fechar" },
      { keys: ["1 a 9"], text: "escolher uma opção (ou clique nela)" },
      { keys: ["Controle"], text: "direcional escolhe, X / □ confirma, a opção Sair fecha" },
      { keys: ["Celular"], text: "toque na opção; Sair fecha" },
      { keys: ["E", "X / □", "Usar"], text: "numa conversa da missão, passar para a próxima fala (as falas também passam sozinhas)" },
      { keys: ["Esc"], text: "na pausa: Desistir da missão" },
    ],
  },
];

/** Dica curta do começo do jogo, para o aparelho em uso. */
export function startHint(device: HelpDevice): string {
  if (device === "celular") {
    return "Arraste à esquerda para andar e à direita para olhar. Usar conversa e entra no carro; Atirar soca ou atira (segure para mirar). Na horizontal a visão é melhor.";
  }
  if (device === "controle") {
    return "Analógicos: andar e olhar · X usar · RT socar/atirar · LT mirar · LB trocar arma · R3 recarregar · Back mapa · Start pausa";
  }
  return "WASD andar · Mouse olhar · Shift correr · Espaço pular · E usar · K ou clique socar/atirar · Botão direito mirar · Q arma · R recarregar · M mapa · Esc pausa";
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** HTML das seções; a do aparelho em uso vem primeiro. */
export function controlsHtml(device: HelpDevice): string {
  const sections = [...CONTROLS_HELP].sort((a, b) => Number(b.device === device) - Number(a.device === device));
  return sections
    .map(
      (s) =>
        `<section data-dev="${s.device}"><h3>${esc(s.title)}</h3><ul>${s.rows
          .map((r) => `<li>${r.keys.map((k) => `<kbd>${esc(k)}</kbd>`).join(" ")}${r.keys.length ? " " : ""}${esc(r.text)}</li>`)
          .join("")}</ul></section>`,
    )
    .join("");
}
