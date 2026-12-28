"""Metrô da Viverde: três linhas de mão dupla, sem desvios. Quem viaja escolhe o destino no painel; o carrinho nasce na
plataforma, para sozinho na estação certa, faz a baldeação na Central e some quando fica vazio."""
import math

import ambientes as am
import logica as lg
import natureza as nt
import nucleo as k
import terreno as t
import vila
from nucleo import MAR, box, get, livre, placa, put, rng
from uniao import letras

F = 48                                     # piso da linha azul
ANEL = (302, 556, 722, 925)
VERDE = [(534, 48, 917), (534, 48, 600), (534, 56, 584), (534, 56, 552), (534, 87, 428), (534, 87, 258)]
VERM = [(528, 48, 941), (1010, 48, 941), (1010, 48, 800), (1042, 48, 800), (1090, 72, 800), (1108, 72, 800)]
est = {}                                   # código -> dados
trilho = {}                                # (x, y, z) -> forma


def caminho(pts):
    """Expande os cantos em células; a altura sobe distribuída ao longo do trecho."""
    out = []
    for (x1, y1, z1), (x2, y2, z2) in zip(pts, pts[1:]):
        n = abs(x2 - x1) + abs(z2 - z1)
        sx, sz = (x2 > x1) - (x2 < x1), (z2 > z1) - (z2 < z1)
        for i in range(n):
            out.append((x1 + sx * i, y1 + round((y2 - y1) * i / n), z1 + sz * i, sx, sz))
    x, y, z = pts[-1]
    out.append((x, y, z, out[-1][3], out[-1][4]))
    return out


def paralela(pts, d, fechado=False):
    """Desloca a linha d blocos para a direita do sentido de marcha."""
    dirs = []
    for a, b in zip(pts, pts[1:]):
        dirs.append(((b[0] > a[0]) - (b[0] < a[0]), (b[2] > a[2]) - (b[2] < a[2])))
    out = []
    n = len(pts)
    for i, (x, y, z) in enumerate(pts):
        d1 = dirs[i - 1] if i else (dirs[-1] if fechado else dirs[0])
        d2 = dirs[i] if i < n - 1 else (dirs[0] if fechado else dirs[-1])
        ds = {d1, d2}
        ox = sum(-e[1] for e in ds) * d
        oz = sum(e[0] for e in ds) * d
        out.append((x + ox, y, z + oz))
    return out


def tunel(m, cels, cor):
    """Escava ou constrói o tubo de 9 de largura conforme o lugar: rocha, água ou ar livre."""
    H = m["H"]
    for i, (x, y, z, sx, sz) in enumerate(cels):
        lat = (0, 1) if sx else (1, 0)
        for w in range(-5, 6):
            px, pz = x + lat[0] * w, z + lat[1] * w
            chao = H[px, pz]
            dentro = abs(w) <= 4
            for h in range(-1, 7):
                yy = y + h
                borda = h in (-1, 0, 6) or abs(w) == 5
                agua = chao < yy <= MAR
                ar = yy > max(chao, MAR)
                if not borda:
                    put(px, yy, pz, "air"); continue
                if h == 0 and dentro:
                    put(px, yy, pz, "polished_andesite" if abs(w) != 2 else "stone_bricks"); continue
                if h <= 0:
                    if get(px, yy, pz) == "minecraft:air" or agua or h == 0:
                        put(px, yy, pz, "stone_bricks")
                    continue
                if ar:
                    if h == 1 and abs(w) == 5:
                        put(px, yy, pz, "stone_brick_wall" if i % 12 else "stone_bricks")
                        if i % 12 == 0:
                            put(px, yy + 1, pz, "lantern[hanging=false]")
                    elif "air" not in get(px, yy, pz) and "lantern" not in get(px, yy, pz) and yy > chao:
                        put(px, yy, pz, "air")
                    continue
                if agua:
                    put(px, yy, pz, "glass" if i % 10 else f"{cor}_stained_glass" if h != 6 else "sea_lantern")
                    continue
                put(px, yy, pz, ("stripped_dark_oak_log[axis=y]" if i % 10 == 0 else "stone_bricks" if h < 3 or h == 6 else ("mossy_cobblestone", "stone", "andesite", "stone")[(x * 3 + z * 5 + yy) % 4]))
                if h == 6 and i % 8 == 4 and abs(w) in (0, 4):
                    put(px, yy, pz, "sea_lantern")
            if chao < y - 1 and i % 14 == 7 and abs(w) in (3, 4):                  # pilares do viaduto e do fundo do mar
                for yy in range(y - 2, chao - 1, -1):
                    put(px, yy, pz, "stone_bricks")
            if y + 7 > chao and 0 <= px < k.NX:
                vila.ocupado[px, pz] = True
        if i % 40 == 20 and H[x, z] > y + 8:                                       # nichos de caverna decorada
            for s in (-1, 1):
                for a in range(-3, 4):
                    for q in range(1, 5):
                        for e in range(5, 8):
                            if abs(a) + q * .6 + (e - 5) < 5:
                                p = (x + lat[0] * s * e + (a if sx else 0), y + q, z + lat[1] * s * e + (a if sz else 0))
                                put(*p, "air")
                    p = (x + lat[0] * s * 6 + (a if sx else 0), y + 1, z + lat[1] * s * 6 + (a if sz else 0))
                    if livre(*p) and k.cheio(get(p[0], p[1] - 1, p[2])):
                        put(p[0], p[1] - 1, p[2], "moss_block"); put(*p, rng.choice(("amethyst_block", "azalea", "moss_carpet", "flowering_azalea", "sea_lantern")))


