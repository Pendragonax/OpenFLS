# Frontend v2 (React, optional)

Alternative Oberfläche neben dem Angular-Frontend. Stack: Vite, React,
TypeScript (strict), React Router, Vitest. Quellcode in `frontend-v2/`.

- **Auslieferung:** Unter `/v2/` durch das Backend (Same-Origin, kein CORS).
  Angular bleibt unter `/`. `./gradlew build` übernimmt `frontend-v2/dist`
  nach `static/v2/`, falls vorhanden; ohne Build gibt es nur Angular.
  `WebConfiguration` liefert für unbekannte Pfade unter `/v2/` das
  `v2/index.html` (SPA-Fallback).
- **Anmeldung:** Teilt sich den Token mit Angular über dieselben
  `localStorage`-Keys (`auth-token`, `auth-user-id`, `auth-token-expire`,
  siehe `frontend-v2/src/auth/tokenStorage.ts`). Diese Keys nur gemeinsam mit
  `token.storage.service.ts` ändern.
- **Entscheidungen, Stack, Arbeitsweise und offene Punkte:** weiter unten in diesem Dokument; UI/UX-Regeln in
  [frontend-ux.md](frontend-ux.md).
- **Stand:** Fundament (Tailwind/shadcn, Shell, rollenbasierte Navigation, Auth, API-Client),
  Pilotseite Stundentypen migriert; weitere Seiten laut Plan.

## Struktur und Bausteine

- `src/app/` – Shell (`AppShell`), Navigation und Rollen-Routen (`navigation.ts`, einzige Quelle).
- `src/auth/` – Token, `useCurrentUser`, `RequireAuth`/`RequireRole`, Rollen (`roles.ts`). Routenschutz: Navigation (`minRole`) schützt je Bereich; Unterseiten mit höherer Rolle stehen zusätzlich unter `RequireRole` in `<Bereich>Routes.tsx` (Bereiche, Mitarbeitende). Die Seiten prüfen zusätzlich, das Backend bleibt maßgeblich.
- `src/api/` – `apiFetch` (Bearer-Token, 401 → Anmeldung), `apiFetchBlob` (Downloads, z. B. ZIP-Export), `apiDownload` (Datei samt Dateiname aus `Content-Disposition`, `null` bei 204; Speichern über `lib/saveFile.ts`), `errors.ts` (`ApiError`,
  `errorMessage`, Code-Katalog `codeMessages`), generierte Typen `schema.d.ts`.
  Uploads: bei `FormData`-Body setzt `apiFetch` keinen JSON-Header (Krisenplan-Upload, multipart).
- **PDF:** `lib/pdf.ts` lädt `pdfjs-dist` samt Worker lazy (`loadPdfJs`, eigener Chunk). Installation braucht `npm install --legacy-peer-deps` (eslint 10 gegen jsx-a11y). Tests: pdf.js mocken (jsdom hat weder Canvas noch `ResizeObserver`); Datei-Uploads vor dem Netz abfangen (`fetch` spionieren), weil jsdom-`FormData` mit msw nicht lesbar ist (Vorlage `features/crisis-plans/CrisisPlans.test.tsx`).
- **Logo, Icons, Manifest (`public/`):** `favicon.svg` (einfarbig, wechselt per `prefers-color-scheme`), `apple-touch-icon.png` (180 px), `icon-192/512.png`, `icon-maskable-512.png` und `manifest.webmanifest` (`start_url`/`scope` `/v2/`, `display: standalone`), verlinkt in `index.html`. Die PNGs haben deckenden Hintergrund `#f3f2f1` (iOS füllt Transparenz schwarz) und sind einmalig mit `@resvg/resvg-js` aus dem flachen Logo erzeugt; es gibt kein Skript im Repo, bei einer Logo-Änderung neu erzeugen. Quellen: `docs/logo.svg` (Original, Petrol) und `docs/logo-aubergine.svg`. **PWA:** `vite-plugin-pwa` (Workbox `generateSW`, `registerType: 'prompt'`, Registrierung in `src/lib/pwa.ts`, nur im Produktions-Build) erzeugt `/v2/sw.js` und cacht ausschließlich die App-Hülle (kein `/api`, keine Klient:innen-Daten, kein Offline-Betrieb; `pdf.worker` ist ausgenommen). Neue Versionen werden nie still eingespielt, sondern per Toast „Neue Version verfügbar. – Neu laden“ angeboten (Prüfung stündlich und beim Zurückkehren in den Tab), damit offene Formulare nicht verloren gehen. Schlägt die Registrierung fehl, läuft die App als normale Webseite.
  **Betrieb (Voraussetzungen):** (1) HTTPS mit einem Zertifikat, dem die Geräte vertrauen. Bei selbst signiertem Zertifikat (z. B. im VPN) registriert sich der Service Worker nicht und die Installation entfällt; Abhilfe: eigene Root-CA per MDM verteilen oder Let's Encrypt per DNS-Challenge. (2) Betrieb an der Domain-Wurzel, kein Unterpfad. (3) Ein vorgeschalteter nginx darf `/v2/sw.js`, `/v2/index.html` und das Manifest nicht cachen (kein `proxy_cache`/`expires` auf `/v2/`) und keine eigenen `Cache-Control`-Header überschreiben; das Backend setzt `no-cache` bzw. für `/v2/assets/**` `immutable`. (4) `/api/ws` braucht weiter Upgrade-Header (unverändert). Notausschalter: einen `sw.js` ausliefern, der sich abmeldet und die Caches löscht.
