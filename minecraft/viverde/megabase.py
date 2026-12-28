"""Megabase do Guilherme, no terreno de frente para o lago: três andares e quatro subsolos."""
import ambientes as am
import deposito as dp
import logica as lg
import maquinas as mq
import natureza as nt
import nucleo as k
import terreno as t
from nucleo import box, get, livre, placa, put, rng

X0, Z0, Y = t.TERRENOS["Megabase Guilherme"]
X1, X2, Z1, Z2 = X0 + 18, X0 + 81, Z0 + 16, Z0 + 61       # casca externa: 64 x 46
C1, C2 = Z1 + 21, Z1 + 24
PISOS = [Y, Y + 6, Y + 12]
SUB = [Y - 8, Y - 16, Y - 24, Y - 32]
NUC = 8


def Qn(m, y, z=None, larg=0):
    """Quadro encostado na parede norte da sala, de frente para o sul."""
    return mq.Quadro(m, y, z, "east", "north")


def Qs(m, y, z):
    return mq.Quadro(m, y, z, "east", "south")


def fachada(y, alt, x1, z1, x2, z2, vidro="glass"):
    """Casca branca e preta com panos de vidro do chão ao teto."""
    for x in range(x1, x2 + 1):
        for z in (z1, z2):
            q = (x - x1) % 9
            box(x, y + 1, z, x, y + alt, z, "black_concrete" if q == 0 else "white_concrete" if q == 8 and z == z1 else "light_gray_stained_glass" if q == 1 else vidro)
    for z in range(z1, z2 + 1):
        for x in (x1, x2):
            q = (z - z1) % 9
            box(x, y + 1, z, x, y + alt, z, "black_concrete" if q == 0 else "stripped_dark_oak_log[axis=y]" if q in (1, 2) else vidro)
    box(x1 - 1, y + alt + 1, z1 - 1, x2 + 1, y + alt + 1, z2 + 1, "smooth_quartz")
    for x in range(x1 - 1, x2 + 2):
        for z in (z1 - 1, z2 + 1):
            put(x, y + alt + 1, z, "white_concrete")
            put(x, y + alt, z, "sea_lantern" if x % 7 == 3 else "air")
    for z in range(z1 - 1, z2 + 2):
        for x in (x1 - 1, x2 + 1):
            put(x, y + alt + 1, z, "white_concrete")


