# Guia do código

## Comandos

```bash
npm install          # dependências
npm run dev          # servidor local (abre na rede: dá para testar no celular pelo IP)
npm run build        # verificação de tipos + build de produção em dist/
npm test             # testes de unidade (Vitest, sem navegador)
npm run test:e2e     # testes de ponta a ponta no Chromium headless (precisa do build)
npm run check        # tudo acima, na ordem
npm run screens      # capturas de referência em qualidade alta (tests/e2e/output/)
npm run test:load    # mede o carregamento (PC rápido, PC 10 Mbps, celular 4G com CPU lenta)
```

Parâmetros de URL úteis:

| Parâmetro | Efeito |
|-----------|--------|
| `?quality=low\|medium\|high\|ultra\|cinematic` | força o perfil gráfico |
| `?renderer=webgl2\|webgpu` | força o renderizador |
| `?hora=17.5` | hora do dia inicial |
| `?clima=limpo\|nublado\|chuva\|tempestade\|auto` | clima inicial (nos testes o padrão é céu limpo fixo) |
| `?relogio=1` | nos testes, deixa o relógio do jogo andar (por padrão fica parado) |
| `?benchmark=1` | roda o teste de desempenho ao abrir |
| `?autostart=1` | pula a tela de título |
| `?dynres=0` | desliga a resolução dinâmica |
| `?test=1` | modo de teste: expõe `window.__gco` e alerta módulos do motor não importados |
| `?intro=0` / `?intro=1` | pula / força a abertura em vídeo (o modo de teste pula por padrão) |

## Publicação

- **Público:** https://gco-rio-unlimited.onrender.com, site estático no Render
  (serviço `gco-rio-unlimited`). Comando de build:
  `cd gco-rio-unlimited && npm ci && npm run build`; pasta publicada:
  `gco-rio-unlimited/dist`. Atualiza automaticamente a cada push na branch.
- Quando o repositório próprio existir (ADR-0002), basta apontar o serviço
  para ele.
- **O link não "dorme".** No plano gratuito do Render, quem dorme depois de
  15 min sem visitas é o *serviço web* (servidor). Site estático fica na CDN
  e responde na hora (medido: 0,5 s; documentação: render.com/docs/free).
  Por isso não há robô "despertador" para o jogo: ele não teria efeito.
- **Cache:** `deploy/cache-headers.json` define por quanto tempo o navegador
  guarda cada pasta. `/assets/` (nome já traz o conteúdo), `/textures/` e
  `/intro/` ficam 1 ano; `/marca/` 1 dia; `index.html` segue o padrão (sempre
  confere). Texturas, vídeo e logo usam `assetUrl()` (`src/core/assets.ts`),
  que acrescenta `?v=<hash do conteúdo>` calculado no build: arquivo mudou,
  endereço mudou, nunca fica versão velha. Para aplicar as regras no Render:
  `RENDER_API_KEY=... node tools/deploy/render-headers.mjs` (`--dry-run` só
  mostra). Medido (celular 4G simulado): a volta ao jogo faz 1 pedido ao
  servidor em vez de 33; o tempo até jogar quase não muda porque, na volta,
  o que pesa é o processador montar a cidade e preparar os gráficos.

## Estrutura

