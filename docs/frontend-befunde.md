# Frontend-Befunde

Sammelstelle für Auffälligkeiten im Frontend (Angular und `frontend-v2`), die bei der Arbeit entdeckt, aber
**nicht** im selben Auftrag behoben wurden. Zweck: später gezielt angehen. Nichts hier ist beauftragt, bis Vinzenz
es ausdrücklich freigibt. Gegenstück für das Backend: [backend-befunde.md](backend-befunde.md). Regeln zur Pflege
stehen in `AGENTS.md` („Befunde“).

**Pflege:** Neuer Befund = neuer Eintrag mit Datum, Fundstelle, Beobachtung, Risiko, Vorschlag, erst nach
Bestätigung durch Vinzenz. Erledigte Befunde nicht löschen, sondern Status auf „erledigt“ setzen. Status: `offen`,
`entschieden: <was>`, `erledigt`.

**Stand (2026-12-13): F3–F36 erledigt bzw. entschieden; F37–F39 umgesetzt (Rollen-Gerätecheck mit Leitung und Mitarbeiter:in offen)** (Review frontend-v2 vom 2026-12-12; F1 und F2 erledigt). Alle Befunde bearbeitet. nach Bereich. Nichts davon ist beauftragt, bis Vinzenz es freigibt.

## Format
`### F<Nr> Titel` · Status · gefunden am · Bereich

---

### F1 Feldrahmen im hellen Modus unter 3:1 · erledigt (2026-12-11, `--input` `#8c8680`: 3,6:1 auf Karte, 3,2:1 auf Seitengrund) · 2026-12-09 · frontend-v2 / Optik
- **Fundstelle:** `--input` (`#a8a39e`) in `frontend-v2/src/index.css` (`:root`); Rahmen von Eingabefeldern, Auswahlfeldern, Schaltern.
- **Beobachtung:** Der Rahmen erreicht auf weißer Karte 2,5:1. WCAG 1.4.11 verlangt für Bedienelement-Grenzen 3:1. Im dunklen Modus (`#6d6773`) sind es 3,1:1.
- **Risiko:** Felder sind für Menschen mit Sehschwäche schwerer zu erkennen; AA-Anspruch der UX-Leitlinien nicht erfüllt.
- **Entschärfung:** Fokusring und Beschriftung der Felder sind gut sichtbar; der Test `lib/theme.test.ts` nimmt `input` im hellen Modus bewusst aus.
- **Vorschlag:** `--input` abdunkeln (etwa `#8c8680`, ≥ 3:1) und die Ausnahme im Test streichen. Optik prüfen (Rahmen wirken kräftiger).

### F2 Kategoriefarben auf Soft-Fläche im hellen Modus unter 4,5:1 · erledigt (2026-12-11, `chart-2` `#0c747d`, `chart-3` `#a05400`) · 2026-12-09 · frontend-v2 / Optik
- **Fundstelle:** `--chart-N` auf `--chart-N-soft` in `frontend-v2/src/index.css` (`:root`), z. B. Teal (`chart-2`) 4,2:1, `chart-3` 4,4:1.
- **Beobachtung:** Text in Kategoriefarbe auf der zugehörigen Soft-Fläche (Marken, Chips) liegt knapp unter AA (4,5:1). Dunkel besteht alle Paare.
- **Risiko:** Kleiner Text in diesen Marken ist schwächer lesbar als gefordert.
- **Entschärfung:** Marken tragen zusätzlich Text/Icon, nie nur Farbe; der Test nimmt `chart-N` auf `-soft` im hellen Modus bewusst aus.
- **Vorschlag:** Betroffene `chart-N` im hellen Modus leicht abdunkeln (nur die unter 4,5:1) und die Ausnahme im Test streichen.

---

## Review frontend-v2 vom 2026-12-12

Quelle: Code-Review (Greps, AppShell, Listen-, Formular- und API-Code). **Nicht** im Browser auf 375/768/Desktop, im Dark Mode oder gegen das echte Backend geprüft; die Layout-Punkte sind Code-Befunde. Alle Einträge: Status `offen`, gefunden am 2026-12-12, Bereich frontend-v2. Kurzformat: Fundstelle · Beobachtung/Risiko · Vorschlag.

### Priorität (zuerst angehen)

