"""Casa moderna do Guilherme (modelo da foto): volumes pretos em balanço, vidro, ripas de madeira, escadaria, pergolado e piscina.

A frente é para o sul (lago). No fundo da sala, uma estante com atril esconde a escada da base secreta."""
import ambientes as am
import maquinas as mq
import natureza as nt
import nucleo as k
import terreno as t
import vila
from nucleo import box, get, livre, placa, put, rng

X0, Z0, Y = t.TERRENOS["Megabase Guilherme"]
P = Y + 5                                   # piso do térreo, em cima do pódio de pedra
S = P + 9                                   # piso do andar de cima
R = S + 7                                   # começo da faixa do telhado
XA, XB, XC = X0 + 22, X0 + 57, X0 + 79      # volume da esquerda: XA..XB; volume da direita: XB+1..XC
ZF, ZT = Z0 + 78, Z0 + 38                   # frente do pódio e fundo da casa
CARACOL = (X0 + 50, Z0 + 41)
TUNEL = X0 + 52
ESCURO = ["polished_blackstone"] * 3 + ["deepslate_tiles", "deepslate_tiles", "blackstone", "polished_deepslate", "smooth_basalt", "gray_concrete", "brown_terracotta"]
PEDRA = ["stone_bricks"] * 6 + ["cobblestone", "andesite", "stone", "cracked_stone_bricks"]
VIDRO, MONT = "glass", "black_concrete"
FOLHA = "azalea_leaves[persistent=true]"
LUZ = "light[level=12,waterlogged=false]"


def esc(x1, y1, z1, x2, y2, z2):
    """Revestimento escuro com veios na vertical, como na foto."""
    for x in range(x1, x2 + 1):
        for z in range(z1, z2 + 1):
            b = ESCURO[(x * 7 + z * 13 + x * z) % len(ESCURO)]
            for y in range(y1, y2 + 1):
                put(x, y, z, b if (x * 3 + y * 5 + z) % 11 else "polished_blackstone")


def ped(x1, y1, z1, x2, y2, z2):
    for x in range(x1, x2 + 1):
        for y in range(y1, y2 + 1):
            for z in range(z1, z2 + 1):
                put(x, y, z, rng.choice(PEDRA))


def vidro(x1, z1, x2, z2, y, alt, passo=6):
    """Pano de vidro com montantes pretos e uma travessa no alto."""
    for x in range(x1, x2 + 1):
        for z in range(z1, z2 + 1):
            i = (x - x1) + (z - z1)
            for h in range(alt):
                put(x, y + h, z, MONT if i % passo == 0 or h == alt - 1 else VIDRO)


def laje(x1, z1, x2, z2, y, n):
    """Faixa preta com friso claro por cima, avançando um bloco."""
    esc(x1, y, z1, x2, y + n - 1, z2)
    for x in range(x1, x2 + 1):
        for z in range(z1, z2 + 1):
            if x in (x1, x2) or z in (z1, z2):
                put(x, y + n - 1, z, "stone_bricks")


def forro(x1, z1, x2, z2, y):
    box(x1, y, z1, x2, y, z2, "spruce_planks")
    for x in range(x1 + 2, x2, 5):
        for z in range(z1 + 2, z2, 5):
            put(x, y, z, "ochre_froglight[axis=y]")


def sala(x1, z1, x2, z2, y, alt, tema, nome, portas, abertos=()):
    """Paredes claras em volta (exceto lados em `abertos`), porta(s) e mobília. Coordenadas do vão livre."""
    for x in range(x1 - 1, x2 + 2):
        for z in range(z1 - 1, z2 + 2):
            borda = [f for f, c in (("west", x < x1), ("east", x > x2), ("north", z < z1), ("south", z > z2)) if c]
            if borda and not all(f in abertos for f in borda) and k.base(get(x, y, z)) in ("air", "light"):
                for h in range(alt):
                    put(x, y + h, z, "white_terracotta" if h % 5 else "stripped_birch_wood[axis=y]")
    ps = []
    for x, z, f in portas:
        box(x, y, z, x, y + 1, z, "air"); am.porta(x, y, z, "dark_oak", f); put(x, y + 2, z, "dark_oak_planks")
        dx, dz = k.DIRS[f]
        ps += [(x + dx, z + dz), (x - dx, z - dz)]
    am.mobiliar(am.retangulo(x1, z1, x2, z2), y, alt, tema, ps, nome=nome, luz=None)


