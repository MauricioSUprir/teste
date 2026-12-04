# Changelog

## 2026-11-05
- Estrutura inicial do projeto criada (pastas, docs, decisões, schema de `gideon_execucoes`, checklist da Fase 1).
- Provisoriamente dentro do repositório `teste`, em `gideon/`; mover para o repositório privado `gideon`.

- Nome oficial da IA definido como GIDEON (decisão 006); pasta renomeada de `jarvis/` para `gideon/`.
- Adicionado `CLAUDE.md` com as instruções permanentes para o Claude.

## 2026-11-06
- n8n Cloud fora do ar (instância não existe). Decisão 007: n8n self-hosted no Railway, projeto `gideon-n8n`.
- Conta de dono criada no n8n novo. Ambiente `gideon` criado no Claude Code, com a API key do n8n como segredo de rede. Acesso pela API testado (0 workflows, 0 credenciais).
- Workflows `GIDEON - Telegram - Conversa` (Gemini 3.5 Flash-Lite, decisão 008) e `GIDEON - Sistema - Alerta de erro` criados, ativados e testados pelo dono. Exports em `n8n/workflows/`. Prompt em `prompts/gideon-principal.md`.
- Decisão 009: escopo completo (9 projetos) e orçamento zero por enquanto; memória no Supabase.
- Supabase: projeto `sinapse` pausado (a pedido do dono) e projeto `gideon` criado (us-east-1, plano grátis). Tabela `gideon_execucoes` aplicada.
- Render descartado para o n8n: a conta já tem 8 serviços grátis dividindo 750 h/mês. Hospedagem grátis do n8n em decisão (ver `docs/plano-completo.md`).
- Supabase: tabelas da espinha dorsal e da memória (migrações 002 a 004), usuário `gideon_n8n` com acesso restrito.
- Fase 1 (parte): `GIDEON - Núcleo - Atender pedido`, `Memória - Guardar/Buscar`, `Lembretes - Disparar`, `Sistema - Relatório semanal` criados, ativos e testados. Canal novo do Telegram criado desligado (aguarda OK).
- Decisão 010: n8n grátis no Hugging Face Spaces; arquivos em `infra/hf-space/`.
- Teste dos vetores do Gemini (`gemini-embedding-2`, 768 dimensões) no plano grátis: ok.

### Incidente 06/11/2026 — mensagens "⏰ Lembrete:" vazias a cada minuto
- **O que houve:** o `GIDEON - Lembretes - Disparar` mandou uma mensagem vazia por minuto (~30) ao dono.
- **Causa:** no n8n, um `UPDATE ... RETURNING` que não altera nenhuma linha devolve um item `{success:true}` em vez de nenhum item; o passo seguinte (Telegram) rodava para esse item. O caso "sem lembrete vencido" não foi testado antes de ligar.
- **Correção:** workflow desligado na hora; novo passo "Só lembretes de verdade" deixa passar apenas itens com `id` e `texto`. Testado numa cópia sem envio: com zero lembretes, o fluxo para no filtro.
- **Regra nova:** todo passo do Postgres que alimenta um envio (Telegram, WhatsApp, e-mail) passa por um filtro de itens reais, e o caso "vazio" é testado antes de ligar.
- **Situação:** continua desligado até o dono aprovar o canal novo.
- Estrutura por categorias e subcategorias dos 9 projetos (`docs/estrutura-projetos.md`), análise de limites do n8n e proposta de substituto (Supabase Edge Functions + pg_cron).
- Hugging Face descartado (Docker exige PRO). Teste do n8n no Render grátis iniciado (serviço `gideon-n8n`).
- Nova categoria ★ GIDEON HOME (o Jarvis): casa própria, interface estilo Jarvis e conversa contínua por voz com Gemini Live (plano grátis).
- Decisão 011: Núcleo do GIDEON no Supabase (Edge Function `gideon` + pg_cron). Função publicada e testada (rota de relatório); falta o dono cadastrar GEMINI_API_KEY e TELEGRAM_BOT_TOKEN.
- **Troca feita:** Telegram, lembretes (pg_cron a cada minuto) e relatório (domingo 19h) rodando no Supabase. Workflows do n8n desligados (reserva). Serviço de teste no Render suspenso.
- Testes do Núcleo no Supabase: conversa com memória antiga (4,8 s), tarefa + lembrete na mesma mensagem (8 s, 2 ferramentas, fuso correto), agendador sem envios vazios.
- Conexão Google (Agenda, Gmail só leitura, Drive só leitura) publicada na função `gideon` (rotas `google/conectar` e `google/retorno`, autorização no Vault). Link de autorização enviado ao dono.
- Correção: chaves com quebra de linha no fim (o GOOGLE_CLIENT_ID foi salvo com `\n`) quebravam o login do Google; agora todas as chaves passam por `trim()`. Link de autorização também é devolvido pela rota `google/conectar`.
- Google: conta combinada fixada em `gideon_config.google_conta` (gui.drodrigues21@gmail.com); o link força a escolha de conta e a conexão é recusada se vier de outra conta.
- ✅ Google conectado (gui.drodrigues21@gmail.com). Teste: "eventos nos próximos 7 dias e e-mails não lidos" → usou agenda_listar e gmail_buscar, 3,2 s.
- WhatsApp (código pronto, ainda não publicado): webhook do WAHA → Núcleo (só o dono; ignora respostas do próprio GIDEON, que começam com 🤖), ferramenta `whatsapp_enviar` com confirmação, rota `configurar-whatsapp` com código de pareamento. WAHA no Render: versão 2026.8 CORE, sem sessão (precisa conectar de novo).
- Decisão 012: WhatsApp em espera (controle parental do WhatsApp bloqueia aparelhos conectados). Sessão do WAHA parada.
- GIDEON Home publicado: site https://gideon-home.onrender.com (Render estático), rotas home-sessao/home-ferramenta/home-conversa na função `gideon`, comando /home no Telegram. Teste da sessão: senha temporária do Google ok, 14 ferramentas.
- Pedido do dono: rosto holográfico (malha azul) que se mexe ao falar, no lugar do orbe.
- GIDEON Home: corrigido "não responde" — o Chrome deixava o áudio pausado porque os contextos de áudio eram criados depois de esperar a sessão; agora são criados e retomados no toque. Painel de diagnóstico com #debug. Teste em Chromium com microfone simulado: fala reconhecida e resposta em voz em ~1 s.
- GIDEON Home: autodiagnóstico (a página manda o que aconteceu para `gideon_execucoes`, ferramenta `diagnostico`). No Edge do dono, o microfone escolhido mandava só zeros. A página agora testa sozinha os microfones do PC e troca para o que tem som (guarda a escolha), mostra uma lista para escolher e, se nenhum tiver som, diz o que conferir no Windows.
- GIDEON Home: por voz o modelo se apresentava como "Gemini" e dizia não ter Gmail nem Agenda. Causa: a senha temporária do Google, quando traz `bidiGenerateContentSetup`, faz o Google ignorar o setup enviado pelo navegador (prompt, ferramentas e voz). Correção: a configuração inteira (prompt do GIDEON, ferramentas, voz, transcrição, compressão de contexto) vai dentro da senha temporária. Testado: responde como GIDEON, chama `listar_tarefas` e `buscar_memoria` e fala o resultado. Prompt de voz agora proíbe dizer "guardei" sem chamar a ferramenta.
- GIDEON Home: rosto holográfico 3D no lugar do orbe, seguindo o logo enviado pelo dono (cabeça careca de luz azul, orelhas, pontos em grade, olhos brilhantes, sorriso leve, riscos de luz no fundo, "G I D E O N" com a linha brilhante). Rosto original: malha genérica do MediaPipe (Apache 2.0) com traços suaves. A boca abre com o volume da voz e muda de formato com agudos e graves; pisca, olha, flutua; dorme (olhos fechados) quando desligado. three.js r186.1 empacotado em `home/vendor/` (sem CDN). Ícones do app gerados do próprio rosto. Sem WebGL, volta o orbe.
- GIDEON Home, rosto v2 (pedido do dono: "muito circular", maxilar e orelha estranhos). Com base no logo e em imagens do holograma da Gideon (Arrowverse Wiki): cabeça mais alta e estreita, crânio com perfil próprio (têmporas fechadas, nuca que entra no pescoço), maxilar afinando até o queixo, maçãs marcadas e bochecha levemente funda, nariz mais delicado, olhos mais abertos, orelhas em C (borda, dobra e lóbulo) abertas para fora, pescoço que some para baixo. Holograma "sólido" (passada de profundidade): a orelha e o pescoço de trás não aparecem através da cabeça. Rosto continua original (não copia a atriz).
- GIDEON Home, rosto v3 (pedido do dono: "muito achatado"): mais profundidade (relevo 20% maior), olhos fundos, maçãs saltadas com bochecha funda embaixo, queixo marcado, lábios mais cheios, nariz fino; luz de cima e da esquerda com sombras (antes a luz era igual no rosto todo).
- Decisão 013: voz definitiva feminina (Kore) e GIDEON falando no feminino em todos os canais.

