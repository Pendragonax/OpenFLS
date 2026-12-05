# Logging Guide für OpenFLS

Dieser Guide definiert verbindliche Regeln für neues und geändertes Logging in OpenFLS. Er gilt für Backend, Frontend, Integrationen, Betriebslogs sowie Audit- und Security-Logs.

## Grundsätze

- Logs dienen der Fehleranalyse, Betriebsüberwachung, Sicherheitsanalyse und nachvollziehbaren Fachprozessen.
- Vor jedem neuen Logeintrag ist der Zweck zu klären: Diagnose, Betrieb, Security oder Audit.
- Es wird so viel wie nötig und so wenig wie möglich protokolliert. Personenbezogene und besonders schützenswerte Daten werden minimiert.
- Fachliche Audit-Ereignisse werden nicht durch technische Diagnose-Logs ersetzt.
- Logs sind strukturierte, maschinenlesbare Ereignisse und keine Sammlung beliebiger Debug-Ausgaben.
- Zeitstempel werden in UTC und ISO-8601 mit Millisekunden gespeichert.

## Was protokolliert werden muss

Mindestens zu erfassen sind:

- erfolgreiche und fehlgeschlagene Anmeldungen,
- fehlgeschlagene Autorisierungs- und Berechtigungsprüfungen,
- Session-, Token- und CSRF-Fehler,
- Eingabe- und Ausgabevalidierungsfehler,
- Anwendungs-, Datenbank-, Datei-, Netzwerk- und Fremdsystemfehler,
- Start, Shutdown und Initialisierung wichtiger Komponenten,
- Änderungen an sicherheits- oder betriebsrelevanter Konfiguration,
- Admin-Aktionen und Änderungen an Rollen und Berechtigungen,
- Importe, Exporte und Zugriffe auf besonders schützenswerte Daten,
- fachlich relevante Änderungen an Dokumentationen, Hilfeplänen, Leistungen und Abrechnungsdaten,
- verdächtige oder fachlich unplausible Abläufe.

Nicht jede erfolgreiche Standardabfrage benötigt einen eigenen Logeintrag. Für fachliche Nachvollziehbarkeit ist jedoch ein separates Audit-Ereignis zu verwenden.

## Pflichtfelder eines Ereignisses

Jeder relevante Eintrag enthält, soweit verfügbar:

| Feld | Bedeutung |
| --- | --- |
| `timestamp` | UTC-Zeitpunkt des Ereignisses bzw. der Protokollierung |
| `level` | `TRACE`, `DEBUG`, `INFO`, `WARN`, `ERROR` |
| `event_name` | stabiler, punktierter Ereignisname, z. B. `user.login.failed` |
| `outcome` | `success`, `failure`, `denied`, `cancelled` oder `unknown` |
| `message` | kurze menschenlesbare Zusammenfassung |
| `service` / `application` | erzeugender Dienst und Anwendung |
| `logger` | technische Quelle bzw. Klasse |
| `correlation_id` | Zuordnung zu einem Request oder Vorgang |
| `trace_id` / `span_id` | Verknüpfung mit Distributed Tracing, sofern vorhanden |
| `user_id` | interne oder pseudonymisierte Benutzer-ID, niemals unnötige Klardaten |
| `object_id` | betroffene Ressource, sofern für die Rekonstruktion erforderlich |
| `exception.type` | Exception-Typ bei Fehlern |
| `exception.root_type` | Typ der Ursache (Root-Cause) bei verschachtelten Fehlern |
| `exception.message` | gekürzte, sanitisierte Exception-Nachricht; ohne Geheimnisse oder sensible Nutzdaten |
| `exception.stacktrace` | Stacktrace bei Fehlern, ohne Geheimnisse oder sensible Nutzdaten |

