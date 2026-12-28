"""Base da União: dois anéis horizontais e dois verticais entrelaçados, sobre a montanha do norte.

Tudo sai de um volume implícito (união dos quatro anéis). A casca vira fachada de vidro e madeira, a cobertura
vira lavoura e bosque, e o interior é fatiado em andares a cada 7 blocos, cada fatia dividida em salas.
"""
import math

import numpy as np
from scipy import ndimage

import ambientes as am
import natureza as nt
import nucleo as k
import terreno as t
from nucleo import AR, B, box, get, livre, placa, put, rng

CX, CZ = t.UNIAO
L = t.PLATO                      # piso do anel inferior
AND = 7
RM, MEIA = 68, 13                # raio médio e meia largura dos anéis horizontais (55 a 81)
YU = L + 14 * AND                # piso do anel superior (198)
YC = YU + 7                      # centro do anel vertical
A1, A2 = math.radians(28), math.radians(-38)     # planos dos anéis verticais
ELEV = (math.radians(262), math.radians(278))    # torres de elevador, ao norte (sobe, desce)
R = 88
Y0, Y1 = L, 300
RAMOS = 16

xs = np.arange(-R, R + 1)
ys = np.arange(Y0, Y1)
X, Y, Z = np.meshgrid(xs, ys, xs, indexing="ij")
RAIO = np.hypot(X, Z)
ANG = np.arctan2(Z, X)


def volumes():
    hz = np.abs(RAIO - RM) <= MEIA
    inf = hz & (Y >= L) & (Y <= L + 14)
    sup = (np.abs(RAIO - RM) <= MEIA + 1) & (Y >= YU) & (Y <= YU + 14)
    u1, w1 = X * math.cos(A1) + Z * math.sin(A1), -X * math.sin(A1) + Z * math.cos(A1)
    rho = np.hypot(u1, Y - YC)
    v1 = (np.abs(rho - RM) <= 7.4) & (np.abs(w1) <= 9)
    u2, w2 = X * math.cos(A2) + Z * math.sin(A2), -X * math.sin(A2) + Z * math.cos(A2)
    f = np.hypot(u2 / RM, (Y - L - 2) / 44.0)
    gr = np.hypot(u2 / RM ** 2, (Y - L - 2) / 44.0 ** 2) / np.maximum(f, 1e-6)
    dist = (f - 1) / np.maximum(gr, 1e-6)
    v2 = (np.abs(dist) <= 7.4) & (np.abs(w2) <= 9) & (Y > L)
    return dict(inf=inf, sup=sup, v1=v1, v2=v2, w1=w1, w2=w2, rho=rho, dist=dist, u1=u1, u2=u2)


def grava(mask, bloco):
    i, j, l = np.nonzero(mask)
    k.g[i + CX - R, j + Y0, l + CZ - R] = B(bloco)


