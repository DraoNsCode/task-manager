// Kleine Helfer für die Oberfläche. Text kommt immer als Text hinein, nie als HTML.
import { FARBEN, GRAU } from './regeln.js';
import { merke } from './speicher.js';
import { handlung, lage, melde } from './tagebuch.js';

/** h('button', { class: 'x', t: 'name-im-tagebuch', onclick }, 'Text') */
export function h(art, eigen, ...kinder) {
  const e = document.createElement(art);
  for (const [k, w] of Object.entries(eigen ?? {})) {
    if (w === null || w === undefined || w === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), w);
    else if (k === 't') e.dataset.t = w;
    else if (k === 'ort') e.dataset.ort = w;
    else if (k === 'farbe') e.style.setProperty('--c', w);
    else if (['value', 'checked', 'disabled'].includes(k)) e[k] = w;
    else e.setAttribute(k, w === true ? '' : w);
  }
  e.append(...kinder.flat(9).filter((k) => k !== null && k !== undefined && k !== false));
  return e;
}
export const farbeVon = (v) => (v ? FARBEN[v.farbe] : GRAU);

export function haken() {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  p.setAttribute('d', 'M5 12.5l4.5 4.5L19 7.5');
  s.append(p);
  return s;
}
export const kasten = (a, an, onclick) => h('button', { class: `kasten${an ? ' an' : ''}`, t: an ? 'haken-weg' : 'haken', 'data-i': `k${a.id}`, role: 'checkbox', 'aria-checked': String(an), 'aria-label': `${a.text}: erledigt`, onclick }, h('span', null, haken()));

/** Ein Schalter wie „Diese Woche“ oder „Geht schnell“ */
export const chip = (text, an, onclick, { farbe, t } = {}) => h('button', { type: 'button', class: `chip${an ? ' an' : ''}`, 'aria-pressed': String(an), farbe, t, onclick }, text);

export function schalte(c, an) { c.classList.toggle('an', an); c.setAttribute('aria-pressed', String(an)); }

/**
 * Hält Angefangenes fest, falls das iPhone die App beendet. Beim nächsten Start übernimmt es app.js.
 * liefere() gibt den Entwurf mit fester Nummer zurück oder null. So entsteht daraus nie etwas doppelt.
 */
export function entwurf(feld, liefere) {
  let uhr;
  const halteFest = () => { clearTimeout(uhr); merke('entwurf', liefere()).catch(() => {}); };
  const beimTippen = () => { clearTimeout(uhr); uhr = setTimeout(halteFest, 400); };
  const beimVerlassen = () => { if (document.visibilityState === 'hidden') halteFest(); };
  feld.addEventListener('input', beimTippen);
  document.addEventListener('visibilitychange', beimVerlassen);
  return {
    halteFest,
    /** Aufhören. Gelöscht wird der Entwurf erst, wenn das Fertige gespeichert ist. */
    async beende(gespeichert = true) {
      clearTimeout(uhr);
      feld.removeEventListener('input', beimTippen);
      document.removeEventListener('visibilitychange', beimVerlassen);
      if (await gespeichert) await merke('entwurf', null).catch(() => {});
    },
  };
}

/** Öffnet ein Fenster über dem Überblick. fuelle(schliesse) liefert den Inhalt, beimSchliessen läuft genau einmal. */
export function fenster(name, titel, fuelle, { art = 'seite', beimSchliessen } = {}) {
  const vorher = lage.bildschirm, seit = Date.now();
  let zu = false;
  const d = h('dialog', { class: art, 'aria-label': titel, ort: name });
  const schliesse = () => {
    if (zu) return;
    if (d.contains(document.activeElement)) document.activeElement.blur(); // damit gilt, was noch in einem Feld steht
    if (zu) return;
    zu = true;
    beimSchliessen?.();
    d.close();
    d.remove();
    melde('ansicht_zu', { ansicht: name, dauer_ms: Date.now() - seit });
    lage.bildschirm = vorher;
    if (!document.querySelector('dialog')) document.documentElement.classList.remove('fest');
  };
  d.addEventListener('cancel', (e) => { e.preventDefault(); schliesse(); });
  d.addEventListener('close', schliesse);
  // Ein Tipp neben das Fenster schließt es. Wer Text markiert und dabei hinausrutscht, ist nicht gemeint.
  let begann = null;
  d.addEventListener('pointerdown', (e) => { begann = e.target; });
  d.addEventListener('click', (e) => { if (e.target === d && begann === d) schliesse(); });
  const zeichne = () => d.replaceChildren(h('div', { class: 'innen' }, fuelle(schliesse, zeichne)));
  lage.bildschirm = name;
  zeichne();
  document.body.append(d);
  document.documentElement.classList.add('fest');
  d.showModal();
  d.querySelector('h1').focus(); // sonst klappt bei Fenstern mit Textfeld sofort die Tastatur auf
  handlung(`auf:${name}`);
  melde('ansicht', { ansicht: name, von: vorher });
  return { schliesse, zeichne, d };
}
export const kopf = (titel, schliesse, wort = 'Fertig') => h('header', { class: 'kopf' }, h('h1', { tabindex: -1 }, titel), h('button', { class: 'text', t: `zu:${wort.toLowerCase()}`, onclick: schliesse }, wort));

let meldungsUhr;
/** Kurze Meldung unten, auf Wunsch mit „Zurücknehmen“ */
export function sageKurz(text, zurueck, wort = 'Zurücknehmen') {
  document.querySelector('.meldung')?.remove();
  clearTimeout(meldungsUhr);
  const weg = () => m.remove();
  const m = h('div', { class: 'meldung', role: 'status' }, h('span', null, text), zurueck && h('button', { t: 'zuruecknehmen', onclick: () => { weg(); zurueck(); } }, wort));
  ([...document.querySelectorAll('dialog')].pop() ?? document.body).append(m); // sonst läge sie hinter dem Fenster
  meldungsUhr = setTimeout(weg, zurueck ? 6000 : 3500);
}
