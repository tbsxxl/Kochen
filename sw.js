/* Tobis Kochbuch — Service Worker
   Offline: Seiten „netzwerk-zuerst“, aber nach 3 s Warten (schlechter Empfang im Supermarkt) aus dem Cache.
   CSS/JS/Bilder „Cache zuerst“, im Hintergrund aktualisieren. /api/ nie cachen. */
const VERSION = 'kochbuch-v208';
const ASSET_CACHE = `${VERSION}-assets`;
const IMAGE_CACHE = `${VERSION}-images`;
const PAGE_CACHE = `${VERSION}-pages`;
const PLANNED_CACHE = `${VERSION}-planned`;   // Fotos der geplanten Gerichte – nicht gekürzt, bei jeder Planänderung abgeglichen
const MAX_IMAGES = 150;
const PAGE_TIMEOUT = 3000;

// Grundausstattung für unterwegs: wichtigste Seiten und Skripte
const PRECACHE_PAGES = ['/', '/rezeptindex/', '/shopping/', '/wochenplan/', '/was-koche-ich/', '/kuehltruhe/', '/kategorien/', '/backup/', '/konto/', '/offline/', '/rueckblick/', '/gewuerzschrank/', '/zusammen-kochen/', '/menues/', '/saison/'];
const PRECACHE_ASSETS = [
  '/assets/styles.css', '/assets/utils.js', '/assets/account.js', '/assets/shopping.js', '/assets/plan.js',
  '/assets/recipe.js', '/assets/cook-timer.js', '/assets/now-cooking.js', '/assets/quick-timer.js', '/assets/skins.js', '/assets/card-actions.js', '/assets/logos/terminal.svg', '/assets/logos/diner.svg', '/assets/logos/bauhaus.svg', '/assets/logos/boxengasse.svg', '/assets/logos/bildband.svg', '/assets/logos/wortwelt.svg', '/assets/logos/blauraum.svg', '/assets/logos/glasklar.svg', '/assets/logos/tiefsee.svg', '/assets/logos/formlabor.svg', '/assets/logos/galerie.svg', '/assets/logos/nordwall.svg', '/assets/logos/zauberschule.svg', '/assets/logos/jahr3000.svg', '/assets/logos/zweistaedte.svg', '/assets/logos/insel.svg', '/assets/logos/akte.svg', '/assets/logos/brigade.svg', '/assets/home-reco.js', '/assets/home-day.js', '/assets/start-plan.js', '/assets/year.js', '/assets/spices.js', '/assets/together.js', '/assets/share-image.js', '/assets/menus.js', '/assets/my-photos.js', '/assets/cards.js', '/assets/what-to-cook.js', '/assets/freezer.js',
  '/assets/logo.svg?v=9', '/assets/logo-dark.svg?v=11', '/assets/fonts/inter.woff2', '/assets/fonts/fraunces.woff2',
  // G49 (Dez. 2026): Kochmodus vollständig offline – eigene CSS (mit „Koch Inter“ = fonts/inter.woff2) und seine Skripte
  '/assets/cook.css', '/assets/cook-scene.js', '/assets/prep.js', '/assets/subs.js', '/assets/nutrition.js', '/assets/home-more.js'
];

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const assets = await caches.open(ASSET_CACHE);
    const pages = await caches.open(PAGE_CACHE);
    // Einzeln laden: fehlt eine Datei, soll nicht die ganze Installation scheitern
    await Promise.all([
      ...PRECACHE_ASSETS.map(u => assets.add(u).catch(() => {})),
      ...PRECACHE_PAGES.map(u => pages.add(u).catch(() => {}))
    ]);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => !k.startsWith(VERSION)).map(k => caches.delete(k)))
    ).then(() => self.clients.claim()).then(cacheAllRecipes)
  );
});

// Alle Rezeptseiten (ohne Bilder) für unterwegs speichern – nacheinander, damit es nicht bremst
async function cacheAllRecipes(){
  try{
    const res = await fetch('/offline.json', { cache: 'no-store' });
    if (!res.ok) return;
    const { pages } = await res.json();
    const c = await caches.open(PAGE_CACHE);
    for (const u of pages) {
      if (await c.match(u)) continue;
      try { const r = await fetch(u); if (r.ok) await c.put(u, r); } catch { return; }
    }
  }catch{}
}

function putIfOk(cacheName, req, res){
  if (res && res.ok && res.type === 'basic') {
    const clone = res.clone();
    caches.open(cacheName).then(c => c.put(req, clone)).then(() => cacheName === IMAGE_CACHE && trimImages());
  }
  return res;
}

async function trimImages(){
  const c = await caches.open(IMAGE_CACHE);
  const keys = await c.keys();
  for (let i = 0; i < keys.length - MAX_IMAGES; i++) await c.delete(keys[i]);
}

// Gleiche Datei mit anderem ?v= (nach einem Update) gilt offline als Treffer
async function cached(req){
  return (await caches.match(req)) || (await caches.match(req, { ignoreSearch: true }));
}

