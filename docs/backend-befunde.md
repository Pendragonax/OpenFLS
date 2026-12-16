# Backend-Befunde

Sammelstelle für Auffälligkeiten im Backend, die bei der Arbeit (meist Frontend-v2-Migration) entdeckt, aber
**nicht** im selben Auftrag behoben wurden. Zweck: später gezielt angehen. Nichts hier ist beauftragt, bis Vinzenz
es ausdrücklich freigibt. Backend-Änderungen brauchen `./gradlew clean build` und Abgleich mit Angular und v2
(siehe `AGENTS.md`).

**Pflege:** Neuer Befund = neuer Eintrag mit Datum, Fundstelle, Beobachtung, Risiko, Vorschlag. Erledigte Befunde
nicht löschen, sondern Status auf „erledigt“ setzen (mit Commit/Datum). Status: `offen`, `entschieden: <was>`, `erledigt`.

**Stand (2026-12-13): alle Befunde erledigt oder entschieden (B11, B12 und B13 am 2026-12-13 behoben).** B4 wurde gestrichen (kein Befund mehr, Nummer bleibt frei). B5 ist bewusst so entschieden, B7 Stufe (b) bewusst nicht umgesetzt. Offene Folgearbeit steht in `frontend-v2-roadmap.md` („Was vor den nächsten Wellen zu klären ist“): Löschschutz (c) Archiv für Bereich und Kostenträger, (d) Löschknöpfe in v2.

## Format
`### B<Nr> Titel` · Status · gefunden am · Bereich

---

### B1 Mitarbeitende: Rechte werden beim Speichern nicht entzogen · erledigt (2026-12-11) · 2026-12-09 · employees / permissions
- **Fundstelle:** `EmployeeService.update` → `savePermissions` (`PUT /api/employees/{id}`).
- **Beobachtung:** „Keine Fachkraft“ wird vollständig ersetzt, Rechte (`permissions`) aber nur je **mitgesendetem** Bereich gespeichert; nicht mitgesendete bleiben bestehen. `InstitutionService.update` dagegen löscht nicht mitgesendete (`removeIf`). Gleiche Fachlichkeit, zwei Semantiken.
- **Heute entschärft:** Angular sendet immer alle Bereiche; v2 sendet bisherige Bereiche immer mit, entzogene mit allen Häkchen aus (`frontend-v2/src/features/employees/api.ts`, `useUpdateEmployee`).
- **Risiko:** Ein anderer Client oder Skript, der nur die gewünschten Rechte sendet, entzieht nichts, ohne dass es auffällt (Berechtigungsthema).
- **Vorschlag:** Nicht mitgesendete Rechte löschen wie bei `InstitutionService`, mit Test; danach Workaround in v2 entfernen.
- **Umsetzung:** `EmployeeService.update` entzieht über `PermissionService.deleteByEmployeeIdExceptInstitutionIds` alle nicht mitgesendeten Bereiche. `EmployeeUpdateRequest.permissions` ist Pflichtfeld (`@NotNull`, fehlt es, antwortet das Backend mit 400); `[]` entzieht alles. v2 sendet nur Bereiche mit mindestens einem Häkchen (Workaround entfernt), Angular sendet unverändert alle bisherigen. Bestehende Zeilen ohne Rechte werden beim nächsten Speichern der Person entfernt.

### B2 Mitarbeitende: `inactive` ist nicht setzbar · erledigt (2026-12-11, Deaktivieren entfällt, nur Archivieren; Spalte bleibt) · 2026-12-08 · employees
- **Fundstelle:** `Employee.inactive`; weder `EmployeeCreateRequest` noch `EmployeeUpdateRequest` enthalten es, nichts setzt es.
- **Beobachtung:** Die Angular-Knöpfe „Mitarbeiter aktivieren/deaktivieren“ und die Checkbox „Inaktiv“ beim Anlegen bleiben wirkungslos.
- **Entscheidung Vinzenz:** In v2 entfällt die Funktion, der Fall läuft über das Archiv.
- **Erledigt (2026-12-11):** Deaktivieren gibt es nicht mehr, nur Archivieren (Entscheidung Vinzenz). Aus API (`EmployeeDetailResponse`) und Angular (Checkbox, Knöpfe, DTO, Filter) entfernt. **Die Spalte `employees.inactive` bleibt** (NOT NULL ohne Default, keine Migration gewünscht), das Entity-Feld ist als Altbestand markiert und `CustomUserDetails.isEnabled` sperrt weiter ein Konto mit `true`. Dev-Daten: keine solchen Konten; Produktion nicht geprüft. Spalte und Feld können später per Migration entfallen.

