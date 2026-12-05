# Passe visual (v0.29.0)

Pedido de 05/12/2026: o proprietário mandou um vídeo curto ("How? 8 steps",
marcado como conteúdo de IA) que mostra um beco montado em camadas, e pediu
para subir a qualidade **do mapa todo** com base nele.

As camadas do vídeo são: modelo (as formas de verdade), cor base, textura
(sujeira, rachadura, mancha), acabamento (molhado, brilhante, fosco), luz
(poste e janela azul) e neblina ("agora dá para ver a luz").

O vídeo foi feito por IA e não é um jogo rodando: nenhum jogo de navegador
desenha aquilo em tempo real num celular. O que dá para fazer é aplicar as
mesmas camadas com técnicas baratas, no mapa inteiro, sem pesar no celular.

## O que mudou

### 1. Textura: sujeira em todo o mapa (G1)

Um efeito no material (`src/render/grimeMaterials.ts`) suja as superfícies
a partir da posição no mundo. Não há textura nova para baixar. O efeito
vale para todas as paredes, ruas, calçadas e telhados da cidade, dos
bairros, das comunidades, do aeroporto e do posto.

- **Paredes:**
  - manchas grandes e irregulares;
  - umidade subindo no rodapé, a mais ou menos 1 m do chão, com a borda
    irregular. A altura do chão vem de um mapa do relevo do mapa inteiro
    (uma célula a cada 10 m), então a mancha acompanha a ladeira;
  - escorrido escuro descendo de cada linha de andar;
  - rachaduras finas e raras, só de muito perto (somem entre 12 e 40 m). De
    longe, uma linha fina vira um rabisco preto na parede.
- **Topo de muro e laje:** limo e manchas escuras.
- **Asfalto:**
  - tons diferentes;
  - remendos retangulares (um a cada dez trechos);
  - manchas de óleo;
  - rachaduras em duas escalas.
- **Calçada e piso:** sujeira, pintas perto da câmera e rachaduras.
- **Telhado:** limo e, na chapa e na telha de favela, ferrugem escorrendo.
- **Brilho:** a sujeira também muda o brilho. A mancha fica mais fosca e o
  óleo mais liso.

### 2. Forma: miudezas de rua e detalhes de fachada (G2)

- **Junto aos postes com calçada** (`src/world/orla/clutter.ts`):
  - lixeira no pé curto, verde-escura ou laranja gasta (com colisão);
  - monte de 2 a 4 sacos de lixo esperando a coleta: preto, azul-escuro ou
    branco, de plástico brilhante;
  - bueiro com grelha de ferro na sarjeta.

  Postes de via expressa e de estrada (sem calçada) não recebem nada.
- **Prédios da cidade:**
  - aparelhos de ar-condicionado nos pilares entre as janelas. Nos prédios
    com varanda, o aparelho fica no chão da varanda;
  - cano de descida da cobertura até o chão, numa das pontas da fachada.
- **Sobrados do Centro Antigo e escritórios do Cais Velho:** também têm
  ar-condicionado. No sobrado, só quando não há sacada de ferro.

Tudo usa instâncias finas em pedaços de 150 a 160 m. Cada peça só é
desenhada perto da câmera:

| Peça | Some além de |
|---|---|
| Bueiro | 110 m |
| Saco de lixo | 130 m |
| Lixeira | 170 m |
| Ar-condicionado | 260 m |
| Cano | 320 m |

### 3. Luz e neblina (G3)

- **Brilho no ar dos postes** (`src/render/lightGlows.ts`):
  - **halo** redondo em volta de cada lâmpada, virado para a câmera;
  - **facho** em cone até o chão, em todos os postes da rua e da favela.

  O facho quase some com o tempo seco e aparece forte com chuva ou chão
  molhado. Com umidade, o halo também fica mais largo.

  Halos e fachos são um desenho só para o mapa inteiro. Os de longe, e
  todos de dia, viram um ponto fora da tela no próprio shader, sem custo.
  Os fachos aparecem até 70 m (Baixo), 140 m (Médio) ou 210 m (Alto ou
  mais). Os halos aparecem até 900 m, ou até onde a vista alcança.

  Funciona também no perfil Baixo, que não tem luz de verdade nos postes:
  ali o halo é o que mostra que a rua está iluminada.
