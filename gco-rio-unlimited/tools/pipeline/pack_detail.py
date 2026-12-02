"""Empacota difuso + normal (OpenGL) + rugosidade no formato de mapa de detalhe do Babylon.js.

R = difuso em torno de 0,5 (neutro); G = normal Y; B = rugosidade; A = normal X.
Uso: python3 pack_detail.py <prefixo-dos-arquivos> <saida.webp> <tamanho>
"""
import sys

from PIL import Image, ImageOps, ImageStat

prefix, out, size = sys.argv[1], sys.argv[2], int(sys.argv[3])
diff = ImageOps.grayscale(Image.open(f"{prefix}_diff_1k.jpg")).resize((size, size))
mean = ImageStat.Stat(diff).mean[0] or 1
diff = diff.point(lambda v: max(0, min(255, int(v / mean * 128))))
nor = Image.open(f"{prefix}_nor_gl_1k.jpg").convert("RGB").resize((size, size))
arm = Image.open(f"{prefix}_arm_1k.jpg").convert("RGB").resize((size, size))
nx, ny, _ = nor.split()
_, rough, _ = arm.split()
Image.merge("RGBA", (diff, ny, rough, nx)).save(out, "WEBP", quality=90)
print("ok", out)
