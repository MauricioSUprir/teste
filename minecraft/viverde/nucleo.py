"""Grade de blocos do mundo ViverdeSRV, e gravação de regiões (.mca) e schematics (.schem).

x = leste (0..1407), z = sul (0..1215), y = altura real do jogo (0..319). Abaixo de y = 0 é só rocha.
"""
import gzip
import json
import math
import os
import random
import re
import struct
import zlib

import numpy as np
from scipy import ndimage

NX, NY, NZ = 1408, 320, 1216
YMIN, YMAX = 0, NY - 1
MAR = 62                     # superfície do mar e do lago
FUNDO_MAR = 44
DATA_VERSION = 4189          # 1.21.4: abre nessa versão e em todas as mais novas

AR = 0
paleta = ["minecraft:air"]
_ind = {"minecraft:air": 0}
g = np.zeros((NX, NY, NZ), np.uint16)
nbts = {}                    # (x, y, z) -> dados de baús, placas, funis...
rng = random.Random(2027)

DIRS = {"north": (0, -1), "south": (0, 1), "east": (1, 0), "west": (-1, 0)}
OPOSTO = {"north": "south", "south": "north", "east": "west", "west": "east"}


def B(nome):
    if isinstance(nome, (int, np.integer)):
        return int(nome)
    i = _ind.get(nome)
    if i is not None:
        return i
    cheio_ = nome if nome.startswith("minecraft:") else "minecraft:" + nome
    if cheio_ not in _ind:
        _ind[cheio_] = len(paleta)
        paleta.append(cheio_)
    _ind[nome] = _ind[cheio_]
    return _ind[nome]


def base(nome):
    return nome.split("[")[0].replace("minecraft:", "")


def dentro(x, y, z):
    return 0 <= x < NX and 0 <= z < NZ and 0 <= y < NY


def put(x, y, z, b, nbt=None):
    if 0 <= x < NX and 0 <= z < NZ and 0 <= y < NY:
        g[x, y, z] = B(b)
        if (x, y, z) in nbts:
            del nbts[(x, y, z)]
        if nbt:
            nbts[(x, y, z)] = nbt


def get(x, y, z):
    return paleta[g[x, y, z]] if dentro(x, y, z) else "minecraft:bedrock"


def livre(x, y, z):
    return dentro(x, y, z) and g[x, y, z] == AR


def _tirar_nbt(x1, y1, z1, x2, y2, z2):
    if (x2 - x1 + 1) * (y2 - y1 + 1) * (z2 - z1 + 1) < len(nbts):
        for x in range(x1, x2 + 1):
            for y in range(y1, y2 + 1):
                for z in range(z1, z2 + 1):
                    nbts.pop((x, y, z), None)
    else:
        for p in [p for p in nbts if x1 <= p[0] <= x2 and y1 <= p[1] <= y2 and z1 <= p[2] <= z2]:
            del nbts[p]


def box(x1, y1, z1, x2, y2, z2, b):
    x1, x2 = sorted((x1, x2)); y1, y2 = sorted((y1, y2)); z1, z2 = sorted((z1, z2))
    x1, z1, y1 = max(x1, 0), max(z1, 0), max(y1, 0)
    x2, z2, y2 = min(x2, NX - 1), min(z2, NZ - 1), min(y2, YMAX)
    if x1 > x2 or y1 > y2 or z1 > z2:
        return
    g[x1:x2 + 1, y1:y2 + 1, z1:z2 + 1] = B(b)
    if nbts:
        _tirar_nbt(x1, y1, z1, x2, y2, z2)


def ruido(escala, semente, oitavas=3):
    """Ruído suave de 0 a 1 no mapa inteiro."""
    r = np.random.default_rng(semente)
    out, amp, soma = np.zeros((NX, NZ), np.float32), 1.0, 0.0
    for _ in range(oitavas):
        a = ndimage.zoom(r.random((int(NX / escala) + 4, int(NZ / escala) + 4)).astype(np.float32), escala, order=3)
        out += amp * a[:NX, :NZ]
        soma += amp
        amp *= 0.5
        escala = max(2.0, escala / 2)
    out /= soma
    return np.clip((out - out.mean()) / (out.std() * 5) + 0.5, 0, 1)


