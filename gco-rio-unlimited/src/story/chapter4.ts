/**
 * Capítulo 4, "A serra e o aeroporto" (roteiro em docs/design/roteiro-crime.md,
 * aprovado em 04/12/2026). Depois do Maré Alta, o Vando e a polícia do
 * Inspetor Brandão vão atrás do dinheiro. O protagonista acha uma piloto, a
 * Lia Guedes, tira o Dedé de uma viatura no meio da transferência para o
 * presídio, defende o sítio do cerco dos homens do Vando, desce a serra
 * furando a blitz do Brandão e chega ao aeroporto. O final tem escolha: sumir
 * com todo o dinheiro, dividir com quem ajudou (passando baixo sobre a orla)
 * ou ficar e tomar o lugar do Vando.
 *
 * Pessoas, turmas e lugares são fictícios. As falas não usam o nome do
 * protagonista nem palavras que marquem o gênero (o protagonista ainda não
 * foi escolhido pelo proprietário).
 */
import type { Look } from "../characters/looks";
import { VANDO } from "./chapter1";
import { DEDE } from "./chapter3";
import { type Beat, type Option, PLAYER } from "./dialogue";
import type { ContactDef, GroupDef, MemberDef, MissionDef, TargetRef, VehicleDef } from "./missions";

export const CHAPTER_4 = "Capítulo 4: A serra e o aeroporto";

const ZEL = "Dona Zélia";
const CAC = "Cação";
const VAN = "Vando";
const DED = "Dedé";
const LIA = "Lia Guedes";
const BRA = "Inspetor Brandão";

// ------------------------------------------------------------ lugares

/**
 * A Lia fica na frente do hangar 2 do Aeroporto Internacional Baía Serena, do
 * lado da asa esquerda do bimotor Garça (que para na vaga do hangar, nariz
 * para o sul). Entra-se a pé ou de carro pelo portão de serviço.
 */
const LIA_SPOT: TargetRef = { kind: "ponto", x: -1712, z: 226 };
/** O Garça da empresa de táxi aéreo, na vaga da frente do hangar 2. */
const GARCA_VAGA: TargetRef = { kind: "ponto", x: -1695, z: 222 };
/** A rua de serviço, do lado de fora da cancela do portão de serviço. */
const PORTAO: TargetRef = { kind: "ponto", x: -1702, z: 430 };

/** A viatura sai da Delegacia Central (avenida da praia) para o Presídio do Cais Velho. */
const DELEGACIA = "Delegacia Central";
const DELEGACIA_RUA: TargetRef = { kind: "lote", name: DELEGACIA, dx: 0, dz: 10 };
const PRESIDIO_RUA: TargetRef = { kind: "lote", name: "Presídio do Cais Velho", dx: 0, dz: 10 };

/** O esconderijo do capítulo 2. */
const SITIO = "Sítio do Durval";
const SITIO_PORTEIRA: TargetRef = { kind: "lote", name: SITIO, dx: -3.3, dz: 1.5 };
const SITIO_MESA: TargetRef = { kind: "lote", name: SITIO, dx: -3.5, dz: -2.6 };
const SITIO_VARANDA: TargetRef = { kind: "lote", name: SITIO, dx: -5.5, dz: -2.6 };

/** O Dedé atende na calçada da Lanchonete Matriz, no Centro Antigo. */
const MATRIZ = "Lanchonete Matriz";
const MATRIZ_RUA: TargetRef = { kind: "lote", name: MATRIZ, dx: -6, dz: 6 };

/**
 * A blitz do Brandão na Via Expressa Serra-Mar, na descida da serra (no eixo
 * da via, entre (-980, 596) e (-890, 668), rumo à Estiva; o rumo da via ali é
 * 0,909 rad): duas viaturas atravessadas, nariz com nariz, fechando as faixas
 * do meio, e os policiais em volta.
 */
const BLITZ: TargetRef = { kind: "ponto", x: -934.3, z: 636.8 };
const BLITZ_YAW = 0.909;
const blitzCar = (side: -1 | 1): TargetRef => ({
  kind: "ponto",
  x: -934.3 + Math.cos(BLITZ_YAW) * side * 2.6,
  z: 636.8 - Math.sin(BLITZ_YAW) * side * 2.6,
});

const BORRACHARIA = "Borracharia do Zeca";
const BORRACHARIA_RUA: TargetRef = { kind: "lote", name: BORRACHARIA, dx: 0, dz: 10 };
const BORRACHARIA_VANDO: TargetRef = { kind: "lote", name: BORRACHARIA, dx: -3.2, dz: -3 };
const BORRACHARIA_CADEIRA: TargetRef = { kind: "lote", name: BORRACHARIA, dx: -3.2, dz: -4.6 };

/**
 * Mar aberto ao sul do aeroporto e ao sul da orla (onde o voo termina). A
 * costa ali fica em z ≈ -70: com o centro em z = -300, o círculo de 320 m do
 * passo "voar" subia até a areia e o voo terminava em cima da praia; em
 * z = -450 o círculo inteiro fica sobre o mar, com uns 60 m de folga.
 */
const MAR_SUL: TargetRef = { kind: "ponto", x: -2400, z: -450 };
const MAR_ORLA: TargetRef = { kind: "ponto", x: 0, z: -450 };

