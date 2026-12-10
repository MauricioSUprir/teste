/**
 * Capítulo 1, "Dívida" (roteiro em docs/design/roteiro-crime.md, aprovado em
 * 04/12/2026). Pessoas, turmas e lugares são fictícios. As falas não usam o
 * nome do protagonista nem palavras que marquem o gênero: o protagonista
 * ainda não foi escolhido pelo proprietário.
 *
 * v0.14.0: a história passa a ser baseada em crime. O protagonista volta ao
 * bairro devendo R$ 40 mil ao Vando Tubarão e paga trabalhando para ele:
 * cobra a taxa da orla, rouba carro para o desmanche, leva uma mochila ao
 * morro, resolve quem não quer pagar e faz o primeiro assalto. A Dona Zélia
 * vira a conselheira; o Cação, o parceiro (e rival) de trabalho.
 */
import type { Look } from "../characters/looks";
import { type Beat, PLAYER } from "./dialogue";
import type { ContactDef, MissionDef, TargetRef } from "./missions";

export const CHAPTER_1 = "Capítulo 1: Dívida";

const KIOSK = "Quiosque Onda Verde";
const IVONE_KIOSK = "Quiosque Pôr do Sol";
const PE_NA_AREIA = { kind: "lugar", place: "bar", name: "Boteco Pé na Areia" } as const;
const SAIDEIRA = { kind: "lugar", place: "bar", name: "Boteco Saideira" } as const;
const LANCHES = { kind: "lugar", place: "lanchonete", name: "Lanches do Calçadão" } as const;
const MERCADO = { kind: "lugar", place: "mercado", name: "Mercado Sol Nascente" } as const;
const PADARIA_MORRO = { kind: "lugar", place: "padaria", name: "Padaria Flor do Morro" } as const;
/** Borracharia da estrada, no Distrito Industrial: fachada do desmanche do Vando. */
const BORRACHARIA = "Borracharia do Zeca";
/** Debaixo do telhado da borracharia, onde o carro entra. */
const BOR_DENTRO: TargetRef = { kind: "lote", name: BORRACHARIA, dx: 1.5, dz: -6 };
/** Ivone, ao lado do balcão do quiosque dela. */
const AT_IVONE: TargetRef = { kind: "quiosque", name: IVONE_KIOSK, dx: 0, dz: 0 };
const IVONE_FRONT: TargetRef = { kind: "quiosque", name: IVONE_KIOSK, dx: -1.2, dz: 5 };
/** Entrada do Morro do Sabiá, a do meio (a rua que sobe da avenida). */
const MORRO_ENTRADA: TargetRef = { kind: "ponto", x: -310, z: 198 };
/** Laje do Bigode, no alto do Morro do Sabiá (Rua da Mangueira, no fim da ladeira). */
const LAJE_BIGODE: TargetRef = { kind: "ponto", x: -446, z: 222 };

// ------------------------------------------------------------ aparências

const ZELIA: Look = {
  body: "f",
  skin: 4,
  hair: "Hair_Buns",
  hairColor: 4,
  beard: false,
  top: "camiseta",
  bottom: "calca",
  shoes: true,
  topColor: [0.0, 0.62, 0.66],
  bottomColor: [0.84, 0.82, 0.76],
  shoeColor: [0.95, 0.95, 0.94],
  height: 0.94,
  build: "medio",
  acc: [{ kind: "oculos", color: [0.4, 0.24, 0.12] }],
};

const ANIBAL: Look = {
  body: "m",
  skin: 1,
  hair: null,
  hairColor: 4,
  beard: true,
  top: "regata",
  bottom: "bermuda",
  shoes: true,
  topColor: [0.92, 0.92, 0.9],
  bottomColor: [0.55, 0.5, 0.4],
  shoeColor: [0.06, 0.06, 0.07],
  height: 0.97,
  build: "gordo",
};

/** O Cação usa sempre a regata vermelha: é por ela que o jogador o reconhece. */
export const CACAO: Look = {
  body: "m",
  skin: 3,
  hair: "Hair_Buzzed",
  hairColor: 5,
  beard: false,
  top: "regata",
  bottom: "bermuda",
  shoes: true,
  topColor: [0.78, 0.1, 0.1],
  bottomColor: [0.07, 0.07, 0.08],
  shoeColor: [0.95, 0.95, 0.94],
  height: 0.95,
  acc: [{ kind: "corrente", color: [0.78, 0.78, 0.8] }],
};

/** O Vando: camisa branca de manga comprida, calça escura, sempre arrumado. */
export const VANDO: Look = {
  body: "m",
  skin: 2,
  hair: "Hair_SimpleParted",
  hairColor: 0,
  beard: true,
  top: "manga-longa",
  bottom: "calca",
  shoes: true,
  topColor: [0.95, 0.95, 0.93],
  bottomColor: [0.07, 0.07, 0.08],
  shoeColor: [0.06, 0.06, 0.07],
  height: 1.0,
  build: "medio",
  acc: [
    { kind: "corrente", color: [0.88, 0.7, 0.26] },
    { kind: "oculos-sol", color: [0.05, 0.05, 0.06] },
  ],
};

const TONINHO: Look = {
  body: "m",
  skin: 1,
  hair: null,
  hairColor: 4,
  beard: true,
  top: "camiseta",
  bottom: "bermuda",
  shoes: true,
  topColor: [0.92, 0.78, 0.3],
  bottomColor: [0.3, 0.32, 0.34],
  shoeColor: [0.5, 0.5, 0.52],
  height: 0.93,
  build: "gordo",
  // "sai do boteco enxugando as mãos no avental"
  layers: [{ kind: "avental", color: [0.95, 0.95, 0.93] }],
};

