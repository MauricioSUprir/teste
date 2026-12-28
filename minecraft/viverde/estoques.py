"""Enche baús, barris e fornalhas por categoria. Só itens, pilhas e encantamentos possíveis no jogo normal."""
import nucleo as k
from ambientes import salas, TEMAS
from nucleo import Byte, rng

UM = {"shears", "flint_and_steel", "fishing_rod", "water_bucket", "lava_bucket", "spyglass", "saddle", "brush", "bow", "crossbow", "trident", "mace", "shield", "elytra", "totem_of_undying", "potion",
      "splash_potion", "lingering_potion", "enchanted_book", "cake", "minecart", "chest_minecart", "hopper_minecart", "furnace_minecart"}
DEZ = {"ender_pearl", "bucket", "honey_bottle", "egg", "snowball", "written_book"}


def I(id_, n=None, ench=None, comp=None):
    mx = 1 if id_ in UM or any(id_.endswith(s) for s in ("_sword", "_pickaxe", "_axe", "_shovel", "_hoe", "_helmet", "_chestplate", "_leggings", "_boots", "_bed", "_boat", "shulker_box")) else 16 if id_ in DEZ or id_.endswith("_sign") else 64
    d = {"id": "minecraft:" + id_, "count": min(n or mx, mx)}
    c = dict(comp or {})
    if ench:
        c["minecraft:" + ("stored_enchantments" if id_ == "enchanted_book" else "enchantments")] = {"levels": {"minecraft:" + a: b for a, b in ench.items()}}
    if c:
        d["components"] = c
    return d


def pocao(tipo, id_="potion"):
    return I(id_, 1, None, {"minecraft:potion_contents": {"potion": "minecraft:" + tipo}})


FOG = I("firework_rocket", 64, None, {"minecraft:fireworks": {"flight_duration": Byte(3)}})
ARM = {"helmet": {"protection": 4, "unbreaking": 3, "mending": 1, "respiration": 3, "aqua_affinity": 1}, "chestplate": {"protection": 4, "unbreaking": 3, "mending": 1},
       "leggings": {"protection": 4, "unbreaking": 3, "mending": 1, "swift_sneak": 3}, "boots": {"protection": 4, "unbreaking": 3, "mending": 1, "feather_falling": 4, "depth_strider": 3, "soul_speed": 3}}
FER = {"pickaxe": {"efficiency": 5, "unbreaking": 3, "mending": 1, "fortune": 3}, "axe": {"efficiency": 5, "unbreaking": 3, "mending": 1, "sharpness": 5},
       "shovel": {"efficiency": 5, "unbreaking": 3, "mending": 1, "silk_touch": 1}, "hoe": {"efficiency": 5, "unbreaking": 3, "mending": 1, "fortune": 3},
       "sword": {"sharpness": 5, "unbreaking": 3, "mending": 1, "looting": 3, "fire_aspect": 2, "sweeping_edge": 3, "knockback": 2}}
armadura = lambda m="netherite": [I(f"{m}_{p}", 1, e) for p, e in ARM.items()]
ferram = lambda m="netherite": [I(f"{m}_{p}", 1, e) for p, e in FER.items()]
ARCO = I("bow", 1, {"power": 5, "unbreaking": 3, "flame": 1, "punch": 2, "infinity": 1})
BESTA = I("crossbow", 1, {"quick_charge": 3, "multishot": 1, "unbreaking": 3, "mending": 1})
TRID = I("trident", 1, {"loyalty": 3, "channeling": 1, "impaling": 5, "unbreaking": 3, "mending": 1})
ELI = I("elytra", 1, {"unbreaking": 3, "mending": 1})
ESC = I("shield", 1, {"unbreaking": 3, "mending": 1})
SILK = I("netherite_pickaxe", 1, {"efficiency": 5, "unbreaking": 3, "mending": 1, "silk_touch": 1})
MAD = ("oak", "spruce", "birch", "jungle", "acacia", "dark_oak", "mangrove", "cherry")
COR = ("white", "gray", "light_gray", "black", "lime", "green", "blue", "light_blue", "cyan", "red", "orange", "yellow", "purple", "pink", "magenta", "brown")
S = lambda *n: [I(i) for i in n]
LIV = [I("enchanted_book", 1, {a: b}) for a, b in (("protection", 4), ("mending", 1), ("unbreaking", 3), ("sharpness", 5), ("efficiency", 5), ("fortune", 3), ("silk_touch", 1), ("looting", 3), ("feather_falling", 4), ("power", 5), ("infinity", 1),
       ("depth_strider", 3), ("respiration", 3), ("swift_sneak", 3), ("soul_speed", 3), ("riptide", 3), ("loyalty", 3), ("channeling", 1), ("quick_charge", 3), ("density", 5), ("wind_burst", 3))]
