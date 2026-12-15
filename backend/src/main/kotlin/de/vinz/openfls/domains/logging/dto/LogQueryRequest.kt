package de.vinz.openfls.domains.logging.dto

data class LogQueryRequest(
    val from: String? = null,
    val to: String? = null,
    val query: String? = null,
    val level: String? = null,
    val logger: String? = null,
    val thread: String? = null,
    /** Event name prefix, e.g. `http.` matches `http.request.completed`. */
    val eventName: String? = null,
    val outcome: String? = null,
    val userId: String? = null,
    val correlationId: String? = null,
    /** Hides framework entries: only loggers below `de.vinz.openfls` match. */
    val onlyApplication: Boolean = false,
    val all: Boolean = false
)
