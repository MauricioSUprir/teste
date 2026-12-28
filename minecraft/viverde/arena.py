"""Arena PvP: anfiteatro de fantasia na ilha a leste, com dez torres, costelas de cristal e cenários que trocam."""
import math

import numpy as np

import ambientes as am
import logica as lg
import natureza as nt
import nucleo as k
import terreno as t
from nucleo import box, get, livre, placa, put, rng
from uniao import letras

CX, CZ = t.ARENA
Y = t.ARENA_Y
CORES = ("red", "orange", "yellow", "lime", "green", "cyan", "light_blue", "blue", "purple", "pink")
RC, RP, RE = 44, 53, 74              # raio do campo, fim do corredor, fim das salas
H0 = 9                               # altura do 1º degrau da arquibancada
MEIO = 30                            # meia largura dos cenários (61 x 61 x 22)
CEN = ["Ruínas Antigas", "Selva Suspensa", "Fortalezas Gêmeas", "Cavernas de Cristal"]
SAL = {1: ("equipamentos", "SALA DE|EQUIPAMENTOS"), 3: ("academia", "TREINAMENTO"), 7: ("spa", "RECUPERAÇÃO"), 9: ("controle", "SALA DE|CONTROLE"), 11: ("trofeus", "SALA DE|TROFÉUS"),
       13: ("restaurante", "CANTINA"), 17: ("lounge", "CAMAROTE"), 19: ("tecnica", "BASTIDORES")}


def pol(r, a):
    return round(CX + r * math.cos(a)), round(CZ + r * math.sin(a))


def fazer(m, ctx):
    rng.seed(2028)
    R = 100
    xs = np.arange(-R, R + 1)
    A, B_ = np.meshgrid(xs, xs, indexing="ij")
    rr, an = np.hypot(A, B_), np.arctan2(B_, A)
    passo = 2 * math.pi / 20
    setor = np.floor(((an + passo / 2) % (2 * math.pi)) / passo).astype(int) % 20
    dentro_ang = ((an + passo / 2) % passo) * rr                        # distância ao início do setor
    salas = {}
    for a in range(2 * R + 1):
        for c in range(2 * R + 1):
            r = rr[a, c]
            if r > 92:
                continue
            x, z = int(A[a, c]) + CX, int(B_[a, c]) + CZ
            s = setor[a, c]
            if r <= RC + .5:
                put(x, Y, z, "smooth_sandstone" if (a * 3 + c * 5) % 7 else "sandstone")
                box(x, Y + 1, z, x, Y + 26, z, "air")
            elif r <= 47.5:
                box(x, Y, z, x, Y + H0, z, "polished_blackstone_bricks" if (a + c) % 9 else "gilded_blackstone")
                put(x, Y + H0 + 1, z, "polished_blackstone_brick_wall" if r > 46.5 else "air")
                if r < 46 and (a * 2 + c) % 13 == 0:
                    put(x, Y + 6, z, "amethyst_block")
            elif r <= RE + 4.5:
                deg = Y + H0 + min(16, int((r - 48) * .62))
                box(x, Y, z, x, Y, z, "polished_andesite")
                box(x, Y + 1, z, x, Y + 7, z, "air")
                box(x, Y + 8, z, x, deg, z, "polished_blackstone_bricks")
                prox = Y + H0 + min(16, int((r + 1 - 48) * .62))
                escada = dentro_ang[a, c] < 2.2
                f = _para_fora(an[a, c])
                if r > RE - .5:
                    box(x, deg, z, x, deg, z, "polished_andesite"); box(x, deg + 1, z, x, deg + 6, z, "air")
                elif prox > deg:
                    put(x, deg + 1, z, am.st("polished_blackstone_brick" if escada else "purpur" if s % 2 else "quartz", f))
                else:
                    put(x, deg, z, "polished_andesite" if escada else ("purpur_block" if s % 2 else "smooth_quartz"))
                if RP < r <= RP + 1 or (r > RP and dentro_ang[a, c] < 1) or r > RE + 3:
                    box(x, Y + 1, z, x, Y + 7, z, "polished_blackstone_bricks")
                elif r > RP:
                    salas.setdefault(s, []).append((x, z))
                if (a % 6 == 0 and c % 6 == 0):
                    put(x, Y + 8, z, "sea_lantern")
                if r > RE + 3.5:                                         # muralha externa em arcos
                    v = (an[a, c] % (math.pi / 30)) / (math.pi / 30)
                    box(x, deg + 1, z, x, deg + 7, z, "polished_blackstone_bricks")
                    if .25 < v < .75:
                        box(x, deg + 1, z, x, deg + 5, z, "air"); put(x, deg + 1, z, "polished_blackstone_brick_wall")
                    put(x, deg + 8, z, "purpur_block")
                    if .4 < v < .6:
                        box(x, Y + 11, z, x, Y + 18, z, "purple_stained_glass")
            elif r <= 92:
                put(x, Y, z, "polished_andesite" if (a + c) % 3 else "smooth_stone"); box(x, Y + 1, z, x, Y + 30, z, "air")
    portoes, centros = [], {}
    # portas das salas para o corredor e portões das cabines para o campo
    for s in range(20):
        a0 = s * passo
        pr = []
        for d in np.arange(RP - .6, RP + 1.7, .4):
            for w in (-1, 0, 1):
                x, z = pol(d, a0 + w / d)
                box(x, Y + 1, z, x, Y + 3, z, "air"); pr.append((x, z))
        ent = s in (5, 15)
        cel = salas[s]
        q = len(cel)
        centros[s] = pol(64, a0)
        nome = None
        if s % 2 == 0:
            i = s // 2
            am.mobiliar(cel, Y + 1, 6, "armaduras", pr, nome=f"PREPARO|{i + 1}")
            for x, z in cel:
                if (x + z) % 4 == 0 and k.base(get(x, Y, z)) == "polished_blackstone":
                    put(x, Y, z, f"{CORES[i]}_concrete")
            gate = []
            for d in np.arange(RC + .6, 48.4, .4):
                for w in np.arange(-1.6, 1.7, .4):
                    x, z = pol(d, a0 + w / d)
                    for h in range(1, 5):
                        put(x, Y + h, z, "air")
                    if 45.5 < d < 46.6:
                        gate += [(x, Y + h, z) for h in range(1, 5)]
            portoes += gate
            nome = ["CABINE DE", "PREPARO", CORES[i].upper()]
            x, z = pol(62, a0)
            box(x, Y + 1, z, x, Y + 2, z, f"{CORES[i]}_concrete"); put(x, Y + 3, z, "sea_lantern")
        elif ent:
            for x, z in cel:
                box(x, Y + 1, z, x, Y + 7, z, "air"); put(x, Y, z, "polished_andesite" if (x + z) % 3 else "purpur_block")
            for d in np.arange(RE + 2, 80, .4):
                for w in np.arange(-3, 3.1, .4):
                    x, z = pol(d, a0 + w / d)
                    box(x, Y + 1, z, x, Y + 6, z, "air")
            for w in (-6, 6):
                x, z = pol(62, a0 + w / 62)
                am._sofa(x, Y + 1, z, "purpur")
        else:
            tema, nome = SAL[s][0], SAL[s][1].split("|")
            am.mobiliar(cel, Y + 1, 6, {"spa": "banheiro", "controle": "tecnica"}.get(tema, tema), pr, nome="ARENA: " + " ".join(nome))
            if s == 9:
                ctx["arena_controle"] = (cel, a0)
        if nome:
            for w in (2.6, 3.2, -2.6, -3.2):
                x, z = pol(RP - .7, a0 + w / RP)
                ok = False
                for f, (dx, dz) in k.DIRS.items():
                    if livre(x, Y + 3, z) and k.cheio(get(x - dx, Y + 3, z - dz)):
                        placa(x, Y + 3, z, f, nome, cor="yellow"); ok = True; break
                if ok:
                    break
    portoes = sorted(set(portoes))
    for p in portoes:
        put(*p, "iron_bars")
    ctx["portoes"] = portoes
    am.salas.append(("ARENA: campo", "campo", (CX, Y + 1, CZ), int(math.pi * RC ** 2)))
    torres()
    costelas()
    esplanada(m, ctx)
    cenarios(ctx)
    jogo(ctx, centros, portoes)
    ctx["pontos"].update({"Arena PvP (entrada sul)": (CX, Y + 1, CZ + 90), "Arena: sala de controle": (*pol(58, 9 * passo)[:1], Y + 1, pol(58, 9 * passo)[1])})
    ctx["plantas"]["Arena PvP"] = (CX - 95, CZ - 95, CX + 95, CZ + 95, [("Térreo", Y)])


