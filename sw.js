// Service Worker: lässt die App ohne Netz starten und zeigt die Mitteilung am Sonntag an.
// FASSUNG ist der Fingerabdruck aller Dateien unten. „npm run fassung“ trägt ihn ein, die Prüfung merkt, wenn er fehlt.
const FASSUNG = '2edae3521b74';
const SPEICHER = `aufgaben-app/${FASSUNG}`;
const DATEIEN = [
  './', 'manifest.webmanifest', 'app/stil.css', 'app/wache.js',
  'app/abgleich.js', 'app/app.js', 'app/aufgabe.js', 'app/bau.js', 'app/eintragen.js', 'app/fassung.js', 'app/mehr.js', 'app/mitteilung.js',
  'app/planen.js', 'app/regeln.js', 'app/speicher.js', 'app/tage.js', 'app/tagebuch.js', 'app/uebersicht.js', 'app/vorrat.js',
  'fonts/figtree-latin.woff2', 'icons/icon-180.png', 'icons/icon-192.png',
];

self.addEventListener('install', (e) => e.waitUntil((async () => {
  const s = await caches.open(SPEICHER);
  await s.addAll(DATEIEN.map((d) => new Request(d, { cache: 'reload' })));
  await self.skipWaiting();
})()));

self.addEventListener('activate', (e) => e.waitUntil((async () => {
  // Unter github.io können Speicher anderer Apps liegen, deshalb nur die eigenen und den der Vorgängerin aufräumen
  for (const n of await caches.keys()) if (/^(aufgaben-app|tageszettel)\//.test(n) && n !== SPEICHER) await caches.delete(n);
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

self.addEventListener('push', (e) => {
  let n = {};
  try { n = e.data.json().notification ?? {}; } catch { /* dann mit dem festen Text */ }
  e.waitUntil(self.registration.showNotification(n.title ?? 'Woche planen', { body: n.body ?? 'Was steht nächste Woche an?', lang: 'de', tag: 'woche', icon: 'icons/icon-192.png' }));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil((async () => {
    const [offen] = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (!offen) return self.clients.openWindow(new URL('./?von=sonntag', self.registration.scope).href);
    offen.postMessage({ art: 'planen' });
    return offen.focus();
  })());
});
