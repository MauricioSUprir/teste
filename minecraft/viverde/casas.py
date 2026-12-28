"""Nove casas mobiliadas, uma por terreno e cada uma de um estilo. A frente é sempre para o sul."""
import math

import ambientes as am
import natureza as nt
import nucleo as k
import terreno as t
import vila
from nucleo import box, get, livre, placa, put, rng

L = t.LADO
LUZ = "light[level=9,waterlogged=false]"
ESTILO = {"Ipê": "japonês", "Cedro": "chalé alpino", "Jacarandá": "castelo gótico", "Angico": "casa na árvore", "Jatobá": "vila medieval", "Peroba": "vila toscana", "Aroeira": "praia tropical", "Pau-Brasil": "colonial", "Araucária": "toca encantada"}


# ------------------------------------------------------------------ peças
def fachada(x1, z1, x2, z2, y, alt, fn):
    """fn(i, h, n, lado) devolve o bloco da parede; i corre ao longo do lado, h de 1 a alt."""
    for lado, n in (("north", x2 - x1), ("south", x2 - x1), ("west", z2 - z1), ("east", z2 - z1)):
        for i in range(n + 1):
            x, z = (x1 + i, z1 if lado == "north" else z2) if lado in ("north", "south") else (x1 if lado == "west" else x2, z1 + i)
            for h in range(1, alt + 1):
                b = fn(i, h, n, lado)
                if b:
                    put(x, y + h, z, b)


def interior(x1, z1, x2, z2, y, andares, alt, parede, teto, estreito=8):
    """Corredor no meio, salas dos dois lados e escada; casca de 40 x 25."""
    c1, c2 = z1 + 11, z1 + 13
    niveis = [y + i * (alt + 1) for i in range(len(andares))]
    for yy, (n, s) in zip(niveis, andares):
        am.predio(x1 + 1, z1 + 1, x2 - 1, z2 - 1, yy, alt, n, s, (c1, c2), parede=parede, teto=teto)
    nx = x1 + 1
    for larg, tema, nome in andares[0][0]:
        if nome == "ESCADA":
            break
        nx += larg
    if len(andares) > 1:
        am.caracol(nx, c1 - 7, niveis, "spruce", "spruce_planks")
        for yy in niveis:
            put(nx + 6, yy + alt + 1, c1 - 4, "sea_lantern")
        box(nx, niveis[-1] + alt + 1, c1 - 7, nx + 5, niveis[-1] + alt + 1, c1 - 2, teto)


def porta_dupla(x, y, z, mad):
    """Entrada sul com porta de duas folhas."""
    box(x, y, z, x + 1, y + 2, z, "air")
    am.porta(x, y, z, mad, "north", "left"); am.porta(x + 1, y, z, mad, "north", "right")
    put(x, y + 2, z, mad + "_planks"); put(x + 1, y + 2, z, mad + "_planks")
    for a in (-1, 2):
        put(x + a, y + 2, z + 1, "air")