def via(cels, fechado=False):
    """Assenta os trilhos: trilho impulsor com bloco de redstone embaixo a cada 5 (a cada 3 na subida)."""
    n = len(cels)
    nome = {(1, 0): "east", (-1, 0): "west", (0, 1): "south", (0, -1): "north"}
    for i, (x, y, z, *_r) in enumerate(cels):
        a = cels[i - 1] if i or fechado else None
        b = cels[(i + 1) % n] if i < n - 1 or fechado else None
        viz = [(q[0] - x, q[2] - z, q[1] - y) for q in (a, b) if q]
        sobe = [v for v in viz if v[2] == 1]
        ds = sorted(nome[v[:2]] for v in viz)
        reto = len(ds) == 1 or set(ds) in ({"east", "west"}, {"north", "south"})
        if sobe:
            f = "ascending_" + nome[sobe[0][:2]]
        elif reto:
            f = "east_west" if ds[0] in ("east", "west") else "north_south"
        else:
            f = ("north_" if "north" in ds else "south_") + ("east" if "east" in ds else "west")
        subida = any(cels[(i + e) % n][1] != y for e in range(-3, 4) if fechado or 0 <= i + e < n)
        trilho[(x, y + 1, z)] = f
        if reto and (i % (3 if subida else 5) == 0 or i < 3 or i > n - 4) or (reto and (x, z) in partidas):
            put(x, y, z, "redstone_block"); put(x, y + 1, z, f"powered_rail[powered=true,shape={f},waterlogged=false]")
        else:
            if k.base(get(x, y, z)) in ("air", "redstone_block"):
                put(x, y, z, "stone_bricks")
            put(x, y + 1, z, f"rail[shape={f},waterlogged=false]")


partidas = set()


def estacao(cod, nome, linha, cor, paradas, painel_em, facing):
    est[cod] = dict(nome=nome, linha=linha, cor=cor, paradas=paradas, painel=painel_em, facing=facing)
    for p in paradas:
        for d in range(-2, 3):
            partidas.add((p[0] + d, p[2])); partidas.add((p[0], p[2] + d))


def sala(x1, z1, x2, z2, y, alt, cor, parede="white_concrete"):
    for x in range(x1 - 1, x2 + 2):
        for z in range(z1 - 1, z2 + 2):
            bd = x in (x1 - 1, x2 + 1) or z in (z1 - 1, z2 + 1)
            if bd:
                for yy in range(y, y + alt + 2):
                    if (x, yy, z) not in aberto:
                        put(x, yy, z, parede if yy not in (y + 3,) else f"{cor}_concrete")
            else:
                box(x, y + 1, z, x, y + alt, z, "air"); put(x, y - 1, z, "stone_bricks"); put(x, y, z, "polished_andesite" if (x + z) % 6 else f"{cor}_concrete")
                put(x, y + alt + 1, z, "sea_lantern" if x % 5 == 2 and z % 5 == 2 else "smooth_quartz")


