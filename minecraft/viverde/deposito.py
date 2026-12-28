"""Armazém inteligente: um toque no botão guarda o que estiver no baú de entrada na categoria certa.

Funciona pilha por pilha e só apaga da entrada depois de copiar, então nada se perde; se a categoria encher,
o item vai para o transbordo e, se ele também encher, continua na entrada."""
import json

import logica as lg
import nucleo as k

CAT = {
    "madeiras": ("MADEIRAS", ["#logs", "#planks", "#wooden_slabs", "#wooden_stairs", "#wooden_fences", "#fence_gates", "#wooden_doors", "#wooden_trapdoors", "stick", "bamboo"]),
    "pedras": ("PEDRAS", ["#stone_bricks", "#stone_crafting_materials", "stone", "granite", "diorite", "andesite", "tuff", "calcite", "deepslate", "smooth_stone", "polished_andesite", "obsidian", "blackstone", "basalt", "netherrack", "end_stone"]),
    "terras": ("TERRAS E|AREIAS", ["#dirt", "#sand", "gravel", "clay", "clay_ball", "sandstone", "red_sandstone", "soul_sand", "soul_soil"]),
    "minerios": ("MINÉRIOS", ["#coals", "raw_iron", "raw_gold", "raw_copper", "iron_ingot", "gold_ingot", "copper_ingot", "diamond", "emerald", "lapis_lazuli", "quartz", "netherite_ingot", "netherite_scrap", "amethyst_shard", "iron_nugget", "gold_nugget", "iron_block", "gold_block", "diamond_block", "emerald_block", "coal_block", "lapis_block", "copper_block"]),
    "redstone": ("REDSTONE", ["redstone", "redstone_block", "redstone_torch", "repeater", "comparator", "piston", "sticky_piston", "slime_ball", "slime_block", "observer", "hopper", "dropper", "dispenser", "lever", "target", "redstone_lamp", "crafter", "daylight_detector", "tripwire_hook", "note_block", "#buttons"]),
    "comidas": ("COMIDAS", ["bread", "cooked_beef", "cooked_porkchop", "cooked_chicken", "cooked_mutton", "cooked_cod", "cooked_salmon", "baked_potato", "golden_carrot", "golden_apple", "enchanted_golden_apple", "cake", "cookie", "pumpkin_pie", "apple", "honey_bottle", "dried_kelp", "beef", "porkchop", "chicken", "mutton", "cod", "salmon"]),
    "fazenda": ("FAZENDA", ["wheat", "wheat_seeds", "carrot", "potato", "beetroot", "beetroot_seeds", "melon", "melon_slice", "pumpkin", "sugar_cane", "cactus", "kelp", "cocoa_beans", "nether_wart", "bone_meal", "bone", "egg", "sweet_berries", "glow_berries", "melon_seeds", "pumpkin_seeds"]),
    "la": ("LÃS E CORES", ["#wool", "#wool_carpets", "#beds", "white_dye", "black_dye", "red_dye", "blue_dye", "green_dye", "yellow_dye", "lime_dye", "cyan_dye", "gray_dye", "light_gray_dye", "light_blue_dye", "orange_dye", "purple_dye", "magenta_dye", "pink_dye", "brown_dye"]),
    "concretos": ("CONCRETO E|VIDRO", ["glass", "glass_pane", "tinted_glass", "bricks", "brick", "terracotta"] + [f"{c}_{b}" for c in ("white", "gray", "light_gray", "black", "lime", "green", "blue", "light_blue", "cyan", "red", "orange", "yellow", "purple", "pink", "magenta", "brown") for b in ("concrete", "concrete_powder", "stained_glass", "terracotta")]),
    "luzes": ("LUZES", ["torch", "soul_torch", "lantern", "soul_lantern", "sea_lantern", "glowstone", "glowstone_dust", "shroomlight", "end_rod", "jack_o_lantern", "campfire", "ochre_froglight", "pearlescent_froglight", "verdant_froglight", "#candles", "copper_bulb"]),
    "mobs": ("DROPS|DE MOBS", ["string", "gunpowder", "spider_eye", "rotten_flesh", "ender_pearl", "ender_eye", "blaze_rod", "blaze_powder", "ghast_tear", "magma_cream", "phantom_membrane", "leather", "feather", "ink_sac", "glow_ink_sac", "prismarine_shard", "prismarine_crystals", "shulker_shell", "nether_star", "arrow", "spectral_arrow"]),
    "ferramentas": ("FERRAMENTAS", ["#pickaxes", "#axes", "#shovels", "#hoes", "shears", "flint_and_steel", "fishing_rod", "bucket", "water_bucket", "lava_bucket", "compass", "clock", "spyglass", "name_tag", "lead", "saddle", "brush"]),
    "combate": ("COMBATE", ["#swords", "#head_armor", "#chest_armor", "#leg_armor", "#foot_armor", "bow", "crossbow", "trident", "mace", "shield", "elytra", "totem_of_undying", "firework_rocket", "end_crystal"]),
    "pocoes": ("POÇÕES E|LIVROS", ["potion", "splash_potion", "lingering_potion", "tipped_arrow", "glass_bottle", "experience_bottle", "enchanted_book", "book", "bookshelf", "paper", "brewing_stand", "fermented_spider_eye", "glistering_melon_slice", "rabbit_foot", "dragon_breath"]),
    "transporte": ("TRILHOS E|BARCOS", ["#rails", "minecart", "chest_minecart", "hopper_minecart", "furnace_minecart", "#boats", "tnt"]),
    "diversos": ("DIVERSOS", []),
}
TRANSB = "transbordo"
depositos = {}


