/**
 * Capítulo 2, "Cais Velho" (roteiro em docs/design/roteiro-crime.md, aprovado
 * em 04/12/2026). O Vando quer o porto, e o protagonista vira a ponta de
 * lança dele contra os do Cais: rouba o caminhão de carga deles na via
 * expressa, toma a lancha do contrabando no mar, invade o depósito do Moreira
 * e, por fim, recebe um recado do próprio Moreira no píer da Lagoa das
 * Garças, com uma escolha: entregar o Moreira ao Vando ou fazer acordo com
 * ele pelas costas. A Dona Zélia dá ao protagonista um esconderijo no sítio
 * do irmão dela, nos Sítios do Vale.
 *
 * Pessoas, turmas e lugares são fictícios. As falas não usam o nome do
 * protagonista nem palavras que marquem o gênero (o protagonista ainda não
 * foi escolhido pelo proprietário).
 */
import type { Look } from "../characters/looks";
import { type Beat, type Option, PLAYER } from "./dialogue";
import type { GroupDef, MissionDef, TargetRef } from "./missions";
import { CACAO } from "./chapter1";

export const CHAPTER_2 = "Capítulo 2: Cais Velho";

const ZEL = "Dona Zélia";
const CAC = "Cação";
const VAN = "Vando";
const MOR = "Moreira";

/** Borracharia da estrada: o desmanche do Vando. */
const BORRACHARIA = "Borracharia do Zeca";
/**
 * Na frente da borracharia, na beira da calçada (o caminhão não cabe debaixo
 * do telhado, e o recuo tem só 3 m): o caminhão para de lado, na rua.
 */
const BOR_FRENTE: TargetRef = { kind: "lote", name: BORRACHARIA, dx: 0, dz: 4 };

/**
 * Caminhão dos do Cais, parado no acostamento da via expressa (lado sul, no
 * sentido leste), na altura do acesso da Lagoa das Garças.
 */
const CAMINHAO: TargetRef = { kind: "ponto", x: -696.4, z: 744.9 };
const CAMINHAO_YAW = 1.261;

/** Colônia de pescadores: a areia em frente aos barcos (onde o Cação espera) e a água em frente. */
const COLONIA_AREIA: TargetRef = { kind: "ponto", x: -436, z: -86 };
const COLONIA_AGUA: TargetRef = { kind: "ponto", x: -440, z: -112 };
/** Onde a lancha da missão fica, fundeada, ao lado dos barcos da colônia. */
const LANCHA_COLONIA: TargetRef = { kind: "ponto", x: -446, z: -112 };

/** Depósito de contêineres dos do Cais, no Distrito Industrial (o nome no portão). */
const DEPOSITO = "Armazéns Gerais Oeste";
const DEP_PORTAO: TargetRef = { kind: "lote", name: DEPOSITO, dx: 0, dz: 4 };
/** Na frente da guarita (o contêiner-escritório perto do portão). */
const DEP_GUARITA: TargetRef = { kind: "lote", name: DEPOSITO, dx: 10, dz: -2 };

/** Entrada do píer da Lagoa das Garças, na margem. */
const PIER_LAGOA: TargetRef = { kind: "ponto", x: -682, z: 835 };

/** Sítio do Durval, o irmão da Dona Zélia, nos Sítios do Vale. */
const SITIO = "Sítio do Durval";
/** Porteira e casa (a conta de onde ficam está em `sitioHouse`: porteira em dx −3,3; varanda de dz −4,2 a −1,6). */
const SITIO_PORTEIRA: TargetRef = { kind: "lote", name: SITIO, dx: -3.3, dz: 1.5 };
const SITIO_PORTA: TargetRef = { kind: "lote", name: SITIO, dx: -3.3, dz: -3 };

