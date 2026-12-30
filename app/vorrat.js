// Alle Einträge im Arbeitsspeicher. Jede Änderung landet zusammen mit ihrer Tagebuchzeile auf dem Gerät.
import { ausAlterApp, freieFarbe, PLAN_ID, saeubere, vorhabenListe } from './regeln.js';
import { alleEintraege, ausAlterDatenbank, lies, merke, schreibe } from './speicher.js';
import { melde, neueZeile } from './tagebuch.js';

const vorrat = new Map(); // id -> { daten, z: zuletzt geändert (ms), offen: noch nicht auf dem Server }
const hoerer = new Set();
export const lage = { geladen: false, gestoert: false };

export const alle = () => [...vorrat.values()].map((e) => e.daten);
export const finde = (id) => vorrat.get(id)?.daten ?? null;
export const vorhabenVon = (a) => { const v = finde(a.vorhaben); return v && !v.weg ? v : null; };
export const beiAenderung = (tun) => hoerer.add(tun);
export const sage = (grund) => { for (const t of hoerer) t(grund); };

// Ist die App zweimal offen, sagt ein Fenster dem anderen Bescheid, sobald sich auf dem Gerät etwas geändert hat.
const funk = typeof BroadcastChannel === 'function' ? new BroadcastChannel('aufgaben-app') : null;
if (funk) funk.onmessage = () => liesNach().then((neu) => { if (neu) sage('anderswo'); }).catch(() => {});

export async function lade() {
  for (const e of await alleEintraege()) { const d = saeubere(e.daten); if (d) vorrat.set(d.id, { ...e, daten: d }); }
  lage.geladen = true;
  if (!(await lies('umzug'))) await zieheUm();
}
/** Holt, was ein zweites Fenster auf demselben Gerät inzwischen gespeichert hat */
export async function liesNach() {
  let neu = 0;
  for (const e of await alleEintraege()) {
    const da = vorrat.get(e.id), daten = saeubere(e.daten);
    if (daten && (!da || e.z > da.z || (e.z === da.z && da.offen && !e.offen))) { vorrat.set(e.id, { ...e, daten }); neu++; }
  }
  return neu;
}
async function zieheUm() {
  const [stand, wecker] = await Promise.all([ausAlterDatenbank('stand'), ausAlterDatenbank('wecker')]);
  const { saetze, zeilen } = verbuche(ausAlterApp(stand).map((d) => [null, d]), 'umzug');
  const werte = { umzug: { zeit: new Date().toISOString(), anzahl: saetze.length } };
  if (wecker?.schluessel && !(await lies('schluessel'))) werte.schluessel = wecker.schluessel;
  // Alles zusammen und nur einmal, auch nach einem Abbruch oder wenn zwei Fenster zugleich starten
  if (!(await schreibe(saetze, zeilen, werte, 'umzug'))) return liesNach();
  for (const s of saetze) vorrat.set(s.id, s);
  lage.umgezogen = saetze.length;
}

/** Nur die Felder, die sich geändert haben */
function unterschied(vorher, nachher) {
  const v = {}, n = {};
  for (const k of Object.keys(nachher)) if (k !== 'id' && JSON.stringify(vorher?.[k]) !== JSON.stringify(nachher[k])) { if (vorher) v[k] = vorher[k]; n[k] = nachher[k]; }
  return { vorher: vorher ? v : null, nachher: n };
}
function verbuche(paare, wo) {
  const saetze = [], zeilen = [];
  for (const [vorher, nachher] of paare) {
    const u = unterschied(vorher, nachher);
    if (!Object.keys(u.nachher).length) continue;
    saetze.push({ id: nachher.id, daten: nachher, z: Math.max(Date.now(), (vorrat.get(nachher.id)?.z ?? 0) + 1), offen: true });
    zeilen.push(neueZeile(vorher ? 'geaendert' : 'angelegt', { was: nachher.art, wo, ...u }, nachher.id));
  }
  return { saetze, zeilen };
}

// Was noch auf das Gerät geschrieben werden muss. Scheitert es, bleibt es hier stehen und wird beim nächsten Mal mitgeschrieben.
const rest = { saetze: new Map(), zeilen: [] };
let kette = Promise.resolve(true);
async function schreibeRest() {
  const saetze = [...rest.saetze.values()], zeilen = [...rest.zeilen];
  if (!saetze.length && !zeilen.length) return true;
  try { await schreibe(saetze, zeilen); } catch {
    if (!lage.gestoert) { lage.gestoert = true; sage('gestoert'); }
    return false;
  }
  for (const s of saetze) if (rest.saetze.get(s.id) === s) rest.saetze.delete(s.id);
  rest.zeilen.splice(0, zeilen.length);
  funk?.postMessage('neu');
  if (lage.gestoert) { lage.gestoert = false; sage('hier'); }
  return true;
}
/** Schreibt alles Ausstehende und sagt, ob es geklappt hat */
export const sichere = () => (kette = kette.then(schreibeRest));

