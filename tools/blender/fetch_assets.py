# fetch_assets.py <skin> <ziel>  – holt die Poly-Haven-Dateien (CC0) eines Skins nach tools/blender/assets.json in dieselbe Ordnerordnung,
# die die *_render.py-Skripte erwarten (t/ Texturen + Himmel, m/ Modelle). Bereits vorhandene Dateien werden übersprungen.
import json, os, subprocess, sys, concurrent.futures as cf
skin, dest = sys.argv[1], sys.argv[2]
man = json.load(open(os.path.join(os.path.dirname(__file__), "assets.json")))[skin]
def get(item):
    rel, url = item; p = os.path.join(dest, rel)
    if os.path.exists(p) and os.path.getsize(p) > 0: return
    os.makedirs(os.path.dirname(p), exist_ok=True)
    subprocess.run(["curl", "-sSfL", "--retry", "5", "--retry-delay", "3", "-A", "Mozilla/5.0", "-o", p, url], check=True)
with cf.ThreadPoolExecutor(6) as ex: list(ex.map(get, sorted(man.items())))
print(skin, len(man), "Dateien in", dest)
