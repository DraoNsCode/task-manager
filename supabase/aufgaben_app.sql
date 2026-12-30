-- Datenbank der Aufgaben-App. Läuft einmal als Migration „aufgaben_app“ im Schema „zettel“, das schon der Vorgängerin gehörte.
-- Das Schema wird von der Daten-Schnittstelle nicht ausgeliefert. Alles hier ist für alle Rollen zu, nur die Edge Function „aufgaben“ kommt heran.

-- Jede Zeile ist eine Aufgabe, ein Vorhaben oder der Merker der letzten Planung. „z“ ist die Zeit der letzten Änderung in ms, die neuere gewinnt.
-- „stand“ zählt über alle Einträge hoch. Ein Gerät fragt immer nach allem, was über seinem letzten Stand liegt.
create sequence zettel.stand;
create table zettel.eintrag (
  id uuid primary key,
  daten jsonb not null check (jsonb_typeof(daten) = 'object'),
  z bigint not null,
  stand bigint not null default nextval('zettel.stand')
);
create index eintrag_stand on zettel.eintrag (stand);

-- Das Tagebuch: jede Handlung eine Zeile, nichts wird überschrieben. Daraus lässt sich jeder frühere Stand wieder zusammensetzen.
create table zettel.tagebuch (
  id uuid primary key,
  zeit timestamptz not null,
  empfangen timestamptz not null default now(),
  geraet integer,
  besuch uuid,
  fassung text,
  bildschirm text,
  art text not null,
  eintrag uuid,
  daten jsonb not null default '{}'
);
create index tagebuch_zeit on zettel.tagebuch (zeit);

create table zettel.zugang (
  id integer primary key generated always as identity,
  schluessel_hash text not null unique,
  endpoint text, p256dh text, auth text, ziel text, -- wohin die Mitteilung am Sonntag geht, leer heißt aus
  gemeldet_am date,
  angelegt timestamptz not null default now(),
  zuletzt timestamptz
);
create table zettel.code (hash text primary key, bis timestamptz not null);

alter table zettel.eintrag enable row level security; -- ohne Richtlinie: für alle zu
alter table zettel.tagebuch enable row level security;
alter table zettel.zugang enable row level security;
alter table zettel.code enable row level security;
revoke all on zettel.eintrag, zettel.tagebuch, zettel.zugang, zettel.code from public, anon, authenticated, service_role;
revoke all on sequence zettel.stand from public, anon, authenticated, service_role;

-- Das Gerät der Vorgängerin bleibt verbunden, ein neuer Code ist nicht nötig.
insert into zettel.zugang (schluessel_hash, endpoint, p256dh, auth, ziel)
select schluessel_hash, endpoint, p256dh, auth, ziel from zettel.geraet where schluessel_hash is not null;

-- Nimmt Änderungen eines Geräts an und gibt zurück, was es noch nicht kennt. Alles in einem Zug, immer nur einer zur gleichen Zeit.
create function zettel.abgleich(p_zugang integer, p_seit bigint, p_eintraege jsonb, p_zeilen jsonb) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  hoechster bigint;
  neue jsonb;
  bis bigint;
begin
  perform pg_advisory_xact_lock(hashtext('zettel.eintrag'));
  select coalesce(max(e.stand), 0) into hoechster from zettel.eintrag e;
  if hoechster < p_seit then -- hier fehlt etwas, das Gerät schickt danach alles neu
    return jsonb_build_object('stand', hoechster, 'bis', hoechster, 'eintraege', '[]'::jsonb);
  end if;

  insert into zettel.eintrag as da (id, daten, z)
  select distinct on (x.id) x.id, x.daten - 'id', x.z from jsonb_to_recordset(p_eintraege) as x(id uuid, daten jsonb, z bigint)
  where x.id is not null and jsonb_typeof(x.daten) = 'object' and x.z is not null order by x.id, x.z desc
  on conflict (id) do update set daten = excluded.daten, z = excluded.z, stand = nextval('zettel.stand') where excluded.z > da.z;

  insert into zettel.tagebuch (id, zeit, geraet, besuch, fassung, bildschirm, art, eintrag, daten)
  select x.id, x.zeit, p_zugang, x.besuch, x.fassung, x.bildschirm, x.art, x.eintrag, coalesce(x.daten, '{}')
  from jsonb_to_recordset(p_zeilen) as x(id uuid, zeit timestamptz, besuch uuid, fassung text, bildschirm text, art text, eintrag uuid, daten jsonb)
  where x.id is not null and x.zeit is not null and x.art is not null
  on conflict (id) do nothing;

  update zettel.zugang set zuletzt = now() where id = p_zugang;

  select coalesce(max(e.stand), 0) into hoechster from zettel.eintrag e;
  select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'daten', t.daten, 'z', t.z) order by t.stand), '[]'), coalesce(max(t.stand), p_seit)
  into neue, bis from (select * from zettel.eintrag e where e.stand > p_seit order by e.stand limit 500) t;
  return jsonb_build_object('stand', hoechster, 'bis', bis, 'eintraege', neue);
