/**
 * Capítulo 3, "Centro Antigo" (roteiro em docs/design/roteiro-crime.md,
 * aprovado em 04/12/2026). A Dona Zélia mostra ao protagonista onde fica o
 * dinheiro do Vando: com a Contadora, que lava tudo no Banco Maré Alta. O
 * protagonista segue a Contadora até a Padaria Aurora, toma a planta do cofre
 * do gerente do banco, conhece o Dedé Fechadura (o chaveiro que abre cofre),
 * rouba um carro-forte com os uniformes, escolhe a equipe e o jeito, e assalta
 * o Banco Maré Alta: em silêncio, de madrugada, ou na marra, de dia.
 *
 * Pessoas, turmas e lugares são fictícios. As falas não usam o nome do
 * protagonista nem palavras que marquem o gênero (o protagonista ainda não
 * foi escolhido pelo proprietário).
 */
import type { Look } from "../characters/looks";
import { type Beat, type Option, PLAYER } from "./dialogue";
import type { ContactDef, GroupDef, MissionDef, PlaceRef, TargetRef } from "./missions";

export const CHAPTER_3 = "Capítulo 3: Centro Antigo";

const ZEL = "Dona Zélia";
const CAC = "Cação";
const VAN = "Vando";
const NEI = "Neide";
const ABI = "Seu Abílio";
const OTA = "Otávio";
const DED = "Dedé";
const RUS = "Russo";

// ------------------------------------------------------------ lugares

/** O escritório da Contadora fica em cima da lotérica, no Centro Antigo. */
const LOTERICA = "Lotérica Trevo da Sorte";
const LOTERICA_FRENTE: TargetRef = { kind: "lote", name: LOTERICA, dx: 0, dz: 0 };
/** Vaga do sedã da Contadora, na beira da rua da lotérica. */
const SEDA_VAGA: TargetRef = { kind: "ponto", x: 1060.6, z: 145 };
const SEDA_YAW = 0.06;

/** A Contadora estaciona na Rua da Aurora, na frente da padaria (que olha para -z). */
const PADARIA = "Padaria Aurora";
const PADARIA_RUA: TargetRef = { kind: "ponto", x: -290.3, z: 637.7 };
const PADARIA_PORTA: TargetRef = { kind: "lote", name: PADARIA, dx: 0, dz: 1.2 };
/** Rente à fachada, a uns seis metros da porta: dá para ouvir sem aparecer. */
const PADARIA_ESCUTA: TargetRef = { kind: "lote", name: PADARIA, dx: 6, dz: 1.5 };

/** O Banco Maré Alta da avenida da praia (a primeira fileira da orla). */
const BANCO = { kind: "lugar", place: "banco", name: "Banco Maré Alta", row: 0 } as const;
const BANCO_RUA: PlaceRef = { ...BANCO, spot: "rua" };
const BANCO_PORTA: PlaceRef = { ...BANCO, spot: "porta" };
/** Atrás do balcão: onde o atendente fica e por onde se chega ao cofre. */
const BANCO_COFRE: PlaceRef = { ...BANCO, spot: "balcao" };
/** Vaga do sedã do gerente, na beira da avenida, na frente do banco. */
const OTAVIO_VAGA: TargetRef = { kind: "ponto", x: -116, z: 32.4 };
/** Onde o carro-forte espera na frente do banco (na marra, para a fuga). */
const FORTE_BANCO: TargetRef = { kind: "ponto", x: -130, z: 32.4 };
const AVENIDA_YAW = -1.57;
/** A casa do gerente: no Jardim do Alto, na rua do Mercadinho do Alto. */
const CASA_OTAVIO: TargetRef = { kind: "ponto", x: 57.3, z: 942.1 };

/** Os carros-fortes do banco dormem no depósito Logística Maré Alta (o lote olha para +z). */
const LOGISTICA = "Logística Maré Alta";
const LOG_PORTAO: TargetRef = { kind: "lote", name: LOGISTICA, dx: 0, dz: 4 };
/** Vestiário dos vigilantes: o contêiner de escritório perto do portão. */
const LOG_GUARITA: TargetRef = { kind: "lote", name: LOGISTICA, dx: 10, dz: -2 };

/** O esconderijo do capítulo 2. */
const SITIO = "Sítio do Durval";
const SITIO_PORTEIRA: TargetRef = { kind: "lote", name: SITIO, dx: -3.3, dz: 1.5 };
const SITIO_MESA: TargetRef = { kind: "lote", name: SITIO, dx: -3.5, dz: -2.6 };
const SITIO_VARANDA: TargetRef = { kind: "lote", name: SITIO, dx: -5.5, dz: -2.6 };
/** Onde o carro-forte fica, na beira da estrada dos Sítios. */
const FORTE_SITIO: TargetRef = { kind: "ponto", x: -367, z: 881.6 };
const ESTRADA_SITIOS_YAW = 1.61;

const PIER_LAGOA: TargetRef = { kind: "ponto", x: -682, z: 835 };
/** O Dedé atende na calçada da Lanchonete Matriz, no Centro Antigo. */
const MATRIZ = "Lanchonete Matriz";

// ------------------------------------------------------------ aparências

