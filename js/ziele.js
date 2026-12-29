// Wofür das alles: bis zu drei Ziele, welche Aufgaben dazugehören und wie weit man ist. Dazu die eigenen Mengen.
import { frage, geh, h, haken, knopf, link, unten, zeige, zurueck } from './bau.js';
import * as r from './regeln.js';
import { tagKurz, zettelTag } from './tage.js';
import { aendere, stand } from './vorrat.js';

const mal = (n, eins, viele) => (n === 1 ? `1 ${eins}` : `${n} ${viele}`);

/** Wie weit ist ein Ziel? In einem Satz, ohne Prozente, die niemand kennt. */
export const standText = (z) => {
  const { getan, woche, zuletzt } = r.zielstand(stand, z.id, zettelTag());
  if (!getan) return 'Noch nichts dafür geschafft.';
  if (woche === getan) return `Diese Woche ${mal(getan, 'Sache', 'Sachen')} dafür geschafft.`;
  return `${mal(getan, 'Sache', 'Sachen')} dafür geschafft${woche ? `, ${woche} davon diese Woche` : `, zuletzt am ${tagKurz(zuletzt)}`}.`;
};

geh.ziele = () => {
  if (!stand.zieleGesehen) aendere((s) => { s.zieleGesehen = true; });
  const ziele = r.ziele(stand), erreicht = stand.ziele.filter((z) => z.erreicht);
  const karte = (z) => {
    const { offen } = r.zielstand(stand, z.id, zettelTag());
    const zeile = (a) => h('div', null, h('span', { class: 'text' }, a.text), a.art === 'gross' && a.schritt && !a.schrittFertig && h('span', { class: 'zusatz' }, `Als Nächstes: ${a.schritt}`));
    return h('section', { class: 'karte ziel' },
      h('div', { class: 'oben' }, h('h2', null, z.text), link('Ändern', () => geh.ziel(z.id), { 'aria-label': `${z.text} ändern` })),
      h('p', { class: 'leise' }, standText(z)),
      offen.length ? h('div', { class: 'zeilen' }, offen.slice(0, 4).map(zeile), offen.length > 4 && h('p', { class: 'leise' }, `und ${offen.length - 4} weitere`))
        : h('p', null, 'Gerade gehört keine offene Aufgabe dazu. Was wäre das Nächste?'),
      h('div', { class: 'zwei' }, knopf('Neue Aufgabe', () => geh.reinwerfen(z.id, geh.ziele), 'grau schmal'),
        r.offene(stand).length > 0 && knopf('Zuordnen', () => geh.zuordnen(z.id), 'grau schmal')));
  };
  zeige(
    zurueck(() => (stand.zettel ? geh.zettel() : geh.heute()), stand.zettel ? 'Zurück zum Zettel' : 'Zurück'),
    h('h1', null, 'Meine Ziele'),
    !ziele.length && h('p', { class: 'gross-text' }, 'Was willst du in den nächsten Monaten erreichen? Ein bis drei Ziele reichen. Dann achtet dein Zettel darauf, dass regelmäßig etwas dafür dabei ist.'),
    ziele.map(karte),
    erreicht.length > 0 && h('details', null, h('summary', null, 'Schon erreicht'),
      h('div', { class: 'geschafft' }, erreicht.map((z) => h('div', null, haken(), h('span', null, z.text, h('span', { class: 'zusatz' }, tagKurz(z.erreicht))))))),
    unten(ziele.length < r.HOECHSTENS_ZIELE ? knopf('Ziel hinzufügen', () => geh.ziel(), ziele.length ? 'hell' : '')
      : h('p', { class: 'leise' }, 'Mehr als drei Ziele ziehen sich gegenseitig die Kraft weg.')),
  );
};

