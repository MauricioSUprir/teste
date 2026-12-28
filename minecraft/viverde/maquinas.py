"""Máquinas de redstone. Cada função desenha num Quadro local e devolve o roteiro de teste para um servidor real."""
import importlib.util
import os
import sys
import types

import nucleo as k
from nucleo import DIRS, OPOSTO, box, put

# reaproveita os mecanismos já testados do castelo, gravando na grade deste mundo
_m = types.ModuleType("modelo")
_m.put, _m.box, _m.DIRS, _m.OPOSTO = put, box, DIRS, OPOSTO


def _ordenado(x, y, z, estado, nbt=""):
    put(x, y, z, estado, k.snbt(nbt) if nbt else None)


def _porta(x, y, z, material, facing, hinge="left", aberta=False):
    for i, h in enumerate(("lower", "upper")):
        put(x, y + i, z, f"{material}_door[facing={facing},half={h},hinge={hinge},open={str(aberta).lower()},powered=false]")


_m.ordenado, _m.porta = _ordenado, _porta
_ant = sys.modules.get("modelo")
sys.modules["modelo"] = _m
_sp = importlib.util.spec_from_file_location("rs_castelo", os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "castelo", "redstone.py"))
rs = importlib.util.module_from_spec(_sp)
_sp.loader.exec_module(rs)
if _ant:
    sys.modules["modelo"] = _ant


class Quadro(rs.Quadro):
    ultimo = None                    # canto da última máquina desenhada, para o mapa de circuitos

    def __init__(self, *a, **kw):
        super().__init__(*a, **kw)
        Quadro.ultimo = tuple(int(v) for v in self.o)


roteiros = []            # todos os testes registrados


def reg(r):
    r.setdefault("canto", Quadro.ultimo)
    roteiros.append(r)
    return r


def alav(ligada=False, facing="{-v}"):
    return f"lever[face=floor,facing={facing},powered={str(ligada).lower()}]"


def fazenda_coluna(q, planta="sugar_cane", n=8, nome="Cana-de-açúcar"):
    """Cana ou bambu: observador vê o 3º bloco, pistões cortam a fileira toda, a água leva até o baú.
    Alavanca ligada segura os pistões estendidos = fazenda DESLIGADA."""
    base = "bamboo[age=0,leaves=none,stage=0]" if planta == "bamboo" else "sugar_cane[age=0]"
    q.box(-1, -2, -2, n + 1, 3, 4, "air")
    q.box(-1, -2, -2, n + 1, 3, -1, "polished_andesite")
    q.box(-1, -2, 0, n + 1, -2, 1, "glass")
    q.box(-1, -1, 0, -1, 2, 0, "polished_andesite")
    q.box(0, 1, 0, n, 2, 1, "polished_andesite")
    for u in range(n):
        q.put(u, 0, 0, "dirt")
        q.put(u, 0, 1, base)
        q.put(u, 1, 2, "piston[facing={-v},extended=false]")
        q.put(u, 1, 3, "observer[facing={-v},powered=false]")
        q.put(u, 2, 2, "polished_andesite")
        q.put(u, 2, 3, "redstone_wire")
        q.put(u, -1, 0, "water" if u == 0 else f"water[level={min(u, 7)}]")
    q.put(n, 0, 0, "polished_andesite"); q.put(n, 2, 2, "polished_andesite")
    q.put(n, 2, 3, "lever[face=floor,facing={+u},powered=false]")
    q.put(n, -1, 0, "air"); q.put(n, -1, -1, "hopper[facing={+u},enabled=true]")
    q.put(n + 1, -1, -1, "barrel[facing=up,open=false]"); q.put(n + 1, -1, 0, "glass")
    item = "bamboo" if planta == "bamboo" else "sugar_cane"
    return reg({"nome": f"Fazenda: {nome}", "alav": (q.p(n, 2, 3), q.fmt("lever[face=floor,facing={+u},powered=false]"), q.p(n, 2, 2), "polished_andesite", False), "saida": q.p(n + 1, -1, -1), "passos": [
        ("cmd", "setblock {} " + base, q.p(1, 0, 2)), ("espera", .4),
        ("cmd", "setblock {} " + base, q.p(1, 0, 3)), ("espera", 14),
        ("bloco", q.p(1, 0, 3), "air", "cortou a planta crescida"),
        ("dados", q.p(n + 1, -1, -1), 'Items[{id:"minecraft:%s"}]' % item, "colheita chegou no barril"),
        ("bloco", q.p(1, 1, 2), "piston[extended=false]", "pistões voltaram")]})