- **Bruma da noite:** à noite, o ar da cidade ganha uma névoa leve
  alaranjada. As luzes de longe se apagam nela, como numa cidade úmida de
  verdade. Os halos e os fachos também se apagam com a névoa.
- **Janelas frias e quentes:** à noite, uma em cada três janelas acesas tem
  a luz azulada de TV ou LED (antes era uma em cada cinco), como a "janela
  azul" do vídeo. Vale nos prédios e na favela.
- **Cor por bairro** (`src/render/grading.ts`): a gradação de cor muda
  devagar conforme a câmera anda.
  - **Cais Velho:** frio, com sombra verde-azulada.
  - **Distrito Industrial:** apagado, quase sem cor.
  - **Centro Antigo:** quente, com luz amarela.
  - **Orla e resto:** a cor de sempre.

## Desempenho (medido em 05/12/2026)

Medido na mesma máquina, com placa de vídeo simulada (SwiftShader), tela de
1280×720, antes e depois do passe visual. Os números absolutos são lentos
(a placa simulada é muito mais lenta que um celular); o que vale é a
diferença.

**Perfil Baixo (o do celular):**

| | Antes | Depois |
|---|---|---|
| Até a tela de título | 8,9 a 9,8 s | 9,8 s |
| Até a cidade pronta | 31 a 34 s | 36 s |
| Chamadas de desenho (avenida à noite) | 1121 | 1144 (+2%) |

- Triângulos a mais: 3,7% na rua comercial, 4,1% na avenida à noite e 1,8%
  na favela à noite.
- Tempo de quadro: o mesmo, dentro da variação entre rodadas.
- A cidade pronta leva mais por causa das pessoas, que carregam com o jogo
  já aberto (de 2 a 5 s a mais). Isso não atrasa a entrada no jogo.
- O mapa do relevo da sujeira levava 1 s com uma célula a cada 6 m; com uma
  a cada 10 m, leva 0,27 s. A altura entre dois pontos do mapa é
  interpolada, então em ladeira muito irregular a mancha do rodapé pode
  ficar um pouco mais alta ou mais baixa que 1 m.
- Montar o brilho de todos os postes leva de 10 a 14 ms.

**Perfil Médio:** de 1,3% a 3,2% mais triângulos; o carregamento ficou
igual dentro da variação (13,7 s antes e 14,0 s depois até o título).

## Para comparar (testes)

- `window.__gco.grime(false)` tira a sujeira e `window.__gco.glows(false)`
  tira o halo e o facho. Assim dá para tirar a mesma foto com e sem o
  efeito.
- `tests/e2e/visual-screens.mjs` tira fotos sempre nos mesmos 14 pontos e
  horas: dia, noite, chuva e favela. Com `GCO_AB=1` (sujeira) ou
  `GCO_AB=brilho`, tira também a foto sem o efeito.

## Limites

- **A sujeira é desenhada pelo shader, não pintada à mão.** Ela não sabe
  onde fica a calha ou o ar-condicionado de cada prédio. O escorrido cai
  da linha de cada andar, não da janela.
- **Halo e facho não são luz de verdade:** não iluminam nada. Quem ilumina
  o chão são as luzes dos postes (perfil Médio para cima) ou o brilho
  pintado no chão (Baixo).
- **O facho atravessa o chão em ladeira forte:** ele vai até a altura do
  asfalto no pé do poste.
- **As miudezas não respondem a nada:** a lixeira não cai com batida e o
  saco não voa com o vento.
- **Cor por bairro:** só três bairros têm cor própria. Nas comunidades e
  na orla fica a cor padrão.