const IVONE: Look = {
  body: "f",
  skin: 3,
  hair: "Hair_Long",
  hairColor: 2,
  beard: false,
  top: "regata",
  bottom: "bermuda",
  shoes: true,
  topColor: [0.95, 0.45, 0.2],
  bottomColor: [0.84, 0.82, 0.76],
  shoeColor: [0.95, 0.95, 0.94],
  height: 0.92,
  build: "medio",
  layers: [{ kind: "avental", color: [0.95, 0.95, 0.93] }],
};

const BIGODE: Look = {
  body: "m",
  skin: 4,
  hair: "Hair_Buzzed",
  hairColor: 0,
  beard: true,
  top: "camiseta",
  bottom: "bermuda",
  shoes: true,
  topColor: [0.08, 0.09, 0.1],
  bottomColor: [0.16, 0.24, 0.42],
  shoeColor: [0.95, 0.95, 0.94],
  height: 1.02,
  acc: [{ kind: "bone-reto", color: [0.08, 0.09, 0.1] }],
};

const ZEL = "Dona Zélia";
const ANI = "Seu Aníbal";
const CAC = "Cação";
const VAN = "Vando";
const TON = "Seu Toninho";
const IVO = "Dona Ivone";
const BIG = "Bigode";

// ------------------------------------------------------------ abertura

/** Momentos da abertura da história (o jogo escolhe a câmera de cada um). */
export type PrologueShot = "mar" | "serra" | "centro" | "morro" | "quiosque" | "chegada";

/**
 * Abertura da história, num jogo novo: a câmera sobrevoa a cidade enquanto o
 * texto conta onde e por que a história começa. Dá para pular.
 */
export const PROLOGUE: readonly { shot: PrologueShot; text: string }[] = [
  { shot: "mar", text: "Toda cidade tem um lado que não aparece no cartão-postal." },
  { shot: "serra", text: "Este é o bairro da orla. A estrada sobe a serra, o centro antigo dorme cedo e o morro vê tudo lá de cima." },
  { shot: "centro", text: "Quem manda aqui é o Vando Tubarão. Taxa de quiosque, de boteco, de mototáxi; carro roubado que some no desmanche. Tudo passa por ele." },
  { shot: "morro", text: "Faz um ano, um serviço deu errado longe daqui. A carga sumiu, e a conta ficou no seu nome: quarenta mil reais." },
  { shot: "quiosque", text: "O Vando comprou essa dívida por uma ninharia. Agora quer o dinheiro de volta, ou quer o seu trabalho." },
  { shot: "chegada", text: "Você volta ao bairro sem dinheiro e sem saída. Antes de bater na porta do Vando, uma pessoa ainda pode te ouvir: a Dona Zélia, do Quiosque Onda Verde." },
];

// ------------------------------------------------------------ conversas soltas

/** Com a Dona Zélia, sem missão para dar: assuntos que mudam com a história. */
const ZELIA_TALK: readonly Beat[] = [
  {
    if: "quebrou-quiosque",
    then: [{ who: ZEL, text: "Ah. É você.", g: "nao" }],
    else: [
      {
        if: "feito:primeiro-assalto",
        then: [{ who: ZEL, text: "Soube do mercado. A orla inteira soube. Senta aí, que eu não vou fingir que não sei." }],
        else: [{ who: ZEL, text: "Oi! Senta aqui na sombra um pouco. Quer um coco?" }],
      },
    ],
  },
  {
    loop: true,
    choose: [
      {
        text: "Como anda o bairro?",
        if: "!_bairro",
        set: ["_bairro"],
        then: [
          {
            if: "feito:primeiro-assalto",
            then: [
              { who: ZEL, text: "Assustado. Mercado assaltado em plena luz do dia, e todo mundo sabe quem foi." },
              { who: ZEL, text: "O Vando tá contente. E quando o Vando tá contente, alguém tá pagando a conta.", g: "nao" },
            ],
            else: [
              { who: ZEL, text: "Do mesmo jeito: todo mundo trabalhando, todo mundo pagando a taxa." },
              {
                if: "feito:primeiro-dia",
                then: [{ who: ZEL, text: "A diferença é que agora quem passa cobrando é alguém que eu vi crescer.", g: "nao" }],
                else: [{ who: ZEL, text: "Toda sexta o Cação passa cobrando. Quem não paga amanhece com o ponto quebrado." }],
              },
            ],
          },
        ],
      },
      {
        text: "Me fala do Vando.",
        if: "!_vando",
        set: ["_vando"],
        then: [
          { who: ZEL, text: "O Vando era um moleque magrelo que vendia bala no sinal. Hoje tem borracharia, desmanche e meia delegacia no bolso." },
          { who: ZEL, text: "Ele não esquece nada, nem ninguém. Cuidado com o que você promete pra ele." },
        ],
      },
      {
        text: "Quanto falta da dívida?",
        if: ["feito:primeiro-dia", "!_divida"],
        set: ["_divida"],
        then: [{ who: ZEL, text: "Quem anota é ele, não eu. Mas dívida com o Vando não diminui: muda de forma.", g: "nao" }],
      },
      {
        text: "E a senhora, como está?",
        if: "!_zelia",
        set: ["_zelia"],
        then: [
          {
            if: "quebrou-quiosque",
            then: [{ who: ZEL, text: "Como você acha? A Ivone é minha comadre. Trinta anos de praia, e foi você que quebrou tudo.", g: "nao" }],
            else: [
              {
                if: "avisou-zelia",
                then: [{ who: ZEL, text: "Com sono, que eu durmo pouco. Mas em paz desde que você confiou em mim aquele dia." }],
                else: [
                  { who: ZEL, text: "Com as costas doendo. Quarenta anos vendendo coco nessa areia." },
                  { who: ZEL, text: "Mas daqui eu só saio quando eu quiser. Não vai ser Vando nenhum que vai me tirar.", g: "sim" },
                ],
              },
            ],
          },
        ],
      },
      { text: "Até mais, Dona Zélia.", end: true, then: [{ who: ZEL, text: "Vai com Deus. E pensa antes de fazer as coisas, viu?" }] },
    ],
  },
];

