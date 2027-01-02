// Lets the web version start fast the second time and run without internet, like an installed app.
// Pictures, models and sounds never change within a version, so they are kept. Code is always checked for updates first.
const VERSION = 'ponmudi-1.6.0', KEEP = /\.(webp|bin|mp3|woff2|png|svg|jpg)$/, SKIP = /\/docs\//;
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((all) => Promise.all(all.filter((k) => k.startsWith('ponmudi-') && k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin || SKIP.test(u.pathname) || e.request.headers.has('range')) return;
  const store = async (r) => { if (r.ok && r.type === 'basic') { const copy = r.clone(); try { await (await caches.open(VERSION)).put(e.request, copy); } catch { /* storage full */ } } return r; };
  const saved = () => caches.match(e.request, { ignoreSearch: true });
  e.respondWith(KEEP.test(u.pathname) ? saved().then((hit) => hit || fetch(e.request).then(store)) : fetch(e.request, { cache: 'no-cache' }).then(store).catch(async (err) => (await saved()) || (e.request.mode === 'navigate' && await caches.match('./', { ignoreSearch: true })) || Promise.reject(err)));
});
