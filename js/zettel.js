// Der tägliche Ablauf: Zeitfrage, Zettel, Tauschen, Feierabend
import { erneuere, frage, geh, h, haken, knopf, link, pfeile, schirm, unten, zeige } from './bau.js';
import * as r from './regeln.js';
import { istSonntag, monatJahr, naechstesMal, tageBis, tagLang, wochentag, zettelTag } from './tage.js';
import { aendere, lage, stand } from './vorrat.js';

const zahlwort = (n, eins, viele) => (n === 1 ? `1 ${eins}` : `${n} ${viele}`);
const inhalt = ({ gross, klein }) => [gross && (gross === 1 ? '1 Schritt von etwas Großem' : `${gross} Schritte von Großem`), klein && zahlwort(klein, 'kleine Aufgabe', 'kleine Aufgaben')].filter(Boolean).join(' und ');

geh.zeit = () => {
  const mini = (m) => h('span', { class: 'mini', 'aria-hidden': 'true' }, [...Array(m.gross).fill('g'), ...Array(Math.min(m.klein, Math.max(0, Math.floor((62 - m.gross * 22) / 10)))).fill(null)].map((k) => h('i', { class: k })));
  const jetzt = stand.zettel;
  zeige(
    jetzt && h('div', { class: 'zurueck' }, link('Zurück zum Zettel', geh.zettel)),
    h('span', { class: 'datum' }, tagLang(zettelTag())),
    h('h1', { class: jetzt ? 'riesig' : 'weit riesig' }, 'Wie viel Zeit hast du heute?'),
    h('div', { class: 'mengen' }, Object.entries(r.MENGEN).map(([art, { name }]) => [art, { name, ...r.mengeVon(stand, art) }]).map(([art, m]) =>
      h('button', { class: 'menge', type: 'button', 'aria-pressed': jetzt ? String(jetzt.menge === art) : null, onclick: () => { aendere((s) => r.stelleZettel(s, art, zettelTag())); geh.zettel(); } },
        mini(m), h('span', null, h('b', null, m.name), h('span', { class: 'was' }, inhalt(m)))))),
    jetzt ? unten(link('Mengen anpassen', () => geh.mengen())) : unten(wochenlink(), link('Mengen anpassen', () => geh.mengen(), { class: 'link links' }), h('div', { class: 'wege' }, link('Neue Aufgabe reinwerfen', () => geh.reinwerfen()), link('Alle Aufgaben', () => geh.alle()))),
  );
  schirm.ruhig = !jetzt;
};

/** Planen geht jederzeit über „Alle Aufgaben“. Am Wochenwechsel steht es auch hier. */
const wochenlink = () => geh.wocheOffen() && link(istSonntag(zettelTag()) ? 'Die nächste Woche planen' : 'Diese Woche noch planen', geh.woche, { class: 'link links' });

function zeile(p) {
  const abhaken = () => { if (aendere((s) => r.hakeAb(s, p.id))) zettel(erneuere); };
  const fest = Boolean(p.weiter) || p.ganz;
  return h('div', { class: p.gross ? 'posten gross' : 'posten' },
    h('div', { class: 'reihe' },
      h('button', { type: 'button', class: 'abhaken', 'aria-pressed': String(p.fertig), 'aria-disabled': fest ? 'true' : null, 'data-marke': p.id, onclick: abhaken },
        haken(p.fertig),
        h('span', null, h('span', { class: 'text' }, p.text), p.wann && h('span', { class: 'zusatz wann-wo' }, p.wann), p.zusatz && h('span', { class: 'zusatz' }, p.zusatz), p.ziel && h('span', { class: 'zusatz zielmarke' }, p.ziel))),
      !p.fertig && h('button', { type: 'button', class: 'tauschen', 'aria-label': `${p.text} tauschen`, onclick: () => tauschen(p) }, pfeile())),
    p.planen && h('button', { type: 'button', class: 'knopf schmal', onclick: () => geh.schritt(p.id, geh.zettel) }, 'Nächsten Schritt festlegen'),
    p.ganz ? h('p', { class: 'weiter' }, 'Ganz geschafft!') : p.weiter && h('p', { class: 'weiter' }, `Weiter geht es ab morgen mit: ${p.weiter}`));
}

function lueckenfeld() {
  const l = r.luecke(stand);
  if (!l) return null;
  const [oben, darunter, tun] = l.art === 'schritt'
    ? [l.aufgabe.text, 'Was ist der nächste kleine Schritt?', () => geh.schritt(l.aufgabe.id, geh.zettel)]
    : ['Etwas Großes aussuchen', 'Dann kommt jeden Tag ein kleiner Schritt davon dran.', () => geh.auswahl()];
  return h('button', { type: 'button', class: 'posten gross luecke', onclick: tun }, h('span', { class: 'text' }, oben), h('span', { class: 'zusatz' }, darunter));
}

