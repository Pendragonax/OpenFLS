package de.vinz.openfls.domains.logging.dto

/** Ergebnis des Loeschens technischer Logs. Die Datei des heutigen Tages wird nie veraendert. */
data class LogDeleteResponse(
    val deletedFiles: Int,
    /** Tagesdateien, aus denen nur Eintraege bis zum gewaehlten Eintrag entfernt wurden. */
    val rewrittenFiles: Int,
    /** `true`, wenn die Anfrage den heutigen Tag betraf, dessen Datei aber erhalten blieb. */
    val todayKept: Boolean
)