### F3 Listenseiten kopiert statt geteilt · erledigt (2026-12-12: `components/list.tsx` mit `ListToolbar`, `ListCount`, `ListEmpty`, `NoMatches`, `ListSkeleton`, `LinkRow`, `RowLink`, `MobileListItem`; 5 Listen umgestellt, `HourTypesPage` nutzt jetzt `useHighlight`. Hinweis: `useHighlight` gab es schon, die Dopplung betraf nur `HourTypesPage`. Offen bleibt: Sortierung (`aria-sort`) nur in Klienten, Stundenkorridore, Mitarbeiter, Leistungen-/Klienten-/Mitarbeiter-Listen nutzen die Bausteine noch nicht, Stundenkorridore ohne Highlight)
- **Fundstelle:** `features/{hour-types,sponsors,categories,institutions,hour-corridors}/*Page.tsx`; `highlightId` (3-s-Timer) in 14 Dateien.
- **Beobachtung:** Suche, Zähltext, Tabelle ab `md`, Karten, Skeleton, Highlight sind fast identisch kopiert. Abweichungen entstehen: `aria-sort` nur in Klienten, Stundenkorridore, Mitarbeiter; Suchplatzhalter „Suchen“ (9×) vs. „Name suchen“ (3×); Anlegen-Knopf „Neu“/„Hinzufügen“/„Neue/r …“.
- **Risiko:** Jede Korrektur muss mehrfach gemacht werden; Seiten driften auseinander.
- **Vorschlag:** Gemeinsamen Baustein (`useHighlight`, `ListToolbar`, `ResponsiveList`/Zählzeile) extrahieren, Sortierung und Platzhalter vereinheitlichen.
- **Nachtrag 2026-12-13:** Zählzeile in Klient:innen- und Mitarbeitenden-Liste nutzt `ListCount`. `aria-sort` ist nur dort nötig, wo Spalten sortierbar sind (Klient:innen, Mitarbeitende, Stundenkorridore); die anderen Listen sind nicht sortierbar. Stundenkorridor-Speichern führt bewusst zur Detailseite, dort entfällt das Hervorheben. Bewusst eigene Kopfzeilen bleiben Klient:innen, Mitarbeitende und Leistungen (Filter und Anlegen-Knopf weichen von `ListToolbar` ab).

### F4 Kein Dokumenttitel pro Route · erledigt (2026-12-12: `PageTitleContext`, `AppShell` setzt `document.title` als „Seite – Bereich – OpenFLS“, `PageHeader` meldet die Unterseite)
- **Fundstelle:** keine Verwendung von `document.title` in `frontend-v2/src`; `titleForPath` in `app/navigation.ts` liefert nur die Kopfzeile.
- **Beobachtung:** Tab, Verlauf und Screenreader zeigen immer denselben Titel (WCAG 2.4.2).
- **Vorschlag:** Hook `useDocumentTitle` in `AppShell` (Titel aus `titleForPath` bzw. `PageHeader current`), Format „Seite – OpenFLS“.

### F5 Kein „Zum Inhalt springen“-Link · erledigt (2026-12-12: Link „Zum Inhalt springen“ in `AppShell`, `<main id="main" tabIndex={-1}>`)
- **Fundstelle:** `app/AppShell.tsx` (Sidebar vor `<main>`, `<main>` ohne `id`).
- **Beobachtung:** Tastaturnutzende müssen bei jeder Seite durch die Navigation tabben (WCAG 2.4.1).
- **Vorschlag:** Sichtbarer-bei-Fokus-Link vor der Sidebar, `<main id="main" tabIndex={-1}>`.

### F6 Fokusanzeige uneinheitlich und schwach · erledigt (2026-12-12: ein globaler Fokusstil in `index.css` — 2 px, volle `--ring`, 2 px Abstand; Ring-Klassen aus Button, Input, Textarea, NativeSelect und DurationField entfernt; `ring` auf Karte und Seitengrund in `theme.test.ts` mit 3:1 geprüft)
- **Fundstelle:** `components/ui/{button,input,native-select}.tsx` (`ring-[3px] ring-ring/50`), Links/Zeilen mit `outline-2 outline-ring`.
- **Beobachtung:** Ring mit 50 % Deckkraft erreicht vermutlich keine 3:1; zwei verschiedene Fokusstile.
- **Vorschlag:** Einen Fokusstil festlegen (z. B. `outline-2 outline-offset-2` in voller `--ring`), Kontrast in `lib/theme.test.ts` prüfen, Tokens F1/F2-konform.

