"""Prévia 3D: traçado de raios na grade de blocos, com sol, sombra, água e vidro.

TEXTURAS (opcional) aponta para assets/minecraft/textures/block do jogo; sem ela usa cores lisas.
"""
import math
import os

import numpy as np
from numba import njit, prange
from PIL import Image

import nucleo as k

TEX = os.environ.get("TEXTURAS", "")
CHEIO, LAJE_B, LAJE_T, FINO, CRUZ, AGUA_, VIDRO, FOLHA, NADA, TAPETE, MEIO, ESC = range(12)
TINTA = {"grass": (124, 189, 107), "leaves": (96, 161, 70), "birch": (128, 167, 85), "spruce": (97, 153, 97),
         "lily": (32, 128, 48)}


def _abrir(nome):
    p = os.path.join(TEX, nome + ".png")
    if not TEX or not os.path.exists(p):
        return None
    im = np.array(Image.open(p).convert("RGBA"))[:16, :16]
    return im if im.shape == (16, 16, 4) else np.array(Image.open(p).convert("RGBA").resize((16, 16), 0))


TROCAS = {"smooth_quartz": "quartz_block_bottom", "smooth_sandstone": "sandstone_top", "water": "water_still",
          "cut_red_sandstone": "cut_red_sandstone", "farmland": "farmland_moist", "smooth_red_sandstone": "red_sandstone_top",
          "chain": "chain", "stone_brick": "stone_bricks", "quartz": "quartz_block_side", "lava": "lava_still",
          "quartz_block": "quartz_block_side", "mud_brick": "mud_bricks", "nether_brick": "nether_bricks",
          "deepslate_tile": "deepslate_tiles", "polished_blackstone_brick": "polished_blackstone_bricks",
          "chest": "oak_planks", "trapped_chest": "oak_planks", "ender_chest": "obsidian", "magma_block": "magma",
          "waxed_copper_block": "copper_block", "prismarine_brick": "prismarine_bricks", "purpur": "purpur_block"}


def textura(nome):
    """(topo, lado) 16x16 RGBA do bloco."""
    b = k.base(nome)
    b = b.replace("waxed_", "").replace("infested_", "")
    if b.startswith("potted_"):
        b = b[7:]
    for suf in ("_slab", "_stairs", "_fence_gate", "_fence", "_wall", "_pane", "_carpet", "_pressure_plate", "_button",
                "_wall_sign", "_hanging_sign", "_sign", "_bed", "_banner", "_wall_banner"):
        if b.endswith(suf) and b not in ("chest",):
            b = b[:-len(suf)]
            if suf in ("_carpet", "_bed", "_banner", "_wall_banner"):
                b += "_wool"
            break
    b = b.replace("_wood", "_log") if not b.endswith("_wool") else b
    b = TROCAS.get(b, b)
    cands = [b, b + "_planks", b + "_block", b + "s", b + "_top"]
    lado = next((x for x in (_abrir(b + s) for s in ("_side", "", "_front", "_planks", "_block", "s", "_stage7", "_stage3",
                                                     "_stage0", "_age3", "_bottom", "_lower")) if x is not None), None)
    topo = next((x for x in (_abrir(b + s) for s in ("_top", "", "_planks", "_block", "s", "_stage7", "_stage3", "_stage0",
                                                     "_side", "_front")) if x is not None), None)
    if lado is None or topo is None:
        cor = np.array([(hash(b) >> s & 63) + 110 for s in (0, 6, 12)] + [255], np.uint8)
        lado = topo = np.broadcast_to(cor, (16, 16, 4))
    lado, topo = lado.astype(float).copy(), topo.astype(float).copy()
    tinta = None
    if b == "grass_block":
        topo[..., :3] *= np.array(TINTA["grass"]) / 255
    elif b in ("short_grass", "tall_grass", "fern", "large_fern", "vine", "sugar_cane") or b.endswith("_stem"):
        tinta = TINTA["grass"] if "stem" not in b else None
    elif b == "lily_pad":
        tinta = TINTA["lily"]
    elif b.endswith("_leaves") and "cherry" not in b and "azalea" not in b:
        tinta = TINTA["birch" if "birch" in b else "spruce" if "spruce" in b else "leaves"]
    elif b == "water_still":
        tinta = (63, 118, 228)
    if tinta:
        topo[..., :3] *= np.array(tinta) / 255
        lado[..., :3] *= np.array(tinta) / 255
    return topo, lado


