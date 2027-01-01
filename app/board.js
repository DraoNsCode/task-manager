// Zeigt das Board. Es ist Code aus der Datenbank, den Claude immer wieder neu schreibt. Deshalb läuft es abgeschottet:
// ohne Netz, ohne Speicher und ohne Zugriff auf die App. Geht es nicht, kommt das letzte, das ging.
import { h } from './bau.js';
import { lies, merke } from './speicher.js';
import { melde } from './tagebuch.js';

const GEDULD = 6000, TAG = 864e5; // so lange darf ein Board brauchen, bis es zum ersten Mal dasteht
export const flaeche = h('div', { class: 'board', ort: 'board' });
let unbrauchbar = new WeakSet(); // in diesem Besuch gescheitert
let gute = []; // die letzten beiden verschiedenen Boards, die gingen, das neuere vorn
let sperre = null; // { nr, bis }: Bei diesem Board blieb die App zweimal stehen, einen Tag lang kommt es nicht dran
let steht = null, kommt = null; // { nr, board, rahmen, daten, gesendet, uhr, mal }
let hoere = () => {};

const hole = async (pfad, art) => { const r = await fetch(pfad); if (!r.ok) throw new Error(`${pfad}: ${r.status}`); return r[art](); };
const alsText = (puffer) => { let t = ''; for (const b of new Uint8Array(puffer)) t += String.fromCharCode(b); return btoa(t); };
let teile = null;
const holeTeile = () => (teile ??= Promise.all([hole('app/rahmen.js', 'text'), hole('app/rahmen.css', 'text'), hole('fonts/figtree-latin.woff2', 'arrayBuffer').then(alsText)]).catch((e) => { teile = null; throw e; }));

/** Merkt sich, welches Board gerade zum ersten Mal zeichnet. Das muss sofort geschrieben sein: Bleibt die App dabei stehen, kommt danach nichts mehr. */
const versuch = {
  lies() { try { return JSON.parse(localStorage.getItem('versuch')); } catch { return null; } },
  setze(w) { try { if (w) localStorage.setItem('versuch', JSON.stringify(w)); else localStorage.removeItem('versuch'); } catch { /* dann ohne */ } },
};
/** Ab jetzt zählt der Versuch. Solange die App nicht zu sehen ist, läuft nichts ab, und wer sie mittendrin schließt, sperrt damit kein Board. */
function wage(b) { versuch.setze({ nr: b.nr, mal: b.mal }); clearTimeout(b.uhr); b.uhr = setTimeout(() => kommt === b && scheitert(b, 'Das Board hat nicht rechtzeitig gezeichnet.'), GEDULD); }
function setzeAus(b) { clearTimeout(b.uhr); versuch.setze(b.mal > 1 ? { nr: b.nr, mal: b.mal - 1 } : null); }

/** Die ganze Seite im Rahmen. „board“ ist das Kennwort aus index.html, ohne das kein Code aus Daten läuft. */
function seite(board, [rahmen, stil, schrift]) {
  const code = (t) => t.replace(/<(?=\/script|!--)/gi, '\\x3C'), css = (t) => t.replace(/<(?=\/style)/gi, '\\3C ');
  return `<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'nonce-board'; style-src 'unsafe-inline'; font-src data:; img-src data:">
<style>@font-face{font-family:Figtree;src:url(data:font/woff2;base64,${schrift}) format('woff2');font-weight:300 900}${css(stil)}</style><style>${css(board.stil)}</style></head>
<body><div id="board"></div><script nonce="board">${code(rahmen)}</script>
<script nonce="board">rahmen.board = (d, el, hilfe) => {${code(board.code)}
};</script><script nonce="board">rahmen.los();</script></body></html>`;
}