def _para_fora(a):
    c, s = math.cos(a), math.sin(a)
    return ("east" if c > 0 else "west") if abs(c) > abs(s) else ("south" if s > 0 else "north")


def torres():
    for i, cor in enumerate(CORES):
        a = i * math.pi / 5
        x0, z0 = pol(85, a)
        topo = Y + 48
        for dx in range(-9, 10):
            for dz in range(-9, 10):
                d = math.hypot(dx, dz)
                if d <= 7.4:
                    for y in range(Y, topo + 1):
                        put(x0 + dx, y, z0 + dz, ("purpur_pillar[axis=y]" if (math.degrees(math.atan2(dz, dx)) + 360) % 45 < 9 else "polished_blackstone_bricks") if d > 6.2 else "air")
                    put(x0 + dx, Y, z0 + dz, "polished_andesite")
                if d <= 9 and d > 6.2:
                    for y in (topo, topo + 1):
                        put(x0 + dx, y, z0 + dz, "purpur_block")
                if d <= 8.6:                                                       # telhado cônico
                    for h in range(26):
                        rr = 8.6 * (1 - h / 26) ** 1.15
                        if rr - 1.5 < d <= rr:
                            put(x0 + dx, topo + 2 + h, z0 + dz, f"{cor}_concrete" if h % 5 else "gold_block")
        put(x0, topo + 28, z0, "gold_block"); put(x0, topo + 29, z0, "lightning_rod[facing=up,powered=false,waterlogged=false]")
        am.caracol(x0 - 3, z0 - 3, [Y, Y + 8, Y + 16, Y + 25], "purpur", "purpur_block")
        for y in (Y + 25, Y + 40):                                                 # pisos
            for dx in range(-6, 7):
                for dz in range(-6, 7):
                    if math.hypot(dx, dz) <= 6.2 and (abs(dx - .0) > 3 or abs(dz) > 3 or y > Y + 30):
                        put(x0 + dx, y, z0 + dz, "polished_andesite")
        put(x0 + 5, Y + 32, z0, "sea_lantern"); put(x0 - 5, Y + 6, z0, "sea_lantern"); put(x0, Y + 14, z0 + 5, "sea_lantern")
        for y in range(Y + 4, topo - 3, 9):                                        # frestas de vitral
            for q in range(8):
                b = q * math.pi / 4 + math.pi / 8
                x, z = round(x0 + 7 * math.cos(b)), round(z0 + 7 * math.sin(b))
                if "bricks" in get(x, y, z):
                    box(x, y, z, x, y + 3, z, f"{cor}_stained_glass")
        # porta térrea para fora e porta alta para a arquibancada
        for d in np.arange(4.4, 9, .4):
            for w in (-1, 0, 1):
                x, z = round(x0 + d * math.cos(a) - w * math.sin(a)), round(z0 + d * math.sin(a) + w * math.cos(a))
                box(x, Y + 1, z, x, Y + 3, z, "air")
                x, z = round(x0 - d * math.cos(a) - w * math.sin(a)), round(z0 - d * math.sin(a) + w * math.cos(a))
                box(x, Y + 26, z, x, Y + 28, z, "air"); put(x, Y + 25, z, "polished_andesite")