/** A Contadora: blusa vinho de manga comprida, saia escura, coque e óculos. */
const NEIDE: Look = {
  body: "f",
  skin: 1,
  hair: "Hair_Buns",
  hairColor: 3,
  beard: false,
  top: "manga-longa",
  bottom: "saia",
  shoes: true,
  topColor: [0.45, 0.1, 0.16],
  bottomColor: [0.14, 0.14, 0.17],
  shoeColor: [0.1, 0.08, 0.08],
  height: 0.97,
  build: "medio",
  acc: [{ kind: "oculos", color: [0.15, 0.12, 0.1] }],
};

/** O dono da padaria: camiseta branca, avental, boné. */
const ABILIO: Look = {
  body: "m",
  skin: 2,
  hair: null,
  hairColor: 5,
  beard: true,
  top: "camiseta",
  bottom: "calca",
  shoes: true,
  topColor: [0.95, 0.94, 0.9],
  bottomColor: [0.3, 0.28, 0.26],
  shoeColor: [0.2, 0.16, 0.12],
  height: 0.95,
  build: "gordo",
  layers: [{ kind: "avental", color: [0.92, 0.9, 0.84] }],
  acc: [{ kind: "bone", color: [0.92, 0.92, 0.9] }],
};

/** O gerente do banco: camisa social azul-clara, calça escura, óculos. */
const OTAVIO: Look = {
  body: "m",
  skin: 0,
  hair: "Hair_SimpleParted",
  hairColor: 1,
  beard: false,
  top: "manga-longa",
  bottom: "calca",
  shoes: true,
  topColor: [0.62, 0.74, 0.88],
  bottomColor: [0.14, 0.15, 0.2],
  shoeColor: [0.08, 0.06, 0.05],
  height: 1.0,
  build: "medio",
  acc: [{ kind: "oculos", color: [0.2, 0.2, 0.22] }],
};

/** O chaveiro: colete de bolsos por cima da camiseta, chapéu, barba grisalha. */
export const DEDE: Look = {
  body: "m",
  skin: 3,
  hair: null,
  hairColor: 5,
  beard: true,
  top: "camiseta",
  bottom: "calca",
  shoes: true,
  topColor: [0.5, 0.36, 0.22],
  bottomColor: [0.22, 0.24, 0.2],
  shoeColor: [0.24, 0.18, 0.12],
  height: 0.93,
  build: "magro",
  layers: [{ kind: "colete", color: [0.3, 0.32, 0.22] }],
  acc: [{ kind: "chapeu", color: [0.36, 0.28, 0.18] }],
};

/** O Russo, dos do Cais: loiro, largo, regata. */
const RUSSO: Look = {
  body: "m",
  skin: 0,
  hair: "Hair_Buzzed",
  hairColor: 2,
  beard: false,
  top: "regata",
  bottom: "calca",
  shoes: true,
  shoeKind: "bota",
  topColor: [0.3, 0.34, 0.28],
  bottomColor: [0.16, 0.18, 0.2],
  shoeColor: [0.22, 0.16, 0.1],
  height: 1.04,
  build: "forte",
};

/** Vigilantes do carro-forte: camisa cinza-azulada, colete preto, boné azul-marinho. */
function vigilante(k: number): Look {
  const skins = [2, 4, 1, 5];
  return {
    body: "m",
    skin: skins[k % skins.length]!,
    hair: k % 2 ? "Hair_Buzzed" : null,
    hairColor: k % 3,
    beard: k === 2,
    top: "manga-longa",
    bottom: "calca",
    shoes: true,
    shoeKind: "bota",
    topColor: [0.46, 0.52, 0.58],
    bottomColor: [0.12, 0.14, 0.2],
    shoeColor: [0.08, 0.08, 0.08],
    height: 0.97 + (k % 3) * 0.03,
    build: k % 2 ? "forte" : "medio",
    layers: [{ kind: "colete", color: [0.08, 0.08, 0.1] }],
    acc: [{ kind: "bone", color: [0.1, 0.14, 0.3] }],
  };
}

const vig = (k: number, x: number, z: number) => ({ name: `Vigilante ${k + 1}`, look: vigilante(k), from: { x, z }, to: { x, z } });

// ------------------------------------------------------------ 11. A Contadora

const M11_START: readonly Beat[] = [
  { narr: "Domingo cedo. A Dona Zélia arruma os cocos no isopor sem olhar para você." },
  { who: ZEL, text: "Quarenta mil de dívida e um mês trabalhando de graça pro Vando. Já fez a conta de quando isso acaba?" },
  { who: ZEL, text: "Eu fiz. Não acaba.", g: "nao" },
  { who: ZEL, text: "O dinheiro do Vando não dorme no morro nem na borracharia. Tem uma mulher que cuida disso: a Neide Ferraz. Chamam de Contadora." },
  { who: ZEL, text: "Ela tem um escritório em cima da Lotérica Trevo da Sorte, no Centro Antigo. Todo dia sai de lá num sedã cinza." },
  {
    choose: [
      { text: "Por que a senhora está me contando isso?", then: [{ who: ZEL, text: "Porque quem sabe onde está o dinheiro do Vando não precisa pedir licença pra ele." }] },
      { text: "A senhora conhece essa Contadora?", set: ["conhece-neide"], then: [{ who: ZEL, text: "Comprava coco aqui quando ainda era caixa de banco. Hoje manda o motorista buscar." }] },
      { text: "Isso é perigoso demais.", then: [{ who: ZEL, text: "Perigoso é ficar devendo pro resto da vida.", g: "nao" }] },
    ],
  },
  { who: ZEL, text: "Segue o carro dela. De longe. Quero saber aonde ela leva o dinheiro, e com quem fala." },
  { who: ZEL, text: "Se ela perceber que tem alguém atrás, nunca mais sai daquele escritório pelo mesmo caminho." },
];

