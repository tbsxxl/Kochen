// „Dein Kochjahr“ (Dez. 2026, Wunsch des Besitzers; /rueckblick/): Rückblick aus den Daten dieses Geräts bzw. Profils –
// kochbuch.stats (history = Zeitpunkte von „Gekocht“) und kochbuch.notes (Sterne). Jahr = aktuelles; im Januar/Februar das
// vergangene, solange das neue noch fast leer ist. Kapitel als große Karten, blenden beim Scrollen ein (nur transform/opacity).
(()=>{
  "use strict";
  const host = document.getElementById("yr"), dataEl = document.getElementById("allRecipesJson"), U = window.KOCHBUCH_UTILS;
  if(!host || !dataEl) return;
  let recipes = []; try{ recipes = JSON.parse(dataEl.textContent || "[]"); }catch{ return; }
  const byId = new Map(recipes.map((r)=> [r.id, r]));
  const norm = (id)=> String(id || "").replace(/^https?:\/\/[^/]+/i, "").replace(/\/+$/, "") + "/";
  const read = (k)=>{ try{ return JSON.parse(localStorage.getItem(k) || "{}") || {}; }catch{ return {}; } };
  const esc = (t)=> String(t ?? "").replace(/[&<>"]/g, (c)=> ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const MON = ["Jan", "Feb", "Mär", "Apr", "Mai", "Jun", "Jul", "Aug", "Sep", "Okt", "Nov", "Dez"];
  const MONL = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];
  const WD = ["Sonntag", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"];
  const STAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5l2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.8l-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z" fill="currentColor"/></svg>';
  const n = (x)=> Number(x).toLocaleString("de-DE");
  const img = (r, cls, sizes)=> r && r.image ? `<img class="${cls}" src="${esc(r.image)}" srcset="${esc(r.srcset || "")}" sizes="${sizes}" alt="" loading="lazy">` : `<span class="${cls} yrNoImg"></span>`;

  function collect(year){
    const stats = read("kochbuch.stats"), cooks = [];
    Object.entries(stats).forEach(([id, e])=>{
      const r = byId.get(norm(id)); if(!r || !e) return;
      const hist = Array.isArray(e.history) && e.history.length ? e.history : (e.lastCooked ? [e.lastCooked] : []);
      hist.forEach((iso)=>{ const d = new Date(iso); if(!isNaN(d)) cooks.push({ r, d, first: false }); });
    });
    cooks.sort((a, b)=> a.d - b.d);
    const seen = new Set();
    cooks.forEach((c)=>{ if(!seen.has(c.r.id)){ c.first = true; seen.add(c.r.id); } });
    return cooks.filter((c)=> c.d.getFullYear() === year);
  }

  const now = new Date();
  let year = now.getFullYear(), cooks = collect(year);
  if(now.getMonth() <= 1 && cooks.length < 3){ const prev = collect(year - 1); if(prev.length){ year -= 1; cooks = prev; } }

  if(!cooks.length){
    host.innerHTML = `<section class="yrCard yrField yrIn"><p class="yrKick">Dein Kochjahr ${year}</p><p class="yrBig">Noch leer.</p>
      <p class="yrText">Tipp nach dem Kochen auf „Fertig“ (oder im Rezept auf „Gekocht“) – dann füllt sich dein Rückblick mit jedem Gericht.</p>
      <a class="yrBtn" href="/rezeptindex/">Rezept aussuchen</a></section>`;
    return;
  }

  // Zahlen
  const count = new Map(); cooks.forEach((c)=> count.set(c.r.id, (count.get(c.r.id) || 0) + 1));
  const top = [...count.entries()].sort((a, b)=> b[1] - a[1] || byId.get(a[0]).title.localeCompare(byId.get(b[0]).title, "de")).slice(0, 5).map(([id, k])=> ({ r: byId.get(id), k }));
  const distinct = count.size, fresh = cooks.filter((c)=> c.first).length;
  const minutes = cooks.reduce((s, c)=> s + (U ? U.timeParts(c.r.time).active : 0), 0);
  const catN = new Map(); cooks.forEach((c)=> c.r.category && catN.set(c.r.category, (catN.get(c.r.category) || 0) + 1));
  const [favCat, favCatN] = [...catN.entries()].sort((a, b)=> b[1] - a[1])[0] || ["", 0];
  const wdN = Array(7).fill(0); cooks.forEach((c)=> wdN[c.d.getDay()]++);
  const favWd = wdN.indexOf(Math.max(...wdN));
  const monN = Array(12).fill(0); cooks.forEach((c)=> monN[c.d.getMonth()]++);
  const maxMon = Math.max(...monN), bestMon = monN.indexOf(maxMon);
  const lastMon = year === now.getFullYear() ? now.getMonth() : 11;
  const notes = read("kochbuch.notes");
  const rated = [...count.keys()].map((id)=> ({ r: byId.get(id), s: Number(notes[id]?.rating || notes[id.replace(/\/$/, "")]?.rating || 0), k: count.get(id) }))
    .filter((x)=> x.s > 0).sort((a, b)=> b.s - a.s || b.k - a.k)[0];

  const hours = Math.round(minutes / 60);
  const cards = [];
  cards.push(`<section class="yrCard yrField"><p class="yrKick">Rückblick</p><p class="yrYear">${year}</p><p class="yrText">Was in deiner Küche los war – gezählt bei jedem „Gekocht“.</p></section>`);
  cards.push(`<section class="yrCard"><p class="yrKick">Gekocht</p><p class="yrBig"><span class="yrNum">${n(cooks.length)}</span>-mal</p>
    <p class="yrText"><b>${n(distinct)}</b> verschiedene Gerichte${fresh ? `, <b>${n(fresh)}</b> davon zum ersten Mal` : ""}.</p></section>`);
  if(top.length){
    const [a, ...rest] = top;
    cards.push(`<section class="yrCard yrTop"><p class="yrKick">Deine Nummer eins</p>
      <a class="yrHero" href="${esc(a.r.id)}">${img(a.r, "yrHeroImg", "(min-width: 700px) 640px, 100vw")}<span class="yrHeroText"><b>${esc(a.r.title)}</b><span>${n(a.k)}-mal gekocht</span></span></a>
      ${rest.length ? `<ol class="yrList" start="2">${rest.map((x)=> `<li><a href="${esc(x.r.id)}">${img(x.r, "yrThumb", "56px")}<span class="yrLiT">${esc(x.r.title)}</span><span class="yrLiN">${n(x.k)}×</span></a></li>`).join("")}</ol>` : ""}</section>`);
  }
  if(hours >= 1) cards.push(`<section class="yrCard yrField"><p class="yrKick">Am Herd</p><p class="yrBig">ca. <span class="yrNum">${n(hours)}</span> Std</p>
    <p class="yrText">${hours >= 24 ? `Das sind gut ${n(Math.round(hours / 24 * 10) / 10)} Tage am Stück.` : "Gerechnet aus den Kochzeiten der Rezepte."}</p></section>`);
  if(favCat) cards.push(`<section class="yrCard"><p class="yrKick">Lieblingsrichtung</p><p class="yrBig yrWord">${esc(favCat)}</p>
    <p class="yrText">${n(favCatN)}-mal – und am liebsten kochst du am <b>${WD[favWd]}</b>.</p></section>`);
  cards.push(`<section class="yrCard"><p class="yrKick">Übers Jahr</p><p class="yrText yrLead">Am meisten im <b>${MONL[bestMon]}</b> (${n(maxMon)}-mal).</p>
    <div class="yrBars" role="img" aria-label="${MONL.map((m, i)=> `${m}: ${monN[i]}`).join(", ")}">${monN.map((v, i)=> `<div class="yrBar${i === bestMon ? " isMax" : ""}${i > lastMon ? " isFuture" : ""}"><span class="yrBarV" style="--h:${maxMon ? v / maxMon : 0}"></span><span class="yrBarL" aria-hidden="true">${MON[i].charAt(0)}</span></div>`).join("")}</div></section>`);
  if(rated) cards.push(`<section class="yrCard yrTop"><p class="yrKick">Am besten bewertet</p>
    <a class="yrHero" href="${esc(rated.r.id)}">${img(rated.r, "yrHeroImg", "(min-width: 700px) 640px, 100vw")}<span class="yrHeroText"><b>${esc(rated.r.title)}</b><span class="yrStars" aria-label="${rated.s} von 5 Sternen">${STAR.repeat(rated.s)}</span></span></a></section>`);
  const waiting = recipes.length - Object.keys(read("kochbuch.stats")).filter((id)=> byId.has(norm(id)) && (read("kochbuch.stats")[id]?.cookedCount || 0) > 0).length;
  cards.push(`<section class="yrCard yrField"><p class="yrKick">Und jetzt?</p><p class="yrBig">Auf ein leckeres ${year + 1}.</p>
    ${waiting > 0 ? `<p class="yrText">${n(waiting)} Rezepte im Kochbuch hast du noch nie gekocht.</p>` : ""}
    <div class="yrBtns"><button class="yrBtn" type="button" id="yrShare">Teilen</button><a class="yrBtn yrBtnGhost" href="/rezeptindex/">Rezepte ansehen</a></div></section>`);
  host.innerHTML = cards.join("");

  // Eigene Fotos dieses Jahres (nur auf diesem Gerät, my-photos.js) – als Karte vor „Und jetzt?“
  window.KOCHBUCH_MYPHOTOS?.all().then((all)=>{
    const mine = all.filter((p)=> new Date(p.t).getFullYear() === year && byId.has(norm(p.rid))).slice(0, 9);
    if(!mine.length || !host.lastElementChild) return;
    host.lastElementChild.insertAdjacentHTML("beforebegin", `<section class="yrCard yrIn"><p class="yrKick">So sah’s bei dir aus</p><p class="yrBig"><span class="yrNum">${n(mine.length)}</span> ${mine.length === 1 ? "Foto" : "Fotos"}</p>
      <div class="yrPhotos">${mine.map((p)=> `<a href="${esc(norm(p.rid))}" aria-label="${esc(byId.get(norm(p.rid)).title)}"><img src="${URL.createObjectURL(p.blob)}" alt=""></a>`).join("")}</div></section>`);
  });

  document.getElementById("yrShare")?.addEventListener("click", async ()=>{
    const text = [`Mein Kochjahr ${year}`, `${cooks.length}-mal gekocht, ${distinct} verschiedene Gerichte`, top[0] ? `Nummer eins: ${top[0].r.title} (${top[0].k}×)` : "",
      favCat ? `Lieblingsrichtung: ${favCat}` : "", hours >= 1 ? `ca. ${hours} Std am Herd` : ""].filter(Boolean).join("\n");
    try{ if(navigator.share) await navigator.share({ text }); else { await navigator.clipboard.writeText(text); window.KOCHBUCH_UI?.toast?.("Kopiert"); } }catch{}
  });

  // Einblenden beim Scrollen (Bewegung reduzieren: sofort sichtbar)
  const els = [...host.querySelectorAll(".yrCard")];
  if(matchMedia("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window)){ els.forEach((e)=> e.classList.add("yrIn")); return; }
  const io = new IntersectionObserver((es)=> es.forEach((e)=>{ if(e.isIntersecting){ e.target.classList.add("yrIn"); io.unobserve(e.target); } }), { rootMargin: "0px 0px -12% 0px" });
  els.forEach((e)=> io.observe(e));
})();