### F7 401 lädt hart neu und verwirft Eingaben · erledigt (2026-12-12: `auth/session.ts` — 401 und Ablauf navigieren per Router zur Anmeldung mit `from` und Hinweis „Sitzung abgelaufen“, Cache wird geleert; Restzeit wird unter 5 Minuten rot. Offen: ungespeicherte Formulareingaben gehen weiter verloren, der Guard fragt dort vor dem Verlassen nach; Entwurf-Sicherung wäre ein eigener Auftrag)
- **Fundstelle:** `api/client.ts` (`redirectToLogin` per `window.location.assign`).
- **Beobachtung:** Bei abgelaufener Sitzung gehen ungespeicherte Formulareingaben verloren (Guard greift nicht), keine Meldung zum Grund. Menü zeigt „Abmeldung in …“ nur im Menü, keine Vorwarnung.
- **Vorschlag:** Router-Navigation mit Hinweis „Sitzung abgelaufen“ und Rücksprung (`?von=`); Vorwarnung kurz vor Ablauf.
- **Nachtrag 2026-12-12 (Entwurfssicherung):** Läuft die Sitzung ab, werden ungespeicherte Eingaben der offenen Seite gesichert (`auth/drafts.ts`, Hook `useDraftBackup`) und nach der Anmeldung per Hinweis „Wiederherstellen / Verwerfen“ angeboten (`DraftNotice`). Aktiv in Leistung, Evaluation, Aufgabe anlegen/bearbeiten und erledigen sowie Hilfeplan (2026-12-13). Datenschutz: nur beim Sitzungsende geschrieben, `sessionStorage`, ein Entwurf, an die Person gebunden, 12 h gültig, beim Abmelden gelöscht. Noch ohne Sicherung: übrige Formulare (Stammdaten u. a.) und Passwort (bewusst nie).
- **Gerätecheck 2026-12-13:** Entwurfs-Hinweis im Dark Mode (Desktop, Tablet 768) und Tablet-Tooltips im Chrome geprüft, Hilfeplan-Wiederherstellung im Browser bestätigt. Autofokus auf Touch-Geräten nur per Test (`useAutofocusAllowed`), nicht auf echtem Gerät.

### F8 Zielgrößen unter 44 px · erledigt (2026-12-12: `Button` `sm` mobil `h-11`; `xs`, `icon-xs`, `icon-sm`, `icon-lg` entfernt (ungenutzt); Chips und Umschalter `min-h-11`; `TasksCard`, `ClientPicker` angepasst)
- **Fundstelle:** `features/clients/TasksCard.tsx:18` (`h-9`), Chips `min-h-9` in `ClientsPage.tsx:182` und `ServicesPage.tsx:238`, Button-Größen `xs`, `icon-xs`, `icon-lg` (40 px), `sm` (40 px mobil) in `components/ui/button.tsx`.
- **Risiko:** Widerspricht „mobil h-11“ der UX-Leitlinie.
- **Vorschlag:** `h-11 md:h-9`/`md:min-h-7` ergänzen; `xs`/`icon-xs` nur Desktop oder entfernen, wenn ungenutzt.

### F9 Toter Code · erledigt (2026-12-12: `ui/select.tsx` und `PlaceholderPage` gelöscht, Routen nur für vorhandene Seiten; `DesignPreviewPage` bleibt bewusst als Dev-Vorschau unter `import.meta.env.DEV`)
- **Fundstelle:** `components/ui/select.tsx` (187 Zeilen, nirgends importiert); `pages/PlaceholderPage.tsx` (Rückfallzweig in `App.tsx`, alle Nav-Pfade migriert); `pages/DesignPreviewPage.tsx` (nur Dev).
- **Beobachtung:** AGENTS.md verbietet toten Code.
- **Vorschlag:** `select.tsx` löschen, Platzhalter-Zweig entfernen, Design-Vorschau bewusst entscheiden (behalten und dokumentieren oder entfernen).

### Inkonsistenzen in Ansichten und Texten

