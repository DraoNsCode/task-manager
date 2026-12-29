// Sicherung als Datei: Sie enthält alle Aufgaben, aber nicht den Schlüssel für die Mitteilungen.
import { saeubere } from './regeln.js';

const KENNUNG = 'tageszettel-sicherung';

export const dateiname = (tag) => `Tageszettel ${tag}.json`;
export const packe = (stand, tag) => JSON.stringify({ art: KENNUNG, v: 1, tag, stand }, null, 1);

/** Wirft einen Fehler, wenn die Datei keine Sicherung ist. Sonst kommt ein sauberer Stand zurück. */
export function oeffne(text) {
  const d = JSON.parse(text);
  if (d?.art !== KENNUNG || !Array.isArray(d.stand?.aufgaben)) throw new Error('keine Sicherung');
  return { tag: typeof d.tag === 'string' ? d.tag : null, stand: saeubere(d.stand) };
}
