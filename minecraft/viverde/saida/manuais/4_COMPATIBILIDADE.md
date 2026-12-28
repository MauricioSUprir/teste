# Relatório de compatibilidade

## Versão atual: Paper 26.4.1, Build 93
O servidor ligou com o mundo, o Geyser 2.13.0 e o Floodgate juntos, sem erro do pacote de dados. Jogadores automáticos do Java (entrando por ViaVersion, só no teste) conferiram:

| O quê | Resultado |
|---|---|
| Itens mágicos, votação, central de comando e viagem de metrô | 18 de 18 |
| Metrô: trechos entre estações | 28 de 28 |
| Arena: 1x1, todos contra todos, bandeira e domínio | 16 de 16 |
| Máquinas de redstone | 35 de 35 |
| Funções que falham sem aviso (repor itens, armazém, colheitas, fogos, cenários) | 19 de 19 |
| 42 lugares visitados com crescimento acelerado | nada solto, fora bambus dentro da própria fazenda |
| Blocos comparados com o mundo anterior | iguais; só a corrente mudou de nome (chain virou iron_chain) |

Corrigido: teste de agachar, versão do pacote (129), lista de blocos do Tesseract e função que repõe os itens mágicos. O mundo já vai convertido.

## Versões anteriores (arquivos antigos)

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
- Versões do Minecraft posteriores à 26.4.1.

## No Bedrock algumas coisas podem parecer diferentes
- Letreiros, partículas e a cor de alguns blocos.
- O nome colorido dos itens mágicos.
- Se um botão do metrô não embarcar de primeira, espere o carrinho parar e toque nele.

## Requisitos
- Paper **26.4.1**. Nenhum mod para os jogadores.
- As regras do mundo já estão gravadas. Em versões antigas o mundo não abre.