## 2026-11-07
- GIDEON lê o que o dono manda no Telegram: fotos e prints, PDFs, Word, Excel, PowerPoint, textos, mensagens de áudio e vídeos curtos (até 14 MB; o Telegram só deixa robôs baixarem até 20 MB). Novos módulos `anexos.ts` (prepara o arquivo; Word/Excel/PowerPoint viram texto) e `arquivos.ts` (baixa do Telegram, transcreve áudio, responde e guarda um resumo na memória). Rota `home-arquivo` (GIDEON Home) e `nucleo-arquivo` (teste). Testado ao vivo: print de erro, PDF, Word, Excel e áudio, respostas em 1,4 a 3,6 s.
- BASE mais firme: (1) modelo reserva automático (`gideon_config.modelo_reserva` = `gemini-3.1-flash-lite`) quando o principal falha, bate o limite ou demora; o registro anota o modelo que respondeu e o motivo da troca. Testado: com o principal quebrado de propósito, a reserva respondeu em 1,3 s. (2) Botões 👍/👎 em cada resposta do Telegram. (3) Fila de aprovações com botões ✅ Aprovar / ❌ Negar (criar evento, mandar WhatsApp), validade de 2 h, um toque só executa uma vez; "sim" na conversa fecha o pedido. Testado: negar, aprovar e toque repetido. (4) `gideon_config` relida a cada minuto (mudanças valem sem publicar de novo). Novo módulo `botoes.ts`; rotas de teste `aprovacao` e `modelos`.
- Fase Memória (9.2/9.3): o GIDEON lê sozinho o **Gmail** (importantes, com estrela e Classroom; a cada 2 h), a **Agenda** (a cada 6 h) e o **Google Drive** (a cada 2 h) e guarda um resumo de cada item com link (`indexador.ts`, rota `indexar`, migração 007 com 3 agendamentos). Primeira leitura: 3 e-mails, 1 evento, 1 PDF; segunda leitura: nada repetido.
- Segurança: e-mails com código de verificação, link de confirmação, senha ou alerta de login **não** vão para a memória (filtro na busca do Gmail e no assunto). Os 2 que entraram no primeiro teste foram apagados.
- `buscar_memoria` filtra por tipo e período. Nova ferramenta `esquecer_memoria`. **Falha achada no teste:** a primeira versão ia apagar 5 itens (a nota de teste + 4 memórias só parecidas) — negado antes de apagar. Correção: 3 passos (candidatos → o GIDEON escolhe só os certos → mostra exatamente o que vai apagar → Aprovar/"sim"); a busca por semelhança nunca apaga sozinha. Testado: negar (nada apagado) e aprovar (só a nota de teste apagada, outras intactas).
- Relatório semanal não conta mais as leituras automáticas e os diagnósticos do Home como "pedidos".
- Economia de limite (pedido do dono: "se ele ficar olhando, vai gastar limite"). Olhar o Gmail, a Agenda e o Drive é grátis (APIs do Google); só item **novo** gasta IA. Agora: (1) os resumos automáticos usam um modelo separado (`gideon_config.modelo_fundo`; o limite grátis do Google é por modelo e por dia), então nunca gastam o limite das conversas; (2) teto de 60 itens lidos por dia (`fundo_limite_dia`); (3) se o limite acabar ou o modelo falhar, a rodada para e o item fica para a próxima (antes um erro de modelo fazia o arquivo ser pulado). Rota `modelo-teste` para ver quais modelos respondem: `gemini-2.5-flash(-lite)` não está mais disponível para contas novas (404); `gemini-3.1-flash-lite-preview` e `gemini-3-flash-preview` respondem.

