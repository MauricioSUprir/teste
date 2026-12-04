/**
 * Capítulo 1, "Maré Alta" (roteiro em docs/design/historia.md). Pessoas,
 * turmas e lugares são fictícios. As falas não usam o nome do protagonista
 * nem palavras que marquem o gênero dele: o protagonista ainda não foi
 * escolhido pelo proprietário.
 *
 * v0.10.0: abertura da história, narração antes de cada missão, falas mais
 * longas, escolhas de resposta (algumas mudam a missão) e conversas por
 * assunto com a Dona Zélia e o Seu Aníbal.
 */
import type { Look } from "../characters/looks";
import { type Beat, PLAYER } from "./dialogue";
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


const ZEL = "Dona Zélia";
const ANI = "Seu Aníbal";
const CAC = "Cação";
const TUB = "Tubarão";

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
  { shot: "centro", text: "Quem vive aqui trabalha cedo: quiosque, boteco, padaria, cadeira de praia, isopor de mate." },
  { shot: "morro", text: "Faz alguns meses, uma turma chamada os Tubarões passou a cobrar uma taxa de proteção. Toda semana. De todo mundo." },
  { shot: "quiosque", text: "Quem não paga amanhece com o quiosque quebrado. E a polícia, quando aparece, não viu nada." },
  { shot: "chegada", text: "Depois de anos longe, você volta ao bairro sem dinheiro e sem plano. Só sobrou uma pessoa a quem pedir ajuda: a Dona Zélia, do Quiosque Onda Verde." },
];

// ------------------------------------------------------------ conversas soltas

/** Com a Dona Zélia, sem missão para dar: assuntos que mudam com a história. */
const ZELIA_TALK: readonly Beat[] = [
  {
    if: "feito:taxa-de-protecao",
    then: [{ who: ZEL, text: "Olha quem apareceu! Senta, descansa um pouco. Quer um coco?" }],
    else: [{ who: ZEL, text: "Oi! Hoje o movimento tá fraco. Senta um pouco aqui na sombra." }],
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
            if: "feito:taxa-de-protecao",
            then: [
              { who: ZEL, text: "Mais calmo desde que você chegou. Mas calmo demais me dá medo: o Vando anda quieto." },
              { who: ZEL, text: "Quando Tubarão some da superfície, é porque tá rodando por baixo." },
            ],
            else: [
              { who: ZEL, text: "Tenso. Todo mundo de olho no relógio, esperando os Tubarões passarem." },
              { who: ZEL, text: "A Neide da tapioca já fala em voltar pro interior. Trinta anos de praia, e vai embora por causa de moleque.", g: "nao" },
            ],
          },
        ],
      },
      {
        text: "Me conta dos Tubarões.",
        if: "!_tubaroes",
        set: ["_tubaroes"],
        then: [
          { who: ZEL, text: "Começaram com três moleques cobrando dos ambulantes. Hoje são mais de vinte, e ninguém sabe de onde vem tanto dinheiro." },
          { who: ZEL, text: "O Cação é o olheiro. O resto obedece o Vando, que ninguém vê." },
          { if: "pagou-taxa", then: [{ who: ZEL, text: "E agora eles sabem que aqui tem quem pague. Isso não sai da minha cabeça.", g: "nao" }] },
        ],
      },
      {
        text: "E a senhora, como está?",
        if: "!_zelia",
        set: ["_zelia"],
        then: [
          { who: ZEL, text: "Com as costas doendo. Quarenta anos vendendo coco nessa areia." },
          { who: ZEL, text: "Mas daqui eu só saio quando eu quiser. Não vai ser moleque nenhum que vai me tirar.", g: "sim" },
        ],
      },
      { text: "Até mais, Dona Zélia.", end: true, then: [{ who: ZEL, text: "Vai com Deus. E passa protetor, que esse sol não perdoa." }] },
    ],
  },
];

/** Com o Seu Aníbal, na porta do boteco. */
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
        text: "O senhor conhece o Vando?",
        if: "!_vando",
        set: ["_vando"],
        then: [
          { who: ANI, text: "Conheci quando ele era moleque e vinha comprar bala aqui. Hoje passa de carro e nem olha pra minha cara." },
          { if: "anibal-desabafou", then: [{ who: ANI, text: "E aquilo que eu te contei, do meu neto… fica entre nós, tá?" }] },
        ],
      },
      { text: "Até mais, Seu Aníbal.", end: true, then: [{ who: ANI, text: "Vai na paz. Manda um abraço pra Zélia." }] },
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
    at: { ...BAR, spot: "porta" },
    yaw: "rua",
    talk: ANIBAL_TALK,
  },
];

