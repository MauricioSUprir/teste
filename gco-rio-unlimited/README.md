# GCO: Rio Unlimited

Franquia **Grand City Odyssey**. Jogo original de ação e aventura em mundo
aberto 3D, ambientado numa cidade fictícia inspirada no Rio de Janeiro.
Feito para a web (TypeScript + Babylon.js + Havok) e preparado para Windows,
Android e iOS com o mesmo código.

![Orla fictícia vista do alto](docs/imagens/etapa1-10-orla-aerea.jpg)
![Pôr do sol](docs/imagens/etapa1-15-por-do-sol.jpg)

## Jogar

**Link público:** https://gco-rio-unlimited.onrender.com
(site estático no Render; atualiza sozinho a cada envio da branch
`claude/tender-cerf-30guoq`).

## Estado atual

**Etapa 1 (gráfico) concluída:** céu físico com pôr do sol, texturas
fotográficas, sombras suaves, noite com janelas e postes acesos, mar turquesa
com espuma, mata nos morros, praia com guarda-sóis e prédios em 5 estilos.
O jogo abre com o vídeo de abertura oficial e o logo novo.
Próxima etapa: NPCs. Detalhes em [`docs/FASE-01-PLANO.md`](docs/FASE-01-PLANO.md).

| Fase | Nome | Status |
|------|------|--------|
| 00 | Foundation | Aprovada |
| 01 | First Playable | Em andamento (M1 + Etapa 1 gráfico concluídos) |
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
| Interagir | E | X / □ | Usar |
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
