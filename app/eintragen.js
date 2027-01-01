// Selbst eintragen: Text und fertig, eine Frist ist freiwillig. Den Platz auf dem Board bestimmt danach Claude.
import { entwurf, fenster, h, kopf } from './bau.js';
import { TEXT_LAENGE } from './regeln.js';
import { kurzerTag } from './tage.js';
import { melde, seitOeffnen } from './tagebuch.js';
import { legeAn, sichere } from './vorrat.js';

/** Das Datumsfeld bleibt stehen, solange jemand darin wählt oder tippt. */
export function fristWahl(wert, waehle) {
  const feld = h('input', { type: 'date', value: wert ?? '', 'aria-label': 'Frist' });
  const weg = h('button', { type: 'button', class: 'text', t: 'frist-weg', onclick: () => { box.setze(null); waehle(null); } }, 'Frist entfernen');
  const box = h('div', { class: 'fristwahl' }, h('label', null, 'Frist ', feld), weg);
  box.setze = (w) => { feld.value = w ?? ''; weg.hidden = !w; };
  weg.hidden = !wert;
  const jahr = () => Number(feld.value.split('-')[0]);
  feld.addEventListener('change', () => { weg.hidden = !feld.value; if (!feld.value || jahr() >= 2000) waehle(feld.value || null); });
  // Beim Tippen am PC ist das Jahr zwischendurch unvollständig. Erst beim Verlassen gilt: „27“ heißt 2027, anderes Unmögliches verschwindet sichtbar.
  feld.addEventListener('blur', () => {
    if (!feld.value || jahr() >= 2000) return;
    const w = jahr() >= 10 && jahr() < 100 ? `20${feld.value.slice(2)}` : null;
    box.setze(w);
    waehle(w);
  });
  return box;
}

export function oeffneEintragen() {
  const anfang = Date.now(), seit = seitOeffnen();
  const w = { frist: null };
  let gespeichert = 0, erstesZeichen = null, id = crypto.randomUUID();
  const feld = h('input', { type: 'text', class: 'text-neu', placeholder: 'Was ist zu tun?', 'aria-label': 'Neue Aufgabe', enterkeyhint: 'done', autocomplete: 'off', autocapitalize: 'sentences' });
  const zuletzt = h('p', { class: 'zuletzt', role: 'status' });
  const frist = fristWahl(null, (f) => { w.frist = f; });
  // Zu langer Text wird nicht abgeschnitten, sondern steht ganz in der Notiz.
  const alsAufgabe = () => ({ id, text: feld.value.trim(), notiz: feld.value.trim().length > TEXT_LAENGE ? feld.value.trim() : '', ...w });
  const speichere = () => {
    if (!feld.value.trim()) return true;
    const a = legeAn(alsAufgabe(), 'eintragen');
    melde('eintrag', {
      dauer_ms: Date.now() - (gespeichert ? erstesZeichen ?? Date.now() : anfang), seit_oeffnen_ms: gespeichert ? null : seit + (Date.now() - anfang), nummer: gespeichert + 1,
      woerter: a.text.split(' ').length, frist: Boolean(a.frist),
    }, a.id);
    gespeichert++;
    feld.value = '';
    erstesZeichen = null;
    id = crypto.randomUUID();
    const geklappt = sichere();
    geklappt.then((ok) => {
      zuletzt.textContent = `${ok ? 'Eingetragen' : 'Noch nicht gespeichert'}: ${a.text}${a.frist ? `, bis ${kurzerTag(a.frist)}` : ''}`;
      if (ok && feld.isConnected) angefangen.halteFest();
    });
    w.frist = null;
    frist.setze(null);
    feld.focus();
    return geklappt;
  };
  feld.addEventListener('input', () => { erstesZeichen ??= Date.now(); });
  const angefangen = entwurf(feld, () => (feld.value.trim() ? { art: 'aufgabe', ...alsAufgabe() } : null));
  fenster('eintragen', 'Neue Aufgabe', (schliesse) => [
    kopf('Neue Aufgabe', schliesse),
    h('form', { onsubmit: (e) => { e.preventDefault(); speichere(); } }, feld, frist, h('button', { class: 'gross', t: 'eintragen' }, 'Eintragen')),
    zuletzt,
  ], {
    beimSchliessen: () => {
      // Angefangener Text geht nicht verloren: Wer „Fertig“ tippt, meint fertig.
      if (!feld.value.trim() && !gespeichert) melde('eintrag_abgebrochen', { dauer_ms: Date.now() - anfang, hatte_text: Boolean(erstesZeichen) });
      angefangen.beende(speichere());
    },
  });
  feld.focus();
}
