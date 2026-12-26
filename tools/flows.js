#!/usr/bin/env node
// Rundum-Test: alle Rezeptseiten und die wichtigsten Abläufe im Handy-Format durchspielen.
//
//   LANG=C.UTF-8 bundle exec jekyll build
//   python3 -m http.server 8411 --directory _site &
//   node tools/flows.js [http://localhost:8411]
//
// Prüft je Rezept: Titel, Untertitel, Zutaten, Schritte, keine Reste wie „[1 EL | 2 EL]“ oder „Öl*“, keine JS-Fehler.
// Abläufe: Kochmodus (öffnen, weiter, schließen → „Kochen läuft“-Kapsel), Zur Liste, Planen, Favorit,
// Kategorie-Kachel → gefilterte Liste, Suche + Trefferzahl, Einstellungen „Darstellung“, „Rezeptliste“ und „Skin“.
const fs = require('fs');
const path = require('path');
// BROWSER=webkit prüft mit der Safari-Engine (GitHub-Check, Dez. 2026), Standard Chromium
let pw;
try { pw = require('playwright'); }
catch { pw = require(path.join(require('child_process').execSync('npm root -g').toString().trim(), 'playwright')); }
const chromium = pw[process.env.BROWSER || 'chromium'];

const BASE = (process.argv[2] || 'http://localhost:8411').replace(/\/$/, '');
const RECIPES = fs.readdirSync(path.join(__dirname, '..', '_recipes')).filter(f => f.endsWith('.md')).map(f => f.slice(0, -3));