function timeout(ms){ return new Promise(r => setTimeout(() => r(null), ms)); }

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  if (url.pathname.startsWith('/api/')) return;   // Anmeldung, Sync, Upload nie cachen
  if (/\.(mp4|webm)$/.test(url.pathname)) return;   // Videos (Skin-Köpfe) direkt vom Netz: Safari holt sie in Teilen (Range), das kann der Speicher nicht

  // Bilder, CSS, JS, Schriften: Cache zuerst, im Hintergrund aktualisieren
  if (/\.(css|js|png|jpg|jpeg|webp|avif|svg|ico|woff2?)$/.test(url.pathname)) {
    const cacheName = /\.(png|jpe?g|webp|avif)$/.test(url.pathname) ? IMAGE_CACHE : ASSET_CACHE;
    e.respondWith((async () => {
      const exact = await caches.match(req);
      const net = fetch(req).then(res => putIfOk(cacheName, req, res)).catch(() => null);
      if (exact) { e.waitUntil(net); return exact; }
      return (await net) || (await cached(req)) || Response.error();
    })());
    return;
  }

  // Startseite und Rezeptliste (Dez. 2026, Performance): sofort aus dem Speicher, im Hintergrund aktualisieren –
  // eine neue Fassung (z. B. neues Rezept) erscheint beim nächsten Öffnen. Ohne gespeicherte Fassung wie unten.
  if (req.mode === 'navigate' && (url.pathname === '/' || url.pathname === '/rezeptindex/') && !url.search) {
    e.respondWith((async () => {
      const hit = await caches.match(req, { ignoreSearch: true });
      const net = fetch(req).then(res => putIfOk(PAGE_CACHE, req, res)).catch(() => null);
      if (hit) { e.waitUntil(net); return hit; }
      return (await net) || (await caches.match('/offline/')) || Response.error();
    })());
    return;
  }

  // Seiten: Netz zuerst; bei Funkloch oder mehr als 3 s Wartezeit die gespeicherte Fassung
  e.respondWith((async () => {
    const net = fetch(req).then(res => putIfOk(PAGE_CACHE, req, res)).catch(() => null);
    const fast = await Promise.race([net, timeout(PAGE_TIMEOUT)]);
    if (fast) return fast;
    const hit = await cached(req);
    if (hit) { e.waitUntil(net); return hit; }
    // nicht gespeicherte Seite offline: eigene Hinweisseite statt der Startseite unter falscher Adresse
    return (await net) || (await caches.match('/offline/')) || (await caches.match('/')) || Response.error();
  })());
});

// ---------- Fotos geplanter Gerichte offline (Dez. 2026) ----------
// Die Seite schickt bei jeder Planänderung die Rezepte von heute bis in 7 Tagen; ihre Fotos (960/480 WebP, sonst JPG)
// liegen dann im eigenen Speicher – in der Küche oder im Supermarkt ohne Netz fehlt kein Bild. Nicht mehr Geplantes fliegt raus.
self.addEventListener('message', (e) => {
  const m = e.data || {};
  if (m.type !== 'planned' || !Array.isArray(m.ids)) return;
  e.waitUntil((async () => {
    try{
      const res = (await fetch('/offline.json').catch(() => null)) || (await caches.match('/offline.json'));
      if (!res) return;
      const { images = {} } = await res.clone().json();
      caches.open(PAGE_CACHE).then(c => c.put('/offline.json', res)).catch(() => {});
      const want = new Set(m.ids.flatMap(id => images[id] || []));
      const c = await caches.open(PLANNED_CACHE);
      for (const k of await c.keys()) if (!want.has(new URL(k.url).pathname)) await c.delete(k);
      for (const u of want) {
        if (await c.match(u)) continue;
        try { const r = await fetch(u); if (r.ok) await c.put(u, r); } catch { return; }
      }
      // 50er-Liste 3 Nr. 48: die Rezeptseiten der geplanten Gerichte selbst frisch holen (alle Seiten liegen seit dem Aktivieren
      // im Speicher, aber vielleicht in einem älteren Stand – geplante sollen in der Küche ohne Netz aktuell sein)
      const pc = await caches.open(PAGE_CACHE);
      for (const id of m.ids.slice(0, 14)) {
        if (typeof id !== 'string' || !id.startsWith('/rezepte/')) continue;
        try { const r = await fetch(id, { cache: 'no-cache' }); if (r.ok) await pc.put(id, r); } catch { return; }
      }
    }catch{}
  })());
});

// ---------- Mitteilungen ----------
self.addEventListener('push', (e) => {
  let m = {};
  try { m = e.data ? e.data.json() : {}; } catch { m = { body: e.data && e.data.text() }; }
  e.waitUntil(self.registration.showNotification(m.title || 'Tobis Kochbuch', {
    body: m.body || '',
    icon: '/assets/icon-512-v10.png',
    badge: '/assets/icon-512-v10.png',
    tag: m.tag || undefined,
    // Timer: bleibt stehen, bis man sie wegtippt, und meldet sich auch bei gleichem Tag erneut
    requireInteraction: !!m.timer,
    renotify: !!(m.timer && m.tag),
    vibrate: m.timer ? [300, 150, 300, 150, 600] : undefined,
    data: { url: m.url || '/' }
  }));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || '/', self.location.origin).href;
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const w of wins) {
      if ('focus' in w) { await w.focus(); if ('navigate' in w) await w.navigate(url); return; }
    }
    await self.clients.openWindow(url);
  })());
});
