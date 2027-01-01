// Service Worker: lässt die App ohne Netz starten.
// FASSUNG ist der Fingerabdruck aller Dateien unten. „npm run fassung“ trägt ihn ein, die Prüfung merkt, wenn er fehlt.
const FASSUNG = 'f89d86950f7f';
const SPEICHER = `aufgaben-app/${FASSUNG}`;
const DATEIEN = [
  './', 'manifest.webmanifest', 'app/stil.css', 'app/rahmen.css', 'app/wache.js',
  'app/abgleich.js', 'app/app.js', 'app/aufgabe.js', 'app/bau.js', 'app/board.js', 'app/eintragen.js', 'app/fassung.js', 'app/liste.js', 'app/mehr.js',
  'app/rahmen.js', 'app/regeln.js', 'app/speicher.js', 'app/tage.js', 'app/tagebuch.js', 'app/vorrat.js',
  'fonts/figtree-latin.woff2', 'icons/icon-180.png', 'icons/icon-192.png',
];

self.addEventListener('install', (e) => e.waitUntil((async () => {
  const s = await caches.open(SPEICHER);
  await s.addAll(DATEIEN.map((d) => new Request(d, { cache: 'reload' })));
  await self.skipWaiting();
})()));

self.addEventListener('activate', (e) => e.waitUntil((async () => {
  // Unter github.io können Speicher anderer Apps liegen, deshalb nur die eigenen aufräumen
  for (const n of await caches.keys()) if (n.startsWith('aufgaben-app/') && n !== SPEICHER) await caches.delete(n);
  await self.clients.claim();
})()));

self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || !u.href.startsWith(self.registration.scope)) return;
  e.respondWith((async () => {
    const s = await caches.open(SPEICHER);
    const treffer = await s.match(e.request.mode === 'navigate' ? self.registration.scope : e.request, { ignoreSearch: true });
    if (!treffer) return fetch(e.request);
    // Safari hebt Dateien sonst selbst noch einmal auf und mischt nach einer Aktualisierung alte mit neuen
    const kopf = new Headers(treffer.headers);
    kopf.set('Cache-Control', 'no-store');
    return new Response(treffer.body, { status: treffer.status, statusText: treffer.statusText, headers: kopf });
  })());
});