def fazenda_fruta(q, fruta="pumpkin", n=6, nome="Abóbora"):
    """Abóbora ou melancia: observador vê a fruta nascer, o pistão quebra e o funil sob a lama recolhe."""
    q.box(-1, -2, -2, n + 1, 4, 4, "air")
    q.box(-1, -1, -2, n + 1, 4, -1, "polished_andesite")
    q.box(-1, -1, 0, n, 3, 0, "polished_andesite")
    for u in range(n):
        q.put(u, 0, 0, "water"); q.put(u, 1, 0, "farmland[moisture=7]")
        q.put(u, 1, 1, f"{fruta}_stem[age=7]"); q.put(u, 0, 1, "glass")
        q.put(u, 1, -1, "hopper[facing={+v},enabled=true]")
        q.put(u, 2, 0, "mud")
        q.put(u, 2, -1, "hopper[facing={+u},enabled=true]")
        q.put(u, 1, 2, "observer[facing=down,powered=false]")   # vigia o caule: ele muda quando a fruta nasce
        q.put(u, 1, 3, "redstone_wire"); q.put(u, 2, 2, "polished_andesite")
        q.put(u, 3, 1, "piston[facing={-v},extended=false]")
        q.put(u, 3, 2, "polished_andesite")
        q.put(u, 2, 3, "redstone_wire")
        q.put(u, 3, 3, "redstone_wire")
    q.put(-1, 1, 1, "sea_lantern"); q.put(n, 1, 1, "sea_lantern")
    q.put(n, 2, -1, "barrel[facing=up,open=false]"); q.put(n, 2, 0, "air")
    q.put(n, 3, 2, "polished_andesite"); q.put(n, 3, 3, "lever[face=floor,facing={+u},powered=false]")
    drop = "pumpkin" if fruta == "pumpkin" else "melon_slice"
    return reg({"nome": f"Fazenda: {nome}", "alav": (q.p(n, 3, 3), q.fmt("lever[face=floor,facing={+u},powered=false]"), q.p(n, 3, 2), "polished_andesite", False), "saida": q.p(n, 2, -1), "passos": [
        ("cmd", "setblock {} minecraft:" + fruta, q.p(2, 2, 1)),
        ("cmd", "setblock {} minecraft:" + q.fmt("attached_%s_stem[facing={+v}]" % fruta), q.p(2, 1, 1)), ("espera", 14),
        ("bloco", q.p(2, 2, 1), "air", "fruta colhida"),
        ("dados", q.p(n, 2, -1), 'Items[{id:"minecraft:%s"}]' % drop, "colheita chegou no barril")]})