aberto = set()


def boca(cels_todas, y1=0):
    """Marca as células por onde os trilhos atravessam paredes."""
    for x, y, z, sx, sz in cels_todas:
        for w in range(-4, 5):
            for h in range(1, 6):
                aberto.add((x + (w if sz else 0), y + h, z + (w if sx else 0)))


def quiosque(m, x, z, face, y0, nome, cor):
    """Par de elevadores da plataforma à superfície, com abrigo de vidro."""
    H = m["H"]
    ys = int(H[x + 3, z + 3 * face])
    for dx in range(-3, 10):
        for dz in range(-3, 6):
            px, pz = x + dx, z + dz * face
            if m["lotes"][px, pz]:
                continue
            box(px, ys - 2, pz, px, ys, pz, "stone_bricks"); put(px, ys, pz, "polished_andesite"); box(px, ys + 1, pz, px, ys + 7, pz, "air")
            H[px, pz] = ys
            vila.ocupado[px, pz] = True
            put(px, ys + 6, pz, "dark_oak_slab[type=bottom,waterlogged=false]" if dx in (-3, 9) or dz in (-3, 5) else "dark_oak_planks")
            if dx in (-3, 9) and dz in (-3, 5) or (dz == -3 and dx in (-3, 3, 9)):
                box(px, ys + 1, pz, px, ys + 5, pz, "stripped_dark_oak_log[axis=y]")
            elif dz == -3:
                box(px, ys + 1, pz, px, ys + 5, pz, "glass")
    for i, d in ((0, False), (6, True)):
        am.elevador(x + i, z, y0 + 1, ys + 3, [y0 + 1, ys + 1], desce=d, face=face)
    put(x + 3, ys + 6, z + 2 * face, "sea_lantern")
    f = "south" if face > 0 else "north"
    put(x + 3, ys + 3, z - face, f"{cor}_concrete"); box(x + 3, ys + 1, z - face, x + 3, ys + 2, z - face, "dark_oak_planks")
    placa(x + 3, ys + 3, z, f, ["ESTAÇÃO"] + nome[:3], cor="yellow")
    placa(x + 3, ys + 2, z, f, ["porta esquerda", "sobe, porta", "direita desce"])
    return ys


