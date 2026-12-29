// Der Stand aller Aufgaben im Arbeitsspeicher. Nach jeder Änderung landet er auf dem Gerät.
import { warne } from './bau.js';
import { raeumeAuf, saeubere } from './regeln.js';
import { lies, merke, vergiss } from './speicher.js';
import { zettelTag } from './tage.js';

export let stand = saeubere(null);
/** Sind die Mitteilungen an? Davon hängt ab, was die App für morgen verspricht. */
export const lage = { wecker: false, ohneWoche: false, geladen: false };

/** Scheitert das Laden, zeigt die App das und speichert nichts. Sonst überschriebe eine leere Liste alle Aufgaben. */
export async function lade() {
  lage.geladen = false;
  try { stand = saeubere(await lies('stand')); } catch { return; }
  lage.geladen = true;
  if (raeumeAuf(stand, zettelTag())) await sichere();
  vergiss('heute').catch(() => {}); // Antwort auf die Zeitfrage aus der ersten Fassung
}
async function sichere() {
  try { await schreibe(); } catch {
    warne('Das ließ sich gerade nicht speichern. Schließ die App, öffne sie neu und schau nach, ob alles da ist.');
  }
}
async function schreibe() {
  if (!lage.geladen) throw new Error('nicht geladen');
  await merke('stand', stand);
}
/** aendere((s) => …) ändert den Stand und speichert ihn. Die Anzeige braucht darauf nicht zu warten. */
export function aendere(tun) {
  const ergebnis = tun(stand);
  sichere();
  return ergebnis;
}
/** Wie aendere, kehrt aber erst zurück, wenn alles gespeichert ist, und wirft, wenn das scheitert */
export async function aendereSicher(tun) {
  tun(stand);
  await schreibe();
}
export function ersetze(neu) {
  stand = neu;
  raeumeAuf(stand, zettelTag());
  return sichere();
}