def fazenda_cacto(q, n=6):
    """Cacto cresce, encosta no vidro e se quebra sozinho; a água leva até o baú. Sem relógio."""
    q.box(-1, -2, -2, n + 1, 2, 4, "air")
    q.box(-1, -2, -2, n + 1, 2, -1, "polished_andesite")
    q.box(-1, -2, 0, n + 1, -2, 3, "glass"); q.box(-1, 2, 0, n + 1, 2, 3, "glass"); q.box(-1, -2, 0, -1, 2, 3, "glass")
    for u in range(n):
        for v in (-1, 0, 1):
            q.put(u, v, 0, "water" if u == 0 else f"water[level={u}]")
        if u % 2 == 1:
            q.put(u, 0, 0, "polished_andesite"); q.put(u, 0, 1, "sand"); q.put(u, 0, 2, "cactus[age=0]")
            q.put(u - 1, 0, 3, "glass")
    for v in (-1, 0, 1):
        q.put(n, v, 0, "air"); q.put(n, v, -1, "hopper[facing=%s,enabled=true]" % ("{+v}" if v < 1 else "{+u}"))
    q.put(n + 1, 1, -1, "barrel[facing=up,open=false]")
    for v in (-1, 0, 1):
        q.put(n + 1, v, 0, "glass")
    return reg({"nome": "Fazenda: Cacto", "saida": q.p(n + 1, 1, -1), "passos": [
        ("cmd", "setblock {} minecraft:cactus", q.p(3, 0, 3)), ("cutucar", q.p(2, 0, 3), "glass"), ("espera", 20),
        ("dados", q.p(n + 1, 1, -1), 'Items[{id:"minecraft:cactus"}]', "cacto chegou no barril")]})


def superfornalha(q, n=8, tipo="furnace"):
    """n fornalhas: um baú de itens e um de combustível abastecem todas; tudo sai num barril.
    Alavanca trava a entrada."""
    q.box(-3, -1, -2, n + 1, 3, 3, "air")
    q.box(-3, -1, -2, n + 1, 3, -2, "polished_andesite")
    for u in range(n):
        q.put(u, 0, 0, tipo + "[facing={-v},lit=false]")
        q.put(u, 0, 1, "hopper[facing=down,enabled=true]")
        q.put(u, 0, 2, "hopper[facing={+u},enabled=true]" if u < n - 1 else "hopper[facing=down,enabled=true]")
        q.put(u, 1, 0, "hopper[facing={-v},enabled=true]")
        q.put(u, 1, 1, "hopper[facing={+u},enabled=true]" if u < n - 1 else "hopper[facing=down,enabled=true]")
        q.put(u, 0, -1, "hopper[facing={+u},enabled=true]")
    q.put(n, 0, -1, "barrel[facing=up,open=false]")
    q.put(-1, 0, 2, "hopper[facing={+u},enabled=true]"); q.put(-1, 0, 3, "chest[facing={-v},type=single,waterlogged=false]")
    q.put(-1, 1, 1, "hopper[facing={+u},enabled=true]"); q.put(-1, 1, 2, "chest[facing={+v},type=single,waterlogged=false]")
    q.put(-2, 0, 2, "polished_andesite"); q.put(-2, -1, 2, "lever[face=wall,facing={-v},powered=false]")
    ent, com = q.p(-1, 0, 3), q.p(-1, 1, 2)
    prod = "raw_iron", "iron_ingot"
    return reg({"nome": "Superfornalha", "alav": (q.p(-2, -1, 2), q.fmt("lever[face=wall,facing={-v},powered=false]"), q.p(-2, 0, 2), "polished_andesite", False), "entrada": ent, "combustivel": com, "saida": q.p(n, 0, -1), "passos": [
        ("cmd", "item replace block {} container.0 with minecraft:coal 32", com), ("espera", 14),
        ("cmd", f"item replace block {{}} container.0 with minecraft:{prod[0]} 16", ent), ("espera", 42),
        ("dados", q.p(n, 0, -1), 'Items[{id:"minecraft:%s"}]' % prod[1], "lingotes saíram no barril"),
        ("dados", q.p(3, 0, 0), "cooking_total_time", "fornalha do meio recebeu trabalho")]})


def compostagem(q):
    q.box(-1, -1, -2, 1, 1, 2, "polished_andesite")
    q.put(0, 0, 2, "chest[facing={-v},type=single,waterlogged=false]"); q.put(0, 0, 1, "hopper[facing=down,enabled=true]")
    q.put(0, 0, 0, "composter[level=0]"); q.put(0, 0, -1, "hopper[facing={-v},enabled=true]"); q.put(0, -1, -1, "barrel[facing=up,open=false]")
    q.box(0, -1, 0, 0, -1, 2, "air"); q.put(0, 0, 3, "air")
    return reg({"nome": "Compostagem", "entrada": q.p(0, 0, 2), "saida": q.p(0, -1, -1), "passos": [
        ("cmd", "item replace block {} container.0 with minecraft:pumpkin_pie 32", q.p(0, 0, 2)), ("espera", 16),
        ("dados", q.p(0, -1, -1), 'Items[{id:"minecraft:bone_meal"}]', "farinha de osso saiu")]})


