// Die App in echten Browsern auf nachgestellten Geräten, mit einer nachgestellten Datenbank. So verlässt beim Prüfen nichts den Rechner.
// Braucht playwright-core: PLAYWRIGHT=<Ordner mit node_modules>
import { randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { join } from 'node:path';

const wurzel = new URL('../', import.meta.url);
const ART = { html: 'text/html', js: 'text/javascript', css: 'text/css', png: 'image/png', woff2: 'font/woff2', webmanifest: 'application/manifest+json' };
export const umstand = {
  naechste: false, // liefert eine spätere Fassung aus, in der die Dateien nicht mehr zu den alten passen
  aktiv: null, // die nachgestellte Datenbank, mit der die Geräte gerade reden
  fremd: [], // Aufrufe, die es nicht geben darf
};
const web = createServer(async (q, a) => {
  const p = new URL(q.url, 'http://x').pathname.replace(/\/$/, '/index.html').slice(1);
  if (p.startsWith('verraten')) { umstand.fremd.push(q.url); return a.writeHead(200).end(); }
  if (p === 'dienst') {
    if (!umstand.aktiv?.an) return q.socket.destroy();
    let body = '';
    for await (const teil of q) body += teil;
    const [status, d] = umstand.aktiv.antworte(JSON.parse(body));
    return a.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(d));
  }
  if (p.endsWith('.js')) {
    let t = (await readFile(new URL(p, wurzel), 'utf8').catch(() => '')).replace(/const DIENST = '[^']+'/, "const DIENST = '/dienst'");
    if (umstand.naechste) t = t.replace(/const FASSUNG = '[^']+'/, "const FASSUNG = 'naechste'").replace(/\bschreibe\b/g, 'schreibeNeu').replace(/\bmelde\b/g, 'meldeNeu');
    return a.writeHead(200, { 'Content-Type': ART.js, 'Cache-Control': 'max-age=600' }).end(t); // wie bei GitHub Pages
  }
  if (p === 'leer.html') return a.writeHead(200, { 'Content-Type': 'text/html' }).end('<!doctype html><title>leer</title>');
  try { const d = await readFile(new URL(p, wurzel)); a.writeHead(200, { 'Content-Type': ART[p.split('.').pop()] ?? 'text/plain' }).end(d); } catch { a.writeHead(404).end(); }
}).listen(0);
await new Promise((ok) => web.once('listening', ok));
export const ADRESSE = `http://localhost:${web.address().port}/`;

/** Verhält sich wie zettel.abgleich in supabase/aufgaben_app.sql */
export function neuerServer(eintraege = []) {
  const s = { stand: 0, eintrag: new Map(), tagebuch: new Map(), codes: new Set(['ABCD2345']), schluessel: new Set(['alt-schluessel']), rufe: 0, an: true };
  const setze = (id, daten, z) => { const da = s.eintrag.get(id); if (!da || z > da.z) s.eintrag.set(id, { daten, z, stand: ++s.stand }); };
  for (const { id, ...d } of eintraege) setze(id, d, 1);
  s.setze = setze;
  s.antworte = (d) => {
    s.rufe++;
    if (d.aktion === 'koppeln') { const c = d.code.toUpperCase().replace(/[^A-Z0-9]/g, ''); if (!s.codes.delete(c)) return [403, { fehler: 'code' }]; const k = randomUUID(); s.schluessel.add(k); return [200, { schluessel: k }]; }
    if (!s.schluessel.has(d.schluessel)) return [403, { fehler: 'zugang' }];
    if (d.aktion === 'code') { s.codes.add('WXYZ6789'); return [200, { code: 'WXYZ-6789' }]; }
    if (d.aktion !== 'abgleich') return [400, { fehler: 'anfrage' }];
    if (s.stand < d.seit) return [200, { stand: s.stand, bis: s.stand, eintraege: [] }];
    for (const { id, daten: { id: _, ...daten }, z } of d.eintraege) setze(id, daten, z);
    for (const z of d.zeilen) if (!s.tagebuch.has(z.id)) s.tagebuch.set(z.id, z);
    const neu = [...s.eintrag].filter(([, e]) => e.stand > d.seit).sort((a, b) => a[1].stand - b[1].stand).slice(0, 500);
    return [200, { stand: s.stand, bis: neu.at(-1)?.[1].stand ?? d.seit, eintraege: neu.map(([id, e]) => ({ id, daten: e.daten, z: e.z })) }];
  };
  return s;
}