### B3 Mitarbeitende: Benutzername geht an alle Angemeldeten · erledigt (2026-12-11) · 2026-12-09 · employees
- **Fundstelle:** `EmployeeDetailResponse.access` (`GET /api/employees`, `/api/employees/{id}`).
- **Beobachtung:** `access.username` (und Rolle) wird an jeden Angemeldeten geliefert. v2 blendet den Benutzernamen für Nicht-Admins nur in der Anzeige aus (Entscheidung Vinzenz).
- **Vorschlag:** Benutzername nur an Admins (und die eigene Person) ausliefern; wirkt auch auf Angular.
- **Umsetzung:** `EmployeeViewer` (Id, Admin) entscheidet im Service; `EmployeeAccessResponse.username` ist `String?` mit `@JsonInclude(NON_NULL)`, das Feld fehlt im JSON für alle außer Admin und die Person selbst (`GET /api/employees`, `/{id}`, `/api/user`). Schreib-Endpunkte sind Admin-only und liefern es weiter. Frontends unverändert (v2 und Angular behandeln das Feld als optional).

### B5 Hilfeplan-Endpunkte ohne Leserecht-Prüfung · entschieden: bewusst · (aus Plan, Welle C5) · assistance-plans
- **Beobachtung:** `/detail`, `/goal_evaluation` und Vorschau prüfen keine Leserechte; Pläne sind für alle Angemeldeten lesbar.
- **Status:** bewusst so entschieden (siehe `frontend.md`, Entscheidungen); hier nur zur Vollständigkeit, bei Datenschutz-Review erneut prüfen.

### B6 Kontingente: keine Überschneidungsprüfung, Bereichswechsel beim Ändern ungeprüft · erledigt (2026-12-11) · 2026-12-09 · contingents
- **Fundstelle:** `ContingentService.create/update`, `ContingentController.update`.
- **Beobachtung:** (a) Es wird nur „Ende vor Beginn“ geprüft; überlappende Zeiträume derselben Mitarbeiter:in im selben Bereich sind möglich (Auswirkung auf Auslastung/Soll-Berechnung nicht geprüft). (b) `update` prüft das Leitungsrecht nur für den **bisherigen** Bereich (`canModifyContingent`), `institutionId` darf aber geändert werden: Eine Leitung kann ein Kontingent in einen Bereich verschieben, den sie nicht leitet. (c) Wochenstunden (`weeklyServiceHours`) werden nicht auf > 0 oder Obergrenze geprüft.
- **Heute entschärft:** v2 zeigt der Leitung nur eigene Bereiche zur Auswahl (der bisherige bleibt wählbar), prüft Ende nach Beginn und Stunden > 0; Überschneidung wird in v2 nicht gewarnt.
- **Vorschlag:** Rechteprüfung auch für den Ziel-Bereich, Wertebereich der Stunden, fachlich klären ob Überschneidungen erlaubt sind (dann ggf. Warnung statt Sperre).
- **Entscheidung Vinzenz:** Überschneidungen im selben Bereich sind verboten, über mehrere Bereiche erlaubt und addieren sich im Soll. Anlegen und Bearbeiten bleiben an die Leitung des (Ziel-)Bereichs gebunden.
- **Umsetzung:** `ContingentService.create/update` liefern `Overlap` (409, Code `contingent.overlap`; gleiche Person, gleicher Bereich, Grenzen inklusive, Ende offen = unbegrenzt) und `InvalidMinutes` (400; 1 bis 3600 Minuten, Obergrenze Annahme des Agenten). `ContingentController.update` prüft zusätzlich `isLeader` für den Ziel-Bereich. `calculateContingentMinutesForWorkdayBy` summiert alle am Tag gültigen Kontingente (vorher nur das erste). v2: Fehlermeldung für `contingent.overlap`, Obergrenze 60:00 h im Formular. Angular zeigt den Fehler nur allgemein. Vorhandene Überschneidungen im selben Bereich werden nicht bereinigt (Dev-Daten: keine) und zählen jetzt doppelt.

