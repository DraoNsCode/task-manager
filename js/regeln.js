// Die Regeln des Zettels, ohne Bezug zur Oberfläche. Wer etwas am Verhalten ändern will, fängt hier an.
// Alle Funktionen bekommen den ganzen Stand und ändern ihn direkt. Gespeichert wird in vorrat.js.
import { bisText, istTag, plusTage, tageBis } from './tage.js';

/** Stellschrauben */
export const MENGEN = {
  wenig: { name: 'Wenig', gross: 0, klein: 1 },
  normal: { name: 'Normal', gross: 1, klein: 2 },
  viel: { name: 'Viel', gross: 1, klein: 4 },
};
export const HOECHSTENS_GROSSE = 3; // so viele große Aufgaben nimmt man sich für eine Woche vor
export const TERMIN_VORLAUF = 2; // so viele Tage vorher drängt ein Termin auf den Zettel
export const TEXT_LAENGE = 200;

// ---------- Der Stand und seine Teile ----------

export const leererStand = () => ({ v: 1, aufgaben: [], zettel: null, tage: [], gesichert: null });

const kurz = (t) => (typeof t === 'string' ? t.replace(/\s+/g, ' ').trim().slice(0, TEXT_LAENGE) : '');
const tagOderNichts = (t) => (istTag(t) ? t : null);
const neueId = () => crypto.randomUUID();

function saubereAufgabe(a) {
  const text = kurz(a?.text);
  if (!text) return null;
  return {
    id: typeof a.id === 'string' && a.id ? a.id.slice(0, 64) : neueId(),
    text,
    art: a.art === 'klein' || a.art === 'gross' ? a.art : null, // null: noch nicht einsortiert
    seit: tagOderNichts(a.seit),
    bis: tagOderNichts(a.bis),
    schritt: kurz(a.schritt), // nur bei Großem: der nächste kleine Schritt
    schrittAb: tagOderNichts(a.schrittAb), // frühestens an diesem Tag
    schrittFertig: a.schrittFertig === true, // abgehakt, aber noch kein neuer festgelegt
    schritte: (Array.isArray(a.schritte) ? a.schritte : []).map((s) => ({ text: kurz(s?.text), tag: tagOderNichts(s?.tag) })).filter((s) => s.text),
    gewaehlt: a.gewaehlt === true, // Großes für diese Woche
    zuletzt: tagOderNichts(a.zuletzt), // stand zuletzt an diesem Tag auf einem Zettel
    liegen: Number.isInteger(a.liegen) && a.liegen > 0 ? a.liegen : 0, // so oft stand sie darauf und blieb offen
    erledigt: tagOderNichts(a.erledigt),
  };
}

/** Bringt Gespeichertes und Sicherungen in die heutige Form. Unbekanntes fällt weg, Fehlendes wird ergänzt. */
export function saeubere(roh) {
  const s = leererStand();
  if (!roh || typeof roh !== 'object') return s;
  const ids = new Set();
  for (const r of Array.isArray(roh.aufgaben) ? roh.aufgaben : []) {
    const a = saubereAufgabe(r);
    if (a && !ids.has(a.id)) { ids.add(a.id); s.aufgaben.push(a); }
  }
  const z = roh.zettel;
  if (z && istTag(z.tag) && Object.hasOwn(MENGEN, z.menge)) {
    s.zettel = {
      tag: z.tag, menge: z.menge, ende: z.ende === true,
      posten: (Array.isArray(z.posten) ? z.posten : []).filter((p) => ids.has(p?.id))
        .map((p) => ({ id: p.id, fertig: p.fertig === true, text: kurz(p.text), weiter: kurz(p.weiter) })),
      weg: (Array.isArray(z.weg) ? z.weg : []).filter((id) => ids.has(id)),
    };
  }
  s.tage = (Array.isArray(roh.tage) ? roh.tage : []).filter((t) => istTag(t?.tag))
    .map((t) => ({ tag: t.tag, menge: String(t.menge ?? ''), fertig: Number(t.fertig) || 0, von: Number(t.von) || 0 }));
  s.gesichert = tagOderNichts(roh.gesichert);
  return s;
}

