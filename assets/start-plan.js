// „Wann muss ich anfangen?“ (Dez. 2026, Wunsch des Besitzers): unter den Rezept-Infos eine Zeile „Essen um 19:00“ –
// daraus rückwärts gerechnet, wann es losgeht, wann der Ofen an muss und wann Marinieren/Teigreife/Vorlauf beginnen.
// Essenszeit pro Gerät (`kochbuch.ui.eatTime`), Tag = frühester geplanter Tag ab heute (Wochenplan), sonst heute.
// „In den Kalender“ legt die Zeitpunkte als .ics mit Erinnerung ab (Teilen-Menü, sonst Download).
(()=>{
  "use strict";
  const D = window.RECIPE_DATA, U = window.KOCHBUCH_UTILS;
  const host = document.getElementById("startPlan");
  if(!D || !U || !host || !D.time) return;
  const tp = U.timeParts(D.time);
  if(!tp.active && !tp.wait) return;

  const KEY = "kochbuch.ui.eatTime";
  // D24: am Wochenende eigene Zeit (`kochbuch.ui.eatTimeWe`), sobald sie einmal für einen Sa/So eingestellt wird
  const getEat = ()=> U.eatTime ? U.eatTime(eatDay().date) : (()=>{ try{ const v = JSON.parse(localStorage.getItem(KEY) || "null"); return /^\d{2}:\d{2}$/.test(v) ? v : "19:00"; }catch{ return "19:00"; } })();
  const setEat = (v)=>{ if(U.eatTime) U.eatTime.set(v, eatDay().date); else try{ localStorage.setItem(KEY, JSON.stringify(v)); }catch{} };
  const pad = (n)=> String(n).padStart(2, "0");
  const hm = (d)=> `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const sameDay = (a, b)=> a.toDateString() === b.toDateString();
  const WD = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];
  const esc = (t)=> String(t ?? "").replace(/[&<>"]/g, (c)=> ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

  // Tag des Essens: geplant (ab heute) – sonst heute
  function eatDay(){
    const today = U.plan.key(new Date()), p = U.plan.get();
    const k = Object.keys(p).filter((d)=> d >= today && (p[d] || []).some((e)=> e && e.id === D.id && !e.leftover)).sort()[0];
    const d = k ? new Date(k + "T12:00:00") : new Date();
    return { date: d, planned: !!k };
  }
  function dayLabel(d){
    const now = new Date(), tom = new Date(now.getTime() + 86400000);
    if(sameDay(d, now)) return "heute";
    if(sameDay(d, tom)) return "morgen";
    return `${WD[d.getDay()]}, ${d.getDate()}.${d.getMonth() + 1}.`;
  }

  // Wann der Ofen gebraucht wird: erster Schritt nach dem Vorheizen, der den Ofen nutzt (Anteil an der aktiven Zeit)
  function ovenAt(){
    const steps = [...document.querySelectorAll(".recipeBody ol > li")].map((li)=> li.textContent.toLowerCase());
    if(!steps.length || !steps.some((t)=> /ofen/.test(t))) return null;
    const k = steps.findIndex((t)=> /(im|in den) (back)?ofen|backen|blech|auflaufform|überbacken|gratinieren/.test(t) && !/^\s*(den )?(back)?ofen[^.]*vorheizen\.?\s*$/.test(t));
    if(k < 0) return 0;
    // Zeiten aus den Schritten („ca. 2 Std 30 Min schmoren“): Ofen an = was ab diesem Schritt noch dauert + 15 Min Vorheizen,
    // von hinten gerechnet. Schritte ohne Zeitangabe zählen 5 Min. Ohne jede Angabe: nach Anteil der Schritte (alt).
    const mins = steps.map(stepMin);
    if(mins.some((m)=> m > 0)){
      const rest = mins.slice(k).reduce((a, m)=> a + (m || 5), 0);
      return Math.min(tp.active, Math.max(0, tp.active - rest - 15));
    }
    return Math.max(0, k / steps.length * tp.active - 15);
  }
  const stepMin = (t)=> U.stepMinutes(t);

  function timeline(){
    const [h, m] = getEat().split(":").map(Number);
    const { date } = eatDay();
    const eat = new Date(date); eat.setHours(h, m, 0, 0);
    const after = tp.waitLabel === "kühlen";                       // kühlen kommt nach dem Kochen
    const start = new Date(eat.getTime() - (tp.active + (after ? tp.wait : 0)) * 60000);
    const out = [{ at: start, what: "anfangen", main: true }];
    const ov = ovenAt();
    if(ov !== null && ov > 4) out.push({ at: new Date(start.getTime() + ov * 60000), what: "Backofen an" });
    if(tp.wait && !after) out.push({ at: new Date(start.getTime() - tp.wait * 60000), what: tp.waitLabel === "vorlauf" ? "Vorlauf beginnen" : tp.waitLabel === "teigreife" ? "Teig ansetzen" : tp.waitLabel });
    if(tp.wait && after) out.push({ at: new Date(start.getTime() + tp.active * 60000), what: "kalt stellen" });
    out.sort((a, b)=> a.at - b.at);
    return { eat, out };
  }

  // 20er-Liste 1 + 5: zugeklappt nur ein Satz („Anfangen um 18:45 · Essen heute um 19:00“), damit die Zutaten früher kommen;
  // aufgeklappt Essenszeit, alle Zeitpunkte und „In den Kalender“. Offen/zu merkt sich das Gerät (`kochbuch.ui.spOpen`).
  const OPEN = "kochbuch.ui.spOpen";
  const isOpen = ()=>{ try{ return localStorage.getItem(OPEN) === "1"; }catch{ return false; } };
  const cap = (t)=> t.charAt(0).toUpperCase() + t.slice(1);
  const CLOCK = '<svg class="ico spIco" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5.5 15.5a6.5 6.5 0 0 0 13 0c0-4.5-3-9-6.5-9s-6.5 4.5-6.5 9z"/><path d="M12 6.5V4M10.5 4h3"/><path d="M12 15l2.5-2"/></svg>';
  const CHEV = '<svg class="ico spChev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';

  function render(){
    const { eat, out } = timeline();
    const day = (x)=> sameDay(x.at, eat) ? "" : `${WD[x.at.getDay()]} `;
    const first = out[0];
    host.innerHTML = `<details class="spBox"${isOpen() ? " open" : ""}>
      <summary class="spSum">${CLOCK}<span class="spSent">${esc(cap(first.what))} ${esc(day(first))}um <b class="num">${esc(hm(first.at))}</b><span class="spEatTxt"> · Essen ${dayLabel(eat) === "heute" ? "" : esc(dayLabel(eat)) + " "}um ${esc(getEat())}</span></span>${CHEV}</summary>
      <div class="spBody">
        <div class="spHead">
          <label class="spLbl" for="spEat">Essen ${esc(dayLabel(eat))} um${U.eatTime && U.eatTime.isWeekend(eat) ? ' <span class="spWe">(gilt fürs Wochenende)</span>' : ""}</label>
          <input class="spEat" id="spEat" type="time" value="${getEat()}" step="300">
        </div>
        ${U.eatTime && U.eatTime.isWeekend(eat) && U.eatTime.weekend() ? `<button type="button" class="spWeReset">Wie unter der Woche (${esc(U.eatTime(new Date(2026, 0, 7)))})</button>` : ""}
        ${out.length > 1 ? `<ol class="spList">${out.map((x)=> `<li class="${x.main ? "spMain" : ""}"><span class="spTime num">${esc(day(x) + hm(x.at))}</span><span class="spWhat">${esc(x.what)}</span></li>`).join("")}</ol>` : ""}
        <button class="spCal pressable" type="button"><svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/><path d="M12 14v4M10 16h4"/></svg><span>In den Kalender</span></button>
      </div>
    </details>`;
    const box = host.querySelector(".spBox");
    box.addEventListener("toggle", ()=>{ try{ localStorage.setItem(OPEN, box.open ? "1" : "0"); }catch{} });
    const inp = host.querySelector(".spEat");
    host.querySelector(".spWeReset")?.addEventListener("click", ()=>{ U.eatTime.setWeekend(""); render(); host.querySelector(".spEat")?.focus(); });
    inp.addEventListener("change", ()=>{ if(/^\d{2}:\d{2}$/.test(inp.value)){ setEat(inp.value); render(); host.querySelector(".spEat")?.focus(); } });
    host.querySelector(".spCal").addEventListener("click", calendar);
  }

  // Kalender: jeder Zeitpunkt als 15-Min-Termin mit Erinnerung zur Startzeit
  function calendar(){
    const { out } = timeline();
    const z = (d)=> d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
    const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Tobis Kochbuch//DE", "CALSCALE:GREGORIAN"];
    out.forEach((x, i)=>{
      lines.push("BEGIN:VEVENT", `UID:${Date.now()}-${i}@kochbuch`, `DTSTAMP:${z(new Date())}`, `DTSTART:${z(x.at)}`,
        `DTEND:${z(new Date(x.at.getTime() + 15 * 60000))}`, `SUMMARY:${D.title}: ${x.what.charAt(0).toUpperCase() + x.what.slice(1)}`,
        `URL:${location.origin}${D.id}`, "BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${D.title}`, "TRIGGER:PT0M", "END:VALARM", "END:VEVENT");
    });
    lines.push("END:VCALENDAR");
    const name = (D.path || "rezept").replace(/^_recipes\//, "").replace(/\.md$/, "") + ".ics";
    const file = new File([lines.join("\r\n")], name, { type: "text/calendar" });
    if(navigator.canShare && navigator.canShare({ files: [file] })){ navigator.share({ files: [file], title: D.title }).catch(()=>{}); return; }
    const a = document.createElement("a"); a.href = URL.createObjectURL(file); a.download = name;
    document.body.appendChild(a); a.click(); setTimeout(()=>{ URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }

  render();
  window.addEventListener("kochbuch:plan", render);
})();
