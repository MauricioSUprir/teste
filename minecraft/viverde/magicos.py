"""Cinco itens mágicos num baú, sobre uma plataforma 3x3 no meio do lago.

Funcionam sem mod: segure o item e AGACHE. Agachar é igual no computador, no celular e no videogame.
Os poderes atingem monstros e bichos, nunca outros jogadores, e nenhum deles quebra blocos."""
import json

import logica as lg
import nucleo as k
from nucleo import MAR, box, put

X, Z = 470, 690
# nome, item, cor, recarga em segundos, descrição
ITENS = [
    ("mjolnir", "Mjölnir", "mace", "aqua", 3, "Chama um raio onde você estiver olhando"),
    ("tesseract", "Tesseract", "heart_of_the_sea", "blue", 4, "Teleporta para onde você estiver olhando"),
    ("manopla", "Manopla do Infinito", "nether_star", "gold", 10, "Explosão de energia em volta de você"),
    ("olho", "Olho de Agamotto", "clock", "green", 15, "Para o tempo dos monstros por 6 segundos"),
    ("fenix", "Força da Fênix", "blaze_powder", "red", 12, "Voa para o alto, plana, cura e resiste ao fogo"),
]
ALVOS = "type=!player,type=!item,type=!item_frame,type=!glow_item_frame,type=!painting,type=!armor_stand,type=!minecart,type=!chest_minecart,type=!hopper_minecart,type=!experience_orb,type=!lightning_bolt,type=!marker,type=!villager,tag=!vv_bicho"
NAO_SOLIDO = ["air", "cave_air", "void_air", "water", "light", "short_grass", "tall_grass", "fern", "large_fern", "snow", "torch", "vine", "seagrass", "tall_seagrass", "kelp", "kelp_plant", "rail", "powered_rail",
              "detector_rail", "redstone_wire", "pink_petals", "lever", "chain", "lantern", "string", "tripwire", "#flowers", "#wool_carpets", "#buttons", "#all_signs", "#saplings"]


def itens():
    out = []
    for i, (ident, nome, item, cor, rec, desc) in enumerate(ITENS):
        t = lambda s, c, **a: {"text": s, "color": c, "italic": k.Byte(0), **a}
        c = {"minecraft:custom_name": json.dumps({"text": nome, "color": cor, "bold": True, "italic": False}, ensure_ascii=False),
             "minecraft:lore": [json.dumps({"text": s, "color": q, "italic": False}, ensure_ascii=False) for s, q in ((desc, "white"), ("Segure e AGACHE para usar", "yellow"), (f"Recarga: {rec} segundos", "gray"))],
             "minecraft:custom_data": {"vvmag": ident}, "minecraft:enchantment_glint_override": k.Byte(1), "minecraft:max_stack_size": 1, "minecraft:rarity": "epic"}
        if item == "mace":
            c["minecraft:unbreakable"] = {}
            c["minecraft:enchantments"] = {"levels": {"minecraft:density": 5, "minecraft:wind_burst": 1}}
        out.append({"Slot": k.Byte(11 + i), "id": "minecraft:" + item, "count": 1, "components": c})
    return out


def fazer(m, ctx):
    y = MAR
    assert m["lago"][X - 1:X + 2, Z - 1:Z + 2].all()
    for dx in (-1, 0, 1):
        for dz in (-1, 0, 1):
            put(X + dx, y, Z + dz, "gold_block" if dx == dz == 0 else "sea_lantern" if dx and dz else "chiseled_quartz_block")
    put(X, y + 1, Z, "chest[facing=south,type=single,waterlogged=false]", {"Items": itens()})
    ctx["sem_estoque"].add((X, y + 1, Z))
    ctx["pontos"]["Itens mágicos (plataforma no lago)"] = (X, y + 1, Z + 1)
    funcoes()