### B7 Drei Zeitformate im Backend, Kontingent ist der gespeicherte Ausreißer · Stufe (a) umgesetzt (2026-12-09, Kontingent in ganzen Minuten, Migration V16), Stufe (b) bewusst nicht (Entscheidung Vinzenz) · 2026-12-09 · contingents, common/time, alle Auswertungen
- **Beobachtung:**
  1. **Ganze Minuten** (`Int`) für alles Gespeicherte außer dem Kontingent: `AssistancePlanHour.weeklyMinutes`, `GoalHour.weeklyMinutes`, `HourCorridor.weeklyMinutesFrom/Till`, `Service.minutes`.
  2. **Dezimalstunden** (`Double`, 20,5 = 20 h 30 min) nur beim Kontingent: `Contingent.weeklyServiceHours` samt `ContingentCreateRequest`, `ContingentUpdateRequest`, `ContingentResponse`; die Berechnung teilt durch 5 (`ContingentCalculationService`, Tagesstunden, `*60/5` für Minuten).
  3. **Zeit-Double** (`Double`, 20,30 = 20 h 30 min, `TimeDoubleService`) für berechnete Auswertungen: Hilfeplan-Vorschau und -Stunden (`AssistancePlanPreviewResponse`, `ApprovedHoursLeftResponse`), Kontingent-Auswertung und Bereichs-Dashboard (`InstitutionContingentRowResponse`, `InstitutionDashboardResponse`), Stundenberichte (`HourReportMonthlySummary*`), Zieleauswertung. Genutzt in: `AssistancePlanHoursLeftService`, `AssistancePlanPreviewService`, `ClientProjectionService`, `ContingentCalculationService`, `ContingentEvaluationService`, `GoalTimeEvaluationService`, `HourReportMonthlySummaryService`, `HourReportService`, `InstitutionDashboardService` (Stand: Suche nach `TimeDoubleService`; Zeit-Double-Felder in weiteren DTOs nicht vollständig geprüft).
- **Risiko:** Derselbe `Double`-Wert bedeutet je nach Feld etwas anderes (Kontingent 20,30 = 20 h 18 min, in der Auswertung 20 h 30 min); der Typ verrät es nicht. Dezimalstunden runden bei Minuten, die nicht glatt aufgehen (20:20 h = 20,333…). Jede Stelle im Frontend muss das Format kennen (v2: `timeDoubleToMinutes` bzw. Minuten ÷ 60).
- **Heute entschärft:** Kontingent ist seit V16 `weeklyMinutes` (`Int`, API `weeklyMinutes`); Dev-Daten hatten keine krummen Werte (1,45 h wurde zu 87 min). v2 wandelt bei Auswertungen Zeit-Double → Minuten; Angular erfasst Stunden im Feld und speichert Minuten.
- **Vorschlag (stufenweise):** (a) Kontingent auf `weeklyMinutes` (`Int`) umstellen: Datenmigration (Stunden × 60, gerundet), Berechnung, DTOs, Angular und v2. (b) API-Felder eindeutig benennen (`…Minutes`) und Auswertungen langfristig in Minuten statt Zeit-Double liefern; Formatierung (h:mm) nur im Frontend. Größere Umstellung, nur auf ausdrücklichen Auftrag, Backend-`clean build` und Frontend-Abgleich nötig.

### B8 Archivierte Mitarbeitende nur in der Oberfläche gesperrt · erledigt (2026-12-11, Punkt 1; Sitzungs-Sperre bewusst nicht) · 2026-12-09 · employees
- **Fundstelle:** `EmployeeService` (Stammdaten ändern, Rolle ändern, Passwort zurücksetzen), `EmployeeController`; Gegenbeispiel `ContingentService` (lehnt Archivierte mit `EmployeeArchived` ab).
- **Beobachtung:** Beim Ändern von Stammdaten, Rechten, „keine Fachkraft“, Rolle und Passwort prüft das Backend nicht, ob die Mitarbeiter:in archiviert ist. Die Sperre gilt nur in v2 (und Angular). Kontingente werden dagegen serverseitig abgelehnt. Nicht geprüft: ob sich Archivierte noch anmelden können.
- **Risiko:** Archivierte lassen sich per API weiter ändern (inkl. Passwort-Reset); uneinheitlich zu Klient:innen und Kontingenten. Fachlich unklar, ob ein archivierter Zugang gesperrt sein muss.
- **Geklärt (2026-12-11):** Archivierte können sich nicht anmelden (`CustomUserDetails.isEnabled`). Bereits ausgestellte JWT bleiben bis zum Ablauf (`SESSION_TIMEOUT`, 10 h) gültig; das nimmt Vinzenz bewusst hin („nicht so gravierend“), kein Filter.
- **Umsetzung:** `update`, `updateRole` und `resetPassword` liefern `Archived`, der Controller antwortet 409 mit Code `employee.archived`; v2 zeigt dafür einen Text. Reaktivieren und Archiv-Verlauf bleiben möglich.
- **Vorschlag (ursprünglich):** Schreibzugriffe auf Archivierte im Service ablehnen (`EmployeeArchived`-Ergebnis, Controller → 409) und klären, ob Anmeldung archivierter Konten verhindert werden soll. Nur auf ausdrücklichen Auftrag; Backend-`clean build`, Frontend-Fehlerbehandlung anpassen.