- `src/features/planned-services/` – geplante Leistungen: `api.ts` (Hooks für Termine, Serien, Kalender, Übernahme), `PlannedServiceForm` (Anlegen/Bearbeiten, `schema.ts`/`model.ts`), `PlannedCalendar` (Wochenkalender, `calendarModel.ts` mit Überlappungs-Gruppen), `ScopeDialog`, `PlannedTakeOverPage` (nutzt `ServiceForm` mit `takeOver`). `ApiError.data` trägt den JSON-Körper einer Fehlerantwort (z. B. `dates` bei `planned_service.overlap`); weitere Codes `planned_service.taken_over`/`.cancelled` in `errors.ts`. Backend: Domäne `plannedServices`, Migrationen V19/V20.
- **Dummes Frontend:** CSV-Dateien erstellt das Backend (`text/csv`, `Content-Disposition`, BOM, 204 = nichts zu laden); das Frontend löst nur den Download aus. Ausnahme bis zur Umstellung: `servicesCsv` (Leistungsliste, `features/services/csv.ts`).
- `src/components/` – `ui/` (shadcn), `meters.tsx`, `form-field.tsx` (React Hook Form + zod),
- Kontingent-Bausteine in `features/institutions/`: `ContingentMeter.tsx` (Balken Monat/Jahr, Status, Hilfsfunktionen `hoursText`, `statusOf`) und `contingentMetrics.ts` (die sechs Kennzahlen, Formate, Spalten Gesamt + Jan–Dez); genutzt von Bereichs-Hub, Kontingent-Seite des Bereichs und `employees/EmployeeUtilisationPanel.tsx` (Hook `useEmployeeContingentEvaluation`). Stunden der Auswertung sind Zeit-Doubles (`timeDoubleToMinutes`).
  `confirm-dialog.tsx`, `page-header.tsx`, `unsaved-changes.tsx` (Verlassen-Schutz), `duration-field.tsx`, `disclosure.tsx`, `states.tsx` (`QueryBoundary`, Lade-/Leer-/Fehlerzustand).
- `src/features/<seite>/` – eine Seite je Ordner: `api.ts` (Queries/Mutations), `schema.ts` (zod),
  `<Seite>Page.tsx`, `<Form>.tsx`, `<Seite>Page.test.tsx`. Vorlage: `features/hour-types/`.
- Routing: `RouterProvider` mit Data-Router (`createBrowserRouter`), nötig für `useBlocker`. Jeder Bereich hat
  `<Bereich>Routes.tsx` mit relativen Unterrouten (Liste, `new`, `:id`, `:id/edit`).
