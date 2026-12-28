"""Mobília: cada tema decora uma sala de QUALQUER formato (retangular ou curva).

Uma sala é um conjunto de células (x, z) livres num piso. O tema diz o piso, o que encosta nas paredes, os
conjuntos do meio e a luz do teto. `portas` são células que ficam livres para passagem.
"""
import math

import nucleo as k
from nucleo import DIRS, OPOSTO, get, livre, placa, put, rng

ES, ESP = "dark_oak", "spruce"


def st(m, f, topo=False):
    return f"{m}_stairs[facing={f},half={'top' if topo else 'bottom'},shape=straight]"


def sl(m, topo=True):
    return f"{m}_slab[type={'top' if topo else 'bottom'},waterlogged=false]"


EST = ["bookshelf"] * 3
BAR = "barrel[facing=up,open=false]"
LAN = "lantern[hanging=false]"


def porta(x, y, z, madeira, facing, hinge="left", aberta=False):
    for i, h in enumerate(("lower", "upper")):
        put(x, y + i, z, f"{madeira}_door[facing={facing},half={h},hinge={hinge},open={str(aberta).lower()},powered=false]")


# -------------------------------------------------- conjuntos do meio: (raio ocupado, função)
def _mesa(x, y, z, mad=ES, vaso="potted_red_tulip"):
    put(x, y, z, sl(mad)); put(x, y + 1, z, vaso)
    for f, (dx, dz) in DIRS.items():
        put(x + dx, y, z + dz, st(mad, f))


def _mesao(x, y, z):
    for dx in (-1, 0, 1):
        put(x + dx, y, z, sl(ES))
        put(x + dx, y, z - 1, st(ESP, "north")); put(x + dx, y, z + 1, st(ESP, "south"))
    put(x, y + 1, z, "candle[candles=3,lit=true,waterlogged=false]")


def _sofa(x, y, z, m="quartz"):
    put(x, y, z, sl(ES)); put(x, y + 1, z, "potted_fern")
    for dx in (-1, 0, 1):
        put(x + dx, y, z + 2, st(m, "south"))
        put(x + dx, y, z - 2, st(m, "north"))
    for dx in (-1, 1):
        put(x + dx, y, z, "gray_carpet")


def _estante(x, y, z):
    for dx in (-1, 0, 1):
        for i in range(3):
            put(x + dx, y + i, z, "bookshelf")


def _leitura(x, y, z):
    put(x, y, z, "lectern[facing=south,has_book=false,powered=false]")
    put(x, y, z + 1, st(ES, "south")); put(x - 1, y, z, "bookshelf"); put(x + 1, y, z, "bookshelf"); put(x + 1, y + 1, z, LAN)


def _cama(cor):
    def f(x, y, z):
        put(x, y, z, f"{cor}_bed[facing=north,part=foot,occupied=false]")
        put(x, y, z - 1, f"{cor}_bed[facing=north,part=head,occupied=false]")
        put(x + 1, y, z - 1, sl(ES)); put(x + 1, y + 1, z - 1, LAN); put(x - 1, y, z - 1, BAR)
        for dx in (-1, 0, 1):
            put(x + dx, y, z + 1, f"{cor}_carpet")
    return f


def _expositor(blocos):
    def f(x, y, z):
        put(x, y, z, "chiseled_quartz_block"); put(x, y + 1, z, rng.choice(blocos)); put(x, y + 2, z, "glass")
        for dx, dz in DIRS.values():
            put(x + dx, y, z + dz, "red_carpet")
    return f


def _canteiro(plantas, terra="grass_block[snowy=false]"):
    def f(x, y, z):
        for dx in (-1, 0, 1):
            for dz in (-1, 0, 1):
                put(x + dx, y, z + dz, terra); put(x + dx, y + 1, z + dz, rng.choice(plantas))
    return f


def _horta(x, y, z):
    pl = rng.choice(("wheat[age=7]", "carrots[age=7]", "potatoes[age=7]", "beetroots[age=3]"))
    for dx in (-1, 0, 1):
        for dz in (-1, 0, 1):
            put(x + dx, y - 1, z + dz, "farmland[moisture=7]"); put(x + dx, y, z + dz, pl)
    put(x, y - 1, z, "water"); put(x, y, z, "lily_pad")


