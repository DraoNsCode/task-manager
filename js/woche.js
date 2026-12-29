// Die Woche planen, jederzeit oder auf die Mitteilung hin: Neues einsortieren, Altes klären, Großes aussuchen, erste Schritte, sichern. Dazu der Rückblick.
import { blatt, geh, h, haken, knopf, link, schirm, unten, zeige, zurueck } from './bau.js';
import { sichereDatei } from './aufgaben.js';
import * as r from './regeln.js';
import { standText } from './ziele.js';
import { bisText, istSonntag, spanne, tageBis, tagKurz, tagLang, montagVon, plusTage, zettelTag } from './tage.js';
import { aendere, ersetze, lage, stand } from './vorrat.js';

export const ABENDS = 21; // ab dann beginnt die App sonntags mit der Woche, vorher steht nur ein Link auf dem Zettel

const welche = () => (istSonntag(zettelTag()) ? 'nächste Woche' : 'diese Woche');
const oben = (rechts) => h('div', { class: 'oben' }, h('span', { class: 'datum' }, tagLang(zettelTag())), rechts && h('span', { class: 'leise' }, rechts));
const spaeter = () => link('Später weitermachen', () => { lage.ohneWoche = true; geh.heute(); });
const abend = () => { const st = new Date().getHours(); return istSonntag(zettelTag()) && (st >= ABENDS || st < 4); };
const etwasDa = () => r.offene(stand).length > 0;

/** Gibt es heute noch eine Woche zu planen? Sonntags für die nächste, montags zum Nachholen. */
geh.wocheOffen = () => {
  const tag = zettelTag();
  return etwasDa() && !r.istGeplant(stand, tag) && (istSonntag(tag) || montagVon(tag) === tag);
};
/** Soll die App damit anfangen? Nur am Sonntagabend und nur, wenn nicht schon „Heute nicht“ gesagt wurde. */
geh.wocheDran = () => abend() && geh.wocheOffen() && !lage.ohneWoche && stand.ohneWoche !== r.planWoche(zettelTag());
/** Sonntagabend, alles geplant und kein Zettel mehr offen: Dann ist einfach Feierabend. */
geh.wocheFertig = () => abend() && r.istGeplant(stand, zettelTag()) && !stand.zettel;

geh.woche = () => {
  const tag = zettelTag(), sonntag = istSonntag(tag);
  if (!etwasDa()) return geh.heute();
  const getan = r.geschafft(stand, sonntag ? montagVon(tag) : plusTage(montagVon(tag), -7), sonntag ? tag : plusTage(tag, -1));
  const heuteNicht = () => { aendere((s) => { s.ohneWoche = r.planWoche(tag); }); geh.heute(); };
  zeige(
    oben(),
    blatt(h('h1', null, sonntag ? 'Zeit für deine nächste Woche.' : 'Zeit für deine Woche.'),
      h('p', null, 'Ein paar Fragen, dann steht sie. Das dauert höchstens 10 Minuten.')),
    r.ziele(stand).length > 0 && h('div', { class: 'karte' }, h('h2', null, 'Deine Ziele'), r.ziele(stand).map((z) => h('div', null, h('span', { class: 'text' }, z.text), h('span', { class: 'zusatz' }, standText(z))))),
    getan.length > 0 && h('div', { class: 'geschafft' },
      h('h2', null, `${sonntag ? 'Diese' : 'Letzte'} Woche geschafft: ${getan.length}`),
      getan.slice(-5).reverse().map((x) => h('div', null, haken(), h('span', null, x.text, x.fuer && h('span', { class: 'zusatz' }, `Schritt für: ${x.fuer}`)))),
      getan.length > 5 && h('p', { class: 'leise' }, `und ${getan.length - 5} mehr`)),
    unten(knopf('Los geht’s', los), sonntag ? h('div', { class: 'wege' }, link('Heute nicht', heuteNicht), link('Erst zum Zettel von heute', () => { lage.ohneWoche = true; geh.heute(); })) : link('Zurück zum Zettel', geh.heute)),
  );
};

