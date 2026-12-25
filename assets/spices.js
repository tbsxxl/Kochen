// Gewürzschrank (/gewuerzschrank/, Dez. 2026, Wunsch des Besitzers): abhaken, was immer im Schrank steht. Die Auswahl kommt aus
// allen Rezepten (Abteilungen Gewürze & Öle, Backzutaten, Würzsoßen), häufig Gebrauchtes zuerst; Eigenes per Eingabefeld.
// Gespeichert in `kochbuch.spices` (wird mit dem Profil abgeglichen). Wirkung: Vorratscheck hakt es vorab ab, „Zutaten auf
// die Liste“ im Wochenplan lässt es weg (`KOCHBUCH_UTILS.spices`, `mergeIntoShopping`).
(()=>{
  "use strict";
  const U = window.KOCHBUCH_UTILS, SHOP = window.KOCHBUCH_SHOP, UI = window.KOCHBUCH_UI || {};
  const host = document.getElementById("spiceGroups"), dataEl = document.getElementById("spiceRecipes");
  const input = document.getElementById("spiceInput"), addBtn = document.getElementById("spiceAddBtn"), sum = document.getElementById("spiceSummary");
  if(!U || !U.spices || !SHOP || !host || !dataEl) return;
  let recipes = []; try{ recipes = JSON.parse(dataEl.textContent || "[]"); }catch{}

  // Was in den Schrank gehört: Gewürze & Öle ganz, aus Backen nur Grundzutaten, aus Konserven nur Würzsoßen/Pasten/Brühe
  const BAKE = /zucker|mehl|backpulver|natron|vanill|stärke|kakao|hefe|sirup|gelatine/;
  const JAR = /soße|sauce|essig|senf|honig|paste|ketchup|mayo|sambal|sriracha|gochujang|hoisin|tahini|miso|brühe|fond|bouillon|worcester|sirup|ketjap/;
  const GROUPS = [["Gewürze", "Gewürze & Öle"], ["Backzutaten", "Backen & Süßes"], ["Soßen, Pasten & Brühe", "Konserven & Saucen"]];
  const esc = (t)=> String(t ?? "").replace(/[&<>"]/g, (c)=> ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const cap = (t)=> t.charAt(0).toUpperCase() + t.slice(1);

  const found = new Map();   // key → { label, sec, n }
  recipes.forEach((items)=>{
    const seen = new Set();
    (items || []).forEach((raw)=>{
      const name = U.shopName(raw), sec = SHOP.autoSection(name), low = name.toLowerCase();
      if(sec === "Backen & Süßes" && !BAKE.test(low)) return;
      if(sec === "Konserven & Saucen" && (!JAR.test(low) || /gurke/.test(low))) return;
      if(!GROUPS.some((g)=> g[1] === sec)) return;
      const k = U.spices.key(name); if(!k || k.length < 2 || seen.has(k)) return;
      seen.add(k);
      // Anzeige: kürzester Originalname ohne Zusätze („Schwarzer Pfeffer“ statt „pfeffer“)
      const nice = cap((/,[^,]*\soder\s/.test(name) ? name.split(",")[0] : name).replace(/,?\s*aufgeteilt\b/, "").replace(/\(.*?\)/g, " ").split(/\s(?:zum|zur|für|oder|und|aus der)\s/)[0].replace(/,/g, " ").replace(/\s+/g, " ").trim());
      const e = found.get(k) || { label: U.spices.key(nice) === k ? nice : cap(k), sec, n: 0 }; e.n++;
      // Name, der genau dem Schlüssel entspricht („Brauner Zucker“), schlägt den kürzesten („Zucker braun“)
      const exact = (t)=> t.toLowerCase() === k;
      if(U.spices.key(nice) === k && (exact(nice) && !exact(e.label) || nice.length < e.label.length && !exact(e.label))) e.label = nice;
      found.set(k, e);
    });
  });

  const openGroups = new Set();
  function render(){
    const mine = U.spices.get(), q = U.spices.key(input?.value || "");
    // eigene Einträge, die in keinem Rezept vorkommen
    Object.keys(mine).forEach((k)=>{ if(!found.has(k)) found.set(k, { label: cap(k), sec: "Gewürze & Öle", n: 0, own: true }); });
    const n = Object.keys(mine).length;
    if(sum) sum.textContent = n ? `${n} im Schrank – kommt nicht mehr auf die Einkaufsliste.` : "Was du immer da hast, kommt nicht auf die Einkaufsliste.";
    host.innerHTML = "";
    let shown = 0;
    GROUPS.forEach(([title, sec])=>{
      const items = [...found.entries()].filter(([k, e])=> e.sec === sec && (!q || k.includes(q)))
        .sort((a, b)=> (b[1].n - a[1].n) || a[1].label.localeCompare(b[1].label, "de")).map(([k, e])=> ({ k, ...e }));
      if(!items.length) return;
      shown += items.length;
      const wrap = document.createElement("div"); wrap.className = "spiceGroup";
      const have = items.filter((i)=> mine[i.k]).length;
      wrap.innerHTML = `<div class="shopSectionHead"><span>${esc(title)}</span><span class="shopSectionCount">${have} von ${items.length}</span></div><div class="listGroup compactList"></div>`;
      host.appendChild(wrap);
      // Opt-50 Nr. 43: lange Gruppen zuerst kurz (die 12 häufigsten + alles Abgehakte), „Alle n zeigen“ klappt auf; beim Suchen immer alles
      const SHORT = 12, longGroup = !q && items.length > SHORT + 2 && !openGroups.has(sec);
      const list = longGroup ? items.filter((i, idx)=> idx < SHORT || mine[i.k]) : items;
      if(longGroup && list.length < items.length){
        const more = document.createElement("button"); more.type = "button"; more.className = "spiceMore pressable";
        more.textContent = `Alle ${items.length} zeigen`;
        more.addEventListener("click", ()=>{ openGroups.add(sec); render(); });
        wrap.appendChild(more);
      }
      U.renderToggleList(wrap.querySelector(".listGroup"), list, {
        getId: (i)=> i.k, getLabel: (i)=> i.label,
        getSub: (i)=> i.own ? "eigener Eintrag" : `in ${i.n} ${i.n === 1 ? "Rezept" : "Rezepten"}`,
        getRightText: ()=> "", isChecked: (i)=> !!mine[i.k],
        onToggle: (i, _x, now)=>{
          U.spices.toggle(i.label, now); try{ UI.haptic?.("light"); }catch{} render();
          // Abgehakt weg = alle → gleich auf die Einkaufsliste anbieten; nach dem Einkauf kommt es von selbst zurück (`spice`)
          if(!now) UI.toast?.(`${i.label} auf die Einkaufsliste?`, { label: "Ja", run: ()=>{
            let l = []; try{ l = JSON.parse(localStorage.getItem("kochbuch.shopping") || "[]"); }catch{}
            if(!Array.isArray(l)) l = [];
            if(!l.some((x)=> x && !x.checked && U.spices.key(x.item) === i.k)) l.unshift({ item: i.label, qty: null, unit: "", checked: false, spice: true, t: Date.now() });
            try{ localStorage.setItem("kochbuch.shopping", JSON.stringify(l)); }catch{}
            UI.toast?.(`${i.label} steht auf der Einkaufsliste`);
          } });
        }
      });
    });
    if(!shown) host.innerHTML = `<div class="uEmpty"><div class="uEmptyTitle">Nichts gefunden</div><div class="uEmptyText">Mit dem Plus kommt „${esc(input?.value || "")}“ in den Schrank.</div></div>`;
  }
  function add(){
    const t = String(input?.value || "").trim(); if(!t) return;
    U.spices.toggle(t, true); input.value = ""; render();
    UI.toast?.(`${cap(U.spices.key(t))} ist im Schrank`);
  }
  input?.addEventListener("input", render);
  input?.addEventListener("keydown", (e)=>{ if(e.key === "Enter") add(); });
  addBtn?.addEventListener("click", add);
  window.addEventListener("kochbuch:synced", render);
  render();
})();