// ------------------------------------------------------------ missões

const M1_START: readonly Beat[] = [
  { narr: "Manhã de sábado na orla. O cheiro de coco e protetor solar é o mesmo de anos atrás." },
  { narr: "No Quiosque Onda Verde, a Dona Zélia está de pé desde as cinco da manhã." },
  { who: ZEL, text: "Olha só quem voltou! Achei que tinha esquecido o caminho da praia." },
  {
    choose: [
      { text: "Nunca esqueci. Só demorei pra voltar.", then: [{ who: ZEL, text: "Demorou mesmo. Da última vez, você ainda corria de pé no chão nessa areia quente." }] },
      { text: "Voltei sem um tostão. Tem serviço aí?", then: [{ who: ZEL, text: "Nem um abraço primeiro? Tá bom, tá bom. Serviço eu tenho." }] },
      { text: "A senhora não mudou nada.", then: [{ who: ZEL, text: "Conversa fiada! Mudei, sim: agora tenho mais ruga e menos paciência.", g: "nao" }] },
    ],
  },
  { who: ZEL, text: "Senta aí um minuto. Deixa eu te contar como anda o bairro." },
  { who: ZEL, text: "Faz uns meses apareceu uma turma, os Tubarões. Cobram uma tal de taxa de proteção de todo mundo que trabalha na areia." },
  { who: ZEL, text: "Quem não paga amanhece com o quiosque quebrado. O Seu Jorge, da barraca de cadeiras, já fechou as portas." },
  {
    choose: [
      { text: "E a polícia não faz nada?", then: [{ who: ZEL, text: "A polícia passa, toma um cafezinho e vai embora. Ninguém viu nada, ninguém sabe de nada.", g: "nao" }] },
      { text: "A senhora paga essa taxa?", then: [{ who: ZEL, text: "Até agora, paguei. Mas não sobra nem pro gelo. Uma hora isso tem que acabar." }] },
      {
        text: "Quem manda nesses Tubarões?",
        set: ["sabe-do-vando"],
        then: [{ who: ZEL, text: "Um tal de Vando. Ninguém vê a cara dele. Quem aparece é o Cação, o olheiro: um moleque de regata vermelha." }],
      },
    ],
  },
  { who: ZEL, text: "Por isso eu preciso de alguém de confiança. Esse envelope é o dinheiro da semana.", g: "entrega" },
  { who: ZEL, text: "Leva no Banco Maré Alta, ali na avenida, e deposita na minha conta. Dinheiro parado no quiosque é dinheiro deles." },
  {
    choose: [
      { text: "Pode deixar. Volto rapidinho.", then: [{ who: ZEL, text: "Isso. E não para pra conversar com ninguém no caminho!" }] },
      { text: "E se eles me pararem no caminho?", then: [{ who: ZEL, text: "De dia, na avenida, com gente olhando? Eles não são tão burros. Pode ir sem medo.", g: "nao" }] },
    ],
  },
];

const M1_END: readonly Beat[] = [
  { who: ZEL, text: "Depositou? Que bom. Mas que cara é essa?" },
  {
    choose: [
      { text: "Tinha um rapaz de regata vermelha vigiando o banco." },
      {
        text: "Nada, não. É o calor.",
        then: [
          { who: ZEL, text: "Você nunca soube mentir. Desembucha.", g: "nao" },
          { who: PLAYER, text: "Um rapaz de regata vermelha tava vigiando a porta do banco. Saiu correndo quando me viu." },
        ],
      },
    ],
  },
  { who: ZEL, text: "Regata vermelha… É o Cação, o olheiro dos Tubarões. Agora eles sabem que você trabalha pra mim." },
  { who: ZEL, text: "Pode ser que venham fazer perguntas. Se vierem, você não sabe de nada. Combinado?" },
  { who: ZEL, text: "Toma, seu primeiro pagamento. E aparece amanhã cedo, que tem mais serviço.", g: "entrega" },
  {
    choose: [
      { text: "Valeu, Dona Zélia. De verdade.", then: [{ who: ZEL, text: "Valeu nada. Trabalhou, ganhou. É assim que funciona." }] },
      {
        text: "Se o Cação aparecer de novo, eu resolvo.",
        set: ["prometeu-resolver"],
        then: [{ who: ZEL, text: "Calma. Coragem é bom, mas juízo é melhor. Eles são muitos.", g: "nao" }],
      },
    ],
  },
];