## 2026-11-09
- GIDEON Home, rosto v4 (pedido do dono: "o rosto ainda tá ruim, não consegue deixar melhor de verdade?"). A cabeça antiga era montada por código (só o rosto do MediaPipe + crânio, orelhas e pescoço aproximados) e parecia um manequim masculino. Agora a cabeça vem do modelo base do **MakeHuman** (CC0, feito por artistas): crânio, orelhas, pálpebras, lábios e pescoço de verdade. Rosto original: mulher adulta jovem, mistura igual dos três tipos-base, com ajustes para ficar no estilo do logo (oval, maxilar fino, maçãs marcadas, lábios cheios). A fala usa as expressões do próprio MakeHuman (abrir a boca, bico nos graves, esticar nos agudos, sorriso leve, piscar, sobrancelhas), com dentes e língua fracos dentro da boca. Holograma: luz de retrato vinda da esquerda, relevo calculado (cavidades escurecem, saliências brilham), linhas do quadriculado da malha mais fortes nos traços, pontos em grade e brilho mais contido. Gerador em `home/ferramentas/gerar_cabeca.py` (forma do rosto ajustável por pesos). Ícones do app refeitos com o rosto novo.

## 2026-11-10
- Fase Memória (9.3): **projetos automáticos e linha do tempo**. Tabela `gideon_projetos` (nome, descrição e vetor de significado; migrações 008 e 009) e ferramentas `listar_projetos`, `criar_projeto` e `linha_do_tempo`. Tudo o que entra na memória é marcado sozinho com o projeto mais parecido; ao criar um projeto, a memória antiga também é marcada.
- **Falha achada na calibração:** toda conversa é guardada como "Dono: … / GIDEON: …", então tudo parecia do projeto GIDEON (semelhança 0,61 a 0,85, até conversa de futebol). Correção: marcar pela **margem** acima de uma conversa neutra ("oi, tudo bem?", linha `_base`, inativa) e só no projeto mais parecido. Resultado: 9 conversas antigas marcadas como GIDEON, todas de fato sobre o projeto; cumprimentos e outros assuntos ficaram de fora.
- Testes (função v25): "Quais são meus projetos?" → listar_projetos ✅; "O que eu fiz no projeto GIDEON?" → linha_do_tempo em ordem de data ✅; conversa nova sobre funções da GIDEON → marcada GIDEON ✅; "qual a capital da França?" → sem projeto ✅. Teste final 9.4 "onde está aquele projeto que comecei em agosto?" ✅ (achou o projeto certo com histórico, 5,7 s). **Fase Memória concluída** (falta só o GitHub como fonte, junto com a conexão 0.3).
- GIDEON Home (★): **cartões na tela** com o que ela consulta ou faz por voz (lembretes, tarefas, agenda, e-mails, Drive, memória, projetos), com links; **confirmação na tela** (Confirmar/Cancelar) para criar evento, apagar memória e mandar WhatsApp, sem repetir a ação se o dono também disser "sim"; **histórico** das conversas de voz e Telegram (rota `home-historico`, função v26). Testado com dados simulados no PC e no celular (a ação confirmada no botão rodou 1 vez; a confirmação por voz depois não repetiu) e a rota de histórico com o servidor de verdade.
- Deep Research (4), parte 1 — **código pronto, ainda não publicado na função** (fica para a v27): `pesquisa.ts` com `pesquisar_web` (Gemini + Google Search, fontes com link final, cache de 24 h), `ler_pagina` (só https público; PDF resumido) e `pesquisa_profunda` (planeja 5 frentes, pesquisa 3 por vez, compara fontes, relatório com referências [n] em arquivo HTML no Telegram, aviso de progresso, guarda na memória como tipo pesquisa, trava contra pesquisa repetida). Prompt e voz atualizados; cartões de pesquisa no GIDEON Home. Migração 010 (`gideon_pesquisas`) aplicada.
- Deep Research (4) publicado (funções v27 a v31). **Achado:** desde o Gemini 3 a busca do Google dentro do Gemini não tem cota grátis (erro 429 em todos os modelos); o DuckDuckGo e o Mojeek bloqueiam servidores e o Bing devolve resultados sem relação. Solução sem custo: `pesquisar_web` acha fontes na Wikipédia (português e inglês) e nas manchetes do Google Notícias, e a IA responde citando [n] e avisando que a busca está limitada; com a chave grátis do Tavily (`TAVILY_API_KEY`, 1.000 buscas/mês, sem cartão) passa a buscar na internet toda, sem publicar de novo. Rota de teste `pesquisa-teste`.
- **Falha achada no teste 4.4:** a GIDEON respondia "vou iniciar a pesquisa" sem chamar a ferramenta (nada acontecia). Correções: regra no prompt e trava no código — se a resposta promete ou diz que fez uma ação (vou iniciar, estou criando, anotei, criei…) sem ter chamado nenhuma ferramenta, ela é cobrada uma vez para chamar ou corrigir. Também: resposta quebrada ("}}") é pedida de novo; erro de ferramenta vai para o log; erro do Gemini mostra todos os modelos tentados e a cota que acabou.
- Teste 4.4 ✅: "Faça uma investigação completa sobre energia nuclear" → ferramenta chamada, relatório com 25 fontes em 55 s, entregue no Telegram (resumo + arquivo HTML) e guardado na memória (11 trechos). **Fase Deep Research concluída** (falta salvar no Drive, que hoje é só leitura).
- **Fase 1 (GIDEON PC)**: a GIDEON mexe no computador do dono (decisão 014). Programa `agente-local/GIDEON-PC.cmd` em PowerShell (não instala nada), que só faz pedidos para fora e busca ordens na função (rotas `pc-buscar` e `pc-resultado`, com a chave `/pc`). Migração 011 (`gideon_pc_ordens`, `gideon_dispositivos`); módulo `pc.ts` com 12 ferramentas (status, listar, procurar, ler, organizar, apagar, desfazer, escrever, criar projeto, comando, abrir, fechar). Função v32. Cartões e confirmações na tela do GIDEON Home. Download em `https://gideon-home.onrender.com/pc/GIDEON-PC.cmd`.
- Testes do GIDEON PC na máquina de testes, primeiro com um PC simulado e depois com o programa de verdade (PowerShell 7). O teste 1.5 pediu OK para organizar e apagar e criou o projeto Python. Passaram também: aprovações nas duas ordens, procurar, ler, escrever e rodar código, git add/commit, desfazer e 8 recusas de segurança.
- **Falhas achadas e corrigidas nos testes:** (1) apagar depois de organizar não achava os .tmp, que tinham mudado de pasta; agora segue pelo diário. (2) "python soma.py" dentro da pasta do projeto procurava o arquivo a partir da pasta liberada. (3) Desfazer deixava pastas vazias.
- Permissões: o dono pediu para não ter que aprovar toda hora. A lista de ferramentas liberadas (`.claude/settings.json`) precisa ser criada pelo dono no GitHub; o Claude não pode se dar permissão sozinho.
- **GIDEON vê a tela do PC** (começo da fase 7): "o que tem na minha tela?" ou "que erro é esse?" → ferramenta `pc_ver_tela`. O GIDEON PC (versão 1.1) tira UM print só naquela hora, avisa na janela ("A GIDEON está vendo sua tela agora") e **recusa** se houver janela de banco ou de gerenciador de senhas aberta (docs/seguranca.md). O servidor manda o print para a visão do Gemini e apaga a imagem do banco na hora (e um print atrasado é apagado em 1 min). Teste na máquina de testes com um print de erro de Python: "ModuleNotFoundError … rode pip install requests" em 16 s; imagem não ficou no banco ✅.
- **Falha achada:** fora do Windows o PowerShell carregava a biblioteca de imagem antes da hora e o print falhava; a captura foi para uma função separada.
- **Falha achada no PC do dono:** o Windows Defender bloqueou o `GIDEON-PC.cmd` 1.1 ("conteúdo mal-intencionado"). Motivo provável: código rodado pela memória + print da tela + procura de janelas com nome de banco = o mesmo padrão dos vírus de banco. Versão 1.2: `GIDEON-PC.ps1` comum (botão direito → Executar com o PowerShell), sem `iex` e sem lista de bancos. Download: `https://gideon-home.onrender.com/pc/GIDEON-PC.ps1`.
- **Fase 2 (Neural Core), começo (decisão 016):** GIDEON PC 2.3 conversa com o **Ollama** do PC (IA local grátis) e informa memória, placas de vídeo, disco livre e modelos baixados. No Telegram, mensagem que começa com **`privado:`** vai direto para a IA do PC: não passa pelo núcleo nem pelo Google, não vai para a memória, a ordem é limpa do banco e o registro guarda só `modelo = local:<nome>`. Ferramenta `pc_ia_local` para "pergunta pra IA do meu PC". Testado com Ollama simulado; falta o dono instalar.
- **Fase 8 (Voice OS), começo:** modo **mãos livres** no GIDEON Home. Botão "🎙️ Mãos livres": a página espera o nome "GIDEON" (reconhecimento de voz do próprio navegador, Chrome/Edge; o dono escolheu este caminho em vez do 100% local), abre a conversa por voz e já manda o resto da frase ("GIDEON, que horas são?"). 15 s sem fala: fecha e volta a esperar. Testado com reconhecedor simulado (chamar, separar o pedido, voltar a esperar depois de erro). Também: GIDEON PC 2.2 só abre uma janela por vez (duas dividiam as ordens).
- **Controle da tela (fase 7.3 / 1):** "abre uma aba nova e pesquisa X", "escreve isso no Word" → ferramenta `pc_controlar`. Ciclo: print do monitor principal → modelo de visão (`gideon_config.modelo_tela`, padrão gemini-3.5-flash) decide UMA ação em JSON (clicar/digitar/tecla/rolar/esperar, coordenadas 0-1000) → o GIDEON PC 2.1 executa com pyautogui → repete (até 15 passos ou ~110 s). Ações que enviam, compram, pagam, apagam ou publicam param e mandam Aprovar/Negar no Telegram; aprovando, continua. Parar na hora: mouse no canto de cima, à esquerda. Atalhos do sistema (Win+R, Ctrl+Shift+Esc…) bloqueados no PC; nunca banco, pagamento, senhas ou terminal. Resultado e passos no Telegram e em `gideon_acoes`. Função v35 (junto: `ver_conversa`, `enviar_telegram`, rota `memoria-claude`).
- **GIDEON PC 2.0 em Python:** o `.ps1` também foi bloqueado pelo antivírus, e liberar no Windows não adiantou. Programa refeito em Python (`gideon_pc.py`, mesmas ferramentas e regras). Download: `https://gideon-home.onrender.com/pc/gideon_pc.py`. Testes na máquina de testes ✅ (11 ordens, incluindo 4 recusas de segurança).
- **GIDEON no iPhone** (decisão 015): rota `celular` (chave `/celular` no Telegram, vale 1 ano) e ferramenta `celular_abrir` (ligar, SMS, WhatsApp, rota, música, vídeo, site, app; só aparece no canal celular). O atalho do app Atalhos dita o pedido, a Siri fala a resposta e o iPhone abre o link; ligação e mensagem só abrem preenchidas (quem confirma é o dono). Links da resposta vão para o Telegram; pedidos que precisam de OK mandam Aprovar/Negar no Telegram. Guia: `https://gideon-home.onrender.com/celular.html`. Funções v33 e v34.
- **Falhas achadas no teste do iPhone:** (1) o modelo dizia "estou abrindo o Spotify" sem chamar a ação (5 de 6 pedidos). Correção: pedido do iPhone para abrir/ligar/tocar/rota obriga uma chamada de ferramenta na primeira volta, e a trava de promessa agora pega "abrindo", "ligar", "tocar", "traçar" e nome de ferramenta escrito como texto. Depois: Spotify, Waze, Instagram, WhatsApp, pergunta e hora ✅. (2) O registro não aceitava os canais `celular` e `home` (migração 012). (3) 6 pedidos ao mesmo tempo estouram o limite grátis de 15 por minuto do modelo (só em teste).
- Função **v36** publicada (modo privado `privado:` e `pc_ia_local`). Teste: com o PC desligado/antigo, devolve "o programa do PC está desatualizado: baixe o GIDEON PC 2.3" ✅.
- **Fase 3 (AI Company), decisão 017.** Equipe de agentes dentro da função:
  - **Quem:** diretor, pesquisador, analista, programador, testador e revisor.
  - **Como roda:** o plano só roda depois do OK do dono. Cada tarefa roda numa chamada separada da função (rota `equipe-passo`, limite de tempo do plano grátis). O agendador `gideon-equipe` só chama quando há missão andando (migração 013).
  - **Painel:** mensagem de andamento no Telegram, com Cancelar, e `/equipe`. Página `equipe.html` no GIDEON Home, com botão "👥 Equipe" no topo.
  - **Entrega:** resumo + arquivo HTML com o trabalho de cada agente, fontes e parecer do revisor, guardado na memória.
  - **Publicação:** função v37.
