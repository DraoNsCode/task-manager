// Was ein Eintrag ist und was das Board davon bekommt. Ohne Bezug zur Oberfläche und zum Speicher, damit es sich prüfen lässt.
import { fristText, istTag, kurzerTag, tagVon, tageBis } from './tage.js';

export const TEXT_LAENGE = 300;
export const NOTIZ_LAENGE = 4000;
/** Das Board steht wie eine Aufgabe in der Datenbank und kommt mit dem Abgleich aufs Gerät. Geschrieben wird es nur von Claude. */
export const BOARD_ID = '00000000-0000-4000-8000-000000000003';

const zeile = (t, laenge = TEXT_LAENGE) => (typeof t === 'string' ? t.replace(/\s+/g, ' ').trim().slice(0, laenge) : '');
const zeit = (t) => (typeof t === 'string' && !Number.isNaN(Date.parse(t)) ? t : null);
const objekt = (x) => (x && typeof x === 'object' && !Array.isArray(x) ? x : {});

/** Lesestoff: von Seite oder Kapitel bis, und wie weit man ist. stand = von - 1 heißt noch nicht angefangen. */
export function alsLesen(l) {
  if (!l || !['Seite', 'Kapitel'].includes(l.einheit)) return null;
  const [von, bis] = [l.von, l.bis].map(Number);
  if (![von, bis].every((n) => Number.isInteger(n) && n > 0 && n < 100000) || von > bis) return null;
  const stand = Number.isInteger(l.stand) ? Math.min(bis, Math.max(von - 1, l.stand)) : von - 1;
  return { einheit: l.einheit, von, bis, stand };
}

/** Bringt einen Eintrag in die heutige Form, egal ob er vom Gerät oder vom Server kommt. Unbrauchbares wird null. */
export function saeubere(r) {
  if (!r || typeof r.id !== 'string' || !r.id) return null;
  const kopf = { id: r.id, art: r.art, angelegt: zeit(r.angelegt) ?? new Date(0).toISOString(), weg: zeit(r.weg) };
  if (r.art === 'aufgabe') {
    const text = zeile(r.text);
    if (!text) return null;
    return {
      ...kopf, text,
      frist: istTag(r.frist) ? r.frist : null,
      notiz: typeof r.notiz === 'string' ? r.notiz.trim().slice(0, NOTIZ_LAENGE) : '',
      lesen: alsLesen(r.lesen),
      erledigt: zeit(r.erledigt),
      quelle: ['claude', 'alt'].includes(r.quelle) ? r.quelle : 'selbst',
    };
  }
  if (r.art === 'board' && typeof r.code === 'string' && r.code.trim()) {
    return { ...kopf, nr: Number.isInteger(r.nr) ? r.nr : 0, name: zeile(r.name, 60) || 'Board', code: r.code, stil: typeof r.stil === 'string' ? r.stil : '', plan: objekt(r.plan) };
  }
  return null;
}

const nachAlter = (a, b) => a.angelegt.localeCompare(b.angelegt) || a.id.localeCompare(b.id);
/** Fristen zuerst, dann der Reihe nach */
const nachFrist = (a, b) => (a.frist ?? '9999').localeCompare(b.frist ?? '9999') || nachAlter(a, b);

/** Alles Offene. Was in eben steht, wurde in diesem Besuch abgehakt und bleibt solange an seinem Platz. */
export const offene = (alle, eben = new Set()) => alle.filter((e) => e.art === 'aufgabe' && !e.weg && (!e.erledigt || eben.has(e.id))).sort(nachFrist);

/** Wie weit der Lesestoff ist und wie viel am Tag bis zur Frist noch ansteht */
export function leseText({ einheit, von, bis, stand }, frist, heute) {
  const rest = bis - stand, mehrere = einheit === 'Seite' ? 'Seiten' : 'Kapitel';
  if (!rest) return 'alles gelesen';
  const anfang = stand < von ? `${rest} ${rest === 1 ? einheit : mehrere}` : `bis ${einheit} ${stand} gelesen, noch ${rest}`;
  const tage = frist ? tageBis(heute, frist) : 0;
  if (tage < 2) return anfang;
  const amTag = Math.ceil(rest / tage);
  return amTag > 1 || rest === tage ? `${anfang}, etwa ${amTag} am Tag` : `${anfang} in ${tage} Tagen`;
}

/** Womit ein Board seine Ansicht zeichnet. Kurze Nummern (die ersten acht Zeichen) stehen auch im Plan, den Claude schreibt. */
export function fuerBoard(alle, plan, jetzt = new Date(), eben = new Set()) {
  const heute = tagVon(jetzt), ab = +jetzt - 14 * 864e5;
  const listen = Object.entries(objekt(plan));
  const kurz = (a) => a.id.slice(0, 8);
  // Steht eine Nummer in einer Tabelle des Plans, bekommt die Aufgabe den Wert gleich mit: plan.platz[nummer] wird zu aufgabe.platz
  const ausPlan = (a) => Object.fromEntries(listen.map(([name, w]) => [name, objekt(w)[kurz(a)]]).filter(([, w]) => w !== undefined));
  return {
    heute, wochentag: kurzerTag(heute), plan: objekt(plan),
    aufgaben: offene(alle, eben).map((a) => ({
      ...ausPlan(a), id: kurz(a), text: a.text, notiz: a.notiz, erledigt: Boolean(a.erledigt), seit: a.angelegt.slice(0, 10),
      frist: a.frist, tage: a.frist ? tageBis(heute, a.frist) : null, fristText: a.frist ? fristText(a.frist, heute) : null,
      lesen: a.lesen && { ...a.lesen, text: leseText(a.lesen, a.frist, heute) },
    })),
    geschafft: alle.filter((a) => a.art === 'aufgabe' && !a.weg && a.erledigt && Date.parse(a.erledigt) >= ab).sort((a, b) => b.erledigt.localeCompare(a.erledigt))
      .map((a) => ({ ...ausPlan(a), id: kurz(a), text: a.text, am: tagVon(new Date(a.erledigt)) })),
  };
}

/** Spielt das Tagebuch nach und gibt den Stand zu einem Zeitpunkt zurück. Damit lässt sich jeder frühere Stand wiederherstellen. */
export function ausTagebuch(zeilen, bis = Infinity) {
  const alle = new Map();
  for (const z of [...zeilen].sort((a, b) => Date.parse(a.zeit) - Date.parse(b.zeit) || (a.nr ?? 0) - (b.nr ?? 0))) {
    if (Date.parse(z.zeit) > bis || !z.eintrag || !z.daten?.nachher) continue;
    alle.set(z.eintrag, { ...alle.get(z.eintrag), ...z.daten.nachher, id: z.eintrag });
  }
  return [...alle.values()].map(saeubere).filter(Boolean);
}
