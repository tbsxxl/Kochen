(function(){
  const KEYS = [
    "kochbuch.stats",
    "kochbuch.freezer",
    "kochbuch.shopping",
    "kochbuch.plan",
    "kochbuch.notes",
    "kochbuch.shopsections",
    "kochbuch.ui.pantry",
    "kochbuch.spices",
    "kochbuch.pantry",
    "kochbuch.collections",
    "kochbuch.hhnotes",
    "kochbuch.menus",
    "kochbuch.fridge",
    "kochbuch.avoid",
    "kochbuch.wishes"
  ];

  const $ = (s)=>document.querySelector(s);
  const out = $("#exportOut");
  const inp = $("#importIn");

  function safeGet(k){
    try{ return JSON.parse(localStorage.getItem(k) || "null"); }catch{ return null; }
  }
  function safeSet(k, v){
    try{ localStorage.setItem(k, JSON.stringify(v)); }catch{}
  }

  function exportAll(){
    const payload = { version: 1, created: new Date().toISOString(), data: {} };
    for(const k of KEYS){
      const v = safeGet(k);
      if(v !== null) payload.data[k] = v;
    }
    return JSON.stringify(payload, null, 2);
  }

  // Backups von der alten GitHub-Pages-Version enthalten Pfade wie
  // "/Kochen/rezepte/x/". Auf Cloudflare liegt die Seite im Root.
  const OLD_BASE = /^(https?:\/\/[^/]+)?\/Kochen(?=\/)/i;
  function migratePaths(v){
    if(typeof v === "string") return v.replace(OLD_BASE, "");
    if(Array.isArray(v)) return v.map(migratePaths);
    if(v && typeof v === "object"){
      const out = {};
      for(const k of Object.keys(v)) out[migratePaths(k)] = migratePaths(v[k]);
      return out;
    }
    return v;
  }

  function parseImport(){
    const txt = String(inp.value || "").trim();
    if(!txt) throw new Error("Wähle zuerst eine Sicherungsdatei oder füge den Text einer Sicherung ein.");
    let obj;
    try{ obj = JSON.parse(txt); }
    catch{ throw new Error("Das ist keine gültige Sicherung. Bitte die ganze Datei bzw. den ganzen Text einfügen."); }
    if(!obj || typeof obj !== "object" || !obj.data) throw new Error("Das ist keine Sicherung aus dem Kochbuch. Wähle eine Datei, die du unter „Datensicherung“ gesichert hast.");
    return obj;
  }

  function applyImport(mode){
    const obj = parseImport();
    const data = migratePaths(obj.data);

    for(const k of Object.keys(data)){
      if(!KEYS.includes(k)) continue;

      if(mode === "overwrite"){
        safeSet(k, data[k]);
        continue;
      }

      const cur = safeGet(k);
      const incoming = data[k];

      if(cur && typeof cur === "object" && !Array.isArray(cur) && incoming && typeof incoming === "object" && !Array.isArray(incoming)){
        safeSet(k, { ...cur, ...incoming });
      }else if(Array.isArray(cur) && Array.isArray(incoming)){
        // Einkaufsliste: gleiche Zutat + Einheit nur einmal (wie beim Sync); sonst ganze Einträge vergleichen
        const keyOf = k === "kochbuch.shopping"
          ? (x)=> `${String(x && x.item || "").trim().toLowerCase()}|${String(x && x.unit || "").trim().toLowerCase()}`
          : (x)=> JSON.stringify(x);
        const seen = new Set(cur.map(keyOf));
        const merged = cur.slice();
        for(const x of incoming){
          const s = keyOf(x);
          if(!seen.has(s)){ seen.add(s); merged.push(x); }
        }
        safeSet(k, merged);
      }else if(cur == null){
        safeSet(k, incoming);
      }
    }
  }

  const toast = (t, action)=>{ try{ window.KOCHBUCH_UI?.toast?.(t, action); }catch{} };
  // 50er-Liste 4 Nr. 43: wie viel auf dem Gerät liegt (Daten der App) und ob der Browser es dauerhaft behält
  (async ()=>{
    const el = $("#storeSize"); if(!el) return;
    let n = 0; try{ for(let i = 0; i < localStorage.length; i++){ const k = localStorage.key(i); if(k && k.startsWith("kochbuch.")) n += k.length + (localStorage.getItem(k) || "").length; } }catch{}
    let kept = ""; try{ if(navigator.storage?.persisted) kept = (await navigator.storage.persisted()) ? " · vom Browser dauerhaft behalten" : " · kann der Browser bei Platzmangel löschen – darum sichern"; }catch{}
    el.textContent = `Auf diesem Gerät: ca. ${Math.max(1, Math.round(n * 2 / 1024))} KB Daten${kept}`; el.hidden = false;
  })();
  $("#saveFile")?.addEventListener("click", ()=>{
    const day = new Date().toISOString().slice(0, 10);
    window.KOCHBUCH_UI?.saveFile?.(`kochbuch-backup-${day}.json`, exportAll());
    try{ localStorage.setItem("kochbuch.ui.lastBackup", String(Date.now())); }catch{}   // 50er-Liste 3 Nr. 45: Erinnerung auf der Startseite zurücksetzen
  });
  $("#doExport")?.addEventListener("click", ()=>{
    $("#exportBox").hidden = false;
    out.value = exportAll();
    out.focus(); out.select();
  });
  $("#importFile")?.addEventListener("change", async (e)=>{
    const f = e.target.files && e.target.files[0];
    if(!f) return;
    inp.value = await f.text();
    toast("Datei geladen – jetzt „Zusammenführen“ oder „Ersetzen“");
  });

  $("#copyExport")?.addEventListener("click", async ()=>{
    try{ await navigator.clipboard.writeText(out.value || ""); toast("Kopiert"); }
    catch{ toast("Kopieren hat nicht geklappt – markiere den Text und kopiere ihn selbst"); out.focus(); out.select(); }
  });

  // Ersetzen und Zusammenführen ohne Rückfrage, dafür mit „Rückgängig“ (H84: ein Hinweis-Stil statt alert/confirm)
  const withUndo = (mode, done, fail)=>{
    const before = {}; KEYS.forEach(k=>{ before[k] = localStorage.getItem(k); });
    try{
      applyImport(mode);
      toast(done, { label: "Rückgängig", run: ()=>{ KEYS.forEach(k=>{ try{ before[k] == null ? localStorage.removeItem(k) : localStorage.setItem(k, before[k]); }catch{} }); toast("Alter Stand wiederhergestellt"); } });
    }catch(e){ toast(e.message || fail); }
  };
  $("#doImport")?.addEventListener("click", ()=> withUndo("overwrite", "Daten ersetzt", "Wiederherstellen hat nicht geklappt"));
  $("#mergeImport")?.addEventListener("click", ()=> withUndo("merge", "Daten zusammengeführt", "Zusammenführen hat nicht geklappt"));
})();