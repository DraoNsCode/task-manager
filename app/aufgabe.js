// Eine Aufgabe ansehen und ändern. Es gibt kein Speichern, jede Änderung gilt sofort.
import { fenster, h, kopf, sageKurz } from './bau.js';
import { fristWahl } from './eintragen.js';
import { leseText, NOTIZ_LAENGE, TEXT_LAENGE } from './regeln.js';
import { tagVon } from './tage.js';
import { aendere, finde } from './vorrat.js';

const waechst = (f) => { f.style.height = 'auto'; f.style.height = `${f.scrollHeight + 2}px`; };

/** „Gelesen bis Seite 24 von 80“ mit Minus und Plus, oder die Zahl tippen */
function leseWahl(id) {
  const lesen = () => finde(id).lesen, { einheit, von, bis } = lesen();
  const feld = h('input', { type: 'text', inputmode: 'numeric', class: 'zahl', maxlength: 5, 'aria-label': `Gelesen bis ${einheit}`, autocomplete: 'off', enterkeyhint: 'done' });
  const stand = h('p', { class: 'leise', role: 'status' });
  const knopf = (n, wort, zeichen) => h('button', { type: 'button', class: 'schritt', t: n > 0 ? 'lesen-plus' : 'lesen-minus', 'aria-label': wort, onclick: () => setze(lesen().stand + n) }, zeichen);
  const weniger = knopf(-1, `${einheit} zurück`, '−'), mehr = knopf(1, `${einheit} weiter`, '+');
  const zeige = () => {
    const l = lesen();
    feld.value = l.stand < von ? '' : l.stand;
    weniger.disabled = l.stand < von;
    mehr.disabled = l.stand >= bis;
    stand.textContent = leseText(l, finde(id).frist, tagVon());
  };
  const setze = (n) => { aendere(id, { lesen: { ...lesen(), stand: Math.min(bis, Math.max(von - 1, n)) } }, 'aufgabe'); zeige(); };
  feld.addEventListener('change', () => { const n = parseInt(feld.value, 10); setze(Number.isNaN(n) ? von - 1 : n); });
  feld.addEventListener('keydown', (e) => { if (e.key === 'Enter') feld.blur(); });
  zeige();
  const box = h('div', { class: 'lesewahl' }, h('div', { class: 'reihe' }, h('span', null, `Bis ${einheit}`), weniger, feld, mehr, h('span', null, `von ${bis}`)), stand);
  box.zeige = zeige;
  return box;
}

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

  const a = finde(id);
  const lesen = a.lesen && leseWahl(id);
  const frist = fristWahl(a.frist, (f) => { aendere(id, { frist: f }, 'aufgabe'); lesen?.zeige(); });
  fenster('aufgabe', 'Aufgabe', (schliesse) => {
    /** Knopf, der etwas ändert, das Fenster schließt und sich zurücknehmen lässt */
    const knopf = (wort, t, felder, meldung, klasse = 'gross') => h('button', { class: klasse, t, onclick: () => { const zurueck = aendere(id, felder(), 'aufgabe'); schliesse(); sageKurz(meldung, zurueck); } }, wort);
    const jetzt = () => new Date().toISOString();
    return [kopf('Aufgabe', schliesse), text, lesen,
      a.erledigt ? knopf('Wieder offen', 'wieder-offen', () => ({ erledigt: null }), 'Wieder offen.') : knopf('Erledigt', 'erledigt', () => ({ erledigt: jetzt() }), 'Erledigt.'),
      h('label', { class: 'notizblock' }, 'Notiz', notiz), frist,
      knopf('Aufgabe löschen', 'loeschen', () => ({ weg: jetzt() }), 'Gelöscht.', 'text loeschen')];
  }, { beimSchliessen: () => { document.removeEventListener('visibilitychange', beimVerlassen); sichere(); } });
  waechst(text);
  waechst(notiz);
}
