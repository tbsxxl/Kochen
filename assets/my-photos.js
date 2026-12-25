// Eigene Fotos vom Ergebnis (Dez. 2026): nach „Gekocht“ (Abschluss im Kochmodus) oder unter „Meine Notizen“ ein Foto vom eigenen Teller.
// Bleibt nur auf diesem Gerät (IndexedDB „kochbuch-fotos“, verkleinert auf 1600 px, JPEG) – wird nicht synchronisiert und ist nicht
// in der Datensicherung. Zeigt sich auf der Rezeptseite unter „So sah’s bei mir aus“ und in „Dein Kochjahr“.
//   KOCHBUCH_MYPHOTOS.add(rezeptId, datei) · list(rezeptId) · all() · remove(key)   → Ereignis „kochbuch:myphotos“
(()=>{
  "use strict";
  const DB = "kochbuch-fotos", STORE = "photos", MAX = 1600;
  let dbp = null;
  const db = ()=> dbp || (dbp = new Promise((ok, no)=>{
    if(!("indexedDB" in window)) return no(new Error("kein IndexedDB"));
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = ()=>{ const s = r.result.createObjectStore(STORE, { keyPath: "key", autoIncrement: true }); s.createIndex("rid", "rid"); };
    r.onsuccess = ()=> ok(r.result); r.onerror = ()=> no(r.error);
  }));
  const tx = async (mode, fn)=>{ const d = await db(); return new Promise((ok, no)=>{ const t = d.transaction(STORE, mode), s = t.objectStore(STORE); let out; Promise.resolve(fn(s, (v)=>{ out = v; })).catch(no); t.oncomplete = ()=> ok(out); t.onerror = ()=> no(t.error); t.onabort = ()=> no(t.error); }); };
  const req = (r)=> new Promise((ok, no)=>{ r.onsuccess = ()=> ok(r.result); r.onerror = ()=> no(r.error); });

  // Foto verkleinern (Hochformat-Fotos vom iPhone: createImageBitmap beachtet die Drehung aus EXIF)
  async function shrink(file){
    let bmp = null;
    try{ bmp = await createImageBitmap(file, { imageOrientation: "from-image" }); }catch{}
    if(!bmp){ bmp = await new Promise((ok, no)=>{ const i = new Image(); i.onload = ()=> ok(i); i.onerror = no; i.src = URL.createObjectURL(file); }); }
    const w0 = bmp.width || bmp.naturalWidth, h0 = bmp.height || bmp.naturalHeight, k = Math.min(1, MAX / Math.max(w0, h0));
    const c = document.createElement("canvas"); c.width = Math.round(w0 * k); c.height = Math.round(h0 * k);
    c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
    return new Promise((ok)=> c.toBlob((b)=> ok(b || file), "image/jpeg", 0.84));
  }
  const fire = ()=> window.dispatchEvent(new Event("kochbuch:myphotos"));
  const API = {
    async add(rid, file){
      const blob = await shrink(file);
      const rec = { rid, t: Date.now(), blob };
      rec.key = await tx("readwrite", async (s, set)=> set(await req(s.add(rec))));
      fire(); return rec;
    },
    list: (rid)=> tx("readonly", async (s, set)=> set(((await req(s.index("rid").getAll(rid))) || []).sort((a, b)=> b.t - a.t))).catch(()=> []),
    all: ()=> tx("readonly", async (s, set)=> set(((await req(s.getAll())) || []).sort((a, b)=> b.t - a.t))).catch(()=> []),
    async remove(key){ await tx("readwrite", (s)=> req(s.delete(key))); fire(); }
  };
  window.KOCHBUCH_MYPHOTOS = API;

  // ---------- Rezeptseite ----------
  const D = window.RECIPE_DATA, UI = window.KOCHBUCH_UI || {};
  if(!D) return;
  const box = document.getElementById("myPhotos"), grid = document.getElementById("myPhotoGrid");
  const fmt = (t)=> new Date(t).toLocaleDateString("de-DE", { day: "numeric", month: "long", year: "numeric" });
  let urls = [];
  async function paint(){
    if(!box) return;
    urls.forEach((u)=> URL.revokeObjectURL(u)); urls = [];
    const l = await API.list(D.id);
    grid.innerHTML = l.map((p)=>{ const u = URL.createObjectURL(p.blob); urls.push(u); return `<button type="button" class="myPhoto pressable" data-key="${p.key}" aria-label="Dein Foto vom ${fmt(p.t)} ansehen"><img decoding="async" src="${u}" alt=""></button>`; }).join("");
    box.classList.toggle("hasPhotos", l.length > 0);
    // Abschluss im Kochmodus: das eigene Foto ersetzt das Rezeptfoto, sobald es eins von heute gibt
    const today = l.find((p)=> new Date(p.t).toDateString() === new Date().toDateString());
    const cd = document.querySelector("#cookDone .cdPhoto");
    if(cd && today){ let img = cd.querySelector("img"); if(!img){ img = document.createElement("img"); img.alt = ""; cd.appendChild(img); } img.src = URL.createObjectURL(today.blob); img.removeAttribute("onerror"); }
  }
  async function take(input){
    const f = input.files && input.files[0]; input.value = "";
    if(!f) return;
    try{ await API.add(D.id, f); UI.toast?.("Foto gespeichert – nur auf diesem Gerät"); try{ UI.haptic?.("success"); }catch{} }
    catch(e){ console.error(e); UI.toast?.("Das Foto ließ sich nicht speichern."); }
  }
  document.querySelectorAll(".myPhotoInput").forEach((i)=> i.addEventListener("change", ()=> take(i)));
  window.addEventListener("kochbuch:myphotos", paint);
  paint();

  // Ansehen + Löschen
  const ov = document.getElementById("myPhotoOverlay"), sh = document.getElementById("myPhotoSheet");
  let openKey = null;
  const show = (on)=>{ ov?.classList.toggle("open", on); sh?.classList.toggle("open", on); sh?.setAttribute("aria-hidden", on ? "false" : "true"); };
  grid?.addEventListener("click", async (e)=>{
    const b = e.target.closest("[data-key]"); if(!b || !sh) return;
    const l = await API.list(D.id), p = l.find((x)=> String(x.key) === b.dataset.key); if(!p) return;
    openKey = p.key;
    sh.querySelector("#myPhotoBig").src = b.querySelector("img").src;
    sh.querySelector("#myPhotoDate").textContent = fmt(p.t);
    show(true);
  });
  document.getElementById("myPhotoClose")?.addEventListener("click", ()=> show(false));
  ov?.addEventListener("click", ()=> show(false));
  document.getElementById("myPhotoDelete")?.addEventListener("click", async ()=>{
    if(openKey == null) return;
    const l = await API.list(D.id), p = l.find((x)=> x.key === openKey);
    show(false); await API.remove(openKey);
    UI.toast?.("Foto gelöscht", { label: "Rückgängig", run: async ()=>{ if(p) await tx("readwrite", (s)=> req(s.put(p))); fire(); } });
  });
})();
