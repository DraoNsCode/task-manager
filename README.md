# Tageszettel

Eine kleine App fürs iPhone: jeden Tag ein kurzer Zettel mit Großem und Kleinem statt einer langen Liste.

Sie ist für eine Person gemacht. Alle Aufgaben liegen nur auf dem Gerät. In diesem Repo steht nur der Code. Aufgaben, Namen und geheime Schlüssel gehören nicht hinein, auch nicht als Beispiel.

## Stand

**Stufe 1 (29.12.2026): Die Mitteilung kommt an.** Einrichten mit einmaligem Code, Mitteilung jeden Morgen um 9 Uhr deutscher Zeit, Frage nach der Zeit, Übersicht der geschickten Mitteilungen.

**Stufe 2 (29.12.2026): Der Zettel im Alltag.** Aufgaben reinwerfen, mehrere auf einmal einfügen, einsortieren, Zettel abhaken und tauschen, Schritte für Großes, Feierabend, alle Aufgaben, Sicherung.

**Stufe 3 (29.12.2026): Die Woche und alles Übrige.** Sonntags um 21 Uhr eine zweite Mitteilung, dann Neues einsortieren, Altes klären, Großes aussuchen, erste Schritte, sichern. Dazu wiederkehrende Aufgaben, Pausen, ein Rückblick und der Briefkasten für Aufgaben von Claude.

Die App: https://draonscode.github.io/task-manager/

Nach einem Push dauert es ein bis zwei Minuten, bis GitHub sie ausliefert. Die Adresse vorher nicht abfragen: Ein „nicht gefunden“ bleibt sonst im Zwischenspeicher hängen.

## Aufbau

- `index.html`, `css/`, `js/`, `sw.js`: die App, ohne Build-Schritt, veröffentlicht über GitHub Pages
  - `js/regeln.js`: was auf den Zettel kommt. Oben stehen die Stellschrauben, zum Beispiel wie viel „Normal“ ist.
  - `js/zettel.js`, `js/woche.js`, `js/aufgaben.js`, `js/einrichten.js`: die Bildschirme
  - `js/post.js`: holt Aufgaben aus dem Briefkasten
  - `js/vorrat.js`, `js/speicher.js`, `js/sicherung.js`: Speichern auf dem Gerät und Sicherung als Datei
- `supabase/functions/zettel-wecker/`: Wecker und Briefkasten. Er kennt die Adresse des Geräts für Mitteilungen und Aufgaben aus dem Briefkasten, bis die App sie abgeholt hat. Sonst keine.
- `supabase/zettel_wecker.sql`: eigenes Schema `zettel` und Zeitplan für 9 Uhr
- `supabase/zettel_sonntag_und_briefkasten.sql`: Zeitplan für sonntags 21 Uhr und der Briefkasten
- `pruefung/`: Prüfungen

## Prüfen

`npm test` (ohne Installation). Nach jeder Änderung an der App vorher `npm run fassung`, sonst bemerkt das iPhone die neue Fassung nicht.

`npm run klick` bedient die App in Chromium und WebKit und spielt mehrere Tage durch. Dafür braucht es `playwright-core`. Liegt es in einem anderen Ordner, gibt `PLAYWRIGHT=<Ordner>` ihn an. Mit `-- <Ordner>` entstehen Bilder aller Bildschirme, dahinter lassen sich einzelne Abläufe nennen.

## Aufgabe in den Briefkasten legen

So trägt Claude über die Supabase-Verbindung etwas ein, höchstens 200 Zeichen, der Termin ist freiwillig:

```sql
select zettel.aufgabe('Was zu tun ist');
select zettel.aufgabe('Was zu tun ist', '2027-04-10');
```

Beim nächsten Öffnen holt die App alles ab, fragt „klein oder groß?“ und leert den Briefkasten. Bis dahin steht die Aufgabe in Supabase, lesbar für alle, die Zugang zum Projekt selbst haben.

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
select cron.unschedule('zettel-wecken-sonntag');
drop schema zettel cascade;
delete from vault.secrets where name in ('zettel_wecker', 'zettel_vapid');
```

Danach die Funktion `zettel-wecker` im Dashboard löschen.

## Schriften

Bricolage Grotesque und Figtree, beide unter der SIL Open Font License (`fonts/OFL-*.txt`).
