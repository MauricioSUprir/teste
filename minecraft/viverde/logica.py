"""Lógica do mundo: botões e alavancas físicos ligados a funções (datapack que vai dentro do mundo).

Cada painel só é lido quando há jogador por perto, então nada fica rodando à toa.
"""
import json
import os

import nucleo as k

NS = "viverde"
funcs = {}
paineis = []            # (centro, [linhas])
estruturas = {}
_n = 0


def f(nome, linhas):
    funcs[nome] = [l for l in ([linhas] if isinstance(linhas, str) else linhas) if l]


def mais(nome, linhas):
    funcs.setdefault(nome, []).extend([linhas] if isinstance(linhas, str) else linhas)


def pos(p):
    return f"{p[0]} {p[1]} {p[2]}"


def painel(centro):
    paineis.append((centro, []))
    return len(paineis) - 1


def botao(pn, p, facing, funcao, face="wall", tipo="stone_button"):
    """Botão que chama `funcao` uma vez por toque."""
    global _n
    _n += 1
    k.put(*p, f"{tipo}[face={face},facing={facing},powered=false]")
    q = f"b{_n}"
    paineis[pn][1].extend([
        f"execute if block {pos(p)} minecraft:{tipo}[powered=true] unless score {q} vv matches 1 run function {NS}:{funcao}",
        f"execute store success score {q} vv if block {pos(p)} minecraft:{tipo}[powered=true]"])
    return p


def alavanca(pn, p, facing, liga, desliga, ligada=False, face="wall"):
    global _n
    _n += 1
    k.put(*p, f"lever[face={face},facing={facing},powered={str(ligada).lower()}]")
    q = f"a{_n}"
    mais("iniciar", f"scoreboard players set {q} vv {int(ligada)}")
    paineis[pn][1].extend([
        f"execute if block {pos(p)} minecraft:lever[powered=true] if score {q} vv matches 0 run function {NS}:{liga}",
        f"execute if block {pos(p)} minecraft:lever[powered=false] if score {q} vv matches 1 run function {NS}:{desliga}",
        f"execute store success score {q} vv if block {pos(p)} minecraft:lever[powered=true]"])
    return p


def titulo(alvo, t, cor="gold", sub=None):
    l = [f"title {alvo} times 5 40 10"]
    if sub:
        l.append(f'title {alvo} subtitle {json.dumps({"text": sub, "color": "white"}, ensure_ascii=False)}')
    return l + [f'title {alvo} title {json.dumps({"text": t, "color": cor, "bold": True}, ensure_ascii=False)}']


def diga(t, cor="green", alvo="@a"):
    return f'tellraw {alvo} {json.dumps([{"text": "[Viverde] ", "color": "gold"}, {"text": t, "color": cor}], ensure_ascii=False)}'


def salvar(pasta):
    base = os.path.join(pasta, "data", NS)
    os.makedirs(os.path.join(base, "function"), exist_ok=True)
    os.makedirs(os.path.join(base, "structure"), exist_ok=True)
    tag = os.path.join(pasta, "data", "minecraft", "tags", "function")
    os.makedirs(tag, exist_ok=True)
    json.dump({"values": [f"{NS}:carregar"]}, open(os.path.join(tag, "load.json"), "w"))
    json.dump({"values": [f"{NS}:tick"]}, open(os.path.join(tag, "tick.json"), "w"))
    json.dump({"pack": {"description": "ViverdeSRV - mecanismos do mundo", "pack_format": 61, "supported_formats": [61, 999],
                        "min_format": 61, "max_format": 999}}, open(os.path.join(pasta, "pack.mcmeta"), "w"))
    tick, todos = list(funcs.get("tick", [])), []
    for i, (c, linhas) in enumerate(paineis):
        funcs[f"painel/{i}"] = linhas
        tick.append(f"execute positioned {pos(c)} if entity @a[distance=..28] run function {NS}:painel/{i}")
        todos.append(f"function {NS}:painel/{i}")
    out = dict(funcs, tick=tick + [f"execute if score #teste vv matches 1 run function {NS}:paineis_todos"], paineis_todos=todos)
    out["carregar"] = ["scoreboard objectives add vv dummy", "scoreboard objectives add vv_dest dummy", "scoreboard objectives add vv_time dummy",
                       "scoreboard objectives add vv_kills playerKillCount", 'scoreboard objectives add vv_pontos dummy "Arena Viverde"',
                       f"execute unless score #pronto vv matches 1 run function {NS}:iniciar"]
    out["iniciar"] = funcs.get("iniciar", []) + ["scoreboard players set #pronto vv 1"]
    for n, l in out.items():
        p = os.path.join(base, "function", n + ".mcfunction")
        os.makedirs(os.path.dirname(p), exist_ok=True)
        open(p, "w").write("\n".join(l) + "\n")
    for n, dados in estruturas.items():
        open(os.path.join(base, "structure", n + ".nbt"), "wb").write(dados)
    for n, dados in extras.items():
        p = os.path.join(pasta, "data", n)
        os.makedirs(os.path.dirname(p), exist_ok=True)
        json.dump(dados, open(p, "w"), ensure_ascii=False)


extras = {}
