// Rezept als Bild teilen (Dez. 2026): Rezept → Mehr → „Als Bild teilen“. Malt im Gerät ein Bild im Story-Format (1080 × 1920):
// Foto oben, Name, Untertitel, Zeit · Portionen, Zutaten (aktuelle Portionen, mit eigenen Änderungen) und unten „Tobis Kochbuch“.
// Farben aus dem aktiven Look (--field, --bg, --text, --leaf), damit es zu Skin/Farbwelt passt. Teilen-Menü, sonst Download.
(()=>{
  "use strict";
  const D = window.RECIPE_DATA, btn = document.getElementById("shareImgBtn");
  if(!D || !btn) return;
  const W = 1080, H = 1920, PAD = 84;
  const css = (n, d)=> (getComputedStyle(document.documentElement).getPropertyValue(n) || "").trim() || d;
  const loadImg = (src)=> new Promise((ok)=>{ if(!src) return ok(null); const i = new Image(); i.onload = ()=> ok(i); i.onerror = ()=> ok(null); i.src = src; });

  // Zeilen umbrechen; gibt die Zeilen zurück (höchstens max, letzte mit …)
  function wrap(ctx, text, width, max){
    const words = String(text || "").split(/\s+/), lines = [];
    let line = "";
    for(const w of words){
      const t = line ? line + " " + w : w;
      if(ctx.measureText(t).width > width && line){ lines.push(line); line = w; } else line = t;
    }
    if(line) lines.push(line);
    if(lines.length > max){ lines.length = max; lines[max - 1] = lines[max - 1].replace(/\s*\S*$/, "") + " …"; }
    return lines;
  }

  async function paint(){
    const c = document.createElement("canvas"); c.width = W; c.height = H;
    const x = c.getContext("2d");
    const bg = css("--bg", "#F3F4F2"), field = css("--field", "#1D4A33"), text = css("--text", "#1A1C1A"), sub = css("--sub2", "#5C625E"), leaf = css("--leaf", "#1D4A33");
    try{ await document.fonts?.load?.("700 80px Fraunces"); }catch{}
    const serif = document.fonts && document.fonts.check && document.fonts.check("700 80px Fraunces") ? "Fraunces, Georgia, serif" : "Georgia, serif";
    const sans = "-apple-system, BlinkMacSystemFont, 'Inter', 'Segoe UI', Roboto, sans-serif";
    x.fillStyle = bg; x.fillRect(0, 0, W, H);

    // Foto: obere 1080 × 900, zugeschnitten wie object-fit: cover
    const img = await loadImg(D.image ? D.image.replace(/\.jpg(\?|$)/, "-960.webp$1") : "") || await loadImg(D.image);
    const PH = 900;
    if(img){
      const k = Math.max(W / img.naturalWidth, PH / img.naturalHeight), w = img.naturalWidth * k, h = img.naturalHeight * k;
      x.drawImage(img, (W - w) / 2, (PH - h) / 2, w, h);
    }else{ x.fillStyle = field; x.fillRect(0, 0, W, PH); }

    let y = PH + 96;
    x.fillStyle = text; x.textBaseline = "alphabetic";
    x.font = `700 84px ${serif}`;
    for(const l of wrap(x, D.title, W - PAD * 2, 2)){ x.fillText(l, PAD, y); y += 96; }
    if(D.subtitle){ x.fillStyle = sub; x.font = `500 40px ${sans}`; for(const l of wrap(x, D.subtitle, W - PAD * 2, 2)){ x.fillText(l, PAD, y - 20); y += 52; } y += 4; }
    // Zeit · Portionen
    const serv = document.getElementById("servingsInput")?.value || D.baseServings || "";
    const meta = [D.time, serv ? `${serv} ${String(serv) === "1" ? "Portion" : "Portionen"}` : ""].filter(Boolean).join("  ·  ");
    if(meta){ x.fillStyle = leaf; x.font = `600 38px ${sans}`; x.fillText(meta, PAD, y + 8); y += 70; }

    // Zutaten aus der Seite (aktuelle Portionen, eigene Änderungen); bei vielen zweispaltig
    const rows = [...document.querySelectorAll("#ingredientsList .uRow")].map((r)=> ({ n: (r.querySelector(".uName")?.textContent || "").trim(), q: (r.querySelector(".uRight")?.textContent || "").trim() })).filter((r)=> r.n);
    const footerY = H - 90, avail = footerY - 60 - y;
    // eine Spalte, solange alles passt; sonst zwei gleich volle Spalten
    const lh = 48, fit = Math.max(1, Math.floor(avail / lh));
    const two = rows.length > fit, colW = two ? (W - PAD * 2 - 40) / 2 : W - PAD * 2;
    const perCol = two ? Math.min(fit, Math.ceil(rows.length / 2)) : fit, cap = two ? perCol * 2 : perCol;
    const shown = rows.slice(0, rows.length > cap ? cap - 1 : cap);
    x.font = `500 34px ${sans}`;
    shown.forEach((r, i)=>{
      const col = two ? Math.floor(i / perCol) : 0, row = two ? i % perCol : i;
      const cx = PAD + col * (colW + 40), cy = y + 20 + row * lh;
      x.fillStyle = leaf; x.beginPath(); x.arc(cx + 8, cy - 11, 6, 0, Math.PI * 2); x.fill();
      x.fillStyle = text;
      let label = (r.q ? r.q + "  " : "") + r.n;
      while(x.measureText(label).width > colW - 34 && label.length > 4) label = label.slice(0, -2).trimEnd() + "…";
      x.fillText(label, cx + 30, cy);
    });
    if(rows.length > shown.length){ x.fillStyle = sub; x.fillText(`und ${rows.length - shown.length} weitere`, PAD + (two ? colW + 40 : 0) + 30, y + 20 + (perCol - 1) * lh); }

    // Fuß: Feld-Farbe mit Name; ist sie hell (manche Skins), dann Schriftfarbe als Fläche und Grund als Schrift
    const lum = (col)=>{ x.fillStyle = "#000"; x.fillStyle = col; const v = x.fillStyle; const m = v.match(/^#(..)(..)(..)/) || []; const r = v.match(/\d+(\.\d+)?/g) || [];
      const [R, G, B] = m.length ? [1, 2, 3].map((i)=> parseInt(m[i], 16)) : r.slice(0, 3).map(Number); return (0.2126 * R + 0.7152 * G + 0.0722 * B) / 255; };
    const light = lum(field) > 0.6;
    x.fillStyle = light ? text : field; x.fillRect(0, footerY - 40, W, H - footerY + 40);
    x.fillStyle = light ? bg : "#fff"; x.font = `700 40px ${serif}`; x.fillText("Tobis Kochbuch", PAD, footerY + 22);
    x.font = `500 30px ${sans}`; x.textAlign = "right"; x.fillText(location.host, W - PAD, footerY + 20); x.textAlign = "left";
    return new Promise((ok)=> c.toBlob(ok, "image/png"));
  }

  btn.addEventListener("click", async ()=>{
    const UI = window.KOCHBUCH_UI || {};
    const lbl = btn.querySelector("span:last-child"), old = lbl.textContent;
    lbl.textContent = "Bild wird gemalt …";
    try{
      const blob = await paint();
      const name = (D.path || "rezept").replace(/^_recipes\//, "").replace(/\.md$/, "") + ".png";
      const file = new File([blob], name, { type: "image/png" });
      if(navigator.canShare && navigator.canShare({ files: [file] })){
        try{ await navigator.share({ files: [file], title: D.title }); }catch(e){ if(e && e.name !== "AbortError") throw e; }
      }else{
        const a = document.createElement("a"); a.href = URL.createObjectURL(file); a.download = name;
        document.body.appendChild(a); a.click(); setTimeout(()=>{ URL.revokeObjectURL(a.href); a.remove(); }, 1000);
        UI.toast?.("Bild gespeichert");
      }
    }catch(e){ console.error(e); UI.toast?.("Das Bild ließ sich gerade nicht malen."); }
    finally{ lbl.textContent = old; }
  });
  window.KOCHBUCH_SHARE_IMAGE = paint;   // für Tests
})();
