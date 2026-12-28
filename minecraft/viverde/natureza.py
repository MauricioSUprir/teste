"""Árvores feitas à mão (por fórmula), rochas, flores e mobiliário urbano."""
import math

from nucleo import AR, B, DIRS, OPOSTO, dentro, g, get, livre, placa, put, rng


def folha(tipo):
    return f"{tipo}_leaves[persistent=true]" if "azalea" not in tipo else f"{tipo}[persistent=true]"


def _copa(cx, cy, cz, rx, ry, rz, folhas, falha=0.12):
    for x in range(int(cx - rx - 1), int(cx + rx + 2)):
        for y in range(int(cy - ry - 1), int(cy + ry + 2)):
            for z in range(int(cz - rz - 1), int(cz + rz + 2)):
                d = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 + ((z - cz) / rz) ** 2
                if d <= 1 and (d < 0.6 or rng.random() > falha * 2.2) and livre(x, y, z):
                    put(x, y, z, folhas if isinstance(folhas, str) else rng.choice(folhas))


def _galho(x, y, z, x2, y2, z2, tronco):
    n = max(abs(x2 - x), abs(y2 - y), abs(z2 - z), 1)
    dx, dy, dz = abs(x2 - x), abs(y2 - y), abs(z2 - z)
    eixo = "y" if dy >= dx and dy >= dz else ("x" if dx >= dz else "z")
    for i in range(int(n) + 1):
        t = i / n
        p = (round(x + (x2 - x) * t), round(y + (y2 - y) * t), round(z + (z2 - z) * t))
        put(*p, f"{tronco}[axis={eixo}]")