def duas_aguas(x1, z1, x2, z2, y, mat, oitao, bloco=None, passo=1, forro=True, beiral=0):
    """Telhado com cumeeira ao longo de x. `passo` = altura por bloco andado. Devolve a altura da cumeeira."""
    bloco = bloco or f"{mat}_planks"
    n = (z2 - z1) // 2
    for i in range(n + 1):
        for x in range(x1, x2 + 1):
            for z, f in ((z1 + i, "south"), (z2 - i, "north")):
                yb = y + i * passo
                for q in range(passo):
                    put(x, yb + q, z, bloco if q < passo - 1 else am.st(mat, f))
                put(x, yb - 1, z, bloco if i % 5 else bloco)
    for x in range(x1, x2 + 1):
        for z in range(z1 + n, z2 - n + 1):
            put(x, y + n * passo + 1, z, am.sl(mat, False)); put(x, y + n * passo, z, bloco)
    for x in (x1 + beiral, x2 - beiral):                                    # oitões
        for i in range(beiral, n + 1):
            for yy in range(y, y + i * passo - 1):
                for z in (z1 + i, z2 - i):
                    put(x, yy, z, oitao(yy - y, i))
    for x in range(x1 + beiral + 2, x2 - beiral, 6):
        for h in range(2, n * passo - 1, 6):
            for z in range(z1 + beiral + h // passo + 3, z2 - beiral - h // passo - 2, 6):
                if livre(x, y + h, z):
                    put(x, y + h, z, LUZ)
    return y + n * passo


def mansarda(cx, y0, zs, mat, parede, coluna):
    """Janela de sótão no lado sul de um telhado de 45 graus; (y0, zs) é o ponto do telhado onde ela nasce."""
    for d in range(0, 8):
        z = zs - d
        for a in range(-3, 4):
            hr = 6 - abs(a)
            if d <= hr + 1:
                put(cx + a, y0 + hr, z, am.sl(mat, False) if a == 0 else am.st(mat, "east" if a < 0 else "west"))
            for h in range(0, hr):
                if abs(a) == 3 or d > h:
                    continue
                if abs(a) == 2 or (d == 0 and (h in (0, 4) or abs(a) == 1 and h > 3)):
                    put(cx + a, y0 + h, z, coluna if abs(a) == 2 and d == 0 else parede)
                elif d == 0:
                    put(cx + a, y0 + h, z, "glass")
                else:
                    put(cx + a, y0 + h, z, "air")


def quatro_aguas(x1, z1, x2, z2, y, mat, bloco, curva=(1,), quina=None, camadas=99):
    """Telhado de quatro águas; `curva` diz quantos blocos cada fiada recua."""
    i = 0
    while x1 <= x2 and z1 <= z2 and i < camadas:
        r = curva[min(i, len(curva) - 1)]
        for q in range(r):
            if x1 > x2 or z1 > z2:
                break
            for x in range(x1, x2 + 1):
                put(x, y, z1, am.st(mat, "south") if q == 0 else bloco); put(x, y, z2, am.st(mat, "north") if q == 0 else bloco)
            for z in range(z1 + 1, z2):
                put(x1, y, z, am.st(mat, "east") if q == 0 else bloco); put(x2, y, z, am.st(mat, "west") if q == 0 else bloco)
            if q == 0:
                for x in (x1, x2):
                    for z in (z1, z2):
                        put(x, y, z, quina or bloco)
            x1, z1, x2, z2 = x1 + 1, z1 + 1, x2 - 1, z2 - 1
        y += 1; i += 1
        if i % 3 == 0 and x2 - x1 > 6 and z2 - z1 > 6:
            for x in range(x1 + 3, x2 - 1, 6):
                for z in range(z1 + 3, z2 - 1, 6):
                    put(x, y, z, LUZ) if livre(x, y, z) else None
    return y


def cone(cx, cz, y, r, alt, b1, b2=None, ponta="gold_block"):
    for h in range(alt):
        rr = r * (1 - h / alt)
        for a in range(-r - 1, r + 2):
            for c in range(-r - 1, r + 2):
                d = math.hypot(a, c)
                if rr - 1.4 < d <= rr:
                    put(cx + a, y + h, cz + c, b2 if b2 and h % 4 == 0 else b1)
    put(cx, y + alt, cz, ponta); put(cx, y + alt + 1, cz, "end_rod[facing=up]")


def cilindro(cx, cz, y1, y2, r, fn, oco=True):
    for a in range(-r - 1, r + 2):
        for c in range(-r - 1, r + 2):
            d = math.hypot(a, c)
            if d <= r + .4:
                borda = d > r - .6
                for y in range(y1, y2 + 1):
                    if borda:
                        put(cx + a, y, cz + c, fn(y - y1, math.degrees(math.atan2(c, a)) % 360))
                    elif oco:
                        put(cx + a, y, cz + c, "air")


def chamine(x, z, y1, y2, b="bricks"):
    box(x, y1, z, x + 1, y2, z + 1, b); put(x, y2 + 1, z, "campfire[facing=north,lit=true,signal_fire=false,waterlogged=false]")
    for a, c in ((1, 0), (0, 1), (1, 1)):
        put(x + a, y2 + 1, z + c, am.sl("brick" if b == "bricks" else "stone_brick", False))


def lago_jardim(cx, cz, y, rx, rz, borda="mossy_cobblestone", fundo="sand"):
    for a in range(-rx - 2, rx + 3):
        for c in range(-rz - 2, rz + 3):
            d = math.hypot(a / rx, c / rz) + .1 * math.sin(3 * math.atan2(c, a))
            if d < 1:
                put(cx + a, y - 2, cz + c, fundo if (a + c) % 7 else "sea_lantern"); put(cx + a, y - 1, cz + c, "water"); put(cx + a, y, cz + c, "water"); put(cx + a, y + 1, cz + c, "air")
                if rng.random() < .06:
                    put(cx + a, y + 1, cz + c, "lily_pad")
            elif d < 1.22:
                put(cx + a, y, cz + c, borda if rng.random() < .7 else "stone")


def piscina(x1, z1, x2, z2, y, borda="smooth_quartz"):
    box(x1 - 1, y - 3, z1 - 1, x2 + 1, y, z2 + 1, borda); box(x1, y - 2, z1, x2, y, z2, "water")
    for x in range(x1 + 1, x2, 4):
        put(x, y - 3, (z1 + z2) // 2, "sea_lantern")


def jardim(x0, z0, y, piso, arvores, casa, n=16):
    """Caminhos das quatro entradas até a casa, árvores e canteiros no que sobrou."""
    x1, z1, x2, z2 = casa
    m = L // 2
    livre_ = lambda x, z: "grass" in get(x, y, z) and livre(x, y + 1, z)
    def faixa(xa, za, xb, zb):
        for x in range(min(xa, xb), max(xa, xb) + 1):
            for z in range(min(za, zb), max(za, zb) + 1):
                if livre_(x, z):
                    put(x, y, z, rng.choice(piso))
    faixa(x1 - 6, z1 - 6, x2 + 6, z1 - 4); faixa(x1 - 6, z2 + 8, x2 + 6, z2 + 10); faixa(x1 - 6, z1 - 6, x1 - 4, z2 + 10); faixa(x2 + 4, z1 - 6, x2 + 6, z2 + 10)
    faixa(x0 + m - 1, z0, x0 + m + 1, z1 - 4); faixa(x0 + m - 1, z2 + 1, x0 + m + 1, z0 + L - 1); faixa(x0, z0 + m - 1, x1 - 4, z0 + m + 1); faixa(x2 + 4, z0 + m - 1, x0 + L - 1, z0 + m + 1)
    for i in range(6, L - 5, 11):
        for x, z in ((x0 + m - 3, z0 + i), (x0 + m + 3, z0 + i), (x0 + i, z0 + m - 3), (x0 + i, z0 + m + 3)):
            if livre_(x, z):
                nt.balizador(x, y + 1, z)
    postas = []
    for _ in range(400):
        if len(postas) >= n:
            break
        x, z = x0 + rng.randint(8, L - 9), z0 + rng.randint(8, L - 9)
        if any(math.hypot(x - a, z - b) < 13 for a, b in postas) or x1 - 13 < x < x2 + 13 and z1 - 13 < z < z2 + 15:
            continue
        if all("grass" in get(x + a, y, z + b) and livre(x + a, y + 1, z + b) and livre(x + a, y + 6, z + b) for a in range(-3, 4) for b in range(-3, 4)):
            rng.choice(arvores)(x, y + 1, z); postas.append((x, z))
    for x in range(x0 + 1, x0 + L - 1):
        for z in range(z0 + 1, z0 + L - 1):
            if rng.random() < .16 and livre_(x, z):
                nt.folhagem_no_chao(x, y + 1, z)
    for x, z, f in ((x0 + m + 3, z2 + 13, "south"),):
        put(x, y + 1, z, "stripped_dark_oak_log[axis=y]"); put(x, y + 2, z, "stripped_dark_oak_log[axis=y]"); put(x, y + 3, z, am.LAN)


def plano(sig, cama, extra="biblioteca"):
    """Dois andares de 38 por dentro: térreo social e andar íntimo."""
    return [([(15, "cozinha", "COZINHA"), (8, None, "ESCADA"), (15, "jantar", "SALA DE|JANTAR")], [(14, "estar", "SALA DE|ESTAR"), (9, "recepcao", "ENTRADA"), (15, sig[0], sig[1])]),
            ([(15, "suite", "SUÍTE"), (8, None, "ESCADA"), (15, "banheiro", "BANHEIRO")], [(14, cama, "QUARTO"), (9, extra, extra.upper()), (15, sig[2], sig[3])])]


def centro(x0, z0):
    x1, z1 = x0 + 30, z0 + 34
    return x1, z1, x1 + 39, z1 + 24


# ------------------------------------------------------------------ 1. japonesa
def japonesa(x0, z0, y):
    x1, z1, x2, z2 = c = centro(x0, z0)
    box(x1 - 3, y, z1 - 3, x2 + 3, y, z2 + 5, "spruce_planks"); box(x1, y + 1, z1, x2, y + 12, z2, "air")
    def par(i, h, n, lado):
        if i % 4 == 0 or i == n:
            return "stripped_dark_oak_log[axis=y]"
        if h == 1 or h in (4, 8):
            return "dark_oak_planks"
        return "white_stained_glass" if i % 4 == 2 and h in (2, 3) else "white_concrete"
    fachada(x1, z1, x2, z2, y, 4, par)
    put_t = lambda yy, e, cam: quatro_aguas(x1 - e, z1 - e, x2 + e, z2 + e, yy, "dark_prismarine", "dark_prismarine", (3, 2, 2, 1), "gold_block", cam)
    interior(x1, z1, x2, z2, y, plano(("botanico", "JARDIM|DE INVERNO", "lounge", "SALA DE|CHÁ"), "dormitorio9"), 4, "white_concrete", "spruce_planks")
    fachada(x1, z1, x2, z2, y + 5, 4, par); box(x1, y + 5, z1, x2, y + 5, z1, "dark_oak_planks"); box(x1, y + 5, z2, x2, y + 5, z2, "dark_oak_planks")
    # telhado baixo em volta e telhado grande em cima
    for e in range(1, 6):
        for x in range(x1 - e, x2 + e + 1):
            for z in range(z1 - e, z2 + e + 1):
                if x in (x1 - e, x2 + e) or z in (z1 - e, z2 + e):
                    quina = x in (x1 - e, x2 + e) and z in (z1 - e, z2 + e)
                    put(x, y + 5 - e // 3 + (1 if e == 5 and quina else 0), z, "gold_block" if quina and e == 5 else am.sl("dark_prismarine", e % 3 == 0) if e % 3 else "dark_prismarine")
    yt = put_t(y + 10, 5, 99)
    for x in range(x1 - 3, x2 + 4, 6):                                      # varanda
        box(x, y + 1, z2 + 4, x, y + 3, z2 + 4, "stripped_dark_oak_log[axis=y]"); put(x + 1, y + 3, z2 + 4, "lantern[hanging=true]"); put(x + 1, y + 4, z2 + 4, "dark_oak_planks"); put(x, y + 4, z2 + 4, "dark_oak_planks")
    porta_dupla(x1 + 19, y + 1, z2, "cherry")
    lago_jardim(x0 + 76, z0 + 78, y, 13, 9); lago_jardim(x0 + 22, z0 + 76, y, 9, 8)
    for x in range(x0 + 60, x0 + 93):                                       # ponte vermelha
        h = max(0, round(4 * math.sin(math.pi * (x - x0 - 60) / 32) - .3))
        for w in (-1, 0, 1):
            put(x, y + h, z0 + 78 + w, "red_concrete")
        for w in (-2, 2):
            put(x, y + h, z0 + 78 + w, "red_concrete"); put(x, y + h + 1, z0 + 78 + w, "crimson_fence")
    m = x0 + L // 2                                                         # torii
    for a in (-5, 5):
        box(m + a, y + 1, z0 + 92, m + a, y + 9, z0 + 92, "red_concrete"); put(m + a, y + 1, z0 + 92, "black_concrete")
    box(m - 6, y + 7, z0 + 92, m + 6, y + 7, z0 + 92, "red_concrete"); box(m - 8, y + 10, z0 + 92, m + 8, y + 10, z0 + 92, "red_concrete"); box(m - 9, y + 11, z0 + 92, m + 9, y + 11, z0 + 92, "black_concrete")
    jardim(x0, z0, y, ["gravel", "andesite", "polished_andesite"], [lambda *p: nt.cerejeira(*p, 9)], c, 14)


# ------------------------------------------------------------------ 2. chalé
def chale(x0, z0, y):
    x1, z1, x2, z2 = c = centro(x0, z0)
    def par(i, h, n, lado):
        if h <= 2 and h > 0 and not (i % 6 in (2, 3, 4) and h == 2):
            return "cobblestone" if (i + h) % 3 else "stone_bricks"
        return "stripped_spruce_log[axis=y]" if i % 6 == 0 or i == n else "glass" if i % 6 in (2, 3, 4) and h < 4 else "spruce_log[axis=x]" if lado in ("north", "south") else "spruce_log[axis=z]"
    fachada(x1, z1, x2, z2, y, 10, lambda i, h, n, l: par(i, h if h <= 5 else h - 3, n, l))
    interior(x1, z1, x2, z2, y, plano(("lounge", "SALA DA|LAREIRA", "gamer", "SALA DE|JOGOS"), "dormitorio1"), 4, "stripped_spruce_wood[axis=y]", "spruce_planks")
    duas_aguas(x1 - 3, z1 - 7, x2 + 3, z2 + 7, y + 4, "dark_oak", lambda h, i: "stripped_spruce_log[axis=y]" if i % 5 == 0 else "glass" if h > 6 and i > 11 else "spruce_planks", "dark_oak_planks", 1, beiral=3)
    for cx in (x1 + 7, x1 + 19, x1 + 31):
        mansarda(cx, y + 4 + 9, z2 + 7 - 9, "dark_oak", "spruce_planks", "stripped_spruce_log[axis=y]")
    # varanda de madeira na frente e escoras do beiral
    box(x1 - 2, y, z2 + 1, x2 + 2, y, z2 + 6, "spruce_planks")
    for x in range(x1 - 2, x2 + 3, 7):
        box(x, y + 1, z2 + 6, x, y + 4, z2 + 6, "stripped_spruce_log[axis=y]"); box(x, y + 1, z1 - 6, x, y + 4, z1 - 6, "stripped_spruce_log[axis=y]")
    for x in range(x1 - 1, x2 + 2):
        if not x1 + 16 < x < x1 + 23 and livre(x, y + 1, z2 + 6):
            put(x, y + 1, z2 + 6, "spruce_fence")
    box(x1 + 19, y, z2 + 1, x1 + 20, y, z2 + 7, "polished_andesite")
    chamine(x1 + 6, z1 + 6, y + 11, y + 26, "cobblestone")
    porta_dupla(x1 + 19, y + 1, z2, "spruce")
    # lenha, fogueira e bancos
    for i in range(5):
        box(x2 + 9, y + 1, z1 + i * 2, x2 + 11, y + 1 + (i % 3), z1 + i * 2 + 1, "spruce_log[axis=x]")
    cx, cz = x0 + 78, z0 + 80
    for a in range(-6, 7):
        for b in range(-6, 7):
            if math.hypot(a, b) < 6.3:
                put(cx + a, y, cz + b, rng.choice(("gravel", "coarse_dirt", "stone")))
    put(cx, y + 1, cz, "campfire[facing=north,lit=true,signal_fire=false,waterlogged=false]")
    for f, (dx, dz) in k.DIRS.items():
        for w in (-1, 0, 1):
            put(cx + dx * 4 + dz * w, y + 1, cz + dz * 4 + dx * w, am.st("spruce", f))
    lago_jardim(x0 + 20, z0 + 78, y, 11, 9, "stone", "gravel")
    jardim(x0, z0, y, ["dirt_path", "coarse_dirt", "gravel"], [nt.pinheiro, nt.pinheiro, nt.betula], c, 20)


# ------------------------------------------------------------------ 3. gótico
def gotica(x0, z0, y):
    x1, z1, x2, z2 = c = centro(x0, z0)
    pe = lambda: rng.choice(("deepslate_bricks",) * 6 + ("cracked_deepslate_bricks", "polished_deepslate"))
    def par(i, h, n, lado):
        q = i % 6
        if q == 0 or i == n:
            return "polished_blackstone_bricks"
        if q in (3,) and 2 <= (h - 1) % 5 + 1 <= 4 or q in (2, 4) and 2 <= (h - 1) % 5 + 1 <= 3:
            return "purple_stained_glass"
        return "chiseled_deepslate" if h == 5 else pe()
    fachada(x1, z1, x2, z2, y, 15, par)
    base = plano(("musica", "SALA DE|MÚSICA", "encantamento", "ENCANTAR"), "dormitorio8")
    sotao = ([(15, "observatorio", "OBSERVATÓRIO"), (8, None, "ESCADA"), (15, "lab_pocoes", "POÇÕES")], [(14, "arquivo", "ARQUIVO"), (9, "galeria", "GALERIA"), (15, "trofeus", "TROFÉUS")])
    interior(x1, z1, x2, z2, y, base + [sotao], 4, "polished_blackstone_bricks", "dark_oak_planks")
    duas_aguas(x1 - 1, z1 - 1, x2 + 1, z2 + 1, y + 16, "deepslate_tile", lambda h, i: "purple_stained_glass" if i > 8 and h > 5 else pe(), "deepslate_tiles", 2, beiral=1)
    for i, (tx, tz) in enumerate(((x1, z2), (x2, z2), (x1, z1), (x2, z1))):
        alt = 30 if i < 2 else 24
        def par_t(h, g):
            return "purple_stained_glass" if h % 8 in (3, 4, 5) and g % 90 < 18 else "purpur_block" if h % 8 == 0 else pe()
        cilindro(tx, tz, y + 1, y + alt, 5, par_t)
        for h in range(0, alt, 5):
            for a in range(-4, 5):
                for b in range(-4, 5):
                    if math.hypot(a, b) <= 4.4:
                        put(tx + a, y + h, tz + b, "dark_oak_planks" if h else "polished_blackstone")
            put(tx, y + h, tz, "sea_lantern")
        dx, dz = (1 if tx == x1 else -1), (1 if tz == z1 else -1)
        for h in range(3):                                                  # ligação com as salas de canto
            for a in range(2, 7):
                for q in (0, 1):
                    put(tx + dx * a, y + 1 + h, tz + dz * (2 + q), "air") if h < 2 else None
        for yy in (y + alt + 1,):
            for a in range(-7, 8):
                for b in range(-7, 8):
                    d = math.hypot(a, b)
                    if 4.5 < d <= 6.6:
                        put(tx + a, yy, tz + b, "polished_blackstone_bricks")
        cone(tx, tz, y + alt + 2, 6, 18, "purple_concrete", "polished_blackstone", "amethyst_block")
        box(tx, y + 1, tz, tx, y + alt - 2, tz, "stripped_dark_oak_log[axis=y]")
        lad = (tx + dx, tz)
        for yy in range(y + 1, y + 5 * (alt // 5) - 1):
            put(lad[0], yy, lad[1], f"ladder[facing={'east' if dx > 0 else 'west'},waterlogged=false]")
    porta_dupla(x1 + 19, y + 1, z2, "dark_oak")
    for a in (-3, 4):                                                       # pórtico pontudo
        box(x1 + 19 + a, y + 1, z2 + 4, x1 + 19 + a, y + 6, z2 + 4, "polished_blackstone_bricks")
    for i in range(5):
        box(x1 + 16 + i, y + 6 + i, z2 + 1, x1 + 16 + i, y + 6 + i, z2 + 4, "deepslate_tiles"); box(x1 + 23 - i, y + 6 + i, z2 + 1, x1 + 23 - i, y + 6 + i, z2 + 4, "deepslate_tiles")
    box(x1 + 14, y, z2 + 1, x1 + 25, y, z2 + 7, "polished_blackstone")
    # fonte e grades
    cx, cz = x0 + 50, z0 + 80
    for a in range(-7, 8):
        for b in range(-7, 8):
            d = math.hypot(a, b)
            if d <= 7.3:
                put(cx + a, y, cz + b, "polished_blackstone_bricks"); put(cx + a, y + 1, cz + b, "polished_blackstone_brick_wall" if d > 6.3 else "water" if d > 1.5 else "amethyst_block")
    for h in range(2, 7):
        put(cx, y + h, cz, "amethyst_block" if h < 6 else "sea_lantern")
    jardim(x0, z0, y, ["polished_blackstone_bricks", "cracked_polished_blackstone_bricks", "polished_deepslate"], [lambda a, b, d: nt.carvalho(a, b, d, 10, "dark_oak_log"), lambda *p: nt.cerejeira(*p, 8)], c, 13)


# ------------------------------------------------------------------ 4. casa na árvore
def arvore(x0, z0, y):
    cx, cz = x0 + 50, z0 + 50
    P1, P2 = y + 16, y + 27
    casca = lambda: rng.choice(("dark_oak_wood[axis=y]", "dark_oak_wood[axis=y]", "spruce_wood[axis=y]"))
    for h in range(0, 48):                                                  # tronco vivo, mais grosso na base
        r = 5.2 + 6 * math.exp(-h / 4.5) + (1.2 if h > 40 else 0)
        for a in range(-13, 14):
            for b in range(-13, 14):
                g = math.atan2(b, a)
                if math.hypot(a, b) <= r + (1.1 * math.sin(5 * g + h * .1) if h < 14 else .3 * math.sin(6 * g)):
                    put(cx + a, y + h, cz + b, casca())
    for q in range(9):                                                      # raízes
        g = q * math.tau / 9
        for i in range(30):
            d = 7 + i * .5
            h = max(0, round(4 * (1 - i / 30) ** 2))
            for e in (-1, 0, 1):
                box(round(cx + d * math.cos(g + .3 * math.sin(i * .15))) + e, y, round(cz + d * math.sin(g + .3 * math.sin(i * .15))), round(cx + d * math.cos(g + .3 * math.sin(i * .15))) + e, y + h, round(cz + d * math.sin(g + .3 * math.sin(i * .15))), casca())
    for q in range(11):                                                     # copa
        g = q * math.tau / 11
        d = 17 if q % 2 else 9
        px, pz, py = round(cx + d * math.cos(g)), round(cz + d * math.sin(g)), y + 45 + (q % 3) * 3
        nt._galho(cx, y + 38, cz, px, py, pz, "dark_oak_wood[axis=y]")
        nt._copa(px, py + 1, pz, 11, 6, 11, "oak_leaves[distance=1,persistent=true,waterlogged=false]", .06)
    nt._copa(cx, y + 54, cz, 13, 7, 13, "oak_leaves[distance=1,persistent=true,waterlogged=false]", .06)
    temas = {P1: [("estar", "SALA"), ("cozinha", "COZINHA"), ("biblioteca", "BIBLIOTECA"), ("botanico", "ESTUFA")], P2: [("suite", "SUÍTE"), ("dormitorio4", "QUARTO"), ("banheiro", "BANHEIRO"), ("mirante", "MIRANTE")]}
    for yp, ts in temas.items():
        R = 17
        cels = [[] for _ in range(4)]
        for a in range(-R - 3, R + 4):
            for b in range(-R - 3, R + 4):
                d = math.hypot(a, b)
                g = math.atan2(b, a) % math.tau
                x, z = cx + a, cz + b
                if 5.4 < d <= R + 2.4:
                    put(x, yp, z, "spruce_planks" if d <= R else "dark_oak_planks"); put(x, yp - 1, z, "stripped_dark_oak_log[axis=y]" if d > R + 1.4 or min(g % (math.pi / 4), math.pi / 4 - g % (math.pi / 4)) * d < .8 else get(x, yp - 1, z))
                    box(x, yp + 1, z, x, yp + 6, z, "air")
                    if d > R + 1.4:
                        put(x, yp + 1, z, "dark_oak_fence")
                if 9.5 <= d <= R:
                    pare = d > R - 1 or d < 10.5
                    div = min(g % (math.pi / 2), math.pi / 2 - g % (math.pi / 2)) * d < .75
                    if pare or div:
                        vao = abs(g % (math.pi / 2) - math.pi / 4) * d < 1.6 and pare
                        for h in range(1, 6):
                            put(x, yp + h, z, "air" if vao and h < 4 else "glass" if d > R - 1 and h in (2, 3) and int(g * d) % 4 in (1, 2) else "stripped_spruce_wood[axis=y]" if int(g * d) % 4 else "stripped_dark_oak_log[axis=y]")
                    else:
                        cels[int(g / (math.pi / 2)) % 4].append((x, z))
                if d <= R + 1.4 and d > 5.4:
                    put(x, yp + 6, z, "spruce_planks")
                    if d > R - 9 and yp == P2 or d > R - 1:
                        put(x, yp + 6 + max(0, int((R + 1 - d) * .5)), z, "mangrove_planks")
        for i, (tema, nome) in enumerate(ts):
            g = (i + .5) * math.pi / 2
            pr = [(round(cx + d * math.cos(g) + e * math.sin(g)), round(cz + d * math.sin(g) - e * math.cos(g))) for d in (11, 12, 15, 16) for e in (-1, 0, 1)]
            am.mobiliar(cels[i], yp + 1, 5, tema, pr, nome="CASA NA ÁRVORE: " + nome)
        for q in range(8):
            g = q * math.pi / 4 + .39
            x, z = round(cx + 7.5 * math.cos(g)), round(cz + 7.5 * math.sin(g))
            put(x, yp + 6, z, "sea_lantern"); x, z = round(cx + 18.6 * math.cos(g)), round(cz + 18.6 * math.sin(g)); put(x, yp - 2, z, "lantern[hanging=true]"); put(x, yp - 1, z, "stripped_dark_oak_log[axis=y]")
    # escada em caracol: do chão ao 1º piso por fora do tronco, e do 1º ao 2º
    for y1, y2, g0 in ((y, P1, math.pi / 2), (P1, P2, 0.2)):
        n = (y2 - y1) * 2
        for i in range(n + 1):
            for sub in (0, .33, .66):
                g = g0 + (i + sub) * .155
                h = y1 + (i + 1) / 2
                for r in (6, 6.7, 7.4, 8, 8.6):
                    x, z = round(cx + r * math.cos(g)), round(cz + r * math.sin(g))
                    yy = min(math.ceil(h), y2)
                    if yy <= y1:
                        continue
                    put(x, yy, z, am.sl("spruce", (i + 1) % 2 == 0))
                    for q in range(1, 4):
                        if "slab" not in get(x, yy + q, z):
                            put(x, yy + q, z, "air")
                if sub == 0 and i % 5 == 2 and y1 == y:
                    x, z = round(cx + 9.6 * math.cos(g)), round(cz + 9.6 * math.sin(g))
                    put(x, math.ceil(h), z, "dark_oak_planks"); put(x, math.ceil(h) + 1, z, am.LAN)
    x, z = cx, cz + 12
    lago_jardim(x0 + 80, z0 + 80, y, 10, 8)
    jardim(x0, z0, y, ["dirt_path", "moss_block", "coarse_dirt"], [lambda a, b, d: nt.carvalho(a, b, d, 9), nt.salgueiro, nt.betula], (cx - 18, cz - 18, cx + 18, cz + 18), 16)


# ------------------------------------------------------------------ 5. medieval
def medieval(x0, z0, y):
    x1, z1, x2, z2 = c = centro(x0, z0)
    pd = lambda: rng.choice(("cobblestone", "stone_bricks", "stone_bricks", "mossy_cobblestone", "andesite"))
    fachada(x1, z1, x2, z2, y, 5, lambda i, h, n, l: "stripped_dark_oak_log[axis=y]" if i % 8 == 0 or i == n else "glass_pane" if i % 8 in (3, 5) and h in (2, 3) else pd())
    interior(x1, z1, x2, z2, y, plano(("restaurante", "TAVERNA", "armaduras", "ARMARIA"), "dormitorio0"), 4, "white_terracotta", "dark_oak_planks")
    # andar de cima avança um bloco sobre a rua, em enxaimel
    X1, Z1, X2, Z2 = x1 - 1, z1 - 1, x2 + 1, z2 + 1
    for x in range(X1, X2 + 1):
        for z in range(Z1, Z2 + 1):
            if x in (X1, X2) or z in (Z1, Z2):
                put(x, y + 5, z, "stripped_dark_oak_log[axis=x]" if z in (Z1, Z2) else "stripped_dark_oak_log[axis=z]")
    def enx(i, h, n, l):
        q = i % 6
        if q == 0 or i == n or h == 5:
            return "stripped_dark_oak_log[axis=y]"
        if q in (2, 3, 4) and h in (2, 3):
            return "glass" if (i // 6) % 2 == 0 else "dark_oak_planks" if (q - 2) == h - 2 or (q == 4 and h == 2) else "white_terracotta"
        return "dark_oak_planks" if h == 1 and q in (1, 5) else "white_terracotta"
    fachada(x1, z1, x2, z2, y + 5, 5, lambda i, h, n, l: "white_terracotta" if not (h in (2, 3) and i % 6 in (3, 4) and l) else "air")
    fachada(X1, Z1, X2, Z2, y + 5, 5, enx)
    duas_aguas(X1 - 2, Z1 - 2, X2 + 2, Z2 + 2, y + 10, "spruce", lambda h, i: "stripped_dark_oak_log[axis=y]" if i % 4 == 0 or h % 6 == 0 else "white_terracotta", beiral=2)
    for cx in (x1 + 8, x1 + 19, x1 + 30):
        mansarda(cx, y + 10 + 4, Z2 + 2 - 4, "spruce", "white_terracotta", "stripped_dark_oak_log[axis=y]")
    chamine(x2 - 6, z1 + 5, y + 11, y + 27)
    # torre da escada com telhado pontudo
    tx, tz = x1 - 5, z2 - 4
    cilindro(tx, tz, y + 1, y + 22, 5, lambda h, g: "glass" if h % 6 in (3, 4) and g % 60 < 14 else pd() if h < 14 else "white_terracotta" if int(g) % 45 > 9 else "stripped_dark_oak_log[axis=y]")
    for h in (0, 5, 10, 16):
        for a in range(-4, 5):
            for b in range(-4, 5):
                if math.hypot(a, b) <= 4.4:
                    put(tx + a, y + h, tz + b, "spruce_planks")
        put(tx - 2, y + h, tz, "sea_lantern")
    for h in range(1, 17):
        put(tx, y + h, tz - 4, "ladder[facing=south,waterlogged=false]")
    for h in (1, 2):
        for a in range(4, 7):
            put(tx + a, y + h, tz, "air"); put(tx + a, y + 5 + h, tz, "air")
    cone(tx, tz, y + 23, 7, 15, "spruce_planks", "dark_oak_planks", "gold_block")
    porta_dupla(x1 + 19, y + 1, z2, "dark_oak")
    box(x1 + 18, y + 4, z2 + 1, x1 + 21, y + 4, z2 + 3, am.sl("dark_oak", False)); put(x1 + 18, y + 3, z2 + 1, "lantern[hanging=true]"); put(x1 + 21, y + 3, z2 + 1, "lantern[hanging=true]")
    # poço, carroça e plantação
    wx, wz = x0 + 24, z0 + 80
    box(wx - 2, y - 3, wz - 2, wx + 2, y + 1, wz + 2, "cobblestone"); box(wx - 1, y - 2, wz - 1, wx + 1, y + 1, wz + 1, "water")
    for a in (-2, 2):
        box(wx + a, y + 2, wz, wx + a, y + 4, wz, "dark_oak_fence")
    box(wx - 3, y + 5, wz - 2, wx + 3, y + 5, wz + 2, am.sl("spruce", False)); box(wx - 2, y + 6, wz, wx + 2, y + 6, wz, am.sl("spruce", False)); box(wx - 2, y + 5, wz, wx + 2, y + 5, wz, "spruce_planks")
    for i in range(5):
        xa = x0 + 66 + i * 5
        box(xa, y, z0 + 72, xa + 2, y, z0 + 88, "farmland[moisture=7]"); box(xa + 1, y, z0 + 72, xa + 1, y, z0 + 88, "water")
        for z in range(z0 + 72, z0 + 89):
            for w in (0, 2):
                put(xa + w, y + 1, z, ("wheat[age=7]", "carrots[age=7]", "potatoes[age=7]", "beetroots[age=3]", "wheat[age=7]")[i])
        box(xa + 3, y, z0 + 72, xa + 4, y, z0 + 88, "dirt_path"); box(xa, y, z0 + 71, xa + 4, y, z0 + 71, "coarse_dirt"); box(xa, y, z0 + 89, xa + 4, y, z0 + 89, "coarse_dirt")
    box(x0 + 65, y, z0 + 71, x0 + 65, y, z0 + 89, "coarse_dirt")
    jardim(x0, z0, y, ["cobblestone", "gravel", "mossy_cobblestone", "stone_bricks"], [lambda a, b, d: nt.carvalho(a, b, d, 9), nt.betula], c, 16)


# ------------------------------------------------------------------ 6. toscana
def toscana(x0, z0, y):
    x1, z1, x2, z2 = c = centro(x0, z0)
    pa = lambda: rng.choice(("smooth_sandstone",) * 5 + ("cut_sandstone", "yellow_terracotta"))
    def par(i, h, n, l):
        hh = (h - 1) % 5 + 1
        if i in (0, n):
            return "smooth_quartz"
        if h == 5 or h == 10:
            return "terracotta"
        return "glass" if i % 5 in (2, 3) and hh in (2, 3) else pa()
    fachada(x1, z1, x2, z2, y, 10, par)
    interior(x1, z1, x2, z2, y, plano(("galeria", "GALERIA", "escritorio", "ESCRITÓRIO"), "dormitorio2"), 4, "white_terracotta", "smooth_sandstone")
    quatro_aguas(x1 - 2, z1 - 2, x2 + 2, z2 + 2, y + 11, "brick", "bricks", (2, 2, 1, 2))
    # torre
    tx, tz = x2 + 1, z1
    box(tx, y, tz, tx + 9, y + 22, tz + 9, "smooth_sandstone"); box(tx + 1, y + 1, tz + 1, tx + 8, y + 21, tz + 8, "air")
    for h in (0, 5, 10, 17):
        box(tx + 1, y + h, tz + 1, tx + 8, y + h, tz + 8, "polished_granite"); put(tx + 4, y + h, tz + 5, "sea_lantern")
    for h in range(18, 21):
        for i in (2, 3, 4, 5, 6, 7):
            for p in ((tx + i, tz), (tx + i, tz + 9), (tx, tz + i), (tx + 9, tz + i)):
                if i not in (2, 7) or h < 20:
                    put(p[0], y + h, p[1], "air" if h > 18 else "brick_wall")
    for h in (7, 8, 12, 13):
        for i in (4, 5):
            put(tx + 9, y + h, tz + i, "glass"); put(tx + i, y + h, tz, "glass")
    for h in range(1, 18):
        put(tx + 1, y + h, tz + 2, "ladder[facing=east,waterlogged=false]")
    box(tx - 1, y + 1, tz + 5, tx, y + 2, tz + 6, "air")
    quatro_aguas(tx - 1, tz - 1, tx + 10, tz + 10, y + 23, "brick", "bricks", (1,))
    am.mobiliar(am.retangulo(tx + 3, tz + 1, tx + 8, tz + 8), y + 1, 4, "mapas", [(tx + 3, q) for q in range(tz + 1, tz + 9)], nome="TOSCANA: TORRE", luz=None, piso=False)
    # varanda em arcos
    box(x1, y, z2 + 1, x2, y, z2 + 6, "polished_granite")
    for x in range(x1, x2 + 1):
        q = (x - x1) % 6
        if q == 3 or x in (x1, x2):
            box(x, y + 1, z2 + 6, x, y + 4, z2 + 6, "smooth_quartz" if q == 3 else "smooth_sandstone")
        else:
            put(x, y + 4, z2 + 6, "smooth_sandstone" if q in (2, 4) else am.sl("smooth_sandstone"))
        put(x, y + 5, z2 + 6, "smooth_sandstone")
        for i in range(6):
            put(x, y + 6 + (5 - i) // 3, z2 + 1 + i, am.sl("brick", i % 3 < 1) if i % 3 else "bricks")
        if q == 0:
            put(x, y + 5, z2 + 3, "sea_lantern")
    porta_dupla(x1 + 19, y + 1, z2, "oak")
    # parreiras, ciprestes e piscina
    for r in range(6):
        z = z0 + 74 + r * 4
        for x in range(x0 + 8, x0 + 43):
            if (x - x0) % 5 == 0:
                box(x, y + 1, z, x, y + 2, z, "oak_fence")
            else:
                put(x, y + 2, z, "oak_leaves[distance=1,persistent=true,waterlogged=false]" if x % 3 else "flowering_azalea_leaves[distance=1,persistent=true,waterlogged=false]"); put(x, y + 1, z, "oak_leaves[distance=1,persistent=true,waterlogged=false]" if x % 2 else "purple_wool" if x % 4 == 0 else "air")
            put(x, y, z, "coarse_dirt")
    piscina(x0 + 62, z0 + 76, x0 + 86, z0 + 86, y, "smooth_sandstone")
    def cipreste(x, yy, z):
        for h in range(13):
            r = 0 if h > 11 or h == 0 else 1
            for a in range(-r, r + 1):
                for b in range(-r, r + 1):
                    if abs(a) + abs(b) <= (1 if h in (1, 10, 11) else 2):
                        put(x + a, yy + h, z + b, "spruce_log[axis=y]" if a == b == 0 and h < 11 else "spruce_leaves[distance=1,persistent=true,waterlogged=false]")
    jardim(x0, z0, y, ["smooth_sandstone", "polished_granite", "cut_sandstone"], [cipreste], (x1, z1, x2 + 10, z2), 24)


# ------------------------------------------------------------------ 7. praia
def praia(x0, z0, y):
    x1, z1, x2, z2 = c = centro(x0, z0)
    for x in range(x0 + 3, x0 + L - 3):                                     # areal
        for z in range(z0 + 3, z0 + L - 3):
            d = math.hypot((x - x0 - 50) / 46, (z - z0 - 52) / 44) + .04 * math.sin(x * .3) + .04 * math.cos(z * .27)
            if d < 1:
                put(x, y - 1, z, "sandstone"); put(x, y, z, "sand")
    Y = y + 4
    for x in range(x1, x2 + 1, 6):
        for z in list(range(z1, z2 + 1, 6)) + [z2 + 7]:
            box(x, y + 1, z, x, Y - 1, z, "stripped_jungle_log[axis=y]")
    box(x1 - 3, Y, z1 - 2, x2 + 3, Y, z2 + 8, "bamboo_planks")
    for x in range(x1, x2 + 1, 4):
        for z in range(z1, z2 + 9, 4):
            if (x + z) % 3 == 0:
                put(x, Y, z, "sea_lantern")
    for x in range(x1 - 3, x2 + 4):
        for z in range(z1 - 2, z2 + 9):
            if (x in (x1 - 3, x2 + 3) or z in (z1 - 2, z2 + 8)) and not (z == z2 + 8 and x1 + 17 <= x <= x1 + 22):
                put(x, Y + 1, z, "bamboo_fence")
    fachada(x1, z1, x2, z2, Y, 9, lambda i, h, n, l: "stripped_bamboo_block[axis=y]" if i % 6 == 0 or i == n else "bamboo_mosaic" if h in (5,) else "light_blue_stained_glass" if i % 6 in (2, 3, 4) and (h - 1) % 5 + 1 in (2, 3) else "bamboo_planks")
    interior(x1, z1, x2, z2, Y, plano(("aquario", "AQUÁRIO", "academia", "ACADEMIA"), "dormitorio6"), 4, "bamboo_planks", "bamboo_planks")
    quatro_aguas(x1 - 4, z1 - 4, x2 + 4, z2 + 4, Y + 10, "bamboo", "hay_block[axis=x]", (1, 1, 1, 1), "stripped_jungle_log[axis=y]")
    for i in range(4):                                                      # escada da frente
        box(x1 + 17, y + 1, z2 + 9 + i, x1 + 22, Y - i, z2 + 9 + i, "bamboo_planks"); box(x1 + 17, Y - i, z2 + 9 + i, x1 + 22, Y - i, z2 + 9 + i, am.st("bamboo", "north"))
    porta_dupla(x1 + 19, Y + 1, z2, "bamboo")
    piscina(x0 + 62, z0 + 78, x0 + 88, z0 + 88, y, "smooth_quartz")
    for i in range(4):                                                      # espreguiçadeiras e guarda-sóis
        x = x0 + 12 + i * 8
        put(x, y + 1, z0 + 82, am.st("quartz", "north")); put(x, y + 1, z0 + 83, am.sl("quartz", False)); box(x + 2, y + 1, z0 + 82, x + 2, y + 3, z0 + 82, "bamboo_fence")
        for a in range(-2, 3):
            for b in range(-2, 3):
                if abs(a) + abs(b) < 4:
                    put(x + 2 + a, y + 4, z0 + 82 + b, ("red", "yellow", "lime", "light_blue")[i] + "_wool" if (a + b) % 2 else "white_wool")
    postas = 0
    for _ in range(300):
        x, z = x0 + rng.randint(9, 90), z0 + rng.randint(9, 90)
        if postas < 15 and not (x1 - 10 < x < x2 + 10 and z1 - 10 < z < z2 + 18) and all(livre(x + a, y + h, z + b) for a in range(-3, 4) for b in range(-3, 4) for h in (1, 9)) and "water" not in get(x, y, z) and abs(x - x0 - 50) > 5 and abs(z - z0 - 50) > 5:
            nt.palmeira(x, y + 1, z, 9 + postas % 4); postas += 1
    m = x0 + L // 2
    box(m - 1, y, z2 + 13, m + 1, y, z0 + L - 1, "bamboo_planks"); box(x0, y, z0 + 49, x1 - 4, y, z0 + 51, "bamboo_planks"); box(x2 + 4, y, z0 + 49, x0 + L - 1, y, z0 + 51, "bamboo_planks"); box(m - 1, y, z0, m + 1, y, z1 - 3, "bamboo_planks")


# ------------------------------------------------------------------ 8. colonial
def colonial(x0, z0, y):
    x1, z1, x2, z2 = c = centro(x0, z0)
    def par(i, h, n, l):
        hh, q = (h - 1) % 5 + 1, i % 6
        if i in (0, n) or h in (5, 10):
            return "yellow_concrete"
        if h == 1:
            return "granite"
        if q in (2, 3, 4) and hh in (2, 3, 4):
            return "glass" if q == 3 and hh < 4 else "blue_concrete"
        return "white_concrete"
    fachada(x1, z1, x2, z2, y, 10, par)
    interior(x1, z1, x2, z2, y, plano(("gourmet", "VARANDA|GOURMET", "musica", "SALA DE|MÚSICA"), "dormitorio3"), 4, "white_concrete", "jungle_planks")
    quatro_aguas(x1 - 7, z1 - 3, x2 + 7, z2 + 7, y + 11, "acacia", "acacia_planks", (2, 2, 2, 1, 1), "terracotta")
    # varandas nos dois andares
    for yy in (y, y + 5):
        box(x1 - 5, yy, z2 + 1, x2 + 5, yy, z2 + 5, "jungle_planks" if yy > y else "polished_granite")
        box(x1 - 5, yy, z1, x1 - 1, yy, z2, "jungle_planks" if yy > y else "polished_granite"); box(x2 + 1, yy, z1, x2 + 5, yy, z2, "jungle_planks" if yy > y else "polished_granite")
        for x in range(x1 - 5, x2 + 6):
            if yy > y or not x1 + 17 <= x <= x1 + 22:
                put(x, yy + 1, z2 + 5, "birch_fence")
        for z in range(z1, z2 + 6):
            put(x1 - 5, yy + 1, z, "birch_fence"); put(x2 + 5, yy + 1, z, "birch_fence")
        for x in (x1 - 5, x2 + 5):
            box(x, yy + 1, z1, x, yy + 5 - (0 if yy == y else 0), z1, "white_concrete")
        for x in range(x1 - 5, x2 + 6, 7):
            box(x, yy + 1, z2 + 5, x, yy + 4 + (1 if yy > y else 0), z2 + 5, "white_concrete")
            put(x + 3, yy, z2 + 3, "sea_lantern")
    m = x1 + 19
    box(m, y + 6, z2, m + 1, y + 7, z2, "air"); am.porta(m, y + 6, z2, "warped", "north", "left"); am.porta(m + 1, y + 6, z2, "warped", "north", "right")
    porta_dupla(m, y + 1, z2, "warped")
    # chafariz, bancos e pomar
    cx, cz = x0 + 50, z0 + 84
    for a in range(-6, 7):
        for b in range(-6, 7):
            d = math.hypot(a, b)
            if d <= 6.4:
                put(cx + a, y, cz + b, "polished_granite"); put(cx + a, y + 1, cz + b, "smooth_quartz" if d > 5.3 else "water" if d > 1 else "blue_concrete")
    put(cx, y + 2, cz, "yellow_concrete"); put(cx, y + 3, cz, "sea_lantern")
    for x in (x0 + 38, x0 + 62):
        nt.banco(x, y + 1, cz, "south")
    jardim(x0, z0, y, ["granite", "polished_granite", "red_sandstone"], [nt.palmeira, lambda a, b, d: nt.carvalho(a, b, d, 8), lambda a, b, d: nt.carvalho(a, b, d, 8, "mangrove_log", ["flowering_azalea_leaves[distance=1,persistent=true,waterlogged=false]"])], (x1 - 5, z1, x2 + 5, z2), 18)


# ------------------------------------------------------------------ 9. toca
def toca(x0, z0, y):
    x1, z1, x2, z2 = c = centro(x0, z0)
    cx, cz = (x1 + x2) / 2, (z1 + z2) / 2
    # colina em cima da casa, com a frente cortada
    for x in range(x0 + 4, x0 + L - 4):
        for z in range(z0 + 6, z2 + 1):
            d = math.hypot((x - cx) / 44, (z - cz - 3) / 32)
            h = 15 * max(0, 1 - d ** 2.4) + 1.2 * math.sin(x * .17) * math.cos(z * .2) * (d < .9)
            h = int(h)
            if z > z2 - 1 and h < 1 or h < 1:
                continue
            box(x, y, z, x, y + h - 1, z, "dirt"); put(x, y + h, z, "grass_block[snowy=false]")
            if rng.random() < .22:
                nt.folhagem_no_chao(x, y + h + 1, z)
    salas = [([(10, "cozinha", "COZINHA"), (10, "distribuicao", "DESPENSA"), (9, "banheiro", "BANHEIRO"), (9, "suite", "SUÍTE")], [(14, "estar", "SALA DA|LAREIRA"), (9, "recepcao", "ENTRADA"), (15, "biblioteca", "BIBLIOTECA")]),]
    interior(x1, z1, x2, z2, y, salas, 4, "stripped_spruce_wood[axis=y]", "spruce_planks")
    # frente de madeira com janelas e porta redondas
    for x in range(x0 + 6, x0 + L - 6):
        for h in range(1, 13):
            if get(x, y + h, z2) != "minecraft:air":
                put(x, y + h, z2, "stripped_oak_wood[axis=y]" if h > 1 and x1 <= x <= x2 else rng.choice(("mossy_cobblestone", "cobblestone", "moss_block")))
    for wx, r in ((x1 + 7, 2.3), (x1 + 32, 2.3), (x1 + 19.5, 3.4)):
        for x in range(int(wx - 5), int(wx + 6)):
            for h in range(1, 9):
                d = math.hypot(x - wx, h - 3)
                if d <= r + 1.2:
                    if d > r:
                        put(x, y + h, z2, "stripped_dark_oak_log[axis=z]")
                    elif r < 3:
                        put(x, y + h, z2, "yellow_stained_glass"); put(x, y + h, z2 - 1, "air") if h < 5 else None
                    else:
                        put(x, y + h, z2, "green_concrete" if h > 1 or True else "")
    porta_dupla(x1 + 19, y + 1, z2, "mangrove")
    put(x1 + 21, y + 2, z2, "gold_block")
    for wx, wz, h in ((x1 + 6, z1 + 6, 22), (x2 - 5, z1 + 7, 20)):
        box(wx, y + 6, wz, wx + 1, y + h - 1, wz + 1, "bricks"); chamine(wx, wz, y + h - 2, y + h)
    # cogumelos gigantes, horta e riacho
    def cogu(x, yy, z, alt=7):
        for h in range(alt):
            put(x, yy + h, z, "mushroom_stem"); 
        for h, r in ((alt - 2, 4), (alt - 1, 4), (alt, 3), (alt + 1, 2)):
            for a in range(-r, r + 1):
                for b in range(-r, r + 1):
                    d = math.hypot(a, b)
                    if d <= r + .3 and (d > r - 1.2 or h >= alt):
                        put(x + a, yy + h, z + b, "white_wool" if (a * 3 + b * 5 + h) % 11 == 0 else "red_mushroom_block")
        put(x, yy + alt - 1, z, "shroomlight")
    for i, (a, b) in enumerate(((14, 74), (26, 88), (84, 72), (74, 88), (90, 88), (10, 90))):
        cogu(x0 + a, y + 1, z0 + b, 6 + i % 3 * 2)
    lago_jardim(x0 + 32, z0 + 76, y, 8, 5)
    for i in range(4):
        box(x0 + 60 + i * 4, y, z0 + 72, x0 + 61 + i * 4, y, z0 + 80, "farmland[moisture=7]"); box(x0 + 62 + i * 4, y, z0 + 72, x0 + 62 + i * 4, y, z0 + 80, "water"); box(x0 + 63 + i * 4, y, z0 + 72, x0 + 63 + i * 4, y, z0 + 80, "coarse_dirt")
        for z in range(z0 + 72, z0 + 81):
            for w in (0, 1):
                put(x0 + 60 + i * 4 + w, y + 1, z, ("carrots[age=7]", "potatoes[age=7]", "wheat[age=7]", "beetroots[age=3]")[i])
    box(x0 + 59, y, z0 + 71, x0 + 76, y, z0 + 71, "coarse_dirt"); box(x0 + 59, y, z0 + 81, x0 + 76, y, z0 + 81, "coarse_dirt"); box(x0 + 59, y, z0 + 71, x0 + 59, y, z0 + 81, "coarse_dirt")
    jardim(x0, z0, y, ["dirt_path", "gravel", "moss_block"], [lambda a, b, d: nt.carvalho(a, b, d, 7), nt.arbusto], c, 12)


FEITAS = {"Ipê": japonesa, "Cedro": chale, "Jacarandá": gotica, "Angico": arvore, "Jatobá": medieval, "Peroba": toscana, "Aroeira": praia, "Pau-Brasil": colonial, "Araucária": toca}


def fazer(m, ctx, so=None):
    for i, (nome, fn) in enumerate(FEITAS.items()):
        if so and nome not in so:
            continue
        rng.seed(700 + i)
        x0, z0, y = t.TERRENOS[nome]
        fn(x0, z0, y)
        x, z = x0 + L // 2 + 4, z0 + L - 3
        put(x, y, z, "stone_bricks"); box(x, y + 1, z, x, y + 2, z, "stone_bricks"); put(x, y + 3, z, am.LAN); put(x, y + 2, z, f"{vila.CORES[nome]}_concrete")
        put(x, y + 2, z + 1, "air"); placa(x, y + 2, z + 1, "south", ["CASA " + nome.upper()] + ESTILO[nome].split(" ", 1), cor="yellow")
        ctx["pontos"][f"Casa {nome} ({ESTILO[nome]})"] = (x0 + L // 2, y + 1, z0 + 64)
        ctx["plantas"][f"Casa {nome}"] = (x0, z0, x0 + L - 1, z0 + L - 1, [("Térreo", y)])
