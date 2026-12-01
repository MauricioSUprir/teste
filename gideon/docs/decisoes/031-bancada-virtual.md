# 031 — Bancada Virtual (módulo 65, parte 1)

**Data:** 01/12/2026 · **Situação:** aceita, no ar no GIDEON Core (tecla 9, GIDEON Lab → Ferramentas)

## Decisão
- **O que é:** uma bancada de eletrônica na tela (`home/core-bancada.js`, SVG). O dono monta um circuito com uma **placa ESP32** e peças e vê funcionar antes de comprar ou ligar qualquer coisa de verdade.
- **Peças:** LED, resistor 220 Ω, botão, buzzer, potenciômetro, sensor de luz (LDR), sensor de temperatura (DHT11), sensor de porta (reed + ímã) e servo motor. Tocar numa peça mostra o que ela faz e como ligar.
- **Fios:** toca num pino e depois em outro. Vermelho = energia, cinza = GND, colorido = sinal. Toque no fio (ou Delete) para apagar.
- **Programas prontos**, que usam os pinos que o dono ligou:
  - pisca LED;
  - botão acende o LED;
  - luz noturna (< 30%);
  - alarme de temperatura (> 28 °C);
  - alarme de porta (aberta > 5 s);
  - servo segue o potenciômetro.

  "Montar exemplo" monta o circuito certo de cada um.
- **Simulação elétrica simples:**
  - redes de fios, com as chaves fechando quando o botão é apertado ou o ímã está perto;
  - o LED só acende com GPIO → (resistor) → + e − → GND;
  - o servo gira para o ângulo;
  - o buzzer mostra o som.
- **Verificação (erros e avisos):**
  - curto-circuito (energia no GND);
  - 3V3 com VIN;
  - LED sem resistor ou ao contrário;
  - sensor analógico fora dos pinos ADC (32–35);
  - saída nos pinos só de entrada (34/35);
  - peça sem energia ou sem GND;
  - servo no 3V3;
  - sensor no 5 V;
  - dois GPIOs ligados juntos;
  - GPIO direto na energia.
- **Código Arduino gerado** com os pinos do circuito do dono (muda se mudar um fio), com `INPUT_PULLUP` ou `PULLDOWN` conforme a ligação do botão.
- **"Pedir revisão da GIDEON":** manda a lista de peças e fios para a conversa (rota `nexus/conversa`) e mostra a resposta.
- O circuito fica guardado no próprio aparelho (`localStorage`), sem servidor.

## Onde está
- `home/core-bancada.js`: exporta `abrirBancada`, `fecharBancada`, `bancadaAberta`.
- `home/core.html`: tecla 9, botão "🔌 Bancada virtual" no GIDEON Lab, deep link `#abrir=bancada`.
- `abrir_na_tela`: destino `bancada_virtual` ("GIDEON, abre a bancada virtual").

## Testes (Playwright, PC e celular)
- **Os 6 programas com os exemplos, sem erros:** pisca mudou; botão solto/apertado; luz 10%/80%; temperatura 35/22 °C; porta aberta 6 s/fechada; servo em 90° com o potenciômetro em 50%.
- **Erros de propósito:** curto, LED sem resistor e sensor de luz no GPIO 4 foram apontados.
- **Interface:** fios ligados tocando nos pinos, revisão da GIDEON, código com os pinos certos e Esc fechando.

## Próximos passos
- **Parte 2:** o Invention Lab manda as peças e ligações para a bancada ("Montar na bancada").
- Mais peças (tela OLED, relé, motor com ponte H).
- Escrever o próprio programa em blocos.
