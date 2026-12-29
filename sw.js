// Newest version when online, the saved copy when not.
const CACHE = 'gym-15';
const FILES = ['./', 'setup.html', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png',
  ...[400, 500, 600].map(w => `fonts/barlow-latin-${w}-normal.woff2`), ...[600, 700].map(w => `fonts/barlow-semi-condensed-latin-${w}-normal.woff2`)];
addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => skipWaiting())));
addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('gym-') && k !== CACHE).map(k => caches.delete(k)))).then(() => clients.claim())));
addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  if (/GymReps\.js$/.test(new URL(e.request.url).pathname)) { // an old copy of the widget code is worse than none
    e.respondWith(fetch(e.request.url, { cache: 'no-store' })); return;
  }
  e.respondWith((async () => {
    const c = await caches.open(CACHE), saved = await c.match(e.request, { ignoreSearch: true });
    const net = fetch(e.request.url, { cache: 'no-cache' }).then(r => { if (r.ok) e.waitUntil(c.put(e.request, r.clone())); return r; });
    if (!saved) return net;
    net.catch(() => {});
    // a weak gym signal should not hold the page up
    return Promise.race([net.then(r => (r.ok ? r : saved)), new Promise(ok => setTimeout(ok, 2000, saved))]).catch(() => saved);
  })());
});
