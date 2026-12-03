# GCO: Rio Unlimited

Franquia **Grand City Odyssey**. Jogo original de ação e aventura em mundo
aberto 3D, ambientado numa cidade fictícia inspirada no Rio de Janeiro.
Feito para a web (TypeScript + Babylon.js + Havok) e preparado para Windows,
Android e iOS com o mesmo código.

![Cidade viva: trânsito, pedestres e o jogador](docs/imagens/etapa2-51-avenida-com-transito.jpg)
![Orla fictícia vista do alto](docs/imagens/etapa1-10-orla-aerea.jpg)
![Pôr do sol](docs/imagens/etapa1-15-por-do-sol.jpg)

## Jogar

**Link público:** https://gco-rio-unlimited.onrender.com
(site estático no Render; atualiza sozinho a cada envio da branch
`claude/tender-cerf-30guoq`).

## Estado atual

**Etapa 2 (cidade viva e jogável) em andamento, primeira versão de tudo no ar:**
bairro em grade atrás da orla, carros dirigíveis com física, pedestres com
corpo, roupas e animações, trânsito com IA, soco e pistola, polícia com
nível de alerta, dinheiro, HUD próprio, minimapa, hospital e delegacia.
Etapa 1 (gráfico) concluída. Detalhes em [`docs/FASE-01-PLANO.md`](docs/FASE-01-PLANO.md).

| Fase | Nome | Status |
|------|------|--------|
| 00 | Foundation | Aprovada |
| 01 | First Playable | Em andamento (M1 e Etapa 1 concluídos; Etapa 2 em primeira versão) |
| 02 | Living District | — |
| 03 | Rio Unlimited Alpha | — |
| 04 | Rio Unlimited Beta | — |
| 05 | Version 1.0 | — |
| 06 | Expansion | — |

## Como rodar

```bash
cd gco-rio-unlimited
npm install
npm run dev
```

Abra o endereço mostrado no terminal. Para testar no celular, use o endereço
de rede (ex.: `http://192.168.0.10:5173`) com o celular no mesmo Wi-Fi.

## Controles

| Ação | Teclado e mouse | Controle | Celular |
|------|-----------------|----------|---------|
| Mover | W A S D | analógico esquerdo | arrastar à esquerda |
| Olhar | mouse | analógico direito | arrastar à direita |
| Sprint | Shift | RB / R1 ou L3 | Correr |
| Pular | Espaço | A / ✕ | Pular |
| Agachar | C | B / ○ | Agachar |
| Andar devagar | Z | analógico leve | analógico leve |
| 1ª / 3ª pessoa | V | Y / △ | Câmera |
| Interagir / entrar e sair do carro | E | X / □ | Usar / Sair |
| Mirar | botão direito do mouse | LT / L2 | segurar Atirar |
| Atirar / socar | botão esquerdo do mouse | RT / R2 | Atirar |
| Recarregar | R | (automático) | (automático) |
| Trocar arma | Q | LB / L1 | Arma |
| Carro: acelerar / frear e ré | W / S | RT / LT | analógico |
| Carro: direção / freio de mão | A D / Espaço | analógico / A ✕ | analógico / Freio de mão |
| Pausar | Esc | Start | botão II |

## Documentação

| Documento | Conteúdo |
|-----------|----------|
| [`docs/FASE-00-FOUNDATION.md`](docs/FASE-00-FOUNDATION.md) | Análise tecnológica, arquitetura, riscos e escopo |
| [`docs/FASE-01-PLANO.md`](docs/FASE-01-PLANO.md) | Marcos da Fase 01, verificação e limitações |
| [`docs/design/decisoes-do-proprietario.md`](docs/design/decisoes-do-proprietario.md) | Respostas e decisões do proprietário, identidade visual |
| [`docs/tech/codigo.md`](docs/tech/codigo.md) | Comandos, estrutura do código, convenções |
| [`docs/adr/`](docs/adr/) | Decisões arquiteturais (tecnologia, repositório) |
| [`assets/licenses.md`](assets/licenses.md) | Origem e licença de assets externos |