const M2_START: readonly Beat[] = [
  { narr: "Meio-dia. No alto da encosta, o Boteco Saideira está sem gelo há duas horas." },
  { who: ZEL, text: "Chegou na hora! Tenho um serviço que é a sua cara." },
  { who: ZEL, text: "O Seu Aníbal, lá do Boteco Saideira, tá sem gelo e sem coco. Sábado de sol, boteco sem gelo… é tragédia." },
  { who: ZEL, text: "Tá tudo no meu Trilha, estacionado na rua de trás. A chave fica no contato: ninguém rouba aquela lata velha." },
  {
    choose: [
      { text: "Já tô indo.", then: [{ who: ZEL, text: "Sobe pela estrada da encosta. E não me amassa esse carro!" }] },
      { text: "A senhora confia em mim com o seu carro?", then: [{ who: ZEL, text: "Em você, eu confio. No carro é que eu não confio: o freio puxa pra esquerda." }] },
      { text: "Quanto tempo eu tenho?", then: [{ who: ZEL, text: "Gelo dentro de carro quente? Uns dois minutos e meio, se tanto." }] },
    ],
  },
  { who: ZEL, text: "O boteco é lá no alto da encosta. Vai rápido, que gelo não espera ninguém!" },
];

const M2_BAR: readonly Beat[] = [
  { who: ANI, text: "Graças a Deus! Mais meia hora e eu ia servir cerveja quente." },
  { who: ANI, text: "É você que anda ajudando a Zélia? Ela fala mal de todo mundo, mas de você ela fala bem." },
  {
    choose: [
      { text: "Como andam as coisas aqui em cima?", then: [{ who: ANI, text: "Mal. O Cação passa toda sexta, e a taxa já subiu duas vezes esse ano.", g: "nao" }] },
      { text: "Quer ajuda pra descarregar?", then: [{ who: ANI, text: "Deixa que o menino da padaria me ajuda. Mas escuta, que é importante." }] },
    ],
  },
  { who: ANI, text: "O Cação passou aqui agora há pouco, cobrando. Disse que hoje é a vez da Zélia." },
  { who: ANI, text: "E que, se ela não pagar, o quiosque não amanhece de pé. Corre pra lá!" },
  {
    choose: [
      { text: "Tô indo agora.", then: [{ who: ANI, text: "Vai com Deus. E pega leve no cotovelo da descida, que aquela curva já levou muito carro." }] },
      {
        text: "Por que o senhor paga essa taxa?",
        set: ["anibal-desabafou"],
        then: [{ who: ANI, text: "Porque tenho neto pra criar. No dia em que tiver um jeito de não pagar, você me avisa." }],
      },
    ],
  },
];

const M3_START: readonly Beat[] = [
  { narr: "Fim de tarde. A orla está cheia, e todo mundo finge que não vê os três que vêm descendo o calçadão." },
  { who: ZEL, text: "Lá vêm eles. Fica do meu lado e não faz besteira… a não ser que precise." },
  { if: "prometeu-resolver", then: [{ who: ZEL, text: "Você disse que resolvia, não disse? Pois é. Chegou a hora." }] },
  { who: CAC, text: "Bom dia, tia! A semana fechou. Cadê a taxa?" },
  { who: ZEL, text: "Taxa de quê, menino? Eu pago imposto, pago o ponto, e não vou pagar vocês!", g: "nao" },
  { who: CAC, text: "Ih, olha só. E essa figura do seu lado? Eu te vi no banco, hein." },
  {
    choose: [
      { text: "Vaza, Cação. Aqui ninguém paga mais nada.", then: [{ who: CAC, text: "Que folga! Então vamos ver se aguenta o tranco. Pega!" }] },
      {
        text: "Calma. Ninguém precisa se machucar.",
        set: ["conversou-com-cacao"],
        then: [
          { who: CAC, text: "Machucar? Quem vai se machucar aqui é você." },
          { who: TUB, text: "Cação, tem gente demais olhando. Isso vai dar polícia. Eu tô fora." },
          { effect: { leave: { group: "tubaroes", count: 1 } } },
          { who: CAC, text: "Covarde! Pode ir, que dois dão conta. Pega!" },
        ],
      },
      {
        text: "[Pagar a taxa: R$ 200]",
        quiet: true,
        if: "$200",
        set: ["pagou-taxa"],
        effect: { money: -200, leave: { group: "tubaroes", count: 3 } },
        then: [
          { who: ZEL, text: "O que você tá fazendo? Guarda esse dinheiro!", g: "nao" },
          { who: CAC, text: "Isso! Gente esperta é outra coisa. Semana que vem a gente volta, tia." },
        ],
      },
    ],
  },
];