def fabricador(q, item, saida, slots, nome):
    """Crafter com funil: cada toque no botão fabrica um. `slots` = casas usadas da grade."""
    q.box(-1, 0, 0, 1, 1, 3, "polished_andesite")
    q.put(0, 0, 3, "chest[facing={-v},type=single,waterlogged=false]"); q.put(0, 0, 2, "hopper[facing=down,enabled=true]")
    import numpy as np
    q.put(0, 0, 1, "crafter[crafting=false,orientation=%s_up,triggered=false]" % q.d("-v"))
    k.nbts[q.p(0, 0, 1)] = {"disabled_slots": np.array([i for i in range(9) if i not in slots], np.int32)}
    q.put(0, -1, 0, "barrel[facing=up,open=false]"); q.put(0, -1, 1, "air")
    q.put(1, 0, 1, "polished_andesite"); q.put(1, -1, 1, "stone_button[face=wall,facing={-v},powered=false]")
    q.put(0, -1, 0, "hopper[facing=down,enabled=true]"); q.put(0, -1, -1, "barrel[facing=up,open=false]")
    return reg({"nome": f"Fabricador: {nome}", "entrada": q.p(0, 0, 3), "saida": q.p(0, -1, -1), "passos": [
        ("cmd", "item replace block {} container.0 with minecraft:%s 27" % item, q.p(0, 0, 3)), ("espera", 14),
        ("cmd", "setblock {} minecraft:redstone_block", q.p(1, 0, 1)), ("espera", 2),
        ("cmd", "setblock {} minecraft:polished_andesite", q.p(1, 0, 1)), ("espera", 2),
        ("dados", q.p(0, -1, -1), 'Items[{id:"minecraft:%s"}]' % saida, "fabricou e guardou")]})


def pocoes(q):
    """Baú de garrafas (lado), baú de ingredientes (cima), pó de blaze; alavanca solta as poções prontas."""
    q.box(-2, 0, -2, 2, 1, 2, "polished_blackstone_bricks")
    q.put(0, 0, 0, "brewing_stand[has_bottle_0=false,has_bottle_1=false,has_bottle_2=false]", ); q.put(0, -1, 0, "air")
    q.put(0, 0, 1, "hopper[facing=down,enabled=true]"); q.put(0, 0, 2, "chest[facing={-v},type=single,waterlogged=false]")
    q.put(1, 0, 0, "hopper[facing={-u},enabled=true]"); q.put(1, 0, 1, "chest[facing={-v},type=single,waterlogged=false]"); q.put(1, 0, 2, "air")
    q.put(0, 0, -1, "hopper[facing={-u},enabled=false]"); q.put(-1, 0, -1, "barrel[facing={-v},open=false]")
    q.put(1, 0, -1, "polished_blackstone_bricks"); q.put(1, -1, -1, "lever[face=wall,facing={-v},powered=true]")
    k.nbts[q.p(0, 0, 0)] = {"Fuel": k.Byte(20)}
    return reg({"nome": "Produção de poções", "passos": [
        ("cmd", 'data merge block {} {Items:[{Slot:0b,id:"minecraft:potion",count:1,components:{"minecraft:potion_contents":{potion:"minecraft:water"}}}]}', q.p(1, 0, 1)),
        ("cmd", "item replace block {} container.0 with minecraft:nether_wart 1", q.p(0, 0, 2)), ("espera", 27),
        ("dados", q.p(0, 0, 0), 'Items[{components:{"minecraft:potion_contents":{potion:"minecraft:awkward"}}}]', "poção base pronta no suporte")]})


