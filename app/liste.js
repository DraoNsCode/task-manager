// Die einfache Liste. Sie springt ein, wenn es kein Board gibt, und zeigt alles, was auf dem Board fehlt. So ist nie eine Aufgabe unsichtbar.
import { oeffneAufgabe } from './aufgabe.js';
import { h, kasten } from './bau.js';
import { leseText } from './regeln.js';
import { fristText } from './tage.js';

export function liste(aufgaben, heute, hakeAb, titel) {
  return h('section', { class: 'liste', ort: 'liste' }, titel && h('h2', null, titel), h('ul', null, aufgaben.map((a) => h('li', { class: a.erledigt ? 'fertig' : '' },
    kasten(a, Boolean(a.erledigt), () => hakeAb(a)),
    h('button', { class: 'aufgabe', t: 'aufgabe-liste', 'data-i': `a${a.id}`, onclick: () => oeffneAufgabe(a.id) }, h('span', null, a.text),
      (a.frist || a.lesen) && h('small', null, [a.frist && fristText(a.frist, heute), a.lesen && leseText(a.lesen, a.frist, heute)].filter(Boolean).join(', ')),
      a.notiz && h('small', { class: 'notiz' }, a.notiz))))));
}
