// Offline support for the hosted version. Always tries the network first, so updates arrive at once.
// Only this app's own files are cached; GitHub sync calls are never touched.
const CACHE = 'poker-academy', FILES = ['./', 'index.html', 'manifest.webmanifest', 'css/style.css', 'icons/180.png', 'icons/512.png', ...['engine', 'charts', 'store', 'drills', 'lessons', 'game', 'bots', 'coach', 'hands', 'train', 'sync', 'app'].map(f => `js/${f}.js`)];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))); });
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE), saved = () => c.match(e.request, { ignoreSearch: true });
    const net = fetch(e.request.url, { cache: 'no-cache' }).then(r => { if (r.ok) e.waitUntil(c.put(e.request.url, r.clone())); return r; });
    net.catch(() => {});
    const slow = new Promise(r => setTimeout(r, 4000)).then(saved); // weak signal: use the saved copy
    try { return await Promise.race([net, slow]) || await net; } catch { return await saved() || Response.error(); }
  })());
});
