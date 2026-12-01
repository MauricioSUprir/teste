# 030 — Invention Lab (módulo 64, parte 1)

**Data:** 01/12/2026 · **Situação:** aceita, no ar no GIDEON Core (tecla 8, GIDEON Lab → Ferramentas)

## Decisão
- **O que é:** o dono descreve a ideia de um aparelho ("um aparelho que monitora o quarto…") e a GIDEON monta um **projeto de invenção inicial** para um protótipo caseiro e seguro.
- **O que vem no projeto:**
  - **Conceito:** problema, como funciona, quem usa e requisitos.
  - **Peças:** 3 a 9 peças comuns (ESP32, Arduino, sensores de loja), com tipo, função e quantidade. Sem preço e sem modelo inventado.
  - **Ligações:** pino a pino, com o tipo de sinal (energia, terra, digital, analógico, I2C…), e o aviso de conferir na folha de dados.
  - **Caixa em 3D:** caixa transparente com as medidas, as peças dentro (blocos coloridos por tipo), os fios coloridos pelo sinal e as aberturas nas faces. É modelo conceitual, não peça para fabricar.
  - **Simulador:**
    - entradas (sensores com controle deslizante), saídas (alerta, LED, tela, som, motor) e regras simples "se X > valor → liga Y";
    - "Testar sozinho" passa cada sensor do mínimo ao máximo;
    - não usa `eval`: são só 5 comparações.
  - **Código inicial:** Arduino/C++ comentado, para copiar ou baixar. Ainda não testado.
  - **Validação:** separa o **validado** (com data) das **hipóteses**, e mostra os próximos testes e os cuidados.
- **Hipótese × validado (a regra do módulo):**
  - tudo começa como hipótese;
  - vira "validado" só o que foi testado: a lógica das regras, quando todas dispararam no simulador, ou o que o dono marca como "testei, funcionou";
  - dá para desfazer.
- **Segurança no pedido à IA:**
  - nada ligado direto na tomada (só fonte USB ou pilhas) e nada perigoso;
  - só peças reais e comuns; não inventar modelos nem preços.
  - O servidor limpa e confere tudo que a IA devolve: tamanhos, tipos e ligações só entre peças da lista.

## Onde está
- **Banco:** tabela `gideon_invencoes` (migração 020): ideia, dados em JSON e lista do que foi validado.
- **Nexus:** rotas `invencoes`, `invencao`, `invencao-criar` (IA: `modelo_relatorio` → conversa → reserva), `invencao-validar` e `invencao-apagar`.
- **`home/core-invencao.js`:** tela, 3D, simulador e validação.
- **`home/core.html`:**
  - tecla 8 e botão "💡 Invention Lab" no GIDEON Lab;
  - deep link `#abrir=invencao&assunto=...`, que já escreve a ideia.
- **`abrir_na_tela`:** destino `invention_lab` com `assunto` ("GIDEON, abre o laboratório de invenções para um alarme de porta").

## Testes
- **IA de verdade:** "monitor do quarto" virou um projeto com ESP32, DHT11, sensor de som e LED RGB, 8 ligações, 2 regras, código e 3 hipóteses.
- **Playwright no PC e no celular:**
  - abrir com a tecla 8, destacar peça e ver as ligações;
  - "Testar sozinho" disparou as 3 regras;
  - marcar a lógica como testada e validar uma hipótese;
  - baixar o `.ino` e fechar com Esc.

## Próximos passos
- **Parte 2:** a equipe de agentes revisa o projeto (engenheiro + testador).
- Lista de compras com links de lojas (pela pesquisa, com preços reais).
- Exportar a caixa para impressão 3D.
- Ligar com a Bancada virtual (módulo 65).
