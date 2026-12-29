// Aufgaben hereinholen und pflegen: reinwerfen, einfügen, einsortieren, aussuchen, Schritte, Liste, ändern, sichern
import { blatt, einmal, erneuere, frage, geh, h, haken, knopf, link, schirm, unten, zeige, zurueck } from './bau.js';
import * as r from './regeln.js';
import { dateiname, oeffne, packe } from './sicherung.js';
import { bisText, tagKurz, tagLang, zettelTag } from './tage.js';
import { aendere, ersetze, stand } from './vorrat.js';

const heim = () => (stand.zettel ? geh.zettel() : geh.start());
const heimText = () => (stand.zettel ? 'Zurück zum Zettel' : 'Zurück');
const eingabe = (werte) => h('input', { type: 'text', maxlength: r.TEXT_LAENGE, autocomplete: 'off', enterkeyhint: 'done', onkeydown: (e) => { if (e.key === 'Enter') e.target.blur(); }, ...werte });
const terminfeld = (bis) => {
  // Ein leeres Datumsfeld zeigt das iPhone ganz ohne Text, deshalb der eigene Hinweis darüber
  const feld = h('input', { type: 'date', id: 'termin', value: bis ?? '', oninput: () => zeigeLeer() });
  const huelle = h('span', { class: 'datumsfeld' }, feld);
  const zeigeLeer = () => huelle.classList.toggle('leer', !feld.value);
  zeigeLeer();
  return [feld, h('div', { class: 'termin' }, h('label', { for: 'termin' }, 'Bis wann, falls nötig'), huelle)];
};
const kachel = (art, onclick) => h('button', { type: 'button', class: `kachel ${art}`, onclick },
  h('b', null, art === 'klein' ? 'Klein' : 'Groß'), h('span', null, art === 'klein' ? 'In einem Rutsch erledigt' : 'Braucht mehrere Schritte'));
/** „Kommt wieder“: nie, jede Woche, … */
const wiederfeld = (wert, onchange) => {
  const feld = h('select', { id: 'wieder', onchange: () => onchange?.(feld.value) }, h('option', { value: '' }, 'nie'), Object.entries(r.WIEDER).map(([k, w]) => h('option', { value: k }, w.name)));
  feld.value = wert ?? '';
  return [feld, h('div', { class: 'termin' }, h('label', { for: 'wieder' }, 'Kommt wieder'), h('span', { class: 'wahlfeld' }, feld))];
};
/** „Für dein Ziel“, nur wenn es Ziele gibt */
const zielfeld = (wert) => {
  const ziele = r.ziele(stand);
  const feld = h('select', { id: 'ziel' }, h('option', { value: '' }, 'keins'), ziele.map((z) => h('option', { value: z.id }, z.text)));
  feld.value = ziele.some((z) => z.id === wert) ? wert : '';
  return [feld, ziele.length > 0 && h('div', { class: 'termin' }, h('label', { for: 'ziel' }, 'Für dein Ziel'), h('span', { class: 'wahlfeld' }, feld))];
};
const wannfeld = (wert) => {
  const feld = eingabe({ id: 'wann', class: 'eingabe', value: wert ?? '', placeholder: 'z. B. nach dem Frühstück' });
  return [feld, h('div', { class: 'feld' }, h('label', { for: 'wann' }, 'Wann und wo? Dann fängst du leichter an.'), feld)];
};
const gewaehlte = () => r.offene(stand, 'gross').filter((a) => a.gewaehlt);

// ---------- Zum ersten Mal hier ----------

geh.leer = () => { zeige(
  blatt(h('h1', null, 'Dein Zettel ist noch leer.'),
    h('p', null, 'Hol zuerst deine alten Aufgaben herein. Du fügst sie auf einmal ein, danach tippst du bei jeder nur an, ob sie klein oder groß ist.')),
  unten(
    knopf('Mehrere Aufgaben einfügen', () => geh.einfuegen(geh.leer)),
    knopf('Eine Aufgabe reinwerfen', () => geh.reinwerfen(), 'hell'),
    link('Sicherung laden', () => geh.sicherung(geh.leer))),
); schirm.ruhig = true; };

// ---------- Eine Aufgabe reinwerfen ----------

