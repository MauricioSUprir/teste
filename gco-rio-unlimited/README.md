# GCO: Rio Unlimited

Franquia **Grand City Odyssey**. Jogo original de ação e aventura em mundo
aberto 3D, ambientado numa cidade fictícia inspirada no Rio de Janeiro.
Feito para a web (TypeScript + Babylon.js + Havok) e preparado para Windows,
Android e iOS com o mesmo código.

![Capítulo 1 "Dívida": o Cação explica o esquema no Boteco Pé na Areia (v0.14.0)](docs/imagens/v0140-1-cacao.jpg)
![Desmanche: o alarme do carro roubado dispara e a polícia vem (v0.14.0)](docs/imagens/v0140-2-desmanche.jpg)
![Entrega no morro: o Bigode recebe a mochila na laje (v0.14.0)](docs/imagens/v0140-3-bigode.jpg)
![Primeiro assalto: o caixa do Mercado Sol Nascente (v0.14.0)](docs/imagens/v0140-4-assalto.jpg)
![Pilotando a Faísca na orla, deitada na curva (v0.12.0)](docs/imagens/v0120-91-curva.jpg)
![Moto do trânsito com piloto de capacete (v0.12.0)](docs/imagens/v0120-92-transito.jpg)
![Faísca e Ventania estacionadas, apoiadas no descanso (v0.12.0)](docs/imagens/v0120-90-paradas.jpg)
![A Faísca bateu num carro parado: o piloto foi jogado e se levantou fora do carro (v0.12.0)](docs/imagens/v0120-93-queda.jpg)
![Carro pegando fogo na avenida (v0.11.1)](docs/imagens/v0111-92-fogo.jpg)
![Explosão: bola de fogo e o carro jogado para cima (v0.11.1)](docs/imagens/v0111-93-explosao.jpg)
![Abastecendo no posto: tanque cheio e barras de gasolina e lataria no painel (v0.11.1)](docs/imagens/v0111-95-posto.jpg)
![Hospital do Centro Antigo, com a cruz no telhado e a marquise do pronto-socorro (v0.11.0)](docs/imagens/v0110-90-hospital-centro-antigo.jpg)
![Delegacia do Jardim com a viatura parada no pátio (v0.11.0)](docs/imagens/v0110-91-delegacia-do-jardim.jpg)
![Presídio do Cais Velho: muralha, guaritas e pavilhões (v0.11.0)](docs/imagens/v0110-92-presidio.jpg)
![Mapa grande com hospitais, delegacias e o presídio na legenda (v0.11.0)](docs/imagens/v0110-98-mapa.jpg)
![Mapa grande com destino marcado e a rota pelas ruas (v0.10.1)](docs/imagens/v0101-92-mapa.jpg)
![Guia da missão: rota no minimapa e marcador na tela (v0.10.1)](docs/imagens/v0101-93-guia.jpg)
![Abertura da história: a orla vista do mar (v0.10.0)](docs/imagens/v0100-90-abertura-mar.jpg)
![Conversa em cena com escolha de resposta (v0.10.0)](docs/imagens/v0100-91-conversa-escolha.jpg)
![Posto Farol à noite (v0.9.1)](docs/imagens/v091-90-posto-noite.jpg)
![Sobrados na rua comercial (v0.9.1)](docs/imagens/v091-92-sobrados.jpg)
![Via Expressa Serra-Mar (v0.9.0)](docs/imagens/v090-90-via-expressa.jpg)
![Centro Antigo e a igreja matriz (v0.9.0)](docs/imagens/v090-92-centro-antigo.jpg)
![Estrada do Mirante vista de cima (v0.9.0)](docs/imagens/v090-91-mirante-cotovelos.jpg)
![Comunidade vista de cima (v0.8.1)](docs/imagens/v081-90-comunidade-vista-de-cima.jpg)
![Beco com escadaria (v0.8.1)](docs/imagens/v081-91-beco-com-escadaria.jpg)
![Missão Taxa de proteção: a turma chegando na orla (v0.8.0)](docs/imagens/v080-81-briga-na-orla.jpg)
![Bar com clientes e atendente (v0.7.0)](docs/imagens/v070-91-bar-com-clientes.jpg)
![Lanchonete à noite vista do calçadão](docs/imagens/v070-90-lanchonete-noite.jpg)
![Chuva à noite: chão molhado refletindo as vitrines](docs/imagens/etapa3-64-rua-chuva-noite.jpg)
![Cidade viva: trânsito, pedestres e o jogador](docs/imagens/etapa2-51-avenida-com-transito.jpg)
![Orla fictícia vista do alto](docs/imagens/etapa1-10-orla-aerea.jpg)
![Pôr do sol](docs/imagens/etapa1-15-por-do-sol.jpg)

## Jogar

**Link público:** https://gco-rio-unlimited.onrender.com
(site estático no Render; atualiza sozinho a cada envio da branch
`claude/tender-cerf-30guoq`).

## Estado atual

**v0.37.0 (10/12/2026), roubo de carro na rua:** terceira parte do "mapa
mais vivo", dentro do crime. Agora um carro do trânsito perto de você pode
ser roubado na sua frente.
- **O roubo:** às vezes (mais à noite), um carro do trânsito a 18 a 60 m de
  você para. Um ladrão de roupa de rua vem de uma calçada até a porta do
  motorista, saca a arma e aponta. Aparece o aviso "Roubo de carro!" com o
  nome do carro. Em 2,5 s o motorista desce e fica na calçada. O ladrão entra
  e sai dirigindo, mais rápido que o trânsito, com uma marca no minimapa.
- **Recuperar:** fique parado na frente do carro roubado. Ele freia como
  qualquer carro do trânsito. Chegue na quina da frente e o botão de usar
  (**E** ou o botão no celular) vira "Tirar o ladrão do ...". Ele desce e
  foge a pé, e você fica com o carro. Tirar o ladrão não é crime. Se o carro
  roubado sair do trânsito (uma batida forte, fogo) ou estragar (fumaça), o
  ladrão também larga o carro e foge a pé.
- **Devolver:** o dono espera no lugar, com uma marca no minimapa, por até
  3 min e enquanto você estiver a menos de 260 m. Dirija o carro até ele e
  pare a até 9 m: o dono pega o carro de volta e paga de R$ 120 a R$ 350.
  A recompensa é só para quem leva o carro. Se o carro ficar parado do lado
  do dono sem você dirigir (o ladrão largou ali mesmo), o dono pega de volta
  sem pagar nada. Você também pode ficar com o carro.
- **Reagir antes:** atirar ou bater no ladrão enquanto ele aponta a arma
  para o motorista é defesa de outra pessoa e não dá alerta. A defesa vale
  até 1,5 s depois que a ameaça acaba. Ele desiste e foge, e o motorista, se
  ainda estiver dentro, segue viagem. Depois que ele larga o carro e foge a
  pé, bater nele não é crime, mas matar é.
- **Escapou:** sem ninguém atrás, a 230 m de você ou depois de 100 s
  dirigindo, ele some com o carro.
- **Desempenho:** o roubo põe duas pessoas a mais (o ladrão e,
  quando desce, o motorista) e não cria carro novo (o carro é um do
  trânsito). Medido no navegador de teste, sem placa de vídeo (vale só para
  comparar), parado na calçada atrás do carro, em qualidade baixa: antes do
  roubo, 1085 draws e 1261,8 ms por quadro com 4 pessoas; com o ladrão
  rendendo o motorista, 1166 draws e 1344,4 ms (+7%) e, numa segunda medida,
  1167 draws e 1413,8 ms (+12%), com 8 pessoas. No meio-tempo chegaram mais
  pedestres pelo vaivém normal, então essa diferença não é só do roubo.
- **Limites:** o ladrão nunca atira, só aponta para o motorista. A polícia
  não reage ao roubo (ninguém chama a polícia, e um policial perto não corre
  atrás). Atirar no carro roubado enquanto ele foge conta como tiro, um
  crime, como atirar em qualquer carro. Ficar com o carro recuperado não tem
  castigo. O motorista só aparece quando desce (os carros do trânsito não
  mostram quem dirige). O carro é sorteado entre os do trânsito perto, e nunca
  é moto, viatura ou carro da história. O trânsito nasce a 60 a 150 m de
  você e o roubo precisa de um carro a até 60 m: parado longe das ruas
  movimentadas, pode demorar a acontecer. Bater com o seu carro no carro
  roubado para ele largar não tem teste de ponta a ponta próprio. O resto do
  caminho (o ladrão larga, foge a pé e o dono espera) é o mesmo testado com o
  "Tirar o ladrão".

![Roubo de carro: o ladrão aponta a arma para o motorista na porta do carro (v0.37.0)](docs/imagens/v0370-1-rendendo.jpg)

**v0.36.0 (10/12/2026), assalto ao jogador:** segunda parte do "mapa mais
vivo", dentro do crime. Agora quem anda a pé com dinheiro também pode ser a
vítima.
- **A abordagem:** a pé, devagar e com pelo menos R$ 50 no bolso, às vezes
  (mais à noite; no máximo uma vez a cada 5 minutos) um pedestre de roupa
  de rua (moda de rua, casual, esporte ou estudante; nunca idosos, gente de
  vestido, social, executivo ou de praia) vem andando na sua direção, puxa a arma a uns 7 m, para a 2 m e aponta: aviso
  "Assalto!" e a fala dele com o valor (de R$ 80 a R$ 300, nunca mais do
  que você tem).
- **Entregar:** o botão de usar (**E** ou o botão no celular) vira
  "Entregar R$ ... ao assaltante". O dinheiro sai da carteira, ele guarda a
  arma e foge correndo, com um ponto no minimapa. Derrube-o na fuga (um soco
  basta) e ele larga o dinheiro no chão; bater nele em fuga não é crime
  (matar é, como no ladrão da v0.25.0). Longe ou depois de 40 s, ele some com
  o dinheiro.
- **Não responder ou se afastar:** passados 8 s, ou se você se afastar mais
  de 9 m, ele atira. Ele desiste e foge depois de uns 10 s atirando, com
  você a mais de 35 m ou com você caído.
- **Reagir:** um soco, um tiro ou o carro e ele abre fogo; já ferido (menos
  de metade da vida), ele foge em vez de atirar. Reagir com a arma apontada
  para você é **legítima defesa**: bater, atirar e até matar não dá alerta.
  A legítima defesa dura até 1,5 s depois que a ameaça acaba (o tiro que já
  estava saindo quando ele virou as costas). Depois disso, atirar nele
  fugindo é crime como em qualquer pessoa.
- **Desempenho:** o assaltante é uma pessoa a mais (ou troca um pedestre
  que já estava ali). Medido no navegador de teste, sem placa de vídeo (vale
  só para comparar), na avenida, em qualidade baixa: antes do assalto, 1145
  draws e 1520,8 ms por quadro com 11 pessoas; com o assaltante apontando,
  1237 draws e 1583,3 ms (+4%) com 17 pessoas. No meio-tempo chegaram mais
  pedestres pelo vaivém normal, então essa diferença não é só do assaltante.