### F10 Anrede gemischt (Sie/Du) · erledigt (2026-12-12: neutrale Anrede — Infinitiv/Passiv — in 22 Texten; Regel in `frontend-ux.md`; „Sie“ als Pronomen für Klient:in/Vorlage bleibt)
- **Fundstelle:** „Sie“ in `clients/OverviewCards.tsx`, `ClientFormPage.tsx`, `hour-reports/HourReportsPage.tsx`, `institutions/InstitutionFormPage.tsx`, `categories/CategoryTemplateFormPage.tsx`, `assistance-plans/planErrors.ts`; „Du“ in `account/AccountPage.tsx`, `components/unsaved-changes.tsx`, Leerzustände („Lege den ersten … an“, „Wähle …“).
- **Vorschlag:** Anrede entscheiden (Leitlinie sagt „Sie-frei“: neutral formulieren, z. B. „Ersten Stundentyp anlegen“) und alle Texte angleichen.

### F11 Gendern uneinheitlich · erledigt (2026-12-12: Navigation und Pfad „Klient:innen“ und „Mitarbeitende“, Klienten-Liste (Zähler, Suche, Leerzustände), CSV-Köpfe der Leistungen und Exportkarte; Glossar in `frontend-ux.md`)
- **Fundstelle:** Navigation („Klienten“, „Mitarbeiter“) vs. Seiten („Klient:in“, „Mitarbeiter:in“, „Mitarbeitende“); `app/navigation.ts`.
- **Vorschlag:** Glossar festlegen (z. B. „Klient:innen“, „Mitarbeitende“) und in Navigation, Titeln, Chips, Toasts durchziehen.

### F12 Seitenbreiten ohne System · erledigt (2026-12-12: `lib/layout.ts` `pageWidth` mit `form`/`narrow`/`list`/`wide`, 52 Seiten umgestellt; im Chrome gemessen: alle Listen 1024 px, Formulare 576, Konto und Einstellungen 768)
- **Fundstelle:** sechs `max-w`-Werte (xl bis 6xl); Listen 3xl/4xl/5xl.
- **Vorschlag:** Wenige Klassen definieren (Formular `xl`, Liste `4xl`, Hub `6xl`) als Layout-Komponente; Listen angleichen.

### F13 Zähltext mit totem Ternary · erledigt (2026-12-12: mit F3 gelöst, `ListCount` kennt Einzahl, Mehrzahl und Dativ; per Test abgedeckt)
- **Fundstelle:** `features/sponsors/SponsorsPage.tsx` (`=== 1 ? 'Kostenträger' : 'Kostenträger'`; Suche: „von 3 Kostenträgern“).
- **Vorschlag:** Wird mit F3 (gemeinsame Zählzeile) richtig gelöst.

### F14 „Abbrechen“ mal Link, mal Button; „Zurück“ vs. „Abbrechen“ · erledigt (2026-12-12: `FormActions` mit Abbrechen als Link, in 17 Formularen; Hilfeplan-Formular nutzt jetzt ebenfalls einen Link. „Zurück“ bleibt nur auf Leerseiten (Aktion in `EmptyState`), das ist gewollt. Ausnahme: `ServiceFormPage` hat eigenes Zweispalten-Raster mit „Speichern und weitere erfassen“)
- **Fundstelle:** `assistance-plans/PlanFormPage.tsx:211` (`Button onClick=navigate`), `clients/ClientFormPage.tsx:200`; sonst `Link`. „Zurück“ in `ClientFormPage`, `ClientArchivePage`, `TaskFormPage`, `PlanFormPage`.
- **Vorschlag:** Ein `CancelButton`/Formularfuß-Baustein (Link, gleiche Größe, gleicher Text).

### F15 Submit-Beschriftung und Toast-Texte uneinheitlich · erledigt (2026-12-12: Hauptknopf immer „Speichern“ (außer Passwort ändern, Als erledigt speichern), `savedToast` → „angelegt“/„geändert“, Favoriten-Toasts mit Punkt, „Stammdaten geändert“ einheitlich; Regel in `frontend-ux.md`)
- **Fundstelle:** Knöpfe „Speichern“ / „Hilfeplan anlegen“ / „Passwort ändern“; Toasts „… gespeichert“ vs. „… geändert“ (Aufgabe/Hilfeplan gespeichert, sonst geändert; „Stammdaten geändert“ und „… gespeichert“); Favoriten-Toasts ohne Punkt.
- **Vorschlag:** Textregel festlegen (Anlegen → „angelegt“, Ändern → „geändert“/„gespeichert“ einheitlich) und Helfer `savedToast(noun, isEdit)`.

