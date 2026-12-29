-- Zweite Migration des Tageszettels: Mitteilung am Sonntagabend und Briefkasten für Aufgaben, die Claude ablegt.
-- Alles liegt im eigenen Schema „zettel“, das die Daten-Schnittstelle der Sänger-App nicht ausliefert.
create table zettel.briefkasten (
  id uuid primary key default gen_random_uuid(),
  text text not null check (char_length(btrim(text)) between 1 and 200),
  bis date,
  angelegt_am timestamptz not null default now()
);
alter table zettel.briefkasten enable row level security; -- ohne Richtlinie: für alle zu
revoke all on zettel.briefkasten from public, anon, authenticated, service_role;
comment on table zettel.briefkasten is 'Tageszettel: neue Aufgaben, bis die App sie beim nächsten Öffnen abholt. Danach werden sie gelöscht.';

-- So legt Claude etwas hinein:  select zettel.aufgabe('Reifen wechseln', '2027-04-10');
create function zettel.aufgabe(text text, bis date default null) returns text
language sql security invoker set search_path = '' as $$
  insert into zettel.briefkasten (text, bis) values (btrim($1), $2)
  returning 'Im Briefkasten: ' || briefkasten.text || coalesce(', bis ' || to_char(briefkasten.bis, 'DD.MM.YYYY'), '')
$$;
revoke all on function zettel.aufgabe(text, date) from public, anon, authenticated, service_role;

-- 21 Uhr in Deutschland ist 19 Uhr (Sommer) oder 20 Uhr (Winter) Weltzeit. Der Zeitplan für den Morgen bleibt, wie er ist.
select cron.schedule('zettel-wecken-sonntag', '0,5,10 19,20 * * 0', $$
  select net.http_post(
    url := 'https://riykqydzhrdgkweesrze.supabase.co/functions/v1/zettel-wecker',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-wecker', (select decrypted_secret from vault.decrypted_secrets where name = 'zettel_wecker')),
    body := '{"aktion":"wecken"}'::jsonb,
    timeout_milliseconds := 20000)
  where extract(hour from now() at time zone 'Europe/Berlin') = 21
    and exists (select 1 from zettel.geraet where endpoint is not null)
$$);
