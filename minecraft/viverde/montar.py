"""Monta o mundo inteiro na memória.  Uso: python3 montar.py PASTA [--sem-estoque] [--so-previa]"""
import os
import sys
import time

import numpy as np

import ambientes as am
import arena
import deposito
import estoques
import logica as lg
import megabase as megabase_mod
import base_secreta
import casa_guilherme
import casas
import magicos
import nucleo as k
import terreno
import trilhos
import uniao
import uniao_sub
import vila


def montar(diz=print):
    t0 = time.time()
    m = terreno.fazer(); terreno.solo(m)
    ctx = dict(pontos={}, terrenos={}, baus=[], maq=[], plantas={}, colhe=[], armaduras=[], prateleiras={}, sem_estoque=set())
    deposito.comum()
    vila.fazer(m, ctx); diz(f"vila {time.time() - t0:.0f}s")
    base_secreta.fazer(m, ctx); uniao.fazer(ctx); uniao_sub.fazer(m, ctx); megabase_mod.acabar(ctx); diz(f"megabase e União {time.time() - t0:.0f}s")
    ctx["arvores_casa"] = casa_guilherme.fazer(ctx); casas.fazer(m, ctx); magicos.fazer(m, ctx); diz(f"casas e itens mágicos {time.time() - t0:.0f}s")
    arena.fazer(m, ctx); diz(f"arena {time.time() - t0:.0f}s")
    trilhos.fazer(m, ctx); diz(f"trilhos {time.time() - t0:.0f}s")
    ctx["arvores"] = vila.vegetacao(m)
    portal_nether(ctx)
    luz_lavouras()
    k.conectar(); k.grama_coberta()
    arena.finalizar_cenarios()
    diz(f"pronto {time.time() - t0:.0f}s")
    # recipientes das máquinas e entradas dos armazéns ficam vazios
    for _, q in ctx["maq"]:
        for c in ("entrada", "saida", "combustivel"):
            if c in q:
                ctx["sem_estoque"].add(q[c])
        for ps in q["passos"]:
            for a in ps[1:]:
                if isinstance(a, tuple) and len(a) == 3:
                    ctx["sem_estoque"].add(a)
    for d in deposito.depositos.values():
        ctx["sem_estoque"].update(d["entradas"]); ctx["sem_estoque"].update(d["bancos"].get(deposito.TRANSB, []))
        for c, l in d["bancos"].items():
            for i, p in enumerate(l):                    # cada categoria com 60% de ocupação, em ordem
                ctx["prateleiras"][p] = 1.0 if i < .6 * len(l) else 0.0
    for _, _, b in ctx["colhe"]:
        ctx["sem_estoque"].add(b)
    lg.f("assentar", k.assentar())
    lg.f("armaduras", [l for x, y, z, c in ctx["armaduras"] for l in (
        f'summon armor_stand {x} {y} {z} {{ShowArms:1b,NoBasePlate:1b,Invulnerable:1b,Tags:["vv_expo"],Rotation:[0f,0f]}}',)])
    return m, ctx


def luz_lavouras():
    """O anel de cima faz sombra no de baixo: luz invisível sobre as lavouras, senão as plantas se soltam."""
    ids = [i for i, b in enumerate(k.paleta) if k.base(b) in ("wheat", "carrots", "potatoes", "beetroots")]
    n, postas = 0, set()
    for x, y, z in np.argwhere(np.isin(k.g, ids)).tolist():
        if any((x + a, y + 1 + h, z + b) in postas for h in (-1, 0, 1) for a in range(-3, 4) for b in range(abs(a) - 3, 4 - abs(a))):
            continue
        if not k.livre(x, y + 1, z):                         # sem espaço para luz: vira musgo
            k.put(x, y, z, "air"); k.put(x, y - 1, z, "moss_block"); continue
        k.put(x, y + 1, z, "light[level=15,waterlogged=false]"); postas.add((x, y + 1, z)); n += 1
    return n


def portal_nether(ctx):
    """Portal comunitário no átrio do 1º subsolo da Base da União."""
    x, y, z = uniao_sub.CX - 13, uniao_sub.S1 + 1, uniao_sub.ZA - 8
    k.box(x - 1, y, z, x + 4, y + 5, z, "obsidian"); k.box(x, y + 1, z, x + 3, y + 4, z, "nether_portal[axis=x]")
    k.placa(x + 5, y + 2, z, "south", ["PORTAL", "COMUNITÁRIO", "para o Nether"], cor="yellow") if k.cheio(k.get(x + 5, y + 2, z - 1)) else None
    ctx["pontos"]["Portal do Nether (1º subsolo da União)"] = (x + 2, y, z + 3)


if __name__ == "__main__":
    m, ctx = montar()
    import collections
    print(len(k.paleta), "estados;", len(ctx["maq"]), "máquinas;", len(ctx["baus"]), "baús de prateleira;", len(am.salas), "salas;", ctx["arvores"], "árvores")
