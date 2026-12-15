// 離線快取：主畫面有網路時先抓最新版（3 秒沒回應就用手機裡的），圖資用網址的 ?v= 版本號判斷，換版本才重抓。
// 注意：同網域可能有其他 App，只能刪自己的快取（patrol- 開頭）。
const CACHE = 'patrol-inspect-v1';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('patrol-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
// 主畫面載入後把需要的檔案清單送來：缺的補抓、舊版的刪掉，全部到齊才回報可離線
self.addEventListener('message', e => {
  if (!e.data || !e.data.files) return;
  e.waitUntil((async () => {
    const c = await caches.open(CACHE), want = e.data.files; let ok = 0;
    for (const u of want) {
      if (await c.match(u)) { ok++; continue; }
      try { const r = await fetch(u, { cache: 'no-store' }); if (r.ok) { await c.put(u, r); ok++; } } catch (err) {}
    }
    if (ok === want.length) for (const k of await c.keys()) if (!want.includes(k.url)) await c.delete(k);
    e.source.postMessage({ ok: ok, total: want.length });
  })());
});
self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  const home = new URL('./index.html', self.registration.scope).href;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    if (req.mode === 'navigate') {
      const net = fetch(req, { cache: 'no-store' }).then(async r => { if (r.ok) await c.put(home, r.clone()); return r; }).catch(() => null);
      e.waitUntil(net);
      const r = await Promise.race([net, new Promise(f => setTimeout(f, 3000, null))]);
      return (r && r.ok && r) || (await c.match(home)) || (await net) || new Response('離線中，請先在有網路時開啟一次', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
    }
    return (await c.match(req)) || fetch(req);
  })());
});
