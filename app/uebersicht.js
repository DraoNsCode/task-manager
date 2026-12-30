// Der Überblick: oben die Woche und nahe Fristen, darunter alles andere Offene nach Vorhaben.
import { sicherungsHinweis } from './abgleich.js';
import { oeffneAufgabe } from './aufgabe.js';
import { farbeVon, h, kasten, sageKurz } from './bau.js';
import { oeffneEintragen } from './eintragen.js';
import { oeffneMehr, oeffneSicherung, oeffneVorhaben } from './mehr.js';
import { oeffnePlanen } from './planen.js';
import { planFuerMorgen, ueberblick } from './regeln.js';
import { fristText, kurzerTag, tagVon } from './tage.js';
import { alle, aendere, lage, sichere, vorhabenVon } from './vorrat.js';

const wurzel = document.getElementById('app');
const reihen = new Map(); // Name der Liste -> Nummern, wie sie zuletzt dastanden
const eben = new Set(); // in diesem Besuch abgehakt, bleibt solange an seinem Platz

/** Beim Abhaken bleibt die Reihenfolge stehen, damit nichts unter dem Finger wegspringt. */
function stabil(name, liste) {
  const vorher = reihen.get(name);
  if (vorher && liste.every((a) => vorher.includes(a.id))) liste = [...liste].sort((a, b) => vorher.indexOf(a.id) - vorher.indexOf(b.id));
  reihen.set(name, liste.map((a) => a.id));
  return liste;
}
export const ordneNeu = () => { reihen.clear(); eben.clear(); };

/** Die kleine Zeile unter einer Aufgabe. Es steht nur da, was angegeben wurde. */
export function zusatz(a, mitVorhaben = true) {
  const v = vorhabenVon(a);
  const teile = [
    a.frist && h('span', { class: 'frist' }, fristText(a.frist, tagVon())),
    mitVorhaben && v && h('b', { farbe: farbeVon(v) }, v.name),
    a.schnell && h('span', null, 'geht schnell'),
  ].filter(Boolean);
  return [teile.length > 0 && h('small', { class: 'zusatz' }, teile), a.notiz && h('small', { class: 'notiz' }, a.notiz)];
}

export function hakeAb(a, wo) {
  const an = !a.erledigt;
  if (an) eben.add(a.id);
  const zurueck = aendere(a.id, { erledigt: an ? new Date().toISOString() : null }, wo);
  if (an) sageKurz('Erledigt.', zurueck);
}
const wochenZeile = (a) => h('li', { class: a.erledigt ? 'fertig' : '', farbe: farbeVon(vorhabenVon(a)) },
  kasten(a, Boolean(a.erledigt), () => hakeAb(a, 'woche')),
  h('button', { class: 'aufgabe', t: 'aufgabe-woche', 'data-i': `a${a.id}`, onclick: () => oeffneAufgabe(a.id) }, h('span', null, a.text), a.erledigt ? null : zusatz(a)));

const feld = ({ vorhaben: v, aufgaben }) => h('section', { class: 'feld', farbe: farbeVon(v), ort: 'feld' },
  h('h2', null, v ? h('button', { t: 'vorhaben', onclick: () => oeffneVorhaben(v.id) }, v.name) : 'Ohne Vorhaben'),
  h('ul', null, aufgaben.map((a) => h('li', null, h('button', { class: 'aufgabe', t: 'aufgabe-feld', 'data-i': `a${a.id}`, onclick: () => oeffneAufgabe(a.id) }, h('span', null, a.text), zusatz(a, false))))));

/** Verteilt die Felder auf Spalten, jedes in die gerade kürzeste. Die Reihenfolge der Vorhaben bleibt dabei erkennbar. */
function tafel(felder) {
  const spalten = Array.from({ length: innerWidth >= 1000 ? 3 : innerWidth >= 340 ? 2 : 1 }, () => ({ hoehe: 0, felder: [] }));
  const proZeile = Math.max(12, Math.min(innerWidth, 1040) / spalten.length / 8.6);
  for (const f of felder) {
    const s = spalten.reduce((a, b) => (b.hoehe < a.hoehe ? b : a));
    s.felder.push(feld(f));
    s.hoehe += 3 + f.aufgaben.reduce((n, a) => n + 1 + Math.ceil(a.text.length / proZeile) + (a.frist || a.schnell || a.notiz ? 0.9 : 0), 0);
  }
  return h('div', { class: 'tafel' }, spalten.map((s) => h('div', null, s.felder)));
}

export function zeichne() {
  const jetzt = new Date();
  if (!lage.geladen) {
    wurzel.replaceChildren(h('main', { class: 'stoerung' }, h('h1', null, 'Deine Aufgaben lassen sich gerade nicht öffnen.'),
      h('p', null, 'Schließ die App ganz und öffne sie neu.'), h('button', { class: 'gross', t: 'neu-laden', onclick: () => location.reload() }, 'Noch einmal versuchen')));
    return;
  }
  const u = ueberblick(alle(), jetzt);
  const woche = stabil('woche', [...u.woche, ...u.fertig]);
  const inSicht = stabil('frist', [...u.inSicht, ...alle().filter((a) => eben.has(a.id) && a.erledigt && !a.woche && !a.weg)]);
  const hinweis = sicherungsHinweis();
  wurzel.replaceChildren(
    h('main', { ort: 'ueberblick' },
      h('header', { class: 'oben' }, h('h1', null, planFuerMorgen(alle(), jetzt) ? 'Nächste Woche' : 'Diese Woche'),
        h('button', { class: 'datum', t: 'mehr', onclick: oeffneMehr, 'aria-label': `${kurzerTag(tagVon(jetzt))}, mehr` }, kurzerTag(tagVon(jetzt)), h('i', { 'aria-hidden': 'true' }, '•••'))),
      lage.gestoert && h('button', { class: 'hinweis dringend', t: 'noch-mal-speichern', onclick: async () => { if (!(await sichere())) sageKurz('Es klappt noch nicht. Lass die App offen, sie versucht es weiter.'); } }, 'Die letzte Änderung ist noch nicht gespeichert. Noch einmal versuchen'),
      h('section', { class: 'woche', ort: 'woche' },
        inSicht.length > 0 && [h('h2', null, 'Nicht ausgewählt, aber bald fällig'), h('ul', { class: 'fristen' }, inSicht.map(wochenZeile)), h('h2', null, 'Ausgewählt')],
        !woche.length && h('p', { class: 'leer' }, u.offen ? 'Für diese Woche ist noch nichts ausgewählt.' : alle().some((a) => a.art === 'aufgabe') ? 'Es ist nichts offen.' : 'Hier steht noch nichts. Trag unten deine erste Aufgabe ein.'),
        h('ul', { class: 'auswahl' }, woche.map(wochenZeile))),
      tafel(u.felder),
      hinweis && h('button', { class: 'hinweis', t: 'sicherung-hinweis', onclick: oeffneSicherung }, hinweis)),
    h('footer', { class: 'unten' }, h('div', null,
      h('button', { class: 'neu', t: 'neu', onclick: () => oeffneEintragen() }, 'Neue Aufgabe'),
      h('button', { class: 'planen', t: 'planen', onclick: () => oeffnePlanen('knopf') }, 'Planen'))));
}
/** Zeichnet neu, ohne dass die Seite springt oder die Tastatur ihren Platz verliert */
export function zeichneNach() {
  const y = scrollY, i = document.activeElement?.dataset.i;
  zeichne();
  if (i) wurzel.querySelector(`[data-i="${i}"]`)?.focus({ preventScroll: true });
  scrollTo(0, y);
}
