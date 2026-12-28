# Relatório de desempenho

O Minecraft tem 50 ms para fazer cada "passo" (20 por segundo). Abaixo disso não há travamento do servidor.

Medição com 2 GB de memória e 2 jogadores automáticos, no mundo com estoque (média dos últimos 10 segundos):

| Lugar | Paper 1.21.4 | Paper 1.21.11 |
|---|---|---|
| Praça Central | 2,3 ms | 4,6 ms |
| Base da União | 1,5 ms | 2,7 ms |
| Base secreta | 2,4 ms | 2,4 ms |
| Arena | 1,7 ms | 2,7 ms |

Houve picos isolados ao carregar lugares novos (até 274 ms na 1.21.11), que passam em um instante.

**Atenção:** essa máquina é mais forte que o Aternos grátis. Lá os números serão maiores, e só dá para saber quanto ligando o servidor. A margem medida é de mais de 10 vezes.

## O que deixa o mundo leve
- 34 criaturas e objetos vivos no mundo inteiro, contando suportes de armadura e bichos.
- Nenhum relógio de redstone ligado o tempo todo. As máquinas só trabalham quando a planta cresce ou alguém usa.
- O mundo ocupa cerca de 54 MB. O limite de envio do Aternos é 1 GB.

## Se ficar pesado com muita gente
1. Baixe a distância de visão para 6 e a de simulação para 4.
2. Na Central de comando, aperte ECONÔMICO: apaga dois terços das luzes, para as fontes e as fazendas.
3. Reinicie o servidor uma vez por dia.