const M3_END: readonly Beat[] = [
  {
    if: "pagou-taxa",
    then: [
      { who: ZEL, text: "Você pagou. Com o seu dinheiro, que eu sei que você não tem." },
      { who: ZEL, text: "Eu entendo: ninguém quer apanhar. Mas agora eles voltam toda semana, e cada vez vão pedir mais.", g: "nao" },
      { who: ZEL, text: "Toma o seu pagamento. E pensa bem no que você quer ser nesse bairro.", g: "entrega" },
    ],
    else: [
      { who: ZEL, text: "Você viu a cara do Cação correndo? Fazia anos que eu não ria assim." },
      { if: "conversou-com-cacao", then: [{ who: ZEL, text: "E o grandalhão que desistiu no meio? Até Tubarão tem medo de plateia." }] },
      { who: ZEL, text: "Mas o Vando Tubarão não vai deixar barato. A partir de hoje, a orla inteira vai falar de você." },
      {
        choose: [
          { text: "Que fale. Eu não vou fugir.", then: [{ who: ZEL, text: "Isso me dá medo e orgulho ao mesmo tempo." }] },
          {
            text: "Quem é esse Vando, afinal?",
            set: ["sabe-do-pier"],
            then: [{ who: ZEL, text: "Ninguém sabe direito. Dizem que ele manda em tudo de um barco parado no píer. Dizem muita coisa." }],
          },
        ],
      },
      { who: ZEL, text: "Toma. E se cuida, viu?", g: "entrega" },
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
        members: [{ name: CAC, look: CACAO, from: { x: 7, z: 0.5 }, to: { x: 7, z: 0.5 } }],
      },
    },
    steps: [
      { kind: "conversa", beats: M1_START },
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
        say: [{ who: CAC, text: "Ih, a Zélia arrumou ajudante… O Vando vai gostar de saber disso!" }],
      },
      { kind: "conversa", beats: M1_END },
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
      { kind: "conversa", spawn: ["trilha"], beats: M2_START },
      { kind: "entrar", objective: "Entre no Trilha da Dona Zélia, na rua de trás", vehicle: "trilha" },
      { kind: "levar", objective: "Leve o gelo ao Boteco Saideira, no alto da encosta", vehicle: "trilha", target: { ...BAR, spot: "rua" }, radius: 6.5, limit: 150 },
      { kind: "conversa", beats: M2_BAR },
      { kind: "ir", objective: "Volte depressa ao quiosque da Dona Zélia", target: { kind: "quiosque", name: KIOSK, dx: 0, dz: 22 }, radius: 9 },
      { kind: "conversa", beats: [{ who: ZEL, text: "Ô, aqui! Larga esse carro e vem cá, que eles tão chegando!" }] },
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
          { name: CAC, look: CACAO, from: { x: 24, z: 12 }, to: { x: 3.4, z: 6.4 } },
          { name: TUB, look: TUBARAO_1, from: { x: 26, z: 10.5 }, to: { x: 1.5, z: 7.2 } },
          { name: TUB, look: TUBARAO_2, from: { x: 25.5, z: 14 }, to: { x: 5.3, z: 7.6 } },
        ],
      },
    },
    steps: [
      { kind: "conversa", spawn: ["tubaroes"], beats: M3_START },
      { kind: "expulsar", objective: "Expulse os Tubarões", group: "tubaroes" },
      { kind: "despistar", objective: "Despiste a polícia" },
      { kind: "ir", objective: "Volte a falar com a Dona Zélia", target: { kind: "contato", id: "zelia" }, radius: 3.2, onFoot: true },
      { kind: "conversa", beats: M3_END },
    ],
  },
];
