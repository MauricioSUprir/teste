"""Testa todas as máquinas no lugar em que ficaram no mundo pronto (use a versão sem estoque).
Uso: testar_maquinas_mundo.py PAPER.jar PASTA_GERADA PASTA_TEMPORARIA [porta [nome]]"""
import os
import pickle
import re
import shutil
import sys
import time

import testar_maquinas as tm

jar, orig, temp = sys.argv[1:4]
porta = int(sys.argv[4]) if len(sys.argv) > 4 else 25575
shutil.rmtree(temp, ignore_errors=True); os.makedirs(temp); shutil.copytree(orig + "/world", temp + "/world")
T = pickle.load(open(orig + "/roteiros.pkl", "rb"))
if len(sys.argv) > 5:                   # só as que têm este nome, três vezes seguidas
    T = [dict(q, passos=q["passos"] * 3) for q in T if sys.argv[5] in q["nome"]]
srv = tm.Servidor(jar, temp, mem="3G", porta=porta)
srv.carregar(376, 432, 495, 547); srv.carregar(456, 160, 567, 255)
srv.cmd("tick rate 60"); time.sleep(1)
for q in T:
    q["nome"] += f" {q.get('canto')}"
    if "Cacto" in q["nome"]:            # cresce ao acaso: cutuca mais vezes
        q["passos"] = [p for _ in range(4) for p in q["passos"][:2] + [("espera", 6)]] + q["passos"][2:]
r = tm.rodar(srv, T)
print(sum(f["ok"] for f in r), "de", len(r), "máquinas passaram")
for l in srv.linhas:
    if re.search(r"ERROR|Failed|Couldn|HERE", l):
        print(l[:200])
srv.p.kill()