### F16 Prozentformat 5-fach implementiert · erledigt (2026-12-12: `formatPercent` und `formatDecimal` in `lib/format.ts`, eine Nachkommastelle überall; die Meter-Beschriftung zeigt jetzt „91,7 %“ statt „92 %“; Monatsnamen in `HourReportsPage` bleiben lokal)
- **Fundstelle:** `institutions/ContingentMeter.tsx` (`percentText`, ganze Prozent), `institutions/contingentMetrics.ts` (`percent`), `hour-reports/api.ts` (`formatPercent`), `hour-reports/csv.ts` (`csvPercent`); Monatsnamen in `HourReportsPage.tsx`.
- **Beobachtung:** Ganz vs. eine Nachkommastelle: dasselbe Prozent sieht je Seite anders aus.
- **Vorschlag:** In `lib/format.ts` zusammenführen, Genauigkeit fachlich festlegen.

### F17 Archiv-Begriffe uneinheitlich · erledigt (2026-12-12: Befund war überzeichnet — Begriffe sind konsistent, „Wiederherstellung“ betrifft nur die Datensicherung. Korrigiert: Hub-Einstieg hieß „Archiv und Export/Reaktivieren“, jetzt „Archiv“ wie in der UX-Doku; Glossar ergänzt)
- **Fundstelle:** „Archiv“, „Archivierte“, „Archiviert“, „Reaktivieren“, „Reaktiviert“, „Wiederherstellung“ quer durch v2.
- **Vorschlag:** Begriffsliste in `docs/frontend-ux.md` (analog „Verlauf“) und Texte angleichen.

### F18 Filter-Chips doppelt, ohne Baustein · erledigt (2026-12-12: `FilterChips` in `ClientsPage` und `ServicesPage`)
- **Fundstelle:** `clients/ClientsPage.tsx:182`, `services/ServicesPage.tsx:238`.
- **Vorschlag:** `FilterChip` in `components/` (mit F8-konformer Zielgröße).

### F19 Beschreibungen/Seitenkopf nur auf Unterseiten · entschieden: bewusst so (2026-12-12; Regel in `frontend-ux.md`: Listen ohne `PageHeader`, Beschreibungen nur bei Formularen, Unterseiten und Leerzuständen)
- **Fundstelle:** 16 Seiten ohne `PageHeader` (Listen, Home, Account); `description` nur auf Formularseiten.
- **Beobachtung:** Bewusst (Titel in App-Kopfzeile), aber Hinweise wie „Zugriffsrechte vergeben Sie danach …“ fehlen bei Listen.
- **Vorschlag:** Entscheiden, ob Hinweise Teil des Musters sind; sonst nur dokumentieren.

### Barrierefreiheit und UX

### F20 Überschriftenebenen übersprungen · erledigt (2026-12-12: Regel h1 Bereich, h2 Seite, h3 Panel; Mein Konto bekommt ein `sr-only`-h2, Tagesblöcke der Leistungen sind h2, Navigations-Gruppen sind keine Überschriften mehr; in 14 Seiten im Chrome gemessen: keine übersprungene Stufe)
- **Fundstelle:** `h1` in `AppShell` (teils `sr-only`), danach fast nur `h3` (19×), `h2` 6×.
- **Vorschlag:** Panel-/Section-Köpfe als `h2`, innere als `h3`; Test auf Ebenenfolge.

### F21 Icon-Knöpfe nur mit `title` · erledigt (2026-12-12: `Tip` (Radix Tooltip, Hover und Fokus) statt `title` in Home-Zeilenaktionen, Sidebar und Icon-Leiste; Tablet-Leiste zeigt Namen als Tooltip. Offen: auf Touch gibt es keinen Hover, Icons müssen dort selbsterklärend bleiben)
- **Fundstelle:** `home/HomePage.tsx:276-285` (`title` + `aria-label` am Link), `app/AppShell.tsx` (title + aria-label doppelt), `pages/LoginPage.tsx:81`.
- **Beobachtung:** `title` hilft auf Touch nicht, Tooltip-Baustein fehlt.
- **Vorschlag:** Einheitlicher `IconButton` mit Tooltip (Hover/Fokus) und `aria-label`; `title` entfernen.

### F22 Zeilen-`onClick` mit `stopPropagation` pro Seite · erledigt (2026-12-12: alle 7 restlichen Tabellen auf `LinkRow`/`RowLink` umgestellt; kein `onClick=navigate` mehr in Zeilen)
- **Fundstelle:** 7 Listen (`navigate(...)` in `TableRow`, Link mit `stopPropagation`).
- **Vorschlag:** Gemeinsamer `LinkRow`-Baustein (mit F3), Link als „stretched link“.

