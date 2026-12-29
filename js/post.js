// Holt neue Aufgaben aus dem Briefkasten, in den Claude sie legt. Geleert wird er erst, wenn hier alles gespeichert ist.
import { nimmPost } from './regeln.js';
import { zettelTag } from './tage.js';
import { aendereSicher, stand } from './vorrat.js';
import { briefkasten, istAngemeldet } from './wecker.js';

let zuletzt = 0, laeuft = false;

/** Gibt zurück, wie viele Aufgaben neu dazugekommen sind. Ohne Netz oder ohne Anmeldung einfach 0. */
export async function holePost() {
  if (laeuft || Date.now() - zuletzt < 20000 || !(await istAngemeldet())) return 0;
  laeuft = true;
  zuletzt = Date.now();
  try {
    const { post } = await briefkasten.lies();
    if (!post?.length) return 0;
    const vorher = stand.aufgaben.length;
    await aendereSicher((s) => nimmPost(s, post, zettelTag()));
    briefkasten.leere(post.map((p) => p.id)).catch(() => {}); // sonst beim nächsten Mal, doppelt kommt nichts
    return stand.aufgaben.length - vorher;
  } catch { return 0; } finally { laeuft = false; }
}
