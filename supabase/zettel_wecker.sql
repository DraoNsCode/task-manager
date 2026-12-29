-- Wecker des Tageszettels im Supabase-Projekt der Sänger-App. Läuft einmal als Migration „zettel_wecker“.
-- Eigenes Schema, das die Daten-Schnittstelle der Sänger-App nicht ausliefert. An deren Tabellen ändert sich nichts.
create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron;

create schema zettel;
revoke all on schema zettel from public, anon, authenticated, service_role;

create table zettel.geraet (
  id smallint primary key default 1 check (id = 1), -- es gibt genau ein Gerät
  code_hash text,
  code_bis timestamptz,
  schluessel_hash text,
  endpoint text,
  p256dh text,
  auth text,
  ziel text,
  angemeldet_am timestamptz,
  verlauf jsonb not null default '[]'
);
alter table zettel.geraet enable row level security; -- ohne Richtlinie: für alle zu
revoke all on zettel.geraet from public, anon, authenticated, service_role;
comment on table zettel.geraet is 'Tageszettel: Adresse des einen Geräts für die Mitteilung um 9 Uhr. Keine Aufgaben.';

-- Damit nur der Zeitplan wecken kann. Das Geheimnis entsteht hier und steht in keiner Datei.
select vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'zettel_wecker', 'Tageszettel: Zeitplan darf wecken');

-- 9 Uhr in Deutschland ist 7 Uhr (Sommer) oder 8 Uhr (Winter) Weltzeit. Um 9:05 und 9:10 nur, falls es um 9:00 nicht geklappt hat.
select cron.schedule('zettel-wecken', '0,5,10 7,8 * * *', $$
  select net.http_post(
    url := 'https://riykqydzhrdgkweesrze.supabase.co/functions/v1/zettel-wecker',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-wecker', (select decrypted_secret from vault.decrypted_secrets where name = 'zettel_wecker')),
    body := '{"aktion":"wecken"}'::jsonb,
    timeout_milliseconds := 20000)
  where extract(hour from now() at time zone 'Europe/Berlin') = 9
    and exists (select 1 from zettel.geraet where endpoint is not null)
$$);