def fazer(ctx):
    rng.seed(31)
    v = volumes()
    U = v["inf"] | v["sup"] | v["v1"] | v["v2"]
    miolo = ndimage.binary_erosion(U, ndimage.generate_binary_structure(3, 1))
    casca = U & ~miolo
    # limpa o céu e grava a casca
    i0, l0 = CX - R, CZ - R
    s = k.g[i0:i0 + 2 * R + 1, Y0 + 1:Y1, l0:l0 + 2 * R + 1]
    disco = (np.hypot(*np.meshgrid(xs, xs, indexing="ij")) <= R + .5)
    s[np.broadcast_to(disco[:, None, :], s.shape)] = AR
    grava(miolo & (Y > L), "air")
    grava(casca, "spruce_planks")

    # ------------------------------------------------ fachadas
    acima = np.zeros_like(U); acima[:, :-1] = U[:, 1:]
    topo = U & ~acima
    abaixo = np.zeros_like(U); abaixo[:, 1:] = U[:, :-1]
    baixo = U & ~abaixo
    vert = v["v1"] | v["v2"]
    hor = v["inf"] | v["sup"]
    pilar = np.round(ANG * RM).astype(int) % 9 == 0
    faixa = (Y - L) % AND == 0
    lado_h = casca & hor & ~topo & ~baixo
    grava(lado_h, "glass")
    grava(lado_h & (np.round(ANG * RM).astype(int) % 3 == 0) & ((Y - L) % AND == 4), "light_blue_stained_glass")
    grava(lado_h & faixa, "stripped_spruce_log[axis=y]")
    grava(lado_h & ((Y - L) % AND == 1), "spruce_planks")
    grava(lado_h & pilar, "stripped_dark_oak_log[axis=y]")
    grava(casca & v["sup"] & baixo, "dark_oak_planks")
    # anéis verticais: laterais envidraçadas, bordas grossas de madeira
    lat = casca & vert & ~hor & ((np.abs(v["w1"]) > 8) & v["v1"] | (np.abs(v["w2"]) > 8) & v["v2"])
    bordo = (v["v1"] & (np.abs(v["rho"] - RM) > 5.2)) | (v["v2"] & (np.abs(v["dist"]) > 5.2))
    grava(lat, "glass")
    costela = (np.round(np.arctan2(Y - YC, v["u1"]) * RM).astype(int) % 10 < 1) & v["v1"] | \
              (np.round(np.arctan2((Y - L) * 1.5, v["u2"]) * RM).astype(int) % 10 < 1) & v["v2"]
    grava(lat & costela, "stripped_spruce_log[axis=y]")
    grava(lat & bordo, "dark_oak_planks")
    grava(casca & vert & ~hor & ~lat, "spruce_planks")
    pele = casca & vert & ~hor & ~lat
    grava(pele & ((X + Y + Z) % 7 == 0), "stripped_dark_oak_log[axis=y]")
    # fitas de cobre aceso acompanhando a curva (ligadas pela central de comando)
    fita = lat & bordo & ((v["v1"] & (np.abs(np.abs(v["rho"] - RM) - 6) < .55)) | (v["v2"] & (np.abs(np.abs(v["dist"]) - 6) < .55)))
    fita &= (X + 2 * Z + Y) % 3 == 0
    grava(fita, "waxed_copper_bulb[lit=true,powered=false]")
    anel_luz = lado_h & ((Y == L + 14) | (Y == YU + 14) | (Y == YU + 1)) & (np.round(ANG * RM).astype(int) % 4 == 0)
    grava(anel_luz, "waxed_copper_bulb[lit=true,powered=false]")
    luzes = []
    for m_ in (fita, anel_luz):
        for a, b, c in np.argwhere(m_):
            luzes.append((int(a) + i0, int(b) + Y0, int(c) + l0))
    luzes.sort(key=lambda p: (round((math.atan2(p[2] - CZ, p[0] - CX) + math.pi) / (2 * math.pi) * 24), p[1]))
    ctx["luzes_aneis"] = luzes

    # ------------------------------------------------ andares e salas
    ocup = {}
    niveis = [y for y in range(L, Y1 - 4, AND)]
    comp_por_nivel = {}
    estrut = np.ones((3, 3))
    for y in niveis:
        j = y - Y0
        dentro = miolo[:, j] | (miolo[:, min(j + 1, miolo.shape[1] - 1)] & U[:, j])
        i, l = np.nonzero(dentro)
        k.g[i + i0, y, l + l0] = B("spruce_planks")
        if j + 2 < miolo.shape[1]:
            livre2 = miolo[:, j + 1] & miolo[:, j + 2] & dentro
            comp_por_nivel[y] = livre2
    # --- anéis horizontais: corredor interno de vidro e salas radiais
    raio2, ang2 = np.hypot(*np.meshgrid(xs, xs, indexing="ij")), None
    XX, ZZ = np.meshgrid(xs, xs, indexing="ij")
    ang2 = np.arctan2(ZZ, XX)
    v2d = lambda y, nome: v[nome][:, min(y - Y0 + 2, v[nome].shape[1] - 1)]
    temas_inf = [["recepcao", "convivencia", "restaurante", "cozinha", "distribuicao", "mercado", "trocas", "biblioteca",
                  "fabricacao", "descanso", "auditorio", "musica", "aquario", "botanico", "eventos", "recepcao"],
                 [f"dormitorio{i}" for i in range(10)] + ["cinema", "lab_redstone", "lab_pocoes", "galeria", "gamer", "descanso"]]
    temas_sup = [["conselho", "reuniao", "escritorio", "mapas", "documentos", "planejamento", "museu", "fama", "conquistas",
                  "restaurante", "lounge", "mirante", "controle", "escritorio", "trofeus", "galeria"],
                 ["mirante", "biblioteca", "observatorio", "estufa", "botanico", "lounge", "museu", "mapas", "documentos",
                  "restaurante", "descanso", "estufa", "encantamento", "musica", "reuniao", "jardim"]]
    vaos = {}
    for ybase, temas, rot in ((L, temas_inf, math.pi / 2 - math.pi / RAMOS), (YU, temas_sup, math.pi / 2 - math.pi / RAMOS)):
        for n in (0, 1):
            y = ybase + n * AND
            faixa_int = (raio2 >= RM - MEIA + 1) & (raio2 < RM - MEIA + 5.5) & comp_por_nivel[y]
            sala_z = (raio2 >= RM - MEIA + 6.5) & comp_por_nivel[y]
            parede = comp_por_nivel[y] & (raio2 >= RM - MEIA + 5.5) & (raio2 < RM - MEIA + 6.5)
            setor = np.floor(((ang2 - rot) % (2 * math.pi)) / (2 * math.pi / RAMOS)).astype(int) % RAMOS
            fim = ((ang2 - rot) % (2 * math.pi / RAMOS)) * raio2
            divisa = sala_z & (fim < 1.0)
            for a, c in np.argwhere(parede | divisa):
                box(a + i0, y + 1, c + l0, a + i0, y + 6, c + l0, "white_concrete" if (a + c) % 11 else "stripped_dark_oak_log[axis=y]")
            for s_ in range(RAMOS):
                tema = temas[n][s_]
                am_ = rot + (s_ + .5) * 2 * math.pi / RAMOS
                # vão da porta: 3 de largura no meio da parede
                pr = []
                for a, c in np.argwhere(parede & (setor == s_)):
                    da = abs((ang2[a, c] - am_ + math.pi) % (2 * math.pi) - math.pi) * raio2[a, c]
                    if da < 1.8:
                        box(a + i0, y + 1, c + l0, a + i0, y + 4, c + l0, "air")
                        pr.append((a + i0, c + l0))
                cel = [(a + i0, c + l0) for a, c in np.argwhere(sala_z & ~divisa & (setor == s_))]
                vaos[(ybase, n, s_)] = (cel, pr, y + 1, tema, am_)
                if tema in ("conselho", "controle"):
                    ctx[tema] = (cel, pr, y + 1, am_)
                    am.mobiliar(cel, y + 1, 6, "corredor", pr, nome=tema.upper())
                else:
                    am.mobiliar(cel, y + 1, 6, tema, pr)
            am.mobiliar([(a + i0, c + l0) for a, c in np.argwhere(faixa_int)], y + 1, 6, "corredor",
                        [q for (yb, nn, _), (_, p_, *_r) in vaos.items() if yb == ybase and nn == n for q in p_], nome="CORREDOR")
    # placas nas portas (lado do corredor)
    for (yb, n, s_), (cel, pr, y, tema, a_) in vaos.items():
        r_ = RM - MEIA + 4.9
        for da in (2.7 / r_, -2.7 / r_, 3.4 / r_):
            x, z = round(CX + r_ * math.cos(a_ + da)), round(CZ + r_ * math.sin(a_ + da))
            ok = False
            for f, (dx, dz) in k.DIRS.items():
                if livre(x, y + 1, z) and k.cheio(get(x - dx, y + 1, z - dz)) and "glass" not in get(x - dx, y + 1, z - dz):
                    tit = {"conselho": "CONSELHO|DA UNIÃO", "controle": "CENTRAL DE|COMANDO"}.get(tema) or am.TEMAS[tema][5]
                    placa(x, y + 1, z, f, tit.split("|")); ok = True
                    break
            if ok:
                break
    # --- anéis verticais: cada fatia é uma sala; escadas de mão ligam as fatias
    ciclo = ["observacao", "biblioteca", "jardim", "descanso", "mirante", "tecnica", "lounge", "aquario", "museu", "secreta",
             "botanico", "observatorio", "galeria", "convivencia"]
    n = 0
    fatias = {}
    so_vert = {y: comp_por_nivel[y] & (v["v1"] | v["v2"])[:, y - Y0 + 2] &
               ~((v["inf"] | v["sup"])[:, y - Y0 + 2]) for y in comp_por_nivel}
    for y, m_ in so_vert.items():
        lab, q = ndimage.label(m_)
        for c_ in range(1, q + 1):
            cel = np.argwhere(lab == c_)
            if len(cel) < 6:
                continue
            fatias.setdefault(y, []).append({(int(a) + i0, int(c) + l0) for a, c in cel})
    escadas = []
    todas = {y: {(int(a) + i0, int(c) + l0) for a, c in np.argwhere(m_)} for y, m_ in comp_por_nivel.items()}
    for y, lista in sorted(fatias.items()):
        for cel in lista:
            for y2 in (y + AND,):
                comum = cel & todas.get(y2, set())
                abaixo_ = cel & todas.get(y - AND, set())
                grupos = [(comum, y)] + ([(abaixo_, y - AND)] if not any(len(cel & o) for o in fatias.get(y - AND, [])) else [])
                for com, yb in grupos:
                    mel = None
                    for x, z in sorted(com, key=lambda p: (p[0] * 7 + p[1] * 13) % 101):
                        cols = [get(x, yy, z) for yy in range(yb + 1, yb + AND + 3)]
                        if any(c_ != "minecraft:air" for q_, c_ in enumerate(cols) if q_ != AND - 1):
                            continue
                        viz = [(x + dx, z + dz) for dx, dz in k.DIRS.values()]
                        if sum(p in com for p in viz) < 3:
                            continue
                        mel = (x, z); break
                    if mel:
                        escadas.append((*mel, yb))
    usados_esc = set()
    for x, z, yb in escadas:
        if any((x + a, z + b, yb) in usados_esc for a in range(-3, 4) for b in range(-3, 4)):
            continue
        usados_esc.add((x, z, yb))
        for f, (dx, dz) in k.DIRS.items():
            if k.g[x - dx, yb + 1, z - dz] == AR:
                for yy in range(yb + 1, yb + AND + 1):
                    put(x - dx, yy, z - dz, "stripped_dark_oak_log[axis=y]" if yy < yb + AND else "spruce_planks")
                    put(x, yy, z, f"ladder[facing={f},waterlogged=false]")
                break
    reservado = {(x + a, z + b, y_) for x, z, yb in usados_esc for y_ in (yb, yb + AND) for a in range(-2, 3) for b in range(-2, 3)}
    for y, lista in sorted(fatias.items()):
        for cel in lista:
            livres = {c for c in cel if (c[0], c[1], y) not in reservado}
            pts = [c for c in cel if (c[0], c[1], y) in reservado]
            am.mobiliar(livres | set(pts), y + 1, 6, ciclo[n % len(ciclo)], pts)
            n += 1
    ctx["fatias"] = fatias

    coberturas(v, U, topo, ctx)
    elevadores(ctx)
    jardim_central(ctx)
    entrada(ctx, v)
    return v