- **Falha achada no teste da missão 1 (programa de médias escolares):**
  - O testador deu "com problemas": matérias repetidas sobrescreviam a nota, e os testes dele chamavam funções que o código não tinha.
  - Mesmo assim, o revisor deu 10/10 e a entrega dizia "código corrigido e testado". **Era falso:** o arquivo entregue era a versão sem correção.
  - **Correção (v38):**
    - testador "com problemas" → o programador refaz sozinho com o relatório dele e o testador confere de novo (até 2 rodadas por missão);
    - revisor: aprovado=false e nota ≤ 6 se o código não corrigiu o que o testador apontou;
    - diretor: escreve "conferido", nunca "testado", e lista o que ainda tem problema;
    - fontes com link.
- Testes da equipe (função v38, missões silenciosas com canal `sistema`):
  - **Missão 2** (mesmo pedido): pesquisador → programador → testador "aprovado" → revisor 10/10 → entrega, em ~1,5 min.
    - **Rodado de verdade na máquina de testes:** os 10 testes do testador passaram (`10 passed`).
    - O programa calculou certo: Português 7,5; Química 4,5, marcada abaixo de 6; média geral 6,00.
  - **Missão 3** (cópia da missão 1, em que o testador tinha dito "com problemas"):
    - o programador refez sozinho (rodada 1) e as 4 funções que os testes usam agora existem no código;
    - o testador conferiu de novo e aprovou;
    - a entrega diz "conferido", não "testado".
  - **Painel:** a rota `home-equipe` devolve o trabalho completo em HTML (código, parecer, sem scripts); `https://gideon-home.onrender.com/equipe.html` no ar.
  - **Custo:** missão de 3 tarefas ≈ 26 mil tokens de entrada e 7 mil de saída, dentro do plano grátis.