- Tests mit Routen: `renderRoute(routes, pfad)` aus `src/test/renderRoute.tsx` (Data-Router im Speicher).
- `src/hooks/` – gemeinsame Hooks (z. B. `useMediaQuery`).
- Weitere Bausteine: `components/check-grid.tsx` (`CheckGrid`), `features/services/ClientPicker.tsx`,
  `components/entity-link.tsx` mit `app/entity-links.ts` (beim Migrieren einer Detailseite ihre Art in
  `availableEntityPages` eintragen; `entityHref` prüft Rolle und für Bereiche die Leitung, `entityPath` baut feste Pfade), `Disclosure badge`, Utility `skeleton-shimmer` (`index.css`).
  `PageHeader` legt den Pfad (`trail`/`current`, Bausteine in `app/trails.ts`) per Portal in die Kopfzeile (`app/header-slot.ts`, Slot in `AppShell`).
  Formulare mit `useFieldArray`: RHF reserviert den Key `id`, Zeilen nutzen `entityId`.
- Testhinweise: Der Pfad ist eine `nav` mit `listitem`s; Tests mit `getAllByRole('listitem')` filtern sie per `closest('nav')`. Rechteabhängige Seiten brauchen einen MSW-Handler für `/api/user`. Prettier nur mit Projektstil auf eigene Dateien (`--no-semi --single-quote --print-width 200 --trailing-comma all`), nie auf Verzeichnisse (kein Projekt-Config).
- Testhinweise: jsdom verhält sich wie „mobil“, „Filter & Zeitraum“ muss erst aufgeklappt werden. Dauer-Segmente
  lassen sich im Browser nur per nativem Value-Setter plus `input`-Event füllen.
- Live-Daten per WebSocket: `@stomp/stompjs`, Muster `features/settings/protokolle/useLiveLogs.ts` (nur verbunden,
  solange aktiv; Handler per Ref). Dev-Proxy `/api` hat `ws: true`. In Tests den Hook mit `vi.mock` ersetzen.
- **Ordnernamen:** vor dem Anlegen mit `git check-ignore -v <pfad>` prüfen. `logs/` steht in `.gitignore`;
  Git und Tailwind ignorieren solche Ordner (Klassen fehlen im CSS), daher `features/settings/protokolle/`.
- `src/lib/announce.ts` – `announce(text)` für Screenreader (persistente Live-Region `#app-live-status`, z. B. „Filter zurückgesetzt.“).
- `src/lib/time.ts` – Zeit: Backend liefert `LocalDateTime` ohne Zeitzone und `minutes`
  als eigenes Feld; nie über UTC umrechnen, Dauer nicht aus Beginn/Ende ableiten.
- Tests: Vitest, Testing Library, MSW (`src/test/server.ts`, `server.use(http.get(...))`).

**Fehlerbehandlung:** `errorMessage` nutzt den Fehlercode (`{code, message}`) → Klartext bei 400 → Status-Standardtext. Das Backend liefert Codes bisher für `password.weak` (400), `delete.in_use` (409, Löschen nur ohne abhängige Daten), `contingent.overlap` (409, Überschneidung im selben Bereich) und `employee.archived` (409, archivierte Mitarbeitende sind schreibgeschützt); alle stehen in `codeMessages` (`src/api/errors.ts`). Neue Codes werden dort ergänzt.

**Mitarbeitende speichern:** Das Backend ersetzt Stammdaten, „keine Fachkraft“ und Rechte vollständig (B1). `permissions` ist Pflichtfeld; Bereiche ohne Häkchen gehen nicht mit und verlieren ihre Rechte (`features/employees/api.ts`, `EmployeePermissionsPage`).

**API-Typen:** Backend im Dev-Profil starten, dann
`OPENAPI_USER=… OPENAPI_PASSWORD=… npm run api:generate` (oder `OPENAPI_TOKEN`).
Schreibt `src/api/schema.d.ts`; die Datei wird eingecheckt. `openapi-typescript`
läuft gepinnt per `npx`, weil es TypeScript 5 erwartet und das Projekt 6 nutzt.

