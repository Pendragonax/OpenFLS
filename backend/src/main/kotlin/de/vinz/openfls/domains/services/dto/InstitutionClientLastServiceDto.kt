package de.vinz.openfls.domains.services.dto

import java.time.LocalDateTime

/** Beginn der letzten Leistung einer Klient:in, nur für Auswertungen innerhalb eines Services. */
data class InstitutionClientLastServiceDto(
    val clientId: Long,
    val lastStart: LocalDateTime
)
