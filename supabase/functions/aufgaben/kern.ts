// Der rechnende Teil des Servers, ohne Netz und Datenbank, damit er sich prüfen lässt (pruefung/server.test.mjs).

export type Abo = { endpoint: string; p256dh: string; auth: string };

/** Kalendertag und Stunde in Deutschland, im Sommer wie im Winter */
export function berlin(jetzt: Date): { tag: string; stunde: number; sonntag: boolean } {
  const t = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', weekday: 'short', hourCycle: 'h23' })
      .formatToParts(jetzt).map((p) => [p.type, p.value]),
  );
  return { tag: `${t.year}-${t.month}-${t.day}`, stunde: Number(t.hour), sonntag: t.weekday === 'Sun' };
}
/** Nur sonntags zwischen 21 und 22 Uhr, und nicht, wenn heute Nachmittag oder Abend schon geplant wurde */
export function istZeit(jetzt: Date, geplant: string | null): boolean {
  const { tag, stunde, sonntag } = berlin(jetzt);
  if (!sonntag || stunde !== 21) return false;
  if (!geplant || Number.isNaN(Date.parse(geplant))) return true;
  const p = berlin(new Date(geplant));
  return !(p.tag === tag && p.stunde >= 12);
}

/** Groß- und Kleinschreibung, Leerzeichen und Striche sind beim Eintippen egal */
export const codeOhneZier = (code: unknown) => String(code ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');

// Nur an echte Mitteilungsdienste schicken, nie an eine beliebige Adresse
const DIENSTE = [/^[a-z0-9-]+\.push\.apple\.com$/, /^updates\.push\.services\.mozilla\.com$/, /^fcm\.googleapis\.com$/];
const B64URL = /^[A-Za-z0-9_-]+$/;
export function alsAbo(abo: unknown): Abo | null {
  const a = abo as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } } | null;
  const endpoint = a?.endpoint, p256dh = a?.keys?.p256dh, auth = a?.keys?.auth;
  if (typeof endpoint !== 'string' || typeof p256dh !== 'string' || typeof auth !== 'string') return null;
  if (endpoint.length > 1000 || p256dh.length !== 87 || auth.length !== 22 || !B64URL.test(p256dh) || !B64URL.test(auth)) return null;
  try {
    const u = new URL(endpoint);
    return u.protocol === 'https:' && !u.port && DIENSTE.some((d) => d.test(u.hostname)) ? { endpoint, p256dh, auth } : null;
  } catch { return null; }
}

/** Beim Antippen öffnet sich nur die eigene App */
export const HEIMAT = 'https://draonscode.github.io/';
export const alsZiel = (ziel: unknown) => (typeof ziel === 'string' && ziel.length < 200 && ziel.startsWith(HEIMAT) ? ziel : null);

/** Steht in der Mitteilung, nie eine Aufgabe. Mit web_push: 8030 zeigen neuere iPhones sie selbst an, ältere über sw.js. */
export const mitteilung = (ziel: string) => JSON.stringify({
  web_push: 8030,
  notification: { title: 'Woche planen', body: 'Was steht nächste Woche an?', lang: 'de', tag: 'woche', navigate: new URL('./?von=sonntag', ziel).href },
});

/** Prüft, was ein Gerät schickt. Unbrauchbares wird weggelassen statt alles abzulehnen, sonst hinge die Sicherung daran fest. */
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const uuid = (x: unknown) => (typeof x === 'string' && UUID.test(x) ? x : null);
const wort = (x: unknown, n: number) => (typeof x === 'string' ? x.slice(0, n) : null);
// deno-lint-ignore no-explicit-any
const liste = (x: unknown): any[] => (Array.isArray(x) ? x.slice(0, 500) : []).filter((e) => e && typeof e === 'object');
const objekt = (x: unknown) => (x && typeof x === 'object' && !Array.isArray(x) ? x : null);
/** Halbe Emojis und Nullzeichen nimmt die Datenbank nicht an, dann hinge der ganze Abgleich fest. */
const rein = (x: unknown) => JSON.parse(JSON.stringify(x).replace(/\\\\|\\u(?:0000|d[89a-f][0-9a-f]{2})/gi, (m) => (m === '\\\\' ? m : '')));
export const alsEintraege = (x: unknown) => liste(x).filter((e) => uuid(e.id) && objekt(e.daten) && Number.isSafeInteger(e.z)).map((e) => ({ id: e.id, daten: rein(e.daten), z: e.z }));
export const alsZeilen = (x: unknown) => liste(x).filter((e) => uuid(e.id) && typeof e.zeit === 'string' && !Number.isNaN(Date.parse(e.zeit)) && wort(e.art, 60)).map((e) => ({
  id: e.id, zeit: new Date(e.zeit).toISOString(), besuch: uuid(e.besuch), fassung: wort(e.fassung, 20), bildschirm: wort(e.bildschirm, 40), art: wort(e.art, 60), eintrag: uuid(e.eintrag), daten: rein(objekt(e.daten) ?? {}),
}));
