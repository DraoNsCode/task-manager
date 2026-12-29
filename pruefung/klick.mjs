// Bedient die App in zwei Browsern wie ein Mensch und spielt dabei mehrere Tage durch.
// Braucht playwright-core: PLAYWRIGHT=<Ordner mit node_modules> npm run klick -- [Ordner für Bilder] [nur diese Abläufe]
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const pw = createRequire(join(process.env.PLAYWRIGHT ?? process.cwd(), 'x.js'))('playwright-core');
const [,, bilder, ...nur] = process.argv;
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
  window.__netz = true; window.__rufe = []; window.__verlauf = []; window.__post ??= JSON.parse(localStorage.__post ?? '[]');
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
    if (d.aktion === 'post') return j({ post: window.__post });
    if (d.aktion === 'abgeholt') { window.__post = window.__post.filter((p) => !d.ids.includes(p.id)); localStorage.__post = JSON.stringify(window.__post); }
    return j({ ok: true });
  };
};

async function oeffne(browser, name, { breite = 390, dunkel = false, zeit = '2027-01-04T09:01:00' } = {}) {
  const k = await browser.newContext({ viewport: { width: breite, height: breite < 360 ? 568 : 844 }, deviceScaleFactor: 2, colorScheme: dunkel ? 'dark' : 'light', locale: 'de-DE', timezoneId: 'Europe/Berlin', acceptDownloads: true });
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
    async schau(was) { // Bild und Prüfung: nichts ragt hinaus, alles lässt sich treffen und lesen
      await s.evaluate(() => document.fonts.ready);
      if (bilder) await s.screenshot({ path: join(bilder, `${name}-${String(++nr).padStart(2, '0')}-${was}.png`), fullPage: !(await s.locator('dialog').count()) });
      const maengel = await s.evaluate(() => {
        const aus = [], b = innerWidth, kaputt = /\[object|undefined|null|NaN|Invalid/.exec(document.body.innerText);
        if (kaputt) aus.push(`Unsinn im Text: ${kaputt[0]}`);
        if (document.documentElement.scrollWidth > b) aus.push(`Seite zu breit: ${document.documentElement.scrollWidth}`);
        for (const e of document.querySelectorAll('button, input:not([hidden]), textarea, summary')) {
          const r = e.getBoundingClientRect(), t = (e.textContent || e.id).slice(0, 40);
          if (!r.width) continue;
          if (r.left < 0 || r.right > b + .5) aus.push(`ragt hinaus: ${t}`);
          if (r.height < 43.5) aus.push(`zu klein zum Treffen (${Math.round(r.height)}): ${t}`);
          if (e.scrollWidth > e.clientWidth + 1 && !e.matches('input, textarea')) aus.push(`Text läuft über: ${t}`);
        }
        // Schrift muss sich vom Grund darunter abheben, hell wie dunkel
        const zahlen = (f) => (f.match(/[\d.]+/g) ?? []).map(Number);
        const helle = ([r, g, b]) => [r, g, b].map((x) => x / 255).map((x) => (x <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4)).reduce((n, x, i) => n + x * [.2126, .7152, .0722][i], 0);
        for (const e of document.querySelectorAll('#app *, dialog *')) {
          if (!e.checkVisibility() || ![...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) || e.closest('.nur-vorlesen')) continue;
          let grund = e;
          while (grund && (zahlen(getComputedStyle(grund).backgroundColor)[3] ?? 1) === 0) grund = grund.parentElement;
          const [x, y] = [helle(zahlen(getComputedStyle(e).color)), helle(zahlen(getComputedStyle(grund ?? document.documentElement).backgroundColor))];
          const k = (Math.max(x, y) + .05) / (Math.min(x, y) + .05);
          if (k < 4.5) aus.push(`schlecht zu lesen (${k.toFixed(1)}): ${e.textContent.slice(0, 30)}`);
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
    await ohneMitteilungen(m); await einsortieren(m, [...KLEIN, ['Schuppen ausmisten', 'gross']]); await tipp('Zum Zettel für heute');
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

  async sonntag(m, art) { // Eine Woche leben, dann planen: 21 Uhr, Altes, Auswahl, Schritte, Sichern
    const { s, titel, tipp, da, schau } = m;
    await s.goto(ADRESSE); await s.getByLabel('Dein Code').fill('ABCD2345'); await tipp('Mitteilungen erlauben'); await tipp('Weiter');
    await einsortieren(m, [...KLEIN, ['Regal bauen', 'gross'], ['Garten planen', 'gross'], ['Schuppen ausmisten', 'gross'], ['Fotobuch gestalten', 'gross']]);
    await tipp('Großes für diese Woche aussuchen'); await tipp(/^Regal/, false); await tipp('Weiter'); await s.getByLabel('Was ist der erste').fill('Bretter ausmessen'); await tipp('Merken');
    // Wer am Montag nicht geplant hat, bekommt einen leisen Hinweis, am Dienstag nicht mehr
    await da('Diese Woche noch planen'); await tipp(/^Viel/, false); await tipp(/^Fenster/, false); await da('Diese Woche noch planen');
    for (let t = 5; t <= 9; t++) { await m.uhr(`2027-01-0${t}T09:00:00`); await s.reload(); await titel('Wie viel Zeit'); await m.weg('Diese Woche noch planen'); await tipp(/^Viel/, false); await titel(/tag|Mittwoch/); }
    await m.uhr('2027-01-10T11:00:00'); await s.reload(); await tipp(/^Wenig/, false); await da('Die nächste Woche planen'); await schau('sonntag-mittag');
    // Von Claude liegt etwas im Briefkasten
    await s.evaluate(() => { localStorage.__post = JSON.stringify([{ id: 'p1', text: 'Reifen wechseln', bis: '2027-01-15' }, { id: 'p2', text: 'Regal bauen', bis: null }]); });
    await m.uhr('2027-01-10T21:00:30'); await s.goto(`${ADRESSE}?von=sonntag`); await titel('Zeit für deine nächste Woche'); await da('Diese Woche geschafft: 1'); await schau('start');
    await s.waitForFunction(() => __post.length === 0);
    await tipp('Erst zum Zettel von heute'); await titel('Sonntag'); await da('Eine neue Aufgabe wartet'); await s.reload(); await titel('Zeit für deine nächste');
    await tipp('Los geht’s'); await titel('Reifen wechseln'); await tipp(/^Klein/, false); await tipp('Weiter');
    // Alles stand mehrmals auf dem Zettel: höchstens fünf Fragen
    await da('Frage 1 von 5'); await da('-mal auf dem Zettel'); await titel('Regal bauen'); await schau('altes-gross');
    await tipp('Kleineren Schritt festlegen'); await titel('kleinerer Schritt'); await da('Bisher: Bretter ausmessen'); await schau('kleinerer-schritt'); await s.getByLabel('kleinerer').fill('Zollstock suchen'); await tipp('Merken');
    await da('Frage 2 von 5'); const zweite = await s.locator('h1').textContent(); await schau('altes-klein'); await tipp('Streichen'); await da('Frage 3 von 5'); await tipp('Einen zurück'); await titel(zweite); await tipp('In kleine Schritte teilen'); await tipp('Überspringen');
    const dritte = await s.locator('h1').textContent(); await tipp('Vier Wochen Pause'); await tipp('Nächste Woche angehen'); await tipp('Schon erledigt');
    await titel('Altes ist geklärt'); await schau('geklaert'); await tipp('Woche aussuchen'); await titel('Was ist dir nächste Woche wichtig'); await da('2 von höchstens 3'); await schau('auswahl');
    await tipp(/^Garten/, false); await tipp(/^Schuppen/, false); await da('zu viel'); await tipp('Weiter');
    for (let i = 1; i <= 2; i++) { await da(`${i} von 2`); await s.getByLabel('Was ist der erste').fill(`Erster Schritt ${i}`); await tipp('Merken'); }
    await titel('Deine Woche steht'); await da('11. bis 17. Januar'); await da('Nächster Schritt: Zollstock suchen'); await da('bis Freitag'); await schau('woche-steht');
    const [datei] = await Promise.all([s.waitForEvent('download'), tipp('Sichern und fertig')]); assert.equal(datei.suggestedFilename(), 'Tageszettel 2027-01-10.json');
    await titel('Schönen Abend'); await da('Morgen um 9 kommt dein Zettel'); await schau('bis-morgen'); await tipp('Zum Zettel von heute'); await titel('Das war’s'); await m.weg('Woche planen');
    await m.uhr('2027-01-11T09:01:00'); await s.goto(`${ADRESSE}?von=mitteilung`); await titel('Wie viel Zeit'); await m.weg('Diese Woche noch planen'); await tipp(/^Viel/, false); assert.deepEqual(await m.posten(), ['Erster Schritt 2', 'Keller fegen', 'Reifen wechseln', 'Pflanzen gießen']); await m.weg(dritte);
    await tipp('Alle Aufgaben'); await da('Kommt später wieder'); await da('Ab 7. Februar'); await schau('alle'); await tipp(dritte, false); await da('Kommt erst ab 7. Februar'); await schau('pause'); await tipp('Jetzt schon'); await m.weg('Kommt später wieder');
    await tipp('Rückblick'); await titel('Rückblick'); await da('Zettel an 7 Tagen'); await da('Zettel an 1 Tag, Woche geplant'); await s.getByText('2 geschafft').click(); await schau('rueckblick');
    await s.evaluate(() => { __verlauf = [{ art: 'sonntag', tag: '2027-01-10', uhr: '21:00', ok: true }, { art: 'morgens', tag: '2027-01-11', uhr: '9:00', ok: true }]; });
    await tipp('Zurück'); await tipp('Mitteilungen'); await da('Um 21:00 geschickt, um 21:00 geöffnet'); await da('Um 9:00 geschickt, um 9:01 geöffnet');
    // „Heute nicht“ gilt für den Abend, montags lässt es sich nachholen
    await m.uhr('2027-01-17T21:30:00'); await s.goto(ADRESSE); await titel('Zeit für deine nächste'); await tipp('Heute nicht'); await titel('Wie viel Zeit'); await s.reload(); await titel('Wie viel Zeit');
    await m.uhr('2027-01-18T09:00:00'); await s.reload(); await tipp('Diese Woche noch planen'); await titel('Zeit für deine Woche'); await tipp('Los geht’s'); await da('Was machen wir damit?'); await tipp('Später weitermachen'); await titel('Wie viel Zeit');
  },

  async briefkasten(m) { // Post kommt an, ohne zu stören, und auch dann nur einmal, wenn das Leeren scheitert
    const { s, titel, tipp, da } = m;
    await s.goto(ADRESSE); await s.evaluate(() => { localStorage.__post = JSON.stringify([{ id: 'a', text: 'Brief einwerfen', bis: '2027-01-04' }]); });
    await s.reload(); await s.getByLabel('Dein Code').fill('ABCD2345'); await tipp('Mitteilungen erlauben'); await tipp('Weiter'); await titel('Dein Zettel ist noch leer');
    await s.reload(); await titel('Brief einwerfen'); await tipp(/^Klein/, false); await tipp('Zum Zettel für heute'); await tipp(/^Wenig/, false); assert.deepEqual(await m.posten(), ['Brief einwerfen']);
    await s.evaluate(() => { localStorage.__post = JSON.stringify([{ id: 'a', text: 'Brief einwerfen', bis: null }, { id: 'b', text: 'Tee kaufen', bis: null }]); }); await s.reload(); await da('Eine neue Aufgabe wartet');
    await tipp('Neue Aufgabe reinwerfen'); await s.getByLabel('Was ist zu tun').fill('halb geschr'); // mitten im Schreiben stört nichts
    await m.uhr('2027-01-04T09:05:00'); await s.evaluate(() => { window.__post = [{ id: 'c', text: 'Neu von Claude', bis: null }]; document.dispatchEvent(new Event('visibilitychange')); });
    await s.waitForFunction(() => __post.length === 0); assert.equal(await s.getByLabel('Was ist zu tun').inputValue(), 'halb geschr');
    await tipp('Zurück zum Zettel'); await da('2 neue Aufgaben warten');
    await m.uhr('2027-01-04T09:10:00'); await s.evaluate(() => { window.__post = [{ id: 'd', text: 'Noch eine', bis: null }]; document.dispatchEvent(new Event('visibilitychange')); }); await da('3 neue Aufgaben warten');
    // Ohne Netz bleibt alles bedienbar
    await m.uhr('2027-01-04T09:15:00'); await s.evaluate(() => { __netz = false; document.dispatchEvent(new Event('visibilitychange')); }); await tipp(/^Brief/, false); await da('Alles abgehakt');
  },

  async wiederkehrend(m) {
    const { s, titel, tipp, da, schau } = m;
    await ohneMitteilungen(m); await tipp('Eine Aufgabe reinwerfen'); await s.getByLabel('Was ist zu tun').fill('Pflanzen gießen'); await tipp(/^Klein/, false); await s.getByLabel('Kommt wieder').selectOption({ label: 'jede Woche' }); await schau('gespeichert');
    await tipp('Noch eine Aufgabe'); await s.getByLabel('Was ist zu tun').fill('Tee kaufen'); await tipp(/^Klein/, false); await tipp('Zurück'); await tipp(/^Wenig/, false);
    await tipp(/^Pflanzen/, false); await da('kommt am 11. Januar wieder'); await schau('abgehakt');
    await tipp('Alle Aufgaben'); await s.getByText('Zuletzt erledigt').click(); await tipp(/^Pflanzen/, false); await da('Kommt am 11. Januar wieder'); await tipp('Zurück');
    await m.uhr('2027-01-05T09:00:00'); await s.reload(); await tipp(/^Viel/, false); assert.deepEqual(await m.posten(), ['Tee kaufen']);
    await tipp('Alle Aufgaben'); await da('Ab 11. Januar'); await tipp(/^Pflanzen/, false); assert.equal(await s.getByLabel('Kommt wieder').inputValue(), 'woche'); await schau('aendern'); await tipp('Groß'); assert.equal(await s.getByLabel('Kommt wieder').isVisible(), false); await tipp('Zurück');
    await m.uhr('2027-01-11T09:00:00'); await s.reload(); await tipp(/^Wenig/, false); assert.deepEqual(await m.posten(), ['Pflanzen gießen']); await titel('Montag');
  },

  async ziele(m) { // Ziele anlegen, zuordnen, auf dem Zettel sehen, Fortschritt, erreichen. Dazu eigene Mengen.
    const { s, titel, tipp, da, schau } = m;
    await ohneMitteilungen(m); await einsortieren(m, [...KLEIN, ['Regal bauen', 'gross'], ['Garten planen', 'gross']]); await tipp('Zum Zettel für heute'); await tipp(/^Normal/, false);
    await tipp(/^Wofür das alles/, false); await titel('Meine Ziele'); await schau('leer'); await tipp('Ziel hinzufügen'); await tipp('Speichern'); await da('Schreib erst dein Ziel');
    await s.getByLabel('Was willst du erreichen').fill('Garten, in dem man sitzen kann'); await schau('ziel'); await tipp('Speichern');
    await titel('Was bringt dich dahin'); await tipp(/^Garten planen/, false); await tipp(/^Pflanzen/, false); await tipp(/^Buch/, false); await tipp(/^Buch/, false); await schau('zuordnen'); await tipp('Speichern');
    await titel('Meine Ziele'); await da('Noch nichts dafür geschafft'); await tipp('Neue Aufgabe'); assert.notEqual(await s.getByLabel('Für dein Ziel').inputValue(), ''); await s.getByLabel('Was ist zu tun').fill('Samen kaufen'); await schau('reinwerfen'); await tipp(/^Klein/, false); await tipp('Zurück zum Zettel');
    await m.weg('Wofür das alles?'); await tipp('Alle Aufgaben'); await da('Ziel: Garten, in dem'); await tipp('Meine Ziele'); await da('Samen kaufen'); await schau('ziele');
    await tipp('Ziel hinzufügen'); await s.getByLabel('Was willst du erreichen').fill('Werkstatt fertig'); await tipp('Speichern'); await tipp('Zurück');
    await tipp('Zurück zum Zettel'); await tipp('Etwas Großes aussuchen', false); await da('Noch nichts dabei für: Garten, in dem man sitzen kann, Werkstatt fertig'); await tipp(/^Garten/, false); await da('Noch nichts dabei für: Werkstatt fertig'); await schau('auswahl'); await tipp('Weiter');
    await s.getByLabel('Was ist der erste').fill('Beet skizzieren'); await s.getByLabel('Wann und wo').fill('Nach dem Frühstück am Küchentisch'); await schau('schritt'); await tipp('Merken');
    await titel('Montag'); await da('Nach dem Frühstück am Küchentisch'); await schau('zettel'); await tipp(/^Beet/, false); await da('1 von 3 geschafft'); await tipp('Nächsten Schritt festlegen'); await s.getByLabel('Was ist der nächste').fill('Erde bestellen'); await tipp('Merken');
    await tipp(/^Fenster/, false); await tipp(/^Batterien/, false); await da('Geschafft!'); await da('Alles abgehakt'); await schau('alles-geschafft');
    await tipp('Noch Zeit? Eine Aufgabe mehr'); assert.equal((await m.posten()).length, 4); await m.weg('Geschafft!'); await s.locator('.abhaken').last().click(); await tipp('Fertig für heute'); await titel('Das war’s'); await da('Alles geschafft!'); await schau('feierabend');
    // Am nächsten Tag geht es mit dem nächsten Schritt fürs Ziel weiter
    await m.uhr('2027-01-05T09:00:00'); await s.reload(); await titel('Wie viel Zeit'); await tipp(/^Normal/, false); await da('2. Schritt für: Garten planen'); assert.equal(await s.locator('.posten .zielmarke').count(), 1);
    await tipp('Alle Aufgaben'); await tipp(/^Garten planen/, false); await s.getByText('Schon 1 Schritt geschafft').click(); await s.getByLabel('Wann und wo').fill('abends'); await schau('aendern'); await tipp('Speichern'); await tipp('Zurück zum Zettel'); await da('abends');
    // Planen geht an jedem Tag
    await tipp('Alle Aufgaben'); await tipp('Woche planen'); await titel('Zeit für deine Woche'); await da('Deine Ziele'); await schau('woche'); await tipp('Zurück zum Zettel');
    // Mengen
    await tipp('Zeit ändern'); await tipp('Mengen anpassen'); await titel('Wie viel passt'); await schau('mengen'); for (let i = 0; i < 6; i++) await tipp('Kleine Aufgaben mehr, Viel'); await tipp('Schritte von Großem mehr, Viel'); await tipp('Fertig'); await da('2 Schritte von Großem und 8 kleine Aufgaben'); await schau('zeit');
    await tipp('Zurück zum Zettel'); await tipp('Alle Aufgaben'); await tipp('Meine Ziele'); await da('dafür geschafft'); await tipp(/^Garten.*ändern$/, false); await tipp('Ziel erreicht'); await titel('Garten, in dem man sitzen kann'); await da('Dafür hast du'); await schau('erreicht'); await tipp('Weiter');
    await s.getByText('Schon erreicht').click(); await tipp('Werkstatt fertig ändern'); await tipp('Ziel löschen'); await schau('loeschen'); await tipp('Löschen'); await titel('Meine Ziele'); await m.weg('Werkstatt fertig'); await s.reload(); await titel('Dienstag');
  },

  async 'kaputter-Speicher'(m) { // Lässt sich der Stand nicht laden, darf nichts überschrieben werden
    const { s, titel, tipp, da } = m;
    await ohneMitteilungen(m); await einsortieren(m, KLEIN.slice(0, 2)); await tipp('Zum Zettel für heute'); await tipp(/^Normal/, false);
    await s.addInitScript(() => { const echt = IDBObjectStore.prototype.get; IDBObjectStore.prototype.get = function (k) { if (k === 'stand' && sessionStorage.kaputt) throw new Error('kaputt'); return echt.call(this, k); }; });
    await s.evaluate(() => { sessionStorage.kaputt = 1; }); await s.goto(`${ADRESSE}?von=sonntag`); await titel('lassen sich gerade nicht öffnen'); await m.schau('gestoert');
    await Promise.all([s.waitForEvent('load'), tipp('Noch einmal versuchen')]); await titel('lassen sich gerade nicht öffnen'); await s.evaluate(() => { sessionStorage.removeItem('kaputt'); }); await tipp('Noch einmal versuchen'); await titel('Montag'); assert.deepEqual(await m.posten(), ['Fenster putzen', 'Batterien kaufen']);
  },

  async 'kleines-iPhone'(m) { // schmaler Bildschirm und sehr lange Aufgaben
    const { s, titel, tipp, schau } = m, lang = 'Unterlagen für die Steuererklärung heraussuchen und die Krankenversicherungsbescheinigung anfordern', wort = 'Donaudampfschifffahrtsgesellschaftskapitänsmützenreinigung';
    await ohneMitteilungen(m); await schau('leer'); await einsortieren(m, [[lang, 'klein'], [wort, 'klein'], [`Groß: ${lang}`, 'gross'], ['Tee', 'klein'], ['Brot', 'klein'], [`${wort} 2`, 'klein']]);
    await tipp('Großes für diese Woche aussuchen'); await tipp(/^Groß:/, false); await schau('auswahl'); await tipp('Weiter'); await schau('schritt'); await s.getByLabel('Was ist der erste').fill(lang); await tipp('Merken'); await tipp(/^Viel/, false); await schau('zettel');
    await tipp(/tauschen$/, false); await schau('tauschen'); await tipp('Doch behalten'); await tipp('Alle Aufgaben'); await titel('Alle Aufgaben'); await schau('alle'); await tipp(/^Groß:/, false); await schau('aendern'); await tipp('Zurück'); await tipp('Sicherung'); await schau('sicherung');
  },
};

for (const name of ['alltag', 'ziele', 'sonntag']) ablaeufe[`${name}-dunkel`] = ablaeufe[name];

let schlecht = 0;
try {
  await Promise.all(['chromium', 'webkit'].map(async (art) => {
    const b = await pw[art].launch();
    await Promise.all(Object.entries(ablaeufe).filter(([name]) => !nur.length || nur.includes(name)).map(async ([name, tun]) => {
      const m = await oeffne(b, `${art}-${name}`, { breite: name === 'kleines-iPhone' ? 320 : 390, dunkel: name.endsWith('-dunkel') });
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
