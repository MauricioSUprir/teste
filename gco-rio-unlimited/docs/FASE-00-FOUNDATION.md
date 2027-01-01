# GCO: Rio Unlimited. Fase 00, Foundation

**Relatório técnico de fundação**
Data: 02/12/2026 · Status: **aguardando aprovação do proprietário**
Escopo deste documento: os 11 entregáveis da "Primeira Tarefa" da diretriz
mestre V1.0. Nenhum sistema do jogo foi implementado. O único código escrito é
um spike descartável de viabilidade (`spikes/fase-00-viabilidade/`).

---

## Sumário executivo

- **Recomendação:** jogo *web-first* em **TypeScript + Babylon.js 9** (WebGPU
  com fallback automático para WebGL2), física **Havok** e navegação
  **Recast**. Um único código-fonte publicado como site/PWA (navegador),
  aplicativo Windows (Electron) e aplicativos Android/iOS (Capacitor).
- **Motivo principal:** é a única opção que cobre as três plataformas exigidas,
  **incluindo o navegador**, e que o Claude Code consegue desenvolver, executar
  e testar de ponta a ponta sem editor gráfico. Isso foi **verificado na
  prática** neste ambiente (seção 1.3).
- **Principal limitação:** o teto gráfico fica abaixo de Unreal Engine 5 e Unity
  HDRP. "Realismo cinematográfico" será possível como realismo estilizado e bem
  iluminado no PC, e bem mais modesto em celulares. Não haverá Lumen/Nanite.
- **Principal gargalo do projeto:** conteúdo artístico (pessoas realistas,
  animações, veículos, áudio), não código. A estratégia de assets
  (procedural + bibliotecas CC0 + compras pontuais aprovadas) é tão importante
  quanto a escolha do motor.
- **Plano B:** Godot 4.6+ (GDScript), caso a prioridade passe a ser qualidade
  nativa no Windows/celular em vez do navegador.
- **Primeira versão jogável proposta:** um trecho de orla fictícia de ~600 × 400 m,
  com personagem em 1ª/3ª pessoa, um carro dirigível, interação básica e HUD,
  rodando no navegador de PC e de celular (seção 10).

---

## 1. Diagnóstico do ambiente de desenvolvimento

### 1.1 Máquina

| Item | Encontrado | Consequência |
|------|-----------|--------------|
| Tipo | Container Linux na nuvem (Ubuntu 24.04.5), efêmero | Tudo que importa precisa estar versionado no Git |
| CPU / RAM / disco | 4 vCPU Xeon 2,1 GHz · 15 GB RAM · ~60 GB livres | Suficiente para compilar web e gerar assets procedurais |
| **GPU** | **Nenhuma** (`/dev/dri` ausente) | Renderização só por software. **Não é possível medir FPS real aqui** |
| Tela | Nenhuma (headless); Xvfb disponível | Testes visuais só via captura automática |
| Navegador | Chromium 158 headless + Playwright 1.63 | Testes automatizados de renderização viáveis |
| WebGL2 | **Sim**, via ANGLE/SwiftShader (CPU) | Funciona, mas lento (centenas de ms por quadro) |
| WebGPU | **Não** (`navigator.gpu` ausente, mesmo com flags) | O caminho WebGPU só pode ser testado nos dispositivos do proprietário |

### 1.2 Ferramentas

| Disponível | Versão |
|-----------|--------|
| Node.js / npm / pnpm / Bun | 22.23 / 10.9 / 10.28 / 1.4 |
| Python | 3.13 |
| Rust / Cargo | 1.97 |
| GCC / Clang / CMake | 13.3 / 18.1 / 3.28 |
| Docker, ffmpeg, git-lfs, gh | 29.9 / 6.1 / 3.4 / 2.89 |
| **Blender como módulo Python (`bpy`)** | **5.3.0, instalável via PyPI** (achado importante) |

| **Ausente** | Observação |
|-------------|-----------|
| Unity Editor, Unreal Editor, Godot, Blender (aplicativo) | Não instalados |
| .NET / Mono, Emscripten | Não instalados |

**Rede.** Saída liberada apenas para registros de pacotes (npm, PyPI) e alguns
serviços conectados. Resultados das sondagens:

- Downloads de binários do GitHub (releases do Godot): **403**.
- Sites da Unity, Epic/Unreal e Blender: **bloqueados**.
- Bibliotecas de assets (Poly Haven, ambientCG, Kenney): **bloqueadas**.
- CDNs (jsDelivr, unpkg) e OpenStreetMap/Overpass: **bloqueados**.
- npm, PyPI e Hugging Face: **acessíveis**.

Consequência: Unity, Unreal e Godot **não podem ser instalados aqui**. Só
poderiam ser usados via GitHub Actions ou na máquina do proprietário. Assets
externos precisam ser trazidos pelo proprietário ou liberados por configuração
de rede do ambiente.

**Repositório.** O `mauriciosuprir/teste` já contém outros projetos (jogo
"Caso Dantès" na raiz e robôs do BeautyNow que fazem commits automáticos a cada
10 minutos). Não é um bom lar definitivo para uma franquia de longo prazo.
Por isso este material foi colocado na subpasta `gco-rio-unlimited/`, e a
pergunta 1 da seção 11 propõe um repositório dedicado.