**Tests mit Hover-Werten:** Tooltips (z. B. Wochenwerte) stehen dauerhaft im DOM und sind nur per CSS versteckt. `getByText` findet dann doppelte Treffer
(Durchschnitt und Hover-Wert); in Tests `getAllByText` oder `data-testid` (`week-value`) verwenden.

**Nach dem Speichern Listen nie abwarten:** `invalidateQueries` in `onSuccess` nicht zurückgeben (`void`), sonst verschwindet das bearbeitete Objekt (z. B. erledigte Aufgabe) unter dem Formular und die Weiterleitung entfällt („nicht gefunden“). Nur im Browser reproduzierbar, der Vitest-Test (jsdom) erkennt es nicht. Mock-Server müssen Query-Strings abschneiden.

**Stunden als Zeit-Double:** Kontingent-Auswertung und Bereichs-Hub liefern Stunden als Zeit-Double (h,mm: `1,30` = 1:30 h, nie Dezimalstunden). Im Frontend immer über `timeDoubleToMinutes` (`features/clients/planProgress.ts`) in Minuten wandeln und mit `formatMinutes` anzeigen; Prozentwerte sind normale Dezimalzahlen.

**Archiv-Bausteine:** `features/archive/ArchivePanels.tsx` (`ArchiveStatusBanner`, `ArchiveActionPanel`, `ArchiveHistoryPanel`) tragen Status, Archivieren/Reaktivieren (Datum, Grund, Bemerkung Pflicht, `ConfirmDialog`) und Verlauf für Klient:in und Mitarbeiter:in; neue Archivseiten nutzen sie. Der Datenexport bleibt auf der Klienten-Seite (Mitarbeitende haben keinen).

**Kontingent in Minuten:** Das Kontingent ist seit Migration V16 `weeklyMinutes` (ganze Minuten, `Int`), v2 nutzt den Wert ohne Umrechnung. Auswertungen liefern weiter Zeit-Double (siehe oben); deren Umstellung (B7 Stufe b) ist bewusst nicht geplant. Zusammenhang: `docs/backend-befunde.md` B7.

**Kalender und Wochenansicht** (`features/hours/`, Einstieg `WeekPanel` in `features/hours/WeekPanel.tsx`, optional mit `employeeId` für andere Personen; Home und `EmployeeDetailPage` nutzen es): Bausteine `WeekView`, `MonthGrid` (`MonthCalendar`), `DayMenu`, Hilfen in `calendar.ts` (Status, ISO-Wochen, Stichtage). Das Menü ist `components/ui/dropdown-menu.tsx` (Radix, bisher das einzige Menü). Der Endpunkt `GET /api/contingents/evaluations/employee/{id}/{end}` liefert je Abfrage nur das Jahr bis zum Stichtag `end` und nur Tage mit Leistungen oder Abwesenheit (kein Soll für leere Tage); `end` ist frei wählbar (laufende Woche: heute, sonst Sonntag; Monat im laufenden Jahr: heute, sonst 31.12.). Abwesenheit: `POST /api/absences {absenceDate}` und `DELETE /api/absences/{date}` wirken immer auf die angemeldete Person. Andere Personen: `ReadOnlyDays` (Context in `DayMenu.tsx`) schaltet die Tage auf reine Anzeige. Rechte (Backend): Kalender für die eigene Person, Admin oder Leitung mit gemeinsamem Bereich (archivierte Personen 404); Leistungen gefiltert nach Admin, eigene oder geleitete Bereiche; Abwesenheit nur für sich selbst.

**Konto** (`features/account/`): `AccountPage`, `PasswordPage`, `schema.ts` (`passwordRules`, Regeln wie Angular; das Backend prüft nur 6 Zeichen, B9). `CurrentUser` (`auth/useCurrentUser.ts`) enthält `email`, `phonenumber` und `access.username` aus `GET /api/user`; `POST /api/authentication/password` liefert 400 bei falschem altem Passwort. Tests: Jedes Passwortfeld hat einen Knopf „Passwort anzeigen“, daher `getAllByRole(...)[i]`; Felder per `getByLabelText(/Altes Passwort/)` und `userEvent.type` füllen.