geh.reinwerfen = (zielId = null, woher = null) => {
  const meldung = h('p', { class: 'meldung', role: 'alert' });
  const text = eingabe({ id: 'neu', class: 'eingabe', oninput: () => { meldung.textContent = ''; } });
  const [termin, terminReihe] = terminfeld();
  const [ziel, zielReihe] = zielfeld(zielId);
  const sichern = (art) => () => {
    if (!text.value.trim()) { meldung.textContent = 'Schreib erst auf, was zu tun ist.'; text.focus(); return; }
    const a = aendere((s) => { const neu = r.legeAn(s, { text: text.value, art, bis: termin.value, ziel: ziel.value }, zettelTag()); r.nimmFaelligeAuf(s); return neu; });
    gespeichert(a.id);
  };
  zeige(
    zurueck(woher ?? heim, woher ? 'Zurück' : heimText()),
    h('h1', null, h('label', { for: 'neu' }, 'Was ist zu tun?')),
    text, terminReihe, zielReihe,
    h('p', { class: 'fett' }, 'Antippen und gespeichert:'),
    h('div', { class: 'kacheln' }, kachel('klein', sichern('klein')), kachel('gross', sichern('gross'))),
    meldung,
  );
  text.focus();
};

function gespeichert(id) {
  const a = r.finde(stand, id), z = stand.zettel;
  const drauf = z?.posten.some((p) => p.id === id);
  const nochPlatz = gewaehlte().length < r.HOECHSTENS_GROSSE;
  const folge = drauf ? 'steht schon auf deinem Zettel für heute.'
    : a.art === 'gross' ? 'liegt jetzt bei den großen Aufgaben.' : 'liegt jetzt im Vorrat und kommt an einem passenden Tag auf den Zettel.';
  zeige(
    zurueck(heim, heimText()),
    h('div', { class: 'mitte' }, h('h1', null, 'Gespeichert.'), h('p', { class: 'gross-text' }, `„${a.text}“ ${folge}`),
      a.art === 'klein' && wiederfeld(a.wieder, (wieder) => aendere((s) => r.aendere(s, id, { bis: a.bis, wieder })))[1]),
    unten(
      knopf('Noch eine Aufgabe', () => geh.reinwerfen()),
      a.art === 'klein' && z && !z.ende && !drauf && knopf('Gleich auf den Zettel für heute', () => { aendere((s) => r.aufDenZettel(s, id)); geh.zettel(); }, 'hell'),
      a.art === 'gross' && nochPlatz && knopf('Diese Woche angehen', () => { aendere((s) => r.waehle(s, [...gewaehlte().map((x) => x.id), id])); geh.schritt(id, heim); }, 'hell')),
  );
}

// ---------- Viele auf einmal ----------

geh.einfuegen = (woher = () => geh.alle()) => {
  const feld = h('textarea', { id: 'liste', class: 'eingabe liste', autocomplete: 'off', oninput: pruefe });
  const hinweis = h('p', { class: 'leise', role: 'status' });
  const weiter = knopf('', () => { aendere((s) => r.fuegeEin(s, feld.value, zettelTag())); geh.sortieren(); });
  const einsetzen = knopf('Kopierte Liste einsetzen', async () => {
    try { feld.value = await navigator.clipboard.readText(); pruefe(); } catch { /* unten steht, wie es von Hand geht */ }
    if (!feld.value.trim()) { feld.focus(); hinweis.textContent = 'Halte den Finger kurz ins Feld und wähle „Einsetzen“.'; }
  });
  const leeren = link('Feld leeren', () => { feld.value = ''; pruefe(); });
  function pruefe() {
    const { neu, doppelt } = r.pruefeListe(stand, feld.value);
    const etwas = Boolean(feld.value.trim());
    weiter.textContent = neu.length === 1 ? '1 Aufgabe übernehmen' : `${neu.length} Aufgaben übernehmen`;
    weiter.hidden = !neu.length;
    einsetzen.hidden = etwas;
    leeren.hidden = !etwas;
    hinweis.textContent = !etwas ? 'Kopiere die Liste zuerst, dann tippst du hier auf den Knopf.'
      : doppelt ? `${doppelt === 1 ? 'Eine Aufgabe gibt' : `${doppelt} Aufgaben gibt`} es schon, ${doppelt === 1 ? 'die' : 'sie'} lasse ich weg.` : '';
  }
  pruefe();
  zeige(
    zurueck(woher),
    h('h1', null, h('label', { for: 'liste' }, 'Mehrere Aufgaben einfügen')),
    h('p', { class: 'leise' }, 'Jede Zeile wird eine Aufgabe. Zum Beispiel eine Liste, die Claude dir geschrieben hat.'),
    feld, hinweis, unten(einsetzen, weiter, leeren),
  );
};