export const finde = (s, id) => s.aufgaben.find((a) => a.id === id);
const offen = (a) => !a.erledigt;
export const offene = (s, art) => s.aufgaben.filter((a) => offen(a) && (art === undefined || a.art === art));
export const unsortierte = (s) => offene(s, null);
const posten = (s, id) => s.zettel?.posten.find((p) => p.id === id);

// ---------- Aufgaben anlegen und ändern ----------

export function legeAn(s, { text, art = null, bis = null, schritt = '' }, tag) {
  const a = saubereAufgabe({ text, art, bis, schritt, seit: tag });
  if (a) s.aufgaben.push(a);
  return a;
}

const vergleichbar = (t) => kurz(t).toLocaleLowerCase('de');

/** Jede Zeile eine Aufgabe. Aufzählungszeichen, Nummern und Kästchen vom Kopieren fallen weg. */
export const zerlegeListe = (text) => text.split(/\r?\n/)
  .map((z) => kurz(z.replace(/^\s*(?:[-*•–—▪◦·]\s+|\d{1,3}[.)]\s+)?(?:\[[ xX]?\]\s*|[☐☑✓]\s*)?/u, ''))).filter(Boolean);

/** Trennt eine eingefügte Liste in Neues und schon Vorhandenes */
export function pruefeListe(s, text) {
  const da = new Set(offene(s).map((a) => vergleichbar(a.text)));
  const neu = [];
  let doppelt = 0;
  for (const z of zerlegeListe(text)) {
    if (da.has(vergleichbar(z))) doppelt++;
    else { da.add(vergleichbar(z)); neu.push(z); }
  }
  return { neu, doppelt };
}
export const fuegeEin = (s, text, tag) => pruefeListe(s, text).neu.map((t) => legeAn(s, { text: t }, tag));

export function sortiere(s, id, art) {
  const a = finde(s, id);
  a.art = art;
  if (art !== 'gross') a.gewaehlt = false;
}

export function aendere(s, id, { text, art, bis, schritt }) {
  const a = finde(s, id);
  if (kurz(text)) a.text = kurz(text);
  if (art) sortiere(s, id, art);
  a.bis = tagOderNichts(bis);
  if (art === 'gross' && schritt !== undefined && kurz(schritt) !== a.schritt) setzeSchritt(s, id, schritt, s.zettel?.tag);
}

export function loesche(s, id) {
  s.aufgaben = s.aufgaben.filter((a) => a.id !== id);
  if (s.zettel) {
    s.zettel.posten = s.zettel.posten.filter((p) => p.id !== id);
    s.zettel.weg = s.zettel.weg.filter((x) => x !== id);
  }
}

// ---------- Welche Aufgabe kommt als Nächstes? ----------

const drangt = (a, tag) => Boolean(a.bis) && tageBis(tag, a.bis) <= TERMIN_VORLAUF;
const heuteFaellig = (a, tag) => a.bis === tag;
export const hatSchritt = (a, tag) => Boolean(a.schritt) && !a.schrittFertig && (!a.schrittAb || a.schrittAb <= tag);

/** Zuerst drängende Termine, dann was am längsten nicht auf einem Zettel stand, dann das Älteste */
const reihe = (tag) => (a, b) => {
  const da = drangt(a, tag), db = drangt(b, tag);
  if (da !== db) return da ? -1 : 1;
  if (da && a.bis !== b.bis) return a.bis < b.bis ? -1 : 1;
  return (a.zuletzt ?? '').localeCompare(b.zuletzt ?? '') || (a.seit ?? '').localeCompare(b.seit ?? '');
};

function frei(s, art) {
  const z = s.zettel;
  const da = new Set([...z.posten.map((p) => p.id), ...z.weg]);
  return offene(s, art).filter((a) => !da.has(a.id)).sort(reihe(z.tag));
}
const freieGrosse = (s) => frei(s, 'gross').filter((a) => {
  const los = hatSchritt(a, s.zettel.tag);
  return (a.gewaehlt && los) || (drangt(a, s.zettel.tag) && (los || !a.schritt));
});

const lege = (s, a) => s.zettel.posten.push({ id: a.id, fertig: false, text: '', weiter: '' });
const istGross = (s, p) => finde(s, p.id)?.art === 'gross';