/** Esconderijo depois da missão "Esconderijo": a rede da varanda e o baú. */
export const HIDEOUT = {
  mission: "esconderijo",
  rede: { at: { kind: "lote", name: SITIO, dx: 0.6, dz: -2.6 } as TargetRef, prompt: "Deitar na rede (8 horas: vida cheia, jogo salvo)" },
  bau: { at: { kind: "lote", name: SITIO, dx: -7.4, dz: -2.6 } as TargetRef, prompt: "Abrir o baú (munição e colete guardados)" },
} as const;

// ------------------------------------------------------------ aparências

/**
 * O Moreira: grande, camisa de flanela vermelha de manga comprida, bota de
 * estivador. (A cor antiga, um tijolo claro, parecia pele numa camisa justa:
 * de longe ele parecia sem camisa.)
 */
const MOREIRA: Look = {
  body: "m",
  skin: 3,
  hair: "Hair_Buzzed",
  hairColor: 5,
  beard: true,
  top: "manga-longa",
  bottom: "calca",
  shoes: true,
  shoeKind: "bota",
  topColor: [0.34, 0.03, 0.03],
  bottomColor: [0.18, 0.2, 0.24],
  shoeColor: [0.28, 0.2, 0.14],
  height: 1.06,
  build: "gordo",
};

/** Os do Cais: macacão de estiva (cinza ou verde-oliva), boné, bota. */
function caisLook(k: number): Look {
  const tops: Array<[number, number, number]> = [
    [0.3, 0.34, 0.28],
    [0.36, 0.38, 0.4],
    [0.22, 0.26, 0.2],
  ];
  const skins = [1, 3, 4, 2, 5, 0];
  return {
    body: "m",
    skin: skins[k % skins.length]!,
    hair: k % 2 ? "Hair_Buzzed" : null,
    hairColor: k % 3,
    beard: k % 3 === 1,
    top: k % 2 ? "camiseta" : "regata",
    bottom: "calca",
    shoes: true,
    shoeKind: "bota",
    topColor: tops[k % tops.length]!,
    bottomColor: [0.16, 0.18, 0.2],
    shoeColor: [0.22, 0.16, 0.1],
    height: 0.96 + (k % 3) * 0.03,
    build: k % 3 === 0 ? "forte" : "medio",
    layers: k % 3 === 2 ? [{ kind: "colete", color: [0.95, 0.55, 0.1] }] : undefined,
    acc: k % 2 === 0 ? [{ kind: "bone", color: [0.12, 0.14, 0.12] }] : undefined,
  };
}

const NAMES = ["Estivador", "Segurança do Cais", "Vigia do Cais", "Capanga do Cais", "Homem do Moreira", "Carregador"];
const member = (k: number, x: number, z: number) => ({ name: `${NAMES[k % NAMES.length]} ${k + 1}`, look: caisLook(k), from: { x, z }, to: { x, z } });

// ------------------------------------------------------------ 6. Carga na serra

const M6_START: readonly Beat[] = [
  { narr: "Segunda-feira. A borracharia está fechada pela metade; lá no fundo, o Zeca desmonta um carro que ontem ainda tinha dono." },
  { who: VAN, text: "Chegou na hora. Senta aí, que o assunto agora é o porto." },
  { who: VAN, text: "Os do Cais trazem carga de fora todo mês, num caminhão baú. Sai do porto, pega a via expressa e some na serra." },
  { who: VAN, text: "Ontem o caminhão parou na balança do Distrito, e o Zeca, que estava lá trocando pneu de caminhoneiro, deu um jeitinho no pneu deles." },
  { who: VAN, text: "Resultado: o baú está parado no acostamento da via expressa, na altura da Lagoa, esperando socorro. Com três dos do Cais em volta, armados.", g: "entrega" },
  {
    choose: [
      { text: "Três armados? E eu vou sem ninguém?", then: [{ who: VAN, text: "Vai com isso aqui. Você já mostrou que sabe usar quando precisa.", g: "entrega" }] },
      { text: "O que tem no caminhão?", set: ["perguntou-carga"], then: [{ who: VAN, text: "O que tem lá dentro é problema meu. O seu é trazer o caminhão inteiro, com a porta fechada." }] },
      { text: "Os do Cais vão saber que fui eu.", then: [{ who: VAN, text: "Vão. É essa a ideia. Quero que o Moreira saiba que agora o porto tem dono.", g: "sim" }] },
    ],
  },
  { who: VAN, text: "Tira os seguranças, pega o caminhão e traz aqui na frente da borracharia. Polícia atrás, não: ninguém traz viatura até a minha porta." },
];

