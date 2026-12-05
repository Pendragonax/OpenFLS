package de.vinz.openfls.domains.documents.dto

import java.time.LocalDate
import java.time.LocalDateTime

data class CrisisPlanListItemResponse(
    val clientId: Long,
    val firstName: String,
    val lastName: String,
    val institutionId: Long,
    val institutionName: String,
    val status: CrisisPlanStatus,
    val issuedOn: LocalDate?,
    val lastReviewedAt: LocalDateTime?,
    val nextReviewDue: LocalDate?,
    val daysOverdue: Long,
    /** Ob die angemeldete Person den Krisenplan dieser Klient:in hochladen, ersetzen, prüfen und löschen darf. */
    val canManage: Boolean
)
