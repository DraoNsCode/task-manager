// Tage und Uhrzeiten, ohne Bezug zur Oberfläche, damit sie sich prüfen lassen.
const zwei = (n) => String(n).padStart(2, '0');
const datum = (tag) => { const [j, m, t] = tag.split('-').map(Number); return new Date(j, m - 1, t, 12); };
const deutsch = (tag, form) => new Intl.DateTimeFormat('de-DE', form).format(datum(tag));

/** Kalendertag des Geräts, z. B. 2027-01-04 */
export const tagVon = (d = new Date()) => `${d.getFullYear()}-${zwei(d.getMonth() + 1)}-${zwei(d.getDate())}`;
/** Der Tag, zu dem ein Zettel gehört: Wer nach Mitternacht noch etwas abhakt, meint den alten Tag. */
export const TAGESBEGINN = 4;
export const zettelTag = (d = new Date()) => (d.getHours() < TAGESBEGINN ? plusTage(tagVon(d), -1) : tagVon(d));
/** z. B. 9:05 */
export const uhrVon = (d = new Date()) => `${d.getHours()}:${zwei(d.getMinutes())}`;
/** z. B. Montag, 4. Januar (aus einem Kalendertag, ohne Verschiebung durch die Zeitzone) */
export const tagLang = (tag) => deutsch(tag, { weekday: 'long', day: 'numeric', month: 'long' });
export const wochentag = (tag) => deutsch(tag, { weekday: 'long' });
export const monatJahr = (tag) => deutsch(tag, { month: 'long', year: 'numeric' });
/** Wann meldet sich der Wecker das nächste Mal? */
export const naechstesMal = (d = new Date()) => (d.getHours() < 9 ? 'Heute' : 'Morgen');

export function plusTage(tag, n) {
  const d = datum(tag);
  d.setDate(d.getDate() + n);
  return tagVon(d);
}
/** Gleicher Tag n Monate später. Gibt es ihn dort nicht (31. Februar), zählt der letzte des Monats. */
export function plusMonate(tag, n) {
  const [j, m, t] = tag.split('-').map(Number);
  const letzter = new Date(j, m + n, 0, 12).getDate();
  return tagVon(new Date(j, m - 1 + n, Math.min(t, letzter), 12));
}
/** Tage von a bis b, negativ, wenn b früher liegt */
export const tageBis = (a, b) => Math.round((datum(b) - datum(a)) / 864e5);
export const istTag = (t) => typeof t === 'string' && /^\d{4}-\d\d-\d\d$/.test(t) && tagVon(datum(t)) === t;

export const istSonntag = (tag) => datum(tag).getDay() === 0;
/** Montag der Woche, in der dieser Tag liegt */
export const montagVon = (tag) => plusTage(tag, -((datum(tag).getDay() + 6) % 7));
/** z. B. 4. bis 10. Januar */
export function spanne(von, bis) {
  const kurz = { day: 'numeric', month: 'long' };
  return `${deutsch(von, von.slice(0, 7) === bis.slice(0, 7) ? { day: 'numeric' } : kurz)}${von.slice(0, 7) === bis.slice(0, 7) ? '.' : ''} bis ${deutsch(bis, kurz)}`.replace('..', '.');
}
export const tagKurz = (tag) => deutsch(tag, { day: 'numeric', month: 'long' });

/** Ein Termin in Worten, vom heutigen Tag aus gesehen */
export function bisText(bis, heute) {
  const n = tageBis(heute, bis);
  if (n < 0) return `eigentlich bis ${deutsch(bis, { day: 'numeric', month: 'long' })}`;
  if (n === 0) return 'bis heute';
  if (n === 1) return 'bis morgen';
  if (n < 7) return `bis ${wochentag(bis)}`;
  return `bis ${deutsch(bis, { day: 'numeric', month: 'long' })}`;
}