def podio():
    ped(XA - 1, Y - 1, ZT - 2, XC, P, ZF); box(XA, Y, ZT - 1, XC - 1, P - 1, ZF - 1, "stone")
    ped(X0 + 3, Y - 1, ZT - 2, XA - 2, P, ZF); box(X0 + 4, Y, ZT - 1, XA - 2, P - 1, ZF - 1, "stone")
    for x in range(X0 + 3, XC + 1):
        for z in range(ZT - 2, ZF + 1):
            put(x, P, z, "stone_bricks" if x in (X0 + 3, XC) or z in (ZT - 2, ZF) else "polished_andesite" if (x + z) % 7 else "andesite")
    # escadaria da frente
    e1, e2 = X0 + 45, X0 + 55
    for i in range(5):
        z = ZF + 1 + i
        ped(e1 - 1, Y, z, e1 - 1, P - i, z); ped(e2 + 1, Y, z, e2 + 1, P - i, z)
        for x in range(e1, e2 + 1):
            box(x, Y, z, x, P - i - 1, z, "stone_bricks")
            put(x, P - i, z, am.st("stone_brick" if (x * 5 + z * 3) % 7 else "cobblestone", "north"))
    # degraus de arbusto à esquerda
    for i in range(4):
        z = ZF + 1 + i
        for x in range(XA + 1, e1 - 1):
            box(x, Y, z, x, P - i - 1, z, "rooted_dirt"); put(x, P - i, z, FOLHA)
            if (x * 7 + z * 3) % 9 == 0:
                put(x, P - i + 1, z, FOLHA)
    box(XA + 1, Y + 1, ZF + 5, e1 - 2, Y + 1, ZF + 5, "stripped_spruce_log[axis=x]"); box(XA + 1, Y, ZF + 5, e1 - 2, Y, ZF + 5, "stone_bricks")
    # floreira alta à direita
    ped(e2 + 2, Y, ZF + 1, e2 + 11, P + 1, ZF + 5); box(e2 + 3, P + 1, ZF + 1, e2 + 10, P + 1, ZF + 4, "grass_block[snowy=false]")
    for x in range(e2 + 3, e2 + 11):
        for z in range(ZF + 1, ZF + 5):
            q = (x * 5 + z * 7) % 4
            if q == 0: nt.alta(x, P + 2, z, "tall_grass")
            elif q == 1: put(x, P + 2, z, "fern")
            elif q == 2 and x % 3 == 0: put(x, P + 2, z, FOLHA)
    # guarda-corpo de vidro onde o pódio não tem escada nem floreira
    for z in range(ZT - 2, ZF + 1):
        put(XC, P + 1, z, "stone_brick_wall") if z % 6 == 0 else put(XC, P + 1, z, "glass_pane")
    for x in range(e2 + 12, XC):
        put(x, P + 1, ZF, "glass_pane")