def carvalho(x, y, z, alt=None, tronco="oak_log", folhas=None, larga=False):
    """Árvore de copa em nuvens, com galhos."""
    alt = alt or rng.randint(6, 11)
    folhas = folhas or folha("oak")
    _galho(x, y, z, x, y + alt, z, tronco)
    if alt >= 9:
        for dx, dz in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            if rng.random() < 0.7 and livre(x + dx, y, z + dz) and not livre(x + dx, y - 1, z + dz):
                put(x + dx, y, z + dz, f"{tronco.replace('_log', '_wood')}[axis=y]")
    r = alt * (0.42 if larga else 0.33)
    a0 = rng.random() * 6.28
    n = 3 if alt < 8 else 5
    for k in range(n):
        a = a0 + k * 6.28 / n + rng.uniform(-0.3, 0.3)
        d = r * rng.uniform(0.75, 1.15)
        ex, ez = round(x + math.cos(a) * d), round(z + math.sin(a) * d)
        ey = y + alt - rng.randint(1, max(2, alt // 3))
        _galho(x, y + round(alt * 0.55), z, ex, ey, ez, tronco)
        _copa(ex, ey + 1, ez, r * 0.72 + 0.6, r * 0.5 + 0.7, r * 0.72 + 0.6, folhas)
    _copa(x, y + alt + 0.6, z, r * 0.85 + 0.8, r * 0.6 + 0.8, r * 0.85 + 0.8, folhas)


def pinheiro(x, y, z, alt=None):
    alt = alt or rng.randint(9, 19)
    fo = folha("spruce")
    for i in range(alt):
        put(x, y + i, z, "spruce_log[axis=y]")
    base_copa = max(2, alt // 5)
    rmax = 1.6 + alt * 0.14
    for i in range(base_copa, alt + 2):
        t = (i - base_copa) / (alt + 1 - base_copa)
        r = rmax * (1 - t) * (1.0 if (i - base_copa) % 3 != 2 else 0.62) + 0.35
        for dx in range(-5, 6):
            for dz in range(-5, 6):
                if dx * dx + dz * dz <= r * r + 0.3 and livre(x + dx, y + i, z + dz) \
                        and (dx * dx + dz * dz < r * r * 0.6 or rng.random() > 0.2):
                    put(x + dx, y + i, z + dz, fo)


def betula(x, y, z, alt=None):
    alt = alt or rng.randint(8, 12)
    for i in range(alt):
        put(x, y + i, z, "birch_log[axis=y]")
    _copa(x, y + alt * 0.72, z, 2.5, alt * 0.36, 2.5, folha("birch"))
    _copa(x + rng.choice((-1, 1)), y + alt * 0.55, z + rng.choice((-1, 1)), 2.0, 1.8, 2.0, folha("birch"))


def cerejeira(x, y, z, alt=None):
    carvalho(x, y, z, alt or rng.randint(6, 8), "cherry_log", folha("cherry"), larga=True)


def palmeira(x, y, z, alt=None):
    alt = alt or rng.randint(8, 11)
    for i in range(alt):
        put(x, y + i, z, "stripped_jungle_log[axis=y]" if i % 4 == 3 else "jungle_log[axis=y]")
    t = y + alt
    fo = folha("jungle")
    put(x, t, z, fo)
    for dx, dz in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        for k, dy in ((1, 0), (2, 0), (3, -1), (4, -2)):
            put(x + dx * k, t + dy, z + dz * k, fo)
    for dx, dz in ((1, 1), (-1, 1), (1, -1), (-1, -1)):
        for k, dy in ((1, 0), (2, -1), (3, -2)):
            put(x + dx * k, t + dy, z + dz * k, fo)


def salgueiro(x, y, z):
    """Chorão da beira do lago: copa larga com folhas pendentes."""
    alt = rng.randint(7, 9)
    fo = folha("mangrove")
    _galho(x, y, z, x, y + alt, z, "dark_oak_log")
    for dx, dz in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        _galho(x, y + alt - 2, z, x + dx * 3, y + alt, z + dz * 3, "dark_oak_log")
    _copa(x, y + alt, z, 5.2, 2.6, 5.2, fo, 0.06)
    for dx in range(-5, 6):
        for dz in range(-5, 6):
            d = math.hypot(dx, dz)
            if 3.4 < d < 5.4 and rng.random() < 0.6:
                for k in range(rng.randint(2, 5)):
                    if livre(x + dx, y + alt - 1 - k, z + dz) and y + alt - 1 - k > y + 1:
                        put(x + dx, y + alt - 1 - k, z + dz, fo)


def arbusto(x, y, z, tipo=None):
    fo = folha(tipo or rng.choice(("oak", "azalea", "flowering_azalea", "spruce")))
    if "azalea" in fo:
        fo = fo.replace("azalea[", "azalea_leaves[")
    for dx, dy, dz in ((0, 0, 0), (1, 0, 0), (0, 0, 1), (-1, 0, 0), (0, 0, -1), (0, 1, 0)):
        if (dx, dy, dz) == (0, 0, 0) or rng.random() < 0.6:
            if livre(x + dx, y + dy, z + dz) and not livre(x + dx, y + dy - 1, z + dz):
                put(x + dx, y + dy, z + dz, fo)


ROCHAS = ("stone", "stone", "andesite", "tuff", "cobblestone", "mossy_cobblestone")


def rocha(x, y, z, r):
    for dx in range(-int(r) - 1, int(r) + 2):
        for dy in range(-2, int(r) + 2):
            for dz in range(-int(r) - 1, int(r) + 2):
                if (dx / r) ** 2 + (dy / (r * 0.8)) ** 2 + (dz / r) ** 2 < 1 - rng.random() * 0.25:
                    if dentro(x + dx, y + dy, z + dz) and "structure_void" not in get(x + dx, y + dy, z + dz):
                        put(x + dx, y + dy, z + dz, rng.choice(ROCHAS))


FLORES = ("poppy", "dandelion", "azure_bluet", "oxeye_daisy", "cornflower", "allium", "pink_tulip", "white_tulip",
          "red_tulip", "orange_tulip", "lily_of_the_valley")
ALTAS = ("peony", "rose_bush", "lilac")


def alta(x, y, z, nome):
    if livre(x, y, z) and livre(x, y + 1, z):
        put(x, y, z, f"{nome}[half=lower]")
        put(x, y + 1, z, f"{nome}[half=upper]")


def canteiro(x1, z1, x2, z2, y, moldura="smooth_stone"):
    """Canteiro no chão: y é a altura dos pés."""
    for x in range(min(x1, x2), max(x1, x2) + 1):
        for z in range(min(z1, z2), max(z1, z2) + 1):
            put(x, y - 1, z, "grass_block[snowy=false]")
            r = rng.random()
            if r < 0.16:
                alta(x, y, z, rng.choice(ALTAS))
            elif r < 0.7:
                put(x, y, z, rng.choice(FLORES))
            elif r < 0.85:
                put(x, y, z, "flowering_azalea" if r < 0.78 else "short_grass")


def poste(x, y, z, facing="south", alt=5):
    """Poste moderno: haste preta, braço e lanterna. `facing` aponta para a rua."""
    dx, dz = DIRS[facing]
    put(x, y, z, "polished_blackstone")
    for i in range(1, alt):
        put(x, y + i, z, "polished_blackstone_wall")
    put(x, y + alt, z, "polished_blackstone_slab[type=bottom]")
    put(x + dx, y + alt, z + dz, "polished_blackstone_slab[type=bottom]")
    put(x + dx, y + alt - 1, z + dz, "lantern[hanging=true]")


def balizador(x, y, z):
    put(x, y, z, "polished_blackstone_wall")
    put(x, y + 1, z, "lantern[hanging=false]")


def banco(x, y, z, olha, tam=3, madeira="dark_oak"):
    """Banco cujo assento fica voltado para `olha`."""
    dx, dz = DIRS[olha]
    ax, az = abs(dz), abs(dx)
    for i in range(tam):
        k = i - tam // 2
        put(x + ax * k, y, z + az * k, f"{madeira}_stairs[facing={OPOSTO[olha]},half=bottom,shape=straight]")


def folhagem_no_chao(x, y, z):
    r = rng.random()
    if r < 0.62:
        put(x, y, z, "short_grass")
    elif r < 0.74:
        put(x, y, z, "fern")
    elif r < 0.80:
        alta(x, y, z, "tall_grass")
    else:
        put(x, y, z, rng.choice(FLORES))
