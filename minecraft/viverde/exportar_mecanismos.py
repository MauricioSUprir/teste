"""Um .schem por mecanismo, isolado e pronto para colar.  Uso: exportar_mecanismos.py PASTA"""
import json
import os
import sys

import numpy as np

import maquinas as mq
import nucleo as k


def main():
    pasta = sys.argv[1]; os.makedirs(pasta, exist_ok=True)
    y = 100; pos = iter([(x, z) for z in range(12, 180, 22) for x in range(14, 180, 34)]); onde = {}
    def faz(arq, fn, *a, **kw):
        x, z = next(pos); onde[arq] = (x, z); fn(mq.Quadro(x, y, z, "east", "south"), *a, **kw)
    faz("fazenda_cana", mq.fazenda_coluna); faz("fazenda_bambu", mq.fazenda_coluna, "bamboo", nome="Bambu"); faz("fazenda_abobora", mq.fazenda_fruta); faz("fazenda_melancia", mq.fazenda_fruta, "melon", nome="Melancia")
    faz("fazenda_cacto", mq.fazenda_cacto); faz("superfornalha", mq.superfornalha); faz("compostagem", mq.compostagem); faz("fabricador_pao", mq.fabricador, "wheat", "bread", (0, 1, 2), "Pão")
    faz("fabricador_bloco_ferro", mq.fabricador, "iron_ingot", "iron_block", range(9), "Bloco de ferro"); faz("pocoes_automaticas", mq.pocoes); faz("geradores_de_pedra", mq.geradores)
    faz("porta_secreta_estante", mq.rs.porta_secreta_biblioteca); faz("cofre_com_senha", mq.rs.cofre_com_senha); faz("separador_de_itens", mq.rs.separador_de_itens)
    faz("elevador_bolhas_sobe", mq.rs.elevador_de_bolhas, 12); faz("elevador_bolhas_desce", mq.rs.elevador_de_bolhas, 12, True)
    k.conectar(); k.completar_nbts()
    vazio = np.array([k.base(b) == "air" for b in k.paleta])
    info = {}
    for n, (x, z) in onde.items():
        a, c = max(0, x - 8), max(0, z - 10)
        q = np.argwhere(~vazio[k.g[a:x + 26, 70:140, c:z + 12]])
        lo, hi = q.min(0) + (a, 70, c), q.max(0) + (a, 70, c)
        caixa = tuple(int(v) for v in (*lo, *hi))
        k.salvar_schem(os.path.join(pasta, n + ".schem"), caixa, caixa[:3], n); info[n] = [int(v) for v in hi - lo + 1]
    json.dump(info, open(os.path.join(pasta, "tamanhos.json"), "w"), indent=1); print(info)


if __name__ == "__main__":
    main()
