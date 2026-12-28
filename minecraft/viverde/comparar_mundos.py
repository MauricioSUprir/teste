"""Compara dois mundos (antes e depois da conversão): blocos, baús e máquinas, criaturas.  Uso: comparar_mundos.py ANTES DEPOIS"""
import collections, glob, json, multiprocessing as mp, os, sys, zlib
import numpy as np
from conferir import nbt, desempacota


def raiz(w):
    n = os.path.join(w, "dimensions/minecraft/overworld")
    return n if os.path.isdir(n) else w


def chunks(f):
    d = open(f, "rb").read()
    for i in range(1024):
        o = int.from_bytes(d[i * 4:i * 4 + 3], "big") * 4096
        if o:
            n = int.from_bytes(d[o:o + 4], "big"); yield i, nbt(zlib.decompress(d[o + 5:o + 4 + n]))


def limpo(v):
    if isinstance(v, dict): return {a: limpo(b) for a, b in sorted(v.items())}
    if isinstance(v, list): return [limpo(q) for q in v]
    if isinstance(v, np.ndarray): return v.tolist()
    return v.decode("latin1") if isinstance(v, bytes) else v


def blocos(c):
    r = {}
    for s in c["sections"]:
        b = s.get("block_states")
        if not b: continue
        nomes = np.array([(q.get("Name") or q["id"]) + json.dumps(q.get("Properties") or q.get("properties") or {}, sort_keys=True) for q in b["palette"]], object)
        r[s["Y"]] = nomes[desempacota(b["data"], len(nomes))] if len(nomes) > 1 else np.full(4096, nomes[0], object)
    return r


def par(a):
    f, g = a; dif = collections.Counter(); ex = {}; tot = collections.Counter()
    A, B = dict(chunks(f)), dict(chunks(g))
    if A.keys() != B.keys(): dif["pedaços faltando"] += len(A.keys() ^ B.keys())
    for i in A.keys() & B.keys():
        x, y = A[i], B[i]
        if "sections" in x:
            p, q = blocos(x), blocos(y)
            for Y in p.keys() | q.keys():
                tot["blocos"] += 4096
                if Y not in p or Y not in q:
                    if set((p.get(Y) if Y in p else q[Y]).tolist()) != {"minecraft:air{}"}: dif["seção faltando"] += 1
                    continue
                m = p[Y] != q[Y]
                for u, v in zip(p[Y][m], q[Y][m]): dif[f"{u} -> {v}"] += 1
            e, h = ({(t["x"], t["y"], t["z"]): limpo(t) for t in w.get("block_entities", [])} for w in (x, y))
            tot["baús, máquinas e placas"] += len(e); tot["pilhas de itens"] += sum(len(t.get("Items", [])) for t in e.values())
            if e.keys() != h.keys(): dif["bloco com dados faltando/sobrando"] += len(e.keys() ^ h.keys())
            for k in e.keys() & h.keys():
                its = lambda t: sorted((s.get("Slot", 0), s["id"], s.get("count")) for s in t.get("Items", []))
                if its(e[k]) != its(h[k]): dif["inventário diferente: " + e[k]["id"]] += 1
                for c in e[k].keys() | h[k].keys():
                    if e[k].get(c) != h[k].get(c): dif[f"dado {e[k]['id']}.{c}"] += 1; ex.setdefault(f"{e[k]['id']}.{c}", (str(e[k].get(c))[:260], str(h[k].get(c))[:260]))
        else:
            tot["criaturas e suportes"] += len(x.get("Entities", []))
            if collections.Counter(t["id"] for t in x.get("Entities", [])) != collections.Counter(t["id"] for t in y.get("Entities", [])): dif["criaturas diferentes"] += 1
    return dif, ex, tot


if __name__ == "__main__":
    a, b = map(raiz, sys.argv[1:3])
    fs = [(f, f.replace(a, b, 1)) for q in ("region", "entities") for f in glob.glob(os.path.join(a, q, "*.mca"))]
    D, X, T = collections.Counter(), {}, collections.Counter()
    with mp.Pool(4) as p:
        for d, x, t in p.imap_unordered(par, fs): D += d; X.update(x); T += t
    print("conferidos:", dict(T)); print("diferenças:", dict(D.most_common(40)) or "nenhuma")
    for k, v in X.items(): print(" ", k, v)
