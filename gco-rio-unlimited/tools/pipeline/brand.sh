#!/usr/bin/env bash
# Gera os arquivos de marca do jogo a partir das fontes em assets/source/marca:
# vídeo de abertura (MP4 H.264 + WebM VP9, 720p e 480p), logo com fundo
# transparente (tirado do último quadro do vídeo) e ícones do app.
# Requer: ffmpeg (libx264, libvpx-vp9, libopus) e python3 com Pillow.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
SRC="$ROOT/assets/source/marca"
OUT="$ROOT/public"
TMP="$(mktemp -d)"
mkdir -p "$OUT/intro" "$OUT/marca"

V="$SRC/abertura-original.mp4"
# MP4 (Safari, Chrome, Edge, Firefox) e WebM (navegadores sem H.264)
ffmpeg -loglevel error -y -i "$V" -c:v libx264 -preset slow -crf 28 -profile:v high -pix_fmt yuv420p -movflags +faststart -c:a aac -b:a 96k "$OUT/intro/abertura-720.mp4"
ffmpeg -loglevel error -y -i "$V" -vf scale=854:480 -c:v libx264 -preset slow -crf 28 -profile:v main -pix_fmt yuv420p -movflags +faststart -c:a aac -b:a 80k "$OUT/intro/abertura-480.mp4"
ffmpeg -loglevel error -y -i "$V" -c:v libvpx-vp9 -b:v 0 -crf 38 -row-mt 1 -deadline good -c:a libopus -b:a 80k "$OUT/intro/abertura-720.webm"
ffmpeg -loglevel error -y -i "$V" -vf scale=854:480 -c:v libvpx-vp9 -b:v 0 -crf 40 -row-mt 1 -deadline good -c:a libopus -b:a 64k "$OUT/intro/abertura-480.webm"

# último quadro (logo sobre fundo preto) para o logo do título
ffmpeg -loglevel error -y -sseof -0.1 -i "$V" -frames:v 1 "$TMP/ultimo.png"
python3 -I "$(dirname "$0")/brand_images.py" "$TMP/ultimo.png" "$SRC/folha-de-marca.webp" "$OUT/marca"
rm -rf "$TMP"
ls -la "$OUT/intro" "$OUT/marca"
