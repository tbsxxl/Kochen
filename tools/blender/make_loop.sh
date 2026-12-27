#!/bin/bash
# make_loop.sh <frame-ordner> <name> <fps der Einzelbilder> <Zwischenbilder 1|2> <überblenden in s (0 = schon nahtlos)>
# → assets/skins/render/<name>.mp4 (H.264) und .webm (AV1), 1920 breit, ohne Ton
set -e; D=$1; N=$2; FPS=$3; SLOW=$4; XF=$5; T=$(mktemp -d)
OUTD=${OUTD:-assets/skins/render}
ffmpeg -y -loglevel error -framerate $FPS -i $D/f_%04d.png -vf "scale=1920:-2:flags=lanczos" -c:v ffv1 $T/a.mkv
if [ "$SLOW" = 2 ] && [ "$XF" = 0 ]; then
  # schon nahtlos: erste Bilder hinten anhängen, damit die Zwischenbilder über die Naht stimmen, dann das letzte (= erstes) wieder weglassen
  NF=$(ls $D/f_*.png | wc -l); cp $D/f_0001.png $D/$(printf "f_%04d.png" $((NF+1))); cp $D/f_0002.png $D/$(printf "f_%04d.png" $((NF+2)))   # minterpolate braucht Vorlauf
  ffmpeg -y -loglevel error -framerate $FPS -i $D/f_%04d.png -vf "scale=1920:-2:flags=lanczos" -c:v ffv1 $T/a.mkv
  ffmpeg -y -loglevel error -i $T/a.mkv -vf "minterpolate=fps=$((FPS*2)):mi_mode=mci:mc_mode=aobmc:vsbmc=1,trim=end_frame=$((2*NF)),setpts=$(python3 -c "print(2*$FPS/24)")*PTS" -fps_mode passthrough -c:v ffv1 $T/b.mkv
elif [ "$SLOW" = 2 ]; then
  # Zwischenbilder errechnen: doppelt so viele Bilder, abgespielt mit 24/s (12 → 24/s flüssiger; 24 → doppelt so lang)
  ffmpeg -y -loglevel error -i $T/a.mkv -vf "minterpolate=fps=$((FPS*2)):mi_mode=mci:mc_mode=aobmc:vsbmc=1,setpts=$(python3 -c "print(2*$FPS/24)")*PTS" -r 24 -c:v ffv1 $T/b.mkv
else cp $T/a.mkv $T/b.mkv; fi
if [ "$XF" != 0 ]; then
  L=$(ffprobe -v error -show_entries format=duration -of csv=p=0 $T/b.mkv); E=$(python3 -c "print(f'{$L-$XF:.4f}')")
  # Ende über den Anfang blenden: Ausgabe = [XF..L-XF] + Überblendung(Ende → Anfang), dann Schleife ohne Sprung
  ffmpeg -y -loglevel error -i $T/b.mkv -filter_complex "[0]split=3[s1][s2][s3];[s1]trim=0:$XF,setpts=PTS-STARTPTS[h];[s2]trim=$XF:$E,setpts=PTS-STARTPTS[m];[s3]trim=start=$E,setpts=PTS-STARTPTS[t];[t][h]xfade=transition=fade:duration=$XF:offset=0[x];[m][x]concat=n=2:v=1[o]" -map "[o]" -c:v ffv1 $T/c.mkv
else cp $T/b.mkv $T/c.mkv; fi
ffmpeg -y -loglevel error -i $T/c.mkv -an -c:v libx264 -preset slow -crf 25 -pix_fmt yuv420p -profile:v high -movflags +faststart $OUTD/$N.mp4
ffmpeg -y -loglevel error -i $T/c.mkv -an -c:v libaom-av1 -crf 36 -b:v 0 -cpu-used 5 -row-mt 1 -pix_fmt yuv420p $OUTD/$N.webm
ffmpeg -y -loglevel error -ss 0 -i $T/c.mkv -frames:v 1 -update 1 $T/first.png; true
ls -la $OUTD/$N.mp4 $OUTD/$N.webm; ffprobe -v error -show_entries format=duration -of csv=p=0 $OUTD/$N.mp4; rm -rf $T