def suave(t):
    t = np.clip(t, 0, 1)
    return t * t * (3 - 2 * t)


# ------------------------------------------------------------------ dados de blocos
def _texto(linhas):
    return [json.dumps({"text": t}, ensure_ascii=False) for t in (list(linhas) + [""] * 4)[:4]]


def nbt_placa(linhas, cor="white", brilho=True, encerada=True):
    lado = {"messages": _texto(linhas), "color": cor, "has_glowing_text": brilho}
    return {"Id": "minecraft:sign", "front_text": lado,
            "back_text": {"messages": _texto([]), "color": "black", "has_glowing_text": False}, "is_waxed": encerada}


def placa(x, y, z, facing, linhas, madeira="dark_oak", cor="white", brilho=True, encerada=True):
    put(x, y, z, f"{madeira}_wall_sign[facing={facing},waterlogged=false]", nbt_placa(linhas, cor, brilho, encerada))


def snbt(t):
    """Leitor mínimo de SNBT -> dict/list/str/números."""
    i = 0

    def val():
        nonlocal i
        c = t[i]
        if c == "{":
            i += 1; d = {}
            while t[i] != "}":
                if t[i] == ",":
                    i += 1
                m = re.compile(r'"([^"]*)"|([\w.+-]+)').match(t, i)
                i = m.end() + 1
                d[m.group(1) or m.group(2)] = val()
            i += 1
            return d
        if c == "[":
            i += 1; l = []
            while t[i] != "]":
                if t[i] == ",":
                    i += 1
                l.append(val())
            i += 1
            return l
        m = re.compile(r'"([^"]*)"|([\w:.+-]+)').match(t, i)
        i = m.end()
        if m.group(1) is not None:
            return m.group(1)
        s = m.group(2)
        if re.fullmatch(r"-?\d+b", s):
            return Byte(int(s[:-1]))
        return int(s) if re.fullmatch(r"-?\d+", s) else s
    return val()


# ------------------------------------------------------------------ acabamento
NAO_CHEIO = ("air", "void", "water", "pane", "bars", "fence", "wall", "stairs", "slab", "lantern", "carpet", "door",
             "sign", "torch", "rod", "bed", "chest", "flower", "grass", "fern", "bush", "lily", "pot", "potted", "chain",
             "button", "lever", "poppy", "tulip", "daisy", "orchid", "bluet", "allium", "dandelion", "peony", "rose",
             "lilac", "cane", "kelp", "seagrass", "pickle", "candle", "stand", "table", "anvil", "cauldron", "campfire",
             "sapling", "petals", "azalea", "leaves", "lectern", "hopper", "bell", "grindstone", "stonecutter", "plate",
             "path", "ladder", "coral", "dripleaf", "bamboo", "conduit", "skull", "head", "cake", "comparator", "repeater",
             "wire", "rail", "piston", "wheat", "carrots", "potatoes", "beetroots", "stem", "cactus", "cornflower", "banner",
             "farmland", "detector", "wart", "bubble", "cluster", "honey", "slime", "tripwire", "sensor", "vault")


def cheio(nome):
    b = base(nome)
    if b in ("grass_block", "crafting_table", "smithing_table", "cartography_table", "fletching_table", "bedrock", "sea_lantern",
             "jack_o_lantern", "hay_block", "bamboo_block", "bamboo_planks", "stripped_bamboo_block"):
        return True
    return not any(s in b for s in NAO_CHEIO)


