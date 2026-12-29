import assert from 'node:assert/strict';
import test from 'node:test';
import * as r from '../js/regeln.js';
import { dateiname, oeffne, packe } from '../js/sicherung.js';
import { bisText, istSonntag, istTag, montagVon, plusMonate, plusTage, spanne, tageBis, zettelTag } from '../js/tage.js';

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

test('Wochen, Monate und Spannen', () => {
  assert.equal(istSonntag('2027-01-03'), true);
  assert.equal(montagVon('2027-01-03'), '2026-12-28');
  assert.equal(montagVon(MO), MO);
  assert.equal(plusMonate('2027-01-31', 1), '2027-02-28');
  assert.equal(plusMonate('2026-11-30', 3), '2027-02-28');
  assert.equal(spanne(MO, '2027-01-10'), '4. bis 10. Januar');
  assert.equal(spanne('2026-12-28', '2027-01-03'), '28. Dezember bis 3. Januar');
});

test('Wiederkehrendes ruht nach dem Abhaken und kommt dann zuerst dran', () => {
  const s = vorrat({ klein: 3 });
  const a = r.legeAn(s, { text: 'Müll', art: 'klein' }, '2026-11-01');
  r.aendere(s, a.id, { bis: MO, wieder: 'woche' });
  r.stelleZettel(s, 'wenig', MO);
  assert.deepEqual(texte(s), ['Müll']);
  r.hakeAb(s, a.id);
  assert.equal(r.ansicht(s)[0].zusatz, 'bis heute, kommt am 11. Januar wieder');
  r.hakeAb(s, a.id); // zurücknehmen geht am selben Tag
  assert.equal(a.erledigt, null);
  r.hakeAb(s, a.id);
  for (let tag = DI; tag < '2027-01-11'; tag = plusTage(tag, 1)) {
    r.stelleZettel(s, 'viel', tag);
    assert.ok(!texte(s).includes('Müll'), tag);
  }
  r.stelleZettel(s, 'wenig', '2027-01-11');
  assert.deepEqual(texte(s), ['Müll']);
  assert.deepEqual(a.schritte, [{ text: 'Müll', tag: MO }]);
  r.stelleZettel(s, 'wenig', '2027-01-12'); // blieb offen: drängelt nicht jeden Tag
  assert.notDeepEqual(texte(s), ['Müll']);
  r.erledige(s, a.id, '2027-01-12'); // ohne Zettel erledigt
  r.raeumeAuf(s, '2027-01-13');
  assert.equal(a.ruhtBis, '2027-01-19');
  r.sortiere(s, a.id, 'gross');
  assert.equal(a.wieder, null);
});

const SO = '2027-01-10', NAECHSTER_SO = '2027-01-17';
test('Sonntag: fragt nach Verpasstem, Liegengebliebenem und Altem, höchstens fünf, jedes nur einmal', () => {
  const s = r.leererStand();
  const neu = (text, seit, mehr) => Object.assign(r.legeAn(s, { text, art: 'klein' }, seit), mehr);
  neu('frisch', '2027-01-08');
  neu('alt', '2026-12-01');
  neu('uralt', '2026-08-01');
  neu('dreimal', '2027-01-01', { liegen: 3 });
  neu('viermal', '2027-01-01', { liegen: 4 });
  neu('verpasst', '2027-01-05', { bis: '2027-01-08' });
  neu('regelmäßig', '2026-08-01', { wieder: 'monat' });
  neu('in Arbeit', '2026-08-01', { art: 'gross', schritte: [{ text: 'x', tag: '2027-01-02' }] });
  neu('auch alt', '2026-11-01');
  neu('unsortiert', '2026-08-01', { art: null });
  const fragen = () => r.altes(s, SO).map((x) => `${x.grund}: ${s.aufgaben.find((a) => a.id === x.id).text}`);
  assert.deepEqual(fragen(), ['termin: verpasst', 'liegen: viermal', 'liegen: dreimal', 'alt: uralt', 'alt: auch alt']);
  r.pausiere(s, id(s, 'verpasst'), SO);
  r.geheAn(s, id(s, 'viermal'), SO);
  r.teile(s, id(s, 'dreimal'), SO);
  assert.deepEqual(fragen(), ['alt: uralt', 'alt: auch alt']); // zusammen bleibt es bei fünf
  const a = (t) => s.aufgaben.find((x) => x.text === t);
  assert.equal(a('verpasst').bis, null);
  assert.equal(a('verpasst').ruhtBis, '2027-02-07');
  assert.deepEqual([a('dreimal').art, a('dreimal').gewaehlt, a('dreimal').liegen], ['gross', true, 0]);
  r.geheAn(s, id(s, 'uralt'), SO);
  assert.deepEqual(r.altes(s, NAECHSTER_SO).map((x) => x.grund), ['alt', 'alt']); // „alt“ und „auch alt“ kommen eine Woche später
  r.stelleZettel(s, 'viel', '2027-01-11');
  assert.deepEqual(texte(s).filter((t) => ['uralt', 'viermal'].includes(t)).sort(), ['uralt', 'viermal']); // Vorgemerktes zuerst
  assert.ok(!texte(s).includes('verpasst'));
  r.beendePause(s, id(s, 'verpasst'));
  assert.equal(r.ruht(a('verpasst'), SO), false);
});

