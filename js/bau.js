// Kleine Helfer für die Oberfläche: Elemente bauen, Bildschirm wechseln, Nachfragen zeigen.
const app = document.getElementById('app');

/** Alle Wege zwischen den Bildschirmen. Jede Datei trägt ihre eigenen ein, so braucht keine die andere zu kennen. */
export const geh = {};
/** Ruhig: Auf diesem Bildschirm ist nichts angefangen, die App darf ihn von sich aus erneuern. */
export const schirm = { ruhig: false };

/** h('p', { class: 'leise' }, 'Text', kind) */
export function h(art, werte, ...kinder) {
  const e = document.createElement(art);
  for (const [k, v] of Object.entries(werte ?? {})) {
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'value') e.value = v;
    else if (v === true) e.setAttribute(k, '');
    else if (v !== false && v != null) e.setAttribute(k, v);
  }
  e.append(...kinder.flat(Infinity).filter((x) => x != null && x !== false));
  return e;
}

/** Neuer Bildschirm: oben anfangen, Überschrift vorlesen lassen */
export function zeige(...teile) {
  schirm.ruhig = false;
  document.querySelector('dialog')?.remove();
  app.replaceChildren(...teile.flat(Infinity).filter(Boolean));
  scrollTo(0, 0);
  const titel = app.querySelector('h1');
  if (titel) { titel.tabIndex = -1; titel.focus({ preventScroll: true }); }
}
/** Derselbe Bildschirm mit neuem Inhalt: Stelle und Fokus bleiben */
export function erneuere(...teile) {
  schirm.ruhig = false;
  document.querySelector('dialog')?.remove();
  const stelle = scrollY, marke = document.activeElement?.dataset?.marke;
  app.replaceChildren(...teile.flat(Infinity).filter(Boolean));
  scrollTo(0, stelle);
  if (marke) app.querySelector(`[data-marke="${CSS.escape(marke)}"]`)?.focus({ preventScroll: true });
}

export const blatt = (...kinder) => h('div', { class: 'blatt' }, h('div', null, ...kinder));
export const unten = (...kinder) => h('div', { class: 'unten' }, ...kinder);
export const knopf = (text, onclick, art = '') => h('button', { class: `knopf ${art}`.trim(), type: 'button', onclick }, text);
export const link = (text, onclick, werte) => h('button', { class: 'link', type: 'button', onclick, ...werte }, text);
export const zurueck = (onclick, text = 'Zurück') => h('div', { class: 'zurueck' }, link(text, onclick));
export const haken = (an = true) => h('span', { class: an ? 'kreis an' : 'kreis', 'aria-hidden': 'true' });
/** Zwei Pfeile für „Tauschen“, ruhiger als viermal dasselbe Wort */
export function pfeile() {
  const n = 'http://www.w3.org/2000/svg', s = document.createElementNS(n, 'svg'), p = document.createElementNS(n, 'path');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('aria-hidden', 'true');
  p.setAttribute('d', 'M5 9h14l-4-4M19 15H5l4 4');
  s.append(p);
  return s;
}
/** Zweiter Knopfdruck, während der erste noch läuft, tut nichts */
export const einmal = (tun) => { let laeuft = false; return async (...a) => { if (laeuft) return; laeuft = true; try { return await tun(...a); } finally { laeuft = false; } }; };

/** Nachfrage von unten. knoepfe: [Text, Art, was dann passiert] */
export function frage(titel, text, knoepfe) {
  const d = h('dialog', { class: 'frage', 'aria-labelledby': 'frage' },
    h('h2', { id: 'frage', tabindex: '-1', autofocus: true }, titel), text && h('p', { class: 'leise' }, text),
    ...knoepfe.map(([t, art, tun]) => h('button', { type: 'button', class: art === 'link' ? 'link links' : `knopf ${art}`.trim(), onclick: () => { d.remove(); tun?.(); } }, ...[t].flat())));
  d.addEventListener('close', () => d.remove());
  d.addEventListener('click', (e) => { if (e.target === d) d.close(); }); // daneben getippt
  document.body.append(d);
  d.showModal();
}

/** Kurzer Hinweis am oberen Rand, zum Beispiel wenn das Speichern scheitert */
export function warne(text) {
  document.querySelector('.warnung')?.remove();
  document.body.append(h('div', { class: 'warnung', role: 'alert' }, text, link('Schließen', (e) => e.target.parentElement.remove())));
}
