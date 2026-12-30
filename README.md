# Aufgaben

Eine Web-App für die Aufgaben und Vorhaben einer Person. Sie läuft unter https://draonscode.github.io/task-manager/ und als Symbol auf dem Startbildschirm des iPhones, auch ohne Netz.

- **Überblick:** oben, was für diese Woche ausgewählt ist und welche Frist naht, darunter alles andere Offene nach Vorhaben.
- **Eintragen:** Pflicht ist allein der Text. Vorhaben, Frist und „geht schnell“ sind freiwillig.
- **Planen:** alles Offene einmal durchsehen und für die Woche antippen. Sonntags um 21 Uhr kommt dazu eine Mitteilung, abschaltbar.
- **Sicherung:** Das Gerät hat immer den vollen Stand, eine zweite Kopie liegt in einer Datenbank bei Supabase. In diesem öffentlichen Repository liegen keine Aufgaben, keine Namen und keine geheimen Schlüssel.

## Aufbau

Kein Build-Schritt. Was hier liegt, wird genau so ausgeliefert.

| Datei | Aufgabe |
| --- | --- |
| `app/regeln.js`, `app/tage.js` | was wo steht, ohne Oberfläche und Speicher |
| `app/vorrat.js`, `app/speicher.js` | alle Einträge, auf dem Gerät gespeichert (IndexedDB) |
| `app/tagebuch.js` | Nutzungsdaten: jede Handlung eine Zeile, damit sich die App später verbessern lässt |
| `app/abgleich.js` | Sicherung und Abgleich mit der Datenbank |
| `app/uebersicht.js`, `eintragen.js`, `aufgabe.js`, `planen.js`, `mehr.js` | die Bildschirme |
| `app/mitteilung.js`, `sw.js` | Mitteilung am Sonntag, Start ohne Netz |
| `supabase/` | Datenbank und Server-Funktion, als eigener Bereich in einem bestehenden Projekt |

## Ändern

```
npm test          Regeln, Server-Logik, Dateien
npm run fassung   trägt den Fingerabdruck ein, nach jeder Änderung an der App nötig
npm run klick     bedient die App in echten Browsern (braucht playwright-core, siehe pruefung/klick.mjs)
```

**Wiederherstellen:** Auf einem neuen Gerät unter „Mehr“, „Sicherung“ einen Code eingeben, dann kommt alles aus der Datenbank. Den Code zeigt ein verbundenes Gerät, sonst `select zettel.neuer_code();`. Einen früheren Stand setzt `ausTagebuch` in `app/regeln.js` aus dem Tagebuch zusammen.

Schrift: Figtree, SIL Open Font License, siehe `fonts/OFL-figtree.txt`.
