/* Plume — service worker : l'application fonctionne hors ligne */
const CACHE = 'plume-10.1.1';   // mis à jour par outils/version.js
const FILES = () => fetch('version.json', { cache: 'no-cache' }).then(r => r.json()).then(v => ['./', 'version.json', ...v.files.map(f => f.path).filter(p => !p.startsWith('vendor/fonts/ttf/') && p !== 'Plume_Introduction_FX.mp4')]);
self.addEventListener('install', e => { e.waitUntil(Promise.all([caches.open(CACHE), FILES()]).then(([c, f]) => c.addAll(f))); self.skipWaiting(); });
self.addEventListener('activate', e => {
  // Plusieurs applications peuvent partager la même origine (GitHub Pages).
  e.waitUntil((async () => {
    const keys = await caches.keys();
    const obsolete = keys.filter(k => k !== CACHE && /^plume-\d+\.\d+\.\d+$/.test(k));
    await Promise.all(obsolete.map(k => caches.delete(k)));
    // La vidéo historique n’est plus distribuée ni préchargée au démarrage.
    await (await caches.open(CACHE)).delete(new URL('Plume_Introduction_FX.mp4', self.registration.scope).href);
    await self.clients.claim();
  })());
});
async function cachedResponse(request) {
  const cached = await caches.match(request, { cacheName: CACHE, ignoreSearch: true });
  if (!cached) throw new Error('Ressource indisponible hors ligne.');
  const range = request.headers.get('range');
  if (!range || !new URL(request.url).pathname.endsWith('/Plume_Introduction_FX.mp4')) return cached;
  const bytes = await cached.arrayBuffer(), match = /^bytes=(\d*)-(\d*)$/.exec(range);
  let start, end;
  if (match && (match[1] || match[2])) {
    start = match[1] ? Number(match[1]) : Math.max(0, bytes.byteLength - Number(match[2]));
    end = match[1] && match[2] ? Math.min(Number(match[2]), bytes.byteLength - 1) : bytes.byteLength - 1;
  }
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || start > end || start >= bytes.byteLength) return new Response(null, { status: 416, headers: { 'Content-Range': 'bytes */' + bytes.byteLength } });
  return new Response(bytes.slice(start, end + 1), { status: 206, headers: { 'Content-Type': cached.headers.get('Content-Type') || 'video/mp4', 'Content-Range': `bytes ${start}-${end}/${bytes.byteLength}`, 'Content-Length': String(end - start + 1), 'Accept-Ranges': 'bytes' } });
}
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith(fetch(e.request.mode === 'navigate' ? e.request.url : e.request, { cache: 'no-cache' }).then(r => {
    // Les réponses partielles vidéo (206) ne peuvent pas être enregistrées dans CacheStorage.
    if (r.ok && r.status === 200) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)).catch(() => {}); }
    return r;
  }).catch(() => cachedResponse(e.request)));
});
