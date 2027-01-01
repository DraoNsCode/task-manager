// Der rechnende Teil des Servers, ohne Netz und Datenbank, damit er sich prüfen lässt (pruefung/server.test.mjs).

/** Groß- und Kleinschreibung, Leerzeichen und Striche sind beim Eintippen egal */
export const codeOhneZier = (code: unknown) => String(code ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');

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