// ------------------------------------------------------------ aparências

/** A Lia: camisa branca de piloto, calça azul-marinho, cabelo comprido e óculos escuros. */
const LIA_LOOK: Look = {
  body: "f",
  skin: 3,
  hair: "Hair_Long",
  hairColor: 0,
  beard: false,
  top: "manga-longa",
  bottom: "calca",
  shoes: true,
  topColor: [0.95, 0.95, 0.94],
  bottomColor: [0.08, 0.1, 0.2],
  shoeColor: [0.06, 0.06, 0.07],
  height: 0.98,
  build: "magro",
  acc: [{ kind: "oculos-sol", color: [0.08, 0.06, 0.04] }],
};

/** O Inspetor Brandão: jaqueta marrom por cima da camisa, barba grisalha. */
const BRANDAO: Look = {
  body: "m",
  skin: 1,
  hair: "Hair_SimpleParted",
  hairColor: 5,
  beard: true,
  top: "manga-longa",
  bottom: "calca",
  shoes: true,
  topColor: [0.82, 0.78, 0.68],
  bottomColor: [0.18, 0.18, 0.2],
  shoeColor: [0.16, 0.1, 0.06],
  height: 1.02,
  build: "gordo",
  layers: [{ kind: "jaqueta", color: [0.34, 0.24, 0.16] }],
};

/** Policial: farda azul, colete preto e quepe (como os da cidade). */
function policial(k: number): Look {
  const skins = [1, 3, 4, 2];
  const navy: [number, number, number] = [0.06, 0.1, 0.22];
  return {
    body: "m",
    skin: skins[k % skins.length]!,
    hair: "Hair_Buzzed",
    hairColor: k % 3,
    beard: false,
    top: "manga-longa",
    bottom: "calca",
    shoes: true,
    shoeKind: "bota",
    topColor: [0.12, 0.2, 0.36],
    bottomColor: navy,
    shoeColor: [0.04, 0.04, 0.05],
    height: 0.97 + (k % 3) * 0.03,
    build: k % 2 ? "forte" : "medio",
    layers: [{ kind: "colete", color: [0.06, 0.06, 0.07] }],
    acc: [{ kind: "quepe", color: navy }],
  };
}

/** Os homens do Vando: azul dos Tubarões, boné, corrente. */
function tubarao(k: number): Look {
  const skins = [2, 4, 0, 5, 3];
  const blues: Array<[number, number, number]> = [
    [0.1, 0.3, 0.62],
    [0.08, 0.2, 0.45],
    [0.16, 0.4, 0.7],
  ];
  return {
    body: "m",
    skin: skins[k % skins.length]!,
    hair: k % 2 ? "Hair_Buzzed" : null,
    hairColor: k % 4,
    beard: k % 3 === 1,
    top: k % 2 ? "regata" : "camiseta",
    bottom: k % 3 ? "bermuda" : "calca",
    shoes: true,
    topColor: blues[k % blues.length]!,
    bottomColor: [0.14, 0.15, 0.18],
    shoeColor: [0.92, 0.92, 0.9],
    height: 0.96 + (k % 4) * 0.02,
    build: k % 2 ? "forte" : "medio",
    acc: [
      { kind: "bone-tras", color: [0.06, 0.12, 0.3] },
      { kind: "corrente", color: [0.85, 0.7, 0.3] },
    ],
  };
}

const at = (name: string, look: Look, x: number, z: number, tx = x, tz = z): MemberDef => ({ name, look, from: { x, z }, to: { x: tx, z: tz } });

// ------------------------------------------------------------ 16. A piloto

const M16_START: readonly Beat[] = [
  { narr: "O Dedé fala sem tirar os olhos da rua, como quem conta troco." },
  { who: DED, text: "O Vando já sabe. Botou gente na rodoviária, no porto e na saída da serra. O Brandão botou o resto." },
  { who: DED, text: "Com aquele dinheiro, ninguém sai dessa cidade pela estrada. Só pelo ar." },
  { who: PLAYER, text: "Pelo ar? Quem vai pilotar, você?" },
  { who: DED, text: "Eu abro cofre, não abro asa. Mas conheço quem abre.", g: "sim" },
  { who: DED, text: "Lia Guedes. Piloto de táxi aéreo, no Aeroporto Baía Serena. Pegou dinheiro com o Vando pra consertar o motor do avião, e hoje voa as encomendas dele de graça." },
  { who: DED, text: "Dívida com o Vando, igual à sua. Só que no ar." },
  {
    choose: [
      { text: "Ela vai topar?", then: [{ who: DED, text: "Hoje de tarde os cobradores do Vando vão no hangar dela. Chega antes deles e ela topa qualquer coisa." }] },
      { text: "E se ela contar pro Vando?", then: [{ who: DED, text: "Ninguém conta nada pra quem manda cobrador no seu trabalho.", g: "nao" }] },
    ],
  },
  { who: DED, text: "Ela fica no hangar 2, do lado de um bimotor bordô. Entra pelo portão de serviço, na Avenida do Aeroporto." },
];