/** Com o Seu Aníbal, na porta do boteco lá no alto da encosta. */
const ANIBAL_TALK: readonly Beat[] = [
  { who: ANI, text: "Opa! Chega mais. Cerveja eu não posso te dar, mas sombra aqui tem de sobra." },
  {
    loop: true,
    choose: [
      {
        text: "Como está o movimento?",
        if: "!_movimento",
        set: ["_movimento"],
        then: [{ who: ANI, text: "Sábado lota. Durante a semana somos eu, o rádio e os mesmos três fregueses de sempre." }],
      },
      {
        text: "O senhor paga a taxa do Vando?",
        if: "!_taxa",
        set: ["_taxa"],
        then: [
          { who: ANI, text: "Pago, como todo mundo. Tenho neto pra criar e boteco pra manter de pé." },
          { if: "feito:primeiro-dia", then: [{ who: ANI, text: "Soube que agora é você que cobra lá embaixo. Não me olha assim: aqui em cima as notícias sobem rápido.", g: "nao" }] },
        ],
      },
      {
        text: "O senhor conhece o Bigode?",
        if: ["feito:entrega-no-morro", "!_bigode"],
        set: ["_bigode"],
        then: [{ who: ANI, text: "O Bigode guarda as coisas do Vando no Morro do Sabiá. Quem sobe com mochila pra laje dele não sobe pra passear." }],
      },
      { text: "Até mais, Seu Aníbal.", end: true, then: [{ who: ANI, text: "Vai na paz. Manda um abraço pra Zélia." }] },
    ],
  },
];

/** Com o Cação, na porta do Pé na Areia, quando não tem serviço. */
const CACAO_TALK: readonly Beat[] = [
  { who: CAC, text: "Fala aí. O Vando mandou ficar de olho em você." },
  {
    loop: true,
    choose: [
      {
        text: "Há quanto tempo você trabalha pro Vando?",
        if: "!_tempo",
        set: ["_tempo"],
        then: [
          { who: CAC, text: "Desde os quinze. Comecei de olheiro na esquina do banco. Hoje cobro a orla inteira." },
          { who: CAC, text: "O Vando é duro, mas paga. Quem trabalha direito sobe." },
        ],
      },
      {
        text: "Você confia em mim?",
        if: "!_confia",
        set: ["_confia"],
        then: [
          {
            if: "avisou-zelia",
            then: [{ who: CAC, text: "Confio desconfiando. A Ivone pagou rápido demais aquele dia…", g: "nao" }],
            else: [{ who: CAC, text: "Confiar é muita palavra. Eu sei onde você dorme, isso basta." }],
          },
        ],
      },
      { text: "Até depois.", end: true, then: [{ who: CAC, text: "Some não, que o Vando pode chamar a qualquer hora." }] },
    ],
  },
];

/** Com o Vando, na borracharia, quando não tem serviço. */
const VANDO_TALK: readonly Beat[] = [
  { who: VAN, text: "Veio trabalhar ou veio conversar? Porque conversa eu não desconto da dívida." },
  {
    loop: true,
    choose: [
      {
        text: "Quanto ainda falta?",
        if: "!_falta",
        set: ["_falta"],
        then: [
          {
            if: "feito:primeiro-assalto",
            then: [{ who: VAN, text: "Menos do que ontem, mais do que você queria. Continua trabalhando." }],
            else: [{ who: VAN, text: "Quarenta mil, menos o que você já fez. Eu anoto tudo nesse caderno, ó.", g: "entrega" }],
          },
        ],
      },
      {
        text: "Por que uma borracharia?",
        if: "!_borracharia",
        set: ["_borracharia"],
        then: [
          { who: VAN, text: "Pneu furado todo mundo tem. Ninguém estranha carro entrando e saindo de borracharia." },
          { who: VAN, text: "O Zeca troca pneu na frente. Lá no fundo, carro vira peça numa noite." },
        ],
      },
      { text: "Já vou.", end: true, then: [{ who: VAN, text: "Vai. E fica por perto." }] },
    ],
  },
];

export const CONTACTS: readonly ContactDef[] = [
  // ao lado do balcão do quiosque, olhando para o calçadão
  {
    id: "zelia",
    name: ZEL,
    look: ZELIA,
    at: { kind: "quiosque", name: KIOSK, dx: 2.3, dz: 2.6 },
    yaw: 0,
    talk: ZELIA_TALK,
  },
  // na porta do boteco, olhando para a rua
  {
    id: "anibal",
    name: ANI,
    look: ANIBAL,
    at: { ...SAIDEIRA, spot: "porta" },
    yaw: "rua",
    talk: ANIBAL_TALK,
  },
  // o ponto do Cação: a porta do Pé na Areia
  {
    id: "cacao",
    name: CAC,
    look: CACAO,
    at: { ...PE_NA_AREIA, spot: "porta" },
    yaw: "rua",
    talk: CACAO_TALK,
  },
  // dentro da borracharia, de lado, olhando para a rua
  {
    id: "vando",
    name: VAN,
    look: VANDO,
    at: { kind: "lote", name: BORRACHARIA, dx: -3.2, dz: -3 },
    yaw: "rua",
    talk: VANDO_TALK,
  },
];

// ------------------------------------------------------------ 1. Primeiro dia