const M6_END: readonly Beat[] = [
  { narr: "O baú encosta na frente da borracharia. O Zeca já vem com a lona e a chave de roda." },
  { who: VAN, text: "Olha isso. Inteiro, com a porta fechada. O Moreira vai passar a noite acordado." },
  { if: "perguntou-carga", then: [{ who: VAN, text: "E pra matar a sua curiosidade: peça de motor, cigarro e o que mais coube. Tudo sem nota.", g: "entrega" }] },
  { who: VAN, text: "Isso foi o recado. A conversa de verdade com os do Cais vai ser no armazém deles. Mas antes, o Cação tem um serviço no mar." },
  { who: VAN, text: "Toma a sua parte. Menos na dívida, mais no bolso.", g: "entrega" },
];

// ------------------------------------------------------------ 7. Maré cheia

const M7_START: readonly Beat[] = [
  { narr: "Fim de tarde. O Cação espera na porta do Pé na Areia, olhando o mar como quem procura alguém." },
  { who: CAC, text: "Sabe pilotar lancha? Não responde, que eu não quero saber. Hoje você aprende." },
  { who: CAC, text: "Os do Cais não trazem tudo por terra. Uma lancha deles vem toda semana, por fora, e descarrega na marina do porto." },
  { who: CAC, text: "O Vando quer essa lancha. Com a carga dentro." },
  { who: CAC, text: "Peguei emprestada a Arraia do Seu Didi, lá na Colônia. Ele não sabe que emprestou, então traz inteira." },
  {
    choose: [
      { text: "E como eu paro uma lancha no meio do mar?", then: [{ who: CAC, text: "Encosta nela e não larga. Quem pilota lancha de contrabando não quer briga no mar: quer chegar." }] },
      { text: "Você não vem?", then: [{ who: CAC, text: "Eu fico na Colônia, de olho no rádio. Alguém tem que avisar se a polícia aparecer na areia.", g: "nao" }] },
    ],
  },
  { who: CAC, text: "Te espero na areia da Colônia. Vai lá." },
];

const M7_END: readonly Beat[] = [
  { narr: "A lancha dos do Cais encosta na areia da Colônia, mais funda do que devia: o porão está cheio." },
  { who: CAC, text: "Olha só! Pilotou como gente grande." },
  { who: CAC, text: "Os dois que estavam nela vão chegar no porto molhados e sem a carga. O Moreira vai adorar.", g: "sim" },
  {
    if: "sabe-dos-do-cais",
    then: [{ who: CAC, text: "Você queria saber dos do Cais, né? Agora eles sabem de você." }],
  },
  { who: CAC, text: "E a Arraia do Seu Didi? Ficou lá no mar? … Depois a gente inventa uma história pra ele.", g: "nao" },
  { who: CAC, text: "Toma. O Vando mandou dizer que agora é o armazém. Fala com ele.", g: "entrega" },
];

// ------------------------------------------------------------ 8. Armazém