**Tests: Menüs und Kalender:** Radix-Menüs öffnen in jsdom per `userEvent.click` (Rollen `menu`, `menuitem`; Einträge mit `asChild` sind Links). Tageszellen und -köpfe heißen „Wochentag, dd.mm.yyyy: Status, X geleistet“; ihre Spalten/Raster haben Container-Abfragen, daher stehen beide Layouts im DOM (nur per CSS versteckt), Treffer mit `getAllBy…` filtern. Das Wochenpanel für Tests direkt rendern (`renderRoute([{ path: '/', element: <WeekPanel /> }], '/')`). Bei anderen Personen sind Tage `role=group` statt `button`; ein Kalender-Mock muss `employee/:id` allgemein bedienen, nicht nur die eigene ID.

**Tests: Stolpersteine:** Toast-Texte sind nicht prüfbar (kein `Toaster`); stattdessen die gesendeten Request-Bodies per `waitFor` prüfen. Tabelle und mobile Liste sind beide im DOM, daher in `within(screen.getByRole('table'))` suchen.

**Prettier:** Im Repo gibt es keine Prettier-Konfiguration. Nur mit `--single-quote --no-semi --print-width 200 --trailing-comma all` ausführen, nie mit den Standardwerten (formatiert ganze Dateien um).

## Entwicklung

**Einmalig:** `scripts/init.sh` (Secrets, JWT-Schlüssel), danach
`cp backend/run.env.example backend/run.env`.

**Täglich (3 Schichten):**

| Schicht | Start | Port |
| --- | --- | --- |
| Datenbank | `docker compose -f docker/docker-compose-dev.yml up -d` | 3306 |
| Backend | IntelliJ-Ultimate-Konfiguration „OpenFLS Backend (dev)“ (`.idea/runConfigurations/`, Profil `dev`, Arbeitsverzeichnis `backend/`) oder `cd backend && ./gradlew bootRun --args='--spring.profiles.active=dev'` | 8081 |
| Frontend v2 | `cd frontend-v2 && npm install && npm run dev` | 4300 (`/v2/`, `/api` → 8081) |

Der Angular-Container und nginx laufen nur mit `--profile angular`.
Colima/Homebrew ohne Compose-Plugin: `docker-compose` statt `docker compose`
(oder einmalig `ln -sfn /opt/homebrew/opt/docker-compose/bin/docker-compose ~/.docker/cli-plugins/docker-compose`).

**Login:** Das Profil `dev` legt bei leerer Datenbank den Administrator
`devadmin` an (Passwort = Benutzername). Nie in Staging/Produktion aktiv
(`DevAdminSeeder`).

**Vor dem Commit:**

```bash
cd frontend-v2 && npm run lint && npm test && npm run build
cd backend && ./gradlew clean build   # nach jeder Backend-Änderung
```

Bei API-Änderungen zusätzlich `npm run api:generate` (Backend im Profil `dev`
laufen lassen; mit `devadmin` anmelden oder `OPENAPI_USER`/`OPENAPI_PASSWORD`
setzen).

**Claude/Browser-Check:** `.claude/launch.json` kennt `backend` und
`frontend-v2`. Gerätecheck (mobil, Tablet, Desktop) nur gegen
`http://localhost:4300/v2/`, nie gegen andere Umgebungen.

Docker: `backend/Dockerfile` baut `frontend-v2` im Stage `frontend-v2-build`
mit; fehlt `frontend-v2/package.json`, wird nur Angular ausgeliefert.

## Entscheidungen