def conectar():
    """Conexões de vidros, grades, cercas e muros."""
    b = [base(p) for p in paleta]
    n = len(b)
    ch = np.array([cheio(p) for p in paleta])
    vid = np.array(["pane" in x or x == "iron_bars" for x in b])
    cer = np.array([x.endswith("_fence") for x in b])
    mur = np.array([x.endswith("_wall") for x in b])
    port = np.array([x.endswith("_fence_gate") for x in b])
    alvo = np.array(["[" not in p for p in paleta]) & (vid | cer | mur)
    pts = [np.argwhere(alvo[g[x:x + 64]]) + (x, 0, 0) for x in range(0, NX, 64)]
    pts = np.concatenate(pts)
    x, y, z = pts.T
    ids = g[x, y, z].copy()
    viz = {l: g[np.clip(x + dx, 0, NX - 1), y, np.clip(z + dz, 0, NZ - 1)].copy() for l, (dx, dz) in DIRS.items()}
    cima = g[x, np.clip(y + 1, 0, YMAX), z].copy()
    novo = ids.copy()
    for i in np.unique(ids):
        s = ids == i
        regra = ch | vid | mur if vid[i] else ch | cer | port if cer[i] else ch | mur | vid | port
        cod = sum(regra[viz[l][s]].astype(int) << q for q, l in enumerate(DIRS))
        if mur[i]:
            cod = cod | ((cima[s] != AR).astype(int) << 4)
        r = np.zeros(len(cod), np.uint16)
        for c in np.unique(cod):
            lig = {l: bool(c >> q & 1) for q, l in enumerate(DIRS)}
            if mur[i]:
                a = [lig[l] for l in ("north", "south", "east", "west")]
                reta = a in ([True, True, False, False], [False, False, True, True])
                est = ",".join(f"{l}={'low' if v else 'none'}" for l, v in lig.items())
                est += f",up={'false' if reta and not c >> 4 & 1 else 'true'},waterlogged=false"
            else:
                est = ",".join(f"{l}={str(v).lower()}" for l, v in lig.items()) + ",waterlogged=false"
            r[cod == c] = B(f"{paleta[i]}[{est}]")
        novo[s] = r
    g[x, y, z] = novo
    fios()
    bolhas()


def fios():
    """Forma dos fios de redstone gravados sem estado: mesma regra do jogo."""
    nomes = [i for i, p in enumerate(paleta) if p == "minecraft:redstone_wire"]
    if not nomes:
        return
    liga = ("redstone_torch", "redstone_wall_torch", "lever", "redstone_block", "target", "comparator", "daylight_detector",
            "lectern", "tripwire_hook", "trapped_chest", "sculk_sensor")
    pts = [tuple(int(v) for v in q) for i in nomes for q in np.argwhere(g == i)]
    novo = {}
    for x, y, z in pts:
        est = {}
        teto = cheio(get(x, y + 1, z)) and "glass" not in get(x, y + 1, z)
        for f, (dx, dz) in DIRS.items():
            v = get(x + dx, y, z + dz)
            b = base(v)
            if not teto and base(get(x + dx, y + 1, z + dz)) == "redstone_wire" and (cheio(v) or "slab" in v or "hopper" in b):
                est[f] = "up"
            elif b == "redstone_wire" or b in liga or b.endswith("_button") or b.endswith("_plate"):
                est[f] = "side"
            elif b == "repeater" and f"facing={f}" in v or b == "repeater" and f"facing={OPOSTO[f]}" in v:
                est[f] = "side"
            elif b == "observer" and f"facing={f}" in v:
                est[f] = "side"
            elif not cheio(v) and base(get(x + dx, y - 1, z + dz)) == "redstone_wire":
                est[f] = "side"
        ns, lo = est.get("north") or est.get("south"), est.get("east") or est.get("west")
        if not ns and not lo:
            est = {f: "side" for f in DIRS}
        elif not lo:
            est.setdefault("north", "side"); est.setdefault("south", "side")
        elif not ns:
            est.setdefault("east", "side"); est.setdefault("west", "side")
        novo[(x, y, z)] = "redstone_wire[" + ",".join(f"{f}={est.get(f, 'none')}" for f in DIRS) + ",power=0]"
    for p, b in novo.items():
        g[p] = B(b)


def bolhas():
    """Água parada sobre areia das almas sobe; sobre magma desce."""
    agua = B("water")
    for nome, arr in (("soul_sand", "false"), ("magma_block", "true")):
        for x, y, z in np.argwhere(g == B(nome)):
            y += 1
            while y < NY and g[x, y, z] == agua:
                g[x, y, z] = B(f"bubble_column[drag={arr}]")
                y += 1