def costelas():
    """Dez costelas de quartzo e cristal que sobem das torres e seguram um anel de luz."""
    for i in range(10):
        a = (i + .5) * math.pi / 5
        ant = None
        for q in range(400):
            s = q / 399
            r = 76 - 54 * s ** 1.15
            y = Y + 30 + 46 * math.sin(s * math.pi / 2)
            for w in np.arange(-1.6 * (1 - s) - .4, 1.7 * (1 - s) + .4, .5):
                x, z = round(CX + r * math.cos(a) - w * math.sin(a)), round(CZ + r * math.sin(a) + w * math.cos(a))
                put(x, round(y), z, "quartz_block" if abs(w) > .6 else "amethyst_block")
                put(x, round(y) - 1, z, "purpur_block" if q % 40 > 3 else "sea_lantern")
        x, z = pol(76, a)
        box(x - 1, Y + 24, z - 1, x + 1, Y + 32, z + 1, "quartz_bricks")
    for q in range(720):
        a = q * math.pi / 360
        for r in (21, 22, 23):
            x, z = pol(r, a)
            put(x, Y + 76, z, "sea_lantern" if r == 22 and q % 6 < 3 else "purpur_block"); put(x, Y + 77, z, "amethyst_block")


def esplanada(m, ctx):
    for s, zz in ((1, CZ + 80), (-1, CZ - 80)):
        for dz in range(0, 34):
            z = zz + s * dz
            for dx in range(-6, 7):
                x = CX + dx
                if math.hypot(x - CX, z - CZ) < 121:
                    put(x, Y, z, "purpur_block" if abs(dx) == 6 else "smooth_stone" if (dx + dz) % 4 else "polished_andesite")
            if dz % 9 == 5:
                for dx in (-8, 8):
                    nt.poste(CX + dx, Y + 1, z)
        box(CX - 10, Y + 9, zz - s, CX + 10, Y + 16, zz, "polished_blackstone_bricks")
        letras(CX, Y + 10, zz + s, "ARENA", "gold_block", sul=s > 0)
    # pódio
    z = CZ + 104
    for x1, h, b, n in ((-1, 3, "gold_block", "1º"), (-4, 2, "iron_block", "2º"), (2, 1, "waxed_copper_block", "3º")):
        box(CX + 14 + x1, Y + 1, z, CX + 16 + x1, Y + h, z + 2, b)
        placa(CX + 15 + x1, Y + h, z - 1, "north", [n, "LUGAR"], cor="yellow")
    for x in range(CX + 9, CX + 21):
        for zz in range(z - 1, z + 5):
            put(x, Y, zz, "red_wool") if "grass" in get(x, Y, zz) or "stone" in get(x, Y, zz) else None
    ctx["podio"] = (CX + 14.5, Y + 4, z + 1.5)
    # pátio de treino com alvos
    for i in range(5):
        x, zt = CX - 36 + i * 6, CZ + 100
        if math.hypot(x - CX, zt - CZ) < 118:
            box(x, Y + 1, zt, x, Y + 2, zt, "hay_block[axis=y]"); put(x, Y + 3, zt, "target[power=0]")


def _limpa():
    box(CX - MEIO, Y + 1, CZ - MEIO, CX + MEIO, Y + 22, CZ + MEIO, "air")
    for x in range(CX - MEIO, CX + MEIO + 1):
        for z in range(CZ - MEIO, CZ + MEIO + 1):
            put(x, Y, z, "smooth_sandstone" if (x * 3 + z * 5) % 7 else "sandstone")


def cenarios(ctx):
    y = Y + 1
    for n, f in enumerate((_ruinas, _selva, _fortes, _cavernas)):
        _limpa(); rng.seed(50 + n); f(y); k_conecta()
        for i, (x, z) in enumerate(((CX - MEIO, CZ - MEIO), (CX + 1, CZ - MEIO), (CX - MEIO, CZ + 1), (CX + 1, CZ + 1))):
            x2, z2 = (CX if x < CX else CX + MEIO), (CZ if z < CZ else CZ + MEIO)
            lg.estruturas[f"cenario{n}_{i}"] = (x, Y, z, x2, Y + 22, z2, k.g[x:x2 + 1, Y:Y + 23, z:z2 + 1].copy())
        lg.f(f"arena/cenario{n}", [f"place template viverde:cenario{n}_{i} {x} {Y} {z}" for i, (x, z) in enumerate(((CX - MEIO, CZ - MEIO), (CX + 1, CZ - MEIO), (CX - MEIO, CZ + 1), (CX + 1, CZ + 1)))] +
             [f"function viverde:arena/varre", "schedule function viverde:arena/varre 5t", f"scoreboard players set #cenario vv {n}", lg.diga(f"Cenário: {CEN[n]}", "light_purple", f"@a[x={CX},y={Y},z={CZ},distance=..110]")])
    lg.f("arena/varre", [f"kill @e[type=item,x={CX - MEIO},y={Y - 2},z={CZ - MEIO},dx={2 * MEIO + 2},dy=28,dz={2 * MEIO + 2}]"])      # peças que se soltam na troca
    lg.f("arena/restaurar", [f"execute if score #cenario vv matches {n} run function viverde:arena/cenario{n}" for n in range(4)])
    _limpa(); rng.seed(50); _ruinas(y)


def k_conecta():
    """Grades, cercas e muros dos cenários recebem ligação simples (o jogo completa ao tocar)."""


def finalizar_cenarios():
    """Depois das conexões finais do mundo, transforma os recortes guardados em estruturas."""
    x0 = (CX - MEIO, Y, CZ - MEIO, CX + MEIO, Y + 22, CZ + MEIO)
    guarda = k.g[x0[0]:x0[3] + 1, x0[1]:x0[4] + 1, x0[2]:x0[5] + 1].copy()
    for n in range(4):
        for i in range(4):
            x1, y1, z1, x2, y2, z2, a = lg.estruturas[f"cenario{n}_{i}"]
            k.g[x1:x2 + 1, y1:y2 + 1, z1:z2 + 1] = a
        _conecta_area(x0)
        for i in range(4):
            x1, y1, z1, x2, y2, z2, a = lg.estruturas[f"cenario{n}_{i}"]
            lg.estruturas[f"cenario{n}_{i}"] = k.estrutura(x1, y1, z1, x2, y2, z2)
    k.g[x0[0]:x0[3] + 1, x0[1]:x0[4] + 1, x0[2]:x0[5] + 1] = guarda