### B9 Passwortregeln nur im Frontend · erledigt (2026-12-09, Backend prüft `PasswordPolicy`, Code `password.weak`) · 2026-12-09 · authentication
- **Fundstelle:** `ChangePasswordRequest` (`POST /api/authentication/password`): nur `@NotEmpty` und `@Size(min = 6)`; Angular `home.component.ts` (`pwdPattern`).
- **Beobachtung:** Angular verlangt mindestens 9 Zeichen mit Klein-, Großbuchstabe, Zahl und Sonderzeichen (`$@!%*?&`), das Backend nur 6 beliebige Zeichen. Die Regel gilt also nur in der Oberfläche. Startpasswort und Reset umgehen sie ohnehin (siehe B4).
- **Entscheidung Vinzenz:** v2 übernimmt die Angular-Regeln im Formular „Passwort ändern“ (Welle G).
- **Risiko:** Per API (oder anderem Client) lassen sich schwache Passwörter setzen; die Regel ist an zwei Stellen gepflegt und kann auseinanderlaufen.
- **Vorschlag:** Regel im Backend prüfen (Service, eigenes Ergebnis `WeakPassword` → 400 mit stabilem Fehlercode), Frontends zeigen sie nur noch an. Nur auf ausdrücklichen Auftrag; Backend-`clean build`, Angular und v2 anpassen.

### B10 Stunden-Kalender: Abwesenheit mit Leistungen verfälscht Woche und Monat · erledigt (2026-12-09) · 2026-12-09 · contingents / absence
- **Fundstelle:** `ContingentCalendarService.generateContingentCalendarDaysFor` (`absenceDates.remove`), `sumExecutedMinutesFor` (`GET /api/contingents/evaluations/employee/{id}/{end}`).
- **Regel (Vinzenz):** Abwesenheit wiegt schwerer als Leistungen; Leistungen an Abwesenheitstagen zählen nicht (Soll und Geleistet).
- **Beobachtung:** Beim Aufbau der Tage wurde jeder Abwesenheitstag mit Leistungen aus der Abwesenheitsliste entfernt; dieselbe Liste kürzt danach das Soll von Woche und Monat. Solche Tage wurden also nicht vom Soll abgezogen, ihre Leistungen aber zu „Geleistet“ gezählt. „Heute“ rechnete richtig.
- **Risiko:** Falsche Wochen-/Monatswerte in „Meine Stunden“ (v2 Home) und in Angular.
- **Behebung:** Liste wird nicht mehr verändert (Tage nur mit Abwesenheit werden separat ermittelt), „Geleistet“ lässt Abwesenheitstage aus. Der Tageseintrag selbst bleibt unverändert (`absence = true` mit erfassten Minuten, damit die Oberfläche die nicht gezählten Leistungen nennen kann). Test `ContingentCalendarServiceTest`.

### B11 Kontingent-Auswertung je Bereich prüft keine Rechte · erledigt (2026-12-13: `isLeader(institutionId)` im Controller, 403; Tests ergänzt) · 2026-12-11 · contingents
- **Fundstelle:** `ContingentEvaluationController.getByInstitution` und `getCsvByInstitution` (`GET /api/contingents/evaluations/institution/{id}/{year}` und `…/csv`).
- **Beobachtung:** Beide Endpunkte prüfen weder Leitung noch Zugehörigkeit zum Bereich (die `IllegalAccessException`-Zweige werden vom Service nie ausgelöst). Jede angemeldete Person erhält Kontingent, Geleistet, Prozent und Abwesenheitstage aller Mitarbeitenden eines beliebigen Bereichs. Der neue Endpunkt `…/institution/{id}/employee/{employeeId}/{year}` prüft Leitung des Bereichs oder die Person selbst.
- **Risiko:** Personenbezogene Daten (Abwesenheitstage, Leistungsgrad) ohne Rollenprüfung; v2 zeigt die Seite nur Leitung und Admin, das Backend nicht.
- **Vorschlag:** `isLeader(institutionId)` im Controller (403) wie beim neuen Endpunkt; prüfen, ob Angular den Endpunkt auch für Nicht-Leitungen nutzt. Nur auf ausdrücklichen Auftrag; Backend-`clean build`, Controller-Tests.

