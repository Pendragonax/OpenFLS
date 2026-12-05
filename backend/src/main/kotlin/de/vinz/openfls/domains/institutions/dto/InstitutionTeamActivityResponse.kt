package de.vinz.openfls.domains.institutions.dto

import java.time.LocalDate

/** Datum der letzten im Bereich dokumentierten Leistung einer Fachkraft. */
data class InstitutionTeamActivityResponse(
    val employeeId: Long,
    val lastServiceDate: LocalDate
)
