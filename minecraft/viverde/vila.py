"""Vila Viverde: trilhas de pedestre, recepção, praça, píeres, pontes, mirantes, cachoeiras e vegetação.
Não há ruas para veículos nem numeração de terrenos."""
import heapq
import json
import math

import numpy as np

import ambientes as am
import logica as lg
import natureza as nt
import nucleo as k
import terreno as t
from nucleo import MAR, NX, NZ, B, box, get, livre, placa, put, rng
from uniao import letras

CX = 512
PRACA = (512, 905)
RECEP = (512, 985)
CORES = dict(zip(t.TERRENOS, ("red", "orange", "yellow", "lime", "green", "cyan", "light_blue", "blue", "purple", "pink")))
REGRAS = ["Respeitar todos|os membros.", "Não destruir|construções de|outros sem|autorização.", "Não roubar|recursos de|propriedades|particulares.",
          "Respeitar os|limites dos|terrenos.", "PvP apenas com|consentimento ou|nas áreas|destinadas.", "Não usar cheats,|exploits ou|mecanismos que|prejudiquem.",
          "Preservar as|construções|comunitárias.", "Consultar os|membros antes de|grandes mudanças|coletivas.", "Usar recursos|comunitários com|responsabilidade.",
          "Contribuir para o|desenvolvimento|e organização do|ViverdeSRV."]
REGRAS_LIVRO = ["Respeitar todos os membros.", "Não destruir construções de outros sem autorização.", "Não roubar recursos de propriedades particulares.",
                "Respeitar os limites dos terrenos.", "PvP apenas com consentimento ou nas áreas destinadas.",
                "Não usar cheats, exploits ou mecanismos que prejudiquem o servidor.", "Preservar as construções comunitárias.",
                "Consultar os membros antes de realizar grandes alterações nas áreas coletivas.", "Usar recursos comunitários com responsabilidade.",
                "Contribuir para o desenvolvimento e organização do ViverdeSRV."]
caminho = np.zeros((NX, NZ), bool)        # células de trilha
ocupado = np.zeros((NX, NZ), bool)        # onde não nasce vegetação


def livro(titulo, paginas, escrito=True):
    if escrito:
        c = {"minecraft:written_book_content": {"title": {"raw": titulo[:32]}, "author": "ViverdeSRV", "generation": 0, "resolved": k.Byte(1),
             "pages": [{"raw": json.dumps({"text": p}, ensure_ascii=False)} for p in paginas]}}
        return {"id": "minecraft:written_book", "count": 1, "components": c}
    return {"id": "minecraft:writable_book", "count": 1, "components": {"minecraft:writable_book_content": {"pages": [{"raw": p} for p in paginas]}}}


def atril(x, y, z, facing, titulo, paginas, escrito=True):
    put(x, y, z, f"lectern[facing={facing},has_book=true,powered=false]", {"Book": livro(titulo, paginas, escrito), "Page": 0})


def topo(m, x, z):
    return int(m["H"][int(x), int(z)])


