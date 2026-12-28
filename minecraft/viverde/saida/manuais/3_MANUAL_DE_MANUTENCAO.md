# Manual de manutenção

Os comandos são para quem é **operador** do servidor.

## Toda semana
- Baixe uma cópia do mundo em **Mundos** antes de obras grandes ou de trocar a versão.
- Rode `/datapack list` se algum botão parar de responder. O pacote `viverde` precisa estar ativo.

## Consertos rápidos
| Problema | O que fazer |
|---|---|
| Baú mágico vazio | `/function viverde:magia/repor` |
| Arena bagunçada | botão LIMPAR ARENA, ou `/function viverde:arena/limpar` |
| Partida travada | botão PARAR, ou `/function viverde:arena/parar` |
| Luzes, fontes ou fazendas da União desligadas | botão LIGA TUDO, ou `/function viverde:cmd/religar` |
| Botões não respondem depois de mexer no pacote | `/reload` |
| Fazenda parada | a alavanca tem que estar **para baixo** e o baú de saída não pode estar cheio |
| Superfornalha parada | ponha combustível no baú de trás e esvazie o barril |
| Portão 4x4 não abre | espere 10 segundos e aperte de novo; não ponha blocos no vão |

## Trocar uma senha
A senha é definida pelo circuito atrás do painel. Para trocar com segurança, peça uma nova versão do mundo com a senha que quiser (ela está em `codigo/`). Mexer no circuito à mão pode travar a porta.

## Cuidados para não quebrar nada
- Não ponha blocos em cima dos trilhos nem tire os trilhos dourados.
- Não quebre o bloco em que um botão está preso: o botão cai.
- Não troque o nome nem apague a pasta `datapacks/viverde` dentro do mundo.
- As hortas foram plantadas com luzes invisíveis por cima. Se construir ali, deixe uma fonte de luz perto.

## O mapa fica limpo
O fogo não se espalha, creeper não destrói blocos e as trepadeiras não crescem. A vegetação foi plantada pronta, sem mudas. Se vocês plantarem mudas novas, essas crescem normalmente.

## Atualizar a versão do Minecraft
1. Baixe o mundo.
2. Troque a versão em **Software**.
3. Teste metrô, arena, votação e um item mágico.
4. Se algo falhar, volte a versão **e** a cópia do mundo juntas. Um mundo aberto em versão nova não volta para a antiga.

## Colar só uma parte em outro mundo (WorldEdit)
**Faça a cópia de segurança do mundo antes.**
1. Envie o arquivo `.schem` para `plugins/WorldEdit/schematics`.
2. Fique no canto noroeste, na altura mais baixa da construção.
3. Digite `//schem load NOME` e depois `//paste`. Para desfazer: `//undo`.

O tamanho de cada módulo e o canto usado no mundo original estão em `modulos/posicoes.json`. Módulos grandes (vila, União, linha vermelha) pesam muito no Aternos grátis: para eles, use o mundo completo.
Botões que chamam funções (metrô, arena, votação, portões 4x4, itens mágicos) só funcionam no mundo completo, porque usam as coordenadas originais. As máquinas da pasta `mecanismos/` são redstone comum e funcionam em qualquer lugar.
