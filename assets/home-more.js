// Startseite (Dez. 2026, in allen Skins, unter „Weiterkochen“):
//  (steht nach den Kategorien, vor den Favoriten)
//  – Kühlschrank-Reste (`KOCHBUCH_UTILS.fridge`): „Heute noch essen: Dal · 2 Portionen“, Antippen öffnet das Rezept, „Gegessen“ nimmt es heraus
//  – „Nochmal kochen?“: bis zu drei Rezepte mit ★ 4–5, zuletzt vor mehr als 60 Tagen gekocht (kochbuch.notes + kochbuch.stats)
(()=>{
  "use strict";
  const U = window.KOCHBUCH_UTILS, host = document.getElementById("homeMore"), dataEl = document.getElementById("allRecipesJson");
  if(!U || !host || !dataEl) return;
  let recipes = []; try{ recipes = (window.KOCHBUCH_RD || (window.KOCHBUCH_RD = JSON.parse(dataEl.textContent || "[]"))).slice(); /* Opt-50 Nr. 9: einmal lesen, Startseiten-Skripte teilen */ }catch{ return; }
  const byId = new Map(recipes.map((r)=> [r.id, r]));
  const read = (k, d)=>{ try{ return JSON.parse(localStorage.getItem(k) || "null") ?? d; }catch{ return d; } };
  const esc = (t)=> String(t ?? "").replace(/[&<>"]/g, (c)=> ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const ago = (iso)=>{ const d = Math.round((Date.now() - Date.parse(iso)) / 864e5); return d >= 60 ? `vor ${Math.round(d / 30)} Monaten` : `vor ${d} Tagen`; };
  const CHEV = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const CHECK = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const STAR = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5l2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.8l-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z" fill="currentColor"/></svg>';

  function row(r, sub, extra){
    const img = r && r.image ? `<img decoding="async" class="hmImg" src="${esc(r.image)}" srcset="${esc(r.srcset || "")}" sizes="52px" alt="" loading="lazy">` : `<span class="hmImg" aria-hidden="true"></span>`;
    return `<li class="hmRow"><a class="hmLink pressable" href="${esc(r.id)}">${img}<span class="hmText"><span class="hmTitle">${esc(r.title)}</span><span class="hmSub">${sub}</span></span>${extra ? "" : CHEV}</a>${extra || ""}</li>`;
  }
  function render(){
    const fr = U.fridge ? U.fridge.get() : {};
    const fItems = Object.entries(fr).filter(([, e])=> e && e.portions > 0).sort((a, b)=> U.fridge.left(a[1]) - U.fridge.left(b[1]));
    const notes = read("kochbuch.notes", {}) || {}, stats = read("kochbuch.stats", {}) || {};
    const again = Object.keys(notes).filter((id)=> byId.has(id) && (notes[id]?.rating || 0) >= 4 && stats[id]?.lastCooked && Date.now() - Date.parse(stats[id].lastCooked) > 60 * 864e5 && !fr[id])
      .sort((a, b)=> (notes[b].rating - notes[a].rating) || (Date.parse(stats[a].lastCooked) - Date.parse(stats[b].lastCooked))).slice(0, 3);
    let html = "";
    // Willkommen (Dez. 2026, G69): neues Profil (angemeldet, noch nichts gekocht/geplant) sieht einmal drei Schritte – Profil, Haushalt,
    // Mitteilungen – mit Haken für Erledigtes; „Alles klar“ blendet aus
    const prof = read("kochbuch.profile", null), onb = read("kochbuch.ui.onboarded", null);
    if(prof && prof.name && !onb && !Object.keys(stats).length && !Object.keys(read("kochbuch.plan", {}) || {}).length){
      const hh = !!(prof.household && (prof.household.members || []).length > 1);
      const push = typeof Notification !== "undefined" && Notification.permission === "granted";
      const step = (done, n, title, sub, href)=> `<li class="hmRow"><a class="hmLink pressable" href="${href}"><span class="onbN${done ? " isDone" : ""}" aria-hidden="true">${done ? CHECK : n}</span><span class="hmText"><span class="hmTitle">${title}${done ? '<span class="srOnly"> – erledigt</span>' : ""}</span><span class="hmSub">${sub}</span></span>${CHEV}</a></li>`;
      html += `<section class="onboard" aria-labelledby="onbT"><h2 class="homeSectionTitle" id="onbT">Willkommen, ${esc(prof.name)}</h2><ul class="hmList">`
        + step(true, 1, "Profil angelegt", "Favoriten, Plan und Liste sind jetzt auf all deinen Geräten gleich", "/konto/")
        + step(hh, 2, hh ? "Im Haushalt" : "Haushalt", hh ? "Einkaufsliste, Wochenplan und Wünsche teilt ihr" : "Einkaufsliste und Wochenplan mit anderen teilen", "/konto/#householdCard")
        + step(push, 3, "Mitteilungen", push ? "Timer und Erinnerungen kommen auch bei gesperrtem Bildschirm" : "Damit Timer auch bei gesperrtem Bildschirm klingeln", "/konto/#pushCard")
        + `</ul><button class="btn btnGhost onboardOk" type="button" data-onb-ok>Alles klar</button></section>`;
    }
    // ---------- 50er-Liste 3, Startseite (Dez. 2026) ----------
    // Nr. 17/18: Woche Mo–So mit Punkten für geplante Tage, darunter „Diese Woche 3× gekocht“
    const P = (U.plan && U.plan.get()) || {}, today = new Date(); today.setHours(0, 0, 0, 0);
    const mon = new Date(today); mon.setDate(today.getDate() - ((today.getDay() + 6) % 7));
    const WD = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
    let cookedWeek = 0;
    for(const e of Object.values(stats)) for(const h of (e && e.history) || []){ const t = Date.parse(h); if(t >= mon.getTime() && t < mon.getTime() + 7 * 864e5) cookedWeek++; }
    const days = WD.map((w, i)=>{
      const d = new Date(mon); d.setDate(mon.getDate() + i);
      const k = U.plan.key(d), n = (P[k] || []).length, isT = d.getTime() === today.getTime(), past = d < today;
      const names = (P[k] || []).map((x)=> (byId.get(x.id) || {}).title).filter(Boolean).join(", ");
      return `<a class="wkDay${isT ? " isToday" : ""}${past ? " isPast" : ""}${n ? " hasPlan" : ""}" href="/wochenplan/?tag=${k}" aria-label="${w} ${d.getDate()}.${isT ? ", heute" : ""}${n ? `: ${esc(names || n + " geplant")}` : ", nichts geplant"}"${isT ? ' aria-current="date"' : ""}><span class="wkW">${w}</span><span class="wkN num">${d.getDate()}</span><span class="wkDot" aria-hidden="true"></span></a>`;
    }).join("");
    const planned = WD.filter((_, i)=>{ const d = new Date(mon); d.setDate(mon.getDate() + i); return (P[U.plan.key(d)] || []).length; }).length;
    // 50er-Liste 4 Nr. 18: Kochserie – an wie vielen Tagen hintereinander (bis heute bzw. gestern) gekocht
    const cookedDays = new Set(); for(const e of Object.values(stats)) for(const h of (e && e.history) || []) cookedDays.add(U.plan.key(new Date(h)));
    let streak = 0; { const d = new Date(today); if(!cookedDays.has(U.plan.key(d))) d.setDate(d.getDate() - 1); while(cookedDays.has(U.plan.key(d)) && streak < 60){ streak++; d.setDate(d.getDate() - 1); } }
    html += `<section class="wkStrip" aria-label="Diese Woche"><div class="wkDays">${days}</div><p class="wkSum">${planned ? `${planned} von 7 Tagen geplant` : "Noch nichts geplant"}${cookedWeek ? ` · diese Woche ${cookedWeek}× gekocht` : ""}${streak >= 3 ? ` · ${streak} Tage in Folge` : ""}</p></section>`;
    // Nr. 22: Heute vor einem Jahr gekocht
    const ly = new Date(today); ly.setFullYear(today.getFullYear() - 1);
    const lyKey = U.plan.key(ly);
    const yearAgo = Object.keys(stats).filter((id)=> byId.has(id) && ((stats[id] && stats[id].history) || []).some((h)=> U.plan.key(new Date(h)) === lyKey));
    if(yearAgo.length){
      html += `<div class="homeSectionHead"><h2 class="homeSectionTitle">Heute vor einem Jahr</h2></div><ul class="hmList">` + yearAgo.slice(0, 2).map((id)=> row(byId.get(id), `gekocht am ${ly.toLocaleDateString("de-DE", { day: "numeric", month: "long", year: "numeric" })}`)).join("") + `</ul>`;
    }
    // Nr. 19: abends ohne Plan ein schnelles Gericht (≤ 30 Min ohne Wartezeit, ohne „Ohne …“, nicht in den letzten 10 Tagen gekocht)
    const avoidL = U.avoid ? U.avoid.get() : [];
    const okAvoid = (r)=> !avoidL.length || !U.avoid.hits([r.title, ...(r.ingredients || []).map((i)=> i && i.item)].join(" "), avoidL).length;
    const notRecent = (r, d)=> !(stats[r.id] && stats[r.id].lastCooked && Date.now() - Date.parse(stats[r.id].lastCooked) < d * 864e5);
    const dayPick = (list, salt)=> list.map((r, i)=> ({ r, k: ((i + 7) * 2654435761 + (dayN0 + salt) * 40503) % 1000 })).sort((a, b)=> a.k - b.k).map((x)=> x.r);
    const dayN0 = Math.floor(Date.now() / 864e5), hour = new Date().getHours();
    const tKey = U.plan.key(today);
    if(hour >= 16 && hour < 22 && !(P[tKey] || []).length){
      const quick = dayPick(recipes.filter((r)=>{ const tp = U.timeParts(r.time || ""); return r.image && tp.active && tp.active <= 30 && !tp.wait && okAvoid(r) && notRecent(r, 10) && !/Süßes|Saucen/.test(r.category || ""); }), 1)[0];
      if(quick) html += `<div class="homeSectionHead"><h2 class="homeSectionTitle">Schnell was für heute Abend</h2></div><ul class="hmList">${row(quick, esc([quick.time, quick.category].filter(Boolean).join(" · ")))}</ul>`;
    }
    // Nr. 21: Freitag/Samstag ein Wochenendprojekt (nicht in den letzten 30 Tagen gekocht)
    const wd = today.getDay();
    if(wd === 5 || wd === 6){
      const proj = dayPick(recipes.filter((r)=> r.image && [r.category, ...(r.categories || [])].includes("Wochenendprojekt") && okAvoid(r) && notRecent(r, 30)), 3)[0];
      if(proj) html += `<div class="homeSectionHead"><h2 class="homeSectionTitle">Projekt fürs Wochenende</h2></div><ul class="hmList">${row(proj, esc([proj.time, wd === 5 ? "Zutaten am Samstag holen" : "heute oder morgen"].filter(Boolean).join(" · ")))}</ul>`;
    }
    // 50er-Liste 4 Nr. 17: Lieblingsgericht des Monats (mindestens zweimal in diesem Monat gekocht)
    const mStart = new Date(today.getFullYear(), today.getMonth(), 1).getTime();
    const monthTop = Object.entries(stats).map(([id, e])=> [id, ((e && e.history) || []).filter((h)=> Date.parse(h) >= mStart).length]).filter(([id, n])=> n >= 2 && byId.has(id)).sort((a, b)=> b[1] - a[1])[0];
    if(monthTop) html += `<div class="homeSectionHead"><h2 class="homeSectionTitle">Dein Gericht im ${today.toLocaleDateString("de-DE", { month: "long" })}</h2></div><ul class="hmList">${row(byId.get(monthTop[0]), `${monthTop[1]}× gekocht in diesem Monat`)}</ul>`;
    // Nr. 19: täglich ein Favorit, der länger als 14 Tage nicht dran war
    const favs = dayPick(recipes.filter((r)=> stats[r.id] && stats[r.id].favorite && notRecent(r, 14) && okAvoid(r)), 5);
    if(favs.length && !(monthTop && favs[0].id === monthTop[0])) html += `<div class="homeSectionHead"><h2 class="homeSectionTitle">Aus deinen Favoriten</h2></div><ul class="hmList">${row(favs[0], esc([favs[0].time, stats[favs[0].id].lastCooked ? "zuletzt " + ago(stats[favs[0].id].lastCooked) : ""].filter(Boolean).join(" · ")))}</ul>`;
    // Nr. 20/21: Kühltruhe und offene Wünsche als ruhige Zeilen
    const frz = read("kochbuch.freezer", {}) || {}, frzN = Object.values(frz).reduce((a, e)=> a + (Number(e && e.portions) || 0), 0);
    const frzShown = document.getElementById("freezerSection")?.hidden === false;   // Opt-50 Nr. 37: steht schon als Abschnitt „Aus der Kühltruhe“
    if(frzN && !frzShown) html += `<a class="seasonLine pressable" href="/kuehltruhe/"><span class="slK">In der Kühltruhe</span><span class="slV">${frzN} ${frzN === 1 ? "Portion" : "Portionen"}</span>${CHEV}</a>`;
    const wishes = read("kochbuch.wishes", {}) || {}, wishOpen = Object.keys(wishes).filter((id)=> byId.has(id)).length;
    if(wishOpen) html += `<a class="seasonLine pressable" href="/wochenplan/"><span class="slK">Gewünscht</span><span class="slV">${wishOpen} ${wishOpen === 1 ? "Gericht wartet" : "Gerichte warten"} auf einen Tag</span>${CHEV}</a>`;
    // Nr. 20: Saison-Zeile mit Link
    const sea = U.seasonList ? U.seasonList().slice(0, 4) : [];
    if(sea.length) html += `<a class="seasonLine pressable" href="/saison/"><span class="slK">Jetzt Saison</span><span class="slV">${esc(sea.join(", "))}</span>${CHEV}</a>`;
    // 50er-Liste 3 Nr. 46: „Neu in der App“ – einmal je Fassung (NEWS.id hochzählen, wenn es Neues zu zeigen gibt), „Alles klar“ blendet aus
    const NEWS = { id: "2026-12-25b", items: ["Zutat lange drücken = nur sie auf die Liste; Schritt lange drücken = Kochmodus ab dort", "Wochenplan: Haken „gekocht“, „Anderes Gericht vorschlagen“ im Langdruck-Menü, vergangene Tage eingeklappt", "Einkaufsliste als Link teilen, Artikel als wichtig markieren", "Rezeptliste: „Wenige Zutaten“, „★ 4+“, „Zufällig“ und „Geplant: Mi“ an den Karten"] };
    const seenNews = read("kochbuch.ui.newsSeen", "");
    if(seenNews !== NEWS.id && (Object.keys(stats).length || Object.keys(read("kochbuch.plan", {}) || {}).length)){
      html += `<section class="newsCard" aria-labelledby="newsT"><h2 class="homeSectionTitle" id="newsT">Neu in der App</h2><ul class="newsList">${NEWS.items.map((t)=> `<li>${esc(t)}</li>`).join("")}</ul><button class="btn btnGhost newsOk" type="button" data-news-ok="${NEWS.id}">Alles klar</button></section>`;
    }
    // Nr. 45: ohne Profil liegen alle Daten nur auf dem Gerät – alle 30 Tage an eine Sicherung erinnern
    const lastB = Number(read("kochbuch.ui.lastBackup", 0)) || 0, lastR = Number(read("kochbuch.ui.backupAsk", 0)) || 0;
    if(!(prof && prof.name) && Object.keys(stats).length >= 3 && Date.now() - lastB > 30 * 864e5 && Date.now() - lastR > 30 * 864e5){
      html += `<section class="backupAsk" aria-labelledby="bkT"><h2 class="homeSectionTitle" id="bkT">Daten sichern</h2><p class="sub">Ohne Profil liegen Favoriten, Plan und Notizen nur auf diesem Gerät.</p><div class="backupAskBtns"><a class="btn pressable" href="/backup/" data-backup-go>Jetzt sichern</a><button class="btn btnGhost pressable" type="button" data-backup-later>Später</button></div></section>`;
    }
    if(fItems.length){
      const urgent = fItems.some(([, e])=> U.fridge.left(e) <= 0);
      html += `<div class="homeSectionHead"><h2 class="homeSectionTitle">${urgent ? "Heute noch essen" : "Im Kühlschrank"}</h2></div><ul class="hmList">` + fItems.map(([id, e])=>{
        const r = byId.get(id) || { id, title: e.title || "Reste" };
        const n = Number(e.portions) || 1;
        const sub = `${n} ${n === 1 ? "Portion" : "Portionen"} · ${esc(U.fridge.label(e))}`;
        return row(r, sub, `<button class="hmEat pressable" type="button" data-eat="${esc(id)}">Gegessen</button>`);
      }).join("") + `</ul>`;
    }
    // Bald verbrauchen (D37): frisch Gekauftes, das bald weg muss – mit passenden Rezepten
    const soon = U.fresh ? U.fresh.soon().slice(0, 4) : [];
    if(soon.length){
      html += `<div class="homeSectionHead"><h2 class="homeSectionTitle">Bald verbrauchen</h2></div><ul class="hmList">` + soon.map((e)=>{
        const word = String(e.item).toLowerCase().split(/[ ,(]/)[0];
        const n = recipes.filter((r)=> (r.ingredients || []).some((i)=> String(i && i.item || "").toLowerCase().includes(word))).length;
        const sub = `${e.age === 1 ? "seit gestern" : `seit ${e.age} Tagen`} da${n ? ` · in ${n} ${n === 1 ? "Rezept" : "Rezepten"}` : ""}`;
        return `<li class="hmRow"><a class="hmLink pressable" href="/rezeptindex/?q=${encodeURIComponent(word)}"><span class="hmImg hmFresh" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10z"/><path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12"/></svg></span><span class="hmText"><span class="hmTitle">${esc(e.item)}</span><span class="hmSub">${esc(sub)}</span></span></a><button class="hmEat pressable" type="button" data-fresh="${esc(e.k)}">Verbraucht</button></li>`;
      }).join("") + `</ul>`;
    }
    // Zuletzt angesehen (Dez. 2026, B11): die letzten drei geöffneten Rezepte (kochbuch.ui.recent, nur Gerät)
    const recent = (read("kochbuch.ui.recent", []) || []).filter((id)=> byId.has(id)).slice(0, 3);
    if(recent.length >= 2){
      html += `<div class="homeSectionHead"><h2 class="homeSectionTitle">Zuletzt angesehen</h2></div><ul class="hmList">` + recent.map((id)=>{ const r = byId.get(id); return row(r, esc([r.category, r.time].filter(Boolean).join(" · "))); }).join("") + `</ul>`;
    }
    // Neu für dich (Dez. 2026, E55): Rezepte der letzten 45 Tage (Front Matter `date`), noch nie gekocht – die neuesten drei
    const fresh45 = Date.now() - 45 * 864e5;
    const newer = recipes.filter((r)=> r.date && Date.parse(r.date) >= fresh45 && !Number(stats[r.id]?.cookedCount)).sort((a, b)=> String(b.date).localeCompare(String(a.date))).slice(0, 3);
    if(newer.length){
      const ago2 = (d)=>{ const n = Math.max(0, Math.round((Date.now() - Date.parse(d)) / 864e5)); return n === 0 ? "heute neu" : n === 1 ? "seit gestern" : `seit ${n} Tagen`; };
      html += `<div class="homeSectionHead"><h2 class="homeSectionTitle">Neu für dich</h2></div><ul class="hmList">` + newer.map((r)=> row(r, `${esc(ago2(r.date))} im Kochbuch${r.time ? " · " + esc(r.time) : ""}`)).join("") + `</ul>`;
    }
    // Zur Jahreszeit (Dez. 2026, E56): je Monat ein Thema aus Kategorien/Tags; täglich wechselnde Auswahl von drei Rezepten
    const M = new Date().getMonth(), THEME = [
      ["Wärmendes für den Januar", /Suppen & Eintöpfe|Schmorgerichte|Curry/], ["Gemütlich im Februar", /Schmorgerichte|Pasta|Suppen & Eintöpfe/],
      ["Frisch in den März", /Bowls & Salate|Schnell|Vegetarisch/], ["Leicht im April", /Bowls & Salate|Fisch|Schnell/],
      ["Mai: draußen essen", /Burger & Sandwiches|Bowls & Salate|Fisch/], ["Sommerküche im Juni", /Bowls & Salate|Burger & Sandwiches|Mexikanisch/],
      ["Heiße Tage im Juli", /Bowls & Salate|Schnell|Asiatisch/], ["Grillzeit im August", /Burger & Sandwiches|Mexikanisch|Amerikanisch/],
      ["Herbstanfang im September", /Pasta|Curry|Suppen & Eintöpfe/], ["Oktober: Schmoren und Kürbis", /Suppen & Eintöpfe|Schmorgerichte|Curry/],
      ["November: Soulfood", /Schmorgerichte|Pasta|Knusprig & Frittiert/], ["Festlich im Dezember", /Schmorgerichte|Wochenendprojekt|Süßes & Backen|Ente/]
    ][M];
    const dayN = Math.floor(Date.now() / 864e5);
    const pool = recipes.filter((r)=> THEME[1].test([r.category, ...(r.categories || [])].join("|")) && r.image && !newer.some((x)=> x.id === r.id));
    const pickSeason = pool.map((r, i)=> ({ r, k: ((i + 1) * 2654435761 + dayN * 40503) % 1000 })).sort((a, b)=> a.k - b.k).slice(0, 3).map((x)=> x.r);
    if(pickSeason.length >= 2){
      html += `<div class="homeSectionHead"><h2 class="homeSectionTitle">${esc(THEME[0])}</h2></div><ul class="hmList">` + pickSeason.map((r)=> row(r, esc([r.category, r.time].filter(Boolean).join(" · ")))).join("") + `</ul>`;
    }
    if(again.length){
      html += `<div class="homeSectionHead"><h2 class="homeSectionTitle">Nochmal kochen?</h2></div><ul class="hmList">` + again.map((id)=> row(byId.get(id), `${STAR} ${notes[id].rating} · zuletzt ${ago(stats[id].lastCooked)}`)).join("") + `</ul>`;
    }
    host.innerHTML = html; host.hidden = !html;
  }
  host.addEventListener("click", (ev)=>{
    const nk = ev.target.closest("[data-news-ok]");
    if(nk){ try{ localStorage.setItem("kochbuch.ui.newsSeen", JSON.stringify(nk.dataset.newsOk)); }catch{} render(); return; }
    if(ev.target.closest("[data-backup-later]") || ev.target.closest("[data-backup-go]")){ try{ localStorage.setItem("kochbuch.ui.backupAsk", String(Date.now())); }catch{} if(ev.target.closest("[data-backup-later]")){ render(); return; } }
    if(ev.target.closest("[data-onb-ok]")){ try{ localStorage.setItem("kochbuch.ui.onboarded", JSON.stringify(Date.now())); }catch{} render(); return; }
    const fb = ev.target.closest("[data-fresh]");
    if(fb){ const k = fb.dataset.fresh, before = U.fresh.get()[k]; U.fresh.remove(k); window.KOCHBUCH_UI?.toast?.("Erledigt", { label: "Rückgängig", run: ()=>{ const f = U.fresh.get(); f[k] = before; U.fresh.set(f); } }); return; }
    const b = ev.target.closest("[data-eat]"); if(!b) return;
    const id = b.dataset.eat, before = U.fridge.get()[id];
    U.fridge.remove(id);
    window.KOCHBUCH_UI?.toast?.("Aus dem Kühlschrank genommen", { label: "Rückgängig", run: ()=>{ const f = U.fridge.get(); f[id] = before; U.fridge.set(f); } });
  });
  render();
  window.addEventListener("kochbuch:fridge", render);
  window.addEventListener("kochbuch:fresh", render);
  window.addEventListener("kochbuch:synced", render);
  document.addEventListener("visibilitychange", ()=>{ if(!document.hidden) render(); });
})();