def coberturas(v, U, topo, ctx):
    i0, l0 = CX - R, CZ - R
    ceu = ~np.flip(np.cumsum(np.flip(U, 1), 1) > 0, 1)
    acima_livre = np.zeros_like(U); acima_livre[:, :-1] = ceu[:, 1:]
    # lavouras em gomos alternados, como na imagem
    for nome, y in (("inf", L + 14), ("sup", YU + 14)):
        j = y - Y0
        m = v[nome][:, j] & topo[:, j]
        raio, ang = RAIO[:, j], ANG[:, j]
        gomo = np.floor((ang + math.pi) / (2 * math.pi) * 20).astype(int)
        for a, c in np.argwhere(m):
            x, z, r = int(a) + i0, int(c) + l0, raio[a, c]
            borda = r > RM + MEIA - 1.4 or r < RM - MEIA + 1.6
            fim = ((ang[a, c] + math.pi) / (2 * math.pi) * 20) % 1
            if borda:
                put(x, y, z, "dark_oak_planks"); put(x, y + 1, z, "dark_oak_slab[type=bottom,waterlogged=false]" if (a + c) % 2 else "spruce_slab[type=bottom,waterlogged=false]")
            elif fim * 2 * math.pi / 20 * r < 2:
                put(x, y, z, "dirt_path")
                put(x, y - 1, z, "spruce_planks")
            else:
                g_ = gomo[a, c]
                put(x, y - 1, z, "spruce_planks")
                if abs(r - RM) < .6 and (a + c) % 4 == 0:
                    put(x, y, z, "water"); put(x, y + 1, z, "lily_pad")
                elif g_ % 10 == 9:
                    put(x, y, z, "moss_block")
                    if rng.random() < .5:
                        put(x, y + 1, z, rng.choice(nt.FLORES))
                else:
                    put(x, y, z, "farmland[moisture=7]")
                    put(x, y + 1, z, "wheat[age=7]" if g_ % 2 else ("carrots[age=7]", "potatoes[age=7]", "beetroots[age=3]")[g_ // 2 % 3])
        for g_ in range(20):                        # espantalhos-lampião e colmeias de descanso
            a_ = (g_ + .5) / 20 * 2 * math.pi - math.pi
            x, z = round(CX + RM * math.cos(a_)), round(CZ + RM * math.sin(a_))
            if v[nome][x - i0, j, z - l0] and topo[x - i0, j, z - l0]:
                put(x, y, z, "spruce_planks"); put(x, y + 1, z, "spruce_fence"); put(x, y + 2, z, "lantern[hanging=false]")
    # bosque sobre os anéis verticais
    vert = (v["v1"] | v["v2"]) & topo & ~(v["inf"] | v["sup"])
    fora = (v["v1"] & (v["rho"] > RM + 3)) | (v["v2"] & (v["dist"] > 3))
    pele = vert & fora
    pts = np.argwhere(pele)
    for a, j, c in pts:
        x, y, z = int(a) + i0, int(j) + Y0, int(c) + l0
        put(x, y, z, "grass_block[snowy=false]" if rng.random() < .75 else "moss_block")
        borda = (v["v1"][a, j, c] and abs(v["w1"][a, j, c]) > 7.6) or (v["v2"][a, j, c] and abs(v["w2"][a, j, c]) > 7.6)
        if borda:
            put(x, y, z, "dark_oak_planks")
    plant = []
    rng.shuffle(lista := [tuple(int(q) for q in p) for p in pts])
    for a, j, c in lista:
        x, y, z = a + i0, j + Y0, c + l0
        if "grass" not in get(x, y, z) and "moss" not in get(x, y, z) or not livre(x, y + 1, z):
            continue
        if all(abs(x - p) + abs(z - q) > 5 or abs(y - o) > 9 for p, o, q in plant) and rng.random() < .8:
            plant.append((x, y, z))
            r = rng.random()
            (lambda: nt.betula(x, y + 1, z, 9) if r < .35 else nt.carvalho(x, y + 1, z, rng.randint(7, 10)) if r < .85
             else nt.pinheiro(x, y + 1, z, 11))()
        elif rng.random() < .35:
            nt.folhagem_no_chao(x, y + 1, z) if rng.random() < .7 else nt.arbusto(x, y + 1, z)


def elevadores(ctx):
    """Duas torres panorâmicas com coluna de bolhas: a primeira sobe, a segunda desce."""
    base_ = L - 40
    fim = YU + AND + 1
    ctx["elevadores"] = []
    for n, a in enumerate(ELEV):
        x, z = round(CX + (RM - MEIA + 3) * math.cos(a)), round(CZ + (RM - MEIA + 3) * math.sin(a))
        box(x - 2, base_, z - 2, x + 2, fim + 4, z + 2, "glass")
        for dx in (-2, 2):
            for dz in (-2, 2):
                box(x + dx, base_, z + dz, x + dx, fim + 4, z + dz, "stripped_dark_oak_log[axis=y]")
        box(x - 1, base_, z - 1, x + 1, fim + 4, z + 1, "glass")
        box(x, base_, z, x, fim, z, "water")
        put(x, base_ - 1, z, "magma_block" if n else "soul_sand")
        box(x - 2, base_ - 1, z - 2, x + 2, base_ - 1, z - 1, "polished_deepslate"); box(x - 2, base_ - 1, z + 1, x + 2, base_ - 1, z + 2, "polished_deepslate")
        # saídas: porta aberta segura a água; patamar de cada andar
        paradas = [base_, L - 26, L - 12, L + 1, L + AND + 1, YU + 1, YU + AND + 1]
        for y in paradas:
            for dz in (1, 2):
                box(x, y, z + dz, x, y + 1, z + dz, "air")
            am.porta(x, y, z + 1, "spruce", "south", aberta=False)
            put(x, y - 1, z + 1, "polished_deepslate"); put(x, y - 1, z + 2, "polished_deepslate")
            put(x + 1, y + 2, z + 2, "sea_lantern")
            placa(x + 1, y + 1, z + 3, "south", ["ELEVADOR", "SOBE" if n == 0 else "DESCE", "", ""]) if livre(x + 1, y + 1, z + 3) else None
            for q in range(3, 6):                    # garante o acesso até o corredor
                for y_ in (y, y + 1):
                    if "glass" not in get(x, y_, z + q) and "concrete" not in get(x, y_, z + q):
                        put(x, y_, z + q, "air")
        ctx["elevadores"].append((x, base_, fim, z, paradas))


def jardim_central(ctx):
    """Jardim circular, árvore monumental, fonte, espelhos d'água e monumento da União."""
    for x in range(CX - 55, CX + 56):
        for z in range(CZ - 55, CZ + 56):
            r = math.hypot(x - CX, z - CZ)
            if r > 54.4 or k.g[x, L + 1, z] != AR:
                continue
            a = math.atan2(z - CZ, x - CX)
            put(x, L, z, "grass_block[snowy=false]")
            eixo = min(abs(x - CX), abs(z - CZ)) <= 2 and r > 12
            if r > 50 or abs(r - 34) < 2 or eixo:
                put(x, L, z, "polished_andesite" if (x + z) % 5 else "stripped_spruce_log[axis=y]")
            elif abs(r - 24) < 1.6 or abs(r - 44) < 1.2:
                put(x, L, z, "smooth_stone"); put(x, L, z, "water"); put(x, L - 1, z, "prismarine_bricks" if (x + z) % 6 else "sea_lantern")
                if rng.random() < .06:
                    put(x, L + 1, z, "lily_pad")
            elif r < 22 and r > 12:
                put(x, L + 1, z, ("blue_orchid", "cornflower", "allium", "white_tulip", "poppy")[int((r - 12) / 2) % 5])
            elif rng.random() < .28:
                put(x, L + 1, z, rng.choice(nt.FLORES + ("short_grass",) * 5))
    # árvore monumental
    y = L + 1
    for h in range(0, 24):
        r = 4.2 - h * .1 + max(0, 3 - h) * .9
        for dx in range(-7, 8):
            for dz in range(-7, 8):
                if math.hypot(dx, dz) <= r + .3 * math.sin(3 * math.atan2(dz, dx) + h * .2):
                    put(CX + dx, y + h, CZ + dz, "dark_oak_wood[axis=y]")
    for q in range(9):
        a = q * 2 * math.pi / 9
        d = 12 if q % 2 else 9
        ex, ez, ey = CX + d * math.cos(a), CZ + d * math.sin(a), y + 19 + 3 * (q % 3)
        for w in (0, 1):
            nt._galho(CX + w, y + 14, CZ, round(ex), round(ey), round(ez), "dark_oak_log")
        nt._copa(ex, ey + 1, ez, 6.5, 3.8, 6.5, nt.folha("oak"), .06)
    nt._copa(CX, y + 25, CZ, 9, 4.5, 9, nt.folha("oak"), .06)
    for q in range(26):
        a, d = rng.random() * 6.28, rng.uniform(5, 15)
        x, z = round(CX + d * math.cos(a)), round(CZ + d * math.sin(a))
        for yy in range(y + 24, y + 8, -1):
            if "leaves" in get(x, yy, z) and livre(x, yy - 1, z):
                put(x, yy - 1, z, "chain[axis=y]"); put(x, yy - 2, z, "lantern[hanging=true]")
                break
    # monumento: dez pilares, um por membro, com o anel dourado
    for q in range(10):
        a = math.pi / 2 + q * 2 * math.pi / 10 + math.pi / 10
        x, z = round(CX + 34 * math.cos(a)), round(CZ + 34 * math.sin(a))
        box(x, L + 1, z, x, L + 4, z, "quartz_pillar[axis=y]")
        put(x, L + 5, z, ("red", "orange", "yellow", "lime", "green", "cyan", "light_blue", "blue", "purple", "pink")[q] + "_concrete")
        put(x, L + 6, z, "lantern[hanging=false]")
    for q in range(12):
        a = q * math.pi / 6 + .26
        x, z = round(CX + 38 * math.cos(a)), round(CZ + 38 * math.sin(a))
        f = "west" if abs(math.cos(a)) > abs(math.sin(a)) and math.cos(a) > 0 else "east" if abs(math.cos(a)) > abs(math.sin(a)) else "north" if math.sin(a) > 0 else "south"
        nt.banco(x, L + 1, z, f)
    # fontes nos quatro eixos: bacias que a central liga e desliga
    ctx["fontes"] = []
    for dx, dz in ((0, 44), (0, -44), (44, 0), (-44, 0)):
        x, z = CX + dx, CZ + dz
        box(x - 3, L, z - 3, x + 3, L, z + 3, "smooth_quartz"); box(x - 2, L, z - 2, x + 2, L, z + 2, "water")
        box(x - 2, L - 1, z - 2, x + 2, L - 1, z + 2, "prismarine_bricks")
        box(x, L - 1, z, x, L + 4, z, "quartz_pillar[axis=y]")
        put(x, L + 5, z, "water"); ctx["fontes"].append((x, L + 5, z))
        for q, r in k.DIRS.values():
            put(x + q, L + 5, z + r, "water[level=1]")
            for yy in range(L + 1, L + 5):
                put(x + q, yy, z + r, "water[level=8]")


def entrada(ctx, v):
    """Portal monumental ao sul (de frente para a vila), rampa e praça."""
    for lado in (1, -1):
        z1, z2 = (CZ + RM - MEIA - 2, CZ + RM + MEIA + 3) if lado > 0 else (CZ - RM - MEIA - 3, CZ - RM + MEIA + 2)
        box(CX - 6, L + 1, z1, CX + 6, L + 9, z2, "stripped_dark_oak_log[axis=z]")
        box(CX - 5, L + 1, z1, CX + 5, L + 8, z2, "air")
        box(CX - 5, L, z1, CX + 5, L, z2, "polished_andesite")
        for z in range(z1 + 1, z2, 4):
            put(CX - 6, L + 4, z, "sea_lantern"); put(CX + 6, L + 4, z, "sea_lantern")
            put(CX, L + 9, z, "sea_lantern")
        for x in (CX - 6, CX + 6):                   # ligações com o corredor e as salas do térreo
            for zz in (CZ + lado * (RM - MEIA + 3), CZ + lado * (RM + 4)):
                box(x, L + 1, zz - 1, x, L + 3, zz + 1, "air")
    z = CZ + RM + MEIA + 3
    for s in (-1, 1):
        box(CX + s * 7, L + 1, z - 3, CX + s * 9, L + 17, z + 1, "stripped_spruce_log[axis=y]")
        box(CX + s * 8, L + 3, z + 1, CX + s * 8, L + 15, z + 1, "sea_lantern")
    box(CX - 10, L + 11, z - 2, CX + 10, L + 17, z + 1, "dark_oak_planks")
    letras(CX, L + 12, z + 2, "UNIAO", "white_concrete")
    ctx["pontos"]["Base da União (portal sul)"] = (CX, L + 1, z + 4)


FONTE = {"V": "101 101 101 101 010", "I": "111 010 010 010 111", "E": "111 100 110 100 111", "R": "110 101 110 101 101",
         "D": "110 101 101 101 110", "U": "101 101 101 101 111", "N": "111 101 101 101 101", "A": "010 101 111 101 101",
         "O": "111 101 101 101 111", "S": "111 100 111 001 111", "P": "111 101 111 100 100", "C": "111 100 100 100 111",
         "T": "111 010 010 010 010", "L": "100 100 100 100 111", "G": "111 100 101 101 111", "M": "101 111 111 101 101", " ": "000 000 000 000 000"}


def letras(cx, y, z, texto, bloco, sul=True, fundo=None):
    w = len(texto) * 4 - 1
    for i, ch in enumerate(texto):
        for r, lin in enumerate(FONTE[ch].split()):
            for c, b in enumerate(lin):
                a = i * 4 + c
                x = cx - w // 2 + a if sul else cx + w // 2 - a
                if b == "1":
                    put(x, y + 4 - r, z, bloco)