const M1_START: readonly Beat[] = [
  { narr: "Sábado de manhã na orla. O cheiro de coco e protetor solar é o mesmo de anos atrás." },
  { narr: "No Quiosque Onda Verde, a Dona Zélia está de pé desde as cinco da manhã." },
  { who: ZEL, text: "Olha só quem voltou… Eu sabia que um dia você aparecia. Só não sabia que ia ser assim." },
  {
    choose: [
      { text: "A senhora já soube?", then: [{ who: ZEL, text: "Do Vando? A orla inteira soube. Quarenta mil, né? Ele contou pra todo mundo, pra ninguém te emprestar nada.", g: "nao" }] },
      { text: "Vim pedir ajuda.", then: [{ who: ZEL, text: "Ajuda eu dou: café, coco e conselho. Dinheiro desse tamanho eu nunca vi na vida." }] },
    ],
  },
  { who: ZEL, text: "Ontem o Cação passou aqui. Disse que o Vando quer te ver trabalhando, não fugindo." },
  { who: ZEL, text: "Ele tá te esperando na porta do Boteco Pé na Areia. Hoje é dia de cobrar a taxa da orla, e você vai junto." },
  {
    choose: [
      { text: "Cobrar taxa dos vizinhos? Eu não voltei pra isso.", then: [{ who: ZEL, text: "Ninguém volta pra isso. Mas é isso ou ficar devendo pra quem não perdoa dívida.", g: "nao" }] },
      { text: "Quanto tempo eu tenho pra pagar?", then: [{ who: ZEL, text: "Com o Vando não tem prazo escrito. Tem paciência, e a paciência dele é curta." }] },
      { text: "E se eu sumir de novo?", then: [{ who: ZEL, text: "Pra onde? Ele achou você uma vez. Acha de novo." }] },
    ],
  },
  { who: ZEL, text: "Vai lá. E escuta o que eu vou dizer: faz o serviço, mas não vira um deles por dentro.", g: "sim" },
];

const M1_CACAO: readonly Beat[] = [
  { who: CAC, text: "Até que enfim. Achei que ia ter que te buscar em casa." },
  { who: CAC, text: "O esquema é simples: três pontos hoje. O Toninho aqui do boteco, a Ivone do Quiosque Pôr do Sol e o Lanches do Calçadão." },
  { who: CAC, text: "Cada um paga a semana. Você recolhe, e no fim leva tudo pro Vando, na Borracharia do Zeca. É lá na estrada, depois do Cais Velho." },
  {
    choose: [
      { text: "E se alguém não pagar?", then: [{ who: CAC, text: "Aí você descobre do que é feito. Mas hoje ninguém vai negar: todo mundo quer conhecer a cara nova." }] },
      { text: "Por que eu? Você dá conta disso.", then: [{ who: CAC, text: "Porque o Vando mandou. E porque quem cobra fica conhecido. Ele quer que o bairro saiba que agora você trabalha pra ele." }] },
    ],
  },
  { who: CAC, text: "Deixei o meu Sereno na rua de trás do Lanches. A chave tá no contato. Se arranhar, vai pra sua conta." },
  { who: CAC, text: "Começa pelo Toninho. Ó ele saindo aí." },
];

const M1_TONINHO: readonly Beat[] = [
  { narr: "O Seu Toninho sai do boteco enxugando as mãos no avental. Olha para o Cação, depois para você." },
  { who: TON, text: "Bom dia… A semana foi fraca, Cação. Choveu quarta e quinta, ninguém desceu pra praia." },
  { who: CAC, text: "Choveu pra todo mundo, Toninho. A taxa não molha." },
  { who: TON, text: "Eu tenho metade. Juro por Deus. Semana que vem eu completo.", g: "nao" },
  {
    choose: [
      {
        text: "Metade não serve. Paga tudo agora.",
        set: ["apertou-toninho"],
        then: [
          { who: TON, text: "Tá bom, tá bom… Vou tirar do dinheiro da cerveja." },
          { narr: "Ele volta com o dinheiro contado e não olha mais na sua cara." },
          { who: CAC, text: "Isso! Aprendeu rápido.", g: "sim" },
        ],
      },
      {
        text: "Paga a metade. O resto eu explico pro Vando.",
        set: ["aliviou-toninho"],
        then: [
          { who: TON, text: "Deus te pague. Eu não esqueço isso, viu?", g: "sim" },
          { who: CAC, text: "Explica mesmo, porque eu não vou. O Vando não gosta de conta pela metade.", g: "nao" },
        ],
      },
    ],
  },
  { who: CAC, text: "Agora a Ivone, no Pôr do Sol. Aquela ali tem a língua comprida, não liga." },
  { who: CAC, text: "Eu fico aqui. Daqui pra frente, é com você." },
];

const M1_IVONE: readonly Beat[] = [
  { who: IVO, text: "Já sei quem você é. A Zélia falou de você, sabia? Falou bem." },
  { who: IVO, text: "Toma. Tá contado. E fala pro Vando que é a última vez: semana que vem eu não pago mais.", g: "entrega" },
  {
    choose: [
      { text: "Não fala isso, Dona Ivone. Ele não perdoa.", then: [{ who: IVO, text: "Perdoar o quê? Trabalhar? Eu tô com sessenta anos e com medo de moleque. Não dá mais.", g: "nao" }] },
      { text: "Eu só recolho. O resto não é comigo.", then: [{ who: IVO, text: "É, todo mundo diz isso. Até o dia em que é com você." }] },
    ],
  },
];