const M16_LIA: readonly Beat[] = [
  { narr: "A Lia limpa o sangue do canto da boca com a manga da camisa branca de piloto. Olha os cobradores indo embora, depois olha para você." },
  { who: LIA, text: "Eu não pedi ajuda. Mas valeu." },
  { who: LIA, text: "Se veio cobrar também, chegou tarde: o Vando já levou o relógio, o carro e a vergonha." },
  { who: PLAYER, text: "Vim fazer uma proposta. Tenho uma carga que precisa sair da cidade. Pelo ar, sem perguntas." },
  { who: LIA, text: "Carga do Maré Alta?" },
  { who: LIA, text: "A cidade inteira está falando disso. E você aparece aqui, logo hoje, querendo voar.", g: "nao" },
  { who: LIA, text: "O Garça é da empresa, não é meu. Dez lugares, dois motores, tanque pra chegar bem longe daqui." },
  { who: LIA, text: "Se eu levar você, nunca mais piloto nessa cidade. Então me dá um motivo." },
  {
    choose: [
      {
        text: "[Pagar R$ 5.000 da dívida dela agora]",
        quiet: true,
        if: "$5000",
        set: ["lia-paga"],
        effect: { money: -5000 },
        then: [
          { who: PLAYER, text: "Isso é pra você entregar pro Vando amanhã. Uma dívida a menos." },
          { who: LIA, text: "…Ninguém nunca pagou nada por mim.", g: "sim" },
        ],
      },
      {
        text: "Uma parte do que a gente levar. Dá pra pagar tudo e sobrar.",
        set: ["lia-parte"],
        then: [{ who: LIA, text: "Parte de dinheiro roubado. Pelo menos é honesto." }],
      },
    ],
  },
  { who: LIA, text: "Combinado. Quando der a hora, me procura aqui. O Garça fica de tanque cheio." },
  { who: LIA, text: "E traz o dinheiro sem ninguém atrás. Avião não despista viatura." },
];

// ------------------------------------------------------------ 17. Transferência

const M17_START: readonly Beat[] = [
  { narr: "A Dona Zélia não arruma os cocos hoje. Fica parada, com as mãos no balcão do quiosque." },
  { who: ZEL, text: "Pegaram o Dedé. O Brandão em pessoa, hoje cedo, na calçada da lanchonete.", g: "nao" },
  { who: ZEL, text: "Ele tá na Delegacia Central. À tarde levam ele de viatura pro Presídio do Cais Velho." },
  { who: ZEL, text: "Lá dentro, todo mundo fala. Até o Dedé. Ainda mais com o Brandão perguntando onde dorme o dinheiro." },
  {
    choose: [
      { text: "Como a senhora sabe disso?", then: [{ who: ZEL, text: "Quarenta anos vendendo coco na frente da praia. Todo policial dessa cidade já me deveu um troco." }] },
      { text: "Eu vou tirar ele de lá.", then: [{ who: ZEL, text: "Eu sei. Por isso eu contei.", g: "sim" }] },
    ],
  },
  { who: ZEL, text: "É uma viatura só, dois policiais. Sai da Delegacia Central e atravessa a cidade até o Cais Velho." },
  { who: ZEL, text: "Para a viatura antes do presídio. Depois disso, nem Deus tira ele de lá." },
];

const M17_END: readonly Beat[] = [
  { narr: "O Dedé chega pelo mato, com a camisa rasgada e as algemas abertas com um grampo de cabelo." },
  { who: DED, text: "Quarenta minutos com o Brandão numa sala. Ele queria saber de três coisas: do dinheiro, do sítio e de você." },
  { who: PLAYER, text: "E o que você disse?" },
  { who: DED, text: "Que eu sou chaveiro. Faço cópia de chave. Ele riu.", g: "nao" },
  { who: DED, text: "Mas ele sabe do sítio. Se ele sabe, o Vando sabe. Ele vende tudo que sabe pra quem pagar mais." },
  { who: DED, text: "Eu volto pra lanchonete, que é o último lugar onde me procuram. Toma cuidado com esse sítio." },
];

// ------------------------------------------------------------ 18. Cerco

const M18_START: readonly Beat[] = [
  { who: CAC, text: "Aqui não. Anda comigo, olha pro mar como se a gente falasse de futebol." },
  { who: CAC, text: "O Vando pagou o Brandão pelo endereço do seu sítio. Os homens dele estão subindo pro Vale agora, de pistola." },
  { who: CAC, text: "Vão revirar o sítio até achar os malotes." },
  {
    choose: [
      { text: "Por que você está me avisando?", then: [{ who: CAC, text: "Porque o dinheiro do Maré Alta é a única coisa nessa cidade que vale mais que o Vando." }] },
      {
        text: "Você vem junto?",
        then: [
          {
            if: "equipe-cacao",
            then: [{ who: CAC, text: "Eu já fui junto uma vez. Se me veem lá, viro defunto antes de você. Vai, que eu cuido da esquina." }],
            else: [{ who: CAC, text: "Eu cobro taxa. Não troco tiro com os Tubarões. Vai, enquanto dá tempo.", g: "nao" }],
          },
        ],
      },
    ],
  },
  { who: CAC, text: "Tem uma caminhonete velha no sítio. Joga os malotes nela e leva pro Dedé, no Centro Antigo. Ninguém procura dinheiro em lanchonete." },
];