function los() {
  // Mit dem Planen ist der Sonntag vorbei, sonst rutscht noch etwas auf den heutigen Zettel
  if (istSonntag(zettelTag()) && stand.zettel) aendere((s) => { s.zettel.ende = true; });
  if (r.unsortierte(stand).length) geh.sortieren([], altesKlaeren); else altesKlaeren();
}

// ---------- Altes klären ----------

const WARUM = {
  termin: (a) => `Sollte ${bisText(a.bis, zettelTag()).replace('eigentlich ', '')} fertig sein`,
  liegen: (a) => `Stand ${a.liegen}-mal auf dem Zettel und blieb offen`,
  alt: (a) => { const w = Math.floor(tageBis(a.seit ?? zettelTag(), zettelTag()) / 7); return w >= 4 ? `Liegt seit ${w} Wochen` : 'Liegt schon länger'; },
};

function altesKlaeren() {
  const fragen = r.altes(stand, zettelTag());
  if (!fragen.length) return aussuchen();
  const vorher = []; // für „Einen zurück“
  const zeigeFrage = (i) => {
    const einenZurueck = vorher.length > 0 && link('Einen zurück', async () => { await ersetze(vorher.pop()); zeigeFrage(i - 1); });
    if (i >= fragen.length) {
      return zeige(oben(), h('div', { class: 'mitte' }, h('h1', null, 'Altes ist geklärt.'), h('p', { class: 'gross-text' }, `Jetzt suchst du aus, was dir ${welche()} wichtig ist.`)),
        unten(knopf('Woche aussuchen', aussuchen), einenZurueck));
    }
    const { id, grund } = fragen[i], a = r.finde(stand, id), tag = zettelTag();
    const weiter = () => zeigeFrage(i + 1);
    const dann = (tun, danach = weiter) => () => { vorher.push(structuredClone(stand)); aendere(tun); danach(); };
    const hatSchritt = a.art === 'gross' && a.schritt && !a.schrittFertig;
    const kleiner = grund === 'liegen' && (a.art === 'gross'
      ? knopf('Kleineren Schritt festlegen', dann((s) => r.geheAn(s, id, tag), () => geh.schritt(id, weiter, '', { kleiner: true })), 'links')
      : !a.wieder && knopf('In kleine Schritte teilen', dann((s) => r.teile(s, id, tag), () => geh.schritt(id, weiter, '', { kleiner: true })), 'links'));
    zeige(
      oben(`Frage ${i + 1} von ${fragen.length}`),
      h('div', { class: 'blatt einzeln' }, h('div', null, h('span', { class: 'leise' }, WARUM[grund](a)), h('h1', null, a.text), hatSchritt && h('span', { class: 'leise' }, `Nächster Schritt: ${a.schritt}`))),
      h('p', { class: 'gross-text' }, 'Was machen wir damit?'),
      h('div', { class: 'antworten' },
        kleiner,
        knopf(istSonntag(tag) ? 'Nächste Woche angehen' : 'Diese Woche angehen', dann((s) => r.geheAn(s, id, tag)), kleiner ? 'hell links' : 'links'),
        knopf('Vier Wochen Pause', dann((s) => r.pausiere(s, id, tag)), 'hell links'),
        knopf('Schon erledigt', dann((s) => r.erledige(s, id, tag)), 'hell links'),
        knopf('Streichen', dann((s) => r.loesche(s, id)), 'hell links')),
      unten(einenZurueck, spaeter()),
    );
  };
  zeigeFrage(0);
}

// ---------- Großes aussuchen, dann steht die Woche ----------

const aussuchen = () => (r.offene(stand, 'gross').some((a) => !r.ruht(a, zettelTag()))
  ? geh.auswahl({ titel: `Was ist dir ${welche()} wichtig?`, oben, spaeter, dann: steht }) : steht());

