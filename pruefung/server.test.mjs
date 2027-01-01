import assert from 'node:assert/strict';
import { test } from 'node:test';
import { alsEintraege, alsZeilen, codeOhneZier } from '../supabase/functions/aufgaben/kern.ts';

const ID = '11111111-2222-4333-8444-555555555555';
test('Unbrauchbares vom Gerät wird weggelassen, der Rest bleibt', () => {
  assert.equal(codeOhneZier(' abcd-2345 '), 'ABCD2345');
  assert.deepEqual(alsEintraege([{ id: ID, daten: { a: 1 }, z: 5, mehr: 1 }, { id: 'x', daten: {}, z: 5 }, { id: ID, daten: [], z: 5 }, { id: ID, daten: {}, z: 1.5 }, null, 7]), [{ id: ID, daten: { a: 1 }, z: 5 }]);
  assert.deepEqual(alsEintraege('nein'), []);
  assert.equal(alsEintraege([{ id: ID, daten: { t: 'a\u0000b \ud83d c 🧀 \\u0000 \\ "ä"' }, z: 1 }])[0].daten.t, 'ab  c 🧀 \\u0000 \\ "ä"');
  const [z, ...rest] = alsZeilen([{ id: ID, zeit: '2027-01-01T10:00:00Z', art: 'tipp', besuch: 'x', daten: 'x' }, { id: ID, zeit: 'nie', art: 'tipp' }]);
  assert.deepEqual([z.besuch, z.daten, rest.length], [null, {}, 0]);
});