| Thema | Entscheidung |
| --- | --- |
| Logo | „Begleitzeit“ (zwei Menschen unter einer Uhr) in Aubergine umgefärbt (Entscheidung Vinzenz; Petrol verworfen, weil es mit Status- und Kategoriefarben konkurriert). Hell und Dunkel über `--logo-*`. Angular nutzt dasselbe Logo (Navbar einfarbig weiß, Anmeldung, Favicon unter `frontend/src/assets/img/`). |
| Koexistenz | v2 (`/v2/`) und Angular (`/`) laufen **parallel** (gemeinsame Anmeldung über dieselben `localStorage`-Keys). Entscheidung Vinzenz (2026-12-13): Angular bleibt zunächst die Hauptoberfläche und verlinkt auf v2 (Login: „Neue Oberfläche ausprobieren“, Topbar: „Neue Oberfläche“ mit Deep-Link auf die passende v2-Seite, Mapping in `frontend/src/app/shared/v2-link.ts`, ohne Entsprechung `/v2/`). **v2 verlinkt bewusst nicht zurück auf Angular.** Bekannte Lücke: v2 kann noch nicht löschen. Am Ende ersetzt v2 Angular unter `/`. |
| Auth | Wie Angular: gleicher Token und `localStorage`-Keys, `AuthGuard`/`AdminGuard`-Verhalten übernehmen. Backend bleibt maßgeblich. |
| Navigation | **Rollenabhängig:** sichtbar ist nur, was die Rolle hergibt. Eine zentrale Routen-Definition mit erlaubten Rollen speist Navigation und Guards. |
| Fachbegriffe | Wie im Angular-Frontend (z. B. „Leistungen“), nicht wie im Mockup („Einträge“). |
| URLs | Echte Pfade statt Hash-Routen, Deep-Links; Filter und Zeiträume in der URL (wie Angular). |
| Geräte | **Mobil, Tablet und Desktop gleichwertig und zwingend** – jede Seite wird für alle drei geprüft (Touch-Ziele, Navigation, Tabellen/Formulare). |
| Seitenmuster | Nicht vorab festgelegt. Jede Seite bekommt ihren eigenen Entwurf (Liste ist nicht immer sinnvoll). |
| Sprache | Deutsch fest, kein i18n-Framework. |
| Zeit | Zentrales Zeit-Utility (Zeitzone, Beginn, Ende, Dauer, Korrekturstatus). |
| Fehler | Stabile Fehlercodes vom Backend → zentrale Übersetzung in deutsche Meldungen. |
| Kostenträger | Anlegen und Bearbeiten dürfen Leitungen und Admins (Vorgabe Vinzenz, 2026-12-13). |
| Schnellerfassung | Die Klient:innen-Seite bietet schnelles Erfassen von Leistungen als Kernfunktion. |

## Stack und Optik

Vorhanden: Vite, React 19, TypeScript strict, React Router, Vitest.
Ergänzen: **Tailwind CSS + shadcn/ui** (Code im Projekt, eigene Design-Tokens,
kleiner Radius), **TanStack Query** (Server-State), **React Hook Form + Zod**
(Formulare), **openapi-typescript** (API-Typen aus OpenAPI, setzt springdoc im
Backend voraus), **MSW** (API-Mocks in Tests), **Playwright** (wenige
Kernabläufe).

Farbsystem (Tokens in `frontend-v2/src/index.css`): **Marke** Aubergine;
**Kategorien** `chart-1..5` (+ `-soft`) für Zuordnung (Klient:innen,
Stundenarten), strikt getrennt von **Status** (`success`/`warning`/`danger`/`info`
mit `-soft` und `-bar`), der nie nur über Farbe, sondern zusätzlich über Icon
und Text vermittelt wird. Fortschrittsbalken: `SollMeter` (bewilligt, optionale
Soll-Marke) und `CorridorMeter` (Korridorband min–max) in
`frontend-v2/src/components/meters.tsx`; der Status kommt vom Backend.

Zurückhaltung: KPI-Icons ohne Farbkachel, Panel-Header neutral (weiß); Farbe nur für Status, Balken und Kategorie-Avatare.

Schrift: **Systemfont-Stack** (entschieden), keine eigene Webfont. Zahlen
in derselben Schrift mit `tabular-nums`, kein Monospace.

Design-Richtung (aus Konzept G): warmes Grau, Aubergine (`#6a2c9e`) als einzige
Akzentfarbe, Ampelfarben nur für Status, kleine Radien, Dichte-Stufen
(Touch/kompakt).

## Arbeitsweise pro Seite

