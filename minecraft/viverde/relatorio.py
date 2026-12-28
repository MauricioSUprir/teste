"""Monta o PDF e o TXT de conferência a partir dos dados gerados.  Uso: relatorio.py PASTA_SAIDA"""
import base64
import collections
import csv
import glob
import html
import io
import json
import os
import re
import subprocess
import sys

from PIL import Image

P = sys.argv[1]
L = lambda n: list(csv.reader(open(os.path.join(P, "coordenadas", n))))
E = html.escape


def img(f, leg, w=1500):
    im = Image.open(os.path.join(P, f)).convert("RGB"); im.thumbnail((w, w)); b = io.BytesIO(); im.save(b, "JPEG", quality=80)
    return f'<figure><img src="data:image/jpeg;base64,{base64.b64encode(b.getvalue()).decode()}"><figcaption>{E(leg)}</figcaption></figure>'


def tab(linhas):
    c, *r = linhas
    return "<table><tr>" + "".join(f"<th>{E(str(q))}</th>" for q in c) + "</tr>" + "".join("<tr>" + "".join(f"<td>{E(str(q))}</td>" for q in l) + "</tr>" for l in r) + "</table>"


PEDIDOS = [["Pedido", "Situação", "O que foi feito"],
    ["Um mundo com vila, 10 terrenos, União, arena, trilhos e recepção", "Feito", "Mundo novo completo, com lago no centro e montanhas em volta"],
    ["Sem estradas, terrenos bem maiores, sem números", "Feito", "Só trilhas de pedestre; 10 terrenos de 100 x 100, com nomes de árvores"],
    ["Tudo maior", "Feito", "Ilha principal de cerca de 960 x 1150 blocos e uma ilha separada para a arena"],
    ["Nada de restos no mapa nem árvore crescendo", "Feito e verificado", "Sem mudas, sem estruturas do jogo; 42 lugares visitados com crescimento 10 vezes mais rápido e nenhum item no chão, fora um bambu dentro da própria fazenda de bambu"],
    ["União na montanha em frente à entrada, sem atingir terreno", "Feito", "Centro em x 512, z 225, ao norte, alinhada com o portal"],
    ["Casa do Guilherme", "Feito", "Casa moderna igual à foto enviada, com piscina, pergolado com carro e jardim. Dois andares mobiliados; a base secreta fica escondida atrás da estante da sala"],
    ["Base secreta embaixo da casa, igual à imagem", "Feito e testado", "Catedral subterrânea com livro no atril, senha, portão 4x4, tesouro, fazendas e trilhos"],
    ["5 itens mágicos num baú, em plataforma 3x3 no lago", "Feito e testado", "Mjölnir, Tesseract, Manopla, Olho de Agamotto e Força da Fênix: segurar e agachar"],
    ["Casas de todos, básicas, sem entrada secreta, estilos diferentes", "Feito", "9 casas: japonesa, chalé alpino, castelo gótico, casa na árvore, medieval, toscana, tropical, colonial e toca encantada"],
    ["Redstone avançada que funcione", "Feito e testado", "35 máquinas testadas no lugar em que ficaram"],
    ["Versão com itens e versão sem itens", "Feito", "2.851 baús, barris e fornalhas com 46.937 pilhas; a outra versão tem tudo vazio, menos o baú mágico e o baú de livros da casa do Guilherme"],
    ["Sem mod para os jogadores", "Feito", "Só um pacote de dados que já vai dentro do mundo"],
    ["Não mexer no mundo atual", "Respeitado", "É um mundo separado; o manual começa pela cópia de segurança"]]

