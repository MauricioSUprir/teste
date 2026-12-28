"""Converte um mundo pronto (1.21.4) para o Minecraft 26.4.1: pacote de dados no formato 129 e todas as regiões pelo conversor oficial da Mojang.
Uso: JAVA=java25 converter_26.py SERVIDOR_MOJANG_26.4.1.jar PASTA_DO_MUNDO PASTA_DE_SAIDA(nova) [porta]"""
import json, os, re, shutil, subprocess, sys, time

PREDICADO = {"type": "minecraft:any_of", "terms": [
    {"type": "minecraft:entity_properties", "entity": "this", "predicate": {"minecraft:flags": {"is_sneaking": True}}},
    {"type": "minecraft:entity_properties", "entity": "this", "predicate": {"minecraft:type_specific/player": {"input": {"sneak": True}}}}]}
jar, mundo, saida = sys.argv[1:4]
porta = sys.argv[4] if len(sys.argv) > 4 else "25634"
os.makedirs(saida); w = os.path.join(saida, "world"); shutil.copytree(mundo, w)
dp = os.path.join(w, "datapacks/viverde")
json.dump(PREDICADO, open(os.path.join(dp, "data/viverde/predicate/agachado.json"), "w"))
json.dump({"pack": {"description": "ViverdeSRV - mecanismos do mundo", "min_format": 129, "max_format": 129}}, open(os.path.join(dp, "pack.mcmeta"), "w"))
# mudanças que não dão erro no console: corrente renomeada e itens escritos no formato antigo dentro de setblock
f = os.path.join(dp, "data/viverde/tags/block/atravessa.json"); t = json.load(open(f))
t["values"] += [{"id": "minecraft:iron_chain", "required": False}]; json.dump(t, open(f, "w"))
f = os.path.join(dp, "data/viverde/function/magia/repor.mcfunction")
if not os.path.exists(f): f = next(os.path.join(r, "repor.mcfunction") for r, _, q in os.walk(dp) if "repor.mcfunction" in q)
t = open(f).read(); n = t.count("'{\"text\"")
t = re.sub(r"'(\{\"text\"[^']*\})'", r"\1", t); t = re.sub(r'\{"levels":(\{[^}]*\})\}', r"\1", t)
assert n >= 20 and "'{" not in t and "levels" not in t, n
open(f, "w").write(t)
open(os.path.join(saida, "eula.txt"), "w").write("eula=true\n")
open(os.path.join(saida, "server.properties"), "w").write(f"server-port={porta}\nonline-mode=false\nmax-tick-time=-1\ndifficulty=normal\n")
p = subprocess.Popen([os.environ.get("JAVA", "java"), "-Xmx4G", "-jar", jar, "nogui", "--forceUpgrade"], cwd=saida, text=True, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
fim = False
for l in p.stdout:
    if any(q in l for q in ("ERROR", "Exception", "Failed", "optimization finished", "Done (")): print(l.rstrip()[:240], flush=True)
    if "Done (" in l:
        fim = True; p.stdin.write("stop\n"); p.stdin.flush()
p.wait()
for q in ("session.lock", "level.dat_old"):
    if os.path.exists(os.path.join(w, q)): os.remove(os.path.join(w, q))
print("convertido" if fim else "FALHOU"); sys.exit(not fim)