### F23 Mobiler Menü-Knopf ohne Zustand · erledigt (2026-12-12: Menü-Knopf mit `aria-haspopup="dialog"` und `aria-expanded`; Abmelden bleibt ohne Rückfrage, Vorwarnung zum Sitzungsende siehe F7)
- **Fundstelle:** `app/AppShell.tsx` (Knopf „Menü“).
- **Vorschlag:** `aria-haspopup="dialog"`, `aria-expanded`; „Abmelden“ ohne Rückfrage ist ok, aber F7 beachten.

### F24 Zu kleine Schrift · erledigt (2026-12-12: `text-[10px]`/`text-[11px]` auf `text-xs`; kleinste Schrift jetzt 12 px, auf 18 Seiten im Chrome gemessen)
- **Fundstelle:** `text-[10px]` in `services/ServiceInfoBlocks.tsx:72`, `text-[11px]` in `components/form-section.tsx:8`; `text-xs` 139×.
- **Vorschlag:** Minimum `text-xs` (12 px) für Marken, Inhalte `text-sm`; Stellen prüfen.

### F25 Autofokus-Schwelle falsch für Tablet · erledigt (2026-12-12: Hook `useAutofocusAllowed` (`pointer: fine`) in 15 Formularen statt Breitenabfrage)
- **Fundstelle:** 9 Formulare (`autoFocus={isWide && …}`, `isWide = (min-width: 768px)`).
- **Beobachtung:** Tablet im Hochformat öffnet die Bildschirmtastatur, obwohl „kein Autofokus mobil“ gilt.
- **Vorschlag:** Autofokus nur bei `(pointer: fine)`; gemeinsamer Hook `useAutofocusAllowed`.

### F26 Ladezustand Spinner statt Skeleton; Fehlerbanner doppelt · erledigt (2026-12-12: `LoadingState` ist ein Skeleton mit `role="status"`; Banner in `AppShell` nutzt `ErrorState`)
- **Fundstelle:** `components/states.tsx` (`QueryBoundary`-Standard = Spinner), `services/ServiceInfoBlocks.tsx`, `app/AppShell.tsx` (eigenes Banner statt `ErrorState`).
- **Vorschlag:** Skeleton als Standard, `ErrorState` wiederverwenden.

### F27 Live-Ansagen nur beim Filter-Reset · entschieden: bereits abgedeckt (2026-12-12: Sonner rendert seinen Toast-Bereich mit `aria-live="polite"`, im Chrome bestätigt; zusätzliches `announce()` wäre doppelt)
- **Fundstelle:** `lib/announce.ts` nur in `components/reset-filters-button.tsx`; Speichern/Löschen/Archivieren nur per Toast.
- **Vorschlag:** `announce()` zusätzlich bei Erfolg/Fehler nach Mutationen (zentral über Toast-Helfer, mit F15).

### F28 Tabellen ohne Beschriftung · erledigt (2026-12-12: `Table` verlangt `aria-label` per Typ; alle 22 Tabellen beschriftet, im Chrome geprüft)
- **Fundstelle:** `components/ui/table.tsx`, alle Tabellen.
- **Vorschlag:** Prop `caption`/`aria-label` verpflichtend im Baustein.

### Code und Wartbarkeit

### F29 Große Dateien · erledigt (2026-12-13, Stufe A: Teilkomponenten in eigene Dateien verschoben, ohne Verhaltensänderung: `InstitutionHubPage` (92 Zeilen, 7 Panel-Dateien), `HourReportsPage` (326, `HourReportParts`), `ServicesPage` (344, `ServiceList`), `PlanFormPage` (68, `PlanForm` 411), `ServiceFormPage` (77, `ServiceForm` 606, `ServiceFormParts`, `serviceFormModel`). Stufe B (2026-12-13): `ServicesPage` 225 Zeilen (Hook `useServiceFilters`, Filterbausteine in `ServiceFilterControls`), `PlanForm` 289 Zeilen (`PlanBasicsSection`, `PlanHoursSection` in `PlanFormSections`). `ServiceForm` (606) bewusst nicht zerlegt: Effekte und Vorauswahl, Risiko höher als Nutzen)
- **Fundstelle:** `services/ServiceFormPage.tsx` (843), `ServicesPage.tsx` (523), `hour-reports/HourReportsPage.tsx` (485), `assistance-plans/PlanFormPage.tsx` (461), `institutions/InstitutionHubPage.tsx` (427).
- **Vorschlag:** Aufteilen in Abschnitte/Hooks, wenn die Dateien ohnehin angefasst werden.

