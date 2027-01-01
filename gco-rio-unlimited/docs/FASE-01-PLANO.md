# Fase 01: First Playable

Objetivo (do relatório da Fase 00, seção 10): um trecho de orla fictícia
jogável no PC e no celular, com personagem em 1ª e 3ª pessoa, um carro
dirigível, interação básica, HUD e menus.

## Marcos

| Marco | Conteúdo | Status |
|-------|----------|--------|
| **M1: orla e personagem** | Orla procedural (~600 × 180 m), céu, sol, sombras, mar, personagem (andar, correr, sprint, pular, agachar), câmeras 1ª/3ª pessoa, teclado/mouse, controle e toque, interação com quiosque, menus, configurações, relatório do aparelho, teste de desempenho, som ambiente | **Concluído em 02/12/2026** (ver "Verificação") |
| M2: carro | Carro popular fictício: entrar/sair, suspensão por raios, aceleração, freio, ré, freio de mão, direção, câmeras interna/externa, velocímetro, faróis, buzina, som de motor | Próximo |
| M3: acabamento visual | Mais estilos de prédio (Blender headless), variação de fachadas, mobiliário urbano, espuma na beira do mar, árvores no morro | Pendente |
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
- Prédios ainda são volumes retangulares com fachadas por textura, sem
  interiores. Janelas não acendem à noite.
- O mar é uma superfície animada simples, sem ondas quebrando nem espuma.
- Ainda não há NPCs, trânsito, ciclo dia/noite automático nem clima (Fase 02).
- WebGPU é experimental e não foi testado.
- Download inicial aproximado: 1,4 MB compactado (motor 0,67 MB + física 0,67 MB + jogo).