const grossesWeggelassen = (s) => s.zettel.weg.some((id) => finde(s, id)?.art === 'gross');

function fuelleGross(s) {
  const z = s.zettel, platz = MENGEN[z.menge].gross - z.posten.filter((p) => istGross(s, p)).length;
  if (platz > 0 && !grossesWeggelassen(s)) for (const a of freieGrosse(s).slice(0, platz)) lege(s, a);
}
function fuelleKlein(s) {
  const z = s.zettel, platz = MENGEN[z.menge].klein - z.posten.filter((p) => !istGross(s, p)).length;
  if (platz > 0) for (const a of frei(s, 'klein').slice(0, platz)) lege(s, a);
}

// ---------- Der Zettel eines Tages ----------

/** Räumt den Zettel eines früheren Tages weg. Offenes geht ohne Mahnung zurück in den Vorrat. */
export function raeumeAuf(s, tag) {
  const z = s.zettel;
  if (!z || z.tag === tag) return false;
  for (const { id, fertig } of [...z.posten, ...z.weg.map((id) => ({ id, fertig: false }))]) {
    const a = finde(s, id);
    if (!a) continue;
    a.zuletzt = z.tag;
    if (!fertig && offen(a)) a.liegen++;
  }
  s.tage = [...s.tage.filter((t) => t.tag !== z.tag), { tag: z.tag, menge: z.menge, fertig: z.posten.filter((p) => p.fertig).length, von: z.posten.length }];
  s.zettel = null;
  return true;
}

/** Schreibt den Zettel oder passt ihn an, wenn sich die Zeit geändert hat. Fertiges bleibt dabei stehen. */
export function stelleZettel(s, menge, tag) {
  raeumeAuf(s, tag);
  if (!s.zettel) s.zettel = { tag, menge, posten: [], weg: [], ende: false };
  const z = s.zettel, m = MENGEN[menge];
  z.menge = menge;
  z.ende = false;
  const platz = { gross: m.gross, klein: m.klein };
  for (const p of z.posten) if (p.fertig) platz[istGross(s, p) ? 'gross' : 'klein']--;
  z.posten = z.posten.filter((p) => p.fertig || heuteFaellig(finde(s, p.id), tag) || platz[istGross(s, p) ? 'gross' : 'klein']-- > 0);
  fuelleGross(s);
  fuelleKlein(s);
  nimmFaelligeAuf(s);
}

/** Neue Aufgaben sind da: Heute Fälliges kommt immer auf den Zettel, auch wenn er dadurch länger wird. */
export function nimmFaelligeAuf(s) {
  const z = s.zettel;
  if (z && !z.ende) for (const a of [...freieGrosse(s), ...frei(s, 'klein')]) if (heuteFaellig(a, z.tag)) lege(s, a);
}
/** War der Zettel nur kurz, weil es nicht genug gab, wird er aufgefüllt. Bewusst gelassene Lücken bleiben. */
export function fuelleNach(s) {
  if (!s.zettel || s.zettel.ende) return;
  if (!s.zettel.weg.length) fuelleKlein(s);
  nimmFaelligeAuf(s);
}

/** Was fehlt, damit etwas Großes auf dem Zettel stehen kann? */
export function luecke(s) {
  const z = s.zettel;
  if (!z || !MENGEN[z.menge].gross || z.posten.some((p) => istGross(s, p)) || grossesWeggelassen(s)) return null;
  const grosse = offene(s, 'gross').sort(reihe(z.tag));
  const ohneSchritt = grosse.find((a) => a.gewaehlt && (!a.schritt || a.schrittFertig));
  if (ohneSchritt) return { art: 'schritt', aufgabe: ohneSchritt };
  if (!grosse.some((a) => a.gewaehlt) && grosse.length) return { art: 'auswahl' };
  return null;
}

