---
layout: page
title: Kategorien
permalink: /kategorien/
---

{%- comment -%} Kategorien als Kacheln (Foto, Name, Anzahl); Antippen öffnet die Rezeptliste mit diesem Filter.
  Reihenfolge aus _data/categories.yml, danach unbekannte Hauptkategorien. Ein Rezept zählt in seiner Hauptkategorie
  (category) und in allen weiteren (categories). Foto: bevorzugt ein Rezept mit dieser Hauptkategorie. {%- endcomment -%}
{%- assign cat_names = site.data.categories -%}
{%- assign used = "" -%}
{%- assign primaries = site.recipes | map: "category" | uniq -%}
{%- for c in primaries -%}{%- if c -%}{%- unless cat_names contains c -%}{%- assign cat_names = cat_names | push: c -%}{%- endunless -%}{%- endif -%}{%- endfor -%}

<div class="section" style="margin-top:8px">
  <!-- 50er-Liste 3 Nr. 41: Kategorien filtern -->
  <input class="fieldInput catFilter" id="catFilter" type="search" placeholder="Kategorie suchen" aria-label="Kategorie suchen" autocomplete="off">
  <p class="sub catNoHit" id="catNoHit" hidden>Keine Kategorie passt – <a href="/rezeptindex/">in allen Rezepten suchen</a></p>
  <div class="catTiles">
  {%- assign tileN = 0 -%}
  {%- for c in cat_names -%}
    {%- assign hits = site.recipes | where_exp: "r", "r.category == c or r.categories contains c" -%}
    {%- if hits.size > 0 -%}
      {%- comment -%} Foto: erst Rezepte mit dieser Hauptkategorie, dann die übrigen; jedes Foto nur einmal {%- endcomment -%}
      {%- assign own = hits | where: "category", c -%}
      {%- assign pool = own | concat: hits -%}
      {%- assign main = nil -%}
      {%- for r in pool -%}{%- if r.image -%}{%- unless used contains r.image -%}{%- assign main = r -%}{%- break -%}{%- endunless -%}{%- endif -%}{%- endfor -%}
      {%- unless main -%}{%- assign main = pool | where_exp: "r", "r.image" | first -%}{%- endunless -%}
      {%- assign used = used | append: "|" | append: main.image %}
    {%- assign grp = site.data.category_groups[c] -%}{%- if grp %}
    <div class="catGroupTitle">{{ grp }}</div>{% endif -%}
    <a class="catTile pressable" style="--cat:{{ site.data.category_colors[c] | default: '#526B57' }}" href="{{ '/rezeptindex/' | relative_url }}?kategorie={{ c | url_encode }}" data-ids="{% for h in hits %}{{ h.url | relative_url }} {% endfor %}">
      {%- if main %}<img src="{{ main.image | relative_url }}?v={{ site.image_version }}" srcset="{% include srcset.html src=main.image %}" sizes="(min-width:900px) 300px, 46vw" alt="" loading="{% if tileN < 4 %}eager{% else %}lazy{% endif %}" decoding="async">{%- assign tileN = tileN | plus: 1 -%}{% endif %}
      <span class="catTileText"><span class="catTileName">{{ c }}</span><span class="catTileCount">{{ hits.size }} {% if hits.size == 1 %}Rezept{% else %}Rezepte{% endif %}</span></span>
    </a>
    {%- endif -%}
  {%- endfor %}
  </div>
