package de.vinz.openfls.logging

/**
 * Entfernt Texte aus Exception-Meldungen, die Nutzdaten enthalten koennen. Datenbank-, Validierungs-
 * und JSON-Exceptions zitieren Werte (`Key (email)=(…)`, SQL mit Parametern, Ausschnitte des
 * Request-Bodys); sie stehen sonst im Klartext in `exception.message` und im Stacktrace.
 * Von der Fachlichkeit erzeugte Meldungen bleiben lesbar, werden aber gekuerzt.
 */
object ExceptionMessageSanitizer {
    const val MASKED = "[message masked]"
    private const val MAX_LENGTH = 300

    private val SENSITIVE_PREFIXES = listOf(
        "java.sql.",
        "javax.sql.",
        "org.springframework.dao.",
        "org.springframework.jdbc.",
        "org.springframework.orm.",
        "org.hibernate.",
        "jakarta.persistence.",
        "jakarta.validation.",
        "org.springframework.validation.",
        "org.springframework.web.bind.",
        "org.springframework.web.method.annotation.",
        "org.springframework.web.multipart.",
        "org.springframework.beans.",
        "org.springframework.core.convert.",
        "org.springframework.http.converter.",
        "com.fasterxml.jackson.",
        "com.mysql.",
        "org.mariadb.",
        "org.postgresql.",
    )

    /** Einzelne Typen, deren Meldung eine Eingabe zitiert (`For input string: "…"`, Benutzername). */
    private val SENSITIVE_TYPES = setOf(
        "java.lang.NumberFormatException",
        "java.time.format.DateTimeParseException",
        "org.springframework.security.core.userdetails.UsernameNotFoundException",
    )

    fun isSensitive(className: String): Boolean = className in SENSITIVE_TYPES || SENSITIVE_PREFIXES.any { className.startsWith(it) }

    /** Gibt die Meldung fuer das Log zurueck (maskiert oder gekuerzt); `null` bleibt `null`. */
    fun sanitize(className: String, message: String?): String? = when {
        message == null -> null
        isSensitive(className) -> MASKED
        message.length > MAX_LENGTH -> message.take(MAX_LENGTH) + "…"
        else -> message
    }
}