def forma(nome):
    b = k.base(nome)
    if b in ("air", "structure_void", "cave_air", "light", "barrier"):
        return NADA
    if b == "water" or b in ("kelp", "kelp_plant", "seagrass", "tall_seagrass"):
        return AGUA_
    if b.endswith("_slab"):
        return LAJE_T if "type=top" in nome else CHEIO if "type=double" in nome else LAJE_B
    if b.endswith("_stairs"):
        return ESC
    if "carpet" in b or "plate" in b or b in ("lily_pad", "snow", "pink_petals", "rail", "powered_rail", "redstone_wire",
                                              "repeater", "comparator", "detector_rail", "activator_rail"):
        return TAPETE
    if b.endswith("_trapdoor"):
        return TAPETE if "open=false" in nome and "half=bottom" in nome else VIDRO if "open=true" in nome else LAJE_T
    if "glass" in b or b == "iron_bars":
        return VIDRO
    if "leaves" in b:
        return FOLHA
    if b.endswith(("_fence", "_wall", "_rod", "chain", "lantern", "torch", "_fence_gate", "ladder", "candle", "_door", "sign",
                   "bell", "hopper", "stand", "lever", "button", "_head", "_skull", "bamboo", "pointed_dripstone")) and b != "sea_lantern":
        return FINO
    if b.endswith("_bed") or b in ("chest", "trapped_chest", "ender_chest", "enchanting_table", "stonecutter", "cake",
                                   "campfire", "daylight_detector"):
        return MEIO
    if not k.cheio(nome) and b not in ("dirt_path", "farmland", "smithing_table", "crafting_table", "cartography_table",
                                       "fletching_table", "composter", "lectern", "cauldron", "water_cauldron", "loom"):
        return CRUZ
    return CHEIO


@njit(cache=True, fastmath=True)
def _acerta(f, ox, oy, oz, dx, dy, dz, t0, t1, viz_baixo):
    """Interseção com as caixas da forma; coordenadas dentro do bloco. Devolve t e eixo."""
    nb = 1
    cx = np.empty((2, 6))
    cx[0] = np.array((0.0, 0.0, 0.0, 1.0, 1.0, 1.0))
    if f == 1:
        cx[0, 4] = .5
    elif f == 2:
        cx[0, 1] = .5
    elif f == 3:
        cx[0] = np.array((.34, 0.0, .34, .66, 1.0, .66))
    elif f == 4:
        cx[0] = np.array((.2, 0.0, .2, .8, .75, .8))
    elif f == 9:
        cx[0, 4] = .08
    elif f == 10:
        cx[0] = np.array((.03, 0.0, .03, .97, .75, .97))
    elif f >= 20:
        nb = 2
        cx[0, 4] = .5
        cx[1] = np.array((0.0, 0.5, 0.0, 1.0, 1.0, 1.0))
        l = (f - 20) % 4
        if l == 0:
            cx[1, 5] = .5
        elif l == 1:
            cx[1, 2] = .5
        elif l == 2:
            cx[1, 0] = .5
        else:
            cx[1, 3] = .5
        if f >= 24:
            cx[0, 1], cx[0, 4], cx[1, 1], cx[1, 4] = .5, 1.0, 0.0, .5
    melhor, eixo = 1e9, -1
    for b in range(nb):
        a, z, ei = -1e9, 1e9, 0
        for i in range(3):
            o, d = (ox, dx) if i == 0 else (oy, dy) if i == 1 else (oz, dz)
            if abs(d) < 1e-9:
                if o < cx[b, i] or o > cx[b, i + 3]:
                    a = 1e9
                continue
            u, v = (cx[b, i] - o) / d, (cx[b, i + 3] - o) / d
            if u > v:
                u, v = v, u
            if u > a:
                a, ei = u, i
            z = min(z, v)
        if a <= z and z > t0 - 1e-6 and a < melhor and a >= t0 - 1e-4:
            melhor, eixo = a, ei
    return melhor, eixo


