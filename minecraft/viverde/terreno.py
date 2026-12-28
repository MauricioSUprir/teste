"""Relevo do mundo: ilha da vila, montanha da Base da União, lago, cachoeiras e ilha da arena."""
import math

import numpy as np
from scipy import ndimage

import nucleo as k
from nucleo import B, FUNDO_MAR, MAR, NX, NZ, g, ruido, suave

X, Z = np.meshgrid(np.arange(NX, dtype=np.float32), np.arange(NZ, dtype=np.float32), indexing="ij")
CX = 512
LAGO = (512, 690, 140, 105)
UNIAO = (512, 225)                  # centro da Base da União, no alto da montanha do norte
PLATO = 100
ARENA = (1215, 800)
ARENA_Y = 80
LADO = 100
# nome: (x, z do canto noroeste, altura do gramado)
TERRENOS = {
    "Megabase Guilherme": (380, 440, 68), "Ipê": (545, 440, 68),
    "Cedro": (190, 436, 70), "Jacarandá": (178, 560, 67), "Angico": (178, 684, 66), "Jatobá": (190, 806, 66),
    "Peroba": (734, 428, 70), "Aroeira": (746, 554, 67), "Pau-Brasil": (746, 680, 66), "Araucária": (734, 810, 66),
}
RIOS = (352, 672)                   # x das cachoeiras do norte, que alimentam o lago


def _dentro_vila():
    p = 5
    return (np.abs((X - CX) / 372) ** p + np.abs((Z - 690) / 322) ** p) ** (1 / p)


