// Edge Function „aufgaben“: Sicherung, Abgleich zwischen Geräten und die eine Mitteilung am Sonntag.
// Sie läuft als Untermieter in einem fremden Supabase-Projekt, rührt dort aber nur das eigene Schema „zettel“ an.
// Bereitgestellt mit verify_jwt = false. Wer was darf, prüft sie selbst:
//   oeffentlich                   jeder (nur der öffentliche Schlüssel für Mitteilungen)
//   koppeln                       wer einen gültigen Code kennt
//   abgleich, code, mitteilung    nur verbundene Geräte (Schlüssel aus „koppeln“)
//   wecken                        nur der Zeitplan (Geheimnis aus dem Vault)
import postgres from 'npm:postgres@3.4.7';
import webpush from 'npm:web-push@3.6.7';
import { alsAbo, alsEintraege, alsZeilen, alsZiel, berlin, codeOhneZier, HEIMAT, istZeit, mitteilung } from './kern.ts';

const sql = postgres(Deno.env.get('SUPABASE_DB_URL')!, { max: 1, prepare: false, idle_timeout: 10 });
const PLAN = '00000000-0000-4000-8000-000000000001';

const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Max-Age': '86400' };
const antwort = (daten: unknown, status = 200) =>
  new Response(JSON.stringify(daten), { status, headers: { ...CORS, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

const bytes = async (s: string) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
const b64url = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
const hash = async (s: string) => b64url(await bytes(s));
const hex = async (s: string) => [...await bytes(s)].map((b) => b.toString(16).padStart(2, '0')).join('');
const geheimnis = async (name: string) => (await sql`select decrypted_secret as s from vault.decrypted_secrets where name = ${name}`)[0]?.s as string | undefined;
const schluesselpaar = async () => JSON.parse((await geheimnis('zettel_vapid'))!) as { publicKey: string; privateKey: string };

type Zugang = { id: number; endpoint: string; p256dh: string; auth: string; ziel: string };

async function schicke(z: Zugang, tag: string): Promise<boolean> {
  let status = 0;
  try {
    const d = webpush.generateRequestDetails(
      { endpoint: z.endpoint, keys: { p256dh: z.p256dh, auth: z.auth } }, mitteilung(z.ziel),
      { vapidDetails: { subject: HEIMAT, ...(await schluesselpaar()) }, TTL: 3 * 3600, urgency: 'high', topic: 'woche', contentEncoding: 'aes128gcm' },
    );
    const { 'Content-Length': _, ...kopf } = d.headers as Record<string, string>;
    const r = await fetch(d.endpoint, { method: 'POST', headers: { ...kopf, TTL: String(kopf.TTL) }, body: d.body as BodyInit, signal: AbortSignal.timeout(8000) });
    status = r.status;
    await r.body?.cancel();
  } catch (e) { console.error('Senden', e instanceof Error ? e.message : e); }
  const ok = status >= 200 && status < 300;
  if (ok) await sql`update zettel.zugang set gemeldet_am = ${tag} where id = ${z.id}`;
  // 404 und 410: Diese Adresse gibt es nicht mehr. Beim nächsten Öffnen trägt die App eine neue ein.
  if (status === 404 || status === 410) await sql`update zettel.zugang set endpoint = null where id = ${z.id} and endpoint = ${z.endpoint}`;
  await sql`insert into zettel.tagebuch (id, zeit, geraet, art, daten) values (gen_random_uuid(), now(), ${z.id}, 'mitteilung_geschickt', ${sql.json({ ok, status })})`;
  return ok;
}

async function bearbeite(req: Request): Promise<Response> {
  if (Number(req.headers.get('content-length') ?? 0) > 10_000_000) return antwort({ fehler: 'anfrage' }, 413);
  const daten = await req.json().catch(() => null);
  if (!daten || typeof daten !== 'object') return antwort({ fehler: 'anfrage' }, 400);

  if (daten.aktion === 'oeffentlich') return antwort({ schluessel: (await schluesselpaar()).publicKey });

  if (daten.aktion === 'wecken') {
    const mit = req.headers.get('x-wecker'), soll = await geheimnis('zettel_wecker');
    if (!mit || !soll || (await hash(mit)) !== (await hash(soll))) return antwort({ fehler: 'zugang' }, 403);
    const jetzt = new Date();
    const [plan] = await sql`select daten->>'zuletzt' as zuletzt from zettel.eintrag where id = ${PLAN}`;
    if (!istZeit(jetzt, plan?.zuletzt ?? null)) return antwort({ geschickt: 0 });
    const { tag } = berlin(jetzt);
    let geschickt = 0;
    for (const z of await sql<Zugang[]>`select id, endpoint, p256dh, auth, ziel from zettel.zugang where endpoint is not null and gemeldet_am is distinct from ${tag}::date`) {
      if (await schicke(z, tag)) geschickt++;
    }
    return antwort({ geschickt });
  }

  if (daten.aktion === 'koppeln') {
    const schluessel = b64url(crypto.getRandomValues(new Uint8Array(32)));
    const ok = await sql.begin(async (t) => {
      // In einem Zug prüfen und verbrauchen, damit der Code wirklich nur einmal gilt
      const treffer = await t`delete from zettel.code where hash = ${await hex(codeOhneZier(daten.code))} and bis > now() returning hash`;
      if (treffer.length) await t`insert into zettel.zugang (schluessel_hash) values (${await hash(schluessel)})`;
      return treffer.length > 0;
    });
    return ok ? antwort({ schluessel }) : antwort({ fehler: 'code' }, 403);
  }

  // Ab hier nur noch verbundene Geräte
  const [z] = typeof daten.schluessel === 'string' ? await sql`select id from zettel.zugang where schluessel_hash = ${await hash(daten.schluessel)}` : [];
  if (!z) return antwort({ fehler: 'zugang' }, 403);

  if (daten.aktion === 'abgleich') {
    const seit = Number.isSafeInteger(daten.seit) && daten.seit > 0 ? daten.seit : 0;
    const [r] = await sql`select zettel.abgleich(${z.id}, ${seit}, ${sql.json(alsEintraege(daten.eintraege))}, ${sql.json(alsZeilen(daten.zeilen))}) as a`;
    return antwort(r.a);
  }
  if (daten.aktion === 'code') return antwort({ code: (await sql`select zettel.neuer_code() as c`)[0].c });
  if (daten.aktion === 'mitteilung') {
    if (daten.abo === null) {
      await sql`update zettel.zugang set endpoint = null, p256dh = null, auth = null where id = ${z.id}`;
      return antwort({ ok: true });
    }
    const abo = alsAbo(daten.abo), ziel = alsZiel(daten.ziel);
    if (!abo || !ziel) return antwort({ fehler: 'anfrage' }, 400);
    await sql`update zettel.zugang set endpoint = ${abo.endpoint}, p256dh = ${abo.p256dh}, auth = ${abo.auth}, ziel = ${ziel} where id = ${z.id}`;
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
