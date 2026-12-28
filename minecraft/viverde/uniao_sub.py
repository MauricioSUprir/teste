"""Base da União por baixo e por dentro: armazém, indústria, tesouraria, conselho com votação e central de comando."""
import math

import ambientes as am
import deposito as dp
import logica as lg
import maquinas as mq
import megabase as mb
import nucleo as k
import terreno as t
from nucleo import box, get, livre, placa, put, rng
from uniao import CX, CZ, ELEV, L, MEIA, RM, YU, letras

XA, XB = CX - 50, CX + 49
ZA, ZB = CZ - 48, CZ + 20
C1, C2 = CZ - 17, CZ - 13
S1, S2, S3 = L - 13, L - 27, L - 41                     # níveis de piso
PASS = (10, None, "")


def fazer(m, ctx):
    rng.seed(404)
    for s, alt in ((S1, 8), (S2, 9), (S3, 8)):
        box(XA - 2, s - 3, ZA - 14, XB + 2, s + alt + 2, ZB + 2, "polished_deepslate")
    P = "polished_andesite"
    a = am.predio(XA, ZA, XB, ZB, S1, 8, [(45, None, "ARMAZÉM|LESTE-OESTE"), PASS, (45, None, "ARMAZÉM|ALIMENTOS")],
                  [(20, None, "GRANEL"), (18, None, "DOAÇÕES"), (16, "distribuicao", "RETIRADA"), (12, None, "ESTAÇÃO|DA UNIÃO"), (18, None, "NÃO|EMPILHÁVEIS"), (16, None, "SHULKERS")], (C1, C2), parede=P, teto="polished_deepslate")
    b = am.predio(XA, ZA, XB, ZB, S2, 9, [(24, None, "SUPER|FORNALHA"), (21, None, "FABRICAÇÃO|AUTOMÁTICA"), PASS, (22, None, "CANA E|BAMBU"), (23, None, "ABÓBORA E|MELANCIA")],
                  [(20, None, "CACTO"), (20, None, "PEDRAS E|BASALTO"), (18, None, "POÇÕES E|COMPOSTAGEM"), (22, None, "MEL, LÃ|E ALGAS"), (20, "expansao", "EXPANSÃO")], (C1, C2), parede=P, teto="polished_deepslate")
    c = am.predio(XA, ZA, XB, ZB, S3, 8, [(45, None, "TESOURO DA|UNIÃO"), PASS, (45, None, "ESTAÇÕES DE|EQUIPAMENTO")],
                  [(22, None, "SALA DE|SENHA"), (18, "arquivo", "ARQUIVO|HISTÓRICO"), (16, "reuniao", "REUNIÃO|RESERVADA"), (22, None, "BIBLIOTECA|RESERVADA"), (22, "tecnica", "CONTROLE|SECUNDÁRIO")], (C1, C2), parede=P, teto="polished_deepslate")
    # átrio dos elevadores em cada nível
    for s in (S1, S2, S3):
        box(CX - 16, s, ZA - 10, CX + 16, s, ZA - 1, "polished_andesite"); box(CX - 16, s + 1, ZA - 9, CX + 16, s + 7, ZA - 1, "air")
        x0 = XA + 45
        box(x0, s + 1, ZA - 1, x0 + 8, s + 6, C1 - 1, "air"); box(x0, s, ZA - 1, x0 + 8, s, C1 - 1, "polished_andesite")
        for x in range(CX - 14, CX + 15, 7):
            put(x, s + 8, ZA - 5, "sea_lantern")
        for z in range(ZA + 2, C1, 6):
            put(x0 + 4, s + 7 if get(x0 + 4, s + 7, z) != "minecraft:air" else s + (9 if s != S2 else 10), z, "sea_lantern")
        placa(CX, s + 3, ZA - 9, "south", {S1: ["1º SUBSOLO", "ARMAZÉM"], S2: ["2º SUBSOLO", "INDÚSTRIA"], S3: ["3º SUBSOLO", "TESOURARIA"]}[s], cor="yellow") if k.cheio(get(CX, s + 3, ZA - 10)) else None
    _elev()
    armazem(ctx, a); industria(ctx, b); tesouraria(ctx, c)
    conselho(ctx); comando(ctx)
    ctx["plantas"]["Base da União - subsolos"] = (XA - 2, ZA - 12, XB + 2, ZB + 32, [("3º subsolo - tesouraria", S3), ("2º subsolo - indústria", S2), ("1º subsolo - armazém", S1)])
    ctx["plantas"]["Base da União - anéis"] = (CX - 86, CZ - 86, CX + 86, CZ + 86, [("Anel inferior - 1º piso", L), ("Anel inferior - 2º piso", L + 7), ("Anel superior - 1º piso", YU), ("Anel superior - 2º piso", YU + 7)])