- **Limites:** a polícia não reage ao assaltante (ninguém chama a polícia
  por você, e um policial perto não corre atrás dele); apontar a sua arma
  para ele antes não o faz desistir; só acontece a pé (ninguém é rendido no
  carro); ele leva só dinheiro, sempre sozinho, e não dá para negociar o
  valor. Ele não atira em mais ninguém, só no jogador.

![Assalto: parada na frente do jogador, de arma apontada, e o botão "Entregar" (v0.36.0)](docs/imagens/v0360-1-arma-apontada.jpg)
![Sem resposta: ele atira no jogador (v0.36.0)](docs/imagens/v0360-2-atirando.jpg)

**v0.35.0 (09/12/2026), capítulo 4 da história, "A serra e o aeroporto":**
o fim da história. O golpe vazou: o Vando e o Inspetor Brandão querem os
malotes, e a saída é pelo ar. Abre quando o capítulo 3 termina (o Dedé passa
a primeira missão). São cinco missões novas:
- **A piloto (Dedé, R$ 800):** entre no aeroporto pelo portão de serviço e
  tire três cobradores do Vando de cima da **Lia Guedes**, piloto de táxi
  aéreo (contato novo, na frente do hangar 2, do lado do bimotor Garça). Com
  R$ 5.000 no bolso, dá para pagar a dívida dela na hora.
- **Transferência (Dona Zélia, R$ 3.000):** o Dedé foi preso. Alcance a
  viatura que leva ele da Delegacia Central para o Presídio do Cais Velho,
  derrube os dois policiais da escolta, solte o Dedé, despiste e encontre-o
  no sítio.
- **Cerco (Cação, R$ 2.500):** cinco homens do Vando armados no Sítio do
  Durval. Derrube-os, pegue os malotes debaixo da varanda e leve-os na
  caminhonete do sítio até a Lanchonete Matriz, sem polícia atrás.
- **A serra (Dedé, R$ 4.000):** a blitz do Brandão na Via Expressa
  Serra-Mar: duas viaturas atravessadas e quatro policiais que abrem fogo.
  Fure a blitz, despiste e leve os malotes até a Lia, no hangar.
- **O voo (Lia, R$ 40.000):** o final com escolha. **Sumir:** suba no
  Garça, decole e voe para o mar aberto. **Dividir:** passe por cima do
  quiosque da Dona Zélia (a Lia joga a mochila dela) e depois o mar.
  **Ficar:** derrube os seguranças da borracharia, encare o Vando e sente na
  cadeira dele. A Lia vai embora no Garça; no "ficar", o Vando também, de
  vez.
- **Motor da história:** viatura da história com as faixas e o giroflex;
  avião da história (o Garça da vaga do hangar volta para ela se foi largado
  longe ou caiu); passo novo **voar** (chegar a um ponto, no ar, acima de
  uma altura); armados que **abrem fogo** quando um passo começa; contato
  que some durante uma missão e contato que **vai embora de vez**.
- **Correção:** a camisa do Moreira (capítulo 2) era de uma cor parecida
  com a pele e, justa no corpo, ele parecia estar sem camisa. Agora é uma
  flanela vermelha.
- **Correção (todos os carros):** um carro parado, deixado no meio do
  balanço da suspensão, voltava a ficar "estacionado" ainda com um resto de
  velocidade e afundava devagar no asfalto (o carro-forte do capítulo 3
  sumia debaixo do chão e não dava mais para entrar nele). Agora o carro só
  estaciona quando está parado de verdade, e para de vez quando estaciona.
  Por isso a carcaça de um carro que explodiu também fica onde parou (antes
  ela escorregava sozinha para fora do caminho).
- **Correção (capítulo 3, "A planta"):** o gerente pulava do sedã no meio
  da freada, de dentro do carro, e às vezes era atropelado pelo próprio
  carro. Agora ele desce pela porta do motorista quando o sedã para, e foge.
- **Correção (cercas na ladeira):** a colisão das cercas dos sítios e dos
  galpões era uma caixa só para cada lado. Ela ia do ponto mais baixo do chão
  até a altura da cerca acima do ponto mais alto. Na ladeira, isso virava uma
  parede invisível de até 2,6 m, que barrava a visão e os tiros de todo mundo,
  inclusive os do jogador. No cerco do Sítio do Durval, os cinco homens do
  Vando paravam a 16 m e não atiravam. Agora a colisão vem em trechos que
  acompanham o chão.
- **Correção (quem atira):** policiais, facções e os homens da história só
  enxergavam o jogador pelo peito. Com o peito atrás de uma mureta ou de um
  capô, mesmo com a cabeça de fora, o jogador ficava invisível para eles.
  Agora, com o peito coberto, eles miram nos ombros.
- **Correção (o Vando no fim):** no final "ficar", o barulho do tiroteio com
  os seguranças fazia o Vando sair correndo do fundo da borracharia, e a
  conversa final acontecia sem ele em cena. Agora quem espera o jogador numa
  missão (o Vando, o Dedé na varanda) não foge do barulho em volta. Se for ele
  mesmo a apanhar, reage como qualquer um.
- **Correção (chão dos pátios):** o concreto dos pátios da zona industrial
  (galpões, fábricas, depósitos e a Borracharia do Zeca) era um plano só,
  inclinado como o bairro. Perto das ruas o chão fica plano na altura delas,
  então o concreto ficava até 0,7 m enterrado (a terra aparecia por cima do
  piso, no fundo da borracharia) ou até 1,5 m acima do chão. Agora ele
  acompanha o chão, como uma laje de 15 cm.
- **Correção (degrau entre duas ruas):** onde as faixas planas de duas ruas
  em alturas diferentes se encontravam, o relevo dava um degrau seco, de até
  1,6 m no meio da borracharia e de 0,7 m em três pátios da indústria. Agora
  as duas se misturam numa rampa. Sobra um pedaço íngreme só no canto onde as
  duas faixas terminam juntas (ver Limites).
- **Correção (o voo termina no mar):** nos finais "sumir" e "dividir", o
  "voe para o mar aberto" valia a 320 m de um ponto no mar a 230 m da costa;
  chegando pelo lado da terra, o voo terminava em cima da areia (aconteceu
  numa rodada do CI). Os dois pontos foram 150 m mais para o sul e agora o
  círculo inteiro fica sobre a água (teste de unidade confere a volta toda).
- **Correção (tiros em quem está de carro):** com o jogador dentro de um
  carro, quem mira nele (polícia a pé, facções, gente da história) traçava a
  linha de visão até o meio do carro, e ela batia na lataria uns 0,8 m antes:
  contava como "não vê" e ninguém atirava. Na blitz da serra, os quatro
  policiais ficavam a 15 m sem dar um tiro (medido: zero tiros); quando o
  teste passava, a lataria caía por outra coisa (provavelmente as viaturas
  que chegam e encostam; isso não foi medido). Agora bater no carro
  do jogador é ver o jogador, e o tiro acerta a lataria. Achado numa falha
  do CI; o teste da blitz agora espera por tempo de jogo (não de relógio) e
  confere que os policiais da blitz atiraram.
- **Limites:** depois do "sumir" e do "dividir", o jogo continua com o
  jogador pilotando o Garça sobre o mar (a cidade continua aberta); a
  mochila da Dona Zélia não cai de verdade (só nas falas). As escolhas de
  pagar a dívida da Lia e do que dizer ao Vando ficam gravadas, mas por
  enquanto só mudam as falas da cena. No canto onde terminam juntas as faixas
  planas de duas ruas em alturas diferentes o relevo ainda sobe de uma vez
  (até ~1,3 m em 25 cm no pior ponto, junto da borracharia); a malha do chão,
  de 10 m, suaviza o que se vê, e o concreto do pátio passa por cima.

![A piloto: a Lia, os três cobradores e o Garça na frente do hangar 2 (v0.35.0)](docs/imagens/v0350-1-hangar.jpg)
![Transferência: a viatura pelas ruas (v0.35.0)](docs/imagens/v0350-2-viatura.jpg)
![Transferência: a escolta armada do lado da viatura parada (v0.35.0)](docs/imagens/v0350-3-escolta.jpg)
![Cerco: os homens do Vando no sítio (v0.35.0)](docs/imagens/v0350-4-cerco.jpg)
![A serra: a blitz do Brandão, vista de trás da caminhonete (v0.35.0)](docs/imagens/v0350-5-blitz.jpg)
![Final "sumir": o Garça no ar, saindo da cidade para o mar (v0.35.0)](docs/imagens/v0350-6-voo.jpg)
![Final "ficar": a conversa com o Vando no fundo da borracharia (v0.35.0)](docs/imagens/v0350-7-vando.jpg)

**v0.34.0 (09/12/2026), capítulo 3 da história, "Centro Antigo":** o
golpe no cofre do Vando. Abre quando o capítulo 2 termina (a Dona Zélia
passa a ter missão). São cinco missões novas:
- **A Contadora (Dona Zélia, R$ 700):** espere o sedã cinza da Contadora
  na frente da Lotérica Trevo da Sorte e **siga** o carro pelas ruas (uns
  2,4 km) sem perder de vista (mais de 120 m) e sem colar (menos de 16 m
  por 5 s). Na Padaria Aurora, chegue a pé rente à parede e ouça a
  conversa: o depósito de sexta, o gerente Otávio e o cofre do Maré Alta.
- **A planta (Cação, R$ 1.200):** na frente do Banco Maré Alta, alcance o
  sedã do gerente antes de ele chegar em casa. Ele pula do carro e foge a
  pé; pegue a pasta com a planta do cofre, despiste a polícia e leve-a ao
  **Dedé Fechadura**, o chaveiro do Centro Antigo (contato novo).
- **Carro-forte (Dedé, R$ 2.000):** quatro vigilantes armados no pátio da
  Logística Maré Alta. Derrube-os, pegue os uniformes, suba no
  **carro-forte** (modelo novo: 6,1 m, 5,6 t, blindado) e leve-o ao Sítio
  do Durval, sem polícia atrás.
- **A equipe (Dedé, R$ 300):** escolha quem vai junto (o Cação, o Russo,
  dos do Cais, só com o acordo do Moreira, ou ninguém) e o jeito: em
  **silêncio** ou **na marra**. A planta na mesa da varanda muda com as
  escolhas.
- **Maré Alta (Dedé, R$ 15.000):** em silêncio, de carro-forte e de
  uniforme, entre no banco só de madrugada (0h às 5h; a rede do sítio passa
  8 horas) e fique de vigia 40 s enquanto o Dedé abre o cofre. Na marra,
  renda o caixa de dia e segure o banco 30 s com a polícia em peso. Nos
  dois, fuja de carro-forte até o sítio. Fim do capítulo 3.
