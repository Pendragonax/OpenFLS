---
name: frontend-v2-review
description: Prüft die laufende Session auf wesentliche Frontend-v2-Entscheidungen und Erkenntnisse (UI/UX, Muster, Technik, Tests), schlägt sie zur Freigabe vor und überträgt zugestimmte Punkte in docs/frontend-ux.md, docs/frontend-v2-plan.md und docs/frontend.md. Nach Arbeit in frontend-v2/ oder bei "Entscheidungen festhalten" verwenden.
---

# Frontend-v2-Review

Ziel: Wissen aus dieser Session geht nicht verloren und widerspricht nicht der Doku.

## Ablauf
1. **Lesen:** `docs/frontend-ux.md` (Leitlinien), `docs/frontend.md` (Technik, Entscheidungen,
   offene Punkte) und `git diff`/`git status` für `frontend-v2/` und `docs/`.
2. **Session prüfen:** Was wurde entschieden, korrigiert oder gelernt? Beispiele: neues UI-Muster, vom Nutzer
   abgelehnte Lösung, Farb-/Layout-Regel, Bibliotheks- oder Strukturentscheidung, Test-Stolperstein,
   Backend-Erkenntnis (Rechte, Fehler, Datenmodell), neu gebaute wiederverwendbare Bausteine,
   Fortschritt einer Seite, zurückgestellte Punkte.
3. **Abgleichen:** Gegen die Doku prüfen. Jeder Punkt ist **neu**, **Ergänzung**, **Korrektur** (Doku
   widerspricht der Umsetzung oder Nutzerentscheidung) oder **bereits enthalten** (weglassen).
4. **Vorschlagen:** Nur Wesentliches, nummerierte Liste, je Punkt: Art (neu/Ergänzung/Korrektur), Kernaussage
   in einem Satz, Zieldatei und Abschnitt. Keine Trivialitäten, keine Code-Details, die der Code selbst zeigt.
   Danach auf Zustimmung warten (Auswahl per Nummer; „alle“ möglich). Nichts schreiben ohne Zustimmung.
5. **Übertragen:** Nur zugestimmte Punkte. Zielort:
   - UI/UX-Regel, Muster, Optik, Zugänglichkeit → `docs/frontend-ux.md`
   - Entscheidung, Erkenntnis, offener Punkt (Abschnitte „Entscheidungen“, „Offene Punkte“), Technik, Struktur,
     Befehle, API/Fehlerbehandlung → `docs/frontend.md`
   Bestehende Einträge **korrigieren statt duplizieren**; veraltete Hinweise entfernen; Stil knapp, Deutsch,
   Bestehendes nicht umformulieren. Erledigte „Offene Ideen“ streichen.
6. **Abschluss:** Eine Zeile mit geänderten Dateien. Nicht committen.

## Regeln
- Entscheidungen des Nutzers haben Vorrang vor Vorschlägen des Agenten.
- Unverifizierte Annahmen als solche kennzeichnen („vermutlich, zu klären“).
- `CLAUDE.md` nur ändern, wenn eine neue Doku-Datei hinzukommt, die jede Session laden soll.