@njit(cache=True, fastmath=True)
def _raio(g, fm, tt, tl, luz, o, d, sombra, tmax):
    """Percorre a grade. Devolve cor premultiplicada, alfa acumulado, distância e normal."""
    r = np.zeros(8)
    nx, ny, nz = g.shape
    # entra na caixa da grade
    t, fim = 0.0, tmax
    for i in range(3):
        n = (nx, ny, nz)[i]
        if abs(d[i]) < 1e-9:
            if o[i] < 0 or o[i] >= n:
                return r
            continue
        a, b = -o[i] / d[i], (n - o[i]) / d[i]
        if a > b:
            a, b = b, a
        t, fim = max(t, a), min(fim, b)
    if t >= fim:
        return r
    t += 1e-5
    p0, p1, p2 = int(math.floor(o[0] + d[0] * t)), int(math.floor(o[1] + d[1] * t)), int(math.floor(o[2] + d[2] * t))
    alfa, ant, eixo = 0.0, -1, 1
    while t < fim and 0 <= p0 < nx and 0 <= p1 < ny and 0 <= p2 < nz:
        # próximo plano
        m, e = 1e9, 0
        for i in range(3):
            if abs(d[i]) > 1e-9:
                c = (p0, p1, p2)[i]
                u = ((c + (1 if d[i] > 0 else 0)) - o[i]) / d[i]
                if u < m:
                    m, e = u, i
        c = g[p0, p1, p2]
        f = fm[c]
        if f != 8:
            forma_ = f
            tt_, ei = t, eixo
            ok = True
            if f not in (0, 5, 6, 7):
                tt_, ei = _acerta(f, o[0] - p0, o[1] - p1, o[2] - p2, d[0], d[1], d[2], t, m, 0)
                ok = ei >= 0 and tt_ < m + 1e-4
            if ok and sombra:
                if f == 0 or f >= 20 or f in (1, 2, 3, 10):
                    r[3] = 1.0
                    return r
                r[3] += 0.3 if f == 7 else 0.10 if f == 6 else 0.04 if f == 5 else 0.05
                if r[3] >= 0.75:
                    r[3] = 0.85
                    return r
            elif ok:
                h0, h1, h2 = o[0] + d[0] * tt_, o[1] + d[1] * tt_, o[2] + d[2] * tt_
                if ei == 1:
                    a, b = h0 - math.floor(h0), h2 - math.floor(h2)
                    tx = tt[c, min(15, int(b * 16)), min(15, int(a * 16))]
                else:
                    a = (h2 - math.floor(h2)) if ei == 0 else (h0 - math.floor(h0))
                    tx = tl[c, 15 - min(15, max(0, int((h1 - p1) * 16))), min(15, int(a * 16))]
                op = 1.0
                if f == 5:
                    op = 0.62 if ant != 5 else 0.07
                elif f == 6:
                    op = (0.85 if tx[3] > 200 else 0.16) if ant != 6 else 0.0
                elif tx[3] < 30 and f in (4, 7, 3):
                    op = 0.0 if f != 7 else 0.55
                if op > 0:
                    amb = 1.0 if ei == 1 else 0.80 if ei == 2 else 0.68
                    if ei == 1 and d[1] > 0:
                        amb = 0.5
                    q = (1 - alfa) * op
                    if alfa == 0 or (r[4] == 0):
                        r[4] = tt_
                        r[5] = ei
                    # sombreamento (nx codificado) é resolvido fora só para o primeiro opaco
                    s = 1.0
                    if op > 0.5 and luz[c] == 0:
                        r[6] = tt_
                        r[7] = ei + 1
                    k_ = amb * s if luz[c] == 0 else 1.25
                    for i in range(3):
                        r[i] += q * tx[i] * k_
                    alfa += q
                    if alfa > 0.97:
                        r[3] = 1.0
                        return r
        ant = f
        t, eixo = m + 1e-6, e
        if e == 0:
            p0 += 1 if d[0] > 0 else -1
        elif e == 1:
            p1 += 1 if d[1] > 0 else -1
        else:
            p2 += 1 if d[2] > 0 else -1
    if not sombra:
        r[3] = alfa
    return r


