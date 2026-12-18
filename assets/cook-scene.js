// Kochmodus im Standard-Look (Dez. 2026, Wunsch des Besitzers nach dem Vorbild eines Kochmodus mit Küchenbon und Draufsicht):
// leitet aus einem Rezeptschritt automatisch ab
//   • eine kurze Überschrift („In einer Pfanne 2 EL Öl erhitzen …“ → „Öl erhitzen“; „Gemüse anbraten: …“ → „Gemüse anbraten“),
//   • das Gerät (Pfanne, Topf, Backofen, Schüssel, Brett …) und die Hitze („mittlere Hitze“, „200 °C“),
//   • die erste Zeitangabe für den großen Timer,
// und zeichnet eine Draufsicht des Geräts mit den Zutaten dieses Schritts (selbst gezeichnete SVG-Symbole, keine fremden Grafiken).
// Wird von recipe.js nur im Standard-Look benutzt. Meldet sich als window.KOCHBUCH_COOKSCENE.
(()=>{
  "use strict";
  const esc = (x)=> String(x ?? "").replace(/[&<>"']/g, (m)=> ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[m]);
  const cap = (s)=> s ? s[0].toUpperCase() + s.slice(1) : s;

  // ---------- Überschrift ----------
  const PREP = /^(in|im|auf|aus|mit|für|bei|zu|zum|zur|unter|über|nach|vom|von|am|an|ins|durch|ohne|um|neben|gegen|vor|beim)$/i;
  const UNIT = /^(EL|TL|g|kg|ml|l|Min\.?|Minuten?|Std\.?|Stunden?|Sek\.?|Prise|Stk\.?|Stück|Dose|Bund|Zehen?|cm|mm|°C|Ober-\/Unterhitze|Umluft|Packung(sangabe)?|Hälfte|Hälften|Viertel|Drittel|Unterhitze|Oberhitze|Ober-|Umluft|Grad|Garzeit|Backzeit)$/i;
  const VERB = /^[a-zäöüß]+(en|ern|eln)$/;
  const NOT_VERB = new Set(["einen", "einem", "einer", "eines", "den", "dem", "denen", "kleinen", "großen", "dünnen", "dicken", "feinen", "groben", "kalten", "warmen", "heißen", "restlichen", "ganzen", "halben", "frischen", "beiden", "anderen", "oben", "unten", "allen", "vorhandenen", "geschnittenen", "gehackten", "gekochten", "weichen", "festen", "flüssigen", "gleichen", "selben", "derselben", "dieselben", "mittleren", "hohen", "starken", "niedrigen", "offenen", "ofenfesten", "tiefen", "flachen", "verschiedenen", "vielen", "wenigen", "einigen", "fertigen", "letzten", "ersten", "nächsten", "mundgerechten"]);
  // Wörter, die nur wegen des Satzanfangs groß geschrieben sind
  const START = new Set(("etwas die der das den dem des eine einen ein einer eines restliche restlichen restlicher reichlich sehr alles alle " +
    "beide beiden dann danach inzwischen nun optional kurz etwa ca währenddessen anschließend zuerst zunächst nochmals erneut jetzt sofort " +
    "vorsichtig gut fein grob frisch frische frischen heiße heißes heißen kalte kaltes kalten große großen kleine kleinen übrige übrigen " +
    "gesamte gesamten mit nach je pro ggf evtl falls wenn sobald solange während bis noch weitere weiteren dazu nebenbei parallel " +
    "beiseite außerdem ebenfalls abwechselnd gleichzeitig vorher später zum zur ganz halb " +
    // Zählwörter und Mengen-Hauptwörter („Die Hälfte der Creme“, „Zweite Schicht Biskuits“) → das Hauptwort danach zählt
    "erste ersten zweite zweiten dritte dritten letzte letzten mindestens höchstens ungefähr insgesamt zusätzlich nochmal einmal " +
    "warm kalt heiß lauwarm jede jeden jedes jeder hälfte rest reste teil schicht lage menge prise portion portionen stück stücke").split(" "));
  const HOW = new Set("steif glatt cremig fein grob goldbraun goldgelb knusprig weich glasig scharf kalt warm heiß kräftig hellgelb dünn dick".split(" "));
  // Abkürzungen mit Punkt, damit „ca. 5 Min.“ keinen Satz beendet
  const ABBR = /\b(ca|Min|Std|Sek|bzw|evtl|ggf|z\.B|u\.a|Pkt|EL|TL|Stk|max|min|mind|gr|Nr|etc)\./g;
  const MODAL = new Set(["lassen", "geben", "stellen", "werden", "nehmen", "holen"]);
  const words = (str)=> str.split(/\s+/).filter(Boolean);
  const clean = (w)=> w.replace(/[^\p{L}\-&]/gu, "");
  const isVerb = (w)=> VERB.test(w) && !NOT_VERB.has(w);
  function lastVerb(ws){
    for(let i = ws.length - 1; i >= 0; i--){
      const w = clean(ws[i]);
      if(!isVerb(w)) continue;
      // „köcheln lassen“, „beiseite stellen“ → das eigentliche Tun davor
      if(MODAL.has(w) && i > 0 && isVerb(clean(ws[i - 1]))) return { w: clean(ws[i - 1]), i: i - 1 };
      return { w, i };
    }
    return null;
  }
  function title(text){
    const t = String(text || "").trim();
    // „Gemüse anbraten: …“ – vorhandene Zwischenüberschrift
    const m = t.match(/^([^.:!?]{3,42}):\s+([\s\S]+)$/);
    if(m && m[1].split(/\s+/).length <= 6 && !/\d/.test(m[1]) && !START.has(m[1].trim().toLowerCase())) return { title: m[1].replace(/\*+/g, "").trim(), body: m[2].trim() };
    const safe = t.replace(ABBR, (x)=> x.replace(".", "\u2024"));
    const sents = safe.split(/[.!?;]\s+/).map((x)=> x.replace(/\u2024/g, ".").replace(/[.!?;]+$/, "").replace(/\([^)]*\)/g, " "));
    // Durchsicht Dez. 2026: Steht die Garzeit des Schritts nicht im ersten Satz („Wasser erhitzen. … Blumenkohl 20–25 Min garen“), zählt das Garen
    const LONG = /(\d+)\s*(?:[–-]\s*\d+\s*)?(Min|Std)\b/, COOK = /(garen|backen|rösten|braten|schmoren|köcheln|kochen|frittieren|grillen|ausbacken)\b/;
    const longIn = (x)=>{ const m = x.match(LONG); return m && (m[2] === "Std" || Number(m[1]) >= 8) && COOK.test(x); };
    if(sents.length > 1 && !LONG.test(sents[0])){
      const k = sents.findIndex((x, i)=> i > 0 && longIn(x));
      if(k > 0){
        const segs = sents[k].split(/,\s*|\s+und\s+/), seg = segs.find((x)=> longIn(x)) || segs.find((x)=> LONG.test(x));
        const a = fromSentence(seg || sents[k]), b = fromSentence(sents[k]);
        const verb = a.v ? a.v.w : "";
        const ok = (n)=> n && !/^(abgedeckt|zugedeckt|bedeckt|offen|anschließend|danach|dann)$/i.test(n) ? n : null;
        const noun = ok(a.noun) || ok(b.noun) || ok(fromSentence(sents[0]).noun);
        if(verb && COOK.test(verb)){ let ti = noun ? `${noun} ${verb}` : cap(verb); if(ti.length > 34) ti = ti.slice(0, 32).replace(/\s+\S*$/, "") + " …"; return { title: ti, body: t }; }
      }
    }
    return { title: fromSentence(sents[0] || t).ti, body: t };
  }
  function fromSentence(first){
    // nur an einem Komma kürzen, wenn davor schon ein Tun steht („Öl erhitzen, Zwiebeln anschwitzen“), nicht in Aufzählungen
    let clause = first.replace(/\//g, " ");
    let parts = clause.split(/,\s*/);
    // Nebensatz vorn („Sobald das Fleisch Farbe angenommen hat, …“) → der Hauptsatz danach zählt
    if(parts.length > 1 && /^(sobald|wenn|während|bis|falls|nachdem|sowie|solange)$/i.test(words(parts[0])[0] || "")) parts = parts.slice(1);
    const v0 = parts.length > 1 ? lastVerb(words(parts[0])) : null;
    clause = v0 && !MODAL.has(v0.w) ? parts[0] : parts.join(", ");
    // „Espresso zubereiten und abkühlen lassen“ → das erste Tun; nicht bei „… geben und aufschlagen“ (geben/stellen sagt nichts)
    const und = clause.split(/\s+und\s+/);
    // Aufzählungen („Butter, Honig und Sahne zugeben und köcheln“) laufen bis zum ersten Tun
    for(let j = 0, acc = ""; und.length > 1 && j < und.length - 1; j++){
      acc = acc ? acc + " und " + und[j] : und[j];
      const w0 = words(und[j]), lw = clean(w0[w0.length - 1] || "");
      if(isVerb(lw)){ if(!MODAL.has(lw)) clause = acc; break; }
    }
    const ws = words(clause);
    const v = lastVerb(ws);
    // erstes Hauptwort, das nicht zu einer Ortsangabe gehört („in einer großen Pfanne“ → übersprungen, danach „Öl“)
    let noun = null, inPP = false, pp = "", withNoun = null;
    for(let i = 0; i < (v ? v.i : ws.length); i++){
      const w = clean(ws[i]).replace(/-$/, "");
      if(PREP.test(w)){ inPP = true; pp = w.toLowerCase(); continue; }
      if(!/^\p{Lu}/u.test(w) || w.length < 2 || UNIT.test(w) || START.has(w.toLowerCase())) continue;
      // „vor Ende der Schmorzeit“: Genitiv gehört noch zur Ortsangabe
      if(inPP){ inPP = /^(der|des)$/i.test(clean(ws[i + 1] || "")); if(pp === "mit" && !withNoun) withNoun = w; continue; }
      noun = w;
      // „Passierte Tomaten“, „Getrocknete Tomaten“: Eigenschaftswort am Satzanfang + Hauptwort
      const nx = clean(ws[i + 1] || "");
      if(i + 1 < (v ? v.i : ws.length) && /(te|ten|tes|ene|enen|ige|igen|ische|ischen|liche|lichen)$/.test(w) && !/,$/.test(ws[i]) && /^\p{Lu}/u.test(nx) && !UNIT.test(nx) && !START.has(nx.toLowerCase())) noun = `${w} ${nx}`;
      break;
    }
    // „steif schlagen“, „glasig anschwitzen“: das Wie gehört dazu
    const how = v && v.i > 0 && HOW.has(clean(ws[v.i - 1]).toLowerCase()) ? clean(ws[v.i - 1]).toLowerCase() + " " : "";
    let ti = v ? (noun ? `${noun} ${how}${v.w}` : withNoun ? `Mit ${withNoun} ${v.w}` : cap(how + v.w)) : ws.slice(0, 3).join(" ");
    if(ti.length > 34) ti = ti.slice(0, 32).replace(/\s+\S*$/, "") + " …";
    return { ti, noun, v };
  }

  // ---------- Gerät und Hitze ----------
  const KINDS = [
    ["blender", /pürier|stabmixer|standmixer|\bmixer|\bmixen/],
    ["wok", /\bwok/],
    ["tray", /backblech|blech|backofen|\bofen\b|ofenfest|backpapier|gratinier|im ofen|\bbacken|backzeit|auflaufform|backform|form\b/],
    ["sieve", /\bsieb|abgie(ß|ss)en|abtropfen/],
    ["pan", /pfanne|anbraten|anrösten|rösten|anschwitzen|braten|scharf an|\berhitz|\berwärm|schmelz|zerlass|bräun/],
    ["pot", /topf|frittier|kochen|köcheln|garen|wasserkocher|nudelwasser|salzwasser|schmor|einkochen|aufkochen|reduzier|ablöschen|simmern|kasserolle/],
    ["bowl", /schüssel|verrühren|vermengen|verrühr|vermischen|mischen|marinier|kneten|\bteig\b|dressing|verquirl|aufschlagen|\brühren|glatt rühren|unterheben|handmixer|rührgerät|schneebesen|steif schlagen|schaumig|\bheben\b|eier trennen/],
    ["board", /schneiden|ausrollen|teigling|hacken|würfeln|halbieren|vierteln|schälen|reiben|hobeln|brett|zupfen|entkernen|putzen/],
    ["plate", /anrichten|teller/],
  ];
  const LABEL = { blender: "Mixer", wok: "Wok", tray: "Backofen", sieve: "Sieb", pan: "Pfanne", pot: "Topf", bowl: "Schüssel", board: "Schneidebrett", plate: "Teller" };
  const HEAT = new Set(["wok", "tray", "pan", "pot"]);
  // ausdrücklich genannte Geräte schlagen Tätigkeiten („in einer ofenfesten Pfanne“ → Pfanne)
  const NOUNS = [["pan", /pfanne/], ["pot", /topf|bräter|kasserolle/], ["wok", /\bwok/], ["dish", /auflaufform|backform|\bform\b|gratinform/],
    ["tray", /backblech|\bblech/], ["bowl", /schüssel|rührgefäß|rührschüssel/], ["sieve", /\bsieb/], ["blender", /standmixer|stabmixer|\bmixer/], ["plate", /teller|platte/]];
  // diese Tätigkeiten wechseln das Gerät sicher; alle anderen (rühren, erhitzen, braten …) bleiben im vorigen Topf/der Pfanne
  const STRONG = new Set(["tray", "dish", "sieve", "board", "blender", "plate"]);
  function gear(text){
    if(/heißluftfritteuse|airfryer|air fryer/i.test(String(text || ""))) return { kind: "tray", label: "Heißluftfritteuse", strong: true, noun: true };
    const r = gear0(text); if(!r.kind) return r;
    const raw = String(text || "").toLowerCase().split(/[.!?;]\s+/).filter((x)=> !/vorheiz|wasserkocher/.test(x)).join(" ");
    let hit = null;
    for(const [k, re] of NOUNS){ const m = raw.match(re); if(m && (!hit || m.index < hit[1])) hit = [k, m.index]; }
    if(hit && hit[0] !== r.kind && !(r.kind === "plate")){
      const k = hit[0]; const nm = String(text).match(/\b([A-ZÄÖÜ][a-zäöüß]*(?:pfanne|topf|form|blech|schüssel|wok|sieb|kasserolle|bräter))\b/);
      return { kind: k, label: nm ? nm[1] : (k === "dish" ? "Auflaufform" : LABEL[k]), strong: true, noun: true };
    }
    r.noun = !!hit;
    r.strong = !!hit || STRONG.has(r.kind) || /salzwasser|nudelwasser|wasser.{0,30}aufkoch/.test(raw);
    return r;
  }
  function gear0(text){
    let low = " " + String(text || "").toLowerCase() + " ";
    // „Backofen vorheizen“ / Wasserkocher ist Vorbereitung – zählt nur, wenn sonst nichts passiert
    const sentences = low.split(/[.!?;]\s+/), rest = sentences.filter((s)=> !/vorheiz|wasserkocher/.test(s)).join(" ");
    const found = (str)=>{ const hits = []; for(const [k, re] of KINDS){ const m = str.match(re); if(m) hits.push([k, m.index]); } return hits; };
    let hits = rest.trim() ? found(" " + rest + " ") : [];
    if(!hits.length){
      if(/vorheiz/.test(low) && /ofen/.test(low)) return { kind: "tray", label: "Backofen" };
      hits = found(low);
    }
    // Wo gekocht wird, zählt mehr als wo geschnitten wird („Zwiebel hacken und in Butter anschwitzen“ → Pfanne)
    const heatHits = hits.filter(([k])=> HEAT.has(k));
    const pool = heatHits.length ? heatHits : hits;
    // nichts erkannt → kein eigenes Gerät (recipe.js nimmt dann das vom vorigen Schritt oder zeigt kein Bild)
    let best = pool.length ? pool.reduce((a, b)=> b[1] < a[1] ? b : a)[0] : null;
    // „Anrichten: …“, „Servieren: …“ → Teller
    if(/^\s*(anrichten|servieren)\b/.test(low)) best = "plate";
    if(!best) return { kind: null, label: "" };
    const raw = String(text || "");
    // Name aus dem Text übernehmen, wenn er genauer ist („Schmortopf“, „Auflaufform“)
    const nm = raw.match(/\b([A-ZÄÖÜ][a-zäöüß]*(?:pfanne|topf|form|blech|schüssel|wok|sieb|kasserolle|bräter))\b/);
    let label = LABEL[best];
    const SUF = { pfanne: "pan", topf: "pot", kasserolle: "pot", bräter: "pot", form: "dish", blech: "tray", schüssel: "bowl", wok: "wok", sieb: "sieve" };
    const sufKind = nm ? SUF[Object.keys(SUF).find((x)=> nm[1].toLowerCase().endsWith(x))] : null;
    if(nm && sufKind === best) label = nm[1];
    if(best === "tray" && /auflaufform|backform|\bform\b|gratin/i.test(raw) && !/blech/i.test(raw)){ best = "dish"; label = nm && /form$/i.test(nm[1]) ? nm[1] : "Auflaufform"; }
    return { kind: best, label };
  }
  function heat(text){
    const t = String(text || "");
    const deg = t.match(/(\d{2,3})\s*°\s*C/); if(deg) return `${deg[1]} °C`;
    const h = t.match(/(niedrig|schwach|klein|gering|mittelhoh|mittl|mittel|hoh|stark|groß)\w*\s+(Hitze|Stufe|Flamme|Temperatur)/i);
    if(h){ const w = h[1].toLowerCase(); return (/niedrig|schwach|klein|gering/.test(w) ? "niedrige" : /mittelhoh/.test(w) ? "mittelhohe" : /mittl|mittel/.test(w) ? "mittlere" : "hohe") + " Hitze"; }
    return "";
  }
  const TIME_RE = /(\d+(?:[.,]\d+)?)(?:\s*(?:–|-|bis)\s*(\d+(?:[.,]\d+)?))?\s*(Minuten|Minute|Min\.?|Stunden|Stunde|Std\.?|Sekunden|Sek\.?)(?![a-zäöüß])/i;
  // „2 Std 30 Min“ ist eine Zeit (Fehler Dez. 2026: Timer zeigte 2:00:00)
  const COMBO_RE = /(\d+)\s*(?:Stunden|Stunde|Std\.?)\s*(?:und\s*)?(\d+)\s*(?:Minuten|Minute|Min\.?)(?![a-zäöüß])/i;
  function time(text){
    const c = String(text || "").match(COMBO_RE);
    if(c){ const secs = Number(c[1]) * 3600 + Number(c[2]) * 60; if(secs > 0 && secs <= 48 * 3600) return { secs, label: c[0] }; }
    const m = String(text || "").match(TIME_RE); if(!m) return null;
    const u = m[3].toLowerCase(), n = Number(m[1].replace(",", "."));
    const secs = Math.round(n * (u.startsWith("st") ? 3600 : u.startsWith("se") ? 1 : 60));
    return secs > 0 && secs <= 48 * 3600 ? { secs, label: m[0] } : null;
  }

  // ---------- Zutaten → Symbol ----------
  const ICONS = [
    ["fruehling", /frühlingszwiebel|lauchzwiebel|\blauch\b|porree|schnittlauch/],
    ["tomatensosse", /tomatenmark|passata|passiert|stückige tomaten|tomaten.*dose|dose.*tomaten|pizzasoße|tomatensoße|ketchup|sriracha|chilisoße|sweet.?chili/],
    ["zwiebel", /zwiebel|schalotte/],
    ["knoblauch", /knoblauch/],
    ["ingwer", /ingwer|galgant/],
    ["tomate", /tomate|kirschtomate|cherrytomate/],
    ["chili", /chili(?!pulver|flocken|soße)|peperoni|jalape/],
    ["paprika", /paprika(?!pulver|gewürz)|spitzpaprika/],
    ["karotte", /karotte|möhre|möhren/],
    ["kartoffel", /kartoffel|süßkartoffel|pommes|fries|wedges/],
    ["blumenkohl", /blumenkohl/],
    ["brokkoli", /brokkoli|broccoli|romanesco/],
    ["pilz", /pilz|champignon|shiitake|steinpilz/],
    ["zucchini", /zucchini|gurke|aubergine/],
    ["blatt", /spinat|salat|rucola|kohl|mangold|pak choi|wirsing|grünkohl/],
    ["kraeuter", /petersilie|koriander|basilikum|rosmarin|thymian|minze|dill|oregano|salbei|kräuter|lorbeer/],
    ["zitrone", /zitrone|limette|orange/],
    ["garnele", /garnel|shrimp|scampi|gamba/],
    ["fisch", /lachs|fisch|kabeljau|thunfisch|forelle|seelachs|dorsch|filet.*fisch/],
    ["keule", /(keule|schenkel|drumstick)(?!.*ohne knochen)/],
    ["fluegel", /flügel|wings/],
    ["brust", /(hähnchen|hühner|puten|hähnchenbrust)\S*brust(?!\S*(streifen|geschnetzelt|würfel))|brustfilet|innenfilet/],
    ["haehnchen", /hähnchen|hühner(?!brüh)|huhn|chicken|pute|geflügel|keule|schenkel/],
    ["hack", /hack|faschiert/],
    ["speck", /speck|bacon|pancetta|guanciale|schinken|chorizo|salami|wurst/],
    ["fleisch", /rind|steak|beef|short.?rib|ribs|schwein|kotelett|gulasch|lamm|ente|kalb|braten|fleisch|filet|nacken/],
    ["ei", /\bei(er)?\b|eigelb|eiweiß|\bei,|\bei\s/],
    ["reis", /reis(?!wein|essig|nudel|papier|sirup)|risotto|basmati|jasmin/],
    ["nudel", /nudel|pasta|spaghetti|fettuccine|bucatini|farfalle|tortellini|ravioli|conchiglie|tagliatelle|penne|fusilli|rigatoni|paccheri|linguine|gnocchi|lasagne|ramen|udon|noodle|maccheroni|orecchiette|pappardelle/],
    ["brot", /brot|brötchen|\bbun|baguette|toast|tortilla|wrap|naan|pita|fladen|taco/],
    ["creme", /mascarpone|ricotta|quark|frischkäse|schmand|crème fra|creme fra|joghurt|skyr|saure sahne|mayonnaise|\bmayo|aioli|hummus|guacamole/],
    ["keks", /biskuit|keks|cookie|zwieback|cracker|amarettini|spekulatius/],
    ["mozza", /mozzarella|burrata|feta|halloumi|ziegenkäse|camembert|brie/],
    ["kaese", /käse|parmesan|cheddar|gouda|pecorino|grana|burrata|halloumi|emmentaler|gruyère/],
    ["butter", /butter(?!milch)|margarine|ghee/],
    ["kaffee", /espresso|kaffee/],
    ["sahne", /sahne|milch|crème|creme|kokosmilch|buttermilch/],
    ["honig", /honig|sirup|marmelade|chutney|agave|ahorn/],
    ["schoko", /schoko(?!.*pulver)|kuvertüre|kakaonibs/],
    ["huelsen", /bohne|erbse|linse|mais|kichererbse|edamame/],
    ["nuss", /nuss|nüsse|mandel|sesam|pinien|cashew|erdnuss|pistazie|walnuss|haselnuss|samen|kerne/],
    ["mehl", /mehl|zucker|stärke|backpulver|natron|hefe|grieß|semmelbrösel|paniermehl|panko|haferflocken/],
    ["oel", /öl\b|olivenöl|rapsöl|sesamöl|pflanzenöl|sonnenblumenöl|\böl\b/],
    ["bruehe", /brühe|fond|bouillon|wein|bier|sojasoße|sojasauce|essig|worcester|fischsoße|austernsoße|teriyaki|hoisin|wasser|saft|soße|sauce|marinade|dressing/],
    ["gewuerz", /pulver|kakao|curry|kurkuma|kreuzkümmel|kümmel|garam|zimt|flocken|pfeffer|salz|gewürz|muskat|nelke|kardamom|koriandersamen|senf|piment|sumach|za.?atar|ras el|cayenne|vanille/],
  ];
  // Vorregeln: Pulver, Stärke, Essig, Pasten sind nicht die Zutat, nach der sie heißen
  const PRE = [
    // Schuss Likör, Aroma, Extrakt: zu wenig, um es zu zeichnen
    ["none", /amaretto|likör|\brum\b|cognac|brandy|weinbrand|marsala|aroma\b|extrakt|vanilleschote|lebensmittelfarbe/],
    ["oel", /öl\b/],
    ["none", /fett für|chicken-mu|rettich/],
    ["kaese", /parmesan|provolone|pecorino/],
    ["bruehe", /brühe|\bfond\b|rinderfond|guinness|bourbon|wodka|eistee/],
    ["mehl", /soßenbinder/],
    ["fisch", /pangasius/],
    ["gewuerz", /muskat|fenchelsamen|kumin|würzkraft|\bmsg\b|zitronensäure/],
    ["kraeuter", /majoran/],
    ["paste", /gochujang|sambal|konfitüre|marmelade|ketjap/],
    ["tomatensosse", /salsa/],
    ["zucchini", /essiggurke|gewürzgurke|sellerie/],
    ["blatt", /rucola|coleslaw/],
    ["pilz", /trüffel(?!öl)/],
    ["karotte", /kürbis(?!kern)/],
    ["nuss", /rosine|erdnüss|erdnuss(?!butter)/],
    ["fleisch", /rib-eye|roastbeef/],
    ["nuss", /kokosflocken|kokosraspel/],
    ["mehl", /stärke|speisestärke|mehl\b/],
    ["kakaopulver", /kakao/],
    ["gewuerz", /pulver|gewürz|würzmix|flocken(?!.*kokos)|paprikamark/],
    ["honig", /sirup/],
    ["bruehe", /essig|\bcola\b|limonade|sprudel|mineralwasser/],
    ["paste", /erdnussbutter|tahin|pesto|harissa|paste|mus\b|apfelmus|chutney|hummus/],
  ];
  function iconOf(name){
    // nur der Kern des Namens zählt: „Hähnchenkeule in Kräutermarinade“ → Hähnchenkeule, „Ingwerpaste (im Kühlbeutel)“ → Ingwerpaste
    const full = String(name || "").toLowerCase().replace(/^(nach geschmack|nach bedarf|etwas|optional:?)\s+/, "");
    const head = full.split(/\s+(?:in|mit|aus|für|zum|zur|ohne|oder|nach|vom|von)\s+|\s*[,(–-]\s+|\s*\(/)[0].trim();
    const pick = (n)=>{ for(const [k, re] of PRE) if(re.test(n)) return k === "kakaopulver" ? "gewuerz" : k; for(const [k, re] of ICONS) if(re.test(n)) return k; return "stueck"; };
    // Zubereitungsform im Nachsatz entscheidet bei Tomaten aus der Dose/passiert und Blätterteig
    if(/passiert|stückig|(tomate|tomaten).*\bdose\b|geschälte tomaten/.test(full)) return "tomatensosse";
    if(/blätterteig|pizzateig|hefeteig/.test(full)) return "brot";
    // „geröstete, gesalzene Erdnüsse“: sagt der Kern nichts, zählt der ganze Name
    // „Hühner- oder Rinderfond“: Ergänzungsstrich → das Grundwort steht erst hinten
    const k = head.length >= 2 && !/^\S+-\s+(oder|und)\s/.test(full) ? pick(head) : "stueck";
    // ohne Knochen, in Streifen oder Stücken → keine ganze Keule/Brust, sondern Stücke
    if((k === "keule" || k === "brust") && /ohne knochen|streifen|geschnetzelt|würfel|stücke/.test(full)) return "haehnchen";
    return k !== "stueck" ? k : pick(full);
  }

  window.KOCHBUCH_COOKSCENE = {
    analyze(text){ const t = title(text), gr = gear(text); return { title: t.title, body: t.body, kind: gr.kind, gear: gr.label, strong: !!gr.strong, noun: !!gr.noun, heat: heat(text), time: time(text) }; },
    HEAT, STOVE: new Set(["pan", "pot", "wok"]),
    scene: (...a)=> (window.KOCHBUCH_COOKSCENE_DRAW ? window.KOCHBUCH_COOKSCENE_DRAW(...a) : ""),   // Zeichnungen in cook-scene-draw.js (nicht geladen)
    LABEL, esc,
    iconOf,
  };
})();