const M18_DEDE: readonly Beat[] = [
  { narr: "O Dedé espia os malotes na caçamba, debaixo da lona, e fecha a lona de novo." },
  { who: DED, text: "Tudo aí? Então acabou o sítio. E acabou a cidade." },
  { who: DED, text: "Amanhã cedo a gente leva isso pro aeroporto. A Lia já sabe." },
  { who: DED, text: "Só tem um caminho com essa caminhonete: a Via Expressa Serra-Mar, descendo a serra até a Estiva, e depois a Avenida do Aeroporto." },
  { who: DED, text: "Dorme um pouco. Quando der a hora, me procura aqui." },
];

// ------------------------------------------------------------ 19. A serra

const M19_START: readonly Beat[] = [
  { who: DED, text: "Má notícia: o Brandão botou uma blitz na serra, na descida pra Estiva. Duas viaturas atravessadas, ele no meio." },
  { who: DED, text: "Ele não quer prender ninguém. Quer os malotes. Ele mesmo disse pro Cação: quem passar com caminhonete, para." },
  {
    choose: [
      { text: "Tem outro caminho?", then: [{ who: DED, text: "Tem: a pé, pelo mato, carregando quarenta malotes. Escolhe.", g: "nao" }] },
      { text: "E se ele atirar?", then: [{ who: DED, text: "Então não para. Viatura atravessada sai do caminho quando leva uma pancada." }] },
    ],
  },
  { who: DED, text: "Eu vou na frente, de ônibus, de chapéu e mala, como turista. Te espero no hangar com a Lia." },
  { who: DED, text: "Fura a blitz, despista quem vier atrás e entra pelo portão de serviço do aeroporto. Sem ninguém atrás, ouviu?" },
];

const M19_END: readonly Beat[] = [
  { narr: "A Lia e o Dedé carregam os malotes para o Garça, dois de cada vez. O bimotor bordô brilha no sol do fim da tarde." },
  { who: LIA, text: "Quarenta malotes. Eu sabia que era muito. Não sabia que era tanto." },
  { who: DED, text: "Nem eu. E eu contei duas vezes.", g: "sim" },
  { who: LIA, text: "Tanque cheio, plano de voo pra lugar nenhum. É só você dizer." },
];

// ------------------------------------------------------------ 20. O voo

const M20_START: readonly Beat[] = [
  { narr: "O hangar está em silêncio. Lá fora, o vento da serra empurra a biruta para o mar." },
  { who: LIA, text: "Antes de ligar os motores, uma pergunta. E pensa bem, que não tem volta." },
  { who: LIA, text: "O que você vai fazer com esse dinheiro?" },
  {
    choose: [
      {
        text: "Sumir. Eu, você e os malotes, e essa cidade some lá embaixo.",
        set: ["final-sumir"],
        then: [
          { who: DED, text: "E eu? Eu fico com o quê, com a lembrança?", g: "nao" },
          { who: PLAYER, text: "Fica com a sua parte, Dedé, como combinado. O resto vai comigo." },
          { who: DED, text: "Vai com Deus. E não volta, que aqui ninguém esquece." },
          { who: LIA, text: "Então sobe. Você leva, eu cuido do rádio e do mapa." },
        ],
      },
      {
        text: "Dividir. Com quem ajudou: o Dedé, a Lia e a Dona Zélia.",
        set: ["final-dividir"],
        then: [
          { who: DED, text: "Dividir? Trinta anos nessa vida e é a primeira vez que eu escuto isso.", g: "sim" },
          { who: PLAYER, text: "A Dona Zélia me mostrou onde estava o dinheiro. Ela merece mais que coco." },
          { who: LIA, text: "Então a gente passa baixinho por cima da orla. Eu jogo a mochila dela pela janela, na frente do quiosque." },
          { who: LIA, text: "Depois, mar aberto. Você leva; eu cuido da janela." },
        ],
      },
      {
        text: "Ficar. A orla precisa de um dono que não seja o Vando.",
        set: ["final-ficar"],
        then: [
          { who: LIA, text: "Você vai enfrentar o Vando? Na borracharia dele?", g: "nao" },
          { who: PLAYER, text: "Ele cobra taxa de quem trabalha. Cobra juros de quem deve. Essa cidade já pagou demais." },
          { who: DED, text: "Então eu fico também. Alguém vai ter que abrir as portas da cidade nova." },
          { who: LIA, text: "Eu não fico. Levo a minha parte e vou embora no Garça. Se um dia você cansar de mandar, me liga." },
        ],
      },
    ],
  },
];

const M20_VANDO: readonly Beat[] = [
  { narr: "Os homens do Vando estão no chão ou correndo pela estrada. Ele continua sentado, de óculos escuros, como se nada tivesse acontecido." },
  { who: VAN, text: "Sabia que você vinha. Só não sabia que ia demorar tanto." },
  { who: VAN, text: "Quarenta mil. Você me devia quarenta mil, lembra? Agora deve o Maré Alta inteiro." },
  { who: PLAYER, text: "Eu não devo mais nada. Quem deve é você: pra orla, pro morro, pra Dona Zélia." },
  {
    choose: [
      { text: "Some da cidade, Vando. Hoje.", set: ["vando-sumiu"], then: [{ who: VAN, text: "…O Brandão vai querer a parte dele. Ele sempre quer.", g: "nao" }, { who: PLAYER, text: "Então ele que procure você." }] },
      { text: "A taxa da orla acabou. A partir de hoje, ninguém paga.", set: ["taxa-acabou"], then: [{ who: VAN, text: "Ninguém paga? Então ninguém manda. Você vai ver o que é isso.", g: "nao" }] },
    ],
  },
  { who: VAN, text: "A cadeira é sua. Vê se ela aguenta." },
];