1. **Inventur** der Angular-Seite (Funktionen, Endpunkte, Rollen, Dialoge).
2. **Vorschlag** für Aufbau inkl. Mobil/Tablet/Desktop.
3. **Freigabe** durch Vinzenz.
4. **Umsetzung** mit Tests (Komponenten, Fehlerfälle, Rollen) und Prüfung auf
   allen drei Gerätegrößen.
5. Fortschritt in diesem Dokument aktualisieren, Commit.

Backend-Änderungen (z. B. springdoc) folgen den Regeln aus `AGENTS.md`
(inkl. `./gradlew clean build`).

## Offene Punkte und Zurückgestelltes

Die Seiten-Migration ist umgesetzt; Plan und Fahrplan sind abgeschlossen und stehen nur noch in der git-Historie
(`docs/frontend-v2-plan.md`, `docs/frontend-v2-roadmap.md`). Bewusst nicht Teil des aktuellen Stands:
Umschalten von `/v2/` nach `/` und Abschalten von Angular.

**Krisenpläne**
- pdf.js-Zusatzdateien (Standardschriften, cmaps) nicht eingerichtet; nicht eingebettete Schriften fallen auf Ersatzschriften zurück.
- Archiv-Export enthält den Krisenplan bewusst nicht (Entscheidung Vinzenz 2026-12-13). Migrationen V16/V17 und echte PDFs, CSV-Download und Abwesenheits-Schraffur im Dark Mode sind geprüft und in Ordnung.
- Der Hub zählt Klient:innen ohne Krisenplan jetzt als „nicht in Ordnung“ (`inOrderCount`).

**Geplante Leistungen (Backend `domains/plannedServices`, Migrationen V19/V20)**
- Zu klären/ungeprüft: Kalenderansicht auf Tablet-Hochformat und gegen das echte Backend (bisher nur Mock-Backend und Tests); Backend ist nicht gegen die Dev-DB gestartet worden. Gleichzeitiges Anlegen zweier Termine derselben Klient:in ist nur transaktional, nicht per DB-Sperre abgesichert.
- Zurückgestellt: Auswertung geplanter Leistungen; „Neu“ im Mitarbeitenden-Kalender; Löschen/Archivieren: Planung ist keine Dokumentation, Fremdschlüssel setzen Stundentyp/Zuweisung auf NULL bzw. entfernen Ziel-/Kategorie-Verknüpfungen (kein 409).

**Zuteilungen (Backend `domains/allocations`, Migration V18; Konzeptdatei gelöscht, Fachregeln hier)**
- Fachregeln (Vinzenz 2026-12-15/16): Die Leitung eines Bereichs verteilt die Stunden je Hilfeplan in ganzen Prozent (genau 100 %) auf Mitarbeitende mit Kontingent im Bereich, gültig ab einem Datum bis zum nächsten Stand oder Planende. Reine Planung und Auswertung, keine Wirkung auf Leistungen oder Abrechnung. Stundenbasis: Summe aller Stundentypen (bei Zielstunden aller Ziele), bei Korridor-Plänen der Mittelwert von/bis. Verglichen wird nur mit dem Kontingent dieses Bereichs. Pro Bereich ein/aus (Standard an) und Schwelle für „übrig/überschritten“ (Standard 30 Min pro Woche), beides ändern Admins und die Leitung. Rechte: nur Leitung des Bereichs und Admins (sonst 403; ausgeschaltet 409 `allocation.disabled`); Archivierte werden nie angeboten und serverseitig abgelehnt. Ausgeschaltet bleiben gespeicherte Zuteilungen erhalten. Audit-Verlauf je Hilfeplan.
- Eignung (Backend): Zuteilbar sind Personen mit einem Kontingent, das sich mit dem Zeitraum des Plans überschneidet (`AllocationCalculation.isEligible`: laufende und kommende Pläne ab heute, beendete über den ganzen Plan). Beendete Pläne liefern deshalb `eligibleEmployees`; das Frontend nutzt sie statt der heutigen Mitarbeitenden. Unveränderte Anteile beim Ändern eines bestehenden Stands bleiben gültig.
- Beendete Hilfepläne: Die Übersicht liefert sie nur mit `?ended=true` (Editor-Umschalter, `?beendet=1`); Kennzahlen und das Seitenpanel zählen weiter nur laufende und kommende. Änderungen an beendeten Plänen wirken rückwirkend auf die Zeitreihe, der Verlauf hält sie fest. Archivierte Klient:innen bleiben ausgeschlossen.
- Umgesetzt: Editor, Einstellungen, Verlauf, Hub-Panels „Zuteilung der Hilfepläne“ und „Zuteilung je Mitarbeiter:in heute“, Panel „Zuteilung der Hilfepläne“ auf der Mitarbeitenden-Seite (Zeitreihe je Person). „Meine Zuteilungen“ auf Start (`MyAllocationsPanel`, `GET /api/allocations/me`). Panel „Zuteilung“ im Klient:innen-Hub (`GET /api/allocations/client/{id}`, nur Leitung und Admins).
- Arbeitstage und Planungsfaktor (Backend `DateService`): Hessische Feiertage mit Fronleichnam, ohne Allerheiligen (2026 = 253, 2027 = 255 Arbeitstage); `calculateWorkdaysInHesseBetween(start, end, year)` zählt nur innerhalb von `year` mit dessen Feiertagen (B14, B15).
- Gerätecheck mit Mock-Backend: Der Mock kennt keinen Login; ohne Token leitet jede Seite zur Anmeldung um. In der Browser-Konsole `auth-token`, `auth-user-id` und `auth-token-expire` (Zukunft) in `localStorage` setzen, dann neu laden.
- Test-Stolperstein: Die MSW-Tests schlagen bei jeder neuen Anfrage ohne Handler fehl (`onUnhandledFrame: 'error'`); in jsdom sind `useIsMd/useIsLg` false, die Zeitreihe erscheint dort als Liste statt Diagramm.

