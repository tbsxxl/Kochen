// Skin „Bordeaux“ (Dez. 2026, neu; Wunsch des Besitzers nach einem Bildschirmvideo einer Restaurant-Seite: Weinrot, Creme, große
// Serifen-Versalien, beim Scrollen „tanzen“ die Zutaten um das Gericht; docs/skins/bordeaux.md).
// Rezeptseite mit Sequenz (alle Rezepte mit Eintrag in CUT): ein stehender Raum `.boSeq` (sticky Bühne).
//   0.00–0.25  Weinrot, Name riesig, Teller ganz nah (freigestellt durch einen elliptischen Ausschnitt der Schale – das Foto selbst bleibt unverändert)
//   0.20–0.45  Teller zoomt auf, der Grund wird Creme, „Das Zutaten-Ballett“
//   0.40–0.78  die echten Zutaten schweben nacheinander mit Haarlinie an ihren Platz
//   0.78–1.00  Zutaten treten zurück, „Dein Tisch wartet.“ + Kochen
// Nur transform/opacity, Fortschritt aus der Scroll-Position (rAF). „Bewegung reduzieren“: keine Sequenz, die Seite zeigt das normale Rezeptfoto.
(()=>{
  "use strict";
  const esc = (t)=> String(t ?? "").replace(/[&<>"]/g, (c)=> ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  // Lage der Schale im Foto in Prozent (Mitte x/y, Halbachsen rx/ry) – je Rezept von Hand bestimmt (neue Rezepte hier ergänzen)
  const CUT = {
    "altbaerlis-kaiserschmarrn-ofen": { x: 55.5, y: 53.0, rx: 26.5, ry: 37.0 },
    "american-cookies-wie-bei-subway": { x: 52.0, y: 53.5, rx: 28.0, ry: 36.5 },
    "american-double-smash-burger": { x: 54.0, y: 50.5, rx: 28.0, ry: 38.5 },
    "aprikosen-haehnchen-mit-piri-piri-gemuese-blumenkohl-vom-ble": { x: 50.0, y: 56.0, rx: 24.0, ry: 36.0 },
    "biergulasch": { x: 50.5, y: 53.0, rx: 25.5, ry: 35.0 },
    "brioche-burger-buns-10-stueck": { x: 50.0, y: 51.0, rx: 36.0, ry: 45.0 },
    "buttriges-haehnchen-korma": { x: 48.0, y: 55.0, rx: 27.0, ry: 37.0 },
    "chef-style-ragu": { x: 49.5, y: 55.0, rx: 27.5, ry: 37.0 },
    "chicken-wings-mit-cola-butter-glasur": { x: 50.0, y: 54.5, rx: 29.0, ry: 36.5 },
    "chipotle-honig-haehnchen": { x: 52.0, y: 55.5, rx: 26.0, ry: 37.5 },
    "cremige-gnocchi-pfanne-brokkoli": { x: 50.0, y: 54.0, rx: 28.0, ry: 36.0 },
    "cremiger-nudelauflauf-mit-tomaten-und-mozzarella": { x: 47.5, y: 47.0, rx: 34.5, ry: 35.0 },
    "crispy-chicken-tenders": { x: 52.0, y: 56.5, rx: 33.0, ry: 36.5 },
    "currywurstsosse-mit-cola": { x: 51.5, y: 60.0, rx: 32.5, ry: 32.0 },
    "dal-curry-geroesteter-blumenkohl": { x: 50.0, y: 52.5, rx: 27.0, ry: 37.5 },
    "doppelt-fischfilet-in-mango-sahne-sosse-mit-butter-reis-und": { x: 50.0, y: 53.5, rx: 24.0, ry: 38.5 },
    "entenbrust-in-suess-salziger-harissa-sosse-mit-drillingen-un": { x: 50.0, y: 54.5, rx: 27.0, ry: 37.5 },
    "fettuccine-dandan-style": { x: 50.0, y: 55.0, rx: 27.0, ry: 37.0 },
    "fischfilet-mit-curry-chili-butter-auf-reis-dazu-stir-fry-gem": { x: 50.0, y: 54.5, rx: 27.0, ry: 37.5 },
    "fish": { x: 50.5, y: 54.0, rx: 28.5, ry: 38.0 },
    "franzoesische-haehnchenbrust-pfefferrahmsosse": { x: 50.5, y: 52.5, rx: 32.5, ry: 35.5 },
    "grilled-beef-cheese-sandwich": { x: 51.0, y: 56.0, rx: 32.0, ry: 36.0 },
    "hackbaellchen-toscana": { x: 50.0, y: 53.5, rx: 28.0, ry: 38.5 },
    "hackfleisch-tacos": { x: 51.0, y: 52.5, rx: 29.0, ry: 37.5 },
    "haehnchen-mit-parmaschinken-mozzarella-in-tomaten-sahne-sauce-mit-pesto-fries": { x: 52.0, y: 54.5, rx: 30.0, ry: 32.5 },
    "haehnchen-quesadilla-mit-karotten-brokkoli": { x: 51.0, y: 51.5, rx: 29.0, ry: 36.5 },
    "haehnchenfilets-in-sticky-orangen-zwiebelsosse-mit-brokkoli": { x: 49.5, y: 52.5, rx: 26.5, ry: 32.5 },
    "haehnchengeschnetzeltes-tomaten-sahnesosse": { x: 51.5, y: 54.0, rx: 28.5, ry: 36.0 },
    "haehnchenkeule-kraeutermarinade-gnocchi": { x: 51.0, y: 54.0, rx: 29.0, ry: 36.0 },
    "haehnchenkeule-vom-blech-mit-blumenkohl-karotte-und-kartoffe": { x: 49.0, y: 51.5, rx: 26.0, ry: 33.5 },
    "haehnchenstreifen-sahniges-curry": { x: 49.5, y: 55.0, rx: 28.5, ry: 35.0 },
    "hot-honey-chicken-bao-buns-knusprigen-kartoffelwedges-und-br": { x: 50.0, y: 54.5, rx: 27.0, ry: 37.5 },
    "indisches-butter-chicken-aus-dem-ofen": { x: 52.0, y: 53.5, rx: 30.0, ry: 38.5 },
    "indisches-naan-brot": { x: 52.0, y: 55.0, rx: 30.0, ry: 37.0 },
    "interstellar-pfirsich-pork-belly": { x: 51.5, y: 58.0, rx: 36.5, ry: 30.0 },
    "kantonesisches-pork-belly-siu-yuk": { x: 50.0, y: 56.5, rx: 38.0, ry: 31.5 },
    "karibischer-haehnchensalat": { x: 50.0, y: 55.0, rx: 27.0, ry: 37.0 },
    "keema-matar-curry-haehnchen": { x: 51.5, y: 55.0, rx: 26.5, ry: 37.0 },
    "keto-bowl-chipotle-hackfleisch": { x: 50.0, y: 56.0, rx: 27.0, ry: 36.0 },
    "klassisches-rindergulasch": { x: 49.5, y: 53.5, rx: 27.5, ry: 36.5 },
    "korean-fried-chicken-gochujang": { x: 49.5, y: 53.0, rx: 26.5, ry: 35.0 },
    "kuerbissuppe-aus-hokkaido-mit-kuerbiskernoel-drizzle-servier": { x: 50.0, y: 54.0, rx: 25.0, ry: 36.0 },
    "lasagne-wie-beim-italiener": { x: 50.0, y: 51.0, rx: 28.0, ry: 39.0 },
    "lasagne-bolognese": { x: 48.0, y: 32.0, rx: 32.0, ry: 32.0 },
    "coq-au-vin": { x: 40.5, y: 42.0, rx: 33.0, ry: 40.0 },
    "falafel": { x: 51.0, y: 44.0, rx: 40.0, ry: 47.0 },
    "gochujang-aioli": { x: 53.0, y: 52.0, rx: 36.0, ry: 35.0 },
    "marry-me-chicken": { x: 52.5, y: 52.0, rx: 31.0, ry: 35.0 },
    "marry-me-chicken-parmesan": { x: 52.5, y: 52.0, rx: 31.0, ry: 35.0 },
    "marry-me-pueree-mit-geschmorten-rinder-short-ribs": { x: 52.0, y: 55.0, rx: 30.0, ry: 37.0 },
    "mezze-hackpfanne-weiderind": { x: 50.0, y: 54.0, rx: 28.0, ry: 36.0 },
    "mozzarella-haehnchen-in-basilikum-sahnesauce": { x: 56.5, y: 53.5, rx: 36.5, ry: 38.5 },
    "nashville-hot-chicken": { x: 55.0, y: 52.5, rx: 30.0, ry: 37.5 },
    "nigerianischer-jollof-reis-mit-haehnchenkeulen-in-wuerziger": { x: 50.5, y: 53.0, rx: 24.5, ry: 35.0 },
    "one-pan-jambalaya-haehnchen": { x: 48.5, y: 51.5, rx: 26.5, ry: 33.5 },
    "one-pot-haehnchen-auf-cremiger-pasta-alfredo-mit-brokkoli-un": { x: 50.0, y: 53.0, rx: 26.0, ry: 35.0 },
    "one-pot-paccheri-pesto-creme": { x: 50.0, y: 50.0, rx: 36.0, ry: 42.0 },
    "oyakodon-japanische-haehnchen-bowl-mit-ei-auf-reis-in-wuerzi": { x: 50.0, y: 51.5, rx: 25.0, ry: 33.5 },
    "pad-kra-pao-mit-ente-kross": { x: 50.0, y: 52.0, rx: 36.0, ry: 40.0 },
    "pasta-al-pomodoro-haehnchen": { x: 48.5, y: 51.0, rx: 33.5, ry: 41.0 },
    "pasta-alla-vodka": { x: 52.0, y: 46.5, rx: 22.0, ry: 31.5 },
    "pesto-ligurisch": { x: 50.0, y: 53.5, rx: 24.0, ry: 38.5 },
    "philly-cheesesteak-sandwich": { x: 50.0, y: 55.0, rx: 30.0, ry: 37.0 },
    "pikanter-blumenkohl-dalsosse": { x: 50.0, y: 55.0, rx: 28.0, ry: 37.0 },
    "pizza-mit-24h-teig-san-marzano-sauce-parmaschinken-rucola": { x: 50.0, y: 54.5, rx: 38.0, ry: 42.5 },
    "ragu-di-manzo-paccheri": { x: 47.5, y: 52.5, rx: 34.5, ry: 42.5 },
    "reis-bowl-schweinefilet": { x: 51.0, y: 52.0, rx: 31.0, ry: 40.0 },
    "rinderhueftsteak-mit-bouillonkartoffeln-und-kraeuterbutter-d": { x: 50.0, y: 51.5, rx: 26.0, ry: 36.5 },
    "rindersteak-rigatoni-kampot-pfeffer": { x: 50.0, y: 52.5, rx: 28.0, ry: 37.5 },
    "schaschlik-mit-selbstgemachter-schaschliksosse": { x: 50.5, y: 53.5, rx: 24.5, ry: 31.5 },
    "souvlaki-griechische-fleischspiesse": { x: 51.0, y: 52.5, rx: 25.0, ry: 32.5 },
    "spareribs-spirale": { x: 50.0, y: 52.2, rx: 29.3, ry: 33.0 },
    "spaghetti-aglio-e-olio": { x: 49.5, y: 48.5, rx: 23.5, ry: 33.5 },
    "spaghetti-bolognese-ofen-bolognese-mit-rosmarin": { x: 50.0, y: 53.5, rx: 25.0, ry: 31.5 },
    "spicy-sambal-chicken-bowl": { x: 50.5, y: 54.0, rx: 25.5, ry: 36.0 },
    "tandoori-blumenkohl-dalsosse": { x: 50.5, y: 54.0, rx: 26.5, ry: 36.0 },
    "thai-erdnuss-curry-haehnchen": { x: 49.5, y: 54.0, rx: 26.5, ry: 36.0 },
    "tiramisu": { x: 50.0, y: 55.0, rx: 24.0, ry: 35.0 },
    "trueffel-pasta": { x: 49.8, y: 52, rx: 24.6, ry: 31.4 },
    "tuerkische-rinderhackfleisch-pasta": { x: 50.0, y: 54.0, rx: 25.0, ry: 36.0 },
    "waffelteig-basisrezept": { x: 51.0, y: 55.0, rx: 26.0, ry: 35.0 },
    "yangnyeom-tongdak-korean-fried-chicken-doppelt-frittiert": { x: 51.5, y: 53.5, rx: 26.5, ry: 38.5 },
  };
  const clamp = (v, a = 0, b = 1)=> Math.min(b, Math.max(a, v));
  const seg = (p, a, b)=> clamp((p - a) / (b - a));
  const ease = (t)=> 1 - Math.pow(1 - t, 3);

  function ingLabel(i){
    if(!i || i.section) return "";
    const q = [i.qty, i.unit].filter((x)=> x !== "" && x != null).join(" ");
    const name = String(i.item || "").split(/[,(]|\s[–-]\s|\s(?:oder|ohne|zum|für|nach)\s/)[0].trim();   // ohne Zubereitung, Klammern, Alternativen
    return name ? (q ? q + " " : "") + name : "";
  }

  function sequence(api){
    const D = window.RECIPE_DATA, hero = document.querySelector(".recipePageHero");
    if(!D || !hero || !D.image) return;
    const key = (D.path || "").replace(/^_recipes\//, "").replace(/\.md$/, "");
    const cut = CUT[key]; if(!cut) return;
    if(api.reduce()) return;                                  // „Bewegung reduzieren“: normales Rezeptfoto mit Name
    const ings = (D.ingredients || []).map(ingLabel).filter(Boolean).slice(0, 7);
    const len = String(D.title || "").length;
    const img960 = D.image.replace(/\.jpg(\?|$)/, "-960.webp$1"), imgJpg = D.image;
    const el = api.bit("boSeq", "bordeaux", "section");
    el.setAttribute("aria-label", "Vorstellung des Gerichts");
    el.innerHTML = `<div class="boStage">
        <div class="boCream" aria-hidden="true"></div>
        <div class="boLayer boWine" aria-hidden="true">
          <p class="boKick">${esc(D.category || "Heute")}</p>
          <p class="boTitle${len > 26 ? " boLong" : len > 15 ? " boMid" : ""}" lang="de">${esc(D.title)}</p>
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
      const ih = iw * ((img.naturalHeight / img.naturalWidth) || (9 / 16));
      const ry = ih * cut.ry / 100;
      plate.style.width = `${R * 2}px`; plate.style.height = `${ry * 2}px`;
      plate.style.marginLeft = `${-R}px`; plate.style.marginTop = `${-ry}px`;
      img.style.width = `${iw}px`; img.style.height = `${ih}px`;
      img.style.left = `${R - iw * cut.x / 100}px`; img.style.top = `${ry - ih * cut.y / 100}px`;
      // Plätze: breit = links/rechts im Wechsel um die Schale; schmal (Handy) = Teller rückt nach links aus dem Bild,
      // die Zutaten stehen rechts untereinander (sonst bleibt neben der Schale zu wenig Platz für die Namen)
      side = W < 640;
      const cx = side ? W * 0.5 + shiftX() : W * 0.5;
      const edgeAt = (y)=>{ const dy = (y - H * 0.5) / (ry + 30); return R * Math.sqrt(Math.max(0, 1 - Math.min(1, dy * dy))); };
      // 1. Seite und Breite festlegen, dann die echte Höhe jeder Beschriftung messen
      items.forEach((it, i)=>{
        const s = side ? 1 : (i % 2 ? 1 : -1);
        it.classList.toggle("boL", s < 0); it.classList.toggle("boR", s > 0);
        it.querySelector(".boTxt").style.maxWidth = side ? `${Math.max(90, W - (cx + R + 14) - 20 - 34)}px` : "";
        it.style.left = it.style.right = ""; it._s = s;
      });
      // 2. je Spalte untereinander verteilen (nie überlappend, nie über der Überschrift), x folgt dem Schalenrand
      const headBottom = ballet.offsetTop + ballet.offsetHeight + 14;
      const cols = side ? [items] : [items.filter((it)=> it._s < 0), items.filter((it)=> it._s > 0)];
      slots = [];
      cols.forEach((col)=>{
        if(!col.length) return;
        const hs = col.map((it)=> it.offsetHeight), sum = hs.reduce((x, y)=> x + y, 0);
        const gap = col.length > 1 ? Math.min(28, Math.max(8, (ry * 2 + 60 - sum) / (col.length - 1))) : 0;
        let y = Math.max(headBottom, H * 0.5 - (sum + gap * (col.length - 1)) / 2);
        col.forEach((it, j)=>{
          const cy = y + hs[j] / 2, s = it._s, x = cx + s * (edgeAt(cy) + 14);
          it.style.top = `${cy}px`;
          if(s > 0) it.style.left = `${x}px`; else it.style.right = `${W - x}px`;
          slots[items.indexOf(it)] = { side: s, y: cy, x };
          y += hs[j] + gap;
        });
      });
      // Titel: so groß wie möglich, aber kein Wort breiter als die Spalte (keine Trennung mitten im Wort)
      const tt = wine.querySelector(".boTitle"); tt.style.fontSize = "";
      let fs = parseFloat(getComputedStyle(tt).fontSize);
      while(tt.scrollWidth > tt.clientWidth + 1 && fs > 26){ fs *= 0.94; tt.style.fontSize = `${fs}px`; }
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
    img.addEventListener("error", ()=>{ if(img.getAttribute("src") !== imgJpg) img.src = imgJpg; }, { once: true });   // nicht jedes Foto hat WebP
    if(img.complete && img.naturalWidth) layout(); else img.addEventListener("load", layout);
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
