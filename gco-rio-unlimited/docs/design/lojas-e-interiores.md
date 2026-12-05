# Lojas, bancos, garagens e interiores (plano da v0.7.0)

Pedido do proprietário (03/12/2026): "mais variedade de lojas, bancos e partes
internas de lugares, garagem e muito mais", junto com a expansão do mapa.

**Situação:** entregue na v0.7.0. O que foi feito, como foi verificado e as
limitações estão em [`../FASE-01-PLANO.md`](../FASE-01-PLANO.md) (seção
"Lojas, bancos, garagens e interiores").

## O que entra

Cerca de 23 estabelecimentos fictícios onde se entra andando (ou dirigindo, na
garagem e na oficina). Eles ficam espalhados pela orla, pelo bairro comercial,
pelo residencial e pela encosta. Cada um tem:
- nome próprio;
- vitrine de vidro de verdade (dá para ver dentro, de dia e de noite);
- porta que abre sozinha quando alguém chega;
- interior mobiliado;
- atendente;
- função no jogo.

| Tipo | Quantos | O que tem dentro | Função no jogo |
|------|---------|------------------|----------------|
| Padaria | 3 | balcão, vitrine de pães, geladeira, mesinhas | comprar comida (recupera vida) |
| Lanchonete | 3 | balcão com cardápio, banquetas, chapa, geladeira | comprar lanche (recupera vida) |
| Mercado | 2 | gôndolas de produtos, geladeiras, caixa | comprar comida e água |
| Farmácia | 2 | prateleiras, balcão, cruz na fachada | curativo e kit de primeiros socorros |
| Loja de roupas | 2 | araras, provador, espelho, balcão | trocar a roupa do protagonista |
| Banco | 3 | guichês com vidro, fila, caixas eletrônicos, cofre | depositar e sacar (o dinheiro no banco não se perde ao ir ao hospital nem ao ser preso, e rende por dia de jogo); assalto |
| Clube de tiro | 1 | balcão com vitrine, alvos, estante | munição e colete |
| Bar | 3 | balcão, banquetas, mesas, TV, estante de garrafas | bebida e petisco (recupera vida) |
| Garagem | 2 | portão de enrolar, ferramentas, prateleiras | guardar o carro: ele continua lá na próxima vez |
| Oficina | 2 | elevador de carro, bancada, pneus, mecânico | pintar o carro de outra cor |

Assalto: apontar a pistola para o atendente faz ele se abaixar e, depois de
alguns segundos, entregar o dinheiro do caixa. Isso é crime: o alerta da
polícia sobe (mais no banco). A loja assaltada fica fechada para venda por um
tempo.

## Como é feito sem pesar

- **Dados puros** (`src/world/places/`):
  - quais prédios viram estabelecimento;
  - tamanho da sala, porta, móveis, luminárias e itens à venda.

  É determinístico (mesma semente, mesma cidade) e testável sem placa de vídeo.
- **Casca de todas as salas** (piso, paredes, teto, vitrine e letreiro): montada
  no carregamento em poucas malhas mescladas, para a vitrine nunca mostrar um
  vazio.
- **Móveis, produtos e gente**: montados só quando o jogador chega perto (raio
  conforme o perfil) e desligados quando ele se afasta. São três malhas por
  interior (pintados, madeira, atlas de produtos).
- **Luz dos interiores "assada" nos vértices.** Cada luminária do teto deixa uma
  mancha de luz no piso e nas paredes. Há sombra de contato nos cantos e
  debaixo dos móveis, e claridade perto da vitrine. O material é sem
  iluminação em tempo real. O resultado é o mesmo em todos os perfis e não
  custa luz nenhuma.
- **Olho que se adapta**: ao entrar, a exposição da câmera sobe devagar (de dia
  o interior não fica escuro); ao sair, volta.
- **Colisão** de paredes, vitrines e balcões registrada no carregamento, junto
  com a da cidade.

## Verificação prevista

- **Unidade:**
  - estabelecimentos dentro dos prédios certos, longe das esquinas e dos pilotis;
  - porta na fachada e sala dentro do lote;
  - móveis dentro da sala e sem bloquear a porta nem o caminho até o balcão;
  - preços e efeitos dos itens;
  - banco: depósito, saque e rendimento.
- **Ponta a ponta (`interiors.mjs`):**
  - entrar andando pela porta;
  - vidro bloqueia;
  - comprar e ver a vida e o dinheiro mudarem;
  - depositar no banco;
  - assalto sobe o alerta;
  - guardar carro na garagem e ele voltar depois de recarregar a página;
  - pintar o carro;
  - trocar de roupa;
  - capturas de cada tipo conferidas uma a uma.