const M8_START: readonly Beat[] = [
  { narr: "A borracharia está cheia. Quatro homens do Vando conferem as armas em cima da bancada." },
  { who: VAN, text: "O Moreira perdeu um caminhão e uma lancha numa semana. Agora ele está com medo, e gente com medo junta tudo num lugar só." },
  { who: VAN, text: "Esse lugar é o depósito de contêineres dos do Cais, no Distrito: o Armazéns Gerais Oeste. Fica aqui do lado." },
  { who: VAN, text: "Lá dentro tem seis deles. Você entra, limpa o pátio e revista a guarita perto do portão. O Moreira guarda as contas lá." },
  {
    choose: [
      { text: "Seis? Seus homens não vão junto?", then: [{ who: VAN, text: "Meus homens ficam na porta da borracharia. Se der errado, eu não perco ninguém que eu conheço há mais de um mês.", g: "nao" }] },
      { text: "E o que eu faço com as contas?", then: [{ who: VAN, text: "Traz pra mim. Conta de bandido é melhor que arma: com ela você sabe quem compra quem." }] },
      { text: "E o Moreira?", then: [{ who: VAN, text: "O Moreira não dorme no depósito. Ele é esperto. Mas quando vir o depósito dele vazio, vai aparecer." }] },
    ],
  },
  { who: VAN, text: "Vai. E volta, que eu ainda não terminei de cobrar." },
];

const M8_FOUND: readonly Beat[] = [
  { narr: "Na guarita: um rádio ligado, um ventilador quebrado e, na gaveta, um caderno de capa azul." },
  { narr: "Datas, valores e nomes. Um nome aparece toda semana, sempre com o maior valor: \"Insp. B.\"" },
  {
    if: "sabe-do-brandao",
    then: [{ who: PLAYER, text: "Insp. B… O Brandão. O mesmo que recebe do Vando." }],
    else: [{ who: PLAYER, text: "Insp. B.? Um inspetor recebendo dos do Cais…" }],
  },
  { narr: "Lá fora, sirenes. Alguém ouviu o tiroteio." },
];

const M8_END: readonly Beat[] = [
  { who: VAN, text: "Ouvi as sirenes daqui. Se você está em pé na minha frente, é porque deu certo." },
  { who: PLAYER, text: "O depósito é seu. E as contas do Moreira estão aqui." },
  { who: VAN, text: "Deixa eu ver.", g: "entrega" },
  { narr: "O Vando folheia o caderno devagar. Para numa página e fica um tempo olhando." },
  { who: VAN, text: "\"Insp. B.\" … O Brandão recebendo dos dois lados. Eu sempre soube que ele era guloso." },
  {
    choose: [
      { text: "O que você vai fazer com ele?", then: [{ who: VAN, text: "Nada. Por enquanto. Policial que recebe de dois é policial que tem medo de dois. Isso é útil." }] },
      { text: "Isso vale um desconto na dívida.", set: ["pediu-desconto"], then: [{ who: VAN, text: "Vale. Escreve aí: o caderno do Moreira valeu cinco mil. Viu como eu sou justo?", g: "sim" }] },
    ],
  },
  { who: VAN, text: "Agora some uns dias. O Moreira vai querer saber quem foi, e eu prefiro que ele descubra depois." },
];

// ------------------------------------------------------------ 9. Recado

const M9_START: readonly Beat[] = [
  {
    if: "quebrou-quiosque",
    then: [{ who: ZEL, text: "Não vim te pedir nada. Vim dar um recado, porque me pediram, e porque o homem que pediu dá medo até em mim." }],
    else: [{ who: ZEL, text: "Senta aqui. Hoje cedo veio um homem grande, de bota, perguntando por você." }],
  },
  { who: ZEL, text: "O Moreira. Disse que quer conversar com você, a sós, no píer da Lagoa das Garças. Hoje." },
  {
    choose: [
      { text: "E se for uma armadilha?", then: [{ who: ZEL, text: "Se ele quisesse te matar, não mandava recado por uma velha que vende coco.", g: "nao" }] },
      { text: "A senhora conhece o Moreira?", then: [{ who: ZEL, text: "Conheço desde estivador. Era um homem direito, antes do porto engolir ele." }] },
      { text: "Por que a senhora está ajudando?", then: [{ who: ZEL, text: "Porque o Vando te mandou para o meio de uma guerra. Alguém tem que te mostrar a outra porta." }] },
    ],
  },
  { who: ZEL, text: "Vai a pé, devagar, sem arma na mão. O píer é o lugar onde ninguém escuta ninguém." },
];