def fazer(m, ctx):
    rng.seed(91)
    L = t.LADO
    # jardim do terreno
    box(X0, Y - 1, Z0, X0 + L - 1, Y - 1, Z0 + L - 1, "dirt")
    # subsolos primeiro: caixa de concreto
    box(X1 - 2, SUB[-1] - 3, Z1 - 2, X2 + 2, Y - 1, Z2 + 2, "gray_concrete")
    nx = X1 + 1 + 24                                       # início do núcleo de circulação
    plantas = {
        Y: ([(24, "gourmet", "ESPAÇO|GOURMET"), (NUC, None, "ELEVADORES|E ESCADA"), (12, "cozinha", "COZINHA"), (18, None, "GARAGEM")],
            [(24, "estar", "SALA DE|ESTAR"), (8, "recepcao", "HALL"), (14, "jantar", "SALA DE|JANTAR"), (16, "aquario", "SALA DO|AQUÁRIO")]),
        Y + 6: ([(12, "suite", "HÓSPEDES 1"), (12, "suite", "HÓSPEDES 2"), (NUC, None, "ELEVADORES|E ESCADA"), (16, "escritorio", "ESCRITÓRIO"), (14, "banheiro", "BANHEIRO")],
                [(24, "suite", "SUÍTE|MASTER"), (12, "closet", "CLOSET"), (10, "banheiro", "SPA"), (16, "gamer", "SALA GAMER")]),
        Y + 12: ([(24, "cinema", "CINEMA"), (NUC, None, "ELEVADORES|E ESCADA"), (16, "musica", "MÚSICA"), (14, "academia", "ACADEMIA")],
                 [(20, "lounge", "LOUNGE|DO LAGO"), (14, "biblioteca", "BIBLIOTECA"), (14, "escritorio", "ESCRITÓRIO|PRIVADO"), (14, "observatorio", "OBSERVATÓRIO")]),
        SUB[0]: ([(24, None, "ENTRADA DO|ARMAZÉM"), (NUC, None, "ELEVADORES|E ESCADA"), (30, "armaduras", "SALA DE|ARMADURAS")],
                 [(38, None, "ARMAZÉM|CENTRAL"), (12, "encantamento", "ENCANTAR"), (12, "lab_pocoes", "POÇÕES")]),
        SUB[1]: ([(24, None, "SUPER|FORNALHA"), (NUC, None, "ELEVADORES|E ESCADA"), (16, None, "FABRICADORES"), (14, None, "POÇÕES|AUTOMÁTICAS")],
                 [(20, None, "GERADORES|DE PEDRA"), (20, None, "SEPARADOR|DE GRANEL"), (22, None, "COMPOSTAGEM")]),
        SUB[2]: ([(24, None, "CANA"), (NUC, None, "ELEVADORES|E ESCADA"), (16, None, "ABÓBORA"), (14, "tecnica", "SALA DE|CONTROLE")],
                 [(20, None, "BAMBU"), (20, None, "MELANCIA"), (22, None, "CACTO")]),
        SUB[3]: ([(24, None, "COFRE|PRINCIPAL"), (NUC, None, "ELEVADORES|E ESCADA"), (30, None, "COFRE COM|SENHA")],
                 [(24, None, "BIBLIOTECA|ANTIGA"), (18, "arquivo", "ARQUIVO"), (20, "trofeus", "TROFÉUS")]),
    }
    salas = {}
    for y, (n, s) in plantas.items():
        fora = y >= Y
        alt = 5 if fora else 6
        if fora:
            box(X1, y, Z1, X2, y + alt + 1, Z2, "air")
            fachada(y, alt, X1, Z1, X2, Z2)
        salas[y] = am.predio(X1 + 1, Z1 + 1, X2 - 1, Z2 - 1, y, alt, n, s, (C1, C2), parede="white_concrete" if fora else "light_gray_concrete",
                             teto="smooth_quartz" if fora else "gray_concrete")
    # circulação vertical
    niveis = SUB[::-1] + PISOS + [Y + 18]
    am.caracol(nx, C1 - 7, niveis)
    par = [y + 1 for y in niveis]
    am.elevador(nx + 1, Z1 + 2, SUB[-1] - 1, Y + 20, par)
    am.elevador(nx + 5, Z1 + 2, SUB[-1] - 1, Y + 20, par, desce=True)
    for y in niveis[:-1]:
        box(nx + 6, y + 1, Z1 + 1, nx + 6, y + 3, C1 - 2, "air")
        put(nx + 6, y + (6 if y >= Y else 7), C1 - 9, "sea_lantern")
    cobertura(ctx, nx)
    terreo_fora(m, ctx)
    garagem(salas[Y]["GARAGEM"])
    armazem(ctx, salas[SUB[0]])
    industria(ctx, salas[SUB[1]], salas[SUB[2]])
    cofres(ctx, salas[SUB[3]])
    controle(ctx, salas[SUB[2]])
    ctx["pontos"]["Megabase Guilherme (entrada)"] = ((X1 + X2) // 2, Y + 1, Z2 + 4)
    ctx["plantas"]["Megabase"] = (X1 - 2, Z1 - 2, X2 + 2, Z2 + 2, [(n, y) for n, y in zip(("4º subsolo", "3º subsolo", "2º subsolo", "1º subsolo", "Térreo", "1º andar", "2º andar"), niveis)])


def cobertura(ctx, nx):
    y = Y + 18
    for x in range(X1 - 1, X2 + 2):
        for z in (Z1 - 1, Z2 + 1):
            put(x, y + 1, z, "glass_pane")
    for z in range(Z1 - 1, Z2 + 2):
        for x in (X1 - 1, X2 + 1):
            put(x, y + 1, z, "glass_pane")
    box(nx - 1, y + 1, Z1 + 1, nx + 7, y + 4, C1 - 1, "air") if False else None
    for x in range(nx - 1, nx + 8):                         # casinha de vidro sobre a escada
        for z in range(Z1, C1):
            bd = x in (nx - 1, nx + 7) or z in (Z1, C1 - 1)
            if bd:
                box(x, y + 1, z, x, y + 4, z, "glass" if (x + z) % 4 else "black_concrete")
            put(x, y + 5, z, "white_concrete")
    box(nx + 2, y + 1, C1 - 1, nx + 3, y + 3, C1 - 1, "air")
    for (x1, z1, x2, z2) in ((X1 + 2, Z1 + 3, X1 + 20, Z1 + 16), (nx + 11, Z1 + 3, X2 - 3, Z1 + 16), (X1 + 2, C2 + 4, X1 + 26, Z2 - 3)):
        for x in range(x1, x2 + 1):
            for z in range(z1, z2 + 1):
                bd = x in (x1, x2) or z in (z1, z2)
                put(x, y + 1, z, "black_concrete" if bd else "grass_block[snowy=false]")
                if not bd:
                    nt.folhagem_no_chao(x, y + 2, z) if rng.random() < .5 else None
        nt.cerejeira((x1 + x2) // 2, y + 2, (z1 + z2) // 2, 7)
    am.mobiliar(am.retangulo(X1 + 32, C2 + 4, X2 - 4, Z2 - 3), y + 1, 4, "mirante", nome="TERRAÇO", luz=None, piso=False)
    for x in range(X1 + 30, X2 - 2, 6):
        put(x, y, C2 + 3, "sea_lantern")


def terreo_fora(m, ctx):
    """Piscina de borda infinita virada para o lago, deque, jardins e entrada."""
    y = Y
    zp = Z2 + 6
    # deque
    box(X1 - 4, y, Z2 + 1, X2 + 4, y, Z2 + 26, "polished_andesite")
    for x in range(X1 - 4, X2 + 5):
        for z in range(Z2 + 1, Z2 + 27):
            if (x + z * 2) % 9 == 0:
                put(x, y, z, "dark_oak_planks")
    xa, xb, za, zb = X1 + 4, X2 - 4, zp + 4, zp + 17
    box(xa, y - 4, za, xb, y, zb, "smooth_quartz"); box(xa + 1, y - 3, za + 1, xb - 1, y, zb - 1, "water")
    for x in range(xa + 2, xb - 1, 5):
        for z in range(za + 2, zb - 1, 4):
            put(x, y - 4, z, "sea_lantern")
    # borda infinita: a água encosta no vidro e cai numa calha
    for x in range(xa + 1, xb):
        put(x, y, zb, "glass"); put(x, y - 1, zb, "glass")
    for x in range(xa + 4, xb - 3, 6):
        put(x, y + 1, za - 2, am.st("quartz", "north")); put(x + 1, y + 1, za - 2, am.sl("dark_oak"))
        put(x + 1, y + 2, za - 2, "potted_white_tulip")
    for x in (xa - 3, xb + 3):
        for z in (za + 2, zb - 2):
            nt.palmeira(x, y + 1, z, 9)
            put(x, y, z, "sand")
    # entrada principal ao sul, pelo hall
    m_ = X1 + 1 + 24 + 4
    box(m_ - 1, y + 1, Z2, m_ + 1, y + 3, Z2, "air"); put(m_, y + 4, Z2, "sea_lantern")
    # entrada norte por jardim
    for z in range(Z0 + 1, Z1):
        for w in range(-2, 3):
            x = X1 + 12 + w
            put(x, y, z, "polished_andesite" if abs(w) == 2 else "white_concrete")
    box(X1 + 11, y + 1, Z1, X1 + 13, y + 3, Z1, "air")
    # jardins laterais
    for x1, x2 in ((X0 + 2, X1 - 6), (X2 + 6, X0 + 97)):
        for z in range(Z0 + 4, Z0 + 96):
            for x in range(x1, x2 + 1):
                if livre(x, y + 1, z) and "grass" in get(x, y, z) and rng.random() < .35:
                    nt.folhagem_no_chao(x, y + 1, z)
        for i, z in enumerate(range(Z0 + 12, Z0 + 92, 15)):
            (nt.cerejeira if i % 2 else nt.carvalho)((x1 + x2) // 2, y + 1, z, 9)
        for z in range(Z0 + 6, Z0 + 94, 10):
            nt.balizador(x2 if x1 < X1 else x1, y + 1, z)


def garagem(r):
    xa, za, xb, zb = r
    y = Y + 1
    am.box(xa, Y, za, xb, Y, zb, "gray_concrete")
    box(xa + 3, y, Z1, xb - 2, y + 3, Z1, "iron_bars"); box(xa + 5, y, Z1, xb - 4, y + 2, Z1, "air")
    box(xa + 3, Y, Z0 + 1, xb - 2, Y, Z1 - 1, "gray_concrete")
    for i, cor in enumerate(("red", "black")):
        carro(xa + 3 + i * 7, y, za + 4, cor)
    for z in range(za + 1, zb, 5):
        put(xb, y, z, am.BAR); put(xb, y + 1, z, "crafting_table") if z % 2 else None
        put(xa + 8, Y + 6, z, "sea_lantern")


def carro(x, y, z, cor):
    c = cor + "_concrete"
    for dx in range(4):
        for dz in range(9):
            put(x + dx, y, z + dz, "black_concrete" if dz in (1, 2, 6, 7) and dx in (0, 3) else c)
    box(x, y + 1, z + 2, x + 3, y + 1, z + 7, c); box(x + 1, y + 1, z + 3, x + 2, y + 1, z + 6, "gray_wool")
    box(x, y + 2, z + 3, x + 3, y + 2, z + 6, "black_stained_glass"); box(x + 1, y + 2, z + 4, x + 2, y + 2, z + 5, c)
    for dx in (0, 3):
        put(x + dx, y + 1, z, "sea_lantern"); put(x + dx, y + 1, z + 8, "redstone_block"); put(x + dx, y + 1, z + 1, c)
    box(x + 1, y + 1, z, x + 2, y + 1, z + 1, c); box(x + 1, y + 1, z + 8, x + 2, y + 1, z + 8, c)


def armazem(ctx, s):
    y = SUB[0] + 1
    xa, za, xb, zb = s["ARMAZÉM|CENTRAL"]
    bancos, luz = {}, {}
    cats = list(dp.CAT)
    # quatro fileiras de prateleiras: parede sul, parede lateral e duas ilhas
    pos = [(xa + 1 + 9 * i, zb - 1, "north") for i in range(4)] + [(xa + 1 + 9 * i, zb - 6, "south") for i in range(4)] + \
          [(xa + 1 + 9 * i, zb - 8, "north") for i in range(4)] + [(xa + 1 + 9 * i, zb - 13, "south") for i in range(4)]
    for (x, z, f), c in zip(pos, cats):
        bancos[c] = am.banco_baus(x, z, y, 4, 4, f, c, ctx, rotulo=dp.CAT[c][0])
        dz = k.DIRS[f][1]
        luz[c] = [(x + i, y + 5, z) for i in range(8)]
        for p in luz[c]:
            put(*p, dp.bulbo(False)[10:])
    r = s["ENTRADA DO|ARMAZÉM"]
    entrada_deposito(ctx, "mega", (r[0] + r[2]) // 2, y, r[1] + 1, "south", bancos, luz)
    am.mobiliar(am.retangulo(r[0], r[1] + 6, r[2], r[3]), y, 6, "distribuicao", [((r[0] + r[2]) // 2, r[3]), ((r[0] + r[2]) // 2 + 1, r[3])], nome="ENTRADA")


def entrada_deposito(ctx, ident, x, y, z, facing, bancos, luz):
    """Baú duplo de entrada, botão de guardar e botão do medidor."""
    dx, dz = k.DIRS[facing]
    a, b = am.PAR[facing]
    if TR := bancos.get(dp.TRANSB) is None:
        tb = []
        for i, w in enumerate((4, 5)):
            p = (x + w, y, z); put(*p, f"chest[facing={facing},type={am.PAR[facing][i]},waterlogged=false]"); tb.append(p)
        placa(x + 4, y + 1, z, facing, ["TRANSBORDO"]) if False else None
        put(x + 4, y + 1, z - dz, "polished_andesite"); put(x + 5, y + 1, z - dz, "polished_andesite")
        placa(x + 4, y + 1, z, facing, ["TRANSBORDO", "categoria cheia", "cai aqui"])
        bancos[dp.TRANSB] = tb
    ent = [(x, y, z), (x + 1, y, z)]
    for p, q in zip(ent, (a, b)):
        put(*p, f"chest[facing={facing},type={q},waterlogged=false]")
    box(x - 3, y, z - dz, x + 6, y + 2, z - dz, "polished_andesite")
    placa(x, y + 1, z, facing, ["1. COLOQUE", "os itens aqui"], cor="lime")
    dp.registrar(ident, ent, bancos, luz)
    pn = lg.painel((x, y, z))
    lg.botao(pn, (x + 2, y + 1, z), facing, f"dep/{ident}")
    placa(x + 2, y + 2, z, facing, ["2. GUARDAR", "separa tudo"], cor="lime")
    lg.botao(pn, (x - 1, y + 1, z), facing, f"dep/{ident}_medir")
    placa(x - 1, y + 2, z, facing, ["MEDIDOR", "atualiza as luzes"], cor="yellow")


def acabar(ctx):
    """Depois das máquinas: paredes técnicas com armários, lâmpadas e canos nas salas que ficaram lisas."""
    for r, y, alt in _lisas:
        xa, za, xb, zb = r
        cel = [c for c in am.retangulo(xa, za, xb, zb) if all(livre(c[0], h, c[1]) for h in range(y, y + min(alt, 4) + 1))]     # coluna toda livre: há máquina suspensa
        am.mobiliar(cel, y, min(alt, 4), "maquinas", [], nome="SALA DE MÁQUINAS", piso=False, luz=None)


_lisas = []


def sala_base(r, y, alt, piso="polished_deepslate"):
    xa, za, xb, zb = r
    _lisas.append((r, y, alt))
    box(xa, y - 1, za, xb, y - 1, zb, piso)
    for x in range(xa + 2, xb, 5):
        for z in range(za + 2, zb, 5):
            put(x, y + alt, z, "sea_lantern")


def industria(ctx, s1, s2, prefixo="Megabase"):
    y = SUB[1] + 1
    for r in list(s1.values()):
        if r != s1["ELEVADORES|E ESCADA"]:
            sala_base(r, y, 6)
    N = lambda r, u=4, v=3: mq.Quadro(r[0] + u, y + 1, r[1] + 6, "east", "north")
    S = lambda r, u=4: mq.Quadro(r[0] + u, y + 1, r[3] - 6, "east", "south")
    q = mq.superfornalha(N(s1["SUPER|FORNALHA"], 7), 10); ctx["maq"].append(("Superfornalha", q))
    r = s1["FABRICADORES"]
    ctx["maq"].append(("Fabricador de pão", mq.fabricador(mq.Quadro(r[0] + 3, y + 1, r[1] + 5, "east", "north"), "wheat", "bread", (0, 1, 2), "Pão")))
    ctx["maq"].append(("Fabricador de blocos", mq.fabricador(mq.Quadro(r[0] + 10, y + 1, r[1] + 5, "east", "north"), "iron_ingot", "iron_block", range(9), "Bloco de ferro")))
    ctx["maq"].append(("Poções automáticas", mq.pocoes(N(s1["POÇÕES|AUTOMÁTICAS"], 6))))
    ctx["maq"].append(("Geradores de pedra", mq.geradores(S(s1["GERADORES|DE PEDRA"], 3))))
    r = s1["SEPARADOR|DE GRANEL"]
    ctx["maq"].append(("Separador de granel", mq.reg(mq.rs.separador_de_itens(mq.Quadro(r[0] + 5, y + 4, r[3] - 4, "east", "south"), ["cobblestone", "iron_ingot", "coal", "redstone"]))))
    ctx["maq"].append(("Compostagem", mq.compostagem(S(s1["COMPOSTAGEM"], 10))))
    y = SUB[2] + 1
    for n, r in s2.items():
        if n not in ("ELEVADORES|E ESCADA", "SALA DE|CONTROLE"):
            sala_base(r, y, 6)
    N = lambda r, u=4: mq.Quadro(r[0] + u, y + 1, r[1] + 6, "east", "north")
    S = lambda r, u=4: mq.Quadro(r[0] + u, y + 1, r[3] - 6, "east", "south")
    ctx["maq"].append(("Fazenda de cana", mq.fazenda_coluna(N(s2["CANA"], 6), n=10)))
    ctx["maq"].append(("Fazenda de abóbora", mq.fazenda_fruta(N(s2["ABÓBORA"], 3))))
    ctx["maq"].append(("Fazenda de bambu", mq.fazenda_coluna(S(s2["BAMBU"], 4), "bamboo", 8, "Bambu")))
    ctx["maq"].append(("Fazenda de melancia", mq.fazenda_fruta(S(s2["MELANCIA"], 5), "melon", 8, "Melancia")))
    ctx["maq"].append(("Fazenda de cacto", mq.fazenda_cacto(S(s2["CACTO"], 6), 8)))


def cofres(ctx, s):
    y = SUB[3] + 1
    # cofre principal: porta 4x4 no lugar da porta comum
    r = s["COFRE|PRINCIPAL"]
    porta_cofre(ctx, r, y, C1, "norte", "mega")
    r = s["COFRE COM|SENHA"]
    m = (r[0] + r[2]) // 2
    box(m, y, C1 - 1, m + 1, y + 2, C1 - 1, "light_gray_concrete")
    x = r[0] + 6
    q = mq.Quadro(x, y, C1 - 1, "east", "north")
    ctx["maq"].append(("Cofre com senha", mq.reg(mq.rs.cofre_com_senha(q))))
    for i in range(6):
        placa(x + 2 * i, y + 2, C1, "south", [f"alavanca {i + 1}"])
    am.mobiliar(am.retangulo(r[0], r[1], r[2], C1 - 6), y, 6, "tesouro", nome="DIAMANTES")
    r = s["BIBLIOTECA|ANTIGA"]
    zz = r[3] - 8
    box(r[0], y, zz, r[2], y + 5, r[3], "polished_blackstone_bricks")
    q = mq.Quadro(r[0] + 14, y, zz, "east", "south")
    box(r[0] + 1, y, zz + 3, r[0] + 12, y + 3, r[3] - 1, "air"); box(r[0] + 8, y, zz + 1, r[0] + 13, y + 2, zz + 1, "air"); box(r[0] + 8, y, zz + 1, r[0] + 8, y + 2, zz + 3, "air")
    ctx["maq"].append(("Estante secreta", mq.reg(mq.rs.porta_secreta_biblioteca(q))))
    placa(r[0] + 15, y + 2, zz - 1, "north", ["ponha um livro", "no atril..."])
    m = (r[0] + r[2]) // 2
    cel = [c for c in am.retangulo(r[0], r[1], r[2], zz - 1)]
    am.mobiliar(cel, y, 6, "biblioteca", [(m, r[1]), (m + 1, r[1]), (r[0] + 13, zz - 1), (r[0] + 14, zz - 1), (r[0] + 15, zz - 1), (r[0] + 14, zz - 2)], nome="BIBLIOTECA ANTIGA")
    am.mobiliar(am.retangulo(r[0] + 1, zz + 3, r[0] + 12, r[3] - 1), y, 4, "secreta", [(r[0] + 8, zz + 3)], nome="SALA SECRETA", luz=None)
    put(r[0] + 4, y + 4, r[3] - 3, "sea_lantern")


def porta_cofre(ctx, r, y, zc, lado, ident, tema="tesouro"):
    """Fecha a sala com a porta 4x4 e põe botões dos dois lados. zc = primeira linha do corredor junto à parede."""
    m = (r[0] + r[2]) // 2
    s = -1 if lado == "norte" else 1
    v = "north" if s < 0 else "south"
    zw = zc + s                                             # parede entre corredor e sala
    q = mq.Quadro(m - 1, y, zw + 2 * s, "east", v)
    mach = mq.porta_4x4(q, ident)
    ctx["maq"].append((f"Porta 4x4 ({ident})", mach))
    box(m - 1, y, zw, m + 2, y + 3, zw, "air")
    pn = lg.painel((m, y, zw))
    lg.botao(pn, (m + 4, y + 1, zc), k.OPOSTO[v], mach["abrir"])
    placa(m + 4, y + 2, zc, k.OPOSTO[v], ["ABRIR COFRE", "fica aberto 8 s"], cor="yellow")
    q.box(-4, 2, 1, -2, 2, 1, "chiseled_polished_blackstone"); q.box(5, 2, 1, 7, 2, 1, "chiseled_polished_blackstone")
    lg.botao(pn, (m + 3, y + 1, zw + 4 * s), v, mach["abrir"])
    placa(m + 3, y + 2, zw + 4 * s, v, ["ABRIR"], cor="yellow")
    za, zb = sorted((zw + 5 * s, r[1] if s < 0 else r[3]))
    am.mobiliar(am.retangulo(r[0], za, r[2], zb), y, 6, tema, [(m + d, zw + 5 * s) for d in range(-1, 3)], nome="COFRE")


def controle(ctx, s):
    """Sala de controle da casa: luzes externas e das piscinas ligadas ou apagadas."""
    r = s["SALA DE|CONTROLE"]
    y = SUB[2] + 1
    luzes = [tuple(int(v) for v in q) for q in _luzes(X1 - 2, Y, Z1 - 2, X2 + 2, Y + 24, Z2 + 26)]
    lg.f("mega/luz_sim", [f"setblock {lg.pos(p)} minecraft:sea_lantern" for p in luzes] + [lg.diga("Luzes da megabase ligadas", alvo="@a[distance=..30]")])
    lg.f("mega/luz_nao", [f"setblock {lg.pos(p)} minecraft:prismarine_bricks" for p in luzes] + [lg.diga("Luzes da megabase apagadas", "gray", "@a[distance=..30]")])
    m = (r[0] + r[2]) // 2
    box(m - 2, y, r[1], m + 2, y + 3, r[1], "polished_deepslate"); box(m - 2, y, r[1] + 1, m + 2, y + 3, r[1] + 2, "air")
    pn = lg.painel((m, y, r[1]))
    lg.alavanca(pn, (m - 1, y + 1, r[1] + 1), "south", "mega/luz_sim", "mega/luz_nao", True)
    placa(m - 1, y + 2, r[1] + 1, "south", ["LUZES", "DA CASA"])
    lg.botao(pn, (m + 1, y + 1, r[1] + 1), "south", "porta_mega/abrir")
    placa(m + 1, y + 2, r[1] + 1, "south", ["COFRE", "abre 8 s"])


def _luzes(x1, y1, z1, x2, y2, z2):
    import numpy as np
    return np.argwhere(k.g[x1:x2 + 1, y1:y2 + 1, z1:z2 + 1] == k.B("sea_lantern")) + (x1, y1, z1)
