// Bedient die App in echten Browsern wie ein Mensch, auf zwei nachgestellten Geräten mit einem nachgestellten Server.
// Braucht playwright-core: PLAYWRIGHT=<Ordner mit node_modules> npm run klick -- [Ordner für Bilder] [chromium|webkit] [Nummer eines Ablaufs]
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { ausTagebuch, saeubere } from '../app/regeln.js';
import { AUFGABEN, VORHABEN } from './beispiel.mjs';

const pw = createRequire(join(process.env.PLAYWRIGHT ?? process.cwd(), 'x.js'))('playwright-core');
const [,, bilder, welcher = 'chromium', nur] = process.argv;
if (bilder) mkdirSync(bilder, { recursive: true });
const wurzel = new URL('../', import.meta.url);
const ART = { html: 'text/html', js: 'text/javascript', css: 'text/css', png: 'image/png', woff2: 'font/woff2', webmanifest: 'application/manifest+json' };
let naechste = false; // liefert eine spätere Fassung aus, in der die Dateien nicht mehr zu den alten passen
let aktiv = null; // der nachgestellte Server, mit dem die Geräte gerade reden
const web = createServer(async (q, a) => {
  const p = new URL(q.url, 'http://x').pathname.replace(/\/$/, '/index.html').slice(1);
  if (p === 'dienst') {
    if (!aktiv?.an) return q.socket.destroy();
    let body = '';
    for await (const teil of q) body += teil;
    const [status, d] = aktiv.antworte(JSON.parse(body));
    return a.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(d));
  }
  // Statt der echten Datenbank bekommt die App hier die nachgestellte. So verlässt beim Prüfen nichts den Rechner.
  if (p.endsWith('.js')) {
    let t = (await readFile(new URL(p, wurzel), 'utf8').catch(() => '')).replace(/const DIENST = '[^']+'/, "const DIENST = '/dienst'");
    if (naechste) t = t.replace(/const FASSUNG = '[^']+'/, "const FASSUNG = 'naechste'").replace(/\bschreibe\b/g, 'schreibeNeu').replace(/\bmelde\b/g, 'meldeNeu');
    return a.writeHead(200, { 'Content-Type': ART.js, 'Cache-Control': 'max-age=600' }).end(t); // wie bei GitHub Pages
  }
  if (p === 'leer.html') return a.writeHead(200, { 'Content-Type': 'text/html' }).end('<!doctype html><title>leer</title>');
  try { const d = await readFile(new URL(p, wurzel)); a.writeHead(200, { 'Content-Type': ART[p.split('.').pop()] ?? 'text/plain' }).end(d); } catch { a.writeHead(404).end(); }
}).listen(0);
await new Promise((ok) => web.once('listening', ok));
const ADRESSE = `http://localhost:${web.address().port}/`;

/** Verhält sich wie supabase/aufgaben_app.sql */
function neuerServer(eintraege = []) {
  const s = { stand: 0, eintrag: new Map(), tagebuch: new Map(), codes: new Set(['ABCD2345']), schluessel: new Set(['alt-schluessel']), rufe: 0, an: true };
  const setze = (id, daten, z) => { const da = s.eintrag.get(id); if (!da || z > da.z) s.eintrag.set(id, { daten, z, stand: ++s.stand }); };
  for (const { id, ...d } of eintraege) setze(id, d, 1);
  s.setze = setze;
  s.antworte = (d) => {
    s.rufe++;
    if (d.aktion === 'koppeln') { const c = d.code.toUpperCase().replace(/[^A-Z0-9]/g, ''); if (!s.codes.delete(c)) return [403, { fehler: 'code' }]; const k = randomUUID(); s.schluessel.add(k); return [200, { schluessel: k }]; }
    if (!s.schluessel.has(d.schluessel)) return [403, { fehler: 'zugang' }];
    if (d.aktion === 'code') { s.codes.add('WXYZ6789'); return [200, { code: 'WXYZ-6789' }]; }
    if (d.aktion !== 'abgleich') return [200, { ok: true }];
    if (s.stand < d.seit) return [200, { stand: s.stand, bis: s.stand, eintraege: [] }];
    for (const { id, daten: { id: _, ...daten }, z } of d.eintraege) setze(id, daten, z);
    for (const z of d.zeilen) if (!s.tagebuch.has(z.id)) s.tagebuch.set(z.id, z);
    const neu = [...s.eintrag].filter(([, e]) => e.stand > d.seit).sort((a, b) => a[1].stand - b[1].stand).slice(0, 500);
    return [200, { stand: s.stand, bis: neu.at(-1)?.[1].stand ?? d.seit, eintraege: neu.map(([id, e]) => ({ id, daten: e.daten, z: e.z })) }];
  };
  return s;
}
const sortiert = (l) => l.map(saeubere).filter(Boolean).sort((a, b) => a.id.localeCompare(b.id));
const vomServer = (s) => sortiert([...s.eintrag].map(([id, e]) => ({ id, ...e.daten })));