def fazer():
    q = _dentro_vila()
    d = (q - 1) * 340                                        # distância aproximada para fora do vale
    ang = np.arctan2(Z - 620, X - CX)
    # costa da ilha principal
    c = (np.abs((X - CX) / 478) ** 4 + np.abs((Z - 612) / 572) ** 4) ** 0.25
    costa = (1 - c) * 500 + 34 * (ruido(90, 1, 4) - 0.5) + 10 * np.sin(5 * ang)
    # ilha da arena
    ax, az = ARENA
    ra = np.hypot(X - ax, Z - az)
    aa = np.arctan2(Z - az, X - ax)
    costa_a = 158 + 10 * np.sin(3 * aa + 1) + 7 * np.sin(7 * aa) + 14 * (ruido(40, 2, 3) - 0.5) - ra

    # vale ondulado
    vale = 66.5 + 5 * (ruido(120, 3, 2) - 0.5) + 4 * suave((560 - Z) / 160)
    H = vale.copy()
    # serra em volta, com abertura ao sul
    passo = suave((np.abs(X - CX) - 58) / 46) * (Z > 800) + (Z <= 800)
    env = suave(d / 48) * suave(costa / 46) * passo
    cr = 1 - np.abs(2 * ruido(110, 4, 5) - 1)
    H += env * (24 + 46 * ruido(150, 5, 3) + 22 * (cr - 0.6) + 7 * (ruido(26, 6, 3) - 0.5))
    H += suave((d + 26) / 26) * (1 - env) * 4 * (ruido(34, 7, 2) - 0.3) * passo
    # montanha do norte: platô largo para a Base da União
    ux, uz = UNIAO
    ru = np.hypot(X - ux, Z - uz)
    au = np.arctan2(Z - uz, X - ux)
    raio = 108 + 9 * np.sin(3 * au + 0.7) + 5 * np.sin(7 * au + 2) + 8 * (ruido(40, 8, 3) - 0.5)
    enc = suave(1 - (ru - raio) / (56 + 24 * ruido(50, 9, 2)))
    H = H * (1 - enc) + (PLATO + 5 * suave((ru - raio + 14) / 14) * (ruido(12, 10, 2) - 0.3)) * enc
    H = np.where(ru < 92, PLATO, H)
    # orla
    praia = np.clip(costa, -40, 26)
    H = np.where(costa < 26, np.minimum(H, MAR + 0.6 + np.maximum(0, praia) * 0.42 + env * 20 * suave(praia / 26)), H)
    H = np.where(costa < 0, np.maximum(FUNDO_MAR, MAR + praia * 0.75), H)
    Ha = ARENA_Y - 2 * suave((ra - 120) / 30) + 12 * suave((ra - 118) / 14) * suave(costa_a / 14) * (ruido(22, 12, 3) + 0.1)
    Ha = np.where(costa_a < 22, np.minimum(Ha, MAR - 1 + costa_a * 1.15 + 6 * ruido(9, 13, 2) * (costa_a > 0)), Ha)
    Ha = np.maximum(FUNDO_MAR, Ha)
    H = np.where(costa_a > -40, np.maximum(H, Ha), H)
    H = np.where(ra < 122, ARENA_Y, H)

    # lago central
    lx, lz, rx, rz = LAGO
    a = np.arctan2((Z - lz) / rz, (X - lx) / rx)
    r = np.hypot((X - lx) / rx, (Z - lz) / rz)
    borda = 0.93 + 0.05 * np.cos(2 * a + .6) + 0.06 * np.sin(3 * a + .4) + 0.03 * np.sin(5 * a + 1) + 0.02 * np.sin(9 * a) \
        + 0.05 * (ruido(18, 14, 2) - 0.5)
    lago = r < borda
    ilha = np.hypot((X - 575) / 17, (Z - 655) / 15) < 1 + 0.12 * np.sin(4 * np.arctan2(Z - 655, X - 575))
    lago &= ~ilha
    dl = ndimage.distance_transform_edt(~(lago | ilha)).astype(np.float32)
    # gramado desce até a margem
    H = np.where(q < 1.02, np.where(dl < 34, MAR + 1 + (H - MAR - 1) * suave((dl - 9) / 25), H), H)
    # clareira da entrada e da praça ao sul
    sul = suave((np.hypot((X - CX) / 1.25, Z - 905) - 74) / 24)
    H = 64 * (1 - sul) + H * sul
    cor = suave((np.abs(X - CX) - 34) / 22)
    H = np.where((Z > 930) & (Z < 1125), 64 * (1 - cor) + H * cor, H)

    # terrenos: planos, com transição suave em volta
    lotes = np.zeros((NX, NZ), np.uint8)
    for i, (x, z, h) in enumerate(TERRENOS.values()):
        dx = np.maximum(np.maximum(x - X, X - x - LADO + 1), 0)
        dz = np.maximum(np.maximum(z - Z, Z - z - LADO + 1), 0)
        dd = np.hypot(dx, dz)
        w = suave((dd - 2) / 13)
        H = np.where(dd < 15, h * (1 - w) + H * w, H)
        lotes[x:x + LADO, z:z + LADO] = i + 1

    # rios que nascem na montanha e descem em cachoeira
    rio = np.zeros((NX, NZ), bool)
    quedas = {}
    for cx, alvo in zip(RIOS, ((420, 610), (640, 628))):
        z0 = 392
        t = np.clip((Z - z0) / (alvo[1] - z0), 0, 1)
        eixo = cx + (alvo[0] - cx) * suave((t - 0.62) / 0.38) + 4 * np.sin(Z / 17 + cx)
        dx = np.abs(X - eixo)
        larg = 4.2 + 8 * suave(1 - np.abs(Z - 400) / 16)
        f = (Z >= z0) & (Z <= alvo[1] + 14) & ~lago & (lotes == 0)
        H = np.where(f & (dx < larg + 14), np.minimum(H, MAR + 1 + np.maximum(0, dx - larg - 1.5) * 1.1), H)
        rio |= f & (dx <= larg)
        topo = int(np.median(H[cx - 3:cx + 4, 372:384])) + 1
        topo = max(84, min(topo, 98))
        quedas[cx] = topo
        lat = np.abs(X - cx)
        parede = (Z >= 340) & (Z < z0) & (lat <= 16)
        H = np.where(parede, np.maximum(H, topo + 1 - np.maximum(0, lat - 5) * 1.6), H)
        H = np.where(parede & (lat <= 6), topo + 1, H)
        H = np.where((Z >= 344) & (Z < z0) & (lat <= 3), topo - 1, H)

    da = ndimage.distance_transform_edt(lago).astype(np.float32)
    H = np.where(lago, np.minimum(MAR - 1, MAR - 1 - np.minimum(15, da * 0.30) - 2.5 * (ruido(26, 15, 2) - 0.3)), H)
    H = np.where(ilha, MAR + 1 + 1.4 * suave(1 - np.hypot((X - 575) / 14, (Z - 655) / 12)), H)
    H = np.where(rio, MAR - 2, H)
    H = np.clip(np.round(H), FUNDO_MAR, 300).astype(np.int32)
    return dict(H=H, d=d, dl=dl, lago=lago, ilha=ilha, rio=rio, lotes=lotes, costa=costa, costa_a=costa_a, env=env,
                quedas=quedas, ru=ru, ra=ra, da=da, q=q)


