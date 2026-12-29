// Service Worker: zeigt die Mitteilung an und lässt die App ohne Netz starten.
// FASSUNG ist der Fingerabdruck aller Dateien unten. „npm run fassung“ trägt ihn ein, die Prüfung merkt, wenn er fehlt.
const FASSUNG = '67534aa94ca8';
const SPEICHER = `tageszettel/${FASSUNG}`;
const DATEIEN = [
  './', 'css/stil.css', 'manifest.webmanifest',
  'js/app.js', 'js/aufgaben.js', 'js/bau.js', 'js/einrichten.js', 'js/post.js', 'js/regeln.js', 'js/sicherung.js',
  'js/speicher.js', 'js/tage.js', 'js/vorrat.js', 'js/wecker.js', 'js/woche.js', 'js/zettel.js', 'js/ziele.js',
  'fonts/bricolage-grotesque-latin.woff2', 'fonts/figtree-latin.woff2',
  'icons/icon-180.png', 'icons/icon-192.png',
];

self.addEventListener('install', (e) => e.waitUntil((async () => {
  const s = await caches.open(SPEICHER);
  await s.addAll(DATEIEN.map((d) => new Request(d, { cache: 'reload' })));
  await self.skipWaiting();
})()));

self.addEventListener('activate', (e) => e.waitUntil((async () => {
  // Unter github.io können Speicher anderer Apps liegen, deshalb nur die eigenen aufräumen
  for (const n of await caches.keys()) if (n.startsWith('tageszettel/') && n !== SPEICHER) await caches.delete(n);
  await self.clients.claim();
})()));

self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || !u.href.startsWith(self.registration.scope)) return;
  e.respondWith((async () => {
    const s = await caches.open(SPEICHER);
    const treffer = await s.match(e.request.mode === 'navigate' ? self.registration.scope : e.request, { ignoreSearch: true });
    return treffer ?? fetch(e.request);
  })());
});

const ziel = (von) => new URL(`./?von=${von}`, self.registration.scope).href;

self.addEventListener('push', (e) => {
  let n = {};
  try { n = e.data.json().notification ?? {}; } catch { /* dann mit dem festen Text */ }
  e.waitUntil(self.registration.showNotification(n.title ?? 'Dein Zettel für heute', {
    body: n.body ?? 'Wie viel Zeit hast du?', lang: 'de', tag: n.tag === 'woche' ? 'woche' : 'zettel', icon: 'icons/icon-192.png',
  }));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const von = e.notification.tag === 'woche' ? 'sonntag' : 'mitteilung';
  e.waitUntil((async () => {
    const [offen] = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (!offen) return self.clients.openWindow(ziel(von));
    offen.postMessage({ art: 'mitteilung', von });
    return offen.focus();
  })());
});
