// Trägt den Fingerabdruck der App-Dateien in sw.js ein, damit das iPhone eine neue Fassung bemerkt.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

const wurzel = new URL('../', import.meta.url);
const lies = (d) => readFileSync(new URL(d, wurzel));

export function fassung() {
  const sw = lies('sw.js').toString().replaceAll('\r\n', '\n');
  const dateien = [...sw.match(/const DATEIEN = \[([\s\S]*?)\];/)[1].matchAll(/'([^']+)'/g)].map((m) => (m[1] === './' ? 'index.html' : m[1]));
  const h = createHash('sha256');
  for (const d of dateien) {
    const inhalt = lies(d);
    // Git darf Zeilenenden umstellen, ohne dass sich der Fingerabdruck ändert
    h.update(d).update(/\.(js|css|html|webmanifest)$/.test(d) ? inhalt.toString().replaceAll('\r\n', '\n') : inhalt);
  }
  h.update(sw.replace(/const FASSUNG = '[^']*'/, ''));
  return { soll: h.digest('hex').slice(0, 12), ist: sw.match(/const FASSUNG = '([^']*)'/)[1], dateien };
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replaceAll('\\', '/').split('/').pop())) {
  const { soll } = fassung();
  writeFileSync(new URL('sw.js', wurzel), lies('sw.js').toString().replace(/const FASSUNG = '[^']*'/, `const FASSUNG = '${soll}'`));
  console.log('Fassung', soll);
}
