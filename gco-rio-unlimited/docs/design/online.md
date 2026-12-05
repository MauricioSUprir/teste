# Online

Modo online do GCO: Rio Unlimited. Começou na v0.28.0 com a fase 1, "cidade
com amigos".

## Fase 1: cidade com amigos (v0.28.0)

**O que o jogador faz:**
- No menu (título ou pausa), **Online**. Escolhe um nome (2 a 16 letras;
  fica guardado no aparelho) e:
  - **Criar sala:** recebe um código de 5 letras e números (ex.: `K7M2P`),
    sem as que se confundem (O, 0, I, 1, L).
  - **Entrar:** digita o código de um amigo. Maiúsculas, minúsculas,
    espaços e traço tanto faz.
- Até **8 jogadores por sala**, cada um com uma cor (nome e ponto no mapa).
- Na cidade, cada um vê os outros:
  - **A pé:** o corpo do protagonista com a roupa que o outro escolheu.
    Anda, corre, pula, agacha, nada, mira e cai como ele.
  - **No carro, na moto, no barco e no avião.** É o mesmo modelo e a mesma
    cor do veículo do outro. Na moto e no bote, o corpo vai sentado.
  - **Nome em cima da cabeça,** na cor do jogador. Ele some depois de
    320 m e fica mais claro com a distância.
  - **Ponto no minimapa** (preso na borda quando o outro está longe) e no
    mapa grande, com o nome.
- **Chat:**
  - No computador, **T** abre, **Enter** manda e **Esc** fecha.
  - No celular, use o botão **Chat**.
  - Enquanto o campo está aberto, as teclas vão só para o texto (W não anda).
  - As mensagens somem da tela depois de 14 s e voltam quando o chat abre.
- **Avisos:** quando alguém entra ou sai da sala. Quando o dono sai, a sala
  passa para quem está nela há mais tempo, e essa pessoa recebe um aviso.
- **A hora e o clima da sala são os do dono.** Quem entra passa a ver a
  mesma hora e o mesmo tempo (chuva, tempestade). Ao sair da sala, o clima
  volta ao das configurações.
- **Cada um continua com o próprio jogo salvo:** dinheiro, missões, carros,
  casas, polícia, pedestres e trânsito são de cada um. É por isso que um
  jogador não pode entrar no carro do outro nem estragá-lo (o carro do outro
  só repete a posição que chega pela rede). O trânsito de cada jogo desvia
  dos carros dos outros jogadores.
- **Veículos parados:** os carros e motos estacionados, os barcos da marina
  e da colônia e os aviões do aeroporto são os mesmos em todos os jogos.
  Quando um amigo pega um deles, a cópia parada some do seu jogo, para não
  ficarem dois um dentro do outro. O carro sai da cidade; o barco e o avião
  voltam para a vaga depois, longe de você (como depois de afundar ou
  cair).

**Selo no canto:** "Online", o código da sala e quantos estão nela (ex.:
`3/8`).

## Como funciona

```
jogo (navegador)                 servidor (Render, Node + ws)
─────────────────                ─────────────────────────────
OnlineClient ── ola/criar/entrar ──▶ Lobby (salas, vagas, dono)
             ── estado (10/s)    ──▶ guarda o último de cada um
             ◀── quadro (10/s)  ──  manda o de todos da sala
             ── chat             ──▶ manda para a sala
RemotePlayers: buffer + interpolação (200 ms atrás) → corpo, veículo, nome
```

**Quem manda em quê:**
- Cada jogo é dono do próprio jogador. Ele manda o estado 10 vezes por
  segundo: posição, direção, velocidade, se está no chão, agachado, nadando,
  armado, mirando ou caído, a roupa, a vida, o veículo (tipo, modelo, cor,
  pose, velocidade, esterço) e a hora e o clima.
- O servidor confere cada estado: números no lugar, posição dentro do
  mundo, ângulos entre −π e π. Só a hora e o clima do dono passam adiante.
- Dez vezes por segundo, o servidor manda para cada sala o último estado de
  todos (o "quadro").

**Desenho liso:**
- Cada jogador remoto guarda os últimos 24 estados que chegaram.
- Cada quadro do jogo desenha o ponto entre os dois estados em volta de
  "agora menos 200 ms", na hora do servidor.
- O relógio do servidor visto daqui segue o quadro que chegou mais rápido.
  Ele aceita uma rede que ficou mais lenta de vez.
- Um salto grande entre dois estados (hospital, teleporte) pula direto, sem
  deslizar pela cidade.

**Servidor dormindo:**
- No plano gratuito do Render, o servidor dorme quando ninguém joga.
- Antes de conectar, o jogo pede `/saude` a cada 3 s, por até 100 s. Esse
  pedido acorda o servidor, e a tela diz que ele está acordando.

