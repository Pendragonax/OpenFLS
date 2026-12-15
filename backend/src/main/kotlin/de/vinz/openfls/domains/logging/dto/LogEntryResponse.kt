package de.vinz.openfls.domains.logging.dto

data class LogEntryResponse(
    val timestamp: String,
    val level: String,
    val logger: String,
    val thread: String,
    val message: String,
    /** Multi-line exception stacktrace belonging to this entry, or null when there is none. */
    val stacktrace: String? = null,
    /** Stable, dotted event name (e.g. `http.request.completed`), or null for free-text entries. */
    val eventName: String? = null,
    /** `success`, `failure`, `denied`, `cancelled` or `unknown`; null for free-text entries. */
    val outcome: String? = null,
    /** Groups all entries of one request. */
    val correlationId: String? = null,
    val userId: String? = null,
    val objectType: String? = null,
    val objectId: String? = null,
    val httpMethod: String? = null,
    val httpPath: String? = null,
    val httpStatus: Int? = null,
    val durationMs: Long? = null,
    val exceptionType: String? = null,
    /** Bereinigte Meldung der Exception (Nutzdaten maskiert, siehe `ExceptionMessageSanitizer`). */
    val exceptionMessage: String? = null,
    val exceptionRootType: String? = null
)