### B12 Kontingente einer Person ohne Rechteprüfung lesbar · erledigt (2026-12-13: je Person nur selbst oder `canReadEmployee`, je Bereich `isLeader`; Tests ergänzt) · 2026-12-11 · contingents
- **Fundstelle:** `ContingentController.getByEmployeeId` (`GET /api/contingents/employee/{id}`), ebenso `getByInstitutionId` (`…/institution/{id}`).
- **Beobachtung:** Der Endpunkt prüft weder Admin, Leitung noch „es ist die eigene Person“. Jede angemeldete Person kann Beginn, Ende und Wochenstunden aller Kontingente jeder anderen Person lesen. v2 nutzt ihn für „Meine Auslastung“ (eigene Daten) und für die Mitarbeiter:innen-Seite (Leitung/Admin).
- **Risiko:** Arbeitszeitmodelle (Wochenstunden) Dritter ohne Rollenprüfung.
- **Vorschlag:** Zugriff nur für Admin, Leitung eines Bereichs der Person oder die Person selbst; für `…/institution/{id}` Leitung des Bereichs. Prüfen, ob Angular beide Endpunkte für andere Rollen nutzt. Nur auf ausdrücklichen Auftrag; Backend-`clean build`, Controller-Tests.

### B13 Kontingente: Liste aller und Einzelabruf ohne Rechteprüfung · erledigt (2026-12-13) · 2026-12-13 · contingents
- **Fundstelle:** `ContingentController.getAll` und `getById` (`GET /api/contingents`, `GET /api/contingents/{id}`).
- **Beobachtung:** Beide Endpunkte prüften keine Rolle; jede angemeldete Person sah Wochenstunden aller Mitarbeitenden. v2 nutzt sie nicht, Angular ruft `getAll` nur beim Start (Ergebnis wird nicht gelesen).
- **Umsetzung:** `getAll` liefert gefiltert (Admin alle, sonst eigene und die der geleiteten Bereiche, kein 403, damit Angular unverändert bleibt); `getById` antwortet 403, wenn die Person weder Admin noch Leitung des Bereichs noch die betroffene Person ist. Tests ergänzt, `clean build` grün.

### B14 Hessische Feiertage: Allerheiligen enthalten, Fronleichnam fehlt · erledigt (2026-12-16) · 2026-12-16 · common/time (`DateService`)
- **Fundstelle:** `DateService.getHesseHolidays` (genutzt von `isWorkday` und `calculateWorkdaysInHesseBetween`).
- **Beobachtung:** Die Liste enthält Allerheiligen (1. November), der in Hessen kein Feiertag ist, und lässt Fronleichnam (Ostersonntag + 60 Tage) aus, der in Hessen gilt. Übrige Feiertage stimmen.
- **Risiko:** Arbeitstage, Kontingent-Soll, Auslastung und der Planungsfaktor der Zuteilungen weichen ab (2026: 254 statt 253 Arbeitstage; in Jahren, in denen der 1. November auf einen Werktag fällt, in die andere Richtung). Auswertungen und Soll-Ist-Vergleiche sind um einen Tag je Fehlfall verschoben.
- **Vorschlag:** Allerheiligen entfernen, Fronleichnam ergänzen, Test je Jahr mit festen Soll-Arbeitstagen (z. B. 2026 = 253). Vorher klären, ob bereits abgerechnete oder berichtete Zeiträume betroffen sind (Auswirkung auf historische Nachvollziehbarkeit). Nur auf ausdrücklichen Auftrag; Backend-`clean build`.
- **Umsetzung (2026-12-16):** Allerheiligen entfernt, Fronleichnam ergänzt; `DateServiceTest` prüft die Arbeitstage 2026 = 253 und 2027 = 255 sowie beide Feiertage. Clean-Build grün.

### B15 Arbeitstage je Jahr: Feiertage des Startjahres statt des gezählten Jahres · erledigt (2026-12-16) · 2026-12-16 · common/time (`DateService`)
- **Fundstelle:** `DateService.calculateWorkdaysInHesseBetween(startDate, endDate, year)` (genutzt von `ContingentCalculationService.calculateContingentHoursBy`).
- **Beobachtung:** Die Feiertage kamen aus `startDate.year`, gezählt wurde aber ab dem 1. Januar von `year`; lag der Kontingent-Beginn in einem früheren Jahr, wurden die Feiertage des falschen Jahres abgezogen (bewegliche Feiertage an anderen Tagen). Ein Ende nach `year` wurde nicht auf das Jahr begrenzt.
- **Risiko:** Jahressumme der Kontingentstunden (Gesamtwert, Index 0) wich um bis zu einige Tage von der Summe der Monatswerte ab.
- **Umsetzung (2026-12-16):** Feiertage des Jahres `year`, Ende auf den 31.12. von `year` begrenzt; zwei Tests in `DateServiceTest`. Clean-Build grün.

