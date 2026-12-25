(function(){
  const host = document.getElementById('freezerList');
  const dataEl = document.getElementById('allRecipesJson');
  if(!host || !dataEl) return;

  const ls = {
    get(k, fb){ try{ const v=localStorage.getItem(k); return v?JSON.parse(v):fb; }catch{return fb;} },
    set(k, v){ try{ localStorage.setItem(k, JSON.stringify(v)); }catch{} }
  };

  let recipes=[];
  try{ recipes=JSON.parse(dataEl.textContent||'[]'); }catch{}
  if(!Array.isArray(recipes)) recipes=[];
  const trimPath = (x)=> String(x||'').replace(/^https?:\/\/[^/]+/i,'').replace(/^\/Kochen(?=\/)/i,'').replace(/\/+$/,'');
  const byId = new Map(recipes.map(r=>[trimPath(r.id), r]));
  const lookup = (id)=> byId.get(trimPath(id));
  const esc = (x)=>String(x??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
  function age(iso){
    const t = Date.parse(iso||''); if(!t) return { text:'', days:0 };
    const days = Math.floor((Date.now()-t)/86400000);
    const text = days<=0 ? 'heute eingefroren' : days===1 ? 'seit gestern' : days<14 ? `seit ${days} Tagen` : days<60 ? `seit ${Math.round(days/7)} Wochen` : `seit ${Math.round(days/30)} Monaten`;
    return { text, days };
  }

  const freezerKey='kochbuch.freezer';
  function getFreezer(){ return ls.get(freezerKey, {}); }
  function setFreezer(v){ ls.set(freezerKey, v); }

  const SVG_CLOCK = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5.5 15.5a6.5 6.5 0 0 0 13 0c0-4.5-3-9-6.5-9s-6.5 4.5-6.5 9z"/><path d="M12 6.5V4M10.5 4h3"/><path d="M12 15l2.5-2"/></svg>`;
  const SVG_ICE = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="2" x2="12" y2="22"/><line x1="2" y1="12" x2="22" y2="12"/><polyline points="6 6 12 2 18 6"/><polyline points="6 18 12 22 18 18"/><polyline points="2 8 6 12 2 16"/><polyline points="22 8 18 12 22 16"/></svg>`;
  const SVG_TRASH = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4a1 1 0 011-1h4a1 1 0 011 1v2"/></svg>`;

  function row(id, entry){
    const r = lookup(id);
    const title = r?.title || id;
    const portions = Number(entry?.portions || 0);
    const U = window.KOCHBUCH_UTILS;
    const bs = U?.freezer ? U.freezer.batches(entry).sort((x, y)=> String(x.added).localeCompare(String(y.added))) : [];
    const a = age(bs[0]?.added || entry?.added);
    const old = U?.freezer?.soon ? U.freezer.soon(r, bs[0]?.added || entry?.added) : a.days >= 90;   // je nach Gericht (Fisch kürzer, Suppen länger)
    // mehrere Einfrier-Tage: „2 seit 4 Monaten · 1 seit 2 Wochen“
    if(bs.length > 1) a.text = bs.map((b)=> `${b.n} ${age(b.added).text.replace(/^heute eingefroren$/, 'von heute')}`).join(' · ');
    if(old) a.text += ` – bald essen (${U?.freezer?.keepText ? U.freezer.keepText(r) : 'hält ca. 3 Monate'})`;
    const thumb = r?.image
      ? `<img decoding="async" class="freezerThumb" src="${esc(r.image)}" srcset="${esc(r.srcset||'')}" sizes="64px" alt="" loading="lazy">`
      : `<span class="freezerThumb freezerThumbEmpty" aria-hidden="true">${SVG_ICE}</span>`;

    return `
      <div class="card cardPad freezerCard" data-id="${esc(id)}">
        <div class="freezerTop">
          <a class="freezerLink" href="${esc(r?.id || id)}">
            ${thumb}
            <span class="freezerInfo">
              <span class="freezerTitle">${esc(title)}</span>
              <span class="freezerMeta">${r?.category ? esc(r.category) : ''}${r?.category && a.text ? ' · ' : ''}${a.text ? `<span class="${old ? 'freezerOld' : ''}">${a.text}</span>` : ''}</span>
            </span>
          </a>
        </div>
        <div class="freezerControls">
          <div class="qtyStepper" aria-label="Portionen ändern">
            <button class="stepBtn" data-act="minus" type="button" aria-label="Eine Portion weniger"><svg class="ico icoPM" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg></button>
            <div class="stepVal" aria-label="Portionen">${portions}</div>
            <button class="stepBtn" data-act="plus" type="button" aria-label="Eine Portion mehr"><svg class="ico icoPM" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg></button>
            <span class="freezerUnit">${portions === 1 ? 'Portion' : 'Portionen'}</span>
          </div>
          <button class="btn btnDangerOutline freezerRemoveBtn" data-act="remove" type="button" aria-label="Aus der Kühltruhe entfernen">
            <span class="metaIcon" style="width:16px;height:16px" aria-hidden="true">${SVG_TRASH}</span>
          </button>
        </div>
      </div>`;
  }

  // Kühlschrank-Reste (Dez. 2026) stehen oben auf derselben Seite: kurz haltbar, darum zuerst
  function fridgeHtml(){
    const U = window.KOCHBUCH_UTILS; if(!U || !U.fridge) return '';
    const fr = U.fridge.get(), ids = Object.keys(fr).filter(id=> fr[id] && fr[id].portions > 0).sort((a,b)=> U.fridge.left(fr[a]) - U.fridge.left(fr[b]));
    if(!ids.length) return '';
    return `<h2 class="hmHead">Im Kühlschrank</h2><ul class="hmList fzFridge">${ids.map(id=>{ const e = fr[id], n = Number(e.portions) || 1, r = lookup(id);
      return `<li class="hmRow"><a class="hmLink pressable" href="${esc(id)}"><span class="hmText"><span class="hmTitle">${esc(r?.title || e.title || 'Reste')}</span><span class="hmSub">${n} ${n === 1 ? 'Portion' : 'Portionen'} · ${esc(U.fridge.label(e))}</span></span></a><button class="hmEat pressable" type="button" data-eat="${esc(id)}">Gegessen</button></li>`; }).join('')}</ul><h2 class="hmHead">In der Kühltruhe</h2>`;
  }
  host.addEventListener('click', (ev)=>{
    const b = ev.target.closest('[data-eat]'); if(!b) return;
    const U = window.KOCHBUCH_UTILS, id = b.dataset.eat, before = U.fridge.get()[id];
    U.fridge.remove(id); render();
    window.KOCHBUCH_UI?.toast?.('Aus dem Kühlschrank genommen', { label: 'Rückgängig', run: ()=>{ const f = U.fridge.get(); f[id] = before; U.fridge.set(f); render(); } });
  });
  function render(){
    const f = getFreezer();
    const ids = Object.keys(f);
    if(!ids.length){
      host.innerHTML = fridgeHtml() + `<div class="uEmpty"><div class="uEmptyTitle">Noch nichts eingefroren</div><div class="uEmptyText">Reste aus dem Kochmodus landen hier, das Älteste zuerst.</div><div class="uEmptyActs"><a class="btn btnGhost uEmptyBtn" href="/zusammen-kochen/?prep=1">Meal Prep planen</a><a class="btn btnGhost uEmptyBtn" href="/rezeptindex/?kategorie=Meal%20Prep">Rezepte zum Vorkochen</a></div></div>`;
      return;
    }
    // Älteste zuerst: was am längsten drin ist, sollte zuerst gegessen werden
    ids.sort((a,b) => (Date.parse(f[a]?.added||'')||0) - (Date.parse(f[b]?.added||'')||0) || (lookup(a)?.title||a).localeCompare(lookup(b)?.title||b, 'de'));
    // Was die Haltbarkeit fast erreicht hat (je nach Gericht), oben als ruhige Zeile „Bald essen: …“
    const UU = window.KOCHBUCH_UTILS, oldest = (e)=> (UU?.freezer ? UU.freezer.batches(e).map((b)=> b.added).sort()[0] : null) || e?.added;
    const soon = ids.filter(id=> UU?.freezer?.soon ? UU.freezer.soon(lookup(id), oldest(f[id])) : age(f[id]?.added).days >= 90).map(id=> lookup(id)?.title).filter(Boolean);
    const hint = soon.length ? `<p class="freezerSoon">Bald essen: ${soon.slice(0, 3).map(esc).join(', ')}${soon.length > 3 ? ` und ${soon.length - 3} weitere` : ''} – die Haltbarkeit ist fast erreicht.</p>` : '';
    host.innerHTML = `${fridgeHtml()}${hint}<div class="stack">${ids.map(id=>row(id,f[id])).join('')}</div>`;
    if(typeof window.updateFavBadges === 'function') window.updateFavBadges();
  }

  host.addEventListener('click', (e)=>{
    const btn = e.target.closest('button[data-act]');
    if(!btn) return;
    const card = btn.closest('[data-id]');
    const id = card?.getAttribute('data-id');
    if(!id) return;
    const act = btn.getAttribute('data-act');
    const f = getFreezer();
    const entry = f[id] || { portions: 0, added: new Date().toISOString() };

    const U = window.KOCHBUCH_UTILS;
    if(act === 'plus') U.freezer.setCount(id, Number(entry.portions||0)+1, f);
    if(act === 'minus') U.freezer.setCount(id, Number(entry.portions||0)-1, f);
    // Entfernen ohne Rückfrage, dafür mit „Rückgängig“ (wie in der Einkaufsliste)
    if(act === 'remove') delete f[id];
    const removed = !f[id] && (act === 'remove' || act === 'minus');
    setFreezer(f);
    render();
    if(!removed && (act === 'plus' || act === 'minus')){
      const card = [...host.querySelectorAll('[data-id]')].find((c)=> c.getAttribute('data-id') === id);
      window.KOCHBUCH_UI?.roll?.(card?.querySelector('.stepVal'), act === 'plus' ? 1 : -1);
    }
    if(removed && window.KOCHBUCH_UI?.toast){
      const saved = { ...entry, portions: act === 'minus' ? 1 : entry.portions };
      window.KOCHBUCH_UI.toast('Aus der Kühltruhe entfernt', { label: 'Rückgängig', run: ()=>{
        const g = getFreezer(); g[id] = saved; setFreezer(g); render();
      }});
    }
  });

  render();
})();
