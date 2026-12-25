// Rezept als kurzes Video (Dez. 2026, 100er-Liste G71): Rezept → Mehr → „Als Video teilen“. Im Gerät gemalt (Canvas 1080 × 1920,
// 30 Bilder/s) und mit MediaRecorder aufgenommen – nichts geht an einen Server. Ablauf (~14 s): Foto fährt heran + Name, Zutaten,
// die wichtigsten Schritte als Überschriften, Abspann „Tobis Kochbuch“. MP4, wo der Browser es kann (Safari), sonst WebM.
// Wird erst beim Antippen geladen (`KOCHBUCH_SHARE_VIDEO()`).
(()=>{
  "use strict";
  const D = window.RECIPE_DATA; if(!D) return;
  const W = 1080, H = 1920, PAD = 84, FPS = 30;
  const css = (n, d)=> (getComputedStyle(document.documentElement).getPropertyValue(n) || "").trim() || d;
  const loadImg = (src)=> new Promise((ok)=>{ if(!src) return ok(null); const i = new Image(); i.onload = ()=> ok(i); i.onerror = ()=> ok(null); i.src = src; });
  const ease = (t)=> 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);
  function wrap(ctx, text, width, max){
    const words = String(text || "").split(/\s+/), lines = []; let line = "";
    for(const w of words){ const t = line ? line + " " + w : w; if(ctx.measureText(t).width > width && line){ lines.push(line); line = w; } else line = t; }
    if(line) lines.push(line);
    if(lines.length > max){ lines.length = max; lines[max - 1] = lines[max - 1].replace(/\s*\S*$/, "") + " …"; }
    return lines;
  }
  function stepHeads(){
    const CS = window.KOCHBUCH_COOKSCENE;
    const lis = [...document.querySelectorAll(".recipeBody > ol > li")].map((li)=>{ const c = li.cloneNode(true); c.querySelectorAll(".twNote, .afHint, .stepHead, .coreHint, .partQty, .stepDur").forEach((n)=> n.remove()); return c.textContent.replace(/\s+/g, " ").trim(); }).filter(Boolean);
    const heads = lis.map((t)=>{ const strong = t.match(/^([^:]{3,40}):/); const a = CS ? CS.analyze(t).title : ""; return (strong && strong[1]) || a || t.split(/[.!?]/)[0]; }).filter(Boolean);
    // höchstens 5: gleichmäßig verteilt, letzter Schritt immer dabei
    if(heads.length <= 5) return heads;
    const out = []; for(let i = 0; i < 5; i++) out.push(heads[Math.round(i * (heads.length - 1) / 4)]); return out;
  }
  async function make(onProgress){
    if(!window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream) throw new Error("Video wird von diesem Browser nicht unterstützt");
    const c = document.createElement("canvas"); c.width = W; c.height = H;
    // Safari nimmt von einer Leinwand außerhalb des Dokuments keine Bilder auf (leeres Video) – darum winzig und unsichtbar einhängen
    c.setAttribute("aria-hidden", "true");
    c.style.cssText = "position:fixed;left:0;top:0;width:2px;height:2px;opacity:.01;pointer-events:none;z-index:-1";
    document.body.appendChild(c);
    const x = c.getContext("2d");
    const bg = css("--bg", "#F3F4F2"), field = css("--field", "#1D4A33"), text = css("--text", "#1A1C1A"), sub = css("--sub2", "#5C625E"), leaf = css("--leaf", "#1D4A33");
    try{ await document.fonts?.load?.("700 80px Fraunces"); }catch{}
    const serif = document.fonts?.check?.("700 80px Fraunces") ? "Fraunces, Georgia, serif" : "Georgia, serif";
    const sans = "-apple-system, BlinkMacSystemFont, 'Inter', 'Segoe UI', Roboto, sans-serif";
    const img = await loadImg(D.image ? D.image.replace(/\.jpg(\?|$)/, "-960.webp$1") : "") || await loadImg(D.image);
    const ings = [...document.querySelectorAll("#ingredientsList .uRow")].map((r)=> ({ n: (r.querySelector(".uName")?.textContent || "").trim(), q: (r.querySelector(".uRight")?.textContent || "").trim() })).filter((r)=> r.n).slice(0, 14);
    const heads = stepHeads();
    const T1 = 3.2, T2 = T1 + 4.2, T3 = T2 + Math.max(2.5, heads.length * 1.2), T4 = T3 + 2;
    const photo = (zoom, dim)=>{
      if(img){ const k = Math.max(W / img.naturalWidth, H / img.naturalHeight) * zoom, w = img.naturalWidth * k, h = img.naturalHeight * k; x.drawImage(img, (W - w) / 2, (H - h) / 2, w, h); }
      else { x.fillStyle = field; x.fillRect(0, 0, W, H); }
      if(dim){ x.fillStyle = `rgba(0,0,0,${dim})`; x.fillRect(0, 0, W, H); }
    };
    function frame(t){
      x.globalAlpha = 1; x.textBaseline = "alphabetic";
      if(t < T1){
        photo(1.12 - 0.08 * ease(t / T1), 0.18);
        const g = x.createLinearGradient(0, H * 0.5, 0, H); g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(1, "rgba(0,0,0,.72)"); x.fillStyle = g; x.fillRect(0, H * 0.5, W, H * 0.5);
        const a = ease((t - 0.3) / 0.8); x.globalAlpha = a; x.fillStyle = "#fff"; x.font = `700 96px ${serif}`;
        let y = H - 330 + (1 - a) * 40; for(const l of wrap(x, D.title, W - PAD * 2, 3)){ x.fillText(l, PAD, y); y += 108; }
        if(D.subtitle){ x.font = `500 42px ${sans}`; for(const l of wrap(x, D.subtitle, W - PAD * 2, 2)){ x.fillText(l, PAD, y - 30); y += 54; } }
        return;
      }
      if(t < T2){
        const p = (t - T1);
        x.fillStyle = bg; x.fillRect(0, 0, W, H);
        x.fillStyle = leaf; x.font = `700 64px ${serif}`; x.globalAlpha = ease(p / 0.4); x.fillText("Das brauchst du", PAD, 260);
        const meta = [D.time, document.getElementById("servingsInput")?.value ? `${document.getElementById("servingsInput").value} Portionen` : ""].filter(Boolean).join("  ·  ");
        x.fillStyle = sub; x.font = `500 38px ${sans}`; if(meta) x.fillText(meta, PAD, 330);
        x.font = `500 44px ${sans}`;
        ings.forEach((r, i)=>{
          const a = ease((p - 0.25 - i * 0.12) / 0.35); if(a <= 0) return;
          x.globalAlpha = a; const y = 460 + i * 92 + (1 - a) * 24;
          x.fillStyle = leaf; x.beginPath(); x.arc(PAD + 10, y - 14, 8, 0, Math.PI * 2); x.fill();
          x.fillStyle = text; let label = (r.q ? r.q + "  " : "") + r.n; while(x.measureText(label).width > W - PAD * 2 - 44 && label.length > 4) label = label.slice(0, -2).trimEnd() + "…";
          x.fillText(label, PAD + 40, y);
        });
        return;
      }
      if(t < T3){
        const p = t - T2, per = (T3 - T2) / Math.max(1, heads.length), i = Math.min(heads.length - 1, Math.floor(p / per)), q = (p - i * per) / per;
        photo(1.04, 0.55);
        x.fillStyle = "#fff"; x.font = `600 40px ${sans}`; x.globalAlpha = 0.85; x.fillText(`Schritt ${i + 1} von ${heads.length}`, PAD, H / 2 - 170);
        const a = Math.min(ease(q / 0.25), 1 - ease((q - 0.85) / 0.15)); x.globalAlpha = Math.max(0, a);
        x.font = `700 92px ${serif}`; let y = H / 2 - 40 + (1 - ease(q / 0.25)) * 30;
        for(const l of wrap(x, heads[i] || "", W - PAD * 2, 3)){ x.fillText(l, PAD, y); y += 104; }
        return;
      }
      const p = t - T3, light = false;
      x.fillStyle = light ? bg : field; x.fillRect(0, 0, W, H);
      x.globalAlpha = ease(p / 0.6); x.fillStyle = "#fff"; x.font = `700 110px ${serif}`;
      x.fillText("Tobis", PAD, H / 2 - 20); x.fillText("Kochbuch", PAD, H / 2 + 100);
      x.font = `500 44px ${sans}`; x.globalAlpha = ease((p - 0.4) / 0.6) * 0.85; x.fillText(D.title, PAD, H / 2 + 200);
    }
    const type = ["video/mp4;codecs=avc1", "video/mp4", "video/webm;codecs=vp9", "video/webm"].find((m)=> MediaRecorder.isTypeSupported?.(m)) || "";
    const stream = c.captureStream(FPS), chunks = [];
    const rec = new MediaRecorder(stream, type ? { mimeType: type, videoBitsPerSecond: 6_000_000 } : undefined);
    rec.ondataavailable = (e)=>{ if(e.data && e.data.size) chunks.push(e.data); };
    const done = new Promise((ok)=>{ rec.onstop = ok; });
    frame(0); rec.start(500);
    const t0 = performance.now();
    await new Promise((ok)=>{
      const tick = ()=>{ const t = (performance.now() - t0) / 1000; frame(Math.min(t, T4)); onProgress?.(Math.min(1, t / T4)); if(t >= T4) return ok(); requestAnimationFrame(tick); };
      requestAnimationFrame(tick);
    });
    if(rec.state === "recording"){ try{ rec.requestData(); }catch{} rec.stop(); }
    await done; stream.getTracks().forEach((tr)=> tr.stop()); c.remove();
    const mime = (rec.mimeType || type || "video/webm").split(";")[0];
    const blob = new Blob(chunks, { type: mime });
    if(!blob.size) throw new Error("leere Aufnahme");
    return blob;
  }
  async function share(btn){
    const UI = window.KOCHBUCH_UI || {};
    const lbl = btn && btn.querySelector("span:last-child"), old = lbl ? lbl.textContent : "";
    try{
      if(btn) btn.disabled = true;
      const blob = await make((p)=>{ if(lbl) lbl.textContent = `Video wird erstellt … ${Math.round(p * 100)} %`; });
      const ext = /mp4/.test(blob.type) ? "mp4" : "webm";
      const name = (D.path || "rezept").replace(/^_recipes\//, "").replace(/\.md$/, "") + "." + ext;
      ready = new File([blob], name, { type: blob.type });
      // Das iPhone erlaubt das Teilen-Menü nur direkt nach einem Antippen – nach ~15 s Aufnahme ist das vorbei (NotAllowedError).
      // Darum: fertig melden und mit einem neuen Antippen („Teilen“ im Hinweis oder derselbe Knopf) teilen.
      if(lbl) lbl.textContent = "Video teilen";
      if(btn) btn.disabled = false;
      UI.toast?.("Video ist fertig", { label: "Teilen", run: ()=> send(btn) });
      return;
    }catch(e){
      console.error(e); try{ window.KOCHBUCH_LOG_ERROR?.("Video: " + (e && (e.name + " " + e.message)), "share-video.js", 0, 0, e && e.stack); }catch{}
      UI.toast?.(e && /unterstützt/.test(e.message) ? e.message : "Das Video ließ sich gerade nicht erstellen.");
    }
    if(lbl) lbl.textContent = old; if(btn) btn.disabled = false;
  }
  let ready = null, oldLabel = "";
  async function send(btn){
    const UI = window.KOCHBUCH_UI || {}, file = ready; if(!file) return;
    const lbl = btn && btn.querySelector("span:last-child");
    try{
      if(navigator.canShare && navigator.canShare({ files: [file] })){
        try{ await navigator.share({ files: [file], title: D.title }); }
        catch(e){ if(e && e.name === "AbortError") return; throw e; }
      }else{
        const a = document.createElement("a"); a.href = URL.createObjectURL(file); a.download = file.name;
        document.body.appendChild(a); a.click(); setTimeout(()=>{ URL.revokeObjectURL(a.href); a.remove(); }, 4000);
        UI.toast?.("Video gespeichert");
      }
      ready = null; if(lbl && oldLabel) lbl.textContent = oldLabel;
    }catch(e){
      console.error(e); try{ window.KOCHBUCH_LOG_ERROR?.("Video teilen: " + (e && (e.name + " " + e.message)), "share-video.js", 0, 0, e && e.stack); }catch{}
      UI.toast?.("Teilen ging nicht – noch einmal auf „Video teilen“ tippen");
    }
  }
  async function shareOrMake(btn){
    if(ready) return send(btn);
    const lbl = btn && btn.querySelector("span:last-child"); if(lbl && !oldLabel) oldLabel = lbl.textContent;
    return share(btn);
  }
  window.KOCHBUCH_SHARE_VIDEO = shareOrMake;
  window.KOCHBUCH_MAKE_VIDEO = make;   // für Tests
})();
