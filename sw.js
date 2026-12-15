// 離線快取：安裝時就把程式全部存進手機，存齊才算安裝成功；主畫面有網路時先抓最新版，3 秒沒回應就用手機裡的。
// 注意：同網域可能有其他 App，只能刪自己的快取（patrol- 開頭）。
const CACHE = 'patrol-inspect-v2';
const HOME = new URL('./index.html', self.registration.scope).href;
const FILES = ['./index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png'].map(u => new URL(u, self.registration.scope).href);
async function fill() {                     // 缺哪個補哪個，回傳已存的數量
  const c = await caches.open(CACHE); let ok = 0;
  for (const u of FILES) {
    if (await c.match(u)) { ok++; continue; }
    try { const r = await fetch(u, { cache: 'no-store' }); if (r.ok) { await c.put(u, r); ok++; } } catch (err) {}
  }
  return ok;
}
self.addEventListener('install', e => e.waitUntil(fill().then(n => { if (n < FILES.length) throw new Error('程式沒有存齊'); return self.skipWaiting(); })));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('patrol-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('message', e => {
  if (!e.data || !e.data.check) return;
  const from = e.source;
  e.waitUntil(fill().then(n => from && from.postMessage({ ok: n, total: FILES.length, v: CACHE })));
});
async function page(net) {
  const r = await Promise.race([net, new Promise(f => setTimeout(f, 3000, null))]);
  if (r && r.ok) return r;
  const hit = await caches.match(HOME);
  return hit || (await net) || new Response('<meta charset="utf-8"><h2>離線中，這裡還沒有存好程式。請在有網路時開啟一次。</h2>', { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
}
self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  if (req.mode === 'navigate') {
    const net = fetch(HOME, { cache: 'no-store' }).then(async r => {
      if (r.ok) { try { const c = await caches.open(CACHE); await c.put(HOME, r.clone()); } catch (err) {} }
      return r;
    }).catch(() => null);
    e.waitUntil(net);
    e.respondWith(page(net));
    return;
  }
  e.respondWith(caches.match(req).then(h => h || fetch(req)));
});
