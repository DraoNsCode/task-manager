-- Umstellung auf die neue App, läuft einmal als Migration „aufgaben_app_umstellung“, sobald sie veröffentlicht ist.
-- Danach gibt es nur noch eine Mitteilung: sonntags um 21 Uhr.
select cron.unschedule('zettel-wecken');
select cron.unschedule('zettel-wecken-sonntag');
select zettel.trage_ein(b.text, frist => b.bis) from zettel.briefkasten b; -- was die alte App nicht mehr abgeholt hat
drop function zettel.aufgabe(text, date); -- legte in den Briefkasten der alten App, den niemand mehr leert

-- 21 Uhr in Deutschland ist 19 Uhr (Sommer) oder 20 Uhr (Winter) Weltzeit. Um 21:05 und 21:10 nur, falls es um 21:00 nicht geklappt hat.
select cron.schedule('aufgaben-sonntag', '0,5,10 19,20 * * 0', $$
  select net.http_post(
    url := 'https://riykqydzhrdgkweesrze.supabase.co/functions/v1/aufgaben',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-wecker', (select decrypted_secret from vault.decrypted_secrets where name = 'zettel_wecker')),
    body := '{"aktion":"wecken"}'::jsonb,
    timeout_milliseconds := 20000)
  where extract(hour from now() at time zone 'Europe/Berlin') = 21
    and exists (select 1 from zettel.zugang where endpoint is not null)
$$);
