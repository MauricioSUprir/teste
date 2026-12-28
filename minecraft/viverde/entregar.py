"""Gera módulos .schem, mapas, plantas, coordenadas e listas a partir do mesmo mundo montado.  Uso: entregar.py PASTA_SAIDA"""
import collections
import csv
import json
import math
import os
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFont

import ambientes as am
import arena
import estoques
import montar
import nucleo as k
import previa3d as p3
import terreno as t
import trilhos
import uniao
import vila

FT = lambda n, b=True: ImageFont.truetype(f"/usr/share/fonts/truetype/dejavu/DejaVuSans{'-Bold' if b else ''}.ttf", n)
RGB = {"red": (200, 50, 45), "orange": (235, 130, 40), "yellow": (240, 200, 50), "lime": (120, 200, 50), "green": (70, 110, 40), "cyan": (30, 140, 150), "light_blue": (70, 170, 220), "blue": (60, 75, 190), "purple": (130, 60, 180), "pink": (235, 140, 170)}


def cores():
    out = np.zeros((len(k.paleta), 3), np.float32)
    for i, b in enumerate(k.paleta):
        try:
            a = np.asarray(p3.textura(b)[0], np.float32)
            a = a.reshape(-1, a.shape[-1])
            if a.max() <= 1.01:
                a = a * 255
            op = a[:, 3] > 60 if a.shape[1] > 3 else np.ones(len(a), bool)
            out[i] = a[op][:, :3].mean(0) if op.any() else 0
        except Exception:
            out[i] = (128, 128, 128)
    for i, b in enumerate(k.paleta):
        n = k.base(b)
        if n == "water": out[i] = (52, 95, 190)
        if n in ("grass_block", "short_grass", "tall_grass", "fern"): out[i] = (92, 142, 62)
        if n.endswith("_leaves") and n not in ("cherry_leaves",) and "azalea" not in n: out[i] = (58, 104, 40)
    return out


def rot(d, xy, s, f, cor="white"):
    x, y = xy
    q = d.textbbox((0, 0), s, font=f, align="center")
    x -= q[2] / 2; y -= q[3] / 2
    d.rectangle((x - 5, y - 2, x + q[2] + 5, y + q[3] + 5), fill=(15, 15, 18)); d.text((x, y), s, font=f, fill=cor, align="center")


def aerea(cor, ctx, pasta):
    g = k.g
    ar = np.array([k.base(b) in ("air", "light", "glass") for b in k.paleta])
    topo = np.zeros((k.NX, k.NZ), np.int32)
    for y in range(k.NY):
        topo[~ar[g[:, y]]] = y
    xs, zs = np.indices(topo.shape)
    im = cor[g[xs, topo, zs]]
    gx = topo - np.roll(topo, 1, 0) + topo - np.roll(topo, 1, 1)
    im = np.clip(im * np.clip(1 + .07 * gx, .6, 1.35)[..., None], 0, 255).astype(np.uint8).transpose(1, 0, 2)
    im = Image.fromarray(im).resize((k.NX * 2, k.NZ * 2), Image.NEAREST)
    im.save(os.path.join(pasta, "mapa_aereo_limpo.png"), optimize=True)
    d = ImageDraw.Draw(im); f = FT(24)
    import casas
    for n, (x, z, h) in t.TERRENOS.items():
        rot(d, (2 * x + 100, 2 * z + 14), n + ("" if n not in casas.ESTILO else "\n" + casas.ESTILO[n]), f, tuple(min(255, c + 60) for c in RGB[vila.CORES[n]]))
    for s, x, z in (("BASE DA UNIÃO", *t.UNIAO), ("ARENA PvP", *t.ARENA), ("LAGO", 512, 730), ("ITENS MÁGICOS", 470, 676), ("ILHA", 575, 668), ("PRAÇA CENTRAL\nestação no subsolo", 512, 905), ("RECEPÇÃO", 512, 985), ("PORTAL VIVERDE\n(entrada)", 512, 1050)):
        rot(d, (2 * x, 2 * z), s, FT(28), (255, 220, 120))
    im.convert("RGB").save(os.path.join(pasta, "plano_geral_aereo.jpg"), quality=88)


