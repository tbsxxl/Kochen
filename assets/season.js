// Saison-Seite (Dez. 2026, /saison/, „Mehr“ → Küche → „Saison“): was diesen Monat Saison hat (`SEASON` in utils.js) mit den Rezepten
// dazu, darunter eine Vorschau auf den nächsten Monat (nur, was neu dazukommt)
(()=>{
  "use strict";
  const U = window.KOCHBUCH_UTILS, el = document.getElementById("seasonData");
  if(!U || !U.seasonList || !el) return;
  let recipes = []; try{ recipes = JSON.parse(el.textContent || "[]"); }catch{ return; }
  const MON = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];
  const esc = (t)=> String(t ?? "").replace(/[&<>"]/g, (c)=> ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const v = el.dataset.v || "";
  const CHEV = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const m = new Date().getMonth() + 1, next = m % 12 + 1;
  const now = U.seasonList(m), later = U.seasonList(next).filter((n)=> !now.includes(n));
  const hits = (name)=> recipes.filter((r)=> U.seasonOf(r.x.toLowerCase(), m).includes(name) || U.seasonOf(r.x.toLowerCase(), next).includes(name));
  const row = (r)=> `<li class="hmRow"><a class="hmLink pressable" href="${esc(r.u)}">${r.i ? `<img decoding="async" class="hmImg" src="${esc(r.i)}${v ? "?v=" + esc(v) : ""}" alt="" loading="lazy">` : `<span class="hmImg" aria-hidden="true"></span>`}<span class="hmText"><span class="hmTitle">${esc(r.t)}</span>${r.z ? `<span class="hmSub">${esc(r.z)}</span>` : ""}</span>${CHEV}</a></li>`;
  function block(name){
    const rs = hits(name);
    return `<div class="seasonItem"><h3 class="seasonName">${esc(name)}</h3>${rs.length ? `<ul class="hmList">${rs.slice(0, 6).map(row).join("")}</ul>` : `<p class="seasonNone">Noch kein Rezept damit – <a href="/neues-rezept/">eins hinzufügen?</a></p>`}</div>`;
  }
  const withR = now.filter((n)=> hits(n).length), without = now.filter((n)=> !hits(n).length);
  document.getElementById("seasonNow").innerHTML = `<h2 class="hmHead">Jetzt im ${MON[m - 1]}</h2>` + (now.length ? withR.map(block).join("") +
    (without.length ? `<p class="seasonAlso">Außerdem: ${without.map(esc).join(", ")}</p>` : "") : `<p class="seasonNone">Gerade wenig frisch aus der Region.</p>`);
  document.getElementById("seasonNext").innerHTML = later.length ? `<h2 class="hmHead">Ab ${MON[next - 1]}</h2><p class="seasonAlso">${later.map(esc).join(", ")}</p>` : "";
})();