def funcoes():
    f, ns = lg.f, lg.NS
    lg.extras[f"{ns}/tags/block/atravessa.json"] = {"values": [{"id": "#minecraft:" + b[1:] if b[0] == "#" else "minecraft:" + b, "required": False} for b in NAO_SOLIDO]}
    lg.extras[f"{ns}/predicate/agachado.json"] = {"condition": "minecraft:any_of", "terms": [         # formato até a 1.21.11; o converter_26.py passa para o da 26.4
        {"condition": "minecraft:entity_properties", "entity": "this", "predicate": {"flags": {"is_sneaking": True}}},
        {"condition": "minecraft:entity_properties", "entity": "this", "predicate": {"type_specific": {"type": "minecraft:player", "input": {"sneak": True}}}}]}
    lg.mais("iniciar", ["scoreboard objectives add vv_mag dummy"])
    lg.mais("tick", ["execute as @a[scores={vv_mag=1..}] run scoreboard players remove @s vv_mag 1",
                     f"execute as @a[tag=vv_agachou] unless predicate {ns}:agachado run tag @s remove vv_agachou",
                     f"execute as @a[tag=!vv_agachou] if items entity @s weapon.mainhand *[custom_data~{{}}] if predicate {ns}:agachado at @s run function {ns}:magia/usar"])
    f("magia/usar", ["tag @s add vv_agachou"] + [f"execute if items entity @s weapon.mainhand *[custom_data~{{vvmag:\"{i[0]}\"}}] run return run function {ns}:magia/{i[0]}_1" for i in ITENS])
    P = lambda t, c: f"title @s actionbar {json.dumps({'text': t, 'color': c}, ensure_ascii=False)}"
    for ident, nome, _, cor, rec, _d in ITENS:
        f(f"magia/{ident}_1", ["scoreboard players set #20 vv 20", "scoreboard players operation #r vv = @s vv_mag", "scoreboard players add #r vv 19", "scoreboard players operation #r vv /= #20 vv",
                               f'execute if score @s vv_mag matches 1.. run return run title @s actionbar [{{"text":"{nome}: espere ","color":"gray"}},{{"score":{{"name":"#r","objective":"vv"}}}},{{"text":" s"}}]',
                               f"scoreboard players set @s vv_mag {rec * 20}", P(nome + "!", cor), f"function {ns}:magia/{ident}"])
    # mira: anda meio bloco por vez até um bloco sólido ou uma criatura
    def mira(nome, passos, poeira, fim):
        f(f"magia/{nome}", ["tag @s add vv_mago", f"scoreboard players set #passo vv {passos}", f"execute anchored eyes positioned ^ ^ ^1 run function {ns}:magia/{nome}_anda", "tag @s remove vv_mago"])
        f(f"magia/{nome}_anda", ["scoreboard players remove #passo vv 1", poeira,
                                 f"execute positioned ~-.5 ~-.5 ~-.5 if entity @e[{ALVOS},dx=0,dy=0,dz=0] positioned ~.5 ~.5 ~.5 run return run function {ns}:magia/{nome}_fim",
                                 f"execute unless block ^ ^ ^.5 #{ns}:atravessa run return run function {ns}:magia/{nome}_fim",
                                 f"execute if score #passo vv matches ..0 run return run function {ns}:magia/{nome}_fim",
                                 f"execute positioned ^ ^ ^.5 run function {ns}:magia/{nome}_anda"])
        f(f"magia/{nome}_fim", fim)
    mira("mjolnir", 100, "particle minecraft:electric_spark ~ ~ ~ .05 .05 .05 0 1", [
        "summon minecraft:lightning_bolt ~ ~ ~", f"execute as @e[{ALVOS},distance=..4] run damage @s 14 minecraft:lightning_bolt by @a[tag=vv_mago,limit=1]",
        "particle minecraft:explosion_emitter ~ ~1 ~"])
    mira("tesseract", 80, "particle minecraft:end_rod ~ ~ ~ 0 0 0 0 1", [
        "execute at @s run particle minecraft:reverse_portal ~ ~1 ~ .4 .8 .4 .05 60",
        # procura um lugar com dois blocos livres para ninguém ficar preso
        *[f"execute if score @s vv_mag matches 1.. align xyz positioned ~.5 ~{h} ~.5 if block ~ ~ ~ #{ns}:atravessa if block ~ ~1 ~ #{ns}:atravessa run return run function {ns}:magia/tesseract_vai" for h in (-1, 0, 1, 2)],
        P("Não cabe ninguém ali", "red"), "scoreboard players set @s vv_mag 10"])
    f("magia/tesseract_vai", ["tp @s ~ ~ ~", "effect give @s slow_falling 3 0 true", "playsound minecraft:entity.enderman.teleport player @a ~ ~ ~ 1 1", "particle minecraft:reverse_portal ~ ~1 ~ .4 .8 .4 .05 60"])
    f("magia/manopla", ["tag @s add vv_mago", "particle minecraft:sonic_boom ~ ~1 ~", "particle minecraft:totem_of_undying ~ ~1 ~ 4 1 4 .4 250", "playsound minecraft:entity.warden.sonic_boom player @a ~ ~ ~ 1 1.2",
                        f"execute as @e[{ALVOS},distance=..9] run damage @s 18 minecraft:magic by @a[tag=vv_mago,limit=1]",
                        f"execute as @e[{ALVOS},distance=..9] run effect give @s levitation 1 6 true", f"execute as @e[{ALVOS},distance=..9] run effect give @s slowness 6 3 true",
                        "effect give @s resistance 6 2 true", "effect give @s strength 6 1 true", "tag @s remove vv_mago"])
    f("magia/olho", [f"tag @e[{ALVOS},distance=..16,nbt=!{{NoAI:1b}}] add vv_parado", "execute as @e[tag=vv_parado] run data merge entity @s {NoAI:1b}", "execute as @e[tag=vv_parado] run effect give @s glowing 6 0 true",
                     "particle minecraft:happy_villager ~ ~1 ~ 6 2 6 0 200", "playsound minecraft:block.beacon.deactivate player @a ~ ~ ~ 1 .6", "effect give @s speed 6 2 true", f"schedule function {ns}:magia/olho_volta 6s"])
    f("magia/olho_volta", ["execute as @e[tag=vv_parado] run data merge entity @s {NoAI:0b}", "tag @e[tag=vv_parado] remove vv_parado"])
    f("magia/fenix", ["effect give @s levitation 2 14 true", "effect give @s fire_resistance 30 0 true", "effect give @s regeneration 8 2 true", "effect give @s absorption 30 1 true",
                      "particle minecraft:flame ~ ~1 ~ .6 1 .6 .15 150", "playsound minecraft:item.firecharge.use player @a ~ ~ ~ 1 .7", "effect give @s slow_falling 16 0 true",
                      f"execute as @e[{ALVOS},distance=..6] run damage @s 8 minecraft:magic", f"execute as @e[{ALVOS},distance=..6] run data merge entity @s {{Fire:100s}}"])
    put_ = f"setblock {X} {MAR + 1} {Z} minecraft:chest[facing=south]" + k.snbt_texto({"Items": itens()})
    f("magia/repor", [f"setblock {X} {MAR + 1} {Z} minecraft:air", put_, lg.diga("Os 5 itens mágicos estão de volta no baú do lago", "gold")])