def estrutura():
    # vão limpo
    box(XA, P + 1, ZT, XC - 1, R + 4, ZF, "air")
    # ---- térreo
    box(XA, P, ZT, XC - 1, P, ZF - 6, "dark_oak_planks")
    for x in range(XA + 1, XC - 1):
        for z in range(ZT + 1, ZF - 6):
            put(x, P, z, "smooth_stone" if x > XB else "spruce_planks")
    esc(XA, P + 1, ZT, XA + 3, P + 6, ZF - 2); box(XA + 4, P + 1, ZT + 1, XA + 4, P + 6, ZF - 7, "white_terracotta")     # parede cega e pilar da esquerda
    esc(XB - 2, P + 1, ZF - 6, XB, P + 6, ZF - 2)                                          # pilar do meio
    vidro(XA + 4, ZF - 6, XB - 3, ZF - 6, P + 1, 6)
    vidro(XB + 1, ZF - 10, XC - 4, ZF - 10, P + 1, 6); box(XB, P + 1, ZF - 10, XB, P + 6, ZF - 7, MONT)
    vidro(XC - 4, ZT + 1, XC - 4, ZF - 10, P + 1, 6)
    esc(XA, P + 1, ZT, XC - 4, P + 6, ZT)                                                  # fundo
    vidro(XB + 3, ZT, XC - 7, ZT, P + 1, 6)
    # ---- laje do meio e varanda
    laje(XA - 1, ZT - 1, XB + 1, ZF + 1, S - 2, 3); laje(XB + 1, ZT - 1, XC, ZF - 4, S - 2, 3)
    box(XA, S, ZT, XB, S, ZF, "dark_oak_planks"); box(XB + 1, S, ZT, XC - 1, S, ZF - 5, "dark_oak_planks")
    forro(XA + 4, ZT + 1, XB - 1, ZF - 7, S - 2); forro(XB, ZT + 1, XC - 5, ZF - 11, S - 2)
    # ---- andar de cima, esquerda (recuado, com varanda na frente)
    a = XA + 5
    esc(a, S + 1, ZT, a, S + 6, ZF - 8); esc(a, S + 1, ZT, XB, S + 6, ZT)
    vidro(a + 1, ZF - 8, XB - 3, ZF - 8, S + 1, 6)
    esc(XB - 2, S + 1, ZF - 8, XB, S + 6, ZF - 1)
    laje(XA - 1, ZT - 1, XB + 1, ZF, R, 3); forro(a + 1, ZT + 1, XB - 1, ZF - 9, R)
    for x in range(XA + 2, XB - 2, 5):
        for z in (ZF - 5, ZF - 2):
            put(x, R, z, "ochre_froglight[axis=y]")
    # ---- andar de cima, direita (caixa com ripas)
    esc(XC - 2, S + 1, ZT, XC - 1, S + 5, ZF - 5); esc(XB + 1, S + 1, ZT, XC - 1, S + 5, ZT)
    vidro(XB + 1, ZF - 9, XC - 3, ZF - 9, S + 1, 5)
    for x in range(XB + 1, XC - 2):
        put(x, S, ZF - 6, "moss_block"); put(x, S, ZF - 7, "moss_block")
        if (x - XB) % 2 == 1:
            box(x, S + 1, ZF - 5, x, S + 5, ZF - 5, "stripped_dark_oak_log[axis=y]")
        put(x, S + 1, ZF - 7, FOLHA) if x % 3 else nt.alta(x, S + 1, ZF - 7, "large_fern")
    laje(XB + 1, ZT - 1, XC, ZF - 4, S + 6, 3); forro(XB + 1, ZT + 1, XC - 3, ZF - 10, S + 6)
    for x in range(XA, XC):
        for z in range(ZT, ZF):
            for h in (R + 2, S + 8):
                if get(x, h, z).split(":")[-1].split("[")[0] in ESCURO:
                    put(x, h, z, "deepslate_tiles" if (x + z) % 9 else "polished_deepslate")
    box(XB - 6, R + 3, ZT + 6, XB + 2, R + 4, ZT + 12, "polished_blackstone")                 # casa de máquinas no telhado
    # guarda-corpo verde da varanda
    for x in range(XA - 1, XB + 2):
        put(x, S + 1, ZF + 1, FOLHA if (x * 7) % 11 < 5 else "dark_oak_fence")
    for z in range(ZF - 7, ZF + 1):
        put(XA - 1, S + 1, z, FOLHA if z % 4 == 0 else "dark_oak_fence"); put(XB + 1, S + 1, z, "dark_oak_fence") if z > ZF - 4 else None
    for z in range(ZT - 1, ZF - 7):
        put(XA - 1, S + 1, z, "dark_oak_fence")
    for x in range(XA - 1, a + 1):
        put(x, S + 1, ZT - 1, "dark_oak_fence")
    # portas de vidro
    for x, y, z, f in ((X0 + 49, P + 1, ZF - 6, "north"), (X0 + 44, S + 1, ZF - 8, "north")):
        box(x - 1, y, z, x + 2, y + 2, z, MONT); am.porta(x, y, z, "dark_oak", f, "left"); am.porta(x + 1, y, z, "dark_oak", f, "right")
    for z, f in ((ZF - 20, "west"),):
        box(XC - 4, P + 1, z - 1, XC - 4, P + 3, z + 2, MONT); am.porta(XC - 4, P + 1, z, "dark_oak", f, "right"); am.porta(XC - 4, P + 1, z + 1, "dark_oak", f, "left")