const M11_OUVIU: readonly Beat[] = [
  { narr: "A Contadora fala baixo com o dono da padaria, o Seu Abílio. Daqui, rente à parede, dá para ouvir quase tudo." },
  { who: NEI, text: "O depósito de sexta vai no carro-forte de sempre, Abílio. O pão de vocês só esquenta o caixa." },
  { who: ABI, text: "E o banco não estranha tanto dinheiro saindo de uma padaria?" },
  { who: NEI, text: "O gerente do Maré Alta não estranha nada. O Otávio assina o que eu mando e leva a parte dele pra casa, no Jardim do Alto." },
  { who: NEI, text: "Essa semana ele leva até a planta do cofre novo pra casa. A reforma é ele que acompanha." },
  { who: ABI, text: "E o Vando?" },
  { who: NEI, text: "O Vando acha que o dinheiro dele dorme no cofre. E dorme mesmo: em cima do dinheiro de muita gente." },
  { who: PLAYER, text: "O cofre do Maré Alta, com o dinheiro do Vando dentro… e a planta passeando de carro." },
  { if: "conhece-neide", then: [{ who: PLAYER, text: "A Dona Zélia tinha razão. A ex-caixa de banco virou dona do banco." }] },
];

// ------------------------------------------------------------ 12. A planta

const M12_START: readonly Beat[] = [
  { narr: "O Cação está sentado na mureta do Pé na Areia, contando notas de dois com cara de tédio." },
  { who: CAC, text: "Me contaram que você andou seguindo a Contadora. Isso não é bom pra minha reputação: eu nem sabia que ela existia." },
  { who: PLAYER, text: "O gerente do Maré Alta vai levar a planta do cofre pra casa. Hoje." },
  { who: CAC, text: "O Otávio. Fiquei três anos de olheiro naquela esquina, sei até a cor da gravata dele." },
  { who: CAC, text: "Sedã preto. Sai do banco no fim do expediente e sobe direto pro Jardim do Alto." },
  {
    choose: [
      { text: "Você vai contar pro Vando?", set: ["cacao-sabe"], then: [{ who: CAC, text: "Contar o quê? Que alguém roubou a pasta de um gerente? Isso acontece todo dia nessa cidade.", g: "nao" }] },
      { text: "Por que você está me ajudando?", then: [{ who: CAC, text: "Porque o Vando me paga em promessa faz dez anos. Uma hora a gente cansa de comer promessa." }] },
    ],
  },
  { who: CAC, text: "Espera ele na frente do banco, de carro. Quando ele sair, encosta e não larga. Gerente não é valente: uma hora ele para." },
  { who: CAC, text: "Pega a pasta e leva pro Dedé Fechadura, o chaveiro do Centro Antigo. Planta de cofre só serve pra quem sabe ler." },
];

const M12_PASTA: readonly Beat[] = [
  { narr: "Na pasta do gerente: a planta do cofre do Maré Alta, com a reforma marcada a lápis, e um envelope com o nome da Contadora." },
  { who: PLAYER, text: "Porta de cofre, corredor dos fundos, horário da ronda… Está tudo aqui." },
  { narr: "Ao longe, uma sirene. Alguém viu o sedã parado no meio da rua." },
];

const M12_DEDE: readonly Beat[] = [
  { narr: "O Dedé Fechadura atende na calçada da Lanchonete Matriz, com uma maleta de chaves aberta no colo." },
  { who: DED, text: "O Cação avisou que vinha alguém com papel importante. Deixa eu ver." },
  { who: DED, text: "Porta de vinte centímetros, relógio de abertura, alarme silencioso… Isso aqui é cofre de banco que se acha esperto.", g: "sim" },
  { who: DED, text: "Trinta anos abrindo porta. Nunca abri uma dessas. Sempre quis." },
  {
    choose: [
      { text: "Dá pra abrir?", then: [{ who: DED, text: "Com tempo, dá. Com barulho, dá mais rápido. Tudo tem preço." }] },
      { text: "Quanto você quer?", set: ["dede-parte"], then: [{ who: DED, text: "Um terço do que sair de lá. E ninguém fica sabendo o meu nome." }] },
    ],
  },
  { who: DED, text: "Mas planta não abre porta. Pra chegar perto daquele cofre, precisa entrar como quem tem direito: com uniforme e de carro-forte." },
  { who: DED, text: "Quando quiser saber onde arrumar os dois, me procura aqui." },
];

// ------------------------------------------------------------ 13. Carro-forte

