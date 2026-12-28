# Relatório de compatibilidade

## Testado de verdade (servidor Paper real, com jogadores automáticos do Java)
| O quê | Paper 1.21.4 | Paper 1.21.11 |
|---|---|---|
| Mundo abre sem erro nas funções | sim | sim |
| 5 itens mágicos (11 verificações) | passou | passou |
| Votação e central de comando | passou | passou |
| Metrô: trechos entre estações, baldeação e viagem com jogador (31 verificações) | passou | passou (antes da casa) |
| Arena: 4 dos 7 modos (1x1, todos contra todos, bandeira, domínio), recusa de itens, kits e reinício (16) | passou | passou (antes da casa) |
| As 35 máquinas de redstone, no lugar em que ficaram | 34 de 35 na primeira rodada; a que falhou (bambu) passou nas repetições | 33 de 34 (antes da casa do Guilherme); a que falhou (bambu) passou nas repetições. A estante da casa não foi testada nesta versão |
| Passeio por 42 lugares com crescimento acelerado: nada caiu no chão, fora um bambu dentro da própria fazenda | passou | não testado |

A colagem com WorldEdit 7.3.19 foi testada em 6 arquivos (Recepção, Arena, Megabase, superfornalha, estante secreta e cofre): todos os blocos sorteados para conferir (até 60 por arquivo) estavam certos. Os outros usam o mesmo formato, mas não foram colados um a um.

## NÃO foi testado
- **PS5, Xbox e celular (Geyser/Floodgate).** Não há como ligar um videogame aqui. Os poderes usam só "segurar e agachar" e os botões são comuns, o que deve funcionar no Bedrock, mas a confirmação é com vocês.
- **O Aternos em si.** O teste foi no mesmo programa (Paper), em outra máquina.
- Vários jogadores de verdade ao mesmo tempo. O teste usou 2.
- Versões do Minecraft posteriores à 1.21.11.

## No Bedrock algumas coisas podem parecer diferentes
- Letreiros, partículas e a cor de alguns blocos.
- O nome colorido dos itens mágicos.
- Se um botão do metrô não embarcar de primeira, espere o carrinho parar e toque nele.

## Requisitos
- Paper **1.21.4 ou mais novo**. Nenhum mod para os jogadores.
- As regras do mundo já estão gravadas. Em versões antigas o mundo não abre.
