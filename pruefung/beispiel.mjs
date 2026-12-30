// Erfundene Beispielaufgaben, darunter lange Titel. Bezogen auf Mittwoch, 6. Januar 2027.
const V = ['Balkon', 'Fahrrad', 'Umzug von Tante Erna', 'Spanischkurs', 'Werkstattregal', 'Nachbarschaftsfest'];
const T = [
  // Text, Vorhaben, Frist, schnell, Woche, Notiz
  ['Umzugswagen reservieren', 2, '2027-01-08', 0, 1, 'Angebot ist da, Zusage fehlt. Erna wartet.'],
  ['Kette ölen', 1, null, 1, 1, ''],
  ['Lektion 4 wiederholen', 3, null, 0, 1, ''],
  ['Bretter zuschneiden lassen', 4, null, 0, 1, ''],
  ['Paket zurückschicken', null, '2027-01-12', 1, 0, ''],
  ['Stromzähler ablesen und dem Vermieter melden', null, '2027-01-15', 1, 0, ''],
  ['Kisten beschriften', 2, null, 0, 0, ''],
  ['Nachsendeauftrag stellen', 2, '2027-02-20', 1, 0, ''],
  ['Lampen abbauen', 2, null, 0, 0, ''],
  ['Kellerabteil ausmessen', 2, null, 1, 0, ''],
  ['Alte Möbel zum Wertstoffhof bringen, vorher Öffnungszeiten und erlaubte Mengen nachsehen', 2, null, 0, 0, 'Sofa ist weg, Schrank fehlt noch.'],
  ['Kräuterkasten bepflanzen', 0, null, 0, 0, ''],
  ['Lichterkette abnehmen', 0, null, 1, 0, ''],
  ['Sichtschutz aussuchen', 0, null, 0, 0, ''],
  ['Bremsbeläge bestellen', 1, null, 1, 0, ''],
  ['Rücklicht prüfen', 1, null, 1, 0, ''],
  ['Wintercheck beim Fahrradladen vereinbaren', 1, '2027-02-26', 0, 0, ''],
  ['Vokabelkarten drucken', 3, null, 1, 0, ''],
  ['Prüfungstermin anmelden', 3, '2027-03-01', 0, 0, ''],
  ['Podcast für unterwegs suchen', 3, null, 0, 0, ''],
  ['Winkel und Schrauben kaufen', 4, null, 1, 0, ''],
  ['Wand auf Leitungen prüfen', 4, null, 0, 0, ''],
  ['Rückwand streichen', 4, null, 0, 0, ''],
  ['Einladung entwerfen', 5, null, 0, 0, ''],
  ['Bänke beim Verein ausleihen', 5, null, 0, 0, ''],
  ['Haftpflichtversicherungsunterlagen sortieren', null, null, 0, 0, ''],
  ['Regenjacke imprägnieren', null, null, 1, 0, ''],
  ['Foto für den Ausweis machen', null, null, 0, 0, ''],
  ['Bibliotheksbücher verlängern', null, null, 1, 0, ''],
  ['Rezept für Linsensuppe aufschreiben', null, null, 1, 0, ''],
];
const id = (art, i) => `${art}0000000-0000-4000-8000-${String(i).padStart(12, '0')}`;
export const VORHABEN = V.map((name, i) => ({ id: id('b', i), art: 'vorhaben', name, farbe: i, angelegt: `2027-01-01T10:${String(i).padStart(2, '0')}:00.000Z`, weg: null }));
export const AUFGABEN = T.map(([text, v, frist, schnell, woche, notiz], i) => ({
  id: id('a', i), art: 'aufgabe', text, vorhaben: v === null ? null : id('b', v), frist, schnell: Boolean(schnell), notiz, woche: Boolean(woche), erledigt: null, quelle: 'selbst', angelegt: `2027-01-02T10:${String(i).padStart(2, '0')}:00.000Z`, weg: null,
}));