/** Läuft im Browser und misst, ob etwas abgeschnitten ist, übersteht oder zu klein zum Antippen ist */
function miss() {
  const m = [], wo = [...document.querySelectorAll('dialog')].pop() ?? document.body, text = (e) => `${e.getAttribute('class') || e.tagName}: ${(e.innerText ?? e.placeholder ?? '').slice(0, 50)}`;
  if (document.documentElement.scrollWidth > innerWidth) m.push('Seite breiter als der Bildschirm');
  for (const e of wo.querySelectorAll('*')) {
    const b = e.getBoundingClientRect(), st = getComputedStyle(e);
    if (!b.width || !b.height || st.visibility === 'hidden' || st.clipPath !== 'none') continue;
    if (b.right > innerWidth + 1 || b.left < -1) m.push(`ragt hinaus ${text(e)}`);
    if (e.scrollWidth > e.clientWidth + 1 && e.clientWidth && st.display !== 'inline' && !e.closest('svg')) m.push(`abgeschnitten ${text(e)}`);
    if (e.matches('button, input') && (b.height < 40 || b.width < 40)) m.push(`klein zum Antippen ${Math.round(b.width)}x${Math.round(b.height)} ${text(e)}`);
    if (e.children.length === 0 && e.textContent.trim() && parseFloat(st.fontSize) < 13 && !e.closest('[aria-hidden]')) m.push(`kleine Schrift ${text(e)}`);
  }
  return m;
}

const pw = createRequire(join(process.env.PLAYWRIGHT ?? process.cwd(), 'x.js'))('playwright-core');
/** Startet einen Browser. bilder: Ordner für Bilder oder leer. */
export async function buehne(welcher, bilder) {
  if (bilder) mkdirSync(bilder, { recursive: true });
  const browser = await pw[welcher].launch(), fehler = [];
  /** Öffnet die App auf einem neuen Gerät */
  async function geraet(server, { breite = 390, hoehe = 844, zeit = '2027-01-06T18:00:00', schluessel = null, werte = {} } = {}) {
    const k = await browser.newContext({ viewport: { width: breite, height: hoehe }, deviceScaleFactor: 2, locale: 'de-DE', timezoneId: 'Europe/Berlin', hasTouch: breite < 700, isMobile: breite < 700 });
    umstand.aktiv = server;
    const s = await k.newPage();
    s.setDefaultTimeout(8000);
    s.on('pageerror', (e) => fehler.push(e.message));
    s.on('console', (m) => m.type() === 'error' && !/Failed to load resource|access control checks|ERR_FAILED|Refused to apply a stylesheet/.test(m.text()) && fehler.push(m.text()));
    await s.clock.install({ time: new Date(`${zeit}+01:00`) });
    if (schluessel) {
      await s.goto(`${ADRESSE}leer.html`);
      await s.evaluate(({ versuch, ...werte }) => new Promise((ok, schlecht) => {
        if (versuch) localStorage.setItem('versuch', JSON.stringify(versuch));
        const a = indexedDB.open('aufgaben-app', 1);
        a.onupgradeneeded = () => { a.result.createObjectStore('eintraege', { keyPath: 'id' }); a.result.createObjectStore('tagebuch', { keyPath: 'nr', autoIncrement: true }); a.result.createObjectStore('werte'); };
        a.onsuccess = () => { const t = a.result.transaction('werte', 'readwrite'); for (const [k, w] of Object.entries(werte)) t.objectStore('werte').put(w, k); t.oncomplete = () => { a.result.close(); ok(); }; };
        a.onerror = () => schlecht(a.error);
      }), { schluessel, ...werte });
    }
    const board = s.frameLocator('.board iframe:not(.kommt)');
    const g = {
      s, k, board,
      bereit: (seite = s) => seite.locator('main h1, .board iframe:not(.kommt)').first().waitFor(),
      neuLaden: async () => { await s.reload(); await g.bereit(); },
      knopf: (n, wo = s) => wo.getByRole('button', { name: n, exact: typeof n === 'string' }).first(),
      fenster: () => s.locator('dialog').last(),
      fertig: () => g.knopf('Fertig', g.fenster()).click(),
      ruhe: async () => { await s.clock.runFor(2000); await s.waitForTimeout(250); await s.clock.runFor(200); await s.waitForTimeout(100); },
      bild: async (name, ganz = false) => {
        const rahmen = await s.locator('dialog').count() ? null : await s.locator('.board iframe:not(.kommt)').elementHandle({ timeout: 100 }).catch(() => null);
        const maengel = [...await s.evaluate(miss), ...(rahmen ? await (await rahmen.contentFrame()).evaluate(miss) : [])];
        fehler.push(...maengel.map((x) => `${name}: ${x}`));
        if (bilder) await s.screenshot({ path: join(bilder, `${name}.png`), fullPage: ganz });
      },
    };
    await s.goto(ADRESSE);
    await g.bereit();
    if (schluessel && [...server.eintrag.values()].some((e) => e.daten.art === 'board')) await s.locator('.board iframe:not(.kommt)').waitFor();
    await g.ruhe();
    return g;
  }
  return { browser, fehler, geraet, zu: async () => { await browser.close(); web.close(); } };
}
