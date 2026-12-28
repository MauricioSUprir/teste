"""Base secreta do Guilherme: uma catedral de pedra escavada embaixo do terreno.

Percurso de entrada: escada do terreno -> biblioteca falsa -> estante que abre com um livro -> elevador de bolhas ->
painel de senha -> portão de pistões 4x4 -> sacada sobre a nave. O terreno em cima fica livre para a casa."""
import math

import numpy as np

import ambientes as am
import deposito as dp
import logica as lg
import maquinas as mq
import megabase as mb
import nucleo as k
import terreno as t
from nucleo import box, get, livre, placa, put, rng

X0, Z0, Y = t.TERRENOS["Megabase Guilherme"]
CX = X0 + 50
F, G, D = 12, 22, 34                                     # pisos: nave, galerias e fazendas suspensas
ZN, ZS = Z0 + 4, Z0 + 77                                 # comprimento da caverna
XO, XL = X0 + 6, X0 + 94                                 # largura total
PZ = [452, 468, 484, 500, 516]                           # fileiras de pilares
ADEGA = 60
PEDRA = ["stone", "dripstone_block", "andesite", "andesite", "tuff", "stone", "dripstone_block", "cobblestone", "packed_mud", "stone_bricks"]
TIJ = ["stone_bricks"] * 7 + ["cracked_stone_bricks", "mossy_stone_bricks", "andesite"]
LUZ = "light[level=10,waterlogged=false]"


def tij():
    return rng.choice(TIJ)


def tj(x1, y1, z1, x2, y2, z2):
    for x in range(min(x1, x2), max(x1, x2) + 1):
        for y in range(min(y1, y2), max(y1, y2) + 1):
            for z in range(min(z1, z2), max(z1, z2) + 1):
                put(x, y, z, tij())