const browser = await pw[welcher].launch();
const alleFehler = [];
async function geraet(server, { breite = 390, hoehe = 844, zeit = '2027-01-06T18:00:00', alt = null, schluessel = null } = {}) {
  const k = await browser.newContext({ viewport: { width: breite, height: hoehe }, deviceScaleFactor: 2, locale: 'de-DE', timezoneId: 'Europe/Berlin', hasTouch: breite < 700, isMobile: breite < 700 });
  aktiv = server;
  const s = await k.newPage();
  s.setDefaultTimeout(8000);
  s.on('pageerror', (e) => alleFehler.push(e.message));
  s.on('console', (m) => m.type() === 'error' && !/Failed to load resource|access control checks|ERR_FAILED|Refused to apply a stylesheet/.test(m.text()) && alleFehler.push(m.text()));
  await s.clock.install({ time: new Date(`${zeit}+01:00`) });
  if (alt || schluessel) {
    await s.goto(`${ADRESSE}leer.html`);
    await s.evaluate(([alt, schluessel]) => new Promise((ok, fehler) => {
      const a = alt ? indexedDB.open('tageszettel', 1) : indexedDB.open('aufgaben-app', 1);
      a.onupgradeneeded = () => { if (alt) a.result.createObjectStore('werte'); else { a.result.createObjectStore('eintraege', { keyPath: 'id' }); a.result.createObjectStore('tagebuch', { keyPath: 'nr', autoIncrement: true }); a.result.createObjectStore('werte'); } };
      a.onsuccess = () => {
        const t = a.result.transaction('werte', 'readwrite'), w = t.objectStore('werte');
        if (alt) { w.put(alt, 'stand'); w.put({ schluessel: 'alt-schluessel', endpoint: 'x' }, 'wecker'); } else { w.put(schluessel, 'schluessel'); w.put({ anzahl: 0 }, 'umzug'); }
        t.oncomplete = () => { a.result.close(); ok(); };
      };
      a.onerror = () => fehler(a.error);
    }), [alt, schluessel]);
  }
  await s.goto(ADRESSE);
  await s.locator('main h1').waitFor();
  const g = {
    s, k,
    knopf: (n, wo = s) => wo.getByRole('button', { name: n, exact: typeof n === 'string' }).first(),
    haken: (t) => s.getByRole('checkbox', { name: `${t}: erledigt` }).first(),
    fenster: () => s.locator('dialog').last(),
    ruhe: async () => { await s.clock.runFor(2000); await s.waitForTimeout(250); await s.clock.runFor(200); await s.waitForTimeout(100); },
    texte: (w) => s.locator(w).allInnerTexts(),
    /** Bild machen und messen, ob etwas abgeschnitten ist, übersteht oder zu klein zum Antippen ist */
    bild: async (name, ganz = false) => {
      const maengel = await s.evaluate(() => {
        const m = [], wo = [...document.querySelectorAll('dialog')].pop() ?? document.body, text = (e) => `${e.className || e.tagName}: ${(e.innerText ?? e.placeholder ?? '').slice(0, 50)}`;
        if (document.documentElement.scrollWidth > innerWidth) m.push('Seite breiter als der Bildschirm');
        for (const e of wo.querySelectorAll('*')) {
          const b = e.getBoundingClientRect();
          if (!b.width || !b.height || getComputedStyle(e).visibility === 'hidden') continue;
          if (b.right > innerWidth + 1 || b.left < -1) m.push(`ragt hinaus ${text(e)}`);
          if (e.scrollWidth > e.clientWidth + 1 && e.clientWidth && getComputedStyle(e).display !== 'inline' && !e.closest('svg')) m.push(`abgeschnitten ${text(e)}`);
          if (e.matches('button, input') && (b.height < 40 || b.width < 40)) m.push(`klein zum Antippen ${Math.round(b.width)}x${Math.round(b.height)} ${text(e)}`);
          if (e.children.length === 0 && e.textContent.trim() && parseFloat(getComputedStyle(e).fontSize) < 13 && !e.closest('[aria-hidden]')) m.push(`kleine Schrift ${text(e)}`);
        }
        return m;
      });
      if (maengel.length) alleFehler.push(...maengel.map((x) => `${name}: ${x}`));
      if (bilder) await s.screenshot({ path: join(bilder, `${name}.png`), fullPage: ganz });
    },
  };
  if (schluessel && server.eintrag.size) await s.locator('.aufgabe').first().waitFor();
  await g.ruhe();
  return g;
}