end $$;

-- Ein Code zum Verbinden eines Geräts, 15 Minuten gültig und nur einmal. Ohne leicht verwechselbare Zeichen.
create function zettel.neuer_code() returns text
language plpgsql security invoker set search_path = '' as $$
declare
  zeichen constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  zufall bytea := extensions.gen_random_bytes(8);
  code text := '';
begin
  for i in 0..7 loop code := code || substr(zeichen, 1 + get_byte(zufall, i) % 32, 1); end loop;
  delete from zettel.code where bis < now();
  insert into zettel.code (hash, bis) values (encode(extensions.digest(code, 'sha256'), 'hex'), now() + interval '15 minutes');
  return substr(code, 1, 4) || '-' || substr(code, 5);
end $$;

-- So trägt Claude auf ausdrücklichen Wunsch ein:
--   select zettel.trage_ein('Reifen wechseln', vorhaben => 'Auto', frist => '2027-04-10');
-- Gibt es das Vorhaben noch nicht, entsteht es.
create function zettel.trage_ein(text text, vorhaben text default null, frist date default null, schnell boolean default false, notiz text default '', woche boolean default false)
returns text language plpgsql security invoker set search_path = '' as $$
declare
  jetzt timestamptz := clock_timestamp();
  ms bigint := floor(extract(epoch from jetzt) * 1000);
  iso text := to_char(jetzt at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
  v uuid;
  a uuid := gen_random_uuid();
  neu jsonb;
begin
  if btrim(coalesce($1, '')) = '' then raise exception 'Der Text fehlt.'; end if;
  perform pg_advisory_xact_lock(hashtext('zettel.eintrag'));
  if btrim(coalesce($2, '')) <> '' then
    select e.id into v from zettel.eintrag e
    where e.daten->>'art' = 'vorhaben' and e.daten->>'weg' is null and lower(e.daten->>'name') = lower(btrim($2)) order by e.stand limit 1;
    if v is null then
      v := gen_random_uuid();
      neu := jsonb_build_object('art', 'vorhaben', 'name', btrim($2), 'angelegt', iso, 'weg', null, 'farbe',
        (select f from generate_series(0, 7) f left join zettel.eintrag e on e.daten->>'art' = 'vorhaben' and e.daten->>'weg' is null and (e.daten->>'farbe')::int = f group by f order by count(e.id), f limit 1));
      insert into zettel.eintrag (id, daten, z) values (v, neu, ms);
      insert into zettel.tagebuch (id, zeit, art, eintrag, daten) values (gen_random_uuid(), jetzt, 'angelegt', v, jsonb_build_object('was', 'vorhaben', 'wo', 'claude', 'vorher', null, 'nachher', neu));
    end if;
  end if;
  neu := jsonb_build_object('art', 'aufgabe', 'text', btrim($1), 'vorhaben', v, 'frist', $3, 'schnell', coalesce($4, false), 'notiz', coalesce($5, ''),
    'woche', coalesce($6, false), 'erledigt', null, 'weg', null, 'angelegt', iso, 'quelle', 'claude');
  insert into zettel.eintrag (id, daten, z) values (a, neu, ms);
  insert into zettel.tagebuch (id, zeit, art, eintrag, daten) values (gen_random_uuid(), jetzt, 'angelegt', a, jsonb_build_object('was', 'aufgabe', 'wo', 'claude', 'vorher', null, 'nachher', neu));
  return 'Eingetragen: ' || btrim($1);
end $$;

revoke all on function zettel.abgleich(integer, bigint, jsonb, jsonb), zettel.neuer_code(), zettel.trage_ein(text, text, date, boolean, text, boolean) from public, anon, authenticated, service_role;

comment on table zettel.eintrag is 'Aufgaben-App: Aufgaben und Vorhaben. Nur lesen, wenn der Besitzer es verlangt.';
comment on table zettel.tagebuch is 'Aufgaben-App: Nutzungsdaten und alle Änderungen. Nur lesen, wenn der Besitzer es verlangt.';
