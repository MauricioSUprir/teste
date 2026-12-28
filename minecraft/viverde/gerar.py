"""Gera a pasta do mundo pronta para o Paper.  Uso: gerar.py PASTA_DO_SERVIDOR [--sem-estoque]
Escreve as regiões e o datapack; a finalização (luz, criaturas, regras) é feita por finalizar.py num Paper real."""
import json
import os
import pickle
import shutil
import sys
import time

import estoques
import logica as lg
import montar
import nucleo as k


def main():
    pasta, sem = sys.argv[1], "--sem-estoque" in sys.argv
    t0 = time.time()
    m, ctx = montar.montar()
    if not sem:
        print("estoques:", estoques.fazer(ctx))
    k.completar_nbts()
    w = os.path.join(pasta, "world")
    shutil.rmtree(w, ignore_errors=True)
    k.salvar_mundo(os.path.join(w, "region"))
    lg.salvar(os.path.join(w, "datapacks", "viverde"))
    import trilhos
    import maquinas as mq
    json.dump(dict(pontos=ctx["pontos"], terrenos=ctx["terrenos"], maq=[[a, {x: y for x, y in b.items() if x != "passos"}] for a, b in ctx["maq"]],
                   est={c: {x: y for x, y in e.items()} for c, e in trilhos.est.items()}), open(os.path.join(pasta, "dados.json"), "w"), ensure_ascii=False, default=str, indent=1)
    pickle.dump(mq.roteiros, open(os.path.join(pasta, "roteiros.pkl"), "wb"))
    print(f"escrito em {time.time() - t0:.0f}s;", os.popen(f"du -sh {w}").read().split()[0], len(lg.funcs), "funções")


if __name__ == "__main__":
    main()
