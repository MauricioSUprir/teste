# 032 — Modo Turbo do GIDEON PC (2.5)

**Data:** 04/12/2026 · **Situação:** código pronto e testado; publicar o servidor quando o Supabase sair do bloqueio (~11/12)

## Problema
O controle da tela (`pc_controlar`) era lento, uns 5 a 9 s por passo. Em cada passo:
- o servidor pedia o print por uma ordem no banco, o PC pegava, tirava o print (1600 px) e devolvia pelo banco;
- a IA decidia **uma** ação, que ia de novo pelo banco para o PC executar;
- os dois lados ficavam conferindo o banco a cada 0,7 s, e o PC ainda esperava 0,6 s fixos depois de cada ação.

## Decisão
- Com o PC 2.5, o servidor manda **uma ordem só** (`pc_controlar_local`), e o **próprio PC roda o controle**:
  1. tira um print **menor** (1280 px, JPEG 60, uns 100 KB);
  2. manda **direto** para a rota `pc-passo`, sem passar pelo banco;
  3. a IA devolve **até 4 ações seguidas** quando não precisa olhar a tela entre elas (ex.: clicar na busca, digitar, Enter) e prefere atalhos (ctrl+l, win + nome do programa);
  4. o PC executa com o **mouse rápido** (0,05 s em vez de 0,2 s);
  5. ele tira o próximo print **assim que a tela para de mudar** (até 2 s), em vez de esperar um tempo fixo.
- **Limites:** até 25 rodadas e 2 minutos.
- **Resultado:** volta por `pc-resultado` (`fecharTurbo`), que registra em `gideon_acoes` e avisa o dono.
- **Segurança igual:**
  - quem decide é o servidor;
  - ação sensível (enviar, comprar, apagar…) para antes e vira pedido de OK (sino do Nexus e Telegram);
  - aprovando, recomeça já aprovado;
  - mouse no canto para na hora;
  - as mesmas proibições: senha, banco, terminal.
- **Compatível:** PC 2.4 ou mais velho continua no jeito antigo; o PC 2.5 também atende as ordens antigas.

## Teste (servidor falso, modo de teste do PC)
- Ordem recebida; print de 13 KB enviado; 3 ações executadas numa rodada; "pronto" na seguinte.
- Resultado com os passos devolvido: 2 chamadas no lugar de umas 12 voltas pelo banco.
- Falta medir no PC de verdade quando o GIDEON voltar. Esperado: 2 a 3 vezes mais rápido.
