// Trägt den Fingerabdruck der App-Dateien in sw.js und app/fassung.js ein, damit das iPhone eine neue Fassung bemerkt.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

const wurzel = new URL('../', import.meta.url);
const lies = (d) => readFileSync(new URL(d, wurzel));
const STELLE = /const FASSUNG = '([^']*)'/;
const TRAEGER = ['sw.js', 'app/fassung.js'];

export function fassung() {
  // Git darf Zeilenenden umstellen, und die Stelle selbst zählt nicht mit
  const text = (d) => lies(d).toString().replaceAll('\r\n', '\n').replace(STELLE, '');
  const dateien = [...lies('sw.js').toString().match(/const DATEIEN = \[([\s\S]*?)\];/)[1].matchAll(/'([^']+)'/g)].map((m) => (m[1] === './' ? 'index.html' : m[1]));
  const h = createHash('sha256');
  for (const d of [...dateien, 'sw.js']) h.update(d).update(/\.(js|css|html|webmanifest)$/.test(d) ? text(d) : lies(d));
  return { soll: h.digest('hex').slice(0, 12), ist: TRAEGER.map((d) => lies(d).toString().match(STELLE)[1]), dateien };
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replaceAll('\\', '/').split('/').pop())) {
  const { soll } = fassung();
  for (const d of TRAEGER) writeFileSync(new URL(d, wurzel), lies(d).toString().replace(STELLE, `const FASSUNG = '${soll}'`));
  console.log('Fassung', soll);
}
