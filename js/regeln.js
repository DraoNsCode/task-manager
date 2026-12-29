// Die Regeln des Zettels, ohne Bezug zur Oberfläche. Wer etwas am Verhalten ändern will, fängt hier an.
// Alle Funktionen bekommen den ganzen Stand und ändern ihn direkt. Gespeichert wird in vorrat.js.
import { bisText, istSonntag, istTag, montagVon, plusMonate, plusTage, tageBis, tagKurz } from './tage.js';

/** Stellschrauben. Die Mengen sind nur der Anfang, unter „Mengen“ stellt man sie in der App selbst ein. */
export const MENGEN = {
  wenig: { name: 'Wenig', gross: 0, klein: 1 },
  normal: { name: 'Normal', gross: 1, klein: 2 },
  viel: { name: 'Viel', gross: 1, klein: 4 },
};
export const MENGE_BIS = { gross: 3, klein: 8 };
export const HOECHSTENS_ZIELE = 3; // mehr, und keins zieht
export const HOECHSTENS_GROSSE = 3; // so viele große Aufgaben nimmt man sich für eine Woche vor
export const TERMIN_VORLAUF = 2; // so viele Tage vorher drängt ein Termin auf den Zettel
export const TEXT_LAENGE = 200;
export const HOECHSTENS_FRAGEN = 5; // so viele alte Aufgaben kommen an einem Sonntag höchstens dran
export const LIEGEN_GRENZE = 3; // so oft darf etwas offen bleiben, bevor sonntags die Frage kommt
export const ALT_NACH = 28; // Tage, nach denen eine Aufgabe als alt gilt
export const PAUSE = 28; // Tage, die eine Aufgabe ruht, wenn man sie sonntags zurückstellt
/** Wann kommt eine kleine Aufgabe nach dem Abhaken wieder? */
export const WIEDER = {
  woche: { name: 'jede Woche', ab: (tag) => plusTage(tag, 7) },
  zwei: { name: 'alle zwei Wochen', ab: (tag) => plusTage(tag, 14) },
  monat: { name: 'jeden Monat', ab: (tag) => plusMonate(tag, 1) },
  quartal: { name: 'alle drei Monate', ab: (tag) => plusMonate(tag, 3) },
};

// ---------- Der Stand und seine Teile ----------

export const leererStand = () => ({ v: 1, aufgaben: [], zettel: null, tage: [], wochen: [], ohneWoche: null, ziele: [], zieleGesehen: false, mengen: {}, gesichert: null });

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
    wann: kurz(a.wann), // wann und wo man den Schritt angehen will
    schrittAb: tagOderNichts(a.schrittAb), // frühestens an diesem Tag
    schrittFertig: a.schrittFertig === true, // abgehakt, aber noch kein neuer festgelegt
    // geschaffte Schritte, bei Wiederkehrendem jedes Mal ein Eintrag
    schritte: (Array.isArray(a.schritte) ? a.schritte : []).map((s) => ({ text: kurz(s?.text), tag: tagOderNichts(s?.tag) })).filter((s) => s.text),
    gewaehlt: a.gewaehlt === true, // Großes: für diese Woche ausgesucht. Kleines: kommt als Nächstes dran
    zuletzt: tagOderNichts(a.zuletzt), // stand zuletzt an diesem Tag auf einem Zettel
    liegen: Number.isInteger(a.liegen) && a.liegen > 0 ? a.liegen : 0, // so oft stand sie darauf und blieb offen
    wieder: a.art === 'klein' && Object.hasOwn(WIEDER, a.wieder) ? a.wieder : null,
    ruhtBis: tagOderNichts(a.ruhtBis), // vorher kommt sie auf keinen Zettel
    ziel: typeof a.ziel === 'string' ? a.ziel : null, // wofür sie gut ist
    gefragt: tagOderNichts(a.gefragt), // beim Planen zuletzt danach gefragt
    erledigt: tagOderNichts(a.erledigt),
  };
}