const M9_TALK: readonly Beat[] = [
  { narr: "O Moreira está de costas, olhando a lagoa. Os dois homens dele não tiram os olhos de você." },
  { who: MOR, text: "Um caminhão, uma lancha e um depósito. Em uma semana. Você trabalha bem para quem não é do ramo." },
  { who: MOR, text: "Eu fui estivador trinta anos. Carreguei esse porto nas costas antes de qualquer Vando nascer." },
  { who: MOR, text: "Vou te contar uma coisa que o Vando não conta: quando ele tiver o porto, você vira o próximo problema dele." },
  { who: MOR, text: "Proposta: você continua trabalhando para ele, e me conta os passos dele. Eu pago o dobro do que ele desconta da sua dívida." },
  { who: MOR, text: "E quando o Vando cair, o porto fica com quem estiver do lado certo." },
  {
    choose: [
      {
        text: "Fechado. Mas ninguém pode saber.",
        set: ["acordo-moreira"],
        then: [
          { who: MOR, text: "Ninguém vai saber. Quando eu precisar, mando recado pela Zélia.", g: "sim" },
          { who: MOR, text: "E diz pro Vando que eu sumi. Ele vai gostar de ouvir." },
        ],
      },
      {
        text: "Eu vou contar tudo pro Vando.",
        set: ["entregou-moreira"],
        then: [
          { who: MOR, text: "Então você escolheu o lado de quem vai te jogar fora.", g: "nao" },
          { who: MOR, text: "Rapazes. A conversa acabou." },
        ],
      },
    ],
  },
];

const M9_END_ACORDO: readonly Beat[] = [
  { who: VAN, text: "Sumiu de onde? Dois dias sem notícia sua." },
  { who: PLAYER, text: "Fiquei longe, como você mandou. E ouvi dizer que o Moreira sumiu do porto." },
  { who: VAN, text: "Sumiu… Bom. Homem com medo some. Depois volta, e quando volta, volta menor.", g: "sim" },
  { who: VAN, text: "Continua por perto. Tenho planos maiores que o porto." },
];

const M9_END_ENTREGOU: readonly Beat[] = [
  { who: VAN, text: "O Moreira te chamou pra conversar? E você veio me contar?" },
  { who: PLAYER, text: "Ele queria que eu passasse os seus passos pra ele. No píer da Lagoa, com dois capangas." },
  { who: VAN, text: "Os dois capangas, imagino, não voltam pro porto." },
  { who: VAN, text: "Isso se chama lealdade. É raro. E eu pago caro por coisa rara.", g: "entrega" },
  { who: VAN, text: "Agora eu sei onde ele faz as reuniões. O resto é comigo." },
];

// ------------------------------------------------------------ 10. Esconderijo

const M10_START: readonly Beat[] = [
  {
    if: "acordo-moreira",
    then: [{ who: ZEL, text: "Não precisa me contar o que você e o Moreira conversaram. Eu vi a sua cara quando voltou." }],
    else: [{ who: ZEL, text: "Soube do píer. A lagoa inteira soube." }],
  },
  { who: ZEL, text: "Agora tem gente dos dois lados querendo saber onde você dorme. Isso não pode ser em casa." },
  { who: ZEL, text: "Meu irmão, o Durval, tinha um sítio nos Sítios do Vale. Morreu faz dois anos, e o sítio está fechado desde então." },
  { who: ZEL, text: "Toma a chave. Tem rede na varanda e um baú onde ninguém vai procurar nada.", g: "entrega" },
  {
    choose: [
      { text: "Não sei como agradecer.", then: [{ who: ZEL, text: "Agradece não morrendo. É só isso que eu peço." }] },
      { text: "Por que a senhora confia em mim?", then: [{ if: "avisou-zelia", then: [{ who: ZEL, text: "Porque um dia você confiou em mim, quando era mais fácil não confiar." }], else: [{ who: ZEL, text: "Não confio. Mas te conheço desde que você era deste tamanho." }] }] },
    ],
  },
  { who: ZEL, text: "Fica na estrada dos Sítios, na porteira de madeira. O nome está na minha cabeça e não em placa nenhuma: Sítio do Durval." },
];

