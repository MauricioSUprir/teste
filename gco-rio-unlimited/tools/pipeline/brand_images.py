"""Logo com fundo transparente (do último quadro da abertura) e ícones do app.

Uso: python3 brand_images.py <ultimo-quadro.png> <folha-de-marca.webp> <pasta-de-saida>
"""
import sys

from PIL import Image, ImageDraw, ImageFilter

frame_path, sheet_path, out = sys.argv[1], sys.argv[2], sys.argv[3]

# --- logo: recorta a área do logo e transforma o preto do fundo em transparência ---
frame = Image.open(frame_path).convert("RGB")
crop = frame.crop((150, 150, 1130, 560))
px = crop.load()
w, h = crop.size
logo = Image.new("RGBA", (w, h))
lp = logo.load()
for y in range(h):
    for x in range(w):
        r, g, b = px[x, y]
        m = max(r, g, b)
        a = min(1.0, max(0.0, (m - 14) / 42))  # preto -> transparente, bordas suaves
        if a <= 0:
            lp[x, y] = (0, 0, 0, 0)
            continue
        # desfaz a mistura com o preto nas bordas (evita contorno escuro)
        k = 1 / a if a < 1 else 1
        lp[x, y] = (min(255, int(r * k)), min(255, int(g * k)), min(255, int(b * k)), int(a * 255))
bbox = logo.getbbox()
logo = logo.crop(bbox)
# Base escura que acompanha o contorno (como a versão "fundo escuro" da folha
# de marca): preenche os vãos entre as letras e dá legibilidade sobre a cena.
pad = 24
canvas = Image.new("RGBA", (logo.size[0] + 2 * pad, logo.size[1] + 2 * pad), (0, 0, 0, 0))
canvas.paste(logo, (pad, pad))
mask = canvas.split()[3].point(lambda a: 255 if a > 100 else 0)
grown = mask.filter(ImageFilter.MaxFilter(31))
# preenche buracos fechados (miolos das letras): tudo que o "lado de fora" não alcança
outside = grown.copy()
ImageDraw.floodfill(outside, (0, 0), 128)
holes = outside.point(lambda v: 255 if v == 0 else 0)
filled = Image.composite(Image.new("L", grown.size, 255), grown, holes)
plate = filled.filter(ImageFilter.GaussianBlur(5))
backing = Image.new("RGBA", canvas.size, (16, 21, 18, 0))
backing.putalpha(plate.point(lambda a: int(a * 0.9)))
backing.alpha_composite(canvas)
logo = backing
logo.save(f"{out}/gco-logo.webp", "WEBP", quality=90, method=6)
print("logo", logo.size)

# --- ícone do app: quadrado arredondado da folha de marca ---
sheet = Image.open(sheet_path).convert("RGB")
icon = sheet.crop((1253, 490, 1483, 704))
side = max(icon.size)
sq = Image.new("RGB", (side, side), (255, 255, 255))
sq.paste(icon, ((side - icon.size[0]) // 2, (side - icon.size[1]) // 2))
for size in (192, 512):
    im = sq.resize((size, size), Image.LANCZOS).convert("RGBA")
    mask = Image.new("L", (size, size), 0)
    ImageDraw.Draw(mask).rounded_rectangle((size * 0.04, size * 0.04, size * 0.96, size * 0.96), radius=size * 0.2, fill=255)
    im.putalpha(mask)
    im.save(f"{out}/icone-{size}.png", optimize=True)
print("icones ok")
