// Was wo steht. Ohne Bezug zur Oberfläche und zum Speicher, damit es sich prüfen lässt.
import { istSonntag, istTag, kurzerTag, montagVon, plusTage, tagVon, tageBis } from './tage.js';

export const TEXT_LAENGE = 300;
export const NOTIZ_LAENGE = 4000;
export const FRIST_IN_SICHT = 7; // so viele Tage vorher steht eine Frist oben, auch wenn die Aufgabe nicht für die Woche gewählt ist
export const PLAN_ID = '00000000-0000-4000-8000-000000000001';
/** Weiße Schrift ist auf jeder dieser Farben gut lesbar, das prüft pruefung/regeln.test.mjs. */
export const FARBEN = ['#c4381f', '#6a3fb0', '#1a5fc4', '#0b7382', '#a3316f', '#2f7a35', '#8a4b12', '#30466e'];
export const GRAU = '#4d535f';

const zeile = (t, laenge = TEXT_LAENGE) => (typeof t === 'string' ? t.replace(/\s+/g, ' ').trim().slice(0, laenge) : '');
const zeit = (t) => (typeof t === 'string' && !Number.isNaN(Date.parse(t)) ? t : null);

/** Bringt einen Eintrag in die heutige Form, egal ob er vom Gerät oder vom Server kommt. Unbrauchbares wird null. */
export function saeubere(r) {
  if (!r || typeof r.id !== 'string' || !r.id) return null;
  const kopf = { id: r.id, art: r.art, angelegt: zeit(r.angelegt) ?? new Date(0).toISOString(), weg: zeit(r.weg) };
  if (r.art === 'aufgabe') {
    const text = zeile(r.text);
    if (!text) return null;
    return {
      ...kopf, text,
      vorhaben: typeof r.vorhaben === 'string' ? r.vorhaben : null,
      frist: istTag(r.frist) ? r.frist : null,
      schnell: r.schnell === true,
      notiz: typeof r.notiz === 'string' ? r.notiz.trim().slice(0, NOTIZ_LAENGE) : '',
      woche: r.woche === true,
      erledigt: zeit(r.erledigt),
      quelle: ['claude', 'alt'].includes(r.quelle) ? r.quelle : 'selbst',
    };
  }
  if (r.art === 'vorhaben') {
    const name = zeile(r.name, 60);
    return name ? { ...kopf, name, farbe: Number.isInteger(r.farbe) ? ((r.farbe % FARBEN.length) + FARBEN.length) % FARBEN.length : 0 } : null;
  }
  if (r.art === 'plan') return { ...kopf, zuletzt: zeit(r.zuletzt) };
  return null;
}

const nachAlter = (a, b) => a.angelegt.localeCompare(b.angelegt) || a.id.localeCompare(b.id);
/** Fristen zuerst, dann der Reihe nach */
const nachFrist = (a, b) => (a.frist ?? '9999').localeCompare(b.frist ?? '9999') || nachAlter(a, b);

export const offene = (alle) => alle.filter((e) => e.art === 'aufgabe' && !e.weg && !e.erledigt);
export const vorhabenListe = (alle) => alle.filter((e) => e.art === 'vorhaben' && !e.weg).sort(nachAlter);
/** Die erste Farbe, die noch keiner hat, sonst die am seltensten benutzte */
export function freieFarbe(alle) {
  const zahl = FARBEN.map((_, i) => vorhabenListe(alle).filter((v) => v.farbe === i).length);
  return zahl.indexOf(Math.min(...zahl));
}

/** Gruppen nach Vorhaben. Ohne Vorhaben steht vorn, dort landet frisch Eingetragenes. */
export function nachVorhaben(aufgaben, alle) {
  const da = vorhabenListe(alle);
  const kennt = new Set(da.map((v) => v.id));
  return [
    { vorhaben: null, aufgaben: aufgaben.filter((a) => !kennt.has(a.vorhaben)) },
    ...da.map((v) => ({ vorhaben: v, aufgaben: aufgaben.filter((a) => a.vorhaben === v.id) })),
  ].filter((g) => g.aufgaben.length).map((g) => ({ ...g, aufgaben: g.aufgaben.sort(nachFrist) }));
}

export const letztePlanung = (alle) => alle.find((e) => e.id === PLAN_ID)?.zuletzt ?? null;
/** Ab Sonntagmittag meint Planen die Woche, die morgen beginnt. */
export const planungsMontag = (jetzt) => {
  const heute = tagVon(jetzt);
  return istSonntag(heute) && jetzt.getHours() >= 12 ? plusTage(heute, 1) : montagVon(heute);
};
/** Ist heute schon für die kommende Woche geplant? Dann heißt sie auch so. */
export const planFuerMorgen = (alle, jetzt) => {
  const p = letztePlanung(alle);
  return Boolean(p) && istSonntag(tagVon(jetzt)) && tagVon(new Date(p)) === tagVon(jetzt) && new Date(p).getHours() >= 12;
};

