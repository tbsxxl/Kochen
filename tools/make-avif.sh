#!/usr/bin/env bash
# AVIF-Varianten der Rezeptbilder (Dez. 2026, Performance): name-480.avif / name-960.avif neben dem JPG, aus dem JPG skaliert.
# Braucht ffmpeg mit libaom-av1. Ohne Argumente: alle Bilder, denen die AVIF-Dateien fehlen.
#   bash tools/make-avif.sh [recipes/images/bild.jpg …]
# Die Seite nimmt AVIF nur, wenn beide Dateien da sind (_includes/srcset.html), sonst WebP bzw. JPG.
# G47 (Dez. 2026): Fotos ab 1300 px Breite bekommen zusätzlich name-1400.avif (iPad/Retina); srcset/avif-source nehmen es, wenn es da ist.
set -e
cd "$(dirname "$0")/.."
files=("$@"); only_missing=0; [ $# -eq 0 ] && only_missing=1
if [ ${#files[@]} -eq 0 ]; then
  for f in recipes/images/*.jpg recipes/images/*.jpeg; do [ -e "$f" ] || continue; s="${f%.*}"
    big=0; [ "$(ffprobe -v error -select_streams v:0 -show_entries stream=width -of csv=p=0 "$f")" -ge 1300 ] && big=1
    { [ -e "$s-480.avif" ] && [ -e "$s-960.avif" ] && { [ $big = 0 ] || [ -e "$s-1400.avif" ]; }; } || files+=("$f"); done
fi
for f in "${files[@]}"; do
  s="${f%.*}"
  ws="480 960"; [ "$(ffprobe -v error -select_streams v:0 -show_entries stream=width -of csv=p=0 "$f")" -ge 1300 ] && ws="$ws 1400"
  for w in $ws; do
    [ $only_missing = 1 ] && [ -e "$s-$w.avif" ] && continue
    ffmpeg -loglevel error -y -i "$f" -vf "scale='min($w,iw)':-2:flags=lanczos" -c:v libaom-av1 -still-picture 1 -crf 33 -cpu-used 4 -pix_fmt yuv420p "$s-$w.avif"
  done
  echo "avif: $f"
done
