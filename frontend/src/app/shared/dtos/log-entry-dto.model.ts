export interface LogEntryDto {
  timestamp: string;
  level: string;
  logger: string;
  thread: string;
  message: string;
  /** Multi-line exception stacktrace for this entry, or absent/null when there is none. */
  stacktrace?: string | null;
  /** Stabiler Ereignisname (z. B. `http.request.completed`), bei Freitext-Einträgen leer. */
  eventName?: string | null;
  /** `success`, `failure`, `denied`, `cancelled` oder `unknown`. */
  outcome?: string | null;
  /** Gruppiert alle Einträge eines Requests. */
  correlationId?: string | null;
  userId?: string | null;
  objectType?: string | null;
  objectId?: string | null;
  httpMethod?: string | null;
  httpPath?: string | null;
  httpStatus?: number | null;
  durationMs?: number | null;
  exceptionType?: string | null;
  /** Bereinigte Meldung (Nutzdaten serverseitig maskiert). */
  exceptionMessage?: string | null;
  exceptionRootType?: string | null;
}

export interface LogSettingsDto {
  rootLevel: string;
  classLevels: {logger: string; level: string | null}[];
}
