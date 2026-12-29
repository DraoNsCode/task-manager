import assert from 'node:assert/strict';
import test from 'node:test';
import * as r from '../js/regeln.js';
import { dateiname, oeffne, packe } from '../js/sicherung.js';
import { bisText, istTag, plusTage, tageBis, zettelTag } from '../js/tage.js';

const MO = '2027-01-04', DI = '2027-01-05', MI = '2027-01-06';
function vorrat({ klein = 6, gross = 0 } = {}) {
  const s = r.leererStand();
  for (let i = 1; i <= klein; i++) r.legeAn(s, { text: `klein ${i}`, art: 'klein' }, `2026-12-0${i}`);
  for (let i = 1; i <= gross; i++) r.legeAn(s, { text: `Großes ${i}`, art: 'gross', schritt: `Schritt ${i}` }, `2026-12-0${i}`);
  return s;
}
const texte = (s) => r.ansicht(s).map((p) => p.text);
const id = (s, text) => s.aufgaben.find((a) => a.text === text).id;
const alleGrossen = (s) => r.waehle(s, s.aufgaben.filter((a) => a.art === 'gross').map((a) => a.id));

test('Menge: wenig, normal und viel', () => {
  for (const [menge, soll] of [['wenig', ['klein 1']], ['normal', ['Schritt 1', 'klein 1', 'klein 2']], ['viel', ['Schritt 1', 'klein 1', 'klein 2', 'klein 3', 'klein 4']]]) {
    const s = vorrat({ gross: 2 });
    alleGrossen(s);
    r.stelleZettel(s, menge, MO);
    assert.deepEqual(texte(s), soll, menge);
  }
});

test('Offenes geht zurück, am nächsten Tag kommt anderes, und nichts verschwindet', () => {
  const s = vorrat({ klein: 4 });
  r.stelleZettel(s, 'normal', MO);
  r.hakeAb(s, id(s, 'klein 1'));
  r.stelleZettel(s, 'normal', DI);
  assert.deepEqual(texte(s), ['klein 3', 'klein 4']);
  assert.equal(s.aufgaben.find((a) => a.text === 'klein 2').liegen, 1);
  assert.equal(s.aufgaben.find((a) => a.text === 'klein 1').erledigt, MO);
  r.stelleZettel(s, 'normal', MI);
  assert.deepEqual(texte(s), ['klein 2', 'klein 3']);
  assert.deepEqual(s.tage, [{ tag: MO, menge: 'normal', fertig: 1, von: 2 }, { tag: DI, menge: 'normal', fertig: 0, von: 2 }]);
  assert.equal(s.aufgaben.length, 4);
});

test('Termine drängen zwei Tage vorher vor, heute Fälliges steht immer darauf', () => {
  const s = vorrat({ klein: 3 });
  r.legeAn(s, { text: 'in drei Tagen', art: 'klein', bis: '2027-01-07' }, MO);
  r.legeAn(s, { text: 'in zwei Tagen', art: 'klein', bis: MI }, MO);
  r.stelleZettel(s, 'wenig', MO);
  assert.deepEqual(texte(s), ['in zwei Tagen']);
  const t = vorrat({ klein: 1 });
  for (const n of [1, 2, 3]) r.legeAn(t, { text: `heute ${n}`, art: 'klein', bis: MO }, MO);
  r.legeAn(t, { text: 'überfällig', art: 'klein', bis: '2027-01-01' }, MO);
  r.stelleZettel(t, 'wenig', MO);
  assert.deepEqual(texte(t), ['überfällig', 'heute 1', 'heute 2', 'heute 3']);
});

test('Großes mit Termin kommt auch ohne Auswahl und ohne Schritt', () => {
  const s = vorrat({ klein: 2, gross: 1 });
  r.legeAn(s, { text: 'Steuer', art: 'gross', bis: DI }, MO);
  alleGrossen(s);
  s.aufgaben.find((a) => a.text === 'Steuer').gewaehlt = false;
  r.stelleZettel(s, 'normal', MO);
  assert.equal(texte(s)[0], 'Steuer');
  assert.equal(r.ansicht(s)[0].zusatz, 'bis morgen');
});

test('Große Aufgaben wechseln sich ab', () => {
  const s = vorrat({ gross: 2 });
  alleGrossen(s);
  const folge = [MO, DI, MI].map((tag) => { r.stelleZettel(s, 'normal', tag); return texte(s)[0]; });
  assert.deepEqual(folge, ['Schritt 1', 'Schritt 2', 'Schritt 1']);
});

