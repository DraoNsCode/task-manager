// Alles, was die App sich merkt, liegt in dieser kleinen Datenbank auf dem Gerät und nirgends sonst.
// Der Name trägt die App vorn, weil sich alle Seiten unter github.io denselben Speicher teilen können.
const NAME = 'tageszettel';
let offen = null;

function datenbank() {
  offen ??= new Promise((ok, fehler) => {
    const a = indexedDB.open(NAME, 1);
    a.onupgradeneeded = () => a.result.createObjectStore('werte');
    a.onsuccess = () => {
      a.result.onclose = () => { offen = null; };
      ok(a.result);
    };
    a.onerror = () => { offen = null; fehler(a.error); };
  });
  return offen;
}

async function auftrag(art, tun) {
  const db = await datenbank();
  return new Promise((ok, fehler) => {
    const t = db.transaction('werte', art);
    const a = tun(t.objectStore('werte'));
    // Sofort abschließen, sonst geht die Änderung verloren, wenn die App im selben Moment zugeht
    if (art === 'readwrite') t.commit?.();
    t.oncomplete = () => ok(a.result);
    t.onerror = t.onabort = () => fehler(t.error);
  });
}

export const lies = (name) => auftrag('readonly', (s) => s.get(name));
export const merke = (name, wert) => auftrag('readwrite', (s) => s.put(wert, name));
export const vergiss = (name) => auftrag('readwrite', (s) => s.delete(name));
