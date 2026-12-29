// Verbindung zum Wecker (supabase/functions/zettel-wecker). Er kennt nur die Adresse dieses Geräts, keine Aufgaben.
import { lies, merke, vergiss } from './speicher.js';

const DIENST = 'https://riykqydzhrdgkweesrze.supabase.co/functions/v1/zettel-wecker';

export const kannMitteilungen = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

class Weckerfehler extends Error {
  constructor(art) { super(art); this.art = art; }
}

async function frage(aktion, daten = {}) {
  let r;
  try {
    r = await fetch(DIENST, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ aktion, ...daten }), signal: AbortSignal.timeout(15000),
    });
  } catch { throw new Weckerfehler('netz'); }
  const antwort = await r.json().catch(() => ({}));
  if (!r.ok) throw new Weckerfehler(antwort.fehler ?? 'intern');
  return antwort;
}

const alsBytes = (b64url) => {
  const s = atob(b64url.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(s, (z) => z.charCodeAt(0));
};

async function abonniere() {
  const reg = await navigator.serviceWorker.ready;
  const { schluessel } = await frage('oeffentlich');
  const vorhanden = await reg.pushManager.getSubscription();
  if (vorhanden) {
    const alt = new Uint8Array(vorhanden.options.applicationServerKey ?? []);
    const neu = alsBytes(schluessel);
    if (alt.length === neu.length && alt.every((b, i) => b === neu[i])) return vorhanden;
    await vorhanden.unsubscribe();
  }
  return reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: alsBytes(schluessel) });
}

const ziel = () => new URL('./', document.baseURI).href;

export const istAngemeldet = async () => Boolean(await lies('wecker'));

/** Muss direkt aus einem Tipp heraus aufgerufen werden, sonst fragt das iPhone nicht nach der Erlaubnis. */
export async function anmelden(code) {
  const erlaubt = await Notification.requestPermission();
  if (erlaubt !== 'granted') throw new Weckerfehler('erlaubnis');
  const abo = await abonniere();
  const { schluessel } = await frage('anmelden', { code, abo: abo.toJSON(), ziel: ziel() });
  await merke('wecker', { schluessel, endpoint: abo.endpoint });
}

/** Bei jedem Öffnen: Hat das iPhone die Adresse gewechselt oder der Wecker sie verloren, wird sie neu eingetragen. */
export async function auffrischen() {
  const w = await lies('wecker');
  if (!w || Notification.permission !== 'granted') return;
  const reg = await navigator.serviceWorker.ready;
  const jetzt = await reg.pushManager.getSubscription();
  if (jetzt?.endpoint === w.endpoint && (await stand()).an) return;
  const abo = await abonniere();
  await frage('erneuern', { schluessel: w.schluessel, abo: abo.toJSON(), ziel: ziel() });
  await merke('wecker', { ...w, endpoint: abo.endpoint });
}

export const stand = async () => frage('stand', { schluessel: (await lies('wecker')).schluessel });
export const probe = async () => frage('probe', { schluessel: (await lies('wecker')).schluessel });

const mitSchluessel = async (aktion, daten) => frage(aktion, { schluessel: (await lies('wecker')).schluessel, ...daten });
export const briefkasten = { lies: () => mitSchluessel('post'), leere: (ids) => mitSchluessel('abgeholt', { ids }) };

export async function abmelden() {
  const w = await lies('wecker');
  await frage('abmelden', { schluessel: w.schluessel });
  const reg = await navigator.serviceWorker.ready;
  await (await reg.pushManager.getSubscription())?.unsubscribe();
  await vergiss('wecker');
}
