import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { naechstesMal, tagLang, tagVon, uhrVon } from '../js/tage.js';
import { fassung } from '../werkzeug/fassung.mjs';

const wurzel = new URL('../', import.meta.url);

test('sw.js kennt die jetzige Fassung (sonst: npm run fassung)', () => {
  const { soll, ist } = fassung();
  assert.equal(ist, soll);
});

test('jede Datei der App liegt im Vorrat für den Start ohne Netz', () => {
  const { dateien } = fassung();
  for (const d of dateien) assert.ok(existsSync(new URL(d, wurzel)), d);
  for (const ordner of ['js', 'css']) for (const d of readdirSync(new URL(ordner, wurzel))) assert.ok(dateien.includes(`${ordner}/${d}`), d);
});

test('Tage und Uhrzeiten', () => {
  const d = new Date(2027, 0, 4, 9, 5);
  assert.equal(tagVon(d), '2027-01-04');
  assert.equal(uhrVon(d), '9:05');
  assert.equal(tagLang('2027-01-04'), 'Montag, 4. Januar');
  assert.equal(naechstesMal(new Date(2027, 0, 4, 8, 59)), 'Heute');
  assert.equal(naechstesMal(d), 'Morgen');
});

test('kein geheimer Schlüssel und keine Mailadresse im Repo', () => {
  const dateien = readdirSync(wurzel, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile() && /\.(m?js|ts|sql|md|html|css|json|webmanifest)$/.test(e.name) && !/node_modules|\.git/.test(e.parentPath));
  for (const e of dateien) {
    const text = readFileSync(`${e.parentPath}/${e.name}`, 'utf8');
    assert.doesNotMatch(text, /sb_secret_[A-Za-z0-9]|eyJ[A-Za-z0-9_-]{20,}\.|[\w.]+@(gmail|gmx|web|icloud)\.\w+/, e.name);
  }
});