def piscina():
    """Piscina de borda infinita ao lado da casa: a água encosta no vidro da frente e aparece de quem chega."""
    x1, x2, z1, z2 = X0 + 5, X0 + 15, ZT + 4, ZF
    box(x1 - 1, P - 3, z1 - 1, x2 + 1, P, z2, "smooth_quartz"); box(x1, P - 2, z1, x2, P, z2 - 1, "water")
    box(x1, P - 2, z2, x2, P, z2, "light_blue_stained_glass")
    box(x1, P - 3, z1, x2, P - 3, z2 - 1, "light_blue_terracotta")
    for z in range(z1 + 2, z2 - 1, 5):
        for x in (x1 + 2, x2 - 2):
            put(x, P - 3, z, "sea_lantern")
    box(x1, P - 2, z1, x2, P - 2, z1 + 4, "smooth_quartz"); box(x1, P - 1, z1, x2, P - 1, z1, "smooth_quartz")      # parte rasa
    for x in range(x1, x2 + 1):
        put(x, P - 1, z1 + 1, "smooth_quartz_slab[type=bottom,waterlogged=true]") if x < x1 + 4 else None
    # deck de madeira
    for x in range(x2 + 2, XA - 1):
        for z in range(ZT - 1, ZF):
            put(x, P, z, "stripped_spruce_log[axis=z]" if x % 3 else "spruce_planks")
    for x in range(X0 + 4, XA - 1):
        for z in range(ZT - 1, z1 - 1):
            put(x, P, z, "stripped_spruce_log[axis=x]" if z % 3 else "spruce_planks")
    for z in range(ZT - 2, ZF + 1):
        put(X0 + 3, P + 1, z, "glass_pane")
    for x in range(x2 + 1, XA):
        put(x, P + 1, ZF, "glass_pane")
    # espreguiçadeiras e guarda-sóis
    for i, z in enumerate(range(z1 + 5, z2 - 4, 7)):
        for d in (0, 2):
            put(x2 + 3, P + 1, z + d, am.sl("quartz", False)); put(x2 + 4, P + 1, z + d, am.st("quartz", "east"))
        xg, zg = x2 + 4, z + 1
        box(xg, P + 1, zg, xg, P + 3, zg, "dark_oak_fence")
        for a in (-1, 0, 1):
            for b in (-1, 0, 1):
                put(xg + a, P + 4, zg + b, "white_wool" if (a + b) % 2 else "red_wool")
    # banheira quente e churrasqueira no fundo
    hx, hz = X0 + 5, ZT - 1
    put(XA - 3, P + 1, ZT - 1, "smoker[facing=south,lit=true]"); put(XA - 4, P + 1, ZT - 1, "smooth_quartz"); put(XA - 5, P + 1, ZT - 1, "smooth_quartz"); put(XA - 5, P + 2, ZT - 1, "potted_fern"); put(XA - 2, P + 1, ZT - 1, am.BAR)
    for a in (0, 3):
        put(hx + 2 + a, P + 1, hz + 1, am.st("spruce", "west")); put(hx + 3 + a, P + 1, hz + 1, am.sl("dark_oak")) if a == 0 else None


