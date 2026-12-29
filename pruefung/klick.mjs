// Bedient die App in zwei Browsern wie ein Mensch und spielt dabei mehrere Tage durch.
// Braucht playwright-core: PLAYWRIGHT=<Ordner mit node_modules> npm run klick [Ordner für Bilder]
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const pw = createRequire(join(process.env.PLAYWRIGHT ?? process.cwd(), 'x.js'))('playwright-core');
const bilder = process.argv[2];
if (bilder) mkdirSync(bilder, { recursive: true });
const wurzel = new URL('../', import.meta.url);
const ART = { html: 'text/html', js: 'text/javascript', css: 'text/css', png: 'image/png', woff2: 'font/woff2', webmanifest: 'application/manifest+json' };
const server = createServer(async (q, a) => {
  const p = new URL(q.url, 'http://x').pathname.replace(/\/$/, '/index.html').slice(1);
  try { const d = await readFile(new URL(p, wurzel)); a.writeHead(200, { 'Content-Type': ART[p.split('.').pop()] ?? 'text/plain' }).end(d); } catch { a.writeHead(404).end(); }
}).listen(0);
await new Promise((ok) => server.once('listening', ok));
const ADRESSE = `http://localhost:${server.address().port}/`;

/** Mitteilungen und Wecker nachgestellt, alles andere ist echt */
const nachgestellt = () => {
  window.__netz = true; window.__rufe = []; window.__verlauf = [];
  let abo = null;
  const N = function () {}; N.permission = 'granted'; N.requestPermission = async () => N.permission;
  Object.defineProperty(window, 'Notification', { value: N, configurable: true });
  window.PushManager ??= function () {};
  const pm = { getSubscription: async () => abo, subscribe: async (o) => (abo = { endpoint: 'https://web.push.apple.com/test', options: o, toJSON: () => ({ endpoint: 'https://web.push.apple.com/test', keys: {} }), unsubscribe: async () => { abo = null; } }) };
  Object.defineProperty(ServiceWorkerRegistration.prototype, 'pushManager', { get: () => pm, configurable: true });
  Object.defineProperty(Navigator.prototype, 'canShare', { value: () => false, configurable: true });
  Object.defineProperty(Clipboard.prototype, 'readText', { value: async () => window.__kopiert ?? (() => { throw new Error('nichts'); })(), configurable: true });
  const echt = window.fetch;
  window.fetch = async (u, o) => {
    if (!String(u).includes('supabase')) return echt(u, o);
    if (!window.__netz) throw new TypeError('netz');
    const d = JSON.parse(o.body); window.__rufe.push(d.aktion);
    const j = (x, status = 200) => new Response(JSON.stringify(x), { status });
    if (d.aktion === 'oeffentlich') return j({ schluessel: 'BAAA' });
    if (d.aktion === 'anmelden') return d.code.toUpperCase().replace('-', '') === 'ABCD2345' ? j({ schluessel: 's' }) : j({ fehler: 'code' }, 403);
    if (d.aktion === 'stand') return j({ an: true, verlauf: window.__verlauf });
    return j({ ok: true });
  };
};

