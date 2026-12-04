# 035 — GIDEON na TV: a TV da sala vira a central da casa

**Data:** 04/12/2026 · **Situação:** pronto e testado (Playwright com servidor e câmera falsos). O dono precisa abrir na TV dele. Agenda, lembretes e tarefas só aparecem quando o servidor voltar (~11/12).

## Pedido
Ideia 8 da lista "surreal" ("pode fazer essas 8"): a TV da sala mostra o rosto da GIDEON, a agenda, os lembretes e o clima, e ela fala com você quando você chega.

## Decisão
- **Página nova `tv.html`** em https://gideon-home.onrender.com/tv.html.
  - Abre no navegador da TV, num PC ou notebook ligado na TV, ou numa aba transmitida para a TV.
  - Atalho "📺 TV" na página de voz e no GIDEON Core.
- **O que aparece**, em letra grande para ler a 3 m:
  - à esquerda, o rosto 3D da GIDEON (o mesmo `rosto.js`);
  - à direita: relógio e data; clima agora e das próximas 12 h; a lista "Hoje" (compromissos e lembretes, com os de amanhã quando o dia está vazio); as tarefas abertas e as atrasadas.
- **De onde vêm os dados:**
  - **Clima:** Open-Meteo. É grátis, não precisa de chave e funciona mesmo com o Supabase bloqueado. A cidade é escolhida na própria TV (padrão São Paulo), ou pela localização do aparelho.
  - **Agenda, lembretes e tarefas:** as ferramentas que já existem (`agenda_listar`, `listar_lembretes`, `listar_tarefas`), pela rota `home-ferramenta`. É **só leitura**, e **não precisa publicar nada novo no servidor**.
  - Busca a cada 10 min, e só com a página visível, para gastar pouco tráfego (cerca de 2 MB por dia).
- **Acesso:** usa a mesma chave do GIDEON Home.
  - Pode vir do link do `/home` no Telegram, aberto uma vez na TV.
  - Na TV, o mais fácil é o **código de entrada** curto (botão 🔑 Entrar, rota `nexus/entrar`).
  - Sem chave, mostra só rosto, relógio e clima.
- **"Fala quando você chega" (Presença, opcional, desligada até o dono ligar):**
  - usa a câmera da TV ou do PC só para **comparar quadros minúsculos (64×48) no próprio aparelho**: nenhuma imagem é guardada ou enviada;
  - a mudança de luz da sala ou da própria TV é descontada;
  - para contar como gente, precisa de movimento em 2 amostras seguidas.
  - **Quando conta como chegada:** depois de 10 min sem ninguém, ela diz oi e dá o resumo: hora, clima, chuva, próximo compromisso, lembretes do dia, tarefas e o que tocou enquanto você estava fora. No máximo uma saudação a cada 20 min.
  - **O rosto olha para onde a pessoa se mexeu.** O `rosto.js` ganhou o campo opcional `olhar` em `gideonSinais()`; as outras páginas não mudam.
  - **5 min sem ninguém:** a tela escurece e o rosto "dorme". Acorda quando alguém se mexe.
- **Avisos na hora:**
  - lembrete na hora certa e compromisso 10 min antes aparecem como um cartão grande, com um "plim" e a voz;
  - se não tem ninguém na sala, ela não fala e conta depois, na chegada;
  - dois avisos na mesma hora entram em fila;
  - não repetem: os já avisados ficam guardados no aparelho.
- **Voz:** a do próprio aparelho (`speechSynthesis`), sempre uma voz feminina em português quando existe.
  - É grátis, funciona sem servidor e nada sai do aparelho.
  - Não é a voz Despina da conversa (aquela precisa do Gemini, que é pago por uso).
  - Fala frase por frase e mostra a legenda de cada frase.
- **Respeito à casa:**
  - das 23h às 6h, ela só mostra e não fala; a tela fica escura, a não ser que alguém tenha se mexido nos últimos 2 min;
  - o botão "Resumo agora" fala sempre.
- **Feito para o controle remoto:**
  - OK (Enter) mostra os botões; as setas andam entre eles;
  - os botões somem sozinhos depois de 8 s;
  - Voltar ou Esc fecha avisos e janelas.
- **Tela de TV:**
  - fica sempre acesa (*wake lock*);
  - tem tela cheia;
  - a cada 3 min desloca tudo uns pixels, para não manchar TVs OLED;
  - o botão "Rosto 3D: desligado" troca o rosto por uma esfera leve, para TVs fracas.
- **Limite do navegador:** a voz e a tela cheia só funcionam depois de **um toque ou um OK** na página. A dica aparece na tela.

## Consequências
- Funciona hoje para rosto, relógio, clima, presença e saudação. Agenda, lembretes e tarefas aparecem sozinhos quando o servidor voltar, sem publicar nada.
- A rota `home-ferramenta` aceita qualquer ferramenta com a chave do Home, como já era na página de voz. A TV só chama as três de leitura.
- O navegador de algumas TVs não tem câmera, voz ou tela cheia. Nesse caso, um PC ou notebook ligado na TV resolve.