def trilha(m, pts, larg=2.2, piso=None, luzes=True):
    """Trilha curva (Catmull-Rom) sobre o relevo. Só para pedestres."""
    H = m["H"]
    piso = piso or [("dirt_path", 5), ("coarse_dirt", 1), ("gravel", 1), ("moss_block", .6)]
    P = [pts[0]] + list(pts) + [pts[-1]]
    linha = []
    for a, b, c, d in zip(P, P[1:], P[2:], P[3:]):
        n = max(2, int(math.dist(b, c) * 2))
        for i in range(n):
            s = i / n
            linha.append(tuple(.5 * (2 * b[j] + (c[j] - a[j]) * s + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * s * s +
                                     (3 * b[j] - a[j] - 3 * c[j] + d[j]) * s ** 3) for j in (0, 1)))
    linha.append(pts[-1])
    cel = set()
    r = int(larg + 1)
    for x, z in linha:
        for a in range(-r, r + 1):
            for b in range(-r, r + 1):
                xx, zz = round(x + a), round(z + b)
                if math.hypot(xx - x, zz - z) <= larg and not m["lotes"][xx, zz]:
                    cel.add((xx, zz))
    nomes, pesos = zip(*piso)
    for x, z in cel:
        y = H[x, z]
        ocupado[x, z] = True
        if m["lago"][x, z] or m["rio"][x, z]:
            continue                                         # travessias são feitas pelas pontes
        if not caminho[x, z]:
            put(x, y, z, rng.choices(nomes, pesos)[0]); put(x, y + 1, z, "air")
            caminho[x, z] = True
    # degraus onde o terreno sobe 1
    for x, z in cel:
        y = H[x, z]
        if m["lago"][x, z] or m["rio"][x, z] or not livre(x, y + 1, z):
            continue
        for f, (dx, dz) in k.DIRS.items():
            if (x + dx, z + dz) in cel and H[x + dx, z + dz] == y + 1:
                put(x, y + 1, z, am.st("mossy_stone_brick" if (x + z) % 5 == 0 else "stone_brick", f))
                break
    if luzes:
        ac = 0
        for i in range(1, len(linha)):
            ac += math.dist(linha[i], linha[i - 1])
            if ac > 17:
                ac = 0
                dx, dz = linha[i][0] - linha[i - 1][0], linha[i][1] - linha[i - 1][1]
                n = math.hypot(dx, dz) or 1
                s = 1 if (i // 34) % 2 else -1
                x, z = round(linha[i][0] - s * dz / n * (larg + 1.4)), round(linha[i][1] + s * dx / n * (larg + 1.4))
                if not m["lago"][x, z] and not m["rio"][x, z] and not m["lotes"][x, z] and not caminho[x, z]:
                    nt.poste(x, H[x, z] + 1, z); ocupado[x, z] = True


def ponte(m, a, b, larg=2, mat="spruce", arco=4):
    """Ponte em arco entre dois pontos alinhados num eixo; os pés assentam no terreno das duas margens."""
    H = m["H"]
    (x1, z1), (x2, z2) = a, b
    eixo_x = abs(x2 - x1) >= abs(z2 - z1)
    n = max(abs(x2 - x1), abs(z2 - z1))
    ya, yb = H[x1, z1], H[x2, z2]
    ant = None
    for i in range(n + 1):
        s = i / n
        x, z = round(x1 + (x2 - x1) * s), round(z1 + (z2 - z1) * s)
        yy = ya + (yb - ya) * s + arco * math.sin(math.pi * s)
        meia = yy - math.floor(yy) >= .5
        y = math.floor(yy) + (1 if meia else 0)
        for w in range(-larg, larg + 1):
            px, pz = (x, z + w) if eixo_x else (x + w, z)
            bl = am.sl(mat, topo=not meia) if 0 < i < n else f"{mat}_planks"
            if abs(w) == larg:
                put(px, y, pz, "stripped_spruce_log[axis=%s]" % ("x" if eixo_x else "z"))
                put(px, y + 1, pz, f"{mat}_fence")
                if i % 8 == 4:
                    put(px, y + 2, pz, "lantern[hanging=false]")
            else:
                put(px, y, pz, bl); put(px, y + 1, pz, "air"); put(px, y + 2, pz, "air")
            ocupado[px, pz] = True
        if i % 12 == 6 and y > MAR + 1:
            for w in (-larg, larg):
                px, pz = (x, z + w) if eixo_x else (x + w, z)
                for q in range(y - 1, H[px, pz], -1):
                    put(px, q, pz, "stripped_spruce_log[axis=y]")


def pier(m, x, z, dx, dz, n=26, ponta=5):
    """Píer sobre o lago com plataforma redonda, bancos e lampiões."""
    y = MAR + 1
    H = m["H"]
    for i in range(n):
        for w in (-2, -1, 0, 1, 2):
            px, pz = x + dx * i + (w if dz else 0), z + dz * i + (w if dx else 0)
            if m["lago"][px, pz] or i < 3:
                put(px, y, pz, "spruce_planks" if abs(w) < 2 else "dark_oak_planks"); ocupado[px, pz] = True
                put(px, y + 1, pz, "air")
                if abs(w) == 2 and i % 6 == 3:
                    for q in range(y - 1, H[px, pz], -1):
                        put(px, q, pz, "stripped_spruce_log[axis=y]")
                    put(px, y + 1, pz, "spruce_fence"); put(px, y + 2, pz, "lantern[hanging=false]")
    ex, ez = x + dx * (n + ponta - 1), z + dz * (n + ponta - 1)
    for a in range(-ponta - 1, ponta + 2):
        for b in range(-ponta - 1, ponta + 2):
            r = math.hypot(a, b)
            if r <= ponta + .4:
                put(ex + a, y, ez + b, "dark_oak_planks" if r > ponta - .7 else "spruce_planks"); ocupado[ex + a, ez + b] = True
                if r > ponta - .5 and not (dx and b in (-1, 0, 1) and a * dx < 0) and not (dz and a in (-1, 0, 1) and b * dz < 0):
                    put(ex + a, y + 1, ez + b, "spruce_fence")
    gazebo(ex, y, ez, 3)


def gazebo(x, y, z, r=4, telhado="dark_oak"):
    for a, b in ((-r, -r), (-r, r), (r, -r), (r, r)):
        box(x + a, y + 1, z + b, x + a, y + 4, z + b, "stripped_dark_oak_log[axis=y]")
    for h in range(r + 1):
        q = r + 1 - h
        for a in range(-q, q + 1):
            for b in range(-q, q + 1):
                if max(abs(a), abs(b)) == q:
                    f = "east" if a == -q else "west" if a == q else "south" if b == -q else "north"
                    put(x + a, y + 5 + h, z + b, am.st(telhado, f) if q else f"{telhado}_slab[type=bottom,waterlogged=false]")
    put(x, y + 5 + r - 1, z, "lantern[hanging=true]") if livre(x, y + 5 + r - 1, z) else None


def cachoeiras(m):
    H = m["H"]
    for cx, topo_ in m["quedas"].items():
        for z in range(344, 392):
            for x in range(cx - 3, cx + 4):
                put(x, topo_ - 1, z, "clay"); put(x, topo_, z, "water"); put(x, topo_ + 1, z, "air"); ocupado[x, z] = True
        for x in range(cx - 3, cx + 4):
            z = 392
            put(x, topo_, z, "water[level=1]")
            for y in range(topo_ - 1, MAR, -1):
                put(x, y, z, "water[level=8]")
            for y in range(MAR + 1, topo_):
                put(x, y, 391, "mossy_cobblestone" if (x * 3 + y) % 4 else "stone")
        for lado in (-1, 1):                                  # rochedos que abraçam a queda
            for q in range(5):
                nt.rocha(cx + lado * (7 + q), H[cx + lado * (7 + q), 393 + q % 3], 393 + q % 3, rng.uniform(2.6, 4.6))
        for x in range(cx - 9, cx + 10):                      # espuma e nenúfares
            for z in range(396, 405):
                if m["rio"][x, z] and rng.random() < .1:
                    put(x, MAR + 1, z, "lily_pad")


def mirante(m, x, z, titulo):
    y = topo(m, x, z)
    for a in range(-6, 7):
        for b in range(-6, 7):
            r = math.hypot(a, b)
            if r <= 6.3:
                box(x + a, y - 6, z + b, x + a, y, z + b, "stone_bricks" if r > 5.2 else "stone")
                put(x + a, y, z + b, "polished_andesite" if (a + b) % 2 else "stone_bricks"); box(x + a, y + 1, z + b, x + a, y + 8, z + b, "air")
                if r > 5.4 and not (abs(a) <= 1):
                    put(x + a, y + 1, z + b, "stone_brick_wall")
                ocupado[x + a, z + b] = True
                m["H"][x + a, z + b] = y
    gazebo(x, y, z, 3)
    placa(x - 3, y + 2, z - 2, "north", ["MIRANTE"] + titulo) if livre(x - 3, y + 2, z - 2) else None
    nt.banco(x + 4, y + 1, z, "west"); nt.banco(x - 4, y + 1, z + 2, "east")


def praca(m):
    """Praça central ao sul do lago: fonte, bancos, canteiros, mercado e pavilhão. A Estação Central fica embaixo."""
    x0, z0 = PRACA
    y = 64
    for a in range(-36, 37):
        for b in range(-30, 31):
            r = math.hypot(a, b * 1.15)
            if r <= 33:
                x, z = x0 + a, z0 + b
                an = math.degrees(math.atan2(b, a)) % 45
                bl = "polished_andesite" if r > 31 or 16 < r < 17.5 else "smooth_stone" if an < 3 or an > 42 else ("stone_bricks", "stone_bricks", "andesite", "mossy_stone_bricks")[(a * 7 + b * 3) % 4]
                box(x, y + 1, z, x, y + 12, z, "air"); put(x, y, z, bl); ocupado[x, z] = True
                m["H"][x, z] = y
    for a in range(-9, 10):                                   # fonte em três andares
        for b in range(-9, 10):
            r = math.hypot(a, b)
            if r <= 9.2:
                put(x0 + a, y, z0 + b, "prismarine_bricks" if (a + b) % 5 else "sea_lantern")
                put(x0 + a, y + 1, z0 + b, "smooth_quartz" if r > 8.2 else "water")
            if r <= 4.4:
                put(x0 + a, y + 3, z0 + b, "quartz_bricks" if r > 3.4 else "water"); put(x0 + a, y + 2, z0 + b, "quartz_bricks" if r <= 3.4 else get(x0 + a, y + 2, z0 + b))
    box(x0, y + 3, z0, x0, y + 6, z0, "quartz_pillar[axis=y]"); put(x0, y + 7, z0, "water")
    for dx, dz in k.DIRS.values():
        put(x0 + dx, y + 7, z0 + dz, "water[level=1]")
        for q in range(4, 7):
            put(x0 + dx, y + q, z0 + dz, "water[level=8]")
    for q in range(16):
        a = q * math.pi / 8 + .2
        x, z = round(x0 + 13 * math.cos(a)), round(z0 + 13 * math.sin(a))
        f = ("west" if math.cos(a) > 0 else "east") if abs(math.cos(a)) > abs(math.sin(a)) else ("north" if math.sin(a) > 0 else "south")
        if q % 2:
            nt.banco(x, y + 1, z, f)
        else:
            nt.poste(x, y + 1, z)
    for q in range(8):
        a = q * math.pi / 4 + math.pi / 8
        x, z = round(x0 + 24 * math.cos(a)), round(z0 + 21 * math.sin(a))
        for i in range(-3, 4):
            for j in range(-3, 4):
                if math.hypot(i, j) <= 3.2:
                    put(x + i, y + 1, z + j, "grass_block[snowy=false]" if math.hypot(i, j) <= 2.3 else "stone_brick_slab[type=bottom,waterlogged=false]")
                    if math.hypot(i, j) <= 2.3 and (i or j):
                        put(x + i, y + 2, z + j, rng.choice(nt.FLORES))
        (nt.cerejeira if q % 2 else nt.carvalho)(x, y + 2, z, 8)
    # mercado: seis bancas de toldo listrado a oeste
    for i in range(6):
        x, z = x0 - 62 + (i % 3) * 9, z0 - 10 + (i // 3) * 14
        c = ("red", "yellow", "lime", "light_blue", "orange", "magenta")[i]
        yy = 64
        for a in range(-1, 8):
            for b in range(-1, 7):
                box(x + a, yy + 1, z + b, x + a, yy + 7, z + b, "air"); put(x + a, yy, z + b, "stone_bricks" if (a + b) % 3 else "andesite")
                put(x + a, yy - 1, z + b, "dirt"); m["H"][x + a, z + b] = yy; ocupado[x + a, z + b] = True
        for a, b in ((0, 0), (6, 0), (0, 5), (6, 5)):
            box(x + a, yy + 1, z + b, x + a, yy + 3, z + b, "spruce_fence")
        for a in range(7):
            for b in range(6):
                put(x + a, yy + 4 + (1 if 1 < b < 4 else 0), z + b, f"{c}_wool" if a % 2 else "white_wool")
        for a in range(1, 6):
            put(x + a, yy + 1, z + 5 if i < 3 else z, am.BAR if a % 2 else am.sl("spruce"))
        put(x + 2, yy + 1, z + 2, am.BAR); put(x + 3, yy + 1, z + 2, "composter[level=0]"); put(x + 4, yy + 1, z + 2, "hay_block[axis=y]")
        put(x + 3, yy + 4, z + 2, "lantern[hanging=true]")
    # pavilhão social a leste: teto verde sobre pilares, mesas, churrasqueira e palco
    xa, za, xb, zb = x0 + 42, z0 - 14, x0 + 74, z0 + 14
    box(xa, 65, za, xb, 74, zb, "air"); box(xa, 63, za, xb, 63, zb, "stone"); box(xa, 64, za, xb, 64, zb, "spruce_planks")
    for x in range(xa, xb + 1):
        for z in range(za, zb + 1):
            ocupado[x, z] = True; m["H"][x, z] = 64
            bd = x in (xa, xb) or z in (za, zb)
            put(x, 71, z, "dark_oak_planks"); put(x, 72, z, "dark_oak_slab[type=bottom,waterlogged=false]" if bd else "grass_block[snowy=false]")
            if not bd and rng.random() < .3:
                nt.folhagem_no_chao(x, 73, z)
            if bd and ((x - xa) % 8 == 0 and (z - za) % 7 == 0):
                box(x, 65, z, x, 70, z, "stripped_dark_oak_log[axis=y]")
            if not bd and x % 6 == 2 and z % 6 == 2:
                put(x, 71, z, "sea_lantern")
    am.mobiliar(am.retangulo(xa + 2, za + 2, xb - 12, zb - 2), 65, 6, "restaurante", nome="PAVILHÃO SOCIAL", piso=False, luz=None)
    box(xb - 9, 65, za + 4, xb - 2, 65, zb - 4, "dark_oak_planks"); am._piano(xb - 6, 66, z0); put(xb - 6, 66, z0 + 5, "bell[attachment=floor,facing=west,powered=false]")
    placa(xa + 8, 67, za - 1, "north", ["PAVILHÃO", "SOCIAL"])


def horta(m, x1, z1, nx=3, nz=2):
    """Jardins comunitários: canteiros de colheita madura com cercas baixas."""
    y = 64
    for x in range(x1 - 3, x1 + nx * 12 + 2):
        for z in range(z1 - 3, z1 + nz * 12 + 2):
            box(x, y + 1, z, x, y + 7, z, "air"); put(x, y, z, "dirt_path"); put(x, y - 1, z, "dirt"); m["H"][x, z] = y; ocupado[x, z] = True
    pl = ("wheat[age=7]", "carrots[age=7]", "potatoes[age=7]", "beetroots[age=3]", "flor", "sweet_berry_bush[age=3]")
    for i in range(nx):
        for j in range(nz):
            a, b = x1 + i * 12, z1 + j * 12
            pp = pl[(i + j * nx) % 6]
            for x in range(a, a + 9):
                for z in range(b, b + 9):
                    bd = x in (a, a + 8) or z in (b, b + 8)
                    if bd:
                        put(x, y, z, "stripped_spruce_log[axis=y]"); continue
                    if x == a + 4 and z == b + 4:
                        put(x, y, z, "water"); put(x, y + 1, z, "lily_pad"); continue
                    if pp == "flor":
                        put(x, y, z, "grass_block[snowy=false]"); put(x, y + 1, z, nt.FLORES[(x + z) % len(nt.FLORES)])
                    elif "berry" in pp:
                        put(x, y, z, "grass_block[snowy=false]"); put(x, y + 1, z, pp) if (x + z) % 2 else None
                    else:
                        put(x, y, z, "farmland[moisture=7]"); put(x, y + 1, z, pp)
            put(a, y + 1, b, "spruce_fence"); put(a, y + 2, b, "lantern[hanging=false]")
    placa_solta(x1 + 4, y + 1, z1 - 2, 8, ["JARDINS", "COMUNITÁRIOS", "", "colha e replante"])


def placa_solta(x, y, z, rot, linhas, cor="white"):
    put(x, y, z, f"dark_oak_sign[rotation={rot},waterlogged=false]", k.nbt_placa(linhas, cor))


def terrenos(m):
    """Os terrenos ficam vazios e nivelados; o limite é uma mureta baixa com lampiões e arbustos nos cantos."""
    for nome, (x, z, h) in t.TERRENOS.items():
        c = CORES[nome]
        L = t.LADO
        for i in range(-1, L + 1):
            for px, pz in ((x + i, z - 1), (x + i, z + L), (x - 1, z + i), (x + L, z + i)):
                y = m["H"][px, pz]
                ocupado[px, pz] = True
                canto = (px in (x - 1, x + L)) and (pz in (z - 1, z + L))
                meio = abs(i - L // 2) <= 5                       # entrada livre no meio de cada lado
                if meio and not canto:
                    put(px, y, pz, "polished_andesite"); continue
                if canto:
                    box(px, y + 1, pz, px, h + 3, pz, "stone_bricks"); put(px, h + 4, pz, f"{c}_concrete"); put(px, h + 5, pz, "lantern[hanging=false]")
                elif i % 12 == 6:
                    put(px, y + 1, pz, "stone_brick_wall"); put(px, y + 2, pz, "lantern[hanging=false]")
                elif i % 12 in (5, 7):
                    put(px, y + 1, pz, nt.folha("azalea" if i % 24 > 12 else "flowering_azalea"))
                else:
                    put(px, y + 1, pz, "stone_brick_slab[type=bottom,waterlogged=false]")
        m["H"][x:x + L, z:z + L] = h
        ocupado[x:x + L, z:z + L] = True


def recepcao(m, ctx):
    """Construção pequena de boas-vindas entre o portal sul e a praça."""
    x0, z0 = RECEP
    y = 64
    box(x0 - 16, y + 1, z0 - 10, x0 + 16, y + 14, z0 + 10, "air")
    for x in range(x0 - 17, x0 + 18):
        for z in range(z0 - 11, z0 + 12):
            put(x, y - 1, z, "stone"); put(x, y, z, "polished_andesite" if (x + z) % 4 else "smooth_stone"); m["H"][x, z] = y; ocupado[x, z] = True
    box(x0 - 14, y, z0 - 8, x0 + 14, y, z0 + 8, "spruce_planks")
    for x in range(x0 - 14, x0 + 15):                          # paredes de vidro e madeira, abertas ao norte e ao sul
        for z in (z0 - 8, z0 + 8):
            if abs(x - x0) > 3:
                box(x, y + 1, z, x, y + 5, z, "stripped_dark_oak_log[axis=y]" if (x - x0) % 5 == 4 or abs(x - x0) == 14 else "glass")
    for z in range(z0 - 7, z0 + 8):
        for x in (x0 - 14, x0 + 14):
            box(x, y + 1, z, x, y + 5, z, "spruce_planks" if (z - z0) % 7 else "stripped_dark_oak_log[axis=y]")
    for x in range(x0 - 16, x0 + 17):
        for z in range(z0 - 10, z0 + 11):
            bd = abs(x - x0) == 16 or abs(z - z0) == 10
            put(x, y + 6, z, "dark_oak_planks" if not (x % 5 == 2 and z % 5 == 0) else "sea_lantern")
            put(x, y + 7, z, "dark_oak_slab[type=bottom,waterlogged=false]" if bd else "grass_block[snowy=false]")
            if not bd and rng.random() < .3:
                nt.folhagem_no_chao(x, y + 8, z)
    # regras: dez placas editáveis (sem cera) na parede oeste e um livro editável no atril
    for i, r in enumerate(REGRAS):
        zz = z0 - 5 + (i % 5) * 2
        yy = y + 4 - 2 * (i // 5)
        put(x0 - 13, yy, zz, "dark_oak_wall_sign[facing=east,waterlogged=false]", k.nbt_placa([f"— Regra —"] * 0 + (r.split("|") + [""] * 4)[:4], "white", True, encerada=False))
        put(x0 - 14, yy, zz, "dark_oak_planks")
    put(x0 - 13, y + 5, z0, "dark_oak_wall_sign[facing=east,waterlogged=false]", k.nbt_placa(["REGRAS DA", "SOCIEDADE", "VIVERDE"], "yellow", True, False))
    atril(x0 - 10, y + 1, z0 - 4, "east", "Regras", ["REGRAS DA SOCIEDADE VIVERDE\n\n" + "\n\n".join(REGRAS_LIVRO[a:b])
          for a, b in ((0, 3), (3, 6), (6, 8), (8, 10))], escrito=False)
    atril(x0 - 10, y + 1, z0 + 4, "east", "Guia do novo membro", [
        "BEM-VINDO AO VIVERDESRV!\n\nLeia as regras, pegue seu kit no baú e siga a trilha para o norte até a praça.",
        "COMO ANDAR\n\nA Estação Central fica embaixo da praça. Escolha o destino no painel e o carrinho leva você.",
        "LUGARES\n\nBase da União: no alto da montanha, do outro lado do lago.\n\nArena PvP: ilha a leste, pela Linha Vermelha.",
        "TERRENOS\n\nSão dez, cada um com a sua cor nos cantos. O mapa da parede mostra onde fica cada um."])
    # mapa da vila em blocos na parede leste: cada pixel = 32 blocos
    W, Hh = 15, 5
    for i in range(W):
        for j in range(5):
            pass
    mapa(m, x0 + 14, y + 1, z0)
    # monumento: anel dourado sobre pedestal (símbolo da União) e nome oficial
    for q in range(24):
        a = q * math.pi / 12
        put(round(x0 + 3 * math.cos(a)), y + 6 - 6 + 1, z0, get(x0, y + 1, z0))
    box(x0 - 1, y + 1, z0 - 1, x0 + 1, y + 1, z0 + 1, "polished_blackstone"); put(x0, y + 2, z0, "gold_block"); put(x0, y + 3, z0, "lantern[hanging=false]")
    for s, f in ((1, "south"), (-1, "north")):
        placa(x0, y + 2, z0 + s, f, ["ViverdeSRV", "dez amigos,", "um só mundo"], cor="yellow")
    # fachadas
    for zf, sul in ((z0 + 10, True), (z0 - 10, False)):
        box(x0 - 16, y + 8, zf, x0 + 16, y + 13, zf, "dark_oak_planks")
        letras(x0, y + 8, zf + (1 if sul else -1), "BEM VINDO", "white_concrete", sul)
    # baú de boas-vindas e caminho para a Base
    put(x0 + 10, y + 1, z0 - 5, "chest[facing=west,type=single,waterlogged=false]"); ctx["baus"].append(((x0 + 10, y + 1, z0 - 5), "boasvindas"))
    placa(x0 + 9, y + 1, z0 - 6, "south", ["KIT DE", "BOAS-VINDAS", "", "1 por pessoa"])
    placa(x0 - 5, y + 3, z0 - 9, "north", ["BASE DA UNIÃO", "siga em frente,", "contorne o lago", "e suba a escada"])
    placa(x0 + 5, y + 3, z0 - 9, "north", ["ESTAÇÃO", "CENTRAL", "embaixo da", "praça, à frente"])
    for q in ((x0 + 6, z0 - 4), (x0 + 6, z0 + 4)):
        am._sofa(q[0], y + 1, q[1], "quartz")
    ctx["pontos"]["Recepção"] = (x0, y + 1, z0)
    # portal monumental VIVERDE ao sul, onde todo mundo nasce
    zp = 1052
    for s in (-1, 1):
        for q in range(26):
            w = 5 - q // 7
            box(x0 + s * 20 - w, y + 1 + q, zp - w, x0 + s * 20 + w, y + 1 + q, zp + w, ("stripped_dark_oak_log[axis=y]" if q % 6 == 0 else "white_concrete"))
            if q % 6 == 3:
                for a, b in ((w + 0, 0), (-w, 0), (0, w), (0, -w)):
                    put(x0 + s * 20 + a, y + 1 + q, zp + b, "sea_lantern")
        nt.carvalho(x0 + s * 20, y + 27, zp, 7)
    for x in range(x0 - 17, x0 + 18):
        h = round(6 * (1 - ((x - x0) / 18) ** 2))
        box(x, y + 14 + h, zp - 1, x, y + 21 + h // 2, zp + 1, "white_concrete"); box(x, y + 22 + h // 2, zp - 1, x, y + 22 + h // 2, zp + 1, "dark_oak_planks")
    box(x0 - 17, y + 15, zp - 1, x0 + 17, y + 23, zp + 1, "white_concrete"); box(x0 - 17, y + 14, zp - 1, x0 + 17, y + 14, zp + 1, "sea_lantern")
    letras(x0, y + 17, zp + 2, "VIVERDE", "green_concrete"); letras(x0, y + 17, zp - 2, "VIVERDE", "green_concrete", sul=False)
    ctx["pontos"]["Portal de entrada (nascimento)"] = (x0, y + 1, zp + 16)
    ctx["spawn"] = (x0, y + 1, zp + 16)


def mapa(m, x, y, z0):
    """Mapa em relevo de blocos: 15 de largura por 5 de altura, com a cor de cada terreno."""
    put(x, y, z0, get(x, y, z0))
    W = 15
    for i in range(W):
        for j in range(5):
            mx = int(150 + (i + .5) * 720 / W); mz = int(160 + (j + .5) * 800 / 5)
            c = "green_concrete"
            if m["lago"][mx, mz]:
                c = "blue_concrete"
            elif m["d"][mx, mz] > 10 and m["lotes"][mx, mz] == 0:
                c = "gray_concrete"
            l = m["lotes"][max(0, mx - 20):mx + 21, max(0, mz - 60):mz + 61]
            if l.max() and c != "blue_concrete":
                v = np.bincount(l[l > 0]).argmax()
                if (l == v).mean() > .35:
                    c = list(CORES.values())[v - 1] + "_concrete"
            if abs(mx - 512) < 30 and mz < 330:
                c = "gold_block"
            put(x, y + 4 - j, z0 - 7 + i, c)
    for i, (nome, c) in enumerate(CORES.items()):
        zz = z0 - 6 + (i % 5) * 3
        yy = y + 1 if i < 5 else y + 2
        placa(x - 1, yy, zz, "west", ["TERRENO"] + nome.split(" ", 1), cor=c)
    placa(x - 1, y + 3, z0, "west", ["MAPA DA VILA", "dourado: União", "azul: lago"], cor="yellow")


def escadaria(m):
    """Escadaria monumental do vale ao portal da Base da União, no eixo da entrada."""
    H = m["H"]
    z1, z2 = 404, 318
    y1, y2 = topo(m, CX, z1), t.PLATO
    n = y2 - y1
    passo = (z1 - z2) / n
    for i in range(z1 - z2 + 1):
        z = z1 - i
        nivel = min(n, int(i / passo))
        sobe = i and int((i - 1) / passo) != int(i / passo)
        y = y1 + nivel
        for x in range(CX - 9, CX + 10):
            box(x, max(40, min(H[x, z], y) - 4), z, x, y, z, "stone_bricks")
            box(x, y + 1, z, x, y + 22, z, "air")
            a = abs(x - CX)
            if a <= 5:
                if sobe:
                    put(x, y, z, am.st("stone_brick" if a else "polished_andesite", "north"))
                else:
                    put(x, y, z, "polished_andesite" if a in (0, 5) else "stone_bricks")
            elif a <= 8:
                put(x, y, z, "grass_block[snowy=false]"); put(x, y + 1, z, rng.choice(nt.FLORES) if rng.random() < .7 else "short_grass")
            else:
                put(x, y + 1, z, "stone_brick_wall")
                if i % 8 == 0:
                    put(x, y + 1, z, "stone_bricks"); put(x, y + 2, z, "lantern[hanging=false]")
            ocupado[x, z] = True
            H[x, z] = y


def trilhas(m):
    # eixo: portal -> recepção -> praça
    larga = [("stone_bricks", 4), ("andesite", 2), ("mossy_stone_bricks", 1), ("polished_andesite", 1)]
    trilha(m, [(512, 1100), (512, 1072), (512, 1040), (512, 998)], 4.2, larga)
    trilha(m, [(512, 973), (510, 955), (512, 937)], 4.2, larga)
    # volta do lago
    trilha(m, [(512, 874), (440, 846), (375, 800), (350, 735), (344, 670), (356, 612), (376, 580), (440, 566), (512, 560), (590, 566), (650, 580),
               (672, 612), (684, 670), (676, 740), (650, 800), (585, 846), (512, 874)], 2.6)
    trilha(m, [(512, 560), (512, 500), (512, 430), (512, 405)], 3.4, larga)
    # acesso a cada terreno, sempre pelo lado do lago
    for a, b in (((350, 735), (278, 735)), ((345, 660), (278, 611)), ((375, 800), (290, 856)), ((376, 580), (290, 486)), ((512, 500), (480, 491)), ((512, 500), (544, 491)),
                 ((676, 735), (745, 730)), ((684, 660), (745, 604)), ((650, 800), (733, 860)), ((650, 580), (733, 480))):
        mx, mz = (a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + 6
        trilha(m, [a, (mx, mz), b], 2)
    # volta externa, atrás dos terrenos, e subida aos mirantes
    trilha(m, [(478, 905), (420, 925), (330, 930), (230, 935), (166, 900), (160, 780), (160, 660), (165, 540), (172, 430), (260, 418), (340, 432)], 1.8)
    trilha(m, [(546, 905), (600, 925), (700, 930), (800, 935), (856, 900), (862, 780), (862, 660), (860, 540), (850, 430), (770, 410), (686, 432)], 1.8)


def subida(m, a, b, titulo):
    """Trilha em zigue-zague até um mirante, evitando rampas fortes."""
    H = m["H"]
    S = 3
    ini, fim = (a[0] // S, a[1] // S), (b[0] // S, b[1] // S)
    fila, custo, veio = [(0, ini)], {ini: 0}, {}
    while fila:
        _, c = heapq.heappop(fila)
        if c == fim:
            break
        for dx in (-1, 0, 1):
            for dz in (-1, 0, 1):
                d = (c[0] + dx, c[1] + dz)
                if not (dx or dz) or not (5 < d[0] * S < NX - 5 and 5 < d[1] * S < NZ - 5):
                    continue
                X, Z = d[0] * S, d[1] * S
                if m["lotes"][X, Z] or m["rio"][X, Z]:
                    continue
                dh = abs(int(H[X, Z]) - int(H[c[0] * S, c[1] * S]))
                nc = custo[c] + math.hypot(dx, dz) * (1 + (dh / S * 2.6) ** 3) + (6 if ocupado[X, Z] and not caminho[X, Z] else 0)
                if nc < custo.get(d, 1e18):
                    custo[d] = nc; veio[d] = c
                    heapq.heappush(fila, (nc + math.dist(d, fim), d))
    p, c = [], fim
    while c in veio:
        p.append((c[0] * S, c[1] * S)); c = veio[c]
    p = [a] + p[::-1][3::4] + [b]
    trilha(m, p, 1.7, [("coarse_dirt", 3), ("dirt_path", 3), ("gravel", 1), ("stone", .6)])


def vegetacao(m):
    """Árvores com folhas persistentes; nenhuma muda, trepadeira ou planta que cresça sozinha."""
    H = m["H"]
    dens = k.ruido(60, 77, 3)
    gy = m["gy"]
    pts, malha = [], {}
    r = np.random.default_rng(12)
    proib = ocupado.copy()
    for _ in range(52000):
        x, z = int(r.integers(8, NX - 8)), int(r.integers(8, NZ - 8))
        if H[x, z] <= MAR + 1 or m["lotes"][x, z] or m["ru"][x, z] < 96 or m["ra"][x, z] < 124:
            continue
        serra = m["d"][x, z] > 6 or m["costa_a"][x, z] > 0
        if (H[x, z] < MAR + 6 and (m["costa"][x, z] < 16 and m["costa_a"][x, z] < 14)) or gy[x, z] > 2.6:
            continue
        if r.random() > (dens[x, z] * 1.25 if serra else .16 + .3 * (dens[x, z] > .6)):
            continue
        folga = 5 if serra else 8
        cel = (x // 8, z // 8)
        if any(math.hypot(x - a, z - b) < folga for i in (-1, 0, 1) for j in (-1, 0, 1) for a, b in malha.get((cel[0] + i, cel[1] + j), ())):
            continue
        a, b = max(0, x - 4), max(0, z - 4)
        if proib[a:x + 5, b:z + 5].any():
            continue
        l = m["lotes"][max(0, x - 8):x + 9, max(0, z - 8):z + 9]
        if l.any():
            continue
        malha.setdefault(cel, []).append((x, z)); pts.append((x, z, serra))
    for x, z, serra in pts:
        y = int(H[x, z]) + 1
        if not livre(x, y, z):
            continue
        q = rng.random()
        perto = m["dl"][x, z] < 14 and not serra
        if perto:
            nt.salgueiro(x, y, z) if q < .5 else nt.cerejeira(x, y, z, rng.randint(8, 11))
        elif serra:
            alto = H[x, z] > 96
            if q < (.85 if alto else .45):
                nt.pinheiro(x, y, z, rng.randint(11, 20))
            elif q < .92:
                nt.carvalho(x, y, z, rng.randint(9, 15))
            else:
                nt.betula(x, y, z, rng.randint(9, 13))
        else:
            (nt.carvalho if q < .4 else nt.betula if q < .62 else nt.cerejeira if q < .85 else nt.pinheiro)(x, y, z, rng.randint(8, 13))
    # praias da ilha da arena
    # rasteiras: flores em manchas, capim e arbustos
    man = k.ruido(14, 55, 2)
    rr = r.random((NX, NZ))
    gr = [i for i, p in enumerate(k.paleta) if k.base(p) in ("grass_block", "moss_block", "podzol")]
    ok = (H > MAR) & ~ocupado & (m["lotes"] == 0) & (m["ru"] > 92)
    xs, zs = np.nonzero(ok & (rr < .34))
    ys = H[xs, zs]
    sel = np.isin(k.g[xs, ys, zs], gr) & (k.g[xs, np.minimum(ys + 1, k.YMAX), zs] == 0)
    ids = [B(f) for f in nt.FLORES]
    capim, samamb = B("short_grass"), B("fern")
    q = r.random(len(xs))
    esp = (man[xs, zs] * 97).astype(int) % len(ids)
    for x, y, z, w, e in zip(xs[sel], ys[sel], zs[sel], q[sel], esp[sel]):
        k.g[x, y + 1, z] = ids[e] if man[x, z] > .6 and w < .5 else (capim if w < .85 else samamb)
    n = 0
    for x, z in zip(*np.nonzero(ok & (rr > .996))):
        y = int(H[x, z]) + 1
        if k.g[x, y - 1, z] in gr:
            if rng.random() < .75:
                nt.arbusto(int(x), y, int(z))
            elif gy[x, z] < 2:
                nt.rocha(int(x), y - 1, int(z), rng.uniform(1.4, 2.6))
            n += 1
    # nenúfares e juncos na margem
    for x, z in zip(*np.nonzero(m["lago"] & (m["da"] < 7) & (rr < .035))):
        put(int(x), MAR + 1, int(z), "lily_pad")
    return len(pts)


def fazer(m, ctx):
    rng.seed(7)
    cachoeiras(m)
    ocupado[m["lago"] | m["rio"]] = True
    ocupado[(m["ru"] < 90) | (m["ra"] < 122)] = True
    terrenos(m)
    trilhas(m)
    escadaria(m)
    for i, (x, z, de, tit) in enumerate(((118, 760, (160, 700), ["pôr do sol"]), (905, 700, (862, 700), ["nascer do sol", "e Arena"]), (300, 330, (300, 420), ["vale oeste"]), (742, 330, (742, 408), ["vale leste"]))):
        subida(m, de, (x, z), tit); mirante(m, x, z, tit)
        ctx["pontos"]["Mirante: " + " ".join(tit)] = (x, topo(m, x, z) + 1, z)
    # travessias dos rios
    for cx in t.RIOS:
        for zc in (470,):
            xs = [x for x in range(cx - 25, cx + 26) if m["rio"][x, zc]]
            if xs:
                a, b = min(xs) - 5, max(xs) + 5
                ponte(m, (a, zc), (b, zc), 2, arco=3)
    for lado in (0, 1):                                      # a volta do lago cruza a foz dos rios
        for zc in range(560, 625):
            pass
    cruz = [(int(x), int(z)) for x, z in zip(*np.nonzero(m["rio"] & (np.abs(t.Z - 585) < 34))) if ocupado[x, z]]
    foz(m)
    praca(m)
    horta(m, 398, 950); horta(m, 590, 950)
    recepcao(m, ctx)
    for x, z, dx, dz in ((512, 806, 0, -1), (362, 700, 1, 0), (662, 720, -1, 0)):
        while not m["lago"][x, z]:
            x, z = x + dx, z + dz
        pier(m, x - 2 * dx, z - 2 * dz, dx, dz)
    # ilha do lago: ponte e gazebo
    yi = topo(m, 575, 655)
    gazebo(575, yi, 655, 4); nt.salgueiro(566, topo(m, 566, 662) + 1, 662); nt.cerejeira(584, topo(m, 584, 648) + 1, 648, 8)
    z = 640
    while m["lago"][575, z]:
        z -= 1
    ponte(m, (575, z - 1), (575, 645), 2, arco=4)
    trilha(m, [(575, z - 1), (578, 570)], 1.8)
    ctx["pontos"].update({"Praça central": (512, 65, 925), "Ilha do lago": (575, yi + 1, 655)})
    for nome, (x, z, h) in t.TERRENOS.items():
        ctx["terrenos"][nome] = dict(cor=CORES[nome], x1=x, z1=z, x2=x + t.LADO - 1, z2=z + t.LADO - 1, y=h + 1)


def foz(m):
    """Pontes onde as trilhas cruzam os rios."""
    vis = np.zeros((NX, NZ), bool)
    from scipy import ndimage
    marc = _cruz(m)
    lab, n = ndimage.label(marc, np.ones((3, 3)))
    for i in range(1, n + 1):
        xs, zs = np.nonzero(lab == i)
        if len(xs) < 6:
            continue
        zc = int(np.median(zs))
        ln = [x for x in range(xs.min() - 14, xs.max() + 15) if m["rio"][x, zc] or m["lago"][x, zc]]
        a, b = min(ln) - 4, max(ln) + 4
        ponte(m, (a, zc), (b, zc), 2, arco=3)


_trilha_ant = trilha
_marca = np.zeros((NX, NZ), bool)


def _cruz(m):
    return _marca & m["rio"]


def trilha(m, pts, larg=2.2, piso=None, luzes=True):     # registra por onde passou, inclusive sobre a água
    antes = ocupado.copy()
    ocupado[m["rio"]] = False
    _trilha_ant(m, pts, larg, piso, luzes)
    _marca[:] |= ocupado & m["rio"]
    ocupado[:] |= antes