### F30 `eslint-disable react-hooks/exhaustive-deps` · erledigt (2026-12-12: Clients und Employees umgebaut (stabile Abhängigkeiten, kein Disable mehr); die zwei Effekte in `ServiceFormPage` bleiben mit Begründung im Code, weil sie nur auf Daten reagieren dürfen, nicht auf pro Render neue Funktionen)
- **Fundstelle:** `clients/ClientsPage.tsx:82`, `services/ServiceFormPage.tsx:235,256`, `employees/EmployeesPage.tsx:62`.
- **Risiko:** Stille Fehler bei geänderten Abhängigkeiten.
- **Vorschlag:** Je Stelle begründen oder umbauen (Effekt entfernen, Ableitung im Render).

### F31 `tsconfig.tsbuildinfo` im Git · erledigt (2026-12-12: aus dem Index genommen, `*.tsbuildinfo` in `.gitignore`)
- **Fundstelle:** `frontend-v2/tsconfig.tsbuildinfo` (tracked, erscheint in jedem Diff).
- **Vorschlag:** Aus dem Index nehmen und in `.gitignore` aufnehmen.

### F32 Breakpoints hartkodiert und per JS · erledigt (2026-12-12: `useIsMd/useIsLg/useIsXl` in `hooks/useBreakpoint.ts`; die Annahme „erster Render liefert false“ stimmte nicht, `useSyncExternalStore` liest `matchMedia` sofort, kein Flackern; zusammengesetzte Abfrage im Bereichs-Hub bleibt mit Kommentar)
- **Fundstelle:** `useMediaQuery('(min-width: 768px|1024px|1280px)')` in ca. 15 Dateien, plus zusammengesetzte Abfrage in `InstitutionHubPage.tsx:366`; erster Render liefert immer `false`.
- **Risiko:** Layout-Flackern auf dem Desktop, Neu-Rendern bei Größenwechsel.
- **Vorschlag:** Benannte Konstanten/Hooks (`useIsMd`), wo möglich CSS statt JS.

### F33 Doppelte Abfrage derselben Daten · erledigt (2026-12-12: beide Hooks nutzen den Key `['employees', 'all-with-archived']`, ein Aufruf, geteilter Cache)
- **Fundstelle:** `institutions/api.ts:57` (`['employees','entries']`) und `sponsors/api.ts:47` (`['employees','names']`), beide `/api/employees?includeArchived=true`.
- **Vorschlag:** Ein gemeinsamer Query-Key bzw. Hook mit `select`.

### F34 Fehlercodes dünn abgedeckt · entschieden: abgedeckt (2026-12-12: das Backend liefert derzeit genau die 4 Codes in `codeMessages`; neue Codes werden mit dem Backend-Befund zusammen ergänzt)
- **Fundstelle:** `api/errors.ts` (`codeMessages` hat 4 Codes).
- **Beobachtung:** 409 ohne Code zeigt generisch „Konflikt“; AGENTS.md verlangt gezielte Reaktion auf Codes.
- **Vorschlag:** Mit Backend-Fehlercodes abgleichen und Tabelle ergänzen (Abstimmung Backend, ggf. B-Befund).

### F35 Tests und A11y-Lint fehlen teilweise · erledigt (2026-12-12: `eslint-plugin-jsx-a11y` aktiv (Autofokus-Regel aus, da bewusst), `vitest-axe` für Kostenträger-Liste/-Formular/-Detail, Klient:innen-Liste und -Hub; `features/archive` wird über `ClientArchivePage.test` abgedeckt. Hinweis: das Plugin deklariert noch kein ESLint 10, installiert mit `--legacy-peer-deps`, läuft fehlerfrei)
- **Fundstelle:** `features/archive` ohne Test, `hours`/`institutions`/`sponsors`/`categories` nur je eine Testdatei; kein `eslint-plugin-jsx-a11y`, keine axe-Tests.
- **Vorschlag:** jsx-a11y-Regeln aktivieren; axe-Test für Kernseiten (Liste, Formular, Hub).