## 2026-11-12
- **Fase 5 (Self-Improving), decisão 018:** primeira bateria completa, **nota 9,7** (29 de 30). A falha foi o teste 14 ("procura no meu Drive o trabalho de história"): ela inventou um arquivo e um link. Duas regras foram propostas e testadas antes (pc_controlar avisar o Telegram; não inventar resultado de busca). Nenhuma virou proposta, porque consertavam o alvo mas quebravam testes que passavam. É o filtro funcionando: nada é proposto ao dono sem ganho limpo.
- **Fase 6 (Nexus OS), decisão 019:** área de trabalho da GIDEON no navegador, `https://gideon-home.onrender.com/nexus.html`.
  - **Janelas:** conversa, arquivos (PC e Drive), terminal, editor de código, memória, tarefas e lembretes, equipe, automações.
  - **Sino:** pedidos esperando OK com Aprovar/Negar, avisos, erros e lembretes. Aprovar pelo Nexus executa igual ao botão do Telegram, e o dono recebe "🖥️ Pelo Nexus: …" no Telegram.
  - **Servidor:** função nova `nexus` (pequena; a `gideon` não foi mexida) e migração 015 (`gideon_nexus_automacoes`). Entra com a chave do GIDEON Home (`/home`).
  - **Testes:**
    - as rotas responderam 200 e a chave errada deu 401;
    - um pedido de teste foi aprovado pelo Nexus e executado;
    - a conversa usou as ferramentas certas em 12 s;
    - na página (navegador automático), as 8 janelas, arrastar, aprovar e a conversa funcionaram, sem erro no console; no celular, sem rolagem para o lado.
  - **Achado e corrigido:**
    - as janelas abriam em cima dos ícones;
    - o topo do GIDEON Home passava da tela em celulares de 360 px (agora os botões quebram de linha);
    - o painel da equipe dentro do Nexus não mostra mais "voltar".
  - **No GIDEON Home:** botão "🖥️ Nexus" no topo.
- **Roteador de modelos (decisão 020):** pedido difícil (comparar, analisar, programar, planejar, calcular, escrever um texto, arquivo ou mensagem longa) vai para o `gemini-3.5-flash`; o resto para o `gemini-3.5-flash-lite`. iPhone sempre no rápido. Desliga com `gideon_config.roteador = nao`.
- **Juiz dos testes corrigido:** o teste 14 tinha reprovado por engano. O arquivo "Revisão de história" existe no Drive; o juiz não via o que a ferramenta devolveu e achou que era invenção. Agora o juiz recebe o resultado de cada ferramenta (o registro do teste continua guardando só o nome e os argumentos).
- **Nexus:** ação que pede OK feita pela conversa do Nexus (canal `home`) vira pedido no sino 🔔.
- **Publicação pelo Git (decisão 021):** a função `gideon` agora é uma linha que importa o código do GitHub preso a um commit. Função de teste `gideon-teste` para provar antes.
  - Versões no ar: **v41 = commit `453e7fe`**. Antes: v39 = commit `4e6da54` (para voltar atrás, publicar com esse commit).
- **GitHub na GIDEON (decisão 022), só leitura:**
  - **Ferramentas novas:** `github_listar` (os projetos de código do dono) e `github_ler` (README, arquivos e últimas mudanças, ou um arquivo/pasta). Valem no Telegram, no iPhone, na voz, no Nexus e na equipe; o pesquisador e o programador leem o código de verdade antes de escrever.
  - **Memória:** agendador `gideon-indexar-github` (07h43): o projeto que mudou vira um resumo com link (até 3 por dia).
  - **Migração 016:** usuário do GitHub em `gideon_config`, agendador e 2 testes novos na bateria (área `github`).
  - **Sem chave:** só os 5 projetos públicos e 60 pedidos por hora. Os 2 privados entram quando o dono cadastrar a chave grátis `GITHUB_TOKEN`.
  - **Testes na `gideon-teste`:** listar, ler projeto, pasta e arquivo; projeto sem README; as duas conversas chamaram a ferramenta certa em menos de 4 s.
  - **Resumo sem segredos:** o primeiro resumo copiou um PIN escrito no README do projeto `teste`. Agora o resumo é instruído a nunca copiar senha, PIN, chave ou token, e o filtro `semSegredos` apaga o que escapar. O resumo antigo foi trocado.
  - **No ar:** **v42 = commit `9ee6f93`** (antes: v41 = commit `453e7fe`). Conferido em produção: Telegram ligado, lembretes respondem, conversa sobre o Be2Beauty chamou `github_ler` (3 s).
