# 029 — Digital Robot (módulo 77, parte 1)

**Data:** 01/12/2026 · **Situação:** aceita, no ar no GIDEON Core (World Lab → Simulações, tecla 7)

## Decisão
- **O que é:** um **robô 100% virtual** num ambiente 3D de 12 x 12 m, simulado no próprio aparelho do dono (`home/core-robo.js`). Não precisa de servidor nem de hardware.
- **O robô tem:**
  - duas rodas (tração diferencial, até 0,9 m/s);
  - **LIDAR** com 36 feixes e 4 m de alcance (as linhas que saem dele; laranja = perto);
  - **câmera** na frente (a telinha mostra o que ela vê);
  - para-choque (conta as batidas);
  - **odometria**: ele só sabe onde está somando o giro das rodas. O anel laranja mostra onde ele ACHA que está.
- **Ambientes:** Sala, Labirinto, Armazém e Aleatório. Tocando no mapa, o dono muda o alvo.
- **O robô monta o próprio mapa** com o LIDAR (grade de 20 cm) e o mapa aparece ao lado do mundo de verdade. Se a odometria erra, o mapa sai torto.
- **Estratégias de controle:**
  - **Dirigir na mão:** setas, W A S D ou botões na tela;
  - **Reativo:** o alvo puxa, os obstáculos empurram (com um empurrão de lado para contornar); simples, mas cai em "armadilhas";
  - **Seguir parede:** vai reto e, se bater, contorna pelo lado que vira para o alvo (ideia do algoritmo "Bug"); se a volta passa de 25 s, tenta o outro lado;
  - **Planejar rota (A\*):** planeja na grade que ele mesmo montou, de novo a cada 0,5 s; perto da parede é caro, mas não proibido.
- **Falhas que o dono liga:**
  - roda esquerda fraca (55% da força);
  - sensor com ruído (±15% e 5% de leituras malucas);
  - setor cego no LIDAR (frente-direita);
  - rodas escorregando (a odometria não percebe).
- **Comparar estratégias:** roda as 3 automáticas no mesmo ambiente, alvo, falhas e ruído (mesma semente), até 2 minutos cada, e mostra quem chegou, o tempo, quanto andou e quantas vezes bateu.

## Resultados conferidos (sem falhas)
| Ambiente | Reativo | Seguir parede | Planejar rota |
| --- | --- | --- | --- |
| Sala | preso a 2,3 m | 39 s | **34 s** |
| Labirinto | preso | perdido | **53 s** |
| Armazém | preso | perdido | **25 s** |
| Aleatório | 28 s | 25 s | **20 s** |

Com falhas, cada uma mostra um efeito diferente:
- **roda fraca:** a rota compensa e chega;
- **setor cego:** atrapalha o Seguir parede;
- **escorregão:** cerca de 1 m de erro na posição, e o robô para achando que chegou.

## Onde está
- `home/core-robo.js`: simulação, controles, 3D, mapa e comparação. Exporta `abrirRobo`, `fecharRobo`, `roboAberto`.
- `home/core.html`:
  - tecla 7;
  - botão no World Lab → Simulações;
  - deep link `#abrir=robo`.
- `abrir_na_tela` com destino `robo_virtual` ("GIDEON, abre o robô virtual").

## Próximos passos (parte 2)
- Enxame de robôs (módulo 80) usando o mesmo motor.
- Robô com braço.
- Ensinar uma rede neural a dirigir (ligando com o Neural Visualizer).
