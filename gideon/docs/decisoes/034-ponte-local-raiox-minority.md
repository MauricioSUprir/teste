# 034 — Ponte local do GIDEON PC 2.6: Raio-X do PC e Minority Report

**Data:** 04/12/2026 · **Situação:** pronto e testado (GIDEON PC de teste e Playwright); o dono precisa baixar a 2.6 e testar no PC dele

## Pedido
Ideias 3 e 6 da lista "surreal" ("pode fazer essas 8"):
- **Minority Report:** controlar o PC com a mão no ar.
- **Raio-X do PC:** ver por dentro do PC ao vivo.

## Por que uma ponte local
Mandar cada movimento do mouse pela internet, pelo Supabase e de volta seria lento (centenas de ms) e gastaria a cota de tráfego, o que já derrubou tudo uma vez. Também não daria para usar com o Supabase bloqueado.

Por isso o navegador fala **direto** com o GIDEON PC, dentro do próprio computador: cerca de 5 ms por comando.

## Decisão
- **GIDEON PC 2.6** abre um servidor HTTP **só em 127.0.0.1:47322**:
  - não fica visível na rede de casa nem na internet;
  - o Windows nem pergunta sobre o firewall.
- **Quem pode usar:**
  - só páginas do `https://gideon-home.onrender.com`; a origem é conferida, e quem não manda origem é barrado;
  - o `Host` precisa ser 127.0.0.1 ou localhost, o que barra o truque de DNS apontando para o PC;
  - **pareamento:** a janela do GIDEON PC mostra um código de 6 números. Ele vale uma vez só e é trocado depois de 5 erros;
  - o arquivo `~/.gideon-pc-ponte.json` guarda só o *hash* do token, de no máximo 5 aparelhos.
- **O que passa pela ponte:**
  - `raiox`: números do PC (CPU por núcleo, memória, discos, taxas de disco e rede, bateria, tempo ligado) e o **nome** dos 12 programas que mais gastam. Nunca a linha de comando, que pode ter senha. Usa a biblioteca `psutil`, que instala sozinha uma vez;
  - `mao`: só o **mouse** (mover, clicar, clique direito, apertar/soltar para arrastar, rolar). **Teclado, arquivos e comandos não passam pela ponte.**
- **Segurança do mouse:**
  - liga com o botão na página;
  - desliga sozinho depois de 2 min sem uso;
  - mouse no canto de cima, à esquerda, **para na hora** (e a página não religa sozinha);
  - nunca encosta nos cantos;
  - se a página cair no meio de um "arrastar", solta o botão em 15 s;
  - espera quando a GIDEON está usando a tela (Modo Turbo).
- **GIDEON Core, módulo "PC ao vivo"** (`home/core-pc.js`, tecla **0**, botões na aba Computador):
  - **🩻 Raio-X:** um PC de vidro em 3D:
    - uma torre de luz por núcleo da CPU;
    - pentes de memória que acendem;
    - disco girando com a leitura e a escrita e o anel do espaço usado;
    - ventoinha que gira com a CPU;
    - cabo de rede com partículas descendo (download) e subindo (upload);
    - os programas que mais gastam como bolhas em órbita, ligadas à CPU.

    Ao lado ficam os números, o gráfico da CPU, a lista de programas e um **diagnóstico** (CPU no limite e quem gasta, memória cheia, disco cheio, bateria baixa).
  - **🖐️ Minority Report:**
    - a câmera lê a mão com o mesmo MediaPipe dos gestos do Core, no próprio PC (a imagem não sai do PC);
    - gestos: ☝️ mover, 🤏 pinça rápida = clique, 🤏 segurar = arrastar, 🤌 polegar com o médio = clique direito, ✌️ dois dedos = rolar (como no celular), ✊ punho = pausa;
    - **filtro 1€** para o cursor não tremer, e só o último movimento vai quando a ponte está ocupada;
    - **janela flutuante** (Document Picture-in-Picture, no Chrome e no Edge): a câmera fica por cima de tudo, e o controle continua enquanto o dono usa outros programas;
    - "Área da mão" e "Suavidade" ajustáveis.
- **Servidor** (vai na v50, ~11/12): `abrir_na_tela` ganhou `raio_x_pc` e `minority_report`.

## Teste
- **Ponte (Python):**
  - sem origem, com origem errada e com Host errado: 403;
  - código errado: recusado;
  - código certo: token (que não vale de novo);
  - Raio-X com números reais;
  - mão desligada: 409;
  - 60 movimentos em 74 ms;
  - ação fora da lista ("digitar"): recusada;
  - token falso: 401.
- **Core (Playwright, mãos de mentira):**
  - pareamento pela tela e Raio-X 3D com números;
  - cliques, arrastar (apertar e soltar), clique direito e rolar chegaram ao GIDEON PC, com 5 a 6 ms por comando;
  - o punho não mexe o mouse;
  - no celular aparece o aviso de que só funciona no PC.
- **Falta:** teste real no PC do dono, com câmera e Windows.