Felder werden flach und konsistent benannt. Neue Felder brauchen einen klaren Auswertungszweck. Die Benennung soll sich an den [OpenTelemetry Semantic Conventions](https://opentelemetry.io/docs/specs/semconv/) orientieren.

## Format und Message

- **Dateiformat:** Betriebs-, Audit- und Performance-Log werden als JSON Lines geschrieben (eine JSON-Zeile je Ereignis, `JsonLogLayout`). Felder stehen flach nebeneinander (`event_name`, `outcome`, `correlation_id`, `http.method`, `exception.stacktrace` …). Zeilenumbrüche stehen nur maskiert im JSON, dadurch kann keine Eingabe zusätzliche Logeinträge erzeugen. Die Console bleibt in Entwicklung menschenlesbar (`%msg%kvp`).
- **`correlation_id` wird immer serverseitig erzeugt**; eine vom Client gesendete `X-Correlation-ID` wird ignoriert, weil sie sich fälschen ließe. Sie steht im Response-Header.
- **Message ist ein Satz, Details sind Felder.** Die `message` fasst das Ereignis kurz zusammen (z. B. `GET /api/hour_types -> 401 in 17 ms`). Fachliche Angaben (Ereignis, Ergebnis, Akteur, Objekt, Status, Dauer) stehen **nie** als `key=value` in der Message, sondern als Felder. Sie werden über `StructuredLog` gesetzt (SLF4J-Key-Value-Paare); `correlation_id` und `http.*` kommen aus dem MDC des `RequestLoggingFilter`.
- Direkte `logger.info("event_name=…")`-Aufrufe sind nicht erlaubt; Ereignisse laufen über `StructuredLog.audit`, `StructuredLog.event`, `StructuredLog.error`, `StructuredLog.request` oder `StructuredLog.validationFailure`.
- **Ältere Logdateien** im Textformat bleiben lesbar: `LogEntryParser` liest sie weiter und befüllt die Felder aus der Message.
- Zeitstempel: UTC, ISO-8601, immer mit Millisekunden (`LogTimestamp`), dadurch auch als Text sortierbar.

## Event-Katalog

Neue Ereignisse werden hier eingetragen, bevor sie verwendet werden. Namen sind stabil, klein geschrieben und mit Punkt gegliedert (`<bereich>.<objekt>.<aktion>`).

| Ereignis | Log | Level | Zusätzliche Felder |
| --- | --- | --- | --- |
| `application.ready` | Betrieb | INFO | – |
| `http.request.completed` | Betrieb | WARN (ab Status 400), ERROR (ab 500) | `http.method`, `http.path`, `http.status`, `duration_ms` |
| `http.request.failed` | Betrieb | WARN/ERROR | `exception.*` |
| `http.state_change` | Audit | INFO | `http.status`, `duration_ms` (erfolgreiche schreibende Anfrage; Methode und Pfad stehen im MDC) |
| `input.validation.failed` | Betrieb | WARN | `field` |
| `authentication.login` | Audit | INFO | `outcome=success` mit `object_type=user`, `object_id`; `outcome=failure` bei Fehlschlag |
| `authentication.password.change` | Audit | INFO | `outcome=success` |
| `authentication.login.failed`, `authentication.password.change.failed`, `authentication.user.read.failed` | Betrieb | WARN/ERROR | `exception.*` |
| `authentication.token.rejected` | Audit | INFO | `outcome=denied` |
| `authorization.denied` | Audit | INFO | `outcome=denied` |
| `application.request.failed`, `application.request.unhandled` | Betrieb | WARN (erwartet), ERROR (unerwartet) | `exception.*` |
| `client.deleted` | Audit | INFO | `object_type=client`, `object_id` |
| `client.task.created`, `client.task.updated`, `client.task.completed`, `client.task.deleted`, `client.task.deleted.bulk` | Audit | INFO | `object_type`, `object_id` |
| `crisis_plan.uploaded`, `crisis_plan.replaced`, `crisis_plan.reviewed`, `crisis_plan.deleted` | Audit | INFO | `object_type=client`, `object_id` |
| `employee.role.changed`, `employee.password.reset`, `employee.archived`, `employee.reactivated`, `employee.deleted` | Audit | INFO | `object_type=employee`, `object_id` |
| `logging.days.read`, `logging.entries.read`, `logging.settings.read`, `logging.technical.export`, `logging.technical.delete` | Audit | INFO | – |
| `logging.level.change`, `logging.level.reset` | Audit | INFO | `object_type=logger`, `object_id` |
| `logging.level.reset_all` | Audit | INFO | – |
| `backup.status.read`, `backup.history.read` | Audit | INFO | – |
| `performance.operation.timed` | Performance | INFO ab `openfls.logging.slow-request-ms` (Standard 500), sonst DEBUG | `operation`, `duration_ms`, `slow` |

Der Test `LogEventCatalogTest` prüft, dass jeder im Code verwendete Ereignisname in dieser Tabelle steht.

`user_id` kommt aus dem angemeldeten Token: `UserContextLoggingFilter` setzt ihn nach der Authentifizierung in den MDC (sonst fehlte er bei Request- und Audit-Einträgen, die der äußere `RequestLoggingFilter` erst nach dem Request schreibt); bei Einträgen innerhalb eines Services setzt ihn `StructuredLog` direkt. `exception.type`, `exception.root_type` und `exception.stacktrace` leitet das Layout aus dem Throwable ab (auch für Framework-Logs); `exception.message` kommt sanitisiert aus `StructuredLog.error`.

## Log-Level

- `ERROR`: Der Vorgang ist fehlgeschlagen oder ein nicht automatisch behebbarer Systemfehler liegt vor.
- `WARN`: Unerwartetes, behandeltes oder risikobehaftetes Verhalten.
- `INFO`: Wichtige Lebenszyklus-, Security-, Betriebs- und fachliche Ereignisse.
- `DEBUG`: Technische Diagnoseinformationen für Entwicklung und gezielte Fehlersuche.
- `TRACE`: Sehr detaillierte, kurzfristige Analyse; nicht dauerhaft in Produktion aktivieren.

Ein Fehler darf nicht auf mehreren Schichten ohne zusätzlichen Kontext mehrfach geloggt werden. Exception-Stacktraces gehören normalerweise an die Stelle, an der der Fehler behandelt oder abschließend verworfen wird.

Im Backend erfolgt Exception-Logging zentral über `StructuredLog.error`. Diese Methode hängt die `Throwable` als Cause an, sodass Logback den vollständigen Stacktrace ausgibt (Console: `%wEx`, Datei: Feld `exception.stacktrace`). Erwartete, fachlich behandelte Exceptions (`IllegalArgumentException`, `AccessDeniedException`, projektinterne `*Exception` unterhalb von `de.vinz.openfls`) werden auf `WARN` geloggt, alle übrigen auf `ERROR`. Nicht anderweitig behandelte Exceptions fängt `GlobalExceptionHandler` (`@Order(LOWEST_PRECEDENCE)`) ab, loggt sie einmalig strukturiert und liefert dem Client einen stabilen `errorCode` samt `correlation_id` statt der rohen Exception-Nachricht.

## Rauschen

- Framework-Meldungen ohne Diagnosewert werden in `logback-spring.xml` per Logger-Level gedämpft (aktuell `WebSocketMessageBrokerStats`, `DispatcherServlet`, Tomcat `ContainerBase` auf `WARN`). Taucht neues dauerhaftes Rauschen auf, wird es dort gedämpft, nicht in der Anwendung gefiltert.
- Erfolgreiche lesende Anfragen werden nicht geloggt. Antworten ab Status 400 stehen im Betriebslog (`http.request.completed`), erfolgreiche schreibende Anfragen einmalig im Audit-Log (`http.state_change`), nicht doppelt. Zugriffe auf die Logverwaltung erzeugen nur ihren Audit-Eintrag (`logging.*`), keinen zusätzlichen Request-Eintrag in der Datei, die gerade gelesen wird.
- Zeitlich wiederkehrende Statusmeldungen gehören auf `DEBUG`.

## Was niemals im Klartext geloggt werden darf

Nicht loggen:

- Passwörter, Access-/Refresh-Tokens, Cookies und Session-IDs,
- API-Schlüssel, private Schlüssel und sonstige Secrets,
- Datenbankpasswörter oder vollständige Connection-Strings,
- Gesundheitsdaten sowie unnötige Klient:innendaten,
- vollständige Request- oder Response-Bodies,
- Zahlungs-, Bank- oder staatliche Identifikationsnummern,
- große Dokument-, Datei- oder Nachrichteninhalte,
- SQL-Statements mit sensiblen Parameterwerten.

**Exception-Texte:** Meldungen von Datenbank-, Validierungs- und JSON-Exceptions (`ExceptionMessageSanitizer`) zitieren Werte und werden deshalb im Stacktrace und in `exception.message` durch `[message masked]` ersetzt; alle anderen Meldungen werden auf 300 Zeichen gekürzt. Neue Exception-Typen mit Nutzdaten in der Meldung gehören in die Liste des Sanitizers. Unterdrückte Exceptions (`Suppressed`) stehen nicht im Log.

Wenn eine Korrelation notwendig ist, sind Werte zu maskieren, zu pseudonymisieren oder gezielt zu hashen. Maskierung muss an der Quelle erfolgen, nicht erst in der UI. Lognachrichten aus Benutzereingaben sind gegen Log-Injection zu sanitizen; Zeilenumbrüche und Steuerzeichen dürfen keine zusätzlichen Logeinträge erzeugen.

## Audit- und Security-Logs

Audit- und Security-Logs sind fachlich von technischen Diagnose-Logs zu trennen. Sie müssen:

- manipulationsgeschützt und zugriffsbeschränkt gespeichert werden,
- länger und nachvollziehbar nach den geltenden Anforderungen aufbewahrt werden,
- den Zugriff auf die Logs selbst erfassen,
- nicht über eine allgemeine technische „Alle Logs löschen“-Funktion löschbar sein.

Die Admin-Ansicht darf technische Diagnose-Logs filtern und exportieren. Löschen oder Zurücksetzen von Auditdaten braucht eine eigene Berechtigung, eine Begründung und ein weiteres Audit-Ereignis.

## Speicherung, Rotation und Betrieb

- **Container-Logs (stdout/stderr) sind begrenzt:** Alle Compose-Dateien setzen je Dienst über `x-logging` den `json-file`-Treiber mit `max-size: 10m` und `max-file: 5`. Neue Dienste übernehmen `logging: *default-logging`. Ohne Limit wüchse die Docker-Logdatei unbegrenzt.
- **nginx loggt nach stdout/stderr** (`access_log /dev/stdout`, `error_log /dev/stderr`), nicht mehr in das Volume `./logs`. Dadurch rotiert Docker auch diese Logs; im Volume liegen nur noch die Dateien des Backends. Alte `access.log`/`error.log` im Host-Verzeichnis werden nicht mehr beschrieben und können gelöscht werden.
- **Performance-Log:** Er enthält nur langsame Controller-Aufrufe (ab `openfls.logging.slow-request-ms`, Standard 500 ms) und ist damit auch bei Root-Level `INFO` gefüllt. Schnellere Aufrufe stehen nur auf `DEBUG`. Die Datei ist auf 1 GB begrenzt.

- Technische Logs werden täglich rotiert und mit Größen- bzw. Aufbewahrungsgrenzen versehen.
- Das System muss gegen Log-Fluten und volllaufende Datenträger geschützt sein.
- Logdateien und Exporte liegen außerhalb öffentlich erreichbarer Webpfade.
- Zugriffe sind rollenbasiert, insbesondere die aktuelle OpenFLS-Logverwaltung bleibt auf Admins beschränkt.
- Exporte und Backups unterliegen denselben Schutz- und Aufbewahrungsregeln wie die Quelle.
- Löschfristen werden fachlich, datenschutzrechtlich und betrieblich festgelegt; Logs dürfen weder zu früh noch unbegrenzt aufbewahrt werden.

## Spring- und Angular-Regeln

- Backend-Logs verwenden SLF4J/Logback und strukturierte Parameter statt String-Konkatenation.
- Ereignisse werden im Backend an der fachlich verantwortlichen Service-Grenze geloggt; Controller loggen keine vollständigen Nutzdaten.
- Der globale Log-Level ist standardmäßig ausreichend für Betrieb und Security. `DEBUG`/`TRACE` sind gezielte Diagnoseoptionen.
- Frontend-Logs enthalten keine Klient:innendaten, Tokens oder vollständigen API-Payloads. Erwartete Benutzerfehler gehören in die UI und nicht automatisch in `ERROR`.
- WebSocket-, Export- und Admin-Aktionen werden mit Correlation-ID und Ergebnis protokolliert.
- In der Admin-Log-Ansicht trägt jeder Eintrag die Felder aus `LogEntryResponse` (`eventName`, `outcome`, `correlationId`, `userId`, `objectType`, `objectId`, `httpMethod`, `httpPath`, `httpStatus`, `durationMs`, `exceptionType`, `exceptionRootType`) und den Stacktrace als eigenes Feld (`stacktrace`). Datei-Einträge (JSON und ältere Textzeilen) und Live-Einträge füllen dieselben Felder (Live nutzt dasselbe `JsonLogLayout`). Der ZIP-Export und das Löschen arbeiten mit dem unveränderten Originaltext der Zeilen.
- **Lesen ist begrenzt:** Eine Abfrage liest höchstens `openfls.logging.max-scan-bytes` (Standard 256 MB), neueste Tage zuerst. Darüber hinaus werden ältere Tage nicht mehr durchsucht; die Antwort trägt dann `limited` und `oldestScannedDay`, die Oberfläche zeigt einen Hinweis. Der ZIP-Export ist davon nicht betroffen.
- **Löschen berührt nie die Datei von heute**, weil Logback darin schreibt (Neuschreiben würde parallel geschriebene Einträge verlieren). Frühere Tage werden als ganze Datei gelöscht oder atomar neu geschrieben. Die Antwort (`LogDeleteResponse`) nennt gelöschte und neu geschriebene Dateien und `todayKept`; Dialog und Meldung weisen darauf hin.
- **Live-Ansicht:** `LogWebSocketPublisher` arbeitet nur, solange mindestens ein Abonnent auf `/topic/admin/logs` angemeldet ist, und serialisiert und sendet in einem eigenen Thread (Warteschlange 1000, bei Überlauf werden Live-Einträge verworfen; die Datei bleibt vollständig). Eigene Meldungen dieses Threads werden nicht erneut gesendet.
- Filter der Admin-Log-API: Zeitraum, Freitext, Level, Logger, Thread, `eventName` (Präfix), `outcome`, `userId`, `correlationId`.

### Anzeigemodell der Admin-Log-Ansicht (Zielbild, Umsetzung im Frontend offen)

- Eine Zeile zeigt Zeit (lokal), Level mit Icon und Text, Ereignis und die kurze Message. Ausklappen zeigt alle Felder und den Stacktrace; ein Knopf „Alle Einträge dieses Vorgangs“ filtert auf die `correlationId`.
- Framework-Meldungen (Logger außerhalb `de.vinz.openfls`) sind standardmäßig ausgeblendet.
- Betrieb, Audit und Performance sind getrennte Ansichten; die Live-Ansicht lässt sich pausieren.
- Neue Logging-Verträge werden als DTOs bzw. strukturierte Ereignisse dokumentiert; JPA-Entities werden nicht in Lognachrichten serialisiert.

## Review-Checkliste

Vor dem Merge prüfen:

- Ist der Zweck des Ereignisses klar?
- Sind Zeitpunkt, Quelle, Akteur, Ziel und Ergebnis erkennbar?
- Sind Correlation-/Trace-IDs vorhanden?
- Sind Secrets und personenbezogene Daten ausgeschlossen oder pseudonymisiert?
- Ist das Log-Level angemessen?
- Wird ein Audit-Ereignis benötigt?
- Gibt es Rate-Limit-, Rotations- und Aufbewahrungsfolgen?
- Ist die Änderung in Backend, Frontend und gegebenenfalls Export/API-Vertrag konsistent?

## Referenzen

- [OWASP Logging Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html)
- [NIST SP 800-92 – Guide to Computer Security Log Management](https://nvlpubs.nist.gov/nistpubs/legacy/SP/nistspecialpublication800-92.Pdf)
- [OpenTelemetry Logs Data Model](https://opentelemetry.io/docs/specs/otel/logs/data-model/)