const ablaeufe = {
  async 'Leer anfangen, eintragen, abhaken, zurücknehmen'() {
    const server = neuerServer();
    const g = await geraet(server);
    await g.bild('01-leer');
    assert.match(await g.s.locator('.hinweis').innerText(), /Nur auf diesem Gerät/);
    await g.knopf('Neue Aufgabe').click();
    assert.equal(await g.s.evaluate(() => document.activeElement.placeholder), 'Was ist zu tun?', 'Tastatur ist sofort bereit');
    await g.s.keyboard.type('Milch und Brot kaufen gehen');
    await g.s.keyboard.press('Enter');
    await g.s.getByText('Eingetragen: Milch und Brot kaufen gehen').waitFor();
    await g.s.keyboard.type('Rad putzen');
    await g.s.getByPlaceholder('Neues Vorhaben').fill('Fahrrad');
    await g.s.getByPlaceholder('Neues Vorhaben').press('Enter');
    await g.fenster().getByRole('button', { name: 'Fahrrad', pressed: true }).waitFor();
    await g.knopf('Diese Woche', g.fenster()).click();
    await g.bild('02-eintragen');
    await g.knopf('Fertig', g.fenster()).click(); // ohne „Eintragen“: der Text darf nicht verloren gehen
    assert.deepEqual(await g.texte('.woche .aufgabe > span'), ['Rad putzen']);
    assert.deepEqual(await g.texte('.feld .aufgabe > span'), ['Milch und Brot kaufen gehen']);
    await g.haken('Rad putzen').click();
    await g.s.getByText('Erledigt.', { exact: true }).waitFor();
    assert.equal(await g.haken('Rad putzen').getAttribute('aria-checked'), 'true');
    await g.knopf('Zurücknehmen').click();
    assert.equal(await g.haken('Rad putzen').getAttribute('aria-checked'), 'false');
    await g.s.reload();
    await g.s.locator('main h1').waitFor();
    assert.deepEqual(await g.texte('.aufgabe > span'), ['Rad putzen', 'Milch und Brot kaufen gehen']);
    assert.equal(server.eintrag.size, 0);
    // Später verbinden: alles Bisherige wird gesichert
    await g.s.locator('.hinweis').click();
    await g.s.getByPlaceholder('Code').fill('falsch');
    await g.knopf('Verbinden').click();
    await g.s.getByText('Der Code stimmt nicht oder ist abgelaufen.').waitFor();
    await g.s.getByPlaceholder('Code').fill('abcd 2345');
    await g.knopf('Verbinden').click();
    await g.s.getByText(/Zuletzt gesichert heute/).waitFor();
    await g.bild('03-sicherung');
    assert.equal(vomServer(server).filter((e) => e.art === 'aufgabe').length, 2);
    await g.k.close();
  },
  async 'Umzug aus der alten App'() {
    const server = neuerServer();
    const alt = { aufgaben: [{ id: '1', text: 'Alte kleine Aufgabe', art: 'klein', erledigt: null }, { id: '2', text: 'Alte große Aufgabe', art: 'gross', gewaehlt: true, bis: '2027-02-01', schritt: 'Anrufen' }, { id: '3', text: 'Längst fertig', erledigt: '2026-12-29' }] };
    const g = await geraet(server, { alt });
    assert.deepEqual((await g.texte('.aufgabe > span')).sort(), ['Alte große Aufgabe', 'Alte kleine Aufgabe']);
    assert.equal(await g.s.locator('.hinweis').count(), 0, 'verbindet sich mit dem alten Schlüssel von selbst');
    assert.equal(vomServer(server).length, 2);
    await g.s.reload();
    await g.s.locator('main h1').waitFor();
    assert.equal(await g.s.locator('.aufgabe').count(), 2, 'kein zweites Mal');
    assert.deepEqual(await g.s.evaluate(async () => (await indexedDB.databases()).map((d) => d.name).sort()), ['aufgaben-app', 'tageszettel'], 'die alten Daten bleiben liegen');
    await g.k.close();
  },
  async 'Überblick, Aufgabe und Planung mit 30 Aufgaben'() {
    const server = neuerServer([...VORHABEN, ...AUFGABEN]);
    for (const [name, groesse] of [['iphone', {}], ['klein', { breite: 320, hoehe: 568 }], ['pc', { breite: 1280, hoehe: 800 }]]) {
      const g = await geraet(server, { ...groesse, schluessel: 'alt-schluessel' });
      assert.equal(await g.s.locator('.aufgabe').count(), 30);
      await g.bild(`10-${name}-ueberblick`);
      await g.bild(`11-${name}-ueberblick-ganz`, true);
      await g.s.evaluate(() => scrollTo(0, innerHeight - 110));
      await g.bild(`11-${name}-ueberblick-weiter`);
      await g.s.evaluate(() => scrollTo(0, 0));
      await g.knopf('Neue Aufgabe').click();
      await g.bild(`12-${name}-eintragen`);
      await g.knopf('Fertig', g.fenster()).click();
      await g.s.locator('.aufgabe', { hasText: 'Alte Möbel' }).click();
      await g.bild(`13-${name}-aufgabe`);
      await g.knopf('Fertig', g.fenster()).click();
      await g.knopf('Planen').click();
      assert.equal(await g.s.locator('dialog .aufgabe').count(), 30, 'beim Planen steht jede offene Aufgabe da');
      await g.bild(`14-${name}-planen`);
      await g.knopf('Schließen', g.fenster()).click();
      await g.s.locator('.feld h2 button').first().click();
      await g.bild(`15-${name}-vorhaben`);
      await g.knopf('Fertig', g.fenster()).click();
      await g.s.locator('.datum').click();
      await g.ruhe();
      await g.bild(`16-${name}-mehr`);
      await g.knopf(/Notiz an Claude/).click();
      await g.bild(`17-${name}-notiz`);
      await g.knopf('Schließen', g.fenster()).click();
      await g.k.close();
    }
  },
  async 'Planen, verschieben, ändern, löschen, zurückholen'() {
    const server = neuerServer([...VORHABEN, ...AUFGABEN]);
    const g = await geraet(server, { zeit: '2027-01-10T21:00:00', schluessel: 'alt-schluessel' });
    await g.knopf('Planen').click();
    await g.s.getByText(/11\. bis 17\. Januar/).waitFor();
    const zeile = (t) => g.s.locator('.planliste li', { hasText: t });
    await zeile('Umzugswagen').getByRole('checkbox').click();
    await zeile('Kette ölen').locator('.aufgabe').click(); // abwählen
    await zeile('Prüfungstermin').locator('.aufgabe').click();
    await zeile('Haftpflicht').locator('.aufgabe').click();
    await g.s.getByText('4 ausgewählt').waitFor();
    await g.bild('20-planen-gewaehlt');
    await g.knopf('Fertig', g.fenster()).click();
    await g.s.getByRole('heading', { name: 'Nächste Woche' }).waitFor();
    assert.deepEqual(await g.texte('.auswahl .aufgabe > span'), ['Prüfungstermin anmelden', 'Lektion 4 wiederholen', 'Bretter zuschneiden lassen', 'Haftpflichtversicherungsunterlagen sortieren']);
    // Beim Abhaken springt nichts weg
    await g.haken('Prüfungstermin anmelden').click();
    assert.equal((await g.texte('.auswahl .aufgabe > span'))[0], 'Prüfungstermin anmelden');
    await g.haken('Paket zurückschicken').click();
    assert.ok((await g.texte('.woche .aufgabe > span')).includes('Paket zurückschicken'));
    await g.bild('21-abgehakt');
    // Unter der Woche verschieben: zwei Tipps
    await g.s.locator('.woche .aufgabe', { hasText: 'Lektion 4' }).click();
    await g.knopf('Aus der Woche', g.fenster()).click();
    assert.ok(!(await g.texte('.woche .aufgabe > span')).includes('Lektion 4 wiederholen'));
    // Ändern gilt sofort
    await g.s.locator('.aufgabe', { hasText: 'Lektion 4' }).click();
    await g.s.getByLabel('Aufgabe', { exact: true }).last().fill('Lektion 5 vorbereiten');
    await g.s.getByLabel('Notiz').fill('Seite 40 fehlt');
    await g.s.getByLabel('Frist').fill('2027-01-14');
    await g.knopf('Geht schnell', g.fenster()).click();
    await g.knopf('Balkon', g.fenster()).click();
    await g.knopf('Fertig', g.fenster()).click();
    await g.s.locator('.woche .aufgabe', { hasText: 'Lektion 5 vorbereiten' }).waitFor(); // Frist in Sicht
    // Löschen und zurückholen
    await g.s.locator('.aufgabe', { hasText: 'Rücklicht prüfen' }).click();
    await g.knopf('Aufgabe löschen').click();
    assert.equal(await g.s.locator('.aufgabe', { hasText: 'Rücklicht prüfen' }).count(), 0);
    await g.s.locator('.datum').click();
    await g.knopf(/Erledigt und gelöscht/).click();
    await g.bild('22-archiv');
    await g.knopf('Rücklicht prüfen zurückholen').click();
    await g.knopf('Fertig', g.fenster()).click();
    await g.s.locator('.feld .aufgabe', { hasText: 'Rücklicht prüfen' }).waitFor();
    // Vorhaben löschen: die Aufgaben bleiben
    await g.knopf('Spanischkurs').click();
    await g.knopf('Vorhaben löschen').click();
    await g.s.locator('.feld', { hasText: 'Ohne Vorhaben' }).getByText('Vokabelkarten drucken').waitFor();
    await g.knopf('Zurücknehmen').click();
    await g.knopf('Spanischkurs').waitFor();
    await g.ruhe();
    // Notiz an Claude und Tagebuch
    await g.s.locator('.datum').click();
    await g.knopf(/Notiz an Claude/).click();
    await g.s.locator('dialog textarea').fill('Das Feld ist zu klein');
    await g.knopf('Merken').click();
    await g.s.locator('.datum').click();
    await g.knopf(/^Sicherung/).click();
    await g.knopf('Jetzt sichern').click();
    await g.s.getByText(/^Zuletzt gesichert/).waitFor(); // vorher steht dort „Sichert …“
    const zeilen = [...server.tagebuch.values()], arten = new Set(zeilen.map((z) => z.art));
    for (const art of ['besuch', 'gezeichnet', 'erste_handlung', 'tipp', 'ansicht', 'ansicht_zu', 'planung', 'planung_fertig', 'geaendert', 'notiz_an_claude']) assert.ok(arten.has(art), `Tagebuch: ${art} fehlt`);
    assert.equal(zeilen.find((z) => z.art === 'notiz_an_claude').daten.text, 'Das Feld ist zu klein');
    assert.equal(zeilen.find((z) => z.art === 'planung_fertig').daten.gewaehlt.length, 4);
    await g.k.close();
  },
  async 'Ohne Netz, zwei Geräte, nichts geht verloren'() {
    const server = neuerServer([...VORHABEN, ...AUFGABEN]);
    const g = await geraet(server, { schluessel: 'alt-schluessel' });
    await g.s.waitForFunction(() => navigator.serviceWorker.controller !== null);
    server.an = false;
    if (welcher === 'chromium') { await g.k.setOffline(true); await g.s.reload(); await g.s.locator('main h1').waitFor(); } // Playwrights WebKit kann ohne Netz nicht neu laden
    assert.equal(await g.s.locator('.aufgabe').count(), 30, 'startet ohne Netz');
    await g.knopf('Neue Aufgabe').click();
    await g.s.keyboard.type('Ohne Netz notiert');
    await g.s.keyboard.press('Enter');
    await g.knopf('Fertig', g.fenster()).click();
    await g.ruhe();
    // Inzwischen ändert jemand auf dem Server dieselbe Aufgabe und trägt eine neue ein
    server.setze(AUFGABEN[1].id, { ...AUFGABEN[1], text: 'Kette ölen und spannen' }, Date.parse('2027-01-06T18:30:00+01:00'));
    server.setze('c0000000-0000-4000-8000-000000000001', { art: 'aufgabe', text: 'Von Claude eingetragen', angelegt: '2027-01-06T17:00:00.000Z', quelle: 'claude' }, Date.parse('2027-01-06T18:30:00+01:00'));
    server.an = true;
    await g.k.setOffline(false);
    await g.s.evaluate(() => dispatchEvent(new Event('online')));
    await g.s.locator('.aufgabe', { hasText: 'Von Claude eingetragen' }).waitFor();
    await g.s.locator('.aufgabe', { hasText: 'Kette ölen und spannen' }).waitFor();
    assert.ok(vomServer(server).some((e) => e.text === 'Ohne Netz notiert'));
    // Zweites Gerät: alles da
    await g.s.locator('.datum').click();
    await g.knopf(/^Sicherung/).click();
    await g.knopf('Weiteres Gerät verbinden').click();
    await g.s.getByText(/WXYZ-6789/).waitFor();
    const h = await geraet(server, { breite: 1280, hoehe: 800 });
    await h.s.locator('.hinweis').click();
    await h.s.getByPlaceholder('Code').fill('WXYZ6789');
    await h.knopf('Verbinden').click();
    await h.s.getByText(/Zuletzt gesichert heute/).waitFor();
    await h.knopf('Fertig', h.fenster()).click();
    assert.equal(await h.s.locator('.aufgabe').count(), 32);
    // Der Server verliert alles: Das Gerät füllt ihn wieder auf
    const vorher = vomServer(server);
    server.eintrag.clear(); server.stand = 0;
    await h.s.evaluate(() => dispatchEvent(new Event('online')));
    for (let i = 0; i < 40 && server.eintrag.size < vorher.length; i++) await h.s.waitForTimeout(100);
    assert.deepEqual(vomServer(server), vorher);
    await g.k.close(); await h.k.close();
  },
  async 'Acht Tage Pause, Neustart und Wiederherstellung'() {
    const server = neuerServer();
    let g = await geraet(server, { schluessel: 'alt-schluessel' });
    for (const t of ['Eins', 'Zwei', 'Drei', 'Vier']) { await g.knopf('Neue Aufgabe').click(); await g.s.keyboard.type(t); if (t < 'F') await g.knopf('Diese Woche', g.fenster()).click(); await g.knopf('Eintragen', g.fenster()).click(); await g.knopf('Fertig', g.fenster()).click(); }
    await g.haken('Eins').click();
    await g.ruhe();
    await g.s.clock.setFixedTime(new Date('2027-01-14T18:00:00+01:00'));
    await g.s.reload();
    await g.s.locator('main h1').waitFor();
    assert.deepEqual((await g.texte('.aufgabe > span')).sort(), ['Drei', 'Vier', 'Zwei'], 'alles Offene ist noch da, Erledigtes der alten Woche nicht');
    assert.doesNotMatch(await g.s.locator('main').innerText(), /verpasst|versäumt|überfällig|seit \d+ Tagen/i);
    // Aus dem Tagebuch des Servers entsteht derselbe Stand
    await g.s.waitForTimeout(300);
    assert.deepEqual(sortiert(ausTagebuch([...server.tagebuch.values()])), vomServer(server));
    // Gerät weg, neues Gerät: Wiederherstellung über den Code
    await g.k.close();
    g = await geraet(server, { zeit: '2027-01-14T19:00:00' });
    await g.s.locator('.hinweis').click();
    await g.s.getByPlaceholder('Code').fill('ABCD2345');
    await g.knopf('Verbinden').click();
    await g.s.getByText(/Zuletzt gesichert heute/).waitFor();
    await g.knopf('Fertig', g.fenster()).click();
    assert.deepEqual((await g.texte('.aufgabe > span')).sort(), ['Drei', 'Vier', 'Zwei']);
    await g.k.close();
  },
  async 'Störfälle'() {
    const server = neuerServer([...VORHABEN, ...AUFGABEN]);
    const g = await geraet(server, { schluessel: 'alt-schluessel', breite: 1280, hoehe: 800 });
    // Mitten im Schreiben beendet: der Text ist beim nächsten Start da
    const verstecke = (s) => s.evaluate(() => { Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
    await g.knopf('Neue Aufgabe').click();
    await g.s.keyboard.type('Halb geschrieben');
    await verstecke(g.s);
    await g.s.waitForTimeout(150);
    await g.s.reload();
    await g.s.getByText('Eingetragen: Halb geschrieben').waitFor();
    await g.s.reload();
    await g.s.locator('main h1').waitFor();
    assert.equal(await g.s.locator('.aufgabe', { hasText: 'Halb geschrieben' }).count(), 1, 'und nur einmal');
    // Datum mit der Tastatur tippen
    await g.knopf('Neue Aufgabe').click();
    await g.s.keyboard.type('Mit getippter Frist');
    if (welcher === 'chromium') {
      await g.s.getByLabel('Frist').focus();
      await g.s.keyboard.type('02022027'); // Tag und Monat gleich, denn die Reihenfolge hängt vom Browser ab
      assert.equal(await g.s.getByLabel('Frist').inputValue(), '2027-02-02');
    } else await g.s.getByLabel('Frist').fill('2027-02-02');
    // Neues Vorhaben tippen und sofort etwas anderes antippen
    await g.s.getByPlaceholder('Neues Vorhaben').click();
    await g.s.keyboard.type('Hochbeet');
    await g.knopf('Geht schnell', g.fenster()).click();
    await g.knopf('Fertig', g.fenster()).click();
    const feld = g.s.locator('.feld', { hasText: 'Hochbeet' });
    assert.equal((await feld.innerText()).replace(/\s+/g, ' '), 'Hochbeet Mit getippter Frist bis Di, 2. Feb. geht schnell');
    // Zu langer Text landet ganz in der Notiz
    await g.knopf('Neue Aufgabe').click();
    await g.s.getByPlaceholder('Was ist zu tun?').fill(`Lang ${'und länger '.repeat(50)}Ende`);
    await g.knopf('Fertig', g.fenster()).click();
    await g.s.locator('.aufgabe', { hasText: 'Lang und' }).click();
    assert.match(await g.s.getByLabel('Notiz').inputValue(), /Ende$/);
    await g.bild('30-lang');
    await g.knopf('Fertig', g.fenster()).click();
    // Mit der Tastatur bleibt der Platz nach dem Abhaken erhalten
    await g.haken('Kette ölen').focus();
    await g.s.keyboard.press('Space');
    assert.equal(await g.s.evaluate(() => document.activeElement.getAttribute('aria-label')), 'Kette ölen: erledigt');
    // Vorhaben gelöscht und nach langer Zeit zurückgeholt
    await g.knopf('Balkon').click();
    await g.knopf('Vorhaben löschen').click();
    await g.ruhe();
    await g.s.locator('.datum').click();
    await g.knopf(/Erledigt und gelöscht/).click();
    await g.knopf('Balkon zurückholen').click();
    await g.knopf('Fertig', g.fenster()).click();
    await g.s.locator('.feld', { hasText: 'Balkon' }).getByText('Sichtschutz aussuchen').waitFor();
    // Das Gerät kann kurz nicht speichern: Die App sagt es, und danach ist alles da
    await g.s.evaluate(() => { window.__echt = IDBDatabase.prototype.transaction; IDBDatabase.prototype.transaction = () => { throw new DOMException('weg', 'InvalidStateError'); }; });
    await g.knopf('Neue Aufgabe').click();
    await g.s.keyboard.type('Wichtige Sache');
    await g.s.keyboard.press('Enter');
    await g.s.getByText('Noch nicht gespeichert: Wichtige Sache').waitFor();
    await g.knopf('Fertig', g.fenster()).click();
    await g.s.getByText(/Die letzte Änderung ist noch nicht gespeichert/).first().waitFor();
    await g.bild('31-nicht-gespeichert');
    await g.s.evaluate(() => { IDBDatabase.prototype.transaction = window.__echt; });
    await g.knopf(/Noch einmal versuchen/).click();
    await g.s.locator('.dringend').waitFor({ state: 'detached' });
    await g.s.reload();
    await g.s.locator('.aufgabe', { hasText: 'Wichtige Sache' }).waitFor();
    // Zweites Fenster auf demselben Gerät überschreibt nichts
    const b = await g.k.newPage();
    await b.goto(ADRESSE);
    await b.locator('main h1').waitFor();
    await g.s.locator('.aufgabe', { hasText: 'Wichtige Sache' }).click();
    await g.s.getByLabel('Notiz').fill('Anna wartet');
    await g.knopf('Fertig', g.fenster()).click();
    await g.ruhe();
    await b.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await b.locator('.aufgabe', { hasText: 'Anna wartet' }).waitFor();
    await b.close();
    await g.k.close();
    // Die Sicherung hat nie geklappt: Das steht im Überblick, und „Jetzt sichern“ nennt den Grund
    const kaputt = neuerServer();
    kaputt.antworte = () => [500, { fehler: 'intern' }];
    const h = await geraet(kaputt, { schluessel: 'alt-schluessel' });
    await h.s.getByText('Hier steht noch nichts.').waitFor();
    await h.knopf('Neue Aufgabe').click();
    await h.s.keyboard.type('Einzige Aufgabe');
    await h.knopf('Diese Woche', h.fenster()).click();
    await h.knopf('Fertig', h.fenster()).click();
    await h.ruhe();
    await h.s.reload();
    await h.s.getByText('Noch nicht gesichert. Nachsehen').click();
    await h.knopf('Jetzt sichern').click();
    await h.s.getByText('Noch nicht gesichert, 1 Änderung offen. Die Datenbank antwortet gerade nicht.').waitFor();
    await h.bild('32-nicht-gesichert');
    await h.knopf('Fertig', h.fenster()).click();
    await h.haken('Einzige Aufgabe').click();
    await h.s.waitForTimeout(150);
    await h.s.clock.setFixedTime(new Date('2027-01-14T18:00:00+01:00'));
    await h.s.reload();
    await h.s.getByText('Es ist nichts offen.').waitFor();
    await h.k.close();
  },
  async 'Seltene Lagen, in denen früher etwas verloren ging'() {
    const server = neuerServer([...VORHABEN, ...AUFGABEN]);
    const g = await geraet(server, { schluessel: 'alt-schluessel' });
    const stoere = () => g.s.evaluate(() => { window.__echt ??= IDBDatabase.prototype.transaction; IDBDatabase.prototype.transaction = () => { throw new DOMException('weg', 'InvalidStateError'); }; });
    const heile = () => g.s.evaluate(() => { IDBDatabase.prototype.transaction = window.__echt; });
    const neuGeladen = async () => { await g.s.reload(); await g.s.locator('main h1').waitFor(); };
    const wieOft = (text, s = g.s) => s.locator('main .aufgabe', { hasText: text }).count();
    // Getippt und ohne Vorwarnung beendet (Absturz, leerer Akku)
    await g.knopf('Neue Aufgabe').click();
    await g.s.keyboard.type('Ohne Vorwarnung');
    await g.s.clock.runFor(600);
    await g.s.waitForTimeout(150);
    await neuGeladen();
    await g.s.locator('main .aufgabe', { hasText: 'Ohne Vorwarnung' }).waitFor();
    // Getippt, eingetragen, beendet: nur einmal da. Getippt und wieder gelöscht: gar nicht.
    await g.knopf('Neue Aufgabe').click();
    await g.s.keyboard.type('Genau einmal');
    await g.s.clock.runFor(600);
    await g.s.keyboard.press('Enter');
    await g.s.getByText('Eingetragen: Genau einmal').waitFor();
    await g.s.keyboard.type('Verworfen');
    await g.s.clock.runFor(600);
    await g.s.getByPlaceholder('Was ist zu tun?').fill('');
    await g.s.clock.runFor(600);
    await g.s.waitForTimeout(150);
    await neuGeladen();
    await g.s.locator('main .aufgabe', { hasText: 'Genau einmal' }).waitFor();
    await neuGeladen();
    assert.deepEqual([await wieOft('Ohne Vorwarnung'), await wieOft('Genau einmal'), await wieOft('Verworfen')], [1, 1, 0]);
    // Speichern scheitert, inzwischen ändert ein anderes Gerät dieselbe Aufgabe: Das Neuere bleibt
    await stoere();
    await g.haken('Kette ölen').click();
    await g.s.locator('.dringend').waitFor();
    const kette = AUFGABEN.find((a) => a.text === 'Kette ölen');
    const { id, ...daten } = kette;
    server.setze(id, { ...daten, notiz: 'Neu vom PC' }, Date.parse('2027-01-06T18:30:00+01:00'));
    await heile();
    await g.s.evaluate(() => dispatchEvent(new Event('online')));
    await g.s.locator('.aufgabe', { hasText: 'Neu vom PC' }).waitFor();
    if (await g.s.locator('.dringend').count()) await g.s.locator('.dringend').click();
    await g.s.locator('.dringend').waitFor({ state: 'detached' });
    await neuGeladen();
    await g.s.locator('.aufgabe', { hasText: 'Neu vom PC' }).waitFor();
    assert.equal(server.eintrag.get(id).daten.notiz, 'Neu vom PC');
    // Der Hinweis ist auch zu sehen, wenn man nach unten gescrollt hat
    await stoere();
    await g.s.locator('.aufgabe', { hasText: 'Einladung entwerfen' }).click();
    await g.knopf('Erledigt').click();
    await g.s.locator('.dringend').waitFor();
    const oben = await g.s.evaluate(() => [scrollY, document.querySelector('.dringend').getBoundingClientRect().top]);
    assert.ok(oben[0] > 300 && oben[1] >= 0 && oben[1] < 100, `Hinweis bei ${oben}`);
    await g.bild('33-hinweis-gescrollt');
    // Eine Notiz an Claude geht dabei nicht still verloren
    await g.s.locator('.datum').click();
    await g.knopf(/Notiz an Claude/).click();
    await g.s.locator('dialog textarea').fill('Lange Notiz '.repeat(500));
    await g.knopf('Merken').click();
    await g.s.getByText('Die Notiz ist noch nicht gespeichert.').waitFor();
    await heile();
    await g.s.clock.runFor(41000); // die App versucht es von selbst weiter
    await g.s.locator('.dringend').waitFor({ state: 'detached' });
    await g.s.waitForTimeout(600);
    assert.equal([...server.tagebuch.values()].find((z) => z.art === 'notiz_an_claude')?.daten.text.length, 'Lange Notiz '.repeat(500).trim().length);
    // Zwei Fenster nebeneinander: Jedes erfährt sofort, was das andere geändert hat
    const b = await g.k.newPage();
    await b.goto(ADRESSE);
    await b.locator('.aufgabe', { hasText: 'Lektion 4 wiederholen' }).click();
    await g.s.locator('.aufgabe', { hasText: 'Lektion 4 wiederholen' }).click();
    await g.s.getByLabel('Notiz').fill('Seite 40');
    await g.knopf('Fertig', g.fenster()).click();
    await g.s.waitForTimeout(300);
    await b.getByRole('button', { name: 'Geht schnell', exact: true }).click();
    await b.getByRole('button', { name: 'Fertig', exact: true }).click();
    await g.s.locator('.aufgabe', { hasText: 'Lektion 4 wiederholen' }).filter({ hasText: 'geht schnell' }).filter({ hasText: 'Seite 40' }).waitFor();
    await b.close();
    // Jahr am PC zweistellig getippt
    await g.knopf('Neue Aufgabe').click();
    await g.s.keyboard.type('Kurzes Jahr');
    await g.s.getByLabel('Frist').fill('0027-02-02');
    await g.knopf('Eintragen').click();
    await g.knopf('Fertig', g.fenster()).click();
    await g.s.locator('.aufgabe', { hasText: 'Kurzes Jahr' }).getByText('bis Di, 2. Feb.').waitFor();
    // Gelöschtes Vorhaben unter gleichem Namen neu angelegt: Es ist das alte, nicht ein zweites
    await g.knopf('Balkon').click();
    await g.knopf('Vorhaben löschen').click();
    await g.knopf('Neue Aufgabe').click();
    await g.s.keyboard.type('Geländer streichen');
    await g.s.getByPlaceholder('Neues Vorhaben').fill('balkon');
    await g.s.keyboard.press('Escape');
    await g.s.locator('.feld', { hasText: 'Balkon' }).getByText('Geländer streichen').waitFor();
    assert.equal(await g.s.locator('.feld h2', { hasText: /balkon/i }).count(), 1);
    await g.k.close();
    // Nach dem Verbinden verschwindet der Hinweis im Überblick sofort
    const n = await geraet(neuerServer());
    await n.s.locator('.hinweis').click();
    await n.s.getByPlaceholder('Code').fill('ABCD-2345');
    await n.knopf('Verbinden').click();
    await n.s.getByText(/Zuletzt gesichert/).waitFor();
    await n.knopf('Fertig', n.fenster()).click();
    await n.s.waitForTimeout(100);
    assert.equal(await n.s.locator('.hinweis').count(), 0);
    await n.k.close();
  },
  async 'Aktualisierung auf eine neue Fassung'() {
    const server = neuerServer([...VORHABEN, ...AUFGABEN]);
    const g = await geraet(server, { schluessel: 'alt-schluessel' });
    await g.s.waitForFunction(() => navigator.serviceWorker.controller !== null);
    naechste = true;
    let s;
    for (let i = 0; i < 2; i++) { // einmal öffnen, um die neue Fassung zu holen, und einmal damit
      s = await g.k.newPage();
      s.on('pageerror', (e) => alleFehler.push(e.message));
      await s.goto(ADRESSE);
      await s.waitForTimeout(4500);
      await s.locator('main h1').waitFor();
      assert.equal(await s.locator('.aufgabe').count(), 30);
    }
    await s.locator('.datum').click();
    await s.getByText('Fassung naechste').waitFor();
    assert.deepEqual(await s.evaluate(() => caches.keys()), ['aufgaben-app/naechste']);
    naechste = false;
    await g.k.close();
  },
};
let schlecht = 0;
for (const [i, [name, tun]] of Object.entries(ablaeufe).entries()) {
  if (nur && Number(nur) !== i + 1) continue;
  const vorher = alleFehler.length;
  try { await tun(); } catch (e) { alleFehler.push(String(e.stack).split('\n').slice(0, 14).join('\n')); }
  const neu = [...new Set(alleFehler.slice(vorher))];
  if (neu.length) schlecht++;
  console.log(neu.length ? 'FEHLER' : 'ok    ', name, neu.length ? `\n  ${neu.slice(0, 12).join('\n  ')}` : '');
}
await browser.close();
web.close();
process.exit(schlecht ? 1 : 0);