function zettel(male) {
  const z = stand.zettel;
  if (z && z.tag !== zettelTag()) aendere((s) => r.raeumeAuf(s, zettelTag())); // die App blieb über Nacht offen
  if (!stand.zettel) return geh.zeit();
  if (z.ende) return feierabend(male);
  const alle = r.ansicht(stand), feld = lueckenfeld(), warten = r.unsortierte(stand).length;
  const [, , tag] = z.tag.split('-');
  const fertig = alle.filter((p) => p.fertig).length, alles = fertig > 0 && fertig === alle.length;
  const hinweis = !alle.length ? null
    : alles ? 'Alles abgehakt. Mehr muss heute nicht sein.'
      : fertig ? `${fertig} von ${alle.length} geschafft.` : 'Antippen, wenn etwas erledigt ist. Mit den Pfeilen tauschst du es.';
  const mehr = alles && r.naechsteKleine(stand);
  const schluss = () => { aendere((s) => { s.zettel.ende = true; }); geh.zettel(); };
  male(
    h('div', { class: 'blatt zettel' }, h('div', null,
      h('div', { class: 'kopf' }, h('span', { class: 'zahl', 'aria-hidden': 'true' }, String(Number(tag))),
        h('h1', null, h('span', { class: 'nur-vorlesen' }, `${tagLang(z.tag)}. `), h('span', { 'aria-hidden': 'true' }, wochentag(z.tag), h('br'), monatJahr(z.tag))),
        link('Zeit ändern', geh.zeit)),
      feld, alle.map(zeile),
      !alle.length && !feld && h('p', { class: 'nichts' }, r.offene(stand).length ? 'Für heute ist nichts Kleines im Vorrat.' : 'Der Vorrat ist leer. Genieß den Tag oder wirf etwas Neues rein.'),
      alles && h('span', { class: 'stempel' }, 'Geschafft!'))),
    hinweis && h('p', { class: 'leise', role: 'status' }, hinweis),
    warten > 0 && link(warten === 1 ? 'Eine neue Aufgabe wartet: klein oder groß?' : `${warten} neue Aufgaben warten: klein oder groß?`, () => geh.sortieren(), { class: 'link links' }),
    wochenlink(),
    !stand.zieleGesehen && stand.aufgaben.length > 0 && link('Wofür das alles? Deine Ziele festlegen', () => geh.ziele(), { class: 'link links' }),
    unten(
      alles && knopf('Fertig für heute', schluss),
      mehr && knopf('Noch Zeit? Eine Aufgabe mehr', () => { aendere((s) => r.aufDenZettel(s, mehr.id)); zettel(erneuere); }, 'hell'),
      !alles && knopf('Neue Aufgabe reinwerfen', () => geh.reinwerfen(), 'hell'),
      h('div', { class: 'wege' },
        alles ? link('Neue Aufgabe reinwerfen', () => geh.reinwerfen()) : alle.length > 0 && link('Fertig für heute', schluss),
        link('Alle Aufgaben', () => geh.alle()))),
  );
  schirm.ruhig = true;
}
geh.zettel = () => zettel(zeige);

function tauschen(p) {
  const auswahl = r.vorschlaege(stand, p.id);
  const dann = (tun) => () => { aendere(tun); zettel(erneuere); };
  frage(`Was lieber statt „${p.text}“?`, auswahl.length ? null : 'Im Vorrat ist gerade nichts, was dafür passt.', [
    ...auswahl.map((v) => [[v.text, v.zusatz && h('span', { class: 'zusatz' }, v.zusatz)].filter(Boolean), 'grau links', dann((s) => r.tausche(s, p.id, v.id))]),
    ['Heute ganz weglassen', 'link', dann((s) => r.lasseWeg(s, p.id))],
    ['Doch behalten', ''],
  ]);
}

function feierabend(male) {
  const alle = r.ansicht(stand), fertig = alle.filter((p) => p.fertig), rest = alle.filter((p) => !p.fertig);
  const mehr = !rest.length && r.naechsteKleine(stand);
  const weiter = (tun) => () => { aendere((s) => { s.zettel.ende = false; tun?.(s); }); geh.zettel(); };
  const alt = stand.gesichert ? tageBis(stand.gesichert, zettelTag()) : null;
  const planen = alle.find((p) => p.planen);
  male(
    h('span', { class: 'datum' }, tagLang(stand.zettel.tag)),
    h('h1', { class: 'riesig' }, 'Das war’s für heute.'),
    fertig.length > 0 && !rest.length && h('span', { class: 'stempel' }, 'Alles geschafft!'),
    fertig.length > 0 && h('div', { class: 'geschafft' }, h('h2', null, 'Geschafft'), fertig.map((p) => h('div', null, haken(), h('span', null, p.text, p.ziel && h('span', { class: 'zusatz zielmarke' }, p.ziel))))),
    planen && knopf('Nächsten Schritt festlegen', () => geh.schritt(planen.id, geh.zettel), 'hell'),
    rest.length > 0 && h('div', { class: 'karte' }, h('h2', null, 'Geht zurück in den Vorrat'), rest.map((p) => h('span', { class: 'text' }, p.text)),
      h('p', { class: 'leise' }, 'Nicht schlimm. Es kommt an einem anderen Tag wieder.')),
    unten(
      geh.wocheOffen() && knopf(istSonntag(zettelTag()) ? 'Die nächste Woche planen' : 'Diese Woche noch planen', geh.woche, 'hell'),
      (alt === null || alt >= 7) && h('p', { class: 'leise' }, alt === null ? 'Deine Aufgaben sind noch nie gesichert. ' : `Zuletzt gesichert vor ${alt} Tagen. `, link('Jetzt sichern', () => geh.sicherung(geh.zettel), { class: 'link im-text' })),
      h('p', null, lage.wecker ? `${new Date().getHours() < 9 ? naechstesMal() : 'Morgen'} um 9 kommt dein nächster Zettel.` : 'Morgen wartet hier ein neuer Zettel.'),
      rest.length > 0 ? knopf('Doch noch weitermachen', weiter(), 'hell')
        : mehr && knopf('Noch Zeit? Eine Aufgabe mehr', weiter((s) => r.aufDenZettel(s, mehr.id)), 'hell'),
      h('div', { class: 'wege' }, link('Neue Aufgabe reinwerfen', () => geh.reinwerfen()), link('Alle Aufgaben', () => geh.alle()))),
  );
  schirm.ruhig = true;
}
