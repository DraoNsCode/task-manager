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
/** Tage von a bis b, negativ, wenn b früher liegt */
export const tageBis = (a, b) => Math.round((datum(b) - datum(a)) / 864e5);
export const istTag = (t) => typeof t === 'string' && /^\d{4}-\d\d-\d\d$/.test(t) && tagVon(datum(t)) === t;

/** Ein Termin in Worten, vom heutigen Tag aus gesehen */
export function bisText(bis, heute) {
  const n = tageBis(heute, bis);
  if (n < 0) return `eigentlich bis ${deutsch(bis, { day: 'numeric', month: 'long' })}`;
  if (n === 0) return 'bis heute';
  if (n === 1) return 'bis morgen';
  if (n < 7) return `bis ${wochentag(bis)}`;
  return `bis ${deutsch(bis, { day: 'numeric', month: 'long' })}`;
}
