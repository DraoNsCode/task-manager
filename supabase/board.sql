-- Zweite Migration „aufgaben_board“: Claude nimmt Aufgaben an, ordnet sie und schreibt das Board, auf dem sie zu sehen sind.
-- Das Board ist ein Eintrag wie jeder andere (art = 'board') und kommt deshalb mit dem normalen Abgleich aufs Gerät.
-- Aufbau: code und stil zeichnen die Ansicht, plan sagt, welche Aufgabe wohin gehört. Umordnen ändert nur den Plan, nie eine Aufgabe.
-- „nr“ einer Aufgabe sind die ersten acht Zeichen ihrer Kennung.

create table zettel.board (
  nr integer primary key,
  zeit timestamptz not null default now(),
  name text not null,
  warum text not null default '',
  code text not null,
  stil text not null default '',
  plan jsonb not null default '{}' check (jsonb_typeof(plan) = 'object')
);
alter table zettel.board enable row level security; -- ohne Richtlinie: für alle zu
revoke all on zettel.board from public, anon, authenticated, service_role;
comment on table zettel.board is 'Aufgaben-App: jede Fassung des Boards, zum Zurückholen mit zettel.hole_board(nr).';
comment on table zettel.eintrag is 'Aufgaben-App: Aufgaben und das Board. Claude liest sie, wenn der Besitzer etwas abgibt oder ändern lassen will.';

-- Schreibt einen Eintrag samt Tagebuchzeile. Nur für die Funktionen hier unten.
create function zettel.schreibe(p_id uuid, p_neu jsonb) returns void language plpgsql security invoker set search_path = '' as $$
declare
  jetzt timestamptz := clock_timestamp();
  alt jsonb;
  z_alt bigint;
begin
  select e.daten, e.z into alt, z_alt from zettel.eintrag e where e.id = p_id;
  insert into zettel.eintrag as da (id, daten, z) values (p_id, p_neu, greatest(floor(extract(epoch from jetzt) * 1000)::bigint, coalesce(z_alt, 0) + 1))
  on conflict (id) do update set daten = excluded.daten, z = excluded.z, stand = nextval('zettel.stand');
  -- Der Code des Boards steht schon in zettel.board, im Tagebuch wäre er nur doppelt.
  insert into zettel.tagebuch (id, zeit, art, eintrag, daten) select gen_random_uuid(), jetzt, case when alt is null then 'angelegt' else 'geaendert' end, p_id,
    jsonb_build_object('was', p_neu->>'art', 'wo', 'claude',
      'vorher', case when alt is null then null else (select coalesce(jsonb_object_agg(a.key, a.value), '{}') from jsonb_each(alt) a where a.value is distinct from p_neu->a.key and a.key not in ('code', 'stil')) end,
      'nachher', (select coalesce(jsonb_object_agg(n.key, n.value), '{}') from jsonb_each(p_neu) n where (alt is null or n.value is distinct from alt->n.key) and n.key not in ('code', 'stil')));
end $$;

create function zettel.finde(nr text) returns zettel.eintrag language plpgsql stable security invoker set search_path = '' as $$
declare e zettel.eintrag;
begin
  select * into e from zettel.eintrag x where x.daten->>'art' = 'aufgabe' and left(x.id::text, 8) = lower(btrim($1));
  if not found then raise exception 'Keine Aufgabe mit der Nummer %.', $1; end if;
  return e;
end $$;

-- Lesestoff: {"einheit": "Seite" oder "Kapitel", "von": 1, "bis": 80, "stand": 24}. stand fehlt, solange nichts gelesen ist.
create function zettel.lesen(l jsonb) returns jsonb language plpgsql immutable security invoker set search_path = '' as $$
declare von integer; bis integer;
begin
  if $1 is null or jsonb_typeof($1) = 'null' then return null; end if;
  von := ($1->>'von')::integer; bis := ($1->>'bis')::integer;
  if coalesce($1->>'einheit', '') not in ('Seite', 'Kapitel') or von is null or bis is null or von < 1 or bis < von then
    raise exception 'Lesestoff braucht einheit (Seite oder Kapitel), von und bis: %', $1;
  end if;
  return jsonb_build_object('einheit', $1->>'einheit', 'von', von, 'bis', bis, 'stand', least(bis, greatest(von - 1, coalesce(($1->>'stand')::integer, von - 1))));
