import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ausAlterApp, ausTagebuch, FARBEN, freieFarbe, GRAU, nachVorhaben, PLAN_ID, planFuerMorgen, planungsGruppen, planungsMontag, saeubere, ueberblick } from '../app/regeln.js';
import { fristText, istTag, montagVon, plusTage, spanne, tageBis } from '../app/tage.js';

process.env.TZ = 'Europe/Berlin';
let nr = 0;
const a = (text, mehr = {}) => saeubere({ id: `a${++nr}`, art: 'aufgabe', text, angelegt: new Date(1.8e12 + nr * 1000).toISOString(), ...mehr });
const v = (id, name, farbe = 0) => saeubere({ id, art: 'vorhaben', name, farbe, angelegt: new Date(1.8e12 + ++nr * 1000).toISOString() });
const plan = (zuletzt) => saeubere({ id: PLAN_ID, art: 'plan', zuletzt });
const MITTWOCH = new Date('2027-01-06T10:00:00+01:00');

test('Tage, auch über Jahreswechsel und Zeitumstellung', () => {
  assert.equal(plusTage('2026-12-31', 1), '2027-01-01');
  assert.equal(plusTage('2027-03-27', 2), '2027-03-29');
  assert.equal(tageBis('2027-03-27', '2027-03-29'), 2);
  assert.equal(montagVon('2027-01-10'), '2027-01-04');
  assert.equal(istTag('2027-02-30'), false);
  assert.equal(spanne('2027-01-04'), '4. bis 10. Januar');
  assert.equal(spanne('2026-12-28'), '28. Dezember bis 3. Januar');
});
test('Fristen stehen sachlich da', () => {
  assert.equal(fristText('2027-01-06', '2027-01-06'), 'bis heute');
  assert.equal(fristText('2027-01-07', '2027-01-06'), 'bis morgen');
  assert.equal(fristText('2027-01-12', '2027-01-06'), 'bis Di, 12. Jan.');
  assert.equal(fristText('2027-01-02', '2027-01-06'), 'war bis Sa, 2. Jan.');
  assert.equal(fristText('2028-01-12', '2027-01-06'), 'bis Mi, 12. Jan. 2028');
});
test('Pflicht ist allein der Text, Unbrauchbares wird abgewiesen', () => {
  const x = a('  Reifen   wechseln ');
  assert.equal(x.text, 'Reifen wechseln');
  assert.deepEqual([x.vorhaben, x.frist, x.schnell, x.notiz, x.woche, x.erledigt], [null, null, false, '', false, null]);
  assert.equal(saeubere({ id: '1', art: 'aufgabe', text: '  ' }), null);
  assert.equal(saeubere({ id: '1', art: 'sonstwas' }), null);
  assert.equal(saeubere(null), null);
  assert.equal(a('x', { frist: '2027-13-01' }).frist, null);
});
test('Überblick: jede offene Aufgabe steht genau einmal da', () => {
  const alle = [v('v1', 'Fahrrad'), a('Woche', { woche: true }), a('Frist nah', { frist: '2027-01-12' }), a('Frist in acht Tagen', { frist: '2027-01-14' }), a('Frist fern', { frist: '2027-06-01', vorhaben: 'v1' }), a('Frist verstrichen', { frist: '2026-12-01' }),
    a('Lose'), a('Vorhaben fehlt', { vorhaben: 'gibt es nicht' }), a('Gelöscht', { weg: '2027-01-01T00:00:00Z' }), a('Diese Woche fertig', { woche: true, erledigt: '2027-01-05T10:00:00Z' }), a('Lange fertig', { woche: true, erledigt: '2026-12-20T10:00:00Z' })];
  const u = ueberblick(alle, MITTWOCH);
  assert.deepEqual(u.woche.map((x) => x.text), ['Woche']);
  assert.deepEqual(u.inSicht.map((x) => x.text), ['Frist verstrichen', 'Frist nah']);
  assert.deepEqual(u.fertig.map((x) => x.text), ['Diese Woche fertig']);
  assert.deepEqual(u.felder.map((f) => [f.vorhaben?.name ?? null, f.aufgaben.map((x) => x.text)]), [[null, ['Frist in acht Tagen', 'Lose', 'Vorhaben fehlt']], ['Fahrrad', ['Frist fern']]]);
  const gezeigt = [...u.woche, ...u.inSicht, ...u.felder.flatMap((f) => f.aufgaben)];
  assert.equal(gezeigt.length, u.offen);
  assert.equal(new Set(gezeigt).size, u.offen);
});
test('Nach langer Pause bleibt die Auswahl stehen, ohne Mahnung', () => {
  const u = ueberblick([a('Alt gewählt', { woche: true }), plan('2027-01-03T20:00:00Z')], new Date('2027-02-10T10:00:00+01:00'));
  assert.deepEqual(u.woche.map((x) => x.text), ['Alt gewählt']);
});
test('Planen: jede offene Aufgabe genau einmal, sonntags für die nächste Woche', () => {
  const alle = [v('v1', 'Fahrrad'), a('Gewählt', { woche: true, frist: '2027-01-08' }), a('Mit Frist', { frist: '2027-05-01' }), a('Im Vorhaben', { vorhaben: 'v1' }), a('Lose')];
  const g = planungsGruppen(alle);
  assert.deepEqual(g.map((x) => x.titel), ['Schon ausgewählt', 'Mit Frist', 'Ohne Vorhaben', 'Fahrrad']);
  assert.equal(g.flatMap((x) => x.aufgaben).length, 4);
  const sonntag = new Date('2027-01-10T21:00:00+01:00');
  assert.equal(planungsMontag(sonntag), '2027-01-11');
  assert.equal(planungsMontag(new Date('2027-01-10T09:00:00+01:00')), '2027-01-04');
  assert.equal(planungsMontag(MITTWOCH), '2027-01-04');
  assert.equal(planFuerMorgen([plan('2027-01-10T20:05:00Z')], sonntag), true);
  assert.equal(planFuerMorgen([plan('2027-01-03T20:05:00Z')], sonntag), false);
});
test('Nach der Planung am Sonntag ist das Geschaffte der alten Woche weg', () => {
  const alle = [a('Fertig', { woche: true, erledigt: '2027-01-08T10:00:00Z' }), plan('2027-01-10T20:05:00Z')];
  assert.equal(ueberblick(alle, new Date('2027-01-10T21:30:00+01:00')).fertig.length, 0);
});
test('Weiße Schrift ist auf jeder Farbe lesbar, und jede Farbe auf Weiß', () => {
  const hell = (hex) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  for (const f of [...FARBEN, GRAU]) assert.ok(1.05 / (hell(f) + 0.05) >= 4.5, f);
});
test('Neue Vorhaben bekommen eine freie Farbe', () => {
  assert.equal(freieFarbe([]), 0);
  assert.equal(freieFarbe([v('x', 'X', 0), v('y', 'Y', 1)]), 2);
  assert.equal(nachVorhaben([a('L')], [])[0].vorhaben, null);
});
test('Offene Aufgaben der alten App kommen mit, Erledigtes nicht', () => {
  const neu = ausAlterApp({ aufgaben: [
    { id: '1', text: 'Kleine Sache', art: 'klein', erledigt: null },
    { id: '2', text: 'Große Sache', art: 'gross', bis: '2027-02-01', gewaehlt: true, schritt: 'Anrufen', wann: 'Samstag, Küche', schritte: [{ text: 'Maß genommen' }] },
    { id: '3', text: 'Schon fertig', art: 'klein', erledigt: '2026-12-29' }, { id: '4', text: 'Neu', art: null }, null] });
  assert.deepEqual(neu.map((x) => [x.text, x.schnell, x.woche, x.frist, x.quelle]), [['Kleine Sache', true, false, null, 'alt'], ['Große Sache', false, true, '2027-02-01', 'alt'], ['Neu', false, false, null, 'alt']]);
  assert.equal(neu[1].notiz, 'Geschafft: Maß genommen\nNächster Schritt: Anrufen\nWann und wo: Samstag, Küche');
  assert.deepEqual(ausAlterApp(null), []);
  const [w] = ausAlterApp({ ziele: [{ id: 'z', text: 'Fitter werden' }], aufgaben: [{ id: '5', text: 'Matten waschen', art: 'klein', wieder: 'monat', ruhtBis: '2027-02-01', ziel: 'z' }] }, MITTWOCH);
  assert.equal(w.notiz, 'Kam bisher wieder: jeden Monat\nZiel: Fitter werden\nNicht vor dem Mo, 1. Feb.');
});
test('Aus dem Tagebuch entsteht jeder frühere Stand wieder', () => {
  const z = (zeit, eintrag, nachher) => ({ zeit, eintrag, daten: { nachher } });
  const zeilen = [z('2027-01-01T10:00:00Z', 'x', { art: 'aufgabe', text: 'Alt', angelegt: '2027-01-01T10:00:00Z' }), z('2027-01-03T10:00:00Z', 'x', { erledigt: '2027-01-03T10:00:00Z' }), z('2027-01-02T10:00:00Z', 'x', { text: 'Neu' }), { zeit: '2027-01-02T11:00:00Z', daten: {} }];
  assert.deepEqual(ausTagebuch(zeilen, Date.parse('2027-01-02T12:00:00Z')).map((x) => [x.text, x.erledigt]), [['Neu', null]]);
  assert.equal(ausTagebuch(zeilen)[0].erledigt, '2027-01-03T10:00:00Z');
});