const M1_VANDO: readonly Beat[] = [
  { narr: "No fundo da borracharia, entre pilhas de pneus, um homem de camisa branca conta notas sem pressa." },
  { who: VAN, text: "Então é essa a cara de quarenta mil reais." },
  { who: VAN, text: "Deixa eu ver o que você trouxe.", g: "entrega" },
  {
    if: "aliviou-toninho",
    then: [{ who: VAN, text: "Tá faltando a metade do Toninho. Você que perdoou, você que paga: vai pra sua conta.", g: "nao" }],
    else: [{ who: VAN, text: "Tudo certinho. O Toninho chorou? Ele sempre chora." }],
  },
  { who: VAN, text: "Vou ser claro, que eu não gosto de repetir. Você me deve quarenta mil. Não tem banco, não tem juiz, não tem prazo no papel." },
  { who: VAN, text: "Tem trabalho. Cada serviço feito direito, eu abato. Cada serviço que der errado, eu somo." },
  {
    choose: [
      { text: "E quando eu terminar de pagar?", then: [{ who: VAN, text: "Aí você escolhe: vai embora, ou fica e ganha dinheiro de verdade. Quase todo mundo fica." }] },
      { text: "Eu pago. Mas não mexo com quem não deve.", set: ["disse-limite"], then: [{ who: VAN, text: "No meu bairro todo mundo deve alguma coisa. Você vai aprender.", g: "nao" }] },
      { text: "Como eu sei que o senhor não vai me enganar?", then: [{ who: VAN, text: "Não sabe. Mas sabe o que acontece com quem me engana. É um bom começo." }] },
    ],
  },
  { who: VAN, text: "Toma. Isso é seu, pelo dia. O resto do que você cobrou já foi pra conta.", g: "entrega" },
  { who: VAN, text: "Volta aqui quando quiser trabalhar. Serviço não falta." },
];

// ------------------------------------------------------------ 2. Desmanche

const M2_START: readonly Beat[] = [
  { narr: "Na frente da borracharia, o Zeca troca um pneu. Lá no fundo, uma lona cobre o que sobrou de um carro." },
  { who: VAN, text: "Tenho uma encomenda. Um Sereno azul, parado perto da Padaria Flor do Morro, no pé do Morro do Sabiá." },
  { who: VAN, text: "É de um sujeito que me deve e acha que eu esqueci. Eu não esqueço." },
  { who: VAN, text: "Você pega o carro e traz pra cá. Aqui dentro, ó, debaixo do telhado." },
  {
    choose: [
      { text: "E o alarme?", then: [{ who: VAN, text: "Vai tocar. Carro bom tem alarme. A polícia vem, você some com ela, e só depois aparece aqui." }] },
      { text: "Por que eu? O senhor tem gente pra isso.", then: [{ who: VAN, text: "Tenho. E agora tenho você, que me deve. Gente que deve trabalha melhor." }] },
    ],
  },
  { who: VAN, text: "Uma regra só: polícia atrás de você não entra na minha borracharia. Nem pense nisso.", g: "nao" },
];

const M2_END: readonly Beat[] = [
  { who: VAN, text: "Olha só. Inteirinho, e sem polícia na cola. Gosto assim.", g: "sim" },
  { who: VAN, text: "Até amanhã cedo esse carro vira roda, motor e banco. A placa vai pro fundo da lagoa." },
  {
    choose: [
      {
        text: "E o dono do carro?",
        set: ["sabe-do-brandao"],
        then: [{ who: VAN, text: "O dono vai na delegacia, registra queixa, e o Inspetor Brandão engaveta. Cada um faz a sua parte." }],
      },
      { text: "Quanto isso abate da dívida?", then: [{ who: VAN, text: "O suficiente pra você voltar amanhã. Nem um real a mais." }] },
    ],
  },
  { who: VAN, text: "Toma a sua parte. E não some.", g: "entrega" },
];

// ------------------------------------------------------------ 3. Entrega no morro

const M3_START: readonly Beat[] = [
  { narr: "No fundo da borracharia, o Vando fecha uma mochila preta e passa um cadeado no zíper." },
  { who: VAN, text: "Agora um serviço de confiança. Essa mochila tem que chegar na mão do Bigode, lá no alto do Morro do Sabiá." },
  { who: VAN, text: "Não abre, não pergunta e não perde. Vai na Faísca, a moto do Zeca. Sobe o morro e procura a laje dele, na Rua da Mangueira." },
  {
    choose: [
      { text: "O que tem na mochila?", then: [{ who: VAN, text: "Tem o que não é da sua conta. Eu disse pra não perguntar, e você perguntou. Primeira e última vez.", g: "nao" }] },
      { text: "E se a polícia me parar?", then: [{ who: VAN, text: "Não para. E se parar, você corre. Moto passa onde viatura não passa." }] },
    ],
  },
  { who: VAN, text: "Vai logo. O Bigode não gosta de esperar." },
];

const M3_END: readonly Beat[] = [
  { who: BIG, text: "Então foi você que trouxe a polícia até a porta do morro? Que estreia." },
  { who: BIG, text: "Passa a mochila. Devagar.", g: "entrega" },
  {
    choose: [
      { text: "Tá tudo aí. Não abri.", then: [{ who: BIG, text: "Eu sei. Se tivesse aberto, eu sabia antes de você chegar." }] },
      { text: "Da próxima vez, avisa que tem blitz.", then: [{ who: BIG, text: "Blitz não marca hora. Quem sobe aqui tem que saber correr. E você soube.", g: "sim" }] },
    ],
  },
  { who: BIG, text: "Fala pro Vando que chegou. E desce pelo beco, que a viatura ainda tá rodando lá embaixo." },
];

// ------------------------------------------------------------ 4. Taxa de proteção

