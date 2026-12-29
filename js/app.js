// Tageszettel, Stufe 1: Kommt die Mitteilung jeden Morgen an? (PLAN.md)
import { lies, merke } from './speicher.js';
import { naechstesMal, tagLang, tagVon, uhrVon } from './tage.js';
import * as wecker from './wecker.js';

const app = document.getElementById('app');
const aufDemRechner = location.hostname === 'localhost';
const installiert = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches || aufDemRechner;

const MENGEN = {
  wenig: { name: 'Wenig', heute: 'Heute wenig Zeit.', was: '1 kleine Aufgabe', bild: 'k' },
  normal: { name: 'Normal', heute: 'Heute ganz normal.', was: '1 Schritt von etwas Großem und 2 kleine Aufgaben', bild: 'gkk' },
  viel: { name: 'Viel', heute: 'Heute viel Zeit.', was: '1 Schritt von etwas Großem und 4 kleine Aufgaben', bild: 'gkkkk' },
};
const FEHLER = {
  netz: 'Gerade keine Verbindung. Versuch es gleich noch einmal.',
  code: 'Dieser Code passt nicht oder ist abgelaufen. Schau noch einmal genau hin.',
  erlaubnis: 'Ohne Erlaubnis kann sich der Zettel nicht melden. Du findest sie in den iPhone-Einstellungen unter „Mitteilungen“, dann „Tageszettel“.',
  zustellung: 'Die Mitteilung ließ sich nicht zustellen. Schließ die App, öffne sie neu und versuch es noch einmal.',
};
const fehlertext = (e) => FEHLER[e.art] ?? 'Das hat nicht geklappt. Versuch es gleich noch einmal.';

// ---------- Kleine Helfer ----------

/** h('p', { class: 'leise' }, 'Text', kind) */
function h(art, werte, ...kinder) {
  const e = document.createElement(art);
  for (const [k, v] of Object.entries(werte ?? {})) {
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (v === true) e.setAttribute(k, '');
    else if (v !== false && v != null) e.setAttribute(k, v);
  }
  e.append(...kinder.flat().filter((x) => x != null));
  return e;
}
function zeige(...teile) {
  app.replaceChildren(...teile.filter(Boolean));
  scrollTo(0, 0);
  const titel = app.querySelector('h1');
  if (titel) { titel.tabIndex = -1; titel.focus({ preventScroll: true }); }
}
const blatt = (...kinder) => h('div', { class: 'blatt' }, h('div', null, ...kinder));
const heute = () => h('span', { class: 'datum' }, tagLang(tagVon()));

// ---------- Bildschirme ----------

function homeBildschirm() {
  const schritt = (was, wie) => h('li', null, h('b', null, was), h('span', { class: 'leise' }, wie));
  zeige(
    blatt(
      h('h1', null, 'Leg den Tageszettel auf deinen Home-Bildschirm.'),
      h('ol', { class: 'schritte' },
        schritt('Tippe auf „Teilen“', 'Das Quadrat mit dem Pfeil. Siehst du es nicht, tippe zuerst auf die drei Punkte.'),
        schritt('Wähle „Zum Home-Bildschirm“', 'Dafür musst du in der Liste etwas nach unten wischen.'),
        schritt('Öffne die App über ihr Symbol', 'Erst dort kann sie dir Mitteilungen schicken.'))),
    h('p', null, 'Danach brauchst du Safari für den Zettel nicht mehr.'),
  );
}

function zuAlt() {
  zeige(
    h('h1', { class: 'weit' }, 'Dein iPhone braucht ein Update.'),
    h('p', { class: 'gross-text' }, 'Mitteilungen gehen ab iOS 16.4. Du findest das Update in den Einstellungen unter „Allgemein“, dann „Softwareupdate“.'),
  );
}

function einrichten() {
  const meldung = h('p', { class: 'meldung', role: 'alert' });
  const code = h('input', { id: 'code', type: 'text', autocomplete: 'off', autocapitalize: 'characters', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'go', maxlength: '12' });
  const knopf = h('button', { class: 'knopf', type: 'button', onclick: los }, 'Mitteilungen erlauben');
  code.addEventListener('keydown', (e) => { if (e.key === 'Enter') los(); });

  async function los() {
    if (code.value.replace(/[^a-z0-9]/gi, '').length !== 8) {
      meldung.textContent = 'Der Code hat acht Zeichen.';
      code.focus();
      return;
    }
    knopf.disabled = true;
    meldung.textContent = '';
    try {
      await wecker.anmelden(code.value);
      eingerichtet();
    } catch (e) {
      meldung.textContent = fehlertext(e);
      knopf.disabled = false;
    }
  }
  zeige(
    h('h1', { class: 'weit' }, 'Jeden Morgen um 9 kommt dein Zettel.'),
    h('p', { class: 'gross-text' }, 'Dafür brauche ich einmal deinen Code und deine Erlaubnis.'),
    h('div', { class: 'feld' }, h('label', { for: 'code' }, 'Dein Code'), code,
      h('span', { class: 'leise' }, 'Er gilt nur einmal. So kann sich kein fremdes Gerät eintragen.')),
    meldung,
    h('div', { class: 'unten' }, knopf),
  );
}

function probeKnopf(meldung, klasse = 'knopf') {
  const k = h('button', { class: klasse, type: 'button', onclick: async () => {
    k.disabled = true;
    meldung.textContent = 'Unterwegs. Sperr dein iPhone kurz, dann siehst du sie wie am Morgen.';
    try { await wecker.probe(); } catch (e) { meldung.textContent = fehlertext(e); }
    k.disabled = false;
  } }, 'Probe schicken');
  return k;
}

