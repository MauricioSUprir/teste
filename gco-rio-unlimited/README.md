# GCO: Rio Unlimited

Franquia **Grand City Odyssey**. Jogo original de ação e aventura em mundo
aberto 3D, ambientado numa cidade fictícia inspirada no Rio de Janeiro.
Feito para a web (TypeScript + Babylon.js + Havok) e preparado para Windows,
Android e iOS com o mesmo código.

![Orla fictícia vista do alto](docs/imagens/10-orla-aerea.jpg)

## Estado atual

**01/01/2027: o jogo voltou para a primeira versão (v0.1.0)**, a pedido do
dono do projeto. Esta pasta está como no marco M1 (commit `54e1823`). A última
versão antes da volta, a v0.37.0 (história em 4 capítulos, cidade grande,
carros, polícia, online, aviões, barcos e crimes na rua), continua no
histórico do git, no commit `e65e186`, e pode ser trazida de volta. O
servidor do online no Render (`gco-rio-online`) ficou rodando a última versão
publicada dele: esta versão não usa o online.

**Fase 01, marco M1 concluído:** orla jogável com personagem, câmeras em 1ª e
3ª pessoa, controles de teclado/mouse, controle de videogame e toque,
interação com quiosques, menus, perfis gráficos e teste de desempenho.
Próximo marco: o carro. Detalhes em [`docs/FASE-01-PLANO.md`](docs/FASE-01-PLANO.md).

| Fase | Nome | Status |
|------|------|--------|
| 00 | Foundation | Aprovada |
| 01 | First Playable | Em andamento (M1 de 4 concluído) |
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
