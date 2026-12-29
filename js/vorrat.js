// Der Stand aller Aufgaben im Arbeitsspeicher. Nach jeder Änderung landet er auf dem Gerät.
import { warne } from './bau.js';
import { raeumeAuf, saeubere } from './regeln.js';
import { lies, merke, vergiss } from './speicher.js';
import { zettelTag } from './tage.js';

export let stand = saeubere(null);
/** Sind die Mitteilungen an? Davon hängt ab, was die App für morgen verspricht. */
export const lage = { wecker: false };

export async function lade() {
  stand = saeubere(await lies('stand'));
  if (raeumeAuf(stand, zettelTag())) await sichere();
  await vergiss('heute'); // Antwort auf die Zeitfrage aus Stufe 1
}
async function sichere() {
  try { await merke('stand', stand); } catch {
    warne('Das ließ sich gerade nicht speichern. Schließ die App, öffne sie neu und schau nach, ob alles da ist.');
  }
}
/** aendere((s) => …) ändert den Stand und speichert ihn. Die Anzeige braucht darauf nicht zu warten. */
export function aendere(tun) {
  const ergebnis = tun(stand);
  sichere();
  return ergebnis;
}
export function ersetze(neu) {
  stand = neu;
  raeumeAuf(stand, zettelTag());
  return sichere();
}