/** Eine nach der anderen: klein oder groß? Der Rest wartet, wenn man aufhört. */
geh.sortieren = (verlauf = [], dann = null) => {
  const offen = r.unsortierte(stand), a = offen[0];
  const letzte = verlauf.at(-1);
  const einenZurueck = letzte && link('Einen zurück', () => {
    aendere((s) => (letzte.weg ? s.aufgaben.unshift(letzte.weg) : r.sortiere(s, letzte.id, null)));
    // Wieder nach vorn, damit dieselbe Aufgabe noch einmal gefragt wird
    aendere((s) => { const id = letzte.weg?.id ?? letzte.id; s.aufgaben.sort((x, y) => (y.id === id) - (x.id === id)); });
    geh.sortieren(verlauf.slice(0, -1), dann);
  });
  if (!a) {
    aendere(r.fuelleNach);
    const k = verlauf.filter((v) => v.art === 'klein').length, g = verlauf.filter((v) => v.art === 'gross').length;
    const grosses = r.offene(stand, 'gross').length > 0 && gewaehlte().length < r.HOECHSTENS_GROSSE;
    return zeige(
      h('div', { class: 'mitte' }, h('h1', null, 'Alles einsortiert.'),
        h('p', { class: 'gross-text' }, `Neu im Vorrat: ${k} kleine und ${g === 1 ? '1 große Aufgabe' : `${g} große Aufgaben`}.`)),
      dann ? unten(knopf('Weiter', dann), einenZurueck) : unten(
        grosses && knopf('Großes für diese Woche aussuchen', () => geh.auswahl()),
        knopf(stand.zettel ? 'Zum Zettel' : 'Zum Zettel für heute', geh.start, grosses ? 'hell' : ''),
        einenZurueck),
    );
  }
  const nimm = (art) => () => { aendere((s) => r.sortiere(s, a.id, art)); geh.sortieren([...verlauf, { id: a.id, art }], dann); };
  zeige(
    h('div', { class: 'oben' }, h('span', { class: 'datum' }, 'Deine neuen Aufgaben'), h('span', { class: 'leise' }, offen.length === 1 ? 'die letzte' : `noch ${offen.length}`)),
    h('div', { class: 'blatt einzeln' }, h('div', null, h('h1', null, a.text))),
    h('p', { class: 'gross-text' }, 'Ist das klein oder groß?'),
    h('div', { class: 'kacheln' }, kachel('klein', nimm('klein')), kachel('gross', nimm('gross'))),
    h('div', { class: 'oben' }, link('Brauche ich nicht mehr', () => { aendere((s) => r.loesche(s, a.id)); geh.sortieren([...verlauf, { weg: a }], dann); }, { class: 'link links' }), einenZurueck),
    unten(link(dann ? 'Überspringen' : 'Später weitermachen', dann ?? (() => (stand.zettel ? geh.zettel() : geh.zeit())))),
  );
};

// ---------- Großes für die Woche ----------