const M20_FIM_FICAR: readonly Beat[] = [
  { narr: "Do alto, um bimotor bordô faz uma curva sobre a borracharia, balança as asas e some na direção do mar." },
  { narr: "Na orla, a Dona Zélia arruma os cocos no isopor. Ninguém passa para cobrar a taxa." },
  { who: PLAYER, text: "Agora a cidade é minha. E a dívida também." },
];

// ------------------------------------------------------------ turmas

/** Três cobradores do Vando apertando a Lia na frente do hangar. */
const COBRADORES: GroupDef = {
  at: LIA_SPOT,
  behavior: "hostil",
  members: [at("Cobrador", tubarao(0), 2.5, 4, 1.6, 1.4), at("Cobrador 2", tubarao(1), -2.5, 4.2, -1.4, 1.6), at("Cobrador 3", tubarao(2), 0.4, 6, 0.4, 2.6)],
};

/** Dois policiais da escolta da viatura (saem dela quando ela para). */
const ESCOLTA: GroupDef = {
  at: { kind: "carro", id: "viatura" },
  behavior: "armado",
  members: [at("Policial", policial(0), 2.4, 1.2), at("Policial 2", policial(1), -2.4, -1.2)],
};

/** O Dedé sai do banco de trás da viatura. */
const DEDE_SOLTO: GroupDef = {
  at: { kind: "carro", id: "viatura" },
  behavior: "parado",
  replaces: "dede",
  members: [at(DED, DEDE, 1.8, -2.6)],
};

/** O Dedé na varanda do sítio. */
const DEDE_SITIO: GroupDef = {
  at: SITIO_VARANDA,
  behavior: "parado",
  replaces: "dede",
  members: [at(DED, DEDE, 0, 0)],
};

/** Os homens do Vando revirando o sítio (relativo à porteira). */
const CERCO: GroupDef = {
  at: SITIO_PORTEIRA,
  behavior: "armado",
  members: [
    at("Tubarão", tubarao(0), -6, 3),
    at("Tubarão 2", tubarao(1), 5, 4),
    at("Tubarão 3", tubarao(2), -10, -5),
    at("Tubarão 4", tubarao(3), 9, -6),
    at("Tubarão 5", tubarao(4), 1, 9),
  ],
};

/** A blitz do Brandão na serra. */
const BLITZ_GROUP: GroupDef = {
  at: BLITZ,
  behavior: "armado",
  members: [at(BRA, BRANDAO, -6, -8), at("Policial", policial(0), -4, 2), at("Policial 2", policial(1), 6, -3), at("Policial 3", policial(2), 3, -10)],
};

/** O Dedé no hangar, para a despedida. */
const DEDE_HANGAR: GroupDef = {
  at: LIA_SPOT,
  behavior: "parado",
  replaces: "dede",
  members: [at(DED, DEDE, -1.6, 2.8, -1.4, 2.2)],
};

/** Os seguranças do Vando na borracharia (relativo à rua na frente dela). */
const GUARDAS: GroupDef = {
  at: BORRACHARIA_RUA,
  behavior: "armado",
  members: [at("Segurança", tubarao(3), -5, -4), at("Segurança 2", tubarao(4), 5, -4), at("Segurança 3", tubarao(0), -9, -10), at("Segurança 4", tubarao(1), 9, -10)],
};

/** O Vando, sentado no fundo da borracharia. */
const VANDO_FINAL: GroupDef = {
  at: BORRACHARIA_VANDO,
  behavior: "parado",
  replaces: "vando",
  members: [at(VAN, VANDO, 0, 0)],
};

// ------------------------------------------------------------ veículos

const VIATURA: VehicleDef = {
  name: "a viatura do Dedé",
  spec: "sereno",
  color: [0.95, 0.95, 0.94],
  near: DELEGACIA_RUA,
  police: true,
  drive: { to: PRESIDIO_RUA, driver: "os policiais" },
};

const caminhonete = (near: TargetRef, exact?: { yaw: number }): VehicleDef => ({
  name: "a caminhonete com os malotes",
  spec: "trilha",
  color: [0.36, 0.4, 0.3],
  near,
  ...(exact ? { exact } : {}),
});

const GARCA: VehicleDef = { name: "o Garça da Lia", spec: "garca", color: [0.42, 0.06, 0.09], near: GARCA_VAGA, plane: true };

const blitzViatura = (side: -1 | 1): VehicleDef => ({
  name: "a viatura da blitz",
  spec: "sereno",
  color: [0.95, 0.95, 0.94],
  near: blitzCar(side),
  exact: { yaw: BLITZ_YAW + side * (Math.PI / 2 - 0.22) },
  police: true,
});

// ------------------------------------------------------------ missões

