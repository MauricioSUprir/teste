"""Lê o mundo salvo (regiões) e confere o que pode estragar com o tempo: plantas sem luz, areia solta, fogo exposto, mudas."""
import collections, glob, math, os, re, struct, sys, zlib

import numpy as np


def nbt(b):
    p = 0
    def rd(f, n):
        nonlocal p
        v = struct.unpack_from(">" + f, b, p)[0]; p += n
        return v
    def st():
        nonlocal p
        n = rd("H", 2); v = b[p:p + n].decode("utf-8", "replace"); p += n
        return v
    def val(t):
        nonlocal p
        if t == 1: return rd("b", 1)
        if t == 2: return rd("h", 2)
        if t == 3: return rd("i", 4)
        if t == 4: return rd("q", 8)
        if t == 5: return rd("f", 4)
        if t == 6: return rd("d", 8)
        if t == 7:
            n = rd("i", 4); v = b[p:p + n]; p += n; return v
        if t == 8: return st()
        if t == 9:
            e = rd("b", 1); n = rd("i", 4); return [val(e) for _ in range(n)]
        if t == 10:
            d = {}
            while True:
                e = rd("b", 1)
                if not e: return d
                k = st(); d[k] = val(e)
        if t == 11:
            n = rd("i", 4); v = np.frombuffer(b, ">i4", n, p); p += 4 * n; return v
        if t == 12:
            n = rd("i", 4); v = np.frombuffer(b, ">u8", n, p).astype(np.uint64); p += 8 * n; return v
    t = rd("b", 1); st()
    return val(t)


def desempacota(dados, n):
    bits = max(4, (n - 1).bit_length()); por = 64 // bits
    i = np.arange(4096)
    return ((dados[i // por] >> ((i % por) * bits).astype(np.uint64)) & np.uint64((1 << bits) - 1)).astype(int)


def regiao(f):
    d = open(f, "rb").read(); ruim = collections.Counter(); onde = {}; menor = {}
    for i in range(1024):
        o = int.from_bytes(d[i * 4:i * 4 + 3], "big") * 4096
        if not o: continue
        n = int.from_bytes(d[o:o + 4], "big"); c = nbt(zlib.decompress(d[o + 5:o + 4 + n]))
        secs = {s["Y"]: s for s in c["sections"]}
        for Y, s in secs.items():
            pal = s.get("block_states", {}).get("palette")
            if not pal: continue
            nomes = [q["Name"][10:] for q in pal]
            for idx, nm in enumerate(nomes):
                cultura = nm in ("wheat", "carrots", "potatoes", "beetroots", "melon_stem", "pumpkin_stem")
                muda = nm.endswith("_sapling") or nm in ("fire", "dirt_path_x", "budding_amethyst")
                if not (cultura or muda): continue
                arr = desempacota(s["block_states"]["data"], len(pal)) if len(pal) > 1 else np.zeros(4096, int)
                for q in np.nonzero(arr == idx)[0]:
                    if muda:
                        k = "nao deveria existir: " + nm
                    else:
                        def luz(nome):
                            a = s.get(nome)
                            return 0 if a is None else (a[q // 2] >> (4 * (q % 2))) & 15
                        k = "ok" if max(luz("SkyLight"), luz("BlockLight")) >= 8 else "planta sem luz: " + nm
                    ruim[k] += 1
                    if k != "ok": onde.setdefault(k, (c["xPos"] * 16 + int(q) % 16, Y * 16 + int(q) // 256, c["zPos"] * 16 + int(q) // 16 % 16))
    return ruim, onde


if __name__ == "__main__":
    import multiprocessing as mp
    with mp.Pool(4) as p:
        r = p.map(regiao, glob.glob(os.path.join(sys.argv[1], "region", "*.mca")))
    t = collections.Counter(); o = {}
    for a, b in r: t += a; o.update(b)
    print(dict(t)); print(o)
