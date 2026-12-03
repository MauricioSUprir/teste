/**
 * Capítulo 1, "Maré Alta" (roteiro em docs/design/historia.md). Pessoas,
 * turmas e lugares são fictícios. As falas não usam o nome do protagonista
 * nem palavras que marquem o gênero dele: o protagonista ainda não foi
 * escolhido pelo proprietário.
 */
import type { Look } from "../characters/looks";
import type { ContactDef, MissionDef, TargetRef } from "./missions";

export const CHAPTER_1 = "Capítulo 1: Maré Alta";

const KIOSK = "Quiosque Onda Verde";
const AT_KIOSK: TargetRef = { kind: "quiosque", name: KIOSK, dx: 0, dz: 0 };
const BANK = { kind: "lugar", place: "banco", name: "Banco Maré Alta", row: 0 } as const;
const BAR = { kind: "lugar", place: "bar", name: "Boteco Saideira" } as const;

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
};

/** O Cação usa sempre a regata vermelha: é por ela que o jogador o reconhece. */
const CACAO: Look = {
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
};

const TUBARAO_1: Look = {
  body: "m",
  skin: 5,
  hair: null,
  hairColor: 5,
  beard: true,
  top: "regata",
  bottom: "calca",
  shoes: true,
  topColor: [0.08, 0.09, 0.1],
  bottomColor: [0.16, 0.24, 0.42],
  shoeColor: [0.06, 0.06, 0.07],
  height: 1.0,
};

const TUBARAO_2: Look = {
  body: "m",
  skin: 1,
  hair: "Hair_Buzzed",
  hairColor: 0,
  beard: false,
  top: "camiseta",
  bottom: "bermuda",
  shoes: true,
  topColor: [0.08, 0.09, 0.1],
  bottomColor: [0.3, 0.32, 0.34],
  shoeColor: [0.7, 0.15, 0.12],
  height: 1.01,
};

export const CONTACTS: readonly ContactDef[] = [
  // ao lado do balcão do quiosque, olhando para o calçadão
  {
    id: "zelia",
    name: "Dona Zélia",
    look: ZELIA,
    at: { kind: "quiosque", name: KIOSK, dx: 2.3, dz: 2.6 },
    yaw: 0,
    idle: [
      { who: "Dona Zélia", text: "O coco tá geladinho. Quer um? Pra você é preço de amigo: sete reais." },
      { who: "Dona Zélia", text: "Desde que você voltou, os Tubarões andam mais longe daqui. Continua assim." },
      { who: "Dona Zélia", text: "Vai lá aproveitar a praia. Quando tiver serviço, eu chamo." },
    ],
  },
  // na porta do boteco, olhando para a rua
  {
    id: "anibal",
    name: "Seu Aníbal",
    look: ANIBAL,
    at: { ...BAR, spot: "porta" },
    yaw: "rua",
    idle: [
      { who: "Seu Aníbal", text: "Aqui no alto a vista é a melhor da cidade. A cerveja também, agora que tem gelo." },
      { who: "Seu Aníbal", text: "Manda um abraço pra Zélia. Diz que o coco chegou inteirinho." },
    ],
  },
];

