// Die Woche planen: alles Offene einmal durchsehen, für die Woche antippen, Erledigtes abhaken.
import { farbeVon, fenster, h, kasten, kopf } from './bau.js';
import { biete } from './mitteilung.js';
import { offene, planungsGruppen, planungsMontag } from './regeln.js';
import { spanne } from './tage.js';
import { melde } from './tagebuch.js';
import { ordneNeu, zeichneNach, zusatz } from './uebersicht.js';
import { aendere, alle, finde, merkePlanung, vorhabenVon } from './vorrat.js';

export function oeffnePlanen(weg) {
  if (document.querySelector('dialog.planung')) return;
  const seit = Date.now();
  const gruppen = planungsGruppen(alle()).map((g) => ({ ...g, ids: g.aufgaben.map((a) => a.id) })); // Reihenfolge bleibt, solange geplant wird
  const vorher = new Set(offene(alle()).filter((a) => a.woche).map((a) => a.id));
  let fertig = false, erledigt = 0;
  melde('planung', { weg, offen: offene(alle()).length, schon: vorher.size });
  const zahl = h('strong', { role: 'status' });
  const zaehle = () => {
    const n = offene(alle()).filter((a) => a.woche).length;
    zahl.textContent = n === 1 ? '1 ausgewählt' : `${n} ausgewählt`;
  };
  const zeile = (id) => {
    const li = h('li');
    const zeichne = () => {
      const a = finde(id), i = document.activeElement?.dataset.i;
      li.className = a.erledigt ? 'fertig' : a.woche ? 'gewaehlt' : '';
      li.style.setProperty('--c', farbeVon(vorhabenVon(a)));
      li.replaceChildren(
        kasten(a, Boolean(a.erledigt), () => { erledigt += a.erledigt ? -1 : 1; aendere(id, { erledigt: a.erledigt ? null : new Date().toISOString() }, 'planen'); zeichne(); zaehle(); }),
        h('button', { class: 'aufgabe', t: a.woche ? 'plan-weg' : 'plan-dazu', 'data-i': `p${a.id}`, 'aria-pressed': String(a.woche), disabled: Boolean(a.erledigt), onclick: () => { aendere(id, { woche: !a.woche }, 'planen'); zeichne(); zaehle(); } },
          h('span', null, a.text), a.erledigt ? null : zusatz(a), h('em', null, a.erledigt ? 'erledigt' : a.woche ? 'diese Woche' : 'später')));
      if (i) li.querySelector(`[data-i="${i}"]`)?.focus({ preventScroll: true });
    };
    zeichne();
    return li;
  };
  fenster('planen', 'Woche planen', (schliesse) => {
    zaehle();
    return [
      kopf('Woche planen', schliesse, 'Schließen'),
      h('p', { class: 'spanne' }, spanne(planungsMontag(new Date())), h('br'), 'Antippen wählt für die Woche aus, das Kästchen hakt ab.'),
      gruppen.length ? null : h('p', { class: 'leer' }, 'Es ist nichts offen.'),
      gruppen.map((g) => h('section', { ort: 'plangruppe' }, h('h2', null, g.titel), h('ul', { class: 'planliste' }, g.ids.map(zeile)))),
      h('footer', { class: 'planfuss' }, h('div', null, zahl, h('button', { class: 'gross', t: 'plan-fertig', onclick: () => { fertig = true; schliesse(); } }, 'Fertig'))),
    ];
  }, {
    art: 'seite planung',
    beimSchliessen: () => {
      const jetzt = offene(alle()).filter((a) => a.woche).map((a) => a.id);
      const dazu = jetzt.filter((i) => !vorher.has(i)).length, raus = [...vorher].filter((i) => !jetzt.includes(i)).length;
      if (fertig || dazu || raus || erledigt) merkePlanung(); // auch „Schließen“ gilt, wenn schon etwas geplant ist
      ordneNeu();
      zeichneNach();
      melde(fertig ? 'planung_fertig' : 'planung_geschlossen', {
        dauer_s: Math.round((Date.now() - seit) / 1000), gewaehlt: jetzt, dazu,
        weg: raus, erledigt, woche: planungsMontag(new Date()),
      });
      if (fertig) setTimeout(biete, 400);
    },
  });
}
