# 028 — GIDEON abre as telas onde o dono estiver

**Data:** 13/11/2026 (código) · 30/11/2026 (produção) · **Situação:** aceita, no ar

## Decisão
- **Pedido do dono:** "se eu pedir pra GIDEON, ela abra pra mim, onde é estiver".
- **Como funciona:** a ferramenta `abrir_na_tela` monta o endereço da tela pedida e cada canal abre do seu jeito:
  - **GIDEON Home (voz), Nexus e Core:** a tela muda sozinha;
  - **iPhone (atalho):** o atalho abre o link;
  - **Telegram:** aparece o botão 🌐 Abrir embaixo da resposta;
  - **PC:** com "no PC", o GIDEON PC 2.4 abre no navegador.
- **Telas:** centro de comando, GIDEON Lab, Neural Lab, World Lab, Thought Map (por nome ou assunto novo), nova missão, Neural Visualizer, Nexus, Equipe e voz.
- **Endereços:** `core.html#abrir=comando|gideon|neural|world|missao|mapa|visualizer`, com `mapa=ID` ou `assunto=...`.

## Segurança
- A chave do Home **nunca** passa pelo modelo nem aparece na resposta escrita. Ela vai só no link do celular, no botão do Telegram e no pedido ao PC.
- O GIDEON PC só abre endereços `https://`, e o diário dele não grava o link (o link leva a chave).

## Onde está
- `supabase/functions/gideon/core.ts` (ferramenta, `chaveHome`, `comChave`), `pc.ts` (`pc_abrir` com `url`), `home/pc/gideon_pc.py` 2.4.
- Telas: `home/core.html` (`obedecer()`), `home/index.html`, `home/nexus.html`.

## Testes (30/11/2026)
- **Cópia de teste** (`gideon-teste` v7, commit `d1413d8`), 6 de 6:
  - "abre o centro de comando" e "abre o mapa do computador com IA" (canal home);
  - "abre o Core" (celular) e "abre o Nexus pra mim" (Telegram, com botão);
  - "abre o visualizador da rede neural";
  - "quais lembretes eu tenho?" (nada quebrou).
- **Produção** (`gideon` v45 e `nexus` v5, commit `d1413d8`): "abre o centro de comando", lembretes, voz (`home-sessao`), `nexus/comando`, `nexus/mapas`, todos 200. Sem chave, o Nexus continua negando (401).
- **Voltar atrás:** publicar `gideon` com `c50453f` (v44) e `nexus` com `3eb0714` (v4).