const M4_START: readonly Beat[] = [
  { narr: "Fim de tarde no Pé na Areia. O Cação conta dinheiro em cima de uma caixa de cerveja." },
  { who: CAC, text: "Deu problema. A Ivone, do Pôr do Sol, mandou dizer que não paga mais. Que prefere fechar o quiosque." },
  { who: CAC, text: "O Vando quer exemplo. Se a Ivone não paga, amanhã a orla inteira para de pagar." },
  { who: CAC, text: "Hoje é você que resolve. Do jeito que achar melhor, contanto que resolva." },
  {
    choose: [
      { text: "Deixa comigo.", then: [{ who: CAC, text: "É assim que eu gosto." }] },
      { text: "E se eu não quiser?", then: [{ who: CAC, text: "Aí o Vando manda outro, e o outro não vai conversar. Pensa na Ivone.", g: "nao" }] },
    ],
  },
];

const M4_IVONE: readonly Beat[] = [
  { who: IVO, text: "Já sei por que você veio. Pode falar pro Vando: acabou. Eu não pago mais.", g: "nao" },
  { who: IVO, text: "Trinta anos nessa praia. Paguei ponto, paguei imposto, paguei a ele. Não sobra nem pro remédio do meu marido." },
  {
    choose: [
      {
        text: "[Quebrar o quiosque]",
        quiet: true,
        set: ["quebrou-quiosque"],
        then: [
          { who: IVO, text: "Não! Pelo amor de Deus, isso aqui é tudo que eu tenho!" },
          { effect: { leave: { group: "ivone", count: 1 } } },
        ],
      },
      {
        text: "[Pagar a taxa dela: R$ 300]",
        quiet: true,
        if: "$300",
        set: ["pagou-por-ivone"],
        effect: { money: -300 },
        then: [
          { who: IVO, text: "O que você tá fazendo? Guarda esse dinheiro!", g: "nao" },
          { who: IVO, text: "Eu não pedi isso. Mas… Deus te abençoe. Não vou esquecer." },
        ],
      },
      {
        text: "Espera aqui. Vou falar com a Dona Zélia.",
        set: ["avisou-zelia"],
        then: [{ who: IVO, text: "A Zélia? Tá bom. Mas vai rápido, que o Cação não demora a aparecer." }],
      },
    ],
  },
];

const M4_ZELIA: readonly Beat[] = [
  { who: ZEL, text: "A Ivone? Ai, meu Deus. Fez bem de vir aqui antes de fazer besteira." },
  { who: ZEL, text: "Escuta. Eu pago a taxa dela essa semana. Você entrega pro Cação e diz que foi ela que pagou." },
  { who: ZEL, text: "E eu converso com a Ivone. Ela paga um pouco por vez, mas paga. Ninguém precisa sair machucado." },
  {
    choose: [
      { text: "A senhora vai pagar por ela?", then: [{ who: ZEL, text: "Vou. Porque amanhã pode ser eu, e eu sei que a Ivone faria o mesmo por mim." }] },
      { text: "E se o Vando descobrir?", then: [{ who: ZEL, text: "Aí a mentira é minha, não sua. Mas toma cuidado: a partir de hoje, você tem um segredo com o Vando.", g: "nao" }] },
    ],
  },
  { who: ZEL, text: "Toma o dinheiro. Vai.", g: "entrega" },
];

const M4_END: readonly Beat[] = [
  {
    if: "quebrou-quiosque",
    then: [
      { who: CAC, text: "Ouvi a gritaria daqui. Quiosque no chão, polícia rodando… Assim o Vando gosta.", g: "sim" },
      { who: CAC, text: "Agora a orla inteira sabe que com você não tem conversa." },
    ],
    else: [
      {
        if: "pagou-por-ivone",
        then: [
          { who: CAC, text: "A Ivone pagou? Assim, do nada?" },
          { who: CAC, text: "Hum. Dinheiro é dinheiro. Mas se eu descobrir que saiu do seu bolso, o Vando fica sabendo.", g: "nao" },
        ],
        else: [
          { who: CAC, text: "A Ivone pagou tudo? Achei que ela ia dar trabalho." },
          { who: CAC, text: "Engraçado: essas notas tão com cheiro de coco… Deixa pra lá." },
        ],
      },
    ],
  },
  { who: CAC, text: "Toma a sua parte. E se prepara: amanhã tem coisa grande. O Vando quer o caixa do Mercado Sol Nascente.", g: "entrega" },
];

// ------------------------------------------------------------ 5. Primeiro assalto

const M5_START: readonly Beat[] = [
  { narr: "Dia seguinte. O Cação espera na porta do Pé na Areia, agitado, olhando o relógio." },
  { who: CAC, text: "Hoje é o grande dia. O Mercado Sol Nascente junta o dinheiro da semana inteira no caixa, e ninguém leva pro banco antes de segunda." },
  {
    if: "aliviou-toninho",
    then: [{ who: CAC, text: "O Toninho mandou um recado, acredita? A viatura da esquina do mercado sai pro almoço ao meio-dia. Parece que ele gosta de você." }],
  },
  { who: CAC, text: "O esquema: eu fico na rua, vigiando. Você entra, saca a pistola e aponta pro caixa até ele entregar o dinheiro." },
  { who: CAC, text: "Ninguém se machuca. Ninguém, entendeu? Assalto com morto vira outra coisa, e o Vando não quer essa dor de cabeça.", g: "nao" },
  { who: CAC, text: "Deixei um Trilha na rua do mercado. Pega o dinheiro, sobe no carro, some com a polícia e leva tudo pro Vando." },
  {
    choose: [
      { text: "Entendi. Vamos.", then: [{ who: CAC, text: "Isso. Respira fundo e não treme." }] },
      { text: "E se o caixa reagir?", then: [{ who: CAC, text: "Caixa de mercado ganha salário mínimo. Ninguém morre por salário mínimo." }] },
      { text: "Isso já é demais pra mim.", set: ["hesitou-assalto"], then: [{ who: CAC, text: "Demais é dever quarenta mil pro Vando. Vamos.", g: "nao" }] },
    ],
  },
];

