#!/usr/bin/env bash
# AVIF-Varianten der Rezeptbilder (Dez. 2026, Performance): name-480.avif / name-960.avif neben dem JPG, aus dem JPG skaliert.
# Braucht ffmpeg mit libaom-av1. Ohne Argumente: alle Bilder, denen die AVIF-Dateien fehlen.
#   bash tools/make-avif.sh [recipes/images/bild.jpg …]
# Die Seite nimmt AVIF nur, wenn beide Dateien da sind (_includes/srcset.html), sonst WebP bzw. JPG.
set -e
cd "$(dirname "$0")/.."
files=("$@")
if [ ${#files[@]} -eq 0 ]; then
  for f in recipes/images/*.jpg recipes/images/*.jpeg; do [ -e "$f" ] || continue; s="${f%.*}"; [ -e "$s-480.avif" ] && [ -e "$s-960.avif" ] || files+=("$f"); done
fi
for f in "${files[@]}"; do
  s="${f%.*}"
  for w in 480 960; do
    ffmpeg -loglevel error -y -i "$f" -vf "scale='min($w,iw)':-2:flags=lanczos" -c:v libaom-av1 -still-picture 1 -crf 33 -cpu-used 4 -pix_fmt yuv420p "$s-$w.avif"
  done
  echo "avif: $f"
done
