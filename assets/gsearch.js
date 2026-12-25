// Globale Suche (Dez. 2026, 100er-Liste E53): von jeder Seite aus Rezepte (Name, Zutaten, tippfehler-tolerant über KOCHBUCH_UTILS.fuzzy),
// App-Bereiche („Kühltruhe“, „Skin“ …), Artikel auf der Einkaufsliste und Geplantes finden. Wird erst beim Öffnen geladen
// (`KOCHBUCH_GSEARCH()` in utils.js: Taste „/“, Strg/⌘+K, „Mehr“ → Suchen, langer Druck auf den Tab „Rezepte“).
(()=>{
  "use strict";
  const U = window.KOCHBUCH_UTILS || {}, F = U.fuzzy;
  const esc = (t)=> String(t ?? "").replace(/[&<>"]/g, (c)=> ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const PAGES = [
    ["Einkaufsliste", "/shopping/", "liste einkaufen"], ["Wochenplan", "/wochenplan/", "plan woche planen"], ["Alle Rezepte", "/rezeptindex/", "rezepte liste"],
    ["Kategorien", "/kategorien/", "kategorie"], ["Kühltruhe", "/kuehltruhe/", "tiefkühl einfrieren gefrier"], ["Gewürzschrank und Vorrat", "/gewuerzschrank/", "vorrat gewürze schrank"],
    ["Was koche ich?", "/was-koche-ich/", "idee zutaten überrasch"], ["Saison", "/saison/", "saisonal gemüse obst"], ["Menüs und Anlässe", "/menues/", "menü gäste anlass"],
    ["Zusammen kochen", "/zusammen-kochen/", "mehrere gleichzeitig meal prep"], ["Dein Kochjahr", "/rueckblick/", "jahr rückblick statistik"],
    ["Profil und Sync", "/konto/", "konto anmelden haushalt sync mitteilungen"], ["Datensicherung", "/backup/", "backup sichern wiederherstellen"],
    ["Rezept hochladen", "/neues-rezept/", "neu hochladen import foto"], ["Vorschläge", "/vorschlaege/", "vorschlag"]
  ];
  let data = null, box = null, input = null, list = null, last = null;
  const load = ()=> data ? Promise.resolve(data) : fetch("/assets/recipes-min.json").then((r)=> r.json()).then((d)=>{
    data = Object.entries(d).map(([id, r])=>{ const f = F ? F.fold(`${r.t} ${(r.i || []).join(" ")}`) : ""; return { id, t: r.t, z: r.z || "", i: r.i || [], f, w: F ? F.words(f) : [] }; });
    return data;
  }).catch(()=> (data = []));
  const read = (k, d)=>{ try{ return JSON.parse(localStorage.getItem(k) || "null") ?? d; }catch{ return d; } };

  function build(){
    box = document.createElement("div");
    box.className = "gsWrap"; box.hidden = true;
    box.innerHTML = `<div class="gsOverlay" data-gs-close></div><div class="gsPanel" role="dialog" aria-modal="true" aria-label="Suchen">
      <div class="gsHead"><svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" stroke-width="2"/><path d="M21 21l-4.35-4.35" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
      <input class="gsInput" type="search" placeholder="Rezept, Zutat oder Bereich" autocomplete="off" enterkeyhint="go" aria-label="Suchen" aria-controls="gsList">
      <button class="gsClose pressable" type="button" data-gs-close>Fertig</button></div>
      <ul class="gsList" id="gsList" role="listbox" aria-label="Treffer"></ul></div>`;
    document.body.appendChild(box);
    input = box.querySelector(".gsInput"); list = box.querySelector(".gsList");
    box.addEventListener("click", (e)=>{ if(e.target.closest("[data-gs-close]")) close(); });
    input.addEventListener("input", render);
    input.addEventListener("keydown", (e)=>{
      const items = [...list.querySelectorAll("a")]; const i = items.indexOf(document.activeElement);
      if(e.key === "ArrowDown"){ e.preventDefault(); items[0]?.focus(); }
      if(e.key === "Enter"){ const a = items[0]; if(a){ e.preventDefault(); location.href = a.getAttribute("href"); } }
      if(e.key === "Escape"){ e.preventDefault(); close(); }
      void i;
    });
    list.addEventListener("keydown", (e)=>{
      const items = [...list.querySelectorAll("a")], i = items.indexOf(document.activeElement);
      if(e.key === "ArrowDown"){ e.preventDefault(); items[Math.min(items.length - 1, i + 1)]?.focus(); }
      if(e.key === "ArrowUp"){ e.preventDefault(); i <= 0 ? input.focus() : items[i - 1].focus(); }
      if(e.key === "Escape"){ e.preventDefault(); close(); }
    });
  }
  function row(href, title, sub, kind){ return `<li role="none"><a role="option" class="gsRow pressable" href="${esc(href)}"><span class="gsKind">${esc(kind)}</span><span class="gsText"><span class="gsTitle">${esc(title)}</span>${sub ? `<span class="gsSub">${esc(sub)}</span>` : ""}</span></a></li>`; }
  function render(){
    const q = (input.value || "").trim();
    if(!q){
      const recent = (read("kochbuch.ui.recentSearch", []) || []).slice(0, 3);
      list.innerHTML = PAGES.slice(0, 6).map(([t, h])=> row(h, t, "", "Bereich")).join("") + recent.map((t)=> row(`/rezeptindex/?q=${encodeURIComponent(t)}`, t, "Letzte Suche", "Suche")).join("");
      return;
    }
    const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
    const hit = (f, w)=> terms.every((t)=> F ? F.match(t, f, w) : f.includes(t));
    const recs = (data || []).map((r)=>{ const inTitle = terms.every((t)=> F ? F.fold(r.t).includes(F.fold(t)) : r.t.toLowerCase().includes(t)); return { r, ok: inTitle || hit(r.f, r.w), score: inTitle ? 0 : 1 }; })
      .filter((x)=> x.ok).sort((a, b)=> a.score - b.score || a.r.t.localeCompare(b.r.t, "de")).slice(0, 8);
    const pages = PAGES.filter(([t, , k])=> hit(F ? F.fold(`${t} ${k}`) : `${t} ${k}`.toLowerCase(), null)).slice(0, 4);
    // 50er-Liste 4 Nr. 41: auch in den eigenen Notizen suchen („scharfer“ findet das Rezept mit der Notiz „nächstes Mal schärfer“)
    const notes = read("kochbuch.notes", {}) || {}, byIdN = new Map((data || []).map((r)=> [r.id, r]));
    const noteHits = Object.entries(notes).filter(([id, n])=> n && n.text && byIdN.has(id) && !recs.some((x)=> x.r.id === id) && hit(F ? F.fold(n.text) : String(n.text).toLowerCase(), null)).slice(0, 3);
    const shop = (read("kochbuch.shopping", []) || []).filter((e)=> e && !e.checked && hit(F ? F.fold(e.item) : String(e.item).toLowerCase(), null)).slice(0, 3);
    const plan = read("kochbuch.plan", {}) || {}, today = new Date().toISOString().slice(0, 10), byId = new Map((data || []).map((r)=> [r.id, r]));
    const planned = Object.keys(plan).filter((k)=> k >= today).sort().flatMap((k)=> (plan[k] || []).map((e)=> ({ k, r: byId.get(e.id) }))).filter((x)=> x.r && recs.some((y)=> y.r.id === x.r.id)).slice(0, 2);
    const day = (k)=> new Date(k + "T12:00:00").toLocaleDateString("de-DE", { weekday: "long", day: "numeric", month: "long" });
    let html = recs.map(({ r })=> row(r.id, r.t, r.z, "Rezept")).join("");
    html += planned.map((x)=> row("/wochenplan/", x.r.t, `Geplant: ${day(x.k)}`, "Plan")).join("");
    html += noteHits.map(([id, n])=> row(id, byIdN.get(id).t, String(n.text).split("\n").pop().slice(0, 70), "Notiz")).join("");
    html += shop.map((e)=> row("/shopping/", e.item, "steht auf der Einkaufsliste", "Liste")).join("");
    html += pages.map(([t, h])=> row(h, t, "", "Bereich")).join("");
    if(recs.length) html += row(`/rezeptindex/?q=${encodeURIComponent(q)}`, `Alle Treffer für „${q}“`, "in der Rezeptliste", "Suche");
    list.innerHTML = html || `<li class="gsEmpty">Nichts gefunden.</li>`;
  }
  function open(){
    if(!box) build();
    last = document.activeElement;
    box.hidden = false; document.documentElement.classList.add("gsOpen");
    input.value = ""; render();
    load().then(()=> render());
    requestAnimationFrame(()=> input.focus());
  }
  function close(){
    if(!box || box.hidden) return;
    box.hidden = true; document.documentElement.classList.remove("gsOpen");
    try{ last && last.focus && last.focus(); }catch{}
  }
  window.KOCHBUCH_GSEARCH_OPEN = open;
})();