CONT = {
    "madeiras": S(*[f"{m}_log" for m in MAD], *[f"{m}_planks" for m in MAD], "stick", "bamboo_block", "bamboo"),
    "pedras": S("stone", "cobblestone", "smooth_stone", "stone_bricks", "granite", "diorite", "andesite", "tuff", "calcite", "deepslate", "cobbled_deepslate", "obsidian", "blackstone", "basalt", "netherrack", "end_stone", "polished_andesite"),
    "terras": S("dirt", "grass_block", "sand", "red_sand", "gravel", "clay", "clay_ball", "sandstone", "mud", "soul_sand", "soul_soil", "moss_block"),
    "minerios": S("coal", "coal_block", "raw_iron", "iron_ingot", "iron_block", "raw_gold", "gold_ingot", "gold_block", "copper_ingot", "copper_block", "diamond", "emerald", "lapis_lazuli", "quartz", "amethyst_shard"),
    "redstone": S("redstone", "redstone_block", "redstone_torch", "repeater", "comparator", "piston", "sticky_piston", "slime_ball", "slime_block", "observer", "hopper", "dropper", "dispenser", "target", "redstone_lamp", "note_block", "lever", "stone_button"),
    "comidas": S("cooked_beef", "cooked_porkchop", "cooked_chicken", "bread", "baked_potato", "golden_carrot", "golden_apple", "pumpkin_pie", "cookie", "apple", "cooked_mutton", "cooked_salmon", "dried_kelp", "honey_bottle"),
    "fazenda": S("wheat", "wheat_seeds", "carrot", "potato", "beetroot", "beetroot_seeds", "melon", "pumpkin", "sugar_cane", "cactus", "kelp", "cocoa_beans", "nether_wart", "bone_meal", "sweet_berries", "egg"),
    "la": S(*[f"{c}_wool" for c in COR], *[f"{c}_dye" for c in COR]),
    "concretos": S("glass", *[f"{c}_concrete" for c in COR], *[f"{c}_stained_glass" for c in COR[:8]], "terracotta", "bricks"),
    "luzes": S("torch", "lantern", "soul_lantern", "sea_lantern", "glowstone", "shroomlight", "end_rod", "ochre_froglight", "pearlescent_froglight", "verdant_froglight", "campfire", "candle"),
    "mobs": S("string", "gunpowder", "spider_eye", "ender_pearl", "blaze_rod", "ghast_tear", "magma_cream", "phantom_membrane", "leather", "feather", "ink_sac", "glow_ink_sac", "prismarine_shard", "prismarine_crystals", "shulker_shell", "arrow", "bone", "slime_ball"),
    "ferramentas": ferram() + [SILK] + ferram("diamond") + S("shears", "bucket", "water_bucket", "lava_bucket", "compass", "clock", "spyglass", "name_tag", "lead", "saddle", "flint_and_steel"),
    "combate": armadura() + [ferram()[-1], ARCO, BESTA, TRID, ESC, ELI, FOG] + armadura("diamond") + S("arrow", "spectral_arrow", "totem_of_undying", "end_crystal"),
    "pocoes": [pocao(p) for p in ("strong_healing", "long_regeneration", "strong_strength", "long_strength", "strong_swiftness", "long_fire_resistance", "long_night_vision", "long_water_breathing", "long_slow_falling", "long_invisibility", "strong_leaping", "long_turtle_master")] +
              [pocao(p, "splash_potion") for p in ("strong_healing", "strong_harming", "long_weakness", "strong_poison")] + LIV + S("experience_bottle", "glass_bottle", "book", "bookshelf", "paper"),
    "transporte": S("rail", "powered_rail", "detector_rail", "activator_rail", "minecart", "chest_minecart", "hopper_minecart", "oak_boat", "cherry_boat", "tnt"),
    "diversos": S("chest", "barrel", "crafting_table", "furnace", "ender_chest", "anvil", "painting", "item_frame", "armor_stand", "white_shulker_box", "beacon", "lodestone", "honeycomb", "wind_charge", "scaffolding", "chain", "ladder"),
    "diamantes": S("diamond", "diamond_block", "emerald", "emerald_block"), "netherite": S("netherite_ingot", "netherite_scrap", "netherite_block", "ancient_debris", "netherite_upgrade_smithing_template"), "ouro": S("gold_ingot", "gold_block", "raw_gold", "golden_apple", "enchanted_golden_apple"),
    "boasvindas": S("iron_sword", "iron_pickaxe", "iron_axe", "iron_shovel", "shield", "iron_helmet", "iron_chestplate", "iron_leggings", "iron_boots") + [I("bread", 32), I("cooked_beef", 32), I("torch", 64), I("oak_log", 64), I("white_bed"), I("oak_boat"), I("compass", 1), I("map", 1)],
    "kit1": armadura() + ferram() + [SILK, ARCO, BESTA, TRID, ESC, ELI] + [FOG] * 3 + S("totem_of_undying", "totem_of_undying", "golden_carrot", "golden_apple", "enchanted_golden_apple", "ender_pearl"),
    "kit2": [pocao(p) for p in ("strong_healing", "long_strength", "strong_swiftness", "long_fire_resistance", "long_night_vision", "long_water_breathing", "long_slow_falling")] * 2 + S("arrow", "arrow", "spectral_arrow", "experience_bottle", "experience_bottle", "white_shulker_box", "ender_chest", "water_bucket", "crafting_table", "torch", "obsidian"),
    "comida": S("golden_carrot", "golden_carrot", "cooked_beef", "cooked_beef", "golden_apple", "bread", "honey_bottle"),
}
CONT["kit3"], CONT["kit4"] = CONT["kit1"], CONT["kit2"]
TEMA = {"cozinha": "comidas", "restaurante": "comidas", "gourmet": "comidas", "distribuicao": "comidas", "mercado": "fazenda", "estufa": "fazenda", "botanico": "fazenda", "trocas": "minerios", "tecnica": "redstone", "lab_redstone": "redstone",
        "lab_pocoes": "pocoes", "arquivo": "pocoes", "biblioteca": "pocoes", "secreta": "netherite", "tesouro": "diamantes", "equipamentos": "combate", "armaduras": "combate", "closet": "la", "escritorio": "pocoes", "recepcao": "diversos", "suite": "comida", "gamer": "redstone"}