const M13_START: readonly Beat[] = [
  { who: DED, text: "Os carros-fortes do Maré Alta dormem num depósito do Distrito Industrial: a Logística Maré Alta." },
  { who: DED, text: "Quatro vigilantes no pátio, armados. Os uniformes ficam no contêiner do lado do portão, e o carro-forte que faz a ronda do banco fica no pátio." },
  {
    choose: [
      { text: "Quatro vigilantes armados?", then: [{ who: DED, text: "Vigilante ganha pouco pra morrer por banco. Atira primeiro, que eles correm.", g: "nao" }] },
      { text: "E depois?", then: [{ who: DED, text: "Depois você leva o carro-forte pro seu esconderijo no Vale. Ninguém procura carro-forte em sítio." }] },
    ],
  },
  { who: DED, text: "O carro tem rastreador. Vai ter polícia atrás. Não leva ninguém até o sítio." },
];

const M13_END: readonly Beat[] = [
  { narr: "O carro-forte cabe certinho no galpão do sítio. Com a porta fechada, ninguém vê nada da estrada." },
  { narr: "Os uniformes vão para o baú: camisa cinza, colete preto e boné azul, todos com o logo do Maré Alta." },
  { who: PLAYER, text: "Planta, uniforme e carro-forte. Agora falta gente." },
];

// ------------------------------------------------------------ 14. A equipe

const M14_START: readonly Beat[] = [
  { who: DED, text: "Planta, uniforme e carro-forte. Só falta decidir duas coisas: quem vai junto e como a gente entra." },
  {
    choose: [
      {
        text: "O Cação.",
        set: ["equipe-cacao"],
        then: [{ who: DED, text: "O cobrador do Vando. Conhece o banco de olho fechado. Só não sei se conhece o lado certo." }],
      },
      {
        text: "O Russo, dos do Cais.",
        if: "acordo-moreira",
        set: ["equipe-russo"],
        then: [{ who: DED, text: "Gente do Moreira? Então o Moreira vai ficar sabendo. Talvez seja isso que você quer." }],
      },
      {
        text: "Ninguém. Só nós dois.",
        set: ["equipe-sozinho"],
        then: [{ who: DED, text: "Menos boca pra dividir. Mais costas pra vigiar.", g: "sim" }],
      },
    ],
  },
  { who: DED, text: "E o jeito?" },
  {
    choose: [
      {
        text: "Silencioso: de madrugada, de uniforme e carro-forte.",
        set: ["jeito-silencioso"],
        then: [
          { who: DED, text: "A ronda da madrugada. O carro-forte para na frente, ninguém pergunta nada." },
          { who: DED, text: "Só que o alarme silencioso dispara quando a porta do cofre abre. Daí é pegar e sumir." },
        ],
      },
      {
        text: "Na marra: de dia, com o banco aberto.",
        set: ["jeito-marra"],
        then: [{ who: DED, text: "Barulho, sirene e helicóptero. É rápido, e é o jeito de virar manchete.", g: "nao" }],
      },
    ],
  },
  {
    if: "equipe-sozinho",
    then: [{ who: DED, text: "Me encontra no seu sítio. A gente repassa a planta na mesa." }],
    else: [{ who: DED, text: "Fala com quem vai junto e me encontra no seu sítio. A gente repassa a planta na mesa." }],
  },
];

const M14_CACAO: readonly Beat[] = [
  { who: PLAYER, text: "O cofre do Maré Alta. Eu, o Dedé e quem mais quiser uma parte." },
  { who: CAC, text: "O Maré Alta… Eu passei três anos naquela esquina sonhando com isso.", g: "sim" },
  { if: "cacao-sabe", then: [{ who: CAC, text: "E eu já sabia, né. Desde a pasta do Otávio que eu estou esperando esse convite." }] },
  { who: CAC, text: "Eu entro. Fico na esquina, de olheiro, como nos velhos tempos." },
  { who: CAC, text: "Mas se o Vando perguntar, eu passei a noite inteira no boteco." },
];

const M14_RUSSO: readonly Beat[] = [
  { narr: "No píer, um homem loiro e largo fuma olhando a água. Tem uma âncora tatuada no braço." },
  { who: RUS, text: "O Moreira mandou dizer que está do seu lado. E que dinheiro do Vando no cofre é dinheiro do porto." },
  { who: RUS, text: "Eu dirijo qualquer coisa que tenha roda. E não falo muito." },
  { who: RUS, text: "Quando for a hora, eu fico no volante de reserva, perto do banco." },
];

const M14_PLANO: readonly Beat[] = [
  { narr: "A planta ocupa a mesa inteira da varanda. O Dedé prende as pontas com xícaras." },
  {
    if: "jeito-silencioso",
    then: [
      { who: DED, text: "De madrugada, entre meia-noite e cinco. Você chega de uniforme e carro-forte e entra pela porta da frente, que eu deixo aberta." },
      { who: DED, text: "Eu abro o cofre; você fica de vigia do meu lado. Quando a porta abrir, o alarme silencioso chama a polícia." },
      { who: DED, text: "Daí é pegar os malotes e voltar pra cá no carro-forte, sem ninguém atrás." },
    ],
    else: [
      { who: DED, text: "De dia, com o banco aberto. Você rende o caixa; eu vou direto pro cofre. Você segura a agência até eu abrir." },
      { who: DED, text: "Vai ter polícia de todo lado, e helicóptero. A fuga é no carro-forte, que aguenta tiro." },
    ],
  },
  { if: "equipe-cacao", then: [{ who: DED, text: "O Cação fica na esquina, de olheiro, avisando quem chega." }] },
  { if: "equipe-russo", then: [{ who: DED, text: "O Russo fica no volante de reserva, caso o carro-forte não saia." }] },
  { if: "equipe-sozinho", then: [{ who: DED, text: "Somos só nós dois. Se der errado, não tem quem buscar a gente." }] },
  { who: DED, text: "Descansa. Quando for a hora, me procura no Centro Antigo." },
];

