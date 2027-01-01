# Spike da Fase 00: prova de viabilidade técnica

> **Código descartável.** Este diretório existe só para registrar a evidência
> usada na recomendação tecnológica (ver `docs/FASE-00-FOUNDATION.md`). Ele
> não faz parte do jogo e não deve ser reaproveitado como base.

## O que foi testado

| # | Teste | Resultado (02/12/2026) |
|---|-------|------------------------|
| 1 | Blender 5.3 como módulo Python (`bpy`, instalado via PyPI) gera um prédio procedural e exporta `.glb`, sem editor e sem GPU | OK: 972 triângulos, 3 materiais PBR, 68 KB |
| 2 | Babylon.js 9.38.1 carrega o `.glb` | OK |
| 3 | 168 instâncias do prédio + sombras em cascata (3 cascatas, mapa 2048) | OK |
| 4 | Física Havok (WASM): 20 caixas caem e param sobre o chão | OK: y final = 1,00 (caixa de 2 m apoiada no chão) |
| 5 | `PhysicsCharacterController` do Havok é criado | OK |
| 6 | Pós-processamento (bloom, FXAA, tone mapping) | OK |
| 7 | Execução e captura de tela automáticas em Chromium headless (Playwright) | OK (ver `resultado.jpg`) |
| 8 | Tempo de quadro | 276–674 ms. **Não representa o desempenho real**: o container não tem GPU e renderiza por software (SwiftShader). |

Contexto do ambiente: WebGL2 está disponível via SwiftShader. WebGPU não está
disponível neste container (`navigator.gpu` ausente), então não foi testado.

Problemas visíveis na imagem que são aceitáveis num spike: listras de
*shadow acne* nos telhados (bias de sombra sem ajuste), janelas só em uma
fachada e volumes repetitivos. A imagem prova a cadeia técnica e não
representa a direção de arte.

## Como reproduzir

```bash
# 1. Prédio procedural (precisa de Python 3.13 e ~400 MB para o bpy)
python3 -m venv .venv && .venv/bin/pip install bpy==5.3.0
.venv/bin/python -I gen_building.py -- "$PWD/public/building.glb"

# 2. Cena Babylon + Havok em Chromium headless
npm install
npm run build
npm test        # imprime as métricas em JSON e grava resultado.jpg
```

`run.cjs` depende do pacote `playwright` com Chromium instalado (no ambiente
de nuvem do Claude Code ele já vem pré-instalado).
