# ADR-0001: Tecnologia base do jogo

- **Status:** Aceito em 02/12/2026 (o proprietário delegou a escolha técnica ao Claude)
- **Data:** 02/12/2026
- **Contexto completo:** `docs/FASE-00-FOUNDATION.md`, seções 1 a 3

## Contexto

GCO: Rio Unlimited precisa rodar em Windows, celulares e navegador a partir de
um desenvolvimento conduzido principalmente pelo Claude Code, num ambiente sem
GPU, sem tela e sem editores gráficos instalados. A rede permite apenas npm e
PyPI.

## Decisão

Desenvolver o jogo em **TypeScript com Babylon.js 9** (WebGPU com fallback
WebGL2), **Havok** como motor de física e **Recast** para navegação. A
simulação fica em módulos independentes do motor. O mesmo pacote web é
distribuído como PWA (navegador), Electron (Windows) e Capacitor
(Android/iOS). Os assets são gerados ou processados com Blender headless
(`bpy`) e entregues em glTF 2.0 otimizado.

## Alternativas consideradas

| Alternativa | Motivo para não escolher agora |
|-------------|--------------------------------|
| Unreal Engine 5 | Sem exportação para navegador; conteúdo binário dependente de editor; não instalável no ambiente |
| Unity 6 | Editor e licença obrigatórios; cenas pouco editáveis fora do editor; build web pesado |
| Godot 4.6 | Web limitada ao renderizador Compatibility; C# sem exportação web; binário só via CI. **Plano B** |
| Three.js | Viável, mas exige montar física, áudio, streaming e ferramentas à parte; API instável entre versões |
| PlayCanvas, Bevy, O3DE | Ver seção 2.2 do relatório |

## Consequências

**Positivas**

- Um código para todas as plataformas.
- Ciclo completo de escrever, executar e testar dentro do ambiente do Claude
  Code, já comprovado no spike.
- Sem custo de licença nem royalties.

**Negativas**

- Teto gráfico inferior a Unreal/Unity HDRP.
- Restrições de memória em navegadores móveis.
- Streaming de mundo e IA de multidão precisam ser construídos por nós.
- Desempenho real só pode ser medido nos dispositivos do proprietário.

**Reversibilidade:** a lógica de jogo e os dados (mapa, NPCs, economia,
missões) ficam independentes do motor, o que reduz o custo de uma eventual
migração.

## Ajuste na implementação (Fase 01)

O renderizador padrão ("automático") é **WebGL2**, o único caminho testável
no ambiente de desenvolvimento (sem GPU). **WebGPU** fica como opção
experimental nas configurações até ser validado no Dell e no celular do
proprietário. Depois disso, poderá virar o padrão nos aparelhos compatíveis.
