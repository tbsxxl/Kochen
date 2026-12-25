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
  const img = (r, cls, sizes)=> r && r.image ? `<img decoding="async" class="${cls}" src="${esc(r.image)}" srcset="${esc(r.srcset || "")}" sizes="${sizes}" alt="" loading="lazy">` : `<span class="${cls} yrNoImg"></span>`;

  // Oktober 2026 zählt nicht (Wunsch des Besitzers): damals wurden alle schon früher gekochten Rezepte auf einmal als „Gekocht“
  // markiert (~60 Einträge). Diese Einträge zählen weiter als „schon einmal gekocht“ (kein „zum ersten Mal“ später), aber nicht im Jahr.
  const SKIP = (d)=> d.getFullYear() === 2026 && d.getMonth() === 9;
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
    return cooks.filter((c)=> c.d.getFullYear() === year && !SKIP(c.d));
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
    <div class="yrBars" role="img" aria-label="${MONL.map((m, i)=> `${m}: ${monN[i]}`).join(", ")}">${monN.map((v, i)=> `<div class="yrBar${i === bestMon ? " isMax" : ""}${i > lastMon || (year === 2026 && i === 9) ? " isFuture" : ""}"><span class="yrBarV" style="--h:${maxMon ? v / maxMon : 0}"></span><span class="yrBarL" aria-hidden="true">${MON[i].charAt(0)}</span></div>`).join("")}</div></section>`);
  if(rated) cards.push(`<section class="yrCard yrTop"><p class="yrKick">Am besten bewertet</p>
    <a class="yrHero" href="${esc(rated.r.id)}">${img(rated.r, "yrHeroImg", "(min-width: 700px) 640px, 100vw")}<span class="yrHeroText"><b>${esc(rated.r.title)}</b><span class="yrStars" aria-label="${rated.s} von 5 Sternen">${STAR.repeat(rated.s)}</span></span></a></section>`);
  const waiting = recipes.length - Object.keys(read("kochbuch.stats")).filter((id)=> byId.has(norm(id)) && (read("kochbuch.stats")[id]?.cookedCount || 0) > 0).length;
  cards.push(`<section class="yrCard yrField"><p class="yrKick">Und jetzt?</p><p class="yrBig">Auf ein leckeres ${year + 1}.</p>
    ${waiting > 0 ? `<p class="yrText">${n(waiting)} Rezepte im Kochbuch hast du noch nie gekocht.</p>` : ""}
    <div class="yrBtns"><button class="yrBtn" type="button" id="yrShareImg">Als Bild teilen</button><button class="yrBtn yrBtnGhost" type="button" id="yrShare">Als Text</button><a class="yrBtn yrBtnGhost" href="/rezeptindex/">Rezepte ansehen</a></div>
    ${year === 2026 ? `<p class="yrText yrNote">Ohne Oktober – da wurden die schon früher gekochten Rezepte nachgetragen.</p>` : ""}</section>`);
  host.innerHTML = cards.join("");

  // Das Jahr in einem Absatz (K100): Claude schreibt aus genau diesen Zahlen einen kurzen persönlichen Text (/api/ai/year);
  // gemerkt je Jahr und Anzahl (kochbuch.ui.yearText), damit er beim nächsten Öffnen nicht neu angefragt wird.
  (async function(){
    try{ if(!localStorage.getItem("kochbuch.profile")) return; const me = await window.KOCHBUCH_ACCOUNT?.me(); if(!(me && me.loggedIn && me.ai)) return; }catch{ return; }
    const KEY = "kochbuch.ui.yearText", saved = read(KEY), ok = saved && saved.year === year && saved.n === cooks.length && saved.text;
    const facts = { "Anzahl gekocht": cooks.length, "verschiedene Gerichte": distinct, "zum ersten Mal": fresh, "Nummer eins": top[0] ? `${top[0].r.title} (${top[0].k}-mal)` : "",
      "weitere oft gekocht": top.slice(1, 4).map((x)=> x.r.title), "Lieblingsrichtung": favCat, "liebster Wochentag": favCat ? WD[favWd] : "",
      "Stunden am Herd": hours >= 1 ? hours : "", "stärkster Monat": maxMon ? MONL[bestMon] : "", "am besten bewertet": rated ? `${rated.r.title} (${rated.s} Sterne)` : "" };
    const card = document.createElement("section"); card.className = "yrCard yrIn yrAi";
    card.innerHTML = `<p class="yrKick">In einem Absatz</p><p class="yrText yrAiText" aria-live="polite">${ok ? esc(saved.text) : ""}</p>
      <div class="yrBtns"><button class="yrBtn${ok ? " yrBtnGhost" : ""}" type="button" id="yrAiGo">${ok ? "Neu schreiben lassen" : "Vom Koch schreiben lassen"}</button></div>`;
    (host.children[1] || host.lastElementChild)?.insertAdjacentElement("afterend", card);
    const out = card.querySelector(".yrAiText"), go = card.querySelector("#yrAiGo");
    go.addEventListener("click", async ()=>{
      go.disabled = true; out.textContent = "Der Koch schreibt …";
      try{
        const res = await fetch("/api/ai/year", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ year, facts }) });
        const d = await res.json().catch(()=> ({}));
        if(!res.ok) throw new Error(d.error || "Gerade keine Antwort");
        out.textContent = d.text; go.textContent = "Neu schreiben lassen"; go.classList.add("yrBtnGhost");
        try{ localStorage.setItem(KEY, JSON.stringify({ year, n: cooks.length, text: d.text })); }catch{}
      }catch(e){ out.textContent = e.message || "Gerade keine Antwort"; }
      finally{ go.disabled = false; }
    });
  })();

  // Eigene Fotos dieses Jahres (nur auf diesem Gerät, my-photos.js) – als Karte vor „Und jetzt?“
  window.KOCHBUCH_MYPHOTOS?.all().then((all)=>{
    const mine = all.filter((p)=> new Date(p.t).getFullYear() === year && byId.has(norm(p.rid))).slice(0, 9);
    if(!mine.length || !host.lastElementChild) return;
    host.lastElementChild.insertAdjacentHTML("beforebegin", `<section class="yrCard yrIn"><p class="yrKick">So sah’s bei dir aus</p><p class="yrBig"><span class="yrNum">${n(mine.length)}</span> ${mine.length === 1 ? "Foto" : "Fotos"}</p>
      <div class="yrPhotos">${mine.map((p)=> `<a href="${esc(norm(p.rid))}" aria-label="${esc(byId.get(norm(p.rid)).title)}"><img decoding="async" src="${URL.createObjectURL(p.blob)}" alt=""></a>`).join("")}</div></section>`);
  });

  document.getElementById("yrShare")?.addEventListener("click", async ()=>{
    const text = [`Mein Kochjahr ${year}`, `${cooks.length}-mal gekocht, ${distinct} verschiedene Gerichte`, top[0] ? `Nummer eins: ${top[0].r.title} (${top[0].k}×)` : "",
      favCat ? `Lieblingsrichtung: ${favCat}` : "", hours >= 1 ? `ca. ${hours} Std am Herd` : ""].filter(Boolean).join("\n");
    try{ if(navigator.share) await navigator.share({ text }); else { await navigator.clipboard.writeText(text); window.KOCHBUCH_UI?.toast?.("Kopiert"); } }catch{}
  });

  // Als Bild teilen (Dez. 2026, Wunsch des Besitzers): 1080 × 1920 wie „Woche als Bild“ – Jahr, Zahlen, Nummer eins mit Foto,
  // Plätze 2–5, Stunden/Lieblingsrichtung, Monatsbalken. Teilen-Menü, sonst Download.
  async function paint(){
    const W = 1080, H = 1920, PAD = 80;
    const css = (k, d)=> (getComputedStyle(document.documentElement).getPropertyValue(k) || "").trim() || d;
    const loadImg = (src)=> new Promise((ok)=>{ if(!src) return ok(null); const i = new Image(); i.onload = ()=> ok(i); i.onerror = ()=> ok(null); i.src = src; });
    const c = document.createElement("canvas"); c.width = W; c.height = H; const x = c.getContext("2d");
    const bg = css("--bg", "#F3F4F2"), field = css("--field", "#1D4A33"), text = css("--text", "#1A1C1A"), sub = css("--sub2", "#5C625E"), leaf = css("--leaf", "#1D4A33");
    try{ await document.fonts?.load?.("700 80px Fraunces"); }catch{}
    const serif = document.fonts?.check?.("700 80px Fraunces") ? "Fraunces, Georgia, serif" : "Georgia, serif";
    const sans = "-apple-system, BlinkMacSystemFont, 'Inter', 'Segoe UI', Roboto, sans-serif";
    const lum = (col)=>{ x.fillStyle = "#000"; x.fillStyle = col; const v = x.fillStyle, m = v.match(/^#(..)(..)(..)/), r = v.match(/\d+(\.\d+)?/g) || [];
      const [R, G, B] = m ? [1, 2, 3].map((i)=> parseInt(m[i], 16)) : r.slice(0, 3).map(Number); return (0.2126 * R + 0.7152 * G + 0.0722 * B) / 255; };
    const light = lum(field) > 0.6, headBg = light ? text : field, headFg = light ? bg : "#fff";
    const fit = (t, w)=>{ t = String(t); if(x.measureText(t).width <= w) return t; while(t.length > 1 && x.measureText(t + "…").width > w) t = t.slice(0, -1); return t + "…"; };
    x.fillStyle = bg; x.fillRect(0, 0, W, H);
    // Kopf
    const HEAD = 520;
    x.fillStyle = headBg; x.fillRect(0, 0, W, HEAD);
    x.fillStyle = headFg; x.textBaseline = "alphabetic";
    x.font = `600 40px ${sans}`; x.globalAlpha = .75; x.fillText("Mein Kochjahr", PAD, 140); x.globalAlpha = 1;
    x.font = `700 200px ${serif}`; x.fillText(String(year), PAD - 6, 330);
    x.font = `600 46px ${sans}`; x.fillText(`${n(cooks.length)}-mal gekocht · ${n(distinct)} Gerichte`, PAD, 430);
    if(fresh){ x.globalAlpha = .75; x.font = `400 36px ${sans}`; x.fillText(`${n(fresh)} davon zum ersten Mal`, PAD, 482); x.globalAlpha = 1; }
    let y = HEAD + 70;
    // Nummer eins
    if(top[0]){
      const IMG = 300, im = await loadImg(top[0].r.image);
      x.save(); x.beginPath(); x.roundRect ? x.roundRect(PAD, y, IMG, IMG, 36) : x.rect(PAD, y, IMG, IMG); x.clip();
      if(im){ const s2 = Math.max(IMG / im.naturalWidth, IMG / im.naturalHeight), w = im.naturalWidth * s2, h = im.naturalHeight * s2; x.drawImage(im, PAD + (IMG - w) / 2, y + (IMG - h) / 2, w, h); }
      else{ x.fillStyle = field; x.fillRect(PAD, y, IMG, IMG); }
      x.restore();
      const tx = PAD + IMG + 44, tw = W - tx - PAD;
      x.fillStyle = leaf; x.font = `600 34px ${sans}`; x.fillText("Nummer eins", tx, y + 70);
      x.fillStyle = text; x.font = `700 58px ${serif}`;
      const words = top[0].r.title.split(" "); let line = "", ly = y + 145, lines = 0;
      for(const wd of words){ const t2 = line ? line + " " + wd : wd; if(x.measureText(t2).width > tw && line){ x.fillText(line, tx, ly); ly += 66; line = wd; if(++lines === 2) break; } else line = t2; }
      if(lines < 2) x.fillText(fit(line, tw), tx, ly);
      x.fillStyle = sub; x.font = `400 36px ${sans}`; x.fillText(`${n(top[0].k)}-mal gekocht`, tx, Math.min(ly + 62, y + IMG - 10));
      y += IMG + 70;
    }
    // Plätze 2–5
    top.slice(1).forEach((t, i)=>{
      x.fillStyle = sub; x.font = `600 36px ${sans}`; x.fillText(`${i + 2}.`, PAD, y);
      x.fillStyle = text; x.font = `500 40px ${sans}`; x.fillText(fit(t.r.title, W - PAD * 2 - 200), PAD + 70, y);
      x.fillStyle = sub; x.font = `600 36px ${sans}`; x.textAlign = "right"; x.fillText(`${n(t.k)}×`, W - PAD, y); x.textAlign = "left";
      y += 70;
    });
    y += 30;
    // Kacheln: Stunden · Lieblingsrichtung
    const tiles = [hours >= 1 ? [`ca. ${n(hours)} Std`, "am Herd"] : null, favCat ? [favCat, `am liebsten · ${WD[favWd]}`] : null].filter(Boolean);
    const TW = (W - PAD * 2 - 30 * (tiles.length - 1)) / Math.max(1, tiles.length), TH = 170;
    tiles.forEach(([big, small], i)=>{
      const tx = PAD + i * (TW + 30);
      x.fillStyle = css("--fill", "rgba(0,0,0,.06)"); x.beginPath(); x.roundRect ? x.roundRect(tx, y, TW, TH, 32) : x.rect(tx, y, TW, TH); x.fill();
      x.fillStyle = text; x.font = `700 52px ${sans}`; x.fillText(fit(big, TW - 60), tx + 30, y + 78);
      x.fillStyle = sub; x.font = `400 32px ${sans}`; x.fillText(fit(small, TW - 60), tx + 30, y + 130);
    });
    if(tiles.length) y += TH + 70;
    // Monatsbalken
    const BH = Math.max(160, Math.min(300, H - 150 - y - 60)), bw = (W - PAD * 2) / 12;
    x.fillStyle = sub; x.font = `600 32px ${sans}`; x.fillText("Übers Jahr", PAD, y); y += 30;
    monN.forEach((v, i)=>{
      const h = maxMon ? Math.max(6, v / maxMon * BH) : 6, bx = PAD + i * bw + bw * .18, by = y + BH - h;
      x.fillStyle = i === bestMon ? leaf : css("--line", "rgba(0,0,0,.14)"); if(i === bestMon) x.globalAlpha = 1; else x.globalAlpha = (i > lastMon || (year === 2026 && i === 9)) ? .35 : 1;
      x.beginPath(); x.roundRect ? x.roundRect(bx, by, bw * .64, h, 10) : x.rect(bx, by, bw * .64, h); x.fill(); x.globalAlpha = 1;
      x.fillStyle = sub; x.font = `500 28px ${sans}`; x.textAlign = "center"; x.fillText(MON[i].charAt(0), bx + bw * .32, y + BH + 42); x.textAlign = "left";
    });
    // Fuß
    x.fillStyle = headBg; x.fillRect(0, H - 110, W, 110);
    x.fillStyle = headFg; x.font = `600 34px ${sans}`; x.fillText("Tobis Kochbuch", PAD, H - 44);
    return new Promise((ok)=> c.toBlob((b)=> ok(b), "image/png"));
  }
  window.KOCHBUCH_YEAR_IMAGE = paint;   // für Tests
  document.getElementById("yrShareImg")?.addEventListener("click", async (ev)=>{
    const b = ev.currentTarget, old = b.textContent; b.textContent = "Bild wird gemalt …"; b.disabled = true;
    try{
      const blob = await paint(), file = new File([blob], `kochjahr-${year}.png`, { type: "image/png" });
      if(navigator.canShare && navigator.canShare({ files: [file] })){ try{ await navigator.share({ files: [file], title: `Mein Kochjahr ${year}` }); }catch(e){ if(e && e.name !== "AbortError") throw e; } }
      else{ const url = URL.createObjectURL(file), a = document.createElement("a"); a.href = url; a.download = file.name; document.body.append(a); a.click(); a.remove(); setTimeout(()=> URL.revokeObjectURL(url), 60000); window.KOCHBUCH_UI?.toast?.("Bild gespeichert"); }
    }catch(e){ console.error(e); window.KOCHBUCH_UI?.toast?.("Das Bild ließ sich gerade nicht malen."); }
    finally{ b.textContent = old; b.disabled = false; }
  });

  // Einblenden beim Scrollen (Bewegung reduzieren: sofort sichtbar)
  const els = [...host.querySelectorAll(".yrCard")];
  if(matchMedia("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window)){ els.forEach((e)=> e.classList.add("yrIn")); return; }
  const io = new IntersectionObserver((es)=> es.forEach((e)=>{ if(e.isIntersecting){ e.target.classList.add("yrIn"); io.unobserve(e.target); } }), { rootMargin: "0px 0px -12% 0px" });
  els.forEach((e)=> io.observe(e));
})();