- **Cache por significado (decisão 023, Base 0.4):** pergunta geral repetida, mesmo escrita de outro jeito, é respondida com a resposta guardada, sem chamar o modelo (menos de 1 s, 0 tokens).
  - **Nunca vem do cache:** pergunta pessoal, de agora (hoje, preço, notícia, clima...), com ação (lembrete, manda, pesquisa...) ou no meio de uma conversa; resposta que usou ferramenta ou a memória; bateria de testes.
  - **Segurança contra resposta errada:** além do significado (≥ 0,90), as palavras importantes e os números precisam ser os mesmos ("Austrália" ≠ "Áustria"). Mudou o prompt ou entrou regra nova, o cache antigo deixa de valer. 👎 tira a resposta do cache. Vale 3 dias.
  - **Migração 017:** tabela `gideon_cache_respostas`, função `gideon_cache_buscar` e `gideon_config` (`cache`, `cache_limite`, `cache_dias`). Desliga com `cache = nao`.
  - **Relatório de domingo:** linha nova "Respondidos pelo cache (sem gastar IA)".
  - **No ar:** **v43 = commit `e3e9700`** (antes: v42 = commit `9ee6f93`). Testado na `gideon-teste` e conferido em produção: Telegram ligado, lembretes respondem, pergunta repetida veio do cache em 0,55 s.
- **Self-Improving, 2ª bateria conferida (rodada 3, 12/11 às 7h):** nota 9,7 (29 de 30; antes 9,3). A falha (teste 14) era engano do juiz, já corrigido; passou na rodada 6. A regra testada ficou sem ganho (quebrou 2 testes na confirmação) e não foi proposta. Relatório de domingo conferido sem enviar. Detalhes na decisão 018, seção Testes.
- **Voz da GIDEON mais suave e fria (pedido do dono, 12/11):** o GIDEON Home ganhou no prompt de voz o "jeito de falar": suave, calma, fria e controlada, tom neutro, sem entusiasmo e em ritmo normal (não lento). O timbre continua `Kore` até o dono escolher entre 5 amostras (Kore, Despina, Achernar, Erinome, Vindemiatrix); a troca é só mudar `gideon_config.voz_gideon`, sem publicar.
  - **Amostras:** geradas por uma função temporária `gideon-vozes` (só gera áudio de uma frase fixa, protegida por uma chave descartável). Ela é desligada depois da escolha. O limite grátis de voz do Google acabou depois de 9 amostras no dia.
  - **No ar:** **v44 = commit `c50453f`** (antes: v43 = commit `e3e9700`). Conferido: Telegram ligado, lembretes respondem, o GIDEON Home abre a sessão de voz com o estilo novo no prompt.
- **Timbre escolhido: `Despina`** (o dono deixou a escolha comigo): tom mais grave e estável e a mais rápida das 5 amostras. `gideon_config.voz_gideon = Despina`. A função temporária `gideon-vozes` foi desligada (responde 410). Detalhes na decisão 013.

## 2026-11-13
- **Voz:** timbre `Despina` + jeito de falar suave e frio (ver entradas de 12/11 e a decisão 013).
- **Ideias do dono guardadas:** `docs/modulos-10-a-60.md` e `docs/modulos-61-a-110.md` (versão oficial; "Stark" trocado por GIDEON), com o que a GIDEON já tem de cada módulo.
- **GIDEON Core (módulos 61 + 100, primeira parte, decisão 024):** https://gideon-home.onrender.com/core.html
  - Núcleo 3D azul com GIDEON Lab, Neural Lab e World Lab em órbita. Cada parte abre um painel que funciona.
  - **Centro de comando** com números reais e o botão "Iniciar nova missão" (plano da equipe com Aprovar/Cancelar).
  - Também tem conversa com a GIDEON, modelos em uso, busca na memória e projetos.
  - Função `nexus` v2 (rota `comando`), agora publicada pelo Git: **v2 = commit `205f136`** (antes: v1 com o arquivo inteiro). Atalho "🌐 Core" no GIDEON Home.
  - Próximas partes: gestos pela câmera; CPU/RAM/GPU do PC (pede uma versão nova do GIDEON PC).
- **Tema da parte escrita (decisão 025):** os dois modelos do dono viraram `home/tema/gideon-tema.json` + `home/tema/gideon-tema.css`. Aplicado no GIDEON Core:
  - título em maiúsculas com palavra em itálico lilás e barrinha em cima;
  - cartões de vidro com números grandes;
  - passos 01/02/03 na missão nova;
  - botão em degradê azul-violeta.
- **GIDEON Core, 3D novo e sem roxo (pedido do dono):**
  - o núcleo virou um reator de plasma azul com anéis em arcos;
  - base holográfica (grade, onda de luz, feixe);
  - os labs viraram cristais, com arcos de dados e pulsos;
  - fundo preto profundo.
  - Tema 1.1: azul elétrico e ciano, sem roxo (decisões 024 e 025).
- **GIDEON Core, gestos pela câmera (módulo 61, parte 2):**
  - botão "✋ Gestos";
  - apontar = cursor; pinça = clicar; pinça e mexer = girar e zoom; mão aberta = menu circular; punho = fechar;
  - a câmera só liga no botão e a imagem não sai do aparelho;
  - leitor de mãos (MediaPipe 1.2.0 e o modelo) hospedado no próprio site.
  - Testado com câmera falsa e mãos simuladas; falta o teste do dono com a mão de verdade.
- **Código de entrada (sem Telegram):** o Claude gera um código de uso único (15 min). O dono digita na tela do cadeado do GIDEON Core, e o aparelho fica liberado por 30 dias.
  - Rota `nexus/entrar` e tabela `gideon_codigos_entrada` (migração 018). No banco fica só o hash; trava depois de 8 erros.
  - **No ar:** função `nexus` **v3 = commit `cb1fdb7`** (antes: v2 = `205f136`).
  - O dono entrou no iPhone assim.