async function oeffne(browser, name, { breite = 390, zeit = '2027-01-04T09:01:00' } = {}) {
  const k = await browser.newContext({ viewport: { width: breite, height: breite < 360 ? 568 : 844 }, deviceScaleFactor: 2, locale: 'de-DE', timezoneId: 'Europe/Berlin', acceptDownloads: true });
  await k.addInitScript(nachgestellt);
  const s = await k.newPage(), fehler = [];
  s.setDefaultTimeout(6000);
  s.on('pageerror', (e) => fehler.push(e.message));
  s.on('console', (m) => m.type() === 'error' && !/Refused to apply a stylesheet/.test(m.text()) && fehler.push(m.text()));
  let nr = 0;
  const m = {
    s, k, fehler,
    uhr: (t) => s.clock.setFixedTime(new Date(`${t}+01:00`)),
    titel: (t) => s.getByRole('heading', { name: t, level: 1 }).waitFor(),
    tipp: (t, genau = true) => s.getByRole('button', { name: t, exact: genau }).first().click(),
    da: (t) => s.getByText(t).first().waitFor(),
    weg: async (t) => assert.equal(await s.getByText(t).filter({ visible: true }).count(), 0, `„${t}“ sollte weg sein`),
    posten: () => s.locator('.abhaken .text').allTextContents(),
    async schau(was) { // Bild und Prüfung: nichts ragt hinaus, alles lässt sich treffen
      await s.evaluate(() => document.fonts.ready);
      if (bilder) await s.screenshot({ path: join(bilder, `${name}-${String(++nr).padStart(2, '0')}-${was}.png`), fullPage: !(await s.locator('dialog').count()) });
      const maengel = await s.evaluate(() => {
        const aus = [], b = innerWidth;
        if (document.documentElement.scrollWidth > b) aus.push(`Seite zu breit: ${document.documentElement.scrollWidth}`);
        for (const e of document.querySelectorAll('button, input:not([hidden]), textarea, summary')) {
          const r = e.getBoundingClientRect(), t = (e.textContent || e.id).slice(0, 40);
          if (!r.width) continue;
          if (r.left < 0 || r.right > b + .5) aus.push(`ragt hinaus: ${t}`);
          if (r.height < 43.5) aus.push(`zu klein zum Treffen (${Math.round(r.height)}): ${t}`);
          if (e.scrollWidth > e.clientWidth + 1 && !e.matches('input, textarea')) aus.push(`Text läuft über: ${t}`);
        }
        return aus;
      });
      assert.deepEqual(maengel, [], was);
    },
    async ende() { assert.deepEqual(fehler, []); await k.close(); },
  };
  await m.uhr(zeit);
  return m;
}
const ohneMitteilungen = async (m) => { await m.s.goto(ADRESSE); await m.titel('Jeden Morgen um 9'); await m.tipp('Ohne Mitteilungen weiter'); };
const einsortieren = async (m, liste) => {
  await m.titel('Dein Zettel ist noch leer'); await m.tipp('Mehrere Aufgaben einfügen');
  await m.s.getByLabel('Mehrere Aufgaben').fill(liste.map(([t]) => `- ${t}`).join('\n'));
  await m.tipp(/übernehmen$/, false);
  for (const [t, art] of liste) { await m.titel(t); await m.tipp(art === 'klein' ? /^Klein/ : /^Groß/, false); }
  await m.titel('Alles einsortiert');
};
const KLEIN = ['Fenster putzen', 'Batterien kaufen', 'Zahnarzt anrufen', 'Keller fegen', 'Buch zurückgeben', 'Pflanzen gießen'].map((t) => [t, 'klein']);

