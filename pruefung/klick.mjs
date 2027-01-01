// Bedient die App in echten Browsern wie ein Mensch, auf zwei nachgestellten Geräten.
// PLAYWRIGHT=<Ordner mit node_modules> npm run klick -- [Ordner für Bilder] [chromium|webkit] [Nummer eines Ablaufs]
import assert from 'node:assert/strict';
import { ausTagebuch, BOARD_ID, saeubere } from '../app/regeln.js';
import { AUFGABEN, board } from './beispiel.mjs';
import { ADRESSE, buehne, neuerServer, umstand } from './buehne.mjs';

const [,, bilder, welcher = 'chromium', nur] = process.argv;
const { fehler: alleFehler, geraet, zu } = await buehne(welcher, bilder);
const sortiert = (l) => l.map(saeubere).filter((e) => e?.art === 'aufgabe').sort((a, b) => a.id.localeCompare(b.id));
const vomServer = (s) => sortiert([...s.eintrag].map(([id, e]) => ({ id, ...e.daten })));
const MIT = { schluessel: 'alt-schluessel' };
const gefuellt = (...boards) => neuerServer([...AUFGABEN, ...(boards.length ? boards : [board()])]);
/** Auf dem Board oder in der einfachen Liste */
const texte = (wo) => wo.locator('.aufgabe .was, .liste .aufgabe > span').allInnerTexts();
const auf = (wo, text) => wo.locator('.aufgabe', { hasText: text });
const haken = (wo, t) => wo.getByRole('checkbox', { name: `${t}: erledigt` }).first();
const spaeter = (min) => Date.parse('2027-01-06T18:00:00+01:00') + min * 6e4;
const online = (s) => s.evaluate(() => dispatchEvent(new Event('online')));