def assentar():
    """Comandos que dão o primeiro empurrão nos circuitos (fios nascem gravados sem energia)."""
    tab = [i for i, p in enumerate(paleta) if base(p) == "redstone_wire"]
    pts = [tuple(int(v) for v in q) for i in tab for q in np.argwhere(g == i)]
    return [f"setblock {x} {y} {z} air" for x, y, z in pts] + [f"setblock {x} {y} {z} {get(x, y, z)}" for x, y, z in pts]


def grama_coberta():
    tab = np.array([cheio(p) or base(p) == "water" for p in paleta])
    gr = np.zeros(len(paleta), bool)
    for i, p in enumerate(paleta):
        gr[i] = base(p) in ("grass_block", "podzol", "dirt_path")
    t = B("dirt")
    for x in range(0, NX, 64):
        s = g[x:x + 64]
        s[:, :-1][gr[s[:, :-1]] & tab[s[:, 1:]]] = t


# ------------------------------------------------------------------ NBT
class Byte(int):
    pass


class Curto(int):
    pass


class Longo(int):
    pass


def _s(t):
    b = t.encode("utf-8")
    return struct.pack(">H", len(b)) + b


def _valor(v):
    if isinstance(v, (bool, Byte)):
        return 1, struct.pack(">b", v)
    if isinstance(v, Curto):
        return 2, struct.pack(">H", v & 0xFFFF)
    if isinstance(v, Longo):
        return 4, struct.pack(">q", v)
    if isinstance(v, int):
        return 3, struct.pack(">i", v)
    if isinstance(v, float):
        return 6, struct.pack(">d", v)
    if isinstance(v, str):
        return 8, _s(v)
    if isinstance(v, (bytes, bytearray)):
        return 7, struct.pack(">i", len(v)) + bytes(v)
    if isinstance(v, np.ndarray):
        if v.dtype == np.uint64:
            return 12, struct.pack(">i", len(v)) + v.astype(">u8").tobytes()
        return 11, struct.pack(">i", len(v)) + v.astype(">i4").tobytes()
    if isinstance(v, dict):
        out = []
        for k, x in v.items():
            t, p = _valor(x)
            out.append(bytes([t]) + _s(k) + p)
        return 10, b"".join(out) + b"\0"
    if isinstance(v, (list, tuple)):
        if not v:
            return 9, b"\0" + struct.pack(">i", 0)
        ps = [_valor(x) for x in v]
        return 9, bytes([ps[0][0]]) + struct.pack(">i", len(ps)) + b"".join(p for _, p in ps)
    raise TypeError(type(v))


def snbt_texto(v):
    """Python -> SNBT, para usar dentro de comandos."""
    if isinstance(v, Byte):
        return f"{int(v)}b"
    if isinstance(v, bool):
        return "1b" if v else "0b"
    if isinstance(v, (int, float)):
        return str(v)
    if isinstance(v, str):
        return "'" + v.replace("\\", "\\\\").replace("'", "\\'") + "'"
    if isinstance(v, dict):
        return "{" + ",".join(f'"{a}":{snbt_texto(b)}' for a, b in v.items()) + "}"
    return "[" + ",".join(snbt_texto(x) for x in v) + "]"


def _estado(nome):
    d = {"Name": nome.split("[")[0]}
    if "[" in nome:
        d["Properties"] = dict(q.split("=") for q in nome.split("[")[1][:-1].split(","))
    return d