def interiores():
    y, u = P + 1, S + 1
    # ---- térreo: escada solta encostada no vidro da frente, como na foto
    x0, z1, z2 = XA + 6, ZF - 10, ZF - 8
    n = S - P
    box(x0 + 1, S - 2, z1, x0 + n + 1, S, z2, "air")
    for i in range(n):
        for z in range(z1, z2 + 1):
            put(x0 + i + 2, P + 1 + i, z, am.st("stone_brick", "east"))
            if i:
                put(x0 + i + 1, P + 1 + i - 0, z, "air"); put(x0 + i + 2, P + i, z, am.st("stone_brick", "west", True))
    for x in range(x0, x0 + n + 2):
        put(x, S + 1, z1 - 1, "dark_oak_fence")
    for z in range(z1 - 1, z2 + 1):
        put(x0, S + 1, z, "dark_oak_fence")
    for z in range(z1, z2 + 1):
        put(x0, S, z, "dark_oak_planks")
    box(x0 + 1, P + 1, z1 - 1, x0 + 1, P + 1, z1 - 1, "potted_bamboo")
    # salas do fundo, dos dois lados do corredor
    zf = ZT + 10                                                                       # última linha das salas de trás
    sala(XA + 5, ZT + 1, XA + 14, zf, y, 6, "escritorio", "ESCRITÓRIO", [(XA + 10, zf + 1, "north")])
    sala(XA + 16, ZT + 1, XA + 22, zf, y, 6, "banheiro", "LAVABO", [(XA + 19, zf + 1, "north")])
    # ---- passagem secreta: atrás da estante da sala
    cx, cz = CARACOL
    box(XA + 24, P + 1, ZT + 1, XB, P + 6, zf + 1, "white_terracotta")
    q = mq.Quadro(cx, P + 1, zf + 1, "west", "north")
    box(cx - 3, P - 2, zf - 2, cx + 1, P + 5, zf, "polished_deepslate")
    mach = mq.reg(mq.rs.porta_secreta_biblioteca(q))
    am.caracol(cx, cz, [60, P], "stone_brick", "stone_bricks")
    box(cx, P + 4, cz, cx + 5, P + 6, cz + 5, "polished_deepslate"); box(cx, P + 1, cz + 5, cx + 5, P + 3, cz + 5, "air")
    box(cx + 1, P + 1, cz + 6, cx + 5, P + 3, zf, "air"); box(cx, P + 1, zf, cx, P + 2, zf, "air")
    put(cx + 3, P + 4, zf - 1, "ochre_froglight[axis=y]")
    for x in range(XA + 25, XB):                                                        # parede de livros: a porta some no meio
        for h in range(6):
            if x != cx or h > 1:
                if k.base(get(x, y + h, zf + 1)) == "white_terracotta":
                    put(x, y + h, zf + 1, "bookshelf" if h < 4 else "dark_oak_planks")
    for x in range(cx - 3, cx + 4):                                                     # armário saliente: tampa o pistão de cima
        for h in (2, 3):
            put(x, y + h, zf + 2, "bookshelf" if h == 3 else "stripped_dark_oak_log[axis=x]")
    for x in (cx - 3, cx + 3):
        box(x, y, zf + 2, x, y + 1, zf + 2, "stripped_dark_oak_log[axis=y]")
    return mach


def tropical(x, y, z, alt):
    """Árvore alta de tronco com anéis e copa cheia, como as da foto."""
    for i in range(alt):
        put(x, y + i, z, "stripped_jungle_log[axis=y]" if i % 4 == 3 else "jungle_log[axis=y]")
    fo = "jungle_leaves[persistent=true]"
    for h, r in ((-2, 2), (-1, 3), (0, 3), (1, 2), (2, 1)):
        for a in range(-r, r + 1):
            for b in range(-r, r + 1):
                if a * a + b * b <= r * r + 1 and livre(x + a, y + alt + h, z + b):
                    put(x + a, y + alt + h, z + b, fo)


