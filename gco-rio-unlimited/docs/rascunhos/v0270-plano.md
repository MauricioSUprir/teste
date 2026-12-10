### Capítulo 2: Cais Velho (v0.27.0, 05/12/2026)

O capítulo 2 do roteiro aprovado ("Cais Velho"), o primeiro da fila da
história depois da polícia aérea: o Vando quer o porto, e o protagonista
vira a ponta de lança dele contra os do Cais, a turma do Moreira. O texto
completo (personagens, missões, escolhas e as diferenças em relação ao
roteiro) está em `docs/design/historia.md`.

**O que mudou para o jogador:**
- **O capítulo 2 abre quando o capítulo 1 termina.** A faixa do fim do
  capítulo 1 anuncia o capítulo 2, e o Vando e o Cação passam a ter missão
  (losango). Jogos gravados antes, com o capítulo 1 feito, continuam de onde
  pararam, já com o capítulo 2 liberado.
- **6. Carga na serra (Vando, R$ 900):** um caminhão baú dos do Cais parado
  no acostamento da via expressa, na altura da Lagoa, com três armados em
  volta. Chegando perto (uns 40 m), eles atiram. Derrubados os três, o
  jogador sobe no caminhão (modelo novo, o **Baú**: 7,4 m, 6,5 t, lento; só
  aparece nesta missão). O caminhão tem rastreador: a polícia vem (alerta
  2). Despistada, o marcador volta e leva à frente da Borracharia do Zeca,
  onde o caminhão é desmontado.
- **7. Maré cheia (Cação, R$ 800):** na Colônia, a lancha do Seu Didi boia
  ao lado dos barcos dos pescadores. Pilotando, a lancha do contrabando
  aparece longe, no leste, já fugindo pela costa sul, com o marcador em
  cima. Ficar a até 14 m dela por 3 s seguidos a alcança (a toda, a lancha
  do jogador é mais rápida; afastar zera a conta; se ela chegar ao fim da
  rota, fugiu e a missão falha). Alcançada, os dois desligam o motor e
  pulam na água. Parando do lado, **E** passa de uma lancha para a outra sem
  cair no mar ("Você passou para a Lancha…"), e isso vale para qualquer
  barco parado do lado. Depois, levar a carga à Colônia e falar com o Cação
  na areia. A lancha do Seu Didi fica no mar e some quando o jogador se
  afasta.
- **8. Armazém (Vando, R$ 1.500):** no depósito de contêineres Armazéns
  Gerais Oeste (Distrito Industrial), seis armados no pátio atiram. Pátio
  limpo, revistar a guarita perto do portão: o caderno do Moreira, com um
  "Insp. B." toda semana (quem soube do Brandão no capítulo 1 reconhece o
  nome). As sirenes vêm (alerta 2); despistar e levar o caderno ao Vando.
  Escolha: pedir desconto na dívida (fica gravada) ou perguntar o que ele
  vai fazer com o Brandão.
- **9. Recado (Dona Zélia, R$ 600):** o Moreira espera no píer da Lagoa das
  Garças com dois capangas armados (quietos durante a conversa, em cena).
  Ele propõe que o protagonista passe para o lado dele. Escolha: entregar o
  Moreira (ele vai embora e os capangas atiram) ou fazer acordo (todos vão
  embora, e o protagonista volta ao Vando como se nada tivesse acontecido).
- **10. Esconderijo (Dona Zélia, R$ 300):** a chave do Sítio do Durval, nos
  Sítios do Vale. Na varanda, "Abrir a casa com a chave da Dona Zélia". Fim
  do capítulo 2, com a faixa anunciando o capítulo 3.
- **O esconderijo:** a rede da varanda ("Deitar na rede") passa 8 horas,
  enche a vida e salva (não dá com a polícia atrás); o baú guarda munição e
  colete, como o armário das casas compradas. O sítio aparece no minimapa e
  no mapa grande (ícone "E", verde, "Seu esconderijo").
- **Assuntos novos nos bate-papos** (Zélia, Cação e Vando), e escolhas do
  capítulo 1 aparecendo no capítulo 2 (os do Cais, o Brandão, o quiosque,
  ter avisado a Zélia).

**Como foi feito:**
- `story/chapter2.ts` (novo): o capítulo inteiro em dados: os contatos, as
  cinco missões, as falas, as escolhas, os assuntos novos dos bate-papos, as
  turmas (escolta, pátio, Moreira e capangas), o caminhão, as duas lanchas e
  a rota da fuga, e o esconderijo (rede e baú).
- `story/book.ts` (novo): junta os capítulos (missões, contatos com os
  assuntos novos, as faixas de cada capítulo).
- `story/missions.ts`: o passo novo **alcançar** (ficar perto de um veículo
  que foge por um tempo; afastar zera; se ele sumir, falha), o `halt` (o
  barco que foge para quando o passo começa) e a turma "armado" no passo de
  derrubar.