def plantas(cor, ctx, pasta):
    ar = np.array([k.base(b) in ("air", "light", "cave_air") for b in k.paleta])
    for nome, (x1, z1, x2, z2, nv) in ctx["plantas"].items():
        for i, (nn, y) in enumerate(nv):
            piso, alto = k.g[x1:x2 + 1, y, z1:z2 + 1], k.g[x1:x2 + 1, y + 1, z1:z2 + 1]
            cab = k.g[x1:x2 + 1, y + 2, z1:z2 + 1]
            a = cor[piso] * .55 + 60
            a = np.where(ar[alto][..., None], a, cor[alto]); par = ~ar[alto] & ~ar[cab]
            a = np.where(par[..., None], cor[alto] * .45, a)
            e = max(4, min(14, 1500 // (x2 - x1 + 1)))
            im = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8).transpose(1, 0, 2)).resize(((x2 - x1 + 1) * e, (z2 - z1 + 1) * e), Image.NEAREST)
            q = Image.new("RGB", (im.width, im.height + 60), (15, 15, 18)); q.paste(im, (0, 60)); d = ImageDraw.Draw(q)
            d.text((14, 12), f"{nome} - {nn} (piso y={y}; canto noroeste x={x1}, z={z1})", font=FT(24), fill="white")
            for tit, tema, (cx, cy, cz), area in am.salas:
                if abs(cy - 1 - y) <= 1 and x1 <= cx <= x2 and z1 <= cz <= z2:
                    rot(d, ((cx - x1) * e, (cz - z1) * e + 60), str(tit).replace("|", " ").split(": ")[-1], FT(max(11, int(e * 1.5))), (255, 230, 150))
            lim = "".join(c if c.isalnum() else "_" for c in f"{nome}_{i + 1}_{nn}")
            q.save(os.path.join(pasta, f"planta_{lim}.png"), optimize=True)


def metro(ctx, pasta):
    W, H = 2050, 1500
    im = Image.new("RGB", (W, H), (246, 247, 249)); d = ImageDraw.Draw(im)
    X = lambda x: 330 + (x - 280) * 1.75
    Z = lambda z: 130 + (z - 230) * 1.72
    d.text((60, 30), "METRÔ DA VIVERDE - mapa das linhas", font=FT(40), fill=(20, 30, 50))
    a, b, c, e = trilhos.ANEL
    d.rounded_rectangle((X(a), Z(b), X(c), Z(e)), 60, outline=(40, 80, 200), width=18)
    d.line((X(534), Z(262), X(534), Z(925)), fill=(90, 180, 40), width=18)
    d.line((X(534), Z(941), X(1010), Z(941), X(1010), Z(800), X(1104), Z(800)), fill=(205, 45, 40), width=18, joint="curve")
    f, f2 = FT(23), FT(18, False)
    for cod, q in trilhos.est.items():
        p = q["paradas"][0]; x, z = X(p[0]), Z(p[2])
        if cod == 11: x = X(534)
        r = 26 if cod in (11, 12, 13) else 18
        d.ellipse((x - r, z - r, x + r, z + r), fill="white", outline=(20, 25, 35), width=6)
        lado = -1 if p[0] < 310 else 1
        bb = d.textlength(q["nome"], font=f)
        tx, tz = (x + 32, z - 14)
        if p[0] < 310: tx = x - 32 - max(bb, d.textlength(f"x={p[0]} y={p[1]} z={p[2]}", font=f2))
        if cod == 11: tx, tz = x - bb - 40, z + 34
        if cod in (1, 2): tx, tz = x - bb / 2, z - 74
        if p[0] > 715 and cod < 11: tx, tz = x + 32, z - 14
        if cod == 13: tx, tz = x - bb / 2, z - 84
        d.text((tx, tz), q["nome"], font=f, fill=(20, 25, 35)); d.text((tx, tz + 27), f"x={p[0]} y={p[1]} z={p[2]}", font=f2, fill=(90, 95, 110))
    for xr in (392, 632):
        x, z = X(xr), Z(e); d.ellipse((x - 14, z - 14, x + 14, z + 14), fill=(200, 200, 205), outline=(110, 110, 120), width=4); d.text((x - 40, z - 48), "reservada", font=f2, fill=(110, 110, 120))
    for i, (s, q) in enumerate((("LINHA AZUL: volta da vila, dois sentidos (subterrânea)", (40, 80, 200)), ("LINHA VERDE: Central - fundo do lago - viaduto - Base da União", (90, 180, 40)), ("LINHA VERMELHA: Central - fundo do mar - Arena", (205, 45, 40)))):
        d.rectangle((1080, 200 + 50 * i, 1130, 218 + 50 * i), fill=q); d.text((1145, 194 + 50 * i), s, font=f, fill=(20, 25, 35))
    d.text((1080, 360), "A troca de linha é automática na Estação Central.\nEscolha o destino no painel: o carrinho aparece e para sozinho.", font=f2, fill=(60, 65, 80))
    im.save(os.path.join(pasta, "mapa_ferroviario.png"), optimize=True)