```
src/
  main.ts                 ponto de entrada: cria a interface e o jogo
  config/game.ts          nome, versão e paleta (um lugar só)
  core/
    Game.ts               raiz de composição e laço principal
    EventBus.ts, events.ts eventos tipados entre módulos
    settings.ts           preferências do jogador (com validação)
    assets.ts             endereço de arquivos de public/ com selo de versão
    math.ts               utilidades puras e RNG determinístico
  platform/
    capabilities.ts       detecção do aparelho e classificação da GPU
    storage.ts            armazenamento local tolerante a falhas
    reload.ts             recarregar pedindo a versão nova ao servidor (uma vez só por minuto)
    crashGuard.ts         página que caiu (falta de memória): marca a sessão aberta/fechada; ao abrir depois de uma queda, baixa a qualidade (puro e testado)
    errors.ts             registro dos erros depois de começar (página, laço do jogo, motor gráfico: efeito que não compila vira uma linha com o nome e o erro) para o relatório e o aviso na tela
    input/                ações abstratas, teclado/mouse, controle e toque
  render/
    createEngine.ts       WebGL2 (padrão) ou WebGPU (experimental)
    quality.ts            perfis Baixo → Cinematográfico (no celular, Ultra e Cinematográfico com sombras e reflexo do Alto)
    DynamicResolution.ts  controlador de resolução dinâmica (puro)
    sun.ts                caminho do sol por hora do dia (puro, testado)
    Environment.ts        sol, luz ambiente, sombras (PCF/PCSS), reflexo do céu
    Sky.ts                céu físico (atmosfera) ou analítico, nuvens, estrelas, disco do sol
    TextureLibrary.ts     texturas fotográficas por perfil e materiais PBR completos
    PostFx.ts             ACES, gradação de cor, bloom, MSAA/FXAA, SSAO, raios de sol, reflexos em tela (chão molhado); modo simples (só cor)
    RenderWatchdog.ts     vigia da imagem: lê pixels nos primeiros segundos; se a cena não aparece, plano B (efeitos simples, sem efeitos, Baixo)
    Climate.ts            clima no jogo: estado, chuva, chão molhado, vento, relâmpagos, aderência dos pneus
    RainFx.ts             chuva: milhares de riscos numa chamada de desenho, posição calculada no shader
    weatherMaterials.ts   extensões dos materiais PBR: molhado e poças, vento nas árvores, ondas do mar (Gerstner)
    ssrPatch.ts           ajuste dos shaders de reflexo em tela do Babylon (só o chão reflete)
  physics/Physics.ts      Havok, colisão estática composta em pedaços de 100 m, raios, camadas (cenário, personagem, carros)
  vehicles/               carros: modelos gerados (carModel), física (dynamics, Vehicle), frota (VehicleSystem);
                          o carro aceita um motorista da IA (`pilot`) que dirige pela mesma física do jogador
  characters/             pessoas: carregamento (CharacterLibrary), roupas geradas (garments),
                          redirecionamento de animações (retarget), camadas de animação (layers), aparências (looks)
  npc/People.ts           pedestres, banhistas e policiais: navegação, travessia, fuga, atropelamento, morte
  npc/beach.ts, towels.ts gente na praia: lugares na areia e na água (puro), cangas e toalhas mescladas
  traffic/Traffic.ts      trânsito da IA: faixas, curvas, cruzamentos, distância, buzina; rota das viaturas,
                          encaixe de um carro solto de volta na faixa e ponto de bloqueio à frente
  combat/                 balística (pura), efeitos de tiro, CombatSystem (alvos, tiro, soco)
  police/                 nível de alerta (Wanted, puro), viaturas e policiais (Police: rota pelas ruas,
                          perseguição dirigindo pela física, parada, bloqueio) e a lógica pura da
                          perseguição (pursuit: caminho mais curto pelas ruas, motorista da viatura, regras)
  player/                 combate e vida do jogador (PlayerCombat), corpo com animações (PlayerAvatar)
  city/CityLife.ts        liga tudo: crimes → alerta, dinheiro, hospital, prisão, minimapa;
                          posição do jogador (a do carro, quando ele dirige)
  city/commerceRules.ts   regras puras do comércio: compra, banco (rendimento), assalto, roupas, pintura, vaga
  city/Commerce.ts        estabelecimentos em jogo: balcão, painel de compra, banco e caixa eletrônico,
                          assalto, atendente e clientes dentro, garagem que guarda o carro, oficina, gravação
  story/missions.ts       missões como dados e o andamento delas (puro, testado): passos, objetivo,
                          tempo, falha, progresso gravado, tempo de leitura das falas
  story/dialogue.ts       conversas como dados (v0.10.0, puro, testado): falas, narração, escolhas com
                          condição (marcas, dinheiro), efeitos (dinheiro, vida, turma que vai embora),
                          gestos, texto aos poucos (letras por segundo) e os enquadramentos da cena
                          (por cima do ombro, os dois de lado, plano aberto, regra dos 180°)
  story/prologue.ts       abertura da história (v0.10.0, puro, testado): os planos do sobrevoo pela
                          cidade, altura acima do relevo, e a descida até as costas do jogador
  story/chapter1.ts       capítulo 1 "Maré Alta": abertura, contatos e bate-papo com assuntos, conversas
                          com escolhas de cada missão, turmas, carro e as 3 missões
  story/Story.ts          missões no jogo: contatos parados no lugar, marcadores (anel, facho, losango),
                          turma e carro da missão, conversa em cena (câmera, faixas de cinema, gestos,
                          escolhas), abertura, legendas, faixas, objetivo, minimapa, gravação
  world/sky-time.ts       relógio do jogo e máquina de clima (puros, testados)
  world/pedacos.ts        mapa desenhado por pedaços (v0.9.1): distância até o pedaço, nível de detalhe
                          com folga, distâncias por perfil, grupos por célula (puro, testado)
  world/orla/
    layout.ts             layout de dados da orla, relevo da areia e do morro (puro, testado)
    kit.ts                utilidades compartilhadas (registro, instâncias, UV em metros, mescla,
                          instâncias divididas em pedaços e malhas que somem de longe)
    ground.ts             asfalto, ciclovia, calçadão, calçadas, areia, sinalização
    water.ts              mar (malha mais densa perto da praia, ondas de verdade) e espuma
    sea.ts                altura do mar e profundidade por ponto (pura): nado, boia, câmera acima d'água
    nature.ts             morros com mata, pedras, palmeiras, amendoeiras
    buildings.ts          prédios: 5 estilos, térreo/pilotis, recuos, varandas, toldos, letreiros,
                          jardim na frente (grama, arbustos, mureta com gradil), mastro das torres
    variedade.ts          variedade da cidade (v0.9.1): torres, jardins, sobrados, casas, galpões,
                          igreja e postos no lugar de prédios iguais (puro, testado)
    posto.ts              postos de combustível: pátio, cobertura, bombas, totem com preços, loja, luz
    props.ts              postes da cidade e das vias novas (luz à noite), bancos, quiosques, guarda-sóis
    textures.ts           texturas geradas por código (fachadas, calçadão, nuvens, espuma...)
    buildOrla.ts          orquestra os módulos e devolve a orla pronta
  world/places/
    places.ts             quais prédios viram estabelecimento, sala, porta, móveis, luminárias, itens (puro)
    structure.ts          casca da sala (piso, paredes, teto, vitrine, letreiro) e caixas de colisão (puro)
    light.ts              luz dos interiores "assada" nos vértices: manchas das luminárias, sombra de contato
    interiorGeo.ts        móveis e produtos gerados (balcões, gôndolas, araras, elevador de carro...)
    placeTextures.ts      cardápios, letreiros, atlas de produtos, pisos
    buildPlaces.ts        monta as cascas no carregamento e os móveis por perto; portas; exposição ao entrar
  world/favela/
    layout.ts             comunidades nas laterais: ruas, ladeiras, becos e casas coladas em lotes (puro, testado)
    terrain.ts            grade do relevo compartilhada com os morros (sem frestas na emenda)
    geo.ts                acumulador de geometria (caixas, prismas, barras) mesclada por material
    textures.ts           fachadas geradas (atlas de 6 colunas: janelas, porta, parede cega), telha de fibrocimento
    buildFavela.ts        terreno, ruas, escadarias, casas (balanço, mureta, telha, puxadinho), postes e fios, casas distantes
  world/regiao/           região em volta da cidade (v0.9.0): relevo, estradas e bairros novos
    plano.ts              bairros (Cais Velho, Centro Antigo, Jardim do Alto), costa, limites do mapa e o traçado das vias
    ruido.ts, spline.ts   ruído Perlin com semente; curvas Catmull-Rom, raio de curva e busca do ponto mais perto (puros)
    terreno.ts            relevo natural da região (morro antigo intacto perto da cidade, vale da via expressa, costões)
    rede.ts               vias suaves, encontros, alturas com rampa limitada, cortes e aterros (puro, testado)
    regiao.ts             junta relevo e rede: altura final e "o que tem aqui" (via, calçada, bairro) (puro)
    rotas.ts              vias da região no grafo do trânsito e calçadas na rede de pedestres (puro, testado)
    bairros.ts            lotes dos prédios ao longo das ruas, sem invadir via nem outro lote (puro, testado)
    postes.ts             postes das ruas dos bairros e da via expressa (puro, testado)
    buildRelevo.ts        malha do relevo em pedaços, pedra nas encostas, muro de arrimo nos cortes
    buildEstradas.ts      asfalto, calçada com meio-fio, pintura, mureta, guard-rail, cruzamentos, rotatória
    texturas.ts           telha colonial, chapa ondulada e gradil de ferro gerados por código
    buildBairros.ts       sobrados, igreja e praça, casas com muro, armazéns, escritórios, cais com gruas e contêineres, árvores
  character/
    PlayerController.ts   movimento sobre o controlador de personagem do Havok
    Avatar.ts             corpo provisório com animação procedural
    CameraRig.ts          câmeras 1ª/3ª pessoa com transição e anticolisão
  interaction/            contrato Interactable + escolha do alvo (puro)
  audio/AmbientAudio.ts   mar, cidade, chuva, vento, trovão, grilos, pássaros e passos sintetizados (WebAudio)
  audio/vehicleAudio.ts   motor (explosões + escapamento), pneus, vento, sirene, buzina e trânsito em volta,
                          com lado, distância e efeito Doppler (nós nativos, sem arquivos)
  ui/                     HTML/CSS sobre o canvas: telas, HUD, toque, abertura em vídeo (Intro.ts),
                          conteúdo da tela de Controles e da dica do começo (controlsHelp.ts, conferido por teste)
  debug/                  estatísticas de quadro, teste de desempenho, relatório
tests/
  unit/                   Vitest (Node, sem GPU)
  e2e/                    Playwright (Chromium headless): smoke, ui, drive (carro), city (cidade viva),
                          sea (mar e praia), weather (clima), interiors (lojas, banco, assalto,
                          garagem, oficina), chase (perseguição da polícia), story (as 3 missões
                          do capítulo 1 com conversas em cena e escolhas, PC e celular), abertura
                          (abertura da história, Continuar e Novo jogo), regiao (mapa novo), boot
                          (partida: arquivo que não chega, vídeo travado, placa de vídeo desligada,
                          sem WebGL), render (vigia da imagem e erros) e capturas
tools/pipeline/           texturas CC0 (textures.sh, pack_detail.py) e marca: vídeo, logo, ícones (brand.sh)
assets/source/marca/      originais do vídeo de abertura e da folha de marca
public/textures/          texturas prontas (1k = PC, 512 = celular)
```