**Arquivos:**
- `src/net/protocol.ts`: as mensagens e as conferências (nome, chat, código,
  estado, limite de mensagens, origens). É puro e não importa nada.
- `src/net/lobby.ts`: as salas. Também é puro.
- `server/index.mjs`: o servidor (http + WebSocket). Roda os dois arquivos
  acima direto no Node, que apaga os tipos do TypeScript a partir da 22.18.
- `src/net/interp.ts`: o buffer, a interpolação e o relógio do servidor.
- `src/net/OnlineClient.ts`: a conexão. Acorda o servidor, se apresenta,
  cria ou entra na sala, manda o estado e o chat, avisa quando cai.
- `src/net/RemotePlayers.ts`: os outros jogadores em 3D (corpo, carro, moto,
  barco, avião).
- `src/net/Online.ts`: junta as partes. Manda o estado, aplica a hora e o
  clima do dono e cuida do chat e dos pontos no mapa.
- `src/ui/OnlineUi.ts`: a tela de salas, o selo, o chat e os nomes em cima
  das cabeças.

## Segurança

- **Mensagens:**
  - O servidor aceita até 4 KB por mensagem.
  - Cada conexão pode mandar 30 mensagens por segundo, com folga para 60
    seguidas. Passando disso, a mensagem é recusada. Depois de 300 recusas,
    a conexão cai.
  - O chat aceita 1 mensagem por segundo, com folga para 3.
- **Limites do servidor:** até 200 conexões e 60 salas ao mesmo tempo.
- **Sites que podem conectar:** só o site do jogo e as máquinas locais
  (`ALLOWED_ORIGINS`). Outro site recebe 403.
- **Nomes e chat:**
  - Caracteres de controle e invisíveis são tirados.
  - O tamanho é limitado: nome com até 16 letras, chat com até 140.
  - O jogo mostra nomes e mensagens só como texto (`textContent`), nunca
    como HTML. Por isso, `<img onerror=…>` aparece escrito e não roda.
- **Endereço do servidor:**
  - O jogo só troca o endereço do servidor (`?online=ws://…`) nos testes ou
    para uma máquina local.
  - No site, vale o endereço do Render (ou `VITE_ONLINE_URL` no build).
- **Conexões que pararam de responder** caem: o servidor manda um ping a
  cada 20 s.
- **Sem conta e sem senha:** o servidor não guarda nada em disco. As salas
  vivem na memória e somem quando ficam vazias ou quando o servidor
  reinicia.

## Limites da fase 1

- **Sem tiro nem soco entre jogadores.** O tiro de um não acerta o outro
  (fase 2, PvP).
- **Polícia, pedestres, trânsito e missões são de cada um.** As estrelas de
  um não aparecem para o outro. Não dá para entrar no carro do amigo nem
  fazer missão junto.
- **Conexão que cai não volta sozinha:** é preciso entrar na sala de novo
  pelo menu. Se todos saem, a sala some e o código deixa de valer.
- **Servidor gratuito:**
  - Ele dorme sem ninguém jogando, e a primeira entrada pode levar até 1
    minuto.
  - É um só, nos EUA (Virgínia). Do Brasil, cada mensagem demora mais do
    que de perto. Essa demora ainda não foi medida. A interpolação esconde
    a demora no movimento, mas não no chat nem nos avisos.
- **Os veículos dos outros são desenhados mais simples:**
  - O carro não deita na curva (só a moto) e não mostra amassado nem fogo.
  - O avião vem sempre com a pintura padrão.
- **Veículo parado pego antes de você entrar na sala:** se o amigo já
  tinha saído da vaga com ele, a cópia parada continua no seu jogo (ela só
  some quando o amigo pega o veículo com você na sala).
- **Corpos longe somem:** a mais de 450 m, o corpo do outro não é desenhado
  (o nome some a 320 m). O ponto no mapa continua.

## Próximas fases (crime em grupo)

1. **PvP:** tiro e soco entre jogadores, a vida de um caindo no jogo do
   outro e quem derrubou quem.
2. **Polícia online:** as estrelas de cada um visíveis para os outros (o
   procurado aparece no mapa de todos).
3. **Entrar no carro do amigo:** de carona, ou dirigindo.
4. **Crimes e assaltos em grupo:** missões feitas juntos, com o dinheiro
   dividido.

## Rodar na máquina

```
npm ci --prefix server
node server/index.mjs            # porta 8787
npm run dev                      # abra http://localhost:5173/?online=ws://localhost:8787
```

Teste de ponta a ponta (servidor de verdade, dois jogos abertos e um terceiro
pelo menu inicial):
`npm run build && node tests/e2e/online.mjs`.
