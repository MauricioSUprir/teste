# Fase 01: First Playable

Objetivo (do relatório da Fase 00, seção 10): um trecho de orla fictícia
jogável no PC e no celular, com personagem em 1ª e 3ª pessoa, um carro
dirigível, interação básica, HUD e menus.

## Etapas pedidas pelo proprietário (02/12/2026)

Depois do M1, o proprietário pediu para avançar nestas etapas (as quatro
primeiras nesta ordem; as demais foram acrescentadas depois e todas exigem
trabalho intensivo, não versões simplificadas):

| Etapa | Conteúdo | Status |
|-------|----------|--------|
| **1. Gráfico** | Texturas fotográficas, sombras suaves, céu físico com pôr do sol, nuvens, noite com janelas e postes acesos, mar turquesa com espuma, mata nos morros, praia com guarda-sóis, ciclovia, prédios em 5 estilos | **Concluída em 02/12/2026** |
| **2. Cidade viva e jogável** | Pedido ampliado em 02/12/2026: NPCs, carros, trânsito, armas, polícia, mapa além da orla e o laço de jogo de mundo aberto (ver plano abaixo) | **Em andamento** |
| **3. Realismo** | Ciclo dia/noite automático com relógio, clima que muda sozinho (nublado, chuva, tempestade), chão molhado com poças e reflexos, ondas do mar e vento nas árvores, faróis que iluminam a rua, sons de chuva, vento, trovão, bichos e passos (carro dirigível e trânsito já entraram na Etapa 2) | **Primeira versão pronta em 03/12/2026** (ver abaixo) |
| **4. História** | Protagonista (para aprovação), primeiro capítulo, primeira missão | **Capítulo 1 com 3 missões no jogo em 03/12/2026 (v0.8.0)**; abertura da história e conversas em cena com escolhas em 04/12/2026 (v0.10.0); guia da missão e mapa grande em 04/12/2026 (v0.10.1); roteiro baseado em crime proposto em `design/roteiro-crime.md`; protagonista, roteiro e vozes aguardam aprovação (ver abaixo e `design/historia.md`) |
| 5. Extensão do mapa | Novos bairros fictícios além da orla (centro histórico, lagoa, morro com comunidade, túnel, porto, rodovia), carregamento por regiões (streaming) para o mapa crescer sem pesar | Pedido em 02/12/2026 |
| 6. Fontes | Tipografia própria do jogo: fonte de títulos com a cara do logo e fonte de interface bem legível no celular, ambas com licença livre (OFL) ou criadas para o jogo, embutidas no pacote (sem depender de servidores externos) | Pedido em 02/12/2026 |
| 8. Qualidade dos personagens | Personagens realistas (protagonista e NPCs): corpo com esqueleto e pele, rostos, cabelos e roupas; personalizáveis (roupas, acessórios, cabelo, tom de pele) e adaptáveis (altura, biotipo, idade) por um gerador paramétrico, com níveis de detalhe para rodar no celular | Pedido em 02/12/2026: trabalho intensivo |
| 9. Movimento de tudo | Animações e física com acabamento: pessoas (andar, correr, gestos, transições suaves, pés no chão em rampas e degraus), carros (suspensão, rolagem, rodas, derrapagem), vida da cidade (pássaros, folhas, bandeiras, roupas no varal), mar (ondas que se movem de verdade, arrebentação, espuma), palmeiras ao vento | Pedido em 02/12/2026: trabalho intensivo |
| 7. Identidade própria | Guia de identidade do jogo: HUD e menus com estilo próprio, ícones, sons de interface e vinheta sonora, marcas/lojas/rádios fictícias, placas de rua e sinalização da cidade, tela de carregamento com arte própria | Pedido em 02/12/2026 |
| **Online** | Pedido de 05/12/2026: jogar com amigos. Fase 1 "cidade com amigos" (salas de até 8, ver os outros a pé e nos veículos, nome e ponto no mapa, chat); depois PvP, polícia online, carona e crimes em grupo | **Fase 1 no jogo em 05/12/2026 (v0.28.0)**; ver "Online, fase 1" abaixo e `design/online.md` |

Entregas fora das etapas:
- **Abertura em vídeo e logo oficial** (02/12/2026): vídeo enviado pelo proprietário
  toca com som depois do "toque para entrar", enquanto o jogo carrega por
  trás; pode ser pulado e desligado nas configurações. O logo do título vem do
  último quadro do vídeo (fundo transparente com base escura no contorno).

## Etapa 2: cidade viva e jogável (plano, 02/12/2026)

Pedido do proprietário: "junto com os NPCs vêm os carros, polícia, armas, e
deixar o jogo funcionável igual ao GTA", "expandir o mapa, o jogo não se
baseia só a uma orla" e "tudo com extrema qualidade".

**Regra de identidade:** o jogo terá o mesmo *tipo* de jogabilidade de mundo
aberto (andar, dirigir, combate, polícia que persegue, dinheiro, hospital),
mas com identidade 100% própria: nada de nomes, personagens, mapa, HUD
(por exemplo as estrelas de procurado), músicas, missões ou logotipos de
outras franquias. Cidade, bairros, marcas e lojas são fictícios.

| Módulo | Conteúdo | Recursos (licença) |
|--------|----------|--------------------|
| 2.1 Mapa ampliado | Bairro em grade atrás da orla: ruas paralelas e transversais com cruzamentos, faixas, calçadas, postes, árvores, nomes de rua fictícios; caráter diferente por faixa (comercial, residencial, encosta); morros recuados; **rede viária como grafo** (faixas, sentidos, cruzamentos) para trânsito e pedestres. Depois: túnel, centro, lagoa, porto, comunidade no morro e carregamento por regiões | Código próprio + texturas CC0 já usadas |
| 2.2 Carros | Modelos próprios (pintura com verniz, vidro, cromados, rodas com pneu, faróis e lanternas que acendem), física de suspensão por raios no Havok (tração, freio, freio de mão, derrapagem, rolagem), entrar/sair, câmera de perseguição, controles de teclado, controle e toque, carros estacionados pela cidade | Código próprio |
| 2.3 Pedestres | Pessoas com esqueleto e 46 animações (andar, correr, conversar, sentar, levar tiro, cair), variedade de pele, cabelo e roupa, andando pelas calçadas e atravessando nas faixas, fugindo de perigo; níveis de detalhe para o celular | Quaternius: *Universal Animation Library* e *Universal Base Characters* (CC0) |
| 2.4 Trânsito | Carros com IA nas faixas, semáforos, preferência, desvio, buzina, reação a batidas | Código próprio |
| 2.5 Combate | Soco e pistola: mirar por cima do ombro, atirar, recarregar, recuo, clarão, marcas de impacto, vida e colete, queda e morte | Animações CC0 + código próprio |
| 2.6 Polícia | Nível de alerta com visual próprio (sirene, não estrelas), viaturas e policiais que respondem, perseguição, bloqueio, prisão, fuga e esfriamento | Código próprio |
| 2.7 Laço de jogo | Dinheiro, HUD próprio, minimapa, morrer → hospital, preso → delegacia, salvar | Código próprio |

Cada módulo só é dado como pronto com testes automatizados, capturas
conferidas, medição de carregamento e quadros, e publicação no link.

### Andamento da etapa 2

| Módulo | Situação (02/12/2026) | Verificação |
|--------|-----------------------|-------------|
| 2.1 Mapa: bairro em grade | **Pronto**: 3 fileiras novas (comercial, residencial, encosta), 281 prédios, ruas com nomes fictícios, faixas, postes e amendoeiras, morros em volta, rede viária e de calçadas como grafo | 41 testes de unidade do mapa e do grafo; capturas 18 a 23 |
| 2.2 Carros | **Pronto (primeira versão)**: 3 modelos próprios (Brisa, Sereno, Trilha) gerados por código, pintura com verniz, rodas de liga; física de suspensão por raios, pneus com aderência e derrapagem, motor por potência, câmbio automático, freio, ré, freio de mão, freio motor; carros estacionados (14 a 40 conforme o perfil); entrar/sair, câmera de perseguição, painel, som do motor sintetizado, desvirar depois de capotar | 7 testes de unidade da física; `tests/e2e/drive.mjs` 11/11 (assentar, 0→52 km/h em linha reta, frear, ré, curva, sair); capturas 30 a 34 |
| 2.3 Pedestres | **Pronto (primeira versão)**: corpos CC0 (homem e mulher) com 30 animações redirecionadas no jogo, roupas geradas a partir do corpo (camiseta, regata, manga longa, bermuda, calça, short, tênis), 6 tons de pele, 8 penteados, barba, alturas; pedestres andando pela direita das calçadas, atravessando só com a faixa livre, parando para conversar, fugindo de tiros, atropeláveis; banhistas na areia | `tests/e2e/city.mjs` (andam pela calçada); capturas 40, 41, 50 |
| 2.4 Trânsito | **Pronto (primeira versão)**: carros da IA nas faixas (mão à direita), curvas suaves nos cruzamentos, um carro por vez no cruzamento, distância do carro da frente, param para pedestres e para o jogador, buzinam; o jogador pode tirar o motorista do carro (E); batida do jogador solta o carro para a física | testes de unidade das faixas e curvas; `city.mjs` (carros andando) |
| 2.5 Combate | **Pronto (primeira versão)**: soco (direto/cruzado) e pistola (12 + 48 balas, recarga, mira por cima do ombro com zoom, coice, erro de mira, tiro na cabeça, perda de força à distância), clarão, rastro, impactos, som sintetizado; ajuda de mira no toque e no controle; vida, colete, dano com efeito vermelho; morte → hospital | testes de unidade da balística; `city.mjs` (tiro derruba pedestre, munição) |
| 2.6 Polícia | **Pronto (primeira versão)**: nível de alerta 0–5 (crime precisa de testemunha; matar policial sobe mais; esfria quando a polícia perde o jogador de vista), viaturas próprias (branca, faixa turquesa, "POLÍCIA", giroflex) perseguindo pelas ruas, policiais descem, mandam parar e atiram; sirene; prisão → delegacia. **v0.9.3:** rota pelo caminho mais curto, viatura dirigida pela física perto do jogador, policiais só descem com o jogador parado, prisão dentro do carro, bloqueio a partir do alerta 3 | testes de unidade do alerta e da perseguição; `city.mjs` (viatura e policiais chegam); `chase.mjs` (perseguição, parada, prisão, bloqueio) |
| 2.7 Laço de jogo | **Pronto (primeira versão)**: dinheiro (salvo no aparelho), dinheiro que cai de quem morre, HUD próprio (dinheiro, vida, colete, arma e munição, 5 "giroflex" de alerta), mira, minimapa com ruas/trânsito/polícia, hospital (R$ 100) e delegacia (fiança R$ 150 e munição apreendida). **v0.11.0:** 4 hospitais, 4 delegacias e o presídio pelo mapa; o jogador volta no mais perto; com 3 estrelas ou mais, presídio (R$ 400, toda a munição) | `city.mjs` (hospital); `civico.mjs` (hospital, delegacia e presídio mais perto, viaturas, ícones no mapa) |

**Personagens chegam depois da tela de título:** os corpos, cabelos e
animações (~2,6 MB) baixam em segundo plano quando o jogo já está pronto;
enquanto isso o jogador usa o boneco provisório de cápsulas.

**Ainda não feito nesta etapa (próximos passos):** carros não explodem nem
mostram amassados; policiais não usam cobertura; não há armas além de soco e
pistola nem lojas para comprar munição/colete; pedestres não entram em
carros; interiores; FPS real com muita gente no Dell e no celular ainda sem
medição.

Carregamento depois de 2.1 e 2.2 (celular 4G simulado, CPU 4× mais lenta):
título 7,9 s, pronto 8,3 s, 2,4 MB (antes 7,4 s / 7,8 s / 2,4 MB).

Lições técnicas registradas no código:
- No Havok, a inércia em `setMassProperties` é **por unidade de massa**;
  passar a inércia total deixa o carro ~1000× mais difícil de girar.
- Ao trocar um corpo de cinemático para dinâmico, a massa e a inércia
  precisam ser aplicadas de novo.
- Instâncias finas guardam as matrizes na **geometria**: clones que
  compartilham geometria sobrescrevem as posições uns dos outros.

**Pendente do proprietário:** baixar o pacote de corpos (*Universal Base
Characters*, 122 MB) no itch.io, que não permite download automatizado
daqui; as animações já foram baixadas.

## Etapa 3: realismo (03/12/2026)

Pedido do proprietário: "próximo passo", na ordem combinada (gráfico → NPCs →
realismo → história). Tudo feito por código próprio, sem assets externos novos.

| Parte | O que foi feito | Verificação |
|-------|-----------------|-------------|
| 3.1 Dia e noite | Relógio do jogo andando sozinho (dia de 24, 48 ou 96 minutos reais, ou hora parada, nas configurações); hora e clima no HUD; luz do sol, céu, estrelas, postes e janelas acompanham | testes de unidade do relógio; `weather.mjs` (relógio anda, HUD mostra) |
| 3.2 Clima | Céu limpo, nublado, chuva e tempestade, trocando sozinho com transição de ~25 s (mais tempo bom que chuva) ou fixo nas configurações. Nuvens fecham o céu (abóbada cinza), o sol some, a sombra suaviza, a cor fica menos saturada, neblina na chuva. Chuva com milhares de riscos inclinados pelo vento (uma chamada de desenho). Tempestade com relâmpagos que clareiam a cena e raio desenhado no céu | testes de unidade da máquina de clima; `weather.mjs`; capturas 60 a 64 |
| 3.3 Chão molhado | Extensão dos materiais PBR: tudo escurece e brilha com a chuva; poças com formato natural no asfalto, ciclovia, calçadas e calçadão, com anéis de gota quando chove; seca devagar (alguns minutos) depois da chuva; pneus perdem ~27% da aderência no molhado. No perfil Alto e acima, reflexos em tela: prédios, colunas, letreiros e luzes aparecem refletidos no chão | `weather.mjs` (aderência, reflexos ligam e desligam); capturas 62, 64, 67, 72 |
| 3.4 Movimento | Mar com ondas de verdade (4 ondas de Gerstner somadas no shader, malha mais densa perto da câmera; mais altas com vento, calmas na arrebentação); palmeiras, folhas e copas balançam com o vento, com rajadas | testes de unidade das ondas; capturas 65 e 66 |
| 3.5 Faróis | À noite o farol do carro que você dirige ilumina a rua (luz de verdade, com cone); lanternas e faróis dos carros da IA acendem | `weather.mjs` (apagado de dia, aceso à noite, apaga ao sair); captura 71 |
| 3.6 Sons | Chuva (chiado + corpo grave), vento com rajadas, trovão que chega depois do relâmpago conforme a distância (som a 343 m/s), grilos à noite, pássaros de dia, passos no duro e na areia (mais molhados na chuva) | sem erro de áudio nos testes; conferência de ouvido pendente do proprietário |

Testes depois da etapa: 66 de unidade; ponta a ponta `smoke` 10/10, `ui`
12/12, `drive` 11/11, `city` 11/11 e o novo `weather` 14/14 (relógio, HUD,
chuva, chão molhado, aderência, céu limpo, raio, faróis, reflexos, sem erro
de shader no perfil Alto). Capturas em `docs/imagens/etapa3-*`.

![Chuva à noite](imagens/etapa3-64-rua-chuva-noite.jpg)
![Tempestade na orla](imagens/etapa3-63-orla-tempestade.jpg)
![Farol à noite](imagens/etapa3-71-farol-noite.jpg)

**Limitações desta versão (honestas):**
- Reflexos em tela só aparecem no perfil Alto e acima e só refletem o que está
  na tela (prédio fora do quadro não aparece refletido); no Médio e Baixo o
  chão molhado reflete só o céu.
- No WebGPU (experimental) chuva, chão molhado, ondas e vento ficam desligados.
- Os sons são sintetizados (sem gravações); o volume e o timbre precisam ser
  conferidos de ouvido nos aparelhos do proprietário.
- O custo real em FPS do clima (chuva + reflexos) ainda não foi medido no Dell
  e no celular; os testes daqui rodam em GPU por software.
- Não há poças que espirram com o carro, para-brisa molhado, limpador nem
  relâmpago iluminando nuvens por dentro.

## Correções e melhorias pedidas pelo proprietário (03/12/2026, v0.6.0)

Pedido: som dos carros e da polícia; imagem borrada no celular; bonecos
tremendo com arma ou caídos e arma que não aparecia na mão; mapa "tudo igual"
(expandir as laterais com favelas, sair do reto); protagonista com defeitos;
entrada do jogo no celular; mar com limite, sem física e sem dar para entrar;
praia vazia e NPCs mais realistas; quadradinho vermelho no lugar de sangue;
quem apanha revidar; vida que não aparecia; areia e movimento da água.

| Pedido | O que foi feito | Verificação |
|--------|-----------------|-------------|
| Bonecos tremendo, arma na mão | Pesos das camadas de animação estáveis (a soma não oscila mais entre quadros); arma presa ao osso da mão do jogador e dos policiais | teste de unidade dos pesos; capturas |
| Sangue e revide | Gotas com gravidade, névoa, manchas no chão, rastro de quem foge ferido e poça debaixo de quem morreu (o quadrado vermelho saiu). Quem leva soco pode partir para a briga, foge se o jogador saca a arma | `city.mjs` (sangue, poça, revide, fuga) |
| Celular | Densidade de 1,5 a 2 pixels por ponto conforme o perfil (antes 1) e a resolução dinâmica não desce de 75% (antes 50%: a imagem podia sair ampliada até 5 vezes), mais filtro de nitidez; iPhone começa no Médio; HUD com vida, dinheiro e arma sempre visível; menu do título cabe na tela deitada; tela cheia e orientação deitada ao jogar | `ui.mjs` (celular emulado: 1,2 pixel por ponto já com a resolução dinâmica reduzindo; HUD sem sobreposição) |
| Protagonista | Começa de mãos vazias; sobe meio-fio sem saltar (o corpo acompanha suave) | `city.mjs` ("começa de mãos vazias") |
| Mar | Dá para entrar andando (água pela canela, joelho, cintura, cada vez mais devagar) e nadar quando fica fundo: o corpo boia e sobe e desce com as mesmas ondas que aparecem na tela, braçadas com animação de nado, câmera nunca afunda, sem arma nadando. O limite agora fica lá longe (330 m mar adentro). A beira é translúcida (vê-se a areia e quem está na água), com vai e vem e espuma; a areia escurece e brilha até onde a água alcança | `sea.mjs` |
| Praia com gente | Banhistas com lugar certo para cada coisa: deitados na canga, sentados nas cadeiras dos guarda-sóis, rodas de conversa, mexendo na areia, caminhando na beira, em pé na água e nadando depois da arrebentação. Fogem do tiro e levantam ao apanhar | `beach.test.ts` (lugar de cada atividade, variedade com pouca gente); `sea.mjs` (7 banhistas fazendo 6 coisas diferentes, cangas) |
| Mapa | Duas comunidades fictícias nas laterais, subindo o morro: Morro do Sabiá (oeste) e Comunidade da Pedra Alta (leste). Cada uma tem cerca de 420 casas de reboco colorido ou tijolo aparente, com lajes, caixas d'água, puxadinhos, ferros de laje, portas e degraus. Também tem ruas que continuam as da cidade, ladeiras, becos com escadaria, postes com fios e "gatos", janelas acesas e luz dos postes no chão à noite. São cerca de 1000 casas ao longe nos morros e atrás da cidade (500 no Médio, 220 no Baixo). O jogador e os pedestres sobem pelas ruas e escadarias. Os caminhos aparecem no minimapa | `favela.test.ts` (10 testes: rampas, junções, casas fora dos caminhos, emenda do relevo, calçadas alcançáveis da cidade); no jogo, 8 pedestres andando nas ruas e escadarias com os pés no piso (até 16 m de altura); capturas no Baixo e no Alto, de dia e de noite |
| Som dos carros e da polícia | Motor refeito: pulsos de explosão passando por ressonâncias fixas do escapamento (o timbre muda com a rotação), "batidão" da marcha lenta, ronco da admissão no ritmo das explosões, rodagem e vento pela velocidade, pneu cantando quando derrapa ou trava. Carros do trânsito e viaturas agora têm motor (as 2 a 4 vozes mais próximas, conforme o perfil). Sirene eletrônica alternando lamento e "piu-piu", buzina de corneta. Tudo com lado esquerdo/direito, abafamento pela distância e efeito Doppler (o tom sobe chegando e cai indo embora) | `vehicleAudio.test.ts`; `city.mjs` (motor do trânsito e sirene tocando); renderização sem alto-falante: volume parecido com o motor antigo, sem estourar (pico 0,19), espectrogramas conferidos |

Testes depois desta rodada: 94 de unidade (novos: `favela`, `beach`,
`vehicleAudio`); ponta a ponta `smoke` 10/10, `ui` 15/15, `drive` 11/11,
`city` 18/18 (novos: motor do trânsito e sirene), `sea` 12/12 (novo: mar e
praia) e `weather` 18/18.

Dois defeitos achados pelos testes e corrigidos nesta rodada: com as
calçadas das comunidades, o sorteio de onde nasce um pedestre quase sempre
caía longe do jogador (a rua demorava a encher e a praia ficava vazia); e, com pouca
gente, o sorteio da praia podia pôr quase todos fazendo a mesma coisa.

![Comunidade vista da cidade (perfil Alto)](imagens/v060-80-comunidade-vista.jpg)
![Beco com escadaria](imagens/v060-81-beco-escadaria.jpg)
![Moradora subindo a escadaria](imagens/v060-82-moradora-na-escadaria.jpg)
![Rua da comunidade à noite (perfil Baixo)](imagens/v060-83-rua-da-comunidade-noite.jpg)
![Praia com gente](imagens/v060-84-praia-conversa.jpg)

**Limitações desta versão (honestas):**
- Os sons continuam sintetizados (sem gravações). Conferi volume, picos e
  espectro por medição, mas não de ouvido: timbre e volume precisam da
  opinião do proprietário nos aparelhos dele.
- Nas comunidades não há trânsito de carros (só pedestres) e os pedestres não
  desviam das paredes das casas (andam pelos caminhos, que ficam livres).
- No perfil Baixo a luz dos postes é pintada no chão (não ilumina paredes
  nem pessoas), como já era na cidade.
- As casas não têm interior; as do fundo dos morros não têm colisão.
- Deitado na canga, o banhista usa o fim da animação de queda (o pacote de
  animações livres não tem pose de deitar).
- O carro para na beira d'água de forma brusca (barreira invisível na areia).
- O desempenho real no Dell e no celular ainda precisa ser medido pelo
  proprietário; aqui os testes rodam sem placa de vídeo. Montar as comunidades
  leva ~0,3 s no Baixo e ~0,6 s no Alto (medido sem GPU, deve ser menos no
  aparelho).

## Lojas, bancos, garagens e interiores (03/12/2026, v0.7.0)

Pedido: "esses botões da direita [...] estão meio estranhos e quando eu clico
neles eles se mexem. quero que no jogo tenha mais variedade de lojas bancos e
partes internas de lugares garagem e muito mais". Plano em
[`design/lojas-e-interiores.md`](design/lojas-e-interiores.md).

| Pedido | O que foi feito | Verificação |
|--------|-----------------|-------------|
| Botões de toque que se mexiam | Botões redondos com ícone, cada um numa posição fixa própria (nenhum depende do vizinho para se posicionar). Apertar não muda o tamanho nem a borda. O dedo fica preso ao botão: escorregar um pouco não solta o "segurar". Dirigindo, os mesmos lugares viram Sair e Freio, e os que não servem somem sem empurrar os outros | `ui.mjs` (celular: apertar um botão não mexe nenhum botão; sem sobreposição, dentro da tela, tamanho de dedo) |
| Lojas e interiores | 23 estabelecimentos fictícios de 10 tipos, espalhados pela orla, pelas ruas de dentro e perto do morro: 3 padarias, 3 lanchonetes, 2 mercados, 2 farmácias, 2 lojas de roupas, 3 bancos, 1 clube de tiro, 3 bares, 2 garagens e 2 oficinas. Cada um tem nome, letreiro, vitrine de vidro de verdade (vê-se dentro de dia e de noite) e porta de vidro que abre sozinha. Dentro tem piso, rodapé, azulejo ou reboco conforme o tipo, luminárias e móveis próprios: balcão com cardápio, vitrine de pães, gôndolas, geladeiras, araras, provador, guichês com vidro e cofre, caixas eletrônicos, estante de garrafas, alvos, elevador de carro, pneus e bancada | `places.test.ts` e `interiors.test.ts` (porta livre, vidro e paredes bloqueiam, piso no nível certo, caminho até o balcão livre, garagem com vaga livre); `interiors.mjs` (entra andando pela porta, porta abre, vidro bloqueia); capturas |
| Luz dos interiores | Luz das luminárias "assada" nos vértices: mancha clara sob cada luminária, cantos e pés dos móveis mais escuros, claridade perto da vitrine. Não custa luz em tempo real, então é igual em todos os perfis. Ao entrar, a exposição da câmera se ajusta devagar (o interior não fica escuro de dia) | `interiors.test.ts` (mais claro sob a luminária que no canto, nada estoura, teto não fica preto); `interiors.mjs` (exposição se adapta) |
| Gente dentro | Atendente atrás do balcão e de 1 a 3 clientes conforme o perfil (em pé olhando as prateleiras ou sentados nas banquetas, cadeiras e mesas). Aparecem quando o jogador chega perto, um por vez, e somem quando ele se afasta. Com tiro ou assalto eles se abaixam de medo | `interiors.mjs` (atendente atrás do balcão; atendente se abaixa no assalto); capturas |
| Comprar | Chegar ao balcão mostra "Comprar na ..."; E (ou Usar, ou X no controle) abre o painel com os itens, preço e efeito. Escolha com os números 1 a 9, com o clique ou o toque no item, ou com o direcional e X no controle. Comida e bebida recuperam vida; a farmácia tem curativo e kit de primeiros socorros; o clube de tiro vende munição e colete; a loja de roupas troca a roupa do protagonista (5 roupas). Não vende o que não ajudaria (vida cheia, colete inteiro, munição no limite, mesma roupa) e avisa quanto falta quando o dinheiro não dá. O quiosque da praia também vende água de coco de verdade agora (R$ 7) | `commerce.test.ts`; `interiors.mjs` (paga e recupera vida, troca a roupa) |
| Banco | Guichê ("Falar com o caixa") e caixas eletrônicos: depositar R$ 100, R$ 1000 ou tudo; sacar R$ 100, R$ 1000 ou tudo. O dinheiro no banco não se perde no hospital nem na prisão (a conta e a fiança saem do dinheiro na mão) e rende 1% por dia de jogo (até R$ 250 por dia) | `commerce.test.ts`; `interiors.mjs` (depositar e sacar; continua depois de recarregar) |
| Assalto | Mirar a pistola no atendente (até 11 m) faz ele e os clientes se abaixarem. Mantendo a mira por 3,5 s, ele entrega o dinheiro do caixa, que cai no balcão (R$ 120 a 380 numa loja, R$ 1200 a 2600 no banco). É crime: o alerta da polícia sobe para 2 estrelas (3 no banco), e a loja fica fechada para venda por 4 minutos | `commerce.test.ts`; `interiors.mjs` (atendente se abaixa e entrega, alerta sobe, loja fica fechada) |
| Garagem | Duas garagens com portão de enrolar. Deixar um carro parado na vaga guarda o carro: ele continua lá (mesmo modelo e cor) depois de sair, voltar ou recarregar a página. Tirar o carro libera a vaga. Entrar a pé numa garagem vazia explica como usar | `interiors.mjs` (carro guardado; continua lá depois de recarregar) |
| Oficina | Parar um carro no elevador e falar com o mecânico pinta o carro de outra cor (R$ 120; a cor nova nunca é igual à anterior). | `commerce.test.ts`; `interiors.mjs` (pinta e cobra) |
| Minimapa | Ícone de cada estabelecimento no minimapa ($ banco, G garagem, O oficina, T tiro, + farmácia, R roupas, P padaria, L lanchonete, B bar, M mercado) | conferido nas capturas |

Testes depois desta rodada (Chromium headless sem placa de vídeo, 03/12/2026):

| Suíte | Resultado |
|-------|-----------|
| Unidade (novos: `places`, `interiors`, `commerce`) | 119/119 |
| `tests/e2e/interiors.mjs` (novo: entrar andando, vidro, atendente, compra, banco, roupa, assalto, garagem, oficina, recarregar a página) | 21/21 |
| `tests/e2e/smoke.mjs` | 10/10 |
| `tests/e2e/ui.mjs` (2 verificações novas dos botões de toque) | 17/17 |
| `tests/e2e/drive.mjs` | 11/11 |
| `tests/e2e/city.mjs` | 18/18 |
| `tests/e2e/sea.mjs` | 12/12 |
| `tests/e2e/weather.mjs` | 18/18 |

O CI passou a rodar cada suíte de ponta a ponta num job próprio, em paralelo:
sem placa de vídeo o jogo roda a cerca de 1 quadro por segundo, e em sequência
as 7 suítes passariam do limite de tempo do job.

Defeitos achados nesta rodada e corrigidos:
- **Clientes flutuando** (nas capturas): os clientes sentados nas banquetas
  ficavam 25 cm à frente do assento. Agora o quadril cai no meio do assento,
  medido no jogo.
- **Briga travada** (no CI): quem estava brigando com o jogador não fugia
  quando ele sacava a pistola e ficava parado no estado de briga. A reação ao
  susto ignorava quem estava brigando (para não fugir do barulho da própria
  briga). Agora a pessoa sai da briga antes de se assustar.
- **Clarão do raio piscando** (no CI): se o clima recalculava a luz no mesmo
  quadro do raio, o clarão sumia por um quadro.
- **Quiosque sem água de coco**: com a vida cheia, o quiosque recusava sem
  dizer o que vendia. Agora a mensagem diz o produto e o preço.
- Testes que dependiam do acaso ou do tempo real ficaram determinísticos:
  - som do motor: dependia de um carro passar perto;
  - fuga de quem brigava: dependia de a briga ainda não ter acabado;
  - pessoa mais próxima: podia ser alguém de dentro de uma loja, que fica
    parado de propósito;
  - traço do raio: dura 0,28 s de jogo e era medido depois de um tempo real
    qualquer;
  - mira do assalto: a mira de teste oscilava em volta do atendente, porque
    a câmera por cima do ombro gira junto com a mira. Agora é calculada a
    partir do ombro.

![Lanchonete à noite vista do calçadão](imagens/v070-90-lanchonete-noite.jpg)
![Bar com clientes nas banquetas e o atendente](imagens/v070-91-bar-com-clientes.jpg)
![Painel de compra no balcão da lanchonete](imagens/v070-94-painel-lanchonete.jpg)
![Lanchonete por dentro, olhando a praia pela vitrine](imagens/v070-92-lanchonete-vista-da-praia.jpg)
![Banco: guichês com vidro e cofre](imagens/v070-93-banco.jpg)
![Oficina: carro no elevador para pintar](imagens/v070-95-oficina.jpg)
![Assalto: o atendente se abaixou e a loja fechou](imagens/v070-96-assalto.jpg)

**Limitações desta versão (honestas):**
- Só os 23 estabelecimentos têm interior; os outros prédios continuam
  fechados (térreo com vitrine falsa).
- Clientes e atendentes não andam lá dentro: ficam no lugar (em pé ou
  sentados, parados ou conversando) e se abaixam de medo. Não entram nem
  saem pela porta.
- A polícia não vai até a loja assaltada: o alerta sobe como em qualquer
  outro crime e a perseguição segue a regra de sempre.
- Os carros guardados ficam gravados neste navegador (armazenamento local),
  como o dinheiro. Outro aparelho ou navegador começa do zero.
- A luz dos interiores é "assada": móveis e pessoas não fazem sombra da
  luminária, e a lanterna do carro não ilumina dentro da garagem.
- Os testes daqui rodam sem placa de vídeo (cerca de 1 quadro por segundo no
  Baixo). O custo em FPS de entrar nas lojas precisa ser conferido no Dell e
  no celular do proprietário.

## Tela preta no celular (03/12/2026, v0.7.1)

Pedido: "fui jogar no celular e o jogo não abriu ficou com tela preta".

**O que foi investigado.** Num celular emulado (Pixel 7 e iPhone 13, fluxo
real: Toque para entrar, abertura, título e Jogar) o jogo abriu normalmente,
mas a emulação usa a placa de vídeo do computador, não a do celular. Foram
descartados:
- **Shaders acima do limite do celular:** todos cabem com folga nos mínimos
  garantidos do WebGL2 em celular, no Baixo e no Médio. O máximo é 11 de 16
  texturas, 8 de 16 atributos e 197 vetores num bloco de uniforms. Os
  varyings só passam do mínimo nos filtros de desfoque, que o motor ajusta
  sozinho ao limite do aparelho.
- **Memória:** a v0.7.0 usa cerca de 290 MB de memória de vídeo no iPhone
  emulado, quase igual à v0.6.0 (+4 MB de geometria e +8 MB de textura).
- **Recurso de JavaScript novo demais** e mudanças de configuração da build:
  nenhum.

**Causas possíveis que sobraram:**
- Página velha guardada: os arquivos do jogo mudam de nome a cada versão, e
  houve 8 atualizações em 40 minutos no dia. Uma página antiga (aba deixada
  aberta no celular e reaberta da memória do navegador, ou a cópia que a CDN
  podia guardar por até 5 minutos: `s-maxage=300`) aponta para arquivos que
  já não existem, e a tela ficava preta, sem aviso.
- O celular desligar a placa de vídeo do jogo por falta de memória (perda do
  contexto WebGL). O jogo não percebia: a imagem sumia e nada era mostrado.
- O vídeo de abertura travar por internet lenta, com o jogo baixando ao mesmo
  tempo: a tela fica preta com só o "Pular" pequeno no canto.

**O que mudou: o jogo nunca mais fica só preto.**

| Situação | Antes | Agora | Verificação |
|----------|-------|-------|-------------|
| Antes de o código do jogo chegar | Tela preta | Tela de partida no próprio HTML ("GCO: Rio Unlimited — Carregando…"); depois de 30 s avisa que está demorando, com o botão Tentar de novo | `boot.mjs` |
| Arquivo do jogo não chegou (versão antiga em cache, rede) | Tela preta para sempre | Tenta de novo sozinho uma vez, pedindo a página nova; se falhar de novo, diz qual arquivo e mostra Tentar de novo (sem recarregar sem parar) | `boot.mjs` (falha uma vez; falha sempre) |
| Pedaço do jogo de uma versão que não existe mais (site atualizado com o jogo aberto) | Erro escondido | Recarrega uma vez com a versão nova | — (mesmo mecanismo) |
| Placa de vídeo desligada pelo aparelho | Tela preta | Aviso "O jogo parou de desenhar" com Recarregar no Baixo; se a imagem voltar sozinha, o aviso some e o jogo continua | `boot.mjs` (desliga e religa a placa de vídeo de verdade no navegador) |
| Vídeo de abertura parado | Tela preta com "Pular" no canto | Depois de 8 s sem andar, a abertura é pulada e volta a tela de carregamento com a porcentagem | `boot.mjs` (servidor que nunca entrega o vídeo) |
| Navegador sem WebGL ou erro ao iniciar | Mensagem em inglês, sem botão | Explicação em português, o erro original embaixo e Tentar de novo | `boot.mjs` |

Todos os avisos ficam por cima dos controles de toque. O primeiro teste
mostrou que, sem isso, o botão do aviso não recebia o toque no celular.

A página agora vai com `Cache-Control: no-cache` (regra nova em
`deploy/cache-headers.json`, aplicada no Render em 03/12/2026 com
`tools/deploy/render-headers.mjs`). O navegador e a CDN conferem a página com
o servidor a cada visita, em vez de usar uma cópia de até 5 minutos. Os
arquivos do jogo continuam guardados por 1 ano (o nome muda a cada versão).
Conferido no site: `/` e `/index.html` respondem `cache-control: no-cache`.

**Ainda não confirmado:** qual dessas causas aconteceu no celular do
proprietário. Se a tela ficar escura de novo, agora aparece uma mensagem. O
texto dela (ou o relatório de Meu aparelho, na tela inicial) diz a causa.

## Cena 3D vazia no iPhone (03/12/2026, v0.7.2)

Com a v0.7.1 o proprietário mandou um print do iPhone (tela 2532×1170) e
escreveu "não vai". A interface funcionava: relógio em 09:02, minimapa,
dinheiro, vida e botões. Só a cena 3D não aparecia.

**O que o print mostra.** A área da cena tem uma cor só, (19, 21, 20), que é a
cor do fundo da página (#101512, com a conversão de cor do iPhone). Ou seja, o
canvas estava transparente: nada foi desenhado nele. O relógio andou de 09:00
para 09:02, então o laço do jogo rodava e a cena era "desenhada" a cada quadro.

**Por que isso acontece.** No Babylon.js, um efeito de pós-processamento que
não compila (ou nunca fica pronto) simplesmente não desenha: `PostProcess.apply()`
devolve `null` e o quadro segue. Se for o último passo, o canvas fica vazio,
sem erro na tela. O print bate exatamente com isso.

**Pista do histórico.** Até as 05:05 o iPhone começava no perfil Baixo (o
iPhone não informa a memória), e o proprietário jogou nele (reclamou só da
imagem borrada). A versão "celular nítido" passou o iPhone para o Médio (brilho
com desfoque de 64 amostras, sombras em 2 camadas, reflexo do céu maior) e
ligou a nitidez no celular. A causa exata no aparelho ainda não foi
confirmada: não há iPhone nem Safari (WebKit) neste ambiente (o download do
WebKit foi bloqueado pela rede).

**O que mudou.**
- **Vigia da imagem** (`src/render/RenderWatchdog.ts`): nos primeiros segundos
  (e depois de cada mudança nos gráficos, e ao começar a jogar), o jogo lê a
  linha e a coluna do meio da imagem logo depois de desenhar. Imagem vazia =
  transparente ou preto absoluto em todos os pixels. Espera os efeitos
  terminarem de compilar e mais 4 s; age depois de 3 s seguidos de imagem
  vazia. Com a imagem firme, para de ler (cada leitura espera a placa de vídeo).
- **Plano B**, um passo por vez, até a imagem aparecer: efeitos de imagem
  simples (sem brilho e nitidez), sem efeitos, qualidade Baixa com efeitos
  simples, Baixa sem efeitos. O que funcionou fica guardado e aparece um aviso
  ("os gráficos foram ajustados…"). Se nada funcionar, aparece a tela "A imagem
  3D não aparece neste aparelho" com o relatório para copiar.
- **Opção nova "Efeitos de imagem"** nas Configurações: Completos, Simples ou
  Desligados.
- **Erro numa parte do jogo não para mais o desenho.** A atualização do jogo, a
  física e o quadro rodam protegidos. O erro fica registrado
  (`src/platform/errors.ts`, inclusive os do motor gráfico, como efeito que não
  compila), o primeiro aparece na tela ("Aviso técnico…") e todos vão para o
  relatório de Meu aparelho, junto com o que o vigia fez.

**Verificação** (`tests/e2e/render.mjs`, iPhone 13 deitado emulado, sem
guardar o quadro desenhado, como no celular), 7/7:
- jogo normal: o vigia leu a imagem 8 vezes, nenhuma vazia, e não mexeu em
  nada (Médio, efeitos completos); nenhum erro registrado;
- erro proposital a cada quadro na atualização do jogo: a cena continua
  desenhando, o erro aparece uma vez na tela ("Aviso técnico (atualização do
  jogo)…"), vai para o relatório com a contagem de repetições e gera um único
  erro de página;
- efeito de imagem que não compila (shader quebrado de propósito, último passo
  da imagem): o erro fica registrado numa linha ("efeito "gcoQuebrado" não
  compilou: FRAGMENT SHADER ERROR…"); o plano B passa para os efeitos simples
  em 14 s (no teste o navegador desenha cerca de 1 quadro por segundo), a imagem
  volta e a escolha fica guardada;
- nada desenha: o vigia tenta os outros 3 passos e mostra a tela "A imagem 3D
  não aparece neste aparelho", com o relatório (inclui o que o vigia fez e os
  erros) e os botões sempre à vista (o relatório rola dentro do cartão);
- nenhum outro erro de página.

Capturas: `imagens/v072-97-plano-b-efeitos-simples.jpg` (cena de volta, com o
aviso do ajuste) e `imagens/v072-98-aviso-imagem-nao-aparece.jpg`.

## Etapa 4: história, capítulo 1 (03/12/2026, v0.8.0)

Pedido: "faz o próximo passo", a Etapa 4 (protagonista para aprovação,
primeiro capítulo, primeira missão). O roteiro, os personagens e as três
propostas de protagonista estão em
[`design/historia.md`](design/historia.md). **Protagonista, premissa e rumo
dos próximos capítulos aguardam a aprovação do proprietário.** Até lá o jogo
usa o boneco provisório, e as falas não citam o nome do protagonista nem
marcam o gênero dele (um teste de unidade confere isso).

| Parte | O que foi feito | Verificação |
|-------|-----------------|-------------|
| Missões | Capítulo 1, "Maré Alta", com 3 missões em sequência. **Primeiro dia**: depositar o dinheiro da Dona Zélia no Banco Maré Alta; na saída, o Cação foge. **Entrega no morro**: levar o Trilha da Zélia ao Boteco Saideira em até 2:30. **Taxa de proteção**: expulsar o Cação e dois Tubarões do quiosque e despistar a polícia. Recompensas de R$ 100, R$ 150 e R$ 400, pagas só na primeira vez | `missions.test.ts` (andamento de cada missão, falhas, progresso gravado); `story.mjs` (as três missões jogadas do início ao fim) |
| Sistema de missões | Missão descrita como dados (`chapter1.ts`): passos de conversa, ir a um lugar (a pé ou de carro), usar algo no lugar, entrar num carro, levar o carro com tempo, expulsar uma turma e despistar a polícia. A lógica (`missions.ts`) não depende do motor gráfico e é testada em Node. Falha quando o jogador vai para o hospital ou a delegacia, quando quem dá a missão morre ou quando o tempo acaba | `missions.test.ts` (8 testes) |
| Personagens da história | Dona Zélia no Quiosque Onda Verde e Seu Aníbal na porta do Boteco Saideira. Ficam parados no lugar, viram para o jogador quando ele chega perto e gesticulam quando falam. Têm um losango amarelo em cima quando há missão. Sem missão, têm conversas soltas. Se um deles morre, volta só quando o jogador está longe e o corpo já sumiu | `story.mjs` (Zélia no quiosque com o losango; Aníbal aparece no bar; conversa depois do capítulo) |
| Marcadores | Alvo amarelo: anel no chão (maior para carro), facho de luz que se vê de longe (some de perto e dentro dos interiores), círculo no minimapa e seta na borda quando o alvo está fora do mapa. Inimigos da missão aparecem como pontos vermelhos | `story.mjs` (alvo no minimapa; 3 pontos vermelhos na Taxa de proteção) |
| Interface | Objetivo no canto (com relógio, que fica vermelho nos últimos 20 s, e "Expulse…: 1 de 3"), legenda com o nome de quem fala, faixa grande de início, fim, falha e fim de capítulo. As falas passam sozinhas; E (ou Usar, ou X no controle) pula para a próxima. No celular, a legenda mostra "Usar" e o botão Usar acende. Na pausa, "Desistir da missão" | `story.mjs` (sem sobreposição no PC e no iPhone 13 deitado; E e Usar passam a fala; desistir pela pausa) |
| Inimigos | O Cação e dois Tubarões chegam ao quiosque e partem para a briga. Cada um aguenta 3 socos antes de fugir; sacar a pistola também faz fugir. Bater ou atirar na frente dos outros chama a polícia, que precisa ser despistada antes de voltar à Zélia | `story.mjs` (3 golpes de dano de soco por pessoa e cada um foge; "despiste a polícia" aparece com alerta) |
| Carro da missão | O Trilha da Dona Zélia fica estacionado perto do quiosque. Ao tentar de novo, o carro reaparece numa vaga livre (sem carro repetido). Sair do carro no caminho muda o objetivo para "Volte para o Trilha da Dona Zélia", e o tempo continua correndo | `story.mjs` (tenta de novo sem carro repetido; objetivo de voltar ao carro) |
| Gravação | Missões concluídas ficam gravadas no aparelho; a missão no meio recomeça do início. Com a polícia atrás não dá para começar uma missão | `story.mjs` (continua depois de recarregar a página) |

Defeitos achados e corrigidos durante a etapa:
- **Posição do jogador dirigindo** (já existia): pedestres e lojas usavam a
  posição dos pés do jogador, que fica parada quando ele está no
  carro. Agora usam a posição do carro.
- **Pedestre sem ponto de partida** dava erro ao escolher o próximo ponto
  da calçada. Agora ele começa no ponto de calçada mais próximo.
- **Prioridade de interação**: no caixa do banco, a ação da missão
  ("Depositar o envelope") ganha do balcão comum.
- **Facho de luz atravessando o teto do banco** e **faixa e objetivo sobre o
  painel de vida no celular** (vistos nas capturas): o facho some perto do alvo
  e dentro dos interiores; a faixa e o objetivo desceram.

Testes depois desta rodada (Chromium headless sem placa de vídeo, 03/12/2026):

| Suíte | Resultado |
|-------|-----------|
| Unidade (novos: `missions`, 8 testes; prioridade da interação) | 143/143 |
| Ponta a ponta, aqui | `story.mjs` (novo) 37/37 |
| Ponta a ponta, CI (commit d551726) | 9 de 11 tarefas passaram. Falharam `sea` (praia sem ninguém na canga, sorteio) e `story` (faixa da missão sumindo antes de ser conferida no servidor lento). As duas causas foram corrigidas na v0.8.1, que passou nas 11 (ver abaixo) |

**Limitações e pendências:**
- O equilíbrio da briga (3 socos por Tubarão) foi conferido com dano de soco
  aplicado pelo teste, não jogando com as mãos. Precisa ser sentido no
  aparelho do proprietário.
- O personagem ainda é o boneco provisório. A escolha do protagonista (A, B ou
  C) muda o corpo e a roupa, não as falas.
- Não há vozes: as falas são só legendas.
- O teste do iPhone da v0.7.2 ainda aguarda o proprietário.

Capturas: `imagens/v080-*.jpg` (tiradas no teste de ponta a ponta da v0.8.1;
a interface da história não mudou).

## Comunidades mais reais (03/12/2026, v0.8.1)

Pedido: "que favela estranha, pô, melhore". Capturas no chão e de longe
mostraram o problema. As casas eram caixas soltas, recuadas do caminho, com
barro alaranjado entre elas. Os aterros em volta pareciam caixas. Havia
casas de até 13 andares e cores pastel de bala. O reboco caído aparecia em
bolinhas vermelhas por toda a parede.

| Parte | O que mudou | Verificação |
|-------|-------------|-------------|
| Lotes | As casas ficam coladas umas nas outras ao longo das ruas, ladeiras e becos, com a porta dando direto no caminho (soleira de concreto). De vez em quando sobra uma passagem estreita para o miolo do quarteirão. O miolo é preenchido por fileiras de casas, e os buracos que sobram, por casas menores. Lá no alto a comunidade rareia e vira mato. São 913 casas no Morro do Sabiá e 902 na Pedra Alta (antes 429 e 421). Contando da porta, 87% das casas têm de 2 a 4 andares. A casa só passa disso quando o morro sobe atrás dela, até 6 andares acima da porta (antes a Pedra Alta tinha casas de até 13) | `favela.test.ts` (novo: nenhuma casa entra na outra; mais de 70% encostam no vizinho e mais de 97% têm vizinho a menos de 1,8 m; mais de 300 casas de frente por lado, todas com a porta no caminho) |
| Casas | Andares de cima avançando sobre a rua (balanço de 0,6 a 1,1 m; nos becos, 0,35 a 0,55 m), sempre a mais de 2,4 m do chão do caminho. Três coberturas: laje aberta, laje com mureta e telhado de fibrocimento ondulado de uma água com oitão. Mais: puxadinho de tijolo em cima, metade das casas no tijolo aparente com a estrutura de concreto à mostra, casas pintadas só na frente (laterais no tijolo), caixas d'água, varais com roupa, antenas, ar-condicionado, relógio de luz ao lado da porta e ferros de espera na laje | `favela.test.ts` (balanço só nas casas de frente e acima da cabeça); capturas de dia, de noite e no perfil Baixo |
| Fachadas | A imagem da fachada tem 6 colunas (4 tipos de janela, a porta e a parede cega), e cada vão de 2,5 m escolhe a sua. A porta só aparece no térreo (antes a imagem repetia e podia pôr porta no 3º andar). Cores mais sóbrias: branco, creme e cinza de reboco velho, com poucas cores desbotadas. O reboco caído aparece em poucas áreas, com o cinza do emboço em volta e o tijolo só onde a falha é maior. | capturas |
| Morros em volta | Casas mais juntas e alinhadas com a encosta, como um tapete: 1500 no Alto (antes 1000), 750 no Médio (antes 500), 320 no Baixo (antes 220). Mais tijolo, telhados de fibrocimento e muretas | capturas de longe |
| Postes | Com as casas encostadas no caminho, os postes passaram para a beira da rua, do lado que não tem balanço por cima | capturas (postes e fios visíveis na rua) |

Peso medido no Chromium sem placa de vídeo (carregar até a cidade pronta;
vértices da cena inteira e só das comunidades):

| Perfil | Carregamento antes → depois | Vértices da cena antes → depois | Vértices das comunidades antes → depois |
|--------|-----------------------------|---------------------------------|------------------------------------------|
| Baixo | 17,4 s → 19,3 s | 572 mil → 681 mil (+19%) | 260 mil → 369 mil |
| Médio (iPhone) | 25,8 s → 28,2 s | 730 mil → 935 mil (+28%) | 279 mil → 483 mil |
| Alto | 60,9 s → 61,8 s | 914 mil → 1,20 milhão (+32%) | 316 mil → 606 mil |

Para pesar menos no celular, nos perfis Baixo e Médio as laterais e o fundo
de cada casa são uma peça só e as caixas d'água têm menos lados. No Baixo
também ficam de fora as miudezas que só se veem de perto (varal, antena,
ar-condicionado, relógio de luz, ferros de espera, o lado de dentro da
mureta).

Também nesta versão:
- **Teste do mar (CI):** com pouca gente, o sorteio podia deixar a praia sem
  ninguém na canga. Agora o sorteio escolhe a atividade que mais falta; a
  praia vazia começa pela canga (`beach.test.ts`, teste novo).
- **Teste da história (CI):** a faixa de início e fim de missão sumia pelo
  relógio do navegador (3,6 s). No servidor de testes, mais lento, ela sumia
  antes de ser conferida. Agora o tempo da faixa conta no relógio do jogo:
  para na pausa e, num aparelho muito lento, fica mais tempo na tela. O teste
  da nova tentativa contava todos os carros da cidade, que mudam sozinhos
  (trânsito, polícia); agora confere só que o carro da tentativa anterior saiu.

Testes depois desta rodada (Chromium headless sem placa de vídeo, 03/12/2026):

| Suíte | Resultado |
|-------|-----------|
| Unidade (novos: casas coladas e balanço em `favela`; praia vazia em `beach`) | 145/145 |
| Ponta a ponta, aqui | `sea` 12/12; `city` 18/18; `story` 37/37 (na primeira rodada, 36/37: a verificação "nova tentativa sem carro repetido" contava todos os carros da cidade, que mudam sozinhos; o teste foi corrigido) |
| CI (commit e1328b6) | 11 de 11 tarefas passaram: tipos, unidade (145) e build; `smoke` 10/10, `ui` 17/17, `drive` 11/11, `city` 18/18, `sea` 12/12, `weather` 18/18, `interiors` 21/21, `story` 37/37, `boot` 8/8, `render` 7/7 |
| Site publicado | Aberto no Chromium de testes no perfil Médio: pronto em 34 s, sem erros, com as comunidades novas |

**Limitações (honestas):**
- As casas continuam sem interior, e as dos morros em volta sem colisão.
- O reboco caído e as janelas vêm de uma imagem só por acabamento (reboco
  ou tijolo). Olhando de perto, o mesmo trecho de parede pode se repetir em
  casas vizinhas.
- Nas comunidades não há carros andando sozinhos. Os pedestres andam pelo
  meio dos caminhos.
- Os números de peso são do navegador de testes sem placa de vídeo. No
  celular do proprietário a conferência ainda precisa ser feita, junto com
  o teste do iPhone da v0.7.2, que continua pendente.

![Comunidade vista de cima](imagens/v081-90-comunidade-vista-de-cima.jpg)
![Beco com escadaria](imagens/v081-91-beco-com-escadaria.jpg)
![Rua da comunidade](imagens/v081-92-rua-da-comunidade.jpg)
![Ladeira](imagens/v081-93-ladeira.jpg)
![Rua da comunidade à noite](imagens/v081-94-rua-da-comunidade-noite.jpg)
![Pedra Alta vista de longe](imagens/v081-95-pedra-alta-de-longe.jpg)
![Antes (esquerda) e depois (direita)](imagens/v081-96-antes-e-depois.jpg)

## Pedido de 03/12/2026: mapa, introdução, diálogos e controles

Pedido do proprietário: "olha a padronização dos prédios e mapas: não tem vias
longas, curvas intensas ou estradas, nenhuma; tudo padronizado". O mapa pode
ser maior, com mais diversidade e qualidade. A história e o jogo não têm
introdução. Os diálogos têm que ser mais longos, interativos e legais, além
das legendas. Os controles estão desatualizados. Ele pediu uma estimativa de
tempo.

Hoje a cidade jogável tem cerca de 600 m de praia por 350 m para dentro, em
grade reta, com as duas comunidades nas laterais (uns 1 km × 0,35 km).

| Entrega | O que muda | Estimativa |
|---------|------------|------------|
| v0.8.2: controles | Tela de Controles gerada de uma lista conferida por teste contra as teclas e botões do jogo | ~1 h |
| v0.9.0: mapa novo, parte A | Cidade ~3× maior; estrada sinuosa no morro, via expressa com canteiro, avenidas longas em curva, rotatória; bairros com cara própria (orla, centro antigo, bairro de casas, porto); trânsito, pedestres e minimapa nas curvas | ~6 a 8 h |
| v0.9.1: mapa novo, parte B | Prédios menos padronizados (sobrado, galpão, posto, igreja, torre comercial, loja embaixo, alturas e recuos variados); carregamento por pedaços para o celular | ~4 a 6 h |
| v0.10.0: introdução e diálogos | Abertura da história ao começar um jogo novo (pode pular); diálogos em cena com câmera, gestos, texto aos poucos e escolhas de resposta; falas do capítulo 1 mais longas, com introdução antes de cada missão | ~6 a 8 h |

Total: cerca de 20 h de trabalho (17 a 24 h), com testes. A introdução vem
depois do mapa porque mostra a cidade. Aguardam decisão do proprietário: vozes
nas falas (sem voz, voz do aparelho ou vozes de IA pagas) e o protagonista.

### Controles atualizados (v0.8.2)

A tela de Controles tinha parado antes das armas: faltavam socar e atirar
(clique), mirar (botão direito), recarregar (R), trocar de arma (Q), os botões
do controle LB, LT e RT, os botões Arma e Atirar do celular, o balcão das lojas
(1 a 9), as falas da missão e o "Desistir da missão".

| Parte | O que mudou | Verificação |
|-------|-------------|-------------|
| Tela de Controles | Seis seções: a pé (teclado e mouse), armas, controle, celular, carro, e lojas, banco e história. A seção do aparelho em uso vem primeiro. O conteúdo saiu do HTML fixo para `src/ui/controlsHelp.ts` | `controls-help.test.ts` (novo): toda tecla, botão do mouse e botão do controle configurado aparece na linha da sua ação; `ui.mjs` (tela no PC e no celular deitado) |
| Dica do começo | Muda com o aparelho (teclado, controle ou celular) e agora cita as armas | `ui.mjs` |
| Controle | R3 recarrega (antes não havia botão de recarregar no controle; a arma só recarregava sozinha ao esvaziar) | `controls-help.test.ts` |

Testes: unidade 151/151 (6 novos em `controls-help.test.ts`); `ui.mjs` ganhou 3
verificações (dica com armas, tela de Controles no PC e no celular) e passou
20/20 aqui. CI no commit 28b8e3b: 11 de 11 (verificar e os 10 de ponta a
ponta). Publicado no Render às 17:04 (UTC).

### Mapa novo, parte A (v0.9.0)

A cidade de antes (orla, grade de ruas e as duas comunidades) continua igual.
A região nova cresce em volta dela, e o mapa passou de uns 1 km × 0,35 km para
2,7 km × 1,2 km (limites em x = ±1350 m, z = 1150 m e o mar).

| Parte | O que entrou | Verificação |
|-------|--------------|-------------|
| A1: relevo e traçado (dados) | Relevo natural com ruído Perlin, vale da via expressa, costões e a Pedra do Farol. São 26 vias e 38 encontros: Estrada do Mirante (sobe o morro com três cotovelos), Via Expressa Serra-Mar (pista dupla com canteiro), Rotatória do Alto, Estrada do Costão, Estrada da Pedra do Farol e as ruas dos bairros. As rampas e os raios de curva são limitados por classe de via | `regiao.test.ts`: comunidades intactas, rampa máxima, raio mínimo, ligações com a cidade, vias que só se tocam nos encontros |
| A2: relevo e estradas em 3D | Malha do relevo em pedaços (10 m na área jogável). A encosta íngreme vira pedra, o corte de estrada vira muro de arrimo. O asfalto acompanha curva e rampa, com calçada e meio-fio, pintura, mureta no canteiro, guard-rail nos barrancos e ilha da rotatória, tudo com colisão. As paredes ficam só em volta do mapa inteiro | `regiao.mjs`: andar e dirigir no asfalto, subir o Mirante sem sair da pista, passar de 80 km/h na via expressa, limite do mapa |
| A3: vida nas vias novas | Trânsito da IA nas faixas curvas, com a velocidade de cada curva (cotovelos ~25 km/h, via expressa 80 km/h). Polícia nasce nas estradas novas. Pedestres nas calçadas dos bairros. O minimapa mostra o traçado curvo e o litoral, e o zoom abre com a velocidade | unitários do grafo, faixas e calçadas; `regiao.mjs`: trânsito na altura do asfalto e pedestres na calçada |
| A4: bairros | **Centro Antigo:** 273 sobrados coloniais colados, de 1 a 3 andares, com sacadas de ferro, cunhais, cornijas, telha colonial ou platibanda. A igreja matriz tem duas torres, frontão e praça calçada com árvores. **Jardim do Alto:** 100 casas soltas, com muro, jardim, telhado de quatro águas e árvore no quintal. **Cais Velho:** 50 armazéns e 24 escritórios, pátio do cais com faixa amarela, cabeços, defensas, duas gruas e 409 contêineres empilhados. As ruas têm árvores, com ipês amarelos e roxos. As janelas acendem à noite | `bairros.test.ts`: tipos por bairro, nenhum prédio sobre via, calçada ou outro prédio, fachada para a rua, igreja na praça, pátio do cais fora das vias; `regiao.mjs`: prédios montados, andar na Rua Direita e na praça |

**Encosta entre os cotovelos do Mirante.** As capturas de cima mostraram
terraços planos de até 55 m entre um nível e outro da estrada, com um paredão
de uns 30 m de altura no meio do caminho. O relevo de cada ponto usava só o
trecho mais perto de cada via, e o Mirante passa três vezes pela mesma encosta.
Na metade da distância entre dois níveis, a referência trocava de um para o
outro de uma vez. Agora cada nível da mesma via conta separado, e a via mais
perto manda perto da beira da sua faixa plana. Entre os cotovelos ficou uma
encosta contínua (de 34,7 m a 71,6 m em 40 m, no perfil em x = −40), com
capim e terra vermelha só onde o corte é fundo. Numa varredura da área
jogável a cada 1 m, os degraus de mais de 3 m caíram de 22 para 17. Os que sobraram já existiam antes: ficam na borda das duas
comunidades, onde o morro delas encontra o corte das estradas do litoral, e um
na costa da Pedra do Farol.

**Paredão na borda da Pedra Alta.** A captura da borda da comunidade mostrou
um paredão marrom de uns 40 m. O morro das comunidades não muda (é o mesmo
de antes), e o corte da Estrada da Pedra do Farol, uns 35 m mais baixo,
chegava até a divisa. Perto das comunidades o talude agora se espalha por
todo o vão entre a borda delas e a faixa plana da via. No perfil em x = 510,
o salto de 17 m para 58 m entre z = 92 e z = 96 virou uma encosta de z = 76
a z = 96. A encosta ainda é íngreme, porque o vão é curto, e aparece como
pedra. Na varredura de 2 m da região inteira, os degraus de mais de 6 m
caíram de 1535 para 1441. Os maiores que sobram ficam na beira do recorte do
mar da cidade, onde o relevo novo não é desenhado.

**Morros à noite.** Com o mapa novo, à noite os morros ao fundo ganhavam uma
faixa alaranjada, com as copas das árvores claras. O brilho da cidade, as
estrelas e o céu encoberto são cúpulas que acompanham a câmera, a uns 450 m
dela, e são desenhadas depois do cenário, com teste de profundidade. Os morros
a mais de 450 m ficavam atrás dessas cúpulas e recebiam o brilho por cima.
Agora as cúpulas, o sol e a lua ficam a 90% do fim da visão (1,35 km no
mínimo). No perfil Baixo, o céu era uma caixa, e os cantos dela passariam do
fim da visão, com um triângulo claro recortado no céu da noite (visto na
captura de conferência). O céu do perfil Baixo virou uma esfera.

**Muro de arrimo só junto da via.** Na vista de cima do Mirante apareciam
placas retangulares de concreto no meio da encosta, longe da pista. O muro de
arrimo agora fica só até uns 10 m além da faixa plana da via. Um corte mais
alto na encosta vira pedra, e na borda da Pedra Alta o talude parece um
afloramento de pedra.

| Antes | Depois |
|-------|--------|
| ![Borda da Pedra Alta, antes](imagens/v090-97-pedra-alta-antes.jpg) | ![Borda da Pedra Alta, depois](imagens/v090-98-pedra-alta-depois.jpg) |
| ![Centro Antigo à noite, antes](imagens/v090-99-noite-antes.jpg) | ![Centro Antigo à noite, depois](imagens/v090-96-centro-antigo-noite.jpg) |

![Via Expressa Serra-Mar](imagens/v090-90-via-expressa.jpg)
![Estrada do Mirante, com os cotovelos, vista de cima](imagens/v090-91-mirante-cotovelos.jpg)
![Centro Antigo e a igreja matriz](imagens/v090-92-centro-antigo.jpg)
![Praça da igreja matriz](imagens/v090-93-igreja-matriz.jpg)
![Jardim do Alto](imagens/v090-94-jardim-do-alto.jpg)
![Pátio do Cais Velho](imagens/v090-95-cais-velho.jpg)

**Colisão mais rápida.** O Havok fica mais lento a cada peça somada à mesma
forma composta: 500 peças levam 23 ms, 4000 levam 852 ms. Com os bairros, a
montagem da colisão chegou a 17 s no Chromium headless. Agora a colisão fixa
é dividida em pedaços de 100 m × 100 m, cada um com a sua forma. A montagem
caiu de 11,3 s (antes dos bairros) para 0,5 s (com os bairros), medida no
Chromium headless. No aparelho de verdade os números são menores, mas a
proporção vale.

**Carregamento.** Medido no Chromium headless (sem placa de vídeo), uma rodada
por perfil, comparando a v0.9.0 final com a versão do A3 (vias novas, sem os
bairros e com a colisão antiga):

| Perfil | Jogável (A3 → final) | Cidade pronta | Colisão | Vértices | Memória JS |
|--------|----------------------|---------------|---------|----------|------------|
| Baixo | 7,7 s → 4,9 s | 25,6 s → 25,3 s | 3,14 s → 0,42 s | 888 mil → 1,03 mi (+16%) | 239 → 225 MB |
| Médio | 13,3 s → 7,6 s | 37,2 s → 36,8 s | 6,95 s → 0,47 s | 1,14 mi → 1,28 mi (+12%) | 225 → 269 MB |

Mesmo com os três bairros, o jogo fica jogável mais cedo, porque a colisão
caiu de segundos para menos de meio segundo. O tempo até a cidade ficar
pronta quase não mudou: quem manda nele é a carga das pessoas (18 a 30 s
neste navegador de testes, que desenha sem placa de vídeo). No aparelho de
verdade os números são outros; a proporção é o que vale.

**Testes da v0.9.0.** Unidade 174/174. Ponta a ponta aqui, na versão final:
`regiao.mjs` 13/13. Antes das últimas correções do relevo e do céu: `drive.mjs`
11/11 e `city.mjs` 18/18. No CI, todas as 12 tarefas passaram nos commits
dc819df e 4dfc3e1.

**Limitações conhecidas.**
- O miolo dos quarteirões tem só árvores e quintais, sem prédios.
- A beira-mar do Centro Antigo, entre a Avenida Beira-Mar e o mar, ainda está
  vazia.
- Nos escritórios e nas casas, a cor da parede também tinge os frisos.
- Não há palmeiras nos bairros novos.
- Os prédios dos bairros não têm interiores nem lojas. Lojas, postos e torres
  ficam para a v0.9.1.
- O mapa inteiro ainda é montado na abertura. O carregamento por pedaços para
  o celular fica para a v0.9.1.
- Vistos de cima, os muros de arrimo junto das vias ainda parecem placas
  retangulares (a malha do relevo tem 10 m na área jogável).
- Na borda das comunidades a encosta continua íngreme: o vão entre a borda e
  a estrada é curto para a diferença de altura.
- As vias novas e as ruas dos bairros não têm postes de luz: à noite ficam
  escuras. Só as janelas acendem, e dois refletores iluminam a igreja.

### Mapa novo, parte B (v0.9.1)

Até a v0.9.0, a cidade da orla tinha 281 prédios, todos do mesmo tipo:
prédio de apartamentos com loja embaixo. Mudavam só a cor, a altura e o
estilo da fachada. Agora cada fileira de quarteirões tem a sua mistura. A
orla continua com os prédios altos de frente para o mar. As lojas, bancos,
bares e garagens onde se entra ficam onde estavam.

| Parte | O que entrou | Verificação |
|-------|--------------|-------------|
| B1: variedade (dados) | Dos 281 prédios, ficaram 200: 3 viraram torres comerciais de 16 a 21 andares (vidro ou modernas, com recuo nos últimos andares e mastro) e 15 ganharam jardim na frente. No lugar dos outros entraram 59 sobrados, 19 casas soltas, 3 galpões, 1 igreja e 3 postos de combustível. A fileira comercial mistura torres, sobrados, galpões e postos. A residencial tem prédios com jardim, a igreja e postos. A da encosta tem casas e sobrados baixos | `variedade.test.ts` (11 testes): nada se sobrepõe, tudo cabe no quarteirão, cada lado do quarteirão continua fechado, lojas e quiosques intactos, torres a mais de 140 m uma da outra, postos na esquina |
| B2: tipos novos em 3D | Sobrados, casas, galpões e a igreja usam os mesmos construtores dos bairros novos (sacadas de ferro, telhado colonial, muro com portão). O jardim tem grama, arbustos, caminho até a portaria, mureta com gradil e uma luz no portão. O posto tem pátio, cobertura com o nome e luz por baixo, duas ilhas com bombas, totem com os preços, loja de conveniência e muro nos fundos. A esquina do posto é aberta para a rua transversal. Nomes fictícios: Auto Posto Brisa, Posto Farol e Posto Gaivota | `regiao.mjs`: contagens no jogo, entrar a pé no posto pela calçada, bater no muro de uma casa |
| B3: postes nas vias novas | 188 postes: 60 na via expressa (lados alternados) e 128 nas ruas dos três bairros. O braço aponta para a pista, e a luz é a mesma dos postes da cidade. As estradas de serra (costões e Mirante) continuam sem luz, como estrada de morro | `postes.test.ts` (5 testes): fora do asfalto, longe de cruzamentos, fora dos prédios e do pátio do cais, espaçamento regular; `regiao.mjs`: postes e luzes montados |
| B4: mapa em pedaços | Árvores, cocos das palmeiras, bairros, comunidades e relevo ficam em grupos por região (células de 120 a 600 m). Perto da câmera, a árvore é desenhada completa; mais longe, com uma copa simplificada; o tronco e os cocos somem de longe. No perfil Baixo, que usa névoa, some também o que a névoa já apagou (além de 2,3 × o alcance de visão, sobra menos de 0,2% da cor). As copas completas do perfil Médio ficaram mais leves | `pedacos.test.ts` (6 testes): distância até o pedaço, folga para não piscar, distâncias por perfil, grupos por célula, troca de nível |

| Antes | Depois |
|-------|--------|
| ![Rua comercial, antes](imagens/v091-96-rua-comercial-antes.jpg) | ![Rua comercial, depois](imagens/v091-97-rua-comercial-depois.jpg) |
| ![Cidade vista de lado, antes](imagens/v091-88-cidade-vista-de-lado-antes.jpg) | ![Cidade vista de lado, depois](imagens/v091-89-cidade-vista-de-lado.jpg) |

![Posto Farol à noite](imagens/v091-90-posto-noite.jpg)
![Posto Gaivota de dia](imagens/v091-91-posto-dia.jpg)
![Sobrados na rua comercial](imagens/v091-92-sobrados.jpg)
![Casas com muro na encosta](imagens/v091-93-casas-com-muro.jpg)
![Prédio com jardim na frente](imagens/v091-94-predio-com-jardim.jpg)
![Torre comercial com recuo e mastro](imagens/v091-95-torre-comercial.jpg)
![Cais Velho à noite, com os postes novos](imagens/v091-98-cais-velho-noite.jpg)
![Via expressa à noite](imagens/v091-99-via-expressa-noite.jpg)

**O que custava mais caro.** Antes de mudar, medimos o que cada malha
desenhava. Na rua da cidade, no perfil Baixo, eram 1,23 milhão de triângulos
por quadro. Um quarto disso eram as copas das árvores dos bairros novos, a
quase 1 km de distância. Depois vinham a mata dos morros e os cocos das
palmeiras: cada coco tinha 256 triângulos para uma bola de 28 cm.

**Desenho por quadro, antes e depois do B4.** Medido no Chromium headless,
na mesma posição de câmera, contando os triângulos das malhas que o motor
manda desenhar:

| Perfil | Vista | Triângulos (antes → depois) | Malhas desenhadas |
|--------|-------|-----------------------------|-------------------|
| Baixo | rua da cidade | 1,23 mi → 0,74 mi (−40%) | 299 → 296 |
| Baixo | praia | 1,05 mi → 0,72 mi (−31%) | 354 → 357 |
| Baixo | Centro Antigo | 0,71 mi → 0,38 mi (−46%) | 50 → 58 |
| Médio | rua da cidade | 2,07 mi → 1,07 mi (−48%) | 383 → 404 |
| Médio | praia | 1,67 mi → 1,02 mi (−39%) | 409 → 440 |
| Médio | Centro Antigo | 1,39 mi → 0,67 mi (−52%) | 49 → 73 |

O número de malhas desenhadas quase não mudou: os pedaços somem quando estão
longe, mas agora há mais pedaços. Os triângulos caíram de 31% a 52%. No Médio,
parte da queda vem da copa completa mais leve (1024 triângulos em vez de 1600).

**O que não mudou.** O mapa continua sendo montado inteiro na abertura: a
montagem leva cerca de 2 s no navegador de testes, menos do que as texturas
e os shaders. O que pesava no celular era desenhar, não montar, e é isso que
os pedaços resolvem. Montar só os pedaços perto do jogador, enquanto ele
anda, fica para quando a montagem pesar.

**Correção durante o trabalho.** A primeira captura do posto mostrou os
letreiros de cabeça para baixo, e o totem com o pedaço errado da textura. A
textura dos letreiros sobe sem inverter, e a conta da coordenada vertical
estava invertida. Corrigido e conferido nas capturas de dia e de noite.

**Testes da v0.9.1.** Unidade 196/196 (novos: `variedade`, `postes` e
`pedacos`). Ponta a ponta aqui, na versão final: `smoke` 10/10, `interiors`
21/21, `regiao` 17/17 (agora confere a entrada no posto, o muro das casas, os
188 postes com 646 luzes e a contagem de cada tipo de prédio), `story` 37/37
e `city` 18/18. Fotos do perfil Baixo antes e depois do corte na névoa, de
longe e de lado: iguais, nada some no horizonte. No CI, no commit 6c69362,
9 das 12 tarefas já tinham passado quando este texto foi escrito (as outras
3 ainda rodavam); o resultado final fica no PR.

**Limitações conhecidas.**
- Os postos ainda não têm função: não dá para abastecer nem entrar na loja
  de conveniência.
- As torres comerciais, os sobrados, as casas e os galpões da cidade não têm
  interiores (como os prédios dos bairros).
- A copa simplificada das árvores, vista de perto do limite, é mais facetada.
  A troca acontece a 130 m (Baixo), 220 m (Médio) e 340 m (Alto).
- As paredes de dentro das lojas formam uma malha só, desenhada sempre
  (43 mil triângulos). Dividir em pedaços fica para depois.
- Continuam valendo as limitações da v0.9.0 sobre o relevo (muros de arrimo
  vistos de cima e a borda íngreme das comunidades) e sobre o miolo dos
  quarteirões dos bairros.

### iPhone fechando no Ultra (v0.9.2, 04/12/2026)

**Problema.** O proprietário trocou a qualidade para Ultra no iPhone e o jogo
parou de abrir: o Safari mostrava "um problema ocorreu repetidamente". No
Ultra, as sombras usam 4 mapas de 4096 × 4096 com 4 bytes por ponto
(256 MB), e o reflexo do céu também é maior. O Safari fecha a página quando
falta memória. Como a qualidade escolhida fica salva no aparelho, a página
fechava de novo a cada abertura. Não havia jeito, dentro do jogo, de voltar
atrás. O caminho pelos Ajustes do iPhone (Safari, Avançado, Dados dos Sites)
pode estar bloqueado pelo código do Tempo de Uso.

**O que mudou.**
- No celular, Ultra e Cinematográfico usam no máximo as sombras (2048, 3
  cascatas, uns 48 MB), o reflexo do céu e a distância de visão do Alto. O
  resto do perfil (efeitos, nitidez) continua. A tela de Configurações avisa
  isso no celular.
- Proteção contra queda: enquanto o jogo está na tela, a sessão fica marcada
  como aberta, com o nível em uso. Ao sair do jeito normal (fechar, trocar de
  aba ou de app), ela é marcada como fechada. Se ao abrir a marca ainda está
  aberta, a página caiu. Então a qualidade desce para a automática do
  aparelho (no iPhone, Médio) ou um nível abaixo dela, e a tela de início
  explica o que aconteceu. No Baixo, os efeitos de imagem ficam mais leves
  até desligar. Quedas seguidas chegam ao mais leve em até 4 aberturas.
- Modo seguro pelo endereço: `?seguro=1` volta a qualidade para Baixo e
  guarda isso.

**Verificação.** Testes de unidade em `tests/unit/crash-guard.test.ts`
(limites no celular, marca de sessão, dados estragados, descida depois de
cada queda). Novos cenários no teste da partida (`tests/e2e/boot.mjs`), num
celular emulado: queda no Ultra abre na automática e avisa; recarregar do
jeito normal não avisa; Ultra no celular fica com sombras 2048 em 3 cascatas;
`?seguro=1` guarda Baixo e avisa.

**Limitações.** Não temos um iPhone aqui: a memória exata em que o Safari
fecha a página não foi medida, e o Alto pode cair num iPhone mais antigo.
Nesse caso a proteção baixa a qualidade na abertura seguinte. Fechar o
navegador à força com o jogo na tela também conta como queda, e a qualidade
baixa uma vez (dá para subir de novo em Configurações).

### Polícia perseguindo de carro (v0.9.3, 04/12/2026)

**Problema.** O proprietário disse que a polícia não perseguia o carro em
alta velocidade e pediu mais interatividade e realismo. Até a v0.9.2 a
viatura andava pelas faixas do trânsito como um carro da IA comum: seguia a
rua sem física, no máximo a uns 50 km/h, e escolhia o caminho pelo
cruzamento mais próximo do jogador em linha reta (às vezes entrava numa rua
lateral). Ao chegar perto, os policiais desciam mesmo com o jogador em
movimento. O carro do jogador passava fácil.

**O que mudou.**
- Rota pelas ruas pelo caminho mais curto: a viatura calcula a distância de
  cada cruzamento até o jogador pelas ruas (Dijkstra ao contrário, refeito a
  cada meio segundo) e mira um pouco à frente dele (posição daqui a 1,5 s).
  Se o jogador está no meio de uma rua, a conta parte das duas pontas dessa
  rua, e a viatura entra nela pelo lado certo. Em rota, ela anda acima do
  limite da via, até 180 km/h, e acelera mais forte que o trânsito.
- Perto e com o jogador à vista (até 60 m, sem prédio no meio), a viatura
  sai da faixa e passa a ser dirigida pela mesma física do carro do jogador:
  volante, acelerador e freio de mão. O motorista mira à frente do jogador,
  tenta encostar na traseira (para fazer rodar), desvia de paredes e carros
  com "antenas" (raios para a frente e para os lados), dá ré quando fica
  preso e ganha mais força de motor quando fica para trás.
- Os policiais só descem quando o jogador para (abaixo de 9 km/h por 1,5 s)
  ou sai do carro. A viatura freia, para perto e aí eles descem. Se o
  jogador arranca de novo, ela volta a perseguir.
- Parado dentro do carro com policiais do lado, o jogador é preso ("desce
  do carro com a mão na cabeça!") e vai para a delegacia.
- Correção de um defeito antigo: a barra de prisão nunca chegava ao fim. A
  cada quadro ela descontava um pouco antes de ser conferida, e a polícia
  só somava depois (até 1). Ninguém era preso, nem a pé. Agora a conta é
  conferida antes do desconto.
- Se perde o jogador de vista por mais de 4 s, ou fica a mais de 90 m, a
  viatura volta para a faixa mais próxima (só onde ninguém está vendo, ou
  bem encaixada na faixa) e segue pela rota. Se não tem faixa por perto e o
  jogador sumiu, ela desiste.
- Bloqueio a partir do alerta 3: com o jogador correndo, a polícia monta,
  entre 130 e 230 m à frente na mesma rua, duas viaturas atravessadas na
  pista com policiais atrás. Nunca aparece à vista a menos de 150 m.
- Correção que também valia para o trânsito: ao entrar num carro, o corpo
  invisível do personagem ficava parado onde ele entrou, como um poste em
  que os carros batiam. Agora esse corpo sai da colisão enquanto o jogador
  dirige.

**Verificação.** Testes de unidade: 216/216 (novos: `pursuit.test.ts`, com
o caminho mais curto, o alvo no meio de uma rua, o motorista e as regras de
parada e desistência; `traffic-chase.test.ts`, com o encaixe na faixa e o
ponto de bloqueio em todas as ruas longas; força do motor com reforço em
`vehicles.test.ts`). Novo teste de ponta a ponta `tests/e2e/chase.mjs`,
15/15 aqui:
- com alerta, a viatura aparece a 112 m e vem pelas ruas até menos de 60 m;
- com o jogador fugindo numa reta de uns 170 m, a viatura passa a dirigir
  pela física, fica a no máximo 42 m, chega a 17 m a 115 km/h e ninguém
  desce do carro;
- o jogador freia: a viatura para a 4 m e os policiais descem;
- parado no carro com policial do lado: preso, vai para a delegacia;
- alerta 3: bloqueio com duas viaturas a 224 m e policiais;
- a pé, parado e desarmado perto da viatura: preso;
- sem erros no console.

As primeiras rodadas acharam os dois defeitos antigos: a viatura parava
seco, a 70 km/h, no ponto em que o jogador tinha entrado no carro (o corpo
invisível do personagem), e a prisão não acontecia. Os dois foram
corrigidos antes desta versão. Sem regressão em `drive.mjs` (11/11) e
`city.mjs` (18/18).

**Limitações.**
- A perseguição foi medida numa reta longa da avenida. Em curvas fechadas e
  cruzamentos a viatura pode bater na parede; ela dá ré e tenta de novo,
  mas isso não entrou no teste.
- Perseguindo de perto, a viatura vai direto atrás do jogador, sem seguir o
  mapa das ruas. Num miolo de ruas estreitas ela pode perder o jogador e
  voltar para a rota.
- O custo de cada viatura dirigida pela física (raios de desvio a cada
  quadro) não foi medido nos aparelhos do proprietário.
- Não conferimos no teste a batida do jogador contra o bloqueio.
- Tudo foi medido no Chromium de testes, sem placa de vídeo, a cerca de
  1 quadro por segundo (a simulação anda em passos fixos de 1/60 s).

### Abertura da história e conversas em cena (v0.10.0, 04/12/2026)

**Problema.** No pedido de 03/12 o proprietário disse que a história não tinha
introdução e que os diálogos tinham que ser mais longos, interativos e
legais, "além das legendas". Até a v0.9.3 o jogo começava direto na orla, e
as falas das missões eram só legendas que passavam sozinhas no rodapé, sem
câmera, sem escolha e sem consequência.

**O que mudou.**
- **Abertura (jogo novo).** Seis trechos de narração com um sobrevoo pela
  cidade: o mar com a orla e os morros atrás, a estrada da serra vista do
  alto, o Centro Antigo, a entrada do morro, o quiosque da Dona Zélia e, por
  fim, a câmera desce até as costas do protagonista e o jogo assume dali sem
  salto. Em cada trecho a câmera desliza devagar entre duas poses e corta
  seco para o próximo. A narração apresenta o bairro e os Tubarões, sem dar
  nome nem gênero ao protagonista. E passa um trecho; Espaço (A no controle)
  pula a abertura inteira. No celular há o botão "Pular abertura", e ele
  também aparece na pausa. A abertura vista fica gravada e não se repete.
- **Conversas em cena.** As conversas das missões e o bate-papo viraram
  cenas: faixas pretas de cinema, o HUD some, o jogador para e a câmera
  enquadra quem fala por cima do ombro de quem ouve (planos de dois, plano
  aberto na narração). O texto aparece aos poucos; E mostra a fala inteira e
  outro E passa. Os personagens gesticulam ao falar, balançam a cabeça
  ("não") e confirmam ("sim"), e a Zélia faz o gesto de entregar o envelope
  e o pagamento.
- **Escolhas de resposta.** O capítulo 1 foi reescrito com falas mais
  longas, uma introdução antes de cada missão e 12 momentos de escolha
  (números, setas, toque ou clique). Parte das escolhas só muda a resposta;
  algumas mudam o jogo. Na Taxa de proteção, "Calma. Ninguém precisa se
  machucar." faz um dos três Tubarões desistir da briga, e "[Pagar a taxa:
  R$ 200]" (só aparece com R$ 200 no bolso) manda os três embora, mas a Zélia
  reage e o fim do capítulo muda. Uma promessa feita na missão 1 é cobrada na
  missão 3. As escolhas ficam gravadas com o progresso.
- **Bate-papo com assuntos.** Fora das missões, a Zélia e o Seu Aníbal têm
  uma lista de assuntos ("Como anda o bairro?", "Me conta dos Tubarões."…);
  o assunto escolhido sai da lista, e as respostas mudam com o que já
  aconteceu na história.
- **Continuar e Novo jogo.** Na tela de título, com um jogo salvo, aparecem
  "Continuar" e "Novo jogo". O novo jogo pergunta antes e lista o que vai ser
  apagado (missões, escolhas, dinheiro, saldo no banco, carro na garagem,
  roupa comprada). As configurações continuam. Confirmado, tudo volta ao
  começo (R$ 500 no bolso) e a abertura passa de novo.
- A faixa de início de missão descia sobre a narração da cena; agora fica no
  alto quando há cena.

**Verificação.** Testes de unidade: 235/235 (novos: `dialogue.test.ts`, com o
andamento das falas, escolhas, condições, efeitos, conversas em laço e os
planos de câmera; `prologue.test.ts`, com os planos da abertura; e
`missions.test.ts` atualizado para o capítulo reescrito, conferindo também
que nenhuma fala cita nome ou gênero do protagonista). Novo teste de ponta a
ponta `tests/e2e/abertura.mjs`, 21/21 aqui:
- com jogo salvo, "Continuar" e "Novo jogo"; o Novo jogo lista o que será
  apagado, "Voltar" não apaga nada e "Apagar e começar" zera história,
  dinheiro, banco, roupa e garagem (na memória e no aparelho) e tira da
  cidade o carro guardado;
- o jogo novo começa pela abertura: narração, faixas de cinema, HUD
  escondido, dica de como passar e pular, câmera sobre o mar, jogador parado;
- E passa para a estrada da serra (câmera a 80 m de altura); Espaço pula, a
  câmera volta para trás do jogador (3,9 m) e fica gravado; o jogador anda;
- ao recarregar, "Continuar" não repete a abertura; sem jogo salvo só há
  "Jogar", que começa pela abertura, e "Pular abertura" funciona pela pausa;
- sem erros no console.

`tests/e2e/story.mjs` foi reescrito para as cenas e passou 47/47 aqui:
começo da missão em cena (faixa, faixas de cinema, narração, câmera mais
alta), narração e faixa sem se cobrir e HUD escondido, E que mostra a fala
inteira (de 9 para 72 de 72 letras) e outro E que passa, escolhas por número
(a tecla 2 faz o jogador falar a segunda resposta), Seu Aníbal em cena no
bar, "Calma…" na Taxa de proteção (um Tubarão vai embora, sobram dois), o
bate-papo com assuntos que saem da lista e "Até mais" que devolve a câmera,
e no celular o botão Usar e o toque numa resposta. Na primeira rodada deu
46/47: com quatro testes rodando ao mesmo tempo, a fala já tinha aparecido
inteira quando o E chegou. O defeito era do teste, que agora aperta E só com
a fala ainda aparecendo.

Demais testes de ponta a ponta nesta versão, aqui e sem regressão: `smoke`
10/10, `ui` 20/20, `drive` 11/11, `city` 18/18, `sea` 12/12, `weather` 18/18,
`interiors` 21/21, `boot` 13/13, `render` 7/7, `chase` 15/15 e `regiao`
17/17. A primeira rodada do `drive` não chegou a começar: ele e o `ui` usam a
mesma porta e o roteiro local rodou os dois juntos (no CI cada um roda
separado); rodado de novo, passou. O `abertura.mjs` passou a usar uma porta só
dele (dividia com o `regiao`).

![Abertura: a orla vista do mar, com a narração](imagens/v0100-90-abertura-mar.jpg)
![Conversa em cena: a Dona Zélia e as respostas para escolher](imagens/v0100-91-conversa-escolha.jpg)

**Limitações.**
- As falas não têm voz. A escolha (sem voz, voz do aparelho ou vozes de IA
  pagas) e o protagonista aguardam a decisão do proprietário.
- O plano da estrada da serra, no gráfico Baixo, sai enevoado: a estrada
  aparece, mas os cotovelos não ficam nítidos.
- Nos planos de longe da abertura não aparece gente: pedestres e trânsito só
  existem perto do jogador.
- Tudo foi medido no Chromium de testes, sem placa de vídeo, a cerca de 1
  quadro por segundo. O ritmo da abertura e do texto não foi conferido num
  celular de verdade.

### Guia da missão, mapa grande e correções (v0.10.1, 04/12/2026)

**Pedidos.** Em 04/12 o proprietário pediu um "guiazinho" para as missões
(do nosso jeito), mais interatividade no mapa, e apontou dois defeitos: a
hospitalização levava a um lugar errado e "um boneco atravessa o outro, isso
NÃO pode acontecer".

**O que mudou.**
- **Guia.** O jogo sempre sabe para onde o jogador está indo: o destino que
  ele marcou no mapa; senão, o alvo da missão em andamento; senão, o contato
  com missão mais perto. A rota vai **pelas ruas** (as curvas da serra
  incluídas), é desenhada no minimapa e no mapa grande (amarela para missão
  e contato, rosa para o destino marcado) e é refeita quando o jogador sai
  dela, quando o alvo anda ou a cada 4 s. Fora da rua (areia, becos, mata), o
  começo e o fim são retas curtas até a rua.
- **Marcador na tela.** Ícone, nome do destino ("Banco Maré Alta", "Dona
  Zélia", "Destino marcado") e quanto falta **pelo caminho** ("180 m",
  "1,3 km"). Fora da vista ou atrás da câmera, ele fica preso na borda com uma
  seta para onde virar. Some nas cenas e quando o jogador chega.
- **Mapa grande.** Tecla M, botão Back/Select do controle ou toque no
  minimapa. O jogo para por baixo. Mostra a cidade inteira: ruas, estradas e
  via expressa (com o nome de perto), bairros, comunidades, praia, mar, Pedra
  do Farol, estabelecimentos com a letra de cada tipo, contatos, alvo,
  polícia e o jogador. Clique ou toque marca um destino (de novo no alfinete:
  tira); arrastar move; roda ou pinça aproxima; "Onde estou", "Tirar
  destino" e "Voltar ao jogo". No controle: analógico move, gatilhos
  aproximam, A marca no centro, X tira, B volta. A legenda abre e fecha.
  Chegando no destino marcado, ele some com o aviso "Você chegou ao destino
  marcado".
- **Hospital e delegacia.** A causa: os pontos de volta eram fixos e tinham
  sido escolhidos antes de o mapa mudar. O do hospital ficava 6,4 m dentro de
  um prédio e o da delegacia 1,4 m dentro de outro: o jogador voltava preso na
  parede. Agora o ponto é a calçada da cidade mais perto do desejado, a pelo
  menos 1,5 m de qualquer prédio, olhando ao longo da calçada.
- **Ninguém atravessa ninguém.** Até aqui as pessoas da cidade não tinham
  colisão entre si, e o jogador só empurrava quem andava. Agora, a cada passo:
  duas pessoas de pé que se encostam são afastadas (quem não sai do lugar,
  como a Dona Zélia, o atendente ou quem está sentado na cadeira de praia,
  não cede); quem anda desvia de quem está logo à frente pelo lado (de frente
  um para o outro, cada um vai para a sua direita); e o jogador a pé empurra
  quem anda e é barrado por quem não sai do lugar.

**Verificação.** Testes de unidade: 260/260. Novos: `route.test.ts` (7: busca
de rua igual à busca em todas, rota sempre por cima das ruas entre 40 pares
sorteados, curvas da serra, Centro Antigo, alvo na areia), `guide.test.ts`
(6: andando pela rota a distância só diminui e a rota não é refeita à toa;
refaz ao sair dela, quando o destino muda e com o tempo), `crowd.test.ts` (8:
quem cede e quem não cede, duas pessoas no mesmo ponto, dois andando de
frente desviam cada um pela sua direita sem nunca se atravessar, multidão
parada que se espalha, jogador barrado por quem não sai do lugar),
`respawn.test.ts` (3: os pontos antigos ficavam dentro de prédios; os novos
estão na calçada, a 1,5 m ou mais de todos os prédios) e um teste novo em
`rotas.test.ts` (o eixo de cada via da região).

Novo teste de ponta a ponta `tests/e2e/guia.mjs`, 19/19 aqui:
- sem missão, o guia leva à Dona Zélia; M abre o mapa e o jogo para (sem o
  menu de pausa por cima);
- clique no Centro Antigo marca o destino a 0 m do clique; a rota pelas ruas
  tem 1.269 m (1.093 m em linha reta) e o mapa diz "1,3 km pelo caminho";
- clique no alfinete tira, outro clique põe; arrastar move 100 px sem marcar;
  M fecha e o jogo volta;
- a rota aparece no minimapa na cor rosa; olhando para o destino, o marcador
  mostra "Destino marcado · 1,3 km"; de costas, vai para a borda de baixo com
  a seta;
- andando 300 m pela rota, falta 320 m a menos (1.269 → 949 m); chegando, o
  destino some e o aviso aparece;
- com a missão "Primeiro dia" em andamento, o guia leva ao Banco Maré Alta
  (180 m) e a rota fica amarela no minimapa;
- no celular, tocar no minimapa abre o mapa, um toque marca o destino e
  "Voltar ao jogo" fecha;
- sem erros no console.

No `city.mjs` entraram 5 verificações (de 18 para 23; passou 23/23): em
12 amostras nenhum par de pessoas de pé ficou a menos de 0,5 m (o mais perto,
1,09 m); duas pessoas postas no mesmo ponto se separam (2,78 m depois de
0,3 s); o jogador posto em cima de quem está sentado na cadeira é barrado
(0,62 m entre os dois) e a pessoa fica na cadeira; depois do hospital o
jogador está na calçada, a 1,5 m da parede, e sai andando (8,1 m em 2 s). O
`chase.mjs` confere a delegacia do mesmo jeito.

O `chase.mjs` falhou no CI do último envio da v0.10.0 (que só mudava
documentação) e aqui, com quatro testes ao mesmo tempo: segurando o freio, o
teste esperava a velocidade ficar entre −1 e 1 m/s, mas com poucos quadros
por segundo o carro passa de "andando" para "dando ré" entre duas leituras e
o teste esperava para sempre. Era defeito do teste: agora basta ter parado ou
começado a dar ré. O `regiao.mjs` tinha a mesma espera em dois lugares e foi
corrigido junto.

Desempenho: calcular uma rota leva menos de 0,5 ms (a rede tem 65
cruzamentos e 172 trechos); o marcador é um elemento só, movido a cada
quadro; o mapa grande só desenha enquanto está aberto.

![Mapa grande: destino marcado no Centro Antigo e a rota pela orla](imagens/v0101-92-mapa.jpg)
![Marcador do destino na tela e a rota no minimapa](imagens/v0101-93-guia.jpg)

**Limitações.**
- A rota segue as ruas de carro. A pé, nos becos das comunidades e na mata,
  ela não sabe dos atalhos: o fim é uma reta até o alvo.
- A rota não respeita mão única para quem está a pé (segue o sentido dos
  carros).
- A separação das pessoas não olha paredes: num canto apertado, alguém pode
  ser empurrado contra um muro (na calçada não aconteceu nos testes).
- O mapa ainda usa a letra do sistema; a fonte própria aguarda a escolha do
  proprietário.
- Não conferido num celular de verdade nem com controle físico (o controle
  foi testado só pelo código).

### Hospitais, delegacias e presídio (v0.11.0, 04/12/2026)

**Pedido.** Em 04/12 o proprietário pediu "várias delegacias, prisões,
hospitais" e apontou que a hospitalização estava bugada (corrigida na
v0.10.1: o jogador voltava dentro de um prédio). Até aqui o hospital e a
delegacia eram só um ponto na calçada da orla, sem prédio.

**O que mudou.**
- **Nove prédios públicos, cada um com nome.** Na cidade: Hospital da Orla e
  Delegacia da Orla. No Cais Velho: Hospital do Cais, Delegacia do Porto e o
  Presídio do Cais Velho. No Centro Antigo: Hospital do Centro Antigo e
  Delegacia Central. No Jardim do Alto: Pronto-Socorro do Alto e Delegacia do
  Jardim. Nos bairros, cada um é um lote próprio, posto ao lado de uma via
  antes dos lotes comuns (que se ajeitam em volta), com recuo e pátio na
  frente. Na cidade, o hospital ocupa o lugar de dois prédios vizinhos numa
  fileira comercial ou residencial, e a delegacia o de um. As lojas onde se
  entra não mudaram de lugar.
- **Cara de hospital.** Fachada branca com janelas em faixa, faixa vermelha
  no alto, o nome no letreiro, a cruz vermelha numa placa no telhado,
  heliponto nos de 5 andares ou mais, entrada de vidro e a marquise do
  "PRONTO-SOCORRO 24 H" com colunas.
- **Cara de delegacia.** Fachada clássica cinza-clara, faixa azul com o nome
  e um brasão fictício, porta de vidro com a marquise "POLÍCIA", luzes azuis
  dos dois lados da porta (acesas também de dia), mastros com bandeiras azul e
  branca, e uma viatura parada: no pátio, nos bairros; na vaga da rua em
  frente, na cidade. A viatura é um carro como os outros: dá para entrar e
  sair com ela.
- **Presídio.** Muralha de concreto de 6,5 m com cerca de grade no alto,
  quatro guaritas nas quinas com holofote, portaria de dois andares com o
  nome, portão de veículos de chapa e porta de vidro, e três pavilhões de
  celas no pátio.
- **À noite** acendem o nome no letreiro, a cruz do hospital, as marquises, a
  porta de vidro e algumas janelas (como nos prédios em volta); no presídio,
  os holofotes das guaritas e a portaria. Conferido nas capturas às 21 h.
- **Para onde o jogador vai.** Ferido, acorda no hospital mais perto de onde
  caiu (conta de R$ 100). Preso com até 2 estrelas, vai para a delegacia mais
  perto (fiança de R$ 150, perde a munição de reserva e fica com no máximo 6
  balas no pente). Preso com 3 estrelas ou mais, vai para o presídio
  (advogado de R$ 400 e toda a munição apreendida; a pistola fica, sem bala,
  até comprar mais no clube de tiro). A saída é no pátio da frente, nos
  bairros, ou na calçada em frente à porta, na cidade, longe de árvores e
  postes, de costas para o prédio. A tela de aviso diz o nome do lugar
  ("Hospital do Centro Antigo · Conta do hospital: R$ 100").
- **Mapa.** No minimapa e no mapa grande, H vermelho marca os hospitais, D
  azul as delegacias e # o presídio, na porta de cada um; a legenda do mapa
  grande tem os três.
- **Pátio firme.** O piso do pátio dos prédios dos bairros ganhou colisão na
  altura da calçada (antes era só desenho).

**Verificação.** Testes de unidade: 269/269 e tipos sem erro. Novos: `civico.test.ts` (8:
quatro hospitais, quatro delegacias e um presídio com nomes diferentes; a
saída de cada um fora de todos os prédios da cidade e dos bairros; na
cidade, a saída na calçada a 1,5 m da fachada e a 1,8 m ou mais de árvores e
postes; a planta não passa da calçada; 3 estrelas levam ao presídio; vai para
o mais perto; sem presídio, cai na delegacia; a vaga da viatura cabe no pátio,
longe da porta e dos mastros), um teste novo em `bairros.test.ts` (todos os
prédios públicos dos bairros no lugar, um hospital e uma delegacia em cada
bairro, o presídio no porto, saída no pátio, fora da pista e na altura da
calçada, pátio sem pegar outro prédio) e `variedade.test.ts` passou a contar
o hospital e a delegacia da cidade na frente dos quarteirões.

Novo teste de ponta a ponta `tests/e2e/civico.mjs`, 21/21 aqui:
- os nove prédios públicos no jogo, com nome;
- ferido no Centro Antigo, acorda no Hospital do Centro Antigo; a tela diz
  "Hospital do Centro Antigo · Conta do hospital: R$ 100", o dinheiro cai de
  R$ 500 para R$ 400, o jogador fica no pátio a 3,0 m da parede e sai andando
  (8,3 m em 2 s);
- preso com 1 estrela no Jardim do Alto, vai para a Delegacia do Jardim; a
  tela diz "Fiança: R$ 150 · munição de reserva apreendida", fica com 6 balas
  no pente e nenhuma de reserva, a pistola continua com ele, e ele sai no
  pátio a 2,5 m da parede;
- uma viatura parada em cada delegacia; a do Jardim no pátio, no chão (na
  altura do piso), a 6,6 m da saída;
- preso com 3 estrelas na orla, vai para o Presídio do Cais Velho, a 1,2 km
  dali; a tela diz "Advogado: R$ 400 · toda a munição apreendida", fica de
  mãos vazias e sem munição, e sai na frente da portaria a 3,5 m da muralha;
- na orla, os mais perto são a Delegacia da Orla e o Hospital da Orla;
- no mapa grande, a legenda tem os três tipos, e os ícones vermelho e azul
  aparecem na porta do hospital e da delegacia;
- sem erros no console.

O `city.mjs` e o `chase.mjs` passaram a conferir o lugar pela última ida
(`lastTrip`): o `city.mjs` confere que, caindo na orla, o jogador acorda no
Hospital da Orla; o `chase.mjs`, que o preso sai na porta da delegacia ou do
presídio (depende das estrelas no momento da prisão), fora do prédio. Na regressão,
a última verificação do `chase.mjs` falhou (14/15): ela ainda esperava o
jogador preso no ponto fixo antigo da delegacia, e ele saiu na porta da
Delegacia da Orla, a mais perto. Era defeito do teste, que agora confere a
última ida.

Regressão de ponta a ponta com a v0.11.0, todas sem falha: smoke 10/10,
ui 20/20, drive 11/11, city 23/23, sea 12/12, chase 15/15 (já com o teste
corrigido), interiors 21/21, story 47/47, regiao 17/17, guia 19/19,
boot 13/13, weather 18/18, abertura 21/21, render 7/7 e o novo civico 21/21.
Na primeira rodada, o mar e a abertura pararam no meio: o ambiente encerra
tarefas em segundo plano depois de 30 minutos. Não era falha do jogo; rodados
de novo com mais tempo, passaram inteiros.

Desempenho: os nove prédios somam 1.876 triângulos em 37 malhas (uma por
material e por bairro, como os prédios dos bairros) e são montados em 47 ms,
dentro dos 22,5 s da abertura no navegador de testes. As quatro viaturas
paradas são carros comuns da frota, quatro a mais na cidade.

![Hospital do Centro Antigo visto de cima: cruz no telhado, letreiro e a marquise do pronto-socorro](imagens/v0110-90-hospital-centro-antigo.jpg)
![Delegacia do Jardim com a viatura no pátio, os mastros e a faixa azul](imagens/v0110-91-delegacia-do-jardim.jpg)
![Presídio do Cais Velho: muralha com cerca, guaritas, portaria e três pavilhões](imagens/v0110-92-presidio.jpg)
![Delegacia da Orla, na cidade, com a viatura na vaga em frente](imagens/v0110-93-delegacia-da-orla.jpg)
![Hospital da Orla na esquina, com a marquise do pronto-socorro](imagens/v0110-94-hospital-da-orla.jpg)
![Delegacia do Jardim às 21 h: letreiro, porta e luz acesos](imagens/v0110-95-delegacia-noite.jpg)
![Hospital do Centro Antigo às 21 h: cruz e letreiro acesos](imagens/v0110-96-hospital-noite.jpg)
![Presídio às 21 h: holofotes das guaritas e portaria acesos](imagens/v0110-97-presidio-noite.jpg)
![Mapa grande: H, D e # nos bairros e na cidade, com a legenda](imagens/v0110-98-mapa.jpg)
![Depois de cair ferido, o jogador acorda na frente do pronto-socorro](imagens/v0110-99-acorda-no-hospital.jpg)

**Limitações.**
- Hospital sem ambulância: o jogo só tem três modelos de carro de passeio, e
  uma ambulância precisa de um modelo de furgão. Fica para a entrega da moto,
  que já vai mexer nos modelos de veículo.
- As viaturas da perseguição continuam surgindo nas ruas perto do jogador,
  não saindo da delegacia mais perto: as delegacias ficam a até 1 km umas
  das outras, e a polícia levaria minutos para chegar. As viaturas paradas são
  só cenário (e carro para pegar); pegar uma não sobe o alerta.
- Não dá para entrar nos prédios públicos: a porta é desenho. Interiores (a
  recepção do hospital, o balcão da delegacia) ficam para depois.
- O presídio não tem cela nem fuga: preso, o jogador sai pela portaria logo
  depois da tela de aviso.
- A bandeira é uma placa parada (não balança com o vento).
- Não conferido num celular de verdade.

### Carro estragado, gasolina e postos (v0.11.1, 04/12/2026)

**Pedido.** Em 04/12 o proprietário escreveu: "o carro não destrói, e nem tem
gasolina, não existem bancos, postos, mercados". Os bancos e mercados já
existiam na cidade (v0.7.0); os postos eram só cenário.

**O que mudou.**
- **Lataria de 0 a 100** (`src/vehicles/condition.ts`, lógica pura):
  - batidas: o carro mede o tranco (quanto a velocidade muda de um passo da
    física para o outro). Até 3 m/s não estraga; acima disso, tira
    `1,1 × (tranco − 3)^1,5` pontos, então uma batida forte estraga mais que
    duas fracas. No teste, bater a 100 km/h num carro parado tirou 31
    pontos do carro do jogador e 43 do outro;
  - tiros: cada bala que acerta um carro tira 3,5 pontos;
  - explosão de outro carro a até 8 m: empurra e estraga (mais perto, mais).
- **Estados, cada um com cara própria:**
  - abaixo de 70, **amassado**: a lataria troca por uma versão deformada (frente
    e traseira afundadas, capô baixo, laterais com mossa);
  - abaixo de 35, **soltando fumaça** cinza do capô, e o motor perde força (até
    55%);
  - em 0, **pegando fogo**: chamas e fumaça preta, o motor morre, e em 8
    segundos o carro **explode** (bola de fogo, estrondo, o carro pula e a câmera
    treme);
  - **queimado**: fica preto, sem luz, soltando fumaça por uns 45 segundos, e
    fica na rua como cenário (não dá para entrar).
- **Explosão fere** quem está a pé a até 7 m: até 138 pontos colado no
  carro, uns 8 na borda (a vida cheia é 100). Quem fica dentro do carro vai para o hospital. Explodir um carro na
  frente de alguém é crime (2 estrelas).
- **Polícia e trânsito:** viatura pegando fogo sai da perseguição e fica parada
  na rua; carro do trânsito pegando fogo é largado, e o motorista desce e foge.
- **Gasolina:** tanque de 45 L (hatch), 50 L (sedã) ou 60 L (SUV). Só o carro
  do jogador gasta: pouco parado, mais acelerando forte; um tanque cheio dura
  uns 20 minutos dirigindo. Sem gasolina, o motor morre e o carro anda no
  embalo. Os carros estacionados da cidade têm de 25% a 85% do tanque.
- **Postos funcionando:** parou embaixo da cobertura das bombas, em pouco mais
  de 1 s o tanque enche e o dinheiro sai (R$ 6,20 o litro). Sem dinheiro
  bastante, põe o que dá. O posto aparece no minimapa e no mapa grande (C
  verde, "Posto (combustível)").
- **Oficina conserta:** com um carro amassado no elevador, o balcão oferece
  "Consertar" (R$ 4 por ponto, mínimo R$ 60), que deixa a lataria e o motor
  novos. Carro inteiro: "Pintar", como antes. Carro queimado não tem conserto.
- **Garagem lembra** a gasolina e a lataria do carro guardado.
- **Painel:** duas barras novas embaixo do velocímetro, gasolina (amarela,
  vermelha piscando abaixo de 15%) e lataria (verde, amarela, vermelha).
  Avisos na tela para fumaça, fogo e tanque vazio.
- **Som:** batida (pancada e lata, mais forte quanto maior o tranco) e
  explosão (estalo, estrondo grave e o ronco do fogo); o motor para de roncar
  quando morre.
- Tela de Controles: duas linhas novas no Carro (painel, posto e oficina).

**Como funciona por dentro.** A fumaça, o fogo e a explosão são cinco sistemas
de partículas para a cidade inteira (uma chamada de desenho cada); as
partículas nascem no capô dos até 6 carros estragados mais perto da câmera
(até 140 m). Na qualidade baixa, 60% das partículas; na média, 80%. As partículas
andam no tempo do jogo: num aparelho travando, o Babylon contaria o tempo real
do quadro e as chamas morreriam no mesmo quadro em que nascem. A lataria
amassada é uma segunda malha de cada modelo (deformada uma vez, ao carregar),
com a mesma cor por carro: amassar só troca a cópia, sem custo por quadro.

**Verificação.**
Testes de unidade: 280/280 (novos: `condition`, com batida, amassado,
fumaça, fogo e explosão, força do motor, consumo, tanque vazio, abastecer e
conserto; e `postos`, que confere a
cobertura das bombas dentro do lote, a 1,6 m do meio-fio e a 2,2 m da
esquina, o carro embaixo dela e na rua, as coberturas sem se encostar e o
crime "explodir" com e sem testemunha).

Novo `dano.mjs`, 19/19 aqui:
- painel com gasolina e lataria cheias;
- batida a 100 km/h num carro parado: o carro do jogador foi a 69 (amassado,
  tranco de 12,2 m/s) e o outro, de 100 a 57, contando como estrago do
  jogador;
- lataria abaixo de 35: fumaça e aviso; em 0: fogo, aviso e o carro parado
  com o acelerador no fundo;
- uns segundos depois, explode; quem ficou dentro acorda no Hospital da Orla,
  e a carcaça fica na rua, sem "Entrar", soltando fumaça preta;
- explosão a 4 m de quem está a pé: vida de 100 para 36;
- 10 tiros: lataria de 100 para 65; 30 tiros: fogo, explosão e alerta 2;
- tanque vazio: aviso, e o carro perde velocidade com o pé no acelerador
  (10,3 para 8,5 km/h); a barra fica em 0% piscando;
- Auto Posto Brisa: de 5 para 50 L, R$ 280; com R$ 31, põe 5 L e cobra R$ 31;
- oficina: "Consertar o Brisa (R$ 240)", lataria 100, e depois "Pintar";
- viatura pegando fogo sai da perseguição e fica na rua; carro do trânsito
  pegando fogo é largado e continua rolando (13,7 para 8,9 m/s);
- posto no mapa grande; a garagem devolve o carro com a gasolina e a lataria
  de quando foi guardado; sem erros no console.

Na primeira rodada, 17/18: o carro do trânsito pegando fogo continuava com a
IA. Ao ser largado, a física assumia com a velocidade zerada e o carro era
estacionado de novo. Corrigido com `Vehicle.letGo()`, que solta o carro sem
perder a velocidade (usado também na viatura). A verificação da garagem
entrou depois, e a segunda rodada passou inteira (19/19).

Regressão de ponta a ponta com a v0.11.1, todas sem falha: smoke 10/10,
ui 20/20, drive 11/11, chase 15/15, city 23/23, sea 12/12, weather 18/18,
interiors 21/21, story 47/47, abertura 21/21, boot 13/13, render 7/7,
regiao 17/17, guia 19/19, civico 21/21 e dano 19/19. A suíte `dano` entrou
no CI (17 tarefas).

Nas fotos de referência, a bola de fogo da explosão quase não aparecia: as
partículas saíam rápidas demais (4 a 9 m/s) e sumiam antes de formar a bola.
Ela foi refeita mais densa (110 partículas na qualidade alta), mais lenta,
subindo e durando até
1,5 s, clara no começo e depois laranja e vermelho-escuro. Com isso, o
`dano.mjs` rodou de novo e passou inteiro (19/19).

Para as fotos, o modo de foto dos testes (`photo`) ganhou a opção de deixar
a cidade e os carros andando com a câmera parada: antes, com a câmera de
foto, o fogo e a fumaça ficavam parados.

Fotos de referência (`tests/e2e/dano-fotos.mjs`, qualidade alta):

![Três carros iguais na avenida: soltando fumaça (na frente), amassado e inteiro (atrás)](imagens/v0111-90-inteiro-amassado-fumaca.jpg)
![Carro amassado de perto: frente afundada, capô baixo e para-choque caído](imagens/v0111-91-amassado.jpg)
![Carro pegando fogo no capô, com fumaça preta subindo](imagens/v0111-92-fogo.jpg)
![Explosão: bola de fogo e o carro jogado para cima](imagens/v0111-93-explosao.jpg)
![Carcaça queimada e capotada na rua; um pedestre foge](imagens/v0111-94-carcaca.jpg)
![Carro parado embaixo da cobertura do posto: o tanque encheu e o dinheiro saiu](imagens/v0111-95-posto.jpg)
![Painel com pouca gasolina (barra vermelha) e lataria em 45 (amarela)](imagens/v0111-96-painel.jpg)
![Carro pegando fogo à noite, embaixo da cobertura de um posto](imagens/v0111-97-fogo-noite.jpg)

**Limitações.**
- Não há peças soltando (para-choque, porta) nem vidro quebrando: o amassado
  é uma malha só, igual em todo carro do mesmo modelo, e não depende de onde
  foi a batida.
- Pneu não fura com tiro.
- Os carros da IA (trânsito e polícia) não gastam gasolina.
- O frentista não aparece: o tanque enche sozinho.
- Só os postos da cidade funcionam; os bairros novos ainda não têm posto. Na
  v0.13.0 o Distrito Industrial ganhou o Posto Gaivota. O comércio nos
  bairros (v0.17.0) trouxe lojas de balcão, lotéricas e caixas 24h, mas os
  bairros da v0.9.0 continuam sem posto (ver os limites da v0.17.0).
- Não conferido num celular de verdade.

#### Correção: a viatura empurrava o carro do jogador parado (04/12/2026)

O teste de ponta a ponta da perseguição (`chase`) falhou no CI do PR na
v0.11.1 e já tinha falhado uma vez na v0.10.0, sempre no mesmo passo:
segurando S, o carro do jogador não chegava a menos de 1 m/s em 120 s. Na
v0.10.1 isso foi tratado como defeito só do teste (a leitura da velocidade
pulava de +2 para −2 entre dois quadros) e a espera foi corrigida. A falha
voltou, então essa explicação estava incompleta.

**Causa.** Perto do jogador, a viatura sempre queria andar "a velocidade
dele + 4 m/s" (`src/police/pursuit.ts`). Quando o jogador freava, ela
encostava na traseira e ficava empurrando o carro freado. Empurrado acima de
2,5 m/s, o jogador nunca contava como parado, então os policiais também não
desciam.

**Correção.** Com o jogador a menos de 30 m e abaixo de 5 m/s, a viatura
passa a parar atrás dele: quer no máximo 0,7 × (distância − 7 m) e freia se
passar disso. Ela para com uns 2,5 m entre os para-choques (`STOP_GAP`).
Acima de 5 m/s nada muda: ela continua acompanhando e encostando na quina
para rodar o carro.

**Verificação.**
- Dois testes novos em `tests/unit/pursuit.test.ts`:
  - a viatura encostada não acelera em cima do jogador freando;
  - vindo a 54 km/h de 30 m atrás, ela para atrás dele sem encostar.
- Com o motorista antigo, os dois testes falham: encostada, ela acelera
  tudo; e no segundo ainda está a 28 km/h no fim (o carro desses testes não
  bate, passa por dentro; no jogo, ela empurraria o jogador).
- O carro simplificado desses testes ganhou o freio motor do carro do jogo
  (`Vehicle.ts`: 6% da frenagem máxima sem pedal, 25% abaixo de 0,4 m/s).
  Sem ele, o carro do teste andava para sempre no embalo a 2 km/h.
- 282 testes de unidade passando; tipos sem erro.
- O teste `chase` ganhou uma verificação nesse passo, que diz a velocidade
  do carro e onde está a viatura, em vez de só "tempo esgotado". Aqui,
  16/16: o jogador vinha a 115 km/h com a viatura a 19 m; segurando S, o
  carro parou (0 km/h, 4 rodas no chão), a viatura parou a 5 m dele sem
  empurrar e os policiais desceram e prenderam.

**Teste do guia no CI.** Na mesma rodada, o teste `guia` falhou ao tocar no
minimapa no modo celular: o toque passou dos 30 s. A causa era o próprio
teste, que abria um segundo jogo (o do celular) com o primeiro ainda
rodando, e a máquina do CI não dava conta dos dois. Agora o teste fecha o
primeiro jogo antes e dá 120 s às ações, como o teste da abertura. Aqui,
19/19.

Sem regressão nas outras suítes com polícia: `city` 23/23 e `dano` 19/19
aqui.

**Teste da região no CI.** No commit 99b8b89, o `regiao` falhou na subida
do Mirante: o carro subiu só 9,7 m e parou em 198 m da estrada, antes do
cotovelo (330 m). Na rodada seguinte, sem mudança no jogo, passou (334 m).
A causa era o limite do piloto do teste: 8 minutos de relógio. A máquina do
CI que falhou rodou o jogo umas 2,4 vezes mais devagar (198 m em 480 s,
contra 334 m em 334 s), e o tempo acabou no meio da subida. Agora o limite é
em tempo de jogo (120 s), que não depende da velocidade da máquina; o
relógio (25 min) fica só como trava, dentro dos 40 min do job. O teste
também diz quantos segundos de jogo a subida levou. Aqui, 17/17: a subida
levou 29 s de jogo, um quarto do limite.

**Teste da cidade no CI.** No commit bed4e50, o `city` falhou no tiro: 14
balas e nenhuma acertou o pedestre (nem sangue). O teste punha o jogador
sempre 5 m a oeste do pedestre mais perto, sem olhar o que havia no meio.
Aqui, o mais perto costumava ser um banhista na areia, em campo aberto; no
CI era alguém andando na calçada. Medido com um gancho novo de teste
(`lineOfFire`, que confere a linha nos dois sentidos, porque um raio que
começa dentro de um prédio não acusa a parede): em duas medidas, 9 e 10
de 40 pedestres da calçada tinham a linha a 5 m a oeste bloqueada, por um
prédio a uns 3 m; dos banhistas, 0 de 15. Agora o teste procura em volta do
pedestre um lugar com a linha livre antes de atirar, e diz de onde atirou.
Nos 10 bloqueados da segunda medida, a procura achou lugar livre em todos
(5 m a leste, do lado da rua). Aqui, 23/23.

### Moto (v0.12.0, 04/12/2026)

**Pedido.** Em 04/12 o proprietário pediu moto no jogo.

**O que mudou.**
- **Dois modelos, feitos no código** (`src/vehicles/motoModel.ts`, sem
  arquivo de fora): a **Faísca**, moto de rua de 10 kW (tanque redondo, farol
  redondo, raios nas rodas, até ~110 km/h), e a **Ventania**, esportiva de
  28 kW (carenagem, para-brisa, dois faróis, rodas de liga, até ~160 km/h).
  Garfo, guidão, retrovisores, balança, corrente e escapamento; a roda da
  frente vira com o guidão e as suspensões acompanham o chão. Sete cores.
- **Física própria** (`src/vehicles/bike.ts`, lógica pura, e `Vehicle.ts`):
  - duas rodas, tração atrás, freio repartido 60/40 entre frente e trás;
  - o corpo físico fica de pé sozinho (equilíbrio por controle da rolagem),
    e o desenho da moto deita para dentro da curva conforme a aceleração
    lateral, até ~46°; parada, apoia no descanso, inclinada para a esquerda;
  - o guidão fecha com a velocidade (34° parado, ~4° a 50 km/h, menos de 1°
    a 150 km/h), então a curva com o guidão todo virado fica sempre no limite
    do pneu (~0,85 g) e a moto deita uns 40°;
  - batida forte (tranco de 6,5 m/s ou mais) derruba a moto; o piloto é
    jogado para a frente e perde vida conforme o tranco (de 5 a 90 pontos);
    tombar de lado demais também derruba;
  - moto caída: é só subir de novo, quem sobe levanta.
- **Piloto sentado de verdade** (`src/player/riderPose.ts`): por cima da
  animação de dirigir, o quadril vai para o banco, o tronco inclina para a
  frente (mais na esportiva) e braços e pernas dobram até as manoplas e as
  pedaleiras (cinemática inversa de dois ossos). No teste: quadril a 0 cm do
  banco, mãos a 5 cm das manoplas, pés a 10 cm das pedaleiras.
- **Motos na cidade:** uma em cada quatro vagas ocupadas tem moto (a Faísca é
  70% delas), e uma em cada quatro no trânsito é moto, com piloto de jaqueta
  e capacete de cor sorteada. A moto do trânsito deita nas curvas também.
- **Tomar a moto de um piloto:** parado perto de uma moto do trânsito,
  "Tirar o piloto da moto ..." (E). O piloto desce e foge, e conta como
  roubo. Carro do jogador ou viatura que bate numa moto do trânsito derruba o
  piloto, que levanta e sai correndo.
- **Som:** a Faísca ronca grave (um cilindro), a Ventania grita alto (quatro
  cilindros), no motor do jogador e no trânsito.
- **Câmera** um pouco mais alta e mais atrás na moto; tela de Controles com
  uma linha da moto.

**Limitações.**
- A inclinação é desenhada: o corpo físico fica sempre de pé, então não dá
  para empinar, dar "stoppie" nem raspar a pedaleira no chão.
- O piloto do trânsito é um boneco simples feito no código (jaqueta, calça e
  capacete), não um dos personagens; quem desce da moto e foge é um pedestre
  comum, sem capacete.
- O protagonista pilota sem capacete.
- Sem garupa.
- Viatura perseguindo pela faixa de fora pode bater num carro estacionado
  na beira da calçada e ficar para trás (já era assim; o desvio dela olha
  paredes e carros, mas não freia a tempo em alta velocidade).

**Correção que veio junto.** Tomar o carro de um motorista do trânsito não
funcionava desde a v0.6: o ponto da interação só andava para perto do carro
depois que o jogador já estava perto dele, então o aviso nunca aparecia.
Agora o ponto segue o carro parado mais perto a cada quadro (vale para carro
e moto).

**Verificação.**
Testes de unidade: 296/296 (novos: `bike`, com inclinação, guidão, limite
do pneu, equilíbrio com a gravidade puxando, queda, dano no piloto e som;
e `contact`, que confere quando um carro encosta numa moto e quando só passa
do lado).

Novo `moto.mjs`, 21/21 aqui (na versão final, com as três verificações de
boneco de pé descritas abaixo):
- há motos estacionadas; subir na Faísca; piloto sentado, mãos no guidão e
  pés nas pedaleiras; parada, de pé no descanso com as duas rodas no chão;
- acelera a 45 km/h de pé; numa curva curta para a esquerda deita 0,53 rad
  (30°) para a esquerda, girando a 0,68 rad/s, e o corpo físico continua de
  pé; endireita, freia e para de pé (numa curva mais longa, de uns 0,8 s, ela
  chega a 0,70 rad, 40°);
- desce, e a moto apoia no descanso (−0,16 rad);
- bate num carro parado: cai (tranco de 10,5 m/s), o piloto vai de 100 para
  61 de vida e aparece "Você caiu da moto!"; a moto fica deitada; sobe de novo
  e ela levanta;
- moto do trânsito com piloto, na rua; parada na frente do jogador, "Tirar o
  piloto": o piloto desce (uma pessoa a mais na rua) e o jogador sai
  pilotando; sem erros no console.

Nas primeiras rodadas o teste achou dois defeitos de verdade, corrigidos
(e o próprio teste precisou de ajuste: a curva longa jogava a moto na
calçada ou no canteiro do meio, onde ela batia de verdade, e a interação
pede estar de frente para a moto):
subir na moto caída levantava a moto e, logo depois, ligar a física desfazia
isso (o corpo voltava deitado e a moto caía de novo na hora); e a moto parada
sem piloto não chegava a apoiar no descanso, porque a física dela desliga
assim que para. O tomar o carro do trânsito, que nunca funcionava, também
apareceu aqui.

No CI do PR, o `chase` falhou (a viatura ficou 150 m para trás na fuga,
chegando a dar ré). Reproduzido aqui e medido quadro a quadro: a viatura
de teste nascia numa faixa sorteada, e o sorteio das motos mudou a sequência
dos números; ela passou a nascer na faixa de fora, colada nos carros
estacionados, e bateu num SUV parado na beira da calçada (a 68 km/h, caiu
para 17). O gancho de teste (`policeAt`) agora põe a viatura na faixa mais
perto do ponto pedido, atrás do jogador, como o teste queria; `chase` 16/16
aqui. A viatura do jogo continua sorteando a faixa, e pode bater num carro
estacionado do mesmo jeito (ver limitações). Junto, viatura perseguindo que
bate numa moto do trânsito derruba o piloto, em vez de parar nela como num
muro; o contato com a moto é conferido com as medidas dos dois (passar do
lado, na outra faixa, não derruba).

No CI do segundo envio, todas as suítes passaram, menos o `city`. A falha foi
"pessoa socada revida": a pessoa fugiu em vez de brigar, e o jogador ficou
com vida 100. A causa não ficou confirmada. As capturas do CI não puderam ser
baixadas daqui, e o teste não dizia quem foi escolhido. Aqui, o `city` passou
23/23. Pelas regras do jogo, há três jeitos de quem leva um soco fugir, e o
teste não evitava nenhum:
- o tiro de antes deixa o alerta em 2 estrelas, os policiais atiram no
  jogador, e tiro perto faz até quem está brigando fugir;
- quem está deitado na toalha levanta e foge;
- quem já estava ferido (vida 44 ou menos) foge.

Agora o teste zera o alerta antes da briga. Também escolhe só quem pode
brigar e diz quem escolheu (papel, estado, vida, gênio e distância). Com
essa mudança, o `city` passou 23/23 aqui.

**Boneco agachado no ar (defeito da v0.11.1, corrigido).** Nas fotos da
queda, o jogador aparecia ao lado do carro, agachado e flutuando, e assim
ficava. Medido, o jogador estava no chão para a física. Era o desenho:
- parado, a pé, com a animação de ficar parado tocando inteira, o quadril
  ficava a 1,58 m do chão e os pés a 1,1 m (o certo: quadril a 0,91 m e pés
  a 0,1 m);
- acontecia antes de subir na moto também, e as capturas de teste da v0.11.1
  já mostravam isso; a foto da v0.11.0 não.

Montei a v0.11.0 e a v0.11.1 à parte, na mesma cena: na v0.11.0 o boneco
ficava de pé, e na v0.11.1 agachado no ar. A diferença estava nos próprios
dados das animações: o primeiro quadro do clipe "parado" punha o quadril
noutro lugar.

A causa: ao carregar o arquivo de animações, o carregador do glTF começa a
tocar sozinho o primeiro clipe do arquivo. Se a cena desenha um quadro antes
de o jogo ler a pose de repouso desse arquivo (enquanto os outros arquivos de
personagem ainda carregam), a "pose de repouso" sai num quadro desse clipe.
Todas as animações redirecionadas para os corpos herdam o erro, do jogador e
das pessoas da rua. Depende de qual arquivo termina de baixar primeiro, por
isso a v0.11.0 escapou e a v0.11.1 não.

Agora nenhum clipe começa sozinho no carregamento: o boneco parado voltou a
ficar de pé, com os mesmos números da v0.11.0. Como depende do tempo de
carregamento, o defeito pode ter aparecido também no aparelho do proprietário
desde a v0.11.1 (ou antes, por acaso). O `moto.mjs` ganhou três verificações:
de pé com os pés no chão antes de subir, depois de descer e depois da queda.

**Queda: o piloto não era jogado para a frente.** A distância da queda se
perdia no caminho entre a cidade e o jogo, e o piloto saía de lado, como quem
desce. Agora ela chega. Junto, a saída do veículo passou a desviar de outros
carros além das paredes; antes, jogado para a frente, o piloto iria parar
dentro do carro da frente.

### Vibração e lataria mais forte (v0.12.1, 04/12/2026)

Pedido do proprietário: "consegue colocar coisas pra vibrar a celular? quando
bater ou quando estiver sendo atingido? faz a mesma coisa pro controle vibrar
quando eu conectar controle do videogame via bluetooth e jogar, faz funcionar"
e "a lataria do carro pode aguentar um pouquinho mais".

**Como funciona** (`src/platform/haptics.ts`):
- **Quando vibra:** quando o carro ou a moto que o jogador dirige batem
  (tranco de 3,5 m/s ou mais) e quando o jogador leva dano: soco, tiro, queda
  da moto, explosão, e bala no carro em que está.
- **Força:** cresce com a pancada. Na batida, o motor forte vai de 0,35 a 1 e
  a duração de 90 a 350 ms; no dano, de 0,2 a 1 e de 70 a 300 ms.
- **Pulsos juntos:** um pulso mais fraco que chega enquanto outro ainda
  vibra é ignorado. As duas pontas da batida e o dano da queda não viram três
  vibrações.
- **Qual aparelho:** o controle, se foi o último a ser mexido (efeito
  `dual-rumble` da Gamepad API no Chrome, Edge e Safari; `pulse` no Firefox).
  Senão, o celular, se o aparelho for de toque (`navigator.vibrate`; o
  celular não tem força, então pulso fraco fica mais curto). Jogando no
  teclado, o controle parado não vibra.
- **Configuração:** opção "Vibração" (ligada por padrão), guardada com as
  outras configurações.

**O controle já funcionava antes desta versão** (andar, dirigir com os
gatilhos, atirar, mapa, menus); nesta versão o teste também dirige e desce do
carro por ele.

**Limites:**
- O Safari do iPhone não tem vibração para sites: lá, só o controle vibra.
- O navegador só deixa o celular vibrar depois de um toque na página (o
  "Jogar" já conta).
- A vibração do controle depende do navegador e do controle: Xbox e
  DualShock/DualSense no Chrome e no Edge vibram.
- Aqui não há controle físico. O teste confere o comando que chega ao
  navegador, não o motor vibrando: no aparelho, quem confere é o proprietário.

**Lataria** (`src/vehicles/condition.ts`):
- Batida: o limite sem estrago subiu de 3 para 3,5 m/s e a escala caiu de
  1,1 para 0,8. Uma batida a 100 km/h num carro parado (tranco medido de uns
  12 m/s) tirava uns 31 pontos e agora tira uns 20; quatro batidas dessas
  deixam o carro soltando fumaça, mas inteiro.
- Tiro: 2,5 pontos por bala (era 3,5). O carro pega fogo com 40 tiros (eram
  29).

**Como foi verificado:**
- Unidade 305/305. Novos: `haptics` (força de cada pancada, qual aparelho,
  pulsos juntos, os comandos mandados ao controle, ao Firefox e ao celular, a
  opção desligada e o navegador sem vibração) e, em `condition`, a lataria
  mais forte.
- Novo `vibra.mjs`, 10/10 aqui, com um controle de mentira (Gamepad API com
  `vibrationActuator`) e um celular emulado:
  - o gatilho direito do controle acelera o carro até bater num carro
    parado; o controle recebe `dual-rumble`, motor forte 0,49, 144 ms;
  - a mesma batida (tranco de 5,5 m/s) tirou 2,3 pontos; antes tiraria 4,4;
  - o jogador desce pelo botão X do controle; atingido, o controle vibra
    (0,48, 151 ms); numa pancada maior, mais forte (0,80);
  - com a opção desligada, nada (e fica salva); jogando no teclado, o
    controle parado não vibra;
  - no celular emulado, atingido: `navigator.vibrate(143)`;
  - sem erros no console.
- `dano.mjs` atualizado, 19/19 aqui: a batida a 100 km/h num carro parado
  (tranco de 12,2 m/s) deixou o carro do jogador com 79,4 de lataria (na
  v0.11.1, 69); 10 tiros tiram 25 pontos; com 39 tiros o carro ainda não pega
  fogo, com 40 pega e explode.
- A suíte `vibra` entrou no CI (19 tarefas).

### Lado oeste e meio do mapa (v0.13.0, 04/12/2026)

Pedido do proprietário: "olha esse mapa, tem muita pouca coisa pra muito
espaço. adicione mais" (item 7 da lista, 2º na ordem). Os nomes são todos
inventados.

| Lugar | O que tem | Verificação |
|-------|-----------|-------------|
| Distrito Industrial (ao lado do Cais Velho) | 11 galpões (escritório na esquina, portões de enrolar, telhado em dente de serra), 3 fábricas (chaminé de tijolo, tanques e tubulação), 2 depósitos de contêineres com guarita, holofote e portão. Placas: Metalúrgica Garça, Têxtil Alvorada, Transportes Cais Velho e outras | `bairros.test.ts`; `oeste.mjs` (contagem, parede do galpão segura o boneco) |
| Vila Aurora (meio do mapa) | 66 lotes de casas; largo com capela, coreto, bancos e árvores; Padaria Aurora com vitrine | `oeste.mjs` (contagem; a vitrine segura o boneco) |
| Lagoa das Garças | Lagoa de 224 × 80 m, água calma com ondinhas, 3,5 m de fundura no meio. Borda de pedra baixa com rampa (entra e sai andando), pista de caminhada vermelha em volta, 24 bancos virados para a água, árvores, píer de madeira com pedalinhos de cisne e um quiosque. Barreira na beira para o carro não entrar | `oeste.mjs` (entra andando e nada, a câmera fica acima da água, boia no meio, sai nadando pela rampa, o carro para na beira) |
| Sítios do Vale | 7 sítios cercados ao longo da estrada, com casa e varanda, horta, caixa d'água e, em alguns, paiol | `oeste.mjs` (a cerca segura o boneco) |
| Posto Gaivota e borracharia | Posto de estrada que abastece e cobra como os da orla; borracharia ao lado | `oeste.mjs` (tanque cheio, R$ 500 → 220) |
| Mapa e minimapa | A lagoa desenhada, os nomes dos bairros novos e o posto com o ícone de combustível | capturas |

**Ruas novas:** acessos ligando o Distrito Industrial, a vila, os sítios e a
lagoa às estradas que já existiam. Onde um acesso encontra a via expressa ou
a estrada do Mirante, a altura do encontro é a da estrada que passa: o acesso
novo não entorta o perfil delas (que já sobem no limite da rampa).

**Chão e água da lagoa:**
- **Margem:** a grade do relevo tem 10 m e cortava a margem: o barranco
  ficava torto e o boneco travava. Perto da lagoa, cada quadrado de 10 m é
  dividido em 16 de 2,5 m; na emenda com os quadrados de 10 m, os pontos
  seguem a beirada grossa, e por isso não abre fresta.
- **Barranco:** a altura da margem é calculada pela distância em metros até
  a beira da água, e não pela conta da elipse. O barranco tem a mesma largura
  (6 m) em volta toda, nas pontas compridas e nas curtas.
- **Saída da água:** com degraus de pedra (um de 35 cm, depois dois de
  17 cm), quem saía nadando ficava preso: o boneco não sobe degrau vindo do
  nado. Virou uma rampa de pedra. Também quem nada no raso sai do nado
  quando os pés chegam a 25 cm do fundo (antes ficava boiando parado na
  rampa do fundo, com 1,2 m de água).

**Também nesta versão:**
- **Tecla K atira** (como o clique esquerdo), pedido do proprietário. A tela
  de Controles e a dica do começo foram atualizadas.
- **Imagem achatada ao virar o celular**, pedido do proprietário ("corrije
  isso de vez"): ao girar entre em pé e deitado, o aviso de mudança de
  tamanho às vezes chega antes de a tela mudar, e o jogo ficava com o tamanho
  velho. Agora ele confere o tamanho da tela a cada quadro e também ouve a
  troca de orientação e o tamanho da área visível. Verificado mudando o
  tamanho da tela sem aviso nenhum: a imagem acompanha no quadro seguinte
  (`ui.mjs`, 3 tamanhos). No celular do proprietário ainda não foi
  conferido.
- **Viatura empurrando o carro freado (CI vermelho na perseguição):** com o
  jogador freando forte, a viatura atrás seguia querendo "a velocidade dele +
  4 m/s" até ele cair abaixo de 18 km/h: batia na traseira e empurrava (no
  CI o carro ainda andava a 13 km/h depois de 2 minutos segurando S). Agora,
  se o jogador freia com mais de 3,5 m/s², a viatura atrás dele (na mesma
  faixa, a até 45 m) freia junto e só volta a acelerar 1 s depois de ele
  soltar o freio. Teste de unidade novo: freada a 115 km/h com a viatura 19 m
  atrás; com o código antigo ela chegava a 1,2 m do centro do carro (batida),
  agora para atrás. Outro teste confere que, numa freada curta, ela volta a
  encostar. `chase.mjs` 16/16 aqui.
- **Posto de estrada:** o carro levado ao posto caía através do pátio (a
  conta da altura do chão não conhecia o platô do posto). Corrigido.

**Como foi verificado:**
- Tipos e unidade: 308/308.
- Novo `oeste.mjs`, 15/15 aqui (contagens acima, lagoa, carro na beira,
  posto, paredes e cercas, sem erros no console). Entrou no CI (20 tarefas).
- `sea.mjs` 12/12 (nadar no mar continua igual), `ui.mjs` 23/23 (dica da
  tecla K e tela redimensionada), `chase.mjs` 16/16.

**Peso** (medido no Chromium de testes, sem placa de vídeo, contra a
v0.12.1; só serve para comparar antes e depois, não diz o FPS no celular):

| Perfil | Carregamento antes → depois | Malhas na cena | Vistas antigas (praia, rua, via expressa, Centro Antigo, aérea) |
|--------|-----------------------------|----------------|------------------------------------------------------------------|
| Baixo | 7,1 s → 8,2 s | 895 → 953 | triângulos +4% a +15%, chamadas de desenho 0 a +22% |
| Médio (iPhone) | 8,8 s → 9,4 s | 1.053 → 1.111 | triângulos +4% a +12%, chamadas de desenho +8% a +19% |

Nas vistas dos bairros novos (perfil Médio, mesma câmera antes e depois):

| Vista | Triângulos antes → depois | Chamadas de desenho |
|-------|---------------------------|---------------------|
| Lagoa das Garças | 298 mil → 389 mil | (a 1ª vista conta o aquecimento da cena) |
| Distrito Industrial | 263 mil → 292 mil | 538 → 627 |
| Vila Aurora | 386 mil → 650 mil | 580 → 708 |

A vista mais pesada dos bairros novos (Vila Aurora, 650 mil) fica abaixo das
mais pesadas que já existiam (rua da cidade, 1,09 milhão; aérea, 1,39
milhão). No celular do proprietário ainda não foi medido.

Fotos no perfil Alto em `docs/imagens/v0130-*`: a lagoa de dia e à noite,
o píer com os pedalinhos, o Distrito Industrial com o Posto Gaivota, a Vila
Aurora com a capela no largo e os sítios ao longo da estrada.

**Limites:**
- Pedestres e trânsito usam a mesma rede de ruas, com as vias novas, mas
  nenhum teste confere gente andando nem carros passando nos bairros novos.
- A Padaria Aurora, os galpões e as fábricas são só por fora: não dá para
  entrar. Comércio funcionando nos bairros novos é o item 2 da lista.
- Os pedalinhos e os barcos da lagoa são cenário (não dá para pilotar).

### Capítulo 1 "Dívida" (v0.14.0, 04/12/2026)

Pedido do proprietário: "sobre o roteiro, tem que estar baseado em crime"
(item 9 da lista, 3º na ordem). A proposta (`design/roteiro-crime.md`) foi
aprovada com a opção "reescreve o cap. 1 (Recomendado)" (decisão 29). O
capítulo antigo ("Maré Alta": depósito no banco, entrega de gelo, briga com
os Tubarões) saiu do jogo. O capítulo novo, passo a passo, está em
`design/historia.md`.

**O que mudou para o jogador:**
- Abertura nova (seis trechos de narração): a dívida de R$ 40 mil, quem é o
  Vando e a ida à Dona Zélia.
- Quatro contatos: Dona Zélia (Quiosque Onda Verde), Seu Aníbal (Boteco
  Saideira, só bate-papo), Cação (porta do Boteco Pé na Areia) e Vando (fundo
  da Borracharia do Zeca, no Distrito Industrial da v0.13.0).
- Cinco missões em sequência: Primeiro dia (R$ 200), Desmanche (R$ 500),
  Entrega no morro (R$ 350), Taxa de proteção (R$ 300) e Primeiro assalto
  (R$ 700).
- Escolhas que ficam gravadas e mudam o resto: Toninho apertado ou aliviado
  (fala do Vando, dica e alerta da fuga no assalto); Ivone com o quiosque
  quebrado, a taxa paga do bolso ou a Zélia avisada (passos da missão 4, como
  a Zélia recebe o protagonista, a fala do Cação); outras ficam gravadas para
  os próximos capítulos.
- Fim do capítulo: faixa "Capítulo 1: Dívida concluído" e bate-papo dos quatro
  contatos com assuntos que mudam com o que aconteceu.

**O que o motor das missões ganhou:**
- **Passo com condição:** um passo só acontece se as marcas das escolhas
  baterem (a mesma regra das conversas). É assim que a escolha com a Ivone
  troca os passos da missão 4.
- **Polícia chamada pelo passo:** o alarme do carro, a blitz no morro e o
  assalto sobem o alerta ao começar o passo.
- **Entrega limpa:** "levar" com a polícia atrás não vale. O objetivo vira
  "Despiste a polícia antes da entrega" e o marcador some até o alerta zerar.
- **Passos novos:** "assaltar" (o assalto de sempre, na loja da missão) e
  "sair" (descer do carro).
- **Lugar num lote dos bairros novos:** o alvo pode ser medido a partir da
  frente de um lugar com nome (dentro da borracharia, por exemplo).
- **Pessoas da missão:** quem espera num lugar ("parado") anda até lá e fica
  de frente para o jogador. Quando é o mesmo personagem de um contato (o
  Cação na porta do mercado), o contato some do lugar de sempre. Quem a missão
  põe longe só aparece quando o jogador chega a 100 m, e volta para o lugar
  se o jogador se afastar e voltar (antes sumia, porque o jogo tira de cena
  quem está a mais de 125 m).
- **Carro da missão perdido:** se ele é destruído ou some antes da entrega, a
  missão falha ("Você perdeu o Sereno azul"). Carros entregues no desmanche
  saem do jogo.
- **Conversa com quem está em cena:** o parceiro pode ser um membro de turma
  (o Toninho, a Ivone, o Bigode), e não só um contato.
- **Gravação com versão:** a gravação da história ganhou um número de versão
  (2). Um jogo salvo até a v0.13.0 perde só o progresso da história (o
  capítulo novo começa da abertura). Dinheiro, banco, roupa e garagem ficam.

**Problemas achados jogando as 5 missões com um roteiro de teste (e
corrigidos):**
- **A moto da missão nascia como carro, enterrada no chão:** o jogo só
  procurava carros na lista de modelos e punha o veículo na altura 0 (a
  borracharia fica a 6 m de altura). Agora usa a lista de carros e motos e põe
  o veículo na altura do chão. Teste de unidade novo: todo veículo das
  missões existe na lista.
- **A câmera da conversa ficava atrás da parede da borracharia:** a cena agora
  escolhe o lado sem parede entre a câmera e quem fala. Se ainda assim uma
  parede entrar no meio, a câmera chega mais perto (fora da abertura).
- **As pessoas da missão longe do jogador sumiam antes de ele chegar** (o
  Toninho, a Ivone, o Cação no mercado): corrigido com o aparecimento a 100 m,
  descrito acima.
- **O objetivo do Sereno do Cação levava ao lugar errado:** ele está na rua de
  trás do Lanches, a 80 m. O texto agora diz "estacionado na rua de trás do
  Lanches", como a fala do Cação.

**Como foi verificado:**
- Tipos e unidade: 317/317. Os testes das missões e das conversas foram
  refeitos para o capítulo novo: cada missão passo a passo (com as escolhas
  que mudam os passos e o alerta), entrega só sem polícia, carro da missão
  perdido, gravação com versão, todo contato, lugar, veículo e marca usado
  nas missões existe, e toda conversa termina escolhendo sempre a primeira
  ou a última opção.
- `story.mjs` reescrito: joga as 5 missões de verdade, com E, escolhas e o
  carro ou a moto de cada uma, 68/68 aqui (uns 20 min). Confere, entre outras
  coisas: a escolha com o Toninho e a fala do Vando que muda com ela; o
  Toninho, a Ivone e o Bigode esperando e conversando em cena; a câmera da
  conversa vendo o Cação, o Vando e o Bigode sem parede no meio; o Vando de pé
  no chão da borracharia; falha no hospital e nova tentativa sem carro
  repetido; o alarme do carro, a entrega recusada com polícia atrás e o carro
  que some no desmanche; a Faísca como moto, de pé, dentro da borracharia; a
  blitz (alerta 2); desistir pela pausa; as três saídas com a Ivone (e o
  caminho de avisar a Zélia); o assalto com mira no atendente e o passo de
  alerta 3 pulado porque o Toninho foi aliviado; as recompensas; o fim do
  capítulo; o bate-papo depois dele; recarregar e manter missões e escolhas;
  e o celular (botão Usar, toque na resposta, objetivo sem cobrir nada).
- `abertura.mjs` 21/21 (com a gravação nova) e `guia.mjs` 19/19 (o guia leva
  ao Cação na missão em andamento).
- No CI, as tarefas de ponta a ponta passaram a ter até 60 min (antes 40),
  porque a suíte da história ficou mais longa.

Fotos tiradas pelo teste (perfil de testes, sem placa de vídeo) em
`docs/imagens/v0140-*`: o Cação no Pé na Areia, o alarme do desmanche, o
Bigode na laje e o caixa do mercado.

**Diferenças em relação ao roteiro aprovado:**
- No roteiro, o desmanche dava bônus por entregar sem polícia. No jogo,
  entregar sem polícia é obrigatório (o Vando não aceita polícia na porta da
  borracharia), e a recompensa é fixa.

**Limites:**
- A dívida de R$ 40 mil é só da história: ainda não há contador nem prazo.
- O protagonista continua provisório (sem nome e sem palavras de gênero nas
  falas) até a escolha do proprietário entre as três propostas.
- As falas não têm voz.
- Um jogo salvo antes da v0.14.0 recomeça a história pela abertura.
- Uma missão no meio não fica gravada: ao recarregar, recomeça do início.

### Aeroporto grande e dois aviões (v0.15.0, 04/12/2026)

Pedidos do proprietário: "a pista bem maior, e não tem a parte interna do
aeroporto, só a pista; o aeroporto bem maior", "termina o aeroporto
primeiro", "nao deixa ta otima" (sobre a pista de 1,8 km) e "publica so com
dois avioes". Esta entrega junta os itens 6 (aeroporto completo) e 4 (avião
pequeno) e a parte do jatinho do item 5. Os aviões da IA, o resto do item 5,
vêm na próxima entrega.

**O que mudou para o jogador:**
- Aeroporto Internacional Baía Serena, numa planície nova no litoral oeste,
  depois do Cais Velho, com a Avenida do Aeroporto: pista 09/27 de 1,8 km,
  pista de táxi paralela com cinco ligações, pátio com seis portões, cerca,
  terminal com saguão por dentro (check-in com fila, painéis, raio-x,
  embarque, café, esteiras), torre, dois hangares, bombeiros, estacionamento
  e pontes de embarque. A pista provisória da v0.14.x ficou como Aeródromo
  Serra-Mar, no vale do noroeste.
- Albatroz 7 (jatinho) no pátio e Bem-te-vi 4 (monomotor) na frente do
  hangar 1. Perto deles, "Pilotar o…"; E entra. Parado no chão, E desce ao
  lado da porta. Andando ou no ar, o jogo avisa "Pare o avião para sair".
- Comandos no teclado (W/S manete, ↑/↓ nariz, A/D asas, ←/→ leme, Espaço
  freio), no controle (gatilhos manete, analógico esquerdo) e no celular (no
  chão o direcional acelera; no ar vira nariz e asas). Estão na tela de
  Controles, seção Avião.
- Painel de voo: nome e altitude, velocidade, rotação do motor e SOLO / TREM
  / VOO no lugar da gasolina e da lataria. Câmera atrás do avião. Som de
  turbina no jatinho e de motor a pistão no monomotor.
- O jatinho recolhe o trem sozinho a mais de 25 m do chão e baixa abaixo de
  80 m descendo ou devagar. O monomotor tem trem fixo e hélice que gira com o
  motor. Luzes de navegação, farol que pisca com o motor ligado e estrobos no
  ar.
- Batida (pouso duro, asa no chão, sem trem, de bico, rápido demais, água ou
  prédio): explosão, o jogador sai ferido e o avião some. Ele volta para a
  vaga 25 s depois, se o jogador estiver a mais de 120 m dela.

**Como funciona por dentro:**
- `src/air/flight.ts` (da v0.14.x, com testes de unidade) faz o voo. O
  `AircraftSystem` novo liga o voo ao jogo: passo fixo do avião pilotado,
  caixa de colisão do avião parado (o jogador e os carros não atravessam) e
  um raio do nariz entre dois passos para ver se o avião entrou num prédio, na
  torre ou num hangar.
- `planeModel.ts` monta os dois aviões com formas próprias (fuselagem
  arredondada, janelas curvas, asa enflechada com winglets e motores na cauda
  no jatinho; asa alta com montantes e hélice no monomotor).
- O chão do voo é o piso do aeroporto dentro da área do pátio e da pista, a
  água no mar e na lagoa e o terreno no resto.

**Problemas achados no teste (e corrigidos):**
- **O avião batia em pleno ar sobre o mar:** as paredes invisíveis do limite
  do mapa (até 400 m de altura, feitas para quem anda e dirige) contavam como
  prédio. Agora o raio do nariz ignora batidas junto do limite do mapa e do
  limite do mar.
- **Depois da queda no mar, o jogador ia parar no fundo:** a saída do avião
  agora usa o chão do voo (a superfície da água).
- **O chão da pista estava 4 cm abaixo do piso do aeroporto** no cálculo do
  voo: dentro do aeroporto, o voo usa o piso.
- Formas do modelo: o sombreado do nariz e da cauda estava invertido, e as
  janelas planas afundavam na fuselagem redonda. Corrigidos.

**Como foi verificado:**
- Tipos e unidade: 382/382.
- `aviao.mjs` novo (no CI e no `test:e2e`): 17/17 aqui. Confere os dois
  aviões na vaga, o aviso, entrar pelo E com o painel de voo, W e S no
  manete, E bloqueado andando, sair parado ao lado da porta, o monomotor
  (motor, trem, sair) e um voo inteiro com um piloto automático dentro da
  página: corrida na pista, decolagem, subida a 150 m com o trem recolhido e
  "VOO" no painel, curva, passagem pelo limite do mar sem bater, mergulho e
  queda na água (avião destruído, jogador ferido) e o avião de volta na vaga.
- Fotos de voo tiradas à mão na qualidade Alta: decolagem a 183 km/h com
  TREM, subida a 165 m com VOO, curva inclinada, queda no mar com a conta do
  Hospital do Cais.
- Desempenho voando na qualidade Baixa (perfil de testes, sem placa de vídeo):
  cerca de 344 mil triângulos e 371 chamadas de desenho por quadro.

**Limites:**
- Os aviões da IA (taxiar, decolar, circuito e pousar) ainda não estão.
- Batida no ar não deixa destroços caindo: o avião some na explosão.
- No celular, no ar, o manete fica onde estava na decolagem (o botão Freio
  reduz).
- A câmera acompanha o rumo do avião, sem inclinar junto.
- Os aviões não batem um no outro nem nas árvores.
- Na qualidade Baixa, a névoa esconde a cidade lá de cima.

### Aviões da IA (v0.15.1, 04/12/2026)

Resto do item 5 (a parte do jatinho saiu na v0.15.0). As rotas da pista
provisória (`route.ts`) eram para o Aeródromo Serra-Mar; o circuito novo
(`routeAeroporto.ts`) é do aeroporto grande e usa o mesmo construtor de rotas,
que ganhou piso configurável e trechos de ré.

**O que mudou para o jogador:**
- Três jatinhos da IA, com pintura própria (vermelho, verde e grafite), nos
  portões 3, 4 e 6. Ciclo: pushback de ré até a faixa de saída do pátio
  (z 300, rumo oeste), entrada oeste do pátio, pista de táxi paralela,
  ligação da cabeceira 09 e ponto de espera; entra na pista, corre 440 m,
  decola rumo leste a ~223 km/h, sobe recolhendo o trem, curva de 180° à
  direita por cima do mar, perna do vento rumo oeste a ~1 km da costa, curva
  base de 180° descendo e reta final de 750 m pela planície do oeste (rampa de
  3,5°); toca 150 m depois da cabeceira, freia, sai pela ligação do meio,
  cruza a paralela, entra no pátio pela faixa de chegada (z 250, rumo leste) e
  para de nariz no portão. Fica de 70 a 160 s parado e sai de novo.
- Torre simples: um de cada vez na pista; quem está no ar tem preferência
  (ninguém sai do ponto de espera com avião pousando, esperando no ar ou
  chegando ao portão Q); quem chega com a pista ocupada dá uma volta de
  espera sobre o mar; ninguém usa a pista com o jogador nela ou a até 40 m
  dela, abaixo de 60 m de altura. No chão, quem tem outro avião da IA a menos
  de 42 m à frente para (de frente, o de número menor passa).
- Ronco da turbina do avião da IA mais perto (some a 1,5 km; de longe fica só
  o ronco grave).
- Ao começar o jogo, um avião já está no circuito e os outros dois saem do
  portão em 20 s e em 150 s.

**Como foi verificado:**
- Tipos e unidade: 389/389. Testes novos das rotas
  (`aeroporto-rotas.test.ts`): as rotas se emendam (portão, ponto de espera,
  portão Q, portão); o pushback anda de ré com o nariz para o terminal; no
  chão as rodas ficam no pavimento e as pontas das asas, a cauda e o nariz não
  entram no terminal, nos hangares, nos bombeiros nem nos aviões parados nos
  outros portões; as duas faixas do pátio; no ar acima de 1,1 vez o estol,
  asa até 43° e pelo menos 30 m acima do chão longe da pista; decolagem e
  toque dentro da pista; freada de no máximo 3 m/s²; trem recolhido antes da
  curva sobre o mar.
- `trafego.mjs` novo (no CI e no `test:e2e`): 11/11 aqui, duas vezes. Com o ciclo
  acelerado 6 vezes, confere o pushback, a faixa de saída, o ponto de espera,
  o avião parado no ponto de espera com o jogador na pista, a decolagem rumo
  leste, a subida com o trem recolhido, a volta pelo mar, a reta final pelo
  oeste e o toque no começo da pista, a faixa de chegada e a parada de nariz
  no portão, dois aviões pousando com no máximo um na pista em todas as
  amostras (a cada 0,1 s), a menor distância entre aviões no chão (63 m) e o
  console sem erros.
- `aviao.mjs` com os aviões da IA no jogo: na primeira rodada aqui, 16/17 (só
  a curva, no limite da verificação; corrigida abaixo); com a correção, 17/17
  aqui (curva de 0,70 rad). `regiao.mjs` com a correção abaixo: 17/17 aqui
  (81 km/h).

**Problemas achados (e corrigidos):**
- O trem só terminava de recolher no fim da curva sobre o mar, a 227 m de
  altura. Agora recolhe na subida reta, logo depois de sair do chão.
- `regiao.mjs` falhava no CI desde o commit f613209 ("79 km/h" com mínimo de
  mais de 79): o teste parava de acelerar ao passar de 22 m/s (79,2 km/h) e só
  depois lia a velocidade, quando o carro já tinha perdido um pouco. Agora
  guarda a velocidade no momento em que passa do alvo, e o alvo é 81 km/h,
  para a verificação "passa de 80 km/h" ter folga.
- `aviao.mjs`: a curva do piloto automático durava 9 s fixos e dava ~0,50 rad,
  bem no limite da verificação (> 0,5); numa rodada aqui ficou logo abaixo
  de 0,5 (aparece "0.50") e falhou.
  Agora o piloto vira até 0,7 rad.

Fotos tiradas pelo teste (qualidade Baixa, sem placa de vídeo) em
`docs/imagens/v0151-*`: decolagem, depois do pouso e os portões.

**Limites:**
- Os aviões da IA não batem no avião do jogador nem desviam dele no ar.
- No chão, param por outro avião da IA, mas não pelo jogador nem por carros
  (a caixa de colisão empurra).
- Não dá para entrar num avião da IA (roubar avião fica para a lista futura).
- Sempre os mesmos três portões; os outros três ficam vazios.
- O som é de um avião só (o mais perto).

### Fonte própria (v0.15.2, 04/12/2026)

Item 8 da lista, depois do aeroporto (decisão 31). O proprietário escolheu a
opção A, "Placa de rua", da folha `docs/design/fontes-escolha.jpg`
(decisão 30).

**O que mudou para o jogador:**
- **Big Shoulders Display** (900 e 800) nos títulos, em maiúsculas: títulos
  dos menus (Pausa, Configurações, Controles, Meu aparelho), faixa da missão
  ("PRIMEIRO DIA"), nome de quem o marcador aponta, título do mapa grande e
  nomes de bairros e comunidades nele, número do velocímetro e as telas
  "PRESO" e "HOSPITALIZADO". Por ser estreita, ficou uns 25% maior que a
  letra antiga em cada lugar.
- **Barlow** (500 a 800) em todo o resto: botões, relógio, dinheiro, arma,
  objetivo, falas e escolhas, narração, legendas, avisos, configurações,
  controles, painel das lojas e os nomes de ruas e lugares no mapa grande e
  no minimapa. O texto corrido passou de normal (400) para médio (500), como
  na folha de escolha, para ler melhor em cima do jogo.
- Os arquivos (6 WOFF2, 119 KB no total, só o subconjunto latino, que tem
  todos os acentos do português) vão junto com o jogo em `src/ui/fonts/`, com
  o texto da licença (SIL OFL 1.1; origem em `assets/licenses.md`). Nada vem
  de servidor de fora. Enquanto não chegam, o texto aparece na fonte do
  aparelho e troca sozinho (`font-display: swap`); o minimapa e o mapa, que
  são desenhados em canvas, pedem as fontes logo no começo (`preloadFonts`),
  porque o navegador só baixa uma fonte quando um texto da página a usa.

**Como foi verificado:**
- Tipos e unidade: 389/389.
- `ui.mjs` 14/14, `guia.mjs` 19/19 e `story.mjs` 68/68 aqui, com a fonte
  nova. A história confere que narração, faixa, conversa, objetivo, toque e
  HUD não se cobrem no PC e no celular, agora com os títulos maiores.
- Fotos tiradas aqui (PC 1280×720 e celular deitado) dirigindo, no mapa e na
  tela de preso; nos dois aparelhos as seis fontes aparecem como carregadas
  (`document.fonts`) e o console fica sem erros.

**Problema achado (e corrigido):** no mapa grande afastado, os nomes dos
bairros na letra nova (19 px) encostavam uns nos outros (Lagoa das Garças e
Sítios do Vale). Ficaram em 17 px, e as comunidades em 15 px.

**Teste corrigido no caminho:** `moto.mjs` falhou uma vez no CI (commit
762a419, "toma a moto do piloto": a moto seguiu a 10,7 m/s). A moto do
trânsito nasce num lugar sorteado; perto de um cruzamento ela virava a
esquina e não passava pelo jogador, posto 20 m à frente em linha reta. Agora
o teste espera a moto sair da curva e, se ela não parar, põe o jogador na
frente de novo (até 4 vezes). Aqui: 21/21, parou na primeira tentativa.

Fotos em `docs/imagens/v0152-*`: missão começando, mapa grande e celular
dirigindo.

**Limites:**
- Letreiros, placas e fachadas dentro da cidade 3D continuam com as letras de
  cada lugar: são parte da cidade fictícia, não da interface (a folha de
  escolha falava de "tela de início, painel, missões, diálogos, mapa e
  menus").
- O logo da tela de título é a imagem oficial da marca e não muda.
- A tela de partida do `index.html` (aparece antes do jogo carregar ou se ele
  não abrir) já pede as fontes novas, mas mostra a do aparelho enquanto o
  CSS do jogo não chega.

### Van e ambulância (v0.16.0, 04/12/2026)

Item 3 da lista ("furgão e ambulância"), o próximo na ordem depois da fonte.
O furgão virou uma van de passageiros, que serve de base para a ambulância.

**O que mudou para o jogador:**
- **Mutirão**, van de passageiros: 5,25 m de comprimento, 1,96 m de largura,
  2,3 m de altura, 2.150 kg, 110 kW, até ~148 km/h. Quatro janelas de cada
  lado (a da cabine e três no salão), lataria lisa entre elas e até o teto,
  e laterais quase retas (pouco caimento, como uma van de verdade). Tanque de
  75 L. Aparece estacionada (1 em cada 7 vagas da cidade) e no trânsito (1 em
  cada 8 carros que nascem); dá para entrar, dirigir e tomar do motorista.
- **Socorro**, a ambulância: a mesma carroceria, branca, só com a janela da
  cabine; faixa vermelha larga na cintura, de ponta a ponta, e outra fina
  perto do teto, no baú; a palavra AMBULÂNCIA (na fonte de títulos do jogo)
  dos dois lados; giroflex no teto da cabine (vermelho e branco) e duas luzes
  vermelhas nos cantos de cima da traseira. 2.350 kg, 120 kW.
- Uma ambulância parada em cada um dos quatro hospitais: no pátio, de lado
  para a fachada, ao lado da marquise do pronto-socorro (Hospital do Cais,
  Hospital do Centro Antigo e Pronto-Socorro do Alto); no Hospital da Orla,
  que não tem pátio, na vaga livre da rua em frente.
- Com o jogador dentro, o giroflex pisca (os dois lados alternando, com um
  apagão curto entre eles, 2,5 vezes por segundo) e a sirene toca (a mesma
  da polícia; se houver viatura com sirene, a dela tem a vez). Ao sair, ou se
  a ambulância pegar fogo, apaga e silencia.

**Como foi feito:**
- O modelo de carro ganhou três opções que só a van usa: caimento das
  laterais (`tumble`; os carros seguem com 0,3, a van tem 0,05), janelas em
  trechos (`windows`: vidro só onde há janela, lataria no resto) e o tamanho
  da caixa de colisão da cabine (`cabin`). Os três carros de passeio não
  mudaram.
- As vans estacionadas não mudam o sorteio das outras vagas (o número
  sorteado é o mesmo; só a vaga 3, 10, 17... vira van), então a cidade
  continua igual para quem já conhecia.
- A pintura da ambulância (`src/vehicles/ambulance.ts`) é feita de peças
  presas no carro, como a da viatura; as faixas seguem a curva da lataria nas
  pontas (a van é arredondada vista de cima).

**Como foi verificado:**
- Tipos e unidade: 393/393. Testes novos: a van e a ambulância são maiores,
  mais pesadas e mais lentas que os carros; as janelas ficam dentro do
  habitáculo, em ordem e sem chegar no teto; o giroflex alterna; e a
  ambulância cabe no pátio de cada hospital sem encostar na fachada, na
  marquise (pilares) nem no ponto onde o jogador acorda.
- `civico.mjs` 28/28 (eram 21): vans estacionadas e no trânsito, uma
  ambulância em cada hospital, no chão (diferença de altura até 0,15 m), entra
  pela porta da rua, giroflex alternando com o jogador dentro, anda (23,6 m
  em 3 s), apaga ao sair, sem erros no console.
- Os testes que mais dependem dos carros também, aqui: `trafego.mjs`
  11/11, `chase.mjs` 16/16 (perseguição), `drive.mjs` 11/11 e `dano.mjs`
  19/19. O sorteio dos carros parados não mudou (a van só troca o modelo de
  algumas vagas), então as posições que os testes usam continuam as mesmas.
- Fotos tiradas aqui no perfil Alto (1280×720): de dia no pátio do hospital,
  a van estacionada na rua e de noite com o giroflex aceso, sem erros no
  console.

**Problemas achados (e corrigidos):**
- O teste das janelas pegou a janela da cabine passando 5 mm do fim do
  habitáculo; foi encurtada.
- Na primeira foto, a faixa fina de cima sumia dentro da lataria (a lateral
  da van abre um pouco perto do teto); a conta da posição passou a seguir a
  mesma forma do modelo.
- Primeira versão do teste pedia 3 vans na cidade; no perfil Baixo há poucos
  carros (26 veículos, 4 no trânsito) e havia 2. O teste agora confere pelo
  menos uma estacionada e duas ao todo, e mostra quantas há em cada lugar.

Fotos em `docs/imagens/v0160-*`: a ambulância no Hospital do Cais, a
van estacionada e a ambulância de noite com o giroflex aceso.

**Limites:**
- Sirene e giroflex ligam sozinhos com o jogador dentro: não há botão para
  ligar e desligar (o jogo ainda não tem uma tecla livre para isso no
  controle e no toque).
- As ambulâncias não andam pela cidade nem atendem chamados, e não há
  socorristas: ficam paradas até o jogador pegar uma.
- Sem emblemas de serviço real (nada de cruz vermelha, que é protegida, nem
  siglas ou telefones de serviços de verdade).
- Só uma van; outros tipos de carro, moto e avião ficam para o item "mais
  tipos de veículos".

### Comércio de balcão, caixas 24h e ambulantes (v0.17.0, 04/12/2026)

Item 2 da lista ("comércio nos bairros novos"), o próximo na ordem depois da
van e da ambulância. Os bancos, mercados e lojas de entrar já existiam na
orla (v0.7.0); os bairros novos (v0.9.0 e v0.13.0) só tinham prédios fechados,
fora os hospitais, delegacias, a oficina e os postos de estrada.

**O que mudou para o jogador:**
- **12 lojas de balcão** em cinco bairros. A frente do térreo é aberta, com
  um balcão de granito na altura da cintura; o atendente fica atrás dele e
  quem compra fica na calçada. Cada loja tem nome, letreiro aceso, toldo
  listrado com as cores da loja, prateleiras com mercadoria, luz no teto e
  caixa registradora; o bar e a lanchonete têm vitrine de salgados.
  - Centro Antigo: Bar do Arlindo, Lotérica Trevo da Sorte, Drogaria Santa
    Luzia e Lanchonete Matriz.
  - Cais Velho: Lanchonete do Estivador, Mercadinho Maré Alta e Caça e Pesca
    Arpão (munição e colete, como o clube de tiro da orla).
  - Jardim do Alto: Mercadinho do Alto e Farmácia Bem-Estar.
  - Vila Aurora: Bar da Praça e Lotérica Aurora.
  - Distrito Industrial: Lanchonete Turno da Noite.
- **Lotérica:** saque e depósito no balcão, na mesma conta do banco.
- **8 caixas eletrônicos 24h:** um no pilar da frente de cada lotérica e de
  cada mercadinho, e quatro cabines na calçada da Avenida Maré Alta, longe
  das portas das lojas e a mais de 60 m uma da outra. Sem atendente: abrem o
  painel do banco a qualquer hora.
- **10 ambulantes:** carrinho com guarda-sol listrado e o vendedor atrás.
  Seis no calçadão (Pipoca do Tião, Mate do Seu Lino, Milho da Dona Cida,
  Espetinho do Baixinho, Dogão do Calçadão e Açaí Tropical), dois no Largo
  da Matriz (pipoca e cachorro-quente) e dois no Largo da Aurora (milho e
  espetinho). Vendem lanches baratos que recuperam vida. O mate é uma mesa
  com dois galões de metal e um isopor.
- **Assalto:** mirar no atendente ou no ambulante até ele entregar o
  dinheiro, como nas lojas da orla (a polícia é chamada e o lugar fecha por
  uns minutos). A lotérica rende R$ 500 a 1.200, a loja de caça R$ 300 a
  650, as outras lojas R$ 120 a 380 e o ambulante R$ 40 a 150.
- Mapa grande e minimapa: ícones novos para lotérica ("$" verde), caixa 24h
  ("24" azul) e ambulante ("A" laranja); a legenda do mapa mostra os três.

**Como foi feito:**
- As lojas são lotes dos bairros (`src/world/regiao/bairros.ts`), como os
  postos e a padaria: um tipo novo, `balcao`, com o ramo da loja. Cada uma
  fica numa rua comercial do bairro, com a frente rente à calçada. As
  contagens mínimas dos outros tipos de prédio continuam valendo (o teste dos
  bairros pegou uma lanchonete que tirava a vaga de uma fábrica no Distrito
  Industrial; ela mudou de lugar).
- Os dados (onde fica o balcão, o atendente, quem compra, o caixa e o
  ambulante) saem de uma função pura, `src/world/balcoes/balcoes.ts`, testada
  sem o motor 3D. O modelo 3D fica em `buildBalcoes.ts`, nos mesmos lotes de
  geometria dos bairros (poucas malhas a mais) e com o letreiro numa textura
  só para todas as lojas.
- **Pular o balcão:** um balcão sólido na altura da cintura dá para subir
  pulando (o boneco pula 1,05 m). Para o jogador não entrar na loja, há uma
  barreira invisível que só para pessoas, em cima do balcão até a verga. Os
  tiros, a mira e a câmera passam por ela (é uma camada de colisão nova, só
  de gente), então dá para mirar no atendente por cima do balcão.
- O comércio (`src/city/Commerce.ts`) passou a tratar loja de entrar, balcão,
  caixa e ambulante do mesmo jeito: a mesma compra, o mesmo banco, o mesmo
  assalto. O atendente aparece quando o jogador chega a 42 m e some a 62 m.
- Os ambulantes das praças procuram, em volta da praça, o ponto mais longe
  da igreja e do coreto que não fique no asfalto, perto de poste, banco ou
  árvore; o segundo fica o mais longe possível do primeiro. Bancos e árvores
  que ficariam em cima do carrinho ou de quem compra não são plantados.

**Como foi verificado:**
- Tipos e unidade: 398/398. Testes novos (`balcoes.test.ts`): 12 lojas
  em cinco bairros, com todos os ramos, ids e nomes únicos; quem compra fica
  na calçada (fora do asfalto e do lote) e o atendente atrás do balcão,
  olhando para a rua; os caixas da orla na calçada, longe das portas e
  espalhados; os ambulantes no calçadão longe dos bancos, e nas praças fora
  do asfalto e longe dos postes; o assalto rende mais na lotérica e menos no
  ambulante.
- Ponta a ponta, `balcoes.mjs` (novo, entrou no CI): 20/20. Contagens; o
  atendente atrás do balcão e animado; aviso, painel e compra no bar; andar e
  pular contra o balcão (o jogador fica do lado de fora, 0,33 m na frente);
  depósito na lotérica; saque no caixa do pilar e depósito no caixa da orla;
  o ambulante atrás do carrinho, animado, e a compra de pipoca; assalto ao
  ambulante (R$ 130) e ao Bar da Praça (R$ 300), com a polícia chamada e o
  bar fechado depois; o ambulante do Largo da Matriz; legenda do mapa; nenhum
  erro no console.
- Os testes que mexem no comércio e nos bairros também, aqui: `story.mjs`
  68/68 (o capítulo 1 tem assalto e compra), `interiors.mjs` 21/21,
  `oeste.mjs` 15/15, `regiao.mjs` 17/17, `city.mjs` 23/23, `chase.mjs`
  16/16, `trafego.mjs` 11/11 e `civico.mjs` 28/28 (depois da correção
  abaixo).
- Fotos tiradas aqui no perfil Alto (1280×720), de dia e de noite.

**Problemas achados (e corrigidos):**
- Nenhum ambulante cabia nas praças: a primeira conta pedia 3,5 m de folga do
  asfalto, mas a praça tem calçada dos dois lados da pista e nenhum ponto
  passava. O carrinho passou a ficar mais para dentro da praça.
- Os quatro caixas da orla tinham o mesmo nome; agora levam o nome da rua
  transversal mais perto.
- A Lanchonete Turno da Noite ocupava a vaga de uma fábrica (sobravam 1, o
  mínimo é 3); mudou de lugar.
- Nas primeiras fotos, o fundo e os lados de dentro das lojas estavam virados
  para fora (a face visível era a de trás) e não apareciam: via-se a rua de
  trás pelas prateleiras. Viraram para dentro.
- Também nas fotos, o atendente e o ambulante apareciam de braços abertos (a
  pose de repouso do modelo). Era o modo de foto, que congela a cidade antes
  de a animação entrar; no jogo eles ficam parados respirando. O teste de
  ponta a ponta agora confere isso (o peso da animação de parado), e as fotos
  esperam a animação entrar.
- `civico.mjs` falhou: a ambulância do Hospital do Cais andava 3 m e parava.
  Com as lojas novas, os lotes do Cais Velho mudaram e o vizinho do hospital
  passou a ter um prédio colado na divisa; a ambulância ficava de frente para
  ele. Agora ela fica de frente para o meio do pátio (passa por dentro dos
  pilares da marquise, com mais de 15 m livres; o teste de unidade confere).
  O mesmo teste tinha falhado no CI da v0.16.0 em outro passo (o giroflex não
  apagava): o jogo não deixa sair de um carro a mais de 6 m/s e o teste saía
  logo depois de soltar o acelerador. Agora ele freia antes de sair.

**Limites:**
- Não se entra nas lojas de balcão: a loja é rasa, só o espaço atrás do
  balcão.
- Os ambulantes ficam parados no lugar (não empurram o carrinho pela cidade
  nem vão embora à noite).
- O caixa eletrônico não pode ser arrombado nem explodido.
- Os bairros da v0.9.0 (Centro Antigo, Cais Velho, Jardim do Alto) ainda não
  têm posto de gasolina: a rua comercial deles ficou com as lojas de balcão.
- Não conferido num celular de verdade.

### 15 estilos de gente (v0.18.0, 05/12/2026)

Item 10 da lista ("uns 15 estilos de bonecos"), o último da ordem escolhida
em 04/12. Até a v0.17.0, toda pessoa da cidade era o mesmo corpo com
camiseta ou regata, calça, bermuda ou short, tênis e cabelo, em cores
sorteadas; a polícia e os banhistas só mudavam as cores.

**O que mudou para o jogador:**
- **15 estilos**, cada um com as suas roupas, calçados, acessórios e cores:
  praia, saída de praia, casual, esporte, social, executivo, operário,
  entregador, estudante, idoso, idosa, vestido, moda de rua, atendente e
  policial.
  - Na rua, a mistura: casual é o mais comum, depois moda de rua, social,
    estudante e vestido; executivo, idosos, operário e entregador aparecem
    menos.
  - Na praia, só roupa de banho (80%) e saída de praia (20%).
  - O policial e o atendente de balcão sempre de uniforme: o policial de
    quepe, colete preto e bota; o atendente com a camisa da loja, às vezes de
    avental.
- **Quatro tipos de corpo:** magro, médio, forte e gordo, para os dois corpos
  (masculino e feminino). O gordo tem barriga, cintura e braços mais
  grossos; o magro, braços e pernas mais finos. Cabeça, mãos e pés não mudam.
  O tipo de corpo também depende do estilo: o esporte puxa para o forte e o
  magro; os idosos e o executivo, para o médio e o gordo.
- **Roupas novas:** jaqueta (o paletó do executivo, aberta na frente),
  colete (do policial e do operário), avental, saia, vestido, bota e
  chinelo.
- **Acessórios:**
  - na cabeça: três bonés (aba para a frente, para trás e reta), chapéu de
    palha, capacete de obra e quepe;
  - no rosto: óculos de grau e óculos escuros;
  - no corpo: mochila, mochila térmica de entrega, bolsa a tiracolo, corrente
    (prata ou dourada) e as faixas refletivas do colete do operário.
  Com chapéu, boné ou capacete, o cabelo fica curto por baixo, para não
  atravessar.
- **Os contatos da história** ganharam roupa nova, sem mudar quem são:
  - Dona Zélia, de óculos;
  - Seu Aníbal, mais gordo;
  - Cação, de corrente;
  - Vando, de corrente dourada e óculos escuros;
  - Seu Toninho e Dona Ivone, de avental (o roteiro diz que ele sai do
    boteco "enxugando as mãos no avental");
  - Bigode, de boné de aba reta.
- O protagonista continua como estava (aparência provisória).

**Como foi feito:**
- **Tudo é feito por código**, a partir do mesmo modelo de pessoa (CC0,
  Quaternius). Nenhum modelo, textura ou arquivo novo foi baixado, e o
  download do jogo não cresceu.
- **Tipos de corpo** (`src/characters/build.ts`): cada vértice do corpo anda
  ao longo da sua normal, numa medida que depende do osso que o move (peito,
  barriga, quadril, braço, coxa, pescoço).
  - A barriga é uma curva suave na frente da cintura.
  - Cada tipo de corpo é uma cópia da geometria, feita uma vez e
    compartilhada por quem tem o mesmo tipo.
  - As roupas são cortadas do corpo já deformado, então vestem o gordo e o
    magro do mesmo jeito.
- **Roupas novas** (`garments.ts`):
  - A jaqueta, o colete, a bota e o chinelo são cortados do corpo, como as
    roupas antigas, cada um com a sua regra de onde cobre e com a sua
    espessura.
  - A saia, o vestido e o avental não acompanham o corpo: são panos.
  - A saia e o vestido são um cone de anéis que desce da cintura. Ficam
    justos dos lados (para a mão não atravessar o pano) e abrem na frente e
    atrás. Da metade para baixo, o pano segue a coxa de cada lado.
  - O avental é uma folha na frente do tronco, que cai reta abaixo da
    cintura.
- **Acessórios** (`accessories.ts`):
  - Cada acessório é medido no próprio corpo: o crânio, os olhos, o pescoço,
    as costas e o quadril.
  - Cada um fica preso a um osso (cabeça, pescoço, tronco ou quadril), então
    acompanha a animação sem custo de processador.
  - Todos os acessórios de uma pessoa viram uma malha só, com a cor em cada
    vértice: uma chamada de desenho a mais, não uma por acessório.
- **Estilos** (`styles.ts`): uma função pura sorteia o estilo pelo lugar
  (rua, praia, policial, atendente) e pelo corpo. O idoso é só do corpo
  masculino; a idosa e o vestido, só do feminino. Mesma semente, mesma
  pessoa.

**Como foi verificado:**
- Tipos e unidade: 412/412. Testes novos (`estilos.test.ts`, 14 testes) leem
  o arquivo do personagem de verdade:
  - os 15 estilos e a mistura de cada lugar;
  - cabeça, mãos e pés iguais em todos os tipos de corpo;
  - a barriga do gordo (mais de 6 cm no masculino e mais de 4 cm no
    feminino) e os braços do magro, mais finos;
  - todas as roupas montadas nos dois corpos e nos quatro tipos;
  - a saia por fora do quadril e das coxas (menos de 1,2 cm de folga para
    dentro), e o avental na frente;
  - os chapéus cobrindo o crânio;
  - os óculos na frente dos olhos, a mochila nas costas e a bolsa do lado do
    quadril.
- Ponta a ponta, `bonecos.mjs` (novo, entrou no CI): 16/16.
  - Uma vitrine com os 15 estilos e os quatro tipos de corpo: cada pessoa com
    todas as peças e os uniformes certos.
  - Os tipos de corpo medidos no jogo: profundidade do corpo de 0,283 m no
    magro, 0,292 m no médio, 0,291 m no forte e 0,404 m no gordo.
  - Todos animados (peso da animação 1,00 em todos).
  - O custo de desenho comparado com o boneco antigo: 7,8 malhas por pessoa,
    contra 7 do boneco antigo. A conta de chamadas de desenho, com as
    sombras, deu 22 por pessoa nova contra 31 a 34 por boneco antigo (em três
    rodadas); ela muda com a posição na tela, mas mostra que não ficou mais
    caro.
  - Na cidade: 24 pedestres de 9 estilos e dos quatro tipos de corpo, sem
    uniforme de polícia ou de atendente; 12 banhistas, todos de roupa de
    banho ou saída de praia; os policiais de uniforme; o atendente do Bar do
    Arlindo de uniforme.
  - Nenhum erro no console.
- Os testes que mexem com gente também, aqui: `story.mjs` 68/68 (os contatos
  de roupa nova) e `civico.mjs` 28/28 (com a correção da van, abaixo). Os
  outros rodam no CI.
- Fotos tiradas aqui no perfil Alto (1280×720).

**Problemas achados (e corrigidos):**
- O leitor de arquivo dos testes não convertia as normais compactadas do
  modelo; a deformação e os acessórios saíam errados no teste (só no teste,
  não no jogo). Corrigido.
- Nas primeiras fotos, a mão atravessava a saia: ela abria igual em volta
  toda. Agora fica justa dos lados e abre na frente e atrás.
- Nas fotos seguintes, a coxa aparecia através da saia e do vestido, parada
  e andando: o pano seguia pouco a perna (parada, as pernas abrem; andando,
  vão para a frente e para trás). Agora, da metade da saia para baixo, o pano
  vai com a coxa de cada lado; conferido em fotos paradas e andando.
- A corrente ficava solta, longe do pescoço: a medida do pescoço pegava os
  ombros. Agora mede só o osso do pescoço.
- O teste de ponta a ponta tinha uma conta de chamadas de desenho por pessoa
  sem contar as sombras. Passou a comparar com o boneco antigo, medido na
  mesma cena.
- No perfil Baixo há poucos pedestres de cada vez, e o teste esperava 12 num
  lugar só. Agora junta o que aparece em três lugares da cidade.
- Os policiais só descem da viatura quando ela para a menos de 22 m do
  jogador, e o ponto do teste ficava longe da rua: a polícia não descia. O
  teste agora deixa o jogador a pé na rua, com uma viatura na mesma faixa,
  como o teste de perseguição.
- `civico.mjs` falhou no CI da v0.17.0: nenhuma van Mutirão no trânsito (0 de
  4 carros). Com poucos carros no perfil Baixo, a van, que era o 5º carro de
  cada 8, às vezes nem nascia. Agora ela é o 2º carro de cada 8 (a proporção
  continua de 1 em 8), e o teste espera até 2 minutos por uma van rodando.

**Limites:**
- O tipo de corpo muda a largura, não a altura (a altura já variava antes).
- A saia e o vestido não balançam com o vento nem com o passo: são panos
  presos às pernas e ao quadril.
- Os acessórios não caem: o boné não voa numa batida nem quando a pessoa
  morre.
- Os rostos continuam os mesmos dois (masculino e feminino), com cor de
  pele, cabelo e barba sorteados.
- A barra da jaqueta e do colete fica serrilhada, como a das roupas antigas:
  elas são cortadas nos triângulos do corpo.
- Não conferido num celular de verdade.

### Frota nova: picape, esportivo, perua, scooter e moto de trilha (v0.19.0, 05/12/2026)

Primeira parte do pedido "tem que ter mais tipos de carros, motos e aviões".
Até a v0.18.0 a cidade tinha três carros de passeio (Brisa, Sereno e
Trilha), a van Mutirão, a ambulância Socorro e duas motos (Faísca e
Ventania). Os aviões novos ficam para a próxima entrega (v0.19.1).

**O que mudou para o jogador:**
- **Três carros novos**, estacionados e no trânsito, e todos dá para dirigir:
  - **Caçamba**, picape de cabine dupla com caçamba aberta (assoalho e
    paredes por dentro, revestidos de preto), alta, pesada e com tração nas
    quatro rodas;
  - **Relâmpago**, esportivo baixo de dois lugares, o mais rápido da cidade e
    raro na rua (1 em cada 20 carros, mais ou menos);
  - **Viajante**, perua de família, com o teto indo até a traseira e uma
    coluna a mais nos vidros.
- **Duas motos novas**:
  - **Cometa**, scooter de rodas pequenas, com escudo na frente das pernas,
    assoalho para os pés, motor e câmbio balançando junto com a roda de trás
    e um zumbido mais agudo;
  - **Poeira**, moto de trilha alta, com garfo longo, para-lama alto, abas no
    tanque, laterais de número, escapamento subindo até a rabeta e ronco de
    um cilindro.
- **Mistura na rua:** os carros de passeio são sorteados com peso (Brisa e
  Sereno os mais comuns, depois Trilha, Caçamba e Viajante; o Relâmpago,
  raro). Nas motos, a Faísca continua a mais comum, depois a Cometa, e a
  Ventania e a Poeira aparecem menos. A van continua sendo 1 em cada 8
  carros do trânsito.
- Cada modelo novo tem o seu tanque (picape 76 L, esportivo 64 L, perua
  52 L, scooter 7 L, trilha 9 L) e aparece pelo nome no painel.

**Como foi feito:**
- **Tudo por código**, como os carros e as motos de antes: nenhum modelo,
  textura ou arquivo novo, e o download não cresceu.
- **Caçamba** (`carModel.ts`): a carroceria é esculpida em anéis ao longo do
  carro, e todo anel precisa ter o mesmo número de pontos. Na picape cada
  anel ganhou três pontos a mais: dentro da caçamba eles descem pela parede
  de dentro até o assoalho e vão até o meio; fora dela ficam no próprio
  topo. Há estações coladas nas duas pontas da caçamba, para a tampa de trás
  e a parede da cabine saírem retas. A parede da caixa de roda para abaixo
  do assoalho.
- **Colunas a mais** nos vidros (`pillars`), usadas na perua.
- **Scooter e trilha** (`motoModel.ts`): cada estilo de moto tem as suas
  medidas (inclinação e comprimento do garfo, eixo da balança, guidão,
  pedaleiras, postura do piloto). Na scooter, os pés do piloto ficam no
  assoalho e o motor fica na balança.
- **Sorteio com peso** (`pickWeighted` em `specs.ts`): usa um número só do
  gerador, como o sorteio antigo, então a cidade continua igual para a
  mesma semente (só os modelos mudam).
- Som da moto (`motoSoundRpm`) com uma faixa para cada estilo novo.

**Como foi verificado:**
- Tipos e unidade: tipos sem erro; 420/420 testes de unidade em 50 arquivos. Teste novo `frota.test.ts` (8 testes):
  - cada modelo no lugar certo, com nome e id únicos;
  - o sorteio com peso: proporções certas em 20 mil sorteios, nunca a van nem
    a ambulância, o esportivo abaixo de 8%;
  - a caçamba atrás da cabine, com o assoalho acima da caixa de roda e mais
    de 20 cm abaixo da borda;
  - as colunas da perua dentro dos vidros e longe da coluna do meio;
  - o esportivo o mais baixo e o mais rápido; a picape mais alta, pesada e
    com mais vão livre que os carros comuns;
  - a scooter com rodas menores e mais lenta; a trilha com mais vão livre e
    o banco mais alto;
  - o tanque de cada carroceria e de cada moto, e o som das motos novas.
- Ponta a ponta, `frota.mjs` (novo, entrou no CI): 36/36 verificações.
  - Picape e perua estacionadas pela cidade, e o esportivo raro.
  - Os três carros novos: entram, ficam nas quatro rodas, aceleram de pé em
    2,5 s (Caçamba 57,9 km/h, Relâmpago 85,3 km/h, Viajante 45,5 km/h),
    freiam, param e saem. O Relâmpago é o que mais acelera.
  - Cometa e Poeira: o piloto senta no banco com as mãos a 6 cm do guidão e
    os pés a 10 cm do apoio; as duas aceleram de pé (42,9 e 50,2 km/h),
    freiam e param de pé.
  - No trânsito, as duas motos novas andam com piloto (39 e 41 m em 3 s) e
    a Caçamba aparece rodando.
  - Nenhum erro na página.
- Regressão aqui: `civico.mjs` 28/28 (agora com 2 vans no trânsito);
  `moto.mjs` 21/21 e `trafego.mjs` 11/11.
- Fotos tiradas aqui no perfil Alto (1280×720).

**Problemas achados (e corrigidos):**
- Nas primeiras fotos, o esportivo tinha duas placas pretas furando o capô:
  a parede de dentro da caixa de roda tinha altura fixa, e o capô dele é
  baixo. Agora ela para abaixo da lataria em todos os carros.
- A scooter tinha um escudo reto, como uma tábua, e a lanterna ficava
  escondida dentro do corpo de trás. O escudo ficou arredondado e a lanterna
  foi para a ponta.
- A trilha tinha o tanque e as abas como bolas e a rabeta grossa demais. As
  abas viraram placas retas e a rabeta ficou fina.
- No teste novo, as mãos do piloto não chegavam no guidão da scooter
  (0,25 m) nem no da trilha (0,14 m): o guidão estava baixo e longe. Agora a
  scooter tem a coluna de direção alta e o guidão recuado, e o piloto das
  duas se inclina um pouco mais para a frente.
- `civico.mjs` falhou de novo no CI da v0.18.0: nenhuma van Mutirão no
  trânsito (0 de 5 carros). Com poucos carros no perfil Baixo, a conta de "1
  em cada 8" podia deixar a cidade sem lotação por um bom tempo. Agora,
  além dessa conta, se nenhuma van estiver rodando, o próximo carro do
  trânsito é uma van.

**Limites:**
- A caçamba é vazia e não leva carga nem gente.
- O esportivo não tem aerofólio nem faróis escamoteáveis; os faróis de
  todos os carros continuam embutidos e discretos.
- A Poeira anda no asfalto como as outras motos: ainda não há terra,
  trilha nem física de fora de estrada.
- Os pneus de cravo da trilha são lisos no desenho.
- Os aviões novos ficam para a v0.19.1.
- Não conferido num celular de verdade.

### Aviões novos: bimotor Garça 10 e avião de linha Fragata 190 (v0.19.1, 05/12/2026)

Segunda parte do pedido "tem que ter mais tipos de carros, motos e aviões".
Até a v0.19.0 havia dois aviões pilotáveis (o jatinho Albatroz 7 e o
monomotor Bem-te-vi 4), e os três aviões da IA eram todos Albatroz.

**O que mudou para o jogador:**
- **Garça 10**, bimotor turboélice executivo, na frente do hangar 2: asa
  baixa reta, cauda em T, duas naceles em cima da asa com hélices de quatro
  pás (pontas amarelas) e o trem que recolhe nas naceles. Decola em cerca de
  340 m. O som junta o assobio da turbina e o ronco das hélices.
- **Fragata 190**, avião de linha de corredor único, numa vaga nova (2) no
  pátio, entre os portões e o jatinho: asa enflechada com winglets, dois
  motores embaixo das asas, fileira de janelas, quatro portas, bequilha
  dupla e trem principal com duas rodas de cada lado. É o maior, o mais
  rápido e o mais pesado de pilotar (rola e vira devagar), e precisa de uns
  950 m de pista. Entra e sai pela porta da frente.
- **Aviões de linha na IA:** dos três aviões que saem dos portões, decolam,
  dão a volta pelo mar e pousam, dois agora são Fragatas (pinturas vermelha
  e grafite), e o Albatroz continua no portão do meio.

**Como foi feito:**
- `flight.ts`: os dois modelos novos no mesmo modelo de voo; cada avião
  passou a dizer a sua caixa de colisão, de onde dá para entrar e onde fica
  a porta (antes isso era decidido por "jato ou não").
- `planeModel.ts`: os dois modelos 3D, feitos por código como os outros,
  com um jeito novo de pôr janelas, portas e contornos em cima da casca do
  corpo, e várias hélices por avião.
- `routeAeroporto.ts`: a frota da IA (`AI_FLEET`) e a vaga de cada portão
  calculada com o tamanho do avião (o nariz de todos para na mesma linha).
- `aeroporto.ts` e `buildAeroporto.ts`: as vagas do avião de linha (com a
  linha de entrada, a barra de parada do nariz e o número 2 pintados) e do
  bimotor.

**Como foi verificado:**
- Tipos e unidade: `tsc` sem erros; 51 arquivos e 428 testes de
  unidade passaram. Teste novo `avioes.test.ts` (8
  testes):
  - ids e nomes únicos; o Garça turboélice e o Fragata de linha;
  - o Fragata o maior e o mais lento para rolar; o Garça entre o monomotor e
    o jatinho;
  - cada um dos quatro aviões decola dentro da pista do aeroporto com mais
    de 500 m de sobra e sobe (Albatroz 424 m, Bem-te-vi 340 m, Garça 343 m,
    Fragata 956 m); o Fragata precisa da maior corrida e o Garça menos que o
    jatinho;
  - no chão o nariz sobe o bastante para decolar sem a cauda raspar;
  - a toda e nivelado, cada um chega perto da sua velocidade máxima;
  - freia e para bem antes do fim da pista;
  - IA: dois Fragatas e um Albatroz, cada um com o nariz na linha de parada
    do portão, e as asas de portões vizinhos sem se tocar;
  - as vagas dos pilotáveis no pátio, longe dos portões e do jatinho, e o
    bimotor fora do hangar.
  - O teste das rotas da IA (`aeroporto-rotas.test.ts`) agora confere cada
    avião com as suas medidas: as asas de 34 m do Fragata não entram no
    terminal, nos hangares, nos bombeiros nem nos aviões parados.
- Ponta a ponta, `avioes.mjs` (novo, entrou no CI): 16/16 verificações:
  as vagas do Garça e do Fragata; a frota da IA (dois Fragatas e um
  Albatroz) com o nariz na linha do portão; o aviso "Pilotar o Fragata 190"
  na porta da frente e a entrada pelo E; o Fragata corre, sai do chão em
  x −2540 (sobram 940 m de pista), sobe a 148 m sobre a pista com o trem
  recolhido; o jogador desce pela porta da frente; o Garça entra com o motor
  e o som de hélice ligados, sai do chão em x −3047 (menos pista que o
  Fragata), sobe a 145 m e o jogador desce pela porta de trás; sem erros no
  console. Também rodaram aqui `aviao.mjs` 17/17, `trafego.mjs` 11/11,
  `frota.mjs` 36/36 e `guia.mjs` 19/19.
- O `trafego.mjs` passou a conferir cada avião da IA na vaga do seu portão
  (o Fragata para mais para trás que o jatinho).
- Fotos tiradas aqui no perfil Alto (1280×720).
- Desempenho (medido aqui, contando a malha de cada avião): Garça 10 com 11
  chamadas de desenho e 1 344 triângulos, Fragata 190 com 9 e 1 846 (o
  Albatroz tem 9 e 1 268). Somando o Garça, o Fragata parado e os dois
  Fragatas da IA no lugar de dois Albatroz, são cerca de 20 chamadas e 4 500
  triângulos a mais no aeroporto, contra uns 410 mil triângulos na vista do
  pátio: menos de 1,5%. O FPS daqui (sem placa de vídeo) não serve de
  medida.

**Problemas achados (e corrigidos):**
- No teste novo, o aviso para pilotar não aparecia na porta do Fragata: a
  distância para entrar contava a partir do trem principal, que fica 12 m
  atrás da porta. Passou para 16 m.
- O `guia.mjs` falhou no CI da v0.19.0 no toque no mapa do celular ("nada
  marcado"), sem relação com a frota: o teste esperava só 300 ms pelo toque.
  Agora espera o destino aparecer (até 30 s).
- O `frota.mjs` falhou no CI da v0.19.0 no freio do Relâmpago (5 km/h depois
  de soltar o S): o carro já tinha parado, mas o S continuava apertado e ele
  começou a dar ré antes de o teste soltar a tecla (a máquina do CI é mais
  lenta). O teste agora espera a velocidade para a frente cair a zero
  (contando a ré) e confere isso, e não a velocidade depois de soltar.
- No teste novo, o Fragata "não subia acima de 140 m": subia, mas passou por
  cima do morro que fica depois da pista, e a altura era medida a partir do
  chão embaixo dele. Agora mede a partir da altura da pista.

**Limites:**
- Não há passageiros, bagagem nem missões com os aviões novos.
- A ponte de embarque não se move até a porta do avião.
- As hélices do Garça giram no mesmo sentido e não têm o disco borrado.

### Imóveis e esconderijos (v0.20.0, 05/12/2026)

Primeira parte dos pedidos que ficaram no fim da fila (decisão 31):
"comprar casas". Sem tirar o foco do crime: a casa comprada vira
**esconderijo**, um lugar para sumir da polícia, guardar munição e colete
e salvar o jogo.

**O que mudou para o jogador:**
- **Três imóveis à venda** pela cidade, cada um num prédio de verdade, com
  a porta trancada e uma placa **VENDE-SE** com o preço na vitrine:
  - **Quitinete da Ladeira**, R$ 1.500, na encosta (cama de solteiro);
  - **Apartamento do Jardim**, R$ 6.000, no bairro residencial (cama de
    casal, mesa);
  - **Loft da Orla**, R$ 18.000, de frente para o mar (móveis mais finos).
- **Comprar:** na porta aparece "Comprar … (R$ X)"; o painel mostra o que o
  esconderijo dá e quanto há na mão e no banco. Paga primeiro com o dinheiro
  na mão e o que faltar sai do banco. Sem dinheiro, nada muda.
- **Depois de comprar:** a placa sai, a porta abre sozinha para o jogador e
  o ícone no mapa troca de **V** (à venda) para **E** (seu esconderijo).
- **Dentro:** cama, guarda-roupa, armário de aço com cadeado, cozinha com
  pia e fogão, geladeira, sofá, TV, tapete, cortinas na vitrine, mesa (nos
  dois maiores), quadros e luz pendente. Ninguém entra nem senta lá.
- **Cama:** dormir passa 8 horas, enche a vida e salva o jogo. Com a polícia
  atrás não dá para dormir.
- **Armário:** guardar e pegar a munição de reserva (até 720 balas) e o
  colete. O que fica no armário a polícia não leva (nem preso, nem no
  hospital), e serve em qualquer casa sua.
- **Esconderijo:** dentro de casa, a pé e longe da vista da polícia, o
  alerta some 4 vezes mais rápido (com 1 estrela: uns 6 s em vez de 23 s).
- Tudo fica gravado: depois de recarregar, as casas continuam suas e o
  armário com o que foi guardado.

**Como foi feito:**
- `places.ts`: o tipo de lugar `imovel`, os móveis novos (cama, sofá,
  guarda-roupa, cozinha, cortina e tapete) e a planta de cada imóvel,
  medida a partir das paredes (cama no fundo, armário ao lado, cozinha do
  outro lado, sala na frente). Os imóveis entram no fim da lista de lugares,
  então as lojas de antes continuam nos mesmos prédios.
- `interiorGeo.ts`: o desenho dos móveis, com cores que mudam com o preço;
  geladeira de casa e armário de aço no lugar da geladeira de bebidas e da
  vitrine de armas das lojas.
- `buildPlaces.ts`: a placa VENDE-SE (o texto encolhe até caber) e a tranca
  da porta, uma caixa de colisão que só existe enquanto o imóvel não é seu.
- `homeRules.ts` (novo, funções puras): pagar, armário, dormir e o quanto
  mais rápido a polícia perde o rastro.
- `Commerce.ts`: os avisos e painéis de compra, cama e armário, e a
  gravação (casas e armário junto com banco, roupa e garagens).
- `Police.ts` e `CityLife.ts`: o alerta some mais rápido com o jogador
  escondido em casa; dormir avança o relógio e enche a vida; os ícones do
  mapa são refeitos quando o jogador compra uma casa.

**Como foi verificado:**
- Tipos e unidade: `tsc` sem erros; 52 arquivos e 438 testes de unidade
  passaram. Teste novo `imoveis.test.ts` (10 testes):
  - três imóveis, um de cada preço, no fim da lista (as lojas não mudam de
    prédio), na encosta, no residencial e na orla;
  - cada um com cama, guarda-roupa, armário, cozinha, geladeira, sofá, TV,
    cortinas e tapete; sem cadeira para NPC, sem balcão e sem atendente;
  - móveis dentro do cômodo e sem um furar o outro; as cortinas não tampam
    a porta;
  - dá para andar da porta até a cama e até o armário (busca em grade de
    10 cm com a largura do corpo), e esses pontos ficam livres;
  - pagar: só com a mão, mão mais banco, e sem dinheiro (nada muda);
  - armário: guardar e pegar munição e colete, com os limites; o armário
    gravado é lido com segurança (valores estranhos viram zero ou o máximo);
  - dormir: bloqueado com polícia; o relógio dá a volta na meia-noite;
  - escondido em casa o alerta some 4 vezes mais rápido (e visto, não).
- Ponta a ponta, `casas.mjs` (novo, entrou no CI): 24/24 verificações:
  - três imóveis trancados, com a placa e o ícone de à venda no mapa;
  - andando contra a porta trancada o jogador fica na calçada (−0,39 m);
  - o aviso de compra na porta e o painel abrindo com E;
  - com R$ 300 na mão e R$ 200 no banco não compra e não cobra nada;
  - com R$ 1.000 na mão e R$ 800 no banco compra a quitinete: R$ 1.000 da
    mão e R$ 500 do banco; a placa sai, os outros dois continuam à venda e
    o ícone vira esconderijo; o aviso de compra some;
  - o jogador entra andando (8,4 m para dentro) e o jogo sabe que ele está
    no esconderijo;
  - com 2 estrelas não dorme; sem polícia dorme das 14h às 22h, a vida
    volta a 100 e o imóvel fica gravado;
  - armário: guarda 100 balas e o colete (60), pega e veste de volta;
  - escondido em casa, o alerta de 1 estrela some sozinho;
  - depois de recarregar a página, a quitinete continua sua, destrancada,
    com as 100 balas no armário, e as outras duas trancadas;
  - sem erros no console.
- Também rodaram aqui, sem falhas: `interiors.mjs` 21/21, `balcoes.mjs`
  20/20 e `chase.mjs` 16/16 (lojas, balcões e polícia, que mudaram junto).
- No teste de ponta a ponta o alerta sumiu 6 s por segundo, e não 4: o
  navegador sem placa de vídeo roda a uns 1/7 da velocidade, e o relógio
  do teste conta os passos da física, que ficam para trás do relógio dos
  quadros (este limitado a 0,1 s por quadro). Na velocidade normal os dois
  andam juntos; o teste de unidade confere os 4 vezes certinhos.
- Desempenho (medido aqui no perfil Alto): os móveis de cada imóvel viram 3
  malhas, com 1 128 (quitinete), 1 288 (apartamento) e 1 248 (loft)
  triângulos, na faixa das lojas (de 296 a 1 732 triângulos, em 2 a 4
  malhas). Como nas lojas, só são montados com o jogador a menos de 60 m
  (42 no Médio, 32 no Baixo). Lá dentro, a tela tem de 1,16 a 1,49 milhão
  de triângulos (a cidade em volta continua sendo desenhada), então os
  móveis são menos de 0,1%. Cada placa VENDE-SE é um quadrado (2 triângulos,
  textura de 256×160) e cada tranca é uma caixa de colisão parada; as duas
  somem depois da compra. O FPS daqui (sem placa de vídeo) não serve de
  medida.
- Fotos tiradas aqui no perfil Alto (1280×720).

**Problemas achados (e corrigidos):**
- Nas primeiras fotos o texto "VENDE-SE" saía cortado na placa (a fonte
  daqui é mais larga). Agora o texto encolhe até caber.
- Dentro de casa apareciam a geladeira de bebidas com vidro e a vitrine de
  armas das lojas. Os imóveis ganharam geladeira de casa e armário de aço.
- O ícone do mapa não trocava de "à venda" para "esconderijo" depois da
  compra (os ícones eram montados uma vez só). Agora são refeitos quando o
  jogador compra uma casa.
- As mensagens diziam "Quitinete … é seu" e "dormiu no Quitinete". Ficaram
  "Comprou: Quitinete da Ladeira" e "Você dormiu 8 horas".
- Na primeira versão da planta a geladeira passava da parede, o tapete
  (que não é sólido) impedia o sofá e o guarda-roupa invadia o espaço da
  cama. A planta foi refeita medindo cada móvel a partir das paredes.

**Limites:**
- Os imóveis usam a frente de loja do prédio (vitrine com cortinas e o nome
  no letreiro); não há casas soltas nem apartamentos em andares altos.
- Só três imóveis e não dá para vender nem alugar (lista futura, categoria 2).
- O armário guarda munição e colete, não armas (o jogo ainda só tem a
  pistola).
- A polícia não entra na casa atrás do jogador; ela só perde o rastro mais
  rápido se não estiver vendo.
- Nas fotos à noite, o boneco embaixo da luz pendente aparece brilhando
  demais (roupa clara estourando no perfil Alto). Foi visto nas fotos dos
  imóveis; a causa ainda não foi investigada.

### Facções nas comunidades (v0.21.0, 05/12/2026)

Segunda parte dos pedidos da decisão 31: "pontos de facção criminosa
(fictícia) em mais favelas". Fica no foco do crime: cada comunidade ganha
território, gente armada e um motivo para subir o morro.

**O que mudou para o jogador:**
- **Duas facções fictícias:** os **Tubarões** (azul, do Vando Tubarão, para
  quem o protagonista trabalha) mandam no Morro do Sabiá; os **Carcarás**
  (laranja, do Joca Carcará), rivais, mandam na Comunidade da Pedra Alta.
- **Seis pontos**, três em cada comunidade, sempre nos mesmos lugares, nas
  entradas e ruas largas (sobra caminho para passar de carro). Cada ponto
  tem mureta de blocos com a **pichação** da facção, barricada de pneus e
  tambores, mesa de plástico com cadeiras e rádio, e **três membros**
  armados: dois na mesa e um olheiro mais abaixo, de onde sobe quem chega.
  Os membros usam camiseta e boné na cor da facção.
- **No mapa e no minimapa**, cada ponto aparece como um **F** na cor de quem
  manda nele. Ao entrar numa comunidade aparece de quem é a área ("Comunidade
  da Pedra Alta · área dos Carcarás (rivais)").
- **Ponto rival:** a uns 24 m o olheiro manda ir embora (uma vez por
  aproximação). Abrem fogo em quem fica a menos de 11 m por uns 3,5 s, em
  quem saca a arma à vista deles (até 26 m), em quem atira por perto (até
  45 m) e em quem para o carro na boca do ponto. Um ponto atacado chama os
  vizinhos da mesma facção (até 90 m). Sem ver o jogador por 20 s, voltam ao
  posto.
- **Ponto aliado:** os Tubarões cumprimentam quem passa e não ligam para a
  arma na mão; só atiram se o jogador atacar um deles.
- **Tomar o ponto:** derrubar os três membros. A pichação fica azul, o ícone
  também, e o **caixa do ponto** aparece na mesa: R$ 600 a R$ 1.200 e 30
  balas. Na próxima vez, quem está no ponto são os Tubarões.
- **Retomada:** 15 minutos de jogo depois, com o jogador a mais de 160 m, os
  Carcarás retomam o ponto (aviso na tela).
- **Lei do silêncio:** membro de facção não chama a polícia. Tudo fica
  gravado (dono de cada ponto, quantas vezes foi tomado, o relógio).

**Como foi feito:**
- `points.ts` (novo, dados): os seis pontos, escolhidos andando pelos
  caminhos das comunidades: largura suficiente, sem casa em cima, longe dos
  lugares da história e uns dos outros; a mureta encostada numa beira e os
  postos dos três membros.
- `factionRules.ts` (novo, funções puras): as duas facções, a reação do
  ponto (aviso, tiro, raiva que passa), o caixa, o território, a retomada e
  a leitura segura do salvamento.
- `buildPoints.ts` (novo): mureta, pichação (textura desenhada na hora, com
  escorrido de tinta e o símbolo de cada facção), pneus, tambores, mesa,
  cadeiras, rádio e o caixa; tudo junto por material numa malha só por
  ponto, com colisão (serve de cobertura nos tiroteios).
- `People.ts`: o membro de facção (fica no posto de arma na mão, vira para
  quem chega, avança um pouco e atira quando está com raiva). O tiro da
  polícia virou o tiro de qualquer um armado, com o dano de cada um.
- `Factions.ts` (novo): quem entra em cena perto (85 m) e sai longe
  (120 m), os avisos, o tiroteio, a tomada, o caixa, a retomada e a
  gravação. `CityLife.ts` liga tudo, põe os ícones no mapa e deixa os
  membros fora das testemunhas da polícia.
- `buildFavela.ts`: os postes de luz não nascem em cima dos pontos.

**Como foi verificado:**
- Tipos e unidade: `tsc` sem erros; 53 arquivos e 456 testes de unidade
  passaram. Teste novo `faccoes.test.ts` (18 testes):
  - três pontos em cada comunidade, sempre os mesmos, dentro dela, numa
    entrada ou rua; tudo do ponto no próprio caminho, sem casa em cima;
  - sobram pelo menos 4,2 m de largura para passar; a mureta na beira;
  - três membros por ponto no piso do caminho, o olheiro mais abaixo;
  - pontos a 45 m ou mais uns dos outros e a mais de 40 m da história;
  - aviso uma vez; tiro só depois de uns segundos perto demais, ou com a
    arma à vista; de carro andando passa, parado vira alvo; aliado nunca
    atira sozinho; a raiva passa sem ver o jogador;
  - caixa entre R$ 600 e R$ 1.200, território, retomada e salvamento.
- Ponta a ponta, `faccoes.mjs` (novo, entrou no CI): 31/31 verificações:
  - seis pontos com pichação e ícone na cor do dono; ninguém neles com o
    jogador longe;
  - a 42 m do Ponto da Pedra entram três Carcarás armados, de laranja, e
    aparece o aviso de área dos Carcarás;
  - a 19 m vem o aviso ("Ô, tá perdido? Aqui é Carcará. Meia-volta!"), sem
    tiro; a 8 m abrem fogo, com o aviso na tela, e acertam (vida 82);
  - derrubando os três o ponto é tomado (pichação e mapa azuis) e o caixa
    aparece; com E o jogador pega R$ 900 e 30 balas e o caixa some;
  - voltando, três Tubarões de azul no ponto; de pistola na mão a 4 m eles
    não atiram e cumprimentam;
  - recarregando a página o ponto continua dos Tubarões; com 14 minutos não
    volta, com 15 os Carcarás retomam (pichação e mapa laranja);
  - no Sabiá, de pistola na mão a 9 m de um ponto aliado ninguém atira;
    batendo num membro o ponto inteiro abre fogo;
  - um tiro para o alto a 38 m de outro ponto rival: abrem fogo;
  - sem erros no console.
- Também rodaram aqui, sem falhas: `story.mjs` 68/68 (a história passa
  pelo Morro do Sabiá), `chase.mjs` 16/16 (o tiro da polícia mudou junto),
  `casas.mjs` 24/24 e `civico.mjs` 28/28 (com a ambulância de volta).
- Desempenho (medido aqui no perfil Alto): os seis pontos somam 54 malhas e
  27 264 triângulos (9 malhas e uns 4 500 triângulos por ponto: mureta,
  pichação, pneus, dois tambores, mesa e cadeiras, cadeira vermelha, rádio e
  o caixa). Como as casas da comunidade, somem de longe (a mais de 170 m no
  Alto e 120 m nos outros perfis). Perto de um ponto a tela tinha 1,80
  milhão de triângulos (a cidade e o morro em volta), então o ponto é uns
  0,25%. Os três membros são bonecos iguais aos pedestres e só existem com o
  jogador a menos de 85 m (saem a 120 m). O FPS daqui (sem placa de vídeo)
  não serve de medida.
- Fotos tiradas aqui no perfil Alto (1280×720).

**Problemas achados (e corrigidos):**
- O teste de ponta a ponta achou um defeito: quando os Carcarás abriam fogo
  porque o jogador ficou perto demais, o aviso "Os Carcarás abriram fogo!"
  não aparecia (o estado já estava com raiva antes de chamar o tiroteio).
  Agora abrir fogo passa sempre pelo mesmo caminho, com o aviso e o
  reforço dos vizinhos.
- O olheiro ficava às vezes mais alto que os outros: a descida era
  calculada pelas pontas do caminho, e não no lugar do ponto. Agora é
  medida ali mesmo.
- Os membros calmos pareciam estar mirando (pose de pistola erguida). Agora
  ficam à vontade, com a pistola baixada.
- A ambulância do Hospital da Orla sumiu na v0.20.0 (o teste `civico.mjs`
  falhou no CI): com os imóveis ocupando prédios, o hospital mudou de prédio
  e as vagas da rua ficaram do outro lado, a 8,4 m da saída, e a busca só
  aceitava até 7 m. Agora aceita a vaga do outro lado da rua, e se a vaga
  estiver com um carro comum estacionado, o carro sai e a ambulância fica.
  `civico.mjs` voltou a passar aqui (28/28).
- "área ds Tubarões" no aviso de território: corrigido para "dos".

**Limites:**
- Só duas facções e seis pontos, nas duas comunidades que já existem (as
  cidades nos morros são a próxima parte da decisão 31).
- A polícia e as facções ainda não brigam entre si, e a polícia não sobe o
  morro atrás de facção.
- Os membros só usam pistola, não correm atrás do jogador pelo morro (no
  máximo 22 m do posto) e não entram em carro.
- Não há missões de facção nem guerra entre elas fora da retomada
  automática; tomar ponto não muda a história do capítulo 1.

### Comunidades novas nos morros (v0.22.0, 05/12/2026)

Terceira parte dos pedidos da decisão 31: "mais favelas e cidades nos
morros". Sem sair do foco do crime: as comunidades novas têm dono (uma facção
nova e mais território dos Carcarás) e caminho de carro até a porta.

**O que mudou para o jogador:**
- **Duas comunidades novas**, nas encostas além das duas que já existiam:
  - **Morro do Guindaste**, a oeste, entre o Morro do Sabiá e o Cais Velho
    (710 casas, 21 caminhos: Rua da Âncora, Rua do Apito, Rua da Corda e as
    ladeiras e becos);
  - **Morro do Sino**, a leste, entre a Pedra Alta e o Centro Antigo
    (687 casas, 21 caminhos: Rua do Badalo, Rua da Romaria, Rua das Velas).
  Cada uma tem 200 m de fundo e 220 m de largura, sobe uns 26 m do pé ao
  alto e é feita do mesmo jeito das antigas: casas coladas nos lotes,
  lajes, caixas d'água, postes, fios e becos.
- **Estrada de acesso:** a **Estrada do Guindaste** e a **Estrada do Sino**
  saem da estrada do costão e sobem pelo pé de cada comunidade. Dela saem
  três entradas para dentro do morro, na altura do asfalto (sem degrau).
- **Uma facção nova, as Jararacas** (roxo, da Cida Jararaca), rivais, mandam
  no Morro do Guindaste. Os **Carcarás** ganham o Morro do Sino.
- **Mais seis pontos de facção** (agora são doze): três das Jararacas no
  Guindaste e três dos Carcarás no Sino. As Jararacas têm pichação própria
  (o nome e uma cobra), falas próprias ("Gente do Vando no Guindaste? Último
  aviso.") e o **F** roxo no mapa. Funcionam como os pontos da v0.21.0:
  avisam, abrem fogo, podem ser tomados (com o caixa) e são retomados
  depois de uns 15 minutos.
- Ao entrar, aparece de quem é a área ("Morro do Guindaste · área das
  Jararacas (rivais)"). No mapa e no minimapa, as duas comunidades novas
  têm nome e caminhos, como as antigas.

**Como foi feito:**
- `favela/layout.ts`: as comunidades deixaram de ser "uma de cada lado da
  cidade" e viraram uma lista (`COMMUNITIES`), cada uma com o seu pé, o
  sentido em que sobe, a largura, a altura e os nomes das ruas. As duas
  antigas ficaram idênticas (mesmos caminhos, casas, pontos e alturas; o
  teste compara). Nas novas, o pé acompanha a estrada de acesso (que sobe
  junto com o morro) e as entradas saem do acostamento dela.
- `regiao/plano.ts`: as duas estradas novas (classe estrada, sem calçada).
- `regiao/terreno.ts`: o relevo protegido das comunidades vem da lista; em
  volta das novas, o morro de trás é rebaixado até o alto da comunidade,
  para não virar um paredão.
- `factionRules.ts` e `Factions.ts`: a facção nova, as falas de cada facção
  e o dono de cada comunidade; `points.ts` e `buildPoints.ts`: os pontos
  novos e a pichação das Jararacas; `mapData.ts`: o ícone roxo.
- `forest.ts`: a mata em volta das comunidades novas, como nas antigas.

**Como foi verificado:**
- Tipos e unidade: `tsc` sem erros; 53 arquivos e 457 testes de unidade
  passaram. `favela.test.ts` (12 testes) cobre as quatro comunidades:
  - as duas antigas iguais às de antes;
  - as novas a 40 m ou mais das outras, longe dos bairros, com estrada no
    pé a cada 10 m, sem paredão nas bordas (inclinação abaixo de 45%);
  - entradas na altura da estrada;
  - ladeiras dentro do limite de inclinação, sem degrau;
  - mais de 97% dos caminhos ligados entre si.
  `faccoes.test.ts` (18 testes) passou a cobrir doze pontos, três facções
  com cores e falas diferentes e o aviso de território das Jararacas.
- Ponta a ponta, `morros.mjs` (novo, entrou no CI): 19/19 verificações:
  - quatro comunidades, todas com casas (as novas com 710 e 687);
  - as estradas de acesso passam no pé das duas novas;
  - doze pontos, três das Jararacas no Guindaste e três dos Carcarás no
    Sino, com pichação na cor do dono; no mapa, três F roxos e seis laranja;
  - de carro, sobe a Estrada do Guindaste do costão até o alto da
    comunidade (239 m), sem sair do asfalto e sem capotar;
  - a pé, da estrada para dentro pela entrada de baixo: andou 21,8 m, no
    caminho, com os pés no piso (12,8 m e 12,7 m), sem parede nem degrau;
  - ao entrar, o aviso "Morro do Guindaste · área das Jararacas (rivais)";
  - a 40 m, três Jararacas armadas de camiseta roxa; a 20 m, a fala delas
    ("Gente do Vando no Guindaste? Último aviso."), sem tiro; a 8 m, abrem
    fogo ("As Jararacas abriram fogo!");
  - derrubando as três, o ponto fica dos Tubarões (pichação e mapa azuis);
    15 minutos depois, com o jogador longe, as Jararacas retomam;
  - no Sino, três Carcarás de laranja, o aviso de área dos Carcarás e o
    jogador de pé no piso;
  - sem erros no console.
- Também rodaram aqui, sem falhas: `faccoes.mjs` 31/31 (com a contagem
  nova: três pontos em cada comunidade antiga, doze ao todo), `story.mjs`
  68/68 (a história passa pelo Morro do Sabiá), `regiao.mjs` 17/17 (relevo e
  estradas), `guia.mjs` 19/19 (rotas pelas estradas, que ganharam duas
  vias), `oeste.mjs` 15/15 (o lado oeste, perto do Guindaste) e
  `trafego.mjs` 11/11.
- Desempenho (medido aqui, v0.21.0 contra v0.22.0, a mesma máquina sem
  placa de vídeo):

  | | Baixo antes | Baixo agora | Alto antes | Alto agora |
  |---|---|---|---|---|
  | Carregar até jogar | 31,8 s | 33,8 s | 101,9 s | 108,7 s |
  | Triângulos na cena (tudo) | 1,35 M | 1,54 M | 2,05 M | 2,31 M |
  | Comunidades novas | | 26 malhas, 153 mil | | 28 malhas, 221 mil |
  | Na orla: na tela / chamadas | 0,76 M / 1 028 | 0,76 M / 1 052 | 1,25 M / 2 482 | 1,26 M / 2 518 |
  | No Sabiá: na tela / chamadas | 0,48 M / 823 | 0,56 M / 860 | 0,85 M / 1 955 | 0,96 M / 2 027 |
  | No Guindaste: na tela / chamadas | 0,41 M / 674 | 0,53 M / 934 | 0,66 M / 1 673 | 0,81 M / 2 135 |

  As comunidades novas custam uns 2 s a mais para carregar no Baixo (as
  casas são montadas na hora) e 13 a 14% a mais de triângulos na cena
  inteira, mas na orla, onde o jogo começa, a tela quase não muda. Dentro
  do Guindaste a tela fica mais leve que na orla. As casas de longe somem
  como as das antigas. O FPS daqui (sem placa de vídeo) não serve de
  medida.
- Fotos tiradas aqui no perfil Alto (1280×720).

**Problemas achados (e corrigidos):**
- Degraus nas ladeiras das comunidades novas (de 11,7 m na primeira
  versão, depois 1,9 m e 3,1 m): o pé subia com a estrada e a ladeira não
  conseguia vencer a diferença dentro do limite de inclinação. Corrigido
  com o morro um pouco mais baixo (26 m), ladeiras até 16% nas novas e o
  ajuste das alturas preso nas duas pontas.
- Paredão atrás das comunidades novas: o morro natural chegava a 95 a 139 m
  e a comunidade termina em uns 50 m. Agora o morro é rebaixado em volta
  delas, só nas novas (o relevo das antigas não mudou; o teste compara).
- O aviso de quem ataca um ponto aliado dizia "O [chefe] não vai gostar".
  Com uma chefe (Cida Jararaca) ficaria errado; agora sai só o nome.

**Limites:**
- São favelas novas nos morros; bairros de casas e prédios no alto do morro
  (além do Jardim do Alto, que já existe) ficam para o "mapa mais vivo".
- Dentro das comunidades novas não há lojas, contatos da história nem
  missões; as casas de longe nos morros (cenário) continuam sem porta.
- As Jararacas, como as outras facções, ainda não brigam com a polícia nem
  com os Carcarás.

### Praia maior (v0.23.0, 05/12/2026)

Quarta parte dos pedidos da decisão 31: "praia maior". A praia é onde o
jogo começa; ficou mais larga e mais comprida, com mais gente e esporte na
areia. O foco continua no crime: um tiro perto para o jogo e todo mundo foge.

**O que mudou para o jogador:**
- **Areia mais larga:** a beira foi de 58 m para **88 m** do calçadão. Os
  30 m novos são de areia seca e plana; dali para o mar a areia faz a mesma
  curva de antes. A linha d'água, o vai e vem, a areia molhada, as ondas
  que diminuem perto da praia, as pessoas na água e o nado foram todos 30 m
  mar adentro.
- **Areia mais comprida:** de 840 m para **1 040 m** (x de -520 a 520), até
  as pedras das duas pontas, que foram junto. A costa ao lado e o relevo
  foram ajustados para a areia nova.
- **Quatro quiosques novos** nas pontas, fora da cidade: **Canto da Pedra**
  e **Restinga** a oeste, **Maresia** e **do Farol** a leste. Funcionam como
  os antigos (água de coco, vida). Agora são 9 quiosques.
- **Mais guarda-sóis e cadeiras:** 284 guarda-sóis (eram 116) e 315
  cadeiras (eram 126), na faixa nova e nas pontas. **Cinco postos de
  guarda-vidas** (eram três), mais perto do mar.
- **Quadras na areia:** **Vôlei do Posto 2** e **Vôlei do Posto 4** (rede,
  postes, antenas e fita azul no chão), **Pelada do Canto** e **Pelada do
  Farol** (dois golzinhos com rede e linhas de cal). Postes, traves e redes
  dos gols têm colisão. No mapa, de perto, aparecem os nomes "Vôlei" e
  "Pelada".
- **Gente jogando:** quando o jogador chega a 80 m de uma quadra, aparecem
  os jogadores (um por quadro, para não travar) e a partida começa. No vôlei
  é dupla contra dupla: saque, troca de bola por cima da rede, cortada e
  ponto. Na pelada é 3 contra 3, com goleiro: passe, chute, gol e defesa. A
  bola é de verdade na cena (amarela no vôlei, branca na pelada) e os
  jogadores correm até onde ela vai cair.
- **Tiro para o jogo:** um tiro perto (como já acontecia com os banhistas),
  uma briga ou um atropelamento param a partida. Quem jogava vira banhista e
  foge com os outros, e a bola cai na areia. Longe da quadra (100 m) todos
  saem de cena; na volta, começa outro jogo, com outras pessoas.

**Como foi feito:**
- `world/orla/praia.ts` (novo): as medidas da praia (`PRAIA`, a beira e a
  meia largura) e o deslocamento da beira (`SHORE_SHIFT`, 30 m). O mundo, o
  desenho e a interface usam esses números, sem número solto.
- `world/orla/layout.ts`: o perfil da areia ganhou a faixa plana; os
  quiosques das pontas, os guarda-sóis novos e as quadras (`BEACH_COURTS`)
  usam um sorteio próprio, depois de tudo, e o resto da cidade (os quiosques
  de antes, os nomes e os números) continua igual. Os postos de guarda-vidas
  passaram para cinco.
- `world/orla/courts.ts` (novo): as quadras em 3D (rede de malha com
  transparência, fitas e linhas coladas na areia, que faz curva perto do
  mar) e a colisão de postes e gols.
- `npc/sports.ts` (novo): a simulação pura das partidas (sem motor gráfico),
  com sorteio próprio. Ela decide os lances, leva os jogadores até onde a
  bola vai chegar e diz onde a bola está a cada instante.
  `city/BeachSports.ts` (novo): começa e termina as partidas perto do
  jogador, coloca os bonecos e a bola na cena e para o jogo com tiro, briga
  ou atropelamento.
- `npc/People.ts`: o chute (a perna recua e vai para a frente) e os gestos
  de toque e cortada para os jogadores.
- `npc/beach.ts`, `world/orla/sea.ts`, `world/orla/water.ts` e
  `render/weatherMaterials.ts`: as faixas de banhistas, a água, o vai e vem
  e o ponto onde as ondas amansam seguem `SHORE_SHIFT`.
- `world/orla/ground.ts`: o **fundo do mar** (malha nova, ver "Problemas
  achados").
- `world/regiao/*` e `world/orla/nature.ts`: a costa, o relevo e as pedras
  das pontas acompanham a areia nova. `ui/mapData.ts`: a praia no mapa vai
  até as pontas, e as quadras têm nome.

**Como foi verificado:**
- Tipos e unidade: `tsc` sem erros; 54 arquivos e 464 testes de unidade
  passaram. Testes novos:
  - `sports.test.ts` (5 testes): no vôlei há saque, troca de bola e pontos,
    cada um fica do seu lado da rede e quem toca está embaixo da bola; na
    pelada há passe, chute, gol e defesa, ninguém sai do campo e quem recebe
    o passe chega na bola; mesma semente, mesmo jogo.
  - `layout.test.ts`: as quadras ficam na areia seca nova, livres de
    quiosque e de posto; a areia desce até o mar 30 m mais longe.
- Ponta a ponta, `praia.mjs` (novo, entrou no CI): 15/15 verificações:
  - a 70 m do calçadão o jogador anda na areia seca (antes ali era mar);
  - o chute: o pé recua 0,5 m atrás do quadril e vai 0,4 m à frente, nessa
    ordem;
  - quatro quiosques novos nas pontas (x de -457 a 462); no do Farol o
    quiosque atende ("Você já está com a vida cheia (água de coco, R$ 7)");
  - perto do vôlei entram 4 jogadores, de pé e vivos; a bola sobe a 2,2 m
    e eles tocam nela (3 toques em 5 s de jogo);
  - um tiro perto: o jogo para, os 4 fogem e a bola cai na areia;
  - longe da quadra todos saem de cena; na volta, outro jogo com outras 4
    pessoas;
  - na pelada entram 6 (3 contra 3), trocam passes e a bola anda 8 m;
  - nenhum boneco sem corpo e nenhum erro na página.
- `sea.mjs` (o mar e o nado, com tudo 30 m mais longe): 12/12 (entra
  andando e nada onde dá pé fundo, a 100 m do calçadão; boia com as ondas;
  limite do mar a 360 m; volta nadando e sai andando; o carro para na beira
  d'água).
- Também rodaram aqui: `bonecos.mjs` 16/16, `smoke.mjs` 10/10, `story.mjs` 68/68 e `abertura.mjs` 21/21, todos sem falha.
- Desempenho (medido aqui, v0.22.0 contra v0.23.0, a mesma máquina sem
  placa de vídeo):

  | | Baixo antes | Baixo agora | Alto antes | Alto agora |
  |---|---|---|---|---|
  | Carregar até jogar | 33,6 s | 37,1 s | 109,5 s | 107,8 s |
  | Triângulos na cena (tudo) | 1,54 M | 1,59 M | 2,31 M | 2,39 M |
  | Quadras, bolas e fundo do mar | | 21 malhas, 3 mil | | 21 malhas, 3 mil |
  | No começo (calçadão): na tela / chamadas | 0,76 M / 1 052 | 0,81 M / 1 061 | 1,26 M / 2 518 | 1,33 M / 2 539 |
  | Na areia, olhando o mar | 0,53 M / 840 | 0,57 M / 823 | 0,68 M / 1 492 | 0,75 M / 1 507 |
  | No vôlei, com o jogo rolando | 0,54 M / 764 | 0,65 M / 859 | 0,70 M / 1 438 | 0,84 M / 1 594 |
  | Na ponta leste | 0,96 M / 963 | 0,99 M / 1 107 | 1,53 M / 2 708 | 1,59 M / 2 786 |

  As quadras, as bolas e o fundo do mar quase não custam (3 mil
  triângulos). O que pesa são os guarda-sóis, as cadeiras e os quiosques
  novos (3 a 4% a mais de triângulos na cena inteira) e, perto das quadras,
  os jogadores: no vôlei, 0,11 a 0,14 M de triângulos e 95 a 156 chamadas a
  mais. No Baixo o jogo carregou 3,5 s mais devagar; no Alto, 1,7 s mais
  rápido. A mesma versão medida duas vezes aqui varia cerca de 1 s, então o
  aumento no Baixo parece real e o do Alto não. O FPS daqui (sem placa de
  vídeo) não serve de medida.

- Fotos tiradas aqui no perfil Alto (1280×720).

**Problemas achados (e corrigidos):**
- **Faixa escura no mar raso, vista de longe.** O mar raso é translúcido e
  deixa ver a areia por baixo. Olhando de longe, quase rente à água, a linha
  de visão desce menos que a rampa da areia (9%): passava por baixo do fim da
  areia e não encontrava nada, e a faixa ficava escura. Agora há um **fundo
  do mar** (`fundo-mar`): continua a rampa da areia até 4,4 m de fundura e
  segue plano por 600 m, com o mesmo material da areia. Conferido em fotos
  de perto, rente à água, de longe e de cima.
- **Gente sem corpo (só roupa e cabelo).** O defeito vinha dos 15 estilos de
  bonecos: os biotipos que não são o "forte" usam uma cópia da malha do
  corpo, dividida entre todos daquele biotipo. Quando a última pessoa
  daquele biotipo saía de cena, o Babylon descartava a malha, e quem
  aparecia depois ficava sem corpo. Ficou mais visível com os jogadores, que
  entram e saem de cena juntos. Agora um molde escondido segura a malha de
  cada biotipo. O `praia.mjs` confere que nenhum corpo fica sem vértices.
- **Chute ao contrário:** na primeira versão a perna ia para trás no chute.
  Corrigido e medido pelos ossos (o pé vai 0,4 m à frente do quadril).

**Limites:**
- Só há esportes nas quatro quadras, e o jogador não entra no jogo (nem
  chuta a bola). Ninguém conta placar na tela.
- No Alto e no Ultra fica uma emenda fraca no mar, a uns 114 m do calçadão,
  onde o mar raso (translúcido) encontra o fundo (opaco). Vem da sombra de
  contato (SSAO), que só enxerga o mar fundo. Tirar o mar do cálculo
  quebraria o reflexo da água na chuva; fica anotado.
- Os quiosques das pontas têm o mesmo cardápio dos da cidade.
- Barcos, lanchas e a marina são a próxima entrega (v0.24.0).

### Barcos e lanchas (v0.24.0, 05/12/2026)

Quinta parte dos pedidos da decisão 31: "barcos e lanchas". O foco continua
no crime: o barco é mais um jeito de fugir. A polícia não tem barco, e no
mar aberto, longe da vista dela, o alerta some mais rápido.

**O que mudou para o jogador:**
- **Três barcos pilotáveis**, todos feitos por código (sem modelo de fora):
  - **Lancha Arraia 26** (7,8 m): rápida, até 21 m/s (uns 75 km/h). Acima
    de uns 8 m/s levanta o bico e planeia; na curva deita para dentro.
  - **Barco Garoupa** (9,4 m, de pesca): lento (8,5 m/s) e pesado, com
    cabine; bate com menos estrago.
  - **Bote Siri** (pequeno): 11 m/s, cala pouco e entra no raso.
  - Os três sobem e descem com a onda (proa e popa em alturas diferentes),
    deixam espuma atrás da popa e dois rastros em V (em cima da onda, mais
    compridos quanto mais rápido) e têm o som do motor subindo com a
    rotação.
- **Marina do Cais:** saindo do cais do porto (Cais Velho), uma rampa de
  madeira desce até um píer de 76 m mar adentro, sobre estacas, com quatro
  dedos de cada lado, cabeços de amarração, luminárias e a placa. Seis
  barcos ficam amarrados nas vagas (três lanchas, dois botes e um barco de
  pesca). O piso tem colisão: anda-se nele.
- **Colônia de Pescadores**, na ponta oeste da praia, logo a leste da pedra
  da ponta: dois botes e um barco de pesca fundeados no raso, com boias
  laranja.
- **Dois barcos da IA** dão voltas ao largo: um barco de pesca devagar e
  uma lancha passeando em frente à praia.
- **Pilotar:** perto do barco aparece "Pilotar a/o ..." e o **E** (ou o
  botão no celular) põe o jogador sentado no console (no Garoupa ele fica
  na cabine). W acelera, S freia e dá ré, A/D viram; no controle, RT/LT e o
  analógico. O barco precisa de água correndo no leme: parado, quase não
  vira. A câmera segue de trás e nunca entra na água.
- **Painel:** a velocidade, a marcha (MAR, RÉ ou RASO) e o **casco** no
  lugar da lataria; barco não tem gasolina.
- **Batidas:** bater no píer, nas pedras das pontas da praia ou em outro
  barco faz o barco voltar um pouco e estraga o casco (o de pesca estraga menos); vibra o controle e o celular
  como a batida de carro.
  Com o casco zerado o barco afunda, o jogador cai na água (ou fica no píer,
  se estiver ao lado dele), e o barco volta para a vaga 30 s depois, com o
  jogador a mais de 150 m.
- **Encalhar:** no raso o casco raspa no fundo e freia; chegando na areia o
  barco para na beira, encalhado, sem subir nela ("Encalhou: dê ré (S) para
  sair do raso"). De ré conta a popa, que está na água mais funda, e o
  barco sai.
- **Sair do barco:** acima de 6 m/s não deixa ("Diminua a velocidade").
  Perto do píer, do cais ou da areia o jogador desce em terra; senão cai na
  água nadando e volta a bordo pelo E. Longe da costa, onde não dá para
  nadar, o jogo não deixa pular.
- **Limite do mar:** a 1,4 km da praia o barco é segurado ("Mar aberto:
  daqui o barco não passa").
- **Fuga pelo mar:** no barco, em água com mais de 4 m e sem a polícia ver,
  o alerta some 2,5 vezes mais rápido.
- **Mapa e minimapa:** ícone "Ba" na marina e na colônia, nomes "Marina do
  Cais" e "Colônia de Pescadores", e o mapa grande mostra mais mar (até
  520 m da praia).
- **Controles:** seção "Barco" na tela de Controles.
- **Pedras das pontas da praia com colisão:** até aqui o jogador (e agora
  os barcos) passavam por dentro delas. Quatro guarda-sóis que tinham
  ficado dentro das pedras desde a praia maior saíram (eram 284, são 280) e
  os banhistas não nascem mais lá dentro.

**Como foi feito:**
- `sea/boat.ts` (novo): a física pura do barco (sem motor gráfico): motor
  com resposta suave, empuxo e arrasto do casco, leme que depende da água
  correndo, deriva lateral, bico levantado ao planear, banda na curva,
  casco seguindo a onda (`floatOnWaves`), raspar e encalhar no raso,
  batida em obstáculo duro e o limite do mar. Devolve eventos (batida,
  encalhou, limite) para o jogo reagir.
- `sea/marina.ts` (novo): o píer, as vagas, a colônia, as voltas dos barcos
  da IA, a colisão do píer (`pierSolid`) e a regra da fuga pelo mar.
- `sea/boatModel.ts` (novo): os três barcos em 3D (casco com bico e
  costado, console, para-brisa, cabine, motor de popa) e o lugar do
  piloto. A esteira é posta no mundo a cada quadro, vértice por vértice, em
  cima da onda. Barco e esteira somem a mais de 650 m da câmera
  (`BOAT_DRAW_FAR`).
- `sea/BoatSystem.ts` (novo): cria e anda com todos os barcos (parados, da
  IA e o pilotado), a colisão entre barcos (retângulo de cada casco),
  o estrago, o afundar e a volta para a vaga.
- `sea/buildMarina.ts` (novo): o píer em 3D, com colisão no piso e nas
  estacas.
- `world/orla/coastRocks.ts` (novo): as pedras das pontas da praia (antes
  números soltos em `nature.ts`) e a deformação delas; o contorno de cada
  pedra na linha d'água sai da mesma conta do desenho e vira obstáculo duro
  para o barco (`coastRockAt`). `nature.ts` passa a malha da pedra, já no
  mundo, para a física (colisão do jogador). `layout.ts` tira os
  guarda-sóis de dentro delas e `npc/beach.ts`, os banhistas.
- `core/Game.ts`: entrar, pilotar e sair (como o avião), câmera, painel,
  som, vibração, avisos e a API de testes dos barcos.
- `character/PlayerController.ts`: em pé numa estrutura acima da água o
  jogador fica seco; posto acima da água (saindo do barco) para de nadar.
- `police/Police.ts` e `city/CityLife.ts`: a fuga pelo mar; a polícia trata
  barco como avião (`piloting`).
- `ui/*`, `core/events.ts`: painel de barco, legenda e nomes no mapa,
  controles. `world/regiao/buildBairros.ts`: a altura do cais, para a
  rampa.

**Como foi verificado:**
- Tipos e unidade: `tsc` sem erros; 55 arquivos e 493 testes de unidade
  passaram. `boat.test.ts` (novo, 27 testes): cada barco chega perto da
  velocidade máxima sem passar; anda para onde a proa aponta; solto vai
  parando, e de ré anda devagar; o leme vira para o lado certo (de ré, ao
  contrário) e parado não vira; a lancha escorrega de lado na curva e o
  barco de pesca quase não; indo para a praia raspa no fundo e para antes
  da areia; chegando rápido numa praia íngreme para na beira, sem quicar, e
  sai de ré; encalhado com o meio do casco no seco, sai de ré; encalhado
  sai de ré; bate no cais e avisa a velocidade; não sai
  da área navegável; o casco segue a água e inclina com a onda; a lancha
  levanta o bico e deita na curva; o piloto fica no convés; o píer sai do
  cais; cada vaga em água funda, sem encostar em outro barco nem no píer;
  saindo reto pela proa, nenhum barco da colônia bate em outro; as voltas
  da IA em água funda, e o barco da IA faz a volta inteira sozinho; a fuga
  pelo mar só vale no barco, em água funda e fora da vista da polícia; o
  contorno das pedras na linha d'água bate com o tamanho delas; nenhum
  barco fundeado fica dentro de pedra nem sai reto contra ela; as voltas da
  IA não passam pelas pedras; na pedra o barco bate e volta. Em
  `layout.test.ts`, nenhum guarda-sol, quiosque, palmeira, banco, posto ou
  quadra dentro das pedras; em `beach.test.ts`, ninguém nasce dentro delas.
- Ponta a ponta, `barcos.mjs` (novo, entra no CI): 30/30. Seis barcos na
  marina, três na colônia e dois da IA, todos boiando na vaga; o piso do
  píer acima da água e a rampa; desce a rampa e anda pelo píer; o aviso e o
  E para pilotar, com o painel de barco (sem gasolina, com casco) e o
  piloto sentado; S tira a lancha da vaga de ré; W e D levam para o mar;
  sai da marina para o sul sem encostar no píer; passa de 60 km/h e
  planeia; o casco segue a onda; a esteira fica em cima da onda (desvio
  médio de 3 cm), toda atrás da popa; na curva deita para dentro; ao largo
  o alerta some 2,5 vezes mais rápido; de frente para a praia encalha no
  raso sem subir na areia e de ré sai (9,7 m em 6,9 s); bate no píer, estraga
  o casco e não atravessa; sai no píer em terra firme; longe dele cai na
  água nadando e volta a bordo pelo E; no mar aberto não deixa sair; com o
  casco zerado afunda e o jogador fica no píer; os barcos da IA andam e
  boiam; a lancha afundada volta para a vaga; o bote da colônia anda com o
  piloto sentado atrás; o bote bate na pedra da ponta oeste (parou em
  x = −442, a pedra corta a água em −449) e o jogador também não a
  atravessa (topo da pedra a 9,8 m); o mapa com os barcos na legenda; sem
  erros no console. Fotos em `docs/imagens/v0240-*`.
- Regressão: no build final, `barcos.mjs` 30/30 e `smoke.mjs` 10/10; no
  build anterior (o mesmo, sem os barcos sumirem a 650 m), `praia.mjs` 15/15
  (com as pedras com colisão e os guarda-sóis tirados de dentro delas) e
  `sea.mjs` 12/12; antes, num build sem as pedras, `aviao.mjs` 17/17.
- Desempenho (medido aqui, v0.23.0 contra v0.24.0, a mesma máquina sem
  placa de vídeo; "antes do corte" é a v0.24.0 sem o sumir a 650 m):

  | | Baixo v0.23 | Baixo antes do corte | Baixo agora | Alto v0.23 | Alto antes do corte | Alto agora |
  |---|---|---|---|---|---|---|
  | Carregar até jogar | 33,5 s | 32,8 s | 31,6 s | 106,9 s | 110,2 s | 110,4 s |
  | Triângulos na cena (tudo) | 1,589 M | 1,599 M | 1,599 M | 2,389 M | 2,400 M | 2,400 M |
  | No começo (calçadão): na tela / chamadas | 0,81 M / 1 061 | 0,81 M / 1 143 | 0,80 M / 1 093 | 1,33 M / 2 539 | 1,33 M / 2 640 | 1,33 M / 2 566 |
  | Na areia, olhando o mar | 0,60 M / 865 | 0,59 M / 896 | 0,58 M / 858 | 0,75 M / 1 507 | 0,75 M / 1 610 | 0,75 M / 1 540 |
  | Na marina | 0,32 M / 493 | 0,33 M / 600 | 0,33 M / 600 | 0,50 M / 1 082 | 0,50 M / 1 287 | 0,50 M / 1 287 |
  | Na colônia | 0,48 M / 679 | 0,45 M / 773 | 0,48 M / 766 | 0,60 M / 1 349 | 0,60 M / 1 519 | 0,58 M / 1 442 |
  | Pilotando a lancha ao largo | | 0,40 M / 614 | 0,40 M / 586 | | 0,59 M / 1 334 | 0,59 M / 1 273 |

  A entrega soma 55 malhas e 10,6 mil triângulos (menos de 1% da cena). O
  que pesa são as chamadas de desenho: cada peça de barco é uma. Antes do
  corte, os barcos eram desenhados de qualquer lugar (82 chamadas a mais no
  começo no Baixo, 101 no Alto). Com o corte ficaram 32 a mais no Baixo e 27
  no Alto, que devem ser os barcos a menos de 650 m dali (a colônia fica a
  uns 440 m do começo). Perto da marina continuam 107 (Baixo) e 205 (Alto)
  chamadas a mais: são os onze barcos e o píer, que ali estão à vista. Para
  carregar, o Baixo ficou 1,9 s mais rápido e o Alto 3,5 s mais lento que a
  v0.23.0. A mesma versão medida duas vezes aqui varia cerca de 1 s, então a
  diferença do Alto pode ser real; a causa não foi separada. O FPS daqui
  (sem placa de vídeo) não serve de medida.

**Problemas achados (e corrigidos):**
- **Lancha quicando na areia como numa parede.** A areia era tratada como
  obstáculo duro. Agora o barco para na beira, encalhado, e uma batida
  rápida estraga só metade.
- **Encalhado não saía de ré.** O raspar no fundo olhava a proa (na areia)
  até dando ré. Agora, de ré, olha a popa.
- **Encalhado com o meio do casco no seco, nem a ré tirava.** A beira vai e
  vem com a onda; quando a água baixava, o meio do casco ficava na areia e o
  barco era segurado para qualquer lado. Agora o meio só segura indo para o
  mais raso. Apareceu no `barcos.mjs` (de ré andou só 3 m em 6 s) e virou
  teste de unidade.
- **Jogador "nadando" em pé no cais e no píer.** A natação usava a fundura
  do mar embaixo da estrutura. Agora, com o pé acima da água, fica seco;
  caindo dela, nada assim que o pé chega na água.
- **Quem voltava a bordo nadando e saía no píer continuava nadando** em
  cima do piso. Agora, posto acima da água, para de nadar.
- **Na colônia, o barco de pesca estava fundeado bem na frente de um
  bote:** saindo reto, o bote batia nele. Foi para o lado, e um teste
  confere o caminho livre de cada barco.
- **A colônia inteira estava dentro da pedra da ponta oeste.** A pedra é só
  desenho (sem colisão) e a conta da física dizia "água", então todos os
  testes passavam; só a foto mostrou. A colônia foi para x = −416, ao lado
  da pedra, as pedras ganharam colisão (jogador e barco) e um teste confere
  que nenhum barco fica dentro de pedra.
- **Rastro da lancha parecendo uma laje cinza.** A esteira era uma placa
  reta presa ao barco; a onda passava por cima e ela aparecia embaixo
  d'água. Agora acompanha a onda, e o `barcos.mjs` confere.
- **Barcos desenhados a qualquer distância.** A medição de desempenho
  mostrou 82 chamadas de desenho a mais no Baixo (101 no Alto) logo no
  começo, no calçadão, com a marina a mais de 1 km. Cada peça do barco era
  uma chamada, estivesse onde estivesse. Agora barco e esteira somem a mais
  de 650 m da câmera.

**Limites:**
- A batida é medida em dois pontos do casco (proa e centro): de lado, um
  barco pode encostar um pouco no píer ou em outro antes de bater. Barcos
  parados não são empurrados.
- Da água não dá para subir no píer (só voltando ao barco e saindo nele).
- O piloto do Garoupa fica escondido na cabine.
- Os barcos da IA fazem sempre a mesma volta e não desviam do jogador (a
  batida estraga os dois).
- Não há missões de barco ainda, nem a polícia de barco (a polícia aérea é
  a entrega depois do mapa mais vivo).

### Crimes na rua (v0.25.0, 05/12/2026)

Primeira parte do "mapa mais vivo" (pedidos da decisão 31), sem tirar o foco
do crime: a cidade passa a ter crime acontecendo sozinha, perto do jogador,
e ele escolhe se entra ou não.

**O que mudou para o jogador:**
- **Assalto na calçada.** De tempos em tempos (de dia, a cada 70 a 130 s;
  à noite, a cada 40 a 80 s), um trombadinha corre até um pedestre que
  está a 16 a 55 m do jogador, puxa a bolsa (a vítima leva um tranco e
  foge) e sai correndo. O ladrão é alguém que passava perto da vítima ou,
  sem ninguém ali, chega de outra calçada a 10 a 22 m dela. Aparece o aviso "Pega ladrão!" e um ponto
  laranja no minimapa segue o ladrão.
- **Às vezes vem um policial** (60% de dia, 35% à noite): ele aparece de
  patrulha a uns 20 a 30 m, vê o roubo e corre atrás. Se encosta no
  ladrão, ele fica rendido, agachado, e depois os dois vão embora andando
  ("A polícia pegou o ladrão").
- **O jogador escolhe.** Um soco (ou chute, tiro, carro) no ladrão em fuga
  faz ele largar a bolsa: R$ 40 a 180 ficam no chão para pegar, e o ladrão
  foge. Bater no ladrão que acabou de roubar não é crime; matá-lo ou
  atirar nele, é (como em qualquer pessoa). Bater na vítima, ou no ladrão
  antes de ele roubar, também é. Deixando para lá, o ladrão escapa.
- **Briga na calçada.** Dois pedestres (o segundo também pode chegar
  andando de outra calçada, a 6 a 12 m) se encaram e saem no soco ("Briga
  na calçada"); acaba quando um desiste e foge, machucado. Entrar na briga
  é agressão como qualquer outra.
- Só acontece com o jogador calmo: sem estrelas, na rua (não em loja ou
  casa), a pé ou devagar no carro, fora de cena da história, e um de cada
  vez. A briga acaba com o jogador a mais de 120 m, e o ladrão sem
  policial atrás escapa a 110 m dele.

**Como foi feito:**
- `city/streetRules.ts` (novo): as regras puras (sem motor gráfico):
  quando pode começar, o intervalo de dia e de noite, assalto ou briga, a
  escolha da vítima e do outro pela distância (ou só da vítima, quando
  ninguém está perto dela), o que o ladrão leva, a
  chance do policial, as fases do assalto (chegando, roubando, fugindo e
  o fim: preso, largou, escapou, morto, desistiu) e da briga (encarando,
  brigando, acabou), quando bater é crime e os avisos.
- `city/StreetEvents.ts` (novo): põe as regras para andar com as pessoas
  da cidade: sorteia, escolhe entre os pedestres andando na calçada, faz o
  policial (e o outro, quando ninguém está perto da vítima) aparecer num
  ponto da calçada do lado mais longe do jogador, mexe
  em cada um (correr até a vítima, puxar, fugir, perseguir, render, brigar,
  ir embora), larga o dinheiro no chão e tira todo mundo de cena no fim.
- `npc/People.ts`: o pedestre ganha o papel na rua (ladrão, vítima,
  brigão), brigar com outro pedestre (antes só brigava com o jogador),
  fugir de alguém por um tempo, levar tranco e ficar rendido. O ladrão não
  revida soco do jogador. O policial a pé corre atrás do ladrão.
- `city/CityLife.ts`: liga os acontecimentos; bater no ladrão em fuga não
  conta como crime; o ponto laranja vai para o minimapa (`ui/Ui.ts`).
- `core/Game.ts`: a API de testes (`street`, `streetStart`, `streetClear`,
  `streetAuto`, `punchAt`). Nos testes o sorteio fica desligado (para não
  mudar os outros testes), a não ser com `?rua=1`.

**Como foi verificado:**
- Tipos e unidade: `tsc` sem erros; 56 arquivos e 508 testes de unidade
  passaram. `street.test.ts` (novo, 15
  testes): só começa com o jogador calmo, na rua e devagar; à noite
  acontece mais e com mais assalto, e os intervalos ficam nos limites; de
  dia o policial vem mais; a vítima fica à vista do jogador (nem em cima,
  nem longe) e o outro perto dela; sem ninguém perto da vítima, escolhe só
  ela; o ladrão chega, puxa a bolsa e foge; acertado na fuga, larga a bolsa
  e bater nele não é crime; bater em quem ainda não roubou, na vítima ou em
  quem briga é crime; o policial encosta e prende, e o ladrão escapa longe
  do jogador, deixando o policial para trás ou depois de muito tempo;
  ladrão morto deixa o que roubou; antes de roubar, desiste; a briga
  começa, acaba quando um desiste, quem cai perde, e acaba sem vencedor se
  alguém sai, o jogador vai embora ou o tempo passa; avisos em português.
- Ponta a ponta, `rua.mjs` (novo, entra no CI): 26/26. Nos testes o sorteio
  fica desligado; assalto com policial: o ladrão chega correndo, puxa a
  bolsa e foge (Sprint, 7,5 m/s), a vítima leva o tranco, o aviso "Pega
  ladrão!", o policial corre atrás, o ponto no minimapa, o policial
  alcança e o ladrão fica agachado com ele a 1,3 m, o aviso da prisão, e o
  jogador sem alerta nem dinheiro; assalto sem policial: um soco no ladrão
  e ele larga a bolsa (aviso com o valor), bater nele não dá alerta, pegando
  a bolsa o dinheiro entra (R$ 500 para 642), e bater na vítima dá alerta;
  briga: começa, encaram e saem no soco (com aviso), os dois brigando de
  frente a 1,0 m, o ponto no minimapa, acaba com o perdedor (vida 23 contra 58)
  fugindo, sem alerta para o jogador; com o sorteio ligado, um crime começa
  sozinho e o próximo fica para depois (79 s); sem erros no console.
  Fotos em `docs/imagens/v0250-*`.
- Regressão: `moto.mjs` 21/21, com o teste corrigido (a moto parou na
  2ª tentativa); `smoke.mjs` 10/10, `city.mjs` 23/23 e `chase.mjs` 16/16
  (num build anterior aos últimos ajustes, que só mexem nos crimes de rua,
  desligados nesses testes; o CI roda todos de novo no build final).
- A briga também foi vista no perfil Alto (diagnóstico à parte e a foto
  da briga): os dois se encaram e saem no soco.
- Desempenho (medido aqui, v0.24.0 contra v0.25.0, a mesma máquina sem
  placa de vídeo):

  | | Baixo v0.24 | Baixo v0.25 | Alto v0.24 | Alto v0.25 |
  |---|---|---|---|---|
  | Carregar até jogar | 32,2 s | 34,1 s | 115,8 s | 111,1 s |
  | Triângulos na cena (tudo) | 1,599 M | 1,599 M | 2,400 M | 2,400 M |
  | No começo (calçadão): na tela / chamadas | 0,80 M / 1 079 | 0,80 M / 1 079 | 1,33 M / 2 566 | 1,33 M / 2 566 |
  | Na avenida, com gente andando | 1,06 M / 1 157 | 1,03 M / 1 149 | 1,45 M / 2 493 | 1,45 M / 2 493 |
  | Durante um assalto com policial | | 1,06 M / 1 237 | | 1,52 M / 2 805 |

  A entrega não traz modelo novo: usa os bonecos que já existiam (a cena
  tem as mesmas 1 878 malhas no Baixo e 2 514 no Alto). Fora de um crime,
  o desenho ficou igual. Durante o assalto havia 18 pessoas carregadas,
  contra 12 (Baixo) e 9 (Alto) na avenida pouco antes: entram o policial
  e quem chega de outra calçada, e também gente que nasceu nesse meio-tempo
  (a medida não separa). Cada boneco a mais custa algumas chamadas de
  desenho: foram 88 a mais no Baixo e 312 no Alto, onde os bonecos têm
  sombra. O tempo de carregar variou 1,9 s para mais no Baixo e 4,7 s para
  menos no Alto. Como não há nada novo para carregar, a diferença é a
  variação normal desta máquina. O FPS daqui (sem placa de vídeo) não serve
  de medida.

**Problemas achados (e corrigidos):**
- **No perfil Baixo, o assalto quase nunca começava.** Na rua são só 8
  pedestres, e eles nascem a 30 a 95 m do jogador: quase nunca havia dois
  perto um do outro (5 a 20 m) e perto o bastante do jogador. O `rua.mjs`
  tentou por 4 minutos sem conseguir. Agora basta a vítima: sem ninguém
  perto dela, o ladrão (ou o outro brigão) chega de outra calçada.
- **O policial não alcançava o ladrão.** A perseguição a pé reduzia a 3 m/s
  a 6 m do alvo, mais devagar que quem fugia (5 m/s), e nunca encostava.
  Agora, com o alvo correndo, o policial segue a 6,2 m/s até encostar.
- **Às vezes o policial não aparecia.** O ponto de partida era procurado
  só nas esquinas, e perto da vítima nem sempre havia uma. Agora é
  procurado ao longo das calçadas.
- **O ladrão "escapava" com o policial colado nele.** Escapar contava só a
  distância até o jogador (110 m). Com o policial atrás, agora escapa só a
  170 m do jogador ou deixando o policial 35 m para trás, e os dois não
  somem por estarem longe antes de 180 m.

- **O policial prendia o ladrão sem perseguição.** O policial e o ladrão
  que chegava de outra calçada vinham do mesmo lado (os dois do lado mais
  longe do jogador), e o ladrão fugia da vítima bem na direção dele. Agora o
  policial aparece do outro lado e o ladrão foge do policial.
- **A bolsa caía no pé do jogador:** o dinheiro entrava na hora e o aviso
  "largou a bolsa" era trocado pelo "+ R$" antes de aparecer. Agora a bolsa
  voa uns 2,5 m para longe de quem bateu, e o jogador vai buscá-la.
- **O perdedor da briga às vezes ficava parado:** a briga acabava no meio
  do tranco do último soco, e ele só fugia depois (ou nem fugia). Agora sai
  correndo do outro na hora.
- **No perfil Alto, a briga demorava muito para começar.** O segundo
  brigão andava até 1,5 m do outro e parava a até 0,3 m do alvo (1,8 m),
  mas a briga esperava os dois a 1,7 m: ficava 20 s parado antes de
  encarar. No Alto o jogo corre mais devagar nos testes, e a foto da briga
  esperou 15 minutos sem ver o primeiro soco. Agora encaram a até 2 m.
- **O teste da moto falhava às vezes no CI** (na v0.24.0, "toma a moto do
  piloto"). O teste punha o jogador 20 m à frente da moto em linha reta;
  numa rua curva ele ficava fora da faixa e a moto passava sem parar. Agora
  o teste o põe no caminho dela (`trafficAhead`, novo na API de testes),
  com rua bastante pela frente. Não era defeito do jogo.

**Limites:**
- O jogador nunca é a vítima, e ninguém se junta para ver a briga.
- Não vem ambulância para quem cai, e o policial não leva o ladrão para a
  delegacia: os dois vão embora andando e somem longe do jogador.
- O ladrão foge pelas calçadas, sem entrar em carro nem em beco.
- O policial que aparece é só de patrulha a pé; ver o jogador cometer
  crime ali dá estrela normalmente.

### Polícia aérea (v0.26.0, 05/12/2026)

O pedido "adiciona na lista mais pra frente a polícia aérea", que entrou na
fila depois dos pedidos da decisão 31: um helicóptero da polícia que entra
nas estrelas altas, com holofote à noite.

**O que mudou para o jogador:**
- **Com 3 estrelas, vem o helicóptero.** Aparece longe (420 m), atrás da
  câmera e alto, com o aviso "Helicóptero da polícia no ar" e um ícone no
  minimapa e no mapa grande (círculo piscando, com as pás girando). Chega
  voando a até uns 160 km/h, freando no fim, e passa a dar voltas em cima do
  jogador.
- **Voa acima de tudo.** Mede os prédios e o morro embaixo, à frente e em
  volta (12 m para cada lado) e passa pelo menos 18 m acima deles, nunca a
  menos de 36 m do chão. Quando sobe por cima dos prédios, fecha a volta
  (de 46 m até 18 m de raio) para ficar a uns 58 m do jogador em linha reta,
  dentro do alcance da pistola. Inclina o nariz acelerando e deita nas curvas.
- **De dia, a tripulação vê o jogador** a até 175 m sem nada no meio, e aí
  a polícia não perde o rastro (o alerta não baixa). Dentro de loja, casa ou
  banco, de cima ninguém vê.
- **À noite, procura com o holofote:** um facho de luz do farol até o chão
  e um círculo claro onde bate (no telhado, no carro ou no chão); nos
  perfis com as luzes da cidade de verdade, também uma luz que ilumina em
  volta. A tripulação só vê o jogador dentro do círculo, e o círculo anda a
  no máximo 15 m/s: quem corre (ou acelera o carro) sai do facho e some da
  vista até o círculo chegar de novo.
- **Com 4 estrelas, o atirador da porta abre fogo** ("O helicóptero abriu
  fogo!"), da porta do lado do jogador, a cada 1,3 a 2,4 s. Parado embaixo
  dele, mais ou menos um tiro em três acerta (9 de dano); longe ou correndo
  de carro, quase nunca.
- **Dá para derrubá-lo a tiros:** umas 15 balas (prédio no meio segura a
  bala). Com a vida baixa, solta fumaça; com a vida zerada, pega fogo, gira
  e cai, e explode no chão (quem estiver perto se fere). Aparece "Você
  derrubou o helicóptero da polícia!" e conta como matar um policial (o
  alerta sobe). O destroço fica pegando fogo e depois soltando fumaça; fica
  pelo menos 40 s e some com o jogador a mais de 120 m. 45 s depois, se o
  alerta ainda estiver em 3 ou mais, vem outro.
- **Com o alerta abaixo de 3, vai embora** ("O helicóptero foi embora"),
  subindo e se afastando do lado em que já está, e some a 650 m.
- **Som:** o rotor batendo (mais forte perto, com o lado certo no fone), o
  chiado da turbina e o rotor de cauda.

**Como foi feito:**
- `police/heliRules.ts` (novo): as regras puras (sem motor gráfico): quando
  entra e quando o atirador atira, onde aparece, a altura (acima do chão e
  com folga sobre os prédios), o voo (aceleração limitada, freia chegando,
  sobe e desce a até 8 m/s, nariz e inclinação), a volta em torno do jogador
  e o raio dela pela altura, para onde vai embora, o círculo do holofote, quando a
  tripulação vê, o intervalo e a mira do atirador, o dano das balas, a
  fumaça, a queda girando e os avisos.
- `police/heliModel.ts` (novo): o helicóptero em 3D, feito no jogo (sem
  arquivo de modelo): cabine com vidros, cauda, deriva, esquis, motor, rotor
  de 4 pás (e o disco borrado girando rápido), rotor de cauda, pintura branca
  e azul com faixa ciano, "POLÍCIA" na cauda, luzes de navegação, a luz
  vermelha piscando, o giroflex azul e vermelho embaixo e o farol do holofote.
- `police/PoliceHeli.ts` (novo): põe tudo para andar: aparece, voa, mede os
  prédios com raios para baixo, confere a vista (raios nos dois sentidos),
  o facho e o círculo, o atirador (pelo mesmo tiro dos outros), o corpo de
  colisão (cabine e cauda, que as balas acertam), a fumaça e o fogo, o som
  e o ícone.
- `police/Police.ts`: o que o helicóptero vê conta como a polícia vendo.
- `vehicles/carFx.ts`: a fumaça e o fogo dos carros também saem de outras
  coisas (o motor do helicóptero e o destroço).
- `audio/vehicleAudio.ts` e `audio/AmbientAudio.ts`: o som do rotor.
- `world/orla/cityLights.ts`: uma luz que anda (o holofote), no mesmo
  agrupamento das luzes da cidade, sem mudar os materiais.
- `city/CityLife.ts`, `ui/Ui.ts`, `ui/MapScreen.ts`: liga tudo, a bala no
  helicóptero, a explosão da queda e o ícone nos mapas.
- `core/Game.ts`: a API de testes (`heli`, `heliSpawn`, `heliClear`,
  `heliAuto`, `heliShoot`, `heliMarker`, `policeSeen`, `despawnPolice`).
  Nos testes, o helicóptero só vem quando o teste liga (ou com `?heli=1`).

**Como foi verificado:**
- Tipos e unidade: `tsc` sem erros; unidade 527/527 (57 arquivos). `heli.test.ts` (novo, 19
  testes): só a partir de 3 estrelas (atirador a partir de 4); aparece
  longe, atrás da câmera e alto; começa virado para o jogador; a altura
  acima do chão e dos prédios; chega freando sem passar da velocidade e
  para; acelera aos poucos; sobe e desce a no máximo 8 m/s; nariz e
  inclinação nas curvas, nivelado parado; virado para o jogador rodando
  devagar; dá voltas a uns 46 m sem se afastar; bem alto, fecha a volta e
  fica a menos de 62 m do jogador; vai embora do lado em que está; o círculo
  do holofote alcança quem está parado e perde quem corre a 30 m/s; quando
  vê (de dia, de noite só no facho, indo embora ou caindo não); quando o
  atirador atira, o intervalo e a mira (uns 30% parado embaixo, quase nada
  longe ou correndo de carro); cai com 15 balas; a fumaça; a queda girando
  até o chão; os avisos em português.
- Ponta a ponta, `heli.mjs` (novo, entra no CI): 25/25. Nos testes o
  helicóptero não vem sozinho, e com 2 estrelas não vem; com 3, entra a
  420 m e 89 m de altura, com aviso e ícone no minimapa; chega e passa a rodar;
  rodando, fica a até 46 m do jogador, de 36 a 41 m acima da areia, com o rotor girando;
  de dia vê o jogador e a polícia não perde o rastro (sem facho); com 4
  estrelas o atirador dá 15 tiros e acerta parte deles (6 no jogador), com
  aviso; à noite o facho acha o jogador; o jogador corre 35 m e sai da
  vista, e o facho vai atrás e acha de novo; 15 balas do jogador acertam
  (vida 100 a 0) e ele cai, com aviso, e o alerta sobe para 4; vira
  destroço no chão, sem ícone; sem alerta, vai embora, com aviso, e some
  longe; sem erros no console. O teste tira as viaturas e os policiais a
  pé de tempos em tempos (o jogador parado na areia seria preso antes) e
  só atira com a linha livre.
- Regressão no mesmo build: `chase` 16/16, `smoke` 10/10, `city` 23/23,
  `rua` 26/26 e `aviao` 17/17.
- Fotos no perfil Alto em `docs/imagens/v0260-*`.
- Desempenho (build de testes, aqui): o carregamento e a cidade não mudam,
  porque o helicóptero só é montado quando entra. Baixo: 30,8 s e 1.878
  malhas (v0.25.0: 34,1 s e 1.878); Alto: 98,7 s e 2.514 malhas (v0.25.0:
  111,1 s e 2.514); no início e na avenida, os mesmos números. Na areia, à
  noite, com o helicóptero rodando e o holofote aceso, contra a mesma cena
  logo depois sem ele: no Baixo, 22 malhas ativas, 0,01 M de triângulos e 13
  desenhos a mais (1.355 contra 1.342); no Alto, 11 malhas, 0,01 M de
  triângulos e 16 desenhos a mais (3.731 contra 3.715).

**Problemas achados (e corrigidos):**
- **O helicóptero subia sem parar** (196 m acima do chão). O raio que mede
  a altura dos prédios embaixo dele batia no próprio helicóptero: as peças
  do corpo de colisão não tinham o filtro de "veículo" (só o conjunto
  tinha), e o raio as contava como cenário. Cada medida achava o
  helicóptero mais alto, e ele subia mais 18 m. Agora cada peça leva o
  filtro, e o raio que bate nele procura de novo por baixo.
- **O atirador quase nunca acertava:** a mira espalhava 3,5 m a 58 m (uns
  1% de acerto). Agora espalha uns 1,2 m (um em três, parado embaixo).
- **As balas do jogador não acertavam o helicóptero** (0 em 25 tiros).
  Eram três coisas: (1) passando por cima dos prédios ele ficava a mais de
  75 m do jogador, fora do alcance da pistola, e agora fecha a volta
  quando está alto; (2) o corpo de colisão andava um quadro atrás do
  modelo (1 a 2 m, voando), e agora vai junto no mesmo quadro; (3) às vezes
  um prédio da avenida ficava no meio, o que está certo (o teste só atira
  com a linha livre).
- **Rodando, passava a uns 3 m acima de um prédio ao lado:** media só
  embaixo dele e à frente. Agora mede também em volta, a 12 m (o rotor tem
  5,3 m).
- **O teste `rua.mjs` falhou no CI da v0.25.0** (25/26): com o sorteio
  ligado, nenhum crime começou em 180 s, porque no CI o jogo anda devagar e
  não havia gente perto o bastante nas tentativas (a cada 6 s). O tempo do
  teste subiu para 8 min. Não era defeito do jogo (no teste local, 26/26).

**Limites:**
- Só um helicóptero de cada vez, e ele não pousa nem desce policiais de
  rapel.
- O helicóptero não bate em nada: voa sempre acima dos prédios, e a queda
  atravessa o que houver no caminho até o chão ou o teto embaixo dele.
- O destroço só some com o jogador a mais de 120 m; enquanto o jogador
  estiver perto do destroço, não vem outro helicóptero.
- No perfil Baixo (e em aparelho sem as luzes da cidade de verdade), o
  holofote é só o facho e o círculo claro, sem iluminar em volta.
- Ainda não há polícia de barco, nem helicóptero pilotável pelo jogador.
- A volta de outro helicóptero depois de 45 s não foi vista no teste de
  ponta a ponta (o teste não espera o destroço sumir); está no código.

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
- Ponta a ponta, `story2.mjs` (novo, entra no CI): 52/52 no CI de
  10/12/2026 (o capítulo 2 ficou pausado pelo online e fechou no mesmo
  envio dos capítulos 3 e 4, commit `cdeca57`). Com o capítulo 1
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
- Regressão no mesmo envio: `story` 68/68 (o fim do capítulo 1 agora
  anuncia o capítulo 2), `rua` 26/26, `abertura` 21/21; as 42 suítes de
  ponta a ponta do CI e os testes de unidade passaram.
- Fotos no perfil Alto em `docs/imagens/v0270-*`.
- Desempenho (perfil Alto, build de testes, aqui, medido em 10/12 já com
  os capítulos 3 e 4 no jogo): carregar 126,5 s, 2.737 malhas e 2,46 M de
  triângulos no total; no início, 623 malhas ativas, 1,36 M de triângulos e
  2.647 desenhos. No pátio do depósito, com os seis armados: 178 malhas
  ativas, 0,73 M de triângulos e 1.604 desenhos; no mesmo lugar, logo
  depois de desistir da missão: 177, 0,73 M e 1.625. Essa comparação não
  isola o custo da turma: quem sobra de uma missão só some quando sai da
  vista, e os armados ainda estavam ali.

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

### Online, fase 1: cidade com amigos (v0.28.0, 05/12/2026)

O pedido "da um pause ... e começa o online, a única coisa que vc vai fazer
agr é o online". O resto ficou pausado (o fechamento da v0.27.0, testes,
fotos e desempenho, saiu em 10/12, junto com os capítulos 3 e 4; ver a
seção do capítulo 2, acima). A fase 1 é a base de todo o online: sala, os outros
jogadores na cidade e o chat. O crime em grupo vem nas fases seguintes.

**O que mudou para o jogador:**
- **Menu Online** no título e na pausa: nome (2 a 16 letras, guardado no
  aparelho), **Criar sala** (código de 5 letras e números, sem os que se
  confundem) ou **Entrar** com o código de um amigo (maiúsculas,
  minúsculas, espaço e traço tanto faz). A tela mostra a lista da sala, cada
  um com a sua cor, e quem comanda a sala.
- **Até 8 por sala.** Cada um vê os outros na cidade:
  - a pé, com a roupa que cada um escolheu, andando, correndo, pulando,
    agachando, nadando, armado, mirando e caindo;
  - de carro e de moto (o mesmo modelo e a mesma cor; na moto, o corpo
    sentado com as mãos no guidão), de lancha, barco ou bote e de avião;
  - com o **nome em cima da cabeça**, na cor do jogador (some a 320 m), e um
    **ponto no minimapa** (preso na borda quando o outro está longe) e no
    mapa grande, com o nome.
- **Chat:** T abre, Enter manda, Esc fecha; no celular, o botão Chat.
  Enquanto o campo está aberto, as teclas vão só para o texto. As
  mensagens somem depois de 14 s e voltam com o chat aberto.
- **Avisos** de quem entra e sai. Quando quem criou a sala sai, ela passa
  para quem está nela há mais tempo.
- **A hora e o clima da sala** são os de quem a comanda; ao sair, o clima
  volta ao das configurações.
- **Cada um continua com o próprio jogo salvo.** Não dá para entrar no
  carro de outro jogador nem estragá-lo; o trânsito de cada jogo desvia dos
  carros dos outros jogadores.
- **Veículos parados:** os carros e motos estacionados, os barcos da
  marina e da colônia e os aviões do aeroporto são os mesmos em todos os
  jogos. Quando um amigo pega um deles, a cópia parada some do seu jogo
  (o carro sai da cidade; o barco e o avião voltam para a vaga depois,
  longe de você).
- **Selo no canto:** "Online", o código e quantos estão na sala.

**Como foi feito** (detalhes em `docs/design/online.md`):
- `net/protocol.ts` e `net/lobby.ts` (O1a): as mensagens, as conferências e
  as salas, puros (sem rede nem 3D). O servidor (`server/index.mjs`, Node +
  `ws`) usa esses dois arquivos direto, sem compilar.
- `net/interp.ts`: buffer dos últimos 24 estados de cada jogador,
  interpolação 200 ms atrás, relógio do servidor visto daqui.
- `net/OnlineClient.ts`: a conexão (acorda o servidor que dorme, se
  apresenta, cria ou entra, manda o estado 10 vezes por segundo e o chat).
- `net/RemotePlayers.ts`: os outros jogadores em 3D (corpo, carro, moto,
  barco, avião), usando os mesmos modelos do jogo.
- `net/Online.ts`: junta tudo e aplica a hora e o clima da sala.
- `ui/OnlineUi.ts`: a tela, o selo, o chat e os nomes em cima das cabeças.
- `core/Game.ts`: o estado deste jogador (`netState`), a hora e o clima da
  sala e a API de testes (`online`, `onlineStart`, `onlineSay`,
  `onlineLeave`, `onlineClose`, `netState`).
- `platform/input/Input.ts`: digitando num campo de texto, as teclas não
  movem o personagem.
- `vehicles/Vehicle.ts`, `city/CityLife.ts`: o carro de outro jogador não
  leva dano e entra nos obstáculos do trânsito.
- `sea/BoatSystem.ts` e `air/AircraftSystem.ts` (`take`), `core/Game.ts`
  (`claimLocal`): a cópia parada do veículo que um amigo pegou some.
- **Servidor no Render, plano gratuito** (`gco-rio-online`), criado em
  05/12/2026: `https://gco-rio-online.onrender.com`. O log de início mostra
  "GCO online: porta 10000, protocolo 1". Ele dorme sem ninguém jogando.

**Como foi verificado:**
- Tipos e unidade: `tsc` sem erros; unidade 566/566 (60 arquivos).
  `online.test.ts` (O1a, 16 testes): nomes, chat e códigos limpos; estado
  conferido (números no lugar, dentro do mundo); limite de mensagens;
  origens; salas (criar, entrar, cheia, vagas e cores, dono passando
  adiante, sala vazia some). `onlineClient.test.ts` (novo, 10 testes, com o
  `Lobby` de verdade e uma conexão falsa): ângulo pelo caminho mais curto;
  interpolação e teleporte longo pulando direto; troca de veículo; buffer
  (repetido, fora de ordem, antes e depois); relógio do servidor; endereço
  de `/saude`; criar, entrar, ver o outro, chat e sair com o dono passando
  adiante; erros (nome curto, código impossível, sala que não existe,
  conexão que cai); sair da sala e não mandar estado fora dela; acordar o
  servidor antes de conectar.
- Ponta a ponta, `online.mjs` (novo, entra no CI): 39/39 na quarta rodada.
  Sobe o servidor de verdade numa porta local e abre dois jogos (Ana e
  Beto), cada um com o próprio jogo salvo. Confere: o servidor de pé e
  recusando outro site (403); Ana cria a sala pelo menu da pausa (código de
  5 letras) e Beto entra digitando o código em minúsculas e com traço; a
  lista, o selo "Online … 2/8" e o aviso de quem entrou; um vê o outro no
  lugar certo, com o nome em cima da cabeça; andando, a posição acompanha
  (no máximo 0,5 m de diferença andando, 0,2 m parado); carro (mesmo
  modelo e lugar, corpo escondido, Beto não consegue entrar, o carro some
  quando ela sai); moto (corpo sentado a 0,2 m do banco, animação de
  pilotar); carro estacionado (o mesmo parado some do jogo do Beto); lancha
  (chegou em 2,2 s, visível de perto, a lancha parada da mesma vaga some do
  jogo do Beto) e avião (chegou em 1,6 s, o parado some); chat (T, Enter;
  digitando o personagem não anda; HTML aparece como texto); hora e clima
  da sala (no teste, o dado chegou ao Beto em 2,8 s e foi aplicado em 9,4
  s, com os dois jogos lentos pela placa de vídeo simulada; o jogo confere
  a cada 1 s); quem não comanda não muda a hora; sair da sala; quem
  comanda fecha e a sala passa adiante; código que não existe; servidor
  caindo; e, num terceiro jogo (Caio), o caminho pelo menu inicial (Online,
  Criar sala, Jogar). Sem erros no console nos três.
- O servidor do Render: o log de início diz que ele subiu. Daqui não deu
  para conectar nele (a rede deste ambiente não deixa sair para esse
  endereço), então a conexão de verdade pela internet ainda não foi testada
  por mim; o teste de ponta a ponta usa o mesmo servidor numa porta local.

**Problemas achados (e corrigidos):**
- **O clima voltava ao das configurações sem motivo:** o jogo fazia isso a
  cada mudança da conexão (acordando o servidor, conectando), mesmo sem ter
  entrado numa sala. Agora só quando sai de uma sala.
- **Pelo menu inicial, o "Jogar" podia ficar apagado:** criando a sala
  antes de os gráficos ficarem prontos, o botão só acendia com outra
  mudança na sala. Agora a tela se atualiza quando o jogo fica pronto (o
  teste passa por esse caminho).
- **A documentação falava em demora de 120 a 180 ms** do Brasil até o
  servidor, sem medir. Trocado por "ainda não foi medida".
- **O teste de ponta a ponta falhou em 5 de 34 na primeira rodada:** a
  lancha, o avião e a hora da sala. Nenhum erro no console. Ao ir para a
  marina e o aeroporto, o jogo de teste carrega a região nova, e com a
  placa de vídeo simulada fica parado vários segundos; o teste esperava 1,5
  s fixos. O teste agora espera o estado chegar (até 60 s) e anota quanto
  levou, leva o Beto para perto para ver o modelo visível, e espera os dois
  jogos voltarem a rodar liso antes de testar a hora.
- **Dois veículos um dentro do outro:** a foto da lancha mostrou a lancha
  da Ana e, no mesmo lugar, a lancha parada do jogo do Beto (os parados são
  os mesmos nos dois jogos). Agora a cópia parada some quando um amigo pega
  o veículo (carro, moto, barco ou avião); o teste confere os três casos.
- **Texto com gênero:** a lista dizia "dono da sala: a hora e o clima são
  os dele". Trocado por "comanda a sala (a hora e o clima vêm daqui)".

**Limites:**
- Sem tiro nem soco entre jogadores; polícia, pedestres, trânsito e
  missões são de cada um (as estrelas de um não aparecem para o outro).
- Conexão que cai não volta sozinha: é preciso entrar de novo pelo menu.
- O servidor gratuito dorme sem ninguém e é um só, nos EUA; a demora do
  Brasil não foi medida. A primeira entrada pode levar até 1 minuto.
- Os veículos dos outros são desenhados mais simples: o carro não mostra
  amassado nem fogo, e o avião vem sempre com a pintura padrão.
- A mais de 450 m, o corpo do outro não é desenhado (o ponto no mapa
  continua).
- Se o amigo pegou um veículo parado antes de você entrar na sala, a cópia
  parada continua no seu jogo.

### Passe visual no mapa todo (v0.29.0, 05/12/2026)

O pedido: o proprietário mandou um vídeo curto ("How? 8 steps", feito por
IA) que monta um beco em camadas (forma, cor, sujeira, acabamento, luz e
neblina) e pediu "em todo o mapa, quero que vc se baseie nesse pra
aumentar a qualidade no mapa todo". O online (fases 2 a 4) ficou pausado
para isto. Detalhes de cada camada em `docs/design/passe-visual.md`.

**O que mudou para o jogador:**
- **Sujeira em tudo** (G1): paredes com manchas, umidade no rodapé que
  acompanha a ladeira, escorrido de cada andar e rachaduras finas de perto;
  asfalto com tons, remendos, óleo e rachaduras; calçada, laje e telhado
  com limo e ferrugem. Vale para a cidade, os bairros, as comunidades, o
  aeroporto e o posto.
- **Coisas de rua** (G2): lixeira, monte de sacos de lixo e bueiro junto
  aos postes com calçada; ar-condicionado e cano de descida nos prédios,
  nos sobrados do Centro Antigo e nos escritórios do Cais Velho.
- **Luz que se vê** (G3): halo em volta de cada lâmpada e facho em cone
  até o chão (forte com chuva ou chão molhado), em todos os 642 postes.
- **Bruma da noite:** névoa leve alaranjada à noite; as luzes de longe se
  apagam nela.
- **Janelas:** à noite, uma em cada três janelas acesas tem luz azulada de
  TV (antes uma em cada cinco).
- **Cor por bairro:** Cais Velho frio, Distrito Industrial apagado, Centro
  Antigo quente.

**Como foi feito:**
- `render/grimeMaterials.ts`: um efeito no material (plugin de shader) que
  suja a partir da posição no mundo, sem textura nova para baixar. A altura
  do chão vem de um mapa do relevo do mapa inteiro (uma célula a cada
  10 m), guardado numa textura pequena.
- `world/orla/clutter.ts` (puro): onde vão a lixeira, os sacos e o bueiro
  de cada poste. As peças são instâncias finas em pedaços de 150 a 160 m e
  só são desenhadas de perto (de 110 a 320 m, conforme a peça).
- `render/lightGlows.ts`: halos e fachos são um desenho só para o mapa
  inteiro; os de longe e todos de dia são jogados para fora da tela no
  próprio shader.
- `render/grading.ts`: a cor de cada bairro muda devagar conforme a câmera
  anda.
- API de testes: `grime(false)` e `glows(false)` tiram o efeito, para fotos
  de antes e depois no mesmo lugar; `photo`; `onToast` (os testes recebem
  cada aviso na hora em que sai).
- `tests/e2e/visual-screens.mjs`: fotos sempre nos mesmos 14 pontos e
  horas (dia, noite, chuva e favela), com e sem o efeito.

**Como foi verificado:**
- Tipos e unidade: `tsc` sem erros; unidade 586/586 (64 arquivos). Novos:
  - `grime.test.ts` (4): o mapa do relevo cobre a área nas duas pontas,
    acerta a altura e a inclinação, e vai do aeroporto ao Centro Antigo;
  - `clutter.test.ts` (5): o mesmo sorteio dá o mesmo resultado; nada no
    acostamento; bueiro no asfalto e lixeira na calçada; um poste não muda
    o vizinho;
  - `lightGlows.test.ts` (6): forma do halo e do facho, facho inclinado,
    poste sem facho e distâncias por perfil;
  - `grading.test.ts` (5): cor padrão na orla, tom do bairro, passagem aos
    poucos na borda e áreas iguais às dos bairros.
- Fotos de antes e depois nos mesmos pontos (placa de vídeo simulada,
  1280×720). Elas mostraram dois problemas, corrigidos (abaixo).
- Desempenho no perfil Baixo (o do celular), na mesma máquina, antes e
  depois:
  - até a tela de título: de 8,9 a 9,8 s antes, 9,8 s depois;
  - até a cidade pronta: de 31 a 34 s antes, 36 s depois (as pessoas, que
    carregam com o jogo já aberto, levam de 2 a 5 s a mais);
  - triângulos: de 2 a 4% a mais; chamadas de desenho: 2% a mais (1121 →
    1144 na avenida à noite);
  - tempo de quadro: o mesmo (dentro da variação entre rodadas);
  - perfil Médio: de 1 a 3% mais triângulos, carregamento igual dentro da
    variação.
- CI, primeira rodada com o passe visual: dos 35 testes de ponta a ponta,
  29 passaram, 4 falharam e 2 ainda rodavam quando estas notas foram
  escritas. As 4 falhas (história, crimes na rua, online e facções) foram
  de tempo de espera (abaixo), não de imagem nem de erro no console.

**Problemas achados (e corrigidos):**
- **Rachadura de parede virava rabisco preto** de longe (foto da rua
  comercial e da favela): agora é mais fina, mais rara e só aparece a
  menos de 12 a 40 m.
- **O mapa do relevo levava 1 s para montar** no perfil Baixo (215 mil
  pontos). Com uma célula a cada 10 m (antes 6 m), leva 0,27 s.
- **Parecia faltar o halo** de um poste na foto da chuva: conferido de
  perto, o halo estava lá; na chuva ele vira névoa clara (o brilho embaixo
  do poste dobra: de 36 para 72).
- **Testes de ponta a ponta lentos no CI** (a placa de vídeo simulada roda
  o jogo bem mais devagar): o teste dos barcos, do online, das facções, da
  perseguição, da história e dos crimes na rua esperavam pouco tempo de
  relógio. Agora esperam mais e dizem o que faltou quando falham. A
  história esperava o menu da pausa sem conferir se ele estava aberto;
  agora confere e aperta Esc de novo se for preciso.
- **Avisos perdidos nos testes:** os testes liam o aviso na tela, e dois
  avisos no mesmo quadro (CI lento) apagavam o primeiro. Agora os testes
  recebem cada aviso direto do jogo.

**Limites:**
- A sujeira é desenhada pelo shader, não pintada à mão: o escorrido cai da
  linha de cada andar, não da janela nem da calha.
- Halo e facho não iluminam nada; quem ilumina o chão são as luzes dos
  postes (Médio para cima) ou o brilho pintado no chão (Baixo).
- O facho atravessa o chão em ladeira forte.
- As coisas de rua não reagem: a lixeira não cai com batida.
- Só três bairros têm cor própria.
- O ar-condicionado dos prédios com varanda quase não aparece nas fotos.

### Online, fase 2: tiro entre jogadores (v0.30.0, 05/12/2026)

O pedido "já fez o online?" e "quando terminar o on-line pode dar o pause
total": terminar as fases do online, uma de cada vez. A fase 2 põe o crime
entre os próprios jogadores: tiro, soco e atropelamento.

**O que mudou para o jogador:**
- **Tiro e soco valem nos amigos,** com o mesmo dano das pessoas da cidade
  (a cabeça vale 3×, a pistola perde força longe, parede no meio segura a
  bala). A ajuda de mira do controle e do celular também puxa para eles.
- **A vida cai no jogo de quem levou:** o colete segura parte, a tela fica
  vermelha, sai sangue, e quem chega a zero vai para o hospital.
- **Atropelar:** o carro ou a moto de um amigo que passa por cima de quem
  está a pé machuca (acima de 7 m/s, derruba).
- **Barra de vida** embaixo do nome de cada amigo a pé.
- **Quem derrubou quem:** a sala inteira recebe o aviso ("Ana derrubou Beto
  a tiro", "Você derrubou Beto no soco", "Beto caiu"), e a tela Online
  mostra os abates e as quedas de cada um naquela sala.
- **Ligar e desligar:** começa ligado; quem comanda a sala desliga ou liga
  na tela Online, e todos recebem o aviso. Desligado, as balas passam pelos
  amigos e o carro não machuca.

**Como foi feito** (detalhes em `docs/design/online.md`):
- `net/pvp.ts` (novo, puro, o servidor roda direto): golpe válido (sala com
  o tiro ligado, os dois a pé e de pé, até 95 m para a pistola e 7 m para o
  soco), dano até o máximo da arma (102 e 14), 8 golpes por segundo,
  crédito por derrubar só com golpe nos últimos 10 s, atropelamento (carro
  ou moto a até 30 m), caixa do carro e texto do aviso.
- `net/protocol.ts`: protocolo 2 (`golpe`, `atropelado`, `caiu`, `pvp` do
  jogo; `golpe`, `abate`, `regras` do servidor; abates e quedas na lista).
- `net/lobby.ts`: confere o golpe e repassa só para quem levou; quem caiu
  só cai de novo depois de um estado de pé; o placar da sala.
- `net/RemotePlayers.ts`: o corpo de cada amigo vira alvo (`RemoteTarget`,
  cápsula no `CombatSystem`) a pé, de pé, com o tiro ligado e a até 160 m.
- `net/Online.ts`: manda o golpe, aplica o que chega, confere o
  atropelamento pelo caminho do carro do amigo desde o quadro anterior e
  guarda quem acertou antes de aplicar o dano.
- `city/CityLife.ts` (`friendHurt`, `footing`), `core/Game.ts` (API de
  testes `onlinePvp`, `onlineShoot`, `onlinePunch`), `ui/OnlineUi.ts` (barra
  de vida, placar, botão de ligar e desligar).

**Como foi verificado:**
- Tipos e unidade: `tsc` sem erros; `pvp.test.ts` (novo) com as regras, as
  salas e o tempo do crédito; `online.test.ts` e `onlineClient.test.ts`
  com o placar e o cliente no PvP.
- Ponta a ponta, `online.mjs` (parte 9b): 13 de 13 verificações do PvP passaram: o corpo do amigo vira alvo, o tiro tira a vida no jogo de quem levou (100 → 66), quem acertou fica guardado, a barra embaixo do nome cai, o soco tira 14 (66 → 52), quem derrubou quem e o placar, caído deixa de ser alvo, a volta do hospital com a vida cheia, o atropelamento e o crédito para o carro, o dono desliga o tiro e, desligado, a bala passa sem machucar. Na rodada com a parte 9c (v0.31.0), a suíte inteira passou: 57 de 57.

**Problemas achados (e corrigidos):**
- **O soco não acertava no teste:** o servidor ainda tinha a Ana a 8 m (o
  teste teleportou e socou na mesma hora), mais que os 7 m do soco. O teste
  agora leva a Ana para perto e espera o Beto ver a Ana lá antes do soco.
- **Derrubar não dava crédito** ("Beto caiu" em vez de "Você derrubou Beto
  a tiro", e o mesmo no atropelamento): o dano derrubava e o aviso de queda
  saía dentro do próprio dano, antes de o jogo guardar quem acertou. Agora
  quem acertou é guardado antes de aplicar o dano.
- **Um teste de unidade não conferia nada** (`toBeUndefined` sem os
  parênteses). Trocado por uma conferência de verdade.

**Limites:**
- Só a pé contra a pé; explosões não machucam os amigos; o servidor não
  confere parede no meio (um jogo alterado acertaria através de paredes).
- Policiais e bandidos de um jogo não atiram nos amigos, e derrubar um
  amigo não dá estrelas.

### Online, fase 3: polícia online (v0.31.0, 05/12/2026)

As estrelas de cada um aparecem para a sala inteira: quem está sendo caçado
pela polícia fica marcado para os amigos, que podem ajudar ou ficar longe.

**O que mudou para o jogador:**
- **Estrelas embaixo do nome** (★ a ★★★★★), em cima da cabeça de quem tem
  a polícia atrás.
- **Sirene no mapa:** no minimapa e no mapa grande, o ponto do amigo
  procurado ganha um anel que pisca em vermelho e azul, mais rápido com
  mais estrelas. No mapa grande, as estrelas vão ao lado do nome.
- **Lista da sala** (tela Online): as estrelas de cada um, as suas também.
- **Avisos para a sala:** "A polícia está atrás de Ana (2 estrelas)",
  "Ana agora tem 4 estrelas", "Ana despistou a polícia" e "A polícia pegou
  Ana". Quem cai no hospital tem o aviso da queda (fase 2), não da polícia.

**Como foi feito** (detalhes em `docs/design/online.md`):
- `net/protocol.ts`: as estrelas vão no estado de cada jogador (`e`, 0 a
  5, 10 vezes por segundo) e "pego pela polícia" num bit novo de `f`
  (`busted`). O servidor só limpa e repassa; o protocolo continua o 2.
- `net/heat.ts` (novo, puro): o texto de cada aviso, as estrelas para o
  nome, a cor da sirene e o `HeatWatch`, que acompanha as estrelas de cada
  amigo (a primeira amostra não avisa; quem foi pego com estrelas conta
  como pego quando elas zeram na saída da delegacia).
- `net/interp.ts`: as estrelas passam pela interpolação.
- `net/Online.ts`: confere as estrelas a cada quadro do servidor, avisa a
  sala e põe as estrelas no mapa e na lista.
- `core/Game.ts`: manda as próprias estrelas e o bit de pego; a API de
  testes mostra as estrelas de cada amigo e os pontos do mapa.
- `ui/OnlineUi.ts`, `ui/Ui.ts`, `ui/MapScreen.ts`, `ui/ui.css`: estrelas
  no nome e na lista, anel de sirene no minimapa e no mapa grande.

**Como foi verificado:**
- Tipos e unidade: `tsc` sem erros; `heat.test.ts` (novo, 7 testes): os
  avisos, as estrelas no nome, a sirene piscando mais rápido com mais
  estrelas, o `HeatWatch` (primeira amostra, pego, caído, cada um com o
  seu, quem sai) e o protocolo (estrelas e o bit de pego passando pelo
  servidor e pela interpolação).
- Ponta a ponta, `online.mjs` (parte 9c): 5 de 5 verificações passaram: as 3 estrelas chegam no jogo do amigo com aviso; ★★★ embaixo do nome, no mapa e na lista dos dois lados; a subida para 4 estrelas; o "despistou" apagando as estrelas do nome e do mapa; e a polícia pegando a Ana com aviso para a sala. A suíte inteira passou: 57 de 57 (b41).

**Limites:**
- A polícia continua sendo de cada um: as estrelas só são mostradas. A
  polícia do seu jogo não persegue o amigo procurado, e ajudar um amigo
  procurado não dá estrelas.

### Online, fase 4: carona (v0.32.0, 06/12/2026)

Dá para pegar carona no carro de um amigo: quem dirige continua dirigindo e
quem vai de carona anda junto pela cidade.

**O que mudou para o jogador:**
- **Pegar carona:** a pé, perto do carro parado (ou quase) de um amigo,
  aparece "Pegar carona com Ana"; E (no celular, Usar) sobe. Cabem três de
  carona.
- **Ir junto:** a câmera fica atrás do carro (gira com o mouse ou o dedo);
  o mapa, o minimapa e o carregamento dos bairros seguem o carro.
- **Descer:** E desce do lado do passageiro, com o carro devagar (rápido,
  o aviso pede para o amigo parar). Se quem dirige sai do carro ou da sala,
  quem vai de carona desce junto, com aviso.
- **Avisos:** "Beto pegou carona com você", "Beto desceu do seu carro" (os
  outros veem "Beto pegou carona com Ana"). A lista da sala mostra "de
  carona com Ana".
- **De carona ninguém leva tiro de amigo nem é atropelado,** como quem
  está dentro de um veículo.

**Como foi feito** (detalhes em `docs/design/online.md`):
- `net/ride.ts` (novo, puro): pode subir (carro, perto, devagar, lugar
  livre), a carona vale (o carro está a até 40 m de onde quem vai de
  carona diz estar) e o `RideWatch`, que acompanha quem subiu e desceu e
  escreve os avisos.
- `net/protocol.ts` e `net/interp.ts`: o número de quem dirige vai no
  estado de quem vai de carona (`c`). O servidor só limpa (inteiro
  positivo); o protocolo continua o 2.
- `net/pvp.ts`: o servidor recusa tiro de e em quem vai de carona, e
  atropelamento de quem vai de carona.
- `net/RemotePlayers.ts`: esconde o corpo, o nome e o alvo de quem vai de
  carona (só se a carona vale).
- `net/Online.ts`: o carro de cada amigo, a oferta de carona, subir,
  descer e os avisos.
- `core/Game.ts`: a oferta "Pegar carona com X" no sistema de interação;
  de carona, o jogador segue o carro do amigo a cada passo da física, a
  câmera de carro, o som do motor, descer com E e descer à força quando o
  carro some; a API de testes (`onlineRide`, `onlineRideExit`).
- `ui/OnlineUi.ts`: "de carona com X" na lista da sala.

**Como foi verificado:**
- Tipos e unidade: `tsc` sem erros; `ride.test.ts` (novo, 5 testes): pode
  subir (sem carro, moto, longe, rápido, cheio), a carona vale, os avisos
  do `RideWatch` e o protocolo (o número passa pelo servidor e pela
  interpolação; tiro e atropelamento recusados).
- Ponta a ponta, `online.mjs` (parte 9d): 7 de 7. Perto do carro parado da Ana, o Beto vê "Pegar carona com Ana"; E sobe e a Ana recebe o aviso; no jogo da Ana, o Beto vai dentro do carro (corpo e nome escondidos, fora da mira) e as duas listas mostram a carona; o tiro da Ana não acerta o Beto de carona; a Ana anda 35 m e o Beto vai junto (jogador a 0,0 m do carro, câmera a 6,7 m); E desce a 1,6 m do carro, com aviso para a Ana; a Ana sai do carro e o Beto desce junto, com aviso. A suíte inteira rodou junto com a fase 5: 67 de 68 (a que falhou é do assalto, na seção da v0.33.0).
- Achado no caminho (no teste, não no jogo): no atropelamento do PvP, o Beto tentava sair do carro a 15 m/s; o jogo recusa ("Diminua a velocidade para sair do carro") e o Beto ficava dirigindo um carro que andava sozinho até parar, então no 9d não podia pegar carona. O teste agora freia com S (o Espaço é o freio de mão) e confere que o Beto desceu.

**Limites:**
- Só no carro: moto, barco e avião do amigo não.
- De carona não dá para atirar de dentro do carro.
- Quem vai de carona vê o carro com o atraso da rede; numa batida, o carro
  pode dar um pulo.
- Dois pedindo carona ao mesmo tempo no último lugar podem subir os dois.

### Online, fase 5: assalto em grupo (v0.33.0, 06/12/2026)

Assaltar com amigos da sala por perto divide o dinheiro entre todos, e a
polícia vai atrás de todos.

**O que mudou para o jogador:**
- **A turma:** quem assalta uma loja, um banco, uma lotérica, uma loja de
  tiro ou um ambulante (a mira no atendente, como sempre) com amigos a até
  60 m divide o dinheiro com eles. Conta quem está a pé e quem espera num
  veículo (o carro da fuga); quem está caído ou preso não conta.
- **Direto na carteira:** partes iguais, em dezenas de reais; quem assaltou
  fica com a dele mais o que sobra da conta. Sozinho, o dinheiro cai no
  balcão, como antes.
- **A polícia vai atrás de todos:** cada amigo da turma ganha as estrelas do
  assalto no próprio jogo.
- **Avisos:** para quem assaltou ("Assalto em grupo com Beto: R$ 1.000
  divididos por 2. Sua parte: R$ 500"), para a turma ("Ana assaltou
  Lotérica Sorte Grande com você. Sua parte: R$ 500. A polícia está atrás
  de você também") e para quem não estava ("Ana e Beto assaltaram Lotérica
  Sorte Grande").

**Como foi feito** (detalhes em `docs/design/online.md`):
- `net/heist.ts` (novo, puro, usado também pelo servidor): o tipo do
  lugar, o máximo de cada um (o maior valor que o caixa entrega), a conta
  da divisão, a turma (no jogo e no servidor) e os avisos.
- `net/protocol.ts`: protocolo 3, com `assalto` (jogo → servidor: lugar,
  tipo, valor, turma) e `divisao` (servidor → sala).
- `net/lobby.ts`: o servidor corta o valor no máximo do lugar, confere cada
  amigo (na sala, de pé, a até 90 m no último estado) e aceita um assalto
  em grupo a cada 10 s por jogador; sem turma, a resposta vai só para quem
  assaltou, com o dinheiro todo.
- `net/OnlineClient.ts` e `net/Online.ts`: manda o assalto, aplica a
  divisão (carteira, estrelas, aviso) e, sem resposta em 6 s ou saindo da
  sala, dá o dinheiro todo para quem assaltou.
- `city/Commerce.ts`: o fim do assalto foi separado (`finishRobbery`); com
  a turma, o dinheiro não cai no balcão. `debugRob` termina um assalto na
  hora (testes). `city/CityLife.ts` e `core/Game.ts` ligam as partes; a API
  de testes ganhou `robNow` e a última divisão em `online().heist`.

**Como foi verificado:**
- Tipos e unidade: `tsc` sem erros; `heist.test.ts` (novo, 8 testes): o
  máximo de cada lugar cobre o que o caixa entrega, a divisão (a soma
  fecha, quem assaltou nunca fica com menos), a turma (perto, no carro,
  longe, caído, preso), os avisos, a mensagem conferida e o servidor
  (divide e avisa a sala, corta o valor, um a cada 10 s, sem turma só quem
  assaltou fica sabendo, caído não divide). 618 testes no total.
- Ponta a ponta, `online.mjs` (parte 9e): 3 de 3. Com o Beto a 25 m, a Ana assalta o Dogão do Calçadão (R$ 130): a divisão chega aos dois (Ana R$ 70, Beto R$ 60, direto na carteira) e a polícia vai atrás dos dois (2 estrelas em cada jogo), cada um com o aviso da sua parte; com o Beto a 300 m, a Ana assalta a Moda Areia Fina sozinha: sem divisão, o dinheiro (R$ 300) cai no balcão e ninguém ganha na carteira. A suíte inteira, junto com a carona, deu 67 de 68 na primeira rodada; a que falhou era o caso sozinho, corrigido como abaixo, e a parte 9e rodou de novo: 3 de 3.
- Achado no caminho: no caso sozinho, o atalho de teste `robNow` não achava lugar (o único com atendente perto tinha acabado de ser assaltado e fechou); passou a pegar o aberto mais perto com atendente. Ao fazer isso apareceu um erro no fim do assalto: um lugar sem ponto de balcão quebrava a conta de onde o dinheiro cai. Agora cai no meio do lugar.
- Depois do envio (06/12/2026):
  - O servidor do Render não subiu na primeira tentativa da v0.33.0 (a instância não abriu a porta em 15 minutos, sem nenhuma mensagem; o Render voltou para a versão anterior). Aqui o mesmo código sobe na hora. No envio seguinte subiu normalmente, com o protocolo 3 (conferido nos registros do Render).
  - O teste de interface do CI quebrou uma vez na abertura em vídeo: a abertura acabava (e tirava o vídeo da página) entre a espera e a leitura. O teste passou a ler o vídeo no mesmo instante em que o vê tocando; rodou aqui: 23 de 23.
  - O chat do CI: o diagnóstico mostrou a causa direta. A mensagem não chega porque a conexão da Ana cai logo depois da parte do avião ("A conexão com o servidor caiu"), com o servidor de pé. Não foi o jogo travado: com o JavaScript da página parado 50 s e o outro jogador mandando 10 posições por segundo, a conexão continuou (conferido aqui). Para a próxima rodada mostrar quem fechou, o servidor agora registra toda conexão que fecha, com o código e o motivo quando foi ele (sem resposta ao ping, lotado ou mensagens demais). E quem está mandando mensagem conta como vivo, mesmo que a resposta ao ping atrase. Conferido aqui: uma conexão que não responde nem manda nada cai em 39 s, com o motivo no registro; uma que não responde ao ping mas manda o estado continua ligada.

**Limites:**
- O assalto é decidido no jogo de quem assalta; o servidor confere o valor,
  a distância e o tempo entre assaltos, não o assalto em si.
- A polícia de cada um vem atrás no próprio jogo: as viaturas da Ana não
  perseguem o Beto.
- Só assaltos de loja e balcão dividem; assalto de rua e missões continuam
  de cada um.

### Avião no celular: Subir e Descer (v0.33.1, 06/12/2026)

Pedido do proprietário: "tenho dificuldade em subir o avião para o alto no
celular".

**A causa (conferida numa simulação dos 4 aviões):** no celular, com o
avião no chão, o analógico para cima só acelerava. O nariz nunca levantava,
e o avião corria a pista sem decolar (nenhum dos 4 saiu do chão em 90 s).
No ar, segurar para cima empinava o nariz até 57° e o avião perdia a
sustentação.

**O que mudou para o jogador:**
- **Botões Subir e Descer** dentro do avião, no lugar de Correr e Atirar
  (que já não aparecem em veículo). Somem fora do avião.
- **Subir** (segurando): mais motor e nariz para cima. Na pista, acelera e,
  com velocidade, levanta o nariz e decola sozinho; no ar, sobe sem perder
  a sustentação: o nariz para num ângulo de subida (~17°) e, se a
  velocidade cair perto da de estol, desce um pouco para recuperar.
- **Descer** (segurando): menos motor e nariz para baixo.
- **O analógico para cima** agora faz o mesmo que Subir (no chão também
  levanta o nariz).
- Teclado e controle não mudaram.

**Como foi feito:**
- `air/flight.ts`: `assist` na entrada de voo (a ajuda do celular). Só
  muda o comando para cima; o comando para baixo é o de sempre.
- `platform/input/Input.ts`: ações `climb` e `dive`; o toque liga a ajuda
  quando está subindo.
- `ui/TouchControls.ts`, `ui/Ui.ts`, `ui/ui.css`: os dois botões, que
  aparecem só no avião; tela de Controles e README atualizados.

**Verificação:**
- Unidade: 7 testes novos em `flight.test.ts` (os 4 aviões, da pista parada
  segurando Subir, decolam e passam de 150 m em 75 s sem estolar e sem
  perder altura; sem a ajuda o mesmo comando estola; devagar no ar, o nariz
  desce para ganhar velocidade; a ajuda não muda o comando para baixo).
  625 testes no total, tsc limpo.
- Ponta a ponta, `aviaocel.mjs` (novo, celular deitado emulado, toque de
  verdade): 8 de 8. A pé os botões não aparecem; no jatinho aparecem Subir
  e Descer sem cobrir os outros, dentro da tela e com 57 px; segurando
  Subir, o jatinho decola (66 m/s, 17 m) e sobe a 153 m sem estolar e sem
  perder altura (menor velocidade no ar 53,2 m/s, estol 52); Descer leva o
  nariz de 0,30 a −0,28; fora do avião os botões somem; sem erros no
  console. Entrou no CI.

**Limites:**
- Conferido no celular emulado, não no aparelho do proprietário.
- A ajuda vale para o toque; no teclado e no controle o piloto ainda pode
  estolar, como antes.

### Capítulo 3: Centro Antigo (v0.34.0, 09/12/2026)

O capítulo 3 do roteiro aprovado ("Centro Antigo"): o protagonista
descobre onde dorme o dinheiro do Vando (com a Contadora, no cofre do Banco
Maré Alta) e monta o próprio golpe, em missões de preparo, até o assalto
ao banco. O texto completo (personagens, missões, escolhas e as diferenças
em relação ao roteiro) está em `docs/design/historia.md`.

**O que mudou para o jogador:**
- **O capítulo 3 abre quando o capítulo 2 termina.** A faixa do fim do
  capítulo 2 anuncia o capítulo 3, e a Dona Zélia passa a ter missão.
- **11. A Contadora (Dona Zélia, R$ 700):** esperar na frente da Lotérica
  Trevo da Sorte, no Centro Antigo. O sedã cinza da Contadora sai pelas
  ruas de verdade, no ritmo do trânsito, até a Padaria Aurora (uns 2,4 km,
  uns 4 minutos). **Seguir** (passo novo): o objetivo avisa "chegue mais
  perto" quando o jogador fica para trás e "perto demais: afaste-se"
  quando cola. Falha a mais de 120 m ("perdeu de vista"), colado a menos de
  16 m por 5 s ("viu você na cola") ou se o carro parar no caminho
  ("percebeu você"). Na padaria, chegar a pé rente à parede e "Ouvir a
  conversa" da Contadora com o Seu Abílio.
- **12. A planta (Cação, R$ 1.200):** na frente do Banco Maré Alta, na
  avenida da praia, o sedã preto do gerente Otávio sai para o Jardim do
  Alto. Alcançar (a até 9 m por 2 s) antes de ele chegar em casa: ele freia,
  pula do carro e foge a pé (alerta 2). Pegar a pasta no banco do sedã,
  despistar e levar a planta ao **Dedé Fechadura**, a pé, na calçada da
  Lanchonete Matriz. O Dedé vira contato (losango e bate-papo).
- **13. Carro-forte (Dedé, R$ 2.000):** quatro vigilantes armados no pátio
  da Logística Maré Alta (Distrito Industrial). Derrubá-los, pegar os
  uniformes no contêiner perto do portão e subir no **carro-forte** (modelo
  novo, o **Forte**: 6,1 m, 5,6 t, caixa blindada, tração nas quatro rodas;
  só aparece em missão). O rastreador chama a polícia (alerta 2); levar à
  porteira do Sítio do Durval sem polícia atrás.
- **14. A equipe (Dedé, R$ 300):** duas escolhas: quem vai junto (o Cação;
  o Russo, dos do Cais, só com o acordo do Moreira no capítulo 2; ou
  ninguém) e o jeito (**silencioso** ou **na marra**). Chamar quem vai
  junto (o Cação no Pé na Areia, o Russo no píer da Lagoa) e abrir a planta
  na mesa da varanda: o plano muda com as escolhas.
- **15. Maré Alta (Dedé, R$ 15.000):**
  - **Em silêncio:** pegar o carro-forte no sítio, de uniforme, e parar na
    frente do banco; entrar **só de madrugada, entre 0h e 5h** (passo com
    horário: fora dele o objetivo avisa "só das 0h às 5h"; a rede do sítio
    passa 8 horas); **ficar de vigia** (passo novo) do lado do Dedé, atrás
    do balcão, por 40 s (sair de perto pausa o relógio); pegar os malotes
    (alarme silencioso, alerta 2) e levar ao sítio sem polícia atrás.
  - **Na marra:** o Dedé entra primeiro, como cliente, e o carro-forte da
    fuga fica na porta; render o caixa com a pistola; segurar o banco 30 s
    com a polícia em peso (alerta 4); pegar os malotes e fugir no
    carro-forte até o sítio sem polícia atrás.
  - **Nos dois:** encontrar o Dedé na varanda: a partilha, o aviso de que o
    Vando vai saber e de que o Brandão vai querer a parte dele, e um avião
    pequeno na direção do aeroporto. Fim do capítulo 3, com a faixa
    anunciando o capítulo 4 (ainda sendo escrito).
- **Assuntos novos nos bate-papos** (Zélia, Cação, Vando e Dedé).

**Como foi feito:**
- `traffic/Traffic.ts`: carro da história com destino (`drive`): sai da
  vaga, vai pelo caminho mais curto da rede de ruas, freia e para no
  destino ou a pedido (`haltDrive`); longe do jogador não some. O caminho
  das viaturas e o do destino usam a mesma função. `warpDrive` (só para
  testes) põe o carro na faixa uns 40 m antes do destino.
- `story/missions.ts`: os passos **seguir** (longe demais, perto demais por
  N s ou o carro parado falham) e **ficar** (conta dentro do raio, pausa
  fora), o `ir` com horário, e `go` e `halt` de carro.
- `story/Story.ts`: liga tudo (chegou, parou, freando), passa a hora do
  relógio às missões, o aviso de um passo "interagir" num carro acompanha o
  carro, e o carro sem rua para sair avisa no console.
- `story/chapter3.ts` (novo): o capítulo inteiro em dados: as cinco
  missões, as falas, as escolhas, os assuntos novos, o Dedé, as turmas
  (conversa na padaria, gerente fugindo, vigilantes, Dedé no sítio e no
  cofre) e os lugares (pela fileira dos lugares, porque há dois Banco Maré
  Alta, e pelos nomes de lote).
- `story/book.ts`: o capítulo 3 na lista, o Dedé nos contatos, as faixas.
- `vehicles/specs.ts`: o carro-forte (só em missão, fora do trânsito).
- `core/Game.ts`: na API de testes, `storyWarpDrive`, a velocidade e o
  estado de cada carro da história e a fileira em `places()`.

**Como foi verificado:**
- Tipos e unidade: `tsc` sem erros; 647 testes em 70 arquivos.
  `chapter3.test.ts` (novo, 13 testes): os dados, os assuntos do Dedé
  conversados de verdade, os assuntos novos, os lugares no mapa (cada lote
  existe uma vez; a fileira 0 do Banco Maré Alta é a da avenida da praia),
  o carro-forte, a ordem das missões e cada missão do começo ao fim, com os
  dois jeitos do Maré Alta; o fim fala do Vando, do Brandão e do
  aeroporto. `traffic-drive.test.ts`: as duas rotas do capítulo (lotérica
  → padaria e banco → Jardim do Alto) chegam a menos de 30 m do destino
  pelas ruas, por um caminho mais longo que a linha reta, em menos de
  300 s de jogo; o `warpDrive` põe o carro perto do destino e ele chega
  freando.
- Ponta a ponta, em três partes, cada uma num job do CI (commit `cdeca57`,
  10/12/2026): `story3` 40/40 (A Contadora, A planta, Carro-forte e A
  equipe), `story3b` 17/17 (o Maré Alta em silêncio, de madrugada) e
  `story3c` 11/11 (o Maré Alta na marra, de dia).
- Regressão no mesmo envio: as outras 33 suítes de ponta a ponta do CI
  passaram (entre elas `story` 68/68, `story2` 52/52, `abertura` 21/21,
  `online` 68/68, `rua` 26/26, `oeste` 15/15 e `regiao` 17/17).
- Fotos no perfil Alto em `docs/imagens/v0340-*`, conferidas uma a uma.
  Duas foram refeitas: a câmera da padaria ficava dentro da copa de uma
  árvore da calçada, a do carro-forte atrás do letreiro do portão.
- Desempenho (perfil Alto, build de testes, aqui, medido em 10/12 já com o
  capítulo 4 no jogo): carregar 146,2 s, 2.737 malhas e 2,46 M de triângulos
  no total. Seguindo o sedã da Contadora pelas ruas: 205 malhas ativas, 0,84
  M de triângulos e 2.142 desenhos (no início do jogo são 2.647).
  No pátio do carro-forte, com os quatro vigilantes: 189 malhas, 0,71 M e
  1.733 desenhos; logo depois de desistir da missão, 203, 0,72 M e 1.778.
  Como no capítulo 2, a medida sem a missão ainda tem as pessoas dela (só
  somem fora da vista), e a do sedã sem a missão (286, 1,08 M e 2.370) é de
  outro ponto de vista (a câmera parada, não atrás do carro); nenhuma das
  duas isola o custo da missão.

**Problemas achados (e corrigidos):**
- **O teste de ponta a ponta não pode seguir os 2,4 km.** No CI, cada
  segundo de jogo leva 30 a 50 s de relógio: seguir o sedã até o fim
  levaria horas. O teste segue de verdade por 12 s de jogo a 45 m (e confere
  os avisos de longe e de perto) e depois usa o atalho de teste
  (`storyWarpDrive`) para pôr o carro perto do destino. O caminho inteiro
  é conferido no teste de unidade, com a rede de ruas de verdade.
- **Carro da história sem rua ficava parado em silêncio.** O caminho do
  carro procura a faixa mais perto na mesma altura (até 2,2 m). No teste de
  unidade, com o destino na altura do mar (a Vila Aurora fica no alto), o
  carro não achava rua e o passo ficaria parado para sempre, sem aviso. No
  jogo o destino já usa a altura do chão; mesmo assim, o carro sem rua
  agora avisa no console (os testes pegam).
- **Falhas do primeiro CI do capítulo 3** (envio da v0.34.0): o
  carro-forte parado na frente do banco afundava no asfalto e o "E" sumia
  (correção nos carros na v0.35.0, veja lá); três conferências do teste
  pediam coisa diferente do jogo e foram ajustadas: o sedã da Contadora
  pode começar a rota se afastando da padaria (o caminho pelas ruas não é
  a linha reta), o gerente que foge conta como "fora" da turma no mesmo
  instante (o teste agora procura quem está fugindo) e o "Pegar a pasta"
  fica a até 2,2 m do centro do sedã (o teste chegava a 2,6 m). O teste
  também passou a escrever a situação do jogador (passo, alerta, foco,
  posição e o carro) em cada falha.
- **Palavras com gênero** no texto ("pronto" e outras) para o protagonista
  provisório. O texto foi reescrito, e o teste de gênero passou a olhar
  também os objetivos.

**Limites:**
- Os uniformes não mudam a roupa do protagonista (ficam nas falas e no
  objetivo).
- O teste de ponta a ponta não segue os 2,4 km inteiros (veja acima).
- O capítulo 4 ("A serra e o aeroporto") ainda estava sendo escrito (saiu
  na v0.35.0, abaixo).

### Capítulo 4: A serra e o aeroporto (v0.35.0, 09/12/2026)

O capítulo 4 do roteiro aprovado ("A serra e o aeroporto"), o último da
história: com o golpe do Maré Alta vazado, o Vando e o Inspetor Brandão
querem os malotes, e a saída é pelo ar, com a piloto Lia Guedes e o
bimotor Garça. Cinco missões, com o final com escolha. O texto completo
(personagens, missões, escolhas e as diferenças em relação ao roteiro) está
em `docs/design/historia.md`.

**O que mudou para o jogador:**
- **O capítulo 4 abre quando o capítulo 3 termina.** A faixa do fim do
  capítulo 3 anuncia o 4, e o Dedé passa a primeira missão.
- **16. A piloto (Dedé, R$ 800):** entrar no Aeroporto Internacional Baía
  Serena pelo portão de serviço, expulsar os três cobradores do Vando que
  estão em cima da Lia, na frente do hangar 2, e falar com ela. Com
  R$ 5.000 ou mais no bolso, dá para pagar a dívida dela na hora. A Lia
  vira contato (losango e bate-papo).
- **17. Transferência (Dona Zélia, R$ 3.000):** o Dedé foi preso (some da
  calçada da lanchonete). A viatura que leva ele (um sedã com as faixas e o
  giroflex da polícia) sai da Delegacia Central pelas ruas; alcançar,
  derrubar os dois policiais da escolta (alerta 3), "Soltar o Dedé",
  despistar e encontrar ele no sítio.
- **18. Cerco (Cação, R$ 2.500):** cinco Tubarões armados reviram o Sítio
  do Durval. Derrubar o cerco, pegar os malotes debaixo do assoalho, jogar
  na caminhonete velha do sítio (alerta 2) e levar ao Dedé.
- **19. A serra (Dedé, R$ 4.000):** a blitz do Brandão na descida da serra,
  duas viaturas atravessadas na Via Expressa Serra-Mar; os policiais abrem
  fogo (alerta 3). Furar a blitz, despistar e levar os malotes à Lia.
- **20. O voo (Lia, R$ 40.000):** a escolha final:
  - **Sumir:** pilotar o Garça, decolar e voar para o mar aberto ao sul do
    aeroporto (pelo menos 80 m acima do chão ou do mar).
  - **Dividir:** decolar, passar por cima do quiosque da Dona Zélia (a Lia
    joga a mochila) e voar para o mar na frente da orla.
  - **Ficar:** a Lia vai embora no Garça; derrubar os quatro seguranças da
    Borracharia do Zeca, encarar o Vando (nova escolha) e sentar na cadeira
    dele. O Vando vai embora de vez.
  - A faixa do fim do capítulo encerra a história; a cidade continua aberta.
- **Assuntos novos nos bate-papos** (Lia, Zélia, Cação, Dedé e Vando).
- **Moreira (capítulo 2):** a camisa de flanela agora é vermelha. A cor
  antiga, um tijolo claro, parecia pele numa camisa justa: de longe ele
  parecia sem camisa.

**Como foi feito:**
- `story/missions.ts`: o passo **voar** (pilotando o avião da missão, passar
  perto do alvo a uma altura mínima; se o avião cai ou some, falha), os
  contatos fora do lugar durante a missão (`away`, o Dedé preso), os que vão
  embora de vez (`gone`, a Lia e o Vando), a viatura (`police`), o avião da
  missão (`plane`) e as turmas que abrem fogo quando o passo começa (`fire`,
  a blitz).
- `story/Story.ts`: liga tudo; o avião da missão é o que está parado na
  vaga (não cria outro).
- `air/AircraftSystem.ts` e `core/Game.ts`: se o Garça da vaga foi largado
  longe ou caiu, ele volta inteiro para a vaga quando a missão precisa dele
  (`bringHome`); só não volta se um amigo do online estiver pilotando.
- `police/Police.ts`: a pintura da polícia num carro da história.
- `world/regiao/bairros.ts`: os prédios públicos (delegacias, hospitais e
  presídio) têm nome de lote, para as missões apontarem para eles.
- `story/chapter4.ts` (novo): o capítulo inteiro em dados.
- `story/book.ts`: o capítulo 4 na lista, a Lia nos contatos, as faixas.

**Como foi verificado:**
- Tipos e unidade: `tsc` sem erros; 670 testes em 71 arquivos (4 novos
  para as cercas na ladeira; 2 para o concreto dos pátios: a malha do chão
  e o concreto de 2,5 a 20 cm acima dela em todos os pátios).
  `chapter4.test.ts` (novo): os dados, as escolhas, os assuntos novos, os
  lugares no mapa e cada missão do começo ao fim, com os três finais;
  `missions.test.ts`: o passo voar, `away`, `gone` e `fire`.
- Ponta a ponta, em quatro partes, cada uma num job do CI (commit `cdeca57`,
  10/12/2026): `story4` 22/22 (A piloto e Transferência), `story4b` 21/21
  (Cerco e A serra), `story4c` 14/14 (o voo, finais "sumir" e "dividir") e
  `story4d` 11/11 (o final "ficar"). Depois das correções do Vando, dos
  pátios e do degrau (achadas nas fotos), rodados de novo aqui na versão
  corrigida: o final "ficar" 11/11 (agora conferindo o Vando em cena),
  `regiao` 17/17 e `oeste` 15/15; o CI do envio final roda tudo de novo.
- Regressão no mesmo envio: as outras 33 suítes de ponta a ponta do CI
  passaram (entre elas `story` 68/68, `story2` 52/52, `story3` 40/40,
  `online` 68/68, `aviao` 17/17, `heli` 25/25 e `chase` 16/16).
- Fotos no perfil Alto em `docs/imagens/v0350-*`, conferidas uma a uma.
  Refeitas: a da blitz (a caminhonete vinha pela contramão) e a do Vando
  (ele tinha fugido; ver os achados abaixo).
- Desempenho (perfil Alto, build de testes, aqui, 10/12): carregar 138,4 s,
  2.737 malhas e 2,46 M de triângulos no total. No hangar 2, com a Lia, os
  três cobradores e o Garça: 87 malhas ativas, 0,62 M de triângulos e 1.297
  desenhos. Na blitz da serra, de dentro da caminhonete a 26 m: 331 malhas,
  0,96 M e 1.927 desenhos; logo depois de desistir da missão, 246, 0,86 M e
  1.790. A diferença (85 malhas, 0,1 M de triângulos e 137 desenhos) é o que
  a missão põe na estrada, as duas viaturas. As pessoas da missão continuam
  na medida sem ela (só somem fora da vista), então o custo delas não
  aparece nessas comparações. A primeira medida do hangar saiu sem a missão
  em cena: o script de medida teleportava para um ponto antigo e a missão
  não passava do primeiro passo; agora ele segue o caminho do teste de
  ponta a ponta e para com erro se a missão não andar.

**Problemas achados (e corrigidos):**
- **Missão 20 impossível com o Garça largado longe.** Se o jogador tinha
  pegado o Garça antes e deixado em outro lugar (ou derrubado), a missão
  não achava avião na vaga. Agora ele volta inteiro para a vaga; o teste de
  ponta a ponta confere isso.
- **Avião batendo em prédio no teste do "dividir".** A primeira perna do
  voo, a 100 m, raspava nos prédios da orla; subiu para 140 m.
- **Moreira parecia sem camisa** (veja acima).
- **Carro estacionado afundando no asfalto (todos os carros).** Um carro
  que ninguém dirige volta a ser "estacionado" (corpo cinemático, mais leve
  para a física) quando fica lento. A conta olhava só a velocidade para a
  frente: no balanço da suspensão, logo depois de o jogador descer, o carro
  estacionava ainda com um resto de velocidade para baixo, e um corpo
  cinemático segue andando com a velocidade que tem, atravessando o chão.
  No CI, o carro-forte do capítulo 3 parado na frente do banco foi parar a
  3 m debaixo do asfalto, longe demais para o "E" (as partes 3b e 3c
  falhavam). Agora o carro só estaciona com a velocidade toda (de lado,
  para baixo e de giro) quase zero, e a velocidade é zerada quando
  estaciona. Uma sonda no mesmo lugar: antes, o carro-forte descia de
  0,13 m para −3,15 m em 50 s; depois, fica em 0,2 m por 45 s, estacionado
  e parado.
- **Testes que pediam coisa diferente do jogo.** A Dona Zélia não passa
  missão com alerta (o teste agora despista antes); o "E" de um carro da
  história é a até 2,2 m do centro do carro, e o teste chegava a 2,6 m pelos
  eixos do mundo (agora chega dos dois lados do carro, a 1,9 m, girado com
  ele); o Dedé solto sai andando pelos becos assim que o passo de despistar
  começa (o teste confere que ele existe, vivo, e se afasta); a lista de
  contatos do começo já tem o Dedé e a Lia (só passam missão depois).
- **Falhas do primeiro CI do capítulo 4** (envio da v0.35.0):
  - **O gerente da "A planta" (capítulo 3) era atropelado pelo próprio
    sedã.** Ele aparecia ao lado do carro ainda freando, a 0,7 m, de
    dentro da lataria. Agora quem desce de um carro da história espera o
    carro parar e sai pela porta do motorista, girado com o carro (no
    teste, o gerente foge a 21 m do sedã).
  - **Parede invisível nas cercas da ladeira.** No cerco do Sítio do
    Durval, os cinco homens do Vando paravam a 16 m e não atiravam em 40 s
    de jogo. Uma sonda mediu a linha de visão de cada um até o jogador em
    quatro alturas (1,2 m a 2,2 m): todas barradas a menos de 1,6 m do
    jogador, onde só há uma cerca de 1,25 m. A colisão de cada lado da
    cerca era uma caixa só, do ponto mais baixo do chão até 1,25 m acima
    do mais alto; ali o chão sobe 1,35 m ao longo da cerca, e a caixa
    chegava a 2,6 m do chão do lado de baixo. Agora a colisão vem em
    trechos que acompanham o chão (`fenceRuns`, com teste de unidade):
    um trecho fecha quando o chão dele varia mais de 15 cm. O mesmo vale
    para a cerca de grade dos galpões (2,2 m).
  - **Quem atira procurava só o peito.** Com o peito atrás de uma mureta
    ou de um capô e a cabeça de fora, o jogador ficava invisível. Agora,
    com o peito coberto, procuram os ombros (1,45 m) e miram ali. Vale
    para polícia, facções e os homens da história.
  - **A carcaça de um carro que explodiu não escorrega mais** (efeito da
    correção do carro estacionado): no teste de dano, o carro novo da
    seção 7 nascia em cima da carcaça da seção 4 e pegava fogo. O teste
    agora procura um trecho livre da rua.
  - **A mureta do meio da Via Expressa Serra-Mar.** O teste levava a
    caminhonete para o eixo da via, em cima da mureta: ela era jogada para
    o alto e pegava fogo. Agora o teste a deixa na faixa da direita.
  - Conferências do teste que pediam coisa diferente do jogo: com a
    polícia atrás, o objetivo diz "Despiste a polícia antes da entrega" (o
    portão de serviço só aparece depois); o Dedé do hangar só aparece com
    o jogador por perto (o teste ia do portão direto para a conversa); o
    avião da história sai da lista da missão quando ela acaba (o teste
    agora procura o avião na lista geral); depois do capítulo 3 sobra o
    capítulo 4 ("A piloto"), e não mais nada.
- **Achados nas fotos** (o que o teste não via):
  - **O Vando fugia antes da conversa final.** A foto da cena mostrava só
    o jogador e a parede do fundo da borracharia. Uma sonda achou o Vando a
    15 m, no estado "fugir", e a conversa sem ninguém em cena (parceiro
    vazio, sem câmera de cinema): o barulho dos tiros e das mortes dos
    seguranças assustava quem estava perto, e ele era gente "parada" da
    história como qualquer pedestre. Agora quem espera o jogador numa missão
    (turma "parado") não foge do barulho em volta; se for ele a apanhar,
    reage como antes. A conferência da conversa no teste aceitava até a
    narração sem o Vando; agora pede o Vando de parceiro, a câmera de cinema
    e ele no lugar (não fugiu).
  - **A terra aparecia por cima do piso da borracharia.** O concreto dos
    pátios da zona industrial era um plano só, com a inclinação do bairro;
    perto da rua o relevo fica plano na altura dela. Medindo os 18 pátios
    (galpões, fábricas, depósitos e a borracharia), o chão ficava de 1,5 m
    abaixo a 0,7 m acima do concreto; nem um plano ajustado ao chão serve
    (sobra até 1,5 m). Agora o concreto é uma malha de até 2 m que acompanha
    o chão, 15 cm acima dele. "O chão" é a malha do relevo (vértices a cada
    10 m), que é o que se vê e o que a física usa; entre os vértices ela não
    coincide com o relevo calculado. Com 10 cm, onde a malha dobra, o concreto
    passava até 2,5 cm por baixo dela; com 15 cm fica de 2,5 a 20 cm acima. Um
    teste de unidade confere isso a cada 50 cm em todos os pátios.
  - **Degrau de 1,6 m no meio da borracharia.** A sonda achou o relevo
    pulando de 4,9 m para 6,4 m em 25 cm: ali se encontram as faixas planas
    de duas ruas (a da indústria e a da usina) em alturas diferentes, e valia
    só a da rua "mais por dentro". Medindo o mapa todo (a cada 3 m, perto das
    ruas), eram 248 pontos com salto de mais de 0,5 m em 25 cm; na indústria,
    a borracharia (1,6 m) e mais três pátios (0,7 m). Agora, no acostamento
    de duas ruas, as duas alturas se misturam, com peso que vai a zero na
    borda da faixa de cada uma; no asfalto e na calçada continua valendo a
    rua. Os três pátios caíram para 3 cm. Sobra um canto: onde as duas faixas
    terminam no mesmo ponto, a mistura muda depressa (1,3 m em 25 cm junto da
    borracharia), e no mapa todo os pontos caíram só de 248 para 228. Os
    outros 228 não foram investigados um a um: parte fica em encosta muito
    íngreme ou na beira da areia, que podem não ser esse caso. Fica nos
    limites.
  - Câmeras das fotos: a da padaria ficava dentro da copa de uma árvore da
    calçada, a do carro-forte atrás do letreiro do portão.
- **Falhas do CI do envio das fotos** (commit `be37ee4`):
  - **Ninguém a pé atirava em quem estava de carro.** Na blitz da serra
    (`story4b`), os tiros não acertaram em 90 s de relógio. Aqui o teste
    passava, mas uma sonda no cenário da blitz mostrou os quatro policiais
    com raiva, a 15–21 m, e zero tiros: com o jogador no carro, a linha de
    visão vai até o meio do carro e bate na lataria uns 0,8 m antes, o que
    contava como "não vê". Valia para polícia a pé, facções e gente da
    história. Agora bater no carro do jogador conta como ver (o tiro acerta
    a lataria). As passadas de antes tiveram a lataria baixada por outra
    coisa (provavelmente as viaturas encostando; não foi medido). O teste
    agora espera por tempo de jogo (no CI, 90 s de relógio eram uns 3 a 5 s
    de jogo) e confere que os policiais da blitz atiraram. Parado mais de
    uns 10 s de jogo, as viaturas prendem o jogador (visto na sonda: "desce
    do carro com a mão na cabeça" e o advogado de R$ 400): por isso o
    limite é de 20 s de jogo.
  - **O voo terminava em cima da areia** (`story4c`). O "voe para o mar
    aberto" vale a 320 m de um ponto no mar, e o ponto ficava a 230 m da
    costa (z = -300; a costa ali fica em z ≈ -70): chegando pelo lado da
    terra, o voo acabava sobre a praia, em (-2615, -68). O teste de unidade
    só conferia o centro. Os pontos do "sumir" e do "dividir" foram para
    z = -450, e o teste agora confere o círculo inteiro (com os pontos
    antigos ele acusa 36 pontos em terra).
- **Falha do CI do envio seguinte** (commit `d2e067d`): na perseguição
  (`chase`), a prisão a pé não aconteceu. O alerta zerou sozinho, sem
  prisão: por uns 23 s de jogo, nenhuma viatura nem policial viu o jogador.
  **A causa não foi encontrada.** Aqui, 5 rodadas no mesmo build passaram;
  2 delas tinham um atraso entre pôr a viatura e ligar o alerta, que era a
  primeira suspeita e não se confirmou (a viatura para a 7 m do jogador). A
  mudança daquele envio só vale para quem está dentro de um carro. As 14
  rodadas do CI antes dela passaram, mas nelas esse trecho levou até
  4 min 56 s, com 4 min de limite só para a espera. O teste agora espera
  por tempo de jogo (até 40 s; a prisão leva uns 10 s) e, se falhar, mostra
  onde a viatura estava a cada 2 s de jogo. O que conta como passar não
  mudou: tem que prender.
- **Falha do CI do envio do teste da perseguição** (commit `d245055`, que
  só mudou o teste da perseguição): nas comunidades dos morros (`morros`),
  logo depois de descer do carro na Estrada do Guindaste, o tempo de jogo
  parou de andar: uma espera de 1 s de jogo não terminou em 4 min. **A causa
  não foi encontrada.** O código do jogo era o mesmo do envio anterior, em
  que esse teste passou, e ele passou nas 14 rodadas do CI antes dessa. O
  teste agora, se o tempo de jogo parar, mostra o estado do jogo (pausado ou
  não, aba escondida, se o navegador ainda desenha quadros e onde está o
  jogador). A outra falha da mesma rodada (`oeste`) foi da máquina do CI: a
  instalação do navegador não achou um pacote de fontes do sistema.

**Limites:**
- A escolha de pagar a dívida da Lia e a do Vando no final "ficar" ficam
  gravadas, mas por enquanto só mudam as falas.
- Relevo: no canto onde as faixas planas de duas ruas em alturas diferentes
  terminam juntas, o relevo ainda sobe de uma vez (até ~1,3 m em 25 cm, junto
  da borracharia). A malha do chão (10 m) suaviza o que se vê; tirar de vez
  pede rever a conta do relevo perto das ruas (deixar o acostamento um pouco
  menos plano), o que mexe no mapa todo.
- No final "dividir", a mochila não cai de verdade: a Lia fala que jogou.
- O teste de ponta a ponta usa atalhos de teste para o táxi do avião até a
  cabeceira e para levar carros até o destino; o voo em si é pilotado pelo
  teste (um piloto automático com as mesmas teclas do jogador).

### Assalto ao jogador (v0.36.0, 10/12/2026)

Segunda parte do "mapa mais vivo" (decisão 31), sem sair do crime: o jogador
passa a poder ser a vítima de um assalto na rua.

- **Regras puras** (`src/city/streetRules.ts`, `HOLDUP` e `holdupStep`):
  quando pode acontecer (a pé, devagar, com R$ 50 ou mais, no máximo uma vez
  a cada 5 min; 8% dos acontecimentos de rua de dia e 22% à noite), quanto
  ele pede (R$ 80 a 300, nunca mais do que o jogador tem) e as fases:
  chegando, ameaçando, atirando, levou (fugindo com o dinheiro), largou,
  escapou, desistiu e morto. Sem a abordagem liberada, o sorteio dos
  acontecimentos de rua é o mesmo de antes (teste de unidade confere).
- **Legítima defesa:** com a arma apontada para o jogador (já sacada a uns
  7 m, ameaçando ou atirando), bater, atirar e matar não é crime. Vale ainda
  por 1,5 s depois que a ameaça acaba. **Por que a folga:** na primeira
  rodada do teste de ponta a ponta, dois tiros no peito (34 cada) deixaram o
  assaltante abaixo da metade da vida e ele fugiu; o tiro seguinte, que já
  estava saindo, contava como crime e dava alerta. Passada a folga, atirar
  nele fugindo é crime como em qualquer pessoa. Fugindo com o dinheiro, vale
  a regra do ladrão da v0.25.0: ferir não é crime, matar é.
- **No jogo** (`StreetEvents`, `People`, `CityLife`): um pedestre perto, de
  roupa de rua (`canMug`: moda de rua, casual, esporte ou estudante), vira o
  assaltante. Sem ninguém assim por perto, chega um a mais, de moda de rua,
  vindo de uma calçada a 12 a 24 m. Na primeira foto quem assaltou foi uma
  senhora de vestido e descalça, que não combina com a cena. O assaltante anda até o
  jogador, saca a arma e aponta. Pedestre comum não tem as animações de arma
  (só policiais e facções têm): sem elas, o assaltante parado ficava na pose
  de correr e não apontava (visto na foto, não no teste). Agora o pedestre
  escolhido dá lugar a um igual a ele (mesma roupa e cara, no mesmo ponto)
  criado com essas animações, e o teste confere a pose; o botão de usar vira "Entregar R$ ... ao
  assaltante". Atirando, ele persegue a pé e atira (dano 11, a pontaria
  piora com a distância). Ele não se assusta com tiros nem revida como um
  pedestre comum.
- **Verificação:** unidade (14 testes novos em `street.test.ts`) e ponta a
  ponta (`tests/e2e/abordagem.mjs`, no CI): entregar, ele fugir, o soco
  na fuga e o dinheiro de volta; ele atirar sem resposta e um tiro na cabeça
  em legítima defesa, sem alerta; reagir com soco e ele desistir com o
  jogador longe; reagir com tiros, ele fugir ferido sem alerta e o tiro
  depois da folga dar alerta; 33 de 33 verificações passaram na versão
  final. Unidade: 684 de 684. Regressão: `rua.mjs` (26/26) e `faccoes.mjs`
  (31/31).
- **Desempenho:** o assaltante é uma pessoa a mais (ou troca um pedestre
  que já estava ali). Medido no navegador de teste, sem placa de vídeo (vale
  só para comparar), na avenida, em qualidade baixa: antes do assalto, 1145
  draws e 1520,8 ms por quadro com 11 pessoas; com o assaltante apontando,
  1237 draws e 1583,3 ms (+4%) com 17 pessoas. No meio-tempo chegaram mais
  pedestres pelo vaivém normal, então essa diferença não é só do assaltante.
- **Limites:** veja o README (a polícia não reage ao assaltante; apontar a
  arma para ele não o faz desistir; só a pé; só dinheiro; sempre sozinho).

### Roubo de carro na rua (v0.37.0, 10/12/2026)

Terceira parte do "mapa mais vivo" (decisão 31), sem sair do crime: um carro
do trânsito perto do jogador é roubado na frente dele.

- **Regras puras** (`src/city/streetRules.ts`, `CARJACK` e `carjackStep`):
  quando pode acontecer (um carro do trânsito a 18 a 60 m do jogador, nunca
  moto, viatura ou carro da história; 18% dos acontecimentos de rua de dia e
  30% à noite), as fases (chegando, rendendo, entrando, fugindo, largou,
  escapou, desistiu e morto) e o que acontece com o carro solto: o jogador
  devolve (recompensa de R$ 120 a 350), o dono pega de volta sem recompensa,
  ou o dono desiste. Sem um carro perto, o sorteio dos acontecimentos de rua
  é o mesmo de antes (teste de unidade confere).
- **A recompensa é de quem leva o carro.** Na primeira versão, o carro
  parado perto do dono sempre rendia a recompensa. Na terceira rodada do
  teste de ponta a ponta o carro estragou logo depois de sair, o ladrão
  largou o carro a poucos metros do dono e o jogador ganhou a recompensa sem
  fazer nada. Agora só ganha quem dirigiu o carro depois que ele ficou
  solto. Sem isso, o dono pega o carro de volta e não paga nada.
- **Defesa:** com a arma apontada para o motorista (rendendo, ou com o
  ladrão entrando no carro), bater, atirar e matar o ladrão não é crime. Vale
  ainda por 1,5 s depois que ele desiste (a mesma folga da v0.36.0). Depois
  que ele larga o carro e foge a pé, vale a regra do ladrão da v0.25.0:
  ferir não é crime, matar é.
- **No jogo** (`StreetEvents`, `CityLife`, `People`): o carro sorteado sai do
  trânsito comum e vira um "carro com destino" parado na faixa, o mesmo
  mecanismo dos carros da história. O ladrão (roupa de rua, com as animações
  de arma da v0.36.0) vem de uma calçada a 7 a 14 m do carro e anda até a
  porta do motorista. A pose de mirar agora aceita qualquer ponto (a porta),
  e não só o jogador. O motorista, que no trânsito não aparece, desce como um
  pedestre ao lado da porta e se afasta uns metros. O ladrão entra (some) e o
  carro segue para um ponto a 320 a 600 m, 35% mais rápido que o trânsito.
  Parado na frente dele, o carro freia como qualquer carro do trânsito, e o
  botão de usar, que no trânsito é "Tirar o motorista", vira "Tirar o
  ladrão", sem crime. O ladrão reaparece a pé com a mesma roupa e foge. O
  dono não some de longe enquanto espera.
- **Carro sem ninguém não fica na faixa.** Se o ladrão desiste ou cai com o
  motorista já fora, ou se o dono desiste de esperar, o carro fica
  estacionado, sem IA. Achado na quarta rodada do teste: limpar um roubo no
  meio da fuga (só os testes fazem isso) deixava o carro preso ao destino da
  fuga, e a cena seguinte escolhia esse carro. Agora ele volta a ser um carro
  qualquer do trânsito.
- **Verificação:** unidade (14 testes novos em `street.test.ts`) e ponta a
  ponta (`tests/e2e/carro.mjs`, no CI): roubo e fuga (o carro para, o ladrão
  aponta com a pose de arma, o motorista desce, o ladrão sai dirigindo, aviso,
  minimapa, sem alerta para quem vê); parar na frente do carro roubado,
  "Tirar o ladrão", ele fugir a pé sem alerta e devolver o carro ao dono pela
  recompensa; o carro estragar, o ladrão largar e o dono desistir; tiro no
  ladrão entrando e o dono pegar de volta sem recompensa; tiro no ladrão
  rendendo, sem alerta, e o motorista seguir viagem; e o ladrão escapar sem
  ninguém atrás. 27 de 27 verificações passaram na versão final. Numa rodada
  anterior, o tiro no ladrão entrando errou (a linha até ele estava fechada):
  o teste agora atira de um ponto com a linha livre e tenta de novo, até 4
  vezes, enquanto ele entra. Unidade: 698 de 698. Regressão: `abordagem.mjs`
  (33/33) e `rua.mjs` (26/26).
- **CI da v0.36.0:** 43 de 44 suítes passaram. A suíte `online` falhou num
  passo da carona: a Ana ganhou 1 estrela no caminho (o mais provável é que tenha
  atropelado alguém), o
  carro dela ainda andava e o jogo recusou a carona do Beto ("Espere o carro
  parar"), que é a regra certa. O teste agora tira a polícia da Ana, espera o
  carro parar e tenta a carona de novo.
  Rodado aqui na versão final: 68 de 68.
- **Desempenho:** o roubo põe duas pessoas a mais (o ladrão e,
  quando desce, o motorista) e não cria carro novo (o carro é um do
  trânsito). Medido no navegador de teste, sem placa de vídeo (vale só para
  comparar), parado na calçada atrás do carro, em qualidade baixa: antes do
  roubo, 1085 draws e 1261,8 ms por quadro com 4 pessoas; com o ladrão
  rendendo o motorista, 1166 draws e 1344,4 ms (+7%) e, numa segunda medida,
  1167 draws e 1413,8 ms (+12%), com 8 pessoas. No meio-tempo chegaram mais
  pedestres pelo vaivém normal, então essa diferença não é só do roubo.
- **Limites:** veja o README (o ladrão não atira; a polícia não reage; o
  motorista só aparece quando desce; com o jogador parado longe das ruas
  movimentadas, pode demorar a acontecer).

### Próximas entregas: pedidos de 04/12/2026

Pedidos do proprietário em 04/12: guia de missão e mapa interativo (feitos na
v0.10.1), polícia, carro que se destrói e gasta gasolina, bancos, postos e
mercados pela cidade, fonte própria, roteiro baseado em crime, uns 15 estilos
de bonecos, ninguém atravessar ninguém (feito na v0.10.1), mapa bem maior e
com coisas diferentes, moto, aeroportos com aviões para pilotar e "acabar com
a estrutura e planejamento do aeroporto" (entendido como: o aeroporto inteiro,
com pista, pista de táxi, pátio, terminal, hangares e torre), várias
delegacias, presídios e hospitais, e a hospitalização levando a um lugar
errado (corrigida na v0.10.1).

| Entrega | O que muda | Estimativa |
|---------|------------|------------|
| v0.10.1: guia e mapa | Feito: rota pelas ruas, marcador na tela, mapa grande com destino marcado; hospital e delegacia fora dos prédios; ninguém atravessa ninguém | feito |
| v0.11.0: hospitais, delegacias e presídio | Feito: 4 hospitais, 4 delegacias e o presídio, com fachada, letreiro, viatura parada nas delegacias, muralha e guaritas no presídio; ícones no mapa; volta no mais perto; com 3 estrelas ou mais, presídio. Ficaram de fora: ambulância (precisa de um modelo de furgão, vai junto com a moto) e viaturas saindo da delegacia (ver limitações) | feito |
| v0.11.1: carro e gasolina | Feito: carro amassa, solta fumaça, pega fogo e explode; a oficina conserta; barras de gasolina e lataria no painel; postos funcionando (parar, abastecer, pagar). Ficaram de fora: peças soltando, vidro quebrando e pneu furado (ver limitações) | feito |
| v0.12.0: moto | Feito: Faísca e Ventania, física própria (de pé sozinha, deita na curva, cai em batida forte), piloto sentado com mãos no guidão, motos estacionadas e no trânsito, tomar a moto de um piloto. Ficaram de fora: furgão e ambulância parada nos hospitais (passam para a v0.13.0) | feito |
| v0.12.1: 15 estilos de bonecos | Mais corpos (alturas e biotipos), roupas, cabelos e acessórios montados em 15 estilos (praia, trabalho, social, esporte, idosos, polícia e outros), para pedestres, contatos e protagonista | ~8 a 12 h |
| v0.13.0: comércio nos bairros novos | Bancos, mercados, postos e lojas nos bairros novos, caixas eletrônicos e ambulantes; furgão e ambulância parada nos hospitais | ~6 a 9 h |
| v0.14.0: mapa maior e aeroporto | Área nova ligada pela via expressa: aeroporto completo (pista com cabeceiras e luzes, pista de táxi, pátio, terminal com saguão, torre, hangares, estacionamento, cerca), e outros lugares diferentes (marina com barcos, estádio, zona industrial) | ~12 a 16 h |
| v0.14.1: aviões | Avião pequeno e jatinho para pilotar (decolar, voar, pousar; física simplificada), painel de voo, aviões da IA decolando e pousando | ~12 a 16 h |
| Fonte própria | Feito: folha com 3 estilos, escolhida a A e aplicada em todo o jogo (v0.15.2) | feito |
| Roteiro baseado em crime | Feito: aprovado e capítulo 1 "Dívida" reescrito (saiu na v0.14.0, e não o mapa maior previsto nesta tabela) | feito |

**Ordem escolhida pelo proprietário (04/12, à tarde).** A lista foi refeita
em itens menores (o avião ficou em duas partes e o mapa ganhou o pedido "tem
muita pouca coisa pra muito espaço"), numerados, e o proprietário escolheu a
ordem "8, 7, 9, 5, 4, 3, 2, 10":

| Ordem | Item | Estimativa |
|-------|------|------------|
| feito | 1. Vibração no celular e no controle, lataria mais forte (v0.12.1) | feito |
| feito | 8. Fonte própria: folha com 3 estilos em `docs/design/fontes-escolha.jpg`; escolhida a A, placa de rua (Big Shoulders Display e Barlow), aplicada em todo o jogo (v0.15.2) | feito |
| feito | 7. Encher o mapa, oeste e meio: Distrito Industrial ao lado do Cais Velho, Vila Aurora, Lagoa das Garças, Sítios do Vale e Posto Gaivota (v0.13.0) | feito |
| feito | 9. Roteiro baseado em crime: aprovado, capítulo 1 "Dívida" reescrito com abertura nova e 5 missões (v0.14.0) | feito |
| feito | 5. Jatinho (v0.15.0) e aviões da IA no aeroporto grande (v0.15.1) | feito |
| feito | 4. Avião pequeno para pilotar: Bem-te-vi 4 (v0.15.0) | feito |
| feito | 3. Furgão e ambulância: van Mutirão (estacionada e no trânsito) e ambulância Socorro parada em cada hospital, com giroflex e sirene (v0.16.0) | feito |
| feito | 2. Comércio nos bairros novos: 12 lojas de balcão, lotéricas, 8 caixas 24h e 10 ambulantes (v0.17.0) | feito |
| feito | 10. 15 estilos de gente: 4 tipos de corpo, 7 roupas novas e 13 acessórios, com os contatos da história de roupa nova (v0.18.0) | feito |
| fora da ordem | 6. Aeroporto completo (feito na v0.15.0, pedido "termina o aeroporto primeiro"); 11. Encher o mapa, leste e topo (estádio, marina, shopping, campus, antena, ruas ligando os bairros) | 8 a 10 h; 6 a 8 h |

Total: cerca de 80 h (72 a 98 h), com testes. A ordem põe primeiro o que o
proprietário apontou como defeito e o que o roteiro novo usa (hospital,
delegacia, presídio, carro, moto); o aeroporto, o maior, vem depois do mapa
estar pronto para crescer. Aguardam decisão do proprietário: o protagonista,
e as vozes (o roteiro baseado em crime foi aprovado em 04/12 e a fonte foi
escolhida no mesmo dia).

## Etapa 1: gráfico, detalhes (02/12/2026)

### Etapa 1: o que mudou

- **Céu físico** (atmosfera do Babylon.js: dispersão de Rayleigh/Mie) nos
  perfis Médio e acima. O sol fica dourado no fim de tarde e há névoa
  atmosférica na distância. O perfil Baixo mantém o céu analítico, mais leve.
- **Caminho do sol:** nasce numa ponta da praia, passa sobre o mar ao meio-dia
  (fachadas da orla iluminadas) e se põe atrás do morro da outra ponta.
- **Texturas fotográficas CC0** (Poly Haven): areia, asfalto, concreto,
  calçada, pedra, mata, casca e madeira, em 1024 px (PC) ou 512 px (celular).
- **Fachadas:** 5 estilos (art déco, moderno, clássico com venezianas,
  modernista com brise e cobogó, pele de vidro), relevo, rugosidade, reboco em
  detalhe, cortinas e persianas, janelas acesas à noite.
- **Prédios:** coberturas escalonadas, pilotis, toldos coloridos, letreiros de
  16 lojas fictícias que acendem à noite, platibandas, casas de máquinas.
- **Sombras:** suaves com endurecimento de contato (PCSS) no Alto e acima.
- **Pós-processamento:** antisserrilhado MSAA no PC, gradação de cor
  tropical, bloom, oclusão de ambiente e raios de sol com o sol baixo.
- **Cena:** mar com degradê de profundidade, duas camadas de ondas e espuma;
  areia molhada na beira; nuvens; estrelas; luar; poças de luz dos postes;
  ciclovia vermelha; guarda-sóis e cadeiras; postos de salvamento; amendoeiras;
  palmeiras com coqueiros; mata atlântica nos morros; pedras irregulares.

### Verificação da Etapa 1

| Suíte | Resultado |
|-------|-----------|
| Testes de unidade (inclui layout novo: ciclovia, guarda-sóis, árvores, estilos, relevo, caminho do sol) | 30/30 |
| `tests/e2e/smoke.mjs` | 10/10 |
| `tests/e2e/ui.mjs` (inclui celular emulado) | 9/9 |
| Capturas de referência em `docs/imagens/etapa1-*.jpg` (manhã, calçadão, rua, pôr do sol, noite) | Conferidas visualmente |

### Carregamento (medido em 02/12/2026, `npm run test:load`)

Simulação com rede e CPU limitadas no Chromium headless, servidor com gzip:

| Cenário | Tela de título | Pronto para jogar | Download | Antes da otimização |
|---------|----------------|-------------------|----------|---------------------|
| PC, internet 50 Mbps | 2,7 s | 4,4 s | 3,9 MB | 5,2 s / 7,9 MB |
| PC, internet 10 Mbps | 2,7 s | 6,0 s | 3,9 MB | 9,4 s / 7,9 MB |
| Celular 4G (9 Mbps), CPU 4× mais lenta | 6,0 s | 7,6 s | 2,3 MB | 8,4 s / 2,6 MB |

O que foi feito:
- texturas de 1024 px só no que fica perto da câmera (areia, asfalto, calçada);
  o resto em 512 px, com compressão ajustada: download do PC caiu pela metade;
- a física (WebAssembly) começa a baixar no primeiro instante e a cidade é
  montada enquanto isso; as colisões são registradas como dados e criadas
  depois;
- o código do WebGPU (experimental) só é baixado se for escolhido;
- geração das texturas por código mais rápida (sem desestruturação por
  iterador, padrão de janela calculado uma vez, água e nuvens em resolução
  adequada) e estrelas só geradas ao anoitecer;
- colisão da areia com malha 13× mais simples (mesmo relevo);
- a tela de título abre assim que a cidade está montada; o botão "Jogar"
  libera quando as texturas e os efeitos gráficos ficam prontos, e a cena só
  começa a ser desenhada nesse momento (desenhar enquanto compila atrasava
  tudo).

A fase "texturas e efeitos gráficos" aqui inclui compilação de shaders por
software (sem GPU); numa placa de vídeo real tende a ser menor. Os tempos de
cada fase aparecem no relatório "Meu aparelho" para medir no Dell e no
celular do proprietário.

**Ainda não medido:** desempenho real com o céu físico e as texturas novas.
O servidor de desenvolvimento não tem GPU e roda a ~2 FPS por software, então
esse número não vale. Os relatórios do Dell e do celular do proprietário são
necessários.

## Marcos originais da Fase 01

| Marco | Conteúdo | Status |
|-------|----------|--------|
| **M1: orla e personagem** | Orla procedural (~600 × 180 m), céu, sol, sombras, mar, personagem (andar, correr, sprint, pular, agachar), câmeras 1ª/3ª pessoa, teclado/mouse, controle e toque, interação com quiosque, menus, configurações, relatório do aparelho, teste de desempenho, som ambiente | **Concluído em 02/12/2026** (ver "Verificação") |
| M2: carro | Carro popular fictício: entrar/sair, suspensão por raios, aceleração, freio, ré, freio de mão, direção, câmeras interna/externa, velocímetro, faróis, buzina, som de motor | Movido para a Etapa 3 (Realismo) |
| M3: acabamento visual | Mais estilos de prédio, variação de fachadas, mobiliário urbano, espuma na beira do mar, árvores no morro | Feito na Etapa 1 |
| M4: desempenho | Medições no Dell e no celular do proprietário, ajustes dos perfis, metas de FPS | Pendente (depende dos relatórios do proprietário) |

## Verificação do M1

Executada em 02/12/2026 no ambiente de desenvolvimento (Chromium headless,
WebGL2 por software, sem GPU).

| Suíte | Resultado |
|-------|-----------|
| `npm test`: 26 testes de unidade (eventos, matemática, configurações, entrada, perfis, resolução dinâmica, sol, interação, estatísticas, layout da orla) | 26/26 |
| `tests/e2e/smoke.mjs`: carregar, chão, andar, sprint > 6 m/s, pulo > 40 cm, agachar, 1ª pessoa, quiosque, console sem erros | 10/10 |
| `tests/e2e/ui.mjs`: título, relatório, trocar qualidade, pausar/continuar, teste de desempenho, celular emulado (Pixel 7) com toque, botão Pular e analógico virtual | 9/9 |

**Não verificado aqui (depende do proprietário):** taxa de quadros real, WebGPU,
som (o servidor de testes não tem saída de áudio), controle físico de
videogame e sensação de controle.

## Critérios de aceite da Fase 01 (a confirmar com os aparelhos do proprietário)

- PC com GPU dedicada de entrada, 1080p, perfil Alto: 60 FPS.
- Celular Android intermediário, perfil Baixo: 30 FPS.
- Carregamento inicial < 15 s em banda larga.
- Todos os testes automatizados passando.
- O proprietário aprova a sensação de andar e dirigir.

## Limitações conhecidas do M1

- O corpo do protagonista é **provisório** (bonecos de cápsulas). Ele será
  substituído quando o protagonista for definido.
- Prédios ainda são volumes retangulares (com relevo por textura), sem interiores.
- O mar tem ondas por textura e espuma, mas a superfície não se move (sem ondas físicas).
- Ainda não há NPCs, trânsito, ciclo dia/noite automático nem clima.
- WebGPU é experimental e não foi testado.
- Download inicial aproximado: ~1,5 MB compactado de código + texturas (1,5 MB no
  celular, 6,6 MB no PC).
