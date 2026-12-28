"""Abre o mundo gerado num Paper 1.21.4 real: calcula a luz, assenta a redstone, põe criaturas e regras, salva e limpa.
Uso: finalizar.py PAPER.jar PASTA_DO_SERVIDOR [porta]"""
import json
import os
import re
import shutil
import sys
import time

import testar_maquinas as tm

NX, NZ = 1408, 1216
REGRAS = {"doFireTick": "false", "mobGriefing": "false", "doPatrolSpawning": "false", "doTraderSpawning": "false", "spawnRadius": "0", "spawnChunkRadius": "0", "doVinesSpread": "false", "disableElytraMovementCheck": "true",
          "commandModificationBlockLimit": "200000", "playersSleepingPercentage": "30"}


def main():
    jar, pasta = sys.argv[1], sys.argv[2]
    porta = int(sys.argv[3]) if len(sys.argv) > 3 else 25581
    t0 = time.time()
    diz = lambda s: print(f"{time.time() - t0:5.0f}s  {s}", flush=True)
    srv = tm.Servidor(jar, pasta, mem="5G", porta=porta)
    diz("servidor no ar")
    for a, b in REGRAS.items():
        srv.cmd(f"gamerule {a} {b}")
    d = json.load(open(os.path.join(pasta, "dados.json")))
    x, y, z = d["pontos"]["Portal de entrada (nascimento)"]
    srv.cmd(f"setworldspawn {x} {y} {z} 180"); srv.cmd("difficulty normal"); srv.cmd("gamerule doDaylightCycle false"); srv.cmd("time set 2000"); srv.cmd("weather clear 100000")
    srv.carregar(0, 0, NX - 1, NZ - 1, 500)
    diz("mapa inteiro carregado")
    srv.cmd("function viverde:assentar"); srv.agora(); time.sleep(3)
    srv.cmd("kill @e[type=item]"); srv.cmd("function viverde:povoar"); srv.cmd("function viverde:armaduras"); srv.agora(); time.sleep(8)
    srv.cmd("function viverde:arena/placar")
    ini = len(srv.linhas)
    srv.cmd("execute as @e[type=item] run data get entity @s Item.id"); srv.cmd("execute as @e[type=item] run data get entity @s Pos"); srv.cmd("execute as @e[type=falling_block] run data get entity @s Pos")
    srv.agora(); time.sleep(2)
    for l in srv.linhas[ini:]:
        if "entity data" in l:
            diz("SOBRA: " + l[-110:])
    srv.cmd("kill @e[type=item]")
    srv.cmd("execute store result score #ent vv if entity @e"); srv.cmd("scoreboard players get #ent vv"); srv.cmd("mspt"); srv.cmd("tps")
    srv.agora(); time.sleep(2)
    for l in srv.linhas:
        if re.search(r"ERROR|Exception|Failed|Couldn|HERE|#ent has|TPS from|avg/min", l):
            diz(l[:260])
    srv.cmd("gamerule doDaylightCycle true"); srv.cmd("forceload remove all")
    srv.parar()
    w = os.path.join(pasta, "world")
    for q in ("session.lock", "uid.dat", "paper-world.yml", "playerdata", "stats", "advancements", "level.dat_old"):
        p = os.path.join(w, q)
        shutil.rmtree(p, ignore_errors=True) if os.path.isdir(p) else os.path.exists(p) and os.remove(p)
    diz("salvo: " + os.popen(f"du -sh {w}").read().split()[0])


if __name__ == "__main__":
    main()
