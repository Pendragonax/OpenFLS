package de.vinz.openfls.domains.plannedServices.dto

import java.time.LocalDate
import java.time.LocalDateTime

/** Offener geplanter Termin für die Wochenauswertung der Zuteilungen (service-intern): Zeitpunkt und Zuweisung, nie der Inhalt. */
data class PlannedServiceOpenSlotDto(
    val assistancePlanId: Long,
    val assignedEmployeeId: Long?,
    val date: LocalDate,
    val start: LocalDateTime?,
    val end: LocalDateTime?
)