## Convenções

- TypeScript estrito; nada de `any` sem justificativa.
- **Lógica pura separada do motor.** Layout, regras, matemática e escolhas
  ficam em funções sem Babylon, testáveis em Node.
- Módulos se comunicam por interfaces públicas e pelo `EventBus`. Nenhum
  módulo altera o estado interno de outro.
- Imports do Babylon são **seletivos** (`@babylonjs/core/<caminho>`) para
  reduzir o download. Quando um recurso precisa de um módulo "de efeito
  colateral", o modo `?test=1` avisa no console e o teste e2e falha.
- Física em passo fixo de 60 Hz (`deterministicLockstep`). Câmera e
  animações rodam depois da física, a cada quadro.
- Textos visíveis ao jogador em português do Brasil.
- Nenhum asset externo sem registro de origem e licença em `assets/licenses.md`.

## Lições registradas

- **Clima sem travar o jogo:** ligar/desligar uma luz ou mudar o tipo de
  neblina recompila todos os materiais. Por isso o farol do carro fica sempre
  ligado (intensidade 0 de dia) e a neblina é sempre exponencial (densidade 0
  com céu limpo). A luz do ambiente é aplicada a cada 0,5 s e o reflexo do céu
  é refeito no máximo a cada 4 s.
- **Reflexos em tela (SSR) do Babylon:** no buffer de geometria todo material
  tem F0 = 0,04, então o efeito roda em toda superfície e o desfoque mistura
  pixels sem reflexo (preto), deixando contornos escuros contra o céu. O
  `ssrPatch.ts` limita o reflexo ao chão (normal para cima, até 160 m) e
  corrige o desfoque e a composição. Se o Babylon mudar esses shaders, o
  ajuste não encaixa e os reflexos ficam desligados (o teste de unidade avisa).
