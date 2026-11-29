// Skin „Farbenlehre“ (Dez. 2026, neu; Entwurf C aus der Runde mit Farben aus Sanzo Wadas „A Dictionary of Color Combinations“,
// Kombination 190: Elfenbein, Englischrot, Schwarz; docs/skins/farbenlehre.md). Ein Lehrbuch: Elfenbein-Seiten, schwarze Schrift,
// Titel in kräftigem Englischrot (abgedunkelt auf #A4441A, nur für große Schrift). Startseite: `.fbHero` (Name, Datum, Heute, Gericht,
// Kategorien, Alle Rezepte).
(()=>{
  "use strict";
  const esc = (t)=> String(t || "").replace(/[&<>"]/g, (c)=> ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

  function hero(api){
    const host = document.querySelector(".homeGreeting"); if(!host || host.querySelector(".fbHero")) return;
    let counts = {}, total = 0;
    const cc = document.getElementById("homeCatCount");
    try{ counts = JSON.parse(cc?.textContent || "{}"); total = Number(cc?.dataset.total) || 0; }catch{}
    const cats = Object.entries(counts).sort((a, b)=> b[1] - a[1]).slice(0, 4);
    const link = document.getElementById("todayLink");
    const path = link ? new URL(link.href, location.href).pathname : "";
    const r = api.recipes().find((x)=> x.u === path) || {};
    const title = document.getElementById("todayTitle")?.textContent.trim() || r.t || "";
    const date = new Date().toLocaleDateString("de-DE", { weekday: "long", day: "numeric", month: "long" });
    const el = document.createElement("div");
    el.className = "fbHero";
    el.innerHTML = `<p class="fbTop"><span>Tobis Kochbuch</span><span>${esc(date)}</span></p>
      ${title ? `<a class="fbToday" href="${esc(path)}"><span class="fbSmall">Heute für dich</span><b>${esc(title)}</b>${r.s ? `<span class="fbSub">${esc(r.s)}</span>` : ""}${r.z ? `<span class="fbSmall">${esc(r.z)}</span>` : ""}</a>` : ""}
      <a class="fbSmall fbKat" href="/kategorien/">Kategorien</a>
      ${cats.map((c)=> `<a class="fbCat" href="/rezeptindex/?kategorie=${encodeURIComponent(c[0])}">${esc(c[0])}<span>${c[1]}</span></a>`).join("")}
      <a class="fbAll" href="/rezeptindex/">Alle ${total || ""} Rezepte</a>`;
    const brand = host.querySelector(".homeBrand"); if(brand) brand.after(el); else host.prepend(el);
    api.add(()=> el.remove());
    document.body.classList.add("fbHome"); api.add(()=> document.body.classList.remove("fbHome"));
  }

  window.KOCHBUCH_FX.farbenlehre = { start(api){ if(api.home()) hero(api); } };
})();