const M5_END: readonly Beat[] = [
  { narr: "O Trilha entra na borracharia. O Zeca puxa a lona por cima antes de o motor esfriar." },
  { who: VAN, text: "Olha quem chegou. O mercado inteiro tá falando de você. A rádio da orla também." },
  { who: VAN, text: "Deixa eu ver o que veio.", g: "entrega" },
  { who: VAN, text: "Bom serviço. Sem morto, sem polícia na porta. Do jeito que eu pedi." },
  { if: "hesitou-assalto", then: [{ who: VAN, text: "O Cação disse que você tremeu antes de entrar. Tremer é normal. Desistir é que não é." }] },
  { who: VAN, text: "Vou te contar uma coisa, porque agora você é da casa: tem gente no Cais Velho crescendo o olho no meu porto. Os do Cais." },
  { who: VAN, text: "Semana que vem a gente conversa sobre eles. Até lá, descansa." },
  {
    choose: [
      { text: "Quanto falta da dívida?", then: [{ who: VAN, text: "Menos do que ontem. Mais do que você gostaria. Continua assim e um dia você para de perguntar." }] },
      { text: "Eu não sou da casa. Só tô pagando o que devo.", set: ["negou-o-vando"], then: [{ who: VAN, text: "Todo mundo diz isso no começo. Eu também dizia.", g: "nao" }] },
      {
        text: "Os do Cais? Quem são?",
        set: ["sabe-dos-do-cais"],
        then: [{ who: VAN, text: "Contrabando pelo porto. O chefe é um tal de Moreira, ex-estivador. Grande, teimoso e perigoso." }],
      },
    ],
  },
  { who: VAN, text: "Toma. A sua parte do mercado.", g: "entrega" },
];

// ------------------------------------------------------------ missões

