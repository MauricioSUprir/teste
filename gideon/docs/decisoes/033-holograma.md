# 033 — Holograma de mesa (pirâmide)

**Data:** 04/12/2026 · **Situação:** pronto e testado; roda no aparelho, não depende do servidor

## Pedido
Ideia 2 da lista "surreal" que o dono aprovou ("pode fazer essas 8"): o rosto da GIDEON flutuando em 3D em cima da mesa.

## Decisão
- Truque do "fantasma de Pepper": uma pirâmide de plástico transparente, de ponta para baixo, em cima da tela deitada. Cada face reflete uma imagem, e o rosto parece flutuar lá dentro.
- Botão **🔺 Holograma** na página de voz (`home/index.html`), ou o link direto com `#holograma` no fim do endereço.
- O rosto 3D (`home/rosto.js`):
  - desenha só o rosto num quadrado, sem os riscos, as partículas e o halo do fundo (preto vira transparente na pirâmide);
  - copia esse quadrado 4 vezes em cruz, com o alto da cabeça para fora;
  - espelha cada cópia, porque o reflexo desfaz o espelho;
  - desenha cada cópia 2 vezes, porque o plástico reflete pouca luz.
- A conversa continua igual: tocar na tela liga e desliga, e o **Mãos livres** ("GIDEON") funciona sem tocar. O rosto mexe a boca com a voz.
- Ajustes, guardados no aparelho:
  - **Tamanho** das imagens;
  - **Meio** (o quadradinho onde fica a ponta da pirâmide);
  - **⇅ Inverter**, se o rosto aparecer de cabeça para baixo.
- Os botões e o quadradinho somem depois de 5 s parados, para não aparecer no reflexo.
- Tela cheia e tela sempre acesa (wake lock) enquanto o holograma está aberto.
- **❓ Como montar:** as medidas da pirâmide para celular são 6 cm embaixo, 1 cm em cima e 3,5 cm de altura. Para tablet, o dobro.

## Teste (Playwright, celular 390×844 e PC 1366×820)
- As 4 cópias têm o mesmo brilho, e o meio e os cantos ficam pretos.
- O rosto vira um quadrado de 172 px (celular) ou 361 px (PC) e volta ao tamanho normal ao sair.
- Ajuda, Inverter, Tamanho, botões que somem, tocar para conversar, ✕ Sair e Esc: tudo ok.