export const CH4_MISSIONS: readonly MissionDef[] = [
  {
    id: "a-piloto",
    title: "A piloto",
    chapter: CHAPTER_4,
    giver: "dede",
    reward: 800,
    requires: ["mare-alta"],
    protect: ["lia"],
    groups: { cobradores: COBRADORES },
    steps: [
      { kind: "conversa", beats: M16_START, with: DED },
      { kind: "ir", objective: "Vá ao Aeroporto Internacional Baía Serena, pelo portão de serviço da Avenida do Aeroporto", target: PORTAO, radius: 24 },
      { kind: "ir", objective: "Procure a Lia na frente do hangar 2, do lado do bimotor bordô", target: LIA_SPOT, radius: 22, spawn: ["cobradores"] },
      {
        kind: "expulsar",
        objective: "Tire os cobradores do Vando de cima da Lia",
        group: "cobradores",
        say: [
          { who: "Cobrador", text: "O Vando mandou lembrar: semana que vem ele leva o avião." },
          { who: LIA, text: "O avião nem é meu! Eu já disse que pago!" },
        ],
      },
      { kind: "ir", objective: "Fale com a Lia", target: { kind: "contato", id: "lia" }, radius: 3.2, onFoot: true },
      { kind: "conversa", beats: M16_LIA, with: LIA },
    ],
  },
  {
    id: "transferencia",
    title: "Transferência",
    chapter: CHAPTER_4,
    giver: "zelia",
    reward: 3000,
    requires: ["a-piloto"],
    protect: [],
    away: ["dede"],
    groups: { escolta: ESCOLTA, "dede-solto": DEDE_SOLTO, "dede-sitio": DEDE_SITIO },
    vehicles: { viatura: VIATURA },
    steps: [
      { kind: "conversa", beats: M17_START, with: ZEL },
      { kind: "ir", objective: `Vá de carro até a frente da ${DELEGACIA}, na avenida da praia`, target: DELEGACIA_RUA, radius: 45, spawn: ["viatura"] },
      {
        kind: "alcancar",
        objective: "Alcance a viatura do Dedé e encoste nela antes que ela chegue ao Presídio do Cais Velho",
        vehicle: "viatura",
        radius: 9,
        hold: 3,
        go: ["viatura"],
        say: [{ who: PLAYER, text: "Lá vai ele. Viatura sem sirene: transferência discreta." }],
      },
      {
        kind: "expulsar",
        objective: "Derrube os policiais da escolta",
        group: "escolta",
        halt: ["viatura"],
        spawn: ["escolta"],
        alert: 3,
        say: [{ who: "Policial", text: "Encosta! Encosta e sai do carro com a mão na cabeça!" }],
      },
      {
        kind: "interagir",
        objective: "Abra a porta de trás da viatura",
        target: { kind: "carro", id: "viatura" },
        prompt: "Soltar o Dedé",
        spawn: ["dede-solto"],
        say: [{ who: DED, text: "Achei que ia virar hóspede do Cais Velho!" }],
      },
      {
        kind: "despistar",
        objective: "Despiste a polícia",
        leave: ["dede-solto"],
        say: [{ who: DED, text: "Some daqui! Eu vou pelos becos. Te encontro no sítio." }],
      },
      { kind: "ir", objective: `Encontre o Dedé no ${SITIO}`, target: SITIO_PORTEIRA, radius: 6, spawn: ["dede-sitio"] },
      { kind: "ir", objective: "Fale com o Dedé na varanda", target: SITIO_VARANDA, radius: 4, onFoot: true },
      { kind: "conversa", beats: M17_END, with: DED },
    ],
  },
  {
    id: "cerco",
    title: "Cerco",
    chapter: CHAPTER_4,
    giver: "cacao",
    reward: 2500,
    requires: ["transferencia"],
    protect: [],
    groups: { cerco: CERCO },
    vehicles: { caminhonete: caminhonete({ kind: "ponto", x: -367, z: 881.6 }, { yaw: 1.61 }) },
    // a caminhonete fica com o Dedé (sai do jogo: a missão seguinte põe outra igual na rua dele)
    scrap: ["caminhonete"],
    steps: [
      { kind: "conversa", beats: M18_START, with: CAC },
      { kind: "ir", objective: `Corra para o ${SITIO}, no Vale dos Sítios`, target: SITIO_PORTEIRA, radius: 45, spawn: ["cerco", "caminhonete"] },
      { kind: "expulsar", objective: "Tire os homens do Vando do sítio", group: "cerco", say: [{ who: "Tubarão", text: "O Vando mandou buscar o que é dele!" }] },
      { kind: "interagir", objective: "Pegue os malotes escondidos debaixo do assoalho da varanda", target: SITIO_MESA, prompt: "Pegar os malotes" },
      {
        kind: "entrar",
        objective: "Jogue os malotes na caminhonete do sítio e suba",
        vehicle: "caminhonete",
        alert: 2,
        say: [{ who: PLAYER, text: "Sirene na estrada dos Sítios. O Brandão veio buscar a parte dele." }],
      },
      { kind: "levar", objective: `Leve os malotes para o Dedé, na ${MATRIZ}, sem polícia atrás`, vehicle: "caminhonete", target: MATRIZ_RUA, radius: 12, clean: true },
      { kind: "sair", objective: "Desça da caminhonete" },
      { kind: "ir", objective: "Fale com o Dedé", target: { kind: "contato", id: "dede" }, radius: 3.2, onFoot: true },
      { kind: "conversa", beats: M18_DEDE, with: DED },
    ],
  },
  {
    id: "a-serra",
    title: "A serra",
    chapter: CHAPTER_4,
    giver: "dede",
    reward: 4000,
    requires: ["cerco"],
    protect: ["lia"],
    groups: { blitz: BLITZ_GROUP, "dede-hangar": DEDE_HANGAR },
    vehicles: {
      caminhonete: caminhonete(MATRIZ_RUA),
      "blitz-1": blitzViatura(-1),
      "blitz-2": blitzViatura(1),
    },
    steps: [
      { kind: "conversa", beats: M19_START, with: DED, spawn: ["caminhonete"] },
      { kind: "entrar", objective: "Suba na caminhonete com os malotes", vehicle: "caminhonete" },
      {
        kind: "levar",
        objective: "Desça a serra pela Via Expressa Serra-Mar: a blitz do Brandão está no caminho",
        vehicle: "caminhonete",
        target: BLITZ,
        radius: 30,
        spawn: ["blitz", "blitz-1", "blitz-2"],
      },
      {
        kind: "levar",
        objective: "Fure a blitz e leve os malotes ao portão de serviço do aeroporto, sem polícia atrás",
        vehicle: "caminhonete",
        target: PORTAO,
        radius: 14,
        clean: true,
        alert: 3,
        fire: ["blitz"],
        say: [
          { who: BRA, text: "É a caminhonete! Para! Fogo nos pneus!" },
          { who: PLAYER, text: "Segura!" },
        ],
      },
      { kind: "sair", objective: "Desça da caminhonete", spawn: ["dede-hangar"] },
      { kind: "ir", objective: "Leve os malotes até a Lia, no hangar 2", target: { kind: "contato", id: "lia" }, radius: 3.2, onFoot: true },
      { kind: "conversa", beats: M19_END, with: LIA },
    ],
  },
  {
    id: "o-voo",
    title: "O voo",
    chapter: CHAPTER_4,
    giver: "lia",
    reward: 40000,
    requires: ["a-serra"],
    protect: [],
    groups: { "dede-hangar": DEDE_HANGAR, guardas: GUARDAS, "vando-final": VANDO_FINAL },
    vehicles: { garca: GARCA },
    steps: [
      { kind: "conversa", beats: M20_START, with: LIA, spawn: ["dede-hangar", "garca"] },
      // sumir: decolar e voar para o mar aberto, ao sul do aeroporto
      { kind: "entrar", when: "final-sumir", objective: "Suba no Garça, do lado da Lia", vehicle: "garca" },
      {
        kind: "voar",
        when: "final-sumir",
        objective: "Decole e voe para o mar aberto, ao sul do aeroporto",
        vehicle: "garca",
        target: MAR_SUL,
        radius: 320,
        alt: 80,
        say: [
          { who: LIA, text: "Pista 27, vento de frente. Acelera tudo e puxa devagar quando passar de cento e vinte." },
          { who: LIA, text: "Olha lá embaixo: a serra, a orla, o morro. Dá tchau, que não volta mais." },
        ],
      },
      // dividir: passar baixo sobre a orla, a Lia joga a mochila da Dona Zélia, e depois o mar
      { kind: "entrar", when: "final-dividir", objective: "Suba no Garça, do lado da Lia", vehicle: "garca" },
      {
        kind: "voar",
        when: "final-dividir",
        objective: "Passe baixo por cima do Quiosque Onda Verde, na orla, para a Lia jogar a mochila",
        vehicle: "garca",
        target: { kind: "contato", id: "zelia" },
        radius: 140,
        alt: 15,
        say: [{ who: LIA, text: "Decola e vira para o leste, por cima da praia. Baixinho, que eu abro a janela." }],
      },
      {
        kind: "voar",
        when: "final-dividir",
        objective: "Agora voe para o mar aberto",
        vehicle: "garca",
        target: MAR_ORLA,
        radius: 320,
        alt: 60,
        say: [
          { who: LIA, text: "Mochila no chão! A Dona Zélia vai achar que choveu dinheiro." },
          { who: LIA, text: "A parte do Dedé ficou no hangar. A minha está aqui atrás. E a cidade está ficando pequena." },
        ],
      },
      // ficar: a Lia vai embora sozinha; o Vando, na borracharia
      {
        kind: "ir",
        when: "final-ficar",
        objective: `Vá à ${BORRACHARIA}: hoje a orla muda de dono`,
        target: BORRACHARIA_RUA,
        radius: 30,
        spawn: ["guardas", "vando-final"],
        say: [{ who: LIA, text: "Boa sorte. Vou passar por cima de você para dar tchau." }],
      },
      { kind: "expulsar", when: "final-ficar", objective: "Derrube os seguranças do Vando", group: "guardas", say: [{ who: "Segurança", text: "Ninguém entra! Ordem do Vando!" }] },
      { kind: "ir", when: "final-ficar", objective: "Encare o Vando, no fundo da borracharia", target: BORRACHARIA_VANDO, radius: 3.5, onFoot: true },
      { kind: "conversa", when: "final-ficar", beats: M20_VANDO, with: VAN },
      {
        kind: "interagir",
        when: "final-ficar",
        objective: "Sente na cadeira do Vando",
        target: BORRACHARIA_CADEIRA,
        prompt: "Sentar na cadeira do Vando",
        leave: ["vando-final"],
      },
      { kind: "conversa", when: "final-ficar", beats: M20_FIM_FICAR },
    ],
  },
];