def estar():
    y, u = P + 1, S + 1
    zf = ZT + 10
    # sala de estar: sofás, tapete, lareira e televisão
    cx = X0 + 47
    for x in range(cx - 7, cx + 7):
        for z in range(ZF - 21, ZF - 13):
            if livre(x, y, z):
                put(x, y, z, "white_carpet" if x in (cx - 7, cx + 6) or z in (ZF - 21, ZF - 14) else "light_gray_carpet")
    for x in range(cx - 5, cx + 5):
        put(x, y, ZF - 14, am.st("quartz", "south"))
    for z in range(ZF - 19, ZF - 15):
        put(cx - 6, y, z, am.st("quartz", "west")); put(cx + 5, y, z, am.st("quartz", "east"))
    for x in range(cx - 2, cx + 2):
        put(x, y, ZF - 17, am.sl("dark_oak"))
    put(cx - 1, y + 1, ZF - 17, "potted_fern"); put(cx, y + 1, ZF - 17, "candle[candles=3,lit=true,waterlogged=false]")
    # lareira na parede cega da esquerda, com a televisão em cima
    xl = XA + 5
    for z in range(ZF - 24, ZF - 16):
        box(xl, y, z, xl, y + 5, z, "polished_deepslate")
    box(xl, y, ZF - 22, xl, y + 1, ZF - 19, "polished_blackstone_bricks"); 
    for z in (ZF - 21, ZF - 20):
        put(xl, y, z, "campfire[facing=east,lit=true,signal_fire=false,waterlogged=false]"); put(xl, y - 1, z, "netherrack"); put(xl, y + 1, z, "air")
    box(xl, y + 3, ZF - 22, xl, y + 4, ZF - 19, "black_concrete")
    for z in (ZF - 23, ZF - 20, ZF - 18):
        put(xl + 3, y, z, am.st("dark_oak", "east"))
    # luminárias pendentes
    for x, z in ((cx - 4, ZF - 17), (cx + 3, ZF - 17), (cx, ZF - 11)):
        put(x, S - 3, z, "iron_chain[axis=y]") if False else None
        put(x, S - 3, z, "end_rod[facing=down]"); put(x, S - 4, z, "end_rod[facing=down]")
    am.salas.append(("SALA DE ESTAR", "estar", (cx, y, ZF - 17), 160))
    # cozinha aberta e jantar no volume da direita
    a, b = XB + 2, XC - 5
    am.mobiliar(am.retangulo(a, ZT + 1, b, ZT + 11), y, 6, "cozinha", [], nome="COZINHA", luz=None)
    am.mobiliar(am.retangulo(a, ZT + 13, b, ZF - 11), y, 6, "jantar", [(b, ZF - 20), (b, ZF - 19)] + [(a, z) for z in range(ZT + 13, ZF - 10)], nome="SALA DE JANTAR", luz=None)
    # ---- andar de cima
    e, d = XA + 6, XB
    zc = ZT + 13                                                                       # corredor zc..zc+2
    box(e, u, zc - 1, XC - 4, u + 4, zc - 1, "white_terracotta")
    sala(e, ZT + 1, e + 12, zc - 2, u, 6, "banheiro", "BANHEIRO DA SUÍTE", [(e + 6, zc - 1, "north")])
    sala(e + 14, ZT + 1, d - 1, zc - 2, u, 6, "closet", "CLOSET", [(e + 20, zc - 1, "north")])
    sala(XB + 2, ZT + 1, XB + 9, zc - 2, u, 5, "banheiro", "BANHEIRO", [(XB + 5, zc - 1, "north")])
    sala(XB + 11, ZT + 1, XC - 3, zc - 2, u, 5, "biblioteca", "ESTUDO", [(XB + 14, zc - 1, "north")])
    # suíte principal com vista para a varanda; quarto de hóspedes e jogos atrás das ripas
    xs = X0 + 44
    sala(xs, zc + 4, XB - 1, ZF - 9, u, 6, "suite", "SUÍTE DO GUILHERME", [(xs + 6, zc + 3, "north"), (xs - 1, ZF - 13, "west")], ("south",))
    sala(XB + 2, zc + 4, XB + 10, ZF - 10, u, 5, "suite", "QUARTO DE HÓSPEDES", [(XB + 6, zc + 3, "north")], ("south",))
    sala(XB + 12, zc + 4, XC - 3, ZF - 10, u, 5, "gamer", "SALA DE JOGOS", [(XB + 15, zc + 3, "north")], ("south",))
    for x in range(XB - 1, XB + 2):                                                    # corredor liga os dois volumes
        box(x, u, zc, x, u + 3, zc + 2, "air")
    for x in range(e + 2, XC - 4, 6):
        if livre(x, u + 4, zc + 1): put(x, u + 4, zc + 1, LUZ)
    am.mobiliar(am.retangulo(e, zc + 4, xs - 3, ZF - 13), u, 6, "lounge", [], nome="MEZANINO", luz=None)


