# Decisões do proprietário

Registro das respostas às perguntas da Fase 00 (seção 11 de
`docs/FASE-00-FOUNDATION.md`). Atualizar sempre que uma decisão mudar.

| # | Tema | Decisão | Data |
|---|------|---------|------|
| 1 | Repositório próprio | **Aprovado.** A sessão não tem permissão para criar repositórios; o proprietário precisa criá-lo (ver ADR-0002). Até lá, o projeto vive em `gco-rio-unlimited/` dentro de `mauriciosuprir/teste`. | 02/12/2026 |
| 2 | Tecnologia | O proprietário delegou a escolha ao Claude ("se você decidir o melhor, eu confio"). **Babylon.js + TypeScript, web-first** (ADR-0001 aceito). | 02/12/2026 |
| 3 | Plataforma prioritária | Uma versão adequada para cada plataforma. Os perfis gráficos (Baixo a Cinematográfico) atendem isso com o mesmo código. | 02/12/2026 |
| 4 | Aparelhos de teste | **Um computador Dell e um celular** do proprietário. Modelos exatos: virão pelo relatório "Meu aparelho" do próprio jogo. | 02/12/2026 |
| 5 | Monetização | **Último passo.** Nada de cobrança por enquanto. | 02/12/2026 |
| 6 | Orçamento | **Zero agora**; previsão de **R$ 200** de investimento mais adiante. | 02/12/2026 |
| 7 | Assets externos | Indiferente (liberar sites ou o proprietário enviar arquivos). | 02/12/2026 |
| 8 | Nome e marca | Pendente: o proprietário pediu explicação sobre busca de marca. | — |
| 9 | Tom do jogo | **Crime, exploração e vida cotidiana**, os três. Classificação indicativa estimada: 16 ou 18 anos (a confirmar). | 02/12/2026 |
| 10 | Protagonista | Pendente. Três propostas (A. Rafa Lima, B. Duda Ramos, C. Téo Batista) em `historia.md`, entregues com o capítulo 1 na v0.8.0. Até a escolha, o jogo usa o boneco provisório e as falas não citam nome nem gênero. | 03/12/2026 |
| 11 | Bairros e monumentos | "Tanto faz". **Adotado: nomes e monumentos fictícios inspirados no Rio** (menor risco jurídico). | 02/12/2026 |
| 12 | Idiomas | Pendente. Padrão adotado: português, com textos centralizados para tradução futura. | — |
| 13 | IA generativa em NPCs | Pendente. Nada que gere custo recorrente sem aprovação. | — |
| 14 | Ordem de trabalho | **Gráfico → NPCs → Realismo → História.** Pedido explícito de qualidade visual "de outro mundo": texturas, sombras, pôr do sol. | 02/12/2026 |
| 16 | Abertura do jogo | Vídeo de 5 s enviado pelo proprietário (gerado com Kling AI 4.0) é a entrada oficial do jogo. Logo oficial atualizado (versão do fim do vídeo). | 02/12/2026 |
| 17 | Novos itens na lista | Extensão do mapa, fontes próprias e identidade própria do jogo (etapas 5 a 7). | 02/12/2026 |
| 18 | Mais itens na lista | Qualidade dos personagens (realistas, personalizáveis, adaptáveis) e movimento de tudo (pessoas, carros, vida, mar). "Tudo tem que ter um trabalho intensivo." (etapas 8 e 9) | 02/12/2026 |
| 19 | Publicação | Link público fora do artifact: https://gco-rio-unlimited.onrender.com (site estático gratuito no Render do proprietário, serviço `gco-rio-unlimited`, atualiza a cada envio da branch `claude/tender-cerf-30guoq`). Qualquer pessoa com o link pode jogar. | 02/12/2026 |
| 15 | Rede do ambiente | Aprovada a liberação de `api.polyhaven.com`, `dl.polyhaven.org` e `ambientcg.com` para baixar texturas CC0. | 02/12/2026 |
| 20 | Escopo da etapa 2 | "Junto com os NPCs vêm os carros, polícia, armas, e deixar o jogo funcionável igual ao GTA"; "expandir o mapa, não só a orla"; "tudo com extrema qualidade". Adotado: mesma *jogabilidade* de mundo aberto, identidade 100% própria (sem nomes, mapa, HUD ou personagens de outras franquias). | 02/12/2026 |
| 21 | Carros | "A questão dos carros tá muito boa, a dinâmica também." | 03/12/2026 |
| 22 | NPCs juntos e PR | "Faz toda a parte dos NPCs junta (…), pra não ficar separado, e faz o PR junto." Pessoas, trânsito, combate, polícia e HUD entraram num único pacote, com pull request. | 03/12/2026 |
| 23 | Download e histórico | "Faz então": autorizado baixar o pacote de corpos CC0 pelo fluxo gratuito do itch.io e limpar do histórico do Git os arquivos brutos enviados por engano (feito com força só na branch de desenvolvimento). | 03/12/2026 |
| 24 | Repositório próprio | Ainda não existe: a integração do GitHub não tem permissão para criar repositórios. O proprietário cria `gco-rio-unlimited` (privado) e avisa (ver ADR-0002). | 03/12/2026 |
| 25 | Próximo passo | "Faz o próximo passo": Etapa 4 (história). Entregue o capítulo 1 com 3 missões; protagonista, premissa e rumo dos próximos capítulos aguardam aprovação. | 03/12/2026 |
| 26 | Comunidades | "Que favela estranha, pô, melhore." Refeitas na v0.8.1: casas coladas ao longo dos caminhos, miolo preenchido, balanço, muretas, telhados de fibrocimento e cores mais sóbrias. A opinião do proprietário sobre o resultado ainda não veio. | 03/12/2026 |
| 27 | Mapa, história e controles | "Olha a padronização dos prédios e mapas: não tem vias longas, curvas intensas ou estradas, nenhuma; tudo padronizado." O mapa pode ser maior, com mais diversidade e qualidade. A história e o jogo não têm introdução; os diálogos têm que ser mais longos, interativos e legais, além das legendas. Os controles estão desatualizados. Pediu estimativa de tempo. Plano entregue: controles (v0.8.2, ~1 h), mapa novo em duas partes (v0.9.0 e v0.9.1, ~10 a 14 h), abertura e diálogos em cena com escolhas (v0.10.0, ~6 a 8 h); cerca de 20 h no total. Vozes nas falas e protagonista aguardam decisão. | 03/12/2026 |
| 28 | Lado oeste e meio do mapa | "Olha esse mapa, tem muita pouca coisa pra muito espaço. adicione mais" e, pronto, "ja publica o novo mapa". Publicado na v0.13.0: Distrito Industrial, Vila Aurora, Lagoa das Garças, Sítios do Vale, Posto Gaivota e borracharia. Também "k para atirar" e "corrije isso de vez" (imagem achatada ao virar o celular). | 04/12/2026 |
| 29 | Roteiro baseado em crime | Aprovada a proposta de `roteiro-crime.md`: o protagonista entra no crime por uma dívida de R$ 40 mil com o Vando Tubarão e sobe nele; a Dona Zélia vira conselheira; personagens novos (a Contadora, o Inspetor Brandão, Moreira, Lia); 4 capítulos com final de escolha. Escolhido: **reescrever as missões do capítulo 1** nesse rumo. Entregue na v0.14.0: capítulo 1 "Dívida", com abertura nova e 5 missões (cobrança, desmanche, entrega no morro, taxa de proteção e o assalto ao mercado). | 04/12/2026 |
| 30 | Fonte | Escolhida a **A, Placa de rua** (`fontes-escolha.jpg`): Big Shoulders Display nos títulos e Barlow na leitura, as duas com licença livre (SIL OFL). Entra no jogo todo depois do aeroporto. | 04/12/2026 |
| 31 | Ordem do trabalho | "Termina o aeroporto primeiro" (perguntou quanto falta: estimado em 6 a 8 h de trabalho, publicado em partes). Depois a fonte A. Pedidos novos **no fim da fila**: comprar casas, pontos de facção criminosa (fictícia) em mais favelas, mais favelas e cidades nos morros, praia maior, barcos e lanchas, mapa mais vivo ("tem que ser algo tipo GTA": mesmo gênero, identidade própria, como na decisão 20). | 04/12/2026 |
| 32 | Árvores e céu | "No aeroporto não tem muita árvore perto, é um lugar limpo; tem que ter mais lugares limpos; a qualidade das árvores também tem que melhorar." E "as nuvens estão pretas e não quero nuvem de papelão". Feito: nada de mata a ~110 m da pista e do pátio; clareiras e pastos nos morros; copas com folhas recortadas em cartões, tronco com galhos e ipês, quaresmeiras e embaúbas; nuvens com volume e luz do sol (brancas de dia, rosadas no fim da tarde, iluminadas pela cidade à noite), e o tamanho da cobertura segue o tempo. | 04/12/2026 |
| 33 | Aviões e veículos | "Tem que ter mais tipos de carros, motos e aviões, mas por enquanto publica só com dois aviões." Entendido assim: agora, **dois modelos de avião**, o jatinho Albatroz 7 e um monomotor pequeno; mais carros, motos e aviões vão para a fila. | 04/12/2026 |
| 34 | Aeroporto de verdade | "A pista bem maior, e não tem a parte interna do aeroporto, só a pista; o aeroporto bem maior." A pista provisória (decisão 31) vira um **aeroporto completo**: pista bem mais longa, terminal de passageiros que dá para visitar por dentro, pátio, hangares, torre, estacionamento e acesso. Vem antes do jatinho pilotável. | 04/12/2026 |
| 35 | Lista futura | Mandou uma lista grande (transporte público com horários, calendário e feriados, cidade que muda com a hora, notícias, eventos, imóveis e casa avançada, celular GCO com 14 apps, hospitais, portos, mergulho, carreiras, esportes e o GCO Human Engine). Regra: "isso tudo não é pra agora, separa em categorias e depois ir fazendo partezinha por partezinha", "sem tirar o foco do crime" e o Human Engine "última coisa mesmo". Também "adiciona na lista mais pra frente a polícia aérea". Organizado em `lista-futura.md`, depois da fila atual. Pediu para acelerar o aeroporto. | 04/12/2026 |

## Identidade visual

O proprietário enviou a proposta de logo **"Tropical Freedom"** (Proposal A):
letras GCO com areia em ondas, mar turquesa, morro e folhas de palmeira, e o
título "RIO UNLIMITED".

- **Paleta adotada na interface:** Emerald Green `#008F65`, Tropical Green
  `#39B879`, Turquoise `#00B8C8`, Sand `#E8D5AE`, Deep Black `#101512`,
  White `#FFFFFF`.
- **Desde 02/12/2026 o jogo usa o logo oficial** (tirado do último quadro do
  vídeo de abertura), nas telas de carregamento e de título, e o ícone
  simplificado da folha de marca como ícone do app.
- **Ponto de atenção:** o "O" do logo traz a silhueta do Cristo Redentor. O uso
  comercial da imagem do monumento é controlado pela Arquidiocese do Rio de
  Janeiro. Recomenda-se trocar por um monumento fictício (ou pelo morro sem a
  estátua) antes de qualquer uso público.