end $$;

-- Alles, was Claude zum Ordnen braucht, ohne den Code des Boards. Nutzungsdaten stehen hier nicht.
create function zettel.lage() returns jsonb language sql stable security invoker set search_path = '' as $$
  with b as (select e.daten as d from zettel.eintrag e where e.id = '00000000-0000-4000-8000-000000000003'),
  a as (select left(e.id::text, 8) as nr, e.daten as d from zettel.eintrag e where e.daten->>'art' = 'aufgabe' and e.daten->>'weg' is null)
  select jsonb_build_object(
    'heute', to_char(now() at time zone 'Europe/Berlin', 'YYYY-MM-DD'),
    'wochentag', (array['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'])[extract(isodow from now() at time zone 'Europe/Berlin')::int],
    'board', (select jsonb_build_object('nr', d->'nr', 'name', d->'name', 'plan', d->'plan', 'warum', (select h.warum from zettel.board h where h.nr = (d->>'nr')::int),
      'fehler', (select f.daten->>'text' from zettel.tagebuch f where f.art = 'board_fehler' and f.daten->>'nr' = d->>'nr' and f.zeit > (d->>'angelegt')::timestamptz order by f.zeit desc limit 1)) from b),
    'offen', (select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('nr', nr, 'text', d->'text', 'frist', d->'frist', 'notiz', nullif(d->>'notiz', ''), 'lesen', d->'lesen', 'seit', left(d->>'angelegt', 10))) order by d->>'frist' nulls last, d->>'angelegt'), '[]') from a where d->>'erledigt' is null),
    -- Was keinen Platz hat oder einen, den es nicht gibt. Kommt ein Board ohne platz aus, genügt es, dass die Nummer irgendwo im Plan steht.
    'ohne_platz', (select coalesce(jsonb_agg(nr), '[]') from a, (select coalesce((select d->'plan' from b), '{}') as p) x where d->>'erledigt' is null and not case
      when p ? 'platz' and jsonb_typeof(p->'orte') = 'array' then p->'orte' @> jsonb_build_array(jsonb_build_object('id', p->'platz'->nr))
      when p ? 'platz' then p->'platz' ? nr
      else strpos(p::text, '"' || nr || '"') > 0 end),
    'erledigt_14_tage', (select coalesce(jsonb_agg(jsonb_build_object('nr', nr, 'text', d->'text', 'am', left(d->>'erledigt', 10))), '[]') from a where (d->>'erledigt')::timestamptz > now() - interval '14 days'));
$$;

-- Schritt 1 der Abgabe: eintragen und gleich die ganze Lage zurückgeben.
--   select zettel.trage_ein('[{"text": "Reifen wechseln", "frist": "2027-04-10", "notiz": "", "lesen": null}]');
-- Steht dieselbe Aufgabe schon offen da, kommt sie nicht doppelt, aber was neu ist (Frist, Notiz, Lesestoff), kommt dort dazu.
-- So schadet es nicht, den Aufruf zu wiederholen. Gleicher Text mit anderer Frist oder anderen Seiten ist eine eigene Aufgabe.
create function zettel.trage_ein(aufgaben jsonb) returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  a jsonb; t text; da zettel.eintrag; v_neu jsonb; v_id uuid; v_frist date; v_lesen jsonb; v_notiz text;
  eingetragen jsonb := '[]'; schon_da jsonb := '[]';
