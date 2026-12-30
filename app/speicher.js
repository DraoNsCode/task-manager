// Die Datenbank auf dem Gerät. Hier steht immer der volle Stand, der Server hat die zweite Kopie.
// Der Name trägt die App vorn, weil sich alle Seiten unter github.io denselben Speicher teilen können.
const NAME = 'aufgaben-app';
let offen = null;

function datenbank() {
  offen ??= new Promise((ok, fehler) => {
    const a = indexedDB.open(NAME, 1);
    a.onupgradeneeded = () => {
      a.result.createObjectStore('eintraege', { keyPath: 'id' });
      a.result.createObjectStore('tagebuch', { keyPath: 'nr', autoIncrement: true });
      a.result.createObjectStore('werte');
    };
    a.onsuccess = () => { a.result.onclose = () => { offen = null; }; ok(a.result); };
    a.onerror = () => { offen = null; fehler(a.error); };
  });
  return offen;
}

/** Alles in tun gelingt zusammen oder gar nicht. */
async function vorgang(laeden, art, tun, nochmal = true) {
  try {
    const db = await datenbank();
    return await new Promise((ok, fehler) => {
      const t = db.transaction(laeden, art);
      const a = tun((n) => t.objectStore(n));
      if (art === 'readwrite') t.commit?.(); // sonst geht die Änderung verloren, wenn die App im selben Moment zugeht
      t.oncomplete = () => ok(a?.result);
      t.onerror = t.onabort = () => fehler(t.error);
    });
  } catch (e) {
    if (!nochmal) throw e;
    offen = null; // Das iPhone trennt die Verbindung manchmal, wenn die App im Hintergrund war. Dann hilft eine neue.
    return vorgang(laeden, art, tun, false);
  }
}

export const lies = (name) => vorgang(['werte'], 'readonly', (l) => l('werte').get(name));
export const merke = (name, wert) => vorgang(['werte'], 'readwrite', (l) => l('werte').put(wert, name));
export const alleEintraege = () => vorgang(['eintraege'], 'readonly', (l) => l('eintraege').getAll());
/** Einträge und die Tagebuchzeilen dazu in einem Zug, auf Wunsch auch einzelne Werte */
export const schreibe = (eintraege, zeilen, werte = {}) => vorgang(['eintraege', 'tagebuch', 'werte'], 'readwrite', (l) => {
  for (const [name, wert] of Object.entries(werte)) l('werte').put(wert, name);
  for (const e of eintraege) l('eintraege').put(e);
  for (const z of zeilen) l('tagebuch').add(z);
});
export const tagebuchZeilen = (hoechstens) => vorgang(['tagebuch'], 'readonly', (l) => l('tagebuch').getAll(null, hoechstens));
export const loescheZeilen = (nummern) => vorgang(['tagebuch'], 'readwrite', (l) => { for (const n of nummern) l('tagebuch').delete(n); });

/** Liest aus der alten App, ohne dort etwas zu ändern oder anzulegen. Gibt es sie nicht, kommt null zurück. */
export const ausAlterDatenbank = (name) => new Promise((ok) => {
  const a = indexedDB.open('tageszettel');
  a.onupgradeneeded = () => a.transaction.abort();
  a.onerror = (e) => { e.preventDefault(); ok(null); };
  a.onsuccess = () => {
    const db = a.result;
    if (!db.objectStoreNames.contains('werte')) { db.close(); return ok(null); }
    const l = db.transaction('werte').objectStore('werte').get(name);
    l.onsuccess = () => { db.close(); ok(l.result ?? null); };
    l.onerror = () => { db.close(); ok(null); };
  };
});