test('Pause: ein drängender Termin geht vor, Auswählen beendet sie', () => {
  const s = vorrat({ klein: 1, gross: 1 });
  r.pausiere(s, id(s, 'klein 1'), SO);
  r.pausiere(s, id(s, 'Großes 1'), SO);
  r.stelleZettel(s, 'viel', '2027-01-11');
  assert.deepEqual(texte(s), []);
  assert.equal(r.luecke(s), null);
  s.aufgaben.find((a) => a.text === 'klein 1').bis = '2027-01-12';
  r.stelleZettel(s, 'viel', '2027-01-11');
  assert.deepEqual(texte(s), ['klein 1']);
  r.waehle(s, [id(s, 'Großes 1')]);
  assert.deepEqual(texte(s), ['Schritt 1', 'klein 1']);
});

test('Geplant gilt für die richtige Woche, die Auswahl gilt ohne Planen weiter', () => {
  const s = vorrat({ klein: 4, gross: 2 });
  alleGrossen(s);
  r.merkeWoche(s, SO);
  r.merkeWoche(s, SO);
  assert.deepEqual(s.wochen, ['2027-01-11']);
  assert.equal(r.istGeplant(s, SO), true);
  assert.equal(r.istGeplant(s, '2027-01-11'), true);
  assert.equal(r.istGeplant(s, MO), false);
  assert.equal(r.istGeplant(s, NAECHSTER_SO), false);
  r.stelleZettel(s, 'normal', '2027-01-19');
  assert.equal(r.ansicht(s)[0].gross, true);
  const p = r.wochenplan(s, SO);
  assert.deepEqual([p.von, p.bis, p.gross.length], ['2027-01-11', NAECHSTER_SO, 2]);
  assert.equal(r.wochenplan(s, DI).von, DI);
});

test('Rückblick zählt Kleines, Schritte und Wiederkehrendes am richtigen Tag', () => {
  const s = vorrat({ klein: 2, gross: 1 });
  alleGrossen(s);
  r.aendere(s, id(s, 'klein 2'), { bis: null, wieder: 'woche' });
  r.stelleZettel(s, 'normal', MO);
  for (const p of r.ansicht(s)) r.hakeAb(s, p.id);
  r.raeumeAuf(s, MI);
  assert.deepEqual(r.geschafft(s, MO, SO).map((x) => x.tag), [MO, MO, MO]);
  r.setzeSchritt(s, id(s, 'Großes 1'), 'weiter', MI); // erst zwei Tage später festgelegt, geschafft war es am Montag
  assert.deepEqual(r.geschafft(s, MO, MO).map((x) => x.text).sort(), ['Schritt 1', 'klein 1', 'klein 2']);
  const [diese, letzte] = r.rueckblick(s, '2027-01-12');
  assert.deepEqual([diese.zettel, diese.geschafft.length, letzte.zettel, letzte.geschafft.length, letzte.geplant], [0, 0, 1, 3, false]);
  assert.deepEqual(r.rueckblick(r.leererStand(), MO), []);
});