// ------------------------------------------------------------ a Lia (contato novo)

const LIA_TALK: readonly Beat[] = [
  {
    if: "feito:a-piloto",
    then: [{ who: LIA, text: "O Garça está de tanque cheio. Só falta você." }],
    else: [{ who: LIA, text: "Táxi aéreo só com hora marcada. E pagamento adiantado." }],
  },
  {
    loop: true,
    choose: [
      {
        text: "Há quanto tempo você voa?",
        if: "!_voa",
        set: ["_voa"],
        then: [{ who: LIA, text: "Desde os dezoito. Meu pai pulverizava plantação no interior. Eu ia junto, sentada no colo dele." }],
      },
      {
        text: "Como você foi parar na mão do Vando?",
        if: ["feito:a-piloto", "!_vando"],
        set: ["_vando"],
        then: [{ who: LIA, text: "O motor do Garça quebrou e a empresa disse que o conserto era comigo. Banco nenhum emprestou. O Vando emprestou." }],
      },
      {
        text: "E depois que a gente decolar?",
        if: ["feito:a-serra", "!feito:o-voo", "!_depois"],
        set: ["_depois"],
        then: [{ who: LIA, text: "Depois a gente vê. Lá de cima, todo problema fica pequeno." }],
      },
      { text: "Até mais.", end: true, then: [{ who: LIA, text: "Bons ventos." }] },
    ],
  },
];

