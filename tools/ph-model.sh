#!/bin/bash
# Braucht gltf-transform mit sharp (Texturen verkleinern); out.glb als absoluten Pfad angeben.
# tools/ph-model.sh <id> <out.glb> [size]  – Poly-Haven-Modell (1k) holen, Texturen verkleinern (WebP), schweißen, quantisieren
GT=${GT:-npx --yes @gltf-transform/cli@4}
id=$1; out=$2; sz=${3:-512}; d=${TMPDIR:-/tmp}/ph-$id; mkdir -p $d/textures; cd $d
curl -s https://api.polyhaven.com/files/$id > info.json
python3 -I -c "
import json,sys; g=json.load(open('info.json'))['gltf']['1k']['gltf']
print(g['url']); [print(v['url'],k) for k,v in g['include'].items()]" > list.txt
read u < list.txt; curl -s -o model.gltf "$u"
tail -n +2 list.txt | while read u k; do curl -s -o "$k" "$u"; done
$GT resize model.gltf a.glb --width $sz --height $sz >/dev/null && $GT webp a.glb b.glb --quality 80 >/dev/null && $GT weld b.glb c.glb >/dev/null && $GT quantize c.glb "$out" >/dev/null && ls -la "$out"