def registrar(ident, entradas, bancos, luzes=None):
    """entradas: posições dos baús de entrada (metades). bancos: {categoria: [metades]}. luzes: {categoria: [lâmpadas]}."""
    depositos[ident] = dict(entradas=entradas, bancos=bancos)
    ns = lg.NS
    lg.mais("iniciar", [f"data modify storage viverde:dep {ident}.{c} set value " + json.dumps([lg.pos(p) for p in l]) for c, l in bancos.items()] +
            [f"scoreboard players set {ident}_{c} vv 0" for c in bancos])
    corpo = []
    for e in entradas:
        for s in range(27):
            corpo.append(f'execute if items block {lg.pos(e)} container.{s} * run function {ns}:dep/{ident}_slot {{e:"{lg.pos(e)}",i:{s}}}')
    lg.f(f"dep/{ident}", ["scoreboard players set #mov vv 0"] + corpo + [
        f"execute if score #mov vv matches 1.. at @p run playsound minecraft:block.barrel.close block @a ~ ~ ~ 1 1",
        f"execute positioned {lg.pos(entradas[0])} run title @a[distance=..12] actionbar [{{\"text\":\"Pilhas guardadas: \",\"color\":\"green\"}},{{\"score\":{{\"name\":\"#mov\",\"objective\":\"vv\"}}}}]"])
    linhas = []
    for c in bancos:
        if c in CAT and CAT[c][1]:
            linhas.append(f'$execute if items block $(e) container.$(i) #{ns}:{c} run return run function {ns}:dep/achar {{d:"{ident}",c:"{c}",e:"$(e)",i:$(i),n:{len(bancos[c]) * 27}}}')
    resto = "diversos" if "diversos" in bancos else TRANSB
    linhas.append(f'$function {ns}:dep/achar {{d:"{ident}",c:"{resto}",e:"$(e)",i:$(i),n:{len(bancos[resto]) * 27}}}')
    lg.f(f"dep/{ident}_slot", linhas)
    if TRANSB in bancos:
        lg.f(f"dep/{ident}_cheio", [f'$function {ns}:dep/achar {{d:"{ident}",c:"{TRANSB}",e:"$(e)",i:$(i),n:{len(bancos[TRANSB]) * 27}}}'])
    else:
        lg.f(f"dep/{ident}_cheio", ["return 0"])
    # medidor: quantas casas estão ocupadas, em barra de 8 lâmpadas
    if luzes:
        lg.f(f"dep/{ident}_medir", [l for c in luzes for l in (
            [f"scoreboard players set #s vv 0"] +
            [x for p in bancos[c] for x in (f"execute store result score #a vv run data get block {lg.pos(p)} Items", "scoreboard players operation #s vv += #a vv")] +
            [f"execute store success score #b vv if score #s vv matches {int((i + .5) / len(ps) * len(bancos[c]) * 27)}.." + f"\nexecute if score #b vv matches 1 run setblock {lg.pos(q)} {bulbo(True)}\nexecute if score #b vv matches 0 run setblock {lg.pos(q)} {bulbo(False)}"
             for ps in [luzes[c]] for i, q in enumerate(ps)])])


def bulbo(ac):
    return f"minecraft:waxed_copper_bulb[lit={str(ac).lower()},powered=false]"


def comum():
    ns = lg.NS
    lg.f("dep/achar", [
        "$scoreboard players set #n vv $(n)", "scoreboard players set #t vv 0", "scoreboard players set #27 vv 27",
        '$data modify storage viverde:t a set value {d:"$(d)",c:"$(c)",e:"$(e)",i:$(i),n:$(n)}',
        f"function {ns}:dep/tentar with storage viverde:t a"])
    lg.f("dep/tentar", [
        "$scoreboard players operation #p vv = $(d)_$(c) vv", "scoreboard players operation #p vv %= #n vv",
        "scoreboard players operation #k vv = #p vv", "scoreboard players operation #k vv /= #27 vv",
        "scoreboard players operation #s2 vv = #p vv", "scoreboard players operation #s2 vv %= #27 vv",
        "execute store result storage viverde:t a.k int 1 run scoreboard players get #k vv",
        "execute store result storage viverde:t a.s int 1 run scoreboard players get #s2 vv",
        f"function {ns}:dep/ler with storage viverde:t a",
        f"execute store result score #ok vv run function {ns}:dep/por with storage viverde:t a",
        "scoreboard players add #p vv 1", "$scoreboard players operation $(d)_$(c) vv = #p vv",
        "execute if score #ok vv matches 1 run return 1",
        "scoreboard players add #t vv 1",
        # deu a volta inteira: categoria cheia
        f'$execute if score #t vv >= #n vv unless data storage viverde:t {{a:{{c:"{TRANSB}"}}}} run return run function {ns}:dep/$(d)_cheio with storage viverde:t a',
        "execute if score #t vv >= #n vv run return 0",
        f"return run function {ns}:dep/tentar with storage viverde:t a"])
    lg.f("dep/ler", ["$data modify storage viverde:t a.p set from storage viverde:dep $(d).$(c)[$(k)]"])
    lg.f("dep/por", ["$execute if items block $(p) container.$(s) * run return 0",
                     "$item replace block $(p) container.$(s) from block $(e) container.$(i)",
                     "$execute unless items block $(p) container.$(s) * run return 0",
                     "$item replace block $(e) container.$(i) with minecraft:air",
                     "scoreboard players add #mov vv 1", "return 1"])
    for c, (_, l) in CAT.items():
        if l:
            lg.extras[f"{ns}/tags/item/{c}.json"] = {"values": [{"id": ("#minecraft:" + i[1:]) if i[0] == "#" else "minecraft:" + i, "required": False} for i in l]}