/** Beim Planen der Woche kommt sie mit eigener Überschrift und eigenem Weg danach (woche.js). */
geh.auswahl = (woche = null) => {
  const an = new Set(gewaehlte().map((a) => a.id));
  let voll = false;
  const male = (wie) => {
    const grosse = r.offene(stand, 'gross').filter((a) => !r.ruht(a, zettelTag())).sort((a, b) => Boolean(r.zielVon(stand, b)) - Boolean(r.zielVon(stand, a)));
    const leer = an.size < r.HOECHSTENS_GROSSE ? r.ziele(stand).filter((z) => !grosse.some((a) => an.has(a.id) && a.ziel === z.id)) : [];
    const zahl = `${an.size} von höchstens ${r.HOECHSTENS_GROSSE}`;
    wie(
      woche ? woche.oben(zahl) : [zurueck(heim, heimText()), h('div', { class: 'oben' }, h('span', { class: 'datum' }, 'Deine großen Aufgaben'), h('span', { class: 'leise' }, zahl))],
      h('h1', null, woche?.titel ?? 'Was ist dir diese Woche wichtig?'),
      h('div', { class: 'wahl' }, grosse.map((a) => h('button', { type: 'button', 'aria-pressed': String(an.has(a.id)), 'data-marke': a.id, onclick: () => {
        voll = !an.has(a.id) && an.size >= r.HOECHSTENS_GROSSE;
        if (an.has(a.id)) an.delete(a.id); else if (!voll) an.add(a.id);
        male(erneuere);
      } }, haken(an.has(a.id)), h('span', null, a.text, a.bis && h('span', { class: 'zusatz' }, bisText(a.bis, zettelTag())), r.zielVon(stand, a) && h('span', { class: 'zusatz zielmarke' }, r.zielVon(stand, a).text))))),
      leer.length > 0 && h('p', { class: 'leise' }, `Noch nichts dabei für: ${leer.map((z) => z.text).join(', ')}`),
      h('p', { class: 'meldung', role: 'status' }, voll ? `Mehr als ${r.HOECHSTENS_GROSSE} wird zu viel. Nimm erst eine heraus.` : ''),
      unten(knopf('Weiter', () => {
        if (an.size > r.HOECHSTENS_GROSSE) { voll = true; male(erneuere); return; }
        aendere((s) => r.waehle(s, [...an]));
        const fragen = gewaehlte().filter((a) => !a.schritt || a.schrittFertig).map((a) => a.id);
        const naechste = (i) => () => (i < fragen.length ? geh.schritt(fragen[i], naechste(i + 1), fragen.length > 1 ? `${i + 1} von ${fragen.length}` : '', { wort: 'Überspringen' }) : (woche?.dann ?? geh.start)());
        naechste(0)();
      }), woche?.spaeter()),
    );
  };
  male(zeige);
};

/** Fragt nach dem ersten oder nächsten kleinen Schritt */
geh.schritt = (id, dann, zaehler = '', { wort = '', kleiner = false } = {}) => {
  const a = r.finde(stand, id);
  const danach = a.schrittFertig, heute = stand.zettel?.posten.some((p) => p.id === id && p.fertig);
  const meldung = h('p', { class: 'meldung', role: 'alert' });
  const feld = eingabe({ id: 'schritt', class: 'eingabe', oninput: () => { meldung.textContent = ''; } });
  const [wann, wannReihe] = wannfeld();
  const antwort = (titel, text) => zeige(h('div', { class: 'mitte' }, h('h1', null, titel), h('p', { class: 'gross-text' }, text)), unten(knopf('Weiter', dann)));
  zeige(
    zurueck(dann, wort || (kleiner ? 'Überspringen' : stand.zettel ? 'Zurück zum Zettel' : 'Zurück')),
    h('div', { class: 'oben' }, h('span', { class: 'marke' }, a.text), zaehler && h('span', { class: 'leise' }, zaehler)),
    danach && h('p', { class: 'erledigt' }, haken(), h('span', null, `Erledigt: ${a.schritt || a.text}`)),
    h('h1', { class: 'mittel' }, h('label', { for: 'schritt' }, kleiner && a.schritt ? 'Was wäre ein kleinerer Schritt?' : `Was ist der ${danach ? 'nächste' : 'erste'} kleine Schritt?`)),
    kleiner && a.schritt && !danach && h('p', null, `Bisher: ${a.schritt}`),
    h('p', { class: 'leise' }, heute ? 'Er kommt frühestens morgen auf deinen Zettel.' : 'So klein, dass du ihn an einem Tag schaffst. Nur dieser Schritt kommt auf deinen Zettel.'),
    feld, wannReihe,
    knopf('Merken', () => {
      if (!feld.value.trim()) { meldung.textContent = 'Schreib erst den Schritt auf.'; feld.focus(); return; }
      aendere((s) => r.setzeSchritt(s, id, feld.value, zettelTag(), wann.value));
      dann();
    }),
    h('div', { class: 'zwei' },
      danach && knopf('Ganz fertig', () => { aendere((s) => r.erledige(s, id, zettelTag())); antwort(`„${a.text}“ ist geschafft.`, 'Die große Aufgabe ist komplett erledigt. Stark!'); }, 'hell'),
      knopf('Weiß ich nicht', () => antwort('Macht nichts.', 'Dein Zettel fragt dich später noch einmal.'), 'hell')),
    meldung,
  );
  feld.focus();
};

