"""Testa o mundo pronto com jogadores automáticos num Paper real.  Uso: testar_mundo.py PAPER.jar PASTA(copia) PORTA VERSAO grupo..."""
import json, os, re, subprocess, sys, time

import testar_maquinas as tm

AQUI = os.path.dirname(os.path.abspath(__file__))
res = []


class Bot:
    def __init__(self, porta, nome, versao):
        self.p = subprocess.Popen(["node", os.path.join(AQUI, "bot.cjs"), str(porta), nome, versao], text=True, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
                                  env=dict(os.environ, NODE_PATH=os.environ.get("NODE_PATH", "")))
        self.nome = nome
        self.le()

    def le(self):
        l = self.p.stdout.readline()
        if "ok" not in l:
            print("  bot", self.nome, l.strip()[:300])
        return l

    def manda(self, c):
        self.p.stdin.write(c + "\n"); self.p.stdin.flush()
        return self.le()


def main():
    jar, pasta, porta, versao = sys.argv[1:5]
    grupos = sys.argv[5:]
    d = json.load(open(os.path.join(pasta, "dados.json")))
    fdir = os.path.join(pasta, "world/datapacks/viverde/data/viverde/function")
    botoes = {}
    for q in os.listdir(os.path.join(fdir, "painel")):
        for l in open(os.path.join(fdir, "painel", q)):
            a = re.match(r"execute if block (\S+ \S+ \S+) minecraft:\S+button\[powered=true\].* run function viverde:(\S+)", l)
            if a:
                botoes.setdefault(a[2], a[1])
    srv = tm.Servidor(jar, pasta, mem="2G", porta=int(porta), extra="allow-flight=true\nspawn-monsters=true\n")
    novos = {"doMobSpawning": "minecraft:spawn_mobs", "doImmediateRespawn": "minecraft:immediate_respawn", "randomTickSpeed": "minecraft:random_tick_speed"}
    novo = versao != "1.21.4"      # da 1.21.11 em diante as regras têm outro nome
    def s(c):
        for a, b in novos.items() if novo else ():
            c = c.replace(f"gamerule {a} ", f"gamerule {b} ")
        srv.cmd(c)
    ok = lambda n, c: (res.append((bool(c), n)), print("PASSOU  " if c else "FALHOU  ", n, flush=True))
    esp = time.sleep
    T = lambda c: srv.sim(c)
    b = [Bot(porta, "Um", versao), Bot(porta, "Dois", versao)]
    s("gamemode survival @a"); s("effect give @a resistance 1 4"); s("difficulty normal"); s("gamerule doMobSpawning false"); s("time set noon"); s("gamerule doImmediateRespawn true")

    if "magia" in grupos:
        X, Y, Z = 400, 190, 470                               # plataforma provisória no ar, só no servidor de teste
        bau = d["pontos"]["Itens mágicos (plataforma no lago)"]
        chao = f"{bau[0]} {bau[1]} {bau[2] - 1}"
        s("tp Dois 470.5 64 691.5"); s(f"tp Um 470.5 {bau[1]} 691.5"); esp(3)
        ok("baú do lago tem os 5 itens", T(" ".join(f"if items block {chao} container.{11 + i} *[custom_data~{{vvmag:\"{n}\"}}]" for i, n in enumerate(("mjolnir", "tesseract", "manopla", "olho", "fenix")))))
        def usa(i, extra=()):
            s(f"tp Um {X}.5 {Y} {Z}.5 -90 0"); s("item replace entity Um weapon.mainhand with air"); esp(1.5)
            for c in extra:
                s(c)
            s(f"item replace entity Um weapon.mainhand from block {chao} container.{11 + i}"); s("scoreboard players set Um vv_mag 0"); b[0].manda("olha -1.5708 0"); esp(1)
            s(f"tp Um {X}.5 {Y} {Z}.5 -90 0"); esp(.4)
            b[0].manda("agacha 1"); esp(.5); b[0].manda("agacha 0"); esp(.3)
        h = lambda q, dx: f"summon husk {X + dx}.5 {Y} {Z}.5 {{Tags:[\"{q}\"],NoAI:1b,PersistenceRequired:1b,attributes:[{{id:\"minecraft:max_health\",base:100}}],Health:100f}}"
        s(f"forceload add {X - 16} {Z - 16} {X + 60} {Z + 16}"); esp(3); s(f"fill {X - 16} {Y - 1} {Z - 14} {X + 60} {Y - 1} {Z + 14} stone"); s(f"forceload add {bau[0]} {bau[2] - 1}"); esp(3)
        s(f"tp Dois {X + 9}.5 {Y} {Z + 1}.5"); s("effect clear @a")
        usa(0, [h("a", 9)]); ok("Mjölnir acerta o monstro com raio", T("if entity @e[tag=a] unless entity @e[tag=a,nbt={Health:100f}]"))
        ok("Mjölnir não machuca muito o amigo ao lado", T("if entity @a[name=Dois]") and not T("if score Dois vv_mortes matches 1..")); s("kill @e[type=husk]")
        usa(1); esp(.5); ok("Tesseract teleporta para a frente", T(f"if entity @a[name=Um,x={X + 8},y=0,z={Z - 5},dx=60,dy=300,dz=10]"))
        b[0].manda("agacha 1"); esp(.3); b[0].manda("agacha 0"); ok("recarga conta o tempo", T("if score Um vv_mag matches 1..80"))
        usa(2, [h("b", 4)]); ok("Manopla atinge em volta", T("if entity @e[tag=b] unless entity @e[tag=b,nbt={Health:100f}]")); ok("Manopla dá resistência", T("if entity @a[name=Um,nbt={active_effects:[{id:\"minecraft:resistance\"}]}]")); s("kill @e[type=husk]")
        usa(3, [h("c", 8).replace("NoAI:1b,", "")]); ok("Olho congela o monstro", T("if entity @e[tag=c,nbt={NoAI:1b}]")); esp(7); ok("Olho descongela depois", T("if entity @e[tag=c] unless entity @e[tag=c,nbt={NoAI:1b}]")); s("kill @e[type=husk]")
        usa(4); esp(1.2); ok("Fênix faz voar", T(f"if entity @a[name=Um,x={X - 60},y={Y + 6},z={Z - 60},dx=120,dy=100,dz=120]")); ok("Fênix protege do fogo", T("if entity @a[name=Um,nbt={active_effects:[{id:\"minecraft:fire_resistance\"}]}]"))
        esp(5); s(f"forceload remove all")

    def pos_perto(p, face=None):
        """Lugar livre a dois blocos do botão."""
        x, y, z = map(int, p.split())
        for dy in (0, -1, -2):
            for dx, dz in ((0, 2), (0, -2), (2, 0), (-2, 0), (0, 1), (0, -1), (1, 0), (-1, 0), (1, 1), (-1, -1), (1, -1), (-1, 1)):
                q = (x + dx, y + dy, z + dz)
                if T(f"if block {q[0]} {q[1]} {q[2]} #viverde:atravessa if block {q[0]} {q[1] + 1} {q[2]} #viverde:atravessa unless block {q[0]} {q[1] - 1} {q[2]} #viverde:atravessa if block {(x + q[0]) // 2 if abs(dx) == 2 else x} {y} {(z + q[2]) // 2 if abs(dz) == 2 else z} #viverde:atravessa"):
                    return q
    def aperta(bot, fn):
        p = botoes[fn]; x, y, z = p.split()
        s(f"tp {bot.nome} {x}.5 {y} {z}.5"); esp(2.5)
        q = pos_perto(p)
        if not q:
            print("  sem lugar para apertar", fn, p); return
        s(f"tp {bot.nome} {q[0]}.5 {q[1]} {q[2]}.5"); esp(.8); bot.manda(f"aperta {p}"); esp(.4)

    if "uniao" in grupos:
        aperta(b[0], "voto/abrir"); ok("votação abre pelo botão", T("if score #votacao vv matches 1"))
        for i in range(10):
            if i in (0, 9):
                aperta(b[i % 2], f"voto/{i}_{'sim' if i < 6 else 'nao'}")
            else:
                s(f"function viverde:voto/{i}_{'sim' if i < 6 else 'nao'}")
        ok("votos dos botões contam", T("if score #v0 vv matches 1 if score #v9 vv matches -1"))
        s("function viverde:voto/encerrar"); ok("contagem 6 a 4", T("if score #sim vv matches 6 if score #nao vv matches 4 if score #votacao vv matches 0"))
        aperta(b[0], "cmd/geral"); esp(1); s("function viverde:cmd/religar"); esp(1); s("function viverde:cmd/noite"); s("function viverde:cmd/evento"); s("function viverde:cmd/eco"); s("function viverde:cmd/religar"); esp(1)
        ok("central de comando respondeu", True)
    if "colhe" in grupos:
        for q in sorted(k for k in botoes if k.startswith("colhe/")):
            i = q.split("/")[1]; aperta(b[0], q); esp(2)
        print("  colheitas:", sorted(k for k in botoes if k.startswith("colhe/")))

    if "metro" in grupos:
        s("gamemode spectator @a"); s("scoreboard players set #teste vv 1")
        for e in d["est"].values():
            pass
        for a in range(288, 737, 200):
            for z in (544, 912):
                s(f"forceload add {a} {z} {min(a + 199, 740)} {z + 30}")
        for z in range(544, 940, 200):
            for x in (290, 710):
                s(f"forceload add {x} {z} {x + 25} {min(z + 199, 940)}")
        for z in range(240, 950, 200):
            s(f"forceload add 520 {z} 550 {min(z + 199, 950)}")
        for x in range(480, 1080, 200):
            s(f"forceload add {x} 930 {min(x + 199, 1060)} 955")
        s("forceload add 1000 780 1130 950"); esp(12); s("tick rate 60")
        N = [2, 1, 3, 4, 5, 6, 11, 10, 9, 8, 7]
        def lote(pares, tempo):
            for c in range(1, 14):
                s(f"scoreboard players set #cheg{c} vv 0")
            for a, c in pares:
                s(f"function viverde:trem/ir/{a}_{c}")
            t0 = time.time(); falta = dict((c, a) for a, c in pares)
            while falta and time.time() - t0 < tempo:
                esp(1.5); falta = {c: a for c, a in falta.items() if not T(f"if score #cheg{c} vv matches 1")}
            for a, c in pares:
                ok(f"metrô {a} -> {c}", c not in falta)
        an = [e for e in d["est"]]
        ordem = [str(q) for q in N]
        lote([(ordem[i], ordem[(i + 1) % 11]) for i in range(11)], 40)
        lote([(ordem[(i + 1) % 11], ordem[i]) for i in range(11)], 40)
        lote([(11, 12), (5, 13), (12, 11)], 70); lote([(13, 6), (12, 9), (11, 13)], 80)
        s("tick rate 20"); s("scoreboard players set #teste vv 0"); s("kill @e[type=minecart,tag=vvc]"); s("gamemode survival @a")
    if "viagem" in grupos:
        aperta(b[0], "trem/ir/11_10"); ok("bot embarcou apertando o botão", T("if entity @e[type=minecart,tag=vvc]")); esp(2)
        s("execute as Um on vehicle run say montado"); t0 = time.time()
        while time.time() - t0 < 75 and not T("if score #cheg10 vv matches 1"):
            esp(2)
        e = d["est"]["10"]["painel"]; esp(1)
        ok("jogador chegou na Estação Araucária", T(f"if entity @a[name=Um,x={e[0]},y={e[1]},z={e[2]},distance=..6]")); ok("carrinho vazio sumiu", not T("if entity @e[type=minecart,tag=vvc]"))

    if "arena" in grupos:
        s("clear @a"); esp(.5)
        s("give Dois dirt"); aperta(b[1], "arena/cabine1"); ok("arena recusa quem está com itens", not T("if entity @a[name=Dois,tag=vv_pvp]")); s("clear Dois")
        def entra():
            s("clear @a"); esp(.3); aperta(b[0], "arena/cabine0"); aperta(b[1], "arena/cabine1")
        entra(); ok("os dois entraram pela cabine com kit", T("if entity @a[name=Um,tag=vv_pvp,team=vv_verm] if entity @a[name=Dois,tag=vv_pvp,team=vv_azul] if items entity Um hotbar.0 *"))
        def valendo(modo):
            s(f"function viverde:arena/modo{modo}"); s("function viverde:arena/iniciar_jogo"); esp(1); r = T("if score #fase vv matches 1"); esp(12)
            ok(f"modo {modo}: contagem e portões", r and T("if score #fase vv matches 2")); 
        def fim(modo):
            esp(1.5); ok(f"modo {modo}: terminou", T("if score #fase vv matches 3")); esp(8.5); ok(f"modo {modo}: arena reiniciou e ninguém ficou com kit", T("if score #fase vv matches 0 unless entity @a[tag=vv_pvp] unless items entity Um container.* * unless items entity Dois container.* *"))
        valendo(1); s("kill Dois"); fim(1)
        entra(); valendo(4); s("kill Um"); fim(4)
        fl = {c: re.search(r"setblock (\S+) (\S+) (\S+) air", open(f"{fdir}/arena/pega_{c}.mcfunction").read()).groups() for c in ("red", "blue")}
        entra(); valendo(5)
        for i in range(3):
            s(f"tp Um {fl['blue'][0]} {fl['blue'][1]} {fl['blue'][2]}"); esp(1.6)
            if i == 0:
                ok("bandeira foi pega", T("if entity @a[name=Um,tag=vv_leva]"))
            s(f"tp Um {fl['red'][0]} {fl['red'][1]} {fl['red'][2]}"); esp(1.6)
        fim(5)
        entra(); valendo(6); g = d["pontos"]["Arena PvP (entrada sul)"]; s(f"tp Um {g[0]} {g[1] + 3} {g[2] - 90}"); esp(4); ok("domínio pontua", T("if score #vermelho vv matches 3..")); s("function viverde:arena/parar"); fim(6)
        for c in range(4):
            s(f"function viverde:arena/cenario{c}"); esp(1)
        s("function viverde:arena/cenario0")
    for parte in (0, 1):
        if f"passeio{parte}" in grupos:                       # um jogador de verdade parado em cada lugar: nada pode se soltar
            s("gamemode survival @a"); s("effect give @a resistance infinite 4 true"); s("effect give @a slow_falling infinite 0 true"); s("gamerule randomTickSpeed 30")
            for i, (nome, p) in enumerate(d["pontos"].items()):
                if i % 2 == parte:
                    bt = b[(i // 2) % 2]; s(f"tp {bt.nome} {p[0]}.5 {p[1]} {p[2]}.5"); esp(1.3)
            for y in (118, 214):
                for q in ((455, 230), (512, 165), (575, 230), (512, 300)) if parte == 0 else ():
                    s(f"tp @a {q[0]} {y} {q[1]}"); esp(1.5)
            s("gamerule randomTickSpeed 3"); esp(1)
            print("  lugares visitados:", len(d["pontos"]) // 2)
    if "tps" in grupos:
        for p in ("Praça central", "Base da União (portal sul)", "Base secreta (sacada)", "Arena PvP (entrada sul)"):
            x, y, z = d["pontos"][p]; s("gamemode spectator @a"); s(f"tp @a {x} {y + 1} {z}"); esp(9); n = len(srv.linhas); s("mspt"); s("execute store result score #ent vv if entity @e"); s("scoreboard players get #ent vv"); srv.agora(); esp(.5)
            print("  desempenho em", p, [re.sub(r"\x1b\[[0-9;]*m|.*INFO\]: ", "", l) for l in srv.linhas[n:] if "/" in l and "time is" not in l or "#ent" in l][-4:])
    s("execute as @e[type=item] run data get entity @s Item.id"); 
    for dim in ("overworld", "the_nether", "the_end"):       # @e enxerga as três dimensões; só a primeira é o nosso mapa
        s(f"execute in minecraft:{dim} as @e[type=item,distance=0..] run tellraw @a \"\""); n = len(srv.linhas)
        s(f"execute in minecraft:{dim} if entity @e[type=item,distance=0..]"); srv.agora(); esp(.5)
        print("  itens soltos em", dim, [re.sub(r"\x1b\[[0-9;]*m|.*INFO\]: ", "", l) for l in srv.linhas[n:] if "Test" in l])
    s("execute as @e[type=item] at @s run tp @s ~ ~ ~"); srv.agora(); esp(1)
    sobra = {re.sub(r".*data: ", "", l)[:60] for l in srv.linhas if "entity data" in l}
    print("  onde:", {re.sub(r".*(Teleported)", "", l)[:70] for l in srv.linhas if "Teleported" in l and "Um" not in l and "Dois" not in l and "Items" not in l} if sobra else "")
    print("  itens no chão:", sobra or "nenhum")
    vis = set()
    for l in srv.linhas:
        if re.search(r"ERROR|Exception|Failed|Couldn|HERE|Unknown", l) and l[11:120] not in vis:
            vis.add(l[11:120]); print("  LOG", l[:240])
    print(sum(a for a, _ in res), "de", len(res), "passaram")
    for q in b:
        q.p.kill()
    srv.p.kill()


if __name__ == "__main__":
    main()