# ------------------------------------------------------------------ mundo (.mca)
def _secao(a):
    """a: 4096 ids na ordem y, z, x."""
    us, inv = np.unique(a, return_inverse=True)
    if len(us) == 1:
        return {"palette": [_estado(paleta[us[0]])]}
    bits = max(4, int(len(us) - 1).bit_length())
    por = 64 // bits
    inv = inv.ravel().astype(np.uint64)
    n = -(-4096 // por)
    v = np.zeros(n * por, np.uint64)
    v[:4096] = inv
    v = v.reshape(n, por)
    out = np.zeros(n, np.uint64)
    for i in range(por):
        out |= v[:, i] << np.uint64(i * bits)
    return {"palette": [_estado(paleta[u]) for u in us], "data": out}


def _chunk(cx, cz, bes, bioma):
    secs = []
    for sy in range(-4, 20):
        if sy < 0:
            bs = {"palette": [{"Name": "minecraft:deepslate", "Properties": {"axis": "y"}}]}
            if sy == -4:
                a = np.full(4096, B("deepslate[axis=y]"), np.uint16); a[:256] = B("bedrock")
                bs = _secao(a)
        else:
            a = g[cx * 16:cx * 16 + 16, sy * 16:sy * 16 + 16, cz * 16:cz * 16 + 16].transpose(1, 2, 0).ravel()
            bs = _secao(a)
        secs.append({"Y": Byte(sy), "block_states": bs, "biomes": {"palette": [bioma]}})
    lista = []
    for (x, y, z), d in bes:
        d = {("id" if a == "Id" else a): b for a, b in d.items()}
        lista.append({"x": x, "y": y, "z": z, "keepPacked": Byte(0), **d})
    return {"DataVersion": DATA_VERSION, "xPos": cx, "zPos": cz, "yPos": -4, "Status": "minecraft:full",
            "LastUpdate": Longo(0), "InhabitedTime": Longo(0), "sections": secs, "block_entities": lista,
            "Heightmaps": {}, "block_ticks": [], "fluid_ticks": [], "PostProcessing": [],
            "structures": {"References": {}, "starts": {}}}


ID_BE = {"chest": "chest", "trapped_chest": "trapped_chest", "barrel": "barrel", "hopper": "hopper", "furnace": "furnace",
         "blast_furnace": "blast_furnace", "smoker": "smoker", "dispenser": "dispenser", "dropper": "dropper",
         "brewing_stand": "brewing_stand", "lectern": "lectern", "comparator": "comparator", "ender_chest": "ender_chest",
         "enchanting_table": "enchanting_table", "campfire": "campfire", "soul_campfire": "campfire", "beacon": "beacon",
         "bell": "bell", "jukebox": "jukebox", "daylight_detector": "daylight_detector", "crafter": "crafter",
         "calibrated_sculk_sensor": "calibrated_sculk_sensor", "sculk_sensor": "sculk_sensor",
         "chiseled_bookshelf": "chiseled_bookshelf", "decorated_pot": "decorated_pot", "beehive": "beehive"}


def completar_nbts():
    """Todo bloco com inventário precisa do seu registro, mesmo vazio."""
    tab = np.zeros(len(paleta), bool)
    for i, p in enumerate(paleta):
        b = base(p)
        tab[i] = b in ID_BE or b.endswith("_bed") or b.endswith("_sign") or "shulker_box" in b or b.endswith("_banner")
    for x in range(0, NX, 64):
        for q in np.argwhere(tab[g[x:x + 64]]) + (x, 0, 0):
            p = tuple(int(v) for v in q)
            b = base(get(*p))
            i = ID_BE.get(b) or ("bed" if b.endswith("_bed") else "sign" if b.endswith("_sign") else
                                 "shulker_box" if "shulker" in b else "banner")
            nbts.setdefault(p, {})
            if "Id" not in nbts[p]:
                nbts[p] = {"Id": "minecraft:" + i, **nbts[p]}
    for p in [p for p in nbts if not tab[g[p]]]:
        del nbts[p]


def _regiao(args):
    pasta, rx, rz, bes = args
    dados, tabela, tempos = [], bytearray(4096), bytearray(4096)
    setor = 2
    for cz in range(rz * 32, min(rz * 32 + 32, NZ // 16)):
        for cx in range(rx * 32, min(rx * 32 + 32, NX // 16)):
            nbt = _chunk(cx, cz, bes.get((cx, cz), ()), "minecraft:plains")
            c = zlib.compress(b"\x0a\0\0" + _valor(nbt)[1], 5)
            c = struct.pack(">IB", len(c) + 1, 2) + c
            n = -(-len(c) // 4096)
            i = 4 * ((cx & 31) + (cz & 31) * 32)
            tabela[i:i + 4] = struct.pack(">I", setor << 8 | n)
            dados.append(c.ljust(n * 4096, b"\0"))
            setor += n
    with open(os.path.join(pasta, f"r.{rx}.{rz}.mca"), "wb") as f:
        f.write(bytes(tabela)); f.write(bytes(tempos)); f.write(b"".join(dados))


def salvar_mundo(pasta):
    import multiprocessing as mp
    os.makedirs(pasta, exist_ok=True)
    por = {}
    for p, d in nbts.items():
        por.setdefault((p[0] // 16, p[2] // 16), []).append((p, d))
    tarefas = []
    for rx in range(-(-NX // 512)):
        for rz in range(-(-NZ // 512)):
            tarefas.append((pasta, rx, rz, {c: v for c, v in por.items() if c[0] // 32 == rx and c[1] // 32 == rz}))
    with mp.get_context("fork").Pool(4) as pool:
        pool.map(_regiao, tarefas, chunksize=1)


# ------------------------------------------------------------------ .schem
def salvar_schem(caminho, caixa, origem, nome):
    """Sponge v2. `origem` é o ponto comum onde a pessoa fica para colar qualquer módulo."""
    x1, y1, z1, x2, y2, z2 = caixa
    corte = g[x1:x2 + 1, y1:y2 + 1, z1:z2 + 1].transpose(1, 2, 0)
    us = np.unique(corte)
    tab = np.zeros(len(paleta), np.uint16); tab[us] = np.arange(len(us))
    inv = tab[corte].ravel()
    dois = inv >= 128
    pos = np.cumsum(1 + dois) - (1 + dois)
    arr = np.zeros(int((1 + dois).sum()), np.uint8)
    arr[pos] = np.where(dois, (inv & 127) | 128, inv)
    arr[pos[dois] + 1] = inv[dois] >> 7
    be = [{"Pos": np.array([x - x1, y - y1, z - z1]), **d} for (x, y, z), d in nbts.items()
          if x1 <= x <= x2 and y1 <= y <= y2 and z1 <= z <= z2]
    off = (x1 - origem[0], y1 - origem[1], z1 - origem[2])
    raiz = {"Version": 2, "DataVersion": DATA_VERSION,
            "Metadata": {"Name": nome, "WEOffsetX": off[0], "WEOffsetY": off[1], "WEOffsetZ": off[2]},
            "Width": Curto(x2 - x1 + 1), "Height": Curto(y2 - y1 + 1), "Length": Curto(z2 - z1 + 1),
            "Offset": np.array((0, 0, 0)), "PaletteMax": len(us), "Palette": {paleta[u]: i for i, u in enumerate(us)},
            "BlockData": arr.tobytes(), "BlockEntities": be}
    with gzip.GzipFile(caminho, "wb", 6, mtime=0) as f:
        f.write(b"\x0a" + _s("Schematic") + _valor(raiz)[1])


def estrutura(x1, y1, z1, x2, y2, z2):
    """Bytes de um .nbt de estrutura do jogo (até 48 por lado), com o ar incluído."""
    corte = g[x1:x2 + 1, y1:y2 + 1, z1:z2 + 1]
    us, inv = np.unique(corte, return_inverse=True)
    inv = inv.reshape(corte.shape)
    blocos = []
    for (a, b, c), i in np.ndenumerate(inv):
        d = {"pos": [a, b, c], "state": int(i)}
        n = nbts.get((x1 + a, y1 + b, z1 + c))
        if n:
            d["nbt"] = {("id" if q == "Id" else q): v for q, v in n.items()}
        blocos.append(d)
    raiz = {"DataVersion": DATA_VERSION, "size": [x2 - x1 + 1, y2 - y1 + 1, z2 - z1 + 1], "palette": [_estado(paleta[u]) for u in us],
            "blocks": blocos, "entities": []}
    return gzip.compress(b"\x0a\0\0" + _valor(raiz)[1], 6, mtime=0)
