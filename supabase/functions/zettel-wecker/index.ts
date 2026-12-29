// Edge Function „zettel-wecker“: schickt jeden Morgen um 9 die Mitteilung des Tageszettels, sonntags eine zweite um 21 Uhr.
// Außerdem gibt sie der App die Aufgaben aus dem Briefkasten, die Claude dort abgelegt hat.
// Sie läuft als Untermieter im Supabase-Projekt der Sänger-App, rührt dort aber nur das eigene Schema „zettel“ an.
// Bereitgestellt mit verify_jwt = false. Wer was darf, prüft sie selbst:
//   oeffentlich                   jeder (nur der öffentliche Schlüssel für Mitteilungen)
//   anmelden                      wer den einmaligen Code kennt
//   erneuern, probe, stand,       nur das eingetragene Gerät (Schlüssel aus „anmelden“)
//   abmelden, post, abgeholt
//   wecken                        nur der Zeitplan (Geheimnis aus dem Vault)
import postgres from 'npm:postgres@3.4.7';
import webpush from 'npm:web-push@3.6.7';
import { alsAbo, alsKennungen, alsZiel, berlin, codeOhneZier, type Eintrag, faellig, HEIMAT, mitEintrag, mitteilung } from './kern.ts';

const sql = postgres(Deno.env.get('SUPABASE_DB_URL')!, { max: 1, prepare: false, idle_timeout: 10 });

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const antwort = (daten: unknown, status = 200) =>
  new Response(JSON.stringify(daten), { status, headers: { ...CORS, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

const b64url = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
const hash = async (s: string) => b64url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))));

type Zeile = {
  code_hash: string | null; code_bis: Date | null; schluessel_hash: string | null;
  endpoint: string | null; p256dh: string | null; auth: string | null; ziel: string | null; verlauf: Eintrag[];
};

/** Das Schlüsselpaar entsteht beim ersten Aufruf hier und verlässt Supabase nie. */
async function schluesselpaar(): Promise<{ publicKey: string; privateKey: string }> {
  const lies = async () => (await sql`select decrypted_secret as s from vault.decrypted_secrets where name = 'zettel_vapid'`)[0]?.s;
  let s = await lies();
  if (!s) {
    const paar = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
    const publicKey = b64url(new Uint8Array(await crypto.subtle.exportKey('raw', paar.publicKey)));
    const privateKey = (await crypto.subtle.exportKey('jwk', paar.privateKey)).d!;
    try {
      await sql`select vault.create_secret(${JSON.stringify({ publicKey, privateKey })}, 'zettel_vapid', 'Tageszettel: Schlüsselpaar für Mitteilungen')`;
    } catch { /* ein zweiter Aufruf war schneller, dann gilt dessen Paar */ }
    s = await lies();
  }
  return JSON.parse(s);
}

async function schicke(z: Zeile, art: Eintrag['art'], jetzt: Date): Promise<Eintrag> {
  let status = 0;
  try {
    const d = webpush.generateRequestDetails(
      { endpoint: z.endpoint!, keys: { p256dh: z.p256dh!, auth: z.auth! } },
      mitteilung(z.ziel!, art),
      { vapidDetails: { subject: HEIMAT, ...(await schluesselpaar()) }, TTL: { probe: 300, morgens: 10 * 3600, sonntag: 3 * 3600 }[art], urgency: 'high', topic: art === 'sonntag' ? 'woche' : 'zettel', contentEncoding: 'aes128gcm' },
    );
    const { 'Content-Length': _, ...kopf } = d.headers as Record<string, string>;
    const r = await fetch(d.endpoint, { method: 'POST', headers: { ...kopf, TTL: String(kopf.TTL) }, body: d.body as BodyInit, signal: AbortSignal.timeout(8000) });
    status = r.status;
    if (!r.ok) console.error('Mitteilungsdienst', r.status, (await r.text()).slice(0, 300));
    else await r.body?.cancel();
  } catch (e) {
    console.error('Senden', e instanceof Error ? e.message : e);
  }
  const { tag, uhr } = berlin(jetzt);
  const eintrag: Eintrag = { art, tag, uhr, ok: status >= 200 && status < 300, status };
  // 404 und 410: Diese Adresse gibt es nicht mehr. Beim nächsten Öffnen trägt die App eine neue ein.
  const weg = status === 404 || status === 410;
  await sql`update zettel.geraet set verlauf = ${sql.json(mitEintrag(z.verlauf, eintrag))}, endpoint = ${weg ? null : z.endpoint} where id = 1`;
  return eintrag;
}