geh.ziel = (id = null) => {
  const z = stand.ziele.find((x) => x.id === id);
  const meldung = h('p', { class: 'meldung', role: 'alert' });
  const text = h('input', { type: 'text', id: 'zieltext', class: 'eingabe', maxlength: r.TEXT_LAENGE, autocomplete: 'off', enterkeyhint: 'done', value: z?.text ?? '', oninput: () => { meldung.textContent = ''; } });
  zeige(
    zurueck(geh.ziele),
    h('h1', null, h('label', { for: 'zieltext' }, z ? 'Ziel ändern' : 'Was willst du erreichen?')),
    h('p', { class: 'leise' }, 'Am besten so, dass du merkst, wann es geschafft ist.'),
    text, meldung,
    unten(
      knopf('Speichern', () => {
        if (!text.value.trim()) { meldung.textContent = 'Schreib erst dein Ziel auf.'; text.focus(); return; }
        if (z) { aendere(() => { z.text = text.value.replace(/\s+/g, ' ').trim(); }); return geh.ziele(); }
        const neu = aendere((s) => r.legeZielAn(s, text.value, zettelTag()));
        return neu && r.offene(stand).length ? geh.zuordnen(neu.id) : geh.ziele();
      }),
      z && knopf('Ziel erreicht', () => {
        aendere(() => { z.erreicht = zettelTag(); });
        const { getan } = r.zielstand(stand, z.id, zettelTag());
        zeige(h('div', { class: 'mitte' }, h('span', { class: 'stempel' }, 'Erreicht!'), h('h1', null, z.text), h('p', { class: 'gross-text' }, getan ? `Dafür hast du ${mal(getan, 'Sache', 'Sachen')} geschafft. Stark!` : 'Stark!')), unten(knopf('Weiter', geh.ziele)));
      }, 'hell'),
      z && link('Ziel löschen', () => frage(`„${z.text}“ löschen?`, 'Die Aufgaben dazu bleiben.', [['Löschen', 'grau', () => { aendere((s) => r.loescheZiel(s, z.id)); geh.ziele(); }], ['Behalten', '']]))),
  );
  if (!z) text.focus();
};

/** Welche offenen Aufgaben gehören zum Ziel? */
geh.zuordnen = (id) => {
  const z = stand.ziele.find((x) => x.id === id);
  const alle = r.offene(stand).sort((a, b) => (b.ziel === id) - (a.ziel === id) || (b.art === 'gross') - (a.art === 'gross') || a.text.localeCompare(b.text, 'de'));
  const an = new Set(alle.filter((a) => a.ziel === id).map((a) => a.id));
  zeige(
    zurueck(geh.ziele),
    h('span', { class: 'datum' }, z.text),
    h('h1', null, 'Was bringt dich dahin?'),
    h('p', { class: 'leise' }, 'Tippe an, was dazu beiträgt. Meist sind das nur wenige.'),
    h('div', { class: 'wahl schlicht' }, alle.map((a) => {
      const k = h('button', { type: 'button', 'aria-pressed': String(an.has(a.id)), onclick: () => {
        if (!an.delete(a.id)) an.add(a.id);
        k.setAttribute('aria-pressed', String(an.has(a.id)));
        k.firstChild.classList.toggle('an', an.has(a.id));
      } }, haken(an.has(a.id)), h('span', null, a.text, a.art === 'gross' && h('span', { class: 'zusatz' }, 'Groß')));
      return k;
    })),
    unten(knopf('Speichern', () => { aendere((s) => r.ordneZu(s, id, [...an])); geh.ziele(); })),
  );
};

// ---------- Eigene Mengen ----------

geh.mengen = () => {
  const regler = (art, sorte, name) => {
    const wert = () => r.mengeVon(stand, art)[sorte];
    const zahl = h('b', { role: 'status' }, String(wert()));
    const um = (n) => () => { aendere((s) => r.stelleMenge(s, art, { ...r.mengeVon(s, art), [sorte]: wert() + n })); zahl.textContent = String(wert()); };
    return h('div', { class: 'regler' }, h('span', null, name),
      h('button', { type: 'button', 'aria-label': `${name} weniger, ${r.MENGEN[art].name}`, onclick: um(-1) }, '−'), zahl,
      h('button', { type: 'button', 'aria-label': `${name} mehr, ${r.MENGEN[art].name}`, onclick: um(1) }, '+'));
  };
  zeige(
    zurueck(geh.zeit),
    h('h1', null, 'Wie viel passt zu dir?'),
    h('p', { class: 'leise' }, 'Lieber etwas zu wenig. Eine Aufgabe mehr geht immer noch.'),
    Object.entries(r.MENGEN).map(([art, m]) => {
      const x = r.schnitt(stand, art);
      return h('section', { class: 'karte' }, h('h2', null, m.name), regler(art, 'gross', 'Schritte von Großem'), regler(art, 'klein', 'Kleine Aufgaben'),
        x && h('p', { class: 'leise' }, `Geschafft hast du an solchen Tagen im Schnitt ${String(x.fertig).replace('.', ',')} von ${String(x.von).replace('.', ',')}.`));
    }),
    unten(knopf('Fertig', geh.zeit)),
  );
};