def _conecta_area(c):
    g_ant, dim = k.g, (k.NX, k.NZ)
    k.g = g_ant[c[0]:c[3] + 1, :, c[2]:c[5] + 1].copy()
    k.NX, k.NZ = k.g.shape[0], k.g.shape[2]
    k.conectar()
    g_ant[c[0]:c[3] + 1, :, c[2]:c[5] + 1] = k.g
    k.g = g_ant
    k.NX, k.NZ = dim


def _placa_cura(x, y, z):
    put(x, y - 1, z, "gold_block"); put(x, y, z, "light_weighted_pressure_plate[power=0]")


def _mola(x, y, z):
    box(x, y - 1, z, x + 1, y - 1, z + 1, "slime_block")


def _ruinas(y):
    for q in range(26):
        x, z = CX + rng.randint(-27, 27), CZ + rng.randint(-27, 27)
        h = rng.randint(3, 11)
        box(x, y, z, x + 1, y + h, z + 1, "chiseled_stone_bricks" if q % 4 == 0 else "stone_bricks")
        for a in range(2):
            put(x + a, y + h, z, am.st("stone_brick", rng.choice(("north", "south", "east", "west"))))
    for q in range(12):
        x, z = CX + rng.randint(-26, 18), CZ + rng.randint(-26, 18)
        n = rng.randint(5, 9)
        for i in range(n):
            for h in range(rng.randint(2, 5)):
                put(x + (i if q % 2 else 0), y + h, z + (0 if q % 2 else i), rng.choice(("mossy_stone_bricks", "cracked_stone_bricks", "stone_bricks")))
    # templo central em degraus com altar
    for h in range(5):
        r = 11 - 2 * h
        box(CX - r, y + h, CZ - r, CX + r, y + h, CZ + r, "mossy_stone_bricks" if h % 2 else "stone_bricks")
        for d in (-1, 0, 1):
            put(CX + d, y + h, CZ + r, am.st("stone_brick", "north")); put(CX + d, y + h, CZ - r, am.st("stone_brick", "south"))
            put(CX + r, y + h, CZ + d, am.st("stone_brick", "west")); put(CX - r, y + h, CZ + d, am.st("stone_brick", "east"))
    box(CX - 8, y, CZ - 1, CX + 8, y + 2, CZ + 1, "air")                       # túnel por baixo do altar
    _placa_cura(CX, y + 5, CZ)
    for a, b in ((-20, 0), (20, 0), (0, 20), (0, -20)):
        _mola(CX + a, y, CZ + b)


def _selva(y):
    ilhas = [(-20, -20, 5), (20, -18, 8), (0, 0, 11), (-19, 18, 8), (19, 20, 5), (0, -23, 7), (0, 24, 7)]
    for a, b, h in ilhas:
        for dx in range(-6, 7):
            for dz in range(-6, 7):
                r = math.hypot(dx, dz)
                if r <= 6.2:
                    for q in range(3):
                        if r <= 6.2 - q * 1.7:
                            put(CX + a + dx, y + h - q, CZ + b + dz, "grass_block[snowy=false]" if q == 0 else "dirt" if q == 1 else "stone")
        nt.carvalho(CX + a - 2, y + h + 1, CZ + b - 2, 7)
        for q in range(y, y + h - 2):                                       # escada de mão no tronco de apoio
            put(CX + a + 3, q, CZ + b, "stripped_jungle_log[axis=y]")
        for q in range(y, y + h + 1):
            put(CX + a + 3, q, CZ + b, "stripped_jungle_log[axis=y]") if q < y + h else None
            put(CX + a + 4, q, CZ + b, "ladder[facing=east,waterlogged=false]")
    for (a1, b1, h1), (a2, b2, h2) in ((ilhas[2], i) for i in ilhas if i[0] or i[1]):
        n = int(max(abs(a2 - a1), abs(b2 - b1)) * 2)
        for i in range(n + 1):
            s = i / n
            x, z, h = CX + a1 + (a2 - a1) * s, CZ + b1 + (b2 - b1) * s, h1 + (h2 - h1) * s - 1.2 * math.sin(math.pi * s)
            for w in (0, 1):
                px, pz = round(x) + (w if b1 != b2 else 0), round(z) + (w if b1 == b2 else 0)
                if get(px, y + round(h), pz) == "minecraft:air":
                    put(px, y + round(h), pz, "jungle_slab[type=top,waterlogged=false]")
    for q in range(40):
        x, z = CX + rng.randint(-28, 28), CZ + rng.randint(-28, 28)
        if livre(x, y, z) and livre(x, y + 1, z):
            put(x, y - 1, z, "moss_block"); put(x, y, z, rng.choice(("azalea", "moss_carpet", "flowering_azalea")))
    _placa_cura(CX, y + 12, CZ + 2)
    for a, b in ((-10, 10), (10, -10), (10, 10), (-10, -10)):
        _mola(CX + a, y, CZ + b)


BANDEIRAS = ((CX, CZ - 24), (CX, CZ + 24))