- **Thought Map (módulo 72, decisão 026):** botão "🧭 Mapa" no GIDEON Core. A IA transforma um problema num mapa com partes, hipóteses, alternativas, riscos e dependências.
  - Em cada item dá para expandir com IA, virar tarefa de verdade, renomear ou apagar.
  - Os mapas ficam guardados (`gideon_mapas`, migração 019).
  - **No ar:** função `nexus` **v4 = commit `3eb0714`** (antes: v3 = `cb1fdb7`).
- **GIDEON abre as telas onde o dono estiver (pedido do dono):** ferramenta `abrir_na_tela`.
  - **Onde abre:** no iPhone (pelo atalho), no GIDEON Home (voz), no Nexus e no Core (a tela muda sozinha), no Telegram (botão 🌐 Abrir, com a chave só no botão) e no PC (navegador; GIDEON PC 2.4).
  - **Endereços:** `core.html#abrir=comando|gideon|neural|world|missao|mapa|visualizer` (com `mapa=ID` ou `assunto=...`).
  - **Situação:** no ar desde 30/11/2026: `gideon` v45 e `nexus` v5 (commit `d1413d8`), depois de 6 de 6 na cópia de teste e da conferência na produção. Decisão 028.
- **Neural Visualizer (módulo 86, parte 1, decisão 027):** uma rede neural de verdade aprendendo ao vivo no aparelho, com neurônios, pesos, fronteira de decisão e curva do erro, no Neural Lab (tecla 6). Testado: espiral de 70% para 98%, círculo 100%.
- **Neural Visualizer com 3D novo (pedido do dono):**
  - camadas em placas holográficas;
  - neurônios com miolo que acende e bolha de vidro;
  - sinais correndo pelas conexões;
  - chance de cada classe na saída;
  - bloom.

- **Botão "Liberar outro aparelho" retirado (pedido do dono):** a mudança do commit `98dc89d` foi desfeita (nunca chegou ao servidor). A entrada continua como antes: link do /home no Telegram ou código de entrada gerado pelo Claude.
- **GIDEON Core com o painel lateral em abas (pedido do dono, 30/11):**
  - em cima, quatro abas trocam de painel sem fechar: Comando, GIDEON, Neural, World;
  - dentro de cada painel, abas próprias:
    - **Comando:** Visão geral, Computador, Atividade;
    - **GIDEON Lab:** Conversa, Ferramentas, Módulos;
    - **Neural Lab:** Modelos, Rede neural, Memória, Módulos;
    - **World Lab:** Projetos, Simulações;
  - cada painel lembra a última aba aberta;
  - a aba **Computador** mostra se o GIDEON PC está ligado, avisa quando precisa atualizar para a 2.4 (com o link), lista o que pedir e tem o botão "Pedir agora";
  - com o painel aberto no PC, a barra de baixo fica no espaço livre em vez de sumir atrás do painel;
  - testado com Playwright no PC e no celular: abas, busca na memória, conversa, "Pedir agora" e nenhum erro.
- **Deep Research completo (01/12, pedido do dono "vamos fazer tudo que falta"):**
  - o relatório ganhou a seção **"Força das evidências"**: cada afirmação importante sai como forte, média ou fraca, com as fontes e o motivo. Uma fonte só nunca é forte;
  - aba **Pesquisas** no GIDEON Lab do Core: pede uma pesquisa nova, lista os relatórios (com "pesquisando…" que se atualiza sozinho) e abre o relatório inteiro, com fontes clicáveis e as evidências coloridas (verde forte, amarelo média, vermelho fraca). Não depende do Telegram;
  - rotas `nexus/pesquisas` e `nexus/pesquisa`;
  - testado com pesquisas de verdade na cópia de teste (24 fontes em 39 s) e com Playwright no PC e no celular;
  - no ar: `gideon` v46 e `nexus` v6 (commit `73d3d36`). Produção conferida: lista e relatório pelo Nexus, lembretes, voz e Nexus sem chave (401). Voltar atrás: `gideon` com `d1413d8` (v45) e `nexus` com `d1413d8` (v5).
- **Screen Intelligence (projeto 7), parte que não depende do PC (01/12):**
  - cinco jeitos de olhar uma imagem (`functions/gideon/visao.ts`, usado pelas duas funções): explicar, gráfico, botões e campos, passo a passo e formulário;
  - `pc_ver_tela` ganhou o `modo`; a GIDEON escolhe sozinha pelo pedido. Testado: "o que diz o gráfico" → gráfico, "onde clico" → passo a passo, "me ajuda a preencher" → formulário;
  - aba **Visão** no GIDEON Lab do Core: escolher um print ou foto (o aparelho diminui para 1600 px) ou "Olhar a tela do PC". Rota `nexus/ver-imagem`; a imagem não é guardada;
  - testado de verdade com as imagens de `testes/visao/`: o gráfico foi lido certo (120, 310, 260, queda em abril), os campos foram listados, os passos saíram numerados e a senha ficou "você preenche";
  - no ar: `gideon` v47 e `nexus` v7 (commit `7c81295`). Voltar atrás: `gideon` com `73d3d36` (v46) e `nexus` com `73d3d36` (v6).
- **Digital Robot (módulo 77, parte 1, decisão 029):** robô 100% virtual no GIDEON Core (World Lab → Simulações, tecla 7), com:
  - rodas, LIDAR, câmera, para-choque e odometria;
  - 4 ambientes; mapa que o robô monta sozinho;
  - 4 falhas e 4 estratégias, com comparação lado a lado;
  - "GIDEON, abre o robô virtual" (`abrir_na_tela` com `robo_virtual`).

  Testado no Node (todas as estratégias, ambientes e falhas) e com Playwright (abrir, dirigir na mão, comparar, Esc, PC e celular).

  No ar: `gideon` v48 (commit `48648ab`). Produção conferida: "abre o robô virtual" → `core.html#abrir=robo`, lembretes e voz ok. Voltar atrás: `gideon` com `7c81295` (v47).
