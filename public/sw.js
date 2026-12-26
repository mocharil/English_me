// English Me service worker — makes the app work fully offline after the first visit.
const CACHE = 'english-me-v5';
const SHELL = ['/', '/index.html', '/manifest.webmanifest', '/icon.svg'];

// Precache the shell AND the hashed JS/CSS that index.html references, so the app
// works offline right after the very first visit.
async function precache() {
  const cache = await caches.open(CACHE);
  await cache.addAll(SHELL);
  const html = await (await cache.match('/index.html', { ignoreVary: true })).text();
  const assets = [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map((m) => m[1]);
  if (assets.length) await cache.addAll(assets);
  // Fonts/images referenced from the CSS (e.g. the bundled font files).
  for (const css of assets.filter((a) => a.endsWith('.css'))) {
    const text = await (await cache.match(css, { ignoreVary: true })).text();
    const urls = [...text.matchAll(/url\((?:'|")?(\/assets\/[^)'"]+)/g)].map((m) => m[1]);
    // Only the latin subsets are needed for English + Indonesian text.
    const wanted = [...new Set(urls)].filter((u) => !/(cyrillic|vietnamese|greek)/.test(u));
    if (wanted.length) await cache.addAll(wanted);
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(precache().then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Only handle our own origin; Supabase and other APIs go straight to network.
  if (url.origin !== self.location.origin) return;

  // Page navigations: network first, fall back to cached app shell.
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put('/index.html', copy));
          return res;
        })
        .catch(() => caches.match('/index.html', { ignoreVary: true })),
    );
    return;
  }

  // Static assets: cache first (Vite assets are content-hashed), then network.
  event.respondWith(
    // ignoreVary: Vite tags assets `crossorigin`, so the request carries headers the cached copy didn't.
    caches.match(req, { ignoreVary: true, ignoreSearch: false }).then(
      (hit) =>
        hit ||
        fetch(req).then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        }),
    ),
  );
});
