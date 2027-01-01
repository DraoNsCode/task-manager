// Tage, ohne Bezug zur Oberfläche, damit sie sich prüfen lassen. Ein Tag ist immer Text wie 2027-01-04.
const zwei = (n) => String(n).padStart(2, '0');
const datum = (tag) => { const [j, m, t] = tag.split('-').map(Number); return new Date(j, m - 1, t, 12); };
const deutsch = (tag, form) => new Intl.DateTimeFormat('de-DE', form).format(datum(tag)).replace('.,', ',');

export const tagVon = (d = new Date()) => `${d.getFullYear()}-${zwei(d.getMonth() + 1)}-${zwei(d.getDate())}`;
export const istTag = (t) => typeof t === 'string' && /^\d{4}-\d\d-\d\d$/.test(t) && tagVon(datum(t)) === t;
/** Tage von a bis b, negativ, wenn b früher liegt */
export const tageBis = (a, b) => Math.round((datum(b) - datum(a)) / 864e5);
export const kurzerTag = (tag) => deutsch(tag, { weekday: 'short', day: 'numeric', month: 'short' });

/** Eine Frist in Worten. Verstrichenes steht sachlich da, ohne Mahnung. */
export function fristText(frist, heute) {
  const n = tageBis(heute, frist);
  if (n === 0) return 'bis heute';
  if (n === 1) return 'bis morgen';
  const jahr = frist.slice(0, 4) === heute.slice(0, 4) || Math.abs(n) < 180 ? {} : { year: 'numeric' };
  const tag = deutsch(frist, { weekday: 'short', day: 'numeric', month: 'short', ...jahr });
  return n < 0 ? `war bis ${tag}` : `bis ${tag}`;
}
