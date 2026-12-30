// Die eine Mitteilung: sonntags um 21 Uhr zur Planung. Verschickt wird sie vom Server, hier wird sie an- und ausgeschaltet.
import { frage, frageAlsGeraet, istVerbunden } from './abgleich.js';
import { sageKurz } from './bau.js';
import { lies, merke } from './speicher.js';
import { melde } from './tagebuch.js';

const kann = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const bytes = (b64url) => Uint8Array.from(atob(b64url.replace(/-/g, '+').replace(/_/g, '/')), (z) => z.charCodeAt(0));
const abonnement = async () => (await navigator.serviceWorker.ready).pushManager.getSubscription();
const ziel = () => new URL('./', document.baseURI).href;

async function trageEin(abo) {
  await frageAlsGeraet('mitteilung', { abo: abo.toJSON(), ziel: ziel() });
  await merke('mitteilung', { an: true, endpoint: abo.endpoint });
}

/** Muss direkt aus einem Tipp heraus laufen, sonst fragt das iPhone nicht nach der Erlaubnis. */
export async function einschalten() {
  const erlaubt = await Notification.requestPermission();
  melde('mitteilung', { an: erlaubt === 'granted', erlaubt });
  if (erlaubt !== 'granted') throw new Error('Mitteilungen sind für diese App gesperrt. Ändern kannst du das in den iPhone-Einstellungen.');
  const { schluessel } = await frage('oeffentlich');
  let abo = await abonnement();
  const gilt = abo && new Uint8Array(abo.options.applicationServerKey ?? []).join() === bytes(schluessel).join();
  if (abo && !gilt) { await abo.unsubscribe(); abo = null; }
  abo ??= await (await navigator.serviceWorker.ready).pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(schluessel) });
  await trageEin(abo);
}
export async function ausschalten() {
  melde('mitteilung', { an: false });
  await frageAlsGeraet('mitteilung', { abo: null });
  await merke('mitteilung', { an: false });
}

export async function mitteilungsStand() {
  if (!kann()) return { geht: false, an: false, text: 'Geht nur in der App auf dem Startbildschirm' };
  if (!istVerbunden()) return { geht: false, an: false, text: 'Braucht zuerst die Sicherung' };
  const an = (await lies('mitteilung'))?.an === true && Notification.permission === 'granted';
  return { geht: true, an, text: an ? 'Sonntags um 21 Uhr. Antippen schaltet sie aus' : 'Aus. Antippen schaltet sie ein' };
}

/** Bei jedem Öffnen: Hat das iPhone die Adresse gewechselt, wird sie neu eingetragen. Aus der alten App wird sie übernommen. */
export async function frischeAuf() {
  if (!kann() || !istVerbunden() || Notification.permission !== 'granted') return;
  const da = await lies('mitteilung');
  if (da && !da.an) return;
  const abo = await abonnement();
  if (abo && abo.endpoint !== da?.endpoint) await trageEin(abo);
  else if (!abo && da?.an) await einschalten();
}

/** Nach der ersten Planung einmal anbieten, danach nie wieder von selbst */
export async function biete() {
  if (!kann() || !istVerbunden() || Notification.permission !== 'default' || (await lies('angeboten'))) return;
  await merke('angeboten', true);
  sageKurz('Sonntags um 21 Uhr daran erinnern?', () => einschalten().then(() => sageKurz('Eingeschaltet.'), (e) => sageKurz(e.message)), 'Ja');
}
