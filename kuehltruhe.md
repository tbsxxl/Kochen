---
layout: page
grouped: true
title: Kühltruhe
permalink: /kuehltruhe/
---

<div class="section" style="margin-top:6px">
  <p class="sub">Was du eingefroren hast, das Älteste zuerst.</p>
  <a class="fzPrepLink pressable" href="{{ '/zusammen-kochen/?prep=1&pick=1' | relative_url }}">Meal Prep: mehrere Gerichte auf einmal vorkochen<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg></a>
</div>

<div class="section">
  <div id="freezerList"></div>
</div>

<script type="application/json" id="allRecipesJson">
[
{% assign sorted2 = site.recipes | sort: "title" %}
{% for r in sorted2 %}
  {
    "id": "{{ r.url | relative_url }}",
    "title": {{ r.title | jsonify }},
    "lang": {{ r.title_lang | default: "" | jsonify }},
    "category": {{ r.category | jsonify }},
    "categories": {{ r.categories | jsonify }},
    "time": {{ r.time | jsonify }},
    "servings": {{ r.servings | jsonify }},
    "image": "{% if r.image %}{{ r.image | relative_url }}?v={{ site.image_version }}{% endif %}",
    "srcset": "{% if r.image %}{% include srcset.html src=r.image %}{% endif %}"
  }{% unless forloop.last %},{% endunless %}
{% endfor %}
]
</script>

<script defer src="{{ '/assets/freezer.js' | relative_url }}?v={{ site.time | date: '%s' }}"></script>
