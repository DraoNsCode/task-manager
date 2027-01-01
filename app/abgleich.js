// Hält Gerät und Datenbank gleich. Das Gerät führt, der Server hat die zweite Kopie und das Tagebuch.
// Ohne Verbindung läuft die App genauso, nur ohne Sicherung. Das zeigt sie dann auch.
import { FASSUNG } from './fassung.js';
import { lies, loescheZeilen, merke, tagebuchZeilen } from './speicher.js';
import { melde } from './tagebuch.js';
import { allesOffen, offeneSaetze, sage, sichere, uebernimm } from './vorrat.js';

const DIENST = 'https://riykqydzhrdgkweesrze.supabase.co/functions/v1/aufgaben';
const AUF_EINMAL = 300;
const WORTE = {
  netz: 'Keine Verbindung. Versuch es später noch einmal.',
  code: 'Der Code stimmt nicht oder ist abgelaufen.',
  zugang: 'Dieses Gerät ist nicht mehr verbunden.',
  server: 'Die Datenbank antwortet gerade nicht. Die App versucht es weiter.',
  geraet: 'Dieses Gerät kann gerade nicht speichern. Schließ die App ganz und öffne sie neu.',
};
const zustand = { schluessel: null, gesichert: null, fehler: null };
let laeuft = null, nochmal = false, uhr;

export async function frage(aktion, daten = {}) {
  const body = JSON.stringify({ aktion, ...daten });
  const fehler = (art) => Object.assign(new Error(WORTE[art] ?? 'Das hat gerade nicht geklappt.'), { art });
  let r;
  try {
    // keepalive: läuft weiter, wenn die App im selben Moment zugeht. Erlaubt sind dabei höchstens 64 KB.
    r = await fetch(DIENST, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: new Blob([body]).size < 60000, signal: AbortSignal.timeout(20000) });
  } catch { throw fehler('netz'); }
  const antwort = await r.json().catch(() => null);
  if (!r.ok || !antwort) throw fehler(antwort?.fehler ?? 'server');
  return antwort;
}
/** Fragen, die nur ein verbundenes Gerät stellen darf */
export const frageAlsGeraet = (aktion, daten) => frage(aktion, { schluessel: zustand.schluessel, ...daten });
export const istVerbunden = () => Boolean(zustand.schluessel) && zustand.fehler !== 'zugang';

async function runde() {
  for (let i = 0; i < 100; i++) {
    const saetze = offeneSaetze().slice(0, AUF_EINMAL);
    const zeilen = await tagebuchZeilen(AUF_EINMAL);
    // Nach jeder neuen Fassung kommt einmal alles vom Server: Was die alte nicht kannte, hat sie weggelassen.
    const merk = await lies('stand'), bisher = merk?.bis ?? 0, seit = merk?.fassung === FASSUNG ? bisher : 0;
    const a = await frageAlsGeraet('abgleich', { seit, eintraege: saetze, zeilen: zeilen.map(({ nr, ...z }) => z) });
    if (a.stand < bisher) { // Der Server weiß weniger als früher. Dann bekommt er alles noch einmal.
      await allesOffen();
      await merke('stand', null);
      melde('server_leer', { seit: bisher, stand: a.stand });
      continue;
    }
    await uebernimm(saetze, a.eintraege);
    await merke('stand', { bis: a.bis, fassung: FASSUNG });
    await loescheZeilen(zeilen.map((z) => z.nr));
    if (saetze.length < AUF_EINMAL && zeilen.length < AUF_EINMAL && a.bis >= a.stand) return;
  }
}

/** Schickt alles Neue und holt, was anderswo dazukam. Läuft nie doppelt. */
export function gleicheAb() {
  clearTimeout(uhr);
  if (!zustand.schluessel) return Promise.resolve(false);
  if (laeuft) { nochmal = true; return laeuft; }
  const hinweis = sicherungsHinweis();
  laeuft = (async () => {
    try {
      do { nochmal = false; await runde(); } while (nochmal);
      zustand.gesichert = Date.now();
      zustand.fehler = null;
      await merke('gesichert', zustand.gesichert);
      return true;
    } catch (e) {
      const art = e.art ?? 'geraet';
      if (zustand.fehler !== art) melde('abgleich_fehler', { art, text: e.art ? undefined : String(e.message).slice(0, 200) });
      zustand.fehler = art;
      return false;
    } finally {
      laeuft = null;
      if (sicherungsHinweis() !== hinweis) sage('sicherung');
    }
  })();
  return laeuft;
}
export const gleicheBaldAb = () => { clearTimeout(uhr); uhr = setTimeout(gleicheAb, 1500); };

export async function ladeZustand() {
  zustand.schluessel = (await lies('schluessel')) ?? null;
  zustand.gesichert = (await lies('gesichert')) ?? null;
  // Trägt Claude etwas ein, steht es auch in der offenen App innerhalb einer Minute da.
  setInterval(() => document.visibilityState === 'visible' && sichere().then(gleicheAb), 40000);
}

const wann = (ms) => {
  const d = new Date(ms), heute = d.toDateString() === new Date().toDateString();
  return `${heute ? 'heute' : `am ${d.toLocaleDateString('de-DE', { day: 'numeric', month: 'long' })}`} um ${d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}`;
};
export function sicherungsStand() {
  if (!zustand.schluessel) return { verbunden: false, text: 'Nur auf diesem Gerät gespeichert' };
  if (zustand.fehler === 'zugang') return { verbunden: false, text: WORTE.zugang };
  const offen = offeneSaetze().length;
  const zuletzt = zustand.gesichert ? `Zuletzt gesichert ${wann(zustand.gesichert)}` : 'Noch nicht gesichert';
  const teile = [zuletzt, offen && `${offen === 1 ? '1 Änderung' : `${offen} Änderungen`} offen`].filter(Boolean).join(', ');
  return { verbunden: true, text: zustand.fehler ? `${teile}. ${WORTE[zustand.fehler] ?? WORTE.server}` : teile };
}
/** Steht unter dem Board, aber nur wenn wirklich etwas nicht stimmt */
export function sicherungsHinweis() {
  if (!istVerbunden()) return 'Nur auf diesem Gerät gespeichert. Sicherung einrichten';
  if (!zustand.fehler || !offeneSaetze().length) return null;
  if (!zustand.gesichert) return 'Noch nicht gesichert. Nachsehen';
  const tage = Math.floor((Date.now() - zustand.gesichert) / 864e5);
  return tage >= 3 ? `Seit ${tage} Tagen nicht gesichert. Nachsehen` : null;
}

export async function verbinde(code) {
  const { schluessel } = await frage('koppeln', { code });
  await merke('schluessel', schluessel);
  await merke('stand', null);
  await allesOffen();
  zustand.schluessel = schluessel;
  zustand.fehler = null;
  melde('verbunden');
  await gleicheAb();
  sage('sicherung');
}
export const neuerCode = async () => (await frageAlsGeraet('code')).code;