test('Nächster Schritt: erst morgen, danach nicht mehr rückgängig', () => {
  const s = vorrat({ gross: 1 }), g = id(s, 'Großes 1');
  alleGrossen(s);
  r.stelleZettel(s, 'normal', MO);
  r.hakeAb(s, g);
  assert.equal(r.ansicht(s)[0].planen, true);
  r.setzeSchritt(s, g, 'Schritt danach', MO);
  assert.deepEqual([texte(s)[0], r.ansicht(s)[0].weiter, r.ansicht(s)[0].planen], ['Schritt 1', 'Schritt danach', false]);
  assert.equal(r.ansicht(s).filter((p) => p.gross).length, 1);
  assert.equal(r.hakeAb(s, g), false);
  r.stelleZettel(s, 'normal', DI);
  assert.equal(texte(s)[0], 'Schritt danach');
  assert.deepEqual(r.finde(s, g).schritte, [{ text: 'Schritt 1', tag: MO }]);
});

test('Ohne nächsten Schritt fragt der Zettel am Tag danach, die Antwort zählt sofort', () => {
  const s = vorrat({ gross: 1 }), g = id(s, 'Großes 1');
  alleGrossen(s);
  r.stelleZettel(s, 'normal', MO);
  r.hakeAb(s, g);
  assert.equal(r.luecke(s), null);
  r.stelleZettel(s, 'normal', DI);
  assert.equal(r.luecke(s).aufgabe.id, g);
  r.setzeSchritt(s, g, 'weiter', DI);
  assert.equal(texte(s)[0], 'weiter');
  assert.equal(r.luecke(s), null);
});

test('Lücke: nichts ausgesucht, nichts Großes da, absichtlich weggelassen', () => {
  const s = vorrat({ gross: 2 });
  r.stelleZettel(s, 'normal', MO);
  assert.deepEqual(r.luecke(s), { art: 'auswahl' });
  r.waehle(s, [id(s, 'Großes 2')]);
  assert.equal(texte(s)[0], 'Schritt 2');
  r.lasseWeg(s, id(s, 'Großes 2'));
  assert.equal(r.luecke(s), null);
  const t = vorrat();
  r.stelleZettel(t, 'normal', MO);
  assert.equal(r.luecke(t), null);
  r.stelleZettel(s, 'wenig', DI);
  assert.equal(r.luecke(s), null);
});

test('Bewusst gelassene Lücken bleiben, ein zu kurzer Zettel wird aufgefüllt', () => {
  const s = vorrat({ klein: 5, gross: 2 }), g = id(s, 'Großes 1');
  r.waehle(s, [g]);
  r.stelleZettel(s, 'normal', MO);
  r.lasseWeg(s, id(s, 'klein 1'));
  r.hakeAb(s, g);
  r.setzeSchritt(s, g, 'danach', MO);
  r.fuelleNach(s);
  assert.deepEqual(texte(s), ['Schritt 1', 'klein 2']);
  const t = vorrat({ klein: 1 });
  r.stelleZettel(t, 'normal', MO);
  r.legeAn(t, { text: 'neu', art: 'klein' }, MO);
  r.fuelleNach(t);
  assert.deepEqual(texte(t), ['klein 1', 'neu']);
});

test('Abhaken lässt sich zurücknehmen', () => {
  const s = vorrat({ gross: 1 }), k = id(s, 'klein 1'), g = id(s, 'Großes 1');
  alleGrossen(s);
  r.stelleZettel(s, 'normal', MO);
  for (const x of [k, g]) { r.hakeAb(s, x); r.hakeAb(s, x); }
  assert.equal(r.finde(s, k).erledigt, null);
  assert.equal(r.finde(s, g).schrittFertig, false);
  assert.ok(r.ansicht(s).every((p) => !p.fertig));
});