test('Post von Claude: kommt unsortiert an, doppelt nie, Unsinn fällt weg', () => {
  const s = vorrat({ klein: 1 });
  const post = [{ id: 'a', text: 'Reifen  wechseln', bis: '2027-04-10' }, { id: 'b', text: 'KLEIN 1' }, { id: 'c', text: '' }, { id: 7, text: 'x' }, null, { id: 'd', text: 'zwei\nZeilen', bis: 'morgen' }];
  assert.equal(r.nimmPost(s, post, MO), 2);
  assert.equal(r.nimmPost(s, post, MO), 0);
  assert.deepEqual(r.unsortierte(s).map((a) => [a.text, a.bis]), [['Reifen wechseln', '2027-04-10'], ['zwei Zeilen', null]]);
  assert.equal(r.nimmPost(s, 'quatsch', MO), 0);
  r.nimmPost(s, [{ id: 'e', text: 'klein 1', bis: '2027-01-20' }, { id: 'f', text: 'Reifen wechseln', bis: '2027-05-01' }], MO);
  assert.deepEqual(r.offene(s).map((a) => a.bis), ['2027-01-20', '2027-04-10', null]); // Termin ergänzt, vorhandener bleibt
});

test('Alles Neue übersteht Speichern und Sicherung', () => {
  const s = vorrat({ klein: 2 });
  r.aendere(s, id(s, 'klein 1'), { bis: null, wieder: 'quartal' });
  r.pausiere(s, id(s, 'klein 2'), SO);
  r.merkeWoche(s, SO);
  s.ohneWoche = '2027-01-18';
  assert.deepEqual(r.saeubere(JSON.parse(JSON.stringify(s))), s);
  assert.deepEqual(oeffne(packe(s, SO)).stand, s);
});

test('Ziele: höchstens drei, zählen Schritte und Kleines, Löschen lässt die Aufgaben stehen', () => {
  const s = vorrat({ klein: 2, gross: 1 });
  const z = r.legeZielAn(s, ' Ziel  A ', MO);
  assert.equal(z.text, 'Ziel A');
  assert.equal(r.legeZielAn(s, '  ', MO), null);
  r.legeZielAn(s, 'B', MO); r.legeZielAn(s, 'C', MO);
  assert.equal(r.legeZielAn(s, 'D', MO), null);
  alleGrossen(s);
  r.ordneZu(s, z.id, [id(s, 'Großes 1'), id(s, 'klein 1')]);
  r.stelleZettel(s, 'normal', MO);
  for (const p of r.ansicht(s)) r.hakeAb(s, p.id);
  assert.equal(r.ansicht(s)[0].ziel, 'Ziel A');
  assert.deepEqual([r.zielstand(s, z.id, MO).getan, r.zielstand(s, z.id, MO).zuletzt], [2, MO]);
  r.setzeSchritt(s, id(s, 'Großes 1'), 'weiter', MO);
  assert.deepEqual([r.zielstand(s, z.id, SO).getan, r.zielstand(s, z.id, SO).woche, r.zielstand(s, z.id, NAECHSTER_SO).woche], [2, 2, 0]);
  r.ordneZu(s, z.id, []);
  assert.equal(r.zielstand(s, z.id, MO).getan, 1); // Erledigtes zählt weiter
  z.erreicht = SO;
  assert.equal(r.ziele(s).length, 2);
  const vorher = s.aufgaben.length;
  r.loescheZiel(s, z.id);
  assert.equal(s.aufgaben.length, vorher);
  assert.ok(s.aufgaben.every((a) => a.ziel === null));
});

test('Ab zwei kleinen Aufgaben ist eine für ein Ziel dabei, Termine gehen vor', () => {
  const s = vorrat({ klein: 8 });
  const z = r.legeZielAn(s, 'Ziel', MO);
  r.ordneZu(s, z.id, [id(s, 'klein 8')]);
  r.stelleZettel(s, 'wenig', MO);
  assert.deepEqual(texte(s), ['klein 1']);
  r.stelleZettel(s, 'normal', DI);
  assert.ok(texte(s).includes('klein 8'));
  assert.equal(texte(s).length, 2);
  r.ordneZu(s, z.id, [id(s, 'klein 7')]);
  for (const t of ['klein 2', 'klein 3']) s.aufgaben.find((a) => a.text === t).bis = '2027-01-07';
  r.stelleZettel(s, 'normal', MI);
  assert.deepEqual(texte(s).sort(), ['klein 2', 'klein 3']);
});