def garagem():
    """Entrada de carros, pergolado de vigas e um carro vermelho de blocos."""
    x1, x2 = X0 + 82, X0 + 95
    for x in range(x1, x2 + 1):
        for z in range(Z0 + 56, Z0 + 100):
            meio = x in (x1 + 7,) and z > Z0 + 82
            put(x, Y, z, "grass_block[snowy=false]" if meio else rng.choice(("smooth_stone", "smooth_stone", "andesite", "polished_andesite", "stone")))
            if meio and z % 3 == 0:
                put(x, Y + 1, z, "fern")
    for z in range(Z0 + 60, Z0 + 82, 7):                                                # colunas e vigas
        for x in (x1, x2):
            box(x, Y + 1, z, x, Y + 6, z, "polished_blackstone")
        box(x1 - 1, Y + 7, z, x2 + 1, Y + 7, z, "polished_deepslate")
    for x in range(x1, x2 + 1, 2):
        box(x, Y + 8, Z0 + 58, x, Y + 8, Z0 + 76, "stripped_dark_oak_log[axis=z]")
    for z in (Z0 + 64, Z0 + 71):
        for x in (x1 + 4, x1 + 9):
            put(x, Y + 7, z, "polished_deepslate"); put(x, Y + 6, z, "lantern[hanging=true]")
    # carro: 4 de largura por 8 de comprimento, de frente para a rua
    cx, cz = x1 + 2, Z0 + 62
    for x in (cx, cx + 3):
        for z in (cz + 1, cz + 6):
            put(x, Y + 1, z, "black_concrete")
    box(cx, Y + 1, cz + 2, cx + 3, Y + 1, cz + 5, "red_concrete"); box(cx + 1, Y + 1, cz, cx + 2, Y + 1, cz + 7, "red_concrete")
    box(cx, Y + 2, cz, cx + 3, Y + 2, cz + 7, "red_concrete"); box(cx, Y + 3, cz + 2, cx + 3, Y + 3, cz + 5, "gray_stained_glass"); box(cx, Y + 4, cz + 2, cx + 3, Y + 4, cz + 4, "white_concrete")
    for x in (cx, cx + 3):
        put(x, Y + 2, cz + 7, "sea_lantern"); put(x, Y + 2, cz, "redstone_block")
    # escada da garagem para a casa
    for i in range(5):
        x = XC + 1
        z = Z0 + 57 - i
        box(x, Y, z, x + 1, Y + i, z, "stone_bricks"); put(x, Y + 1 + i, z, am.st("stone_brick", "north")); put(x + 1, Y + 1 + i, z, am.st("stone_brick", "north"))
    box(XC + 1, Y, Z0 + 50, XC + 2, P, Z0 + 52, "stone_bricks"); box(XC, P + 1, Z0 + 50, XC, P + 1, Z0 + 52, "air")
    # abre a mureta na saída do carro
    for x in range(x1, x2 + 1):
        for y in range(Y - 3, Y + 6):
            if any(q in get(x, y, Z0 + 100) for q in ("slab", "azalea", "wall", "lantern")):
                put(x, y, Z0 + 100, "air")


