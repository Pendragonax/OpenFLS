package de.vinz.openfls.domains.services.dto

import java.time.LocalDateTime

/** Dauer einer erfassten Leistung je Hilfeplan und Mitarbeiter:in, nur für Auswertungen innerhalb des Services. */
data class AssistancePlanEmployeeServiceMinutesDto(
    val assistancePlanId: Long,
    val employeeId: Long,
    val start: LocalDateTime,
    val minutes: Int
)