MODULOS = {
    "01_vila_viverde": lambda: (120, 44, 384, 905, 130, 1100), "02_megabase_guilherme": lambda: (374, 5, 434, 486, 90, 546),
    "03_base_da_uniao": lambda: (t.UNIAO[0] - 92, 58, t.UNIAO[1] - 92, t.UNIAO[0] + 92, 300, t.UNIAO[1] + 95), "04_arena_pvp": lambda: (t.ARENA[0] - 102, 66, t.ARENA[1] - 102, t.ARENA[0] + 102, 170, t.ARENA[1] + 102),
    "05_recepcao": lambda: (vila.RECEP[0] - 20, 60, vila.RECEP[1] - 14, vila.RECEP[0] + 20, 90, vila.RECEP[1] + 14), "06a_estacao_central": lambda: (458, 44, 910, 566, 75, 962),
    "06b_linha_azul": lambda: (284, 46, 544, 740, 56, 940), "06c_linha_verde": lambda: (524, 46, 246, 546, 100, 918), "06d_linha_vermelha": lambda: (526, 46, 786, 1122, 84, 950)}


def main():
    pasta = sys.argv[1]
    for q in ("modulos", "mapas", "plantas", "coordenadas"):
        os.makedirs(os.path.join(pasta, q), exist_ok=True)
    m, ctx = montar.montar(); print(estoques.fazer(ctx)); k.completar_nbts()
    J = lambda *a: os.path.join(pasta, *a)
    info = {}
    for n, c in MODULOS.items():
        x1, y1, z1, x2, y2, z2 = c()
        x2, z2 = min(x2, k.NX - 1), min(z2, k.NZ - 1); y2 = min(y2, k.NY - 1)
        k.salvar_schem(J("modulos", n + ".schem"), (x1, y1, z1, x2, y2, z2), (x1, y1, z1), n)
        info[n] = dict(canto=[x1, y1, z1], tamanho=[x2 - x1 + 1, y2 - y1 + 1, z2 - z1 + 1], mb=round(os.path.getsize(J("modulos", n + ".schem")) / 1e6, 2))
    json.dump(info, open(J("modulos", "posicoes.json"), "w"), indent=1)
    cor = cores()
    aerea(cor, ctx, J("mapas")); metro(ctx, J("mapas")); plantas(cor, ctx, J("plantas"))
    with open(J("coordenadas", "terrenos.csv"), "w", newline="") as f:
        w = csv.writer(f); w.writerow(["terreno", "cor", "x_inicial", "z_inicial", "x_final", "z_final", "altura_do_chao"])
        for n, q in ctx["terrenos"].items(): w.writerow([n, q["cor"], q["x1"], q["z1"], q["x2"], q["z2"], q["y"]])
    with open(J("coordenadas", "projetos_e_lugares.csv"), "w", newline="") as f:
        w = csv.writer(f); w.writerow(["lugar", "x", "y", "z"]); [w.writerow([n, *p]) for n, p in ctx["pontos"].items()]
    with open(J("coordenadas", "salas.csv"), "w", newline="") as f:
        w = csv.writer(f); w.writerow(["sala", "tema", "x", "y", "z", "area"]); [w.writerow([str(a).replace("|", " "), b, *c, d]) for a, b, c, d in am.salas]
    with open(J("coordenadas", "circuitos.csv"), "w", newline="") as f:
        w = csv.writer(f); w.writerow(["mecanismo", "posicao (x y z)", "comando (alavanca)", "entrada", "combustivel", "saida", "funcao_de_abrir"])
        for n, q in ctx["maq"]:
            v = lambda a: " ".join(map(str, q[a])) if a in q and isinstance(q[a], (list, tuple)) else ""
            w.writerow([n, v("canto"), " ".join(map(str, q["alav"][0])) if q.get("alav") else "", v("entrada"), v("combustivel"), v("saida"), q.get("abrir", "")])
    # materiais: tudo o que foi construído, sem o solo natural
    cont = np.bincount(k.g.ravel(), minlength=len(k.paleta)); tot = collections.Counter()
    for b, n in zip(k.paleta, cont):
        if k.base(b) not in ("air", "light", "structure_void", "bubble_column", "piston_head", "moving_piston"): tot[k.base(b)] += int(n)
    solo = {"stone", "dirt", "grass_block", "deepslate", "bedrock", "water", "sand", "sandstone", "andesite", "tuff", "gravel", "coarse_dirt", "granite", "diorite", "short_grass", "clay"}
    with open(J("coordenadas", "materiais.csv"), "w", newline="") as f:
        w = csv.writer(f); w.writerow(["bloco", "quantidade", "pilhas de 64", "tambem faz parte do terreno natural"])
        for b, n in tot.most_common(): w.writerow([b, n, math.ceil(n / 64), "sim" if b in solo else ""])
    json.dump(dict(blocos=sum(tot.values()), tipos=len(tot), salas=len(am.salas), maquinas=len(ctx["maq"]), pontos=ctx["pontos"]), open(J("coordenadas", "resumo.json"), "w"), ensure_ascii=False)


if __name__ == "__main__":
    main()
