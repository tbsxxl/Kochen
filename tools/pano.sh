#!/bin/bash
# Fotopanoramen für die Serien-Köpfe vorbereiten (Dez. 2026). Quelle: Poly Haven, „Tonemapped JPG“ (8192 × 4096, CC0):
#   curl -o <id>.jpg "https://dl.polyhaven.org/file/ph-assets/HDRIs/extra/Tonemapped%20JPG/<id>.jpg"
# Aufruf: tools/pano.sh <skin> <quelle.jpg>   → assets/skins/pano/<skin>.jpg (scharfer Ausschnitt) + <skin>-rund.jpg (ganze Kugel, klein)
# Der Ausschnitt (u0–u1, v0–v1 als Anteil der Bildbreite/-höhe, v von unten) muss zu den Werten in assets/skins/<skin>-3d.js passen.
set -e
skin=$1; src=$2; out=assets/skins/pano
case $skin in
  akte) G="curves=all='0/0 0.35/0.2 0.7/0.42 1/0.6',eq=saturation=0.38:contrast=1.12,colorbalance=rs=-0.06:gs=-0.02:bs=0.08:rm=-0.05:bm=0.06:rh=-0.04:bh=0.05"
        C="crop=2785:1720:3654:1147,scale=2560:1580" ;;          # u .446–.786, v .30–.72
  zauberschule) G="curves=r='0/0 0.3/0.1 0.6/0.32 0.85/0.42 1/0.5':g='0/0 0.3/0.07 0.6/0.24 0.85/0.4 1/0.58':b='0/0.03 0.3/0.07 0.6/0.18 0.85/0.5 1/0.9',eq=saturation=1.1"
        C="crop=2621:2130:1966:328,scale=2400:1950" ;;           # u .24–.56, v .40–.92
  insel) G="eq=saturation=1.18:contrast=1.05,colorbalance=rs=0.04:bs=-0.04:rm=0.07:gm=0.02:bm=-0.06:rh=0.06:bh=-0.05"
        C="crop=3932:1638:1147:1147,scale=3200:1333" ;;          # u .14–.62, v .32–.72
  zweistaedte) G="curves=r='0/0 0.4/0.1 0.75/0.38 1/0.75':g='0/0.02 0.4/0.12 0.75/0.36 1/0.7':b='0/0.04 0.4/0.13 0.75/0.28 1/0.52',eq=saturation=1.35:contrast=1.08,colorbalance=rs=-0.08:gs=0.02:bs=0.06"
        C="crop=2785:2048:492:819,scale=2400:1765" ;;            # u .06–.40, v .30–.80
  brigade) ffmpeg -v error -i "$src" -vf scale=1024:512 -q:v 4 -y $out/brigade-licht.jpg; exit 0 ;;   # nur Licht (Studio Small 08)
  *) echo "unbekannter Skin"; exit 1 ;;
esac
ffmpeg -v error -i "$src" -vf "$C,$G" -q:v 4 -y $out/$skin.jpg
ffmpeg -v error -i "$src" -vf "scale=1024:512,$G" -q:v 5 -y $out/$skin-rund.jpg
ls -la $out/$skin.jpg $out/$skin-rund.jpg