def geradores(q):
    """Pedregulho, pedra e basalto: quebrou, nasce outro na hora."""
    q.box(-1, 0, -2, 11, 3, 2, "polished_blackstone_bricks")
    # pedregulho: a água cai num poço ao lado, então só a lava alcança a casa do bloco
    q.put(0, 1, 0, "lava"); q.put(1, 1, 0, "cobblestone"); q.put(2, 1, 0, "water[level=1]"); q.put(3, 1, 0, "water"); q.put(2, 1, -1, "water[level=8]")
    # basalto: lava ao lado, gelo azul do outro e terra das almas embaixo
    q.put(5, 1, 0, "basalt[axis=y]"); q.put(5, 1, -1, "soul_soil"); q.put(4, 1, 0, "polished_blackstone_bricks")
    q.put(6, 1, 0, "lava"); q.put(5, 2, 0, "blue_ice")
    for u in (1, 5):                                   # minera-se de cima, em pé na beirada
        q.box(u, 0, 1, u, 1, 2, "air")
    # pedra: lava cai sobre água; o portão aberto segura os líquidos e deixa minerar
    q.put(9, 1, 1, "lava"); q.put(9, 1, 0, "stone"); q.put(10, 1, 0, "water")
    q.put(9, 0, 0, "crimson_fence_gate[facing={-v},in_wall=false,open=true,powered=false]"); q.put(9, 0, 1, "glass")
    return reg({"nome": "Geradores de pedra", "passos": [
        ("cmd", "setblock {} minecraft:air", q.p(1, 1, 0)), ("cmd", "setblock {} minecraft:air", q.p(5, 1, 0)),
        ("cmd", "setblock {} minecraft:air", q.p(9, 1, 0)), ("espera", 6), ("bloco", q.p(9, 1, 0), "stone", "pedra renasceu"), ("bloco", q.p(1, 1, 0), "cobblestone", "pedregulho renasceu"), ("bloco", q.p(5, 1, 0), "basalt", "basalto renasceu")]})


def mel_e_la(q):
    """Botões acionam dispensers com tesoura: lã das ovelhas e favos da colmeia; carrinho-funil recolhe."""
    q.box(-1, -1, -3, 9, 4, 3, "air"); q.box(-1, -1, -3, 9, 4, -1, "polished_andesite")
    for base in (0, 5):
        q.box(base, 0, 0, base + 3, 3, 2, "glass"); q.box(base + 1, 1, 0, base + 2, 2, 2, "air"); q.box(base, 0, 3, base + 3, 3, 3, "glass")
        q.box(base + 1, 1, -1, base + 2, 2, -1, "grass_block[snowy=false]")
        q.put(base + 1, 0, 0, "dispenser[facing={+v},triggered=false]", k.snbt('{Items:[{Slot:0b,id:"minecraft:shears",count:1}]}'))
        q.put(base + 1, -1, 0, "stone_button[face=wall,facing={-v},powered=false]") if base == 0 else None
    q.put(6, 0, 0, "polished_andesite"); q.put(6, 1, 0, "beehive[facing={-v},honey_level=5]")
    q.put(6, 0, 0, "dispenser[facing={+v},triggered=false]", k.snbt('{Items:[{Slot:0b,id:"minecraft:shears",count:1}]}'))
    q.put(6, -1, 0, "stone_button[face=wall,facing={-v},powered=false]")
    q.put(7, 1, 0, "allium"); q.put(7, 2, 0, "cornflower"); q.put(6, 2, 0, "poppy")
    return {"ovelhas": q.p(1, 1, 0), "abelhas": q.p(7, 2, 1)}