// ------------------------------------------------------------ 15. Maré Alta

const M15_START: readonly Beat[] = [
  { who: DED, text: "É hoje.", g: "sim" },
  {
    if: "jeito-silencioso",
    then: [
      { who: DED, text: "Pega o carro-forte no sítio, veste o uniforme e para na frente do banco. Eu já vou estar lá dentro." },
      { who: DED, text: "Só entra de madrugada, entre meia-noite e cinco. Antes disso o banco tem faxineira, segurança, gente demais." },
    ],
    else: [
      { who: DED, text: "Eu entro primeiro, como cliente, e fico na fila. O carro-forte vai estar na frente do banco, esperando a fuga." },
      { who: DED, text: "Você entra, saca a arma e segura o caixa. O resto é comigo." },
    ],
  },
  { if: "equipe-cacao", then: [{ who: DED, text: "O Cação já está na esquina." }] },
  { if: "equipe-russo", then: [{ who: DED, text: "O Russo já está no volante de reserva, perto da praia." }] },
  {
    choose: [
      { text: "Vamos.", then: [{ who: DED, text: "Vamos." }] },
      { text: "E se der errado?", then: [{ who: DED, text: "Então a gente aprende rápido a correr.", g: "nao" }] },
    ],
  },
];

const M15_END: readonly Beat[] = [
  { narr: "Os malotes ocupam a sala inteira do sítio. O Dedé conta as notas em voz baixa, como quem reza." },
  {
    if: "dede-parte",
    then: [{ who: DED, text: "Um terço pra mim, como combinado. A sua parte de agora é esta. O resto fica guardado até a poeira baixar.", g: "entrega" }],
    else: [{ who: DED, text: "A sua parte de agora é esta. O resto fica guardado até a poeira baixar.", g: "entrega" }],
  },
  { if: "equipe-cacao", then: [{ who: DED, text: "O Cação já pegou a dele e voltou pro boteco, como combinado." }] },
  { if: "equipe-russo", then: [{ who: DED, text: "O Russo levou a parte do Moreira. Disse que o porto agradece." }] },
  { who: DED, text: "Agora escuta: aquele cofre era do Vando. Até amanhã ele fica sabendo.", g: "nao" },
  { who: DED, text: "E o Brandão, que recebe dos dois lados, vai querer a parte dele. Ou a sua cabeça." },
  { who: PLAYER, text: "Então a gente não fica pra ver." },
  { narr: "Longe, na serra, um avião pequeno corta o céu na direção do aeroporto." },
];

// ------------------------------------------------------------ turmas

/** A Contadora sai do carro e conversa com o Seu Abílio na porta da padaria (que olha para -z). */
const CONVERSA_PADARIA: GroupDef = {
  at: PADARIA_PORTA,
  behavior: "parado",
  members: [
    { name: NEI, look: NEIDE, from: { x: 1.7, z: -4 }, to: { x: -0.7, z: -0.2 } },
    { name: ABI, look: ABILIO, from: { x: 0.8, z: 0.4 }, to: { x: 0.8, z: 0.4 } },
  ],
};

/** O gerente pula do carro e sai correndo. */
const OTAVIO_FOGE: GroupDef = {
  at: { kind: "carro", id: "otavio" },
  behavior: "fugir",
  // desce pela porta do motorista (lado esquerdo) quando o sedã para
  fromCar: true,
  members: [{ name: OTA, look: OTAVIO, from: { x: -1.7, z: 0.3 }, to: { x: -1.7, z: 0.3 } }],
};

/** Quatro vigilantes no pátio do depósito (relativo ao meio do portão; o lote olha para +z). */
const VIGIAS: GroupDef = {
  at: { kind: "lote", name: LOGISTICA, dx: 0, dz: 0 },
  behavior: "armado",
  members: [vig(0, -4, -6), vig(1, 5, -5), vig(2, 10, -9), vig(3, -8, -13)],
};

/** O Dedé na varanda do sítio. */
const DEDE_SITIO: GroupDef = {
  at: SITIO_VARANDA,
  behavior: "parado",
  replaces: "dede",
  members: [{ name: DED, look: DEDE, from: { x: 0, z: 0 }, to: { x: 0, z: 0 } }],
};

/** O Dedé ao lado do cofre, atrás do balcão do banco. */
const DEDE_COFRE: GroupDef = {
  at: BANCO_COFRE,
  behavior: "parado",
  replaces: "dede",
  members: [{ name: DED, look: DEDE, from: { x: 1.2, z: 0 }, to: { x: 1.2, z: 0 } }],
};