def encher(cat, casas, deslocar=0, fator=1.0):
    l = CONT[cat]
    out = []
    for s in range(casas):
        i = s + deslocar
        if fator < 1 and rng.random() > fator:
            continue
        it = l[i % len(l)]
        if cat.startswith("kit") or cat == "boasvindas":
            if i >= len(l):
                break
        out.append({"Slot": Byte(s), **it})
    return out


def fazer(ctx):
    """Preenche k.nbts; devolve quantos recipientes e pilhas foram postos."""
    rng.seed(11)
    n = pilhas = 0
    vistos = set()
    cont = {}
    for p, cat in ctx["baus"]:
        if p in vistos or cat not in CONT:
            continue
        vistos.add(p)
        d = cont.get(cat, 0)
        arm = ctx["prateleiras"].get(p, 1.0)
        its = encher(cat, 27, 0 if cat.startswith("kit") or cat == "boasvindas" else d, arm)
        cont[cat] = d + 27
        k.nbts[p] = {**k.nbts.get(p, {}), "Items": its}
        n += 1; pilhas += len(its)
    # móveis das salas: conforme o tema de onde estão
    import numpy as np
    alvo = [i for i, b in enumerate(k.paleta) if k.base(b) in ("chest", "barrel")]
    proib = ctx["sem_estoque"]
    for i in alvo:
        for q in np.argwhere(k.g == i):
            p = tuple(int(v) for v in q)
            if p in vistos or p in proib or "Items" in k.nbts.get(p, {}):
                continue
            perto = min(salas, key=lambda s: (s[2][0] - p[0]) ** 2 + 9 * (s[2][1] - p[1]) ** 2 + (s[2][2] - p[2]) ** 2)
            if abs(perto[2][1] - p[1]) > 7 or perto[1] == "especial":
                continue
            its = encher(TEMA.get(perto[1], "diversos"), 27, rng.randrange(20), .55)
            k.nbts[p] = {**k.nbts.get(p, {}), "Items": its}
            n += 1; pilhas += len(its)
    return n, pilhas