def porta_4x4(q, nome="cofre"):
    """Porta de 4x4: cada metade (2x4 de limo e ferro) anda 2 blocos com pistão duplo.
    A sequência é comandada pelo datapack, que põe e tira os blocos de redstone na hora certa.
    Vão em u de 0 a 3, h de 0 a 3, v=0. Metades recolhem para u<0 e u>3."""
    import logica as lg
    obs = "obsidian"
    q.box(-7, -1, -2, 10, 1, 5, obs)
    q.box(0, -1, 0, 3, 1, 3, "air")
    q.box(-6, 0, -1, -1, 0, 4, "air"); q.box(4, 0, -1, 9, 0, 4, "air")
    q.box(-6, 0, -1, 9, 0, -1, obs); q.box(-6, 0, 4, 9, 0, 4, obs)
    ab, fe = [], []
    P = lambda *a: lg.pos(q.p(*a))
    for s in (0, 1):
        m = (lambda u: u) if s == 0 else (lambda u: 3 - u)
        d = "{+u}" if s == 0 else "{-u}"
        # fechada: P1 em -4 estendido(cabeça -3), P2 em -2 estendido (cabeça -1), grupo em 0 e 1
        q.box(m(-5), 0, 0, m(-2), 0, 3, "air")
        q.put(m(-4), 0, 1, f"sticky_piston[facing={d},extended=true]"); q.put(m(-3), 0, 1, f"piston_head[facing={d},short=false,type=sticky]")
        q.put(m(-2), 0, 1, f"sticky_piston[facing={d},extended=true]"); q.put(m(-1), 0, 1, f"piston_head[facing={d},short=false,type=sticky]")
        for h in range(4):
            q.put(m(0), 0, h, "slime_block"); q.put(m(1), 0, h, "waxed_copper_block")
        q.box(m(-4), 1, 1, m(-2), 1, 1, "air"); q.put(m(-4), 1, 1, "redstone_block"); q.put(m(-2), 1, 1, "redstone_block")
        q.box(m(-5), 0, 0, m(-5), 0, 3, obs)
        ab.append(((m(-2), 1, 1), (m(-4), 1, 1), (m(-3), 1, 1)))
    sb = lambda p, b: f"setblock {P(*p)} minecraft:{b}"
    n = f"porta_{nome}"
    a2, a1, a3 = zip(*ab)                 # a2: aciona P2 na posição avançada, a1: P1, a3: P2 na posição recuada
    lg.f(f"{n}/abrir", [f"execute if score {n} vv matches 1 run return 0", f"scoreboard players set {n} vv 1"] + [sb(p, "air") for p in a2] + [f"schedule function viverde:{n}/a1 6t"])
    lg.f(f"{n}/a1", [sb(p, "air") for p in a1] + [f"schedule function viverde:{n}/a2 6t"])
    lg.f(f"{n}/a2", [sb(p, "redstone_block") for p in a3] + [f"schedule function viverde:{n}/a3 6t"])
    lg.f(f"{n}/a3", [sb(p, "air") for p in a3] + [f"schedule function viverde:{n}/fechar 8s"])
    lg.f(f"{n}/fechar", [sb(p, "redstone_block") for p in a1] + [f"schedule function viverde:{n}/f1 6t"])
    lg.f(f"{n}/f1", [sb(p, "redstone_block") for p in a2] + [f"scoreboard players set {n} vv 0"])
    return reg({"nome": f"Porta monumental 4x4 ({nome})", "abrir": f"{n}/abrir", "passos": [
        ("bloco", q.p(1, 0, 1), "waxed_copper_block", "fechada"),
        ("cmd", f"function viverde:{n}/abrir", None), ("espera", 3),
        ("bloco", q.p(0, 0, 2), "air", "vão aberto (1)"), ("bloco", q.p(1, 0, 0), "air", "vão aberto (2)"),
        ("bloco", q.p(2, 0, 3), "air", "vão aberto (3)"), ("bloco", q.p(3, 0, 2), "air", "vão aberto (4)"),
        ("espera", 9), ("bloco", q.p(1, 0, 1), "waxed_copper_block", "fechou de novo"), ("bloco", q.p(2, 0, 3), "waxed_copper_block", "fechou de novo (outro lado)")]})
