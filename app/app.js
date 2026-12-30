// Start der App
import { gleicheAb, gleicheBaldAb, ladeZustand } from './abgleich.js';
import { sageKurz } from './bau.js';
import { frischeAuf } from './mitteilung.js';
import { oeffnePlanen } from './planen.js';
import { melde, starteTagebuch } from './tagebuch.js';
import { ordneNeu, zeichne, zeichneNach } from './uebersicht.js';
import { lies, merke } from './speicher.js';
import { aendere, beiAenderung, finde, lade, lage, legeAn, liesNach, merkeNotiz, sichere } from './vorrat.js';

const von = new URLSearchParams(location.search).get('von');
if (location.search) history.replaceState(null, '', './');

async function starte() {
  await starteTagebuch(von ?? 'symbol');
  try { await lade(); } catch (e) { melde('fehler', { text: `Laden: ${e?.message ?? e}`.slice(0, 300) }); }
  await ladeZustand().catch(() => {});
  zeichne();
  melde('gezeichnet', { ms: Math.round(performance.now()) });
  if (!lage.geladen) return;
  if (lage.umgezogen) sageKurz(lage.umgezogen === 1 ? '1 offene Aufgabe aus der alten App übernommen.' : `${lage.umgezogen} offene Aufgaben aus der alten App übernommen.`);
  if (von === 'sonntag') oeffnePlanen('mitteilung');

  beiAenderung((grund) => {
    zeichneNach();
    if (grund === 'hier') gleicheBaldAb();
    if (grund === 'gestoert' && document.querySelector('dialog')) sageKurz('Die letzte Änderung ist noch nicht gespeichert.');
  });
  await uebernimmEntwurf().catch(() => {});
  document.addEventListener('visibilitychange', async () => {
    const gespeichert = await sichere(); // auch beim Verlassen, falls es vorhin nicht geklappt hat
    if (document.visibilityState === 'visible') {
      const offen = document.querySelector('dialog');
      if (neueFassung && !offen && gespeichert) return location.reload();
      navigator.serviceWorker?.getRegistration().then((r) => r?.update()).catch(() => {}); // bleibt die App lange offen, fragt sonst niemand nach
      await liesNach().catch(() => {});
      if (!offen) { ordneNeu(); zeichneNach(); }
    }
    gleicheAb();
  });
  addEventListener('online', gleicheAb);
  let breite = innerWidth;
  addEventListener('resize', () => { if (innerWidth !== breite) { breite = innerWidth; zeichneNach(); } });

  navigator.storage?.persist?.().catch(() => {}); // bittet den Browser, die Daten nicht von selbst zu löschen
  await gleicheAb();
  zeichneNach(); // der Hinweis zur Sicherung kann sich geändert haben
  if ('serviceWorker' in navigator) await frischeAuf().catch(() => {});
}

/** Wurde die App mitten im Schreiben beendet, steht der Text jetzt trotzdem da. */
async function uebernimmEntwurf() {
  const e = await lies('entwurf');
  if (!e) return;
  if (e.art === 'notiz') { if (!(await merkeNotiz(e))) return; }
  else if (!finde(e.id)) { // sonst war er schon eingetragen, nur das Aufräumen fehlte
    const { art, ...felder } = e, a = legeAn(felder, 'entwurf');
    if (a) sageKurz(`Eingetragen: ${a.text}`, () => aendere(a.id, { weg: new Date().toISOString() }, 'zurueck'));
    if (!(await sichere())) return;
  }
  await merke('entwurf', null);
}

let neueFassung = false;
if ('serviceWorker' in navigator) {
  const hatte = Boolean(navigator.serviceWorker.controller);
  navigator.serviceWorker.register('sw.js').catch((e) => melde('fehler', { text: `Offline-Teil: ${e?.message ?? e}`.slice(0, 300) }));
  // Eine neue Fassung gilt gleich nach dem Öffnen, aber nie mitten in der Benutzung. Sonst beim nächsten Hinschauen.
  navigator.serviceWorker.addEventListener('controllerchange', async () => {
    if (!hatte) return;
    neueFassung = true;
    if (performance.now() < 8000 && (await sichere()) && !document.querySelector('dialog')) location.reload();
  });
  navigator.serviceWorker.addEventListener('message', (e) => { if (e.data?.art === 'planen' && lage.geladen) oeffnePlanen('mitteilung'); });
}
starte();