@njit(parallel=True, cache=True, fastmath=True)
def _render(g, fm, tt, tl, luz, olho, fr, di, ci, w, h, foco, sol, orto, neb, bl):
    out = np.zeros((h, w, 3))
    for j in prange(h):
        d, o = np.zeros(3), np.zeros(3)
        for i in range(w):
            u, v = (i + .5 - w / 2) / w * 2 * foco, -(j + .5 - h / 2) / w * 2 * foco
            for q in range(3):
                if orto > 0:
                    d[q], o[q] = fr[q], olho[q] + (di[q] * u + ci[q] * v) * orto
                else:
                    d[q], o[q] = fr[q] + di[q] * u + ci[q] * v, olho[q]
            n = math.sqrt((d ** 2).sum())
            d /= n
            r = _raio(g, fm, tt, tl, luz, o, d, False, 3000.0)
            s = 1.0
            if r[7] > 0:
                p = np.empty(3)
                for q in range(3):
                    p[q] = o[q] + d[q] * r[6]
                e = int(r[7]) - 1
                p[e] -= 0.002 * (1 if d[e] > 0 else -1)
                normal = -1.0 if d[e] > 0 else 1.0
                inc = normal * sol[e]
                if inc > 0:
                    p += sol * 0.03
                    s = 0.56 + 0.56 * (1 - _raio(g, fm, tt, tl, luz, p, sol, True, 160.0)[3]) * (0.55 + 0.45 * inc)
                else:
                    s = 0.60
            sr = sg = sb = s
            if bl.shape[0] > 1 and r[3] > 0:                      # interior: luz das lanternas, quente e sem sol
                pe = r[6] - 0.02
                a, b, c_ = int(o[0] + d[0] * pe), int(o[1] + d[1] * pe), int(o[2] + d[2] * pe)
                lv = 0.0
                if 0 <= a < bl.shape[0] and 0 <= b < bl.shape[1] and 0 <= c_ < bl.shape[2]:
                    lv = bl[a, b, c_] / 15.0
                if r[7] == 0:
                    lv = max(lv, 0.8)
                lado = 1.0 if int(r[7]) == 2 and d[1] < 0 else 0.86 if int(r[7]) == 1 else 0.72 if int(r[7]) == 3 else 0.62 if r[7] > 0 else 1.0
                q_ = (0.16 + 1.75 * lv ** 1.7) * lado * 1.25
                sr, sg, sb = q_ * 1.10, q_ * 0.93, q_ * 0.74
            t = max(0.0, min(1.0, 0.5 + d[1] * 1.6))
            ceu = (225 - 90 * t, 236 - 55 * t, 247 - 12 * t)
            nv = (1 - math.exp(-r[4] / neb)) if neb > 0 and r[3] > 0 else 0.0
            for q in range(3):
                c = r[q] * (sr if q == 0 else sg if q == 1 else sb)
                c = c * (1 - nv) + ceu[q] * r[3] * nv
                out[j, i, q] = c + ceu[q] * (1 - r[3])
    return out