test('Tauschen bietet höchstens drei, Weggelassenes zuletzt', () => {
  const s = vorrat({ klein: 6 });
  r.stelleZettel(s, 'normal', MO);
  assert.deepEqual(r.vorschlaege(s, id(s, 'klein 1')).map((v) => v.text), ['klein 3', 'klein 4', 'klein 5']);
  r.tausche(s, id(s, 'klein 1'), id(s, 'klein 3'));
  assert.deepEqual(texte(s), ['klein 3', 'klein 2']);
  assert.deepEqual(r.vorschlaege(s, id(s, 'klein 2')).map((v) => v.text), ['klein 4', 'klein 5', 'klein 6']);
  for (const [a, b] of [[2, 4], [4, 5], [5, 6]]) r.tausche(s, id(s, `klein ${a}`), id(s, `klein ${b}`));
  assert.equal(r.vorschlaege(s, id(s, 'klein 6')).length, 3);
  assert.equal(new Set(texte(s)).size, 2);
});

test('Zeit ändern: Fertiges bleibt, der Rest passt sich an', () => {
  const s = vorrat({ gross: 1 });
  alleGrossen(s);
  r.stelleZettel(s, 'viel', MO);
  r.hakeAb(s, id(s, 'klein 3'));
  r.stelleZettel(s, 'wenig', MO);
  assert.deepEqual(texte(s), ['klein 3']);
  r.stelleZettel(s, 'normal', MO);
  assert.deepEqual(texte(s), ['Schritt 1', 'klein 3', 'klein 1']);
});

test('Ganz fertig, schon erledigt, wieder öffnen und löschen', () => {
  const s = vorrat({ gross: 1 }), g = id(s, 'Großes 1'), k = id(s, 'klein 1');
  alleGrossen(s);
  r.stelleZettel(s, 'normal', MO);
  r.hakeAb(s, g);
  r.erledige(s, g, MO);
  assert.deepEqual([r.ansicht(s)[0].ganz, r.ansicht(s)[0].planen, r.hakeAb(s, g)], [true, false, false]);
  r.erledige(s, k, MO);
  assert.equal(r.ansicht(s).find((p) => p.id === k).fertig, true);
  r.oeffneWieder(s, k);
  assert.equal(r.ansicht(s).find((p) => p.id === k).fertig, false);
  r.loesche(s, k);
  assert.ok(!r.finde(s, k) && !texte(s).includes('klein 1'));
});

test('Ändern wirkt auf dem Zettel, auch wenn aus Klein Groß wird', () => {
  const s = vorrat({ klein: 2 }), k = id(s, 'klein 1');
  r.stelleZettel(s, 'normal', MO);
  r.aendere(s, k, { text: 'neu', art: 'klein', bis: '' });
  assert.equal(texte(s)[0], 'neu');
  r.aendere(s, k, { text: 'neu', art: 'gross', bis: '', schritt: 'erster Schritt' });
  assert.deepEqual([r.ansicht(s)[0].text, r.ansicht(s)[0].zusatz], ['erster Schritt', 'Schritt für: neu']);
});

test('Liste einfügen: Zeichen weg, Doppeltes nicht noch einmal', () => {
  const s = vorrat({ klein: 1 });
  const text = '- Fenster putzen\n\n* [ ] Regal bauen\r\n3. Keller  aufräumen\n• fenster PUTZEN\nKlein 1\n2 Birnen kaufen\n☐ Lampe';
  assert.deepEqual(r.pruefeListe(s, text), { neu: ['Fenster putzen', 'Regal bauen', 'Keller aufräumen', '2 Birnen kaufen', 'Lampe'], doppelt: 2 });
  assert.equal(r.fuegeEin(s, text, MO).length, 5);
  assert.equal(r.unsortierte(s).length, 5);
  r.stelleZettel(s, 'viel', MO);
  assert.deepEqual(texte(s), ['klein 1']); // Unsortiertes drängt sich nicht auf
});

test('Sicherung: hin und zurück gleich, fremde Dateien abgelehnt, ohne Schlüssel', () => {
  const s = vorrat({ gross: 2 });
  alleGrossen(s);
  r.stelleZettel(s, 'viel', MO);
  r.hakeAb(s, id(s, 'klein 1'));
  const text = packe(s, MO);
  assert.deepEqual(oeffne(text), { tag: MO, stand: s });
  assert.doesNotMatch(text, /schluessel|endpoint/);
  assert.equal(dateiname(MO), 'Tageszettel 2027-01-04.json');
  for (const falsch of ['', 'kein JSON', '{}', '[]', 'null', '{"art":"tageszettel-sicherung"}']) assert.throws(() => oeffne(falsch), undefined, falsch);
});

