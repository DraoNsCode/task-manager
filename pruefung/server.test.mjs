import assert from 'node:assert/strict';
import { test } from 'node:test';
import { alsAbo, alsEintraege, alsZeilen, alsZiel, codeOhneZier, istZeit, mitteilung } from '../supabase/functions/aufgaben/kern.ts';

const ID = '11111111-2222-4333-8444-555555555555';
test('Gemeldet wird nur sonntags zwischen 21 und 22 Uhr deutscher Zeit, im Winter wie im Sommer', () => {
  let treffer = [];
  for (let t = Date.parse('2027-01-04T00:00:00Z'); t < Date.parse('2027-01-18T00:00:00Z'); t += 36e5) if (istZeit(new Date(t), null)) treffer.push(new Date(t).toISOString());
  assert.deepEqual(treffer, ['2027-01-10T20:00:00.000Z', '2027-01-17T20:00:00.000Z']);
  assert.equal(istZeit(new Date('2027-07-04T19:05:00Z'), null), true);
  assert.equal(istZeit(new Date('2027-07-04T20:05:00Z'), null), false);
});
test('Wer am selben Tag schon geplant hat, wird nicht erinnert', () => {
  const jetzt = new Date('2027-01-10T20:00:00Z');
  assert.equal(istZeit(jetzt, '2027-01-10T18:00:00Z'), false);
  assert.equal(istZeit(jetzt, '2027-01-10T08:00:00Z'), true);
  assert.equal(istZeit(jetzt, '2027-01-03T20:00:00Z'), true);
  assert.equal(istZeit(jetzt, 'kaputt'), true);
});
test('Mitteilungen gehen nur an echte Dienste und öffnen nur die eigene App', () => {
  const keys = { p256dh: 'A'.repeat(87), auth: 'B'.repeat(22) };
  assert.ok(alsAbo({ endpoint: 'https://web.push.apple.com/x', keys }));
  for (const endpoint of ['http://web.push.apple.com/x', 'https://web.push.apple.com.boese.de/x', 'https://127.0.0.1/', 'https://web.push.apple.com:8443/x']) assert.equal(alsAbo({ endpoint, keys }), null);
  assert.equal(alsAbo(null), null);
  assert.equal(alsZiel('https://boese.de/'), null);
  assert.equal(JSON.parse(mitteilung('https://draonscode.github.io/task-manager/')).notification.navigate, 'https://draonscode.github.io/task-manager/?von=sonntag');
});
test('Unbrauchbares vom Gerät wird weggelassen, der Rest bleibt', () => {
  assert.equal(codeOhneZier(' abcd-2345 '), 'ABCD2345');
  assert.deepEqual(alsEintraege([{ id: ID, daten: { a: 1 }, z: 5, mehr: 1 }, { id: 'x', daten: {}, z: 5 }, { id: ID, daten: [], z: 5 }, { id: ID, daten: {}, z: 1.5 }, null, 7]), [{ id: ID, daten: { a: 1 }, z: 5 }]);
  assert.deepEqual(alsEintraege('nein'), []);
  assert.equal(alsEintraege([{ id: ID, daten: { t: 'a\u0000b \ud83d c 🧀 \\u0000 \\ "ä"' }, z: 1 }])[0].daten.t, 'ab  c 🧀 \\u0000 \\ "ä"');
  const [z, ...rest] = alsZeilen([{ id: ID, zeit: '2027-01-01T10:00:00Z', art: 'tipp', besuch: 'x', daten: 'x' }, { id: ID, zeit: 'nie', art: 'tipp' }]);
  assert.deepEqual([z.besuch, z.daten, rest.length], [null, {}, 0]);
});
