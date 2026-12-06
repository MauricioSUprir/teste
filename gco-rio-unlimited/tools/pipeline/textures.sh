#!/usr/bin/env bash
# Baixa as texturas CC0 do Poly Haven e gera as versões do jogo (WebP 1k e 512).
# Requer: curl, ffmpeg (com libwebp) e python3 com Pillow (para o mapa de detalhe).
# Uso: tools/pipeline/textures.sh <pasta-temporaria-vazia>
# As licenças e autores ficam registrados em assets/licenses.md.
set -euo pipefail
WORK="${1:?informe uma pasta temporária vazia}"
OUT="$(cd "$(dirname "$0")/../.." && pwd)/public/textures"
mkdir -p "$WORK" "$OUT/1k" "$OUT/512"

# nome-no-jogo:asset-do-poly-haven:resolução-no-PC
# Só o que fica perto da câmera (areia, asfalto, calçada) usa 1024 px no PC;
# o resto (morro, pedras distantes, troncos, madeira, concreto) fica em 512 px
# também no PC: a diferença não aparece e o download cai pela metade.
SETS="areia:dense_sand:1024 asfalto:asphalt_02:1024 calcada:hexagonal_concrete_paving:1024 concreto:concrete_floor_01:512 pedra:aerial_rocks_02:512 mata:aerial_grass_rock:512 casca:bark_brown_02:512 madeira:dark_wooden_planks:512"

for entry in $SETS; do
  IFS=: read -r name asset pcres <<< "$entry"
  for map in diff nor_gl arm; do
    src="$WORK/${asset}_${map}_1k.jpg"
    [ -f "$src" ] || curl -sf -m 120 -o "$src" "https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/${asset}/${asset}_${map}_1k.jpg"
    short="${map/nor_gl/nor}"
    q=78; [ "$map" = "nor_gl" ] && q=84; [ "$map" = "arm" ] && q=70
    ffmpeg -loglevel error -y -i "$src" -vf "scale=${pcres}:${pcres}" -c:v libwebp -quality $q "$OUT/1k/${name}_${short}.webp"
    ffmpeg -loglevel error -y -i "$src" -vf scale=512:512 -c:v libwebp -quality $q "$OUT/512/${name}_${short}.webp"
  done
done

# Mapa de detalhe do reboco das fachadas (formato do Babylon: R difuso, G normal Y, B rugosidade, A normal X)
for map in diff nor_gl arm; do
  src="$WORK/white_stucco_${map}_1k.jpg"
  [ -f "$src" ] || curl -sf -m 120 -o "$src" "https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/white_stucco/white_stucco_${map}_1k.jpg"
done
# o detalhe se repete a cada 2 m: 512 px bastam também no PC
python3 -I "$(dirname "$0")/pack_detail.py" "$WORK/white_stucco" "$OUT/1k/reboco_detalhe.webp" 512
python3 -I "$(dirname "$0")/pack_detail.py" "$WORK/white_stucco" "$OUT/512/reboco_detalhe.webp" 512
du -sh "$OUT/1k" "$OUT/512"