- **Extensões de material (`MaterialPluginBase`):** o gerenciador lança erro se
  o plugin não for compatível com a linguagem do shader; os plugins só entram
  em materiais GLSL (no WebGPU experimental ficam de fora).

- **Carregamento:** não desenhar a cena enquanto os shaders compilam (as duas
  tarefas disputam a CPU/GPU e o tempo total piora muito). Dependências
  grandes (física) começam a baixar antes de tudo e a cidade é montada em
  paralelo. Ao gerar texturas, evitar desestruturar arrays por iterador no
  laço por pixel.

- **Texturas fotográficas:** a oclusão de ambiente embutida nas fotos (canal R
  do mapa ARM) escurecia demais a luz do céu em superfícies grandes e
  repetidas; fica desligada por padrão. Fotos de areia acinzentada precisam de
  tingimento forte para chegar ao tom da areia carioca.
- **Nuvens:** uma esfera em volta da câmera deixava as nuvens borradas e só no
  alto; uma camada plana alta acompanhando a câmera dá a perspectiva certa.
- **Materiais sem iluminação (StandardMaterial):** a textura emissiva é
  somada, não multiplicada. Para tingir nuvens, usa-se cor difusa × textura.

- **Superfícies quase coplanares:** um piso texturizado 5 mm acima de outro
  sumia a poucos metros (precisão de profundidade do pós-processamento). Pisos
  elevados agora usam meio-fio só nas bordas, sem sobreposição.
