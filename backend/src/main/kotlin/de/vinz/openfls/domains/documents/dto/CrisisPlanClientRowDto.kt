package de.vinz.openfls.domains.documents.dto

import java.time.LocalDate
import java.time.LocalDateTime

/** Eine nicht archivierte Klient:in mit den Metadaten ihres Krisenplans, `issuedOn` ist `null` ohne Plan. */
data class CrisisPlanClientRowDto(
    val clientId: Long,
    val firstName: String,
    val lastName: String,
    val institutionId: Long,
    val institutionName: String,
    val issuedOn: LocalDate?,
    val lastReviewedAt: LocalDateTime?
)