/** Bringt Gespeichertes und Sicherungen in die heutige Form. Unbekanntes fällt weg, Fehlendes wird ergänzt. */
export function saeubere(roh) {
  const s = leererStand();
  if (!roh || typeof roh !== 'object') return s;
  const ids = new Set();
  s.ziele = (Array.isArray(roh.ziele) ? roh.ziele : []).filter((z) => typeof z?.id === 'string' && kurz(z.text))
    .map((z) => ({ id: z.id, text: kurz(z.text), seit: tagOderNichts(z.seit), erreicht: tagOderNichts(z.erreicht) }));
  s.zieleGesehen = roh.zieleGesehen === true;
  for (const art of Object.keys(MENGEN)) if (roh.mengen?.[art]) stelleMenge(s, art, roh.mengen[art]);
  for (const r of Array.isArray(roh.aufgaben) ? roh.aufgaben : []) {
    const a = saubereAufgabe(r);
    if (!a || ids.has(a.id)) continue;
    if (!s.ziele.some((z) => z.id === a.ziel)) a.ziel = null;
    ids.add(a.id);
    s.aufgaben.push(a);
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
  s.wochen = (Array.isArray(roh.wochen) ? roh.wochen : []).filter(istTag); // geplante Wochen, jeweils ihr Montag
  s.ohneWoche = tagOderNichts(roh.ohneWoche); // „Heute nicht“ für die Woche ab diesem Montag
  s.gesichert = tagOderNichts(roh.gesichert);
  return s;
}

/** Wie viel ein Tag verträgt: die eigene Einstellung, sonst der Vorschlag */
export const mengeVon = (s, art) => ({ ...MENGEN[art], ...s.mengen[art] });
export function stelleMenge(s, art, { gross, klein }) {
  const zahl = (n, bis, sonst) => (Number.isInteger(n) ? Math.min(Math.max(n, 0), bis) : sonst);
  const neu = { gross: zahl(gross, MENGE_BIS.gross, MENGEN[art].gross), klein: zahl(klein, MENGE_BIS.klein, MENGEN[art].klein) };
  if (neu.gross + neu.klein > 0) s.mengen[art] = neu; // ein leerer Zettel hilft niemandem
}
/** Wie viel davon schafft man wirklich? Erst ab drei solchen Tagen sagt das etwas. */
export function schnitt(s, art) {
  const tage = s.tage.filter((t) => t.menge === art && t.von > 0).slice(-20);
  const mittel = (f) => Math.round((tage.reduce((n, t) => n + f(t), 0) / tage.length) * 10) / 10;
  return tage.length < 3 ? null : { tage: tage.length, fertig: mittel((t) => t.fertig), von: mittel((t) => t.von) };
}

export const finde = (s, id) => s.aufgaben.find((a) => a.id === id);
const offen = (a) => !a.erledigt;
export const offene = (s, art) => s.aufgaben.filter((a) => offen(a) && (art === undefined || a.art === art));
export const unsortierte = (s) => offene(s, null);
const posten = (s, id) => s.zettel?.posten.find((p) => p.id === id);

// ---------- Aufgaben anlegen und ändern ----------

export function legeAn(s, { text, art = null, bis = null, schritt = '', ziel = null }, tag) {
  const a = saubereAufgabe({ text, art, bis, schritt, ziel: ziel || null, seit: tag });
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
  a.gewaehlt = false;
  if (art !== 'klein') a.wieder = null;
}

export function aendere(s, id, { text, art, bis, schritt, wann, wieder, ziel }) {
  const a = finde(s, id);
  if (kurz(text)) a.text = kurz(text);
  if (art && art !== a.art) sortiere(s, id, art);
  if (wieder !== undefined) a.wieder = a.art === 'klein' && Object.hasOwn(WIEDER, wieder) ? wieder : null;
  a.bis = tagOderNichts(bis);
  if (art === 'gross' && schritt !== undefined && kurz(schritt) !== a.schritt) setzeSchritt(s, id, schritt, s.zettel?.tag);
  if (wann !== undefined) a.wann = a.schritt && !a.schrittFertig ? kurz(wann) : '';
  if (ziel !== undefined) a.ziel = ziel || null;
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
/** Macht Pause oder kommt erst später wieder. Ein drängender Termin geht vor. */
export const ruht = (a, tag) => Boolean(a.ruhtBis) && a.ruhtBis > tag && !drangt(a, tag);
export const hatSchritt = (a, tag) => Boolean(a.schritt) && !a.schrittFertig && (!a.schrittAb || a.schrittAb <= tag);

/** Zuerst drängende Termine, dann vorgemerktes Kleines, dann was am längsten nicht auf einem Zettel stand, dann das Älteste */
const reihe = (tag) => (a, b) => {
  const da = drangt(a, tag), db = drangt(b, tag);
  if (da !== db) return da ? -1 : 1;
  if (da && a.bis !== b.bis) return a.bis < b.bis ? -1 : 1;
  const va = a.art === 'klein' && a.gewaehlt, vb = b.art === 'klein' && b.gewaehlt;
  if (va !== vb) return va ? -1 : 1;
  return (a.zuletzt ?? '').localeCompare(b.zuletzt ?? '') || (a.seit ?? '').localeCompare(b.seit ?? '');
};

function frei(s, art) {
  const z = s.zettel;
  const da = new Set([...z.posten.map((p) => p.id), ...z.weg]);
  return offene(s, art).filter((a) => !da.has(a.id) && !ruht(a, z.tag)).sort(reihe(z.tag));
}
const freieGrosse = (s) => frei(s, 'gross').filter((a) => {
  const los = hatSchritt(a, s.zettel.tag);
  return (a.gewaehlt && los) || (drangt(a, s.zettel.tag) && (los || !a.schritt));
});

const lege = (s, a) => s.zettel.posten.push({ id: a.id, fertig: false, text: '', weiter: '' });
const istGross = (s, p) => finde(s, p.id)?.art === 'gross';

const grossesWeggelassen = (s) => s.zettel.weg.some((id) => finde(s, id)?.art === 'gross');

function fuelleGross(s) {
  const z = s.zettel, platz = mengeVon(s, z.menge).gross - z.posten.filter((p) => istGross(s, p)).length;
  if (platz > 0 && !grossesWeggelassen(s)) for (const a of freieGrosse(s).slice(0, platz)) lege(s, a);
}
function fuelleKlein(s) {
  const z = s.zettel, soll = mengeVon(s, z.menge).klein, platz = soll - z.posten.filter((p) => !istGross(s, p)).length;
  if (platz <= 0) return;
  const xs = frei(s, 'klein');
  // Ab zwei kleinen ist möglichst eine für ein Ziel dabei. Drängende Termine und Vorgemerktes gehen vor.
  if (soll > 1 && !z.posten.some((p) => zielVon(s, finde(s, p.id)))) {
    const i = xs.findIndex((a) => zielVon(s, a)), dort = xs[platz - 1];
    if (i >= platz && !drangt(dort, z.tag) && !dort.gewaehlt) xs.splice(platz - 1, 0, ...xs.splice(i, 1));
  }
  for (const a of xs.slice(0, platz)) lege(s, a);
}

// ---------- Der Zettel eines Tages ----------

/** Räumt den Zettel eines früheren Tages weg. Offenes geht ohne Mahnung zurück in den Vorrat. */
export function raeumeAuf(s, tag) {
  const weg = raeumeZettelWeg(s, tag);
  return bringeWieder(s, tag) || weg;
}

/** Wiederkehrendes von gestern oder früher ist wieder offen, ruht aber bis zum nächsten Mal. */
function bringeWieder(s, tag) {
  const faellig = s.aufgaben.filter((a) => a.wieder && a.erledigt && a.erledigt < tag);
  for (const a of faellig) {
    const ab = WIEDER[a.wieder].ab(a.erledigt);
    a.schritte = [...a.schritte, { text: a.text, tag: a.erledigt }].slice(-60);
    Object.assign(a, { ruhtBis: ab, seit: ab, zuletzt: a.erledigt, erledigt: null, bis: null, liegen: 0, gewaehlt: true });
  }
  return faellig.length > 0;
}

function raeumeZettelWeg(s, tag) {
  const z = s.zettel;
  if (!z || z.tag === tag) return false;
  for (const { id, fertig } of [...z.posten, ...z.weg.map((id) => ({ id, fertig: false }))]) {
    const a = finde(s, id);
    if (!a) continue;
    a.zuletzt = z.tag;
    if (!fertig && offen(a)) a.liegen++;
    if (a.art === 'klein') a.gewaehlt = false; // war jetzt dran
  }
  s.tage = [...s.tage.filter((t) => t.tag !== z.tag), { tag: z.tag, menge: z.menge, fertig: z.posten.filter((p) => p.fertig).length, von: z.posten.length }];
  s.zettel = null;
  return true;
}

/** Schreibt den Zettel oder passt ihn an, wenn sich die Zeit geändert hat. Fertiges bleibt dabei stehen. */
export function stelleZettel(s, menge, tag) {
  raeumeAuf(s, tag);
  if (!s.zettel) s.zettel = { tag, menge, posten: [], weg: [], ende: false };
  const z = s.zettel, m = mengeVon(s, menge);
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
  if (!z || !mengeVon(s, z.menge).gross || z.posten.some((p) => istGross(s, p)) || grossesWeggelassen(s)) return null;
  const grosse = offene(s, 'gross').filter((a) => !ruht(a, z.tag)).sort(reihe(z.tag));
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
    const nr = a.schritte.length + (p.weiter || a.erledigt ? 0 : 1); // der wievielte Schritt ist das?
    return {
      id: p.id, gross, text, fertig: p.fertig, weiter: p.weiter,
      wann: gross && !p.fertig ? a.wann : '',
      ziel: zielVon(s, a)?.text ?? '',
      zusatz: [gross && text !== a.text ? `${nr > 1 ? `${nr}. Schritt` : 'Schritt'} für: ${a.text}` : '', a.bis ? bisText(a.bis, z.tag) : '', a.wieder && a.erledigt ? `kommt am ${tagKurz(WIEDER[a.wieder].ab(a.erledigt))} wieder` : ''].filter(Boolean).join(', '),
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

/** Der Tag, an dem der jetzige Schritt abgehakt wurde. Den nächsten legt man oft erst später fest. */
const abgehaktAm = (s, a, tag) => (posten(s, a.id) ? s.zettel.tag : a.zuletzt) ?? tag ?? null;

export function setzeSchritt(s, id, text, tag, wann = '') {
  const a = finde(s, id), p = posten(s, id);
  if (a.schrittFertig) a.schritte.push({ text: a.schritt || a.text, tag: abgehaktAm(s, a, tag) });
  a.liegen = 0;
  const heuteGeschafft = Boolean(p?.fertig);
  a.schritt = kurz(text);
  a.wann = kurz(wann);
  a.schrittFertig = false;
  a.schrittAb = heuteGeschafft && tag ? plusTage(tag, 1) : null; // heute reicht einer
  if (heuteGeschafft) p.weiter = a.schritt;
  if (s.zettel && !s.zettel.ende) fuelleGross(s);
}

export function erledige(s, id, tag) {
  const a = finde(s, id), p = posten(s, id);
  if (p && !p.fertig) { p.text = ansicht(s).find((x) => x.id === id).text; p.fertig = true; }
  if (a.schrittFertig) a.schritte.push({ text: a.schritt || a.text, tag: abgehaktAm(s, a, tag) });
  Object.assign(a, { erledigt: tag, schrittFertig: false, gewaehlt: false, wann: '' });
}

export function oeffneWieder(s, id) {
  const p = posten(s, id);
  Object.assign(finde(s, id), { erledigt: null, schrittFertig: false, schrittAb: null, ruhtBis: null });
  if (p) Object.assign(p, { fertig: false, text: '', weiter: '' });
}

/** Merkt sich, welche großen Aufgaben diese Woche dran sind */
export function waehle(s, ids) {
  for (const a of s.aufgaben) {
    if (a.art === 'klein') continue;
    a.gewaehlt = a.art === 'gross' && offen(a) && ids.includes(a.id);
    if (a.gewaehlt) a.ruhtBis = null;
  }
  if (s.zettel && !s.zettel.ende) fuelleGross(s);
}

// ---------- Tauschen und mehr ----------

export function vorschlaege(s, id) {
  const z = s.zettel, gross = finde(s, id).art === 'gross';
  const da = new Set(z.posten.map((p) => p.id));
  return offene(s, gross ? 'gross' : 'klein')
    .filter((a) => !da.has(a.id) && !ruht(a, z.tag) && (!gross || hatSchritt(a, z.tag)))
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

// ---------- Ziele ----------

export const ziele = (s) => s.ziele.filter((z) => !z.erreicht);
export const zielVon = (s, a) => (a.ziel ? ziele(s).find((z) => z.id === a.ziel) ?? null : null);
export function legeZielAn(s, text, tag) {
  if (!kurz(text) || ziele(s).length >= HOECHSTENS_ZIELE) return null;
  const z = { id: neueId(), text: kurz(text), seit: tag, erreicht: null };
  s.ziele.push(z);
  return z;
}
export function loescheZiel(s, id) {
  s.ziele = s.ziele.filter((z) => z.id !== id);
  for (const a of s.aufgaben) if (a.ziel === id) a.ziel = null;
}
/** Genau diese offenen Aufgaben gehören zum Ziel. Erledigtes behält seine Zuordnung, es zählt ja mit. */
export function ordneZu(s, zielId, ids) {
  for (const a of offene(s)) {
    if (ids.includes(a.id)) a.ziel = zielId;
    else if (a.ziel === zielId) a.ziel = null;
  }
}
/** Wie weit ist ein Ziel: was offen ist, was schon geschafft ist und wann zuletzt */
export function zielstand(s, id, tag) {
  const getan = geschafft(s, '0000-01-01', '9999-12-31').filter((x) => x.ziel === id);
  return { offen: offene(s).filter((a) => a.ziel === id), getan: getan.length, woche: getan.filter((x) => x.tag >= montagVon(tag)).length, zuletzt: getan.at(-1)?.tag ?? null };
}

// ---------- Die Woche planen ----------

/** Der Montag der Woche, um die es beim Planen geht: sonntags die nächste, sonst die laufende */
export const planWoche = (tag) => (istSonntag(tag) ? plusTage(tag, 1) : montagVon(tag));
export const istGeplant = (s, tag) => s.wochen.includes(planWoche(tag));
export function merkeWoche(s, tag) {
  if (!istGeplant(s, tag)) s.wochen.push(planWoche(tag));
}

/** Nach welchen alten Aufgaben wird gefragt und warum: Termin vorbei, oft liegen geblieben oder lange da */
export function altes(s, tag) {
  const schonGefragt = s.aufgaben.filter((a) => a.gefragt === tag).length;
  const warum = (a) => {
    if (a.bis && a.bis < tag) return 'termin';
    if (a.liegen >= LIEGEN_GRENZE) return 'liegen';
    const zuletztBewegt = [a.seit, a.gefragt, a.schritte.at(-1)?.tag].filter(Boolean).sort().at(-1);
    return !a.wieder && zuletztBewegt && tageBis(zuletztBewegt, tag) >= ALT_NACH ? 'alt' : null;
  };
  const rang = { termin: 0, liegen: 1, alt: 2 };
  return offene(s).filter((a) => a.art && a.gefragt !== tag && !ruht(a, tag))
    .map((a) => ({ id: a.id, grund: warum(a), a })).filter((x) => x.grund)
    .sort((x, y) => rang[x.grund] - rang[y.grund] || (x.grund === 'liegen' && (y.a.art === 'gross') - (x.a.art === 'gross')) || y.a.liegen - x.a.liegen || (x.a.seit ?? '').localeCompare(y.a.seit ?? ''))
    .slice(0, Math.max(0, HOECHSTENS_FRAGEN - schonGefragt)).map(({ id, grund }) => ({ id, grund }));
}

/** Kleines kommt als Nächstes auf den Zettel, Großes ist bei der Auswahl schon angetippt */
export const geheAn = (s, id, tag) => Object.assign(finde(s, id), { gewaehlt: true, ruhtBis: null, liegen: 0, gefragt: tag });
export function pausiere(s, id, tag) {
  const a = finde(s, id);
  if (a.bis && a.bis < tag) a.bis = null; // sonst drängte der verpasste Termin weiter
  return Object.assign(a, { gewaehlt: false, ruhtBis: plusTage(tag, PAUSE), liegen: 0, gefragt: tag });
}
/** Aus etwas Kleinem, das immer liegen bleibt, wird etwas Großes mit Schritten */
export function teile(s, id, tag) {
  sortiere(s, id, 'gross');
  return geheAn(s, id, tag);
}
export const beendePause = (s, id) => { finde(s, id).ruhtBis = null; };

/** Was steht für die geplante Woche fest? */
export function wochenplan(s, tag) {
  const von = istSonntag(tag) ? plusTage(tag, 1) : tag, bis = plusTage(planWoche(tag), 6);
  const imVorrat = offene(s).filter((a) => !a.ruhtBis || a.ruhtBis <= bis);
  return {
    von, bis,
    gross: imVorrat.filter((a) => a.art === 'gross' && a.gewaehlt),
    termine: imVorrat.filter((a) => a.bis && a.bis <= bis).sort((a, b) => a.bis.localeCompare(b.bis)),
    klein: imVorrat.filter((a) => a.art === 'klein' && a.gewaehlt && !(a.bis && a.bis <= bis)),
  };
}

// ---------- Rückblick ----------

/** Alles Abgehakte zwischen zwei Tagen: Kleines, Schritte von Großem und ganz fertiges Großes */
export function geschafft(s, von, bis) {
  const aus = [];
  for (const a of s.aufgaben) {
    for (const x of a.schritte) aus.push({ text: x.text, tag: x.tag, fuer: a.art === 'gross' && x.text !== a.text ? a.text : '', ziel: a.ziel });
    if (a.schrittFertig) aus.push({ text: a.schritt || a.text, tag: abgehaktAm(s, a), fuer: a.schritt ? a.text : '', ziel: a.ziel });
    if (a.erledigt) aus.push({ text: a.text, tag: a.erledigt, fuer: '', ganz: a.art === 'gross', ziel: a.ziel });
  }
  return aus.filter((x) => x.tag && x.tag >= von && x.tag <= bis).sort((x, y) => x.tag.localeCompare(y.tag));
}

/** Die letzten Wochen, neueste zuerst. Wochen, in denen nichts war, stehen dazwischen, damit nichts geschönt ist. */
export function rueckblick(s, tag, hoechstens = 8) {
  const tage = new Set(s.tage.map((t) => t.tag));
  if (s.zettel) tage.add(s.zettel.tag);
  const erste = [...tage, ...s.aufgaben.map((a) => a.erledigt).filter(Boolean)].sort()[0];
  const wochen = [];
  for (let mo = montagVon(tag); erste && plusTage(mo, 6) >= erste && wochen.length < hoechstens; mo = plusTage(mo, -7)) {
    const so = plusTage(mo, 6);
    wochen.push({ von: mo, bis: so, zettel: [...tage].filter((t) => t >= mo && t <= so).length, geplant: s.wochen.includes(mo), geschafft: geschafft(s, mo, so) });
  }
  return wochen;
}

// ---------- Post von Claude ----------

/** Neues aus dem Briefkasten. Schon Vorhandenes kommt nicht doppelt, auch wenn das Leeren einmal scheitert. */
export function nimmPost(s, post, tag) {
  let neu = 0;
  for (const p of Array.isArray(post) ? post : []) {
    const a = typeof p?.id === 'string' && !finde(s, p.id) && saubereAufgabe({ id: p.id, text: p.text, bis: p.bis, seit: tag });
    if (!a) continue;
    const da = offene(s).find((x) => vergleichbar(x.text) === vergleichbar(a.text));
    if (da) da.bis ??= a.bis; // gibt es schon, nur ein neuer Termin zählt noch
    else { s.aufgaben.push(a); neu++; }
  }
  return neu;
}
