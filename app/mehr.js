// Alles, was man selten braucht: Notiz an Claude, Erledigtes, Sicherung.
import { gleicheAb, neuerCode, sicherungsStand, verbinde } from './abgleich.js';
import { entwurf, fenster, h, kopf, sageKurz } from './bau.js';
import { sichtbar } from './board.js';
import { FASSUNG } from './fassung.js';
import { kurzerTag, tagVon } from './tage.js';
import { lage } from './tagebuch.js';
import { aendere, alle, merkeNotiz } from './vorrat.js';

const eintrag = (titel, unter, t, onclick) => h('button', { class: 'menue', t, onclick }, h('span', null, titel), unter && h('small', null, unter));

export function oeffneMehr() {
  const von = lage.bildschirm, sicherung = h('div'), board = sichtbar();
  const f = fenster('mehr', 'Mehr', (schliesse) => [kopf('Mehr', schliesse),
    eintrag('Notiz an Claude', 'Was stört, was fehlt, was gut ist', 'notiz-an-claude', () => { schliesse(); oeffneNotiz(von); }),
    eintrag('Erledigt und gelöscht', 'Nachsehen und zurückholen', 'archiv', () => { schliesse(); oeffneArchiv(); }),
    sicherung, h('p', { class: 'fassung' }, `${board ? `Board ${board.nr}: ${board.name}. ` : ''}Fassung ${FASSUNG}`)]);
  sicherung.replaceChildren(eintrag('Sicherung', sicherungsStand().text, 'sicherung', () => { f.schliesse(); oeffneSicherung(); }));
}

function oeffneNotiz(bildschirm) {
  const feld = h('textarea', { class: 'notizfeld', rows: 5, 'aria-label': 'Notiz an Claude', placeholder: 'Ein Satz genügt' });
  const id = crypto.randomUUID(), notiz = () => (feld.value.trim() ? { art: 'notiz', id, text: feld.value.trim(), bei: bildschirm } : null);
  const angefangen = entwurf(feld, notiz);
  fenster('notiz', 'Notiz an Claude', (schliesse) => [kopf('Notiz an Claude', schliesse, 'Schließen'), feld,
    h('button', { class: 'gross', t: 'notiz-merken', onclick: () => { if (feld.value.trim()) schliesse(); } }, 'Merken'),
    h('p', { class: 'leise' }, 'Die Notiz bleibt bei deinen Nutzungsdaten. Claude liest sie, wenn du ihn auswerten lässt.')],
  {
    beimSchliessen: () => {
      if (!notiz()) return angefangen.beende();
      const geklappt = merkeNotiz(notiz());
      angefangen.beende(geklappt);
      geklappt.then((ok) => sageKurz(ok ? 'Gemerkt.' : 'Die Notiz ist noch nicht gespeichert.'));
    },
  });
  feld.focus();
}

function oeffneArchiv() {
  const liste = () => alle().filter((a) => a.art === 'aufgabe' && (a.erledigt || a.weg)).sort((a, b) => (b.weg ?? b.erledigt).localeCompare(a.weg ?? a.erledigt));
  fenster('archiv', 'Erledigt und gelöscht', (schliesse, neu) => {
    const l = liste();
    return [kopf('Erledigt und gelöscht', schliesse), l.length ? null : h('p', { class: 'leer' }, 'Noch nichts.'),
      h('ul', { class: 'archiv' }, l.slice(0, 200).map((a) => h('li', null, h('div', null, h('span', null, a.text), h('small', null, `${a.weg ? 'gelöscht' : 'erledigt'} am ${kurzerTag(tagVon(new Date(a.weg ?? a.erledigt)))}`)),
        h('button', { class: 'text', t: 'zurueckholen', 'aria-label': `${a.text} zurückholen`, onclick: () => { aendere(a.id, a.weg ? { weg: null } : { erledigt: null }, 'archiv'); neu(); } }, 'Zurückholen'))))];
  });
}

export function oeffneSicherung() {
  const stand = h('p', { role: 'status' }), mitte = h('div', { class: 'angaben' });
  const zeichne = async () => {
    const s = sicherungsStand();
    stand.textContent = s.text;
    if (s.verbunden) {
      const code = h('p', { class: 'code', role: 'status' });
      mitte.replaceChildren(
        h('button', { class: 'gross', t: 'jetzt-sichern', onclick: async () => { stand.textContent = 'Sichert …'; await gleicheAb(); zeichne(); } }, 'Jetzt sichern'),
        h('button', { class: 'gross zweite', t: 'geraet-dazu', onclick: async () => { try { code.textContent = `Code: ${await neuerCode()}. Er gilt 15 Minuten.`; } catch (e) { code.textContent = e.message; } } }, 'Weiteres Gerät verbinden'), code);
    } else {
      const feld = h('input', { type: 'text', class: 'text-neu', placeholder: 'Code', 'aria-label': 'Code', autocomplete: 'off', autocapitalize: 'characters', maxlength: 12 });
      mitte.replaceChildren(h('p', { class: 'leise' }, 'Deine Aufgaben liegen bisher nur auf diesem Gerät. Mit einem Code verbindest du es mit deiner Datenbank.'),
        h('form', { onsubmit: async (e) => { e.preventDefault(); try { await verbinde(feld.value); zeichne(); } catch (f) { stand.textContent = f.message; } } }, feld, h('button', { class: 'gross', t: 'verbinden' }, 'Verbinden')));
    }
  };
  fenster('sicherung', 'Sicherung', (schliesse) => [kopf('Sicherung', schliesse), stand, mitte]);
  zeichne();
}