// ---------- Alle Aufgaben ----------

let suche = '';
geh.alle = (behalte = false) => {
  if (!behalte) suche = '';
  const heute = zettelTag();
  const liste = h('div', { class: 'gruppen' });
  const eintrag = (a) => h('button', { type: 'button', onclick: () => geh.aendern(a.id) },
    h('span', null, h('span', { class: 'text' }, a.text), zusatz(a) && h('span', { class: 'zusatz' }, zusatz(a))), h('span', { class: 'pfeil', 'aria-hidden': 'true' }));
  const zusatz = (a) => (a.erledigt ? `Erledigt am ${tagLang(a.erledigt)}` : [
    r.ruht(a, heute) ? `Ab ${tagKurz(a.ruhtBis)}` : '',
    a.art === 'gross' && a.schritt && !a.schrittFertig ? `Als Nächstes: ${a.schritt}` : '',
    a.wieder ? r.WIEDER[a.wieder].name.replace(/^./, (b) => b.toUpperCase()) : '',
    a.bis ? bisText(a.bis, heute).replace(/^./, (b) => b.toUpperCase()) : '',
    r.zielVon(stand, a) ? `Ziel: ${r.zielVon(stand, a).text}` : ''].filter(Boolean).join(' · '));
  const gruppe = (titel, art, xs, knopfchen) => xs.length > 0 && h('section', null,
    h('div', { class: 'oben' }, h('h2', { class: art }, titel), knopfchen), h('div', { class: 'eintraege' }, xs.map(eintrag)));
  function fuelle() {
    const w = suche.trim().toLocaleLowerCase('de'), wach = (a) => !r.ruht(a, heute);
    const passt = (a) => !w || `${a.text} ${a.schritt}`.toLocaleLowerCase('de').includes(w);
    const nachName = (x, y) => x.text.localeCompare(y.text, 'de');
    const neu = r.unsortierte(stand).filter(passt);
    const gross = r.offene(stand, 'gross').filter(passt).filter(wach).sort((x, y) => y.gewaehlt - x.gewaehlt || nachName(x, y));
    const diese = gross.filter((a) => a.gewaehlt), andere = gross.filter((a) => !a.gewaehlt);
    const pause = r.offene(stand).filter(passt).filter((a) => a.art && !wach(a)).sort((x, y) => x.ruhtBis.localeCompare(y.ruhtBis));
    const klein = r.offene(stand, 'klein').filter(passt).filter(wach).sort((x, y) => (x.bis ?? '9').localeCompare(y.bis ?? '9') || nachName(x, y));
    const fertig = stand.aufgaben.filter((a) => a.erledigt && passt(a)).sort((x, y) => y.erledigt.localeCompare(x.erledigt)).slice(0, w ? 50 : 20);
    const aussuchen = link(diese.length ? 'Ändern' : 'Aussuchen', () => geh.auswahl());
    const teile = [
      gruppe('Noch einsortieren', 'neu', neu, link('Klein oder groß?', () => geh.sortieren())),
      gruppe('Groß, diese Woche', 'gross', diese, aussuchen),
      gruppe(diese.length ? 'Groß, später' : 'Groß', 'gross', andere, !diese.length && aussuchen),
      gruppe('Klein', 'klein', klein),
      gruppe('Kommt später wieder', 'pause', pause),
      fertig.length > 0 && h('details', { open: Boolean(w) }, h('summary', null, 'Zuletzt erledigt'), h('div', { class: 'eintraege' }, fertig.map(eintrag))),
    ].filter(Boolean);
    liste.replaceChildren(...(teile.length ? teile : [h('p', null, w ? 'Dazu gibt es keine Aufgabe.' : 'Noch keine Aufgaben.')]));
  }
  fuelle();
  zeige(
    zurueck(heim, heimText()),
    h('h1', null, 'Alle Aufgaben'),
    h('div', { class: 'zwei' }, knopf('Meine Ziele', () => geh.ziele(), 'hell schmal'), r.offene(stand).length > 0 && knopf('Woche planen', () => geh.woche(), 'hell schmal')),
    stand.aufgaben.length > 7 && h('input', { type: 'search', class: 'suche', 'aria-label': 'Aufgaben durchsuchen', placeholder: 'Suchen', autocomplete: 'off', value: suche, oninput: (e) => { suche = e.target.value; fuelle(); } }),
    liste,
    unten(h('div', { class: 'wege vier' }, link('Mehrere einfügen', () => geh.einfuegen()), link('Rückblick', () => geh.rueckblick()), link('Sicherung', () => geh.sicherung()), link('Mitteilungen', () => geh.mitteilungen()))),
  );
};