function eingerichtet() {
  const meldung = h('p', { class: 'meldung', role: 'status' });
  zeige(
    h('h1', { class: 'weit' }, 'Eingerichtet.'),
    h('p', { class: 'gross-text' }, `${naechstesMal()} um 9 meldet sich dein Zettel zum ersten Mal. Willst du vorher sehen, wie das aussieht?`),
    meldung,
    h('div', { class: 'unten' }, probeKnopf(meldung), h('button', { class: 'knopf hell', type: 'button', onclick: zeit }, 'Weiter')),
  );
}

function zeit() {
  const mini = (bild) => h('span', { class: 'mini', 'aria-hidden': 'true' }, [...bild].map((b) => h('i', { class: b === 'g' ? 'g' : null })));
  zeige(
    heute(),
    h('h1', { class: 'weit frage' }, 'Wie viel Zeit hast du heute?'),
    h('div', { class: 'mengen' }, Object.entries(MENGEN).map(([art, m]) =>
      h('button', { class: 'menge', type: 'button', onclick: async () => { await merke('heute', { tag: tagVon(), menge: art }); gemerkt(art); } },
        mini(m.bild), h('span', null, h('b', null, m.name), h('span', { class: 'was' }, m.was))))),
    h('div', { class: 'unten' }, h('button', { class: 'link', type: 'button', onclick: mitteilungen }, 'Mitteilungen')),
  );
}

function gemerkt(art) {
  zeige(
    heute(),
    blatt(
      h('h1', null, MENGEN[art].heute),
      h('p', null, `Hier steht bald dein Zettel: ${MENGEN[art].was}.`),
      h('p', { class: 'leise' }, 'Er kommt in Stufe 2, sobald die Mitteilung drei Tage hintereinander geklappt hat.')),
    h('div', { class: 'unten' },
      h('button', { class: 'knopf hell', type: 'button', onclick: zeit }, 'Doch anders'),
      h('button', { class: 'link', type: 'button', onclick: mitteilungen }, 'Mitteilungen')),
  );
}

async function mitteilungen() {
  const liste = h('div', null, h('p', { class: 'leise' }, 'Einen Moment …'));
  const meldung = h('p', { class: 'meldung', role: 'status' });
  const aus = h('button', { class: 'link', type: 'button', onclick: async () => {
    if (!confirm('Mitteilungen ausschalten? Zum Wiedereinschalten brauchst du einen neuen Code.')) return;
    try { await wecker.abmelden(); einrichten(); } catch (e) { meldung.textContent = fehlertext(e); }
  } }, 'Ausschalten');
  zeige(
    blatt(h('h1', null, 'Mitteilungen'), liste),
    meldung,
    h('div', { class: 'unten' }, probeKnopf(meldung), h('button', { class: 'knopf hell', type: 'button', onclick: start }, 'Zurück'), aus),
  );
  try {
    const { verlauf } = await wecker.stand();
    const geoeffnet = (await lies('geoeffnet')) ?? {};
    const morgens = verlauf.filter((v) => v.art === 'morgens').reverse();
    liste.replaceChildren(morgens.length
      ? h('ul', { class: 'verlauf' }, morgens.map((v) => h('li', null,
        h('b', null, tagLang(v.tag)),
        h('span', { class: 'leise' }, (v.ok ? `Um ${v.uhr} geschickt` : `Um ${v.uhr} nicht zugestellt`) + (geoeffnet[v.tag] ? `, um ${geoeffnet[v.tag]} geöffnet` : '')))))
      : h('p', null, `${naechstesMal()} um 9 kommt die erste. Hier siehst du dann, ob jede angekommen ist.`));
  } catch (e) { liste.replaceChildren(h('p', null, fehlertext(e))); }
}

// ---------- Ablauf ----------

async function start() {
  if (!installiert()) return homeBildschirm();
  if (!wecker.kannMitteilungen()) return zuAlt();
  if (!(await wecker.istAngemeldet())) return einrichten();
  const h0 = await lies('heute');
  return h0?.tag === tagVon() ? gemerkt(h0.menge) : zeit();
}

// Wurde die App über die Mitteilung geöffnet? Das bleibt auf dem Gerät und hilft nur beim Prüfen von Stufe 1.
async function ueberMitteilung() {
  const alle = (await lies('geoeffnet')) ?? {};
  alle[tagVon()] ??= uhrVon();
  await merke('geoeffnet', Object.fromEntries(Object.entries(alle).sort().slice(-14)));
}

const geladen = Date.now();
if ('serviceWorker' in navigator) {
  const hatteAlte = Boolean(navigator.serviceWorker.controller);
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' });
  // Neue Fassung: gleich beim Öffnen übernehmen, aber nie mitten in der Benutzung
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (hatteAlte && Date.now() - geladen < 4000) location.reload(); });
  navigator.serviceWorker.addEventListener('message', async (e) => {
    if (e.data?.art === 'mitteilung') { await ueberMitteilung(); start(); }
  });
}
const adresse = new URL(location.href);
if (adresse.searchParams.get('von') === 'mitteilung') {
  await ueberMitteilung();
  adresse.searchParams.delete('von');
  history.replaceState(null, '', adresse);
}
await start();
navigator.storage?.persist?.();
if (installiert() && wecker.kannMitteilungen()) wecker.auffrischen().catch(() => {}); // ohne Netz beim nächsten Öffnen

// Die App bleibt auf dem iPhone oft im Hintergrund offen: Am nächsten Tag wieder mit der Frage beginnen.
let zuletzt = tagVon();
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && tagVon() !== zuletzt) { zuletzt = tagVon(); start(); }
});
