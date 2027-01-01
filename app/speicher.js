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

/** Alles in tun gelingt zusammen oder gar nicht. Liest tun erst nach, schließt es den Vorgang selbst ab. */
async function vorgang(laeden, art, tun, { selbst = false, nochmal = true } = {}) {
  try {
    const db = await datenbank();
    return await new Promise((ok, fehler) => {
      const t = db.transaction(laeden, art);
      const a = tun((n) => t.objectStore(n), () => t.commit?.());
      if (art === 'readwrite' && !selbst) t.commit?.(); // sonst geht die Änderung verloren, wenn die App im selben Moment zugeht
      t.oncomplete = () => ok(a?.result);
      t.onerror = t.onabort = () => fehler(t.error);
    });
  } catch (e) {
    if (!nochmal) throw e;
    offen = null; // Das iPhone trennt die Verbindung manchmal, wenn die App im Hintergrund war. Dann hilft eine neue.
    return vorgang(laeden, art, tun, { selbst, nochmal: false });
  }
}

export const lies = (name) => vorgang(['werte'], 'readonly', (l) => l('werte').get(name));
export const merke = (name, wert) => vorgang(['werte'], 'readwrite', (l) => l('werte').put(wert, name));
export const alleEintraege = () => vorgang(['eintraege'], 'readonly', (l) => l('eintraege').getAll());
/** Einträge und die Tagebuchzeilen dazu in einem Zug. Steht auf dem Gerät schon ein neuerer Eintrag, bleibt der. */
export const schreibe = (eintraege, zeilen) => vorgang(['eintraege', 'tagebuch'], 'readwrite', (l, fertig) => {
  for (const z of zeilen) l('tagebuch').add(z);
  let warten = eintraege.length;
  if (!warten) fertig();
  for (const e of eintraege) {
    l('eintraege').get(e.id).onsuccess = ({ target: { result: da } }) => {
      if (!da || da.z <= e.z) l('eintraege').put(e);
      if (!--warten) fertig();
    };
  }
}, { selbst: true });
export const tagebuchZeilen = (hoechstens) => vorgang(['tagebuch'], 'readonly', (l) => l('tagebuch').getAll(null, hoechstens));
export const loescheZeilen = (nummern) => vorgang(['tagebuch'], 'readwrite', (l) => { for (const n of nummern) l('tagebuch').delete(n); });
