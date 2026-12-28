const C = 'nw-v43';
const SHELL = ['./', 'index.html', 'app.js', 'dc.js', 'tax.js', 'Main.dc.html', 'Pie.dc.html', 'react.production.min.js', 'react-dom.production.min.js', 'manifest.webmanifest', 'icon-192.png', 'logo.webp', 'bg.mp4', 'season.js', 'inter.woff2', 'inter-rupee.woff2', 'grotesk.woff2', 'grotesk-rupee.woff2', 'cinzel.woff2', 'figures.woff2'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(C).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== C && k !== 'nw-emi').map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(caches.match(e.request).then((hit) => { const net = fetch(e.request).then((r) => { if (r.ok && !u.pathname.endsWith('.apk')) caches.open(C).then((c) => c.put(e.request, r.clone())); return r; }).catch(() => hit); return hit || net; }));
});

// ---- EMI reminders: show a notification on each EMI day until the last EMI (needs notification permission) ----
async function emiCheck() {
  try {
    const c = await caches.open('nw-emi'); const r = await c.match('/__emi.json'); if (!r) return;
    const items = await r.json(), now = new Date(), seenR = await c.match('/__emi_seen.json'), seen = seenR ? await seenR.json() : {};
    const ym = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
    for (const l of items) {
      const s = new Date(l.start + 'T00:00:00'); if (isNaN(s)) continue; const created = new Date(l.created || 0);
      for (let i = 0; i < (+l.tenure || 0); i++) {
        const y = s.getFullYear(), m = s.getMonth() + i, last = new Date(y, m + 1, 0).getDate(), d = new Date(y, m, Math.min(+l.payDay || s.getDate(), last));
        if (d > now) break; if (d < new Date(created.getFullYear(), created.getMonth(), created.getDate())) continue;
        const key = ym(d), id = l.id + key; if ((l.done || []).includes(key) || seen[id]) continue;
        await self.registration.showNotification('EMI due · ' + l.name, { body: (l.mode === 'flex' ? 'Payment' : 'EMI of ₹' + Number(l.emi || 0).toLocaleString('en-IN')) + ' for ' + key + ' — was it deducted? Tap to confirm.', tag: id, icon: 'icon-192.png', badge: 'icon-192.png' });
        seen[id] = 1;
      }
    }
    await c.put('/__emi_seen.json', new Response(JSON.stringify(seen)));
  } catch (e) {}
}
self.addEventListener('periodicsync', (e) => { if (e.tag === 'emi-check') e.waitUntil(emiCheck()); });
self.addEventListener('message', (e) => { if (e.data === 'emi-check') e.waitUntil ? e.waitUntil(emiCheck()) : emiCheck(); });
self.addEventListener('notificationclick', (e) => { e.notification.close(); e.waitUntil(self.clients.matchAll({ type: 'window' }).then((cs) => cs.length ? cs[0].focus() : self.clients.openWindow('./'))); });