/** So steht der Zettel auf dem Bildschirm: Großes zuerst */
export function ansicht(s) {
  const z = s.zettel;
  return z.posten.map((p) => {
    const a = finde(s, p.id), gross = a.art === 'gross';
    const text = p.text || (gross && a.schritt ? a.schritt : a.text);
    return {
      id: p.id, gross, text, fertig: p.fertig, weiter: p.weiter,
      zusatz: [gross && text !== a.text ? `Schritt für: ${a.text}` : '', a.bis ? bisText(a.bis, z.tag) : ''].filter(Boolean).join(', '),
      ganz: gross && Boolean(a.erledigt),
      planen: gross && p.fertig && !p.weiter && offen(a),
    };
  }).sort((x, y) => y.gross - x.gross);
}

export function hakeAb(s, id) {
  const p = posten(s, id), a = finde(s, id);
  if (p.weiter || (a.art === 'gross' && a.erledigt)) return false; // der nächste Schritt steht schon fest
  p.text = p.fertig ? '' : ansicht(s).find((x) => x.id === id).text;
  p.fertig = !p.fertig;
  if (a.art === 'gross') a.schrittFertig = p.fertig;
  else a.erledigt = p.fertig ? s.zettel.tag : null;
  return true;
}

// ---------- Schritte von etwas Großem ----------

export function setzeSchritt(s, id, text, tag) {
  const a = finde(s, id), p = posten(s, id);
  if (a.schrittFertig) {
    a.schritte.push({ text: a.schritt || a.text, tag: tag ?? null });
    a.liegen = 0;
  }
  const heuteGeschafft = Boolean(p?.fertig);
  a.schritt = kurz(text);
  a.schrittFertig = false;
  a.schrittAb = heuteGeschafft && tag ? plusTage(tag, 1) : null; // heute reicht einer
  if (heuteGeschafft) p.weiter = a.schritt;
  if (s.zettel && !s.zettel.ende) fuelleGross(s);
}

export function erledige(s, id, tag) {
  const a = finde(s, id), p = posten(s, id);
  if (p && !p.fertig) { p.text = ansicht(s).find((x) => x.id === id).text; p.fertig = true; }
  if (a.schrittFertig) a.schritte.push({ text: a.schritt || a.text, tag });
  Object.assign(a, { erledigt: tag, schrittFertig: false, gewaehlt: false });
}

export function oeffneWieder(s, id) {
  const p = posten(s, id);
  Object.assign(finde(s, id), { erledigt: null, schrittFertig: false, schrittAb: null });
  if (p) Object.assign(p, { fertig: false, text: '', weiter: '' });
}

/** Merkt sich, welche großen Aufgaben diese Woche dran sind */
export function waehle(s, ids) {
  for (const a of s.aufgaben) a.gewaehlt = a.art === 'gross' && offen(a) && ids.includes(a.id);
  if (s.zettel && !s.zettel.ende) fuelleGross(s);
}

// ---------- Tauschen und mehr ----------

export function vorschlaege(s, id) {
  const z = s.zettel, gross = finde(s, id).art === 'gross';
  const da = new Set(z.posten.map((p) => p.id));
  return offene(s, gross ? 'gross' : 'klein')
    .filter((a) => !da.has(a.id) && (!gross || hatSchritt(a, z.tag)))
    .sort((a, b) => z.weg.includes(a.id) - z.weg.includes(b.id) || b.gewaehlt - a.gewaehlt || reihe(z.tag)(a, b))
    .slice(0, 3)
    .map((a) => ({ id: a.id, text: gross ? a.schritt : a.text, zusatz: gross ? `Schritt für: ${a.text}` : a.bis ? bisText(a.bis, z.tag) : '' }));
}
export function tausche(s, id, neu) {
  const z = s.zettel;
  z.posten = z.posten.map((p) => (p.id === id ? { id: neu, fertig: false, text: '', weiter: '' } : p));
  z.weg = [...z.weg.filter((x) => x !== neu && x !== id), id];
}
export function lasseWeg(s, id) {
  const z = s.zettel;
  z.posten = z.posten.filter((p) => p.id !== id);
  z.weg = [...z.weg.filter((x) => x !== id), id];
}
export function aufDenZettel(s, id) {
  const z = s.zettel;
  z.weg = z.weg.filter((x) => x !== id);
  if (!posten(s, id)) lege(s, finde(s, id));
}
export const naechsteKleine = (s) => frei(s, 'klein')[0] ?? null;