- **Limites:** os uniformes ainda não mudam a roupa; o capítulo 4 ("A serra
  e o aeroporto") ainda estava sendo escrito (saiu na v0.35.0).

![A Contadora: o sedã cinza pelas ruas do Centro Antigo (v0.34.0)](docs/imagens/v0340-1-seguir.jpg)
![A Contadora: o encontro na Padaria Aurora (v0.34.0)](docs/imagens/v0340-2-padaria.jpg)
![A planta: o gerente pula do sedã e foge a pé (v0.34.0)](docs/imagens/v0340-3-gerente.jpg)
![O carro-forte e os vigilantes no pátio da Logística Maré Alta (v0.34.0)](docs/imagens/v0340-4-carro-forte.jpg)
![A equipe: a conversa com o Dedé na varanda do sítio (v0.34.0)](docs/imagens/v0340-5-planta.jpg)
![Maré Alta em silêncio: o carro-forte na frente do banco, de madrugada (v0.34.0)](docs/imagens/v0340-6-banco-madrugada.jpg)
![Maré Alta em silêncio: o Dedé abrindo o cofre (v0.34.0)](docs/imagens/v0340-7-cofre.jpg)
![Maré Alta na marra: rendendo o caixa do banco (v0.34.0)](docs/imagens/v0340-8-marra.jpg)

**v0.33.1 (06/12/2026), avião no celular:** decolar e subir ficou fácil.
- **Antes**, no celular, o analógico para cima no chão só acelerava: o nariz
  nunca levantava e o avião não decolava. No ar, segurar para cima empinava
  até perder a sustentação.
- **Botões Subir e Descer** aparecem dentro do avião. Segurar Subir acelera,
  decola sozinho quando tem velocidade e sobe sem perder a sustentação (o
  nariz para num ângulo de subida e desce um pouco se faltar velocidade).
  Descer tira motor e abaixa o nariz. O analógico para cima faz o mesmo que
  Subir.

**v0.33.0 (06/12/2026), online, fase 5 "assalto em grupo":** assaltar
com amigos divide o dinheiro.
- **A turma:** quem assalta uma loja, banco, lotérica, loja de tiro ou
  ambulante com amigos da sala a até 60 m (a pé ou esperando no carro da
  fuga) divide o dinheiro com eles.
- **Direto na carteira:** partes iguais (em dezenas de reais); quem
  assaltou fica com o que sobra da conta. Sozinho, o dinheiro cai no
  balcão, como antes.
- **A polícia vai atrás de todos:** cada amigo da turma ganha as estrelas
  do assalto. Avisos para quem assaltou, para a turma e para a sala.
- **O servidor confere** o valor (até o máximo de cada lugar), quem estava
  perto e o tempo entre assaltos (um a cada 10 s). Protocolo 3.

**v0.32.0 (06/12/2026), online, fase 4 "carona":** pegar carona no
carro de um amigo.
- **Subir:** a pé, perto do carro parado de um amigo, aparece "Pegar carona
  com Ana"; E (no celular, Usar) sobe. Cabem três de carona.
- **Ir junto:** quem dirige continua dirigindo; quem vai de carona tem a
  câmera atrás do carro e anda com ele pela cidade.
- **Descer:** E desce do lado do passageiro (com o carro devagar). Se quem
  dirige sai do carro ou da sala, quem está de carona desce junto.
- **Avisos** de quem subiu e desceu; a lista da sala mostra quem vai de
  carona com quem. De carona, ninguém leva tiro de amigo.
- **Limites:** só no carro (moto, barco e avião não); de carona não dá para
  atirar de dentro do carro.

**v0.31.0 (05/12/2026), online, fase 3 "polícia online":** as estrelas
de cada um aparecem para a sala.
- **Embaixo do nome:** quem tem a polícia atrás mostra as estrelas (★ a
  ★★★★★) em cima da cabeça.
- **No mapa de todos:** no minimapa e no mapa grande, o ponto do amigo
  procurado pisca em vermelho e azul, como sirene (mais rápido com mais
  estrelas); no mapa grande, as estrelas vão ao lado do nome.
- **Na lista da sala** (tela Online), as estrelas de cada um, as suas
  também.
- **Avisos para a sala:** "A polícia está atrás de Ana (2 estrelas)", "Ana
  agora tem 4 estrelas", "Ana despistou a polícia" e "A polícia pegou Ana".
- **Limite:** a polícia continua sendo de cada um; as estrelas só são
  mostradas, e a polícia do seu jogo não persegue o amigo procurado.

**v0.30.0 (05/12/2026), online, fase 2 "tiro entre jogadores":** no
online, a pistola, o soco e o carro valem nos amigos.
- **Tiro e soco nos amigos:** o mesmo dano das pessoas da cidade (a cabeça
  vale 3×, a pistola perde força longe, parede no meio segura a bala). A
  vida cai no jogo de quem levou, o colete segura parte, e quem chega a zero
  vai para o hospital.
- **Atropelar:** o carro ou a moto de um amigo que passa por cima de você a
  pé machuca e, rápido, derruba.
- **Barra de vida** embaixo do nome de cada amigo a pé.
- **Quem derrubou quem:** a sala inteira recebe o aviso ("Ana derrubou Beto
  a tiro"), e a tela Online mostra os abates e as quedas de cada um.
- **Ligar e desligar:** começa ligado; quem comanda a sala desliga ou liga
  na tela Online, e todos recebem o aviso.
- **O servidor confere cada golpe** (a sala com o tiro ligado, os dois a pé
  e de pé, a distância, o dano máximo da arma, até 8 por segundo) e só dá o
  crédito de derrubar a quem acertou nos últimos 10 s.
- **Limites:** só a pé contra a pé (no veículo, ninguém leva tiro de amigo);
  explosões não machucam os amigos; o servidor não confere parede no meio.
  Policiais e bandidos do seu jogo não atiram nos amigos, e derrubar um
  amigo não dá estrelas. Detalhes em `docs/design/online.md`.

**v0.29.0 (05/12/2026), passe visual no mapa todo:** a cidade inteira
ganhou as camadas do vídeo de referência do proprietário (forma, textura,
acabamento, luz e neblina), sem textura nova para baixar e sem pesar no
celular.
- **Sujeira em tudo:** paredes com manchas, umidade subindo do rodapé (ela
  acompanha a ladeira), escorrido escuro descendo de cada andar e
  rachaduras finas de perto. No asfalto: tons diferentes, remendos, óleo e
  rachaduras. Na calçada, sujeira; no telhado, limo e ferrugem. A mancha
  fica fosca e o óleo, liso.
- **Coisas de rua:** junto aos postes com calçada, lixeira (dá para bater
  nela), monte de sacos de lixo e bueiro na sarjeta. Nos prédios,
  aparelhos de ar-condicionado entre as janelas ou na varanda e cano de
  descida; nos sobrados do Centro Antigo e nos escritórios do Cais Velho,
  ar-condicionado também.
- **Luz que se vê:** cada poste da rua e da favela tem um halo em volta da
  lâmpada e um facho de luz até o chão. O facho é fraco com tempo seco e
  aparece mais com chuva e chão molhado.
- **Bruma da noite:** à noite o ar da cidade fica levemente alaranjado e
  as luzes de longe se apagam nele, como numa cidade úmida.
- **Janelas:** uma em cada três janelas acesas tem luz fria de TV ou LED.
- **Cor por bairro:** o Cais Velho fica frio e esverdeado, o Distrito
  Industrial apagado e o Centro Antigo quente. A cor muda aos poucos
  enquanto você anda.
- **Desempenho** (medido no navegador sem placa de vídeo, perfil Baixo,
  nos mesmos pontos e horas):
  - tempo até a tela de título praticamente igual: de 8,9 a 9,8 s antes e
    9,8 s depois;
  - as pessoas da rua, que chegam com o jogo já aberto, levam de 2 a 5 s a
    mais;
  - de 1 a 4% mais triângulos e 2% mais chamadas de desenho;
  - o mesmo tempo de quadro (a diferença ficou dentro da variação entre
    uma medida e outra).

  Os detalhes novos só são desenhados de perto.
- **Limites:** a sujeira é feita pelo shader, não pintada à mão (o
  escorrido cai de cada andar, não de cada janela). O halo e o facho não
  iluminam nada (quem ilumina é a luz do poste). A lixeira não cai com
  batida e o saco não voa. Só três bairros têm cor própria. Detalhes em
  `docs/design/passe-visual.md`.

![Avenida da orla à noite, antes do passe visual (v0.29.0)](docs/imagens/v0290-avenida-noite-antes.jpg)
![Avenida da orla à noite, depois: halo e facho nos postes e lixeira junto ao poste (v0.29.0)](docs/imagens/v0290-avenida-noite-depois.jpg)
![Rua comercial de dia, antes (v0.29.0)](docs/imagens/v0290-rua-comercial-antes.jpg)
![Rua comercial de dia, depois: lixeira junto ao poste (v0.29.0)](docs/imagens/v0290-rua-comercial-depois.jpg)
![Centro Antigo com chuva à noite: luz quente, facho dos postes e chão molhado (v0.29.0)](docs/imagens/v0290-centro-chuva-noite.jpg)
![Favela à noite vista de cima, com os pontos de luz dos postes (v0.29.0)](docs/imagens/v0290-favela-noite.jpg)

**v0.28.0 (05/12/2026), online, fase 1 "cidade com amigos":** jogar com
amigos na mesma cidade, até 8 por sala.
- **Como jogar junto:** no menu (título ou pausa), **Online**. Escolha um
  nome e toque em **Criar sala**: sai um código de 5 letras (ex.: `K7M2P`).
  Mande o código para os amigos; eles abrem o jogo, tocam em **Online**,
  digitam o código e tocam em **Entrar**.
- **Um vê o outro na cidade:** a pé (andando, correndo, pulando, nadando,
  mirando), de carro, de moto (sentado, com as mãos no guidão), de lancha e
  de avião, com o mesmo modelo e a mesma cor. O nome de cada um aparece em
  cima da cabeça, na cor do jogador, e um ponto com o nome aparece no
  minimapa e no mapa grande.
- **Chat:** no computador, **T** abre e **Enter** manda; no celular, o
  botão **Chat**. Enquanto você digita, o personagem não anda.
- **Avisos** quando alguém entra ou sai. A **hora e o clima** são os de
  quem criou a sala; se essa pessoa sai, a sala passa para quem está nela
  há mais tempo.
- **Cada um com o próprio jogo:** dinheiro, missões, carros, casas,
  polícia, pedestres e trânsito continuam sendo de cada um. Os veículos
  parados são os mesmos para todos: quando um amigo pega um carro, barco ou
  avião parado, a cópia some do seu jogo (não ficam dois um dentro do
  outro).
- **Servidor gratuito:** fica no Render e dorme quando ninguém joga. A
  primeira entrada do dia pode levar até 1 minuto (a tela avisa que está
  acordando o servidor).
- **Limites desta fase:** ainda não há tiro nem soco entre jogadores, não
  dá para entrar no carro do amigo, e as estrelas da polícia são de cada
  um. Isso vem nas próximas fases (PvP, polícia online, carona e crimes e
  assaltos em grupo). Se a conexão cair, é preciso entrar na sala de novo
  pelo menu. Detalhes em `docs/design/online.md`.

**v0.27.0 (05/12/2026), capítulo 2 da história: "Cais Velho".** O Vando
quer o porto, e você vira a ponta de lança dele contra os do Cais, a turma do
Moreira. Abre quando o capítulo 1 termina (quem já terminou continua de onde
parou, com o capítulo 2 liberado). São cinco missões novas:
- **Carga na serra (Vando, R$ 900):** um caminhão baú dos do Cais parado na
  via expressa, com três armados em volta que atiram em você. Derrube a
  escolta, suba no caminhão (modelo novo: 7,4 m, pesado e lento), despiste a
  polícia (o caminhão tem rastreador) e leve-o à borracharia.
- **Maré cheia (Cação, R$ 800):** pegue a lancha "emprestada" na Colônia e
  persiga a lancha do contrabando em mar aberto. Fique perto dela por 3
  segundos: eles desligam o motor e pulam na água. Pare do lado e aperte
  **E** para passar de uma lancha para a outra sem cair no mar (vale para
  qualquer barco parado do lado). Leve a carga à Colônia.
- **Armazém (Vando, R$ 1.500):** seis armados no pátio de um depósito de
  contêineres no Distrito Industrial. Limpe o pátio, reviste a guarita e ache
  o caderno de contas do Moreira, onde um "Insp. B." aparece toda semana.
  Escolha: pedir desconto na dívida ou perguntar o que o Vando vai fazer.
- **Recado (Dona Zélia, R$ 600):** o Moreira quer conversar a sós no píer da
  Lagoa e propõe que você passe para o lado dele. **Escolha:** entregar o
  Moreira (os capangas abrem fogo) ou fazer acordo e voltar ao Vando como se
  nada tivesse acontecido.
- **Esconderijo (Dona Zélia, R$ 300):** a chave do Sítio do Durval, nos
  Sítios do Vale. Fim do capítulo 2.
- **O esconderijo:** a rede da varanda passa 8 horas, enche a vida e salva o
  jogo; o baú guarda munição e colete. O sítio aparece no minimapa e no mapa
  grande (ícone "E").
- **Limites:** a dívida ainda não tem contador (o desconto fica só gravado);
  o sítio não guarda carro nem dinheiro; se a lancha do contrabando chegar
  ao fim da rota, a missão falha e é preciso começar de novo.

![O caminhão baú parado na via expressa da serra, com a escolta armada correndo em volta](docs/imagens/v0270-1-escolta.jpg)
![O caminhão entregue na frente da Borracharia do Zeca](docs/imagens/v0270-2-entrega.jpg)
![Em mar aberto: a lancha do contrabando à frente, com o marcador da missão](docs/imagens/v0270-3-lancha.jpg)
![O pátio de contêineres dos Armazéns Gerais Oeste, no Distrito Industrial](docs/imagens/v0270-4-patio.jpg)
![O Moreira no píer da Lagoa, com a escolha: fazer acordo ou contar tudo ao Vando](docs/imagens/v0270-5-moreira.jpg)
![O Sítio do Durval, o esconderijo do fim do capítulo 2](docs/imagens/v0270-6-sitio.jpg)

**v0.26.0 (05/12/2026), polícia aérea:** o helicóptero da polícia, que
entra nas estrelas altas.
- **Com 3 estrelas, vem o helicóptero:** chega de longe (aviso e ícone no
  minimapa) e dá voltas em cima de você, sempre acima dos prédios. Vendo
  você de cima, a polícia não perde o rastro: o alerta não baixa.
- **À noite, o holofote:** um facho de luz procura você. Só quem está no
  círculo claro é visto; correndo ou acelerando o carro, você sai do facho
  até ele te achar de novo. Dentro de loja ou casa, de cima ninguém vê.
- **Com 4 estrelas, o atirador da porta abre fogo.** Parado embaixo dele,
  mais ou menos um tiro em três acerta; correndo de carro, quase nunca.
- **Dá para derrubá-lo:** umas 15 balas (prédio no meio segura a bala).
  Ele solta fumaça, pega fogo, gira, cai e explode. É crime contra a
  polícia: o alerta sobe, e depois de um tempo vem outro.
- **Alerta abaixo de 3:** ele vai embora.
- **Limites:** um helicóptero de cada vez; ele não pousa nem desce
  policiais; no perfil Baixo o holofote não ilumina em volta (só o facho e
  o círculo); ainda não há polícia de barco nem helicóptero para pilotar.

![O helicóptero da polícia dando voltas em cima do jogador, acima dos prédios da orla](docs/imagens/v0260-1-rodando.jpg)
![De perto: o helicóptero branco e azul da polícia, com o rotor girando](docs/imagens/v0260-2-de-perto.jpg)
![À noite, o facho do holofote acha o jogador na areia](docs/imagens/v0260-3-holofote.jpg)
![Derrubado a tiros: o destroço pegando fogo na areia](docs/imagens/v0260-4-abatido.jpg)

**v0.25.0 (05/12/2026), crimes na rua:** primeira parte do "mapa mais vivo",
sem sair do crime. De tempos em tempos, perto de você, acontece alguma coisa
na calçada (à noite, mais vezes).
- **Assalto:** um trombadinha corre até um pedestre, puxa a bolsa e foge
  pelas calçadas. Aparece o aviso "Pega ladrão!" e um ponto laranja no
  minimapa. Às vezes um **policial** vem correndo atrás: se alcança, o ladrão
  fica agachado, rendido, e depois vai embora com ele.
- **Você escolhe:** derrube o ladrão (um soco basta) e ele larga a bolsa no
  chão; o dinheiro (R$ 40 a 180) fica para você. Bater no ladrão em fuga
  **não é crime**; atirar nele ou matá-lo, é, como bater na vítima.
- **Briga:** dois pedestres se estranham, se encaram e saem no soco. Quem
  apanha mais desiste e foge. Entrar na briga é agressão, como sempre.
- **Limites:** é a primeira parte do mapa mais vivo. Ainda não há
  ambulância vindo socorrer quem caiu, gente parada assistindo à briga, nem
  crimes de rua em que o jogador seja a vítima.

![Pega ladrão: o trombadinha foge com a bolsa, com o aviso e o ponto no minimapa](docs/imagens/v0250-1-pega-ladrao.jpg)
![O policial correndo atrás do ladrão](docs/imagens/v0250-2-policial-atras.jpg)
![Ladrão preso, agachado, com o policial do lado](docs/imagens/v0250-3-preso.jpg)
![Briga na calçada: os dois saem no soco](docs/imagens/v0250-4-briga.jpg)

**v0.24.0 (05/12/2026), barcos e lanchas:** quinta parte dos pedidos novos.
- **Três barcos pilotáveis:** a **Lancha Arraia 26** (rápida: até uns 75
  km/h, levanta o bico e planeia), o **Barco Garoupa** (de pesca, lento e
  pesado) e o **Bote Siri** (pequeno, entra no raso). O casco sobe e desce com
  a onda, empina ao acelerar e deita para dentro na curva.
- **Marina do Cais:** um píer de madeira descendo do cais por uma rampa, com
  dedos dos dois lados e seis barcos amarrados nas vagas. Na ponta oeste da
  praia, ao lado da pedra, a **Colônia de Pescadores**, com dois botes e um
  barco de pesca fundeados. Mais dois barcos da IA passeiam ao largo.
- **Pilotar:** chegue perto e aperte **E** (ou o botão no celular). **W**
  acelera, **S** freia e dá ré, **A**/**D** viram; no controle, gatilhos e
  analógico. O painel mostra a velocidade e o casco (no lugar da lataria);
  barco não usa gasolina.
- **Batidas e encalhe:** bater no píer, nas pedras das pontas da praia ou em
  outro barco estraga o casco; com o casco zerado o barco afunda (e volta
  para a vaga depois). No raso o barco **encalha** na beira (não sobe na
  areia): dê ré para sair.
- **Esteira:** espuma branca atrás da popa e dois rastros em V, em cima da
  onda; mais rápido, mais comprida.
- **Sair do barco:** perto do píer, do cais ou da areia você desce em
  terra; senão cai na água nadando e pode voltar a bordo pelo **E**. Longe
  da costa (fora de onde dá para nadar) o jogo não deixa pular.
- **Fuga pelo mar:** a polícia não tem barco. Ao largo (água funda) e sem
  ser visto, o alerta some 2,5 vezes mais rápido.
- **Mapa:** marina e colônia com ícone próprio (Ba) e nome.
- **Correções:** andando no cais ou no píer, acima da água, o jogador não
  "nada" mais em pé (o jogo usava a fundura do mar embaixo da estrutura). As
  **pedras das pontas da praia** ganharam colisão: antes o jogador (e os
  barcos) passavam por dentro delas; quatro guarda-sóis que tinham ficado lá
  dentro desde a praia maior saíram (são 280 agora) e os banhistas não
  aparecem mais dentro delas.
- **Desempenho:** a entrega soma menos de 1% dos triângulos da cena. Barcos
  a mais de 650 m da câmera não são desenhados.
- **Limites:** a batida é medida em dois pontos do casco (proa e centro), e
  os barcos parados não são empurrados; do mar não dá para subir no píer
  (só voltando ao barco); o piloto do Garoupa fica escondido na cabine; os
  barcos da IA fazem sempre a mesma volta.

![A Marina do Cais vista de cima](docs/imagens/v0240-1-marina.jpg)
![O píer, ao nível do piso](docs/imagens/v0240-2-pier.jpg)
![Lancha planando a 75 km/h, com o painel de barco](docs/imagens/v0240-3-lancha-planando.jpg)
![Lancha na curva, deitando para dentro](docs/imagens/v0240-4-lancha-curva.jpg)
![A lancha vista de fora, com a esteira](docs/imagens/v0240-5-lancha-de-fora.jpg)
![Colônia de Pescadores, ao lado da pedra da ponta](docs/imagens/v0240-6-colonia.jpg)
![Marina e colônia no mapa](docs/imagens/v0240-7-mapa.jpg)

**v0.23.0 (05/12/2026), praia maior:** quarta parte dos pedidos novos.
- **Areia 30 m mais larga** (a beira foi de 58 m para 88 m do calçadão) e
  **mais comprida** (de 840 m para 1 040 m, até as pedras das pontas). O mar,
  as ondas, a linha d'água e o nado foram junto.
- **Quatro quiosques novos** nas pontas (Canto da Pedra, Restinga, Maresia e
  do Farol), funcionando como os antigos. Agora são **284 guarda-sóis**
  (eram 116) e **cinco postos de guarda-vidas** (eram três).
- **Quadras na areia:** duas de vôlei e duas de pelada. Quando o jogador
  chega perto, aparece gente jogando: vôlei de dupla e pelada de 3 contra 3,
  com bola, saque, toque, passe, chute e gol. Um tiro perto para o jogo, e
  os jogadores fogem como os outros banhistas.
- **Correções:** a faixa escura que aparecia no mar raso, vista de longe, e
  um defeito antigo em que algumas pessoas apareciam sem corpo (só com roupa
  e cabelo).
- **Limites:** só há esportes nessas quatro quadras, e o jogador não entra
  no jogo. No Alto e no Ultra fica uma emenda fraca no mar, a uns 114 m do
  calçadão. Barcos e lanchas são a próxima entrega.

![A praia maior vista do alto](docs/imagens/v0230-1-praia-do-alto.jpg)
![Quiosque do Farol, na ponta leste](docs/imagens/v0230-2-quiosque-ponta.jpg)
![Vôlei de dupla na areia](docs/imagens/v0230-3-volei.jpg)
![Pelada do Canto](docs/imagens/v0230-4-pelada.jpg)
![O mar raso sem a faixa escura](docs/imagens/v0230-5-mar.jpg)
![As quadras no mapa](docs/imagens/v0230-6-mapa.jpg)

**v0.22.0 (05/12/2026), comunidades novas nos morros:** terceira parte dos
pedidos novos, "mais favelas nos morros", com o foco no crime.
- **Morro do Guindaste** (oeste, perto do Cais Velho) e **Morro do Sino**
  (leste, perto do Centro Antigo): duas favelas novas nas encostas, com
  ~700 casas cada, ruas, ladeiras e becos, como as antigas.
- **Estrada de acesso** subindo pelo pé de cada uma (Estrada do Guindaste e
  Estrada do Sino), com três entradas para dentro do morro, sem degrau.
- **Facção nova, as Jararacas** (roxo, da Cida Jararaca), rivais, no
  Guindaste; os **Carcarás** ganham o Sino. Mais seis pontos (agora são
  doze), com pichação, falas e ícone próprios; dá para tomar, e elas
  retomam com o tempo.
- **Limites:** dentro das novas não há lojas nem missões; as facções ainda
  não brigam com a polícia nem entre si.

![Morro do Guindaste e a estrada de acesso](docs/imagens/v0220-1-guindaste-de-cima.jpg)
![Entrada do Guindaste vista da estrada](docs/imagens/v0220-2-guindaste-entrada.jpg)
![Ponto das Jararacas](docs/imagens/v0220-3-ponto-jararacas.jpg)
![Morro do Sino](docs/imagens/v0220-4-sino-de-cima.jpg)
![Ponto dos Carcarás no Sino](docs/imagens/v0220-5-ponto-sino.jpg)
![As quatro comunidades no mapa](docs/imagens/v0220-6-mapa.jpg)

**v0.21.0 (05/12/2026), facções nas comunidades:** segunda parte dos
pedidos novos, "pontos de facção em mais favelas", com o foco no crime.
- **Duas facções fictícias:** os **Tubarões** (azul, aliados, do Vando)
  no Morro do Sabiá e os **Carcarás** (laranja, rivais) na Pedra Alta.
- **Seis pontos**, três em cada comunidade: mureta pichada, barricada de
  pneus e tambores, mesa com rádio e três membros armados. No mapa, um **F**
  na cor de quem manda.
- **Rivais:** mandam ir embora; abrem fogo em quem chega perto demais, saca
  a arma à vista deles ou atira por perto, e chamam os pontos vizinhos.
- **Aliados:** cumprimentam e só atiram se forem atacados.
- **Tomar o ponto:** derrubando os três, o ponto vira dos Tubarões e o caixa
  da mesa fica para o jogador (R$ 600 a R$ 1.200 e 30 balas). Uns 15
  minutos depois, com o jogador longe, os Carcarás retomam.
- Também: a ambulância do Hospital da Orla, que tinha sumido na v0.20.0,
  voltou.
- **Limites:** a polícia e as facções ainda não brigam entre si; não há
  missões de facção.

![Ponto dos Carcarás](docs/imagens/v0210-1-ponto-rival.jpg)
![Ponto dos Tubarões](docs/imagens/v0210-2-ponto-aliado.jpg)
![Tiroteio no ponto rival](docs/imagens/v0210-3-tiroteio.jpg)
![Ponto tomado, com o caixa na mesa](docs/imagens/v0210-4-ponto-tomado.jpg)
![Pontos no mapa](docs/imagens/v0210-5-mapa.jpg)

**v0.20.0 (05/12/2026), imóveis e esconderijos:** primeira parte dos
pedidos novos, "comprar casas", com o foco no crime.
- **Três imóveis à venda**, trancados e com placa VENDE-SE: Quitinete da
  Ladeira (R$ 1.500, na encosta), Apartamento do Jardim (R$ 6.000) e Loft da
  Orla (R$ 18.000, de frente para o mar). Paga com o dinheiro na mão e o
  resto sai do banco.
- **Vira esconderijo:** a porta abre, o ícone do mapa vira **E**, e dentro
  tem cama, armário de aço, cozinha, sofá, TV e cortinas.
- **Cama:** dormir passa 8 horas, enche a vida e salva o jogo (com a polícia
  atrás, não dá).
- **Armário:** guarda munição e colete, que a polícia não leva.
- **Sumir da polícia:** dentro de casa, sem ser visto, o alerta some 4 vezes
  mais rápido.
- **Limites:** os imóveis ficam na frente de loja dos prédios, são só três e
  ainda não dá para vender nem alugar.

![Quitinete à venda](docs/imagens/v0200-1-fachada-quitinete.jpg)
![Dentro do apartamento](docs/imagens/v0200-5-dentro-apartamento.jpg)
![Dentro do loft](docs/imagens/v0200-6-dentro-loft.jpg)
![Esconderijo no mapa](docs/imagens/v0200-7-mapa.jpg)

**v0.19.1 (05/12/2026), aviões novos:** a segunda parte do pedido "mais
tipos de carros, motos e aviões".
- **Garça 10**, bimotor turboélice executivo (asa baixa, cauda em T, duas
  hélices de quatro pás), parado na frente do hangar 2. Decola em cerca de
  340 m, e o som mistura o assobio da turbina com o ronco das hélices.
- **Fragata 190**, avião de linha de corredor único (dois motores embaixo
  das asas, winglets, fileira de janelas e portas), na vaga 2 do pátio. O
  maior e o mais pesado de pilotar: precisa de uns 950 m de pista, e entra
  e sai pela porta da frente.
- **Aviões de linha na IA:** dois dos três aviões que saem dos portões,
  decolam, dão a volta pelo mar e pousam agora são Fragatas, cada um com a
  sua pintura. O jatinho Albatroz continua no portão do meio.
- **Limites:** dá para pilotar os dois, mas não há passageiros nem missões
  com eles; a ponte de embarque não se move até a porta.

![Fragata 190 na vaga 2](docs/imagens/v0191-2-fragata-frente.jpg)
![Garça 10 na frente do hangar](docs/imagens/v0191-5-garca-frente.jpg)
![Fragata da IA decolando](docs/imagens/v0191-8-fragata-ia-no-ar.jpg)
![Pilotando o Fragata](docs/imagens/v0191-10-pilotando-fragata.jpg)

**v0.19.0 (05/12/2026), frota nova:** primeira parte do pedido "mais tipos
de carros, motos e aviões".
- **Três carros novos**, estacionados e no trânsito, todos dirigíveis: a
  picape **Caçamba** (caçamba aberta, cabine dupla, tração nas quatro), o
  esportivo **Relâmpago** (baixo, o mais rápido da cidade e raro na rua) e a
  perua **Viajante** (teto até a traseira).
- **Duas motos novas:** a scooter **Cometa** (rodas pequenas, escudo de
  pernas, assoalho para os pés, zumbido agudo) e a moto de trilha **Poeira**
  (alta, garfo longo, para-lama alto, escapamento subindo até a rabeta).
- A rua sorteia os modelos com peso: Brisa e Sereno continuam os mais
  comuns; o esportivo aparece pouco.
- Correção: a van Mutirão às vezes sumia do trânsito no perfil Baixo; agora,
  se nenhuma estiver rodando, o próximo carro é uma van.
- **Limites:** a caçamba não leva carga; não há terra nem física de fora de
  estrada para a trilha; os aviões novos ficam para a v0.19.1.

![A frota nova na orla](docs/imagens/v0190-1-fila.jpg)
![Caçamba aberta da picape](docs/imagens/v0190-3-cacamba.jpg)
![Esportivo Relâmpago](docs/imagens/v0190-4-esportivo.jpg)
![Perua Viajante](docs/imagens/v0190-6-perua.jpg)
![Na scooter Cometa](docs/imagens/v0190-12-na-scooter.jpg)
![Moto de trilha Poeira](docs/imagens/v0190-11-trilha-lado.jpg)

**v0.18.0 (05/12/2026), 15 estilos de gente:** o item 10 da lista.
- **15 estilos**, cada um com as suas roupas, calçados, acessórios e cores:
  praia, saída de praia, casual, esporte, social, executivo, operário,
  entregador, estudante, idoso, idosa, vestido, moda de rua, atendente e
  policial. Na rua aparece a mistura; na praia, roupa de banho e saída de
  praia; o policial e o atendente de balcão andam sempre de uniforme.
- **Quatro tipos de corpo:** magro, médio, forte e gordo (com barriga), nos
  dois corpos.
- **Roupas novas:** jaqueta (o paletó do executivo), colete (do policial e do
  operário), avental, saia, vestido, bota e chinelo.
- **Acessórios:** três bonés, chapéu de palha, capacete de obra, quepe,
  óculos de grau e escuros, mochila, mochila térmica de entrega, bolsa,
  corrente e as faixas refletivas do colete. Com chapéu, o cabelo fica curto
  por baixo.
- **Contatos da história** de roupa nova, sem mudar quem são: Dona Zélia de
  óculos, Seu Toninho e Dona Ivone de avental, Vando de corrente dourada e
  óculos escuros, Bigode de boné de aba reta.
- Tudo é feito por código a partir do mesmo modelo de pessoa: o download do
  jogo não cresceu, e cada pessoa custa quase o mesmo para desenhar.
- **Limites:** o tipo de corpo muda a largura, não a altura; a saia e o
  vestido não balançam; os acessórios não caem numa batida; os rostos
  continuam os mesmos dois; a barra da jaqueta e do colete fica serrilhada.

![Praia, saída de praia, casual, esporte e social](docs/imagens/v0180-1-estilos.jpg)
![Executivo, operário, entregador, estudante e idoso](docs/imagens/v0180-2-estilos.jpg)
![Idosa, vestido, moda de rua, atendente e policial](docs/imagens/v0180-3-estilos.jpg)
![Magro, médio, forte e gordo, de lado](docs/imagens/v0180-4-corpos.jpg)
![Mochila térmica, mochila, colete com faixa, colete da polícia e bolsa](docs/imagens/v0180-5-costas.jpg)
![Saia e vestido andando](docs/imagens/v0180-6-andando.jpg)

**v0.17.0 (04/12/2026), comércio nos bairros, caixas 24h e ambulantes:** o
item 2 da lista.
- **12 lojas de balcão** nos bairros novos, com nome, letreiro, toldo listrado
  e a frente do térreo aberta: compra-se pela calçada, com o atendente atrás
  do balcão. Centro Antigo: Bar do Arlindo, Lotérica Trevo da Sorte, Drogaria
  Santa Luzia e Lanchonete Matriz; Cais Velho: Lanchonete do Estivador,
  Mercadinho Maré Alta e Caça e Pesca Arpão (munição e colete); Jardim do
  Alto: Mercadinho do Alto e Farmácia Bem-Estar; Vila Aurora: Bar da Praça e
  Lotérica Aurora; Distrito Industrial: Lanchonete Turno da Noite.
- **Lotérica:** saque e depósito no balcão, como no banco (a mesma conta).
- **8 caixas eletrônicos 24h:** no pilar das duas lotéricas e dos dois
  mercadinhos e em quatro cabines na calçada da Avenida Maré Alta.
- **10 ambulantes com carrinho e guarda-sol:** seis no calçadão (pipoca,
  mate, milho, espetinho, cachorro-quente e açaí) e dois em cada praça (Largo
  da Matriz e Largo da Aurora). Vendem lanches que recuperam vida.
- **Assalto:** as lojas de balcão e os ambulantes também podem ser
  assaltados (mira no atendente até ele entregar o dinheiro; a polícia é
  chamada). A lotérica rende mais (R$ 500 a 1.200); o ambulante, pouco
  (R$ 40 a 150). Depois, o lugar fecha por uns minutos.
- No mapa e no minimapa: ícones novos para lotérica, caixa 24h e ambulante.
- **Limites:** não se entra nas lojas de balcão (a loja é rasa, só a parte
  atrás do balcão); os ambulantes ficam parados no lugar (não empurram o
  carrinho pela cidade); o caixa eletrônico não pode ser arrombado; os
  bairros da v0.9.0 ainda não têm posto de gasolina.

![Bar do Arlindo, no Centro Antigo](docs/imagens/v0170-1-bar.jpg)
![Ambulante de pipoca no calçadão](docs/imagens/v0170-2-ambulante.jpg)
![Lotérica Aurora, com o caixa 24h no pilar](docs/imagens/v0170-3-loterica.jpg)
![Espetinho na praça da Vila Aurora](docs/imagens/v0170-4-praca.jpg)
![Lanchonete Matriz à noite](docs/imagens/v0170-5-noite.jpg)
![Caixa 24h na calçada da orla](docs/imagens/v0170-6-caixa.jpg)

**v0.16.0 (04/12/2026), van e ambulância:** o item 3 da lista.
- **Mutirão**, uma van de passageiros (5,25 m, 2,3 m de altura, quatro
  janelas de cada lado), mais pesada e mais lenta que os carros. Aparece
  estacionada (1 em cada 7 vagas) e no trânsito (1 em cada 8 carros); dá para
  entrar, dirigir e tomar do motorista como qualquer carro.
- **Socorro**, a ambulância: a mesma van, branca, sem janelas atrás, com faixa
  vermelha, a palavra AMBULÂNCIA dos dois lados e giroflex vermelho e branco.
  Fica uma parada em cada um dos quatro hospitais (no pátio, ao lado da
  marquise do pronto-socorro; no da Orla, que não tem pátio, na vaga da rua).
  Dá para entrar e sair dirigindo: com o jogador dentro, o giroflex pisca e a
  sirene toca; ao sair, apaga.
- **Limites:** a sirene e o giroflex ligam sozinhos com o jogador dentro (não
  há botão para ligar e desligar); ambulâncias não andam sozinhas pela cidade
  nem atendem chamados; sem emblemas de serviço real (nada de cruz vermelha
  nem siglas).

![Ambulância parada no Hospital do Cais](docs/imagens/v0160-1-ambulancia.jpg)
![Van Mutirão estacionada](docs/imagens/v0160-2-van.jpg)
![Ambulância de noite, com o giroflex aceso](docs/imagens/v0160-3-noite.jpg)

**v0.15.2 (04/12/2026), fonte própria em todo o jogo:** a opção A, "Placa de
rua", escolhida pelo proprietário (decisão 30).
- **Big Shoulders Display** (letra alta e estreita, de placa de rua) nos
  títulos: menus, faixa da missão, nome do destino no marcador, mapa grande
  (título e nomes dos bairros e comunidades), velocímetro e as telas de preso
  e de hospital.
- **Barlow** na leitura: botões, painel (relógio, dinheiro, arma), objetivo,
  falas, escolhas, legendas, configurações, controles e os nomes de ruas e
  lugares no mapa e no minimapa.
- As duas têm licença livre (SIL Open Font License 1.1, em
  `assets/licenses.md`) e vão dentro do jogo (119 KB, só o alfabeto latino,
  com todos os acentos do português): nada depende de servidor de fora. Até
  as fontes chegarem, o texto aparece na fonte do aparelho e troca sozinho.
- **Limites:** letreiros, placas e fachadas dentro da cidade 3D continuam com
  as letras de cada lugar (fazem parte da cidade, não da interface).

![Painel, faixa da missão e marcador na fonte nova](docs/imagens/v0152-1-missao.jpg)
![Mapa grande na fonte nova](docs/imagens/v0152-2-mapa.jpg)
![Celular dirigindo, com o velocímetro na fonte nova](docs/imagens/v0152-3-celular.jpg)

**v0.15.1 (04/12/2026), aviões da IA no aeroporto:** o resto do item 5.
- Três jatinhos com pintura própria (vermelho, verde e grafite), cada um com
  seu portão. Eles saem de ré empurrados do portão, taxiam pelo pátio e pela
  pista de táxi paralela, esperam antes da pista, decolam rumo leste,
  recolhem o trem, fazem a curva por cima do mar, voltam pela perna do vento,
  fazem a curva base e pousam vindos do oeste, saem da pista pela ligação do
  meio e entram de nariz no portão. Ficam de 1 a 3 minutos parados e saem de
  novo.
- Regras de torre: um de cada vez na pista; quem chega no ar tem preferência
  (quem vai decolar espera no ponto de espera, e quem chega com a pista
  ocupada dá uma volta de espera sobre o mar); ninguém usa a pista com o
  jogador nela, a pé, de carro ou de avião. No pátio, quem sai e quem chega
  usam faixas diferentes, e quem tem outro avião logo à frente para.
- Ronco da turbina do avião da IA mais perto, mais fraco com a distância.
- **Limites:** os aviões da IA não batem no avião do jogador nem desviam
  dele no ar; no chão, param por outro avião da IA, mas não pelo jogador nem
  por carros (a caixa de colisão empurra). Não dá para entrar num avião da IA.
  Os portões dos aviões da IA são sempre os mesmos três.

![Avião da IA decolando](docs/imagens/v0151-3-decolagem.jpg)
![Aviões da IA nos portões](docs/imagens/v0151-5-portao.jpg)

**v0.15.0 (04/12/2026), aeroporto grande e dois aviões para pilotar:** pedidos
do proprietário "a pista bem maior, e não tem a parte interna do aeroporto…
o aeroporto bem maior" e "publica só com dois aviões".
- **Aeroporto Internacional Baía Serena**, numa planície nova no litoral
  oeste, depois do Cais Velho, ligada pela Avenida do Aeroporto: pista 09/27
  de 1,8 km com acostamento, luzes e faixas, pista de táxi paralela com cinco
  ligações, pátio com seis portões, cerca e portão de serviço.
- **Terminal de passageiros com saguão por dentro:** balcões de check-in com
  fila, painéis de voos, raio-x, área de embarque com cadeiras, café, esteiras
  de bagagem e vidro dos dois lados. Gente dentro (atendentes nos balcões,
  passageiros na fila, sentados e em pé), que aparece quando o jogador chega
  perto.
- **Em volta:** torre de controle com cabine de vidro e luz de obstáculo,
  dois hangares abertos para o pátio, quartel dos bombeiros com caminhão,
  estacionamento com postes e pontes de embarque em cada portão. Tudo com
  colisão e luz à noite.
- **Albatroz 7 (jatinho) e Bem-te-vi 4 (monomotor), para pilotar:** o
  jatinho fica no pátio, a leste dos portões, e o monomotor na frente do
  hangar 1. Perto deles aparece "Pilotar o…". Manete, nariz, inclinação das
  asas, leme e freio no teclado, no controle e no celular (comandos em
  Controles). O jatinho recolhe o trem sozinho longe do chão e baixa na
  aproximação; o monomotor tem trem fixo e hélice. Câmera atrás do avião,
  painel com velocidade, altitude e SOLO / TREM / VOO, som de turbina no
  jatinho e de motor a pistão no monomotor, luzes de navegação e farol
  piscando.
- **Batida:** pouso duro, asa no chão, sem trem, de bico, rápido demais, na
  água ou contra um prédio destroem o avião numa explosão; o jogador sai
  ferido (vai para o hospital). O avião volta para a vaga depois de um tempo,
  com o jogador longe.
- **Correção achada no teste:** as paredes invisíveis do limite do mapa (até
  400 m de altura, para quem anda e dirige) derrubavam o avião em pleno ar.
  Agora o avião passa por elas.
- **Limites:** os aviões da IA (taxiar, decolar, circuito e pousar) ainda não
  estão; vêm na próxima entrega. Batida no ar não deixa destroços caindo: o
  avião some na explosão. No celular, no ar, o manete fica onde estava na
  decolagem (o direcional vira nariz e asas; o botão Freio reduz). A câmera
  acompanha o rumo do avião, sem inclinar junto. Os aviões não batem um no
  outro nem nas árvores. Na qualidade Baixa, a névoa esconde a cidade lá de
  cima.

**v0.14.0 (04/12/2026), capítulo 1 "Dívida", a história no rumo do crime:**
pedido do proprietário "sobre o roteiro, tem que estar baseado em crime",
aprovado com a opção "reescreve o capítulo 1". O capítulo antigo ("Maré
Alta") saiu e entrou um capítulo novo, com abertura nova e 5 missões. O
protagonista volta ao bairro devendo R$ 40 mil ao Vando Tubarão e paga
trabalhando para ele.
- **Primeiro dia** (Dona Zélia): cobrar a "taxa" de três comércios da orla com
  o Cação e levar o dinheiro ao Vando, na Borracharia do Zeca. Escolha:
  apertar o Seu Toninho ou deixar pagar a metade.
- **Desmanche** (Vando): roubar um carro perto da Padaria Flor do Morro. O
  alarme chama a polícia, e o carro só é aceito dentro da borracharia sem
  polícia atrás.
- **Entrega no morro** (Vando): levar uma mochila de moto até o alto do Morro
  do Sabiá, passando por uma blitz.
- **Taxa de proteção** (Cação): a Dona Ivone se recusa a pagar. Escolha:
  quebrar o quiosque, pagar do próprio bolso ou avisar a Dona Zélia. A
  escolha muda como a Zélia trata o protagonista.
- **Primeiro assalto** (Cação): assaltar o caixa do Mercado Sol Nascente
  apontando a pistola para o atendente, fugir de carro e despistar a polícia.
  Quem foi apertado na primeira missão chama a polícia.
- As escolhas ficam gravadas e mudam falas, passos e o nível de alerta nas
  missões seguintes. Fora das missões, os quatro contatos têm bate-papo que
  muda com o que aconteceu.
- **Jogo salvo antigo:** o progresso da história do capítulo antigo é
  descartado e o capítulo novo começa da abertura. Dinheiro, banco, roupa e
  garagem continuam.
- **Correções achadas no teste:** a moto da missão nascia como carro e
  enterrada no chão; a câmera da conversa ficava atrás da parede da
  borracharia; as pessoas da missão longe do jogador sumiam antes de ele
  chegar.
- **Limites:** a dívida ainda não tem contador no jogo; o protagonista segue
  provisório (sem nome e sem gênero nas falas) até a escolha do proprietário.
  Detalhes em [`docs/design/historia.md`](docs/design/historia.md).

**v0.13.0 (04/12/2026), lado oeste e meio do mapa:** pedido do proprietário
"olha esse mapa, tem muita pouca coisa pra muito espaço. adicione mais".
- **Distrito Industrial**, ao lado do Cais Velho: 11 galpões (escritório na
  esquina, portões de enrolar, telhado de dente de serra), 3 fábricas
  (chaminé de tijolo, tanques e tubulação) e 2 depósitos de contêineres
  com guarita, holofote e portão. Os nomes nas placas são inventados
  (Metalúrgica Garça, Têxtil Alvorada, Transportes Cais Velho...).
- **Vila Aurora**, bairro de casas no meio do mapa (66 lotes): capela no
  largo, com coreto, bancos e árvores, e a Padaria Aurora com vitrine.
- **Lagoa das Garças**: lagoa de 224 × 80 m com água calma e ondinhas. Dá
  para entrar andando e nadar (3,5 m de fundura no meio) e sair por uma rampa
  de pedra. Em volta: pista de caminhada vermelha, 24 bancos virados para a
  água, árvores, píer de madeira com pedalinhos de cisne e um quiosque. O
  carro não entra na água.
- **Sítios do Vale**: 7 sítios cercados ao longo da estrada, com casa e
  varanda, horta, caixa d'água e, em alguns, um paiol.
- **Posto Gaivota** (posto de estrada, abastece e cobra como os outros) e uma
  **borracharia**.
- **Mapa e minimapa:** a lagoa aparece desenhada, com o nome dos bairros
  novos e o posto com o ícone de combustível.
- **Tecla K atira** (como o clique esquerdo), pedido do proprietário.
- **Imagem achatada ao virar o celular:** corrigido. Ao girar entre em pé e
  deitado, o aviso de mudança de tamanho às vezes chega antes de a tela
  mudar, e a imagem ficava achatada. Agora o jogo confere o tamanho da tela
  a cada quadro.

**v0.12.1 (04/12/2026), vibração e lataria mais forte:**
- **Vibração:** o celular ou o controle de videogame vibram quando o carro
  ou a moto batem e quando o jogador é atingido (soco, tiro, queda,
  explosão). Quanto maior a pancada, mais forte e mais longa a vibração.
- **Qual aparelho vibra:** o controle, se é com ele que você está jogando;
  senão o celular. Vale para controle por Bluetooth ou cabo.
- **Onde funciona:** no Chrome e no Edge (Android e computador). No iPhone,
  o Safari não deixa site nenhum vibrar o celular.
- **Para desligar:** Configurações → Vibração.
- **Lataria mais forte:** uma batida a 100 km/h num carro parado tirava uns
  31 pontos da lataria e agora tira uns 20. O carro só pega fogo com 40 tiros
  (antes, 29).

**v0.12.0 (04/12/2026), moto:** dá para pilotar moto. São dois modelos: a
Faísca, de rua (a mais comum), e a Ventania, esportiva e bem mais rápida. A
moto fica de pé sozinha e deita para dentro da curva (até uns 46°); parada,
apoia no descanso. O piloto vai sentado de verdade, com as mãos no guidão e
os pés nas pedaleiras. Batida forte derruba: o piloto é jogado para a frente
e se machuca conforme a pancada, e a moto fica deitada na rua (é só subir de
novo, quem sobe levanta). Uma em cada quatro vagas tem moto, e uma em cada
quatro no trânsito também, com piloto de capacete; parado perto de uma, dá
para tirar o piloto e sair com ela. Cada moto tem o seu ronco. Correções que
vieram junto:
- tomar o carro de um motorista do trânsito agora funciona (o aviso nunca
  aparecia);
- desde a v0.11.1, às vezes, conforme a ordem em que os arquivos terminavam
  de carregar, o boneco parado aparecia agachado no ar, e as animações das
  pessoas da rua saíam tortas do mesmo jeito. Corrigido.

**v0.11.1 (04/12/2026), carro estragado, gasolina e postos:** o carro agora
se estraga. Batida forte, tiro e explosão por perto tiram pontos da lataria
(0 a 100). Abaixo de 70 o carro fica amassado; abaixo de 35 solta fumaça do
capô e perde força; em 0 pega fogo, o motor morre e, uns segundos depois, ele
explode e fica queimado na rua (não dá para entrar). A explosão fere quem
está perto a pé, e quem fica dentro vai para o hospital. A viatura pegando
fogo sai da perseguição, e o motorista do trânsito larga o carro e foge. O
carro do jogador gasta gasolina: sem gasolina, o motor morre. Os postos
funcionam: parado embaixo da cobertura das bombas, o tanque enche e o
dinheiro sai (R$ 6,20 o litro). A oficina conserta o carro amassado (R$ 4 por
ponto). Embaixo do velocímetro, duas barras novas: gasolina e lataria. Os
postos aparecem no minimapa e no mapa grande (C verde).

**v0.11.0 (04/12/2026), hospitais, delegacias e presídio:** a cidade agora
tem prédios públicos de verdade, vários pelo mapa: quatro hospitais (Hospital
da Orla, Hospital do Cais, Hospital do Centro Antigo e Pronto-Socorro do
Alto), quatro delegacias (da Orla, do Porto, Central e do Jardim) e o
Presídio do Cais Velho. Cada um tem fachada própria e o nome no letreiro, que
acende à noite. Os hospitais têm faixa vermelha, a cruz no telhado, a
marquise do pronto-socorro e heliponto nos mais altos. As delegacias têm
faixa azul, brasão, luzes azuis na porta, mastros e uma viatura parada em
frente (dá para pegar). O presídio tem muralha com cerca no alto, quatro
guaritas com holofote, portaria com portão de chapa e três pavilhões. Quem
cai ferido acorda no hospital mais perto de onde caiu. Quem é preso com até
2 estrelas vai para a delegacia mais perto (fiança de R$ 150, perde a
munição de reserva). Com 3 estrelas ou mais, vai para o presídio (advogado
de R$ 400, perde toda a munição). A tela de aviso diz o nome do lugar, e a
saída é sempre no pátio ou na calçada, fora do prédio. No minimapa e no mapa
grande, H vermelho é hospital, D azul é delegacia e # é o presídio.

**v0.10.1 (04/12/2026), guia da missão e mapa grande:** rota pelas ruas no
minimapa até o objetivo, marcador na tela com o nome e quanto falta, e mapa
grande (M ou toque no minimapa) para marcar um destino. Ninguém atravessa
mais ninguém, e o hospital e a delegacia deixaram de devolver o jogador
dentro de um prédio.

**v0.10.0 (04/12/2026), abertura da história e conversas em cena:** um jogo
novo começa com uma abertura: a câmera sobrevoa a cidade (mar, estrada da
serra, Centro Antigo, morro, quiosque) enquanto a narração conta quem são os
Tubarões, e desce até as costas do protagonista. E passa um trecho, Espaço
pula tudo (no celular, o botão "Pular abertura"; na pausa também). As
conversas das missões viraram cenas: faixas pretas de cinema, o HUD some, o
jogador para de andar e a câmera enquadra quem fala, por cima do ombro de
quem ouve. O texto aparece aos poucos (E mostra tudo, outro E passa) e os
personagens gesticulam e balançam a cabeça. Em vários momentos o jogador
escolhe a resposta (números, setas, toque ou clique), e a escolha muda coisas:
na Taxa de proteção, "Calma…" faz um dos Tubarões desistir da briga, e pagar
os R$ 200 manda os três embora, mas a Dona Zélia não gosta. Fora das missões,
ela e o Seu Aníbal têm bate-papo com assuntos que mudam com a história.
(As missões e escolhas citadas aqui são do capítulo antigo, trocado pelo
capítulo "Dívida" na v0.14.0; as cenas e as escolhas continuam.) Na
tela de título, com um jogo salvo, aparecem "Continuar" e "Novo jogo"; o novo
jogo pergunta antes e lista o que vai ser apagado (missões, escolhas,
dinheiro, banco, carro na garagem, roupa). As falas ainda não têm voz: isso e
o protagonista aguardam a decisão do proprietário.

**v0.9.3 (04/12/2026), polícia perseguindo de carro:** a viatura agora
persegue de verdade. Ela vem pelas ruas pelo caminho mais curto até o
jogador, acima do limite da via. Perto e com o jogador à vista, sai da faixa
e passa a ser dirigida pela mesma física do carro do jogador: mira à frente,
tenta encostar na traseira, desvia de paredes e carros, dá ré quando fica
presa. No teste, ela ficou a no máximo 42 m de um carro a 115 km/h. Os
policiais só descem quando o jogador para ou sai do carro. Quem fica parado
no carro com a polícia do lado é preso. A partir do alerta 3, a polícia monta
um bloqueio com duas viaturas atravessadas na rua, uns 200 m à frente.
Também corrigimos dois defeitos antigos: o corpo invisível do personagem
ficava parado onde ele entrou no carro, como um poste em que os carros
batiam, e a barra de prisão nunca chegava ao fim (ninguém era preso).

**v0.9.2 (04/12/2026), iPhone fechando no Ultra:** o proprietário escolheu a
qualidade Ultra no iPhone e o jogo parou de abrir ("um problema ocorreu
repetidamente"). No Ultra, só as sombras ocupavam uns 256 MB de memória de
vídeo (4 mapas de 4096 × 4096), e o Safari fechava a página por falta de
memória. Como a escolha fica salva, a página fechava de novo a cada vez que
abria. Agora, no celular, Ultra e Cinematográfico usam as sombras, o reflexo
do céu e a distância de visão do Alto (uns 48 MB de sombra). Se a página
fechar sozinha mesmo assim, a próxima abertura baixa a qualidade (para a
automática do aparelho ou um nível abaixo) e avisa na tela de início. O
endereço https://gco-rio-unlimited.onrender.com/?seguro=1 volta a qualidade
para Baixo.

**v0.9.1 (03/12/2026), mapa novo, parte B:** a cidade deixou de ser um bloco de
prédios iguais. Dos 281 prédios de apartamentos, ficaram 200 (3 viraram torres
comerciais com mastro e 15 ganharam jardim na frente). No lugar dos outros
entraram 59 sobrados, 19 casas com muro, 3 galpões, uma igreja e 3 postos de
combustível, com cobertura iluminada, bombas, totem com preços e loja de
conveniência. As lojas onde se entra continuam no lugar. As ruas dos três
bairros e a via expressa ganharam 188 postes de luz: à noite não ficam mais
escuras. O mapa agora é desenhado por pedaços. De longe, as árvores ganham uma
copa simplificada, e no perfil Baixo some o que a névoa já apagou. Nas
vistas medidas, os triângulos desenhados por quadro caíram de 31% a 52%, o
que alivia o celular.

**v0.9.0 (03/12/2026), mapa novo, parte A:** pedido do proprietário ("não
tem vias longas, curvas intensas ou estradas, tudo padronizado"). A cidade de
antes continua igual, e o mapa cresceu em volta dela: de uns 1 km × 0,35 km
para 2,7 km × 1,2 km. São 26 vias novas e quase 10 km de asfalto. A Estrada do
Mirante sobe o morro com três cotovelos fechados. A Via Expressa Serra-Mar tem
pista dupla e canteiro, e passa de 80 km/h. Há também a Rotatória do Alto e
estradas pelo litoral até a Pedra do Farol. Três bairros com cara própria: o
**Centro Antigo**, com 273 sobrados coloniais, sacadas de ferro e a igreja
matriz numa praça; o **Jardim do Alto**, com 100 casas com muro e jardim; e o
**Cais Velho**, com armazéns, gruas e contêineres. Trânsito, polícia,
pedestres e minimapa funcionam nas vias novas. A montagem da colisão ficou
mais de 20 vezes mais rápida. À noite, os morros ao fundo ficam escuros, com o
brilho da cidade só no horizonte. Detalhes e limitações em
[`docs/FASE-01-PLANO.md`](docs/FASE-01-PLANO.md).

**v0.8.2 (03/12/2026), controles atualizados:** a tela de Controles agora
explica armas (socar, atirar, mirar, recarregar, trocar), o controle, o
celular, o carro, o balcão das lojas e as falas da missão. A seção do aparelho
em uso vem primeiro, e um teste confere que nenhum comando do jogo fica de
fora. O R3 do controle passou a recarregar. Próximas entregas, com estimativa:
mapa novo maior e variado, abertura da história e diálogos em cena (ver
[`docs/FASE-01-PLANO.md`](docs/FASE-01-PLANO.md)).

**v0.8.1 (03/12/2026), comunidades mais reais:** pedido do proprietário
("que favela estranha"). As casas agora ficam coladas umas nas outras ao
longo das ruas, ladeiras e becos, com a porta dando direto no caminho. Antes
eram caixas soltas e recuadas, com barro em volta. O miolo dos quarteirões
também foi preenchido: são 1815 casas jogáveis (antes 850). Andares de cima
avançam sobre a rua, e há lajes abertas, lajes com mureta, telhados de
fibrocimento e puxadinhos. Quase metade das casas tem o tijolo aparente com a
estrutura de concreto à mostra. Também há varais, antenas, ar-condicionado e
relógio de luz. As cores ficaram mais sóbrias, e os morros em volta ganharam
casas juntas como um tapete. Detalhes e medições em
[`docs/FASE-01-PLANO.md`](docs/FASE-01-PLANO.md).

**v0.8.0 (03/12/2026), história: capítulo 1 "Maré Alta":** três missões
no jogo, em sequência. Em **Primeiro dia** o jogador deposita o dinheiro da
Dona Zélia no banco. Em **Entrega no morro** leva o carro dela ao Boteco
Saideira contra o relógio. Em **Taxa de proteção** expulsa a turma dos
Tubarões e despista a polícia. Missões têm marcador amarelo no chão e no
minimapa, objetivo na tela, legendas, faixa de início e fim, falha (hospital,
delegacia, tempo) com nova tentativa, desistência na pausa e progresso
gravado. **Protagonista (3 propostas) e roteiro aguardam a aprovação do
proprietário** em [`docs/design/historia.md`](docs/design/historia.md).
(Este capítulo foi trocado pelo capítulo "Dívida" na v0.14.0.)

**v0.7.2 (03/12/2026), a cidade aparece no iPhone:** no iPhone do
proprietário a interface funcionava, mas a cena 3D ficava vazia. Agora o jogo
confere a imagem nos primeiros segundos e, se ela não aparecer, ajusta os
gráficos sozinho (efeitos de imagem simples, sem efeitos, qualidade Baixa) e
avisa. Um erro numa parte do jogo não para mais o desenho da cena: aparece na
tela e vai para o relatório de Meu aparelho. Nova opção "Efeitos de imagem"
nas Configurações.

**v0.7.1 (03/12/2026), sem tela preta no celular:** o jogo agora sempre
mostra algo enquanto carrega e explica quando algo dá errado: arquivo que não
chegou (tenta de novo sozinho), vídeo de abertura travado (é pulado), placa de
vídeo desligada pelo celular (aviso com Recarregar no Baixo) e navegador sem
WebGL. Detalhes em [`docs/FASE-01-PLANO.md`](docs/FASE-01-PLANO.md).

**v0.7.0 (03/12/2026), lojas, bancos, garagens e interiores:** 23
estabelecimentos fictícios onde se entra andando (padarias, lanchonetes,
mercados, farmácias, lojas de roupas, bancos, clube de tiro, bares, garagens e
oficinas), com vitrine de vidro, porta automática, móveis, luz própria,
atendente e clientes. Dá para comprar comida, remédio, munição, colete e roupa
nova; depositar e sacar no banco (o dinheiro rende e não se perde no hospital
nem na prisão); assaltar o caixa; guardar o carro na garagem (continua lá
depois de recarregar) e pintar o carro na oficina. Os botões de toque do
celular foram refeitos e não se mexem mais ao apertar. Corrigidos também:
quem brigava com o jogador agora foge quando ele saca a arma, e o clarão do
raio não pisca mais. Detalhes, testes e limitações em
[`docs/FASE-01-PLANO.md`](docs/FASE-01-PLANO.md).

**v0.6.0 (03/12/2026), correções pedidas pelo proprietário:** comunidades
nas laterais subindo o morro (casas, lajes, caixas d'água, ruas, ladeiras e
becos com escadaria, postes com fios), mar onde se entra andando e se nada
boiando com as ondas, praia com gente fazendo coisas diferentes, sangue de
verdade e pedestres que revidam, bonecos sem tremer e arma na mão, imagem
nítida no celular com a vida sempre visível, e som novo de motor, trânsito,
pneu, sirene e buzina (com lado, distância e efeito Doppler). Detalhes e
limitações em [`docs/FASE-01-PLANO.md`](docs/FASE-01-PLANO.md).

**Etapa 3 (realismo), primeira versão (v0.5.0):** relógio do jogo
andando sozinho, clima que muda (céu limpo, nublado, chuva, tempestade com
relâmpagos), chão molhado com poças e reflexos, ondas do mar e vento nas
palmeiras, faróis que iluminam a rua à noite e sons de chuva, vento, trovão,
grilos, pássaros e passos.
Etapas 1 (gráfico) e 2 (cidade viva: carros, pedestres, trânsito, combate,
polícia, dinheiro, HUD e minimapa) entregues antes. Detalhes em
[`docs/FASE-01-PLANO.md`](docs/FASE-01-PLANO.md).

| Fase | Nome | Status |
|------|------|--------|
| 00 | Foundation | Aprovada |
| 01 | First Playable | Em andamento (M1 e Etapa 1 concluídos; Etapas 2 e 3 em primeira versão; lojas e interiores na v0.7.0; capítulo 1 da história na v0.8.0; comunidades refeitas na v0.8.1; capítulo 1 refeito no rumo do crime na v0.14.0) |
| 02 | Living District | — |
| 03 | Rio Unlimited Alpha | — |
| 04 | Rio Unlimited Beta | — |
| 05 | Version 1.0 | — |
| 06 | Expansion | — |

## Como rodar

```bash
cd gco-rio-unlimited
npm install
npm run dev
```

Abra o endereço mostrado no terminal. Para testar no celular, use o endereço
de rede (ex.: `http://192.168.0.10:5173`) com o celular no mesmo Wi-Fi.

## Controles

| Ação | Teclado e mouse | Controle | Celular |
|------|-----------------|----------|---------|
| Mover | W A S D | analógico esquerdo | arrastar à esquerda |
| Olhar | mouse | analógico direito | arrastar à direita |
| Sprint | Shift | RB / R1 ou L3 | Correr |
| Pular | Espaço | A / ✕ | Pular |
| Agachar | C | B / ○ | Agachar |
| Andar devagar | Z | analógico leve | analógico leve |
| 1ª / 3ª pessoa | V | Y / △ | Câmera |
| Interagir / entrar e sair do carro ou do avião | E | X / □ | Usar / Sair |
| Escolher no painel da loja ou do banco | 1 a 9 ou clique (E fecha) | direcional + X | tocar no item |
| Mirar | botão direito do mouse | LT / L2 | segurar Atirar |
| Atirar / socar | K ou botão esquerdo do mouse | RT / R2 | Atirar |
| Recarregar | R | (automático) | (automático) |
| Trocar arma | Q | LB / L1 | Arma |
| Carro: acelerar / frear e ré | W / S | RT / LT | analógico |
| Carro: direção / freio de mão | A D / Espaço | analógico / A ✕ | analógico / Freio de mão |
| Avião: manete | W / S (segurando) | RT / LT | Subir / Descer (ou analógico para cima no chão) |
| Avião: nariz (↑ sobe) / asas / leme | ↑ ↓ / A D / ← → | analógico esquerdo | Subir / Descer ou analógico |
| Avião: freio | Espaço | A / ✕ | Freio |
| Pausar | Esc | Start | botão II |

## Documentação

| Documento | Conteúdo |
|-----------|----------|
| [`docs/FASE-00-FOUNDATION.md`](docs/FASE-00-FOUNDATION.md) | Análise tecnológica, arquitetura, riscos e escopo |
| [`docs/FASE-01-PLANO.md`](docs/FASE-01-PLANO.md) | Marcos da Fase 01, verificação e limitações |
| [`docs/design/decisoes-do-proprietario.md`](docs/design/decisoes-do-proprietario.md) | Respostas e decisões do proprietário, identidade visual |
| [`docs/tech/codigo.md`](docs/tech/codigo.md) | Comandos, estrutura do código, convenções |
| [`docs/adr/`](docs/adr/) | Decisões arquiteturais (tecnologia, repositório) |
| [`assets/licenses.md`](assets/licenses.md) | Origem e licença de assets externos |
