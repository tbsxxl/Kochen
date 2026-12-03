---
layout: page
grouped: true
title: Saison
permalink: /saison/
---

<div class="section" style="margin-top:6px">
  <p class="sub" id="seasonIntro">Was gerade wächst – und was du daraus kochen kannst.</p>
</div>
<div class="section" id="seasonNow"></div>
<div class="section" id="seasonNext"></div>

<script type="application/json" id="seasonData" data-v="{{ site.image_version }}">[{% for r in site.recipes %}{% assign _w = false %}{% if r.image %}{% assign _stem = r.image | replace: '.jpg', '' | replace: '.jpeg', '' | replace: '.png', '' %}{% assign _small = _stem | append: '-480.webp' %}{% assign _hit = site.static_files | where: 'path', _small | first %}{% if _hit %}{% assign _w = true %}{% endif %}{% endif %}{"u":{{ r.url | relative_url | jsonify }},"t":{{ r.title | jsonify }},"z":{{ r.time | default: "" | jsonify }},"i":{% if r.image %}{% if _w %}{{ _stem | append: '-480.webp' | relative_url | jsonify }}{% else %}{{ r.image | relative_url | jsonify }}{% endif %}{% else %}""{% endif %},"x":{{ r.ingredients | map: "item" | compact | join: " | " | jsonify }}}{% unless forloop.last %},{% endunless %}{% endfor %}]</script>
<script defer src="{{ '/assets/season.js' | relative_url }}?v={{ site.time | date: '%s' }}"></script>