### 1.3 Prova de viabilidade executada (spike)

Para não recomendar uma tecnologia "no papel", a cadeia completa foi executada
neste container. Detalhes e instruções de reprodução estão em
`spikes/fase-00-viabilidade/README.md`.

| Teste | Resultado |
|-------|-----------|
| `bpy` gera prédio procedural (lajes, janelas, guarda-corpos) e exporta glTF | **OK**: 972 triângulos, 3 materiais PBR, 68 KB |
| Babylon.js 9.38 carrega o glTF e cria 168 instâncias | **OK** |
| Sombras em cascata (3 cascatas, 2048 px) | **OK** |
| Havok: 20 corpos rígidos caem e repousam no chão | **OK** (y final = 1,00, exato para caixa de 2 m) |
| `PhysicsCharacterController` (Havok) | **OK** (instanciado) |
| Pós-processamento (bloom, FXAA, tone mapping) | **OK** |
| Captura de tela automática em Chromium headless | **OK** (`resultado.jpg`) |
| Tempo de quadro | 276–674 ms, **sem valor como medida de desempenho** (CPU, sem GPU) |
| Tamanho do bundle importando o pacote inteiro | 8 MB minificado. Em produção serão necessários imports seletivos (tree-shaking) e divisão de código |

**Conclusão do diagnóstico:** com Babylon.js, o Claude Code consegue escrever,
compilar, executar, capturar a tela e testar automaticamente o jogo neste
ambiente. Também consegue gerar modelos 3D procedurais com Blender headless.
**Não consegue** medir desempenho real nem testar WebGPU. Isso exigirá uma
página de benchmark executada pelo proprietário em hardware real a cada marco.

---

## 2. Comparação dos motores gráficos

Notas de 1 (fraco) a 5 (excelente) **para este projeto específico**: mundo
aberto, Windows + celular + navegador, desenvolvido principalmente pelo
Claude Code.

| Critério | Unreal 5 | Unity 6 | Godot 4.6 | **Babylon.js 9** | Three.js r187 |
|----------|:-------:|:------:|:---------:|:---------------:|:------------:|
| Qualidade gráfica (teto) | **5** Lumen, Nanite, MetaHuman | 4 HDRP / URP | 3,5 desktop (Forward+, SDFGI); 2,5 na web | 3 PBR, CSM, SSAO, SSR, IBL, WebGPU | 3 equivalente, mais montagem manual |
| Desempenho | 5 desktop; pesado no celular | 4 ótimo no celular | 3,5 | 3 limitado por JS e pelos navegadores | 3 |
| Windows | 5 | 5 | 5 | 4 via Electron/Tauri | 4 via Electron/Tauri |
| Android / iOS | 3 possível, pesado | **5** | 4 | 3 via navegador/Capacitor; memória restrita no iOS | 3 |
| **Navegador** | **1** sem exportação web desde a 4.24 | 3 builds pesados, carga lenta | 2,5 só renderizador Compatibility; C# não exporta para web | **5** nativo | **5** nativo |
| Renderização de mundo aberto | **5** World Partition, HLOD | 3,5 | 2,5 | 3 LOD, instâncias, occlusion queries; o resto é feito por nós | 3 |
| Física de veículos | 5 Chaos Vehicles | 4 WheelCollider | 3 VehicleBody3D / Jolt | 3 Havok; veículo por raycast próprio | 3 Rapier tem controlador de veículo pronto |
| Inteligência artificial | 5 StateTree, Mass AI | 4 | 3 | 3 Recast; lógica própria | 3 |
| Streaming de mapas | 5 | 3 Addressables | 2 | 3 AssetContainer; sistema próprio | 2,5 tudo próprio |
| **Facilidade para o Claude Code** | **1** assets binários, editor obrigatório, não instalável aqui | 2 C# texto, mas cenas YAML com GUIDs, editor e licença exigidos | 3,5 cenas em texto, mas binário só via CI | **5** TypeScript puro, testado aqui | 4,5 idem, mais código de cola |
| Dependência de editor gráfico | Alta | Alta | Média | **Baixa** (Inspector opcional) | Baixa |
| Custo / licença | Grátis até US$ 1 mi de receita bruta vitalícia por produto, depois 5% | Personal grátis até US$ 200 mil; Pro US$ 2.310/ano/assento | MIT, grátis | **Apache-2.0 + Havok MIT, grátis** | MIT + Rapier Apache-2.0 |
| Recursos externos | Fab (enorme) | Asset Store (enorme) | Pequena | glTF universal (Sketchfab, Poly Haven etc.) | glTF universal |
| Escalabilidade (equipe/conteúdo) | 5 | 4,5 | 3,5 | 3 | 3 |
| Manutenção | 3 upgrades pesados | 3 rotatividade de pacotes | 4 | **4,5** forte retrocompatibilidade | 3 quebras de API frequentes |

### 2.1 Leitura por opção

**Unreal Engine 5.** É o melhor motor para realismo cinematográfico em mundo
aberto e seria a escolha óbvia de um estúdio AAA. Para este projeto ele falha
em dois requisitos centrais:

- não exporta para navegador (o suporte a HTML5 foi removido do motor na 4.24);
- quase todo o conteúdo vive em arquivos binários (`.uasset`/`.umap`)
  editáveis só no editor, que não pode ser instalado nem operado aqui.

O Claude Code poderia escrever C++, mas não construir fases, materiais, árvores
de animação e Blueprints. Caberia em um futuro com equipe humana e foco em
PC/console.

**Unity 6.** É forte em celular e tem uma Asset Store enorme. Os scripts em C#
são texto, mas cenas e prefabs são YAML com referências por GUID, frágeis para
edição fora do editor. A licença exige ativação. O build web existe, mas é
pesado para mundo aberto. Custo: grátis até US$ 200 mil de receita mais
financiamento; acima disso, Pro a US$ 2.310/ano por assento, com reajuste de 5%
desde janeiro/2026. Pela página da Unity, o Havok deixa de estar incluso nos
planos a partir do Unity 6.3.

**Godot 4.6.** É totalmente livre (MIT), com cenas e scripts em texto, o que é
ótimo para IA. Os pontos fracos para este projeto:

- na web, roda só com o renderizador Compatibility (WebGL2), bem inferior ao
  desktop;
- projetos em C# ainda não exportam para web na 4.6 (previsto para 4.7 ou
  depois);
- não traz streaming de mundo aberto e usa precisão simples por padrão;
- o binário não pode ser baixado aqui, então todo build e teste passaria pelo
  GitHub Actions, com ciclo de feedback lento.

É o **Plano B** recomendado.

**Babylon.js 9.** É um motor completo em TypeScript (Microsoft, Apache-2.0)
com tudo de que um jogo de mundo aberto precisa já integrado:

- renderização: WebGPU + WebGL2, PBR, sombras em cascata, SSAO2, SSR, luzes
  agrupadas (*clustered*), *snapshot rendering* em WebGPU, *frame graph*;
- física Havok com controlador de personagem;
- áudio espacial (AudioEngine v2), navegação Recast, glTF completo;
- `AssetContainer` para carregar e descarregar regiões;
- `SceneOptimizer` para degradação automática de qualidade;
- Inspector para depuração visual.

Tem política forte de retrocompatibilidade entre versões. Todos esses módulos
foram confirmados no pacote instalado.

**Three.js r187.** É a biblioteca 3D web mais popular, com o maior
ecossistema. É um renderizador, não um motor: física (Rapier), navegação,
áudio avançado, streaming, carregamento e ferramentas de depuração precisariam
ser montados com bibliotecas separadas. A API quebra com frequência entre
versões mensais. É uma boa escolha técnica, mas exigiria mais código de
integração para manter ao longo dos anos.

**WebGPU.** É uma API gráfica, não um motor: Babylon.js e Three.js a usam por
baixo. Situação conhecida (fonte: web.dev, nov/2025):

- Chrome/Edge desktop: suportado;
- Android: Chrome 121+, Android 12+, GPUs Qualcomm/ARM;
- Safari 26 (iOS/iPadOS/macOS 26): suportado;
- Firefox: Windows a partir da 141, Macs ARM a partir da 145; Linux e Android
  ainda incompletos.

**O fallback para WebGL2 é obrigatório.** O Babylon.js faz isso com o mesmo
código.

### 2.2 Outras alternativas avaliadas

| Alternativa | Por que não é a principal |
|-------------|--------------------------|
| **PlayCanvas** (motor MIT) | Ótimo desempenho em celular, mas o fluxo de trabalho gira em torno de um editor proprietário na nuvem |
| **Bevy** (Rust, ECS, só código) | Muito amigável para IA, mas a API muda a cada ~3–4 meses, não tem editor e o ecossistema ainda é imaturo para mundo aberto |
| **O3DE** (Apache-2.0) | Pesado, comunidade pequena, depende de editor |
| **Unreal + Pixel Streaming** | Navegador recebe vídeo de GPUs na nuvem, com custo por hora de jogo por jogador. Inviável para distribuição ampla |

---

## 3. Recomendação tecnológica

### 3.1 Stack proposta

| Camada | Escolha | Licença |
|--------|---------|---------|
| Linguagem | TypeScript (modo `strict`) | Apache-2.0 |
| Motor | Babylon.js 9.x (WebGPU, fallback WebGL2) | Apache-2.0 |
| Física | Havok (`@babylonjs/havok`) | MIT |
| Navegação | Recast (plugin de navegação do Babylon) | zlib |
| Build / dev server | Vite | MIT |
| Testes | Vitest (lógica) + Playwright (renderização/fluxo) | MIT / Apache-2.0 |
| UI | DOM sobreposto (HTML/CSS) + Preact para menus e celular | MIT |
| Assets | Blender headless (`bpy`) + glTF 2.0 + glTF-Transform (Meshopt, KTX2) | GPL (ferramenta, não vai no jogo) / MIT |
| Desktop | Electron (Chromium fixo, comportamento previsível de WebGPU) | MIT |
| Celular | Capacitor (Android/iOS) e/ou PWA | MIT |
| Versionamento | Git + Git LFS para binários | — |

### 3.2 Justificativa