ACESOS = ("sea_lantern", "lantern", "glowstone", "shroomlight", "campfire", "end_rod", "froglight", "beacon", "lava", "torch")


def preparar():
    n = len(k.paleta)
    tt, tl = np.zeros((n, 16, 16, 4)), np.zeros((n, 16, 16, 4))
    fm, luz = np.zeros(n, np.int64), np.zeros(n, np.int64)
    for i, p in enumerate(k.paleta):
        fm[i] = forma(p)
        if fm[i] == ESC:
            fc = p.split("facing=")[1].split(",")[0].rstrip("]")
            fm[i] = 20 + ("north", "south", "east", "west").index(fc) + (4 if "half=top" in p else 0)
        if fm[i] != NADA:
            tt[i], tl[i] = textura(p if fm[i] != AGUA_ else "water")
        b = k.base(p)
        luz[i] = any(b.endswith(a) for a in ACESOS)
    return fm, tt, tl, luz


def luz_blocos(a):
    """Luz de bloco como no jogo: 15 nas lanternas, caindo 1 por bloco. a: recorte da grade."""
    fonte = np.zeros(len(k.paleta), np.uint8); fecha = np.zeros(len(k.paleta), bool)
    for i, p in enumerate(k.paleta):
        b = k.base(p)
        fonte[i] = int(p.split("level=")[1].split(",")[0]) if b == "light" else 15 if any(b.endswith(q) for q in ACESOS) and "redstone" not in b else 13 if "lit=true" in p else 0
        fecha[i] = k.cheio(p) and fonte[i] == 0
    l, f = fonte[a].copy(), fecha[a]
    for _ in range(14):
        m = l.copy()
        for e in range(3):
            s1 = [slice(None)] * 3; s2 = [slice(None)] * 3; s1[e] = slice(1, None); s2[e] = slice(None, -1)
            s1, s2 = tuple(s1), tuple(s2)
            np.maximum(m[s1], np.where(l[s2] > 0, l[s2] - 1, 0), out=m[s1]); np.maximum(m[s2], np.where(l[s1] > 0, l[s1] - 1, 0), out=m[s2])
        m[f] = 0
        l = np.maximum(l, m)
    # suaviza como a iluminação suave do jogo
    c = np.where(f, 0, l).astype(float); n = (~f).astype(float)
    from scipy import ndimage
    return np.where(f, 0, ndimage.uniform_filter(c, 3) / np.maximum(ndimage.uniform_filter(n, 3), .04))


def foto(caminho, olho, alvo, w=1600, h=900, campo=60, ss=2, sol=(-0.45, 0.75, 0.5), orto=0, neb=2600, grade=None, dados=None, bl=None):
    """olho e alvo em coordenadas do projeto (x, y, z)."""
    a = k.g if grade is None else grade
    olho = np.array([olho[0], olho[1] - k.YMIN, olho[2]], float)
    alvo = np.array([alvo[0], alvo[1] - k.YMIN, alvo[2]], float)
    fr = alvo - olho
    fr /= np.linalg.norm(fr)
    cima = np.array([0, 1.0, 0]) if abs(fr[1]) < 0.999 else np.array([0, 0, -1.0])
    di = np.cross(fr, cima); di /= np.linalg.norm(di)
    ci = np.cross(di, fr)
    s = np.array(sol, float); s /= np.linalg.norm(s)
    fm, tt, tl, luz = dados or preparar()
    im = _render(a, fm, tt, tl, luz, olho, fr, di, ci, w * ss, h * ss, 1.0 if orto else math.tan(math.radians(campo / 2)), s,
                 float(orto), float(neb), np.zeros((1, 1, 1)) if bl is None else bl)
    im = Image.fromarray(np.clip(im, 0, 255).astype(np.uint8)).resize((w, h), Image.LANCZOS)
    im.save(caminho, quality=92)
    return im