const forte = (near: TargetRef, yaw: number) => ({ name: "o carro-forte", spec: "forte", color: [0.8, 0.82, 0.84] as [number, number, number], near, exact: { yaw } });

// ------------------------------------------------------------ missões

export const CH3_MISSIONS: readonly MissionDef[] = [
  {
    id: "a-contadora",
    title: "A Contadora",
    chapter: CHAPTER_3,
    giver: "zelia",
    reward: 700,
    requires: ["esconderijo"],
    protect: [],
    groups: { conversa: CONVERSA_PADARIA },
    vehicles: {
      neide: {
        name: "o sedã da Contadora",
        spec: "brisa",
        color: [0.52, 0.54, 0.56],
        near: SEDA_VAGA,
        exact: { yaw: SEDA_YAW },
        drive: { to: PADARIA_RUA, driver: "a Contadora" },
      },
    },
    steps: [
      { kind: "conversa", beats: M11_START, with: ZEL },
      { kind: "ir", objective: `Vá ao Centro Antigo e espere de longe, na frente da ${LOTERICA}`, target: LOTERICA_FRENTE, radius: 40, spawn: ["neide"] },
      {
        kind: "seguir",
        objective: "Siga o sedã cinza da Contadora de longe, sem que ela perceba",
        vehicle: "neide",
        near: 16,
        far: 120,
        notice: 5,
        go: ["neide"],
        say: [{ who: PLAYER, text: "É ela: sedã cinza, saindo agora. Sem pressa, sem colar." }],
      },
      { kind: "ir", objective: "Chegue a pé perto da Padaria Aurora", target: PADARIA_ESCUTA, radius: 5, onFoot: true, spawn: ["conversa"] },
      { kind: "interagir", objective: "Ouça a conversa da Contadora com o dono da padaria", target: PADARIA_ESCUTA, prompt: "Ouvir a conversa" },
      { kind: "conversa", beats: M11_OUVIU },
    ],
  },
  {
    id: "a-planta",
    title: "A planta",
    chapter: CHAPTER_3,
    giver: "cacao",
    reward: 1200,
    requires: ["a-contadora"],
    protect: [],
    groups: { "otavio-foge": OTAVIO_FOGE },
    vehicles: {
      otavio: {
        name: "o sedã do gerente",
        spec: "brisa",
        color: [0.08, 0.08, 0.1],
        near: OTAVIO_VAGA,
        exact: { yaw: AVENIDA_YAW },
        drive: { to: CASA_OTAVIO, driver: "o gerente" },
      },
    },
    steps: [
      { kind: "conversa", beats: M12_START, with: CAC },
      { kind: "ir", objective: "Vá de carro até a frente do Banco Maré Alta, na avenida da praia", target: BANCO_RUA, radius: 30, spawn: ["otavio"] },
      {
        kind: "alcancar",
        objective: "Alcance o sedã preto do gerente e encoste nele antes que ele chegue em casa",
        vehicle: "otavio",
        radius: 9,
        hold: 2,
        go: ["otavio"],
        say: [{ who: PLAYER, text: "Saiu. Sedã preto, sem pressa. Agora é colar nele." }],
      },
      {
        kind: "interagir",
        objective: "Pegue a pasta no banco do sedã",
        target: { kind: "carro", id: "otavio" },
        prompt: "Pegar a pasta do gerente",
        halt: ["otavio"],
        spawn: ["otavio-foge"],
        alert: 2,
        say: [{ who: OTA, text: "Leva o carro! Leva tudo! Só não me machuca!" }],
      },
      { kind: "conversa", beats: M12_PASTA },
      { kind: "despistar", objective: "Despiste a polícia" },
      { kind: "ir", objective: "Leve a planta ao Dedé Fechadura, na calçada da Lanchonete Matriz, no Centro Antigo", target: { kind: "contato", id: "dede" }, radius: 3.2, onFoot: true },
      { kind: "conversa", beats: M12_DEDE, with: DED },
    ],
  },
  {
    id: "carro-forte",
    title: "Carro-forte",
    chapter: CHAPTER_3,
    giver: "dede",
    reward: 2000,
    requires: ["a-planta"],
    protect: ["dede"],
    groups: { vigias: VIGIAS },
    vehicles: { forte: forte({ kind: "lote", name: LOGISTICA, dx: -6, dz: -10 }, 0) },
    // o carro-forte fica guardado no galpão do sítio (sai do jogo)
    scrap: ["forte"],
    steps: [
      { kind: "conversa", beats: M13_START, with: DED },
      { kind: "ir", objective: `Vá ao depósito ${LOGISTICA}, no Distrito Industrial`, target: LOG_PORTAO, radius: 16, spawn: ["vigias", "forte"] },
      { kind: "expulsar", objective: "Tire os vigilantes do pátio", group: "vigias", say: [{ who: "Vigilante 2", text: "Assalto! Assalto no pátio!" }] },
      { kind: "interagir", objective: "Pegue os uniformes no contêiner perto do portão", target: LOG_GUARITA, prompt: "Pegar os uniformes" },
      { kind: "entrar", objective: "Suba no carro-forte", vehicle: "forte", alert: 2, say: [{ who: PLAYER, text: "Rastreador ligado… Lá vem a polícia." }] },
      { kind: "levar", objective: `Leve o carro-forte para o ${SITIO}, sem polícia atrás`, vehicle: "forte", target: SITIO_PORTEIRA, radius: 8, clean: true },
      { kind: "sair", objective: "Desça do carro-forte" },
      { kind: "conversa", beats: M13_END },
    ],
  },
  {
    id: "a-equipe",
    title: "A equipe",
    chapter: CHAPTER_3,
    giver: "dede",
    reward: 300,
    requires: ["carro-forte"],
    protect: ["dede"],
    groups: {
      russo: { at: PIER_LAGOA, behavior: "parado", members: [{ name: RUS, look: RUSSO, from: { x: 0, z: 2 }, to: { x: 0, z: 2 } }] },
      "dede-sitio": DEDE_SITIO,
    },
    steps: [
      { kind: "conversa", beats: M14_START, with: DED },
      { kind: "ir", when: "equipe-cacao", objective: "Chame o Cação, na porta do Boteco Pé na Areia", target: { kind: "contato", id: "cacao" }, radius: 3.2, onFoot: true },
      { kind: "conversa", when: "equipe-cacao", beats: M14_CACAO, with: CAC },
      { kind: "ir", when: "equipe-russo", objective: "Encontre o Russo no píer da Lagoa das Garças", target: PIER_LAGOA, radius: 4, onFoot: true, spawn: ["russo"] },
      { kind: "conversa", when: "equipe-russo", beats: M14_RUSSO, with: RUS },
      { kind: "ir", objective: `Encontre o Dedé no ${SITIO}`, target: SITIO_PORTEIRA, radius: 6, spawn: ["dede-sitio"], leave: ["russo"] },
      { kind: "interagir", objective: "Abra a planta do cofre na mesa da varanda", target: SITIO_MESA, prompt: "Abrir a planta na mesa" },
      { kind: "conversa", beats: M14_PLANO, with: DED },
    ],
  },
  {
    id: "mare-alta",
    title: "Maré Alta",
    chapter: CHAPTER_3,
    giver: "dede",
    reward: 15000,
    requires: ["a-equipe"],
    protect: [],
    groups: { "dede-cofre": DEDE_COFRE, "dede-sitio": DEDE_SITIO },
    vehicles: {
      "forte-sitio": forte(FORTE_SITIO, ESTRADA_SITIOS_YAW),
      "forte-banco": forte(FORTE_BANCO, AVENIDA_YAW),
    },
    steps: [
      { kind: "conversa", beats: M15_START, with: DED },
      // silencioso: de uniforme e carro-forte, de madrugada
      { kind: "ir", when: "jeito-silencioso", objective: `Pegue o carro-forte no ${SITIO}`, target: FORTE_SITIO, radius: 14, spawn: ["forte-sitio"] },
      { kind: "entrar", when: "jeito-silencioso", objective: "Vista o uniforme e suba no carro-forte", vehicle: "forte-sitio" },
      { kind: "levar", when: "jeito-silencioso", objective: "Leve o carro-forte até a frente do Banco Maré Alta", vehicle: "forte-sitio", target: BANCO_RUA, radius: 10 },
      { kind: "sair", when: "jeito-silencioso", objective: "Desça do carro-forte" },
      {
        kind: "ir",
        when: "jeito-silencioso",
        objective: "Entre no Banco Maré Alta de madrugada",
        target: BANCO_PORTA,
        radius: 3.5,
        onFoot: true,
        hours: [0, 5],
        spawn: ["dede-cofre"],
      },
      {
        kind: "ficar",
        when: "jeito-silencioso",
        objective: "Fique de vigia do lado do Dedé enquanto ele abre o cofre",
        target: BANCO_COFRE,
        radius: 6,
        hold: 40,
        say: [{ who: DED, text: "Relógio de abertura… Me dá quarenta segundos e não sai de perto." }],
      },
      {
        kind: "interagir",
        when: "jeito-silencioso",
        objective: "Pegue os malotes do cofre",
        target: BANCO_COFRE,
        prompt: "Pegar os malotes",
        alert: 2,
        say: [{ who: DED, text: "Abriu! E o alarme silencioso também. Pega e vai!" }],
      },
      { kind: "entrar", when: "jeito-silencioso", objective: "Volte para o carro-forte", vehicle: "forte-sitio" },
      {
        kind: "levar",
        when: "jeito-silencioso",
        objective: `Leve os malotes para o ${SITIO}, sem polícia atrás`,
        vehicle: "forte-sitio",
        target: SITIO_PORTEIRA,
        radius: 8,
        clean: true,
        spawn: ["dede-sitio"],
      },
      // na marra: de dia, com o banco aberto
      {
        kind: "ir",
        when: "jeito-marra",
        objective: "Entre no Banco Maré Alta: o Dedé já está lá dentro",
        target: BANCO_PORTA,
        radius: 3.5,
        onFoot: true,
        spawn: ["forte-banco", "dede-cofre"],
      },
      {
        kind: "assaltar",
        when: "jeito-marra",
        objective: "Renda o caixa: saque a pistola e mantenha a mira no atendente",
        target: BANCO_COFRE,
        say: [{ who: DED, text: "Ninguém se mexe! É só o cofre, ninguém precisa sair ferido." }],
      },
      {
        kind: "ficar",
        when: "jeito-marra",
        objective: "Segure o banco enquanto o Dedé abre o cofre",
        target: BANCO_COFRE,
        radius: 7,
        hold: 30,
        alert: 4,
        say: [{ who: DED, text: "Trinta segundos! Segura a porta, que a polícia já vem." }],
      },
      { kind: "interagir", when: "jeito-marra", objective: "Pegue os malotes do cofre", target: BANCO_COFRE, prompt: "Pegar os malotes" },
      { kind: "entrar", when: "jeito-marra", objective: "Fuja no carro-forte, na frente do banco", vehicle: "forte-banco" },
      {
        kind: "levar",
        when: "jeito-marra",
        objective: `Leve os malotes para o ${SITIO}, sem polícia atrás`,
        vehicle: "forte-banco",
        target: SITIO_PORTEIRA,
        radius: 8,
        clean: true,
        spawn: ["dede-sitio"],
      },
      { kind: "sair", objective: "Desça do carro-forte" },
      { kind: "ir", objective: "Encontre o Dedé na varanda", target: SITIO_VARANDA, radius: 4, onFoot: true },
      { kind: "conversa", beats: M15_END, with: DED },
    ],
  },
];