def fazer(m, ctx):
    rng.seed(66)
    x1, z1, x2, z2 = ANEL
    azul = [(x1, F, z1), (x2, F, z1), (x2, F, z2), (x1, F, z2), (x1, F, z1)]        # sentido horário
    ca = caminho(azul)[:-1]
    cv, cr = caminho(VERDE), caminho(VERM)
    tunel(m, ca, "blue"); tunel(m, cv, "lime"); tunel(m, cr, "red")
    for q in (ca, cv, cr):
        boca(q)
    # cantos do anel ficam abertos
    for x, z in ((x1, z1), (x2, z1), (x2, z2), (x1, z2)):
        box(x - 4, F + 1, z - 4, x + 4, F + 5, z + 4, "air"); box(x - 4, F, z - 4, x + 4, F, z + 4, "polished_andesite")
    vias = {"A": caminho(paralela(azul, 2, True))[:-1], "B": caminho(paralela(azul[::-1], 2, True))[:-1]}
    ida, volta = caminho(paralela(VERDE, 2)), caminho(paralela(VERDE, -2))
    vias["VI"], vias["VV"] = ida, volta
    vias["RI"], vias["RV"] = caminho(paralela(VERM, 2)), caminho(paralela(VERM, -2))
    central(m, ctx)
    # estações dos terrenos, do lado de fora do anel (o lado do terreno)
    lotes = list(t.TERRENOS.items())
    for i, (nome, (x, z, h)) in enumerate(lotes):
        cor = vila.CORES[nome]
        nm = nome.split(" ")
        cod = i + 1
        if x < 300 or x > 700:
            zc = z + t.LADO // 2
            o = x < 300
            px1, px2 = (x1 - 9, x1 - 5) if o else (x2 + 5, x2 + 9)
            zc = max(zc, z1 + 14); zc = min(zc, z2 - 16)
            sala(px1, zc - 9, px2, zc + 9, F, 5, cor)
            xp = x1 - 5 if o else x2 + 5
            box(xp, F + 1, zc - 8, xp, F + 5, zc + 8, "air"); box(xp + (1 if o else -1), F + 1, zc - 8, xp + (1 if o else -1), F + 5, zc + 8, "air")
            box(xp, F, zc - 8, xp, F, zc + 8, "yellow_concrete")
            quiosque(m, px1 + 0 if o else px1 + 0, zc - 8, 1, F, nm, cor) if False else None
            par = [(x1 - 2 if o else x2 + 2, F + 1, zc), (x1 + 2 if o else x2 - 2, F + 1, zc)]
            pa = (px1 if o else px2, F + 2, zc)
            estacao(cod, nome, "azul", cor, par, pa, "east" if o else "west")
            elev_lateral(m, (px1 + px2) // 2, zc, o, nm, cor)
        else:
            xc = x + t.LADO // 2
            sala(xc - 11, z1 - 9, xc + 11, z1 - 5, F, 5, cor)
            box(xc - 10, F + 1, z1 - 5, xc + 10, F + 5, z1 - 4, "air"); box(xc - 10, F, z1 - 5, xc + 10, F, z1 - 5, "yellow_concrete")
            estacao(cod, nome, "azul", cor, [(xc, F + 1, z1 - 2), (xc, F + 1, z1 + 2)], (xc, F + 2, z1 - 9), "south")
            quiosque(m, xc + 3 if x > 500 else xc - 9, z1 - 8, 1, F, nm, cor)
        ctx["pontos"][f"Estação {nome}"] = est[cod]["paradas"][0]
    # reservadas
    for xr in (392, 632):
        sala(xr - 9, z2 + 5, xr + 9, z2 + 9, F, 5, "gray")
        box(xr - 8, F + 1, z2 + 4, xr + 8, F + 5, z2 + 5, "air"); box(xr - 8, F + 1, z2 + 5, xr + 8, F + 1, z2 + 5, "stone_brick_wall")
        placa(xr, F + 3, z2 + 9, "north", ["ESTAÇÃO", "RESERVADA", "para expansão"], cor="yellow")
        ctx["pontos"][f"Estação reservada {'oeste' if xr < 500 else 'leste'}"] = (xr, F + 1, z2 + 7)
    uniao_est(m, ctx)
    arena_est(m, ctx)
    for v, c in vias.items():
        via(c, v in ("A", "B"))
    ctx["vias"] = vias
    for cod, e in est.items():
        painel(cod, e)
        sinal(e)
    logica(vias)


def elev_lateral(m, x, zc, oeste, nm, cor):
    """Dois elevadores nas pontas da plataforma, saindo num abrigo na superfície."""
    H = m["H"]
    ys = int(np_med(H[x - 1:x + 2, zc - 8:zc + 9]))
    for z in range(zc - 10, zc + 11):
        for px in range(x - 3, x + 4):
            if m["lotes"][px, z] or "brick" in get(px, H[px, z] + 1, z):
                continue
            box(px, ys - 2, z, px, ys, z, "stone_bricks"); put(px, ys, z, "polished_andesite"); box(px, ys + 1, z, px, ys + 7, z, "air")
            H[px, z] = ys; vila.ocupado[px, z] = True
            if abs(px - x) <= 2:
                put(px, ys + 6, z, "dark_oak_planks" if abs(z - zc) < 10 and abs(px - x) < 2 else "dark_oak_slab[type=bottom,waterlogged=false]")
                if abs(px - x) == 2 and (z - zc) % 5 == 0:
                    box(px, ys + 1, z, px, ys + 5, z, "stripped_dark_oak_log[axis=y]")
    am.elevador(x, zc - 7, F + 1, ys + 3, [F + 1, ys + 1], desce=False, face=1)
    am.elevador(x, zc + 7, F + 1, ys + 3, [F + 1, ys + 1], desce=True, face=-1)
    put(x, ys + 6, zc, "sea_lantern")
    box(x, ys + 1, zc, x, ys + 2, zc, "dark_oak_planks"); put(x, ys + 3, zc, f"{cor}_concrete")
    for f in ("east", "west"):
        dx = k.DIRS[f][0]
        placa(x + dx, ys + 2, zc, f, ["ESTAÇÃO"] + nm[:3], cor="yellow")


def np_med(a):
    import numpy as np
    return np.median(a)


def central(m, ctx):
    """Estação Central monumental, embaixo da praça."""
    xa, xb, za, zb = 480, 544, 915, 958
    y = F
    for x in range(xa - 1, xb + 2):
        for z in range(za - 1, zb + 2):
            bd = x in (xa - 1, xb + 1) or z in (za - 1, zb + 1)
            for yy in range(y - 1, y + 14):
                if bd and yy > y:
                    if (x, yy, z) not in aberto:
                        put(x, yy, z, "stripped_dark_oak_log[axis=y]" if (x + z) % 8 == 0 else "white_concrete" if yy < y + 10 else "smooth_quartz")
                elif yy <= y:
                    put(x, yy, z, "polished_andesite" if (x // 3 + z // 3) % 2 else "smooth_quartz")
                elif yy == y + 13:
                    put(x, yy, z, "smooth_quartz" if not (x % 6 == 2 and z % 6 == 2) else "sea_lantern")
                else:
                    put(x, yy, z, "air")
            if not bd:                                                     # teto em abóbada
                h = 12 - int(5 * abs((x - 512) / 33) ** 3)
                for yy in range(y + h, y + 13):
                    put(x, yy, z, "white_concrete" if x % 8 else "sea_lantern" if yy == y + h and z % 5 == 0 else "stripped_dark_oak_log[axis=z]")
    for x in range(xa + 6, xb, 13):
        for z in (932, 948):
            box(x, y + 1, z, x + 1, y + 11, z + 1, "quartz_pillar[axis=y]"); box(x - 1, y + 1, z - 1, x + 2, y + 1, z + 2, "smooth_quartz")
            put(x, y + 1, z, "smooth_quartz")
    # escadarias para a superfície
    for s, xs in ((1, xa - 1), (-1, xb + 1)):
        for i in range(0, 17):
            for z in range(950, 955):
                x = xs - s * i
                yy = y + i
                H = 64
                box(x, yy + 1, z, x, max(yy + 5, 64 + 5 if i > 11 else yy + 5), z, "air")
                put(x, yy, z, am.st("polished_andesite", "west" if s > 0 else "east") if 0 < i else "polished_andesite"); put(x, yy - 1, z, "stone_bricks")
            for z in (949, 955):
                box(xs - s * i, y + i - 1, z, xs - s * i, min(y + i + 6, 64), z, "stone_bricks")
                put(xs - s * i, 65, z, "stone_brick_wall")
            if i % 5 == 2 and y + i + 6 < 64:
                box(xs - s * i, y + i + 6, 950, xs - s * i, y + i + 6, 954, "sea_lantern")
            elif y + i + 6 < 64:
                box(xs - s * i, y + i + 6, 950, xs - s * i, y + i + 6, 954, "stone_bricks")
        xt = xs - s * 17
        for x in range(min(xt, xt - s * 6), max(xt, xt - s * 6) + 1):
            for z in range(948, 957):
                put(x, 64, z, "polished_andesite"); box(x, 65, z, x, 72, z, "air"); m["H"][x, z] = 64; vila.ocupado[x, z] = True
        for x in range(min(xs, xt), max(xs, xt) + 1):
            for z in range(947, 958):
                vila.ocupado[x, z] = True
        placa_x = xt - s * 1
        for z in (949, 955):
            box(placa_x, 65, z, placa_x, 69, z, "stripped_dark_oak_log[axis=y]")
        box(placa_x, 70, 949, placa_x, 71, 955, "dark_oak_planks"); put(placa_x, 70, 952, "sea_lantern")
        placa(placa_x - s, 71, 952, "west" if s > 0 else "east", ["ESTAÇÃO", "CENTRAL"], cor="yellow")
        vila.trilha(m, [(xt - s * 6, 952), (xt - s * 12, 936), (512 - s * 34, 912)], 2)
    letras(512, y + 5, zb, "CENTRAL", "black_concrete", sul=False)
    estacao(11, "Estação Central", "azul", "blue", [(500, F + 1, 927), (500, F + 1, 923)], (512, F + 2, 934), "north")
    est[11]["verde"] = (536, F + 1, 914 + 2)
    est[11]["vermelha"] = (531, F + 1, 943)
    box(505, y + 1, 935, 519, y + 4, 935, "polished_deepslate"); box(505, y + 5, 935, 519, y + 5, 935, "sea_lantern")
    ctx["pontos"]["Estação Central"] = (512, F + 1, 945)
    ctx["plantas"]["Estação Central"] = (460, 908, 564, 962, [("Plataformas", F)])
    # mapa das linhas na parede sul
    for i, (tx, c) in enumerate((("LINHA AZUL|volta da vila|dez terrenos", "blue"), ("LINHA VERDE|Central - Base|da União", "lime"), ("LINHA VERMELHA|Central - Arena|pelo fundo do mar", "red"))):
        x = 492 + i * 20
        box(x - 2, y + 2, zb, x + 2, y + 4, zb, "black_concrete"); put(x, y + 3, zb, f"{c}_concrete"); placa(x + 1, y + 3, zb - 0, "north", ["x"]) if False else None
        put(x, y + 2, zb + 1, "black_concrete"); placa(x - 1, y + 3, zb, "north", tx.split("|"), cor="yellow") if False else None
        for q in range(-2, 3):
            put(x + q, y + 4, zb + 1, f"{c}_concrete")
        box(x - 2, y + 2, zb, x + 2, y + 4, zb, "air"); placa(x, y + 3, zb, "north", tx.split("|"), cor="yellow")


def uniao_est(m, ctx):
    xa, xb, s1z, y = ctx["passagem_uniao"]
    aberto.update({(x, y + h, z) for x in range(xa, xb + 1) for h in range(1, 5) for z in (248, 249, 250)})
    sala(xa - 2, 250, 546, 288, y, 8, "lime")
    for x in range(xa, xb + 1):
        box(x, y + 1, 246, x, y + 4, 250, "air"); box(x, y, 246, x, y, 250, "polished_andesite")
    box(530, y, 252, 538, y, 288, "polished_andesite"); box(529, y, 260, 529, y, 288, "yellow_concrete")
    estacao(12, "Base da União", "verde", "lime", [(536, y + 1, 262), (532, y + 1, 262)], (xa + 4, y + 2, 288), "north")
    est[12]["paradas"] = [(536, y + 1, 262), (532, y + 1, 262)]
    ctx["pontos"]["Estação Base da União"] = (524, y + 1, 270)


def arena_est(m, ctx):
    y = 72
    sala(1088, 788, 1118, 812, y, 5, "red")
    estacao(13, "Arena PvP", "vermelha", "red", [(1104, y + 1, 802), (1104, y + 1, 798)], (1108, y + 2, 812), "north")
    # escada até a esplanada: sobe para leste, saindo ao ar livre
    for i in range(0, 9):
        for z in range(807, 812):
            x = 1113 + i
            box(x, y + 1 + i, z, x, y + 5 + i if y + 5 + i < 80 and i < 4 else 86, z, "air") if i >= 3 else box(x, y + 1 + i, z, x, y + 5, z, "air")
            put(x, y + i, z, am.st("polished_andesite", "east") if i else "polished_andesite"); put(x, y + i - 1, z, "stone_bricks")
        for z in (806, 812):
            box(1113 + i, y + max(0, i - 1), z, 1113 + i, 80, z, "stone_bricks")
            if i >= 3:
                put(1113 + i, 81, z, "stone_brick_wall")
    for x in range(1122, 1140):
        for z in range(805, 814):
            if math.hypot(x - t.ARENA[0], z - t.ARENA[1]) > 92:
                put(x, 80, z, "polished_andesite"); box(x, 81, z, x, 85, z, "air")
            vila.ocupado[x, z] = True
    box(1116, 81, 806, 1116, 84, 806, "stripped_dark_oak_log[axis=y]"); box(1116, 81, 812, 1116, 84, 812, "stripped_dark_oak_log[axis=y]"); box(1116, 85, 806, 1116, 86, 812, "dark_oak_planks")
    placa(1117, 86, 809, "east", ["ESTAÇÃO", "ARENA"], cor="yellow")
    ctx["pontos"]["Estação Arena"] = (1108, y + 1, 806)


def painel(cod, e):
    """Um botão por destino; a cor da lã é a do terreno ou a da linha."""
    x, y, z = e["painel"]
    f = e["facing"]
    dx, dz = k.DIRS[f]
    ax = (1, 0) if dz else (0, 1)
    dest = [c for c in sorted(est) if c != cod]
    n = 6
    pn = lg.painel((x, y, z))
    for i, d in enumerate(dest):
        c, l = i % n, i // n
        o = c - n // 2
        px, pz = x + ax[0] * o + (0 if dz else 0), z + ax[1] * o
        yy = y - 1 + 2 * (1 - l) if l < 2 else y + 3
        for h in (yy, yy + 1):
            put(px - dx, h, pz - dz, f"{est[d]['cor']}_concrete" if h == yy else "polished_deepslate")
            put(px, h, pz, "air")
        lg.botao(pn, (px, yy, pz), f, f"trem/ir/{cod}_{d}")
        placa(px, yy + 1, pz, f, ["IR PARA"] + est[d]["nome"].split(" ")[:3], cor="yellow")
    if len(dest) > 12:
        pass


def sinal(e):
    """Sinalização de redstone: um trilho detector acende a lâmpada quando um carrinho entra na estação."""
    e["sinal"] = []
    for p in e["paradas"]:
        f = trilho.get(p)
        for s in (-7, 7):
            q = (p[0] + s, p[1], p[2]) if f == "east_west" else (p[0], p[1], p[2] + s)
            fq = trilho.get(q)
            if fq and not fq.startswith("asc") and k.base(get(*q)) in ("rail", "powered_rail"):
                put(*q, f"detector_rail[powered=false,shape={fq},waterlogged=false]"); put(q[0], q[1] - 1, q[2], "redstone_lamp[lit=false]")
                e["sinal"].append(q)


def logica(vias):
    ns = "viverde"
    L = lambda v: {(c[0], c[1] + 1, c[2]): i for i, c in enumerate(vias[v])}
    ix = {v: L(v) for v in vias}
    def saida(cod, d):
        """(posição, movimento, alvo do carrinho) para sair de cod rumo a d."""
        a, b = est[cod], est[d]
        if cod == 11 and d == 12:
            v, p, alvo = "VI", (536, F + 1, 916), 12
        elif cod == 11 and d == 13:
            v, p, alvo = "RI", (529, F + 1, 943), 13
        elif a["linha"] != "azul":
            v, p, alvo = ("VV", (532, 88, 262), 11) if cod == 12 else ("RV", (1104, 73, 798), 11)
        else:
            alvo = d if b["linha"] == "azul" else 11
            if alvo == cod:
                return None
            op = []
            for v, i in (("A", 0), ("B", 1)):
                pa, pb = a["paradas"][i], est[alvo]["paradas"][i]
                if pa not in ix[v]:
                    pa, pb = a["paradas"][1 - i], est[alvo]["paradas"][1 - i]
                op.append(((ix[v][pb] - ix[v][pa]) % len(vias[v]), v, pa))
            _, v, p = min(op)
        cels = vias[v]
        i = ix[v].get(p)
        if v in ("VV", "RV"):
            i = ix[v][p]; c = cels[i]; mov = (-c[3], -c[4])
        else:
            c = cels[i]; mov = (c[3], c[4])
        return p, mov, alvo, v
    for a in est:
        for b in est:
            if a == b:
                continue
            p, mov, alvo, v = saida(a, b)
            lg.f(f"trem/ir/{a}_{b}", [
                f"execute positioned {lg.pos(est[a]['painel'])} as @p[distance=..6] run tag @s add vv_embarca",
                f"execute unless entity @a[tag=vv_embarca] unless score #teste vv matches 1 run return 0",
                f"execute if entity @e[type=minecart,tag=vvc,x={p[0]},y={p[1]},z={p[2]},distance=..4] run tag @a remove vv_embarca",
                f"execute if entity @e[type=minecart,tag=vvc,x={p[0]},y={p[1]},z={p[2]},distance=..4] run return run title @a[x={p[0]},y={p[1]},z={p[2]},distance=..14] actionbar {{\"text\":\"Via ocupada, tente de novo em 2 segundos\",\"color\":\"red\"}}",
                f"function {ns}:trem/parte {{x:{p[0]},y:{p[1]},z:{p[2]},mx:\"{mov[0] * .6}\",mz:\"{mov[1] * .6}\",alvo:{alvo},fim:{b}}}"])
    lg.f("trem/parte", [
        '$summon minecart $(x).5 $(y).1 $(z).5 {Tags:["vvc","vv_novo"],Motion:[$(mx)d,0.0d,$(mz)d]}',
        "$scoreboard players set @e[type=minecart,tag=vv_novo] vv_dest $(alvo)", "$scoreboard players set @e[type=minecart,tag=vv_novo] vv_time $(fim)", "scoreboard players set @e[type=minecart,tag=vv_novo] vv_pontos 0",
        "execute as @a[tag=vv_embarca] run ride @s mount @e[type=minecart,tag=vv_novo,limit=1]",
        "$execute as @e[type=minecart,tag=vv_novo] run data merge entity @s {Motion:[$(mx)d,0.0d,$(mz)d]}",
        "title @a[tag=vv_embarca] actionbar {\"text\":\"Boa viagem! O carrinho para sozinho no destino\",\"color\":\"green\"}",
        "tag @a remove vv_embarca", "tag @e[type=minecart] remove vv_novo"])
    # roda só quando existe carrinho do metrô
    passo = ["scoreboard players add @s vv_pontos 1", "scoreboard players set #cheio vv 0", "execute on passengers run scoreboard players set #cheio vv 1",
             "execute if score #cheio vv matches 0 unless score #teste vv matches 1 if score @s vv_pontos matches 20.. run return run kill @s",
             "execute if score @s vv_pontos matches 6000.. run return run kill @s"]
    for c, e in est.items():
        ps = list(e["paradas"])
        if c == 11:
            ps += [(532, F + 1, 917), (529, F + 1, 939)]
        for p in ps:
            passo.append(f"execute if score @s vv_dest matches {c} if score @s vv_pontos matches 20.. if entity @s[x={p[0] + .5},y={p[1]},z={p[2] + .5},distance=..1.6] run return run function {ns}:trem/chegou")
    lg.f("trem/passo", passo)
    lg.mais("tick", ["execute as @e[type=minecart,tag=vvc] at @s run function viverde:trem/passo"])
    lg.f("trem/chegou", ["execute on passengers run tag @s add vv_embarca", "scoreboard players operation #fim vv = @s vv_time", "scoreboard players operation #est vv = @s vv_dest",
                         "execute if score #fim vv = #est vv run function viverde:trem/desce", "execute unless score #fim vv = #est vv run function viverde:trem/baldeia", "kill @s"])
    lg.f("trem/desce", [l for c, e in est.items() for l in (f"execute if score #est vv matches {c} run scoreboard players set #cheg{c} vv 1", f"execute if score #est vv matches {c} as @a[tag=vv_embarca] run function {ns}:trem/sai{c}")] + ["tag @a remove vv_embarca"])
    for c, e in est.items():
        x, y, z = e["painel"]
        dx, dz = k.DIRS[e["facing"]]
        fx, fz = (x + 2 * dx, z + 2 * dz)
        lg.f(f"trem/sai{c}", ["ride @s dismount", f"tp @s {fx + .5} {y - 1} {fz + .5}"] + lg.titulo("@s", e["nome"].upper(), "gold", "você chegou"))
    # baldeação na Central: já sai no trem da outra linha
    lg.f("trem/baldeia", ["execute as @a[tag=vv_embarca] run ride @s dismount"] + [
        f"execute if score #fim vv matches {b} run function {ns}:trem/parte {{x:{p[0]},y:{p[1]},z:{p[2]},mx:\"{mv[0] * .6}\",mz:\"{mv[1] * .6}\",alvo:{al},fim:{b}}}"
        for b in est if b != 11 for p, mv, al, v in [saida(11, b)]])