**Gestrichen (Entscheidung Vinzenz 2026-12-13):** Löschschutz (c) Archiv für Bereich/Kostenträger und (d) Löschknöpfe in v2 werden erstmal nicht gebraucht. Wochenstunden-Obergrenze 60 h ist bestätigt.

**Fragen an Vinzenz / zu bestätigen**
- Alte Korridor- und Hilfeplan-Verlaufseinträge zeigen noch Benutzernamen; sie sollen Vor- und Nachname zeigen (Entscheidung Vinzenz 2026-12-13, Migration der Altdaten offen).
- Ziele mit Evaluationen müssen nicht löschbar sein (Entscheidung Vinzenz 2026-12-13). Überschneidung paralleler Pläne ist erlaubt, nur markiert.

**Stundenberichte (zurückgestellt)**
- Handy-Konzept A (kompakte Leiste, Filter im Sheet, Monatswähler mit Pfeilen) bewusst nicht umgesetzt („gut so“). Am Tablet kürzt „Alle Stundentypen“ bei aktivem Reset-Knopf zu „…typer“ (kosmetisch).
- Ladezustände: generischer Block auf etwa 35 Detail-/Formularseiten bleibt (Entscheidung Vinzenz 2026-12-13, kein Skeleton in Seitenform).

**Technik und Backend**
- Bekannte Lücke (bewusst, B5): `GET /assistance_plans/client/{id}/preview` prüft keine Leserechte.
- Leistungen: Backend-Pagination (separater Auftrag, AGENTS.md), Bereichs-Kalender mit `react-day-picker` (vorgeschlagen, nicht beauftragt), Von/Bis im mobilen Panel nebeneinander. `servicesCsv` (Leistungsliste) liegt noch im Frontend, Umstellung auf Backend offen.
- Hilfeplan-Stunden: Stundentypen bleiben „ein Typ zur Zeit, ohne Summe“ (Entscheidung Vinzenz); Status je Monat vom Backend nicht gebaut.
- Abwesenheit als Zeitraum von–bis braucht das Backend (zurückgestellt).
- Bedienkonzept der Schnellerfassung (Felder, Defaults, Mobil): bei Bedarf mit Vinzenz nachziehen.
- Alle Backend- und Frontend-Befunde sind erledigt oder entschieden (`docs/backend-befunde.md`, `docs/frontend-befunde.md`).