// ------------------------------------------------------------ o Dedé (contato novo)

const DEDE_TALK: readonly Beat[] = [
  {
    if: "feito:a-planta",
    then: [{ who: DED, text: "Fala baixo. Na calçada, todo mundo é cliente." }],
    else: [{ who: DED, text: "Chave, fechadura, cadeado. Fala logo, que eu tenho cliente." }],
  },
  {
    loop: true,
    choose: [
      {
        text: "Há quanto tempo você abre porta?",
        if: "!_porta",
        set: ["_porta"],
        then: [{ who: DED, text: "Desde menino. Meu pai era chaveiro. Eu só descobri que algumas portas pagam mais do que outras." }],
      },
      {
        text: "E o cofre do Maré Alta?",
        if: ["feito:a-planta", "!feito:mare-alta", "!_cofre"],
        set: ["_cofre"],
        then: [{ who: DED, text: "Sonho com ele toda noite. Num sonho eu abro; no outro, ele me abre." }],
      },
      {
        text: "E agora?",
        if: ["feito:mare-alta", "!_agora"],
        set: ["_agora"],
        then: [{ who: DED, text: "Agora eu volto a fazer cópia de chave. É o melhor disfarce que existe." }],
      },
      { text: "Até mais.", end: true, then: [{ who: DED, text: "Vai com Deus. E com cuidado." }] },
    ],
  },
];