- **Controlador de personagem do Havok:** o detector de apoio tem folga.
  Sem ajuste, o pulo era "segurado" pelo chão e o personagem pousava
  pairando. Corrigido com trava de 0,18 s após o pulo e "cola" no chão por
  raios sob a sola.

- **Som sintetizado de motor:** uma onda dente-de-serra no tom da rotação
  soa como sintetizador. O que dá cara de motor é: pulsos de explosão (muitos
  harmônicos) passando por ressonâncias **fixas** do escapamento (o timbre
  muda com a rotação), um componente de meia ordem forte na marcha lenta,
  ruído que pulsa no ritmo das explosões e rodagem/vento pela velocidade.
  Saturação (WaveShaper) sobre onda quadrada só traz serrilhado (aliasing):
  a sirene não usa; o motor do jogador usa com sobreamostragem 2x.
- **Comunidades sem frestas:** o terreno fino das favelas compartilha a
  grade dos morros; os vértices da borda usam a altura e a normal
  interpoladas da grade grossa, senão aparecem rachaduras e degraus de luz.
- **Casas da comunidade em lotes (v0.8.1):** `layout.ts` põe as casas em
  três passadas. Primeiro os lotes de frente, ao longo de cada caminho (ruas
  antes, becos por último), com a fachada na beira. Depois as fileiras do
  miolo atrás de cada lote. Por fim as casas menores nos buracos que
  sobraram. Cada lote é um retângulo girado. Ele só entra se não cruza
  caminho (perímetro amostrado a cada 1,6 m) nem outra casa (teste de eixos
  separadores com 4 cm de folga) e se o morro não o enterra mais de dois
  andares. Balanço só onde o caminho é quase plano na frente, para a laje
  ficar a mais de 2,4 m do chão.
- **Fachada em vãos:** a imagem da fachada tem 6 colunas de 2,5 m (4 de
  janelas, a da porta e a parede cega) e repete a cada dois andares.
  `blockFaces` escolhe uma coluna por vão. No vão da porta a parede é cortada
  na altura: parede cega abaixo do piso, porta no térreo e janela acima.
  Sem isso a porta apareceria de novo dois andares acima. Nos perfis Baixo e
  Médio, as laterais e o fundo usam um quadrilátero só com colunas seguidas
  (sem passar pela da porta), para pesar menos.

- **Missões separadas do mundo:** `missions.ts` só enxerga um retrato do
  mundo (`WorldView`: posição, carro, velocidade, alerta, quem morreu, quantos
  da turma ainda estão) e devolve "próximo passo", "concluída" ou "falhou".
  Assim cada missão é testada em Node sem carregar o jogo. `Story.ts` monta o
  retrato a cada quadro e cuida do que aparece na tela.
- **Posição do jogador:** quem precisa saber onde o jogador está (pedestres,
  lojas, missões) usa `CityLife.playerPos()`, que devolve a posição do carro
  quando ele dirige. Os pés do jogador ficam parados enquanto ele está no
  carro.
- **Interação com prioridade:** quando dois alvos estão ao alcance (o caixa do
  banco e a ação da missão no mesmo balcão), `priority` decide. Cada ponto de
  prioridade vale cerca de 10 m de distância na escolha.
