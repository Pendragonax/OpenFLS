package de.vinz.openfls.logging

import de.vinz.openfls.logback.PerformanceLogbackFilter
import org.slf4j.Logger
import org.slf4j.LoggerFactory
import org.slf4j.event.Level
import org.springframework.security.core.context.SecurityContextHolder
import org.springframework.security.oauth2.jwt.Jwt

/**
 * Central logging facade. Its methods deliberately accept only identifiers and
 * fixed event names; request payloads and credentials must never be passed to it.
 *
 * Exception details are handled by [error]: it always attaches the [Throwable] so
 * Logback renders a stacktrace, records the exception type and its root cause, and
 * adds a sanitized exception message for triage.
 */
object StructuredLog {
    private val auditLogger = LoggerFactory.getLogger("de.vinz.openfls.audit")
    private val httpLogger = LoggerFactory.getLogger("de.vinz.openfls.http")
    private val validationLogger = LoggerFactory.getLogger("de.vinz.openfls.validation")

    /** MDC keys populated per request by `RequestLoggingFilter`. */
    const val MDC_CORRELATION_ID = "correlation_id"
    const val MDC_HTTP_METHOD = "http.method"
    const val MDC_HTTP_PATH = "http.path"
    const val MDC_USER_ID = "user_id"

    private const val MAX_CAUSE_DEPTH = 20
    private const val MAX_FIELD_LENGTH = 300
    private val CONTROL_CHARACTERS = Regex("[\\p{Cc}\\p{Zl}\\p{Zp}]")

    /**
     * Exception types that represent an expected, already-handled outcome (bad input,
     * missing permission, violated business rule). They are logged at `WARN`; every
     * other exception is treated as an unexpected fault and logged at `ERROR`. Both
     * cases carry the full stacktrace.
     */
    private val EXPECTED_EXCEPTION_TYPES = setOf(
        "java.lang.IllegalArgumentException",
        "java.util.NoSuchElementException",
        "org.springframework.security.access.AccessDeniedException",
        "org.springframework.web.server.ResponseStatusException",
    )

    fun audit(
        eventName: String,
        outcome: String,
        objectType: String? = null,
        objectId: String? = null,
        extra: Map<String, Any> = emptyMap(),
    ) {
        emit(auditLogger, Level.INFO, eventName, outcome, eventName, objectType, objectId, extra)
    }

    /** Lifecycle or operational event without request context (e.g. application start). */
    fun event(logger: Logger, eventName: String, outcome: String) {
        emit(logger, Level.INFO, eventName, outcome, eventName)
    }

    fun request(method: String, path: String, status: Int, durationMs: Long) {
        val outcome = when {
            status >= 500 -> "failure"
            status >= 400 -> "denied"
            else -> "success"
        }
        val level = when {
            status >= 500 -> Level.ERROR
            status >= 400 -> Level.WARN
            else -> Level.INFO
        }
        val safeMethod = safe(method)
        val safePath = safe(path)
        emit(
            httpLogger, level, "http.request.completed", outcome,
            "$safeMethod $safePath -> $status in $durationMs ms",
            extra = mapOf("http.method" to safeMethod, "http.path" to safePath, "http.status" to status, "duration_ms" to durationMs),
        )
    }

    /**
     * Records the duration of an operation for the performance log. Calls at or above
     * [slowThresholdMs] are logged at `INFO` (visible in production), all others at `DEBUG`.
     */
    fun performance(logger: Logger, operation: String, durationMs: Long, slowThresholdMs: Long) {
        val slow = durationMs >= slowThresholdMs
        emit(
            logger, if (slow) Level.INFO else Level.DEBUG, "performance.operation.timed", "success",
            "${PerformanceLogbackFilter.PERFORMANCE_FILTER_STRING} ${safe(operation)} took $durationMs ms",
            extra = mapOf("operation" to safe(operation), "duration_ms" to durationMs, "slow" to slow),
        )
    }

    fun validationFailure(field: String) {
        val safeField = safe(field)
        emit(
            validationLogger, Level.WARN, "input.validation.failed", "failure",
            "Validation failed for field $safeField", extra = mapOf("field" to safeField),
        )
    }

    /**
     * Logs a failed operation with its exception. The [exception] is attached as cause so
     * Logback renders the stacktrace and the JSON layout derives `exception.type`,
     * `exception.root_type` and `exception.stacktrace`. Known, expected exception types are
     * logged at `WARN`, everything else at `ERROR`.
     */
    fun error(logger: Logger, eventName: String, exception: Throwable) {
        val expected = isExpected(exception) || isExpected(rootCause(exception))
        emit(
            logger, if (expected) Level.WARN else Level.ERROR, eventName, "failure",
            "${safe(eventName)} failed",
            extra = mapOf(
                "exception.message" to safe(ExceptionMessageSanitizer.sanitize(exception.javaClass.name, exception.message) ?: "none"),
            ),
            throwable = exception,
        )
    }

    private fun emit(
        logger: Logger,
        level: Level,
        eventName: String,
        outcome: String,
        message: String,
        objectType: String? = null,
        objectId: String? = null,
        extra: Map<String, Any> = emptyMap(),
        throwable: Throwable? = null,
    ) {
        if (!logger.isEnabledForLevel(level)) return
        var builder = logger.atLevel(level).setMessage(message)
            .addKeyValue("event_name", safe(eventName))
            .addKeyValue("outcome", safe(outcome))
        currentActorId()?.let { builder = builder.addKeyValue("user_id", it) }
        objectType?.let { builder = builder.addKeyValue("object_type", safe(it)) }
        objectId?.let { builder = builder.addKeyValue("object_id", safe(it)) }
        extra.forEach { (key, value) -> builder = builder.addKeyValue(key, value) }
        throwable?.let { builder = builder.setCause(it) }
        builder.log()
    }

    private fun isExpected(throwable: Throwable): Boolean {
        val name = throwable.javaClass.name
        return name in EXPECTED_EXCEPTION_TYPES ||
            (name.startsWith("de.vinz.openfls.") && name.endsWith("Exception"))
    }

    private fun rootCause(throwable: Throwable): Throwable {
        var current = throwable
        var depth = 0
        while (current.cause != null && current.cause !== current && depth < MAX_CAUSE_DEPTH) {
            current = current.cause!!
            depth++
        }
        return current
    }

    /** Id of the authenticated user (JWT claim `id`) or null when nobody is authenticated. */
    fun currentActorId(): String? = try {
        val principal = SecurityContextHolder.getContext().authentication?.principal
        (principal as? Jwt)?.getClaimAsString("id")?.takeIf { it.matches(Regex("\\d+")) }
    } catch (_: RuntimeException) {
        null
    }

    /** Entfernt Steuerzeichen (Log-Injection in der Console) und kuerzt; JSON maskiert den Rest. */
    private fun safe(value: String): String = value.replace(CONTROL_CHARACTERS, "_").take(MAX_FIELD_LENGTH)
}