def _aquario(x, y, z):
    for i in range(4):
        for dx in (-1, 0, 1):
            for dz in (-1, 0, 1):
                m = dx == dz == 0
                put(x + dx, y + i, z + dz, "glass" if not m or i == 3 else
                    ("tube_coral_block", "water", "water")[i] if i else "sea_lantern")


def _piano(x, y, z):
    for dx in (-1, 0, 1):
        put(x + dx, y, z, "black_concrete"); put(x + dx, y + 1, z, "white_carpet" if dx else "black_carpet")
        put(x + dx, y, z - 1, "note_block" if dx else "jukebox")
    put(x, y, z + 1, st(ES, "south"))


def _mapa(x, y, z):
    for dx in (-1, 0, 1):
        for dz in (-1, 0, 1):
            put(x + dx, y, z + dz, "cartography_table" if dx == dz == 0 else sl(ES))
            if dx or dz:
                put(x + dx, y + 1, z + dz, rng.choice(("green_carpet", "lime_carpet", "blue_carpet", "light_blue_carpet")))


def _telescopio(x, y, z):
    put(x, y, z, "polished_blackstone_wall"); put(x, y + 1, z, "amethyst_block")
    put(x, y + 2, z, "lightning_rod[facing=up,powered=false,waterlogged=false]"); put(x, y, z + 1, st(ES, "south"))


def _bancada(*bl):
    def f(x, y, z):
        for i, dx in enumerate((-1, 0, 1)):
            put(x + dx, y, z, bl[i % len(bl)])
        put(x, y, z + 1, "gray_carpet")
    return f


def _palco(x, y, z):
    for dx in (-1, 0, 1):
        for dz in (-1, 0, 1):
            put(x + dx, y, z + dz, "red_wool")
    put(x, y + 1, z, "bell[attachment=floor,facing=south,powered=false]")


def _poltronas(x, y, z):
    for dx in (-1, 0, 1):
        put(x + dx, y, z, st("crimson", "south"))


def _enc(x, y, z):
    put(x, y, z, "enchanting_table")
    for dx in (-2, -1, 0, 1, 2):
        put(x + dx, y, z - 2, "bookshelf"); put(x + dx, y + 1, z - 2, "bookshelf")
    for dz in (-1, 0, 1):
        for i in (0, 1):
            put(x - 2, y + i, z + dz, "bookshelf"); put(x + 2, y + i, z + dz, "bookshelf")


def _pocao(x, y, z):
    put(x - 1, y, z, "water_cauldron[level=3]"); put(x, y, z, "polished_blackstone")
    put(x, y + 1, z, "brewing_stand[has_bottle_0=true,has_bottle_1=true,has_bottle_2=false]")
    put(x + 1, y, z, BAR); put(x + 1, y + 1, z, "potted_crimson_fungus")


def _gamer(x, y, z):
    for dx in (-1, 0, 1):
        put(x + dx, y, z - 1, sl("polished_blackstone")); put(x + dx, y + 1, z - 1, "black_stained_glass")
    put(x, y, z, "black_carpet"); put(x, y, z + 1, st("crimson", "south"))


def _tesouro(x, y, z):
    b = rng.choice(("gold_block", "diamond_block", "emerald_block", "lapis_block"))
    for dx in (-1, 0, 1):
        for dz in (-1, 0, 1):
            put(x + dx, y, z + dz, b if (dx + dz) % 2 == 0 else "polished_blackstone")
    put(x, y + 1, z, b); put(x, y + 2, z, LAN)


def _cabine(x, y, z):
    for i, b in enumerate(("light_blue_concrete", "cyan_concrete", "blue_concrete")):
        put(x - 1 + i, y, z, "smooth_quartz"); put(x - 1 + i, y + 1, z, b)
    put(x, y, z + 1, st("quartz", "south"))


def _spa(x, y, z):
    for dx in (-1, 0, 1):
        for dz in (-1, 0, 1):
            put(x + dx, y, z + dz, "smooth_quartz" if dx or dz else "water_cauldron[level=3]")


def _fogueira(x, y, z):
    put(x, y, z, "campfire[facing=north,lit=true,signal_fire=false,waterlogged=false]")
    for f, (dx, dz) in DIRS.items():
        put(x + 2 * dx, y, z + 2 * dz, st(ESP, f))


FLOR = ["poppy", "blue_orchid", "allium", "pink_tulip", "azure_bluet", "fern", "oxeye_daisy", "flowering_azalea"]
MIN = ["diamond_block", "gold_block", "emerald_block", "amethyst_block", "copper_block", "lapis_block", "iron_block",
       "redstone_block", "raw_gold_block"]