ENTREGAS = [["Entrega do masterplan", "Onde está"], ["1. Mundo completo", "mundo/"], ["2 a 7. Vila, megabase, União, arena, trilhos e recepção separados", "modulos/ (9 arquivos .schem)"],
    ["8. Mecanismos de redstone separados", "mecanismos/ (16 arquivos .schem)"], ["9 e 10. Com e sem estoque", "mundo/ (2 arquivos .zip)"], ["11. Plano geral aéreo", "mapas/plano_geral_aereo.jpg"],
    ["12. Plantas internas", "plantas/"], ["13. Mapa ferroviário", "mapas/mapa_ferroviario.png"], ["14 e 15. Coordenadas", "coordenadas/"], ["16. Manual de uso", "manuais/2"], ["17. Manutenção", "manuais/3"],
    ["18. Código-fonte", "codigo/"], ["19. Compatibilidade", "manuais/4"], ["20. Desempenho", "manuais/5"], ["21. Instalação no Aternos", "manuais/1"], ["Extras: materiais e circuitos", "coordenadas/materiais.csv e circuitos.csv"]]

LIMITES = ["Nada foi testado no PS5, no Xbox ou no celular (Geyser/Floodgate).", "Nada foi testado dentro do Aternos; o teste foi no mesmo programa (Paper) em outra máquina.",
    "Os testes usaram 2 jogadores automáticos, não 10 pessoas.", "Dos 7 modos da arena, foram jogados do começo ao fim 4: 1x1, todos contra todos, bandeira e domínio. 2x2, 5x5 e livre não.",
    "O WorldEdit foi testado em 6 dos 25 arquivos .schem.", "Uma fazenda de bambu perdeu uma colheita na primeira rodada de testes, na 1.21.4 e na 1.21.11; nas repetições passou. Pode acontecer de uma planta cair fora da água.",
    "Nem tudo é redstone pura. Metrô, arena, votação, central de comando, armazém que separa sozinho, colheita das hortas, portões 4x4 e itens mágicos usam funções do pacote de dados acionadas por botões. Fazendas, fornalhas, fabricadores, senha, estante secreta e separador de granel são redstone comum.",
    "Os botões que chamam funções só funcionam no mundo completo, não nos arquivos .schem colados em outro lugar.", "Redstone e senha não protegem contra quem quebra blocos: use um plugin de proteção.", "Os arquivos de mundo são para o Paper 26.4.1 (testados no Build 93). Os módulos .schem continuam no formato da 1.21.4."]


def onde(x, y, z):
    x, y, z = int(x), int(y), int(z)
    if x > 1000: return "Arena"
    if z < 330: return "Base da União: anéis" if y > 95 else "Base da União: subsolos"
    if 376 <= x <= 495 and 432 <= z <= 547 and y < 66: return "Base secreta"
    return "Casas e vila"


def md(t):
    out, tb = [], []
    def f(s): return re.sub(r"`(.+?)`", r"<code>\1</code>", re.sub(r"\*\*(.+?)\*\*", r"<b>\1</b>", E(s)))
    for l in t.split("\n") + [""]:
        if l.startswith("|"):
            if not re.match(r"^\|[-| ]+\|$", l): tb.append([f(q.strip()) for q in l.strip("|").split("|")])
            continue
        if tb: out.append("<table>" + "".join("<tr>" + "".join(f"<{'td' if i else 'th'}>{q}</{'td' if i else 'th'}>" for q in r) + "</tr>" for i, r in enumerate(tb)) + "</table>"); tb = []
        if l.startswith("#"): n = len(l) - len(l.lstrip("#")); out.append(f"<h{n + 1}>{f(l.lstrip('# '))}</h{n + 1}>")
        elif re.match(r"^\s*(-|\d+\.) ", l): out.append(f"<p class=li>{f(l.strip())}</p>")
        elif l.strip(): out.append(f"<p>{f(l)}</p>")
    return "".join(out)


salas = collections.OrderedDict()
for a, _, x, y, z, _ in L("salas.csv")[1:]:
    salas.setdefault(onde(x, y, z), collections.Counter())[a.split(": ")[-1].capitalize()] += 1
