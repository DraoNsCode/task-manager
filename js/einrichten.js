// Einmal einrichten: Home-Bildschirm und Mitteilungen
import { blatt, frage, geh, h, knopf, link, unten, zeige, zurueck } from './bau.js';
import { lies, merke, vergiss } from './speicher.js';
import { naechstesMal, tagLang } from './tage.js';
import { lage } from './vorrat.js';
import * as wecker from './wecker.js';

const FEHLER = {
  netz: 'Gerade keine Verbindung. Versuch es gleich noch einmal.',
  code: 'Dieser Code passt nicht oder ist abgelaufen. Schau noch einmal genau hin.',
  erlaubnis: 'Ohne Erlaubnis kann sich der Zettel nicht melden. Du findest sie in den iPhone-Einstellungen unter „Mitteilungen“, dann „Tageszettel“.',
  zustellung: 'Die Mitteilung ließ sich nicht zustellen. Schließ die App, öffne sie neu und versuch es noch einmal.',
};
const fehlertext = (e) => FEHLER[e.art] ?? 'Das hat nicht geklappt. Versuch es gleich noch einmal.';

geh.homeBildschirm = () => {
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
};

// Die Aufgaben müssen auch ohne Mitteilungen erreichbar sein, zum Beispiel nach dem Ausschalten
const ohneMitteilungen = async () => { await merke('ohneWecker', true); geh.start(); };

geh.zuAlt = () => zeige(
  h('h1', { class: 'weit' }, 'Mitteilungen gehen auf diesem Gerät nicht.'),
  h('p', { class: 'gross-text' }, 'Das iPhone kann sie ab iOS 16.4. Du findest das Update in den Einstellungen unter „Allgemein“, dann „Softwareupdate“.'),
  unten(knopf('Ohne Mitteilungen weiter', ohneMitteilungen, 'hell')),
);

geh.einrichten = () => {
  const meldung = h('p', { class: 'meldung', role: 'alert' });
  const code = h('input', { id: 'code', class: 'eingabe code', type: 'text', autocomplete: 'off', autocapitalize: 'characters', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'go', maxlength: '12' });
  const los = async () => {
    if (code.value.replace(/[^a-z0-9]/gi, '').length !== 8) {
      meldung.textContent = 'Der Code hat acht Zeichen.';
      code.focus();
      return;
    }
    erlauben.disabled = true;
    meldung.textContent = '';
    try {
      await wecker.anmelden(code.value);
      await vergiss('ohneWecker');
      geh.eingerichtet();
    } catch (e) {
      meldung.textContent = fehlertext(e);
      erlauben.disabled = false;
    }
  };
  const erlauben = knopf('Mitteilungen erlauben', los);
  code.addEventListener('keydown', (e) => { if (e.key === 'Enter') los(); });
  zeige(
    h('h1', { class: 'weit' }, 'Jeden Morgen um 9 kommt dein Zettel.'),
    h('p', { class: 'gross-text' }, 'Sonntags um 21 Uhr planst du dazu die Woche. Dafür brauche ich einmal deinen Code und deine Erlaubnis.'),
    h('div', { class: 'feld' }, h('label', { for: 'code' }, 'Dein Code'), code,
      h('span', { class: 'leise' }, 'Er gilt nur einmal. So kann sich kein fremdes Gerät eintragen.')),
    meldung,
    unten(erlauben, link('Ohne Mitteilungen weiter', ohneMitteilungen)),
  );
};

function probeKnopf(meldung, art) {
  const k = knopf('Probe schicken', async () => {
    k.disabled = true;
    meldung.textContent = 'Unterwegs. Sperr dein iPhone kurz, dann siehst du sie wie am Morgen.';
    try { await wecker.probe(); } catch (e) { meldung.textContent = fehlertext(e); }
    k.disabled = false;
  }, art);
  return k;
}

geh.eingerichtet = () => {
  const meldung = h('p', { class: 'meldung', role: 'status' });
  zeige(
    h('h1', { class: 'weit' }, 'Eingerichtet.'),
    h('p', { class: 'gross-text' }, `${naechstesMal()} um 9 meldet sich dein Zettel zum ersten Mal. Willst du vorher sehen, wie das aussieht?`),
    meldung,
    unten(probeKnopf(meldung), knopf('Weiter', geh.start, 'hell')),
  );
};

geh.mitteilungen = async () => {
  const heim = zurueck(() => geh.alle(true));
  if (!(await wecker.istAngemeldet())) {
    return zeige(heim, blatt(h('h1', null, 'Mitteilungen sind aus.'), h('p', null, 'Zum Einschalten brauchst du einen neuen Code. Sag Claude Bescheid. Bis dahin holt die App auch keine Aufgaben ab, die Claude dir hinlegt.')),
      unten(wecker.kannMitteilungen() && knopf('Ich habe einen Code', geh.einrichten)));
  }
  const liste = h('div', null, h('p', { class: 'leise' }, 'Einen Moment …'));
  const meldung = h('p', { class: 'meldung', role: 'status' });
  const ausschalten = async () => {
    try { await wecker.abmelden(); lage.wecker = false; await merke('ohneWecker', true); geh.mitteilungen(); } catch (e) { meldung.textContent = fehlertext(e); }
  };
  zeige(
    heim,
    blatt(h('h1', null, 'Mitteilungen'), liste),
    meldung,
    unten(probeKnopf(meldung, 'hell'),
      link('Ausschalten', () => frage('Mitteilungen ausschalten?', 'Zum Wiedereinschalten brauchst du einen neuen Code. Deine Aufgaben bleiben, aber neue von Claude kommen dann nicht mehr an.', [['Ausschalten', 'grau', ausschalten], ['An lassen', '']]))),
  );
  try {
    const { verlauf } = await wecker.stand();
    const geoeffnet = (await lies('geoeffnet')) ?? {};
    const morgens = verlauf.filter((v) => v.art !== 'probe').reverse();
    const auf = (v) => geoeffnet[v.art === 'sonntag' ? `${v.tag} abends` : v.tag];
    liste.replaceChildren(morgens.length
      ? h('ul', { class: 'verlauf' }, morgens.map((v) => h('li', null,
        h('b', null, tagLang(v.tag)),
        h('span', { class: 'leise' }, (v.ok ? `Um ${v.uhr} geschickt` : `Um ${v.uhr} nicht zugestellt`) + (auf(v) ? `, um ${auf(v)} geöffnet` : '')))))
      : h('p', null, `${naechstesMal()} um 9 kommt die erste. Hier siehst du dann, ob jede angekommen ist.`));
  } catch (e) { liste.replaceChildren(h('p', null, fehlertext(e))); }
};