function steht() {
  const tag = zettelTag();
  aendere((s) => r.merkeWoche(s, tag));
  const { von, bis, gross, termine, klein } = r.wochenplan(stand, tag);
  const zeilen = (titel, xs, zusatz) => xs.length > 0 && [h('h2', null, titel), h('div', { class: 'zeilen' }, xs.map((a) => h('div', null, h('span', { class: 'text' }, a.text), zusatz(a) && h('span', { class: 'zusatz' }, zusatz(a)))))];
  const meldung = h('p', { class: 'meldung', role: 'status' });
  const ende = () => (istSonntag(tag) ? bisMorgen() : geh.heute());
  const gesichert = stand.gesichert === tag;
  zeige(
    oben(),
    blatt(
      h('div', null, h('h1', null, 'Deine Woche steht.'), h('span', { class: 'leise' }, spanne(von, bis))),
      gross.length > 0 ? [h('h2', null, 'Groß, von dir ausgesucht'), gross.map((a) => h('div', { class: 'marke breit' }, h('span', { class: 'text' }, a.text),
        h('span', { class: 'zusatz' }, a.schritt && !a.schrittFertig ? `Nächster Schritt: ${a.schritt}${a.wann ? `, ${a.wann}` : ''}` : 'Nach dem ersten Schritt fragt dich der Zettel.')))]
        : h('p', null, 'Nichts Großes ausgesucht. Auch gut, dann bleibt Zeit für Kleines.'),
      zeilen('Mit Termin', termine, (a) => bisText(a.bis, tag)),
      zeilen('Klein, kommt zuerst dran', klein.slice(0, 6), (a) => (a.wieder ? r.WIEDER[a.wieder].name : ''))),
    h('p', null, 'Kleine Aufgaben musst du nicht planen. Die schlägt dir die App jeden Morgen vor.'),
    meldung,
    unten(
      gesichert ? knopf('Fertig', ende) : knopf('Sichern und fertig', async () => {
        const wie = await sichereDatei();
        if (wie === 'ok') return ende();
        meldung.textContent = wie === 'abgebrochen' ? 'Noch nicht gesichert. Tippe noch einmal oder mach ohne Sichern weiter.' : 'Das Sichern hat nicht geklappt. Versuch es gleich noch einmal.';
      }),
      !gesichert && h('p', { class: 'leise' }, 'Wähle „In Dateien sichern“ und dann iCloud Drive.'),
      !gesichert && link('Ohne Sichern fertig', ende)),
  );
}

const bisMorgen = geh.bisMorgen = () => {
  zeige(
    h('div', { class: 'mitte' }, h('h1', null, 'Schönen Abend.'),
      h('p', { class: 'gross-text' }, `Deine Woche steht. ${lage.wecker ? 'Morgen um 9 kommt dein Zettel.' : 'Morgen wartet hier ein neuer Zettel.'}`)),
    unten(knopf('Zum Zettel von heute', geh.heute, 'hell'), link('Alle Aufgaben', () => geh.alle())),
  );
  schirm.ruhig = true;
};

// ---------- Rückblick ----------

geh.rueckblick = () => {
  const wochen = r.rueckblick(stand, zettelTag());
  const zettel = (n) => (n === 0 ? 'kein Zettel' : n === 1 ? 'Zettel an 1 Tag' : `Zettel an ${n} Tagen`);
  const eintrag = (x) => h('div', null, haken(), h('span', null, x.text,
    h('span', { class: 'zusatz' }, [tagKurz(x.tag), x.fuer && `Schritt für: ${x.fuer}`, x.ganz && 'ganz fertig'].filter(Boolean).join(', '))));
  const woche = (w, i) => h('section', { class: 'karte woche' },
    h('div', null, h('h2', null, i === 0 ? 'Diese Woche' : spanne(w.von, w.bis)), h('span', { class: 'leise' }, [zettel(w.zettel), w.geplant && 'Woche geplant'].filter(Boolean).join(', '))),
    w.geschafft.length
      ? h('details', { open: i === 0 }, h('summary', null, `${w.geschafft.length} geschafft`), h('div', { class: 'geschafft' }, [...w.geschafft].reverse().map(eintrag)))
      : h('p', null, 'Nichts abgehakt.'));
  zeige(zurueck(() => geh.alle(true)), h('h1', null, 'Rückblick'),
    wochen.length ? wochen.map(woche) : h('p', null, 'Hier siehst du später, was du jede Woche geschafft hast.'));
};
