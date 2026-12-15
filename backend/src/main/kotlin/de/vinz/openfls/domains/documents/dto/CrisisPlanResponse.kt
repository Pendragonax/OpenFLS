package de.vinz.openfls.domains.documents.dto

import java.time.LocalDate
import java.time.LocalDateTime

/** Krisenplan einer Klient:in ohne Inhalt; ohne Plan sind alle Angaben außer [status] leer. */
data class CrisisPlanResponse(
    val status: CrisisPlanStatus,
    val fileName: String?,
    val sizeBytes: Long?,
    val issuedOn: LocalDate?,
    val lastReviewedAt: LocalDateTime?,
    val lastReviewedBy: String?,
    val uploadedAt: LocalDateTime?,
    val uploadedBy: String?,
    val nextReviewDue: LocalDate?,
    val daysOverdue: Long
)