- `story/Story.ts`: turmas armadas (atiram de até 34 m, com ataque ligado
  pelo passo), barcos da história (aparecem, fogem, param, ficam no mar e
  somem longe), os nomes de lote como alvo (o depósito, a borracharia, o
  sítio), o esconderijo (rede, baú, ícone nos mapas) e mais coisas na API
  de testes.
- `sea/BoatSystem.ts` e `sea/marina.ts`: barcos postos e tirados durante o
  jogo, a rota de ida (quem foge não volta ao começo e não freia perto do
  jogador), parar um barco da IA e passar de um barco para outro parado do
  lado.
- `vehicles/specs.ts`: o caminhão Baú (só nas missões, fora do trânsito).
- `world/regiao/bairros.ts` e `buildOeste.ts`: a conta da casa do sítio
  (porteira e varanda) e os nomes dos depósitos, iguais para o 3D e para a
  história.
- `city/Commerce.ts`: dormir no esconderijo e o painel do baú (o mesmo do
  armário das casas compradas).
- `ui/Ui.ts` e `ui/MapScreen.ts`: o ícone do esconderijo.
- `core/Game.ts`: `vehicle`, `boats`, `placeBoat`, `boatInput`, `seaAt` e
  `hurtPerson` na API de testes.

**Como foi verificado:**
- Tipos e unidade: `tsc` sem erros; unidade toda verde (668 testes em 71
  arquivos, contados no fechamento destes documentos, na v0.35.0).
  `chapter2.test.ts` (novo, 13 testes): a ordem dos capítulos; os assuntos
  novos só depois da missão certa; o assunto do Vando, conversado de
  verdade; as missões, quem passa e o que pedem; o caminhão e as lanchas; a
  rota da fuga; os passos alcançar, halt e armado; a porteira e a varanda do
  sítio no lote certo; jogos gravados antes; e cada uma das cinco missões
  rodando do começo ao fim (incluindo alcançar, afastar, fugir e os dois
  lados do Recado).
- Ponta a ponta, `story2.mjs` (novo, entra no CI): STORY2. Com o capítulo 1
  feito, o capítulo 2 abre; o caminhão aparece em pé no lugar; a escolta
  armada atira; o jogador sobe no caminhão, a polícia vem, o caminhão anda
  e para inteiro na frente da borracharia (R$ 900, caminhão desmontado); a
  lancha do Seu Didi na Colônia; a fuga em mar aberto; perseguir e
  alcançar; eles pulam na água e a lancha para; E passa de uma lancha para
  a outra; a entrega na Colônia (R$ 800); a lancha deixada some longe; o
  pátio com seis armados que atiram; a guarita; as sirenes; o desconto (R$
  1.500); o Moreira no píer, em cena, com os capangas quietos; entregar o
  Moreira e os capangas atirando (R$ 600); a porteira e a varanda (R$ 300),
  a faixa do fim do capítulo 2; a rede (8 horas, vida cheia, salvo) e o
  baú; tudo continua depois de recarregar; sem erros no console.
- Regressão no mesmo build: `story` 68/68 (o fim do capítulo 1 agora
  anuncia o capítulo 2), `rua` 26/26, REGR27.
- Fotos no perfil Alto em `docs/imagens/v0270-*`.
PERF27

**Problemas achados (e corrigidos):**
- **Entregar o caminhão matava o jogador.** O teste estacionava o baú de
  frente para a borracharia, e com 7,4 m ele entrava no telhado: a física
  o jogava longe, ele pegava fogo e explodia, e o jogador ia parar no
  hospital. O ponto da entrega agora fica na beira da calçada (4 m mais
  para a rua, porque o recuo do lote é de só 3 m), e o caminhão para de
  lado.
- **O esconderijo estava escrito como "no mapa", mas não aparecia.** Agora
  aparece no minimapa e no mapa grande.
- **O teste `rua.mjs` falhou no CI da v0.26.0** (a briga não começou em 240
  s: depois dos eventos anteriores, não havia dois pedestres calmos perto
  do ponto do teste). O teste agora troca de lugar a cada 40 s sem começar
  (três pontos da avenida). Não era defeito do jogo.
- Três erros do próprio teste novo: o losango de um contato só aparece com
  ele perto do jogador (o teste confere depois de ir até ele); o nome da
  lancha é "Lancha Arraia 26"; e o teste parava a 6 m do píer, fora dos 4 m
  da missão.

**Limites:**
- A dívida ainda não tem contador: o desconto do Vando fica só gravado.
- O sítio guarda munição e colete, mas não carro nem dinheiro; e não faz a
  polícia perder o rastro mais rápido.
- Se a lancha do contrabando chegar ao fim da rota, a missão falha (não dá
  para pegá-la depois).
- O lado "fazer acordo" do Recado só é testado na unidade; o teste de ponta
  a ponta segue o lado "entregar o Moreira".
- Os inimigos do capítulo usam o mesmo tiro dos membros de facção (sem
  cobertura nem granada).