- **Invention Lab (módulo 64, parte 1, decisão 030):** no GIDEON Core (tecla 8 ou GIDEON Lab → Ferramentas), a ideia de um aparelho vira:
  - conceito, peças e ligações pino a pino;
  - caixa 3D com as peças e os fios;
  - simulador das regras ("Testar sozinho") e código Arduino para baixar;
  - lista que separa hipóteses do que já foi validado.

  Tabela `gideon_invencoes` (migração 020); rotas `invencao*` no Nexus; `abrir_na_tela` com `invention_lab` e a ideia em `assunto`. Testado com a IA de verdade ("monitor do quarto" e "alarme de porta aberta") e com Playwright no PC e no celular.

  No ar: `gideon` v49 e `nexus` v9 (commit `f2bf5dc`). Produção conferida: "abre o Invention Lab", lembretes, voz, `nexus/invencoes` e `nexus/comando`. Voltar atrás: `gideon` com `48648ab` (v48) e `nexus` com `bbf1748` (v7).
- **Bancada Virtual (módulo 65, parte 1, decisão 031):** no GIDEON Core (tecla 9 ou GIDEON Lab → Ferramentas):
  - montar um circuito com ESP32 e 9 peças, ligando fios por toque;
  - 6 programas prontos que funcionam com os pinos que o dono ligou;
  - verificação de erros (curto, LED sem resistor, sensor fora do ADC, pino só de entrada…);
  - código Arduino gerado e revisão pela GIDEON.

  `abrir_na_tela` com `bancada_virtual`. Testado com Playwright no PC e no celular (6 programas, 3 erros de propósito, fios por toque).
- **INCIDENTE (02/12/2026): GIDEON fora do ar por limite de tráfego do Supabase.**
  - **O que houve:**
    - desde 01/12 às 22h45 UTC, todas as chamadas recebem o erro 402 (`exceed_egress_quota`);
    - o plano grátis dá 5 GB de tráfego por mês para a **organização inteira**;
    - na mesma organização (a da Vercel) está o projeto `lojas-dados`, das lojas, que também ficou bloqueado.
  - **Causa:**
    - não é o GIDEON, que gastou só alguns MB (conferido nos registros);
    - o `lojas-dados` guarda os banners das lojas como imagem dentro do banco: 6 banners de cerca de 2,7 MB, uns 16 MB no total;
    - `ler_dados_prefixo` foi chamado umas 1.470 vezes, o que dá dezenas de GB.
  - **Saídas:**
    - esperar o próximo ciclo de cobrança, quando o limite volta;
    - pagar o Pro (US$ 25 por mês, pela Vercel), o que destrava na hora;
    - tirar o GIDEON dessa organização, para ele ter os 5 GB só dele;
    - em todos os casos, tirar os banners do banco, senão acontece de novo (e sem período de tolerância).
  - A Bancada, o robô e a rede neural do Core continuam funcionando, porque rodam no aparelho.
  - **Decisão do dono:** separar o GIDEON numa organização só dele (5 GB só do GIDEON) e corrigir as lojas.
  - **Correção das lojas** (commit `f4a5bed` no ramo `claude/beauty-now-ecommerce-fbfxh2`, com OK do dono):
    - função nova `ler_dados_resumo` no `lojas-dados`, que lê tudo menos a imagem dos banners;
    - o boot do servidor caiu de 16 MB para 47 kB;
    - as imagens vêm do `banners-enviados.json` do GitHub; só um banner mais novo que o backup é buscado no banco;
    - testado com banco e backup falsos: 1 leitura leve, banner igual vindo do GitHub, banner novo vindo do banco, apagado não aparece.
  - **04/12: a transferência foi recusada.** O Supabase não transfere projeto enquanto a organização de origem está bloqueada. O dono criou a organização "Guilherme 2" (vazia) e decidiu **esperar o ciclo virar**, por volta de 11/12, já que a conta foi ligada à Vercel em 11/11/2025.
  - **Lembrete marcado para 11/12 às 12h (Brasília):** conferir se o GIDEON voltou e, se sim, transferir para a "Guilherme 2", publicar a v50 (Bancada) e conferir as lojas.
- **Modo Turbo do GIDEON PC 2.5 (pedido do dono "aumentar a velocidade", decisão 032):**
  - o PC roda o controle da tela e pede o próximo passo direto (`pc-passo`), sem voltas pelo banco;
  - até 4 ações por passo e print menor (1280 px);
  - mouse mais rápido e espera inteligente (segue quando a tela para de mudar).

  Testado com servidor falso. Página de download e Core já pedem a 2.5. **O servidor só vai ao ar quando o Supabase sair do bloqueio (~11/12).**
- **Holograma de mesa (ideia 2 das "surreais", decisão 033):**
  - botão 🔺 Holograma na página de voz: o rosto 4 vezes em cruz, para uma pirâmide de plástico em cima do celular;
  - a conversa por voz continua; tem ajustes de tamanho, meio e inverter, e um guia "Como montar";
  - roda no aparelho, então funciona mesmo com o Supabase bloqueado.
- **GIDEON PC 2.6: ponte local, Raio-X do PC e Minority Report (ideias 3 e 6, decisão 034):**
  - o GIDEON PC abre uma porta só dentro do PC (127.0.0.1), aceita só o site do GIDEON e só depois do código de pareamento da janela dele;
  - **Raio-X** (Core, tecla 0): o PC em 3D com CPU por núcleo, memória, disco, rede, programas e diagnóstico, ao vivo;
  - **Minority Report:** a mão no ar mexe o mouse (clique, arrastar, clique direito, rolar), com janela flutuante. Cerca de 5 ms por comando, sem internet;
  - testado com GIDEON PC de teste e Playwright; o servidor ganhou `raio_x_pc` e `minority_report` em `abrir_na_tela` (vai na v50).
- **GIDEON na TV (ideia 8 das "surreais", decisão 035):**
  - página nova https://gideon-home.onrender.com/tv.html (atalho 📺 TV na página de voz e no Core);
  - mostra o rosto da GIDEON, um relógio grande, o clima de agora e das próximas 12 h (Open-Meteo, grátis), a lista "Hoje" com compromissos e lembretes, e as tarefas abertas;
  - **Presença** (opcional): a câmera só compara quadros minúsculos no aparelho. Quando você chega, ela diz oi e dá o resumo do dia, e o rosto olha para onde você está. Sem ninguém, a tela escurece e o rosto dorme;
  - o lembrete toca na hora e o compromisso 10 min antes, com cartão grande e voz. De madrugada ela só mostra, sem falar;
  - feita para o controle remoto, com a tela sempre acesa e proteção para TV OLED;
  - agenda, lembretes e tarefas usam ferramentas que já existem (só leitura), então **não precisa publicar nada no servidor**. Eles aparecem quando o Supabase voltar.