geh.aendern = (id) => {
  const a = r.finde(stand, id);
  const fertig = () => geh.alle(true);
  const loeschen = link('Aufgabe löschen', () => frage(`„${a.text}“ löschen?`, 'Die Aufgabe ist dann weg. Zurückholen geht nur über eine Sicherung.', [
    ['Löschen', 'grau', () => { aendere((s) => r.loesche(s, id)); fertig(); }], ['Behalten', '']]));
  if (a.erledigt) {
    return zeige(zurueck(fertig), h('p', { class: 'erledigt' }, haken(), h('span', null, `Erledigt am ${tagLang(a.erledigt)}`)), h('h1', null, a.text),
      a.wieder && h('p', null, `Kommt am ${tagKurz(r.WIEDER[a.wieder].ab(a.erledigt))} wieder.`),
      a.art === 'gross' && a.schritte.length > 0 && h('div', { class: 'karte' }, h('h2', null, 'Deine Schritte'), a.schritte.map((s) => h('span', { class: 'text' }, s.text))),
      unten(knopf('Doch noch offen', () => { aendere((s) => r.oeffneWieder(s, id)); fertig(); }, 'hell'), loeschen));
  }
  let art = a.art;
  const schrittVorher = a.schrittFertig ? '' : a.schritt;
  const text = eingabe({ id: 'name', class: 'eingabe', value: a.text });
  const schritt = eingabe({ id: 'naechster', class: 'eingabe', value: schrittVorher });
  const [wann, wannReihe] = wannfeld(a.schrittFertig ? '' : a.wann);
  const schrittFeld = h('div', { class: 'feld' }, h('label', { for: 'naechster' }, 'Nächster kleiner Schritt'), schritt, wannReihe);
  const [termin, terminReihe] = terminfeld(a.bis);
  const [wieder, wiederReihe] = wiederfeld(a.wieder);
  const [ziel, zielReihe] = zielfeld(a.ziel);
  const getan = a.art === 'gross' ? [...a.schritte.map((x) => x.text), ...(a.schrittFertig ? [a.schritt || a.text] : [])] : [];
  const pause = r.ruht(a, zettelTag()) && h('div', { class: 'termin' }, h('span', null, `Kommt erst ab ${tagKurz(a.ruhtBis)} wieder auf den Zettel`),
    link('Jetzt schon', () => { aendere((s) => r.beendePause(s, id)); fertig(); }));
  const wahl = Object.entries({ klein: 'Klein', gross: 'Groß' }).map(([k, name]) => h('button', { type: 'button', class: `art ${k}`, onclick: () => { art = k; zeigeArt(); } }, name));
  const zeigeArt = () => { wahl.forEach((w) => w.setAttribute('aria-pressed', String(w.classList.contains(art)))); schrittFeld.hidden = art !== 'gross'; wiederReihe.hidden = art !== 'klein'; };
  zeigeArt();
  zeige(
    zurueck(fertig),
    h('h1', null, 'Aufgabe ändern'),
    h('div', { class: 'feld' }, h('label', { for: 'name' }, 'Was ist zu tun?'), text),
    h('div', { class: 'zwei', role: 'group', 'aria-label': 'Klein oder groß' }, wahl),
    schrittFeld, terminReihe, wiederReihe, zielReihe, pause,
    getan.length > 0 && h('details', null, h('summary', null, getan.length === 1 ? 'Schon 1 Schritt geschafft' : `Schon ${getan.length} Schritte geschafft`), h('div', { class: 'geschafft' }, getan.map((x) => h('div', null, haken(), h('span', null, x))))),
    unten(
      knopf('Speichern', () => {
        const neuerSchritt = schritt.value.trim() !== schrittVorher ? schritt.value : undefined;
        aendere((s) => { r.aendere(s, id, { text: text.value, art, bis: termin.value, schritt: neuerSchritt, wann: art === 'gross' ? wann.value : '', wieder: wieder.value, ziel: ziel.value }); r.nimmFaelligeAuf(s); });
        fertig();
      }),
      knopf('Ist schon erledigt', () => { aendere((s) => r.erledige(s, id, zettelTag())); fertig(); }, 'hell'),
      loeschen),
  );
};

