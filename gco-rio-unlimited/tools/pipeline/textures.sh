#!/usr/bin/env bash
# Baixa as texturas CC0 do Poly Haven e gera as versões do jogo (WebP 1k e 512).
# Requer: curl, ffmpeg (com libwebp) e python3 com Pillow (para o mapa de detalhe).
# Uso: tools/pipeline/textures.sh <pasta-temporaria-vazia>
# As licenças e autores ficam registrados em assets/licenses.md.
set -euo pipefail
WORK="${1:?informe uma pasta temporária vazia}"
OUT="$(cd "$(dirname "$0")/../.." && pwd)/public/textures"
mkdir -p "$WORK" "$OUT/1k" "$OUT/512"

# nome-no-jogo:asset-do-poly-haven
SETS="areia:dense_sand asfalto:asphalt_02 concreto:concrete_floor_01 calcada:hexagonal_concrete_paving pedra:aerial_rocks_02 mata:aerial_grass_rock casca:bark_brown_02 madeira:dark_wooden_planks"

for pair in $SETS; do
  name="${pair%%:*}"; asset="${pair##*:}"
  for map in diff nor_gl arm; do
    src="$WORK/${asset}_${map}_1k.jpg"
    [ -f "$src" ] || curl -sf -m 120 -o "$src" "https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/${asset}/${asset}_${map}_1k.jpg"
    short="${map/nor_gl/nor}"
    q=80; [ "$map" = "nor_gl" ] && q=90
    ffmpeg -loglevel error -y -i "$src" -c:v libwebp -quality $q "$OUT/1k/${name}_${short}.webp"
    ffmpeg -loglevel error -y -i "$src" -vf scale=512:512 -c:v libwebp -quality $q "$OUT/512/${name}_${short}.webp"
  done
done

# Mapa de detalhe do reboco das fachadas (formato do Babylon: R difuso, G normal Y, B rugosidade, A normal X)
for map in diff nor_gl arm; do
  src="$WORK/white_stucco_${map}_1k.jpg"
  [ -f "$src" ] || curl -sf -m 120 -o "$src" "https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/white_stucco/white_stucco_${map}_1k.jpg"
done
python3 -I "$(dirname "$0")/pack_detail.py" "$WORK/white_stucco" "$OUT/1k/reboco_detalhe.webp" 1024
python3 -I "$(dirname "$0")/pack_detail.py" "$WORK/white_stucco" "$OUT/512/reboco_detalhe.webp" 512
du -sh "$OUT/1k" "$OUT/512"
