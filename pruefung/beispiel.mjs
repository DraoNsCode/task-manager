// Erfundene Beispielaufgaben, darunter lange Titel. Bezogen auf Mittwoch, 6. Januar 2027.
import { BOARD_ID } from '../app/regeln.js';

const T = [
  // Text, Ort auf dem Board, Frist, Notiz, Lesestoff
  ['Umzugswagen reservieren', 'umzug', '2027-01-08', 'Angebot ist da, Zusage fehlt. Erna wartet.'],
  ['Kette ölen', 'fahrrad'],
  ['Lektion 4 wiederholen', 'kurs'],
  ['Bretter zuschneiden lassen', 'werkstatt'],
  ['Paket zurückschicken', 'post', '2027-01-12'],
  ['Stromzähler ablesen und dem Vermieter melden', 'post', '2027-01-15'],
  ['Kisten beschriften', 'umzug'],
  ['Alte Möbel zum Wertstoffhof bringen, vorher Öffnungszeiten und erlaubte Mengen nachsehen', 'umzug', null, 'Sofa ist weg, Schrank fehlt noch.'],
  ['Rücklicht prüfen', 'fahrrad'],
  ['Wintercheck beim Fahrradladen vereinbaren', 'fahrrad', '2027-02-26'],
  ['Einführung in die Sternkunde', 'kurs', '2027-01-26', '', { einheit: 'Seite', von: 1, bis: 80, stand: 20 }],
  ['Haftpflichtversicherungsunterlagen sortieren', 'post'],
];
const kurz = (i) => `a${String(i).padStart(7, '0')}`;
export const AUFGABEN = T.map(([text,, frist = null, notiz = '', lesen = null], i) => ({
  id: `${kurz(i)}-0000-4000-8000-000000000000`, art: 'aufgabe', text, frist, notiz, lesen, erledigt: null, quelle: 'selbst', angelegt: `2027-01-02T10:${String(i).padStart(2, '0')}:00.000Z`, weg: null,
}));

/** Ein schlichtes Board: Gruppen nach plan.platz, ein Knopf zum Umschalten, Lesestoff mit „weiter“ */
const CODE = `
const gruppen = new Map();
for (const a of d.aufgaben) { const g = a.platz ?? 'Ohne Platz'; gruppen.set(g, [...(gruppen.get(g) ?? []), a]); }
el.append(hilfe.h('h1', null, d.plan.titel), hilfe.h('button', { class: 'dreh', onclick: () => { hilfe.zustand.um = !hilfe.zustand.um; hilfe.tipp('drehen'); hilfe.nochmal(); } }, hilfe.zustand.um ? 'Z bis A' : 'A bis Z'));
const namen = [...gruppen.keys()].sort();
for (const g of hilfe.zustand.um ? namen.reverse() : namen) el.append(hilfe.h('section', null, hilfe.h('h2', null, g), gruppen.get(g).map((a) => hilfe.h('div', { class: 'zeile' }, hilfe.haken(a),
  hilfe.text(a, a.fristText && hilfe.h('small', null, a.fristText), a.lesen && hilfe.h('small', null, a.lesen.text), a.notiz && hilfe.h('small', null, a.notiz)),
  a.lesen && hilfe.h('button', { class: 'weiter', onclick: () => hilfe.lies(a, a.lesen.stand + 10) }, '+10')))));
`;
const STIL = 'section { background: #fff; border-radius: 16px; padding: 8px 12px; margin-top: 10px; } .zeile { display: flex; } small { display: block; font-size: 14px; } h1 { font-size: 24px; } .dreh, .weiter { min-width: 60px; height: 44px; }';
export const board = (mehr = {}) => ({
  id: BOARD_ID, art: 'board', nr: 1, name: 'Gruppen', code: CODE, stil: STIL, angelegt: '2027-01-02T09:00:00.000Z', weg: null,
  plan: { titel: 'Meine Gruppen', platz: Object.fromEntries(T.map(([, ort], i) => [kurz(i), ort])) }, ...mehr,
});