const M10_END: readonly Beat[] = [
  { narr: "A casa cheira a fechado e a café velho. Na varanda, uma rede desbotada; no canto, um baú de madeira com cadeado." },
  { narr: "Lá de baixo, da estrada, ninguém enxerga a varanda. É a primeira noite em muito tempo sem ninguém sabendo onde você está." },
  { who: PLAYER, text: "Aqui dá pra respirar." },
];

// ------------------------------------------------------------ turmas

/** Escolta do caminhão: três dos do Cais em volta da cabine, fora do asfalto. */
const ESCOLTA: GroupDef = {
  at: CAMINHAO,
  behavior: "armado",
  members: [member(0, 2.5, -2.9), member(1, -1.4, -3.8), member(2, 4.3, -1.6)],
};

/** Seis dos do Cais no pátio do depósito (relativo ao meio do portão; o lote olha para +z). */
const PATIO: GroupDef = {
  at: { kind: "lote", name: DEPOSITO, dx: 0, dz: 0 },
  behavior: "armado",
  members: [member(0, -3, -6), member(1, 4, -5), member(2, 8, -7.5), member(3, -10, -9), member(4, 0, -16), member(5, -2, -22)],
};

// ------------------------------------------------------------ missões

export const CH2_MISSIONS: readonly MissionDef[] = [
  {
    id: "carga-na-serra",
    title: "Carga na serra",
    chapter: CHAPTER_2,
    giver: "vando",
    reward: 900,
    requires: ["primeiro-assalto"],
    protect: ["vando"],
    groups: { escolta: ESCOLTA },
    vehicles: {
      bau: { name: "o caminhão dos do Cais", spec: "bau", color: [0.92, 0.92, 0.9], near: CAMINHAO, exact: { yaw: CAMINHAO_YAW } },
    },
    scrap: ["bau"],
    steps: [
      { kind: "conversa", beats: M6_START, with: VAN },
      { kind: "ir", objective: "Vá até o caminhão parado na via expressa, na altura da Lagoa", target: CAMINHAO, radius: 40, spawn: ["bau", "escolta"] },
      {
        kind: "expulsar",
        objective: "Tire os seguranças do caminhão",
        group: "escolta",
        say: [{ who: "Segurança do Cais 2", text: "Ei! Para aí! Esse caminhão não é da sua conta!" }],
      },
      { kind: "entrar", objective: "Suba no caminhão", vehicle: "bau", say: [{ who: PLAYER, text: "Já trocaram o pneu. Fizeram o serviço por mim." }] },
      // o caminhão tem rastreador: a polícia vem atrás
      {
        kind: "levar",
        objective: "Leve o caminhão para a frente da Borracharia do Zeca",
        vehicle: "bau",
        target: BOR_FRENTE,
        radius: 7,
        clean: true,
        alert: 2,
        say: [{ who: PLAYER, text: "Sirene… O caminhão tem rastreador. Primeiro despistar, depois a borracharia." }],
      },
      { kind: "sair", objective: "Desça do caminhão" },
      { kind: "conversa", beats: M6_END, with: VAN },
    ],
  },
  {
    id: "mare-cheia",
    title: "Maré cheia",
    chapter: CHAPTER_2,
    giver: "cacao",
    reward: 800,
    requires: ["primeiro-assalto"],
    protect: [],
    groups: {
      cacao: {
        at: COLONIA_AREIA,
        behavior: "parado",
        replaces: "cacao",
        members: [{ name: CAC, look: CACAO, from: { x: 0, z: 0 }, to: { x: 0, z: 0 } }],
      },
    },
    vehicles: {
      arraia: { name: "a lancha do Seu Didi", spec: "arraia", color: [0.95, 0.95, 0.93], near: LANCHA_COLONIA, exact: { yaw: Math.PI }, boat: true },
      // a lancha do contrabando vem do leste, por fora, para a marina do porto
      cavala: {
        name: "a lancha dos do Cais",
        spec: "arraia",
        color: [0.16, 0.2, 0.26],
        near: { kind: "ponto", x: 260, z: -330 },
        exact: { yaw: -1.45 },
        boat: true,
        flee: {
          throttle: 0.55,
          points: [
            [-120, -300],
            [-420, -260],
            [-700, -220],
            [-980, -175],
          ],
        },
      },
    },
    steps: [
      { kind: "conversa", beats: M7_START, with: CAC },
      { kind: "ir", objective: "Vá à Colônia de pescadores, na ponta oeste da praia", target: COLONIA_AREIA, radius: 14, spawn: ["cacao", "arraia"] },
      { kind: "entrar", objective: "Pilote a lancha do Seu Didi", vehicle: "arraia", say: [{ who: CAC, text: "A lancha deles vem do leste, por fora. Vai!" }] },
      {
        kind: "alcancar",
        objective: "Alcance a lancha dos do Cais e encoste nela antes que chegue ao porto",
        vehicle: "cavala",
        radius: 14,
        hold: 3,
        spawn: ["cavala"],
      },
      {
        kind: "entrar",
        objective: "Pare do lado da lancha deles e passe para ela (E)",
        vehicle: "cavala",
        halt: ["cavala"],
        say: [{ who: PLAYER, text: "Desligaram o motor… Pularam na água! A lancha ficou." }],
      },
      { kind: "levar", objective: "Leve a lancha com a carga até a Colônia", vehicle: "cavala", target: COLONIA_AGUA, radius: 16 },
      { kind: "sair", objective: "Desça na areia" },
      { kind: "ir", objective: "Fale com o Cação, na areia da Colônia", target: COLONIA_AREIA, radius: 4, onFoot: true },
      { kind: "conversa", beats: M7_END, with: CAC },
    ],
  },
  {
    id: "armazem",
    title: "Armazém",
    chapter: CHAPTER_2,
    giver: "vando",
    reward: 1500,
    requires: ["carga-na-serra", "mare-cheia"],
    protect: ["vando"],
    groups: { patio: PATIO },
    steps: [
      { kind: "conversa", beats: M8_START, with: VAN },
      { kind: "ir", objective: `Vá ao depósito ${DEPOSITO}, no Distrito Industrial`, target: DEP_PORTAO, radius: 16, spawn: ["patio"] },
      { kind: "expulsar", objective: "Limpe o pátio do depósito", group: "patio", say: [{ who: "Segurança do Cais 2", text: "É o do Vando! Atira!" }] },
      { kind: "interagir", objective: "Revista a guarita perto do portão", target: DEP_GUARITA, prompt: "Revistar a guarita" },
      { kind: "conversa", beats: M8_FOUND },
      { kind: "despistar", objective: "Despiste a polícia", alert: 2 },
      { kind: "ir", objective: "Leve o caderno ao Vando, na Borracharia do Zeca", target: { kind: "contato", id: "vando" }, radius: 3.2, onFoot: true },
      { kind: "conversa", beats: M8_END, with: VAN },
    ],
  },
  {
    id: "recado",
    title: "Recado",
    chapter: CHAPTER_2,
    giver: "zelia",
    reward: 600,
    requires: ["armazem"],
    protect: ["vando"],
    groups: {
      moreira: {
        at: PIER_LAGOA,
        behavior: "parado",
        members: [{ name: MOR, look: MOREIRA, from: { x: 0, z: 2 }, to: { x: 0, z: 2 } }],
      },
      capangas: {
        at: PIER_LAGOA,
        behavior: "armado",
        members: [member(4, -4.5, -1), member(5, 4.5, -1)],
      },
    },
    steps: [
      { kind: "conversa", beats: M9_START, with: ZEL },
      { kind: "ir", objective: "Vá a pé ao píer da Lagoa das Garças", target: PIER_LAGOA, radius: 4, onFoot: true, spawn: ["moreira", "capangas"] },
      { kind: "conversa", beats: M9_TALK, with: MOR },
      // entregou: o Moreira vai embora e os capangas abrem fogo
      { kind: "expulsar", when: "entregou-moreira", objective: "Os capangas do Moreira abriram fogo: derrube os dois", group: "capangas", leave: ["moreira"] },
      { kind: "ir", when: "entregou-moreira", objective: "Conte ao Vando, na Borracharia do Zeca", target: { kind: "contato", id: "vando" }, radius: 3.2, onFoot: true },
      { kind: "conversa", when: "entregou-moreira", beats: M9_END_ENTREGOU, with: VAN },
      // acordo: o Moreira vai embora com os capangas, e o Vando não pode desconfiar
      { kind: "ir", when: "acordo-moreira", objective: "Volte ao Vando como se nada tivesse acontecido", target: { kind: "contato", id: "vando" }, radius: 3.2, onFoot: true, leave: ["moreira", "capangas"] },
      { kind: "conversa", when: "acordo-moreira", beats: M9_END_ACORDO, with: VAN },
    ],
  },
  {
    id: "esconderijo",
    title: "Esconderijo",
    chapter: CHAPTER_2,
    giver: "zelia",
    reward: 300,
    requires: ["recado"],
    protect: [],
    steps: [
      { kind: "conversa", beats: M10_START, with: ZEL },
      { kind: "ir", objective: "Vá ao Sítio do Durval, nos Sítios do Vale", target: SITIO_PORTEIRA, radius: 6 },
      { kind: "interagir", objective: "Abra a casa do sítio", target: SITIO_PORTA, prompt: "Abrir a casa com a chave da Dona Zélia" },
      { kind: "conversa", beats: M10_END },
    ],
  },
];

