// Eintragen: Text und fertig. Alles andere ist freiwillig und geht auch später.
import { chip, entwurf, farbeVon, fenster, h, kopf, schalte } from './bau.js';
import { TEXT_LAENGE, vorhabenListe } from './regeln.js';
import { melde, seitOeffnen } from './tagebuch.js';
import { alle, legeAn, neuesVorhaben, sichere } from './vorrat.js';

/** Auswahl eines Vorhabens, auch für die Aufgabe selbst. Knöpfe und Felder bleiben stehen, damit kein Tipp ins Leere geht. */
export function vorhabenWahl(gewaehlt, waehle) {
  const knoepfe = new Map();
  const zeige = (id) => { gewaehlt = id; for (const [k, b] of knoepfe) schalte(b, k === id); };
  const setze = (id) => { zeige(id); waehle(id); };
  const neu = h('input', { type: 'text', class: 'neues-vorhaben', placeholder: 'Neues Vorhaben', 'aria-label': 'Neues Vorhaben', maxlength: 60, enterkeyhint: 'done', autocomplete: 'off' });
  const box = h('div', { class: 'chips', role: 'group', 'aria-label': 'Vorhaben' }, neu);
  const dazu = (v) => {
    const b = chip(v.name, v.id === gewaehlt, () => setze(v.id === gewaehlt ? null : v.id), { farbe: farbeVon(v), t: 'waehle-vorhaben' });
    knoepfe.set(v.id, b);
    neu.before(b);
  };
  vorhabenListe(alle()).forEach(dazu);
  const uebernimm = () => {
    if (!neu.value.trim()) return;
    const v = neuesVorhaben(neu.value, 'wahl');
    neu.value = '';
    setze(v.id);
    // Wer nach dem Tippen gleich etwas anderes antippt, löst das hier aus. Der neue Knopf darf ihm das Ziel nicht verschieben.
    const zeigeNeuen = () => {
      if (document.querySelector('button:active')) return setTimeout(zeigeNeuen, 100); // hält noch einen Knopf gedrückt
      if (!knoepfe.has(v.id)) dazu(v);
      zeige(gewaehlt);
    };
    setTimeout(zeigeNeuen, 300);
  };
  neu.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); uebernimm(); } });
  neu.addEventListener('change', uebernimm);
  return box;
}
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
  const w = { vorhaben: null, frist: null, schnell: false, woche: false };
  let gespeichert = 0, erstesZeichen = null, id = crypto.randomUUID();
  const feld = h('input', { type: 'text', class: 'text-neu', placeholder: 'Was ist zu tun?', 'aria-label': 'Neue Aufgabe', enterkeyhint: 'done', autocomplete: 'off', autocapitalize: 'sentences' });
  const zuletzt = h('p', { class: 'zuletzt', role: 'status' });
  const schalter = (text, name) => { const c = chip(text, false, () => { w[name] = !w[name]; schalte(c, w[name]); }, { t: `waehle-${name}` }); return c; };
  const woche = schalter('Diese Woche', 'woche'), schnell = schalter('Geht schnell', 'schnell');
  const frist = fristWahl(null, (f) => { w.frist = f; });
  // Zu langer Text wird nicht abgeschnitten, sondern steht ganz in der Notiz.
  const alsAufgabe = () => ({ id, text: feld.value.trim(), notiz: feld.value.trim().length > TEXT_LAENGE ? feld.value.trim() : '', ...w });
  const speichere = () => {
    if (!feld.value.trim()) return true;
    const a = legeAn(alsAufgabe(), 'eintragen');
    melde('eintrag', {
      dauer_ms: Date.now() - (gespeichert ? erstesZeichen ?? Date.now() : anfang), seit_oeffnen_ms: gespeichert ? null : seit + (Date.now() - anfang), nummer: gespeichert + 1,
      woerter: a.text.split(' ').length, angaben: Object.keys(w).filter((k) => w[k]),
    }, a.id);
    gespeichert++;
    feld.value = '';
    erstesZeichen = null;
    id = crypto.randomUUID();
    const geklappt = sichere();
    geklappt.then((ok) => {
      zuletzt.textContent = ok ? `Eingetragen: ${a.text}` : `Noch nicht gespeichert: ${a.text}`;
      if (ok && feld.isConnected) angefangen.halteFest();
    });
    Object.assign(w, { frist: null, schnell: false, woche: false }); // das Vorhaben bleibt, falls gleich mehr dazu kommt
    schalte(woche, false);
    schalte(schnell, false);
    frist.setze(null);
    feld.focus();
    return geklappt;
  };
  feld.addEventListener('input', () => { erstesZeichen ??= Date.now(); });
  const angefangen = entwurf(feld, () => (feld.value.trim() ? { art: 'aufgabe', ...alsAufgabe() } : null));
  fenster('eintragen', 'Neue Aufgabe', (schliesse) => [
    kopf('Neue Aufgabe', schliesse),
    h('form', { onsubmit: (e) => { e.preventDefault(); speichere(); } }, feld, h('button', { class: 'gross', t: 'eintragen' }, 'Eintragen')),
    zuletzt, h('div', { class: 'angaben' }, vorhabenWahl(null, (v) => { w.vorhaben = v; }), h('div', { class: 'chips' }, woche, schnell), frist),
  ], {
    beimSchliessen: () => {
      // Angefangener Text geht nicht verloren: Wer „Fertig“ tippt, meint fertig.
      if (!feld.value.trim() && !gespeichert) melde('eintrag_abgebrochen', { dauer_ms: Date.now() - anfang, hatte_text: Boolean(erstesZeichen) });
      angefangen.beende(speichere());
    },
  });
  feld.focus();
}
