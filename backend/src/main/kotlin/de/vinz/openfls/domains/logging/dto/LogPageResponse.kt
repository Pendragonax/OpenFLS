package de.vinz.openfls.domains.logging.dto

data class LogPageResponse(
    val content: List<LogEntryResponse>,
    val page: Int,
    val size: Int,
    val totalElements: Long,
    val totalPages: Int,
    val hasNext: Boolean,
    /** `true`, wenn wegen der Datenmenge nicht alle gewaehlten Tage durchsucht wurden (neueste zuerst). */
    val limited: Boolean = false,
    /** Aeltester tatsaechlich durchsuchter Tag (`YYYY-MM-DD`), nur gesetzt wenn [limited]. */
    val oldestScannedDay: String? = null
)
