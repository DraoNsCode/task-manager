import assert from 'node:assert/strict';
import test from 'node:test';
import { alsAbo, alsKennungen, alsZiel, berlin, codeOhneZier, faellig, mitEintrag, mitteilung } from '../supabase/functions/zettel-wecker/kern.ts';

const ok = (tag) => ({ art: 'morgens', tag, uhr: '9:00', ok: true, status: 201 });

test('9 Uhr deutsche Zeit, im Winter und im Sommer', () => {
  assert.equal(faellig(new Date('2027-01-04T08:00:03Z'), []), 'morgens');
  assert.equal(faellig(new Date('2027-01-04T07:00:03Z'), []), null);
  assert.equal(faellig(new Date('2027-07-05T07:00:03Z'), []), 'morgens');
  assert.equal(faellig(new Date('2027-07-05T08:00:03Z'), []), null);
});

test('sonntags um 21 Uhr eine zweite, an anderen Abenden nicht', () => {
  const abends = { ...ok('2027-01-03'), art: 'sonntag' };
  assert.equal(faellig(new Date('2027-01-03T20:00:03Z'), [ok('2027-01-03')]), 'sonntag');
  assert.equal(faellig(new Date('2027-01-03T20:05:03Z'), [{ ...abends, ok: false }]), 'sonntag');
  assert.equal(faellig(new Date('2027-01-03T20:05:03Z'), [abends]), null);
  assert.equal(faellig(new Date('2027-01-03T19:00:03Z'), []), null);
  assert.equal(faellig(new Date('2027-07-04T19:00:03Z'), []), 'sonntag');
  assert.equal(faellig(new Date('2027-01-04T20:00:03Z'), []), null);
  assert.equal(faellig(new Date('2027-01-03T08:00:03Z'), [{ ...abends, tag: '2026-12-27' }]), 'morgens');
  // Zeitplan „0,5,10 19,20 * * 0“ über die Tage der Zeitumstellung: genau eine
  for (const tag of ['2027-03-28', '2027-10-31']) {
    const treffer = [19, 20].flatMap((h) => ['00'].map((m) => faellig(new Date(`${tag}T${h}:${m}:01Z`), []))).filter(Boolean);
    assert.deepEqual(treffer, ['sonntag'], tag);
  }
});

test('an den Tagen der Zeitumstellung genau eine Mitteilung', () => {
  for (const tag of ['2027-03-27', '2027-03-28', '2027-03-29', '2027-10-30', '2027-10-31', '2027-11-01']) {
    let verlauf = [], geschickt = 0;
    for (const h of [7, 8]) for (const m of ['00', '05', '10']) {
      const jetzt = new Date(`${tag}T0${h}:${m}:01Z`);
      if (faellig(jetzt, verlauf)) { geschickt++; assert.equal(berlin(jetzt).uhr, '9:00'); verlauf = mitEintrag(verlauf, ok(berlin(jetzt).tag)); }
    }
    assert.equal(geschickt, 1, tag);
  }
});

test('nach einem Fehlschlag um 9:05 noch einmal, nach einem Erfolg nicht', () => {
  const um905 = new Date('2027-01-04T08:05:01Z');
  assert.equal(faellig(um905, [{ ...ok('2027-01-04'), ok: false, status: 500 }]), 'morgens');
  assert.equal(faellig(um905, [ok('2027-01-04')]), null);
  assert.equal(faellig(um905, [ok('2027-01-03'), { ...ok('2027-01-04'), art: 'probe' }]), 'morgens');
});

test('der Verlauf wächst nicht endlos', () => {
  let v = [];
  for (let i = 0; i < 50; i++) v = mitEintrag(v, ok(`tag-${i}`));
  assert.equal(v.length, 30);
  assert.equal(mitEintrag(v, ok('tag-49')).length, 30);
});

test('Code: Schreibweise egal', () => assert.equal(codeOhneZier(' abcd-2345 '), 'ABCD2345'));

const abo = (endpoint) => ({ endpoint, keys: { p256dh: 'B'.repeat(87), auth: 'a'.repeat(22) } });
test('nur echte Mitteilungsdienste', () => {
  assert.ok(alsAbo(abo('https://web.push.apple.com/abc')));
  for (const e of ['http://web.push.apple.com/abc', 'https://web.push.apple.com.boese.de/abc', 'https://boese.de/web.push.apple.com', 'https://localhost/x', 'https://web.push.apple.com:8443/x', 'quatsch']) assert.equal(alsAbo(abo(e)), null, e);
  assert.equal(alsAbo(null), null);
  assert.equal(alsAbo({ endpoint: 'https://web.push.apple.com/abc', keys: { p256dh: 'kurz', auth: 'kurz' } }), null);
});

test('die Mitteilung öffnet nur die eigene App und nennt keine Aufgabe', () => {
  assert.equal(alsZiel('https://boese.de/'), null);
  assert.equal(alsZiel('https://draonscode.github.io.boese.de/'), null);
  const ziel = alsZiel('https://draonscode.github.io/tageszettel/');
  const { web_push, notification: n } = JSON.parse(mitteilung(ziel, 'morgens'));
  assert.equal(web_push, 8030);
  assert.equal(n.navigate, 'https://draonscode.github.io/tageszettel/?von=mitteilung');
  assert.deepEqual([n.title, n.body], ['Dein Zettel für heute', 'Wie viel Zeit hast du?']);
  const { notification: so } = JSON.parse(mitteilung(ziel, 'sonntag'));
  assert.deepEqual([so.title, so.navigate], ['Deine Woche', 'https://draonscode.github.io/tageszettel/?von=sonntag']);
});

test('abgeholte Post: nur echte Kennungen, höchstens 100', () => {
  const id = '0b8f6c1e-3d2a-4c5b-9e7f-1a2b3c4d5e6f';
  assert.deepEqual(alsKennungen([id, 'quatsch', 7, null, `${id}'; drop`]), [id]);
  assert.deepEqual(alsKennungen('nichts'), []);
  assert.equal(alsKennungen(Array(150).fill(id)).length, 100);
});
