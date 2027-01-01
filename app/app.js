// Start der App. Sie ist die feste Hülle: speichern, abgleichen, eintragen. Was darin zu sehen ist, zeichnet das Board.
import { gleicheAb, gleicheBaldAb, ladeZustand, sicherungsHinweis } from './abgleich.js';
import { oeffneAufgabe } from './aufgabe.js';
import { h, sageKurz } from './bau.js';
import { flaeche, gezeigt, starteBoard, versucheNeu, waehleBoard, zeigeBoard } from './board.js';
import { oeffneEintragen } from './eintragen.js';
import { liste } from './liste.js';
import { oeffneMehr, oeffneSicherung } from './mehr.js';
import { alsLesen, BOARD_ID, fuerBoard, offene } from './regeln.js';
import { lies, merke } from './speicher.js';
import { melde, starteTagebuch, tipp } from './tagebuch.js';
import { tagVon } from './tage.js';
import { aendere, alle, beiAenderung, finde, lade, lage, legeAn, liesNach, merkeNotiz, sichere } from './vorrat.js';

const wurzel = document.getElementById('app');
const eben = new Set(); // in diesem Besuch abgehakt, bleibt solange an seinem Platz
// Diese Teile bleiben stehen, nur ihr Inhalt wechselt. Ein Rahmen, der im Dokument umzieht, lädt sonst neu.
const oben = h('div'), unten = h('div');
let gezeichnetAm = null;

function hakeAb(a) {
  const an = !a.erledigt;
  if (an) eben.add(a.id);
  const zurueck = aendere(a.id, { erledigt: an ? new Date().toISOString() : null }, 'board');
  if (an) sageKurz('Erledigt.', zurueck);
}

function zeichne() {
  const jetzt = new Date(), heute = gezeichnetAm = tagVon(jetzt), da = offene(alle(), eben);
  const board = waehleBoard(finde(BOARD_ID));
  oben.replaceChildren(...[lage.gestoert && h('button', { class: 'hinweis dringend', t: 'noch-mal-speichern', onclick: async () => { if (!(await sichere())) sageKurz('Es klappt noch nicht. Lass die App offen, sie versucht es weiter.'); } }, 'Die letzte Änderung ist noch nicht gespeichert. Noch einmal versuchen')].filter(Boolean));
  zeigeBoard(board, board && fuerBoard(alle(), board.plan, jetzt, eben));
  zeichneUnten(da, board, heute);
}
/** Unter dem Board steht, was darauf fehlt. Ohne Board steht hier alles. */
function zeichneUnten(da, board, heute) {
  const ids = gezeigt(), fehlt = !board ? da : ids ? da.filter((a) => !ids.includes(a.id.slice(0, 8))) : [];
  const neues = finde(BOARD_ID), hinweis = sicherungsHinweis(), i = document.activeElement?.dataset?.i;
  const leer = alle().some((a) => a.art === 'aufgabe') ? 'Es ist nichts offen.' : 'Hier steht noch nichts. Gib Claude deine erste Aufgabe oder trag sie unten ein.';
  unten.replaceChildren(...[
    !board && h('h1', null, 'Aufgaben'),
    !board && !da.length && h('p', { class: 'leer' }, leer),
    fehlt.length > 0 && liste(fehlt, heute, hakeAb, board ? 'Noch nicht auf dem Board' : null),
    neues && neues !== board && h('button', { class: 'hinweis', t: 'board-noch-mal', onclick: () => { versucheNeu(); zeichne(); } }, `${board ? 'Das neue Board' : 'Das Board'} ließ sich nicht zeigen. Noch einmal versuchen`),
    hinweis && h('button', { class: 'hinweis', t: 'sicherung-hinweis', onclick: oeffneSicherung }, hinweis),
  ].filter(Boolean));
  if (i) unten.querySelector(`[data-i="${i}"]`)?.focus({ preventScroll: true });
}

/** Was vom Board kommt. Es kennt nur die kurzen Nummern und kann nichts anderes auslösen als das hier. */
function vomBoard(art, d) {
  if (art === 'gescheitert') return zeichne();
  if (art === 'gezeichnet') return zeichneUnten(offene(alle(), eben), waehleBoard(finde(BOARD_ID)), tagVon());
  if (art === 'tipp') return tipp(`board:${String(d.was).slice(0, 40)}`);
  const a = alle().find((x) => x.art === 'aufgabe' && !x.weg && x.id.slice(0, 8) === d.id);
  if (!a) return;
  tipp(`board:${art}`);
  if (art === 'haken') hakeAb(a);
  if (art === 'oeffne' && !document.querySelector('dialog')) oeffneAufgabe(a.id);
  if (art === 'lies' && a.lesen) aendere(a.id, { lesen: alsLesen({ ...a.lesen, stand: Number(d.stand) }) }, 'board');
}

async function starte() {
  await starteTagebuch('symbol');
  try { await lade(); } catch (e) { melde('fehler', { text: `Laden: ${e?.message ?? e}`.slice(0, 300) }); }
  await ladeZustand().catch(() => {});
  if (!lage.geladen) {
    wurzel.replaceChildren(h('main', { class: 'stoerung' }, h('h1', null, 'Deine Aufgaben lassen sich gerade nicht öffnen.'),
      h('p', null, 'Schließ die App ganz und öffne sie neu.'), h('button', { class: 'gross', t: 'neu-laden', onclick: () => location.reload() }, 'Noch einmal versuchen')));
    return;
  }
  await starteBoard(vomBoard);
  wurzel.replaceChildren(h('main', null, oben, flaeche, unten), h('footer', { class: 'unten' }, h('div', null,
    h('button', { class: 'neu', t: 'neu', onclick: () => oeffneEintragen() }, 'Neue Aufgabe'),
    h('button', { class: 'mehr', t: 'mehr', 'aria-label': 'Mehr', onclick: oeffneMehr }, h('i', { 'aria-hidden': 'true' }, '•••')))));
  zeichne();
  melde('gezeichnet', { ms: Math.round(performance.now()), board: finde(BOARD_ID)?.nr ?? null });

  beiAenderung((grund) => {
    zeichne();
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
      if (!offen) { eben.clear(); zeichne(); }
    }
    gleicheAb();
  });
  addEventListener('online', gleicheAb);
  setInterval(() => { if (document.visibilityState === 'visible' && gezeichnetAm !== tagVon()) zeichne(); }, 60000); // nach Mitternacht heißt „morgen“ „heute“

  navigator.storage?.persist?.().catch(() => {}); // bittet den Browser, die Daten nicht von selbst zu löschen
  await gleicheAb();
  zeichne(); // der Hinweis zur Sicherung kann sich geändert haben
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
}
starte();
