"""Confere as funções que falham sem aviso quando o formato muda de versão.  Uso: testar_funcoes.py PAPER.jar PASTA(copia do mundo em world/) PORTA"""
import re, sys, time
import testar_maquinas as tm

srv = tm.Servidor(sys.argv[1], sys.argv[2], mem="3G", porta=int(sys.argv[3])); s, T = srv.cmd, srv.sim; res = []
def ok(n, c): res.append(bool(c)); print("PASSOU  " if c else "FALHOU  ", n, flush=True)
for q in ("464 684 480 700", "430 480 500 500", "456 160 567 270", "1113 700 1317 902"): s(f"forceload add {q}")
for a, b in ((470, 690), (440, 492), (522, 239), (540, 253), (1215, 800)):
    for _ in range(60):
        if T(f"if loaded {a} 64 {b}"): break
        time.sleep(.5)
time.sleep(3)
s("function viverde:magia/repor"); srv.agora(); NOMES = ("mjolnir", "tesseract", "manopla", "olho", "fenix")
ok("repor devolve os 5 itens mágicos", T(" ".join(f'if items block 470 63 690 container.{11 + i} *[custom_data~{{vvmag:"{n}"}}]' for i, n in enumerate(NOMES))))
ok("nome do Mjölnir é texto com cor, não código", T('if data block 470 63 690 Items[{Slot:11b}].components{"minecraft:custom_name":{text:"Mjölnir",color:"aqua"}}'))
ok("Mjölnir mantém encantamentos", T('if data block 470 63 690 Items[{Slot:11b}].components{"minecraft:enchantments":{"minecraft:density":5,"minecraft:wind_burst":1}}'))
ok("descrição dos itens certa", T('if data block 470 63 690 Items[{Slot:15b}].components."minecraft:lore"[{text:"Segure e AGACHE para usar"}]'))
s("setblock 470 120 690 minecraft:iron_chain"); ok("Tesseract atravessa correntes", T("if block 470 120 690 #viverde:atravessa")); s("setblock 470 120 690 air")
itens = ["oak_planks", "cobblestone", "iron_ingot", "bread", "redstone", "iron_chain", "white_wool", "diamond_sword", "dirt", "rail"]
for i, n in enumerate(itens): s(f"item replace block 440 13 492 container.{i} with minecraft:{n} 1")
for _ in range(3): s("function viverde:dep/mega"); srv.agora(); time.sleep(.5)
ok("armazém separou e esvaziou a entrada", not T("if items block 440 13 492 container.* *"))
s("kill @e[type=item]")
for i, (c, cor) in enumerate(((0, "white"), (5, "lime"), (3, "light_blue"), (14, "red"))):
    s("kill @e[type=sheep]"); s(f"summon sheep 523.5 75 240.5 {{NoAI:1b,Color:{c}b}}"); srv.agora(); time.sleep(.6); s("function viverde:colhe/0"); srv.agora()
    ok(f"tosa automática: lã {cor}", T(f'if entity @e[type=item,nbt={{Item:{{id:"minecraft:{cor}_wool"}}}}]') and T("if entity @e[type=sheep,nbt={Sheared:1b}]")); time.sleep(1); s("kill @e[type=item]")
s("setblock 529 77 242 minecraft:beehive[facing=north,honey_level=5]"); s("function viverde:colhe/1"); srv.agora(); ok("colheita do mel", T('if entity @e[type=item,nbt={Item:{id:"minecraft:honeycomb"}}]') and T("if block 529 77 242 beehive[honey_level=0]")); time.sleep(1.5)
s("function viverde:colhe/2"); srv.agora(); ok("colheita de algas replanta", T("if block 536 76 239 minecraft:kelp") and T("if block 539 76 242 minecraft:kelp")); time.sleep(1.5)
s("function viverde:cmd/evento"); srv.agora(); ok("fogos do modo evento com cor", T('if entity @e[type=firework_rocket,nbt={FireworksItem:{components:{"minecraft:fireworks":{explosions:[{shape:"large_ball"}]}}}}]'))
s("function viverde:cmd/geral"); s("kill @e[type=armor_stand]"); srv.agora(); time.sleep(1.5); s("function viverde:armaduras"); srv.agora(); ok("armaduras da União voltam com braços", T("if entity @e[type=armor_stand,tag=vv_expo,nbt={ShowArms:1b,Invulnerable:1b}]"))
s("function viverde:povoar"); srv.agora(); ok("abelhas e ovelhas voltam", T("if entity @e[type=bee,tag=vv_bicho]") and T("if entity @e[type=sheep,tag=vv_bicho]"))
for q in range(4):
    s(f"place template viverde:cenario{q}_0 1200 200 780"); srv.agora(); ok(f"cenário {q} da arena carrega", T("unless blocks 1200 200 780 1205 206 785 1300 280 700 all")); s("fill 1190 195 770 1230 225 810 air"); srv.agora()
for l in srv.linhas:
    if re.search(r"ERROR|Exception|HERE|Couldn|Unknown", l): print("  LOG", l[:230])
print(sum(res), "de", len(res), "passaram"); srv.p.kill()
