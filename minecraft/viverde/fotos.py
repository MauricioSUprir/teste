"""Fotos do mundo inteiro montado.  Uso: fotos.py PASTA"""
import os
import sys

import montar
import nucleo as k
import previa3d as p

VISTAS = {"1_vila_inteira": ((512, 420, 1250), (512, 60, 600), 58), "2_entrada_e_uniao": ((512, 105, 1010), (512, 120, 225), 50),
          "3_base_da_uniao": ((660, 235, 440), (512, 145, 225), 58), "4_arena": ((1215, 210, 1010), (1215, 85, 800), 55),
          "5_lago_e_itens_magicos": ((440, 84, 735), (490, 62, 670), 62), "6_entrada_e_recepcao": ((560, 100, 1075), (512, 66, 960), 60), "7_casa_do_guilherme": ((431, 84, 545), (430, 77, 500), 85),
          "8_casa_do_guilherme_piscina": ((372, 112, 572), (424, 72, 495), 56), "9_casa_do_guilherme_garagem": ((492, 104, 580), (438, 74, 495), 54)}
montar.montar(); k.conectar(); d = p.preparar()
pedidas = [q for q in VISTAS.items() if len(sys.argv) < 3 or any(a in q[0] for a in sys.argv[2:])]
filhos = []
for j in range(2):                          # duas fotos por vez
    pid = os.fork()
    if not pid:
        for n, (o, a, c) in pedidas[j::2]:
            p.foto(os.path.join(sys.argv[1], n + ".jpg"), o, a, 1600, 900, ss=2, campo=c, dados=d); print(n, flush=True)
        os._exit(0)
    filhos.append(pid)
for f in filhos:
    os.waitpid(f, 0)