def pintar(mask, ys, bloco):
    xs, zs = np.nonzero(mask)
    y = np.broadcast_to(ys, (NX, NZ))[xs, zs]
    g[xs, y, zs] = B(bloco)


def misturar(mask, ys, blocos, semente):
    r = np.random.default_rng(semente).random((NX, NZ), np.float32)
    pes = np.cumsum([p for _, p in blocos]); pes = pes / pes[-1]
    ant = 0
    for (b, _), p in zip(blocos, pes):
        pintar(mask & (r >= ant) & (r < p), ys, b)
        ant = p


def solo(m):
    """Enche o volume de rocha, minérios, terra e superfície; depois água."""
    H = m["H"]
    pedra, terra = B("stone"), B("dirt")
    for x in range(NX):
        ys = np.arange(k.NY)[:, None]
        h = H[x][None, :]
        s = g[x]
        s[ys <= h] = pedra
        s[(ys < h) & (ys >= h - 3)] = terra
        s[(ys > h) & (ys <= MAR)] = B("water")
    # minérios em veios no subsolo profundo
    r = np.random.default_rng(99)
    for nome, n, y1, y2, tam in (("coal_ore", 5200, 8, 56, 9), ("iron_ore", 4600, 4, 50, 7), ("copper_ore", 3000, 10, 50, 8),
                                 ("gold_ore", 1700, 2, 30, 6), ("redstone_ore[lit=false]", 1700, 1, 18, 6),
                                 ("lapis_ore", 1000, 1, 30, 5), ("diamond_ore", 900, 1, 15, 5), ("emerald_ore", 420, 20, 56, 3)):
        px, py, pz = r.integers(2, NX - 2, n), r.integers(y1, y2, n), r.integers(2, NZ - 2, n)
        for _ in range(tam):
            ok = g[px, py, pz] == pedra
            g[px[ok], py[ok], pz[ok]] = B(nome)
            px = np.clip(px + r.integers(-1, 2, n), 0, NX - 1)
            py = np.clip(py + r.integers(-1, 2, n), 1, 58)
            pz = np.clip(pz + r.integers(-1, 2, n), 0, NZ - 1)
    Hf = H.astype(np.float32)
    gy = np.maximum(np.abs(np.gradient(Hf, axis=0)), np.abs(np.gradient(Hf, axis=1)))
    n1, n2 = ruido(16, 101, 2), ruido(40, 102, 2)
    seco = H > MAR
    pintar(seco, H, "grass_block[snowy=false]")
    serra = seco & ((m["d"] > 4) | (m["costa_a"] > 0)) & (m["ru"] > 92) & (m["ra"] > 122)
    pintar(serra & (n1 > 0.68) & (gy < 1.4), H, "podzol[snowy=false]")
    pintar(serra & (n2 > 0.72) & (gy < 1.4), H, "moss_block")
    pintar(serra & (n1 < 0.22) & (gy < 1.4), H, "coarse_dirt")
    orla = seco & (H <= MAR + 4) & ((m["costa"] < 14) & (m["costa"] > -5) | (m["costa_a"] < 9) & (m["costa_a"] > -5))
    for dy in range(3):
        pintar(orla, H - dy, "sandstone" if dy else "sand")
    fundo = (H <= MAR) & ~m["lago"] & ~m["rio"]
    pintar(fundo, H, "sand"); pintar(fundo, H - 1, "sandstone")
    pedr = seco & serra & ~orla & ((gy > 1.5 + 0.8 * n2) | (n2 < 0.17) & (H > 96))
    veio = np.sin((H + X * .22 + Z * .13) * .7) + 2 * n1
    for dy in range(5):
        for a, b, bl in ((-9, .6, "stone"), (.6, 1.2, "andesite"), (1.2, 1.7, "tuff"), (1.7, 9, "stone" if dy else "mossy_cobblestone")):
            pintar(pedr & (veio >= a) & (veio < b), H - dy, bl)
    molhado = m["lago"] | m["rio"]
    misturar(molhado, H, [("clay", 3), ("mud", 3), ("dirt", 2), ("mossy_cobblestone", 1), ("stone", 1.5)], 5)
    m["gy"], m["pedra"] = gy, pedr