test('Eigene Mengen gelten, bleiben in Grenzen, und der Schnitt kommt erst ab drei Tagen', () => {
  const s = vorrat({ klein: 9, gross: 3 });
  alleGrossen(s);
  r.stelleMenge(s, 'viel', { gross: 2, klein: 3 });
  r.stelleZettel(s, 'viel', MO);
  assert.equal(r.ansicht(s).filter((p) => p.gross).length, 2);
  assert.equal(texte(s).length, 5);
  r.stelleMenge(s, 'wenig', { gross: 0, klein: 0 });
  assert.deepEqual(r.mengeVon(s, 'wenig'), r.MENGEN.wenig);
  r.stelleMenge(s, 'normal', { gross: 99, klein: -4 });
  assert.deepEqual([r.mengeVon(s, 'normal').gross, r.mengeVon(s, 'normal').klein], [3, 0]);
  s.tage = [{ tag: '2027-01-01', menge: 'viel', fertig: 2, von: 5 }, { tag: '2027-01-02', menge: 'viel', fertig: 3, von: 5 }];
  assert.equal(r.schnitt(s, 'viel'), null);
  s.tage.push({ tag: '2027-01-03', menge: 'viel', fertig: 3, von: 5 });
  assert.deepEqual(r.schnitt(s, 'viel'), { tage: 3, fertig: 2.7, von: 5 });
});

test('Schritte werden gezählt, Wann und Wo gilt nur für den jetzigen Schritt', () => {
  const s = vorrat({ gross: 1 });
  alleGrossen(s);
  const g = id(s, 'Großes 1');
  r.setzeSchritt(s, g, 'eins', MO, ' nach dem  Frühstück ');
  r.stelleZettel(s, 'normal', MO);
  assert.deepEqual([r.ansicht(s)[0].zusatz, r.ansicht(s)[0].wann], ['Schritt für: Großes 1', 'nach dem Frühstück']);
  r.hakeAb(s, g);
  assert.equal(r.ansicht(s)[0].wann, '');
  r.setzeSchritt(s, g, 'zwei', MO);
  assert.equal(r.ansicht(s)[0].zusatz, 'Schritt für: Großes 1'); // heute war der erste
  r.stelleZettel(s, 'normal', DI);
  assert.deepEqual([r.ansicht(s)[0].zusatz, r.ansicht(s)[0].wann], ['2. Schritt für: Großes 1', '']);
  r.aendere(s, g, { bis: null, art: 'gross', wann: 'abends' });
  assert.equal(r.ansicht(s)[0].wann, 'abends');
  r.hakeAb(s, g);
  r.erledige(s, g, DI);
  assert.equal(r.ansicht(s)[0].zusatz, '2. Schritt für: Großes 1');
});

test('Ziele und Mengen überstehen Speichern, Kaputtes fällt weg', () => {
  const s = vorrat({ klein: 2 });
  const z = r.legeZielAn(s, 'Ziel', MO);
  r.ordneZu(s, z.id, [id(s, 'klein 1')]);
  r.stelleMenge(s, 'viel', { gross: 2, klein: 5 });
  s.zieleGesehen = true;
  assert.deepEqual(r.saeubere(JSON.parse(JSON.stringify(s))), s);
  assert.deepEqual(oeffne(packe(s, MO)).stand, s);
  const k = r.saeubere({ aufgaben: [{ text: 'a', ziel: 'gibt es nicht' }], ziele: [null, { id: 'x' }, { id: 'y', text: 'gut' }], mengen: { viel: { gross: 'x' }, quatsch: { klein: 2 } } });
  assert.equal(k.aufgaben[0].ziel, null);
  assert.deepEqual(k.ziele.map((x) => x.text), ['gut']);
  assert.deepEqual(k.mengen, { viel: { gross: 1, klein: 4 } });
});
