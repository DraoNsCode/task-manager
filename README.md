# Tageszettel

Eine kleine App fürs iPhone: jeden Tag ein kurzer Zettel mit Großem und Kleinem statt einer langen Liste.

Sie ist für eine Person gemacht. Alle Aufgaben liegen nur auf dem Gerät. In diesem Repo steht nur der Code. Aufgaben, Namen und geheime Schlüssel gehören nicht hinein, auch nicht als Beispiel.

## Stand

**Stufe 1 (29.12.2026): Die Mitteilung kommt an.** Einrichten mit einmaligem Code, Mitteilung jeden Morgen um 9 Uhr deutscher Zeit, Frage nach der Zeit, Übersicht der geschickten Mitteilungen. Der Zettel selbst folgt in Stufe 2.

Die App: https://draonscode.github.io/task-manager/

Nach einem Push dauert es ein bis zwei Minuten, bis GitHub sie ausliefert. Die Adresse vorher nicht abfragen: Ein „nicht gefunden“ bleibt sonst im Zwischenspeicher hängen.

## Aufbau

- `index.html`, `css/`, `js/`, `sw.js`: die App, ohne Build-Schritt, veröffentlicht über GitHub Pages
- `supabase/functions/zettel-wecker/`: der Wecker. Er kennt die Adresse des Geräts für Mitteilungen, aber keine Aufgaben.
- `supabase/zettel_wecker.sql`: eigenes Schema `zettel` und Zeitplan `zettel-wecken`
- `pruefung/`: Prüfungen

## Prüfen

`npm test` (ohne Installation). Nach jeder Änderung an der App vorher `npm run fassung`, sonst bemerkt das iPhone die neue Fassung nicht.

## Neuer Code zum Einrichten

Ein Code gilt einmal und 14 Tage. Im SQL-Editor von Supabase, mit einem selbst gewählten Code aus acht Großbuchstaben und Ziffern:

```sql
insert into zettel.geraet (id, code_hash, code_bis)
values (1, translate(encode(extensions.digest('DEINCODE', 'sha256'), 'base64'), '+/=', '-_'), now() + interval '14 days')
on conflict (id) do update set code_hash = excluded.code_hash, code_bis = excluded.code_bis;
```

## Wecker ganz entfernen

```sql
select cron.unschedule('zettel-wecken');
drop schema zettel cascade;
delete from vault.secrets where name in ('zettel_wecker', 'zettel_vapid');
```

Danach die Funktion `zettel-wecker` im Dashboard löschen.

## Schriften

Bricolage Grotesque und Figtree, beide unter der SIL Open Font License (`fonts/OFL-*.txt`).
