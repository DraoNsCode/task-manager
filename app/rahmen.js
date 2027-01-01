// Läuft zusammen mit dem Code des Boards in einem abgeschotteten Rahmen und ist dessen einzige Verbindung zur App.
// Das Board bekommt zeichne(d, el, hilfe): d kommt aus fuerBoard in regeln.js, el ist leer, hilfe steht unten.
window.rahmen = (() => {
  const el = document.getElementById('board');
  const sende = (art, mehr) => parent.postMessage({ ...mehr, art }, '*');
  const bau = (raum) => (art, eigen, ...kinder) => {
    const e = raum ? document.createElementNS(raum, art) : document.createElement(art);
    for (const [k, w] of Object.entries(eigen ?? {})) {
      if (w === null || w === undefined || w === false) continue;
      if (k.startsWith('on')) e.addEventListener(k.slice(2), w);
      else if (k.startsWith('--')) e.style.setProperty(k, w);
      else e.setAttribute(k, w === true ? '' : w);
    }
    e.append(...kinder.flat(9).filter((k) => k !== null && k !== undefined && k !== false));
    return e;
  };
  const h = bau(), s = bau('http://www.w3.org/2000/svg');

  const hilfe = {
    h, s,
    /** Das Kästchen zum Abhaken. Jede Aufgabe braucht mindestens eines, sonst zeigt die App sie zusätzlich unter dem Board. */
    haken: (a) => h('button', { type: 'button', class: 'haken', role: 'checkbox', 'aria-checked': String(a.erledigt), 'aria-label': `${a.text}: erledigt`, 'data-haken': a.id, onclick: () => sende('haken', { id: a.id }) },
      h('span', null, s('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' }, s('path', { d: 'M5 12.5l4.5 4.5L19 7.5' })))),
    /** Der Text der Aufgabe. Antippen öffnet sie mit Notiz, Frist und Lesestand. */
    text: (a, ...mehr) => h('button', { type: 'button', class: a.erledigt ? 'aufgabe fertig' : 'aufgabe', 'data-auf': a.id, onclick: () => sende('oeffne', { id: a.id }) }, h('span', { class: 'was' }, a.text), ...mehr),
    /** Lesestand setzen, zum Beispiel durch Antippen eines Kapitels */
    lies: (a, stand) => sende('lies', { id: a.id, stand }),
    /** Für das Tagebuch: was auf dem Board angetippt wurde */
    tipp: (was) => sende('tipp', { was: String(was).slice(0, 40) }),
    /** Bleibt erhalten, solange die App offen ist, etwa für eine gewählte Ansicht */
    zustand: {},
    nochmal: () => zeichne(d),
  };

  let d = null, hoehe = 0;
  const miss = () => { const neu = Math.ceil(el.getBoundingClientRect().height); if (neu && neu !== hoehe) { hoehe = neu; sende('hoehe', { hoehe }); } };
  /** Zu sehen ist eine Aufgabe auch dann, wenn sie in einem zugeklappten <details> steckt: Das öffnet ein Tipp. */
  const zuSehen = () => [...el.querySelectorAll('[data-haken]')].filter((e) => e.getBoundingClientRect().height > 0 || e.closest('details:not([open])')).map((e) => e.dataset.haken);
  function zeichne(daten) {
    d = daten;
    const wo = document.activeElement, platz = ['haken', 'auf'].map((n) => wo?.dataset?.[n] && `[data-${n}="${wo.dataset[n]}"]`).find(Boolean);
    el.replaceChildren();
    api.board(d, el, hilfe);
    if (platz) el.querySelector(platz)?.focus({ preventScroll: true });
    miss();
    sende('gezeichnet', { ids: zuSehen() });
  }
  const fehler = (e) => sende('fehler', { text: String(e?.message ?? e).slice(0, 300) });
  addEventListener('error', (e) => fehler(e.message));
  addEventListener('unhandledrejection', (e) => fehler(e.reason));
  addEventListener('message', (e) => { if (e.source === parent && e.data?.art === 'daten') try { zeichne(e.data.daten); } catch (f) { fehler(f); } });
  new ResizeObserver(miss).observe(el);
  const api = {
    board: null,
    async los() {
      if (typeof api.board !== 'function') return; // der Code des Boards war nicht lesbar, das hat schon „error“ gemeldet
      await Promise.race([Promise.all(['500', '800'].map((g) => document.fonts.load(`${g} 16px Figtree`))), new Promise((ok) => setTimeout(ok, 400))]).catch(() => {});
      sende('bereit');
    },
  };
  return api;
})();
