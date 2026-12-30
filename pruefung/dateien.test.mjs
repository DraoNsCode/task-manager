import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fassung } from '../werkzeug/fassung.mjs';

const wurzel = new URL('../', import.meta.url);
test('Der Fingerabdruck ist eingetragen und der Offline-Teil kennt jede Datei', () => {
  const { soll, ist, dateien } = fassung();
  assert.deepEqual(ist, [soll, soll], 'npm run fassung laufen lassen');
  for (const d of readdirSync(new URL('app', wurzel))) assert.ok(dateien.includes(`app/${d}`), `app/${d} fehlt in sw.js`);
});
test('Text kommt nie als HTML in die Seite', () => {
  for (const d of readdirSync(new URL('app', wurzel))) assert.doesNotMatch(readFileSync(new URL(`app/${d}`, wurzel), 'utf8'), /innerHTML|outerHTML|insertAdjacentHTML|document\.write/, d);
});