MUS = ["amethyst_block", "bone_block[axis=y]", "skeleton_skull[powered=false,rotation=8]", "carved_pumpkin[facing=south]", "dragon_head[powered=false,rotation=8]",
       "chiseled_stone_bricks", "sponge", "target[power=0]", "ancient_debris"]

# tema: (piso, borda do piso, colunas de parede, conjunto central, raio, luz, título da placa)
# coluna = lista de blocos de baixo para cima; {f} vira a direção para dentro da sala; None = espaço vazio
N_ = None
TEMAS = {
    "recepcao": ("polished_andesite", ES + "_planks", [["potted_bamboo"], N_, [BAR, LAN], N_], _sofa, 3, "RECEPÇÃO"),
    "convivencia": ("spruce_planks", ES + "_planks", [EST, N_, [st("quartz", "{o}")], [st("quartz", "{o}")], N_, ["potted_fern"]], _sofa, 3, "CONVIVÊNCIA"),
    "restaurante": ("spruce_planks", "polished_andesite", [[BAR, "potted_dandelion"], N_, N_, [sl(ES), "cake[bites=0]"], N_], _mesao, 3, "RESTAURANTE"),
    "cozinha": ("polished_diorite", "polished_andesite", [["smooth_quartz", N_, "smooth_quartz"], ["furnace[facing={f},lit=false]", N_, "iron_trapdoor[facing={f},half=top,open=false,powered=false,waterlogged=false]"], ["smoker[facing={f},lit=false]"], ["water_cauldron[level=3]"], [BAR, N_, BAR]], _bancada("smooth_quartz", "smooth_quartz", "smooth_quartz"), 3, "COZINHA"),
    "biblioteca": ("dark_oak_planks", "spruce_planks", [EST, EST, EST, ["dark_oak_log[axis=y]"] * 3], _leitura, 2, "BIBLIOTECA"),
    "mercado": ("spruce_planks", "stone_bricks", [[BAR, BAR], ["hay_block[axis=y]"], ["melon"], [BAR, "potted_cactus"], N_, ["pumpkin"]], _bancada(BAR, "composter[level=0]", BAR), 3, "MERCADO"),
    "trocas": ("polished_andesite", "stripped_spruce_log[axis=x]", [["chest[facing={f},type=single,waterlogged=false]", N_], N_, [BAR, BAR]], _bancada("emerald_block", sl(ES), "gold_block"), 3, "ÁREA DE TROCAS"),
    "descanso": ("spruce_planks", "moss_block", [[st("quartz", "{o}")], [st("quartz", "{o}")], N_, ["potted_azalea_bush"], N_], _sofa, 3, "DESCANSO"),
    "fabricacao": ("stone_bricks", "polished_andesite", [["crafting_table"], ["stonecutter[facing={f}]"], ["smithing_table"], ["loom[facing={f}]"], ["cartography_table"], ["grindstone[face=floor,facing={f}]"], ["anvil[facing=east]"], N_], _bancada("crafting_table", "crafting_table", "fletching_table"), 3, "FABRICAÇÃO"),
    "distribuicao": ("polished_andesite", "hay_block[axis=x]", [[BAR, BAR], [BAR, BAR], N_, ["hay_block[axis=y]", "melon"]], _bancada(BAR, BAR, BAR), 3, "ALIMENTOS"),
    "escritorio": ("dark_oak_planks", "gray_concrete", [EST, N_, ["potted_fern"], N_, [BAR, "lantern[hanging=false]"]], _cabine, 3, "ESCRITÓRIO"),
    "reuniao": ("spruce_planks", "red_wool", [EST, N_, ["potted_bamboo"], N_], _mesao, 3, "REUNIÕES"),
    "mapas": ("dark_oak_planks", "blue_terracotta", [["cartography_table", "blue_concrete", "green_concrete"], ["cartography_table", "green_concrete", "lime_concrete"], EST, N_], _mapa, 3, "CENTRAL DE MAPAS"),
    "documentos": ("dark_oak_planks", "bookshelf", [EST, EST, ["lectern[facing={f},has_book=false,powered=false]"]], _estante, 3, "DOCUMENTOS"),
    "planejamento": ("polished_andesite", "cyan_terracotta", [["loom[facing={f}]", N_], EST, N_, ["white_concrete", "white_concrete", "white_concrete"]], _mapa, 3, "PLANEJAMENTO"),
    "museu": ("polished_diorite", "red_wool", [["chiseled_quartz_block", "amethyst_block"], N_, N_, ["quartz_pillar[axis=y]"] * 3, N_, N_], _expositor(MUS), 3, "MUSEU VIVERDE"),
    "fama": ("polished_blackstone", "gold_block", [["polished_blackstone", "gold_block"], N_, ["quartz_pillar[axis=y]"] * 3, N_], _expositor(["gold_block", "diamond_block"]), 3, "HALL DA FAMA"),
    "conquistas": ("polished_andesite", "gold_block", [["chiseled_quartz_block", "target[power=0]"], N_, ["chiseled_quartz_block", "gold_block"], N_], _expositor(MIN), 3, "CONQUISTAS"),
    "lounge": ("spruce_planks", "gray_wool", [["jukebox"], N_, [st("quartz", "{o}")], [st("quartz", "{o}")], N_, ["potted_blue_orchid"]], _sofa, 3, "LOUNGE"),
    "mirante": ("spruce_planks", "polished_andesite", [N_, [st(ESP, "{o}")], [st(ESP, "{o}")], N_, ["potted_azalea_bush"]], _telescopio, 3, "MIRANTE"),
    "jardim": ("moss_block", "grass_block[snowy=false]", [["flowering_azalea_leaves[persistent=true]"], ["azalea_leaves[persistent=true]", "azalea_leaves[persistent=true]"], N_, N_], _canteiro(FLOR), 3, "JARDIM INTERNO"),
    "observacao": ("polished_andesite", "purple_terracotta", [N_, [st(ES, "{o}")], N_, [EST[0], LAN]], _telescopio, 3, "OBSERVAÇÃO"),
    "tecnica": ("polished_deepslate", "iron_block", [["redstone_lamp[lit=false]", "observer[facing={f},powered=false]"], ["iron_block", "redstone_lamp[lit=false]"], N_, [BAR]], _bancada("iron_block", "redstone_block", "iron_block"), 3, "SALA TÉCNICA"),
    "secreta": ("polished_blackstone", "crying_obsidian", [EST, ["soul_lantern[hanging=false]"], N_, ["chest[facing={f},type=single,waterlogged=false]"]], _leitura, 3, "SECRETO"),
    "cinema": ("black_wool", "gray_wool", [["black_wool"] * 4], _poltronas, 2, "CINEMA"),
    "auditorio": ("red_wool", "dark_oak_planks", [["dark_oak_planks"] * 2, N_], _poltronas, 2, "AUDITÓRIO"),
    "musica": ("dark_oak_planks", "red_wool", [["note_block"], ["jukebox"], EST, N_], _piano, 3, "SALA DE MÚSICA"),
    "observatorio": ("polished_blackstone", "amethyst_block", [EST, N_, ["amethyst_block", "end_rod[facing=up]"], N_], _telescopio, 3, "OBSERVATÓRIO"),
    "aquario": ("dark_prismarine", "prismarine_bricks", [["prismarine_bricks", "sea_lantern"], N_, [st("prismarine_brick", "{o}")]], _aquario, 3, "AQUÁRIO"),
    "botanico": ("moss_block", "podzol[snowy=false]", [["azalea"], ["flowering_azalea"], N_, ["big_dripleaf[facing={f},tilt=none,waterlogged=false]"], ["large_fern[half=lower]", "large_fern[half=upper]"]], _canteiro(FLOR + ["short_grass"]), 3, "JARDIM BOTÂNICO"),
    "eventos": ("polished_diorite", "gold_block", [["quartz_pillar[axis=y]"] * 4, N_, N_, ["potted_bamboo"], N_, N_], _palco, 4, "SALÃO DE EVENTOS"),
    "trofeus": ("polished_blackstone", "gold_block", [["gold_block", LAN], N_, ["polished_blackstone", "raw_gold_block"], N_], _expositor(["gold_block", "raw_gold_block", "emerald_block"]), 3, "TROFÉUS"),
    "lab_redstone": ("smooth_stone", "redstone_block", [[BAR, "redstone_block"], ["observer[facing={f},powered=false]"], N_, ["target[power=0]", "redstone_lamp[lit=false]"], ["dropper[facing={f},triggered=false]"]], _bancada("smooth_stone", "note_block", "smooth_stone"), 3, "LAB. DE REDSTONE"),
    "lab_pocoes": ("polished_blackstone_bricks", "purple_terracotta", [[sl("polished_blackstone"), "brewing_stand[has_bottle_0=true,has_bottle_1=false,has_bottle_2=true]"], [BAR], ["water_cauldron[level=3]"], EST, N_], _pocao, 3, "POÇÕES"),
    "galeria": ("polished_diorite", "black_concrete", [["white_concrete", "orange_terracotta", "white_concrete"], ["white_concrete", "blue_concrete", "white_concrete"], N_, ["white_concrete", "magenta_concrete", "white_concrete"], ["white_concrete", "yellow_concrete", "white_concrete"], N_], _expositor(["amethyst_block", "copper_block", "magenta_glazed_terracotta[facing=north]"]), 3, "GALERIA DE ARTE"),
    "estufa": ("packed_mud", "moss_block", [["composter[level=3]"], N_, ["potted_azalea_bush"], N_, [BAR]], _horta, 2, "ESTUFA"),
    "encantamento": ("dark_oak_planks", "crying_obsidian", [EST, ["soul_lantern[hanging=false]"], N_, ["anvil[facing=east]"], ["grindstone[face=floor,facing={f}]"]], _enc, 4, "ENCANTAMENTOS"),
    "armaduras": ("polished_blackstone", "iron_block", [["smithing_table"], N_, N_, ["anvil[facing=east]"], N_, N_], _bancada("polished_blackstone", "smithing_table", "polished_blackstone"), 4, "ARMADURAS"),
    "gamer": ("black_concrete", "purple_concrete", [["purple_concrete", "sea_lantern"], N_, ["blue_concrete", "sea_lantern"], N_, ["jukebox"]], _gamer, 3, "SALA GAMER"),
    "suite": ("dark_oak_planks", "white_wool", [[EST[0], LAN], N_, ["potted_white_tulip"], N_, [BAR]], _cama("white"), 4, "SUÍTE"),
    "closet": ("dark_oak_planks", "white_concrete", [[BAR, sl(ES), "white_wool"], [BAR, sl(ES), "blue_wool"], [BAR, sl(ES), "black_wool"], [BAR, sl(ES), "red_wool"], ["stripped_dark_oak_log[axis=y]"] * 3], _bancada("white_wool", sl(ES), "white_wool"), 3, "CLOSET"),
    "banheiro": ("polished_diorite", "smooth_quartz", [["water_cauldron[level=3]"], ["smooth_quartz", "potted_fern"], N_, [st("quartz", "{o}")], N_], _spa, 3, "BANHEIRO"),
    "estar": ("dark_oak_planks", "light_gray_concrete", [["black_concrete", "black_concrete", "black_concrete"], EST, N_, ["potted_bamboo"], N_], _sofa, 3, "ESTAR"),
    "jantar": ("dark_oak_planks", "polished_andesite", [["smooth_quartz", "potted_white_tulip"], N_, N_, EST], _mesao, 3, "JANTAR"),
    "gourmet": ("polished_andesite", "spruce_planks", [["smoker[facing={f},lit=true]"], ["blast_furnace[facing={f},lit=false]"], ["smooth_quartz", "potted_fern"], N_, [BAR]], _mesao, 3, "GOURMET"),
    "academia": ("gray_concrete", "black_concrete", [["iron_block"], N_, ["target[power=0]"], N_], _bancada("iron_block", "polished_blackstone", "iron_block"), 3, "ACADEMIA"),
    "tesouro": ("polished_blackstone_bricks", "gold_block", [["gold_block", "polished_blackstone", "gold_block"], ["chest[facing={f},type=single,waterlogged=false]"], N_, ["polished_blackstone", "lantern[hanging=false]"]], _tesouro, 3, "TESOURARIA"),
    "arquivo": ("polished_deepslate", "bookshelf", [EST, EST, [BAR, BAR, BAR]], _estante, 3, "ARQUIVO HISTÓRICO"),
    "equipamentos": ("polished_deepslate", "iron_block", [[BAR, "iron_block"], ["smithing_table"], N_, ["chest[facing={f},type=single,waterlogged=false]"]], _bancada("anvil[facing=east]", "smithing_table", "grindstone[face=floor,facing=south]"), 3, "EQUIPAMENTOS"),
    "expansao": ("smooth_stone", "stone_bricks", [N_, N_, ["lantern[hanging=false]"], N_, N_], None, 3, "EXPANSÃO"),
    "corredor": ("spruce_planks", "polished_andesite", [N_, N_, N_, N_, ["potted_fern"], N_, N_, N_], None, 3, ""),
}
for _i, _c in enumerate(("red", "orange", "yellow", "lime", "green", "cyan", "light_blue", "blue", "purple", "pink")):
    TEMAS[f"dormitorio{_i}"] = ("spruce_planks", f"{_c}_wool", [[EST[0], LAN], N_, [BAR], N_, ["potted_fern"], ["chest[facing={f},type=single,waterlogged=false]"], N_], _cama(_c), 4, f"DORMITÓRIO")

