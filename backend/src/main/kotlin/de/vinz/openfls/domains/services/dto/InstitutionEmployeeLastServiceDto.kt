package de.vinz.openfls.domains.services.dto

import java.time.LocalDateTime

/** Beginn der letzten Leistung einer Fachkraft in einem Bereich, nur für Auswertungen innerhalb eines Services. */
data class InstitutionEmployeeLastServiceDto(
    val employeeId: Long,
    val lastStart: LocalDateTime
)