// ---------- Sicherung ----------

/** Muss direkt aus einem Tipp heraus aufgerufen werden. Gibt „ok“, „abgebrochen“ oder „fehler“ zurück. */
export const sichereDatei = einmal(async () => {
  const tag = zettelTag();
  const datei = new File([packe({ ...stand, gesichert: tag }, tag)], dateiname(tag), { type: 'application/json' });
  try {
    if (navigator.canShare?.({ files: [datei] })) await navigator.share({ files: [datei] });
    else {
      const adresse = URL.createObjectURL(datei);
      h('a', { href: adresse, download: datei.name }).click();
      setTimeout(() => URL.revokeObjectURL(adresse), 60000);
    }
  } catch (e) { return e.name === 'AbortError' ? 'abgebrochen' : 'fehler'; }
  aendere((s) => { s.gesichert = tag; });
  return 'ok';
});

geh.sicherung = (woher = () => geh.alle()) => {
  const meldung = h('p', { class: 'meldung', role: 'alert' });
  const wann = h('b', null);
  const zeigeWann = () => { wann.textContent = !stand.gesichert ? 'Noch nie' : stand.gesichert === zettelTag() ? 'Heute' : tagLang(stand.gesichert); };
  zeigeWann();

  const sichern = async () => {
    meldung.textContent = '';
    if (await sichereDatei() === 'fehler') meldung.textContent = 'Das hat nicht geklappt. Versuch es gleich noch einmal.';
    zeigeWann();
  };

  const wahl = h('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: async () => {
    const [datei] = wahl.files;
    wahl.value = '';
    if (!datei) return;
    let s;
    try { s = oeffne(await datei.text()); } catch { meldung.textContent = 'Das ist keine Sicherung vom Tageszettel.'; return; }
    meldung.textContent = '';
    const n = r.offene(s.stand).length, jetzt = r.offene(stand).length;
    const laden = async () => { await ersetze(s.stand); geh.start(); };
    frage(s.tag ? `Sicherung vom ${tagLang(s.tag).split(', ')[1]} laden?` : 'Diese Sicherung laden?',
      `Darin ${n === 1 ? 'ist 1 offene Aufgabe' : `sind ${n} offene Aufgaben`}. ${jetzt ? `Deine ${jetzt === 1 ? 'jetzige' : `${jetzt} jetzigen`} in der App ${jetzt === 1 ? 'wird' : 'werden'} dadurch ersetzt.` : ''}`,
      jetzt ? [['Laden und ersetzen', 'grau', laden], ['Alles lassen, wie es ist', '']] : [['Laden', '', laden], ['Abbrechen', 'grau']]);
  } });

  zeige(
    zurueck(woher),
    h('h1', null, 'Sicherung'),
    h('p', null, 'Deine Aufgaben liegen nur auf diesem iPhone. Geht es verloren oder löschst du die App, hilft dir nur eine Sicherung.'),
    stand.aufgaben.length > 0 && h('div', { class: 'karte' },
      h('p', { role: 'status', class: 'wann' }, h('span', { class: 'leise' }, 'Zuletzt gesichert'), wann),
      knopf('Jetzt sichern', sichern),
      h('p', { class: 'leise' }, 'Das iPhone fragt, wohin. Wähle „In Dateien sichern“ und dann iCloud Drive.')),
    meldung,
    unten(h('h2', null, 'Neues iPhone oder etwas verloren?'), knopf('Sicherung laden', () => wahl.click(), 'hell'), wahl,
      h('p', { class: 'leise' }, 'Bevor etwas ersetzt wird, fragt die App noch einmal.')),
  );
};