ALTURA = {"cozinha": 3}
salas = []           # registro: (nome, tema, centro, y, área) para plantas e coordenadas


def mobiliar(cel, y, alt, tema, portas=(), nome=None, vidro=True, placa_em=None, luz="sea_lantern", passo_luz=5, piso=True):
    """cel: iterável de (x, z); y: altura dos pés; alt: altura livre até o teto."""
    cel = {(int(a), int(b)) for a, b in cel}
    if not cel:
        return
    pi, bo, colunas, centro, raio, titulo = TEMAS[tema]
    portas = {(int(a), int(b)) for a, b in portas}
    perto = {(a + i, b + j) for a, b in portas for i in (-1, 0, 1) for j in (-1, 0, 1)}
    borda = [c for c in cel if any((c[0] + dx, c[1] + dz) not in cel for dx, dz in DIRS.values())]
    bs = set(borda)
    cx, cz = sum(c[0] for c in cel) / len(cel), sum(c[1] for c in cel) / len(cel)
    if piso:
        for c in cel:
            put(c[0], y - 1, c[1], bo if c in bs else pi)
    # paredes
    borda.sort(key=lambda c: math.atan2(c[1] - cz, c[0] - cx))
    i = 0
    for x, z in borda:
        if (x, z) in perto or not livre(x, y, z):
            continue
        fora = [f for f, (dx, dz) in DIRS.items() if (x + dx, z + dz) not in cel]
        if len(fora) != 1:
            continue
        dx, dz = DIRS[fora[0]]
        atras = get(x + dx, y + 1, z + dz)
        if k.base(atras) in ("air", "water") or "door" in atras or "ladder" in get(x, y, z):
            continue
        col = colunas[i % len(colunas)]
        i += 1
        if not col:
            continue
        janela = "glass" in atras
        for j, b in enumerate(col):
            if b is None or j >= alt or (janela and j > 0):
                continue
            put(x, y + j, z, b.replace("{f}", OPOSTO[fora[0]]).replace("{o}", fora[0]))
    # conjuntos do meio, com corredor em volta
    if centro:
        usados = []
        passo = 2 * raio
        x0, z0 = min(c[0] for c in cel), min(c[1] for c in cel)
        for x, z in sorted(cel, key=lambda c: (abs(c[0] - cx) % passo + abs(c[1] - cz) % passo, abs(c[0] - cx) + abs(c[1] - cz))):
            if len(usados) > 24:
                break
            if any(abs(x - a) < passo and abs(z - b) < passo for a, b in usados):
                continue
            r = raio
            if any((x + a, z + b) not in cel or (x + a, z + b) in portas for a in range(-r, r + 1) for b in range(-r, r + 1)):
                continue
            r2 = max(1, raio - 1)
            if any(not livre(x + a, y + h, z + b) for a in range(-r2, r2 + 1) for b in range(-r2, r2 + 1) for h in (0, 1)):
                continue
            usados.append((x, z))
            centro(x, y, z)
    # luz embutida no teto
    if luz:
        for x, z in cel:
            if x % passo_luz == 2 and z % passo_luz == 2 and not livre(x, y + alt, z) and k.cheio(get(x, y + alt, z)):
                put(x, y + alt, z, luz)
    titulo = nome or titulo
    if titulo and placa_em:
        x, yy, z, f = placa_em
        placa(x, yy, z, f, titulo.split("|"))
    salas.append((titulo or tema, tema, (int(cx), y, int(cz)), len(cel)))


def retangulo(x1, z1, x2, z2):
    return [(x, z) for x in range(x1, x2 + 1) for z in range(z1, z2 + 1)]
