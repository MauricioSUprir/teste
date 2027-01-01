# Guia do código

## Comandos

```bash
npm install          # dependências
npm run dev          # servidor local (abre na rede: dá para testar no celular pelo IP)
npm run build        # verificação de tipos + build de produção em dist/
npm test             # testes de unidade (Vitest, sem navegador)
npm run test:e2e     # testes de ponta a ponta no Chromium headless (precisa do build)
npm run check        # tudo acima, na ordem
npm run screens      # capturas de referência em qualidade alta (tests/e2e/output/)
```

Parâmetros de URL úteis:

| Parâmetro | Efeito |
|-----------|--------|
| `?quality=low\|medium\|high\|ultra\|cinematic` | força o perfil gráfico |
| `?renderer=webgl2\|webgpu` | força o renderizador |
| `?hora=17.5` | hora do dia inicial |
| `?benchmark=1` | roda o teste de desempenho ao abrir |
| `?autostart=1` | pula a tela de título |
| `?dynres=0` | desliga a resolução dinâmica |
| `?test=1` | modo de teste: expõe `window.__gco` e alerta módulos do motor não importados |

## Estrutura

```
src/
  main.ts                 ponto de entrada: cria a interface e o jogo
  config/game.ts          nome, versão e paleta (um lugar só)
  core/
    Game.ts               raiz de composição e laço principal
    EventBus.ts, events.ts eventos tipados entre módulos
    settings.ts           preferências do jogador (com validação)
    math.ts               utilidades puras e RNG determinístico
  platform/
    capabilities.ts       detecção do aparelho e classificação da GPU
    storage.ts            armazenamento local tolerante a falhas
    input/                ações abstratas, teclado/mouse, controle e toque
  render/
    createEngine.ts       WebGL2 (padrão) ou WebGPU (experimental)
    quality.ts            perfis Baixo → Cinematográfico
    DynamicResolution.ts  controlador de resolução dinâmica (puro)
    Environment.ts, sun.ts céu, sol, sombras em cascata, neblina, reflexo do céu
    PostFx.ts             tone mapping, bloom, FXAA, SSAO
  physics/Physics.ts      Havok, colisão estática composta, raios, camadas
  world/orla/
    layout.ts             layout de dados da orla (puro, testado)
    textures.ts           texturas geradas por código
    buildOrla.ts          constrói as malhas e colisões a partir do layout
  character/
    PlayerController.ts   movimento sobre o controlador de personagem do Havok
    Avatar.ts             corpo provisório com animação procedural
    CameraRig.ts          câmeras 1ª/3ª pessoa com transição e anticolisão
  interaction/            contrato Interactable + escolha do alvo (puro)
  audio/AmbientAudio.ts   mar e cidade sintetizados (WebAudio)
  ui/                     HTML/CSS sobre o canvas: telas, HUD, toque
  debug/                  estatísticas de quadro, teste de desempenho, relatório
tests/
  unit/                   Vitest (Node, sem GPU)
  e2e/                    Playwright (Chromium headless)
```

## Convenções

- TypeScript estrito; nada de `any` sem justificativa.
- **Lógica pura separada do motor.** Layout, regras, matemática e escolhas
  ficam em funções sem Babylon, testáveis em Node.
- Módulos se comunicam por interfaces públicas e pelo `EventBus`. Nenhum
  módulo altera o estado interno de outro.
- Imports do Babylon são **seletivos** (`@babylonjs/core/<caminho>`) para
  reduzir o download. Quando um recurso precisa de um módulo "de efeito
  colateral", o modo `?test=1` avisa no console e o teste e2e falha.
- Física em passo fixo de 60 Hz (`deterministicLockstep`). Câmera e
  animações rodam depois da física, a cada quadro.
- Textos visíveis ao jogador em português do Brasil.
- Nenhum asset externo sem registro de origem e licença em `assets/licenses.md`.

## Lições registradas

- **Superfícies quase coplanares:** um piso texturizado 5 mm acima de outro
  sumia a poucos metros (precisão de profundidade do pós-processamento). Pisos
  elevados agora usam meio-fio só nas bordas, sem sobreposição.
- **Controlador de personagem do Havok:** o detector de apoio tem folga.
  Sem ajuste, o pulo era "segurado" pelo chão e o personagem pousava
  pairando. Corrigido com trava de 0,18 s após o pulo e "cola" no chão por
  raios sob a sola.
