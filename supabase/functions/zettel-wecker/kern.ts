// Der rechnende Teil des Weckers, ohne Netz und Datenbank, damit er sich prüfen lässt (pruefung/wecker.test.mjs).

export type Abo = { endpoint: string; p256dh: string; auth: string };
export type Eintrag = { art: 'morgens' | 'sonntag' | 'probe'; tag: string; uhr: string; ok: boolean; status: number };

/** Kalendertag und Uhrzeit in Deutschland, im Sommer wie im Winter */
export function berlin(jetzt: Date): { tag: string; stunde: number; uhr: string } {
  const t = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    }).formatToParts(jetzt).map((p) => [p.type, p.value]),
  );
  return { tag: `${t.year}-${t.month}-${t.day}`, stunde: Number(t.hour), uhr: `${Number(t.hour)}:${t.minute}` };
}

/** Jeden Tag zwischen 9 und 10 Uhr, sonntags außerdem zwischen 21 und 22 Uhr, solange es heute noch nicht geklappt hat */
export function faellig(jetzt: Date, verlauf: Eintrag[]): 'morgens' | 'sonntag' | null {
  const { tag, stunde } = berlin(jetzt);
  const sonntag = new Date(`${tag}T12:00:00Z`).getUTCDay() === 0;
  const art = stunde === 9 ? 'morgens' : stunde === 21 && sonntag ? 'sonntag' : null;
  return art && !verlauf.some((v) => v.art === art && v.tag === tag && v.ok) ? art : null;
}

/** Je Tag und Art bleibt nur der letzte Versuch stehen, insgesamt höchstens 30 Einträge */
export function mitEintrag(verlauf: Eintrag[], neu: Eintrag): Eintrag[] {
  return [...verlauf.filter((v) => !(v.art === neu.art && v.tag === neu.tag)), neu].slice(-30);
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
  } catch {
    return null;
  }
}

/** Beim Antippen öffnet sich nur die eigene App */
export const HEIMAT = 'https://draonscode.github.io/';
export const alsZiel = (ziel: unknown) => (typeof ziel === 'string' && ziel.length < 200 && ziel.startsWith(HEIMAT) ? ziel : null);

/**
 * Steht in der Mitteilung. Nie eine Aufgabe, der Wecker kennt auch keine.
 * Das Format mit web_push: 8030 zeigen neuere iPhones selbst an, ältere über sw.js.
 */
export const mitteilung = (ziel: string, art: Eintrag['art']) => JSON.stringify({
  web_push: 8030,
  notification: art === 'sonntag'
    ? { title: 'Deine Woche', body: 'Was ist dir nächste Woche wichtig?', lang: 'de', tag: 'woche', navigate: new URL('./?von=sonntag', ziel).href }
    : { title: 'Dein Zettel für heute', body: 'Wie viel Zeit hast du?', lang: 'de', tag: 'zettel', navigate: new URL('./?von=mitteilung', ziel).href },
});

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
/** Kennungen abgeholter Post, höchstens 100 auf einmal */
export const alsKennungen = (ids: unknown): string[] => (Array.isArray(ids) ? ids : []).filter((x) => typeof x === 'string' && UUID.test(x)).slice(0, 100);