def caverna():
    """Escava o vão: teto em abóbada irregular, paredes de rocha viva e o fundo que vai fechando em degraus."""
    n1, n2 = k.ruido(9, 411), k.ruido(5, 77)
    for x in range(XO - 4, XL + 5):
        dx = abs(x - CX)
        for z in range(ZN - 4, ZS + 4):
            a, b = float(n1[x, z]), float(n2[x, z])
            teto = 58 - 13 * (dx / 44) ** 2.2 - 3.5 * abs(a) - 1.5 * abs(b)
            dn = z - ZN
            if z < ZN + 26 and dx <= 17:                                         # arcos de rocha que recuam até o túnel
                teto = min(teto, F + 15 + 6 * (max(0, dn) // 5) + 3 * a - (dx / 9) ** 2 * 1.6)
            for y in range(F - 3, 63):
                dentro = F < y < teto and XO <= x <= XL and ZN + 12 <= z <= ZS
                if not dentro and F < y and z < ZN + 12 and z >= ZN:            # abside: funil de rocha em camadas
                    rx = 9 + dn * 2.7 + 3 * float(n2[x, (y * 7) % k.NZ])
                    ry = 13 + dn * 2.4
                    dentro = (dx / rx) ** 2 + ((y - F) / ry) ** 2 < 1 and y < teto
                if dentro:
                    put(x, y, z, "air")
                else:
                    q = (a + b + math.sin(y * .5 + x * .13)) * 1.6
                    put(x, y, z, PEDRA[int(abs(q * 3 + rng.random() * 2.2)) % 9] if y > F else rng.choice(("stone", "andesite")))
    # veios de minério nas paredes
    for _ in range(170):
        x, y, z = rng.choice((XO - 1, XL + 1, rng.randint(XO, XL))), rng.randint(F + 2, 55), rng.randint(ZN, ZS)
        m = rng.choice(("raw_copper_block", "copper_ore", "iron_ore", "gold_ore", "coal_ore", "raw_iron_block"))
        for _q in range(6):
            p = (x + rng.randint(-1, 1), y + rng.randint(-1, 1), z + rng.randint(-1, 1))
            if k.base(get(*p)) in ("stone", "andesite", "tuff", "cobblestone"):
                put(*p, m)


def pisos():
    for x in range(CX - 18, CX + 19):
        for z in range(ZN - 1, ZS + 1):
            if get(x, F + 1, z) == "minecraft:air":
                put(x, F, z, rng.choice(("andesite", "stone", "polished_andesite", "stone", "stone_bricks", "gravel" if abs(x - CX) > 6 else "andesite")))
    for s in (-1, 1):
        xf, xp = CX + s * 44, CX + s * 19                                       # fundo e beirada da galeria
        a, b = sorted((xf, xp))
        for x in range(a, b + 1):
            for z in range(PZ[0], ZS + 1):
                put(x, F, z, "polished_andesite" if (x + z) % 5 else "stone_bricks")
                put(x, G, z, tij() if abs(x - xp) < 2 else "spruce_planks" if abs(x - xf) < 22 else "stone_bricks")
                put(x, G - 1, z, "stripped_spruce_log[axis=x]" if (z - 452) % 4 == 0 else get(x, G - 1, z))
                if abs(x - xf) <= 14:
                    put(x, D, z, "spruce_planks"); put(x, D - 1, z, "stripped_dark_oak_log[axis=x]" if (z - 452) % 4 == 0 else get(x, D - 1, z))
        for y in range(F + 1, D + 8):                                            # parede do fundo, lisa até as fazendas
            for z in range(PZ[0], ZS + 1):
                put(xf, y, z, tij() if y % 6 else "polished_andesite"); 
        for z in range(PZ[0], ZS + 1):                                           # parapeitos
            tj(xp, G - 1, z, xp, G, z)
            put(xp, G + 1, z, "stone_brick_wall" if z % 4 else "chiseled_stone_bricks")
            put(xp - s, G - 2, z, am.st("stone_brick", "east" if s > 0 else "west", True)) if z % 4 == 0 else None
            put(CX + s * 30, D + 1, z, "spruce_fence" if z % 4 else "stripped_dark_oak_log[axis=y]")
            put(CX + s * 30, D + 2, z, "lantern[hanging=false]") if z % 8 == 0 else None
        for z in PZ:                                                             # divisórias e madeiramento das galerias
            x1, x2 = sorted((xf, CX + s * 25))
            tj(x1, F + 1, z, x2, G - 1, z) if z not in (PZ[0], PZ[-1]) else None
            box(x1, G + 1, z, x2, D - 1, z, "stripped_spruce_log[axis=y]")
            for x in range(x1, x2 + 1):
                for y in range(G + 1, D - 1):
                    if (x - x1) % 5 and y % 5:
                        put(x, y, z, "spruce_planks")
            xq = CX + s * 30
            box(xq, G + 1, z, xq, D + 7, z, "stripped_dark_oak_log[axis=y]")
            box(min(xq, xf), D + 8, z, max(xq, xf), D + 8, z, "stripped_dark_oak_log[axis=x]")
        # passagens atrás dos pilares
        for z in PZ[1:-1]:
            box(min(CX + s * 25, CX + s * 28), F + 1, z, max(CX + s * 25, CX + s * 28), F + 5, z, "air")
            box(CX + s * 28, G + 1, z, CX + s * 25, G + 5, z, "air") if s < 0 else box(CX + 25, G + 1, z, CX + 28, G + 5, z, "air")


def pilares():
    for z in PZ:
        for s in (-1, 1):
            xc = CX + s * 20
            for y in range(F + 1, 60):
                corn = y in (F + 1, F + 2, G - 1, G + 1, D - 2, D - 1, 45, 46)
                r = 3 if corn else 2
                for a in range(-r, r + 1):
                    for b in range(-r, r + 1):
                        if abs(a) == r and abs(b) == r:
                            continue
                        if y > 46 and not k.cheio(get(xc + a, y, z + b)) or y <= 46:
                            put(xc + a, y, z + b, "polished_andesite" if corn and max(abs(a), abs(b)) == r else "deepslate_bricks" if abs(a) == 1 and abs(b) == r else tij())
            # nervuras: arco ogival sobre a nave e meia-arcada para os lados
            for q in range(0, 200):
                u = q / 199
                x, y = xc - s * round(20 * u), 44 + 13 * math.sin(u * math.pi / 2) ** .8
                for w in (-1, 0, 1):
                    for h in range(3 if w == 0 else 2):
                        put(x, round(y) - h, z + w, tij() if w else "polished_andesite")
                x, y = xc + s * round(22 * u), 44 + 5 * math.sin(u * math.pi) - 6 * u
                for w in (-1, 0, 1):
                    put(x, round(y), z + w, tij())
    for z in range(ZN + 10, ZS + 1):                                             # nervura central
        for a in (-1, 0, 1):
            put(CX + a, 57, z, "polished_andesite" if a else tij()); put(CX + a, 58, z, tij())
    for z in PZ:                                                                 # arandelas nos pilares
        for s in (-1, 1):
            for y in (F + 8, G + 7, D + 6):
                for x, zz in ((CX + s * 16, z), (CX + s * 20, z + 4), (CX + s * 20, z - 4)):
                    if livre(x, y, zz) and livre(x, y + 1, zz):
                        put(x, y + 1, zz, "dark_oak_fence"); put(x, y, zz, "lantern[hanging=true]")
                        dx, dz = (s, 0) if zz == z else (0, 1 if zz < z else -1)
                        put(x + dx, y + 1, zz + dz, "stripped_dark_oak_log[axis=y]")
    # lustres de lanterna em correntes compridas
    for z in range(ZN + 14, ZS - 1, 4):
        for a in (-7, -4, 0, 4, 7):
            if (z // 4 + a) % 3 == 0:
                corrente(CX + a, z, rng.choice((27, 31, 34, 38, 42)))
    for s in (-1, 1):
        for z in range(PZ[0] + 4, ZS, 8):
            corrente(CX + s * 27, z, D + 4 + (z % 3)); corrente(CX + s * 36, z, D + 5)


def corrente(x, z, y):
    topo = y
    while topo < 62 and livre(x, topo, z):
        topo += 1
    if topo - y < 2 or topo >= 62:
        return
    box(x, y + 1, z, x, topo - 1, z, "chain[axis=y,waterlogged=false]"); put(x, y, z, "lantern[hanging=true]")


def trilhos_nave():
    """Dois trilhos de verdade: o botão do fim da linha dá a partida e o carrinho para sozinho do outro lado."""
    za, zb = ZN + 1, ZS - 7
    for x in (CX - 2, CX + 2):
        for z in range(za, zb + 1):
            box(x, F + 1, z, x, F + 3, z, "air")
            ponta = z in (za, zb)
            if ponta or (z - za) % 9 == 4 or z in (za + 1, zb - 1):
                put(x, F, z, "polished_andesite" if ponta else "redstone_block")
                put(x, F + 1, z, f"powered_rail[powered={'false' if ponta else 'true'},shape=north_south,waterlogged=false]")
            else:
                put(x, F, z, "stripped_spruce_log[axis=x]" if z % 2 else "gravel"); put(x, F + 1, z, "rail[shape=north_south,waterlogged=false]")
        # pontas rebaixadas: o carrinho desce, freia no trilho apagado e o botão ao lado dá a partida
        for z, s in ((za, 1), (zb, -1)):
            put(x, F - 1, z, "stone_bricks"); put(x, F, z, "powered_rail[powered=false,shape=north_south,waterlogged=false]"); put(x, F + 1, z, "air")
            put(x, F - 1, z + s, "stone_bricks"); put(x, F, z + s, f"rail[shape=ascending_{'south' if s > 0 else 'north'},waterlogged=false]"); put(x, F + 1, z + s, "air")
            for q in (2, 3):
                put(x, F, z + s * q, "polished_andesite"); put(x, F + 1, z + s * q, "rail[shape=north_south,waterlogged=false]")
            put(x, F, z + s * 4, "redstone_block"); put(x, F + 1, z + s * 4, "powered_rail[powered=true,shape=north_south,waterlogged=false]")
            box(x, F, z - s, x, F + 1, z - s, "stone_bricks"); put(x, F + 2, z - s, am.LAN)
            l = x + (1 if x > CX else -1)
            put(l, F, z, "polished_andesite"); put(l, F + 1, z, "stone_button[face=floor,facing=north,powered=false]")
        lg.mais("povoar", [f"summon minecart {x}.5 {F}.1 {zb}.5 {{Tags:[\"vv_bicho\"]}}"])
    # portal do túnel no fundo, com céu azul de vidro iluminado
    for x in range(CX - 6, CX + 7):
        for y in range(F + 1, F + 11):
            d = math.hypot(x - CX, max(0, y - F - 5))
            if d < 5.2:
                box(x, y, ZN - 3, x, y, ZN + 2, "air") if (x, y) else None
                put(x, y, ZN - 3, "sea_lantern"); put(x, y, ZN - 2, "light_blue_stained_glass")
            elif d < 6.6:
                box(x, y, ZN - 1, x, y, ZN + 2, "stripped_dark_oak_log[axis=y]" if y < F + 6 else "dark_oak_planks")


def lava(ctx):
    """Queda de lava num canal de pedra, longe de madeira."""
    z, x = 507, CX - 17
    tj(x - 2, F + 1, z - 3, x + 1, G + 2, z + 3)
    box(x, F + 1, z - 1, x + 1, G + 1, z + 1, "air")
    tj(x - 1, F + 1, z - 3, x + 4, F + 1, z + 3)
    box(x, F, z - 2, x + 3, F, z + 2, "stone_bricks"); box(x, F + 1, z - 2, x + 3, F + 1, z + 2, "lava")
    for w in (-1, 0, 1):
        put(x, G + 1, z + w, "lava"); box(x, F + 2, z + w, x, G, z + w, "lava[level=8]")
    tj(x + 1, G + 1, z - 2, x + 1, G + 1, z + 2); 
    for w in (-2, 2):
        tj(x + 1, F + 2, z + w, x + 1, G + 2, z + w)


def escadas():
    # escadaria larga de pedregulho da nave para a galeria leste
    for i in range(10):
        x = CX + 9 + i
        for z in range(504, 510):
            tj(x, F + 1, z, x, F + i, z) if i else None
            put(x, F + 1 + i, z, am.st("cobblestone", "east")); box(x, F + 2 + i, z, x, F + 6 + i, z, "air")
        for z in (503, 510):
            tj(x, F + 1, z, x, F + 1 + i, z); put(x, F + 2 + i, z, "stone_brick_wall")
    box(CX + 19, G + 1, 504, CX + 23, G + 4, 509, "air")
    # da galeria para as fazendas, dos dois lados
    for s in (-1, 1):
        for i in range(12):
            z = 470 + i
            for a in (27, 28):
                x = CX + s * a
                put(x, G + 1 + i, z, am.st("cobblestone", "south")); put(x, G + i, z, "cobblestone") if i else None
                box(x, G + 2 + i, z, x, G + 5 + i, z, "air")
        for a in range(27, 31):
            box(CX + s * a, D, 482, CX + s * a, D, 484, "spruce_planks"); box(CX + s * a, D + 1, 482, CX + s * a, D + 4, 483, "air")
        for z in (482, 483, 484):
            put(CX + s * 26, D, z, "spruce_planks"); put(CX + s * 26, D + 1, z, "spruce_fence")
        # elevadores que ligam os três pisos
        xe = CX + s * 41
        am.elevador(xe, 513, F, D + 3, [F + 1, G + 1, D + 1], face=-1); am.elevador(xe - s * 5, 513, F, D + 3, [F + 1, G + 1, D + 1], desce=True, face=-1)


def pontes():
    """Passarelas de madeira de pilar a pilar, no alto das galerias."""
    for z in (476, 492):
        for s in (-1, 1):
            for a in range(20, 31):
                x = CX + s * a
                for w in (-1, 0, 1):
                    put(x, D, z + w, "spruce_planks"); box(x, D + 1, z + w, x, D + 4, z + w, "air")
                for w in (-2, 2):
                    put(x, D, z + w, "stripped_dark_oak_log[axis=x]"); put(x, D + 1, z + w, "dark_oak_fence")
            for x in (CX + s * 20,):
                box(x, D + 1, z - 1, x, D + 1, z + 1, "dark_oak_fence"); put(x, D + 2, z, "lantern[hanging=false]")
    # sacada sul e ponte sobre os trilhos
    for x in range(CX - 18, CX + 19):
        for z in range(512, ZS + 1):
            put(x, G, z, "polished_andesite" if z > 512 else tij()); put(x, G - 1, z, "dark_oak_planks"); box(x, G + 1, z, x, G + 6, z, "air")
        put(x, G + 1, 512, "stone_brick_wall" if x % 4 else "chiseled_stone_bricks")
        if x % 8 == 0:
            put(x, G + 2, 512, "lantern[hanging=false]")
    for s in (-1, 1):
        box(CX + s * 19, G + 1, 513, CX + s * 19, G + 5, 515, "air")


def oficina():
    """Pilhas de caixas, bancadas e forjas espalhadas pela nave, como um canteiro de anões."""
    CXA = "barrel[facing=up,open=false]"
    BAU = "chest[facing={f},type=single,waterlogged=false]"
    kits = [["crafting_table", am.LAN], ["anvil[facing=east]"], ["water_cauldron[level=3]"], ["smithing_table"], ["blast_furnace[facing={f},lit=true]"], ["cartography_table"], ["stonecutter[facing={f}]"],
            ["grindstone[face=floor,facing={f}]"], ["fletching_table", am.LAN], ["raw_copper_block"], ["raw_iron_block"], ["hopper[facing=down,enabled=true]"], ["decorated_pot"]]
    for s in (-1, 1):
        f = "east" if s < 0 else "west"
        for z0 in range(PZ[0] + 1, 500, 6):
            xa = CX + s * rng.randint(9, 13)
            alt = {}
            for a in range(-2, 3):                                               # pilha de caixas em degraus
                for b in range(0, 4):
                    h = max(0, 3 - abs(a) - abs(b - 1) + rng.randint(0, 1))
                    x, z = xa + a, z0 + b
                    if s > 0 and z > 487 or any(not livre(x, F + 1 + q, z) for q in range(4)):
                        continue
                    for q in range(h):
                        topo = q == h - 1
                        put(x, F + 1 + q, z, rng.choice((CXA, "barrel[facing=%s,open=false]" % f, "stripped_oak_log[axis=x]", BAU.replace("{f}", f) if topo else CXA, "chiseled_bookshelf[facing=%s]" % f if not topo else CXA)))
                    if h and rng.random() < .2:
                        put(x, F + 1 + h, z, rng.choice((am.LAN, am.LAN, "raw_gold_block", "gold_block")))
            for _ in range(5):
                x, z = CX + s * rng.randint(5, 16), z0 + rng.randint(0, 5)
                if s > 0 and z > 487 or not livre(x, F + 1, z) or not livre(x, F + 2, z):
                    continue
                for h, b in enumerate(rng.choice(kits)):
                    put(x, F + 1 + h, z, b.replace("{f}", f))
    # lampiões baixos ao longo dos trilhos
    for z in range(PZ[0], ZS - 8, 9):
        for x in (CX - 5, CX + 5):
            if livre(x, F + 1, z) and livre(x, F + 2, z) and livre(x, F + 3, z):
                put(x, F + 1, z, "stripped_dark_oak_log[axis=y]"); put(x, F + 2, z, "dark_oak_fence"); put(x, F + 3, z, am.LAN)


def galerias(ctx):
    y = G + 1
    s_ = [("dormitorio1", "DORMITÓRIO"), ("cozinha", "COZINHA"), ("encantamento", "ENCANTAR"), ("lab_pocoes", "POÇÕES")]
    l_ = [("trofeus", "TROFÉUS"), ("armaduras", "ARMADURAS"), ("escritorio", "SALA DE MAPAS"), ("equipamentos", "EQUIPAMENTOS")]
    for i in range(4):
        z1, z2 = PZ[i] + 1, PZ[i + 1] - 1
        z2 = min(z2, 510)
        for (tema, nome), xa, xb, xp in ((s_[i], CX - 43, CX - 30, CX - 29), (l_[i], CX + 30, CX + 43, CX + 29)):
            pr = [(xb if xa < CX else xa, z) for z in range(z1, z2 + 1)]
            if tema == "lab_pocoes":
                ctx["maq"].append(("Poções automáticas (Megabase)", mq.pocoes(mq.Quadro(CX - 40, y + 1, z1 + 5, "south", "west"))))
            am.mobiliar(am.retangulo(xa, z1, xb, z2), y, 8, tema, pr, nome="BASE SECRETA: " + nome, piso=False, luz=None)
            placa(xp + (1 if xa > CX else -1) * 0, D - 2, (z1 + z2) // 2, "east" if xa < CX else "west", [nome], cor="yellow") if k.cheio(get(xb + 0 if xa < CX else xa, D - 2, (z1 + z2) // 2)) else None


def armazem(ctx):
    """Dezesseis categorias em paredes de baús viradas para a nave, com luzes de capacidade."""
    bancos, luz = {}, {}
    cats = list(dp.CAT)
    lug = [(CX + 24, PZ[i] + 4, F + 1, "west") for i in range(4)] + [(CX + 26, PZ[i] + 4, F + 1, "east") for i in range(4)] + \
          [(CX + 33, PZ[i] + 4, F + 1, "west") for i in range(4)] + [(CX + 26, PZ[i] + 4, G + 1, "west") for i in range(4)]
    for (x, z, y, f), c in zip(lug, cats):
        dx = k.DIRS[f][0]
        bancos[c] = am.banco_baus(x, z, y, 4, 4, f, c, ctx, rotulo=dp.CAT[c][0], tampa="stripped_spruce_log[axis=z]", fundo="spruce_planks")
        luz[c] = [(x, y + 5, z + i) for i in range(8)]
        for p in luz[c]:
            put(p[0], p[1], p[2], dp.bulbo(False)[10:])
    x, z = CX + 10, 492
    box(x - 4, F, z - 1, x + 7, F, z + 3, "polished_andesite"); box(x - 4, F + 1, z - 1, x + 7, F + 5, z + 4, "air")
    mb.entrada_deposito(ctx, "mega", x, F + 1, z, "south", bancos, luz)


def tampa(q):
    """Esconde os blocos de redstone do portão atrás de uma chapa."""
    for a, b in ((-4, -2), (5, 7)):
        q.box(a, 2, 1, b, 2, 1, "chiseled_polished_blackstone")


def cofre(ctx):
    """Tesouro atrás do armazém, fechado por outro portão 4x4."""
    y, x, z = F + 1, CX + 38, 475
    tj(x - 1, y, 468, x + 1, y + 7, 484)
    box(x + 2, y, 469, XL, y + 6, 483, "air"); box(XL + 1, y - 1, 468, XL + 1, y + 7, 484, "polished_blackstone_bricks")
    box(x + 2, y + 7, 469, XL, y + 7, 483, "polished_blackstone_bricks")
    q = mq.Quadro(x, y, z, "south", "east")
    mach = mq.porta_4x4(q, "mega")
    ctx["maq"].append(("Portão do tesouro (Megabase)", mach))
    pn = lg.painel((x, y, z))
    put(x - 2, y + 1, z + 6, "air"); 
    lg.botao(pn, (x - 2, y + 1, z + 6), "west", mach["abrir"]); placa(x - 2, y + 2, z + 6, "west", ["TESOURO", "abre 8 s"], cor="yellow")
    tampa(q); lg.botao(pn, (x + 2, y + 1, z + 4), "east", mach["abrir"])
    am.mobiliar(am.retangulo(x + 2, 469, XL, 483), y, 6, "tesouro", [(x + 2, z + i) for i in range(-1, 7)], nome="TESOURO")


def maquinas_(ctx):
    y = F + 2
    x = CX - 39
    M = lambda n, q: ctx["maq"].append((n + " (Megabase)", q))
    W = lambda i, u, yy=y, xx=x: mq.Quadro(xx, yy, PZ[i] + u, "south", "west")
    E = lambda i, u, yy=y: mq.Quadro(CX + 39, yy, PZ[i] + u, "south", "east")
    M("Superfornalha", mq.superfornalha(W(3, 4), 6))
    M("Fabricador de pão", mq.fabricador(W(2, 3), "wheat", "bread", (0, 1, 2), "Pão"))
    M("Fabricador de blocos", mq.fabricador(W(2, 8), "iron_ingot", "iron_block", range(9), "Bloco de ferro"))
    M("Compostagem", mq.compostagem(W(2, 13)))
    M("Geradores de pedra", mq.geradores(W(1, 3)))
    M("Separador de granel", mq.reg(mq.rs.separador_de_itens(mq.Quadro(x, F + 6, PZ[0] + 4, "south", "west"), ["cobblestone", "iron_ingot", "coal", "redstone"])))
    y = D + 2
    M("Fazenda de cana", mq.fazenda_coluna(W(0, 3, y), n=10))
    M("Fazenda de abóbora", mq.fazenda_fruta(W(1, 4, y)))
    M("Fazenda de bambu", mq.fazenda_coluna(W(2, 3, y), "bamboo", 8, "Bambu"))
    M("Fazenda de melancia", mq.fazenda_fruta(E(0, 4, y), "melon", 8, "Melancia"))
    M("Fazenda de cacto", mq.fazenda_cacto(E(1, 4, y), 8))
    for i, tx in ((3, "SUPERFORNALHA"), (2, "FÁBRICA"), (1, "GERADORES"), (0, "SEPARADOR")):
        put(CX - 25, F + 6, PZ[i] + 1, "dark_oak_planks"); placa(CX - 24, F + 6, PZ[i] + 1, "east", [tx], cor="yellow")
    # comando da base
    lev = [q for n, q in ctx["maq"] if "(Megabase)" in n and "alav" in q]
    P = f"@a[x={CX},y={D},z=484,distance=..70]"
    def chave(lig):
        out = []
        for q in lev:
            p, e, ap, bl, _ = q["alav"]
            out += [f"setblock {lg.pos(p)} {e.replace('powered=false', 'powered=' + ('false' if lig else 'true'))}", f"setblock {lg.pos(ap)} minecraft:bedrock", f"setblock {lg.pos(ap)} minecraft:{bl}"]
        return out
    lg.f("mega/maq_sim", chave(True) + [lg.diga("Fazendas e fornalhas ligadas", alvo=P)])
    lg.f("mega/maq_nao", chave(False) + [lg.diga("Fazendas e fornalhas paradas", "gray", P)])
    y = D + 1
    xa, z = CX + 39, PZ[2] + 7
    box(xa, y, z - 4, xa, y + 2, z + 4, "polished_deepslate"); box(xa, y + 3, z - 4, xa, y + 3, z + 4, "sea_lantern")
    pn = lg.painel((xa, y, z))
    lg.alavanca(pn, (xa - 1, y + 1, z - 3), "west", "mega/maq_sim", "mega/maq_nao", True); placa(xa - 1, y + 2, z - 3, "west", ["MÁQUINAS", "liga e desliga"], cor="yellow")
    for i, (tx, fn) in enumerate((("TESOURO", "porta_mega/abrir"), ("ENTRADA", "porta_mega_entrada/abrir"), ("MEDIDOR", "dep/mega_medir"))):
        lg.botao(pn, (xa - 1, y + 1, z - 1 + 2 * i), "west", fn); placa(xa - 1, y + 2, z - 1 + 2 * i, "west", [tx], cor="yellow")
    am.mobiliar(am.retangulo(CX + 31, PZ[2] + 1, CX + 43, PZ[3] - 1), y, 5, "tecnica", [(CX + 31, q) for q in range(PZ[2], PZ[3])], nome="BASE SECRETA: CONTROLE", piso=False, luz=None)
    am.mobiliar(am.retangulo(CX + 31, PZ[3] + 1, CX + 43, 510), y, 5, "lounge", [(CX + 31, q) for q in range(PZ[3], 511)], nome="BASE SECRETA: DESCANSO", piso=False, luz=None)
    am.mobiliar(am.retangulo(CX - 43, PZ[3] + 1, CX - 31, 510), y, 5, "gamer", [(CX - 31, q) for q in range(PZ[3], 511)], nome="BASE SECRETA: JOGOS", piso=False, luz=None)


def entrada(ctx):
    """Do terreno até a sacada: quatro segredos, um atrás do outro."""
    y = G + 1
    xa, xb, za, zb = CX - 12, CX + 12, ZS + 5, Z0 + 98
    box(CX - 14, G - 1, ZS + 1, CX + 14, y + 7, zb + 1, "polished_deepslate")
    # portão monumental 4x4
    q = mq.Quadro(CX - 2, y, ZS + 3, "east", "south")
    mach = mq.porta_4x4(q, "mega_entrada")
    ctx["maq"].append(("Portão de entrada (Megabase)", mach))
    box(CX - 2, y, ZS + 1, CX + 1, y + 3, ZS + 1, "air")
    for x in range(CX - 14, CX + 15):                                            # moldura do lado da nave
        for h in range(-1, 9):
            if not (CX - 2 <= x <= CX + 1 and 0 <= h <= 3):
                put(x, y + h, ZS + 1, "gold_block" if (x in (CX - 3, CX + 2) and h < 5 or h == 4 and CX - 3 <= x <= CX + 2) else tij())
    pn = lg.painel((CX, y, ZS + 3))
    lg.botao(pn, (CX + 4, y + 1, ZS), "north", mach["abrir"]); placa(CX + 4, y + 2, ZS, "north", ["PORTÃO", "abre 8 s"], cor="yellow")
    box(xa, y, za, xb, y + 5, zb, "air"); box(xa, G, za, xb, G, zb, "polished_blackstone")
    tampa(q); lg.botao(pn, (CX + 2, y + 1, za), "south", mach["abrir"]); placa(CX + 2, y + 2, za, "south", ["3. PORTÃO", "abre 8 s"], cor="yellow")
    # painel de senha
    zs = 530
    box(xa, y, zs - 2, xb, y + 5, zs, "polished_deepslate")
    c = mq.reg(mq.rs.cofre_com_senha(mq.Quadro(CX - 9, y, zs, "east", "north")))
    ctx["maq"].append(("Painel de senha (Megabase)", c))
    n = len(mq.rs.SENHA)
    for i in range(n):
        placa(CX - 9 + 2 * i, y + 2, zs + 1, "south", [f"alavanca {i + 1}"])
    up = CX - 9 + 2 * n + 1
    put(up + 1, y + 1, zs - 1, "air"); box(up + 1, y, zs - 2, up + 1, y + 1, zs - 2, "air")      # sai de lado: atrás da porta fica o circuito
    placa(CX + 10, y + 1, zs + 1, "south", ["2. SENHA", "certa abre", "a porta"], cor="yellow")
    for x in (xa + 2, CX, xb - 2):
        put(x, y + 5, za + 2, "lantern[hanging=true]"); put(x, y + 5, zb - 1, "lantern[hanging=true]")
    # antessala: tapete, colunas acesas, bandeiras e quadros de maquinaria
    box(CX - 1, y, za + 1, CX, y, zs - 3, "red_carpet"); box(CX - 1, y, zs + 1, CX, y, zb - 2, "red_carpet")
    for x in (xa, xa + 6, xb - 6, xb):
        for z in (za + 4, zb):
            if livre(x, y, z) and livre(x, y + 1, z):
                box(x, y, z, x, y + 4, z, "polished_basalt[axis=y]"); put(x, y + 2, z, "ochre_froglight[axis=y]"); put(x, y + 5, z, "chiseled_polished_blackstone")
    for x in range(xa + 1, xb, 3):
        for z in (za + 1, zs - 3, zs + 2, zb - 2):
            if livre(x, y + 4, z):
                put(x, y + 4, z, LUZ)
    # biblioteca falsa logo abaixo do terreno
    ya = ADEGA + 1
    box(xa - 2, ADEGA - 1, ZS + 3, xb + 2, ya + 5, zb + 1, "polished_blackstone_bricks")
    box(xa, ya, za, xb, ya + 4, zs - 1, "air"); box(xa, ya, zs + 1, xb, ya + 4, zb, "air")
    box(xa, ya, zs, xb, ya + 4, zs + 2, "polished_blackstone_bricks")
    qx = CX + 1
    c = mq.reg(mq.rs.porta_secreta_biblioteca(mq.Quadro(qx, ya, zs, "east", "south")))
    ctx["maq"].append(("Estante secreta (Megabase)", c))
    box(qx - 6, ya, zs + 1, qx - 1, ya + 1, zs + 1, "air"); box(qx - 6, ya, zs + 1, qx - 6, ya + 2, zs + 3, "air")
    for i, d in ((-6, True), (6, False)):
        am.elevador(CX + i, zb - 1, G, ya + 2, [G + 1, ya], desce=d, face=-1)
    am.mobiliar(am.retangulo(xa, za, xb, zs - 1), ya, 4, "biblioteca", [(xb, 526), (xb, 527), (qx, zs - 1), (qx - 1, zs - 1), (qx + 1, zs - 1), (qx, zs - 2)], nome="BIBLIOTECA FALSA")
    placa(qx + 2, ya + 2, zs - 1, "north", ["1. ponha um", "livro no atril"])
    for x in range(xa + 2, xb, 4):
        put(x, ya + 4, zs + 5, "lantern[hanging=true]"); put(x, ya + 5, zs + 5, "polished_blackstone_bricks")
    # escada até o terreno (a casa vai ficar por cima dela)
    ex, ez = xb + 4, 522
    box(ex - 1, ADEGA - 1, ez - 1, ex + 6, Y - 1, ez + 6, "stone_bricks")
    am.caracol(ex, ez, [ADEGA, Y], "stone_brick", "stone_bricks")
    box(xb + 1, ya, ez + 4, ex, ya + 2, ez + 5, "air")
    for x in range(ex - 1, ex + 7):
        for z in range(ez - 1, ez + 7):
            if x in (ex - 1, ex + 6) or z in (ez - 1, ez + 6):
                put(x, Y, z, "stone_bricks")
                if not (z == ez + 6 and ex + 1 < x < ex + 4):
                    put(x, Y + 1, z, "stone_brick_wall")


def luzes_ocultas():
    """Blocos de luz invisíveis: claridade constante e nenhum monstro nascendo lá embaixo."""
    for y in (F + 3, G - 3, G + 4, D - 2, D + 4, 44, 50):
        for x in range(XO, XL + 1, 5):
            for z in range(ZN, ZS + 1, 5):
                if get(x, y, z) == "minecraft:air":
                    put(x, y, z, LUZ)


def fazer(m, ctx):
    rng.seed(91)
    caverna(); pisos(); pilares(); pontes(); escadas(); trilhos_nave(); lava(ctx)
    armazem(ctx); cofre(ctx); maquinas_(ctx); galerias(ctx); oficina(); entrada(ctx); luzes_ocultas()
    ctx["pontos"]["Base secreta (escada no terreno)"] = (CX + 19, Y + 1, 530)
    ctx["pontos"]["Base secreta (sacada)"] = (CX, G + 1, ZS - 2)
    ctx["plantas"]["Base secreta"] = (XO - 2, ZN - 4, XL + 2, Z0 + 99, [("Nave", F), ("Galerias", G), ("Fazendas", D), ("Biblioteca falsa", ADEGA)])