// ------------------------------------------------------------ conversas (assuntos novos)

/** Assuntos do capítulo 2 nas conversas de cada contato (entram antes do "até mais"). */
export const CH2_TOPICS: Readonly<Record<string, readonly Option[]>> = {
  zelia: [
    {
      text: "A senhora soube do porto?",
      if: ["feito:carga-na-serra", "!_porto"],
      set: ["_porto"],
      then: [
        { who: ZEL, text: "Caminhão roubado na via expressa, lancha tomada no mar. A orla fala de você como falava do Vando quando ele começou." },
        { who: ZEL, text: "E isso não é elogio.", g: "nao" },
      ],
    },
    {
      text: "E o sítio do Durval?",
      if: ["feito:esconderijo", "!_sitio"],
      set: ["_sitio"],
      then: [{ who: ZEL, text: "Cuida da rede, que foi ele que trouxe do Nordeste. E não leva ninguém lá. Ninguém." }],
    },
  ],
  cacao: [
    {
      text: "E a lancha do Seu Didi?",
      if: ["feito:mare-cheia", "!_didi"],
      set: ["_didi"],
      then: [{ who: CAC, text: "Os pescadores acharam boiando de manhã. O Seu Didi acha que foi a maré. Deixa ele achar." }],
    },
  ],
  vando: [
    {
      text: "E o Moreira?",
      if: ["feito:recado", "!_moreira"],
      set: ["_moreira"],
      then: [
        {
          if: "entregou-moreira",
          then: [{ who: VAN, text: "Escondido feito rato. Graças a você, eu sei em qual buraco." }],
          else: [{ who: VAN, text: "Ninguém viu. Ninguém ouviu. Do jeito que eu gosto." }],
        },
      ],
    },
    {
      text: "O que tem depois do porto?",
      if: ["feito:armazem", "!_depois"],
      set: ["_depois"],
      then: [{ who: VAN, text: "O dinheiro do porto tem que ir pra algum lugar. E dinheiro gosta de banco." }],
    },
  ],
};
