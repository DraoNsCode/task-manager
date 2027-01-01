// Edge Function „aufgaben“: Sicherung und Abgleich zwischen Geräten.
// Sie läuft als Untermieter in einem fremden Supabase-Projekt, rührt dort aber nur das eigene Schema „zettel“ an.
// Bereitgestellt mit verify_jwt = false. Wer was darf, prüft sie selbst:
//   koppeln           wer einen gültigen Code kennt
//   abgleich, code    nur verbundene Geräte (Schlüssel aus „koppeln“)
import postgres from 'npm:postgres@3.4.7';
import { alsEintraege, alsZeilen, codeOhneZier } from './kern.ts';

const sql = postgres(Deno.env.get('SUPABASE_DB_URL')!, { max: 1, prepare: false, idle_timeout: 10 });

const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Max-Age': '86400' };
const antwort = (daten: unknown, status = 200) =>
  new Response(JSON.stringify(daten), { status, headers: { ...CORS, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

const bytes = async (s: string) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
const b64url = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
const hash = async (s: string) => b64url(await bytes(s));
const hex = async (s: string) => [...await bytes(s)].map((b) => b.toString(16).padStart(2, '0')).join('');

async function bearbeite(req: Request): Promise<Response> {
  if (Number(req.headers.get('content-length') ?? 0) > 10_000_000) return antwort({ fehler: 'anfrage' }, 413);
  const daten = await req.json().catch(() => null);
  if (!daten || typeof daten !== 'object') return antwort({ fehler: 'anfrage' }, 400);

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
