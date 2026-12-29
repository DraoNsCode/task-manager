// Tageszettel: Start und Weg zum ersten Bildschirm. Die Regeln stehen in regeln.js, die Bildschirme in zettel.js und aufgaben.js.
import { geh, warne } from './bau.js';
import './aufgaben.js';
import './einrichten.js';
import './zettel.js';
import { lies, merke } from './speicher.js';
import { tagVon, uhrVon, zettelTag } from './tage.js';
import { lade, lage, stand } from './vorrat.js';
import * as wecker from './wecker.js';

const aufDemRechner = location.hostname === 'localhost';
const installiert = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches || aufDemRechner;

geh.start = async () => {
  if (!installiert()) return geh.homeBildschirm();
  lage.wecker = await wecker.istAngemeldet();
  if (!lage.wecker && !(await lies('ohneWecker'))) return wecker.kannMitteilungen() ? geh.einrichten() : geh.zuAlt();
  if (!stand.aufgaben.length) return geh.leer();
  if (stand.zettel) return geh.zettel();
  // Frisch eingefügt und noch gar nichts einsortiert: Damit anfangen, sonst bliebe der Zettel leer
  return stand.aufgaben.some((a) => a.art) ? geh.zeit() : geh.sortieren();
};

// Wurde die App über die Mitteilung geöffnet? Das bleibt auf dem Gerät und hilft nur beim Prüfen von Stufe 1.
async function ueberMitteilung() {
  const alle = (await lies('geoeffnet')) ?? {};
  alle[tagVon()] ??= uhrVon();
  await merke('geoeffnet', Object.fromEntries(Object.entries(alle).sort().slice(-14)));
}
/** Nie mitten im Schreiben den Bildschirm wechseln */
const schreibtGerade = () => [...document.querySelectorAll('.eingabe')].some((e) => e.value.trim());

const geladen = Date.now();
if ('serviceWorker' in navigator) {
  const hatteAlte = Boolean(navigator.serviceWorker.controller);
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' });
  // Neue Fassung: gleich beim Öffnen übernehmen, aber nie mitten in der Benutzung
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (hatteAlte && Date.now() - geladen < 4000 && !schreibtGerade()) location.reload(); });
  navigator.serviceWorker.addEventListener('message', async (e) => {
    if (e.data?.art !== 'mitteilung') return;
    await ueberMitteilung();
    if (!schreibtGerade()) geh.start();
  });
}
const adresse = new URL(location.href);
if (adresse.searchParams.get('von') === 'mitteilung') {
  await ueberMitteilung();
  adresse.searchParams.delete('von');
  history.replaceState(null, '', adresse);
}
try { await lade(); } catch { warne('Deine Aufgaben ließen sich nicht öffnen. Schließ die App und öffne sie neu.'); }
await geh.start();
navigator.storage?.persist?.();
if (installiert() && wecker.kannMitteilungen()) wecker.auffrischen().catch(() => {}); // ohne Netz beim nächsten Öffnen

// Die App bleibt auf dem iPhone oft im Hintergrund offen: Am nächsten Tag wieder mit der Frage beginnen.
let zuletzt = zettelTag();
document.addEventListener('visibilitychange', async () => {
  if (document.visibilityState !== 'visible' || zettelTag() === zuletzt || schreibtGerade()) return;
  zuletzt = zettelTag();
  await lade();
  geh.start();
});
