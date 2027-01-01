# Aufgaben

Eine Web-App für die Aufgaben einer Person. Sie läuft unter https://draonscode.github.io/task-manager/ und als Symbol auf dem Startbildschirm des iPhones, auch ohne Netz.

Die Aufgaben gibt die Person laufend an Claude ab. Claude trägt sie ein, ordnet sie und entwickelt die Ansicht weiter. Deshalb besteht die App aus zwei Teilen:

- **Hülle** (dieses Repository): speichern, eintragen, abhaken, sichern. Sie ändert sich selten.
- **Board**: die Ansicht der Aufgaben. Ihr Code liegt in der privaten Datenbank, nicht hier, und kann sich jederzeit ändern, ohne dass die App neu veröffentlicht wird.

In diesem öffentlichen Repository liegen keine Aufgaben, keine Namen, kein Board und keine geheimen Schlüssel.

## Wie das Board läuft

Die App zeigt das Board in einem abgeschotteten Rahmen: kein Netz, kein Speicher, kein Zugriff auf die App. Es bekommt die Aufgaben als Daten und meldet zurück, was angetippt wurde.

- Scheitert ein neues Board oder wird es nicht fertig, zeigt die App das vorige. Gibt es keines, zeigt sie eine einfache Liste.
- Fehlt auf dem Board eine offene Aufgabe, steht sie darunter unter „Noch nicht auf dem Board“.

Was der Code eines Boards bekommt, steht am Anfang von `app/rahmen.js`. `npm run schau -- <Ordner> <Ordner für Bilder>` zeichnet ein Board aus `code.js`, `stil.css`, `plan.json` und `lage.json` in drei Größen und zwei Browsern und meldet, was abgeschnitten ist oder fehlt.

## Aufbau

Kein Build-Schritt. Was hier liegt, wird genau so ausgeliefert.

| Datei | Aufgabe |
| --- | --- |
| `app/app.js` | Start, Reihenfolge der Bildschirme |
| `app/board.js`, `rahmen.js`, `rahmen.css` | das Board: außen die App, innen der abgeschottete Rahmen |
| `app/liste.js` | die einfache Liste und „Noch nicht auf dem Board“ |
| `app/eintragen.js`, `aufgabe.js`, `mehr.js` | die übrigen Bildschirme |
| `app/regeln.js`, `tage.js` | Regeln für Aufgaben, Fristen und Lesestoff, ohne Oberfläche und Speicher |
| `app/vorrat.js`, `speicher.js` | alle Einträge, auf dem Gerät gespeichert (IndexedDB) |
| `app/abgleich.js` | Sicherung und Abgleich mit der Datenbank |
| `app/tagebuch.js` | Nutzungsdaten: jede Handlung eine Zeile |
| `sw.js` | Start ohne Netz, neue Fassungen |
| `supabase/` | Datenbank und Server-Funktion, als eigener Bereich in einem bestehenden Projekt. Zuerst `aufgaben_app.sql`, dann `board.sql` |

## Ändern

```
npm test          Regeln, Server-Logik, Dateien
npm run fassung   trägt den Fingerabdruck ein, nach jeder Änderung an der App nötig
npm run klick     bedient die App in echten Browsern (braucht playwright-core, siehe pruefung/buehne.mjs)
npm run schau     zeichnet ein Board, siehe oben
```

**Wiederherstellen:** Auf einem neuen Gerät unter „Mehr“, „Sicherung“ einen Code eingeben, dann kommt alles aus der Datenbank. Den Code zeigt ein verbundenes Gerät, sonst `select zettel.neuer_code();`. Einen früheren Stand setzt `ausTagebuch` in `app/regeln.js` aus dem Tagebuch zusammen.

Schrift: Figtree, SIL Open Font License, siehe `fonts/OFL-figtree.txt`.
