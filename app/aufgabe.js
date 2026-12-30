// Eine Aufgabe ansehen und ändern. Es gibt kein Speichern, jede Änderung gilt sofort.
import { chip, fenster, h, kopf, sageKurz, schalte } from './bau.js';
import { fristWahl, vorhabenWahl } from './eintragen.js';
import { NOTIZ_LAENGE, TEXT_LAENGE } from './regeln.js';
import { aendere, finde } from './vorrat.js';

const waechst = (f) => { f.style.height = 'auto'; f.style.height = `${f.scrollHeight + 2}px`; };

export function oeffneAufgabe(id) {
  const text = h('textarea', { class: 'text-neu', rows: 1, maxlength: TEXT_LAENGE, 'aria-label': 'Aufgabe', enterkeyhint: 'done', value: finde(id).text });
  const notiz = h('textarea', { class: 'notizfeld', rows: 3, maxlength: NOTIZ_LAENGE, 'aria-label': 'Notiz', placeholder: 'Was ist erledigt, was fehlt noch, wer wartet?', value: finde(id).notiz });
  // Verglichen wird mit dem, was zuletzt im Feld stand. So überschreibt ein offenes Fenster nichts, was inzwischen vom Server kam.
  let altText = text.value, alteNotiz = notiz.value;
  const sichere = () => {
    if (text.value.trim() && text.value !== altText) aendere(id, { text: text.value }, 'aufgabe');
    if (notiz.value !== alteNotiz) aendere(id, { notiz: notiz.value }, 'aufgabe');
    altText = text.value;
    alteNotiz = notiz.value;
  };
  text.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); text.blur(); } });
  for (const f of [text, notiz]) { f.addEventListener('input', () => waechst(f)); f.addEventListener('change', sichere); }
  // Wird die App mitten im Schreiben weggewischt, ist der Text trotzdem da.
  const beimVerlassen = () => document.visibilityState === 'hidden' && sichere();
  document.addEventListener('visibilitychange', beimVerlassen);

  const a = finde(id), aendern = (felder) => aendere(id, felder, 'aufgabe');
  const schnell = chip('Geht schnell', a.schnell, () => { const an = !finde(id).schnell; aendern({ schnell: an }); schalte(schnell, an); }, { t: 'aendere-schnell' });
  const wahl = h('div', { class: 'angaben' }, vorhabenWahl(a.vorhaben, (vorhaben) => aendern({ vorhaben })), h('div', { class: 'chips' }, schnell), fristWahl(a.frist, (frist) => aendern({ frist })));
  fenster('aufgabe', 'Aufgabe', (schliesse) => {
    /** Knopf, der etwas ändert, das Fenster schließt und sich zurücknehmen lässt */
    const knopf = (text, t, felder, meldung, klasse = 'gross') => h('button', { class: klasse, t, onclick: () => { const zurueck = aendern(felder()); schliesse(); sageKurz(meldung, zurueck); } }, text);
    const jetzt = () => new Date().toISOString();
    const knoepfe = h('div', { class: 'knoepfe' },
      a.erledigt ? knopf('Wieder offen', 'wieder-offen', () => ({ erledigt: null }), 'Wieder offen.') : knopf('Erledigt', 'erledigt', () => ({ erledigt: jetzt() }), 'Erledigt.'),
      a.woche ? knopf('Aus der Woche', 'aus-woche', () => ({ woche: false }), 'Nicht mehr in dieser Woche.', 'gross zweite') : knopf('In die Woche', 'in-woche', () => ({ woche: true }), 'Für diese Woche ausgewählt.', 'gross zweite'));
    return [kopf('Aufgabe', schliesse), text, knoepfe, h('label', { class: 'notizblock' }, 'Notiz', notiz), wahl,
      knopf('Aufgabe löschen', 'loeschen', () => ({ weg: jetzt() }), 'Gelöscht.', 'text loeschen')];
  }, { beimSchliessen: () => { document.removeEventListener('visibilitychange', beimVerlassen); sichere(); } });
  waechst(text);
  waechst(notiz);
}