def _elev():
    par = [S3 + 1, S2 + 1, S1 + 1, L + 1, L + 8, YU + 1, YU + 8]
    for n, a in enumerate(ELEV):
        x, z = round(CX + (RM - MEIA + 3) * math.cos(a)), round(CZ + (RM - MEIA + 3) * math.sin(a))
        am.elevador(x, z, S3 - 1, YU + 9, par, desce=bool(n))
        for y in par:
            for q in range(3, 6):
                for y_ in (y, y + 1):
                    if "glass" not in get(x, y_, z + q) and livre(x, y_, z + q) is False and "door" not in get(x, y_, z + q) and y < L:
                        put(x, y_, z + q, "air")


def armazem(ctx, s):
    y = S1 + 1
    cats = list(dp.CAT)
    bancos, luz = {}, {}
    for r, lista in ((s["ARMAZÉM|LESTE-OESTE"], cats[:9]), (s["ARMAZÉM|ALIMENTOS"], cats[9:])):
        i = 0
        for f, z in (("south", r[1] + 1), ("north", r[1] + 11), ("south", r[1] + 13), ("north", r[1] + 23)):
            for j in range(3):
                if i >= len(lista):
                    break
                x = r[0] + 1 + j * 15
                c = lista[i]; i += 1
                bancos[c] = am.banco_baus(x, z, y, 6, 4, f, c, ctx, rotulo=dp.CAT[c][0])
                luz[c] = [(x + 2 + q, y + 5, z) for q in range(8)]
                for p in luz[c]:
                    put(*p, dp.bulbo(False)[10:])
        mb.sala_base(r, y, 8, "polished_andesite")
    r = s["DOAÇÕES"]
    mb.sala_base(r, y, 8, "spruce_planks")
    mb.entrada_deposito(ctx, "uniao", (r[0] + r[2]) // 2 - 1, y, r[3] - 1, "north", bancos, luz)
    placa((r[0] + r[2]) // 2, y + 4, r[3] - 1, "north", ["DOAÇÕES", "tudo que entra", "aqui é de todos"], cor="yellow") if k.cheio(get((r[0] + r[2]) // 2, y + 4, r[3])) else None
    r = s["GRANEL"]
    mb.sala_base(r, y, 8)
    ctx["maq"].append(("Separador de granel (União)", mq.reg(mq.rs.separador_de_itens(mq.Quadro(r[0] + 4, y + 4, r[3] - 8, "east", "south"), ["cobblestone", "iron_ingot", "coal", "redstone"]))))
    r = s["NÃO|EMPILHÁVEIS"]
    mb.sala_base(r, y, 8, "spruce_planks")
    for i, c in enumerate(("combate", "ferramentas", "pocoes")):
        am.banco_baus(r[0] + 2, r[1] + 5 + i * 9, y, 6, 3, "south", c, ctx, rotulo="NÃO|EMPILHÁVEIS")
    r = s["SHULKERS"]
    mb.sala_base(r, y, 8)
    for i, (tit, carrega) in enumerate((("CARREGAR", True), ("DESCARREGAR", False))):
        x = r[0] + 3 + i * 6; z = r[1] + 14
        # carregar: baú > funil > shulker; descarregar: shulker > funil > baú
        box(x - 1, y - 0, z + 1, x + 1, y + 3, z + 1, "polished_andesite")
        if carrega:
            put(x, y + 2, z, "chest[facing=north,type=single,waterlogged=false]"); put(x, y + 1, z, "hopper[facing=down,enabled=true]"); put(x, y, z, "shulker_box[facing=up]")
        else:
            put(x, y + 2, z, "shulker_box[facing=up]"); put(x, y + 1, z, "hopper[facing=down,enabled=true]"); put(x, y, z, "chest[facing=north,type=single,waterlogged=false]")
        placa(x, y + 3, z, "north", ["SHULKER", tit, "troque a caixa", "quando terminar"], cor="yellow")
    r = s["ESTAÇÃO|DA UNIÃO"]
    box(r[0], S1, r[1], r[2], S1, r[3] + 4, "polished_andesite"); box(r[0] + 1, y, r[1], r[2] - 1, y + 5, r[3] + 4, "air")
    ctx["passagem_uniao"] = (r[0] + 1, r[2] - 1, r[3] + 4, S1)
    mb.sala_base(r, y, 8, "polished_andesite")


def industria(ctx, s):
    y = S2 + 1
    for n, r in s.items():
        if n and n != "EXPANSÃO":
            mb.sala_base(r, y, 9)
    N = lambda r, u=4, dz=7: mq.Quadro(r[0] + u, y + 1, r[1] + dz, "east", "north")
    S = lambda r, u=4, dz=7: mq.Quadro(r[0] + u, y + 1, r[3] - dz, "east", "south")
    A = lambda n, q: ctx["maq"].append((n + " (União)", q))
    r = s["SUPER|FORNALHA"]
    A("Superfornalha", mq.superfornalha(N(r, 6), 12)); A("Altos-fornos", mq.superfornalha(N(r, 6, 20), 12, "blast_furnace"))
    r = s["FABRICAÇÃO|AUTOMÁTICA"]
    for i, (it, sa, sl, no) in enumerate((("wheat", "bread", (0, 1, 2), "Pão"), ("iron_ingot", "iron_block", range(9), "Bloco de ferro"), ("gold_ingot", "gold_block", range(9), "Bloco de ouro"), ("redstone", "redstone_block", range(9), "Bloco de redstone"))):
        A("Fabricador de " + no.lower(), mq.fabricador(mq.Quadro(r[0] + 2 + i * 5, y + 1, r[1] + 6, "east", "north"), it, sa, sl, no))
    r = s["CANA E|BAMBU"]
    A("Fazenda de cana", mq.fazenda_coluna(N(r, 5), n=10)); A("Fazenda de bambu", mq.fazenda_coluna(N(r, 5, 20), "bamboo", 10, "Bambu"))
    r = s["ABÓBORA E|MELANCIA"]
    A("Fazenda de abóbora", mq.fazenda_fruta(N(r, 6), n=8)); A("Fazenda de melancia", mq.fazenda_fruta(N(r, 6, 20), "melon", 8, "Melancia"))
    A("Fazenda de cacto", mq.fazenda_cacto(S(s["CACTO"], 5), 8)); A("Geradores de pedra", mq.geradores(S(s["PEDRAS E|BASALTO"], 4)))
    r = s["POÇÕES E|COMPOSTAGEM"]
    A("Poções automáticas", mq.pocoes(S(r, 5))); A("Compostagem", mq.compostagem(S(r, 12)))
    r = s["MEL, LÃ|E ALGAS"]
    animais(ctx, r, y)


def animais(ctx, r, y):
    """Currais de vidro com dispensers de tesoura e um tanque de algas. O botão colhe e manda tudo para o barril."""
    xa, zb = r[0] + 1, r[3] - 2
    pn = lg.painel(((r[0] + r[2]) // 2, y, zb - 8))
    for i, (tit, chao) in enumerate((("LÃ", "grass_block[snowy=false]"), ("MEL", "grass_block[snowy=false]"), ("ALGAS", "sand"))):
        x = xa + i * 7
        z = zb - 5
        box(x, y, z, x + 5, y + 5, zb, "glass"); box(x + 1, y + 1, z + 1, x + 4, y + 4, zb - 1, "air"); box(x + 1, y, z + 1, x + 4, y, zb - 1, chao)
        barril = (x + 4, y, z - 1)
        put(x + 3, y, z - 1, "polished_andesite"); put(x + 2, y, z - 1, "polished_andesite"); put(x + 2, y + 1, z - 1, "polished_andesite")
        put(*barril, am.BAR)
        placa(x + 4, y + 1, z - 1, "north", ["COLHEITA"])
        cx, cz = x + 2.5, (z + zb) / 2
        junta = [f"execute positioned {x} {y} {z - 2} as @e[type=item,dx=5,dy=5,dz=9] run function viverde:colhe/{i}_guarda"]
        # guarda cada pilha no barril por meio de um funil invisível: teleporta para cima do funil
        put(x + 3, y + 1, z - 1, "hopper[facing=east,enabled=true]") if False else None
        put(x + 4, y - 1 + 1, z - 1, am.BAR)
        put(x + 4, y + 1, z - 1, "hopper[facing=down,enabled=true]"); put(x + 4, y + 2, z - 1, "glass")
        placa(x + 4, y, z - 2, "north", [tit, "colheita no", "barril"]) if False else None
        lg.f(f"colhe/{i}_guarda", [f"tp @s {x + 4.5} {y + 1.7} {z - .5}"])
        if tit == "LÃ":
            lg.mais("povoar", [f"summon sheep {x + 2 + q % 2} {y + 1} {z + 2 + q // 2} {{PersistenceRequired:1b,Color:{c}b,Tags:[\"vv_bicho\"]}}" for q, c in enumerate((0, 5, 3, 14))])
            colhe = [f"execute positioned {x + 1} {y} {z + 1} as @e[type=sheep,dx=3,dy=3,dz=3] unless data entity @s {{Sheared:1b}} at @s run function viverde:colhe/tosa"]
            lg.f("colhe/tosa", [f"execute if entity @s[nbt={{Color:{c}b}}] run summon item ~ ~1 ~ {{Item:{{id:\"minecraft:{n}_wool\",count:2}}}}" for c, n in ((0, "white"), (5, "lime"), (3, "light_blue"), (14, "red"))] +
                 ["data modify entity @s Sheared set value 1b", "playsound minecraft:entity.sheep.shear block @a ~ ~ ~"])
        elif tit == "MEL":
            nests = [(x + 1 + q, y + 3, zb - 1) for q in range(4)]
            for q, p in enumerate(nests):
                put(*p, "beehive[facing=north,honey_level=0]"); put(p[0], y + 1, zb - 2, ("poppy", "allium", "cornflower", "dandelion")[q])
            lg.mais("povoar", [f"summon bee {x + 2 + q % 2} {y + 2} {z + 2} {{PersistenceRequired:1b,Tags:[\"vv_bicho\"]}}" for q in range(4)])
            colhe = [l for p in nests for l in (f"execute if block {lg.pos(p)} minecraft:beehive[honey_level=5] run summon item {p[0] + .5} {p[1] - 1} {p[2] - .5} {{Item:{{id:\"minecraft:honeycomb\",count:3}}}}",
                     f"execute if block {lg.pos(p)} minecraft:beehive[honey_level=5] run data modify storage viverde:t mel set value 1b",
                     f"execute if block {lg.pos(p)} minecraft:beehive[honey_level=5] run setblock {lg.pos(p)} minecraft:beehive[facing=north,honey_level=0]")]
        else:
            box(x + 1, y + 1, z + 1, x + 4, y + 4, zb - 1, "water")
            for a in range(1, 5):
                for b in range(1, zb - z):
                    put(x + a, y + 1, z + b, "kelp_plant"); put(x + a, y + 2, z + b, "kelp[age=0]")
            colhe = [f"fill {x + 1} {y + 3} {z + 1} {x + 4} {y + 4} {zb - 1} minecraft:water destroy",
                     f"fill {x + 1} {y + 2} {z + 1} {x + 4} {y + 2} {zb - 1} minecraft:kelp[age=0]"]
        lg.f(f"colhe/{i}", colhe + [f"schedule function viverde:colhe/{i}_b 10t"])
        lg.f(f"colhe/{i}_b", junta + [f"schedule function viverde:colhe/{i}_c 10t"])
        lg.f(f"colhe/{i}_c", junta)
        lg.botao(pn, (x + 2, y + 1, z - 2), "north", f"colhe/{i}")
        placa(x + 3, y, z - 2, "north", [tit, "botão colhe", "barril ao lado"], cor="yellow")
        ctx["colhe"].append((tit, f"colhe/{i}", barril))


def tesouraria(ctx, s):
    y = S3 + 1
    r = s["TESOURO DA|UNIÃO"]
    mb.porta_cofre(ctx, r, y, C1, "norte", "uniao")
    # três salas de reserva atrás do cofre: diamante, netherite e ouro
    for i, (n, bl, cat) in enumerate((("DIAMANTE", "diamond_block", "diamantes"), ("NETHERITE", "netherite_block", "netherite"), ("OURO", "gold_block", "ouro"))):
        x = r[0] + 1 + i * 15
        box(x, y, r[1], x + 12, y + 4, r[1] + 7, "polished_blackstone_bricks"); box(x + 1, y, r[1] + 1, x + 11, y + 3, r[1] + 7, "air")
        for a in (x, x + 12):
            for q in range(5):
                put(a, y + q, r[1] + 7, bl if n != "NETHERITE" else ("netherite_block" if q == 2 else "ancient_debris"))
        am.banco_baus(x + 2, r[1] + 1, y, 4, 2, "south", cat, ctx, rotulo=n)
        put(x + 6, y + 4, r[1] + 4, "sea_lantern")
    r = s["SALA DE|SENHA"]
    zz = r[1] + 6
    box(r[0], y, zz, r[2], y + 7, zz + 2, "polished_deepslate")
    q = mq.Quadro(r[0] + 3, y, zz, "east", "south")
    ctx["maq"].append(("Cofre com senha (União)", mq.reg(mq.rs.cofre_com_senha(q, (0, 1, 1, 0, 1, 1)))))
    for i in range(6):
        placa(r[0] + 3 + 2 * i, y + 2, zz - 1, "north", [f"alavanca {i + 1}"])
    am.mobiliar(am.retangulo(r[0], zz + 3, r[2], r[3]), y, 8, "tesouro", [(r[0] + 16, zz + 3), (r[0] + 15, zz + 3)], nome="ITENS RAROS")
    mb.sala_base((r[0], r[1], r[2], zz - 1), y, 8)
    r = s["BIBLIOTECA|RESERVADA"]
    zz = r[3] - 9
    box(r[0], y, zz, r[2], y + 7, r[3], "polished_blackstone_bricks")
    q = mq.Quadro(r[0] + 14, y, zz, "east", "south")
    box(r[0] + 1, y, zz + 3, r[0] + 12, y + 3, r[3] - 1, "air"); box(r[0] + 8, y, zz + 1, r[0] + 13, y + 2, zz + 1, "air"); box(r[0] + 8, y, zz + 1, r[0] + 8, y + 2, zz + 3, "air")
    ctx["maq"].append(("Estante secreta (União)", mq.reg(mq.rs.porta_secreta_biblioteca(q))))
    m = (r[0] + r[2]) // 2
    am.mobiliar(am.retangulo(r[0], r[1], r[2], zz - 1), y, 8, "biblioteca", [(m, r[1]), (m + 1, r[1])] + [(r[0] + d, zz - 1) for d in (13, 14, 15)], nome="BIBLIOTECA RESERVADA")
    am.mobiliar(am.retangulo(r[0] + 1, zz + 3, r[0] + 12, r[3] - 1), y, 4, "secreta", [(r[0] + 8, zz + 3)], nome="SALA SECRETA", luz=None)
    put(r[0] + 4, y + 4, r[3] - 3, "sea_lantern")
    estacoes(ctx, s["ESTAÇÕES DE|EQUIPAMENTO"], y)


def estacoes(ctx, r, y):
    """Dez cabines individuais: baú duplo com o equipamento, bigorna, ferraria, baú do Fim e expositor de armadura."""
    mb.sala_base(r, y, 8, "polished_andesite")
    cores = ("red", "orange", "yellow", "lime", "green", "cyan", "light_blue", "blue", "purple", "pink")
    for i in range(10):
        lin, col = divmod(i, 5)
        x = r[0] + 1 + col * 9
        z = r[1] + (1 if lin == 0 else 14)
        c = cores[i]
        box(x, y, z, x + 6, y + 5, z, f"{c}_concrete"); box(x, y, z, x, y + 5, z + 5, f"{c}_concrete"); box(x + 6, y, z, x + 6, y + 5, z + 5, f"{c}_concrete")
        box(x, y + 5, z, x + 6, y + 5, z + 5, "polished_deepslate"); put(x + 3, y + 5, z + 3, "sea_lantern")
        for a, tp in ((1, "right"), (2, "left")):
            put(x + a, y, z + 1, f"chest[facing=south,type={tp},waterlogged=false]"); ctx["baus"].append(((x + a, y, z + 1), f"kit{a}"))
            put(x + a, y + 1, z + 1, f"chest[facing=south,type={tp},waterlogged=false]"); ctx["baus"].append(((x + a, y + 1, z + 1), f"kit{a + 2}"))
        put(x + 3, y, z + 1, "smithing_table"); put(x + 4, y, z + 1, "ender_chest[facing=south,waterlogged=false]")
        put(x + 5, y, z + 1, "anvil[facing=west]"); put(x + 5, y, z + 3, "shulker_box[facing=up]"); ctx["baus"].append(((x + 5, y, z + 3), "comida"))
        ctx["armaduras"].append((x + 1.5, y, z + 3.5, c))
        placa(x + 4, y + 2, z + 1, "south", ["ESTAÇÃO DE", "EQUIPAMENTO", f"membro {c}" if False else "escreva seu", "nome aqui"], cor="yellow", encerada=False)


def conselho(ctx):
    """Mesa redonda para dez, votação sim/não e placar luminoso."""
    cel, pr, y, a = ctx["conselho"]
    cx, cz = sum(c[0] for c in cel) / len(cel), sum(c[1] for c in cel) / len(cel)
    cx, cz = round(cx), round(cz)
    cel = {(int(p), int(q)) for p, q in cel}
    for x in range(cx - 9, cx + 10):
        for z in range(cz - 6, cz + 7):
            if (x, z) in cel:
                box(x, y, z, x, y + 3, z, "air")
    # mesa oval
    for dx in range(-6, 7):
        for dz in range(-2, 3):
            if (dx / 6.4) ** 2 + (dz / 2.4) ** 2 <= 1:
                put(cx + dx, y, cz + dz, "dark_oak_planks" if abs(dz) < 2 and abs(dx) < 5 else am.sl("dark_oak"))
    put(cx, y + 1, cz, "gold_block"); put(cx, y + 2, cz, "lantern[hanging=false]")
    pn = lg.painel((cx, y, cz))
    lampadas = []
    for i in range(10):
        dx = (i % 5) * 2 - 4
        s = -1 if i < 5 else 1
        z = cz + s * 3
        put(cx + dx, y, z, am.st("dark_oak", "north" if s < 0 else "south"))
        lamp = (cx + dx, y + 1, cz + s)
        put(cx + dx, y, cz + s, "dark_oak_planks"); put(*lamp, "white_concrete"); lampadas.append(lamp)
        f = "north" if s < 0 else "south"
        put(cx + dx, y, cz + 2 * s, "dark_oak_planks")
        lg.f(f"voto/{i}_sim", [f"execute unless score #votacao vv matches 1 run return run tellraw @p {{\"text\":\"Abra a votação primeiro\",\"color\":\"red\"}}", f"scoreboard players set #v{i} vv 1", f"setblock {lg.pos(lamp)} minecraft:lime_concrete", "function viverde:voto/conta"])
        lg.f(f"voto/{i}_nao", [f"execute unless score #votacao vv matches 1 run return run tellraw @p {{\"text\":\"Abra a votação primeiro\",\"color\":\"red\"}}", f"scoreboard players set #v{i} vv -1", f"setblock {lg.pos(lamp)} minecraft:red_concrete", "function viverde:voto/conta"])
        # dois botões na mesa: carvalho = sim, pedra = não
        lg.botao(pn, (cx + dx, y + 1, cz + 2 * s), f, f"voto/{i}_sim", face="floor", tipo="oak_button")
        put(cx + dx + 1, y, cz + 2 * s, "dark_oak_planks")
        lg.botao(pn, (cx + dx + 1, y + 1, cz + 2 * s), f, f"voto/{i}_nao", face="floor", tipo="polished_blackstone_button")
    P = "@a[distance=..40]"
    lg.f("voto/abrir", ["scoreboard players set #votacao vv 1"] + [f"scoreboard players set #v{i} vv 0" for i in range(10)] + [f"setblock {lg.pos(p)} minecraft:white_concrete" for p in lampadas] +
         lg.titulo(P, "VOTAÇÃO ABERTA", "yellow", "madeira = sim   pedra = não"))
    lg.f("voto/conta", ["scoreboard players set #sim vv 0", "scoreboard players set #nao vv 0"] + [f"execute if score #v{i} vv matches 1 run scoreboard players add #sim vv 1" for i in range(10)] +
         [f"execute if score #v{i} vv matches -1 run scoreboard players add #nao vv 1" for i in range(10)] +
         [f'title {P} actionbar [{{"text":"SIM ","color":"green"}},{{"score":{{"name":"#sim","objective":"vv"}}}},{{"text":"   NÃO ","color":"red"}},{{"score":{{"name":"#nao","objective":"vv"}}}}]'])
    lg.f("voto/encerrar", ["execute unless score #votacao vv matches 1 run return 0", "function viverde:voto/conta", "scoreboard players set #votacao vv 0"] +
         ["execute if score #sim vv > #nao vv run function viverde:voto/aprovado", "execute if score #sim vv < #nao vv run function viverde:voto/rejeitado", "execute if score #sim vv = #nao vv run function viverde:voto/empate"])
    lg.f("voto/aprovado", lg.titulo(P, "APROVADO", "green")); lg.f("voto/rejeitado", lg.titulo(P, "REJEITADO", "red")); lg.f("voto/empate", lg.titulo(P, "EMPATE", "yellow"))
    for dx, fn, tx in ((-7, "voto/abrir", ["ABRIR", "VOTAÇÃO"]), (7, "voto/encerrar", ["ENCERRAR", "e ver resultado"])):
        put(cx + dx, y, cz, "polished_blackstone"); lg.botao(pn, (cx + dx, y + 1, cz), "south", fn, face="floor")
        put(cx + dx, y, cz + 1, "polished_blackstone"); placa_ = k.nbt_placa(tx, "yellow")
        put(cx + dx, y + 1, cz + 1, "dark_oak_sign[rotation=0,waterlogged=false]", placa_)
    ctx["pontos"]["Conselho da União (mesa e votação)"] = (cx, y, cz + 5)


def comando(ctx):
    """Central de comando: painel com alavancas e botões que controlam a base inteira."""
    cel, pr, y, a = ctx["controle"]
    cel = {(int(p), int(q)) for p, q in cel}
    cx, cz = round(sum(c[0] for c in cel) / len(cel)), round(sum(c[1] for c in cel) / len(cel))
    lz = ctx["luzes_aneis"]
    P = "@a[distance=..60]"
    B1, B0 = dp.bulbo(True), dp.bulbo(False)
    lg.f("cmd/luz_sim", [f"setblock {lg.pos(p)} {B1}" for p in lz] + [lg.diga("Luzes dos anéis acesas", alvo=P)])
    lg.f("cmd/luz_nao", [f"setblock {lg.pos(p)} {B0}" for p in lz] + [lg.diga("Luzes dos anéis apagadas", "gray", P)])
    lg.f("cmd/luz_meia", [f"setblock {lg.pos(p)} {B1 if i % 3 == 0 else B0}" for i, p in enumerate(lz)])
    lg.f("cmd/fonte_sim", [f"setblock {lg.pos(p)} minecraft:water" for p in ctx["fontes"]] + [lg.diga("Fontes ligadas", alvo=P)])
    lg.f("cmd/fonte_nao", [f"setblock {lg.pos(p)} minecraft:air" for p in ctx["fontes"]] + [lg.diga("Fontes desligadas", "gray", P)])
    # máquinas: a alavanca de cada uma continua lá; aqui muda todas de uma vez
    lev = [q for n, q in ctx["maq"] if "(União)" in n and "alav" in q]
    def chave(ligar):
        out = []
        for q in lev:
            pos, est, ap, bl, normal = q["alav"]
            out += [f"setblock {lg.pos(pos)} {est.replace('powered=false', 'powered=' + ('false' if ligar else 'true'))}", f"setblock {lg.pos(ap)} minecraft:bedrock", f"setblock {lg.pos(ap)} minecraft:{bl}"]
        return out
    lg.f("cmd/faz_sim", chave(True) + [lg.diga("Fazendas e fornalhas liberadas", alvo=P)])
    lg.f("cmd/faz_nao", chave(False) + [lg.diga("Fazendas e fornalhas paradas", "gray", P)])
    el = []
    for n, a_ in enumerate(ELEV):
        el.append((round(CX + (RM - MEIA + 3) * math.cos(a_)), S3 - 2, round(CZ + (RM - MEIA + 3) * math.sin(a_)), ("soul_sand", "magma_block")[n]))
    lg.f("cmd/elev_sim", [f"setblock {x} {q} {z} minecraft:{b}" for x, q, z, b in el] + [lg.diga("Elevadores ligados", alvo=P)])
    lg.f("cmd/elev_nao", [f"setblock {x} {q} {z} minecraft:polished_deepslate" for x, q, z, b in el] + [lg.diga("Elevadores parados: use as escadas", "gray", P)])
    lg.f("cmd/noite", ["function viverde:cmd/luz_sim", "function viverde:cmd/fonte_nao"] + lg.titulo(P, "MODO NOTURNO", "blue"))
    lg.f("cmd/evento", ["function viverde:cmd/luz_sim", "function viverde:cmd/fonte_sim"] + lg.titulo(P, "MODO EVENTO", "gold") +
         [f"summon firework_rocket {CX + dx} {L + 20} {CZ + dz} {{LifeTime:{30 + i * 4},FireworksItem:{{id:\"minecraft:firework_rocket\",count:1,components:{{\"minecraft:fireworks\":{{flight_duration:2,explosions:[{{shape:\"large_ball\",colors:[I;{c}],has_trail:1b}}]}}}}}}}}"
          for i, (dx, dz, c) in enumerate(((40, 0, 16711680), (-40, 0, 65280), (0, 40, 255), (0, -40, 16776960), (28, 28, 16711935), (-28, -28, 65535)))])
    lg.f("cmd/eco", ["function viverde:cmd/luz_meia", "function viverde:cmd/fonte_nao", "function viverde:cmd/faz_nao"] + lg.titulo(P, "MODO ECONÔMICO", "green"))
    lg.f("cmd/geral", ["function viverde:cmd/luz_nao", "function viverde:cmd/fonte_nao", "function viverde:cmd/faz_nao", "function viverde:cmd/elev_nao"] + lg.titulo(P, "DESLIGAMENTO GERAL", "red"))
    lg.f("cmd/religar", ["function viverde:cmd/luz_sim", "function viverde:cmd/fonte_sim", "function viverde:cmd/faz_sim", "function viverde:cmd/elev_sim"] + lg.titulo(P, "TUDO LIGADO", "green"))
    # painel em ilha, dois lados
    for dx in range(-5, 6):
        for dz in range(-3, 4):
            if (cx + dx, cz + dz) in cel:
                box(cx + dx, y, cz + dz, cx + dx, y + 4, cz + dz, "air")
    box(cx - 4, y, cz, cx + 4, y + 2, cz, "polished_deepslate"); box(cx - 4, y + 3, cz, cx + 4, y + 3, cz, "sea_lantern")
    pn = lg.painel((cx, y, cz))
    for i, (tit, liga, desl) in enumerate((("LUZES", "luz_sim", "luz_nao"), ("FONTES", "fonte_sim", "fonte_nao"), ("FAZENDAS", "faz_sim", "faz_nao"), ("ELEVADORES", "elev_sim", "elev_nao"))):
        x = cx - 3 + 2 * i
        lg.alavanca(pn, (x, y + 1, cz + 1), "south", "cmd/" + liga, "cmd/" + desl, True)
        placa(x, y + 2, cz + 1, "south", [tit, "para baixo:", "ligado"], cor="lime")
    for i, (tit, fn) in enumerate((("NOTURNO", "cmd/noite"), ("EVENTO", "cmd/evento"), ("ECONÔMICO", "cmd/eco"), ("DESLIGA TUDO", "cmd/geral"), ("LIGA TUDO", "cmd/religar"))):
        x = cx + 4 - 2 * i
        lg.botao(pn, (x, y + 1, cz - 1), "north", fn)
        placa(x, y + 2, cz - 1, "north", ["MODO" if i < 3 else "GERAL", tit], cor="yellow")
    ctx["pontos"]["Central de comando"] = (cx, y, cz + 3)