const ablaeufe = {
  async 'erster-Tag'(m) {
    const { s, titel, tipp, da, schau } = m;
    await s.goto(ADRESSE); await titel('Jeden Morgen um 9'); await schau('einrichten');
    await tipp('Mitteilungen erlauben'); await da('acht Zeichen');
    await s.getByLabel('Dein Code').fill('FALSCH99'); await tipp('Mitteilungen erlauben'); await da('passt nicht');
    await s.evaluate(() => { __netz = false; }); await tipp('Mitteilungen erlauben'); await da('keine Verbindung');
    await s.evaluate(() => { __netz = true; }); await s.getByLabel('Dein Code').fill('abcd-2345'); await s.keyboard.press('Enter');
    await titel('Eingerichtet'); await tipp('Weiter'); await titel('Dein Zettel ist noch leer'); await schau('leer');
    await tipp('Mehrere Aufgaben einfügen'); await schau('einfuegen-leer');
    await tipp('Kopierte Liste einsetzen'); await da('Halte den Finger');
    await s.evaluate(() => { window.__kopiert = '- Fenster putzen\n- Regal bauen\n\n- fenster putzen\n- Alte Zeitungen\n- Garten planen\n- Batterien kaufen\n- Zahnarzt anrufen'; });
    await tipp('Kopierte Liste einsetzen'); await tipp('6 Aufgaben übernehmen');
    await titel('Fenster putzen'); await schau('sortieren'); await tipp(/^Groß/, false);
    await titel('Regal bauen'); await tipp('Einen zurück'); await titel('Fenster putzen'); await tipp(/^Klein/, false);
    await titel('Regal bauen'); await tipp(/^Groß/, false);
    await titel('Alte Zeitungen'); await tipp('Brauche ich nicht mehr'); await titel('Garten planen'); await tipp('Einen zurück'); await titel('Alte Zeitungen'); await tipp('Brauche ich nicht mehr');
    await titel('Garten planen'); await tipp('Später weitermachen'); await titel('Wie viel Zeit'); await tipp(/^Normal/, false);
    assert.deepEqual(await m.posten(), ['Fenster putzen']); await da('Etwas Großes aussuchen'); await schau('zettel-wartet');
    await tipp(/^3 neue Aufgaben warten/, false); await titel('Garten planen'); await tipp(/^Groß/, false); await tipp(/^Klein/, false); await tipp(/^Klein/, false);
    await titel('Alles einsortiert'); await da('2 kleine und 1 große Aufgabe'); await schau('sortiert');
    await tipp('Großes für diese Woche aussuchen'); await titel('Was ist dir diese Woche'); await tipp(/^Regal/, false); await tipp(/^Garten/, false); await da('2 von höchstens 3'); await schau('auswahl'); await tipp('Weiter');
    await titel('erste kleine Schritt'); await da('1 von 2'); await schau('schritt'); await tipp('Merken'); await da('Schreib erst'); await s.getByLabel('Was ist der erste').fill('Bretter ausmessen'); await tipp('Merken');
    await da('2 von 2'); await tipp('Weiß ich nicht'); await titel('Macht nichts'); await tipp('Weiter');
    await titel('Montag'); assert.deepEqual(await m.posten(), ['Bretter ausmessen', 'Fenster putzen', 'Batterien kaufen']); await schau('zettel');
    await tipp(/^Fenster/, false); await tipp(/^Bretter ausmessen Schritt/, false); await schau('zettel-abgehakt');
    await tipp('Nächsten Schritt festlegen'); await titel('nächste kleine Schritt'); await da('Erledigt: Bretter ausmessen'); await schau('naechster-schritt');
    await s.getByLabel('Was ist der nächste').fill('Holz kaufen'); await s.keyboard.press('Enter'); await tipp('Merken'); await da('ab morgen mit: Holz kaufen');
    await tipp('Fertig für heute'); await titel('Das war’s'); await da('Morgen um 9 kommt'); await da('Geht zurück in den Vorrat'); await schau('feierabend');
    await s.reload(); await titel('Das war’s'); await tipp('Doch noch weitermachen'); await tipp(/^Batterien/, false); await da('Alles abgehakt');
    await m.uhr('2027-01-05T01:30:00'); await s.reload(); await titel('Montag'); // nach Mitternacht gilt noch der alte Tag
    await m.uhr('2027-01-05T09:02:00'); await s.goto(`${ADRESSE}?von=mitteilung`); await titel('Wie viel Zeit'); assert.equal(new URL(s.url()).search, '');
    await tipp(/^Viel/, false); await titel('Dienstag'); assert.deepEqual(await m.posten(), ['Holz kaufen', 'Zahnarzt anrufen']);
    await tipp(/^Holz/, false); await tipp('Nächsten Schritt festlegen'); await tipp('Ganz fertig'); await titel('ist geschafft'); await tipp('Weiter'); await da('Ganz geschafft!'); await schau('ganz-geschafft');
    await m.uhr('2027-01-06T09:02:00'); await s.reload(); await titel('Wie viel Zeit'); await tipp(/^Normal/, false);
    await da('Was ist der nächste kleine Schritt?'); await schau('luecke'); await tipp(/^Garten planen/, false); await s.getByLabel('Was ist der erste').fill('Beet skizzieren'); await tipp('Merken');
    assert.deepEqual(await m.posten(), ['Beet skizzieren', 'Zahnarzt anrufen']);
  },

  async alltag(m) {
    const { s, titel, tipp, da, schau } = m;
    await ohneMitteilungen(m); await einsortieren(m, [...KLEIN, ['Schuppen aufräumen', 'gross']]); await tipp('Zum Zettel für heute');
    await titel('Wie viel Zeit'); await schau('zeit'); await tipp(/^Viel/, false); await schau('zettel-viel');
    await tipp('Fenster putzen tauschen'); await s.getByRole('dialog').waitFor(); await schau('tauschen'); await tipp('Doch behalten');
    await tipp('Fenster putzen tauschen'); await s.mouse.click(100, 40); assert.equal(await s.getByRole('dialog').count(), 0);
    await tipp('Fenster putzen tauschen'); await tipp('Pflanzen gießen'); assert.deepEqual(await m.posten(), ['Pflanzen gießen', 'Batterien kaufen', 'Zahnarzt anrufen', 'Keller fegen']);
    await tipp('Keller fegen tauschen'); await tipp('Heute ganz weglassen'); assert.equal((await m.posten()).length, 3);
    await tipp('Zeit ändern'); await tipp(/^Wenig/, false); assert.deepEqual(await m.posten(), ['Pflanzen gießen']);
    await tipp('Neue Aufgabe reinwerfen'); await titel('Was ist zu tun'); await tipp(/^Klein/, false); await da('Schreib erst auf'); await schau('reinwerfen');
    await s.getByLabel('Was ist zu tun').fill('Paket zur Post'); await s.getByLabel('Bis wann').fill('2027-01-04'); await tipp(/^Klein/, false); await da('steht schon auf deinem Zettel'); await schau('gespeichert');
    await tipp('Noch eine Aufgabe'); await s.getByLabel('Was ist zu tun').fill('Lampe reparieren'); await tipp(/^Klein/, false); await tipp('Gleich auf den Zettel für heute');
    assert.deepEqual(await m.posten(), ['Pflanzen gießen', 'Paket zur Post', 'Lampe reparieren']); await da('bis heute');
    await tipp('Neue Aufgabe reinwerfen'); await s.getByLabel('Was ist zu tun').fill('Fotobuch gestalten'); await tipp(/^Groß/, false); await tipp('Diese Woche angehen'); await s.getByLabel('Was ist der erste').fill('Bilder aussuchen'); await tipp('Merken'); await titel('Montag');
    await tipp('Alle Aufgaben'); await titel('Alle Aufgaben'); await da('Als Nächstes: Bilder aussuchen'); await schau('alle');
    await s.getByLabel('Aufgaben durchsuchen').fill('bilder'); await m.weg('Keller fegen'); await da('Fotobuch gestalten'); await s.getByLabel('Aufgaben durchsuchen').fill('gibtsnicht'); await da('Dazu gibt es keine');
    await s.getByLabel('Aufgaben durchsuchen').fill('keller'); await tipp(/^Keller/, false); await titel('Aufgabe ändern'); await schau('aendern');
    await s.getByLabel('Was ist zu tun').fill('Keller fegen und wischen'); await s.getByLabel('Bis wann').fill('2027-01-08'); await tipp('Speichern'); await da('Keller fegen und wischen'); await da('Bis Freitag');
    await tipp(/^Keller/, false); await tipp('Groß'); await s.getByLabel('Nächster kleiner Schritt').fill('Besen suchen'); await schau('aendern-gross'); await tipp('Speichern'); await da('Als Nächstes: Besen suchen');
    await s.getByLabel('Aufgaben durchsuchen').fill(''); await tipp(/^Lampe/, false); await tipp('Aufgabe löschen'); await schau('loeschen'); await tipp('Behalten'); await tipp('Aufgabe löschen'); await tipp('Löschen'); await titel('Alle Aufgaben'); await m.weg('Lampe reparieren');
    await tipp(/^Buch/, false); await tipp('Ist schon erledigt'); await s.getByText('Zuletzt erledigt').click(); await da('Erledigt am Montag, 4. Januar'); await schau('alle-erledigt');
    await tipp(/^Buch/, false); await titel('Buch zurückgeben'); await tipp('Doch noch offen'); await m.weg('Zuletzt erledigt');
    await tipp('Zurück zum Zettel'); assert.deepEqual(await m.posten(), ['Pflanzen gießen', 'Paket zur Post']);
    // Die App bleibt über Nacht offen
    await m.uhr('2027-01-05T09:00:00'); await tipp('Neue Aufgabe reinwerfen'); await tipp('Zurück zum Zettel'); await titel('Wie viel Zeit');
  },

  async sicherung(m) {
    const { s, titel, tipp, da, schau } = m;
    await ohneMitteilungen(m); await einsortieren(m, KLEIN.slice(0, 3)); await tipp('Zum Zettel für heute'); await tipp(/^Normal/, false); await tipp(/^Fenster/, false);
    await tipp('Fertig für heute'); await da('Morgen wartet hier'); await da('noch nie gesichert'); await tipp('Jetzt sichern'); await titel('Sicherung'); await da('Noch nie'); await schau('sicherung');
    const [datei] = await Promise.all([s.waitForEvent('download'), tipp('Jetzt sichern')]);
    assert.equal(datei.suggestedFilename(), 'Tageszettel 2027-01-04.json'); await da('Heute');
    const pfad = join(tmpdir(), `tageszettel-klick-${process.pid}-${Math.random()}.json`);
    await datei.saveAs(pfad); assert.doesNotMatch(readFileSync(pfad, 'utf8'), /schluessel/);
    await tipp('Zurück'); await titel('Das war’s'); await m.weg('noch nie gesichert');
    await tipp('Neue Aufgabe reinwerfen'); await s.getByLabel('Was ist zu tun').fill('Kommt nach der Sicherung'); await tipp(/^Klein/, false); await tipp('Zurück zum Zettel');
    await s.reload(); await titel('Das war’s'); await tipp('Doch noch weitermachen'); await tipp('Alle Aufgaben'); await tipp('Sicherung');
    await s.locator('input[type=file]').setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"art":"etwas anderes"}') }); await da('keine Sicherung');
    await s.locator('input[type=file]').setInputFiles(pfad); await da('Darin sind 2 offene Aufgaben. Deine 3 jetzigen'); await schau('laden'); await tipp('Alles lassen, wie es ist');
    await s.locator('input[type=file]').setInputFiles(pfad); await tipp('Laden und ersetzen'); await titel('Das war’s'); await tipp('Doch noch weitermachen'); await tipp('Alle Aufgaben'); await m.weg('Kommt nach der Sicherung');
    writeFileSync(pfad, '');
  },

  async 'sofort-zu'(m) { // Abhaken und die App im selben Moment schließen: Das Häkchen muss trotzdem da sein
    const { s, tipp } = m;
    await ohneMitteilungen(m); await einsortieren(m, KLEIN.slice(0, 1)); await tipp('Zum Zettel für heute'); await tipp(/^Wenig/, false);
    for (let i = 0; i < 12; i++) {
      await s.locator('.abhaken').waitFor(); await s.waitForTimeout(80);
      const an = await s.evaluate(() => { document.querySelector('.abhaken').click(); const neu = document.querySelector('.abhaken').getAttribute('aria-pressed'); location.reload(); return neu; });
      await s.waitForTimeout(80); await s.locator('.abhaken').waitFor();
      assert.equal(await s.locator('.abhaken').getAttribute('aria-pressed'), an, `Häkchen verloren, Versuch ${i + 1}`);
    }
  },

  async mitteilungen(m, art) {
    const { s, titel, tipp, da, schau } = m;
    await s.goto(ADRESSE); await s.getByLabel('Dein Code').fill('ABCD2345'); await tipp('Mitteilungen erlauben'); await tipp('Probe schicken'); await s.waitForFunction(() => __rufe.includes('probe')); await tipp('Weiter');
    await tipp('Eine Aufgabe reinwerfen'); await s.getByLabel('Was ist zu tun').fill('Tee kaufen'); await tipp(/^Klein/, false); await tipp('Zurück'); await titel('Wie viel Zeit'); await tipp(/^Wenig/, false);
    await s.goto(`${ADRESSE}?von=mitteilung`); await titel('Montag');
    await s.evaluate(() => { __verlauf = [{ art: 'morgens', tag: '2027-01-03', uhr: '9:05', ok: false }, { art: 'morgens', tag: '2027-01-04', uhr: '9:00', ok: true }]; });
    await tipp('Alle Aufgaben'); await tipp('Mitteilungen'); await da(/Um 9:00 geschickt, um 9:01 geöffnet/); await da('Um 9:05 nicht zugestellt'); await schau('mitteilungen');
    if (art === 'chromium') { // Start ganz ohne Netz
      await s.evaluate(() => navigator.serviceWorker.ready); await m.k.setOffline(true); await s.reload(); await titel('Montag'); assert.deepEqual(await m.posten(), ['Tee kaufen']); await m.k.setOffline(false);
      await tipp('Alle Aufgaben'); await tipp('Mitteilungen');
    }
    await tipp('Ausschalten'); await s.getByRole('dialog').getByRole('button', { name: 'Ausschalten' }).click(); await titel('Mitteilungen sind aus');
    await s.reload(); await titel('Montag'); assert.deepEqual(await m.posten(), ['Tee kaufen']); // die Aufgaben bleiben erreichbar
    const fremd = await m.k.newPage(); await fremd.goto(ADRESSE.replace('localhost', '127.0.0.1')); await fremd.getByRole('heading', { name: 'Leg den Tageszettel' }).waitFor();
  },

  async 'kleines-iPhone'(m) { // schmaler Bildschirm und sehr lange Aufgaben
    const { s, titel, tipp, schau } = m, lang = 'Unterlagen für die Steuererklärung heraussuchen und die Krankenversicherungsbescheinigung anfordern', wort = 'Donaudampfschifffahrtsgesellschaftskapitänsmützenreinigung';
    await ohneMitteilungen(m); await schau('leer'); await einsortieren(m, [[lang, 'klein'], [wort, 'klein'], [`Groß: ${lang}`, 'gross'], ['Tee', 'klein'], ['Brot', 'klein'], [`${wort} 2`, 'klein']]);
    await tipp('Großes für diese Woche aussuchen'); await tipp(/^Groß:/, false); await schau('auswahl'); await tipp('Weiter'); await schau('schritt'); await s.getByLabel('Was ist der erste').fill(lang); await tipp('Merken'); await tipp(/^Viel/, false); await schau('zettel');
    await tipp(/tauschen$/, false); await schau('tauschen'); await tipp('Doch behalten'); await tipp('Alle Aufgaben'); await titel('Alle Aufgaben'); await schau('alle'); await tipp(/^Groß:/, false); await schau('aendern'); await tipp('Zurück'); await tipp('Sicherung'); await schau('sicherung');
  },
};

let schlecht = 0;
try {
  await Promise.all(['chromium', 'webkit'].map(async (art) => {
    const b = await pw[art].launch();
    await Promise.all(Object.entries(ablaeufe).map(async ([name, tun]) => {
      const m = await oeffne(b, `${art}-${name}`, { breite: name === 'kleines-iPhone' ? 320 : 390 });
      try { await tun(m, art); await m.ende(); console.log('bestanden', art, name); } catch (e) {
        schlecht++;
        console.log('FEHLER   ', art, name, '\n   ', (e.stack ?? String(e)).split('\n').filter((z) => /klick\.mjs|Error|Call|waiting|[+-] /.test(z)).slice(0, 9).join('\n    '), m.fehler.length ? `\n    ${m.fehler.join('\n    ')}` : '');
        if (bilder) await m.s.screenshot({ path: join(bilder, `FEHLER-${art}-${name}.png`) }).catch(() => {});
      }
    }));
    await b.close();
  }));
} finally { server.close(); }
process.exitCode = schlecht ? 1 : 0;
