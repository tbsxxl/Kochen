---
layout: page
grouped: true
title: Profil & Sync
permalink: /konto/
---

<div class="section" style="margin-top:6px" id="accountHost">
  <div class="card cardPad sub">Wird geladen …</div>
</div>

<script>
(function(){
  const host = document.getElementById('accountHost');
  const esc = (s)=>String(s??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
  const fmt = (d)=> d ? new Date(d).toLocaleString('de-DE', { day:'numeric', month:'short', hour:'2-digit', minute:'2-digit' }) : '—';
  const fmtDay = (d)=> d ? new Date(d).toLocaleDateString('de-DE', { day:'numeric', month:'long' }) : '—';
  const invite = new URLSearchParams(location.search).get('einladung') || '';
  let hhToken = new URLSearchParams(location.search).get('haushalt') || '';

  // Einladung zur gemeinsamen Einkaufsliste (Link /konto/?haushalt=…)
  function hhInviteHtml(me){
    if(!hhToken) return '';
    if(me.householdInvite === false) return '<p class="accountError">Dieser Link ist ungültig oder abgelaufen. Bitte um einen neuen.</p>';
    if(!me.householdInvite) return '';
    if(me.household && me.household.id === me.householdInvite.id) return '<p class="sub">Du bist schon dabei.</p>';
    return `<div class="hhInvite">
      <p><b>${esc(me.householdInvite.members.join(', '))}</b> möchte Einkaufsliste und Wochenplan mit dir teilen.</p>
      ${me.household ? '<p class="sub">Du verlässt dafür deine bisherige gemeinsame Liste.</p>' : '<p class="sub">Deine jetzige Liste wird mit der gemeinsamen zusammengeführt.</p>'}
      <button class="btn action accountBtn" id="hhJoinBtn" type="button">Gemeinsame Liste nutzen</button>
    </div>`;
  }

  function A(){ return window.KOCHBUCH_ACCOUNT; }
  function editOn(){ try{ return localStorage.getItem('kochbuch.ui.editMode') === '1'; }catch{ return false; } }
  const toast = (t)=>{ try{ window.KOCHBUCH_UI?.toast?.(t); }catch{} };

  function busy(btn, on, text){
    if(!btn) return;
    if(on){ btn.dataset.label = btn.textContent; btn.textContent = text || 'Einen Moment …'; btn.disabled = true; }
    else{ btn.textContent = btn.dataset.label || btn.textContent; btn.disabled = false; }
  }
  function showError(err){ const el = document.getElementById('err'); if(el){ el.textContent = (err && err.message) || String(err); el.hidden = false; } }

  const FACE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8V6a2 2 0 012-2h2M16 4h2a2 2 0 012 2v2M20 16v2a2 2 0 01-2 2h-2M8 20H6a2 2 0 01-2-2v-2"/><path d="M9 9v1M15 9v1M12 9v4h-1M9 16c1.5 1 4.5 1 6 0"/></svg>';

  // ---------- Nicht angemeldet ----------
  function renderLoggedOut(me){
    const unsupported = !A().passkeySupported();
    const noPasskey = unsupported ? '<p class="sub">Dieser Browser unterstützt keine Passkeys. Auf dem iPhone bitte Safari oder die Home-Bildschirm-App nutzen.</p>' : '';
    let html;
    if(invite && me.inviteValid){
      html = `
      <div class="card cardPad accountCard">
        <div class="accountIcon">${FACE}</div>
        <h2 class="h2 accountTitle">Du bist eingeladen</h2>
        <p class="sub">Leg dir ein eigenes Profil an. Deine Favoriten, Einkaufsliste, Kühltruhe und dein Wochenplan werden dann auf allen deinen Geräten gespeichert. Anmelden geht per Face ID, ohne Passwort.</p>
        <label class="fieldLabel" for="nameIn">Dein Name</label>
        <input class="fieldInput" id="nameIn" autocomplete="nickname" placeholder="z. B. Anna" maxlength="40">
        <button class="btn action accountBtn" id="inviteBtn" type="button" ${unsupported ? 'disabled' : ''}>Profil erstellen</button>
        <p class="accountError" id="err" hidden></p>${noPasskey}
      </div>`;
    }else if(!me.setupDone){
      html = `
      <div class="card cardPad accountCard">
        <div class="accountIcon">${FACE}</div>
        <h2 class="h2 accountTitle">Profil einrichten</h2>
        <p class="sub">Einmalig für den Besitzer des Kochbuchs: Name und Einrichtungscode aus Cloudflare eingeben. Danach meldest du dich nur noch mit Face ID an.</p>
        <label class="fieldLabel" for="nameIn">Name</label>
        <input class="fieldInput" id="nameIn" autocomplete="nickname" placeholder="z. B. Tobi" maxlength="40">
        <label class="fieldLabel" for="codeIn">Einrichtungscode</label>
        <input class="fieldInput" id="codeIn" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="SETUP_CODE">
        <button class="btn action accountBtn" id="setupBtn" type="button" ${unsupported ? 'disabled' : ''}>Passkey erstellen</button>
        <p class="accountError" id="err" hidden></p>${noPasskey}
      </div>`;
    }else{
      html = `
      <div class="card cardPad accountCard">
        <div class="accountIcon">${FACE}</div>
        <h2 class="h2 accountTitle">Anmelden</h2>
        ${invite ? '<p class="accountError">Dieser Einladungslink ist ungültig, schon benutzt oder abgelaufen. Bitte um einen neuen Link.</p>' : ''}
        <p class="sub">Mit Face ID oder Touch ID anmelden. Dann sind Favoriten, Einkaufsliste, Kühltruhe und Wochenplan auf allen deinen Geräten gleich.</p>
        <button class="btn action accountBtn" id="loginBtn" type="button" ${unsupported ? 'disabled' : ''}>Mit Passkey anmelden</button>
        <p class="accountError" id="err" hidden></p>${noPasskey}
        <p class="sub">Noch kein Profil? Dafür brauchst du einen Einladungslink.</p>
      </div>`;
    }
    host.innerHTML = html;

    document.getElementById('loginBtn')?.addEventListener('click', async (e)=>{
      const btn = e.currentTarget; busy(btn, true, 'Anmeldung wird bestätigt …');
      try{ await A().login(); load(); }catch(err){ busy(btn, false); showError(err); }
    });
    document.getElementById('setupBtn')?.addEventListener('click', async (e)=>{
      const btn = e.currentTarget;
      const name = document.getElementById('nameIn').value.trim();
      const setupCode = document.getElementById('codeIn').value.trim();
      if(!name || !setupCode){ showError('Bitte Name und Einrichtungscode eingeben.'); return; }
      busy(btn, true, 'Anmeldung wird bestätigt …');
      try{ await A().register({ name, setupCode }); load(); }catch(err){ busy(btn, false); showError(err); }
    });
    document.getElementById('inviteBtn')?.addEventListener('click', async (e)=>{
      const btn = e.currentTarget;
      const name = document.getElementById('nameIn').value.trim();
      if(!name){ showError('Bitte gib deinen Namen ein.'); return; }
      busy(btn, true, 'Anmeldung wird bestätigt …');
      try{
        await A().register({ name, invite });
        history.replaceState(null, '', location.pathname);
        toast(`Willkommen, ${name}!`);
        load();
      }catch(err){ busy(btn, false); showError(err); }
    });
  }

  // ---------- Angemeldet ----------
  function renderLoggedIn(me){
    const p = A().profile() || {};
    const owner = me.role === 'owner';
    const initial = (me.name || '?').trim().charAt(0).toUpperCase();
    const members = me.members || [];
    host.innerHTML = `
      <div class="card cardPad accountCard">
        <div class="accountHead">
          <span class="profileBadge isIn accountAvatar"><span class="profileInitial">${esc(initial)}</span></span>
          <div><div class="accountName">${esc(me.name)}</div><div class="sub" id="syncInfo">${owner ? 'Besitzer · ' : ''}Synchronisiert · ${fmt(p.lastSync)}</div></div>
        </div>
        ${invite ? '<p class="sub">Du bist schon angemeldet. Den Einladungslink kann jemand anderes auf seinem Gerät öffnen.</p>' : ''}
        <button class="btn accountBtn" id="syncBtn" type="button">Jetzt synchronisieren</button>
        ${owner ? (me.canUpload ? `<a class="btn action accountBtn" href="{{ '/neues-rezept/' | relative_url }}">Rezept hochladen</a>` : `<p class="sub">Zum Hochladen fehlt in Cloudflare noch das GITHUB_TOKEN.</p>`) : ''}
        ${owner ? `<button class="sheetRow editSwitch" id="editModeBtn" type="button" role="switch" aria-checked="${editOn() ? 'true' : 'false'}"><span class="rowGlyph" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" style="width:18px;height:18px"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 013 3L7 19l-4 1 1-4z"/></svg></span><span class="editSwitchText"><span>Bearbeiten-Modus</span><span class="sub">Zeigt auf Rezeptseiten im Menü „Mehr“ den Punkt „Rezept bearbeiten“. Nur auf diesem Gerät und nur für dich.</span></span><span class="sheetSwitch" aria-hidden="true"></span></button>` : ''}
        <p class="accountError" id="err" hidden></p>
      </div>

      ${owner ? `
      <div class="card cardPad accountCard">
        <h2 class="h2 accountTitle">Mitglieder</h2>
        <p class="sub">Eingeladene haben ein eigenes Profil mit eigenen Favoriten, Einkaufsliste, Kühltruhe und Wochenplan. Rezepte hochladen oder ändern können sie nicht.</p>
        <div class="accountDevices">${members.length ? members.map(m=>`<div class="accountDevice"><span>${esc(m.name)}<span class="sub"> · seit ${fmtDay(m.created)}</span></span><button type="button" class="memberRemove" data-uid="${esc(m.uid)}" data-name="${esc(m.name)}">Entfernen</button></div>`).join('') : '<div class="sub">Noch niemand eingeladen.</div>'}</div>
        <button class="btn secondary accountBtn" id="inviteCreateBtn" type="button">Einladungslink erstellen</button>
        <div class="inviteBox" id="inviteBox" hidden>
          <input class="fieldInput" id="inviteUrl" readonly>
          <div class="fieldRow">
            <button class="btn accountBtn" id="inviteShare" type="button">Teilen</button>
            <button class="btn accountBtn" id="inviteCopy" type="button">Kopieren</button>
          </div>
          <p class="sub">Gilt 7 Tage und nur für eine Person.</p>
        </div>
      </div>` : ''}

      <div class="card cardPad accountCard" id="householdCard">
        <h2 class="h2 accountTitle">Gemeinsamer Haushalt</h2>
        ${hhInviteHtml(me)}
        ${me.household ? `
          <p class="sub">Ihr teilt euch Einkaufsliste und Wochenplan, und laufende Kochtimer seht ihr gegenseitig. Was einer ändert, sehen die anderen sofort.</p>
          <div class="accountDevices">${me.household.members.map(n=>`<div class="accountDevice"><span>${esc(n)}${n === me.name ? ' <span class="sub">(du)</span>' : ''}</span></div>`).join('')}</div>
          <button class="btn secondary accountBtn" id="hhInviteBtn" type="button">Jemanden hinzufügen</button>
          <div class="inviteBox" id="hhInviteBox" hidden>
            <input class="fieldInput" id="hhInviteUrl" readonly>
            <div class="fieldRow">
              <button class="btn accountBtn" id="hhShare" type="button">Teilen</button>
              <button class="btn accountBtn" id="hhCopy" type="button">Kopieren</button>
            </div>
            <p class="sub">Die Person braucht ein Profil im Kochbuch und öffnet den Link angemeldet. Gilt 7 Tage.</p>
          </div>
          <button class="btn btnGhost accountBtn" id="hhLeaveBtn" type="button">Gemeinsame Liste verlassen</button>`
        : (hhToken && me.householdInvite) ? '' : `
          <p class="sub">Teile Einkaufsliste und Wochenplan mit jemandem aus deinem Haushalt; laufende Kochtimer seht ihr dann gegenseitig. Favoriten und Kühltruhe bleiben getrennt.</p>
          <button class="btn secondary accountBtn" id="hhCreateBtn" type="button">Haushalt anlegen</button>`}
      </div>

      <div class="card cardPad accountCard">
        <h2 class="h2 accountTitle">Geräte mit Passkey</h2>
        <div class="accountDevices">${(me.devices || []).map(d=>`<div class="accountDevice"><span>${esc(d.name)}</span><span class="sub">zuletzt ${fmt(d.lastUsed)}</span></div>`).join('')}</div>
        <p class="sub">iPhone, iPad und Mac teilen den Passkey über den iCloud-Schlüsselbund. Auf anderen Geräten (z. B. einem Windows-PC) meldest du dich mit dem iPhone per QR-Code an und legst dort dann einen eigenen Passkey an.</p>
        <button class="btn accountBtn" id="addDeviceBtn" type="button">Passkey auf diesem Gerät hinzufügen</button>
      </div>

      <div class="card cardPad accountCard" id="pushCard">
        <h2 class="h2 accountTitle">Mitteilungen</h2>
        <p class="sub">${owner ? 'Du bekommst eine Mitteilung bei neuen Rezeptvorschlägen' : 'Du bekommst eine Mitteilung, wenn dein Vorschlag angeschaut wurde'}${me.household ? ', wenn jemand etwas auf die gemeinsame Einkaufsliste setzt,' : ''} und wenn ein Timer im Kochmodus abläuft – auch bei gesperrtem iPhone.</p>
        <div id="pushState"></div>
      </div>

      <div class="card cardPad accountCard" id="icalCard">
        <h2 class="h2 accountTitle">Wochenplan im Kalender</h2>
        <p class="sub">Dein Kalender zeigt die geplanten Gerichte von „anfangen“ bis zur Essenszeit und holt Änderungen selbst.</p>
        <button class="btn secondary accountBtn" id="icalBtn" type="button">Kalender abonnieren</button>
        <button class="btn btnGhost accountBtn" id="icalNew" type="button" hidden>Neuen Link erzeugen</button>
      </div>
      ${owner ? `
      <div class="card cardPad accountCard" id="planPublicCard">
        <h2 class="h2 accountTitle">Wochenplan im Widget</h2>
        <p class="sub">Damit das Widget auf dem Home-Bildschirm zeigt, was du heute und in den nächsten Tagen kochst. Solange das an ist, kann jeder mit der Adresse die geplanten Gerichte ohne Anmeldung sehen${me.household ? ' – auch die der anderen im Haushalt' : ''}.</p>
        <button class="sheetRow timerNotifyRow" id="planPublicBtn" type="button" role="switch" aria-checked="${me.planPublic ? 'true' : 'false'}"><span>Wochenplan fürs Widget freigeben</span><span class="sheetSwitch" aria-hidden="true"></span></button>
      </div>
      <div class="card cardPad accountCard" id="errLogCard">
        <h2 class="h2 accountTitle">Fehlerprotokoll</h2>
        <p class="sub">Fehler, die in der App auf einem Gerät aufgetreten sind – zum Weitergeben, wenn etwas nicht klappt.</p>
        <div class="errLog" id="errLog"><div class="sub">Wird geladen …</div></div>
        <div class="fieldRow"><button class="btn accountBtn" id="errLogCopy" type="button">Kopieren</button><button class="btn btnGhost accountBtn" id="errLogClear" type="button">Leeren</button></div>
      </div>
      <div class="card cardPad accountCard" id="usageCard">
        <h2 class="h2 accountTitle">Nutzung auf diesem Gerät</h2>
        <p class="sub">Welche Seiten und Knöpfe du wie oft benutzt – nur Zähler, keine Inhalte, nichts verlässt das Gerät. Nach ein paar Wochen zeigt die Liste, was weg kann.</p>
        <div class="errLog" id="usageList"></div>
        <div class="fieldRow"><button class="btn accountBtn" id="usageCopy" type="button">Kopieren</button><button class="btn btnGhost accountBtn" id="usageReset" type="button">Neu anfangen</button></div>
      </div>
      <div class="card cardPad accountCard" id="vitalsCard">
        <h2 class="h2 accountTitle">Leistung auf diesem Gerät</h2>
        <p class="sub">Wie schnell Seiten hier wirklich laden und reagieren (75 % der Besuche sind schneller). Gut: erstes Bild unter 1,8 s, größtes unter 2,5 s, Reaktion unter 200 ms.</p>
        <div class="errLog" id="vitalsList"></div>
        <div class="fieldRow"><button class="btn accountBtn" id="vitalsCopy" type="button">Kopieren</button></div>
      </div>` : ''}

      <div class="card cardPad accountCard">
        <h2 class="h2 accountTitle">Datensicherung</h2>
        <p class="sub">Deine Daten liegen auf diesem Gerät und auf dem Server. Eine Sicherung als Datei schadet trotzdem nie.</p>
        <a class="btn accountBtn" href="{{ '/backup/' | relative_url }}">Meine Daten sichern</a>
        ${owner ? `<button class="btn secondary accountBtn" id="exportAllBtn" type="button">Komplettsicherung aller Profile</button>
        <div class="backupList" id="backupList"></div>` : ''}
      </div>

      <div class="card cardPad accountCard">
        <button class="btn btnGhost accountBtn" id="logoutBtn" type="button">Abmelden</button>
        <button class="btn btnDangerOutline accountBtn" id="logoutAllBtn" type="button">Auf allen Geräten abmelden</button>
      </div>`;

    document.getElementById('editModeBtn')?.addEventListener('click', (e)=>{
      const on = !editOn();
      try{ localStorage.setItem('kochbuch.ui.editMode', on ? '1' : '0'); }catch{}
      e.currentTarget.setAttribute('aria-checked', on ? 'true' : 'false');
      A().renderBadges?.();
      toast(on ? 'Bearbeiten-Modus an' : 'Bearbeiten-Modus aus');
    });
    document.getElementById('syncBtn').addEventListener('click', async (e)=>{
      const btn = e.currentTarget; busy(btn, true, 'Synchronisiere …');
      try{ await A().syncNow(); document.getElementById('syncInfo').textContent = `${owner ? 'Besitzer · ' : ''}Synchronisiert · ${fmt(Date.now())}`; toast('Alles aktuell'); }
      catch(ex){ showError(ex); }
      busy(btn, false);
    });
    document.getElementById('addDeviceBtn').addEventListener('click', async (e)=>{
      const btn = e.currentTarget; busy(btn, true, 'Anmeldung wird bestätigt …');
      try{ await A().register({}); toast('Passkey hinzugefügt'); load(); }
      catch(ex){ busy(btn, false); showError(ex); }
    });
    document.getElementById('logoutBtn').addEventListener('click', async ()=>{ await A().logout(false); load(); });
    document.getElementById('logoutAllBtn').addEventListener('click', async ()=>{
      if(!confirm('Auf allen Geräten abmelden?')) return;
      try{ await A().logout(true); load(); }catch(ex){ showError(ex); }
    });

    // Einladungen & Mitglieder (nur Besitzer)
    const box = document.getElementById('inviteBox');
    document.getElementById('inviteCreateBtn')?.addEventListener('click', async (e)=>{
      const btn = e.currentTarget; busy(btn, true, 'Erstelle Link …');
      try{
        const res = await A().api('/api/invites', { method: 'POST', body: {} });
        document.getElementById('inviteUrl').value = res.url;
        box.hidden = false;
        busy(btn, false); btn.textContent = 'Neuen Link erstellen';
      }catch(ex){ busy(btn, false); showError(ex); }
    });
    document.getElementById('inviteShare')?.addEventListener('click', async ()=>{
      const url = document.getElementById('inviteUrl').value;
      const text = `Hier ist deine Einladung für Tobis Kochbuch. Öffne den Link auf deinem Handy und leg dein Profil mit Face ID an:`;
      if(navigator.share){ try{ await navigator.share({ title: 'Einladung: Tobis Kochbuch', text, url }); }catch{} }
      else{ try{ await navigator.clipboard.writeText(url); toast('Link kopiert'); }catch{} }
    });
    document.getElementById('inviteCopy')?.addEventListener('click', async ()=>{
      const inp = document.getElementById('inviteUrl');
      try{ await navigator.clipboard.writeText(inp.value); toast('Link kopiert'); }
      catch{ inp.select(); document.execCommand('copy'); toast('Link kopiert'); }
    });
    renderPush();

    document.getElementById('exportAllBtn')?.addEventListener('click', async (e)=>{
      const btn = e.currentTarget; busy(btn, true, 'Wird erstellt …');
      try{
        const data = await A().api('/api/export');
        await window.KOCHBUCH_UI?.saveFile?.(`kochbuch-komplettsicherung-${new Date().toISOString().slice(0,10)}.json`, JSON.stringify(data, null, 2));
      }catch(ex){ showError(ex); }
      busy(btn, false);
    });

    // Gemeinsame Einkaufsliste
    async function hhCall(path, body, done){
      try{ const r = await A().api(path, { method: 'POST', body: body || {} }); await A().syncNow().catch(()=>{}); if(done) done(r); }
      catch(ex){ showError(ex); }
    }
    document.getElementById('hhCreateBtn')?.addEventListener('click', ()=> hhCall('/api/household/create', {}, ()=>{ toast('Einkaufsliste wird jetzt geteilt'); load(); }));
    document.getElementById('hhLeaveBtn')?.addEventListener('click', ()=>{
      if(!confirm('Gemeinsame Einkaufsliste verlassen? Du behältst eine Kopie der Liste.')) return;
      hhCall('/api/household/leave', {}, ()=>{ toast('Du hast die gemeinsame Liste verlassen'); load(); });
    });
    document.getElementById('hhJoinBtn')?.addEventListener('click', ()=> hhCall('/api/household/join', { token: hhToken }, ()=>{
      history.replaceState(null, '', location.pathname); hhToken = ''; toast('Ihr teilt jetzt eine Einkaufsliste'); load();
    }));
    document.getElementById('hhInviteBtn')?.addEventListener('click', async (e)=>{
      const btn = e.currentTarget; busy(btn, true, 'Erstelle Link …');
      try{
        const r = await A().api('/api/household/invite', { method: 'POST', body: {} });
        document.getElementById('hhInviteUrl').value = r.url;
        document.getElementById('hhInviteBox').hidden = false;
      }catch(ex){ showError(ex); }
      busy(btn, false);
    });
    document.getElementById('hhShare')?.addEventListener('click', async ()=>{
      const url = document.getElementById('hhInviteUrl').value;
      if(navigator.share){ try{ await navigator.share({ title: 'Gemeinsame Einkaufsliste', text: 'Lass uns im Kochbuch eine Einkaufsliste teilen:', url }); }catch{} }
      else{ try{ await navigator.clipboard.writeText(url); toast('Link kopiert'); }catch{} }
    });
    document.getElementById('hhCopy')?.addEventListener('click', async ()=>{
      const inp = document.getElementById('hhInviteUrl');
      try{ await navigator.clipboard.writeText(inp.value); toast('Link kopiert'); }
      catch{ inp.select(); document.execCommand('copy'); toast('Link kopiert'); }
    });
    if(hhToken) document.getElementById('householdCard')?.scrollIntoView({ block: 'center' });

    // Wochenplan als Kalender-Abo (Dez. 2026): geheimer Link /api/plan.ics?k=… (webcal:// öffnet auf dem iPhone „Abonnieren“)
    const icalBtn = document.getElementById('icalBtn'), icalNew = document.getElementById('icalNew');
    async function ical(renew){
      try{
        const r = await A().api('/api/ical', { method: 'POST', body: renew ? { renew: true } : {} });
        icalNew.hidden = false;
        if(renew){ toast('Neuer Link – der alte gilt nicht mehr'); }
        try{ await navigator.clipboard?.writeText(r.https); }catch{}
        location.href = r.url;
      }catch(ex){ showError(ex); }
    }
    icalBtn?.addEventListener('click', ()=> ical(false));
    icalNew?.addEventListener('click', ()=>{ if(confirm('Neuen Link erzeugen? Bestehende Abos zeigen dann keine Änderungen mehr.')) ical(true); });

    // Wochenplan fürs Widget (Dez. 2026): Freigabe liegt beim Server (planpublic), nur der Besitzer kann sie ändern
    document.getElementById('planPublicBtn')?.addEventListener('click', async (e)=>{
      const btn = e.currentTarget, on = btn.getAttribute('aria-checked') !== 'true';
      btn.disabled = true;
      try{
        const r = await A().api('/api/plan-public', { method: 'POST', body: { on } });
        btn.setAttribute('aria-checked', r.on ? 'true' : 'false');
        toast(r.on ? 'Wochenplan fürs Widget freigegeben' : 'Wochenplan nicht mehr freigegeben');
      }catch(ex){ showError(ex); }
      btn.disabled = false;
    });

    // Fehlerprotokoll (Dez. 2026, nur Besitzer): /api/log
    const errBox = document.getElementById('errLog');
    let errText = '';
    async function loadErrors(){
      if(!errBox) return;
      try{
        const r = await A().api('/api/log');
        const list = r.errors || [];
        errText = list.map(e=> `${new Date(e.t).toLocaleString('de-DE')} · ${e.page}${e.skin ? ' · Skin ' + e.skin : ''}${e.v && +e.v ? ' · Stand ' + new Date(+e.v * 1000).toLocaleString('de-DE', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' }) : ''}${e.n > 1 ? ' · ' + e.n + '×' : ''}\n${e.msg}\n${e.src}:${e.line}:${e.col}\n${e.ua}${e.stack ? '\n' + e.stack : ''}`).join('\n\n');
        errBox.innerHTML = list.length
          ? list.slice(0, 30).map(e=> `<div class="errRow"><div class="errMsg">${esc(e.msg)}</div><div class="sub">${esc(new Date(e.t).toLocaleString('de-DE', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }))} · ${esc(e.page)}${e.n > 1 ? ' · ' + e.n + '×' : ''}</div></div>`).join('')
          : '<div class="sub">Keine Fehler gemeldet.</div>';
      }catch(ex){ errBox.innerHTML = `<div class="sub">${esc(ex.message || 'Konnte nicht geladen werden.')}</div>`; }
    }
    loadErrors();
    // Funktions-Inventur (20er-Liste 10): Zähler aus utils.js (kochbuch.ui.usage), nur dieses Gerät
    let usageText = '';
    function loadUsage(){
      const box = document.getElementById('usageList'); if(!box || !window.KOCHBUCH_USAGE) return;
      const u = window.KOCHBUCH_USAGE.get(), rows = Object.entries(u.c).sort((a, b)=> b[1][0] - a[1][0]);
      const since = new Date(u.since).toLocaleDateString('de-DE', { day: 'numeric', month: 'long' });
      usageText = `Nutzung seit ${since} (${rows.length} Einträge)\n` + rows.map(([k, v])=> `${v[0]}× ${k}${v[2] ? ' – ' + v[2] : ''} (zuletzt ${new Date(v[1]).toLocaleDateString('de-DE')})`).join('\n');
      box.innerHTML = `<div class="sub">Seit ${esc(since)} · ${rows.length} Einträge</div>` + rows.slice(0, 25).map(([k, v])=>
        `<div class="errRow"><div class="errMsg">${v[0]}× ${esc(v[2] || k)}</div>${v[2] ? `<div class="sub">${esc(k)}</div>` : ''}</div>`).join('');
    }
    loadUsage();
    // Leistung echter Besuche (20er-Liste 14, utils.js bindVitals): 75. Perzentil je Seitentyp
    let vitalsText = '';
    (function(){
      const box = document.getElementById('vitalsList'); const V = window.KOCHBUCH_VITALS; if(!box || !V) return;
      const all = V.get(), rows = Object.entries(all).sort((a, b)=> b[1].length - a[1].length);
      const ms = (x)=> x == null ? '–' : x >= 1000 ? (x / 1000).toFixed(1).replace('.', ',') + ' s' : x + ' ms';
      const line = ([k, r])=> ({ k, n: r.length, fcp: ms(V.p75(r, 0)), lcp: ms(V.p75(r, 1)), inp: ms(V.p75(r, 2)), cls: V.p75(r, 3) == null ? '–' : String(V.p75(r, 3)).replace('.', ',') });
      const L = rows.map(line);
      vitalsText = 'Seite · Besuche · erstes Bild · größtes Bild · Reaktion · Verrutschen\n' + L.map((x)=> `${x.k} · ${x.n} · ${x.fcp} · ${x.lcp} · ${x.inp} · ${x.cls}`).join('\n');
      box.innerHTML = L.length ? L.slice(0, 12).map((x)=> `<div class="errRow"><div class="errMsg">${esc(x.k)}</div><div class="sub">${x.n} Besuche · erstes Bild ${x.fcp} · größtes ${x.lcp} · Reaktion ${x.inp}</div></div>`).join('')
        : '<div class="sub">Noch keine Messungen – sie entstehen beim Benutzen der App.</div>';
    })();
    document.getElementById('vitalsCopy')?.addEventListener('click', async ()=>{
      try{ await navigator.clipboard.writeText(vitalsText || 'Keine Messungen.'); toast('Messwerte kopiert'); }catch{ toast('Kopieren ging nicht'); }
    });
    document.getElementById('usageCopy')?.addEventListener('click', async ()=>{
      try{ await navigator.clipboard.writeText(usageText); toast('Nutzung kopiert'); }catch{ toast('Kopieren ging nicht'); }
    });
    document.getElementById('usageReset')?.addEventListener('click', ()=>{
      const old = window.KOCHBUCH_USAGE.get(); window.KOCHBUCH_USAGE.reset(); loadUsage();
      window.KOCHBUCH_UI?.toast?.('Zähler neu gestartet', { label: 'Rückgängig', run: ()=>{ try{ localStorage.setItem('kochbuch.ui.usage', JSON.stringify(old)); }catch{} loadUsage(); } });
    });
    // Wöchentliche Sicherungen des Servers (Dez. 2026): Sonntags automatisch, die letzten vier
    (async ()=>{
      const box = document.getElementById('backupList'); if(!box) return;
      try{
        const r = await A().api('/api/backups');
        const days = r.backups || [];
        box.innerHTML = `<div class="sub" style="margin-top:12px">Automatische Sicherung jeden Sonntag${days.length ? ':' : ' – die erste entsteht am nächsten Sonntag.'}</div>` +
          days.map(d=> `<a class="sheetRow backupRow" href="/api/backup?tag=${esc(d)}" download><span>${esc(new Date(d + 'T12:00:00').toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' }))}</span><span class="sub">Herunterladen</span></a>`).join('');
      }catch{}
    })();
    document.getElementById('errLogCopy')?.addEventListener('click', async ()=>{
      try{ await navigator.clipboard.writeText(errText || 'Keine Fehler gemeldet.'); toast('Fehlerprotokoll kopiert'); }catch{ toast('Kopieren ging nicht'); }
    });
    document.getElementById('errLogClear')?.addEventListener('click', async ()=>{
      try{ await A().api('/api/log/clear', { method: 'POST', body: {} }); toast('Fehlerprotokoll geleert'); loadErrors(); }catch(ex){ showError(ex); }
    });

    host.querySelectorAll('.memberRemove').forEach(b=> b.addEventListener('click', async ()=>{
      if(!confirm(`${b.dataset.name} entfernen? Das Profil und seine gespeicherten Daten werden gelöscht.`)) return;
      try{ await A().api('/api/members/remove', { method: 'POST', body: { uid: b.dataset.uid } }); toast(`${b.dataset.name} entfernt`); load(); }
      catch(ex){ showError(ex); }
    }));
  }

  // ---------- Mitteilungen (Web Push) ----------
  const isIOS = /iPhone|iPad/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  function b64ToBytes(s){ s = s.replace(/-/g,'+').replace(/_/g,'/'); const bin = atob(s + '==='.slice((s.length + 3) % 4)); return Uint8Array.from(bin, c=>c.charCodeAt(0)); }
  async function currentSub(){
    if(!('serviceWorker' in navigator) || !('PushManager' in window)) return null;
    const reg = await navigator.serviceWorker.ready;
    return reg.pushManager.getSubscription();
  }
  async function renderPush(){
    const host = document.getElementById('pushState');
    if(!host) return;
    if(!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)){
      host.innerHTML = isIOS && !standalone
        ? '<p class="sub">Auf dem iPhone gehen Mitteilungen nur in der Home-Bildschirm-App: In Safari „Teilen → Zum Home-Bildschirm“, dann dort öffnen.</p>'
        : '<p class="sub">Dieser Browser unterstützt keine Mitteilungen.</p>';
      return;
    }
    const sub = await currentSub().catch(()=>null);
    if(Notification.permission === 'denied'){
      host.innerHTML = '<p class="sub">Mitteilungen sind für das Kochbuch blockiert. Du kannst sie in den Einstellungen des Geräts wieder erlauben.</p>';
      return;
    }
    host.innerHTML = sub
      ? `<div class="pushOn"><span class="pushDot" aria-hidden="true"></span>Auf diesem Gerät aktiv</div>
         <div class="fieldRow"><button class="btn accountBtn" id="pushTestBtn" type="button">Test senden</button><button class="btn btnGhost accountBtn" id="pushOffBtn" type="button">Ausschalten</button></div>
         <button class="sheetRow timerNotifyRow" id="timerNotifyBtn" type="button" role="switch" aria-checked="true"><span>Laufenden Timer als Mitteilung zeigen</span><span class="sheetSwitch" aria-hidden="true"></span></button>
         <button class="sheetRow timerNotifyRow" id="remindBtn" type="button" role="switch" aria-checked="true"><span>Erinnerungen aus dem Wochenplan</span><span class="sheetSwitch" aria-hidden="true"></span></button>
         <p class="sub">Am Vorabend ans Auftauen denken, rechtzeitig marinieren, 30 Min vor dem Anfangen ein Hinweis – nach der Essenszeit auf der Rezeptseite.</p>
         <p class="sub">Solange ein Kochtimer läuft, steht „Fertig um …“ in den Mitteilungen. Die Mitteilung beim Ablauf kommt unabhängig davon.</p>`
      : `<button class="btn secondary accountBtn" id="pushOnBtn" type="button">Mitteilungen aktivieren</button>`;
    document.getElementById('pushOnBtn')?.addEventListener('click', async (e)=>{
      const btn = e.currentTarget; busy(btn, true, 'Einen Moment …');
      try{
        const perm = await Notification.requestPermission();
        if(perm !== 'granted') throw new Error('Mitteilungen wurden nicht erlaubt.');
        const { key } = await A().api('/api/push/key');
        const reg = await navigator.serviceWorker.ready;
        const s = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(key) });
        await A().api('/api/push/subscribe', { method: 'POST', body: { subscription: s.toJSON() } });
        toast('Mitteilungen aktiviert');
      }catch(ex){ showError(ex); }
      renderPush();
    });
    // Erinnerungen aus dem Wochenplan (Dez. 2026): Einstellung liegt beim Server (remind:<uid>), gilt für alle Geräte des Profils
    const rb = document.getElementById('remindBtn');
    if(rb){
      const on = ()=>{ try{ return localStorage.getItem('kochbuch.ui.remind') !== '0'; }catch(e){ return true; } };
      rb.setAttribute('aria-checked', on() ? 'true' : 'false');
      rb.addEventListener('click', async ()=>{
        const next = !on();
        try{ if(next) localStorage.removeItem('kochbuch.ui.remind'); else localStorage.setItem('kochbuch.ui.remind', '0'); }catch(e){}
        rb.setAttribute('aria-checked', next ? 'true' : 'false');
        try{ await A().api('/api/reminders', { method: 'POST', body: { on: next } }); toast(next ? 'Erinnerungen an' : 'Erinnerungen aus'); }catch(ex){ showError(ex); }
      });
    }
    // Stehende Mitteilung für laufende Timer (pro Gerät, Standard an): kochbuch.ui.timerNotify = "0" schaltet sie ab
    const tn = document.getElementById('timerNotifyBtn');
    if(tn){
      const on = ()=>{ try{ return localStorage.getItem('kochbuch.ui.timerNotify') !== '0'; }catch(e){ return true; } };
      tn.setAttribute('aria-checked', on() ? 'true' : 'false');
      tn.addEventListener('click', ()=>{ try{ if(on()) localStorage.setItem('kochbuch.ui.timerNotify', '0'); else localStorage.removeItem('kochbuch.ui.timerNotify'); }catch(e){} tn.setAttribute('aria-checked', on() ? 'true' : 'false'); });
    }
    document.getElementById('pushTestBtn')?.addEventListener('click', async (e)=>{
      const btn = e.currentTarget; busy(btn, true, 'Wird gesendet …');
      try{ await A().api('/api/push/test', { method: 'POST', body: {} }); toast('Test-Mitteilung gesendet'); }
      catch(ex){ showError(ex); }
      busy(btn, false);
    });
    document.getElementById('pushOffBtn')?.addEventListener('click', async ()=>{
      try{
        const s = await currentSub();
        if(s){ await A().api('/api/push/unsubscribe', { method: 'POST', body: { endpoint: s.endpoint } }).catch(()=>{}); await s.unsubscribe(); }
        toast('Mitteilungen aus');
      }catch(ex){ showError(ex); }
      renderPush();
    });
  }

  async function load(){
    try{
      const q = new URLSearchParams();
      if(invite) q.set('einladung', invite);
      if(hhToken) q.set('haushalt', hhToken);
      const me = await A().me(q.toString() ? `?${q}` : '');
      if(me.loggedIn){
        const p = A().profile();
        // Profil fehlt lokal (z. B. Abmelden ohne Netz), Server-Sitzung gilt aber noch: wieder eintragen, sonst ruht der Sync
        if(!p) localStorage.setItem('kochbuch.profile', JSON.stringify({ name: me.name, uid: me.uid, role: me.role, lastSync: null }));
        else if(p.role !== me.role || p.name !== me.name) localStorage.setItem('kochbuch.profile', JSON.stringify({ ...p, name: me.name, uid: me.uid, role: me.role }));
        renderLoggedIn(me);
        if(location.hash === '#pushCard') setTimeout(()=> document.getElementById('pushCard')?.scrollIntoView({ block: 'center' }), 100);
      }else{
        if(A().profile()) await A().logout(false);
        renderLoggedOut(me);
      }
    }catch(err){
      // Technische Fehler (z. B. „Fehler 404“) nicht anzeigen, sondern sagen, was los ist und was hilft
      const offline = navigator.onLine === false;
      const msg = offline ? 'Du bist gerade offline. Deine Rezepte, Listen und Pläne funktionieren trotzdem; synchronisiert wird, sobald du wieder online bist.'
        : (err && err.status && err.status < 500 && err.message && !/^Fehler \d+$/.test(err.message)) ? err.message
        : 'Das Profil ist gerade nicht erreichbar. Deine Daten auf diesem Gerät bleiben erhalten.';
      // Profil auf dem Gerät bekannt (Dez. 2026): zeigen, wer angemeldet ist und wann zuletzt abgeglichen wurde – statt nur einer Fehlermeldung
      let who = '';
      try{
        const p = JSON.parse(localStorage.getItem('kochbuch.profile') || 'null');
        if(p && p.name){
          const ls = p.lastSync ? new Date(p.lastSync) : null;
          const when = ls && !isNaN(ls) ? ls.toLocaleString('de-DE', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) : '';
          who = `<div class="uEmptyText kontoWho">Angemeldet als <b>${esc(p.name)}</b>${when ? ` · zuletzt abgeglichen am ${esc(when)}` : ''}. Änderungen auf diesem Gerät werden abgeglichen, sobald die Verbindung wieder steht.</div>`;
        }
      }catch(e){}
      host.innerHTML = `<div class="uEmpty"><div class="uEmptyTitle">${offline ? 'Offline' : 'Gerade keine Verbindung'}</div>${who || `<div class="uEmptyText">${esc(msg)}</div>`}<button class="btn accountBtn" id="retryBtn" type="button" style="margin-top:16px">Erneut versuchen</button></div>`;
      host.querySelector('#retryBtn').addEventListener('click', load);
    }
  }

  if(window.KOCHBUCH_ACCOUNT) load(); else document.addEventListener('DOMContentLoaded', load);
})();
</script>