/** Alles, was der Überblick zeigt */
export function ueberblick(alle, jetzt = new Date()) {
  const heute = tagVon(jetzt);
  const offen = offene(alle);
  const woche = offen.filter((a) => a.woche).sort(nachFrist);
  const inSicht = offen.filter((a) => !a.woche && a.frist && tageBis(heute, a.frist) <= FRIST_IN_SICHT).sort(nachFrist);
  const oben = new Set([...woche, ...inSicht]);
  // Geschafftes bleibt bis zur nächsten Planung oder bis zum Montag stehen
  const [j, m, t] = montagVon(heute).split('-').map(Number);
  const ab = Math.max(+new Date(j, m - 1, t), Date.parse(letztePlanung(alle) ?? 0) || 0);
  const fertig = alle.filter((a) => a.art === 'aufgabe' && !a.weg && a.erledigt && a.woche && Date.parse(a.erledigt) >= ab)
    .sort((a, b) => a.erledigt.localeCompare(b.erledigt));
  return { woche, inSicht, fertig, felder: nachVorhaben(offen.filter((a) => !oben.has(a)), alle), offen: offen.length };
}

/** Wofür beim Planen gefragt wird, in dieser Reihenfolge. Jede Aufgabe kommt genau einmal vor. */
export function planungsGruppen(alle) {
  const offen = offene(alle);
  const schon = offen.filter((a) => a.woche).sort(nachFrist);
  const frist = offen.filter((a) => !a.woche && a.frist).sort(nachFrist);
  return [
    { titel: 'Schon ausgewählt', aufgaben: schon },
    { titel: 'Mit Frist', aufgaben: frist },
    ...nachVorhaben(offen.filter((a) => !a.woche && !a.frist), alle).map((g) => ({ titel: g.vorhaben?.name ?? 'Ohne Vorhaben', vorhaben: g.vorhaben, aufgaben: g.aufgaben })),
  ].filter((g) => g.aufgaben.length);
}

/** Offene Aufgaben aus dem Tageszettel, der alten App unter derselben Adresse */
export function ausAlterApp(stand, jetzt = new Date()) {
  const liste = Array.isArray(stand?.aufgaben) ? stand.aufgaben : [];
  const WIEDER = { woche: 'jede Woche', zwei: 'alle zwei Wochen', monat: 'jeden Monat', quartal: 'alle drei Monate' };
  const ziel = (id) => zeile((Array.isArray(stand.ziele) ? stand.ziele : []).find((z) => z?.id === id)?.text);
  return liste.filter((a) => a && !a.erledigt).map((a, i) => {
    const geschafft = (Array.isArray(a.schritte) ? a.schritte : []).map((s) => zeile(s?.text)).filter(Boolean);
    const notiz = [
      geschafft.length && `Geschafft: ${geschafft.join(', ')}`,
      zeile(a.schritt) && !a.schrittFertig && `Nächster Schritt: ${zeile(a.schritt)}`,
      zeile(a.wann) && `Wann und wo: ${zeile(a.wann)}`,
      a.wieder && `Kam bisher wieder: ${WIEDER[a.wieder] ?? zeile(a.wieder)}`,
      a.ziel && ziel(a.ziel) && `Ziel: ${ziel(a.ziel)}`,
      istTag(a.ruhtBis) && a.ruhtBis > tagVon(jetzt) && `Nicht vor dem ${kurzerTag(a.ruhtBis)}`,
    ].filter(Boolean).join('\n');
    return saeubere({
      id: crypto.randomUUID(), art: 'aufgabe', text: a.text, frist: a.bis, schnell: a.art === 'klein', notiz,
      woche: a.art === 'gross' && a.gewaehlt === true, quelle: 'alt', angelegt: new Date(+jetzt + i).toISOString(),
    });
  }).filter(Boolean);
}

/** Spielt das Tagebuch nach und gibt den Stand zu einem Zeitpunkt zurück. Damit lässt sich jeder frühere Stand wiederherstellen. */
export function ausTagebuch(zeilen, bis = Infinity) {
  const alle = new Map();
  for (const z of [...zeilen].sort((a, b) => Date.parse(a.zeit) - Date.parse(b.zeit) || (a.nr ?? 0) - (b.nr ?? 0))) {
    if (Date.parse(z.zeit) > bis || !z.eintrag || !z.daten?.nachher) continue;
    alle.set(z.eintrag, { ...alle.get(z.eintrag), ...z.daten.nachher, id: z.eintrag });
  }
  return [...alle.values()].map(saeubere).filter(Boolean);
}