H = ["<h1>ViverdeSRV: tudo o que foi feito</h1><p>Documento para conferência. Reúne os pedidos, o que foi construído, onde fica, o que foi testado e o que ficou de fora. <b>Contém as senhas das bases</b>: não mostre para os outros membros.</p>",
     "<h2>1. Pedidos e situação</h2>", tab(PEDIDOS), "<h2>2. O que não foi testado ou está pendente</h2>", "".join(f"<p class=li>- {E(q)}</p>" for q in LIMITES), "<h2>3. Entregas</h2>", tab(ENTREGAS), "<h2>4. Imagens</h2>",
     img("mapas/plano_geral_aereo.jpg", "Plano geral, visto de cima", 1900)]
for f in sorted(glob.glob(os.path.join(P, "previas", "*.jpg"))):
    n = os.path.basename(f)[:-4]; H.append(img("previas/" + n + ".jpg", re.sub(r"^\d_", "", n).replace("_", " ").capitalize().replace("uniao", "União").replace("magicos", "mágicos").replace("recepcao", "recepção")))
H += [img("mapas/mapa_ferroviario.png", "Mapa do metrô"), "<p>As imagens são desenhadas a partir dos blocos do mundo; não são fotos tiradas dentro do jogo.</p>", "<h2>5. Terrenos</h2>", tab(L("terrenos.csv")), "<h2>6. Lugares</h2>", tab(L("projetos_e_lugares.csv")),
      "<h2>7. Salas</h2>"] + [f"<h3>{E(q)} ({sum(c.values())})</h3><p>{E(', '.join(a + (f' x{n}' if n > 1 else '') for a, n in c.items()))}</p>" for q, c in salas.items()]
H += ["<h2>8. Máquinas de redstone</h2>", tab(L("circuitos.csv")), "<h2>9. Módulos .schem (canto no mundo original e tamanho)</h2>",
      tab([["módulo", "canto x y z", "tamanho x y z"]] + [[n, " ".join(map(str, q["canto"])), " ".join(map(str, q["tamanho"]))] for n, q in json.load(open(os.path.join(P, "modulos/posicoes.json"))).items()])]
for i, f in enumerate(sorted(glob.glob(os.path.join(P, "manuais", "*.md")))):
    H.append("<hr>" + md(open(f).read()))
corpo = "".join(H)
css = "@page{size:A4;margin:14mm}body{font:11px/1.45 'DejaVu Sans',sans-serif;color:#1c2430}h1{font-size:22px}h2{font-size:16px;margin-top:20px;border-bottom:2px solid #2f7d4f}h3{font-size:12.5px}table{border-collapse:collapse;width:100%;font-size:9px;margin:6px 0}td,th{border:1px solid #c5ccd3;padding:3px 5px;text-align:left;vertical-align:top;overflow-wrap:anywhere}th{background:#e6f1ea}tr,figure{break-inside:avoid}figure{margin:10px 0}img{width:100%;max-height:235mm;object-fit:contain}figcaption{font-weight:bold}.li{margin:2px 0 2px 10px}h2,h3,h4{break-after:avoid}"
open(os.path.join(P, "tmp.html"), "w").write(f"<meta charset=utf8><style>{css}</style>{corpo}")
subprocess.run(["/opt/pw-browsers/chromium", "--headless", "--no-sandbox", "--no-pdf-header-footer", "--print-to-pdf=" + os.path.join(P, "CONFERENCIA_VIVERDESRV.pdf"), "file://" + os.path.abspath(os.path.join(P, "tmp.html"))], check=True, stderr=subprocess.DEVNULL)
os.remove(os.path.join(P, "tmp.html"))
x = re.sub(r"<figure>.*?</figure>", "", corpo); x = re.sub(r"</t[dh]><t[dh]>", " | ", x); x = re.sub(r"</?(tr|p|h\d|table|hr)[^>]*>", "\n", x); x = html.unescape(re.sub(r"<[^>]+>", "", x))
open(os.path.join(P, "CONFERENCIA_VIVERDESRV.txt"), "w").write(re.sub(r"\n{3,}", "\n\n", x).strip() + "\n")
