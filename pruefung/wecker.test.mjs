import assert from 'node:assert/strict';
import test from 'node:test';
import { alsAbo, alsZiel, berlin, codeOhneZier, istFaellig, mitEintrag, mitteilung } from '../supabase/functions/zettel-wecker/kern.ts';

const ok = (tag) => ({ art: 'morgens', tag, uhr: '9:00', ok: true, status: 201 });

test('9 Uhr deutsche Zeit, im Winter und im Sommer', () => {
  assert.equal(istFaellig(new Date('2027-01-04T08:00:03Z'), []), true);
  assert.equal(istFaellig(new Date('2027-01-04T07:00:03Z'), []), false);
  assert.equal(istFaellig(new Date('2027-07-05T07:00:03Z'), []), true);
  assert.equal(istFaellig(new Date('2027-07-05T08:00:03Z'), []), false);
});

test('an den Tagen der Zeitumstellung genau eine Mitteilung', () => {
  for (const tag of ['2027-03-27', '2027-03-28', '2027-03-29', '2027-10-30', '2027-10-31', '2027-11-01']) {
    let verlauf = [], geschickt = 0;
    for (const h of [7, 8]) for (const m of ['00', '05', '10']) {
      const jetzt = new Date(`${tag}T0${h}:${m}:01Z`);
      if (istFaellig(jetzt, verlauf)) { geschickt++; assert.equal(berlin(jetzt).uhr, '9:00'); verlauf = mitEintrag(verlauf, ok(berlin(jetzt).tag)); }
    }
    assert.equal(geschickt, 1, tag);
  }
});

test('nach einem Fehlschlag um 9:05 noch einmal, nach einem Erfolg nicht', () => {
  const um905 = new Date('2027-01-04T08:05:01Z');
  assert.equal(istFaellig(um905, [{ ...ok('2027-01-04'), ok: false, status: 500 }]), true);
  assert.equal(istFaellig(um905, [ok('2027-01-04')]), false);
  assert.equal(istFaellig(um905, [ok('2027-01-03'), { ...ok('2027-01-04'), art: 'probe' }]), true);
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
  const { web_push, notification: n } = JSON.parse(mitteilung(alsZiel('https://draonscode.github.io/tageszettel/')));
  assert.equal(web_push, 8030);
  assert.equal(n.navigate, 'https://draonscode.github.io/tageszettel/?von=mitteilung');
  assert.deepEqual([n.title, n.body], ['Dein Zettel für heute', 'Wie viel Zeit hast du?']);
});