function anstossen(paare, wo) {
  const { saetze, zeilen } = verbuche(paare, wo);
  for (const s of saetze) { vorrat.set(s.id, s); rest.saetze.set(s.id, s); }
  rest.zeilen.push(...zeilen);
  sichere();
  sage('hier');
}

/** Eine Notiz an Claude steht im Tagebuch, darf aber anders als die übrigen Zeilen nie still verloren gehen. */
export function merkeNotiz({ id = crypto.randomUUID(), text, bei }) {
  rest.zeilen.push({ ...neueZeile('notiz_an_claude', { text, bei }), id });
  const geklappt = sichere();
  sage('hier'); // löst auch das Sichern in der Datenbank aus
  return geklappt;
}

export function legeAn(felder, wo) {
  if (felder.id && finde(felder.id)) { aendere(felder.id, felder, wo); return finde(felder.id); }
  const d = saeubere({ id: crypto.randomUUID(), art: 'aufgabe', angelegt: new Date().toISOString(), ...felder });
  if (d) anstossen([[null, d]], wo);
  return d;
}
/** Ändert einen Eintrag und gibt zurück, wie man es rückgängig macht. */
export function aendere(id, felder, wo) {
  const vorher = finde(id);
  const nachher = saeubere({ ...vorher, ...felder });
  if (!vorher || !nachher) return () => {};
  anstossen([[vorher, nachher]], wo);
  const zurueck = Object.fromEntries(Object.keys(felder).map((k) => [k, vorher[k]]));
  return () => aendere(id, zurueck, 'zurueck');
}
export function neuesVorhaben(name, wo) {
  const heisstSo = (v) => v.art === 'vorhaben' && v.name.toLocaleLowerCase('de') === name.trim().toLocaleLowerCase('de');
  const gleich = vorhabenListe(alle()).find(heisstSo);
  if (gleich) return gleich;
  const geloescht = alle().filter((v) => heisstSo(v) && v.weg).sort((a, b) => b.weg.localeCompare(a.weg))[0];
  if (geloescht) { aendere(geloescht.id, { weg: null }, wo); return finde(geloescht.id); } // sonst gäbe es nach dem Zurückholen zwei davon
  return legeAn({ art: 'vorhaben', name, farbe: freieFarbe(alle()) }, wo);
}
export function merkePlanung() {
  const jetzt = new Date().toISOString();
  const vorher = finde(PLAN_ID);
  anstossen([[vorher, saeubere({ id: PLAN_ID, art: 'plan', angelegt: vorher?.angelegt ?? jetzt, zuletzt: jetzt })]], 'planen');
}

// ---------- Für den Abgleich ----------

/** Danach schickt der Abgleich jeden Eintrag noch einmal. */
export async function allesOffen() {
  await liesNach();
  for (const e of vorrat.values()) e.offen = true;
  await schreibe([...vorrat.values()], []);
}

export const offeneSaetze = () => [...vorrat.values()].filter((e) => e.offen).map(({ id, daten, z }) => ({ id, daten, z }));
/** Übernimmt, was der Server geschickt hat. Was hier inzwischen neuer ist, bleibt. */
export async function uebernimm(gesendet, empfangen) {
  const saetze = new Map();
  for (const g of gesendet) {
    const da = vorrat.get(g.id);
    if (da?.offen && da.z === g.z) saetze.set(g.id, { ...da, offen: false });
  }
  let neues = 0;
  for (const e of empfangen) {
    const daten = saeubere({ ...e.daten, id: e.id });
    const da = saetze.get(e.id) ?? vorrat.get(e.id);
    if (!daten || (da && da.z >= e.z)) continue;
    saetze.set(e.id, { id: e.id, daten, z: e.z, offen: false });
    neues++;
  }
  if (!saetze.size) return 0;
  await schreibe([...saetze.values()], []);
  for (const s of saetze.values()) {
    const da = vorrat.get(s.id);
    if (!da || da.z <= s.z) vorrat.set(s.id, s);
    if (rest.saetze.get(s.id)?.z <= s.z) rest.saetze.delete(s.id); // ist überholt
  }
  funk?.postMessage('neu');
  if (neues) { melde('neues_vom_server', { anzahl: neues }); sage('server'); }
  return neues;
}
