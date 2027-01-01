// Zeigt ein Board, bevor es in die Datenbank kommt: als Bilder in iPhone- und PC-Größe, in Chromium und WebKit, und misst Abgeschnittenes und Fehlendes.
// PLAYWRIGHT=<Ordner> npm run schau -- <Ordner mit code.js, stil.css, plan.json und lage.json> <Ordner für Bilder>
// lage.json ist die Ausgabe von: select zettel.lage();
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buehne, neuerServer } from '../pruefung/buehne.mjs';
import { BOARD_ID } from '../app/regeln.js';

const [,, ordner, bilder] = process.argv;
const lies = (d) => readFileSync(join(ordner, d), 'utf8');
const lage = JSON.parse(lies('lage.json'));
const aufgaben = lage.offen.map((a) => ({ id: `${a.nr}-0000-4000-8000-000000000000`, art: 'aufgabe', text: a.text, frist: a.frist ?? null, notiz: a.notiz ?? '', lesen: a.lesen ?? null, angelegt: `${a.seit}T12:00:00.000Z`, erledigt: null, weg: null }));
const board = { id: BOARD_ID, art: 'board', nr: 1, name: 'Ansicht', code: lies('code.js'), stil: lies('stil.css'), plan: JSON.parse(lies('plan.json')), angelegt: `${lage.heute}T12:00:00.000Z`, weg: null };
let schlecht = 0;
for (const welcher of ['webkit', 'chromium']) {
  const b = await buehne(welcher, bilder);
  for (const [name, groesse] of [['iphone', {}], ['klein', { breite: 320, hoehe: 568 }], ['pc', { breite: 1280, hoehe: 800 }]]) {
    const g = await b.geraet(neuerServer([...aufgaben, board]), { ...groesse, schluessel: 'alt-schluessel', zeit: `${lage.heute}T18:00:00` });
    if (!(await g.s.locator('.board iframe').count())) b.fehler.push(`${name}: Das Board hat nicht gezeichnet.`);
    const fehlt = await g.s.locator('.liste .aufgabe > span').allInnerTexts();
    if (fehlt.length) b.fehler.push(`${name}: fehlt auf dem Board: ${fehlt.join(', ')}`);
    await g.bild(`${welcher}-${name}`);
    await g.bild(`${welcher}-${name}-ganz`, true);
    await g.k.close();
  }
  for (const f of new Set(b.fehler.filter((f) => !f.includes('-ganz: ')))) console.log(f.startsWith(welcher) ? f : `${welcher}: ${f}`);
  schlecht += b.fehler.length;
  if (welcher === 'webkit') await b.browser.close(); else await b.zu();
}
console.log(schlecht ? 'Mängel gefunden' : 'keine Mängel gemessen');
process.exit(schlecht ? 1 : 0);
