/* 電波が弱い会場でも動くようにする保存係。更新したら V の数字を上げる */
const V = 'dwa-quiz-v2', CORE = ['./', 'index.html', 'style.css', 'app.js', 'mimi.js', 'questions.js', 'voice/manifest.js', 'manifest.webmanifest', 'icons/icon-192.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(CORE.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('dwa-quiz-') && x !== V).map(x => caches.delete(x)))).then(() => self.clients.claim())));
async function part(res, range) { const b = await res.arrayBuffer(), m = /bytes=(\d*)-(\d*)/.exec(range) || [], s = m[1] ? +m[1] : 0, e = m[2] ? Math.min(+m[2], b.byteLength - 1) : b.byteLength - 1; return new Response(b.slice(s, e + 1), { status: 206, headers: { 'Content-Type': res.headers.get('Content-Type') || 'audio/mpeg', 'Content-Range': `bytes ${s}-${e}/${b.byteLength}`, 'Content-Length': e - s + 1, 'Accept-Ranges': 'bytes' } }); }
self.addEventListener('fetch', e => { const r = e.request, u = new URL(r.url); if (r.method !== 'GET' || u.origin !== location.origin) return; const media = /\.(mp3|wav)$/.test(u.pathname), range = r.headers.get('range');
  e.respondWith((async () => { const c = await caches.open(V), hit = await c.match(u.origin + u.pathname);
    if (media) { if (hit) return range ? part(hit, range) : hit; const net = await fetch(r); if (net.status === 200) c.put(u.origin + u.pathname, net.clone()); else if (u.pathname.includes('/voice/')) e.waitUntil(fetch(u.origin + u.pathname).then(x => x.ok && c.put(u.origin + u.pathname, x)).catch(() => {})); return net; }
    /* 画面のファイルは新しい版を優先、2.5秒で届かなければ保存ずみを使う */
    const net = fetch(r).then(x => { if (x.ok) c.put(u.origin + u.pathname, x.clone()); return x; }); if (!hit) return net; return Promise.race([net.catch(() => hit), new Promise(z => setTimeout(() => z(hit), 2500))]); })()); });