begin
  if jsonb_typeof($1) is distinct from 'array' or jsonb_array_length($1) = 0 then raise exception 'Erwartet wird eine Liste mit mindestens einer Aufgabe.'; end if;
  perform pg_advisory_xact_lock(hashtext('zettel.eintrag'));
  for a in select * from jsonb_array_elements($1) loop
    t := btrim(regexp_replace(coalesce(a->>'text', ''), '\s+', ' ', 'g'));
    if t = '' then raise exception 'Bei einer Aufgabe fehlt der Text.'; end if;
    v_frist := nullif(a->>'frist', '')::date;
    v_lesen := zettel.lesen(a->'lesen');
    v_notiz := btrim(case when length(t) > 300 then t || E'\n' else '' end || coalesce(a->>'notiz', ''));
    t := left(t, 300);
    select e.* into da from zettel.eintrag e
    where e.daten->>'art' = 'aufgabe' and e.daten->>'weg' is null and e.daten->>'erledigt' is null and lower(e.daten->>'text') = lower(t)
      and (v_frist is null or coalesce((e.daten->>'frist')::date, v_frist) = v_frist)
      and (v_lesen is null or e.daten->>'lesen' is null or (e.daten->'lesen') - 'stand' = v_lesen - 'stand')
    order by (e.daten->>'frist')::date is not distinct from v_frist desc, (e.daten->>'lesen' is null) = (v_lesen is null) desc limit 1;
    if found then
      v_neu := da.daten || case when v_frist is null then '{}' else jsonb_build_object('frist', v_frist) end
        || case when v_lesen is null or da.daten->>'lesen' is not null then '{}' else jsonb_build_object('lesen', v_lesen) end
        || case when v_notiz = '' or strpos(coalesce(da.daten->>'notiz', ''), v_notiz) > 0 then '{}' else jsonb_build_object('notiz', btrim(coalesce(da.daten->>'notiz', '') || E'\n' || v_notiz, E'\n ')) end;
      if v_neu <> da.daten then perform zettel.schreibe(da.id, v_neu); end if;
      schon_da := schon_da || jsonb_build_object('nr', left(da.id::text, 8), 'text', da.daten->'text', 'ergaenzt', v_neu <> da.daten);
      continue;
    end if;
    v_id := gen_random_uuid();
    perform zettel.schreibe(v_id, jsonb_build_object('art', 'aufgabe', 'text', t, 'frist', v_frist, 'notiz', v_notiz, 'lesen', v_lesen,
      'erledigt', null, 'weg', null, 'angelegt', to_char(clock_timestamp() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'), 'quelle', 'claude'));
    eingetragen := eingetragen || jsonb_build_object('nr', left(v_id::text, 8), 'text', t);
  end loop;
  return jsonb_build_object('eingetragen', eingetragen, 'schon_da', schon_da) || zettel.lage();
end $$;

-- Den Inhalt einer Aufgabe ändern: text, frist, notiz (ersetzt die alte), notiz_dazu (kommt dahinter), lesen, erledigt (true oder false).
-- Was nicht genannt ist, bleibt, auch innerhalb von lesen: {"lesen": {"stand": 120}}.
create function zettel.aendere(nr text, felder jsonb) returns jsonb language plpgsql security invoker set search_path = '' as $$
declare e zettel.eintrag; neu jsonb; k text;
begin
  perform pg_advisory_xact_lock(hashtext('zettel.eintrag'));
  e := zettel.finde($1);
  neu := e.daten;
  for k in select jsonb_object_keys($2) loop
    neu := neu || case k
      when 'text' then jsonb_build_object(k, left(btrim(regexp_replace($2->>k, '\s+', ' ', 'g')), 300))
      when 'frist' then jsonb_build_object(k, nullif($2->>k, '')::date)
      when 'notiz' then jsonb_build_object(k, coalesce($2->>k, ''))
      when 'notiz_dazu' then jsonb_build_object('notiz', btrim(coalesce(neu->>'notiz', '') || E'\n' || coalesce($2->>k, ''), E'\n '))
      when 'lesen' then jsonb_build_object(k, zettel.lesen(case when jsonb_typeof($2->k) = 'object' and jsonb_typeof(neu->k) = 'object' then (neu->k) || ($2->k) else $2->k end))
      when 'erledigt' then jsonb_build_object(k, case when ($2->>k)::boolean then coalesce(neu->>'erledigt', to_char(clock_timestamp() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')) end)
    end;
    if neu is null then raise exception 'Das Feld % gibt es nicht. Löschen geht nur mit zettel.loesche, nach Rückfrage.', k; end if;
  end loop;
  if coalesce(neu->>'text', '') = '' then raise exception 'Der Text darf nicht leer sein.'; end if;
  if neu <> e.daten then perform zettel.schreibe(e.id, neu); end if;
  return neu - 'art' - 'quelle';
end $$;

-- Nur nach ausdrücklicher Zustimmung des Besitzers. In der App bleibt die Aufgabe unter „Erledigt und gelöscht“ und lässt sich zurückholen.
create function zettel.loesche(nr text) returns text language plpgsql security invoker set search_path = '' as $$
declare e zettel.eintrag;
begin
  perform pg_advisory_xact_lock(hashtext('zettel.eintrag'));
  e := zettel.finde($1);
  perform zettel.schreibe(e.id, e.daten || jsonb_build_object('weg', to_char(clock_timestamp() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')));
  return 'Gelöscht: ' || (e.daten->>'text');
end $$;

-- Umordnen. Übergeben wird nur, was sich ändert: {"platz": {"1a2b3c4d": "bad"}}. null nimmt etwas heraus. Listen wie orte gelten immer ganz.
-- Damit dabei nicht versehentlich ein Ort verschwindet, bricht es ab, solange noch etwas auf ihn zeigt. „vorher“ ist der Teil des Plans vor der Änderung.
-- Dabei fallen Nummern weg, deren Aufgabe seit über 14 Tagen erledigt oder gelöscht ist.
create function zettel.ordne(aenderung jsonb) returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  board constant uuid := '00000000-0000-4000-8000-000000000003';
  d jsonb; neu jsonb; k text; w jsonb; weg text;
begin
  if jsonb_typeof($1) is distinct from 'object' then raise exception 'Erwartet wird ein Objekt.'; end if;
  perform pg_advisory_xact_lock(hashtext('zettel.eintrag'));
  select e.daten into d from zettel.eintrag e where e.id = board;
  if d is null then raise exception 'Es gibt noch kein Board.'; end if;
  neu := d->'plan';
  for k, w in select * from jsonb_each($1) loop
    neu := case when jsonb_typeof(w) = 'null' then neu - k
      when jsonb_typeof(w) = 'object' and jsonb_typeof(neu->k) = 'object' then neu || jsonb_build_object(k,
        (select coalesce(jsonb_object_agg(x.key, x.value), '{}') from jsonb_each((neu->k) || w) x where jsonb_typeof(x.value) <> 'null'))
      else neu || jsonb_build_object(k, w) end;
  end loop;
  select coalesce(jsonb_object_agg(p.key, case when jsonb_typeof(p.value) <> 'object' then p.value else
    (select coalesce(jsonb_object_agg(x.key, x.value), '{}') from jsonb_each(p.value) x where x.key !~ '^[0-9a-f]{8}$' or exists
      (select 1 from zettel.eintrag e where left(e.id::text, 8) = x.key and coalesce((e.daten->>'weg')::timestamptz, (e.daten->>'erledigt')::timestamptz, now()) > now() - interval '14 days')) end), '{}')
  into neu from jsonb_each(neu) p;
  select string_agg(distinct o->>'id', ', ') into weg
  from jsonb_each(d->'plan') l, jsonb_array_elements(case when jsonb_typeof(l.value) = 'array' then l.value else '[]' end) o
  where jsonb_typeof(o) = 'object' and o ? 'id' and not coalesce(case when jsonb_typeof(neu->l.key) = 'array' then neu->l.key end, '[]') @> jsonb_build_array(jsonb_build_object('id', o->'id'))
    and exists (select 1 from jsonb_each(neu) m, jsonb_each(case when jsonb_typeof(m.value) = 'object' then m.value else '{}' end) x where x.value = o->'id');
  if weg is not null then raise exception 'Dabei fiele weg: %. Dort liegen noch Aufgaben. Die Liste immer ganz übergeben oder die Aufgaben vorher umlegen.', weg; end if;
  perform zettel.schreibe(board, d || jsonb_build_object('plan', neu));
  update zettel.board h set plan = neu where h.nr = (d->>'nr')::int;
  return jsonb_build_object('plan', neu, 'ohne_platz', zettel.lage()->'ohne_platz',
    'vorher', (select coalesce(jsonb_object_agg(a.key, d->'plan'->a.key), '{}') from jsonb_each($1) a));
end $$;

-- Ein neues Board. basis ist die Nummer, auf der es aufbaut (beim ersten 0). Hat inzwischen jemand anders eines geschrieben, bricht es ab.
-- Ohne plan bleibt der bisherige. Die App zeigt das vorige Board, falls dieses einen Fehler hat.
create function zettel.neues_board(basis integer, name text, warum text, code text, stil text, plan jsonb default null) returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  board constant uuid := '00000000-0000-4000-8000-000000000003';
  alt jsonb; neu jsonb; n integer;
begin
  perform pg_advisory_xact_lock(hashtext('zettel.eintrag'));
  select e.daten into alt from zettel.eintrag e where e.id = board;
  if coalesce((alt->>'nr')::int, 0) <> $1 then raise exception 'Inzwischen gilt Board %, nicht %. Erst neu lesen.', coalesce(alt->>'nr', '0'), $1; end if;
  if btrim(coalesce($2, '')) = '' or btrim(coalesce($4, '')) = '' then raise exception 'Name und Code dürfen nicht leer sein.'; end if;
  if length($4) + length(coalesce($5, '')) > 200000 then raise exception 'Das Board ist zu groß.'; end if;
  select coalesce(max(h.nr), 0) + 1 into n from zettel.board h;
  neu := jsonb_build_object('art', 'board', 'nr', n, 'name', btrim($2), 'code', $4, 'stil', coalesce($5, ''), 'plan', coalesce($6, alt->'plan', '{}'),
    'angelegt', to_char(clock_timestamp() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'), 'weg', null);
  insert into zettel.board (nr, name, warum, code, stil, plan) values (n, btrim($2), coalesce($3, ''), $4, coalesce($5, ''), neu->'plan');
  perform zettel.schreibe(board, neu);
  return jsonb_build_object('board', n, 'ohne_platz', zettel.lage()->'ohne_platz', 'pruefsumme', md5($4 || coalesce($5, '')));
end $$;

-- Eine kleine Stelle im Board ändern: suche muss in Code und Stil zusammen genau einmal vorkommen.
create function zettel.flicke_board(basis integer, warum text, suche text, ersatz text) returns jsonb language plpgsql security invoker set search_path = '' as $$
declare b zettel.board; treffer integer;
begin
  select * into b from zettel.board h where h.nr = $1;
  if not found or coalesce($3, '') = '' then raise exception 'Board % oder die gesuchte Stelle fehlt.', $1; end if;
  treffer := (length(b.code || b.stil) - length(replace(b.code, $3, '') || replace(b.stil, $3, ''))) / length($3);
  if treffer <> 1 then raise exception 'Die Stelle kommt %-mal vor, nicht genau einmal.', treffer; end if;
  return zettel.neues_board($1, b.name, $2, replace(b.code, $3, coalesce($4, '')), replace(b.stil, $3, coalesce($4, '')));
end $$;

-- Ein früheres Board zurückholen, als neue Fassung mit dem alten Aussehen und dem alten Plan
create function zettel.hole_board(nr integer) returns jsonb language plpgsql security invoker set search_path = '' as $$
declare b zettel.board; jetzt integer;
begin
  select * into b from zettel.board h where h.nr = $1;
  if not found then raise exception 'Board % gibt es nicht.', $1; end if;
  select (e.daten->>'nr')::int into jetzt from zettel.eintrag e where e.id = '00000000-0000-4000-8000-000000000003';
  return zettel.neues_board(coalesce(jetzt, 0), b.name, 'Board ' || b.nr || ' zurückgeholt', b.code, b.stil, b.plan);
end $$;

revoke all on all functions in schema zettel from public, anon, authenticated, service_role;

-- Dritte Migration „aufgaben_altes_eintragen_weg“, erst nachdem die Anleitung für Claude umgestellt war:
drop function zettel.trage_ein(text, text, date, boolean, text, boolean);
