---
layout: page
title: Vorschläge
permalink: /vorschlaege/
---

<div class="section" style="margin-top:6px" id="sugHost">
  <div class="card cardPad sub">Wird geladen …</div>
</div>

<script>
(function(){
  const host = document.getElementById('sugHost');
  const esc = (s)=>String(s??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
  const day = (t)=> new Date(t).toLocaleDateString('de-DE', { day:'numeric', month:'long' });
  const A = ()=> window.KOCHBUCH_ACCOUNT;
  const STATUS = { pending: ['Wartet auf Freigabe', 'isPending'], approved: ['Freigegeben', 'isApproved'], rejected: ['Nicht übernommen', 'isRejected'] };

  function thumb(x){
    return x.hasImage
      ? `<img decoding="async" class="sugThumb" src="/api/suggestions/${encodeURIComponent(x.id)}/image" alt="" loading="lazy">`
      : `<span class="sugThumb sugThumbEmpty" aria-hidden="true"><svg class="uiIcon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/></svg></span>`;
  }

  async function load(){
    let me;
    try{ me = await A().me(); }catch(err){
      host.innerHTML = `<div class="uEmpty"><div class="uEmptyTitle">${navigator.onLine === false ? 'Offline' : 'Gerade keine Verbindung'}</div><div class="uEmptyText">${esc(err.message || 'Das Kochbuch ist gerade nicht erreichbar.')}</div><button class="btn accountBtn" id="retryBtn" type="button" style="margin-top:16px">Erneut versuchen</button></div>`;
      host.querySelector('#retryBtn')?.addEventListener('click', ()=>{ host.innerHTML = '<div class="card cardPad sub">Wird geladen …</div>'; load(); });
      return; }
    if(!me.loggedIn){
      host.innerHTML = `<div class="uEmpty"><div class="uEmptyTitle">Bitte anmelden</div><div class="uEmptyText">Rezepte vorschlagen können alle mit Profil.</div><a class="btn action" href="{{ '/konto/' | relative_url }}" style="margin-top:12px">Zum Profil</a></div>`;
      return;
    }
    const owner = me.role === 'owner';
    let suggestions;
    try{ ({ suggestions } = await A().api('/api/suggestions')); }
    catch(err){
      host.innerHTML = `<div class="uEmpty"><div class="uEmptyTitle">Gerade keine Verbindung</div><div class="uEmptyText">Die Vorschläge sind gerade nicht erreichbar.</div><button class="btn accountBtn" id="retryBtn" type="button" style="margin-top:16px">Erneut versuchen</button></div>`;
      host.querySelector('#retryBtn').addEventListener('click', ()=>{ host.innerHTML = '<div class="card cardPad sub">Wird geladen …</div>'; load(); });
      return;
    }
    if(owner){
      host.innerHTML = suggestions.length ? `
        <p class="sub" style="margin:0 0 12px">${suggestions.length === 1 ? 'Ein Vorschlag wartet' : `${suggestions.length} Vorschläge warten`} auf deine Freigabe.</p>
        <div class="stack">${suggestions.map(x=>`
          <div class="card cardPad sugRow">
            ${thumb(x)}
            <div class="sugInfo">
              <div class="sugTitle">${esc(x.title)}</div>
              <div class="sugMeta"><span class="authorAvatar" aria-hidden="true">${esc(x.name.charAt(0).toUpperCase())}</span>${esc(x.name)} · ${day(x.created)} · ${esc(x.category)}</div>
              <a class="btn action sugBtn" href="{{ '/neues-rezept/' | relative_url }}?vorschlag=${encodeURIComponent(x.id)}">Ansehen &amp; freigeben</a>
            </div>
          </div>`).join('')}</div>`
        : `<div class="uEmpty"><div class="uEmptyTitle">Keine offenen Vorschläge</div><div class="uEmptyText">Wenn jemand mit Profil ein Rezept vorschlägt, taucht es hier auf.</div></div>`;
      return;
    }
    host.innerHTML = `
      <a class="btn action accountBtn" href="{{ '/neues-rezept/' | relative_url }}" style="margin-bottom:16px">Neues Rezept vorschlagen</a>
      ${suggestions.length ? `<div class="stack">${suggestions.map(x=>{
        const [label, cls] = STATUS[x.status] || STATUS.pending;
        return `<div class="card cardPad sugRow">
          ${thumb(x)}
          <div class="sugInfo">
            <div class="sugTitle">${esc(x.title)}</div>
            <div class="sugMeta">${day(x.created)}</div>
            <span class="sugStatus ${cls}">${label}</span>
            ${x.status === 'approved' && x.url ? `<a class="homeAllLink" href="${esc(x.url)}">Zum Rezept</a>` : ''}
            ${x.status === 'rejected' && x.reason ? `<div class="sub">„${esc(x.reason)}“</div>` : ''}
            ${x.status === 'pending' ? `<button class="sugWithdraw" data-id="${esc(x.id)}" type="button">Zurückziehen</button>` : ''}
          </div>
        </div>`;}).join('')}</div>`
      : `<div class="uEmpty"><div class="uEmptyTitle">Noch keine Vorschläge</div><div class="uEmptyText">Du kennst ein gutes Rezept? Schlag es vor – auch per Link von einer Rezeptseite.</div><div class="uEmptyActs"><a class="btn btnGhost uEmptyBtn" href="{{ '/neues-rezept/' | relative_url }}">Rezept vorschlagen</a></div></div>`}`;
    host.querySelectorAll('.sugWithdraw').forEach(b=> b.addEventListener('click', async ()=>{
      if(!confirm('Vorschlag zurückziehen?')) return;
      try{ await A().api(`/api/suggestions/${encodeURIComponent(b.dataset.id)}/withdraw`, { method: 'POST', body: {} }); load(); }
      catch(err){ window.KOCHBUCH_UI?.toast?.(err.message || 'Zurückziehen hat nicht geklappt. Bitte noch einmal versuchen.'); }
    }));
  }
  if(window.KOCHBUCH_ACCOUNT) load(); else document.addEventListener('DOMContentLoaded', load);
})();
</script>