test('Kaputte und ältere Daten bringen die App nicht zu Fall', () => {
  assert.deepEqual(r.saeubere(undefined), r.leererStand());
  const s = r.saeubere({ aufgaben: [null, { text: '  ' }, { text: 'gut', art: 'quatsch', bis: '2027-02-31', liegen: -4 }, { id: 'x', text: 'a' }, { id: 'x', text: 'b' }], zettel: { tag: MO, menge: 'normal', posten: [{ id: 'fehlt' }, { id: 'x' }, null], weg: ['fehlt'] } });
  assert.deepEqual(s.aufgaben.map((a) => [a.text, a.art, a.bis, a.liegen]), [['gut', null, null, 0], ['a', null, null, 0]]);
  assert.deepEqual(s.zettel.posten.map((p) => p.id), ['x']);
  assert.equal(r.ansicht(s).length, 1);
  assert.equal(r.saeubere({ aufgaben: [], zettel: { tag: MO, menge: 'constructor' } }).zettel, null);
});

test('Hundert Tage mit zufälligem Verhalten: nichts geht verloren, nichts steht doppelt', () => {
  let zufall = 7;
  const w = (n) => (zufall = (zufall * 48271) % 2147483647) % n;
  const s = vorrat({ klein: 9, gross: 5 });
  let tag = MO, angelegt = 14;
  for (let t = 0; t < 100; t++, tag = plusTage(tag, 1 + (w(10) === 0 ? w(9) : 0))) {
    r.stelleZettel(s, ['wenig', 'normal', 'viel'][w(3)], tag);
    for (let i = 0; i < 6; i++) {
      const p = r.ansicht(s)[w(6)];
      const g = r.offene(s, 'gross').map((a) => a.id);
      const l = r.luecke(s);
      if (l?.art === 'schritt') r.setzeSchritt(s, l.aufgabe.id, `S${t}.${i}`, tag);
      if (l?.art === 'auswahl') r.waehle(s, g.slice(0, r.HOECHSTENS_GROSSE));
      if (w(4) === 0) { r.legeAn(s, { text: `neu ${t}.${i}`, art: w(4) ? 'klein' : 'gross', bis: w(3) ? null : plusTage(tag, w(5)) }, tag); r.nimmFaelligeAuf(s); angelegt++; }
      if (!p) continue;
      const tun = w(6);
      if (tun < 2) r.hakeAb(s, p.id);
      else if (tun === 2 && p.planen) r.setzeSchritt(s, p.id, `S${t}.${i}`, tag);
      else if (tun === 3 && p.planen) r.erledige(s, p.id, tag);
      else if (tun === 4 && !p.fertig) { const v = r.vorschlaege(s, p.id); if (v.length) r.tausche(s, p.id, v[w(v.length)].id); }
      else if (tun === 5) r.stelleZettel(s, ['wenig', 'normal', 'viel'][w(3)], tag);
      const ids = s.zettel.posten.map((x) => x.id);
      assert.equal(new Set(ids).size, ids.length, `doppelt an Tag ${t}`);
      assert.ok(!s.zettel.weg.some((x) => ids.includes(x)), `weg und da an Tag ${t}`);
    }
    assert.equal(s.aufgaben.length, angelegt);
    assert.deepEqual(r.saeubere(JSON.parse(JSON.stringify(s))), s);
    for (const a of s.aufgaben) if (a.bis === tag && !a.erledigt && a.art === 'klein') assert.ok(s.zettel.posten.some((p) => p.id === a.id) || s.zettel.weg.includes(a.id), 'heute Fälliges fehlt');
  }
  assert.ok(s.aufgaben.filter((a) => a.erledigt).length > 20);
});

test('Tage rechnen, auch über Zeitumstellung, Jahreswechsel und Mitternacht', () => {
  assert.equal(plusTage('2026-12-31', 1), '2027-01-01');
  assert.equal(tageBis('2027-03-27', '2027-03-29'), 2);
  assert.equal(istTag('2027-02-29'), false);
  assert.equal(zettelTag(new Date(2027, 0, 5, 1, 30)), MO);
  assert.equal(zettelTag(new Date(2027, 0, 5, 4, 0)), DI);
  assert.deepEqual([MO, DI, MI, '2027-01-08', '2027-01-20', '2027-01-02'].map((t) => bisText(t, MO)),
    ['bis heute', 'bis morgen', 'bis Mittwoch', 'bis Freitag', 'bis 20. Januar', 'eigentlich bis 2. Januar']);
});