async function bearbeite(req: Request): Promise<Response> {
  const daten = await req.json().catch(() => null);
  if (!daten || typeof daten !== 'object') return antwort({ fehler: 'anfrage' }, 400);
  const jetzt = new Date();

  if (daten.aktion === 'oeffentlich') return antwort({ schluessel: (await schluesselpaar()).publicKey });

  const [z] = await sql<Zeile[]>`select * from zettel.geraet where id = 1`;

  if (daten.aktion === 'wecken') {
    const [g] = await sql`select decrypted_secret as s from vault.decrypted_secrets where name = 'zettel_wecker'`;
    const mit = req.headers.get('x-wecker');
    if (!mit || !g || (await hash(mit)) !== (await hash(g.s))) return antwort({ fehler: 'zugang' }, 403);
    const art = z?.endpoint ? faellig(jetzt, z.verlauf) : null;
    return antwort({ geschickt: art ? (await schicke(z, art, jetzt)).ok : false });
  }

  if (daten.aktion === 'anmelden') {
    const abo = alsAbo(daten.abo), ziel = alsZiel(daten.ziel);
    if (!abo || !ziel) return antwort({ fehler: 'anfrage' }, 400);
    const schluessel = b64url(crypto.getRandomValues(new Uint8Array(32)));
    // In einem Zug prüfen und verbrauchen, damit der Code wirklich nur einmal gilt
    const treffer = await sql`
      update zettel.geraet set code_hash = null, code_bis = null, schluessel_hash = ${await hash(schluessel)},
        endpoint = ${abo.endpoint}, p256dh = ${abo.p256dh}, auth = ${abo.auth}, ziel = ${ziel}, angemeldet_am = now(), verlauf = '[]'
      where id = 1 and code_hash = ${await hash(codeOhneZier(daten.code))} and code_bis > now() returning id`;
    return treffer.length ? antwort({ schluessel }) : antwort({ fehler: 'code' }, 403);
  }

  // Ab hier nur noch das eingetragene Gerät
  if (typeof daten.schluessel !== 'string' || !z?.schluessel_hash || (await hash(daten.schluessel)) !== z.schluessel_hash) return antwort({ fehler: 'zugang' }, 403);

  if (daten.aktion === 'stand') return antwort({ an: Boolean(z.endpoint), verlauf: z.verlauf });
  if (daten.aktion === 'probe') {
    if (!z.endpoint) return antwort({ fehler: 'zustellung' }, 409);
    return (await schicke(z, 'probe', jetzt)).ok ? antwort({ ok: true }) : antwort({ fehler: 'zustellung' }, 502);
  }
  if (daten.aktion === 'erneuern') {
    const abo = alsAbo(daten.abo), ziel = alsZiel(daten.ziel);
    if (!abo || !ziel) return antwort({ fehler: 'anfrage' }, 400);
    await sql`update zettel.geraet set endpoint = ${abo.endpoint}, p256dh = ${abo.p256dh}, auth = ${abo.auth}, ziel = ${ziel} where id = 1`;
    return antwort({ ok: true });
  }
  // Der Briefkasten: erst lesen, und erst wenn die App alles gespeichert hat, leeren
  if (daten.aktion === 'post') {
    return antwort({ post: await sql`select id, text, bis::text as bis from zettel.briefkasten order by angelegt_am, id limit 100` });
  }
  if (daten.aktion === 'abgeholt') {
    const ids = alsKennungen(daten.ids);
    if (ids.length) await sql`delete from zettel.briefkasten where id in ${sql(ids)}`;
    return antwort({ ok: true });
  }
  if (daten.aktion === 'abmelden') {
    await sql`delete from zettel.geraet where id = 1`;
    return antwort({ ok: true });
  }
  return antwort({ fehler: 'anfrage' }, 400);
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return antwort({ fehler: 'methode' }, 405);
  try {
    return await bearbeite(req);
  } catch (e) {
    console.error(e instanceof Error ? e.message : e);
    return antwort({ fehler: 'intern' }, 500);
  }
});
