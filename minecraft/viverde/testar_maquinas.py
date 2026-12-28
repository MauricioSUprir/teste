"""Monta cada máquina isolada num mundo vazio e confere num servidor Paper real.  Uso: testar_maquinas.py PAPER.jar [pasta]"""
import atexit, os, re, shutil, subprocess, sys, threading, time, queue

import nucleo as k, maquinas as mq, logica as lg

FLAT = ('{"biome":"minecraft:ocean","features":false,"lakes":false,"layers":[{"block":"minecraft:bedrock","height":1},'
        '{"block":"minecraft:deepslate","height":63},{"block":"minecraft:stone","height":41},{"block":"minecraft:sandstone","height":3},'
        '{"block":"minecraft:sand","height":1},{"block":"minecraft:water","height":18}],"structure_overrides":[]}')


class Servidor:
    def __init__(self, jar, pasta, mem="3G", porta=25565, extra=""):
        self.pasta = pasta
        os.makedirs(pasta, exist_ok=True)
        shutil.copy(jar, os.path.join(pasta, "paper.jar"))
        open(os.path.join(pasta, "eula.txt"), "w").write("eula=true\n")
        open(os.path.join(pasta, "server.properties"), "w").write(
            f"server-port={porta}\nlevel-type=minecraft\\:flat\ngenerator-settings={FLAT}\ngenerate-structures=false\nonline-mode=false\n"
            f"view-distance=4\nsimulation-distance=4\nspawn-monsters=false\nspawn-animals=false\npause-when-empty-seconds=0\nmax-tick-time=-1\n"
            f"enable-command-block=true\nspawn-protection=0\nwhite-list=false\nenforce-whitelist=false\ndifficulty=normal\n{extra}")
        self.p = subprocess.Popen([os.environ.get("JAVA", "java"), f"-Xmx{mem}", "-jar", "paper.jar", "nogui"], cwd=pasta, text=True,
                                  stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
        atexit.register(self.p.kill)
        self.q, self.linhas = queue.Queue(), []
        threading.Thread(target=self._ler, daemon=True).start()
        self.esperar(r"Done \(", 300)

    def _ler(self):
        for l in self.p.stdout:
            self.linhas.append(l.rstrip()); self.q.put(l)

    def esperar(self, pad, t=60):
        fim = time.time() + t
        while time.time() < fim:
            try:
                l = self.q.get(timeout=.3)
            except queue.Empty:
                if self.p.poll() is not None:
                    raise RuntimeError("servidor caiu: " + "\n".join(self.linhas[-15:]))
                continue
            if re.search(pad, l):
                return l
        raise TimeoutError(pad)

    def cmd(self, c):
        self.p.stdin.write(c + "\n"); self.p.stdin.flush()

    def sim(self, cond):
        self.cmd(f"execute {cond}"); self.cmd("time query gametime")      # a hora marca o fim da resposta
        r = False
        while True:
            l = self.esperar(r"Test passed|[Tt]he (?:game )?time is \d+|<--\[HERE\]", 60)
            if "HERE" in l:
                print("  comando recusado:", l.strip()[-160:])
            elif "passed" in l:
                r = True
            else:
                return r

    def agora(self):
        """Tempo de jogo em segundos (não depende de travadinhas do computador)."""
        self.cmd("time query gametime")
        return int(re.search(r"[Tt]he (?:game )?time is (\d+)", self.esperar(r"[Tt]he (?:game )?time is \d+", 60)).group(1)) / 20

    def carregar(self, x1, z1, x2, z2, t=120):
        for a in range(x1 // 16, x2 // 16 + 1, 16):
            for b in range(z1 // 16, z2 // 16 + 1, 16):
                self.cmd(f"forceload add {a * 16} {b * 16} {min(x2, a * 16 + 255)} {min(z2, b * 16 + 255)}")
        fim = time.time() + t
        pts = [(a, b) for a in range(x1, x2 + 1, 16) for b in range(z1, z2 + 1, 16)]
        while pts and time.time() < fim:
            cond = " ".join(f"if loaded {a} 64 {b}" for a, b in pts[:60])
            if self.sim(cond):
                pts = pts[60:]
            else:
                time.sleep(.5)
        if pts:
            raise TimeoutError("mapa não carregou")

    def parar(self):
        self.cmd("save-all flush"); time.sleep(3); self.cmd("stop"); self.p.wait(180)


def rodar(srv, testes):
    """Roda todos ao mesmo tempo: cada teste tem seu próprio relógio."""
    filas = [dict(t=t, i=0, ate=0.0, ok=True, notas=[]) for t in testes]
    while any(f["i"] < len(f["t"]["passos"]) for f in filas):
        agora = srv.agora()
        for f in filas:
            while f["i"] < len(f["t"]["passos"]) and agora >= f["ate"]:
                ps = f["t"]["passos"][f["i"]]; f["i"] += 1
                tipo = ps[0]
                if tipo == "espera":
                    f["ate"] = srv.agora() + ps[1]
                elif tipo == "cmd":
                    c, p = ps[1], ps[2]
                    if p:
                        c = c.replace("{centro}", f"{p[0] + .5} {p[1]} {p[2] + .5}").replace("{}", lg.pos(p))
                    srv.cmd(c)
                elif tipo == "cutucar":
                    srv.cmd(f"setblock {lg.pos(ps[1])} bedrock"); srv.cmd(f"setblock {lg.pos(ps[1])} {ps[2]}")
                elif tipo == "alavanca":
                    _, p, e, an, b = ps
                    srv.cmd(f"setblock {lg.pos(p)} air"); srv.cmd(f"setblock {lg.pos(p)} {e}")
                    srv.cmd(f"setblock {lg.pos(an)} bedrock"); srv.cmd(f"setblock {lg.pos(an)} {b}")
                else:
                    if tipo == "bloco":
                        cond = f"if block {lg.pos(ps[1])} minecraft:{ps[2]}"
                    elif tipo == "dados":
                        cond = f"if data block {lg.pos(ps[1])} {ps[2]}"
                    elif tipo == "sem_dados":
                        cond = f"unless data block {lg.pos(ps[1])} {ps[2]}"
                    elif tipo == "placar":
                        cond = f"if score {ps[1]} vv matches {ps[2]}"
                    elif tipo == "se":
                        cond = ps[1]
                    elif tipo == "entidade":
                        x, y, z = ps[2]
                        cond = f"if entity @e[type={ps[1]},x={x + .5},y={y},z={z + .5},distance=..{ps[3]}]"
                    r = srv.sim(cond); f["ok"] &= r; f["notas"].append((r, ps[-1]))
        time.sleep(.2)
    for f in filas:
        print(("PASSOU  " if f["ok"] else "FALHOU  ") + f["t"]["nome"] + ("" if f["ok"] else "  -> " + "; ".join(n for r, n in f["notas"] if not r)))
    return filas


def mundo_vazio(pasta, srv_pasta):
    dest = os.path.join(srv_pasta, "world")
    os.makedirs(os.path.join(dest, "region"), exist_ok=True)
    k.completar_nbts()
    k.salvar_mundo(os.path.join(dest, "region"))
    lg.f("assentar", k.assentar())
    lg.salvar(os.path.join(dest, "datapacks", "viverde"))


def main():
    jar, pasta = sys.argv[1], sys.argv[2]
    shutil.rmtree(pasta, ignore_errors=True)
    k.NX = k.NZ = 192
    y = 100
    pos = iter([(x, z) for z in range(12, 180, 22) for x in range(14, 180, 34)])
    Q = lambda: mq.Quadro(*(lambda p: (p[0], y, p[1]))(next(pos)), "east", "south")
    mq.fazenda_coluna(Q()); mq.fazenda_coluna(Q(), "bamboo", nome="Bambu")
    mq.fazenda_fruta(Q()); mq.fazenda_fruta(Q(), "melon", nome="Melancia")
    mq.fazenda_cacto(Q()); mq.superfornalha(Q()); mq.compostagem(Q())
    mq.fabricador(Q(), "wheat", "bread", (0, 1, 2), "Pão"); mq.fabricador(Q(), "iron_ingot", "iron_block", range(9), "Bloco de ferro")
    mq.pocoes(Q()); mq.geradores(Q()); mq.porta_4x4(Q(), "cofre")
    mq.reg(mq.rs.porta_secreta_biblioteca(Q())); mq.reg(mq.rs.cofre_com_senha(Q())); mq.reg(mq.rs.separador_de_itens(Q()))
    mq.reg(mq.rs.elevador_de_bolhas(Q(), 12)); mq.reg(mq.rs.elevador_de_bolhas(Q(), 12, True))
    k.conectar()
    mundo_vazio(None, pasta)
    srv = Servidor(jar, pasta, porta=25570)
    srv.carregar(0, 0, 191, 191)
    srv.cmd("scoreboard players set porta_cofre vv 0")
    srv.cmd("function viverde:assentar"); srv.cmd("tick rate 60"); time.sleep(1)
    rodar(srv, mq.roteiros)
    for l in srv.linhas:
        if re.search(r"ERROR|Exception|Failed|Couldn", l) and "we.jar" not in l:
            print(l[:220])
    srv.p.kill()


if __name__ == "__main__":
    main()