/** hoere(art, daten) bekommt: haken, oeffne, lies, tipp, gezeichnet, gescheitert */
export async function starteBoard(beiNachricht) {
  hoere = beiNachricht;
  gute = (await lies('boards').catch(() => null)) ?? [];
  sperre = (await lies('sperre').catch(() => null)) ?? null;
  const offen = versuch.lies();
  if (offen?.mal >= 2) {
    sperre = { nr: offen.nr, bis: Date.now() + TAG };
    await merke('sperre', sperre).catch(() => {});
    versuch.setze(null);
    melde('board_fehler', { nr: offen.nr, text: 'Die App blieb beim Zeichnen zweimal stehen.' });
  } else if (sperre?.bis < Date.now()) sperre = null;
  const beimWechsel = (da) => { if (kommt?.rahmen.isConnected) (da ? wage : setzeAus)(kommt); };
  document.addEventListener('visibilitychange', () => beimWechsel(document.visibilityState === 'visible'));
  addEventListener('pagehide', () => beimWechsel(false));
  addEventListener('message', (e) => {
    const b = [steht, kommt].find((x) => x && x.rahmen.contentWindow === e.source), d = e.data;
    if (!b || typeof d?.art !== 'string') return;
    if (d.art === 'bereit') return sende(b);
    if (d.art === 'fehler') return scheitert(b, String(d.text));
    if (d.art === 'hoehe') { b.rahmen.style.height = `${Math.min(20000, Math.max(0, Number(d.hoehe) || 0))}px`; return; }
    if (d.art === 'gezeichnet') { if (b === kommt) tausche(); b.gezeigt = Array.isArray(d.ids) ? d.ids : []; if (b.gesendet !== b.daten) sende(b); }
    if (b === steht) hoere(d.art, d);
  });
}
const sende = (b) => { b.gesendet = b.daten; b.rahmen.contentWindow.postMessage({ art: 'daten', daten: b.daten }, '*'); };
function tausche() {
  clearTimeout(kommt.uhr);
  steht?.rahmen.remove();
  steht = kommt;
  kommt = null;
  steht.rahmen.classList.remove('kommt');
  steht.rahmen.removeAttribute('tabindex');
  const { board } = steht;
  gute = [board, ...gute.filter((g) => g.nr !== board.nr)].slice(0, 2);
  merke('boards', gute).catch(() => {});
  versuch.setze(null);
}
function raeumeWeg(b) { if (kommt === b && b.rahmen.isConnected) setzeAus(b); b.rahmen.remove(); if (steht === b) steht = null; if (kommt === b) kommt = null; }
function scheitert(b, grund) {
  unbrauchbar.add(b.board);
  melde('board_fehler', { nr: b.nr, text: grund.slice(0, 300) });
  raeumeWeg(b);
  versuch.setze(null);
  hoere('gescheitert', {});
}

/** Was zu zeigen ist: das neue Board, sonst eines, das schon einmal ging. null heißt: keins, dann zeigt die App ihre einfache Liste. */
export const waehleBoard = (neues) => [neues, ...gute].find((b) => b && !unbrauchbar.has(b) && b.nr !== sperre?.nr) ?? null;
/** Auf Wunsch noch einmal mit dem Board, das nicht ging */
export function versucheNeu() { unbrauchbar = new WeakSet(); sperre = null; merke('sperre', null).catch(() => {}); }
/** Das Board, das wirklich dasteht */
export const sichtbar = () => steht?.board ?? null;
/** Nummern der Aufgaben, die das sichtbare Board zeigt. null, solange keines dasteht. */
export const gezeigt = () => steht?.gezeigt ?? null;

/** Bringt das Board auf den neuesten Stand. Der alte Rahmen bleibt stehen, bis der neue fertig gezeichnet hat. */
export async function zeigeBoard(board, daten) {
  if (!board) { if (kommt) raeumeWeg(kommt); if (steht) raeumeWeg(steht); return; }
  for (const b of [steht, kommt]) {
    if (b?.nr !== board.nr) continue;
    Object.assign(b, { board, daten });
    if (b === steht) { if (kommt) raeumeWeg(kommt); sende(b); }
    return;
  }
  if (kommt) raeumeWeg(kommt);
  const b = kommt = { nr: board.nr, board, daten, gezeigt: null, rahmen: h('iframe', { class: 'kommt', title: `Board: ${board.name}`, sandbox: 'allow-scripts', tabindex: -1 }) };
  try {
    b.rahmen.srcdoc = seite(board, await holeTeile());
  } catch (e) { if (kommt === b) scheitert(b, `Laden: ${e.message}`); return; }
  if (kommt !== b) return; // inzwischen überholt
  // Hängt sich das Board so auf, dass die ganze App steht, kommt nach zwei Versuchen das vorige.
  const offen = versuch.lies();
  b.mal = offen?.nr === b.nr ? offen.mal + 1 : 1;
  if (document.visibilityState === 'visible') wage(b);
  flaeche.append(b.rahmen);
}