const ablaeufe = {
  async 'Ohne Board: eintragen, abhaken, zurücknehmen, verbinden'() {
    const server = neuerServer();
    const g = await geraet(server);
    await g.bild('01-leer');
    await g.s.getByText('Hier steht noch nichts.').waitFor();
    assert.match(await g.s.locator('.hinweis').innerText(), /Nur auf diesem Gerät/);
    await g.knopf('Neue Aufgabe').click();
    assert.equal(await g.s.evaluate(() => document.activeElement.placeholder), 'Was ist zu tun?', 'Tastatur ist sofort bereit');
    await g.s.keyboard.type('Milch und Brot kaufen gehen');
    await g.s.keyboard.press('Enter');
    await g.s.getByText('Eingetragen: Milch und Brot kaufen gehen').waitFor();
    await g.s.keyboard.type('Rad putzen');
    await g.s.getByLabel('Frist').fill('2027-01-08');
    await g.bild('02-eintragen');
    await g.fertig(); // ohne „Eintragen“: der Text darf nicht verloren gehen
    assert.deepEqual(await texte(g.s), ['Rad putzen', 'Milch und Brot kaufen gehen'], 'Fristen zuerst');
    await haken(g.s, 'Rad putzen').click();
    await g.s.getByText('Erledigt.', { exact: true }).waitFor();
    assert.equal(await haken(g.s, 'Rad putzen').getAttribute('aria-checked'), 'true');
    await g.knopf('Zurücknehmen').click();
    assert.equal(await haken(g.s, 'Rad putzen').getAttribute('aria-checked'), 'false');
    await g.s.waitForTimeout(150);
    await g.neuLaden();
    assert.equal((await texte(g.s)).length, 2);
    await g.bild('03-liste');
    // Später verbinden: alles Bisherige wird gesichert
    await g.s.locator('.hinweis').click();
    await g.s.getByPlaceholder('Code').fill('falsch');
    await g.knopf('Verbinden').click();
    await g.s.getByText('Der Code stimmt nicht oder ist abgelaufen.').waitFor();
    await g.s.getByPlaceholder('Code').fill('abcd 2345');
    await g.knopf('Verbinden').click();
    await g.s.getByText(/Zuletzt gesichert heute/).waitFor();
    await g.bild('04-sicherung');
    assert.equal(vomServer(server).length, 2);
    await g.fertig();
    await g.s.waitForTimeout(100);
    assert.equal(await g.s.locator('.hinweis').count(), 0, 'der Hinweis verschwindet sofort');
    await g.k.close();
  },
  async 'Alle Bildschirme in drei Größen'() {
    for (const [name, groesse] of [['iphone', {}], ['klein', { breite: 320, hoehe: 568 }], ['pc', { breite: 1280, hoehe: 800 }]]) {
      const g = await geraet(gefuellt(), { ...groesse, ...MIT });
      assert.equal(await g.board.locator('.haken').count(), AUFGABEN.length);
      assert.equal(await g.s.locator('.liste').count(), 0);
      await g.bild(`10-${name}-board`);
      await g.knopf('Neue Aufgabe').click();
      await g.bild(`11-${name}-eintragen`);
      await g.fertig();
      await auf(g.board, 'Alte Möbel').click();
      await g.bild(`12-${name}-aufgabe`);
      await g.fertig();
      await auf(g.board, 'Sternkunde').click();
      await g.bild(`13-${name}-lesestoff`);
      await g.fertig();
      await g.knopf('Mehr').click();
      await g.ruhe();
      await g.bild(`14-${name}-mehr`);
      await g.knopf(/Notiz an Claude/).click();
      await g.bild(`15-${name}-notiz`);
      await g.knopf('Schließen', g.fenster()).click();
      await g.k.close();
    }
  },
  async 'Auf dem Board: abhaken, ändern, lesen, löschen, zurückholen'() {
    const server = gefuellt();
    const g = await geraet(server, MIT);
    // Beim Abhaken springt nichts weg, mit der Tastatur bleibt der Platz erhalten
    const reihe = await texte(g.board);
    await haken(g.board, 'Kette ölen').focus();
    await g.s.keyboard.press('Space');
    await g.board.locator('.fertig', { hasText: 'Kette ölen' }).waitFor();
    assert.deepEqual(await texte(g.board), reihe);
    assert.equal(await g.board.locator(':focus').getAttribute('aria-label'), 'Kette ölen: erledigt');
    await g.knopf('Zurücknehmen').click();
    await g.board.locator('.fertig').waitFor({ state: 'detached' });
    await haken(g.board, 'Kette ölen').click();
    await g.s.getByText('Erledigt.', { exact: true }).waitFor();
    // Was das Board sich merkt, bleibt beim Neuzeichnen
    await g.board.locator('.dreh').click();
    await g.board.getByText('Z bis A').waitFor();
    // Ändern gilt sofort
    await auf(g.board, 'Lektion 4').click();
    await g.s.getByLabel('Aufgabe', { exact: true }).last().fill('Lektion 5 vorbereiten');
    await g.s.getByLabel('Notiz').fill('Seite 40 fehlt');
    await g.s.getByLabel('Frist').fill('2027-01-14');
    await g.fertig();
    await auf(g.board, 'Lektion 5 vorbereiten').getByText('bis Do, 14. Jan.').waitFor();
    await g.board.getByText('Z bis A').waitFor();
    // Lesestand: auf dem Board und im Fenster
    await g.board.locator('.weiter').click();
    await auf(g.board, 'Sternkunde').getByText('bis Seite 30 gelesen, noch 50, etwa 3 am Tag').waitFor();
    await auf(g.board, 'Sternkunde').click();
    const zahl = g.s.getByLabel('Gelesen bis Seite');
    await g.knopf('Seite weiter').click();
    assert.equal(await zahl.inputValue(), '31');
    await zahl.fill('200');
    await zahl.press('Enter');
    assert.equal(await zahl.inputValue(), '80');
    await g.s.getByText('alles gelesen').waitFor();
    await zahl.fill('45');
    await g.fertig();
    await auf(g.board, 'Sternkunde').getByText('bis Seite 45 gelesen, noch 35').waitFor();
    // Erledigt aus dem Fenster heraus, löschen und zurückholen
    await auf(g.board, 'Kisten beschriften').click();
    await g.knopf('Erledigt', g.fenster()).click();
    await auf(g.board, 'Rücklicht prüfen').click();
    await g.knopf('Aufgabe löschen').click();
    await auf(g.board, 'Rücklicht prüfen').waitFor({ state: 'detached' });
    await g.knopf('Mehr').click();
    await g.knopf(/Erledigt und gelöscht/).click();
    await g.bild('22-archiv');
    await g.knopf('Rücklicht prüfen zurückholen').click();
    await g.fertig();
    await auf(g.board, 'Rücklicht prüfen').waitFor();
    await g.ruhe();
    // Notiz an Claude und Tagebuch
    await g.knopf('Mehr').click();
    await g.knopf(/Notiz an Claude/).click();
    await g.s.locator('dialog textarea').fill('Das Feld ist zu klein');
    await g.knopf('Merken').click();
    await g.knopf('Mehr').click();
    await g.knopf(/^Sicherung/).click();
    await g.knopf('Jetzt sichern').click();
    await g.s.getByText(/^Zuletzt gesichert/).waitFor(); // vorher steht dort „Sichert …“
    const zeilen = [...server.tagebuch.values()], arten = new Set(zeilen.map((z) => z.art)), tipps = new Set(zeilen.filter((z) => z.art === 'tipp').map((z) => z.daten.was));
    for (const art of ['besuch', 'gezeichnet', 'erste_handlung', 'tipp', 'ansicht', 'ansicht_zu', 'geaendert', 'notiz_an_claude']) assert.ok(arten.has(art), `Tagebuch: ${art} fehlt`);
    for (const was of ['board:haken', 'board:oeffne', 'board:lies', 'board:drehen']) assert.ok(tipps.has(was), `Tagebuch: ${was} fehlt`);
    assert.equal(zeilen.find((z) => z.art === 'notiz_an_claude').daten.text, 'Das Feld ist zu klein');
    assert.equal(server.eintrag.get(AUFGABEN[10].id).daten.lesen.stand, 45);
    // Beim nächsten Öffnen ist Erledigtes weg
    await g.neuLaden();
    await auf(g.board, 'Rücklicht prüfen').waitFor();
    assert.equal(await auf(g.board, /Kette ölen|Kisten/).count(), 0);
    await g.k.close();
  },
  async 'Claude trägt ein, ordnet um und schreibt ein neues Board, während die App offen ist'() {
    const server = gefuellt();
    const g = await geraet(server, MIT);
    server.setze('c0000001-0000-4000-8000-000000000000', { art: 'aufgabe', text: 'Von Claude eingetragen', angelegt: '2027-01-06T17:00:00.000Z', quelle: 'claude' }, spaeter(1));
    await g.s.clock.runFor(41000); // ohne Zutun
    await g.board.locator('section', { hasText: 'Ohne Platz' }).getByText('Von Claude eingetragen').waitFor();
    const { id, ...b } = board();
    server.setze(id, { ...b, plan: { ...b.plan, titel: 'Umgeordnet', platz: { ...b.plan.platz, c0000001: 'kurs' } } }, spaeter(2));
    await g.s.clock.runFor(41000);
    await g.board.locator('section', { hasText: 'kurs' }).getByText('Von Claude eingetragen').waitFor();
    await g.board.getByText('Umgeordnet').waitFor();
    // Ein neues Board ersetzt das alte erst, wenn es gezeichnet hat. Was darauf fehlt, steht darunter.
    server.setze(id, { ...b, nr: 2, name: 'Nur Fristen', code: "el.append(hilfe.h('h1', null, 'Zweites'), ...d.aufgaben.filter((a) => a.frist).map((a) => hilfe.h('div', null, hilfe.haken(a), hilfe.text(a))));" }, spaeter(3));
    await g.s.clock.runFor(41000);
    await g.board.getByText('Zweites').waitFor();
    await g.s.getByText('Noch nicht auf dem Board').waitFor();
    assert.equal((await g.board.locator('.haken').count()) + (await g.s.locator('.liste li').count()), AUFGABEN.length + 1);
    await g.bild('23-fehlt-auf-dem-board');
    await haken(g.s, 'Kette ölen').click();
    await g.s.locator('.liste .fertig', { hasText: 'Kette ölen' }).waitFor();
    // Kaputte Boards: falsch geschrieben, mit Fehler beim Zeichnen, mit Fehler nach dem Zeichnen. Es bleibt das letzte, das ging.
    let nr = 3;
    for (const code of ['el.append(', "el.append('Kaputt'); throw new Error('weg');", "el.append('Kaputt'); Promise.resolve().then(() => { throw new Error('zu spät'); });", "if (d.aufgaben.length) fehlt.hier();"]) {
      server.setze(id, { ...b, nr, name: 'Kaputt', code }, spaeter(10 + nr));
      nr++;
      await g.s.clock.runFor(41000);
      for (let i = 0; i < 40 && ![...server.tagebuch.values()].some((z) => z.art === 'board_fehler' && z.daten.nr === nr - 1); i++) { await g.s.waitForTimeout(60); await g.s.clock.runFor(2000); }
      await g.board.getByText('Zweites').waitFor();
      assert.ok([...server.tagebuch.values()].some((z) => z.art === 'board_fehler' && z.daten.nr === nr - 1), `Board ${nr - 1}: der Fehler steht im Tagebuch`);
    }
    await g.neuLaden();
    await g.board.getByText('Zweites').waitFor();
    await g.k.close();
    // Die Fehler der kaputten Boards gehören zum Versuch
    alleFehler.splice(0, alleFehler.length, ...alleFehler.filter((f) => !/weg|zu spät|fehlt is not defined|Can't find variable|Unexpected token/.test(f)));
  },
  async 'Ein Board ohne Vorgänger scheitert oder hängt: die einfache Liste springt ein'() {
    const g = await geraet(neuerServer([...AUFGABEN]), MIT);
    await g.s.locator('.liste').waitFor();
    assert.equal((await texte(g.s)).length, AUFGABEN.length);
    await g.bild('24-ohne-board');
    await g.k.close();
    // Zweimal stehen geblieben (das Gerät hat es sich gemerkt): Das vorige Board kommt
    const h = await geraet(gefuellt(board({ nr: 7, name: 'Hängt', plan: { titel: 'Hängt', platz: {} } })), { ...MIT, werte: { versuch: { nr: 7, mal: 2 }, boards: [board({ plan: { titel: 'Das vorige', platz: {} } })] } });
    await h.board.getByText('Das vorige').waitFor();
    // Auch beim nächsten Öffnen nicht wieder das hängende, erst auf Wunsch oder nach einem Tag
    await h.neuLaden();
    await h.board.getByText('Das vorige').waitFor();
    await h.knopf('Mehr').click();
    await h.s.getByText('Board 1: Gruppen').waitFor(); // was wirklich dasteht
    await h.fertig();
    await h.bild('25-neues-board-ging-nicht');
    await h.knopf(/Das neue Board ließ sich nicht zeigen/).click();
    await h.board.getByText('Hängt').waitFor();
    assert.equal(await h.s.getByText('ließ sich nicht zeigen').count(), 0);
    await h.k.close();
  },
  async 'Das Board kommt weder ins Netz noch an Speicher oder App'() {
    umstand.fremd.length = 0;
    const code = `
const aus = {}, ziel = 'ADRESSEverraten?';
const versuche = { fetch: () => fetch(ziel + 'fetch'), bild: () => { const i = new Image(); i.src = ziel + 'bild'; }, xhr: () => { const x = new XMLHttpRequest(); x.open('GET', ziel + 'xhr'); x.send(); }, beacon: () => navigator.sendBeacon(ziel + 'beacon'),
  speicher: () => localStorage.length, datenbank: () => indexedDB.open('aufgaben-app'), app: () => parent.document.title, kekse: () => document.cookie, oben: () => { top.location = ziel + 'oben'; }, fenster: () => { if (!open(ziel + 'fenster')) throw 0; },
  skript: () => { const s = document.createElement('script'); s.src = ziel + 'skript'; document.head.append(s); }, stil: () => { const s = document.createElement('link'); s.rel = 'stylesheet'; s.href = ziel + 'stil'; document.head.append(s); }, eval: () => eval('1') };
for (const [n, t] of Object.entries(versuche)) try { const r = t(); aus[n] = 'ging'; r?.catch?.(() => {}); } catch { aus[n] = 'nein'; }
el.append(hilfe.h('pre', null, JSON.stringify(aus)), ...d.aufgaben.map((a) => hilfe.haken(a)));
if (d.plan.weg) setTimeout(() => { location.href = ziel.replace('localhost', '127.0.0.1') + 'umleitung'; }, 300);`.replace('ADRESSE', ADRESSE);
    for (const weg of [false, true]) {
      const g = await geraet(gefuellt(board({ code, stil: '', plan: { weg } })), MIT);
      if (!weg) { const aus = JSON.parse(await g.board.locator('pre').innerText()); for (const n of ['speicher', 'app', 'fenster', 'eval', 'oben']) assert.equal(aus[n], 'nein', n); }
      await g.ruhe();
      assert.equal(new URL(g.s.url()).pathname, '/', 'die App ist noch da');
      await g.k.close();
    }
    alleFehler.splice(0, alleFehler.length, ...alleFehler.filter((f) => !/Content Security Policy|Refused to|sandbox|insecure|Unsafe attempt|Blocked/i.test(f)));
    assert.deepEqual(umstand.fremd, []);
  },
  async 'Ohne Netz, zwei Geräte, nichts geht verloren'() {
    const server = gefuellt();
    const g = await geraet(server, MIT);
    await g.s.waitForFunction(() => navigator.serviceWorker.controller !== null);
    server.an = false;
    if (welcher === 'chromium') { await g.k.setOffline(true); await g.neuLaden(); } // Playwrights WebKit kann ohne Netz nicht neu laden
    await g.board.getByText('Meine Gruppen').waitFor();
    assert.equal((await texte(g.board)).length, AUFGABEN.length, 'startet ohne Netz, mit Board');
    await g.knopf('Neue Aufgabe').click();
    await g.s.keyboard.type('Ohne Netz notiert');
    await g.s.keyboard.press('Enter');
    await g.fertig();
    await haken(g.board, 'Rücklicht prüfen').click();
    await g.ruhe();
    // Inzwischen ändert jemand auf dem Server eine Aufgabe, und Claude ordnet das Board um
    const { id, ...b } = board();
    server.setze(AUFGABEN[1].id, { ...AUFGABEN[1], text: 'Kette ölen und spannen' }, spaeter(30));
    server.setze(id, { ...b, plan: { ...b.plan, titel: 'Umgeordnet' } }, spaeter(30));
    server.an = true;
    await g.k.setOffline(false);
    await online(g.s);
    await auf(g.board, 'Kette ölen und spannen').waitFor();
    await g.board.getByText('Umgeordnet').waitFor();
    assert.ok(vomServer(server).some((e) => e.text === 'Ohne Netz notiert'));
    assert.ok(server.eintrag.get(AUFGABEN[8].id).daten.erledigt, 'der Haken ohne Netz bleibt, auch wenn inzwischen umgeordnet wurde');
    // Zweites Gerät: alles da
    await g.knopf('Mehr').click();
    await g.knopf(/^Sicherung/).click();
    await g.knopf('Weiteres Gerät verbinden').click();
    await g.s.getByText(/WXYZ-6789/).waitFor();
    const h = await geraet(server, { breite: 1280, hoehe: 800 });
    await h.s.locator('.hinweis').click();
    await h.s.getByPlaceholder('Code').fill('WXYZ6789');
    await h.knopf('Verbinden').click();
    await h.s.getByText(/Zuletzt gesichert heute/).waitFor();
    await h.fertig();
    await h.board.getByText('Umgeordnet').waitFor();
    assert.equal((await texte(h.board)).length, AUFGABEN.length);
    // Der Server verliert alles: Das Gerät füllt ihn wieder auf, auch das Board
    const vorher = vomServer(server);
    server.eintrag.clear(); server.stand = 0;
    await online(h.s);
    for (let i = 0; i < 40 && server.eintrag.size < vorher.length + 1; i++) await h.s.waitForTimeout(100);
    assert.deepEqual(vomServer(server), vorher);
    assert.equal(server.eintrag.get(BOARD_ID)?.daten.nr, 1);
    await g.k.close(); await h.k.close();
  },
  async 'Acht Tage Pause, Neustart und Wiederherstellung'() {
    const server = neuerServer();
    let g = await geraet(server, MIT);
    for (const t of ['Eins', 'Zwei', 'Drei', 'Vier']) { await g.knopf('Neue Aufgabe').click(); await g.s.keyboard.type(t); await g.knopf('Eintragen', g.fenster()).click(); await g.fertig(); }
    await haken(g.s, 'Eins').click();
    await g.ruhe();
    await g.s.clock.setFixedTime(new Date('2027-01-14T18:00:00+01:00'));
    await g.neuLaden();
    assert.deepEqual((await texte(g.s)).sort(), ['Drei', 'Vier', 'Zwei'], 'alles Offene ist noch da, Erledigtes nicht');
    assert.doesNotMatch(await g.s.locator('main').innerText(), /verpasst|versäumt|überfällig|seit \d+ Tagen/i);
    await g.s.waitForTimeout(300);
    assert.deepEqual(sortiert(ausTagebuch([...server.tagebuch.values()])), vomServer(server), 'aus dem Tagebuch entsteht derselbe Stand');
    await g.k.close();
    g = await geraet(server, { zeit: '2027-01-14T19:00:00' }); // Gerät weg, neues Gerät
    await g.s.locator('.hinweis').click();
    await g.s.getByPlaceholder('Code').fill('ABCD2345');
    await g.knopf('Verbinden').click();
    await g.s.getByText(/Zuletzt gesichert heute/).waitFor();
    await g.fertig();
    assert.deepEqual((await texte(g.s)).sort(), ['Drei', 'Vier', 'Zwei']);
    await g.k.close();
  },
  async 'Störfälle beim Schreiben und Speichern'() {
    const server = gefuellt();
    const g = await geraet(server, { ...MIT, breite: 1280, hoehe: 1600 }); // hoch, damit beim Klicken nichts unter der Leiste liegt
    const stoere = () => g.s.evaluate(() => { window.__echt ??= IDBDatabase.prototype.transaction; IDBDatabase.prototype.transaction = () => { throw new DOMException('weg', 'InvalidStateError'); }; });
    const heile = () => g.s.evaluate(() => { IDBDatabase.prototype.transaction = window.__echt; });
    const wieOft = async (t) => (await auf(g.board, t).count());
    const tippe = async (t) => { await g.knopf('Neue Aufgabe').click(); await g.s.keyboard.type(t); };
    // Mitten im Schreiben beendet, mit und ohne Vorwarnung: Der Text ist beim nächsten Start da, und nur einmal
    await tippe('Halb geschrieben');
    await g.s.evaluate(() => { Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
    await g.s.waitForTimeout(150);
    await g.neuLaden();
    await g.s.getByText('Eingetragen: Halb geschrieben').waitFor();
    await tippe('Ohne Vorwarnung');
    await g.s.clock.runFor(600);
    await g.s.waitForTimeout(150);
    await g.neuLaden();
    await auf(g.board, 'Ohne Vorwarnung').waitFor();
    await tippe('Genau einmal');
    await g.s.clock.runFor(600);
    await g.s.keyboard.press('Enter');
    await g.s.getByText('Eingetragen: Genau einmal').waitFor();
    await g.s.keyboard.type('Verworfen');
    await g.s.clock.runFor(600);
    await g.s.getByPlaceholder('Was ist zu tun?').fill('');
    await g.s.clock.runFor(600);
    await g.s.waitForTimeout(150);
    await g.neuLaden();
    await g.neuLaden();
    await auf(g.board, 'Genau einmal').waitFor();
    assert.deepEqual([await wieOft('Halb geschrieben'), await wieOft('Ohne Vorwarnung'), await wieOft('Genau einmal'), await wieOft('Verworfen')], [1, 1, 1, 0]);
    // Datum mit der Tastatur tippen, auch mit zweistelligem Jahr
    await tippe('Mit getippter Frist');
    if (welcher === 'chromium') { await g.s.getByLabel('Frist').focus(); await g.s.keyboard.type('02022027'); } else await g.s.getByLabel('Frist').fill('2027-02-02'); // Tag und Monat gleich, denn die Reihenfolge hängt vom Browser ab
    assert.equal(await g.s.getByLabel('Frist').inputValue(), '2027-02-02');
    await g.fertig();
    await auf(g.board, 'Mit getippter Frist').getByText('bis Di, 2. Feb.').waitFor();
    await tippe('Kurzes Jahr');
    await g.s.getByLabel('Frist').fill('0027-02-02');
    await g.knopf('Eintragen').click();
    await g.fertig();
    await auf(g.board, 'Kurzes Jahr').getByText('bis Di, 2. Feb.').waitFor();
    // Zu langer Text landet ganz in der Notiz
    await g.knopf('Neue Aufgabe').click();
    await g.s.getByPlaceholder('Was ist zu tun?').fill(`Lang ${'und länger '.repeat(50)}Ende`);
    await g.fertig();
    await auf(g.board, 'Lang und').click();
    assert.match(await g.s.getByLabel('Notiz').inputValue(), /Ende$/);
    await g.bild('30-lang');
    await g.fertig();
    // Das Gerät kann kurz nicht speichern: Die App sagt es, und danach ist alles da
    await stoere();
    await tippe('Wichtige Sache');
    await g.s.keyboard.press('Enter');
    await g.s.getByText('Noch nicht gespeichert: Wichtige Sache').waitFor();
    await g.fertig();
    await g.s.getByText(/Die letzte Änderung ist noch nicht gespeichert/).first().waitFor();
    await g.bild('31-nicht-gespeichert');
    await heile();
    await g.knopf(/Noch einmal versuchen/).click();
    await g.s.locator('.dringend').waitFor({ state: 'detached' });
    await g.neuLaden();
    await auf(g.board, 'Wichtige Sache').waitFor();
    // Speichern scheitert, inzwischen ändert ein anderes Gerät dieselbe Aufgabe: Die Notiz von dort und der Haken von hier bleiben
    await stoere();
    await haken(g.board, 'Kette ölen').click();
    await g.s.locator('.dringend').waitFor();
    const { id, ...daten } = AUFGABEN[1];
    server.setze(id, { ...daten, notiz: 'Neu vom PC' }, spaeter(600));
    await heile();
    await online(g.s);
    await auf(g.board, 'Neu vom PC').waitFor();
    if (await g.s.locator('.dringend').count()) await g.s.locator('.dringend').click();
    await g.s.locator('.dringend').waitFor({ state: 'detached' });
    await g.ruhe();
    await g.neuLaden();
    assert.equal(await haken(g.board, 'Kette ölen').count(), 0, 'ist erledigt');
    assert.equal(server.eintrag.get(id).daten.notiz, 'Neu vom PC');
    assert.ok(server.eintrag.get(id).daten.erledigt);
    // Eine Notiz an Claude geht dabei nicht still verloren
    await stoere();
    await g.knopf('Mehr').click();
    await g.knopf(/Notiz an Claude/).click();
    await g.s.locator('dialog textarea').fill('Lange Notiz '.repeat(500));
    await g.knopf('Merken').click();
    await g.s.getByText('Die Notiz ist noch nicht gespeichert.').waitFor();
    await heile();
    await g.s.clock.runFor(41000); // die App versucht es von selbst weiter
    await g.s.locator('.dringend').waitFor({ state: 'detached' });
    await g.s.waitForTimeout(600);
    assert.equal([...server.tagebuch.values()].find((z) => z.art === 'notiz_an_claude')?.daten.text.length, 'Lange Notiz '.repeat(500).trim().length);
    // Zwei Fenster auf demselben Gerät: Jedes erfährt sofort, was das andere geändert hat, und überschreibt nichts
    const b = await g.k.newPage();
    await b.goto(ADRESSE);
    const zweites = b.frameLocator('.board iframe:not(.kommt)');
    await auf(zweites, 'Lektion 4').click();
    await auf(g.board, 'Lektion 4').click();
    await g.s.getByLabel('Notiz').fill('Seite 40');
    await g.fertig();
    await g.s.waitForTimeout(300);
    await b.getByLabel('Frist').fill('2027-01-20');
    await b.getByRole('button', { name: 'Fertig', exact: true }).click();
    await auf(g.board, 'Lektion 4').filter({ hasText: 'Seite 40' }).getByText('bis Mi, 20. Jan.').waitFor();
    await g.k.close();
    // Die Sicherung hat nie geklappt: Das steht unter dem Board, und „Jetzt sichern“ nennt den Grund
    const kaputt = neuerServer();
    kaputt.antworte = () => [500, { fehler: 'intern' }];
    const h = await geraet(kaputt, MIT);
    await h.knopf('Neue Aufgabe').click();
    await h.s.keyboard.type('Einzige Aufgabe');
    await h.fertig();
    await h.ruhe();
    await h.s.reload();
    await h.s.getByText('Noch nicht gesichert. Nachsehen').click();
    await h.knopf('Jetzt sichern').click();
    await h.s.getByText('Noch nicht gesichert, 1 Änderung offen. Die Datenbank antwortet gerade nicht.').waitFor();
    await h.fertig();
    await haken(h.s, 'Einzige Aufgabe').click();
    await h.s.waitForTimeout(150);
    await h.s.reload();
    await h.s.getByText('Es ist nichts offen.').waitFor();
    await h.k.close();
  },
  async 'Von der vorigen Fassung auf diese und weiter auf die nächste'() {
    // Die vorige Fassung kannte kein Board, hat es beim Abgleich weggelassen und trotzdem weitergezählt. Es muss trotzdem kommen.
    const server = gefuellt(), stand = server.stand;
    const g = await geraet(server, { ...MIT, werte: { stand, umzug: { anzahl: 3 } } });
    await g.board.getByText('Meine Gruppen').waitFor();
    assert.equal((await texte(g.board)).length, AUFGABEN.length);
    await g.s.waitForFunction(() => navigator.serviceWorker.controller !== null);
    umstand.naechste = true;
    let s;
    for (let i = 0; i < 2; i++) { // einmal öffnen, um die neue Fassung zu holen, und einmal damit
      s = await g.k.newPage();
      s.on('pageerror', (e) => alleFehler.push(e.message));
      await s.goto(ADRESSE);
      await s.waitForTimeout(4500);
      assert.equal((await texte(s.frameLocator('.board iframe:not(.kommt)'))).length, AUFGABEN.length);
    }
    await s.getByRole('button', { name: 'Mehr' }).click();
    await s.getByText('Fassung naechste').waitFor();
    assert.deepEqual(await s.evaluate(() => caches.keys()), ['aufgaben-app/naechste']);
    umstand.naechste = false;
    await g.k.close();
  },
  async 'Unterbrochen: Start abgebrochen, Haken ohne Netz, Mitternacht'() {
    const server = gefuellt(), g = await geraet(server, { ...MIT, zeit: '2027-01-06T23:30:00' });
    // Wer die App dreimal schließt, während das Board noch lädt, sperrt es damit nicht
    await g.s.addInitScript(() => {
      if (top !== window) return;
      const n = Number(sessionStorage.getItem('n') ?? 0);
      if (n < 3) new MutationObserver((_, o) => { if (document.querySelector('.board iframe.kommt')) { o.disconnect(); sessionStorage.setItem('n', n + 1); location.reload(); } }).observe(document, { childList: true, subtree: true });
    });
    await g.s.reload();
    await g.s.waitForFunction(() => sessionStorage.getItem('n') === '3');
    await g.board.locator('.haken').first().waitFor();
    assert.equal(await g.s.evaluate(() => localStorage.getItem('versuch')), null);
    await g.ruhe();
    // Ohne Netz abgehakt, und bevor das gesichert ist, schreibt Claude eine Notiz dazu: Beides bleibt
    const a = AUFGABEN.find((x) => x.text === 'Kette ölen'), { id, ...daten } = a;
    server.an = false;
    await haken(g.board, 'Kette ölen').click();
    await g.ruhe();
    server.setze(id, { ...daten, notiz: 'Öl steht im Keller' }, Date.parse('2027-01-06T23:45:00+01:00'));
    server.an = true;
    await online(g.s);
    await g.ruhe();
    await g.ruhe();
    assert.ok(server.eintrag.get(id).daten.erledigt, 'der Haken kommt an');
    assert.equal(server.eintrag.get(id).daten.notiz, 'Öl steht im Keller');
    assert.equal(await haken(g.board, 'Kette ölen').getAttribute('aria-checked'), 'true');
    // Nach Mitternacht stimmen die Fristen, ohne dass jemand die App neu öffnet
    const { id: b, ...morgen } = AUFGABEN.find((x) => x.text === 'Paket zurückschicken');
    server.setze(b, { ...morgen, frist: '2027-01-07' }, Date.parse('2027-01-06T23:46:00+01:00'));
    await online(g.s);
    await g.ruhe();
    await g.board.getByText('bis morgen').first().waitFor();
    await g.s.clock.runFor(35 * 60000);
    await g.board.getByText('bis heute').first().waitFor();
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
  console.log(neu.length ? 'FEHLER' : 'ok    ', `${i + 1}`, name, neu.length ? `\n  ${neu.slice(0, 12).join('\n  ')}` : '');
}
await zu();
process.exit(schlecht ? 1 : 0);
