// Skin „Bordeaux“ (Dez. 2026, neu; Wunsch des Besitzers nach einem Bildschirmvideo einer Restaurant-Seite: Weinrot, Creme, große
// Serifen-Versalien, beim Scrollen „tanzen“ die Zutaten um das Gericht; docs/skins/bordeaux.md).
// Rezeptseite mit Sequenz (vorerst nur Rezepte in CUT, zuerst Pasta al Tartufo): ein stehender Raum `.boSeq` (sticky Bühne).
//   0.00–0.25  Weinrot, Name riesig, Teller ganz nah (freigestellt durch einen elliptischen Ausschnitt der Schale – das Foto selbst bleibt unverändert)
//   0.20–0.45  Teller zoomt auf, der Grund wird Creme, „Das Zutaten-Ballett“
//   0.40–0.78  die echten Zutaten schweben nacheinander mit Haarlinie an ihren Platz
//   0.78–1.00  Zutaten treten zurück, „Dein Tisch wartet.“ + Kochen
// Nur transform/opacity, Fortschritt aus der Scroll-Position (rAF). „Bewegung reduzieren“: keine Sequenz, die Seite zeigt das normale Rezeptfoto.
(()=>{
  "use strict";
  const esc = (t)=> String(t ?? "").replace(/[&<>"]/g, (c)=> ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  // Lage der Schale im Foto in Prozent (Mitte x/y, Halbachsen rx/ry) – je Rezept von Hand bestimmt
  const CUT = {
    "trueffel-pasta": { x: 49.8, y: 52, rx: 24.6, ry: 31.4 },
  };
  const clamp = (v, a = 0, b = 1)=> Math.min(b, Math.max(a, v));
  const seg = (p, a, b)=> clamp((p - a) / (b - a));
  const ease = (t)=> 1 - Math.pow(1 - t, 3);

  function ingLabel(i){
    if(!i || i.section) return "";
    const q = [i.qty, i.unit].filter((x)=> x !== "" && x != null).join(" ");
    return (q ? q + " " : "") + String(i.item || "").trim();
  }

  function sequence(api){
    const D = window.RECIPE_DATA, hero = document.querySelector(".recipePageHero");
    if(!D || !hero || !D.image) return;
    const key = (D.path || "").replace(/^_recipes\//, "").replace(/\.md$/, "");
    const cut = CUT[key]; if(!cut) return;
    if(api.reduce()) return;                                  // „Bewegung reduzieren“: normales Rezeptfoto mit Name
    const ings = (D.ingredients || []).map(ingLabel).filter(Boolean).slice(0, 7);
    const words = String(D.title || "").split(/\s+/);
    const img960 = D.image.replace(/\.jpg(\?|$)/, "-960.webp$1");
    const el = api.bit("boSeq", "bordeaux", "section");
    el.setAttribute("aria-label", "Vorstellung des Gerichts");
    el.innerHTML = `<div class="boStage">
        <div class="boCream" aria-hidden="true"></div>
        <div class="boLayer boWine" aria-hidden="true">
          <p class="boKick">${esc(D.category || "Heute")}</p>
          <p class="boTitle">${words.map(esc).join("<br>")}</p>
          <p class="boSub">${esc(D.subtitle || "")}</p>
        </div>
        <div class="boLayer boBallet" aria-hidden="true"><p class="boKick">Was hineinkommt</p><p class="boHead">Das Zutaten-<br>Ballett</p></div>
        <div class="boPlate"><img alt="" decoding="async" src="${esc(img960)}"></div>
        <ul class="boIngs">${ings.map((t, i)=> `<li class="boIng ${i % 2 ? "boR" : "boL"}" style="--i:${i}"><span class="boLine"></span><span class="boTxt">${esc(t)}</span></li>`).join("")}</ul>
        <div class="boLayer boEnd">
          <p class="boHead">Dein Tisch<br>wartet.</p>
          <button type="button" class="boCook">Kochen</button>
          <a class="boMore" href="#recipeSegWrap">Zutaten &amp; Zubereitung</a>
        </div>
      </div>`;
    hero.before(el); api.add(()=> el.remove());
    document.documentElement.classList.add("boSeqOn"); api.add(()=> document.documentElement.classList.remove("boSeqOn"));
    el.querySelector(".boCook").addEventListener("click", ()=>{ if(typeof window.KOCHBUCH_OPENCOOK === "function") window.KOCHBUCH_OPENCOOK(); else document.getElementById("cookingModeQuick")?.click(); });

    const stage = el.querySelector(".boStage"), plate = el.querySelector(".boPlate"), img = plate.querySelector("img");
    const cream = el.querySelector(".boCream"), wine = el.querySelector(".boWine"), ballet = el.querySelector(".boBallet"), end = el.querySelector(".boEnd");
    const items = [...el.querySelectorAll(".boIng")];
    let W = 0, H = 0, R = 0, RY = 0, lift0 = 0, slots = [], side = false;
    const shiftX = ()=> -(W * 0.5 - Math.max(R * 0.35, W * 0.2)); // Handy: Tellermitte bei ~20 % der Breite

    // Teller-Größe und Plätze der Zutaten aus der Bühnengröße
    function layout(){
      W = stage.clientWidth; H = stage.clientHeight;
      R = Math.min(W * 0.36, H * 0.24);                      // Halbmesser der Schale im Mittelbild
      const iw = (R * 2) / (cut.rx * 2 / 100);               // Bildbreite, damit die Ellipse 2R breit ist
      const ih = iw * (536 / 960);
      const ry = ih * cut.ry / 100;
      plate.style.width = `${R * 2}px`; plate.style.height = `${ry * 2}px`;
      plate.style.marginLeft = `${-R}px`; plate.style.marginTop = `${-ry}px`;
      img.style.width = `${iw}px`; img.style.height = `${ih}px`;
      img.style.left = `${R - iw * cut.x / 100}px`; img.style.top = `${ry - ih * cut.y / 100}px`;
      // Plätze: breit = links/rechts im Wechsel um die Schale; schmal (Handy) = Teller rückt nach links aus dem Bild,
      // die Zutaten stehen rechts untereinander (sonst bleibt neben der Schale zu wenig Platz für die Namen)
      side = W < 640;
      const cx = side ? W * 0.5 + shiftX() : W * 0.5;
      const n = items.length, top = H * 0.5 - ry - 30, span = ry * 2 + 60;
      slots = items.map((_, i)=>{
        const s = side ? 1 : (i % 2 ? 1 : -1);
        const y = top + span * ((i + .5) / n);
        const dy = (y - H * 0.5) / (ry + 30);
        const edge = R * Math.sqrt(Math.max(0, 1 - Math.min(1, dy * dy)));
        return { side: s, y, x: cx + s * (edge + 14) };
      });
      items.forEach((it, i)=>{
        const sl = slots[i];
        it.classList.toggle("boL", sl.side < 0); it.classList.toggle("boR", sl.side > 0);
        it.style.top = `${sl.y}px`; it.style.left = sl.side > 0 ? `${sl.x}px` : ""; it.style.right = sl.side < 0 ? `${W - sl.x}px` : "";
        it.querySelector(".boTxt").style.maxWidth = side ? `${Math.max(90, W - sl.x - 20 - 30)}px` : "";
      });
      // Anfang (Handy): Teller beginnt erst unter Titel und Untertitel
      RY = ry; lift0 = side ? Math.max(H * 0.12, wine.offsetTop + wine.offsetHeight + 16 - (H * 0.5 - ry * 2.6)) : H * 0.12;
      // Schluss: Text unter dem kleiner gewordenen, angehobenen Teller
      end.style.top = `${H * 0.38 + ry * 0.82 + 20}px`;
      draw();
    }

    let raf = 0;
    function draw(){
      raf = 0;
      const r = el.getBoundingClientRect(), total = el.offsetHeight - H;
      const p = clamp(-r.top / Math.max(1, total));
      const zoomIn = ease(seg(p, 0.15, 0.45));
      const s0 = side ? 2.6 : 1.9;                                              // breit: Titel links, Teller rechts
      const scale = s0 - (s0 - 1) * zoomIn - 0.18 * ease(seg(p, 0.8, 1));      // nah → 1 → 0.82
      const lift = lift0 * (1 - zoomIn) - H * 0.12 * ease(seg(p, 0.8, 1));     // nah: unter dem Titel; am Ende höher
      const rot = -10 * (1 - zoomIn);
      const sx = side ? shiftX() * ease(seg(p, 0.36, 0.48)) * (1 - ease(seg(p, 0.78, 0.9))) : W * 0.28 * (1 - zoomIn);
      plate.style.transform = `translate3d(${sx.toFixed(1)}px,${lift.toFixed(1)}px,0) scale(${scale.toFixed(3)}) rotate(${rot.toFixed(2)}deg)`;
      cream.style.opacity = ease(seg(p, 0.2, 0.42)).toFixed(3);
      const wOut = seg(p, 0.12, 0.3);
      wine.style.opacity = (1 - wOut).toFixed(3); wine.style.transform = `translate3d(0,${(-40 * wOut).toFixed(1)}px,0)`;
      const bIn = seg(p, 0.34, 0.46), bOut = seg(p, 0.76, 0.84);
      ballet.style.opacity = (bIn * (1 - bOut)).toFixed(3); ballet.style.transform = `translate3d(0,${(16 * (1 - bIn) - 24 * bOut).toFixed(1)}px,0)`;
      items.forEach((it, i)=>{
        const a = 0.42 + i * (0.3 / Math.max(1, items.length)), t = ease(seg(p, a, a + 0.08)), o = seg(p, 0.78, 0.86);
        const dx = slots[i] ? slots[i].side * -36 * (1 - t) : 0;
        it.style.opacity = (t * (1 - o)).toFixed(3);
        it.style.transform = `translate3d(${dx.toFixed(1)}px,0,0)`;
        it.firstChild.style.transform = `scaleX(${t.toFixed(3)})`;
      });
      const e = ease(seg(p, 0.84, 0.97));
      end.style.opacity = e.toFixed(3); end.style.transform = `translate3d(0,${(24 * (1 - e)).toFixed(1)}px,0)`;
      end.style.visibility = e > 0.02 ? "visible" : "hidden";
    }
    const req = ()=>{ if(!raf) raf = requestAnimationFrame(draw); };
    api.on(window, "scroll", req, { passive: true });
    api.on(window, "resize", ()=> requestAnimationFrame(layout));
    if(img.complete) layout(); else img.addEventListener("load", layout, { once: true });
    layout();
    document.fonts?.ready.then(()=>{ if(el.isConnected) layout(); });   // Titelhöhe erst mit geladener Schrift richtig
    api.add(()=> cancelAnimationFrame(raf));
  }

  // Startseite: Weinrot-Kopf mit dem Gericht des Tages
  function home(api){
    const host = document.querySelector(".homeGreeting"); if(!host || host.querySelector(".boHome")) return;
    const link = document.getElementById("todayLink");
    const path = link ? new URL(link.href, location.href).pathname : "";
    const r = api.recipes().find((x)=> x.u === path) || {};
    const title = document.getElementById("todayTitle")?.textContent.trim() || r.t || "";
    if(!title) return;
    const date = new Date().toLocaleDateString("de-DE", { weekday: "long", day: "numeric", month: "long" });
    const el = api.bit("boHome", "bordeaux");
    el.innerHTML = `<p class="boTop"><span>Tobis Kochbuch</span><span>${esc(date)}</span></p>
      <a class="boToday" href="${esc(path)}"><span class="boKick">Heute auf dem Tisch</span><b>${esc(title)}</b>${r.s ? `<span class="boSub">${esc(r.s)}</span>` : ""}</a>`;
    const brand = host.querySelector(".homeBrand"); if(brand) brand.after(el); else host.prepend(el);
    api.add(()=> el.remove());
    document.body.classList.add("boHomeOn"); api.add(()=> document.body.classList.remove("boHomeOn"));
  }

  window.KOCHBUCH_FX.bordeaux = { start(api){ if(api.home()) home(api); sequence(api); } };
})();