### F36 Token in `localStorage` · akzeptiert (2026-12-12: bekanntes Risiko, bis das Backend HttpOnly-Cookies unterstützt; Umstellung dann zusammen mit Angular)
- **Fundstelle:** `auth/tokenStorage.ts` (gleiche Keys wie Angular, bewusst für die Migration).
- **Risiko:** XSS-anfällig.
- **Vorschlag:** Als bekanntes Risiko akzeptieren, bis das Backend Cookies (HttpOnly) unterstützt; dann umstellen.

### F37 Verweise zwischen Seiten nicht zentral und nicht rechteabhängig · erledigt (2026-12-13: `institution` und `sponsor` in `EntityLink`, Bereichs-Hub nur für Admins und die Leitung dieses Bereichs, Eckdaten im Hilfeplan verlinkt; feste Links auf Klient:in und Hilfeplan (Start, Stundenberichte, Jahresbericht, Kostenträger-Detail, Bereichs-Handlungsbedarf) bauen ihren Pfad jetzt über `entityPath`; sie bleiben normale Links, weil ihre Ziele für alle Rollen offen sind, und Zeilen, die selbst Links sind, dürfen keine Namenslinks enthalten)
- **Fundstelle:** `app/entity-links.ts` (`availableEntityPages` ohne `institution`, kein `sponsor`), `services/ServiceDetailPage.tsx`, `employees/EmployeeUtilisationPanel.tsx`, `assistance-plans/AssistancePlanPage.tsx`, `assistance-plans/PlanList.tsx`, `clients/OverviewCards.tsx` (Bereichs- und Kostenträgernamen als reiner Text); feste `<Link>` an `home/HomePage.tsx`, `hour-reports/HourReportParts.tsx`, `hour-reports/YearReport.tsx`, `sponsors/SponsorDetailPage.tsx`, `institutions/InstitutionAttentionPanel.tsx`, `hours/WeekView.tsx` u. a.
- **Risiko:** Die Bereichsseite existiert, wird aber nicht verlinkt; der Hub ist nur für die Leitung dieses Bereichs offen (die Rollenstufe `leader` allein genügt nicht). Feste Links umgehen die Rechteprüfung, neue Regeln müssten überall einzeln nachgezogen werden.
- **Vorschlag:** `institution` (Admin oder Leitung dieses Bereichs) und `sponsor` (ab Leitung) in `EntityLink`, feste Links ersetzen.

### F38 Routen unter `/employees` ohne Rollenschutz · erledigt (2026-12-13: Admin für Neu, Bearbeiten, Rolle, Archiv, Rechte, „keine Fachkraft“; Leitung für Kontingente; `/sponsors` war über die Navigation ab Leitung schon geschützt)
- **Fundstelle:** `employees/EmployeesRoutes.tsx` (Neu, Bearbeiten, Rolle, Archiv, Rechte, „keine Fachkraft“ ohne `RequireRole`; Links dorthin sind für Nicht-Admins ausgeblendet).
- **Risiko:** Direktaufruf der Adresse zeigt die Seite; das Backend bleibt maßgeblich. `/sponsors` ist über die Navigation (ab Leitung) geschützt; ob Anlegen und Bearbeiten dort Admin-Sache ist, ist offen.
- **Vorschlag:** Wie bei Bereichen `RequireRole` (Admin; Kontingente ab Leitung).

### F39 Sprunglinks in „Noch offen“ zu klein · erledigt (2026-12-13: Zielfläche 44 px mobil, 32 px ab Tablet, Zeile bleibt einzeilig hoch; im Browser auf 375 und 768 geprüft)
- **Fundstelle:** `components/missing-list.tsx` (Knöpfe 20 px hoch; UX-Vorgabe `h-11` mobil).
- **Vorschlag:** Zielfläche vergrößern, ohne die einzeilige Optik zu verlieren.

### F40 Backend-Fehlertexte des Krisenplans sind englischer Klartext ohne Fehlercode · offen
- **Fundstelle:** `CrisisPlanController` (400/409/413 mit Texten wie „file is not a pdf“), `features/crisis-plans/CrisisPlanFormPage.tsx` (Abbildung per Textvergleich).
- **Risiko:** Das Frontend hängt am Wortlaut; die Regel „stabiler, maschinenlesbarer Fehlercode“ (AGENTS.md) ist nicht erfüllt.
- **Vorschlag:** Codes wie `crisis_plan.not_pdf`, `crisis_plan.too_large` einführen und in `codeMessages` abbilden.
