// Service worker: bewaart de app op het toestel, zodat ze snel opent en ook zonder netwerk start.
// BOUW wordt bij elke publicatie vervangen, zodat telefoons de nieuwe versie ophalen.
const CACHE = 'kdk-eb61a29f';
const KERN = [
  './', 'index.html', 'manifest.webmanifest', 'css/app.css', 'vendor/supabase.js',
  'js/app.js', 'js/config.js', 'js/data.js', 'js/audio.js', 'js/ui.js', 'js/level.js', 'js/visuals.js', 'js/wiel.js',
  'js/bouwstenen.js', 'js/simulaties.js', 'js/koersen.js', 'js/wereldkaart.js', 'js/eindtest.js',
  'content/level1.json', 'content/levels.json',
  'img/logo.webp', 'img/icon-192.png', 'img/vrouw-neutraal.webp', 'img/vrouw-praat.webp', 'img/vrouw-denkt.webp',
  'img/vrouw-blij.webp', 'img/vrouw-bezorgd.webp', 'img/welkom.webp',
  'img/man-neutraal.webp', 'img/man-praat.webp', 'img/man-praat2.webp', 'img/man-praat3.webp', 'img/man-denkt.webp',
  'img/man-blij.webp', 'img/man-bezorgd.webp', 'img/man-glimlach.webp', 'img/goudstaven.svg', 'img/bitcoin.svg',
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
