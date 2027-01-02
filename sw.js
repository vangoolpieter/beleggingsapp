// Service worker: bewaart de app op het toestel, zodat ze snel opent en ook zonder netwerk start.
// BOUW wordt bij elke publicatie vervangen, zodat telefoons de nieuwe versie ophalen.
const CACHE = 'kdk-37e5b480';
const KERN = [
  './', 'index.html', 'manifest.webmanifest', 'manifest-ios.webmanifest', 'css/app.css', 'fonts/plus-jakarta-sans-latin-wght-normal.woff2', 'vendor/supabase.js',
  'js/app.js', 'js/config.js', 'js/data.js', 'js/audio.js', 'js/ui.js', 'js/level.js', 'js/visuals.js', 'js/wiel.js',
  'js/bouwstenen.js', 'js/simulaties.js', 'js/koersen.js', 'js/wereldkaart.js', 'js/eindtest.js', 'js/bonus.js', 'js/uitnodiging.js', 'js/kaartje.js', 'js/melding.js', 'js/installeren.js', 'js/meting.js', 'js/feedback.js', 'js/rondleiding.js', 'js/bezig.js', 'js/tevreden.js',
  'content/level1.json', 'content/levels.json',
  'img/logo.webp', 'img/icon-192.png', 'img/vrouw-neutraal.webp', 'img/vrouw-praat.webp', 'img/vrouw-denkt.webp',
  'img/vrouw-blij.webp', 'img/vrouw-bezorgd.webp', 'img/welkom.webp',
  'img/man-neutraal.webp', 'img/man-praat.webp', 'img/man-praat2.webp', 'img/man-praat3.webp', 'img/man-denkt.webp',
  'img/man-blij.webp', 'img/man-bezorgd.webp', 'img/man-glimlach.webp',
  'img/man-mond1.webp', 'img/man-mond2.webp', 'img/man-mond3.webp', 'img/man-mond4.webp', 'img/man-mond5.webp', 'img/man-mond6.webp', 'img/vrouw-mond1.webp', 'img/vrouw-mond2.webp', 'img/vrouw-mond3.webp', 'img/vrouw-mond4.webp', 'img/vrouw-mond5.webp', 'img/goudstaven.svg', 'img/bitcoin.svg',
];

self.addEventListener('install', (e) => {
  // cache: 'reload' haalt elk bestand echt opnieuw op, niet uit de tijdelijke opslag van de browser.
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(KERN.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('kdk-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// Pushmelding: tonen, en bij een tik de app openen (of naar voren halen).
self.addEventListener('push', (e) => {
  let m = {};
  try { m = e.data.json(); } catch { /* lege melding: standaardtekst */ }
  const tekst = m.tekst || 'Er staat iets nieuws klaar.';
  e.waitUntil(self.registration.showNotification(m.titel || 'Beurscode', { body: tekst, icon: 'img/icon-192.png', tag: 'rapport', lang: 'nl', data: { tekst } }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  // De tekst van de melding gaat mee, zodat de app ze na de tik nog eens toont (wie tikt, heeft ze vaak niet gelezen).
  const tekst = String(e.notification.data?.tekst || e.notification.body || '').slice(0, 300);
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async (v) => {
    const open = v.find((c) => c.url.startsWith(self.registration.scope));
    if (open) { await open.focus(); open.postMessage({ soort: 'melding', tekst }); return; }
    return self.clients.openWindow(`${self.registration.scope}?melding=${encodeURIComponent(tekst)}`);
  }));
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return; // Supabase en lettertypes: gewoon het netwerk
  if (url.pathname.endsWith('.mp4')) return; // video's: de browser vraagt ze in stukjes op (nodig om te spoelen, zeker op iPhone)
  // Eerst het netwerk voor de app zelf (zo komt een nieuwe versie meteen binnen), anders de bewaarde kopie.
  const isAudio = url.pathname.includes('/audio/');
  // Altijd bij de server navragen of het bestand veranderde (GitHub laat browsers anders 10 minuten een oude kopie gebruiken).
  const vers = () => fetch(e.request.url, { cache: 'no-cache', credentials: 'same-origin' });
  if (isAudio) {
    e.respondWith(
      caches.match(e.request).then((hit) => hit || vers().then((res) => {
        if (res.ok) { const kopie = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, kopie)); }
        return res;
      })),
    );
    return;
  }
  e.respondWith(
    vers().then((res) => {
      if (res.ok) { const kopie = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, kopie)); }
      return res;
    }).catch(() => caches.match(e.request).then((hit) => hit || caches.match('index.html'))),
  );
});