export const MISSIONS: readonly MissionDef[] = [
  {
    id: "primeiro-dia",
    title: "Primeiro dia",
    chapter: CHAPTER_1,
    giver: "zelia",
    reward: 100,
    requires: [],
    protect: ["zelia"],
    groups: {
      olheiro: {
        at: { ...BANK, spot: "rua" },
        behavior: "fugir",
        members: [{ name: "Cação", look: CACAO, from: { x: 7, z: 0.5 }, to: { x: 7, z: 0.5 } }],
      },
    },
    steps: [
      {
        kind: "conversa",
        lines: [
          { who: "Dona Zélia", text: "Olha só quem voltou! Achei que tinha esquecido o caminho da praia." },
          { who: "Você", text: "Voltei sem um tostão, Dona Zélia. Tem algum serviço aí?" },
          { who: "Dona Zélia", text: "Pra você sempre tem. Começa por aqui: esse envelope é o dinheiro da semana." },
          { who: "Dona Zélia", text: "Leva no Banco Maré Alta, ali na avenida, e deposita na minha conta." },
          { who: "Dona Zélia", text: "De tarde os Tubarões passam cobrando a tal taxa. Dinheiro no quiosque é dinheiro deles." },
        ],
      },
      { kind: "ir", objective: "Leve o envelope ao Banco Maré Alta", target: { ...BANK, spot: "porta" }, radius: 3.5, onFoot: true },
      { kind: "interagir", objective: "Deposite o envelope no caixa do banco", target: { ...BANK, spot: "balcao" }, prompt: "Depositar o envelope da Dona Zélia" },
      {
        kind: "ir",
        objective: "Saia do banco",
        target: { ...BANK, spot: "rua" },
        radius: 4,
        say: [{ who: "Caixa do banco", text: "Depositado na conta da Dona Zélia. Manda um abraço pra ela!" }],
      },
      {
        kind: "ir",
        objective: "Volte ao quiosque da Dona Zélia",
        target: { kind: "contato", id: "zelia" },
        radius: 3.2,
        onFoot: true,
        spawn: ["olheiro"],
        say: [{ who: "Cação", text: "Ih, a Zélia arrumou ajudante… O Vando vai gostar de saber disso!" }],
      },
      {
        kind: "conversa",
        lines: [
          { who: "Dona Zélia", text: "Depositou? Que bom. Mas que cara é essa?" },
          { who: "Você", text: "Um rapaz de regata vermelha ficou de olho na porta do banco e saiu correndo." },
          { who: "Dona Zélia", text: "É o Cação, o olheiro dos Tubarões. Agora eles sabem que você trabalha pra mim." },
          { who: "Dona Zélia", text: "Toma, seu primeiro pagamento. Amanhã tem mais serviço." },
        ],
      },
    ],
  },
  {
    id: "entrega-no-morro",
    title: "Entrega no morro",
    chapter: CHAPTER_1,
    giver: "zelia",
    reward: 150,
    requires: ["primeiro-dia"],
    protect: ["zelia"],
    vehicles: {
      trilha: { name: "o Trilha da Dona Zélia", spec: "trilha", color: [0.04, 0.4, 0.36], near: { kind: "quiosque", name: KIOSK, dx: 0, dz: 126 } },
    },
    steps: [
      {
        kind: "conversa",
        spawn: ["trilha"],
        lines: [
          { who: "Dona Zélia", text: "Chegou na hora. O Seu Aníbal, lá do Boteco Saideira, tá sem gelo e sem coco." },
          { who: "Dona Zélia", text: "Tá tudo no meu Trilha, estacionado na rua de trás. A chave fica no contato: ninguém rouba aquela lata velha." },
          { who: "Dona Zélia", text: "O boteco é lá no alto da encosta. Vai rápido, que gelo não espera ninguém!" },
        ],
      },
      { kind: "entrar", objective: "Entre no Trilha da Dona Zélia, na rua de trás", vehicle: "trilha" },
      { kind: "levar", objective: "Leve o gelo ao Boteco Saideira, no alto da encosta", vehicle: "trilha", target: { ...BAR, spot: "rua" }, radius: 6.5, limit: 150 },
      {
        kind: "conversa",
        lines: [
          { who: "Seu Aníbal", text: "Graças a Deus! Mais meia hora e eu ia servir cerveja quente." },
          { who: "Seu Aníbal", text: "Escuta: o Cação passou aqui agora há pouco, cobrando a taxa. Disse que hoje é a vez da Zélia." },
          { who: "Seu Aníbal", text: "E que se ela não pagar, o quiosque não amanhece. Corre pra lá!" },
        ],
      },
      { kind: "ir", objective: "Volte depressa ao quiosque da Dona Zélia", target: { kind: "quiosque", name: KIOSK, dx: 0, dz: 22 }, radius: 9 },
      { kind: "conversa", lines: [{ who: "Dona Zélia", text: "Ô, aqui! Larga esse carro e vem cá, que eles tão chegando!" }] },
    ],
  },
  {
    id: "taxa-de-protecao",
    title: "Taxa de proteção",
    chapter: CHAPTER_1,
    giver: "zelia",
    reward: 400,
    requires: ["entrega-no-morro"],
    protect: ["zelia"],
    groups: {
      tubaroes: {
        at: AT_KIOSK,
        behavior: "hostil",
        members: [
          { name: "Cação", look: CACAO, from: { x: 24, z: 12 }, to: { x: 3.4, z: 6.4 } },
          { name: "Tubarão", look: TUBARAO_1, from: { x: 26, z: 10.5 }, to: { x: 1.5, z: 7.2 } },
          { name: "Tubarão", look: TUBARAO_2, from: { x: 25.5, z: 14 }, to: { x: 5.3, z: 7.6 } },
        ],
      },
    },
    steps: [
      {
        kind: "conversa",
        spawn: ["tubaroes"],
        lines: [
          { who: "Dona Zélia", text: "Lá vêm eles. Fica do meu lado e não faz besteira… a não ser que precise." },
          { who: "Cação", text: "Bom dia, tia! Semana fechou. Cadê a taxa?" },
          { who: "Dona Zélia", text: "Taxa de quê, menino? Eu pago imposto, pago o ponto, e não vou pagar vocês!" },
          { who: "Cação", text: "Então vamos ver se o seu ajudante aí aguenta o tranco. Pega!" },
        ],
      },
      { kind: "expulsar", objective: "Expulse os Tubarões", group: "tubaroes" },
      { kind: "despistar", objective: "Despiste a polícia" },
      { kind: "ir", objective: "Volte a falar com a Dona Zélia", target: { kind: "contato", id: "zelia" }, radius: 3.2, onFoot: true },
      {
        kind: "conversa",
        lines: [
          { who: "Dona Zélia", text: "Você viu a cara do Cação correndo? Fazia anos que eu não ria assim." },
          { who: "Dona Zélia", text: "Mas o Vando Tubarão não vai deixar barato. A partir de hoje, a orla vai falar de você." },
          { who: "Dona Zélia", text: "Toma. E se cuida, viu?" },
        ],
      },
    ],
  },
];