/** O Dedé Fechadura atende na calçada da Lanchonete Matriz, de costas para a porta. */
export const DEDE_CONTACT: ContactDef = {
  id: "dede",
  name: DED,
  look: DEDE,
  at: { kind: "lote", name: MATRIZ, dx: 3.2, dz: 1.2 },
  yaw: "rua",
  talk: DEDE_TALK,
};

// ------------------------------------------------------------ conversas (assuntos novos)

/** Assuntos do capítulo 3 nas conversas de cada contato (entram antes do "até mais"). */
export const CH3_TOPICS: Readonly<Record<string, readonly Option[]>> = {
  zelia: [
    {
      text: "A senhora sabia da padaria?",
      if: ["feito:a-contadora", "!_padaria"],
      set: ["_padaria"],
      then: [{ who: ZEL, text: "Desconfiava. Padaria que vende pouco pão e compra carro novo todo ano…" }],
    },
    {
      text: "Soube do Maré Alta?",
      if: ["feito:mare-alta", "!_banco"],
      set: ["_banco"],
      then: [
        { who: ZEL, text: "A cidade inteira soube. E eu não quero saber de nada: nem quanto, nem quem.", g: "nao" },
        { who: ZEL, text: "Só me promete que não vai ficar aqui esperando o Vando bater na sua porta." },
      ],
    },
  ],
  cacao: [
    {
      text: "E o gerente do banco?",
      if: ["feito:a-planta", "!_otavio"],
      set: ["_otavio"],
      then: [{ who: CAC, text: "O Otávio foi à delegacia dizer que perdeu a pasta. Perdeu, viu? Ninguém roubou." }],
    },
  ],
  vando: [
    {
      text: "Alguma novidade?",
      if: ["feito:a-planta", "!feito:mare-alta", "!_novidade"],
      set: ["_novidade"],
      then: [{ who: VAN, text: "Roubaram a pasta do gerente do meu banco. Do MEU banco. Se eu descubro quem foi…", g: "nao" }],
    },
    {
      text: "O que houve com o Maré Alta?",
      if: ["feito:mare-alta", "!_mare"],
      set: ["_mare"],
      then: [
        { who: VAN, text: "Alguém limpou o cofre. O meu dinheiro, o da Contadora, o do porto. Tudo." },
        { who: VAN, text: "Quem fez isso não vai ter cidade pra se esconder. Nem você, se souber de alguma coisa e não me contar.", g: "nao" },
      ],
    },
  ],
};