1. **Cobre as três plataformas com um só código**, incluindo o navegador, o
   requisito que elimina Unreal e enfraquece Unity e Godot.
2. **Desenvolvimento autônomo verificável:** o Claude Code compila, executa,
   captura a tela e testa tudo aqui, sem editor gráfico (comprovado no spike).
   Isso torna confiável o protocolo da diretriz ("nunca declarar concluído sem
   verificar").
3. **Custo de licença zero**, sem royalties.
4. **Motor completo em vez de biblioteca:** menos código de integração e mais
   estabilidade a longo prazo que Three.js.
5. **Lógica do jogo independente do motor** (seção 5). Se um dia o projeto
   migrar para Unreal ou Godot, mapa, NPCs, economia, missões e simulação são
   aproveitados.

### 3.3 Limitações que precisam ser aceitas

- **Teto gráfico.** Sem iluminação global dinâmica nível Lumen nem geometria
  virtualizada nível Nanite. O realismo virá de boa iluminação (céu físico,
  IBL, sombras, AO, reflexos), materiais PBR e pós-processamento. No PC, a meta
  realista é "bonito e crível"; no celular, bem mais simples.
- **Celulares, sobretudo iPhone.** Navegadores móveis têm limites de memória
  mais rígidos, o que exige streaming agressivo e orçamento estrito de texturas.
- **Desempenho de JavaScript.** Centenas de NPCs e veículos exigem simulação em
  níveis de detalhe, estruturas compactas (TypedArrays) e Web Workers.
- **Tamanho de download.** Compressão obrigatória (KTX2/Basis, Meshopt) e cache
  local.
- **Não consigo medir desempenho real** neste ambiente. Cada marco terá uma
  página de benchmark para o proprietário executar.
- **Lojas de aplicativos.** A Apple pode recusar aplicativos que considere
  "apenas um site empacotado". Um jogo completo normalmente passa, mas é um
  risco a validar.

### 3.4 Plano B: Godot 4.6+

Escolher Godot se o proprietário decidir que **Windows e celular nativos** são
a prioridade e que a versão de navegador pode ser inferior ou opcional. Custos
dessa escolha: builds e testes só via GitHub Actions (ciclo mais lento), web
com qualidade reduzida e uso de GDScript em vez de C#.

---

## 4. Estratégia multiplataforma

### 4.1 Uma base, quatro empacotamentos

```
                 ┌─────────────────────────────┐
                 │  Jogo (TypeScript + Babylon) │
                 └──────────────┬──────────────┘
      ┌──────────────┬──────────┴───────┬──────────────────┐
  Navegador/PWA    Windows           Android              iOS
  (site estático)  (Electron)        (Capacitor ou TWA)   (Capacitor)
```

- **Navegador:** site estático + PWA (instalável, com cache offline dos assets
  via Service Worker).
- **Windows:** Electron com Chromium fixo. Garante WebGPU e o mesmo
  comportamento em todas as máquinas; permite salvar em arquivo e, no futuro,
  integrar com Steam. Alternativa mais leve: Tauri (usa o WebView2 do sistema).
- **Android:** Capacitor (WebView) ou TWA (roda no próprio Chrome, herdando o
  suporte a WebGPU). Decisão na Fase 04, com testes.
- **iOS:** Capacitor (WKWebView; WebGPU a partir do iOS 26).

### 4.2 Camada de plataforma

O código do jogo nunca acessa diretamente APIs de plataforma. Interfaces
pequenas isolam:

- `Storage`: IndexedDB no navegador, arquivo no Electron, Preferences/arquivo
  no Capacitor;
- `Input`: teclado/mouse, gamepad e toque, mapeados para ações (`acelerar`,
  `interagir`, `pular` etc.), com remapeamento configurável;
- `Capabilities`: WebGPU/WebGL2, memória do dispositivo, tela, toque, idioma;
- `Lifecycle`: pausar ao minimizar, retomar e salvar ao fechar.

### 4.3 Perfis gráficos

| Perfil | Alvo típico | Escala de render | Sombras | Distância de visão | AO / SSR | Densidade de NPCs |
|--------|-------------|------------------|---------|--------------------|----------|-------------------|
| Low | Celular intermediário | 50–70% dinâmica | 1 cascata, 1024 | Curta | Não / Não | Baixa |
| Medium | Celular topo / notebook integrado | 70–90% dinâmica | 2 cascatas | Média | SSAO leve / Não | Média |
| High | PC com GPU dedicada de entrada | 100% | 3 cascatas, 2048 | Longa | Sim / Sim | Alta |
| Ultra | PC com GPU intermediária ou superior | 100%+ | 4 cascatas, 4096 | Muito longa | Alta qualidade | Máxima |
| Cinematic | Captura de imagens, modo foto | Supersampling | Máxima | Máxima | Máxima + DoF | Máxima (FPS não garantido) |

Na primeira execução, um teste rápido escolhe o perfil inicial. Durante o
jogo, a **resolução dinâmica** ajusta a escala de render para manter a taxa de
quadros alvo. O jogador pode sobrescrever qualquer opção.

---

## 5. Arquitetura preliminar

### 5.1 Princípios

1. **Simulação separada da renderização.** O núcleo de simulação (mundo,
   NPCs, trânsito, economia, clima, missões, save) é TypeScript puro, sem
   importar Babylon. Isso permite testá-lo em Node sem GPU, usá-lo no futuro em
   um servidor multiplayer e portá-lo para outro motor se necessário.
2. **Passo fixo de simulação** (física a 60 Hz; IA em frequências menores,
   conforme o nível de detalhe) com renderização interpolada.
3. **Módulos com interfaces explícitas.** Cada "Engine" da diretriz vira um
   módulo com API pública documentada; módulos se comunicam por interfaces e
   por um **barramento de eventos tipado**, nunca por acesso a estado interno.
4. **Orientado a dados.** Veículos, arquétipos de NPC, lojas, itens, empregos e
   missões são definidos em arquivos de dados com esquema validado, não em
   código.
5. **Níveis de detalhe para tudo:** gráficos (LOD/HLOD) e também simulação.
   - Perto (< ~80 m): física, animação e percepção completas.
   - Médio (~80–300 m): movimento cinemático e atualização reduzida.
   - Longe ou fora da tela: só agenda e estatísticas (o NPC "existe" na rotina,
     sem custo gráfico).
6. **Origem flutuante.** A cada X metros o mundo é recentrado no jogador para
   evitar tremores de precisão em float32 numa cidade de vários quilômetros.
7. **Determinismo onde possível** (geradores aleatórios com semente). Facilita
   testes e um futuro multiplayer.

### 5.2 Módulos

| Módulo (diretório) | Responsabilidade | Engine da diretriz |
|--------------------|------------------|--------------------|
| `core` | Laço do jogo, tempo, eventos, entidades/componentes, configuração, RNG, logs | Arquitetura |
| `platform` | Entrada, armazenamento, capacidades, ciclo de vida | Multiplataforma |
| `render` | Inicialização do motor, perfis, materiais, pós-processamento, céu, água | Graphics |
| `world` | Grade de células, streaming, terreno, ruas, prédios procedurais, vegetação, origem flutuante | World |
| `physics` | Fachada sobre o Havok: camadas de colisão, raycasts, gatilhos | Base |
| `character` | Controlador, máquina de estados de animação, câmeras 1ª/3ª pessoa, atributos | Character |
| `vehicle` | Dinâmica (suspensão por raycast, modelo de pneu), definições, câmeras, danos | Vehicle |
| `city` | Trânsito, semáforos, pedestres, transporte público, horários | Living City |
| `npc` | Identidade, rotinas, IA por utilidade/árvores, memória, diálogos | NPC Intelligence |
| `economy` | Livro-razão, contas, empregos, lojas, imóveis | Economy |
| `interaction` | Interface `Interactable`, foco, prompts | Interaction |
| `environment` | Hora do dia, clima, vento | Environment |
| `audio` | Mixagem, áudio espacial, ambientes, rádio | Audio |
| `ui` | HUD, menus, configurações, acessibilidade | Interface |
| `phone` | Aplicativos do GCO Phone | GCO Phone |
| `story` | Missões, objetivos, diálogos, cinemáticas | Story |
| `activities` | Atividades e colecionáveis | Life & Activities |
| `save` | Serialização, versões, migrações, autosave | Save |
| `debug` | Inspector, overlay de desempenho, comandos de teste | Ferramentas |

### 5.3 Contratos ilustrativos (rascunho)

```ts
// Todo sistema segue o mesmo ciclo de vida.
interface GameSystem {
  readonly id: string;
  init(ctx: GameContext): Promise<void>;
  fixedUpdate?(dt: number): void;              // simulação em passo fixo
  update?(dt: number, alpha: number): void;    // apresentação/interpolação
  dispose(): void;
}

// Interação universal: carro, porta, NPC e caixa eletrônico usam o mesmo contrato.
interface Interactable {
  readonly interactionId: string;
  getPrompt(actor: ActorRef): InteractionPrompt | null;  // null = indisponível
  interact(actor: ActorRef, action: string): void;
}

// Cada módulo salva e restaura apenas o próprio estado, com versão e migração.
interface SaveParticipant<T> {
  readonly key: string;     // ex.: "economy"
  readonly version: number;
  save(): T;
  load(data: T): void;
  migrate?(from: number, data: unknown): T;
}
```

### 5.4 Estado, eventos e configuração

- **Estado:** cada módulo é dono do próprio estado. Leitura cruzada só por API
  pública; escrita cruzada só por comandos ou eventos.
- **Eventos:** barramento tipado (`EventBus<GameEvents>`), por exemplo
  `vehicle:entered`, `economy:transaction`, `time:hourChanged`,
  `weather:changed`.
- **Configuração:** arquivos de dados versionados validados por esquema
  (ex.: Zod). Configurações do jogador são salvas separadamente do progresso.
- **IA generativa para personagens importantes:** somente via servidor
  intermediário (a chave nunca vai ao cliente), opcional, com cache e com
  diálogo roteirizado de reserva quando offline. É o mesmo padrão já usado no
  projeto "Caso Dantès" deste repositório.

### 5.5 Testes, build e distribuição

- **Testes unitários (Vitest)** para núcleo, economia, NPCs, save e dinâmica
  veicular, rodando em Node sem GPU.
- **Testes de integração (Playwright, headless)** para carregar o jogo, entrar
  no carro, dirigir X metros e comparar capturas de tela com referências.
- **Benchmark manual** executado pelo proprietário em hardware real a cada
  marco, com resultados registrados em `docs/benchmarks/`.
- **CI (GitHub Actions)** com typecheck, lint, testes e build a cada push;
  pré-visualização web publicada para jogar no PC e no celular.
- **Build:** Vite gera o pacote web. Electron e Capacitor reutilizam o mesmo
  pacote.

---

## 6. Estrutura de diretórios proposta

```
gco-rio-unlimited/
├── README.md
├── docs/
│   ├── FASE-00-FOUNDATION.md      ← este documento
│   ├── adr/                       ← decisões arquiteturais registradas
│   ├── design/                    ← game design, narrativa, mapa, bairros
│   ├── tech/                      ← convenções de código, módulos, pipeline
│   └── benchmarks/                ← resultados em hardware real
├── src/
│   ├── main.ts                    ← composição: cria e liga os módulos
│   ├── core/  platform/  render/  world/  physics/
│   ├── character/  vehicle/  city/  npc/  economy/
│   ├── interaction/  environment/  audio/  ui/  phone/
│   ├── story/  activities/  save/  debug/
├── data/                          ← definições (veículos, NPCs, lojas, missões)
│   └── schemas/
├── assets/
│   ├── source/                    ← fontes (.blend gerados, texturas originais) via Git LFS
│   └── licenses.md                ← origem e licença de cada asset externo
├── public/                        ← assets otimizados servidos ao jogo
├── tools/
│   ├── assetgen/                  ← scripts bpy (prédios, ruas, mobiliário)
│   ├── pipeline/                  ← otimização glTF/KTX2, empacotamento de células
│   └── worldgen/                  ← geração do mapa e das células
├── tests/
│   ├── unit/
│   └── e2e/
├── apps/
│   ├── desktop/                   ← Electron
│   └── mobile/                    ← Capacitor
└── spikes/                        ← experimentos descartáveis (como o da Fase 00)
```

---

## 7. Estratégia de obtenção de recursos 3D

O conteúdo é o gargalo, por isso a estratégia tem camadas, da mais barata e
controlável para a mais cara.

| Camada | Para quê | Origem | Custo | Observações |
|--------|----------|--------|-------|-------------|
| 1. Procedural (código) | Prédios, quadras, ruas, calçadas, postes, terreno, distribuição de vegetação | Scripts `bpy` (comprovado) + geração em tempo de execução | Zero | Uma "gramática de fachadas" por bairro: art déco de orla, sobrados históricos, torres modernas, casas de encosta. Evita cidade de cubos repetidos |
| 2. Bibliotecas CC0 | Texturas PBR, céus HDRI, mobiliário urbano, vegetação | Poly Haven, ambientCG (CC0) | Zero | **Sites bloqueados neste container**: precisam ser liberados ou baixados pelo proprietário |
| 3. Personagens humanos | Protagonista, NPCs | MakeHuman/MPFB (modelos exportados CC0), malhas base CC0 | Zero a médio | O ponto mais difícil. Humanos realistas convincentes provavelmente exigirão compra ou contratação (com aprovação) |
| 4. Animações | Andar, correr, dirigir, sentar, conversar | Mixamo (gratuito, conta Adobe; uso em jogo permitido, sem redistribuir os arquivos brutos), bancos de mocap livres | Zero | Requer download manual pelo proprietário |
| 5. Veículos | Carros, motos, ônibus | Modelagem procedural/semiprocedural + modelos licenciados | Zero a médio | Sempre **fictícios**: sem marcas, logotipos ou desenhos reconhecíveis de fabricantes reais |
| 6. IA generativa 3D | Props variados | Modelos abertos (ex.: TRELLIS, licença MIT) via Hugging Face (já conectado), ou serviços pagos | GPU por hora ou assinatura | Qualidade variável. Exige verificação da licença de cada modelo e aprovação de custo |
| 7. Compra/encomenda | Protagonista, peças-chave | Lojas (Sketchfab, Fab) ou artistas | Pago | **Somente com aprovação explícita** |

**Geografia.** A cidade é fictícia. Recomendo desenhar o mapa macro (baía,
lagoa, morros, orla, túneis) como arquivo vetorial próprio, inspirado no
relevo do Rio, sem copiar ruas reais. Dados públicos (relevo Copernicus/SRTM,
OpenStreetMap) podem servir de referência visual. Se dados do OpenStreetMap
forem incorporados ao jogo, a licença ODbL exige atribuição e pode exigir
compartilhar a base derivada.

**Propriedade intelectual.** Evitar marcas, logotipos, pessoas reais e
monumentos protegidos. Exemplo concreto: a imagem do Cristo Redentor tem uso
comercial controlado pela Arquidiocese do Rio; o jogo deve usar um monumento
fictício equivalente. Todo asset externo será registrado em
`assets/licenses.md` com origem e licença.

**Áudio.** Motores sintetizados (WebAudio) e gravações CC0, com conferência de
licença arquivo a arquivo. Música e rádios: composição original ou licença
explícita.

---

## 8. Estimativa de complexidade

Para referência: jogos AAA de mundo aberto envolvem centenas ou milhares de
profissionais por vários anos. Este projeto não deve ser comparado a isso. Com
o Claude Code, o código avança rápido; **arte, animação, áudio, roteiro e testes
de sensação de jogo** limitam o ritmo, e boa parte depende do proprietário
(feedback, testes em dispositivos, aprovações e eventual orçamento).

### Por sistema

| Sistema | Complexidade | Principal dificuldade |
|---------|--------------|-----------------------|
| Streaming de mundo + geração da cidade | Muito alta | Variedade visual sem repetição; orçamento de memória |
| Personagem (controle + animação) | Alta | Qualidade das animações e transições |
| Veículo terrestre | Alta | "Sensação" ao dirigir; exige muitas iterações com o proprietário |
| Trânsito + pedestres | Muito alta | Desempenho com centenas de agentes; malha viária |
| IA de NPCs com rotinas e memória | Muito alta | Escala; credibilidade |
| Ambiente (dia/noite, clima, água) | Média-alta | Shaders e desempenho em celular |
| Economia | Média | Balanceamento |
| GCO Phone | Média | Volume de telas |
| Save | Média | Versionamento e migrações |
| Áudio | Média | Conteúdo sonoro |
| História e missões | Muito alta | Roteiro, cinemáticas e conteúdo |
| Multiplayer (futuro) | Muito alta | Servidores, segurança, custo recorrente |

### Por fase (ordem de grandeza)

Os prazos supõem sessões de desenvolvimento frequentes e feedback do
proprietário em poucos dias. São estimativas grosseiras, para revisar ao fim de
cada fase.

| Fase | Complexidade | Ordem de grandeza |
|------|--------------|-------------------|
| 01 First Playable | Média | 3–6 semanas |
| 02 Living District | Alta | 2–4 meses |
| 03 Alpha | Muito alta | 4–8 meses |
| 04 Beta | Muito alta | 6–12 meses |
| 05 Versão 1.0 | Depende do escopo fechado | — |

---

## 9. Principais riscos

| # | Risco | Prob. | Impacto | Mitigação |
|---|-------|-------|---------|-----------|
| 1 | Expectativa de realismo acima do teto técnico de web/celular | Alta | Alto | Definir referência visual por plataforma; fatia vertical visual já na Fase 01; perfis gráficos |
| 2 | Falta de conteúdo artístico (humanos, animações, veículos) | Alta | Alto | Pipeline procedural, CC0, orçamento definido cedo para peças-chave |
| 3 | Desempenho e memória em celulares (principalmente iOS) | Alta | Alto | Orçamentos por perfil, streaming, testes em aparelhos reais desde a Fase 01 |
| 4 | Sem GPU no ambiente de desenvolvimento | Certa | Médio | Página de benchmark, overlay de desempenho, relatórios do proprietário |
| 5 | Crescimento descontrolado de escopo | Alta | Alto | Critérios de aceite por fase; nenhuma fase começa sem a anterior aprovada |
| 6 | **Propriedade intelectual.** O nome "Grand City Odyssey"/"GCO" pode ser considerado próximo de uma franquia famosa do mesmo gênero; o mesmo vale para monumentos reais, marcas e veículos | Média | Alto | Busca de marca (INPI e, se houver distribuição internacional, USPTO/EUIPO) **antes** de investir em identidade visual; tudo no jogo fictício |
| 7 | Representação de comunidades e bairros reais | Média | Médio | Evitar estereótipos; retratar comunidades como bairros vivos e diversos; revisão por pessoas da cidade |
| 8 | Aceitação em lojas de aplicativos (Apple) de app baseado em web | Média | Médio | Testar publicação cedo (TestFlight); PWA como alternativa |
| 9 | Rede restrita no ambiente: binários e assets externos bloqueados | Certa | Médio | Liberar hosts específicos ou o proprietário enviar arquivos; Git LFS |
| 10 | Repositório compartilhado com outros projetos e robôs que fazem commits a cada 10 min | Certa | Médio | Repositório dedicado |
| 11 | Instabilidade de WebGPU em alguns aparelhos/navegadores | Média | Médio | Fallback WebGL2 automático; lista de bloqueio de drivers problemáticos |
| 12 | Custo, latência e moderação de IA generativa em NPCs | Média | Médio | Só para personagens-chave; cache; reserva offline; filtros de conteúdo |
| 13 | Coerência do código ao longo de anos de desenvolvimento por IA | Média | Alto | ADRs, convenções, testes, CI e revisão a cada fase |

---

## 10. Escopo da primeira versão jogável (Fase 01)

### Entra

- **Cenário:** trecho de orla fictícia de ~600 × 400 m:
  - avenida beira-mar com duas pistas por sentido e canteiro central;
  - calçadão com padrão de ondas, faixa de areia e mar com ondulação simples;
  - 3–4 quarteirões com 20–30 prédios procedurais em 2–3 estilos;
  - morro ao fundo como cenário, não navegável.
- **Personagem:** modelo provisório com andar, correr, sprint, pular e agachar;
  colisões, rampas e escadas; câmeras em 1ª e 3ª pessoa com transição suave.
- **Controles:** teclado/mouse, gamepad e **toque básico no celular** (para
  validar o celular desde o início).
- **Veículo:** um carro popular fictício com:
  - entrar e sair;
  - suspensão por raycast, aceleração, freio, ré, freio de mão e direção
    sensível à velocidade;
  - câmeras interna e externa;
  - faróis, buzina, velocímetro e som de motor sintetizado.
- **Interação v0:** interface `Interactable` usada pela porta do carro e por
  mais um objeto (por exemplo, um quiosque da orla).
- **Iluminação:** sol, céu, sombras em cascata, IBL; horário ajustável no menu
  de depuração. O ciclo dia/noite completo fica para a Fase 02.
- **Interface:** tela de título, HUD (velocímetro, aviso de interação), menu de
  pausa com perfis Low/Medium/High, volume e controles. As configurações ficam
  salvas.
- **Engenharia:** TypeScript estrito, testes unitários e de integração, CI,
  overlay de desempenho, página de benchmark e pré-visualização web publicada.

### Não entra

NPCs, trânsito, clima, ciclo dia/noite completo, economia, celular do jogo,
missões, save de progresso, interiores, multiplayer.

### Critérios de aceite (a confirmar com o hardware do proprietário)

- PC com GPU dedicada de entrada, 1080p, perfil High: **60 FPS** estáveis.
- Celular Android intermediário recente, perfil Low: **30 FPS**.
- Carregamento inicial em banda larga: **< 15 s**.
- Todos os testes automatizados passando no CI.
- Proprietário consegue jogar a pré-visualização no PC e no celular e aprova a
  sensação de andar e dirigir.

---

## 11. Perguntas técnicas indispensáveis ao proprietário

1. **Repositório:** criar um repositório dedicado (ex.: `gco-rio-unlimited`)?
   Recomendado. Este já hospeda outros projetos e robôs automáticos.
2. **Tecnologia:** aprova a stack recomendada (Babylon.js, web-first) ou prefere
   o Plano B (Godot)?
3. **Plataforma prioritária:** qual define o teto visual, PC Windows, celular ou
   navegador? Elas competem entre si.
4. **Hardware de teste:** quais aparelhos você tem (PC: processador, placa de
   vídeo e RAM; modelos de celular Android/iPhone)? Sem isso as metas de
   desempenho são chute.
5. **Distribuição e modelo de negócio:** site próprio, Steam, Play Store, App
   Store? Gratuito, pago, compras internas? Afeta licenças e arquitetura.
6. **Orçamento:** há verba para assets ou serviços (principalmente personagens
   humanos e animações)? Valor aproximado mensal ou total?
7. **Assets externos:** posso solicitar a liberação de hosts específicos
   (ex.: polyhaven.com, ambientcg.com) neste ambiente, ou você prefere baixar e
   enviar os arquivos?
8. **Nome e marca:** "Grand City Odyssey / GCO" já passou por busca de marca?
   Recomendo fazer antes de criar logotipo e identidade visual.
9. **Tom e classificação etária:** o jogo terá combate e crime, ou o foco é
   vida, exploração e atividades? Qual classificação indicativa (ClassInd)
   pretendida? Isso muda IA, missões e física de danos.
10. **Protagonista:** você já tem nome, aparência e história, ou quer que eu
    proponha opções para aprovação?
11. **Fidelidade ao Rio:** nomes de bairros reais ou fictícios? Monumentos reais
    ou equivalentes fictícios (recomendado)?
12. **Idiomas:** só português, ou também inglês/espanhol? A internacionalização
    é barata se feita desde o início.
13. **IA generativa em NPCs:** aceita custo recorrente de API por jogador e
    necessidade de conexão para esses diálogos?

---

## Próxima etapa

Após as respostas e a aprovação:

1. Registrar a decisão final no ADR-0001 (hoje "Proposto").
2. Criar o repositório e o esqueleto do projeto (Vite + TS + Babylon + Havok +
   testes + CI).
3. Iniciar a **Fase 01, First Playable**, com marcos curtos: terreno e
   personagem → câmeras → carro → orla procedural → HUD/menus → benchmark.

---

### Fontes consultadas (licenças e suporte)

- Unity: [Changes to Unity subscription plans and pricing](https://unity.com/products/pricing-updates)
- Unreal: [Unreal Engine License](https://www.unrealengine.com/license) ·
  [Royalty reporting](https://www.unrealengine.com/news/unreal-engines-improved-royalty-reporting-system)
- Godot: [Godot 4.6](https://godotengine.org/releases/4.6/) ·
  [Fórum: exportação C# para web](https://forum.godotengine.org/t/is-there-an-update-on-exporting-c-projects-to-web/128821) ·
  [Proposta Godot 4.6 + .NET 10 / web](https://github.com/godotengine/godot-proposals/discussions/13076)
- WebGPU: [web.dev, WebGPU is now supported in major browsers](https://web.dev/blog/webgpu-supported-major-browsers)
- Licenças de pacotes npm conferidas via `npm view <pacote> license` em 02/12/2026.