def jardins():
    L = t.LADO
    gr = lambda x, z: "grass" in get(x, Y, z) and livre(x, Y + 1, z)
    for z in range(ZF + 6, Z0 + L):                                                     # lajotas até a escadaria
        for x in range(X0 + 45, X0 + 56):
            if (z - ZF) % 3:
                put(x, Y, z, "stone_bricks" if (x + z) % 5 else "andesite")
        for x in (X0 + 44, X0 + 56):
            put(x, Y, z, "stripped_spruce_log[axis=z]")
    for x in range(X0 + 4, X0 + 40):                                                    # sebe baixa e capim, como na foto
        if x % 12 < 9:
            put(x, Y + 1, ZF + 9, FOLHA); put(x, Y + 1, ZF + 10, FOLHA)
    for x in range(X0 + 58, X0 + 80):
        if x % 9 < 6:
            put(x, Y + 1, ZF + 8, FOLHA)
    # árvores: copa inteira fora da casa, da piscina e do pergolado
    corpo = [(X0 + 2, ZT - 3, XC + 3, ZF + 6), (X0 + 80, Z0 + 55, X0 + 97, Z0 + 99), (X0 + 43, ZF, X0 + 57, Z0 + 99)]
    fora = lambda x, z, r: all(not (a - r <= x <= c + r and b - r <= z <= d + r) for a, b, c, d in corpo)
    postas = []
    def planta(fn, x, z, r, *a):
        if fora(x, z, r) and X0 + r <= x < X0 + L - r and Z0 + 5 <= z < Z0 + L - 3 and gr(x, z) and all((x - p) ** 2 + (z - q) ** 2 > 64 for p, q in postas):
            fn(x, Y + 1, z, *a); postas.append((x, z)); return True
    for x, z in ((X0 + 8, ZF + 14), (X0 + 20, ZF + 15), (X0 + 32, ZF + 14), (X0 + 66, ZF + 14)):
        planta(tropical, x, z, 4, rng.randint(11, 14))
    for _ in range(500):
        x, z = X0 + rng.randint(5, L - 6), Z0 + rng.randint(5, 34)
        q = rng.random()
        if q < .45: planta(nt.carvalho, x, z, 6)
        elif q < .75: planta(nt.cerejeira, x, z, 6)
        else: planta(nt.betula, x, z, 4)
    for x in range(X0 + 1, X0 + L - 1):
        for z in range(Z0 + 1, Z0 + L - 1):
            if gr(x, z):
                q = rng.random()
                if q < .05: nt.alta(x, Y + 1, z, "tall_grass")
                elif q < .2: nt.folhagem_no_chao(x, Y + 1, z)
                elif q < .215 and fora(x, z, 1): nt.arbusto(x, Y + 1, z, "azalea")
    for x, z in ((X0 + 43, ZF + 8), (X0 + 57, ZF + 8), (X0 + 43, ZF + 16), (X0 + 57, ZF + 16), (X0 + 4, ZF + 8), (X0 + 30, ZF + 7), (X0 + 70, ZF + 7)):
        if livre(x, Y + 1, z): nt.balizador(x, Y + 1, z)
    return postas


def fazer(ctx):
    rng.seed(4242)
    podio(); estrutura(); piscina(); mach = interiores(); estar(); garagem(); arv = jardins()
    ctx["maq"].append(("Estante secreta da casa (Megabase)", mach))
    cx, cz = CARACOL
    bau = (cx + 5, P + 1, ZT + 12)                                                     # livros que abrem as estantes, também na versão sem estoque
    assert livre(*bau), get(*bau)
    chaves = [dict(vila.livro("Diário", ["Anotações da casa."], escrito=False), Slot=k.Byte(i)) for i in range(11, 16)]
    put(*bau, "chest[facing=south,type=single,waterlogged=false]", {"Items": chaves}); ctx["sem_estoque"].add(bau)
    ctx["pontos"]["Casa do Guilherme (porta da frente)"] = (X0 + 49, P + 1, ZF - 3)
    ctx["pontos"]["Casa do Guilherme (piscina)"] = (X0 + 18, P + 1, ZT + 20)
    ctx["pontos"]["Base secreta (atril da casa)"] = (cx - 1, P + 1, ZT + 13)
    ctx["plantas"]["Casa do Guilherme"] = (X0, Z0, X0 + 99, Z0 + 99, [("Térreo", P), ("Andar de cima", S)])
    return arv