/**
 * A Lia Guedes fica na frente do hangar 2, do lado da asa do Garça, virada
 * para o avião. Depois do final com escolha, ela foi embora no Garça (se o
 * protagonista não foi junto, foi sozinha).
 */
export const LIA_CONTACT: ContactDef = {
  id: "lia",
  name: LIA,
  look: LIA_LOOK,
  at: LIA_SPOT,
  yaw: Math.PI / 2,
  talk: LIA_TALK,
  gone: "feito:o-voo",
};

// ------------------------------------------------------------ conversas (assuntos novos)

/** Assuntos do capítulo 4 nas conversas de cada contato (entram antes do "até mais"). */
export const CH4_TOPICS: Readonly<Record<string, readonly Option[]>> = {
  zelia: [
    {
      text: "E o Dedé?",
      if: ["feito:transferencia", "!feito:o-voo", "!_dede"],
      set: ["_dede"],
      then: [{ who: ZEL, text: "Passou aqui de manhã, de chapéu novo. Comprou um coco e pagou com nota de cem. Não quis troco." }],
    },
    {
      text: "Achou uma mochila na areia?",
      if: ["feito:o-voo", "final-dividir", "!_mochila"],
      set: ["_mochila"],
      then: [
        { who: ZEL, text: "Achei. Caiu do céu, bem na frente do quiosque. Tinha dinheiro pra eu nunca mais acordar às cinco da manhã." },
        { who: ZEL, text: "Mas eu acordo. Quem vende coco não sabe fazer outra coisa.", g: "sim" },
      ],
    },
    {
      text: "Como está a orla?",
      if: ["feito:o-voo", "final-ficar", "!_orla"],
      set: ["_orla"],
      then: [{ who: ZEL, text: "Faz uma semana que ninguém passa pra cobrar taxa. Os quiosqueiros nem acreditam. Eu também não." }],
    },
  ],
  cacao: [
    {
      text: "E o Brandão?",
      if: ["feito:a-serra", "!_brandao"],
      set: ["_brandao"],
      then: [{ who: CAC, text: "Levou um susto na serra e uma bronca do delegado. Diz que a caminhonete passou por cima da viatura dele. Passou mesmo?" }],
    },
  ],
  dede: [
    {
      text: "E o Brandão?",
      if: ["feito:transferencia", "!_brandao"],
      set: ["_brandao"],
      then: [{ who: DED, text: "Me fez a mesma pergunta quarenta vezes. Eu dei a mesma resposta quarenta vezes. Ganhei no cansaço." }],
    },
  ],
  vando: [
    {
      text: "Alguma novidade?",
      if: ["feito:a-piloto", "!feito:o-voo", "!_cidade"],
      set: ["_cidade"],
      then: [{ who: VAN, text: "Tem gente minha em toda estrada dessa cidade. Quem roubou o Maré Alta não sai daqui nem a nado.", g: "nao" }],
    },
  ],
};

/** Pontos do capítulo (testes: conferir no mapa de verdade). */
export const CH4_POINTS = { LIA_SPOT, GARCA_VAGA, PORTAO, BLITZ, BLITZ_YAW, MAR_SUL, MAR_ORLA, blitzCar } as const;

/** Depois do final em que o protagonista fica, o Vando sai da borracharia de vez. */
export const VANDO_GONE = ["feito:o-voo", "final-ficar"] as const;
