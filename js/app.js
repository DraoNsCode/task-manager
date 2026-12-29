// Tageszettel: Start und Weg zum ersten Bildschirm. Die Regeln stehen in regeln.js, die Bildschirme in zettel.js und aufgaben.js.
import { blatt, geh, h, knopf, schirm, unten, zeige } from './bau.js';
import './aufgaben.js';
import './einrichten.js';
import './zettel.js';
import './woche.js';
import './ziele.js';
import { holePost } from './post.js';
import { lies, merke } from './speicher.js';
import { tagVon, uhrVon, zettelTag } from './tage.js';
import { aendere, lade, lage, stand } from './vorrat.js';
import * as wecker from './wecker.js';

const aufDemRechner = location.hostname === 'localhost';
const installiert = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches || aufDemRechner;

geh.start = async () => {
  if (!installiert()) return geh.homeBildschirm();
  if (!lage.geladen) return geh.gestoert();
  lage.wecker = await wecker.istAngemeldet();
  if (!lage.wecker && !(await lies('ohneWecker'))) return wecker.kannMitteilungen() ? geh.einrichten() : geh.zuAlt();
  if (!stand.aufgaben.length) return geh.leer();
  if (geh.wocheDran()) return geh.woche();
  if (geh.wocheFertig()) return geh.bisMorgen();
  return geh.heute();
};
/** Der Speicher des Geräts antwortet nicht. Ein leerer Zettel sähe hier aus, als wäre alles weg. */
geh.gestoert = () => zeige(
  blatt(h('h1', null, 'Deine Aufgaben lassen sich gerade nicht öffnen.'),
    h('p', null, 'Die App hat nichts gelöscht und ändert auch nichts. Hilft „Noch einmal versuchen“ nicht, schließ die App ganz und öffne sie neu.')),
  unten(knopf('Noch einmal versuchen', () => location.reload())),
);
/** Der Zettel von heute oder der Weg dorthin */
geh.heute = () => {
  if (!stand.aufgaben.length) return geh.leer();
  if (stand.zettel) return geh.zettel();
  // Frisch eingefügt und noch gar nichts einsortiert: Damit anfangen, sonst bliebe der Zettel leer
  return stand.aufgaben.some((a) => a.art) ? geh.zeit() : geh.sortieren();
};

// Wurde die App über die Mitteilung geöffnet? Das bleibt auf dem Gerät und steht nur unter „Mitteilungen“.
async function ueberMitteilung(von) {
  lage.ohneWoche = false;
  if (von === 'sonntag') aendere((s) => { s.ohneWoche = null; }); // wer darauf tippt, will jetzt planen
  const alle = (await lies('geoeffnet')) ?? {};
  alle[von === 'sonntag' ? `${tagVon()} abends` : tagVon()] ??= uhrVon();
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
    await ueberMitteilung(e.data.von);
    if (!schreibtGerade()) geh.start();
  });
}
await lade();
const adresse = new URL(location.href);
const von = adresse.searchParams.get('von');
if (von === 'mitteilung' || von === 'sonntag') {
  if (lage.geladen) await ueberMitteilung(von);
  adresse.searchParams.delete('von');
  history.replaceState(null, '', adresse);
}
await geh.start();
navigator.storage?.persist?.();
if (installiert() && wecker.kannMitteilungen()) wecker.auffrischen().catch(() => {}); // ohne Netz beim nächsten Öffnen

/** Neues von Claude abholen und zeigen, aber nur, wenn gerade nichts angefangen ist */
async function schauNachPost() {
  if (installiert() && lage.geladen && await holePost() && schirm.ruhig && !document.querySelector('dialog')) geh.start();
}
schauNachPost();

// Die App bleibt auf dem iPhone oft im Hintergrund offen: Am nächsten Tag wieder mit der Frage beginnen.
let zuletzt = zettelTag();
document.addEventListener('visibilitychange', async () => {
  if (document.visibilityState !== 'visible') return;
  if (zettelTag() !== zuletzt && !schreibtGerade()) {
    zuletzt = zettelTag();
    lage.ohneWoche = false;
    await lade();
    geh.start();
  } else if (!lage.geladen || (schirm.ruhig && geh.wocheDran())) {
    if (!lage.geladen) await lade();
    geh.start();
  }
  schauNachPost();
});