def _fortes(y):
    for s, cor in ((-1, "red"), (1, "blue")):
        zc = CZ + s * 23
        box(CX - 11, y, zc - 6, CX + 11, y + 5, zc + 6, "polished_blackstone_bricks"); box(CX - 9, y, zc - 4, CX + 9, y + 4, zc + 4, "air")
        for x in range(CX - 11, CX + 12, 2):
            for z in (zc - 6, zc + 6):
                put(x, y + 6, z, "polished_blackstone_brick_wall")
        for a in (-11, 8):
            for b in (-6, 3):
                box(CX + a, y, zc + b, CX + a + 3, y + 9, zc + b + 3, f"{cor}_concrete"); box(CX + a + 1, y + 9, zc + b + 1, CX + a + 2, y + 9, zc + b + 2, "air")
        box(CX - 2, y, zc - s * 6, CX + 2, y + 3, zc - s * 5, "air")          # portão virado para o centro
        for q in range(6):                                                     # escadas internas para a muralha
            box(CX + 9 - q, y, zc - 1, CX + 9 - q, y + 5 - q, zc + 1, "polished_blackstone_bricks"); 
            for d in (-1, 0, 1):
                put(CX + 9 - q, y + 5 - q, zc + d, am.st("polished_blackstone_brick", "east"))
        put(CX, y, CZ + s * 24, "gold_block"); put(CX, y + 1, CZ + s * 24, f"{cor}_wool"); put(CX + 4, y + 4 + 1, zc, "sea_lantern")
    for dx in range(-7, 8):                                                    # zona de domínio no centro
        for dz in range(-7, 8):
            r = math.hypot(dx, dz)
            if r <= 7.3:
                put(CX + dx, y - 1, CZ + dz, "gold_block" if 6.2 < r else "white_concrete")
    for a, b in ((-16, 0), (16, 0), (-9, 6), (9, -6), (-20, -8), (20, 8), (-20, 8), (20, -8)):
        box(CX + a - 2, y, CZ + b, CX + a + 2, y + 2, CZ + b + 1, "cobblestone")
    _mola(CX - 26, y, CZ); _mola(CX + 25, y, CZ)


def _cavernas(y):
    r1 = np.random.default_rng(5)
    alt = np.zeros((61, 61))
    for _ in range(26):
        a, b, r, h = r1.integers(4, 57), r1.integers(4, 57), r1.uniform(6, 13), r1.uniform(5, 15)
        X, Z = np.meshgrid(np.arange(61), np.arange(61), indexing="ij")
        alt = np.maximum(alt, h * np.clip(1 - (np.hypot(X - a, Z - b) / r) ** 2, 0, 1))
    for i in range(61):
        for j in range(61):
            h = int(alt[i, j])
            for q in range(h):
                tun = abs(math.sin(i * .21) * 6 + 30 - j) < 2.6 or abs(math.cos(j * .19) * 7 + 30 - i) < 2.6 or abs(i - j) < 2.4
                if q < 4 and tun and q < h - 1:
                    continue
                put(CX - MEIO + i, y + q, CZ - MEIO + j, rng.choice(("deepslate", "tuff", "smooth_basalt", "deepslate", "calcite")))
            if h > 3 and rng.random() < .05:
                put(CX - MEIO + i, y + h, CZ - MEIO + j, "amethyst_block"); put(CX - MEIO + i, y + h + 1, CZ - MEIO + j, "amethyst_cluster[facing=up,waterlogged=false]")
            elif h == 0 and rng.random() < .012:
                put(CX - MEIO + i, y - 1, CZ - MEIO + j, "sea_lantern")
    _placa_cura(CX, y + int(alt[30, 30]), CZ)
    _mola(CX - 24, y, CZ - 24); _mola(CX + 23, y, CZ + 23)


# ------------------------------------------------------------------ regras do jogo
KIT = '[custom_data={vvkit:1b}%s]'


def item(n, ench=None, qtd=1, extra=""):
    e = ",enchantments={" + ",".join(f'"minecraft:{a}":{b}' for a, b in ench.items()) + "}" if ench else ""
    return f"minecraft:{n}" + KIT % (e + extra) + (f" {qtd}" if qtd > 1 else "")


