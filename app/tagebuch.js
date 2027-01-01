// Das Tagebuch: jede Handlung eine Zeile, nichts wird überschrieben. Es bleibt auf dem Gerät, bis der Server es hat.
// Abgebrochener Text, Standort und andere Apps kommen nicht hinein.
import { FASSUNG } from './fassung.js';
import { lies, merke, schreibe } from './speicher.js';

let besuch = null; // { id, seit, erste, tiefe }
export const lage = { bildschirm: 'board' };

export const neueZeile = (art, daten = {}, eintrag = null) => ({
  id: crypto.randomUUID(), zeit: new Date().toISOString(), besuch: besuch?.id ?? null, fassung: FASSUNG,
  bildschirm: lage.bildschirm, art, eintrag, daten,
});
/** Schreibt eine Zeile. Scheitert das, darf es die App nie aufhalten. */
export const melde = (art, daten, eintrag) => schreibe([], [neueZeile(art, daten, eintrag)]).catch(() => {});

/** Die erste Handlung nach dem Öffnen zeigt, wonach er gesucht hat. */
export function handlung(was) {
  if (!besuch || besuch.erste) return;
  besuch.erste = true;
  melde('erste_handlung', { was, ms: Date.now() - besuch.seit });
}
/** Ein Tipp zählt für beides: als erste Handlung und als Zeile */
export function tipp(was) { handlung(was); melde('tipp', { was }); }
export const seitOeffnen = () => (besuch ? Date.now() - besuch.seit : null);

async function beginne(weg) {
  if (besuch) return;
  besuch = { id: crypto.randomUUID(), seit: Date.now(), erste: false, tiefe: 0 };
  const alt = await lies('besuch').catch(() => null);
  // Das iPhone beendet Apps oft ohne Ankündigung. Dann fehlt das Ende und wird aus dem letzten Lebenszeichen geschätzt.
  if (alt && !alt.ende) {
    await schreibe([], [{ ...neueZeile('besuch_ende', { dauer_s: Math.round((alt.zuletzt - alt.seit) / 1000), geschaetzt: true }), besuch: alt.id, zeit: new Date(alt.zuletzt).toISOString() }]).catch(() => {});
  }
  if (!besuch) return;
  melde('besuch', {
    weg, abstand_s: alt ? Math.round((besuch.seit - alt.zuletzt) / 1000) : null, netz: navigator.onLine,
    symbol: navigator.standalone === true || matchMedia('(display-mode: standalone)').matches, breite: innerWidth, hoehe: innerHeight,
  });
  lebenszeichen();
}
function lebenszeichen(ende = false) {
  if (besuch) merke('besuch', { id: besuch.id, seit: besuch.seit, zuletzt: Date.now(), ende }).catch(() => {});
}
function beende() {
  if (!besuch) return;
  melde('besuch_ende', { dauer_s: Math.round((Date.now() - besuch.seit) / 1000), gescrollt: besuch.tiefe });
  lebenszeichen(true);
  besuch = null;
}

export function starteTagebuch(weg) {
  const fertig = beginne(weg);
  document.addEventListener('visibilitychange', () => (document.visibilityState === 'visible' ? beginne('zurueck') : beende()));
  addEventListener('pagehide', beende);
  setInterval(() => document.visibilityState === 'visible' && lebenszeichen(), 10000);
  addEventListener('scroll', () => {
    const ganz = document.documentElement.scrollHeight - innerHeight;
    if (besuch && ganz > 0) besuch.tiefe = Math.max(besuch.tiefe, Math.min(100, Math.round((scrollY / ganz) * 100)));
  }, { passive: true });
  // Jeder Tipp zählt, auch einer daneben: Er zeigt, wo jemand etwas erwartet hat.
  document.addEventListener('click', (e) => {
    const ziel = e.target.closest?.('[data-t]');
    if (ziel) return tipp(ziel.dataset.t);
    if (!e.target.closest?.('button, input, textarea, a, label')) melde('tipp_daneben', { wo: e.target.closest?.('[data-ort]')?.dataset.ort ?? e.target.tagName?.toLowerCase() });
  }, true);
  addEventListener('error', (e) => melde('fehler', { text: String(e.message).slice(0, 300), ort: `${String(e.filename).split('/').pop()}:${e.lineno}` }));
  addEventListener('unhandledrejection', (e) => melde('fehler', { text: String(e.reason?.message ?? e.reason).slice(0, 300) }));
  return fertig;
}