export const MISSIONS: readonly MissionDef[] = [
  {
    id: "primeiro-dia",
    title: "Primeiro dia",
    chapter: CHAPTER_1,
    giver: "zelia",
    reward: 200,
    requires: [],
    protect: ["zelia", "cacao", "vando"],
    groups: {
      toninho: {
        at: { ...PE_NA_AREIA, spot: "porta" },
        behavior: "parado",
        members: [{ name: TON, look: TONINHO, from: { x: 0, z: 0 }, to: { x: 0, z: 0 } }],
      },
      ivone: {
        at: AT_IVONE,
        behavior: "parado",
        members: [{ name: IVO, look: IVONE, from: { x: -2.3, z: 2.6 }, to: { x: -2.3, z: 2.6 } }],
      },
    },
    vehicles: {
      sereno: { name: "o Sereno do Cação", spec: "sereno", color: [0.62, 0.06, 0.06], near: { ...LANCHES, spot: "rua" } },
    },
    steps: [
      { kind: "conversa", beats: M1_START },
      { kind: "ir", objective: "Encontre o Cação na porta do Boteco Pé na Areia", target: { kind: "contato", id: "cacao" }, radius: 3.2, onFoot: true },
      { kind: "conversa", spawn: ["toninho", "sereno"], beats: M1_CACAO, with: CAC },
      { kind: "conversa", beats: M1_TONINHO, with: TON },
      { kind: "ir", objective: "Cobre a Dona Ivone, no Quiosque Pôr do Sol", target: IVONE_FRONT, radius: 3.5, onFoot: true, spawn: ["ivone"], leave: ["toninho"] },
      { kind: "conversa", beats: M1_IVONE, with: IVO },
      {
        kind: "interagir",
        objective: "Recolha a taxa no balcão do Lanches do Calçadão",
        target: { ...LANCHES, spot: "balcao" },
        prompt: "Recolher a taxa do Lanches do Calçadão",
      },
      {
        kind: "entrar",
        objective: "Pegue o Sereno do Cação, estacionado na rua de trás do Lanches",
        vehicle: "sereno",
        say: [{ who: "Atendente", text: "Tá tudo aí no envelope. O patrão mandou dizer que semana que vem tá difícil." }],
      },
      { kind: "ir", objective: "Leve o dinheiro ao Vando, na Borracharia do Zeca", target: { kind: "contato", id: "vando" }, radius: 3.2, onFoot: true },
      { kind: "conversa", beats: M1_VANDO, with: VAN },
    ],
  },
  {
    id: "desmanche",
    title: "Desmanche",
    chapter: CHAPTER_1,
    giver: "vando",
    reward: 500,
    requires: ["primeiro-dia"],
    protect: ["vando"],
    vehicles: {
      alvo: { name: "o Sereno azul", spec: "sereno", color: [0.12, 0.26, 0.62], near: { ...PADARIA_MORRO, spot: "rua" } },
    },
    scrap: ["alvo"],
    steps: [
      { kind: "conversa", spawn: ["alvo"], beats: M2_START, with: VAN },
      { kind: "entrar", objective: "Roube o Sereno azul, perto da Padaria Flor do Morro", vehicle: "alvo" },
      {
        kind: "levar",
        objective: "Leve o Sereno para dentro da Borracharia do Zeca",
        vehicle: "alvo",
        target: BOR_DENTRO,
        radius: 4,
        clean: true,
        alert: 1,
        say: [{ who: PLAYER, text: "O alarme disparou! Tenho que sumir com essa polícia antes de ir pro Vando." }],
      },
      { kind: "sair", objective: "Desça do carro" },
      { kind: "conversa", beats: M2_END, with: VAN },
    ],
  },
  {
    id: "entrega-no-morro",
    title: "Entrega no morro",
    chapter: CHAPTER_1,
    giver: "vando",
    reward: 350,
    requires: ["desmanche"],
    protect: ["vando"],
    groups: {
      bigode: {
        at: LAJE_BIGODE,
        behavior: "parado",
        members: [{ name: BIG, look: BIGODE, from: { x: 0, z: 0 }, to: { x: 0, z: 0 } }],
      },
    },
    vehicles: {
      faisca: { name: "a Faísca do Zeca", spec: "faisca", color: [0.95, 0.75, 0.1], near: { kind: "lote", name: BORRACHARIA, dx: 2.8, dz: -3 }, exact: { yaw: 0 } },
    },
    steps: [
      { kind: "conversa", spawn: ["faisca"], beats: M3_START, with: VAN },
      { kind: "entrar", objective: "Suba na Faísca, a moto do Zeca", vehicle: "faisca" },
      { kind: "ir", objective: "Leve a mochila ao Morro do Sabiá", target: MORRO_ENTRADA, radius: 14 },
      {
        kind: "despistar",
        objective: "Blitz na entrada do morro: fuja e despiste a polícia",
        alert: 2,
        say: [{ who: PLAYER, text: "Blitz na entrada do morro! Sujou!" }],
      },
      { kind: "ir", objective: "Entregue a mochila ao Bigode, no alto do morro (Rua da Mangueira)", target: LAJE_BIGODE, radius: 3.5, onFoot: true, spawn: ["bigode"] },
      { kind: "conversa", beats: M3_END, with: BIG },
    ],
  },
  {
    id: "taxa-de-protecao",
    title: "Taxa de proteção",
    chapter: CHAPTER_1,
    giver: "cacao",
    reward: 300,
    requires: ["entrega-no-morro"],
    protect: ["cacao", "zelia"],
    groups: {
      ivone: {
        at: AT_IVONE,
        behavior: "parado",
        members: [{ name: IVO, look: IVONE, from: { x: -2.3, z: 2.6 }, to: { x: -2.3, z: 2.6 } }],
      },
    },
    steps: [
      { kind: "conversa", beats: M4_START, with: CAC },
      { kind: "ir", objective: "Vá ao Quiosque Pôr do Sol falar com a Dona Ivone", target: IVONE_FRONT, radius: 3.5, onFoot: true, spawn: ["ivone"] },
      { kind: "conversa", beats: M4_IVONE, with: IVO },
      // escolha 1: quebrar o quiosque (alguém chama a polícia)
      { kind: "interagir", when: "quebrou-quiosque", objective: "Quebre o balcão do quiosque", target: { kind: "quiosque", name: IVONE_KIOSK, dx: 0, dz: 2.2 }, prompt: "Quebrar o quiosque da Dona Ivone" },
      {
        kind: "despistar",
        when: "quebrou-quiosque",
        objective: "Alguém chamou a polícia: despiste",
        alert: 1,
        say: [{ who: "Banhista", text: "Quebraram o quiosque da Ivone! Chama a polícia!" }],
      },
      // escolha 3: avisar a Zélia (ela paga a taxa e conversa com a Ivone)
      { kind: "ir", when: "avisou-zelia", objective: "Fale com a Dona Zélia, no Quiosque Onda Verde", target: { kind: "contato", id: "zelia" }, radius: 3.2, onFoot: true },
      { kind: "conversa", when: "avisou-zelia", beats: M4_ZELIA, with: ZEL },
      { kind: "ir", objective: "Volte ao Cação, na porta do Pé na Areia", target: { kind: "contato", id: "cacao" }, radius: 3.2, onFoot: true },
      { kind: "conversa", beats: M4_END, with: CAC },
    ],
  },
  {
    id: "primeiro-assalto",
    title: "Primeiro assalto",
    chapter: CHAPTER_1,
    giver: "cacao",
    reward: 700,
    requires: ["taxa-de-protecao"],
    protect: ["vando"],
    groups: {
      cacao: {
        at: { ...MERCADO, spot: "rua" },
        behavior: "parado",
        replaces: "cacao",
        members: [{ name: CAC, look: CACAO, from: { x: 0, z: 0 }, to: { x: 0, z: 0 } }],
      },
    },
    vehicles: {
      fuga: { name: "o Trilha da fuga", spec: "trilha", color: [0.22, 0.23, 0.25], near: { ...MERCADO, spot: "rua" } },
    },
    steps: [
      { kind: "conversa", beats: M5_START, with: CAC },
      { kind: "ir", objective: "Vá ao Mercado Sol Nascente", target: { ...MERCADO, spot: "porta" }, radius: 3.5, onFoot: true, spawn: ["cacao", "fuga"] },
      {
        kind: "assaltar",
        objective: "Assalte o caixa: saque a pistola e mantenha a mira no atendente",
        target: { ...MERCADO, spot: "balcao" },
        say: [{ who: CAC, text: "Vai, vai! Eu tô de olho na rua." }],
      },
      // o Toninho não esqueceu o dia da cobrança: chama a polícia na fuga
      {
        kind: "entrar",
        when: "apertou-toninho",
        objective: "Corra para o Trilha da fuga",
        vehicle: "fuga",
        alert: 3,
        leave: ["cacao"],
        say: [
          { who: CAC, text: "Sujou! O Toninho viu a gente e ligou pra polícia. Ele não esqueceu aquele dia!" },
          { who: CAC, text: "Corre pro carro! Eu sumo a pé." },
        ],
      },
      { kind: "entrar", when: "!apertou-toninho", objective: "Corra para o Trilha da fuga", vehicle: "fuga", leave: ["cacao"], say: [{ who: CAC, text: "Corre pro carro! Eu sumo a pé." }] },
      { kind: "despistar", objective: "Despiste a polícia" },
      { kind: "levar", objective: "Leve o dinheiro ao Vando: entre com o Trilha na Borracharia do Zeca", vehicle: "fuga", target: BOR_DENTRO, radius: 4, clean: true },
      { kind: "sair", objective: "Desça do carro" },
      { kind: "conversa", beats: M5_END, with: VAN },
    ],
  },
];
