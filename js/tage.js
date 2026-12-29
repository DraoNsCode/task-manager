// Tage und Uhrzeiten, ohne Bezug zur Oberfläche, damit sie sich prüfen lassen.
const zwei = (n) => String(n).padStart(2, '0');

/** Kalendertag des Geräts, z. B. 2027-01-04 */
export const tagVon = (d = new Date()) => `${d.getFullYear()}-${zwei(d.getMonth() + 1)}-${zwei(d.getDate())}`;
/** z. B. 9:05 */
export const uhrVon = (d = new Date()) => `${d.getHours()}:${zwei(d.getMinutes())}`;
/** z. B. Montag, 4. Januar (aus einem Kalendertag, ohne Verschiebung durch die Zeitzone) */
export function tagLang(tag) {
  const [j, m, t] = tag.split('-').map(Number);
  return new Intl.DateTimeFormat('de-DE', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(j, m - 1, t, 12));
}
/** Wann meldet sich der Wecker das nächste Mal? */
export const naechstesMal = (d = new Date()) => (d.getHours() < 9 ? 'Heute' : 'Morgen');