</div>
<script>
  // 50er-Liste 4 Nr. 40: Kachel lange drücken → ein zufälliges Rezept aus dieser Kategorie
  (function(){
    var hold = null, fired = false, sx = 0, sy = 0;
    document.querySelectorAll('.catTile[data-ids]').forEach(function(t){
      t.addEventListener('pointerdown', function(e){ if(e.button > 0) return; fired = false; sx = e.clientX; sy = e.clientY; hold = setTimeout(function(){ hold = null; var ids = (t.getAttribute('data-ids') || '').split(/[ ,|]+/).filter(Boolean); if(!ids.length) return; fired = true; try{ navigator.vibrate && navigator.vibrate(10); }catch(x){} location.href = ids[Math.floor(Math.random() * ids.length)]; }, 600); });
      t.addEventListener('pointermove', function(e){ if(hold && Math.hypot(e.clientX - sx, e.clientY - sy) > 8){ clearTimeout(hold); hold = null; } });
      ['pointerup', 'pointercancel', 'pointerleave'].forEach(function(n){ t.addEventListener(n, function(){ if(hold){ clearTimeout(hold); hold = null; } }); });
      t.addEventListener('click', function(e){ if(fired){ e.preventDefault(); fired = false; } });
      t.addEventListener('contextmenu', function(e){ e.preventDefault(); });
    });
  })();
  (function(){
    var f = document.getElementById('catFilter'), none = document.getElementById('catNoHit'); if (!f) return;
    var fold = function(t){ return String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); };
    f.addEventListener('input', function(){
      var v = fold(f.value.trim()), any = false;
      document.querySelectorAll('.catTile').forEach(function(t){ var on = !v || fold(t.querySelector('.catTileName').textContent).indexOf(v) >= 0; t.hidden = !on; if (on) any = true; });
      document.querySelectorAll('.catGroupTitle').forEach(function(h){ var n = h.nextElementSibling, vis = false; while (n && !n.classList.contains('catGroupTitle')){ if (!n.hidden) vis = true; n = n.nextElementSibling; } h.hidden = !vis; });
      document.querySelector('.catTiles').classList.toggle('catFiltered', !!v);
      none.hidden = any; none.querySelector('a').href = '/rezeptindex/?q=' + encodeURIComponent(f.value.trim());
    });
  })();
  // Ungerade Anzahl in einer Gruppe: letzte Kachel über die volle Breite (am Handy 2 Spalten, Dez. 2026) – sonst bleibt eine halbe Reihe leer
  (function(){
    var box = document.querySelector('.catTiles'); if (!box) return;
    var run = [];
    // Opt-50 Nr. 8: breite Kachel lädt die passende Bildgröße (sonst 46vw-Bild auf voller Breite = unscharf)
    function close(){ if (run.length % 2){ const t = run[run.length - 1]; t.classList.add('catWide'); const im = t.querySelector('img'); if (im) im.sizes = '(min-width:900px) 600px, 100vw'; } run = []; }
    [].forEach.call(box.children, function(el){ if (el.classList.contains('catGroupTitle')) close(); else if (el.classList.contains('catTile')) run.push(el); });
    close();
  })();
  // E37 (Dez. 2026): „zuletzt vor 5 Tagen“ je Kategorie aus kochbuch.stats (nur, wenn schon einmal daraus gekocht)
  (function(){
    var st = {}; try{ st = JSON.parse(localStorage.getItem('kochbuch.stats') || '{}') || {}; }catch(e){}
    [].forEach.call(document.querySelectorAll('.catTile[data-ids]'), function(t){
      var last = 0; t.getAttribute('data-ids').split(' ').forEach(function(id){ var e = st[id]; var d = e && e.lastCooked ? Date.parse(e.lastCooked) : 0; if(d > last) last = d; });
      if(!last) return;
      var days = Math.floor((Date.now() - last) / 864e5), txt = days <= 0 ? 'heute gekocht' : days === 1 ? 'gestern gekocht' : days < 14 ? 'vor ' + days + ' Tagen' : days < 60 ? 'vor ' + Math.round(days / 7) + ' Wochen' : 'vor ' + Math.round(days / 30) + ' Monaten';
      var c = t.querySelector('.catTileCount'); if(!c) return;
      var s = document.createElement('span'); s.className = 'catTileLast'; s.textContent = txt; c.appendChild(s);   /* Opt-50 Nr. 40: Trenner per CSS, im Standard-Look eigene Zeile */
    });
  })();
</script>
