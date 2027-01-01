import assert from 'node:assert/strict';
import { test } from 'node:test';
import { alsLesen, ausTagebuch, BOARD_ID, fuerBoard, leseText, offene, saeubere } from '../app/regeln.js';
import { fristText, istTag, tageBis } from '../app/tage.js';

process.env.TZ = 'Europe/Berlin';
let nr = 0;
const a = (text, mehr = {}) => saeubere({ id: `a${String(++nr).padStart(7, '0')}-0000-4000-8000-000000000000`, art: 'aufgabe', text, angelegt: new Date(1.8e12 + nr * 1000).toISOString(), ...mehr });
const MITTWOCH = new Date('2027-01-06T10:00:00+01:00');

test('Tage, auch über Jahreswechsel und Zeitumstellung', () => {
  assert.equal(tageBis('2026-12-31', '2027-01-01'), 1);
  assert.equal(tageBis('2027-03-27', '2027-03-29'), 2);
  assert.equal(istTag('2027-02-30'), false);
});
test('Fristen stehen sachlich da', () => {
  assert.equal(fristText('2027-01-06', '2027-01-06'), 'bis heute');
  assert.equal(fristText('2027-01-07', '2027-01-06'), 'bis morgen');
  assert.equal(fristText('2027-01-12', '2027-01-06'), 'bis Di, 12. Jan.');
  assert.equal(fristText('2027-01-02', '2027-01-06'), 'war bis Sa, 2. Jan.');
  assert.equal(fristText('2028-01-12', '2027-01-06'), 'bis Mi, 12. Jan. 2028');
});
test('Pflicht ist allein der Text, Unbrauchbares wird abgewiesen', () => {
  const x = a('  Reifen   wechseln ', { vorhaben: 'x', schnell: true, woche: true });
  assert.deepEqual([x.text, x.frist, x.notiz, x.lesen, x.erledigt], ['Reifen wechseln', null, '', null, null]);
  assert.ok(!('vorhaben' in x || 'schnell' in x || 'woche' in x), 'Angaben der vorigen Fassung fallen weg');
  for (const r of [{ id: '1', art: 'aufgabe', text: '  ' }, { id: '1', art: 'sonstwas' }, { id: '1', art: 'board', code: ' ' }, null]) assert.equal(saeubere(r), null);
  assert.equal(a('x', { frist: '2027-13-01' }).frist, null);
  assert.deepEqual(saeubere({ id: BOARD_ID, art: 'board', nr: 3, name: 'N', code: 'x', plan: [] }).plan, {});
});
test('Lesestoff bleibt in seinen Grenzen und sagt, wie viel am Tag ansteht', () => {
  const l = (mehr) => alsLesen({ einheit: 'Seite', von: 1, bis: 80, ...mehr });
  assert.equal(l().stand, 0);
  assert.equal(l({ stand: 999 }).stand, 80);
  assert.equal(l({ von: 11, stand: -4 }).stand, 10);
  for (const s of [{ einheit: 'Meter', von: 1, bis: 2 }, { einheit: 'Seite', von: 5, bis: 2 }, { einheit: 'Seite', von: 1 }, null]) assert.equal(alsLesen(s), null);
  assert.equal(leseText(l(), null, '2027-01-06'), '80 Seiten');
  assert.equal(leseText(l({ stand: 20 }), '2027-01-26', '2027-01-06'), 'bis Seite 20 gelesen, noch 60, etwa 3 am Tag');
  assert.equal(leseText(l({ stand: 80 }), '2027-01-26', '2027-01-06'), 'alles gelesen');
  assert.equal(leseText(l({ stand: 20 }), '2027-01-02', '2027-01-06'), 'bis Seite 20 gelesen, noch 60', 'verstrichen: keine Rechnung');
  assert.equal(leseText({ einheit: 'Kapitel', von: 1, bis: 5, stand: 0 }, '2027-01-26', '2027-01-06'), '5 Kapitel in 20 Tagen');
});
test('Das Board bekommt jede offene Aufgabe genau einmal, mit ihren Werten aus dem Plan', () => {
  const alle = [a('Ohne Frist'), a('Später', { frist: '2027-03-01' }), a('Bald', { frist: '2027-01-08' }), a('Gelöscht', { weg: '2027-01-01T00:00:00Z' }), a('Fertig', { erledigt: '2027-01-05T10:00:00Z' }), a('Lange fertig', { erledigt: '2026-11-05T10:00:00Z' }),
    saeubere({ id: BOARD_ID, art: 'board', nr: 1, code: 'x' })];
  const kurz = alle[0].id.slice(0, 8);
  const d = fuerBoard(alle, { platz: { [kurz]: 'bad' }, zeit: { [kurz]: 'kurz' }, titel: 'T', orte: ['x'] }, MITTWOCH);
  assert.deepEqual(d.aufgaben.map((x) => x.text), ['Bald', 'Später', 'Ohne Frist']);
  assert.deepEqual([d.aufgaben[2].platz, d.aufgaben[2].zeit, d.aufgaben[0].platz], ['bad', 'kurz', undefined]);
  assert.deepEqual([d.aufgaben[0].tage, d.aufgaben[0].fristText, d.heute, d.plan.titel], [2, 'bis Fr, 8. Jan.', '2027-01-06', 'T']);
  assert.deepEqual(d.geschafft.map((x) => x.text), ['Fertig']);
  assert.equal(offene(alle, new Set([alle[4].id])).length, 4, 'eben Abgehaktes bleibt stehen');
  const boese = fuerBoard([alle[0]], { text: { [kurz]: 'anders' }, id: { [kurz]: 'anders' } }, MITTWOCH).aufgaben[0];
  assert.deepEqual([boese.text, boese.id], ['Ohne Frist', kurz], 'der Plan kann den Inhalt nicht überschreiben');
});
test('Aus dem Tagebuch entsteht jeder frühere Stand wieder', () => {
  const z = (zeit, eintrag, nachher) => ({ zeit, eintrag, daten: { nachher } });
  const zeilen = [z('2027-01-01T10:00:00Z', 'x', { art: 'aufgabe', text: 'Alt', angelegt: '2027-01-01T10:00:00Z' }), z('2027-01-03T10:00:00Z', 'x', { erledigt: '2027-01-03T10:00:00Z' }), z('2027-01-02T10:00:00Z', 'x', { text: 'Neu' }), { zeit: '2027-01-02T11:00:00Z', daten: {} }];
  assert.deepEqual(ausTagebuch(zeilen, Date.parse('2027-01-02T12:00:00Z')).map((x) => [x.text, x.erledigt]), [['Neu', null]]);
  assert.equal(ausTagebuch(zeilen)[0].erledigt, '2027-01-03T10:00:00Z');
});