(async () => {
  const problems = [];
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  let current = '';
  page.on('pageerror', e => problems.push(`${current}: JS-Fehler: ${e.message}`));
  page.on('console', m => { if (/Content Security Policy|Content-Security-Policy|Refused to (execute|load|apply|connect|frame)/i.test(m.text())) problems.push(`${current}: CSP: ${m.text().slice(0, 200)}`); });
  // Rezeptliste merkt sich Suche/Filter je Sitzung (kochbuch.ui.listState) – jeder Ablauf startet mit leerer Liste
  const go = async (p) => { current = p; await page.evaluate(() => { try { sessionStorage.removeItem('kochbuch.ui.listState'); } catch (e) {} }).catch(() => {}); await page.goto(BASE + p); await page.waitForTimeout(150); };
  const check = (ok, msg) => { if (!ok) problems.push(`${current}: ${msg}`); };

  // ---------- Alle Rezepte ----------
  for (const r of RECIPES) {
    await go(`/rezepte/${r}/`);
    const info = await page.evaluate(() => ({
      title: document.querySelector('.recipeName')?.textContent.trim(),
      subtitle: document.querySelector('.recipeSubtitle')?.textContent.trim(),
      ings: document.querySelectorAll('#ingredientsList .uRow').length,
      steps: document.querySelectorAll('.recipeBody ol li').length,
      text: document.querySelector('.recipeBody')?.innerText || ''
    }));
    check(info.title, 'kein Titel');
    check(info.subtitle, 'kein Untertitel');
    check(info.ings > 0, 'keine Zutaten');
    check(info.steps > 0, 'keine Schritte');
    check(!/\[[^\]]*\|[^\]]*\]/.test(info.text), 'Mengen für andere Portionen „[… | …]“ im Text');
    check(!/[A-Za-zäöüß]\*/.test(info.text), 'Sternchen hinter Zutaten im Text');
  }

  // ---------- Kochmodus, Zur Liste, Planen, Favorit ----------
  const demo = RECIPES.includes('lasagne-wie-beim-italiener') ? 'lasagne-wie-beim-italiener' : RECIPES[0];
  await go(`/rezepte/${demo}/`);
  await page.evaluate(() => localStorage.clear());
  await go(`/rezepte/${demo}/`);
  // Nur reinschauen (öffnen, schließen) startet keine „Kochen läuft“-Kapsel
  await page.tap('#cookingModeQuick'); await page.waitForTimeout(300);
  await page.tap('#cookClose'); await page.waitForTimeout(300);
  check(await page.evaluate(() => !localStorage.getItem('kochbuch.ui.cooking')), 'Kochmodus: bloßes Öffnen merkt sich schon Fortschritt');
  await page.tap('#cookingModeQuick'); await page.waitForTimeout(300);
  check(await page.evaluate(() => document.querySelector('#cookOverlay')?.classList.contains('open')), 'Kochmodus öffnet nicht');
  // Vorbereiten-Seite (Mise en place) vor Schritt 1: Aufgaben abhaken, „Los geht’s“ führt zu Schritt 1
  check((await page.textContent('#cookStepPill')) === 'Vorbereiten', 'Kochmodus: Vorbereiten-Seite fehlt');
  check(await page.locator('#cookPrep .prepRow').count() > 0, 'Vorbereiten: keine Aufgaben');
  await page.tap('#cookPrep .prepRow'); await page.waitForTimeout(100);
  check(await page.locator('#cookPrep .prepRow.isDone').count() === 1, 'Vorbereiten: Abhaken geht nicht');
  await page.tap('#cookNext'); await page.waitForTimeout(150);
  check((await page.textContent('#cookStepPill'))?.startsWith('1/'), 'Vorbereiten: „Los geht’s“ führt nicht zu Schritt 1');
  await page.tap('#cookNext'); await page.waitForTimeout(150);
  check((await page.textContent('#cookStepPill'))?.startsWith('2/'), 'Kochmodus: „Weiter“ geht nicht zu Schritt 2');
  await page.tap('#cookClose'); await page.waitForTimeout(300);
  // Auf der Seite des Rezepts selbst bleibt die Kapsel aus (dort steht „Kochen“), der Fortschritt ist aber gemerkt
  check(await page.evaluate(() => document.querySelector('.nowCooking')?.hidden === true), '„Kochen läuft“-Kapsel verdeckt die eigene Rezeptseite');
  check(await page.evaluate(() => JSON.parse(localStorage.getItem('kochbuch.ui.cooking') || 'null')?.step === 1), 'Kochmodus: Fortschritt wird nach dem Schließen nicht gemerkt');

  await page.tap('#addToShopping'); await page.waitForTimeout(300);
  check(await page.evaluate(() => document.querySelector('#pantrySheet')?.classList.contains('open')), '„Zur Liste“ öffnet den Vorratscheck nicht');
  await page.tap('#pantryAdd'); await page.waitForTimeout(300);
  const shop = await page.evaluate(() => JSON.parse(localStorage.getItem('kochbuch.shopping') || '[]'));
  check(shop.length > 0, '„Zur Liste“ legt nichts auf die Einkaufsliste');
  check(!shop.some(i => /^fett für die form$/i.test(i.item)), '„Fett für die Form“ landet auf der Liste');

  await page.tap('#planQuick'); await page.waitForTimeout(300);
  await page.tap('#planDays [data-day] >> nth=0'); await page.waitForTimeout(150);
  await page.tap('#planDays [data-day] >> nth=1'); await page.waitForTimeout(150);
  if (await page.getAttribute('#planLeftover', 'aria-checked') !== 'true') { await page.tap('#planLeftover'); await page.waitForTimeout(150); }
  const plan = await page.evaluate(() => JSON.parse(localStorage.getItem('kochbuch.plan') || '{}'));
  const planned = Object.keys(plan).sort().map(k => plan[k]).flat();
  check(planned.length === 2, `„Planen“ über zwei Tage: ${planned.length} Einträge statt 2`);
  check(planned.length === 2 && !planned[0].leftover && planned[1].leftover, '„Einmal kochen, Reste essen“ markiert den zweiten Tag nicht als Reste');
  await page.tap('#planDone'); await page.waitForTimeout(300);

  await page.tap('#favQuick'); await page.waitForTimeout(150);
  check(await page.evaluate(() => Object.values(JSON.parse(localStorage.getItem('kochbuch.stats') || '{}')).some(e => e.favorite)), 'Favorit wird nicht gespeichert');

  // Einkaufsliste: gleiche Zutat mit anderer Zubereitung kommt zusammen
  const merged = await page.evaluate(() => {
    localStorage.setItem('kochbuch.shopping', '[]');
    KOCHBUCH_UTILS.mergeIntoShopping([{ qty: 4, unit: 'Zehen', item: 'Knoblauch, fein gehackt' }, { qty: '1–2', unit: 'Zehe', item: 'Knoblauch, in Scheiben' }, { qty: 1, unit: 'Dose', item: 'Tomaten, geschält (Dose)' }], 'Test');
    return JSON.parse(localStorage.getItem('kochbuch.shopping'));
  });
  check(merged.length === 2 && merged.some(e => e.item === 'Knoblauch' && e.qty === 6) && merged.some(e => e.item === 'Tomaten (Dose)'), `Einkaufsliste führt gleiche Zutaten nicht zusammen: ${JSON.stringify(merged)}`);

  await go('/wochenplan/');
  check(await page.evaluate(() => !document.querySelector('#weekToShopping').hidden), 'Wochenplan: Einkaufs-Knopf fehlt trotz geplantem Gericht');
  check(/für 1 Gericht/.test(await page.textContent('#weekToShopping')) || !(await page.$('.planLeftoverTag')), 'Wochenplan: Reste-Tag wird beim Einkaufen mitgezählt');
  await go('/shopping/');
  check(await page.evaluate(() => document.querySelectorAll('#shopList .uRow').length > 0), 'Einkaufsliste zeigt nichts an');

  // ---------- Kategorien → gefilterte Rezeptliste, Suche ----------
  await go('/kategorien/');
  const tiles = await page.$$('.catTile');
  check(tiles.length > 0, 'keine Kategorie-Kacheln');
  if (tiles.length) {
    await tiles[0].tap();
    // WebKit lädt die neue Seite langsamer: auf Seite und Filter warten (höchstens 5 s), statt nach festen 0,4 s zu zählen
    await page.waitForURL(/rezeptindex/, { timeout: 5000 }).catch(() => {});
    await page.waitForLoadState('load').catch(() => {});
    await page.waitForFunction((all) => { const n = document.querySelectorAll('[data-recipe-card]:not([style*="none"])').length; return n > 0 && n < all; }, RECIPES.length, { timeout: 5000 }).catch(() => {});
    current = page.url().replace(BASE, '');
    const n = await page.evaluate(() => document.querySelectorAll('[data-recipe-card]:not([style*="none"])').length);
    check(n > 0 && n < RECIPES.length, `Kachel filtert nicht (zeigt ${n})`);
  }
  await go('/rezeptindex/');
  check(/\d+ Rezepte/.test(await page.textContent('#resultCount')), 'Trefferzahl fehlt');
  await page.fill('#searchInput', 'zzzz-gibt-es-nicht'); await page.waitForTimeout(150);
  check(await page.evaluate(() => !document.querySelector('#emptyState').hidden), 'Suche: „Keine Rezepte gefunden“ fehlt');
  check(await page.evaluate(() => !document.querySelector('#clearSearch').hidden), 'Suche: ✕ zum Löschen fehlt');
  // Satzsuche (E33): Filter aus dem Text, Hilfe bei null Treffern (E35)
  await page.fill('#searchInput', 'schnell vegetarisch unter 30 min'); await page.waitForTimeout(200);
  check(await page.evaluate(() => document.querySelectorAll('#parseHint .parseChip').length === 3), 'Satzsuche: erkannte Filter fehlen');
  await page.fill('#searchInput', 'vegan hähnchen'); await page.waitForTimeout(200);
  check(await page.evaluate(() => document.querySelectorAll('#emptyFix .emptyFixBtn').length > 0), 'Keine Treffer: Vorschlag, welchen Filter weglassen, fehlt');
  await page.fill('#searchInput', ''); await page.waitForTimeout(100);

  // ---------- Einstellungen ----------
  await page.tap('#moreBtn'); await page.waitForTimeout(300);
  await page.tap('[data-theme-opt="dark"]'); await page.waitForTimeout(700);   // Kreis-Übergang (Abschnitt 61) färbt ein Bild später um
  check(await page.evaluate(() => document.documentElement.getAttribute('data-theme') === 'dark'), 'Darstellung „Dunkel“ wirkt nicht');
  await page.tap('[data-list-opt="cards"]');
  check(await page.evaluate(() => getComputedStyle(document.querySelector('#recipeGrid')).gridTemplateColumns.split(' ').length === 1), 'Rezeptliste „Karten“ wirkt nicht');

  // ---------- Menüs (Dez. 2026): Gäste, Einkaufsliste und Plan für alle Gerichte ----------
  await go('/menues/');
  await page.evaluate(() => { localStorage.setItem('kochbuch.shopping', '[]'); localStorage.setItem('kochbuch.menus', JSON.stringify({ t1: { name: 'Test', guests: 6, date: '2030-12-24', items: [{ id: '/rezepte/tiramisu/', course: 'Dessert' }, { id: '/rezepte/spareribs-spirale/', course: 'Hauptgang' }], u: 1 } })); });
  await go('/menues/?m=t1');
  await page.tap('[data-guests="1"]'); await page.waitForTimeout(150);
  check((await page.textContent('#mnGuests')).includes('7'), 'Menü: Gäste-Zähler wirkt nicht');
  await page.tap('#mnShop'); await page.waitForTimeout(200);
  await page.tap('#mnPlan'); await page.waitForTimeout(200);
  const mn = await page.evaluate(() => ({ shop: JSON.parse(localStorage.getItem('kochbuch.shopping') || '[]').length, plan: JSON.parse(localStorage.getItem('kochbuch.plan') || '{}')['2030-12-24'] || [] }));
  check(mn.shop > 5, `Menü: Zutaten kamen nicht auf die Liste (${mn.shop})`);
  check(mn.plan.length === 2 && mn.plan.every(e => e.servings === 7), `Menü: Plan falsch ${JSON.stringify(mn.plan)}`);
  check(/n=7/.test(await page.getAttribute('#mnTogether', 'href') || ''), 'Menü: „Zusammen kochen“ ohne Gästezahl');
  check(await page.evaluate(async () => { const b = await window.KOCHBUCH_MENU_IMAGE('t1'); return !!b && b.size > 20000; }) && await page.isVisible('#mnShare'), 'Menü: Bild zum Teilen fehlt');
  // Link für die Gäste (G73): nur lesen, mit Allergenen, „In meine Menüs“ legt eine Kopie an
  const gUrl = await page.evaluate(() => { const b = (t) => btoa(unescape(encodeURIComponent(t))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); return '/menues/?gast=' + b(JSON.stringify({ n: 'Gäste', d: '2030-12-24', g: 5, i: [['tiramisu', 3]] })); });
  await go(gUrl);
  const gv = await page.evaluate(() => ({ t: document.querySelector('.mnGTitle')?.textContent, al: document.querySelector('.mnGNote')?.textContent || '', edit: !!document.querySelector('#mnShop') }));
  check(gv.t === 'Gäste' && /Ei/.test(gv.al) && !gv.edit, `Menü für Gäste falsch ${JSON.stringify(gv)}`);
  await page.tap('#mnGuestSave'); await page.waitForTimeout(150);
  check(await page.evaluate(() => Object.values(JSON.parse(localStorage.getItem('kochbuch.menus') || '{}')).some(m => m.name === 'Gäste' && m.guests === 5)), 'Menü für Gäste: Übernehmen speichert nicht');
  await go('/rezepte/tiramisu/?portionen=7');
  check(await page.inputValue('#servingsInput') === '7', 'Rezept übernimmt ?portionen nicht');

  // ---------- Tab-Wechsel (Dez. 2026): Klick auf „Rezepte“ lässt den Inhalt heraufgleiten – auch in Safari (BROWSER=webkit) ----------
  await go('/');
  await Promise.all([page.waitForURL('**/rezeptindex/'), page.click('.tabbar a.tabItemBrand')]);
  current = '/rezeptindex/ (Tab)'; await page.waitForTimeout(150);
  check(await page.evaluate(() => window.KOCHBUCH_TABRISE === '/rezeptindex/'), 'Tab-Wechsel auf „Rezepte“ löst das Heraufgleiten nicht aus');

  // ---------- Bedienung (H76/H77/H79): Sprungmarken, „n× gekocht“ oben, langer Druck auf Liste/Plan ----------
  await page.evaluate(() => localStorage.setItem('kochbuch.stats', JSON.stringify({ '/rezepte/tiramisu/': { cookedCount: 2, lastCooked: '2026-11-20T18:00:00Z', history: [] } })));
  await go('/rezepte/tiramisu/');
  const hb = await page.evaluate(() => ({ jump: [...document.querySelectorAll('.jumpRow .jumpLink')].map(a => a.textContent), pill: !document.getElementById('cookedPill').hidden && /2× gekocht/.test(document.getElementById('cookedPill').textContent) }));
  check(hb.jump.includes('Tipps') && hb.jump.includes('Notizen'), `Sprungmarken fehlen (${hb.jump})`);
  check(hb.pill, '„2× gekocht“ fehlt oben in der Infozeile');
  await page.evaluate(() => localStorage.removeItem('kochbuch.stats'));
  await go('/wochenplan/?heute=1'); await page.waitForTimeout(200);
  check(await page.evaluate(() => document.getElementById('pickSheet')?.classList.contains('open')), 'Plan ?heute=1 öffnet die Auswahl nicht');
  await go('/shopping/?neu=1'); await page.waitForTimeout(150);
  check(await page.evaluate(() => document.activeElement?.id === 'addShopItem'), 'Liste ?neu=1 setzt den Fokus nicht ins Eingabefeld');

  // ---------- Beilagen (Dez. 2026): Wahl hängt Zutaten, Schritte und Kochmodus an ----------
  await go('/rezepte/indisches-butter-chicken-aus-dem-ofen/');
  const before = await page.evaluate(() => document.querySelectorAll('#ingredientsList .uRow').length);
  await page.tap('[data-side="naan"]'); await page.waitForTimeout(200);
  const sd = await page.evaluate(() => ({ n: document.querySelectorAll('#ingredientsList .uRow').length, sec: [...document.querySelectorAll('#ingredientsList .ingSection')].map(e => e.textContent).join('|'), steps: !document.querySelector('#sideSteps').hidden }));
  check(sd.n === before + 2 && /Dazu: Naan/.test(sd.sec), `Beilage: Zutaten fehlen (${before} → ${sd.n}, ${sd.sec})`);
  check(sd.steps, 'Beilage: Schritte unter der Zubereitung fehlen');
  await page.tap('[data-side=""]'); await page.waitForTimeout(200);
  check(await page.evaluate(() => document.querySelectorAll('#ingredientsList .uRow').length) === before, 'Beilage „Ohne“ nimmt die Zutaten nicht wieder weg');

  // ---------- Heißluftfritteuse (Dez. 2026): Schalter unter „Mehr“, Rezept-Variante ersetzt Schritte und Frittieröl, Beilagen nur mit ihr ----------
  await page.evaluate(() => localStorage.setItem('kochbuch.ui.airfryer', '1'));
  await go('/rezepte/nashville-hot-chicken/');
  const af = await page.evaluate(() => ({ row: !document.getElementById('afRow').hidden, step: document.querySelectorAll('.recipeBody > ol > li')[4].textContent, oil: RECIPE_DATA.ingredients.some(i => /zum Frittieren/.test(i.item || '')) }));
  check(af.row && /Heißluftfritteuse|Korb/.test(af.step) && !af.oil, `Heißluftfritteuse: Variante fehlt (${JSON.stringify(af).slice(0, 120)})`);
  await page.tap('#afChips [data-af="0"]'); await page.waitForTimeout(200);
  check(/frittieren/i.test(await page.evaluate(() => document.querySelectorAll('.recipeBody > ol > li')[4].textContent)), 'Heißluftfritteuse: „Wie im Rezept“ stellt den Schritt nicht wieder her');
  await page.tap('#afChips [data-af="1"]');
  await go('/rezepte/aprikosen-haehnchen-mit-piri-piri-gemuese-blumenkohl-vom-ble/');
  check(/Heißluftfritteuse: ca\. \d+ °C/.test(await page.evaluate(() => document.querySelector('.afHint')?.textContent || '')), 'Heißluftfritteuse: Faustregel unter dem Ofen-Schritt fehlt');
  await go('/rezepte/spareribs-spirale/');
  check(await page.$('#sideChips [data-side="pommes"]') !== null, 'Heißluftfritteuse: Pommes bei den Spareribs fehlen');
  await page.evaluate(() => localStorage.removeItem('kochbuch.ui.airfryer'));
  await go('/rezepte/spareribs-spirale/');
  check(await page.$('#sideChips [data-side="pommes"]') === null, 'Heißluftfritteuse aus: Pommes trotzdem angeboten');

  // ---------- Kochmodus über mehrere Tage (Dez. 2026): Schritt mit 12 Std Warten → Pausieren, Startseite zeigt „Weiter …“, Kochmodus macht dort weiter ----------
  await go('/rezepte/kantonesisches-pork-belly-siu-yuk/');
  await page.tap('#cookingModeQuick'); await page.waitForTimeout(400); await page.tap('#cookNext'); await page.waitForTimeout(150);
  for (let i = 0; i < 4; i++) { await page.tap('#cookNext'); await page.waitForTimeout(150); }
  check(await page.evaluate(() => !document.getElementById('ckPause').hidden), 'Kochmodus: „Lange Pause“ fehlt beim Durchtrocknen (Siu Yuk)');
  await page.tap('#ckPauseGo'); await page.waitForTimeout(300);
  const ps = await page.evaluate(() => JSON.parse(localStorage.getItem('kochbuch.ui.cooking') || 'null'));
  check(ps && ps.step === 5 && ps.until > Date.now(), `Kochmodus: Pause nicht gemerkt (${JSON.stringify(ps)})`);
  await go('/');
  check(/^Weiter /.test(await page.evaluate(() => document.getElementById('continueSub')?.textContent || '')), 'Startseite: pausiertes Rezept zeigt nicht „Weiter …“');
  await page.evaluate(() => localStorage.removeItem('kochbuch.ui.cooking'));

  // ---------- Nährwerte, Wochenplan-Summe, Budget, Rezeptliste „Viel Eiweiß“/„Wenig Kalorien“, Meal Prep (Dez. 2026) ----------
  await go('/rezepte/hackbaellchen-toscana/');
  await page.tap('#nutriLine'); await page.waitForTimeout(400);
  check(await page.evaluate(() => document.getElementById('nutriSheet').classList.contains('open') && document.querySelectorAll('#nutriRows .nutriRow').length >= 3), 'Nährwerte: Aufschlüsselung öffnet nicht');
  await go('/rezeptindex/');
  await page.tap('[data-quick="protein"]'); await page.waitForTimeout(1200);
  const prot = await page.evaluate(() => [...document.querySelectorAll('[data-recipe-card]')].filter(c => c.style.display !== 'none').length);
  check(prot > 3 && prot < 60, `Rezeptliste „Viel Eiweiß“: ${prot} Treffer`);
  await page.evaluate(() => localStorage.setItem('kochbuch.plan', '{}'));
  await go('/wochenplan/');
  await page.tap('#weekNext'); await page.tap('[data-add]'); await page.waitForTimeout(400);
  await page.tap('[data-mode="rest"]'); await page.fill('#pickSearch', 'tiramisu'); await page.tap('[data-pick]'); await page.waitForTimeout(300);
  check(await page.evaluate(() => Object.values(JSON.parse(localStorage.getItem('kochbuch.plan') || '{}')).flat().some((e) => e.leftover && /tiramisu/.test(e.id))), 'Wochenplan: als Reste eintragen klappt nicht');
  await page.evaluate(() => localStorage.removeItem('kochbuch.plan'));
  await go('/wochenplan/');
  await page.tap('#weekNext'); await page.tap('#weekOptsBtn'); await page.waitForTimeout(300); await page.selectOption('#weekSkip', '0'); await page.tap('#weekOptsDone'); await page.waitForTimeout(300); await page.tap('#weekFill'); await page.waitForTimeout(400);
  check(await page.evaluate(() => { const pl = JSON.parse(localStorage.getItem('kochbuch.plan') || '{}'), ks = Object.keys(pl).filter((k) => (pl[k] || []).length); return ks.length === 6 && ks.every((k) => new Date(k + 'T12:00').getDay() !== 0); }), 'Woche füllen: Sonntag frei lassen klappt nicht');
  await page.evaluate(() => localStorage.removeItem('kochbuch.ui.weekSkip'));
  await page.evaluate(() => localStorage.removeItem('kochbuch.plan')); // sonst ist am Wochenende evtl. kein Tag frei
  await go('/wochenplan/');
  await page.tap('#weekNext'); await page.tap('#weekOptsBtn'); await page.waitForTimeout(300); await page.selectOption('#weekBudget', '45'); await page.tap('#weekOptsDone'); await page.waitForTimeout(300); await page.tap('#weekFill'); await page.waitForTimeout(500);
  check(await page.evaluate(() => { const pl = JSON.parse(localStorage.getItem('kochbuch.plan') || '{}'), v = Object.values(pl).flat(); return v.some((e) => e.leftover && !e.freezer) && v.every((e) => e.servings === 2 || e.freezer); }), 'Woche füllen: 2 Portionen + Reste am nächsten Tag fehlen');
  check(/kcal/.test(await page.textContent('#weekSum')), 'Wochenplan: Summe der Woche fehlt');
  await page.evaluate(() => { localStorage.removeItem('kochbuch.plan'); localStorage.removeItem('kochbuch.ui.weekBudget'); });
  await go('/zusammen-kochen/?prep=1&r=/rezepte/haehnchenkeule-vom-blech-mit-blumenkohl-karotte-und-kartoffe/,/rezepte/hackbaellchen-toscana/');
  await page.waitForTimeout(1200);
  check(await page.evaluate(() => document.querySelectorAll('.tgPrep').length > 2 && !document.getElementById('tgStore').hidden && document.querySelectorAll('.tgNote').length > 0), 'Meal Prep: Vorbereiten, Ofen-Hinweis oder „wohin damit?“ fehlt');
  await page.tap('.tgStoreRow [data-st="freezer"]'); await page.waitForTimeout(300);
  check(await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('kochbuch.freezer') || '{}')).length > 0), 'Meal Prep: Einfrieren landet nicht in der Kühltruhe');
  await page.evaluate(() => { localStorage.removeItem('kochbuch.freezer'); localStorage.removeItem('kochbuch.ui.together'); });

  // ---------- 50er-Liste 3 (Dez. 2026): ½×/2×, Schrittfortschritt, Leertaste im Kochmodus, Notiz im Plan, Artikel umbenennen, A–Z ----------
  { const r = '/rezepte/haehnchenkeule-vom-blech-mit-blumenkohl-karotte-und-kartoffe/';
    await go(r); await page.waitForTimeout(300);
    const base = Number(await page.inputValue('#servingsInput'));
    await page.evaluate(() => document.querySelector('.servQ[data-f="2"]').click()); await page.waitForTimeout(100);
    check(Number(await page.inputValue('#servingsInput')) === base * 2, '2× verdoppelt die Portionen nicht');
    await page.evaluate(() => document.querySelector('.servQ[data-f="1"]').click());
    await page.evaluate(() => document.querySelectorAll('.recipeBody > ol > li')[0].click()); await page.waitForTimeout(100);
    check(/1 von \d+ Schritten/.test(await page.evaluate(() => document.querySelector('.stepProg')?.textContent || '')), 'Schrittfortschritt fehlt');
    await page.evaluate(() => { localStorage.removeItem('kochbuch.ui.stepsDone'); localStorage.removeItem('kochbuch.ui.cooking'); window.KOCHBUCH_OPENCOOK(); }); await page.waitForTimeout(400);
    await page.keyboard.press('Space'); await page.keyboard.press('Space'); await page.waitForTimeout(300);
    check(await page.evaluate(() => /^2\//.test(document.getElementById('cookStepPill').textContent)), 'Leertaste blättert im Kochmodus nicht weiter');
    await page.evaluate(() => { document.getElementById('cookClose').click(); localStorage.removeItem('kochbuch.ui.cooking'); }); await page.waitForTimeout(200); }
  await go('/wochenplan/'); await page.waitForTimeout(300);
  await page.evaluate(() => document.querySelector('.planDayCard:not(.isPast) [data-add]').click()); await page.waitForTimeout(300);
  await page.evaluate(() => document.querySelector('.pickNote[data-note="Bestellen"]').click()); await page.waitForTimeout(300);
  check(await page.evaluate(() => [...document.querySelectorAll('.planNoteT')].some((x) => x.textContent === 'Bestellen')), 'Plan: Notiz ohne Rezept fehlt');
  await page.evaluate(() => document.querySelector('[data-note-del]').click()); await page.waitForTimeout(200);
  await go('/shopping/');
  await page.evaluate(() => { localStorage.setItem('kochbuch.shopping', JSON.stringify([{ item: 'Milch', qty: 1, unit: 'l', checked: false }])); }); await page.reload(); await page.waitForTimeout(400);
  await page.evaluate(() => document.querySelector('#shopList .uRow').dispatchEvent(new Event('contextmenu', { bubbles: true }))); await page.waitForTimeout(400);
  if (await page.evaluate(() => document.getElementById('shopItemSheet').classList.contains('open'))) {
    await page.fill('#shopItemName', 'Hafermilch'); await page.fill('#shopItemNote', 'Bio'); await page.evaluate(() => document.getElementById('shopItemDone').click()); await page.waitForTimeout(300);
    check(await page.evaluate(() => { const e = JSON.parse(localStorage.getItem('kochbuch.shopping'))[0]; return e.item === 'Hafermilch' && e.note === 'Bio'; }), 'Einkaufsliste: umbenennen/Notiz wird nicht gespeichert');
  } else check(false, 'Einkaufsliste: Artikel-Blatt öffnet nicht');
  await page.evaluate(() => localStorage.removeItem('kochbuch.shopping'));
  await go('/rezeptindex/'); await page.waitForTimeout(300);
  check(await page.evaluate(() => !document.querySelector('.azBar').hidden && document.querySelectorAll('.azBar [data-az]').length > 5), 'A–Z-Leiste fehlt');

  // ---------- 50er-Liste 4 (Dez. 2026): Zutat einzeln auf die Liste, Kochmodus ab Schritt, Plan-Haken + ?tag=, Liste als Link, Wenige Zutaten ----------
  { const r = '/rezepte/haehnchenkeule-vom-blech-mit-blumenkohl-karotte-und-kartoffe/';
    await go(r); await page.evaluate(() => localStorage.removeItem('kochbuch.shopping')); await page.waitForTimeout(300);
    await page.evaluate(() => document.querySelector('#ingredientsList .uRow').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true })));
    check(await page.evaluate(() => JSON.parse(localStorage.getItem('kochbuch.shopping') || '[]').length === 1), 'Zutat lange drücken: landet nicht allein auf der Liste');
    await page.evaluate(() => { localStorage.removeItem('kochbuch.ui.cooking'); window.KOCHBUCH_OPENCOOK_AT(2); }); await page.waitForTimeout(300);
    check(await page.evaluate(() => /^3\//.test(document.getElementById('cookStepPill').textContent)), 'Kochmodus ab Schritt 3 öffnet nicht dort');
    await page.evaluate(() => { document.getElementById('cookClose').click(); localStorage.removeItem('kochbuch.ui.cooking'); localStorage.removeItem('kochbuch.shopping'); }); }
  { const k = await page.evaluate(() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; });
    await page.evaluate((k) => localStorage.setItem('kochbuch.plan', JSON.stringify({ [k]: [{ id: '/rezepte/haehnchenkeule-vom-blech-mit-blumenkohl-karotte-und-kartoffe/', servings: 2 }] })), k);
    await go('/wochenplan/?tag=' + k); await page.waitForTimeout(400);
    check(await page.evaluate((k) => !!document.querySelector(`#weekDays [data-drop="${k}"]`), k), '?tag= zeigt den Tag nicht');
    await page.evaluate(() => document.querySelector('.planCooked')?.click()); await page.waitForTimeout(200);
    check(await page.evaluate(() => { const e = JSON.parse(localStorage.getItem('kochbuch.stats') || '{}')['/rezepte/haehnchenkeule-vom-blech-mit-blumenkohl-karotte-und-kartoffe/']; return !!(e && e.cookedCount >= 1); }), 'Plan: Haken „gekocht“ zählt nicht');
    await page.evaluate(() => { localStorage.removeItem('kochbuch.plan'); localStorage.removeItem('kochbuch.stats'); }); }
  await go('/shopping/?add=' + encodeURIComponent('1 l Milch, 500 g Reis')); await page.waitForTimeout(500);
  check(await page.evaluate(() => JSON.parse(localStorage.getItem('kochbuch.shopping') || '[]').length === 2), 'Liste als Link: ?add= legt nicht beide Artikel an');
  await page.evaluate(() => localStorage.removeItem('kochbuch.shopping'));
  await go('/rezeptindex/'); await page.evaluate(() => document.querySelector('[data-quick="wenig"]').click()); await page.waitForTimeout(800);
  check(await page.evaluate(() => /^\d+ von \d+/.test(document.getElementById('resultCount').textContent)), 'Filter „Wenige Zutaten“ wirkt nicht');

  // ---------- Skin („Mehr“ → „Skin“): jeder Skin setzt seine Klasse, Standard nimmt sie wieder weg ----------
  for (const skin of ['terminal', 'diner', 'bauhaus', 'nordwall', 'zauberschule', 'jahr3000', 'zweistaedte', 'insel', 'akte', 'brigade', 'boxengasse', 'bildband', 'wortwelt', 'blauraum', 'glasklar', 'tiefsee', 'formlabor', 'galerie', 'brandbrief', 'farbenlehre', 'bordeaux', 'retro', 'standard']) {
    if (!(await page.evaluate(() => document.getElementById('sheet').classList.contains('open')))) { await page.tap('#moreBtn'); await page.waitForTimeout(300); }
    await page.tap('#skinRow'); await page.waitForTimeout(300);
    await page.tap(`[data-skin-opt="${skin}"]`);
    // der Wechsel kann per Übergang bis zu 2,5 s auf die Skin-CSS warten (pixelSwap) – auf die Klasse warten statt fest 100 ms (WebKit war zu langsam)
    const ok = await page.waitForFunction(s => { const r = document.documentElement;
      return s === 'standard' ? !r.classList.contains('skin') && !r.classList.contains('retro') : s === 'retro' ? r.classList.contains('retro') : r.classList.contains('skin-' + s); }, skin, { timeout: 4000 }).then(() => true, () => false);
    check(ok, `Skin „${skin}“ wirkt nicht`);
    await page.tap('#skinClose'); await page.waitForTimeout(300);
  }

  await browser.close();
  if (problems.length) { console.error(problems.join('\n')); console.error(`\n${problems.length} Problem(e).`); process.exit(1); }
  console.log(`OK: ${RECIPES.length} Rezepte und alle Abläufe geprüft.`);
})().catch(e => { console.error(e); process.exit(1); });