def jogo(ctx, centros, portoes):
    ns = "viverde"
    G = f"@a[x={CX},y={Y + 20},z={CZ},distance=..125]"
    P = "@a[tag=vv_pvp]"
    f, m_ = lg.f, lg.mais
    m_("iniciar", ["scoreboard objectives add vv_mortes deathCount", "team add vv_verm", "team modify vv_verm color red", "team modify vv_verm friendlyFire false", "team add vv_azul",
                   "team modify vv_azul color blue", "team modify vv_azul friendlyFire false", "scoreboard players set #modo vv 1", "scoreboard players set #kit vv 1", "scoreboard players set #fase vv 0",
                   "scoreboard players set #cenario vv 0", 'bossbar add viverde:arena "Arena Viverde"'])
    modos = [("1 CONTRA 1", 2), ("2 CONTRA 2", 4), ("5 CONTRA 5", 10), ("TODOS CONTRA TODOS", 10), ("CAPTURA DA BANDEIRA", 10), ("DOMÍNIO DO CENTRO", 10), ("PERSONALIZADO", 10)]
    for i, (n, q) in enumerate(modos):
        f(f"arena/modo{i + 1}", ["execute if score #fase vv matches 1.. run return run " + lg.diga("Termine a partida antes de trocar o modo", "red", G), f"scoreboard players set #modo vv {i + 1}"] +
          (["function viverde:arena/cenario2"] if i in (4, 5) else []) + lg.titulo(G, n, "gold", f"até {q} jogadores"))
    kits = {
        1: [("armor.head", item("iron_helmet", {"protection": 2})), ("armor.chest", item("iron_chestplate", {"protection": 2})), ("armor.legs", item("iron_leggings", {"protection": 2})), ("armor.feet", item("iron_boots", {"protection": 2})),
            ("hotbar.0", item("iron_sword", {"sharpness": 1})), ("hotbar.1", item("bow", {"power": 1})), ("hotbar.2", item("golden_apple", None, 3)), ("hotbar.3", item("cooked_beef", None, 16)), ("hotbar.8", item("arrow", None, 24)), ("weapon.offhand", item("shield"))],
        2: [("armor.head", item("leather_helmet", {"projectile_protection": 3})), ("armor.chest", item("chainmail_chestplate", {"protection": 3})), ("armor.legs", item("chainmail_leggings", {"protection": 2})), ("armor.feet", item("leather_boots", {"feather_falling": 4})),
            ("hotbar.0", item("bow", {"power": 3, "punch": 1, "infinity": 1})), ("hotbar.1", item("stone_sword", {"sharpness": 2})), ("hotbar.2", item("golden_apple", None, 2)), ("hotbar.3", item("cooked_beef", None, 16)), ("hotbar.8", item("arrow", None, 1))],
        3: [("armor.head", item("netherite_helmet", {"protection": 4, "unbreaking": 3})), ("armor.chest", item("netherite_chestplate", {"protection": 4, "unbreaking": 3})), ("armor.legs", item("netherite_leggings", {"protection": 4, "unbreaking": 3})),
            ("armor.feet", item("netherite_boots", {"protection": 4, "unbreaking": 3, "feather_falling": 4})), ("hotbar.0", item("netherite_sword", {"sharpness": 5, "fire_aspect": 2})), ("hotbar.1", item("crossbow", {"quick_charge": 3})),
            ("hotbar.2", item("golden_apple", None, 6)), ("hotbar.3", item("ender_pearl", None, 4)), ("hotbar.4", item("cooked_beef", None, 16)), ("hotbar.8", item("arrow", None, 32)), ("weapon.offhand", item("shield"))]}
    for n, l in kits.items():
        f(f"arena/kit{n}", [f"item replace entity @s {s} with {it}" for s, it in l])
        f(f"arena/usar_kit{n}", [f"scoreboard players set #kit vv {n}"] + lg.titulo(G, ("GUERREIRO", "ARQUEIRO", "CAMPEÃO")[n - 1], "aqua", "kit da próxima partida"))
    f("arena/kit", [f"execute if score #kit vv matches {n} run function {ns}:arena/kit{n}" for n in kits])
    enf = centros[7]
    f("arena/entrar", [
        "execute if score #fase vv matches 1.. run return run " + lg.diga("Partida em andamento, aguarde", "red", "@s"),
        "execute if entity @s[tag=vv_pvp] run return run " + lg.diga("Você já está inscrito", "yellow", "@s"),
        "execute if items entity @s container.* * run return run " + lg.diga("Guarde TODOS os seus itens antes de entrar: a arena só aceita inventário vazio", "red", "@s"),
        "execute if items entity @s armor.* * run return run " + lg.diga("Tire e guarde a armadura antes de entrar", "red", "@s"),
        "execute if items entity @s weapon.offhand * run return run " + lg.diga("Esvazie a mão secundária antes de entrar", "red", "@s"),
        "tag @s add vv_pvp", "scoreboard players set @s vv_mortes 0", "scoreboard players set @s vv_pontos 0",
        f"function {ns}:arena/kit", "effect give @s instant_health 1 4 true", "effect give @s saturation 2 4 true",
        f"spawnpoint @s {enf[0]} {Y + 1} {enf[1]}",
        lg.diga("Inscrito! Seu ponto de renascimento agora é a enfermaria da arena; durma na sua cama depois para voltar ao normal", "green", "@s"),
        f'tellraw {G} [{{"selector":"@s"}},{{"text":" entrou na próxima partida","color":"yellow"}}]'])
    f("arena/sair", ["execute unless entity @s[tag=vv_pvp] run return 0", "clear @s *[custom_data~{vvkit:1b}]", "tag @s remove vv_pvp", "tag @s remove vv_leva", "team leave @s", "effect clear @s glowing",
                     lg.diga("Você saiu da arena", "gray", "@s")])
    for i in range(10):
        x, z = centros[2 * i]
        px, pz = pol(58, 2 * i * math.pi / 10)
        t_ = "vv_verm" if i % 2 == 0 else "vv_azul"
        f(f"arena/cabine{i}", [f"execute as @p[distance=..5] run scoreboard players set @s vv_dest {100 + i}", f"execute as @p[distance=..5] run team join {t_} @s", f"execute as @p[distance=..5] run function {ns}:arena/entrar",
                               "execute as @p[distance=..5] unless entity @s[tag=vv_pvp] run team leave @s"])
        f(f"arena/sai{i}", [f"execute as @p[distance=..5] run function {ns}:arena/sair"])
        # painel no pilar colorido da cabine
        cx, cz = pol(62, 2 * i * math.pi / 10)
        pn = lg.painel((cx, Y + 1, cz))
        lado = [(d, v) for d, v in k.DIRS.items()]
        lado.sort(key=lambda d: (cx + d[1][0] - CX) ** 2 + (cz + d[1][1] - CZ) ** 2)
        for (fc, (dx, dz)), fn, tx in ((lado[0], f"arena/cabine{i}", ["ENTRAR NA", "PARTIDA", "inventário vazio"]), (lado[1], f"arena/sai{i}", ["SAIR DA", "PARTIDA"])):
            box(cx + dx, Y + 1, cz + dz, cx + dx, Y + 3, cz + dz, "air"); box(cx + 2 * dx, Y + 1, cz + 2 * dz, cx + 2 * dx, Y + 2, cz + 2 * dz, "air")
            lg.botao(pn, (cx + dx, Y + 1, cz + dz), fc, fn); placa(cx + dx, Y + 2, cz + dz, fc, tx, cor="lime" if "ENTRAR" in tx[0] else "red")
    volta = [f"execute if score @s vv_dest matches {100 + i} run tp @s {pol(58, 2 * i * math.pi / 10)[0]}.5 {Y + 1} {pol(58, 2 * i * math.pi / 10)[1]}.5" for i in range(10)]
    f("arena/renasce", ["scoreboard players set @s vv_mortes 0", f"function {ns}:arena/kit", "effect give @s resistance 4 4 true"] + volta)
    f("arena/abrir", [f"setblock {lg.pos(p)} air" for p in portoes] + [f"execute positioned {CX} {Y} {CZ} run playsound minecraft:block.iron_door.open block {G} ~ ~ ~ 4 .6"])
    f("arena/fechar", [f"setblock {lg.pos(p)} iron_bars" for p in portoes])
    f("arena/iniciar_jogo", [
        "execute if score #fase vv matches 1.. run return run " + lg.diga("Já existe uma partida", "red", G),
        f"execute store result score #n vv if entity {P}",
        "execute if score #n vv matches ..1 unless score #teste vv matches 1 run return run " + lg.diga("Faltam jogadores: cada um entra pela sua cabine", "red", G),
        f"function {ns}:arena/restaurar", "scoreboard players set #fase vv 1", "scoreboard players set #cont vv 10", "scoreboard players set #vermelho vv 0", "scoreboard players set #azul vv 0",
        "execute if score #modo vv matches 4 run team leave " + P, f"scoreboard players set {P} vv_mortes 0", f"scoreboard players set {P} vv_kills 0", "function viverde:arena/placar", f"function {ns}:arena/contagem"])
    f("arena/contagem", [f'title {G} times 0 25 5', f'title {G} title {{"score":{{"name":"#cont","objective":"vv"}},"color":"gold","bold":true}}', f"execute positioned {CX} {Y} {CZ} run playsound minecraft:block.note_block.pling master {G} ~ ~ ~ 6 1",
                         "scoreboard players remove #cont vv 1", f"execute if score #cont vv matches 0.. run return run schedule function {ns}:arena/contagem 1s", f"function {ns}:arena/valendo"])
    f("arena/valendo", ["scoreboard players set #fase vv 2", "scoreboard players set #tempo vv 600", f"function {ns}:arena/abrir"] + lg.titulo(G, "VALENDO!", "red") +
      ["bossbar set viverde:arena max 600", "bossbar set viverde:arena color purple", f"schedule function {ns}:arena/ciclo 10t"])
    zc = f"x={CX},y={Y},z={CZ}"
    band = [(BANDEIRAS[0][0], Y + 2, BANDEIRAS[0][1], "red", "vv_verm", "vv_azul", "#azul"), (BANDEIRAS[1][0], Y + 2, BANDEIRAS[1][1], "blue", "vv_azul", "vv_verm", "#vermelho")]
    ciclo = ["execute unless score #fase vv matches 2 run return 0", "scoreboard players remove #tempo vv 1", "execute store result bossbar viverde:arena value run scoreboard players get #tempo vv",
             f"bossbar set viverde:arena players {G}", "kill @e[type=item,nbt={Item:{components:{\"minecraft:custom_data\":{vvkit:1b}}}}]",
             f"execute as {P} at @s if block ~ ~ ~ minecraft:light_weighted_pressure_plate run effect give @s regeneration 3 1",
             # eliminação: quem morre sai
             f"execute if score #modo vv matches 1..4 as @e[type=player,tag=vv_pvp,scores={{vv_mortes=1..}}] run function {ns}:arena/sair",
             f"execute if score #modo vv matches 7 as @e[type=player,tag=vv_pvp,scores={{vv_mortes=1..}}] run function {ns}:arena/sair",
             f"execute if score #modo vv matches 5..6 as @e[type=player,tag=vv_pvp,scores={{vv_mortes=1..}}] run function {ns}:arena/renasce_modo",
             f"execute store result score #a vv if entity @a[tag=vv_pvp,team=vv_verm]", f"execute store result score #b vv if entity @a[tag=vv_pvp,team=vv_azul]", f"execute store result score #n vv if entity {P}",
             "execute if score #modo vv matches 5 run function viverde:arena/bandeira", "execute if score #modo vv matches 6 run function viverde:arena/dominio",
             "execute unless score #teste vv matches 1 if score #modo vv matches 4 if score #n vv matches ..1 run return run function viverde:arena/fim_ffa",
             "execute unless score #teste vv matches 1 unless score #modo vv matches 4 if score #a vv matches 0 run return run function viverde:arena/vence_azul",
             "execute unless score #teste vv matches 1 unless score #modo vv matches 4 if score #b vv matches 0 run return run function viverde:arena/vence_verm",
             "execute if score #modo vv matches 5 if score #vermelho vv matches 3.. run return run function viverde:arena/vence_verm", "execute if score #modo vv matches 5 if score #azul vv matches 3.. run return run function viverde:arena/vence_azul",
             "execute if score #modo vv matches 6 if score #vermelho vv matches 100.. run return run function viverde:arena/vence_verm", "execute if score #modo vv matches 6 if score #azul vv matches 100.. run return run function viverde:arena/vence_azul",
             "execute if score #tempo vv matches ..0 run return run function viverde:arena/empate", f"schedule function {ns}:arena/ciclo 10t"]
    f("arena/ciclo", ciclo)
    f("arena/renasce_modo", [f"execute if entity @s[tag=vv_leva,team=vv_verm] run setblock {BANDEIRAS[1][0]} {Y + 2} {BANDEIRAS[1][1]} blue_wool", f"execute if entity @s[tag=vv_leva,team=vv_azul] run setblock {BANDEIRAS[0][0]} {Y + 2} {BANDEIRAS[0][1]} red_wool",
                             "tag @s remove vv_leva", "effect clear @s glowing", f"function {ns}:arena/renasce"])
    b = []
    for x, y, z, cor, dono, rival, pt in band:
        ox, oz = [(q[0], q[2]) for q in band if q[4] == rival][0]
        b += [f"execute positioned {x} {y} {z} if block ~ ~ ~ {cor}_wool as @e[type=player,tag=vv_pvp,team={rival},distance=..2.5,limit=1,sort=nearest] run function {ns}:arena/pega_{cor}",
              f"execute positioned {ox} {y} {oz} as @e[type=player,tag=vv_leva,team={rival},distance=..3] run function {ns}:arena/marca_{cor}"]
        f(f"arena/pega_{cor}", [f"setblock {x} {y} {z} air", "tag @s add vv_leva", "effect give @s glowing infinite 0 true"] + lg.titulo(G, "BANDEIRA ROUBADA", cor))
        f(f"arena/marca_{cor}", [f"setblock {x} {y} {z} {cor}_wool", "tag @s remove vv_leva", "effect clear @s glowing", f"scoreboard players add {pt} vv 1", "function viverde:arena/placar"] + lg.titulo(G, "PONTO!", "blue" if cor == "red" else "red"))
    f("arena/bandeira", b)
    f("arena/dominio", [f"execute store result score #za vv if entity @e[type=player,tag=vv_pvp,team=vv_verm,{zc},distance=..8]", f"execute store result score #zb vv if entity @e[type=player,tag=vv_pvp,team=vv_azul,{zc},distance=..8]",
                        "execute if score #za vv matches 1.. if score #zb vv matches 0 run scoreboard players add #vermelho vv 1", "execute if score #zb vv matches 1.. if score #za vv matches 0 run scoreboard players add #azul vv 1", "function viverde:arena/placar"])
    # placar luminoso: duas fileiras de dez lâmpadas na parede norte do campo
    lamp = {}
    for nome, h in (("#vermelho", 7), ("#azul", 5)):
        l = []
        for i in range(10):
            x, z = pol(44.8, -math.pi / 2 + (i - 4.5) * 2 / 45)
            z = min(z, CZ - 43)
            for q in range(4):
                if get(x, Y + h, z) != "minecraft:air":
                    break
                z -= 1
            put(x, Y + h, z, "waxed_copper_bulb[lit=false,powered=false]"); put(x, Y + h + 1, z, "red_concrete" if h == 7 else "blue_concrete"); l.append((x, Y + h, z))
        lamp[nome] = l
    f("arena/placar", [x for n, l in lamp.items() for i, p in enumerate(l) for x in (
        f"execute if score #modo vv matches 6 store success score #b1 vv if score {n} vv matches {(i + 1) * 10}..", f"execute unless score #modo vv matches 6 store success score #b1 vv if score {n} vv matches {i + 1}..",
        f"execute if score #b1 vv matches 1 run setblock {lg.pos(p)} waxed_copper_bulb[lit=true,powered=false]", f"execute if score #b1 vv matches 0 run setblock {lg.pos(p)} waxed_copper_bulb[lit=false,powered=false]")] +
      ['bossbar set viverde:arena name [{"text":"VERMELHO ","color":"red"},{"score":{"name":"#vermelho","objective":"vv"}},{"text":"  x  "},{"score":{"name":"#azul","objective":"vv"}},{"text":" AZUL","color":"blue"}]'])
    pod = ctx["podio"]
    f("arena/vence_verm", ["execute unless score #modo vv matches 5..6 run scoreboard players set #vermelho vv 1", "function viverde:arena/placar", f"tp @a[tag=vv_pvp,team=vv_verm] {pod[0]} {pod[1]} {pod[2]}"] + lg.titulo(G, "VITÓRIA DO VERMELHO", "red") + ["function viverde:arena/fim"])
    f("arena/vence_azul", ["execute unless score #modo vv matches 5..6 run scoreboard players set #azul vv 1", "function viverde:arena/placar", f"tp @a[tag=vv_pvp,team=vv_azul] {pod[0]} {pod[1]} {pod[2]}"] + lg.titulo(G, "VITÓRIA DO AZUL", "blue") + ["function viverde:arena/fim"])
    f("arena/fim_ffa", [f'title {G} subtitle {{"selector":"@a[tag=vv_pvp]","color":"yellow"}}', f'title {G} title {{"text":"CAMPEÃO","color":"gold","bold":true}}', f"tp {P} {pod[0]} {pod[1]} {pod[2]}", "function viverde:arena/fim"])
    f("arena/empate", lg.titulo(G, "TEMPO ESGOTADO", "yellow") + ["function viverde:arena/fim"])
    f("arena/fim", ["scoreboard players set #fase vv 3", f"execute as {P} run function {ns}:arena/sair", "bossbar set viverde:arena players", f"schedule function {ns}:arena/limpar 8s"])
    f("arena/limpar", ["scoreboard players set #fase vv 0", f"function {ns}:arena/fechar", "kill @e[type=item,nbt={Item:{components:{\"minecraft:custom_data\":{vvkit:1b}}}}]", f"kill @e[type=arrow,{zc},distance=..70]", f"function {ns}:arena/restaurar",
                       "scoreboard players set #vermelho vv 0", "scoreboard players set #azul vv 0", "function viverde:arena/placar", lg.diga("Arena limpa e pronta para a próxima partida", "green", G)])
    f("arena/parar", ["function viverde:arena/empate"])
    # sala de controle
    cel, a0 = ctx["arena_controle"]
    x0, z0 = pol(63, a0)
    box(x0 - 8, Y + 1, z0 - 2, x0 + 8, Y + 5, z0 + 3, "air")
    box(x0 - 7, Y + 1, z0, x0 + 7, Y + 4, z0, "polished_deepslate"); box(x0 - 7, Y + 5, z0, x0 + 7, Y + 5, z0, "sea_lantern")
    pn = lg.painel((x0, Y + 1, z0))
    curto = ["1 x 1", "2 x 2", "5 x 5", "TODOS x TODOS", "BANDEIRA", "DOMÍNIO", "LIVRE"]
    for i in range(7):
        lg.botao(pn, (x0 - 6 + 2 * i, Y + 2, z0 + 1), "south", f"arena/modo{i + 1}"); placa(x0 - 6 + 2 * i, Y + 3, z0 + 1, "south", ["MODO", curto[i]], cor="yellow")
    outros = [("INICIAR", "arena/iniciar_jogo"), ("PARAR", "arena/parar"), ("KIT GUERREIRO", "arena/usar_kit1"), ("KIT ARQUEIRO", "arena/usar_kit2"), ("KIT CAMPEÃO", "arena/usar_kit3")]
    outros2 = [(CEN[n].split(" ")[0].upper(), f"arena/cenario{n}") for n in range(4)] + [("LIMPAR ARENA", "arena/limpar")]
    for i, (tx, fn) in enumerate(outros):
        lg.botao(pn, (x0 + 6 - 2 * i, Y + 2, z0 - 1), "north", fn); placa(x0 + 6 - 2 * i, Y + 3, z0 - 1, "north", [tx], cor="lime")
    for i, (tx, fn) in enumerate(outros2):
        lg.botao(pn, (x0 + 6 - 2 * i, Y + 1, z0 - 1), "north", fn)
        placa(x0 + 6 - 2 * i, Y + 4, z0 - 1, "north", ["CENÁRIO" if i < 4 else "GERAL", tx, "botão de baixo"], cor="yellow")
    placa(x0 - 5, Y + 3, z0 - 1, "north", ["CONTROLE", "DA ARENA"], cor="yellow")
