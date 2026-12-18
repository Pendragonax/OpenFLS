package de.vinz.openfls.domains.plannedServices.dto

import de.vinz.openfls.domains.plannedServices.PlannedServiceStatus
import java.time.LocalDate
import java.time.LocalDateTime

/** Lesemodell für den Planungskalender (service-intern): Zeit, Titel, Status und Beteiligte, nie der Inhalt. */
data class PlannedServiceCalendarDto(
    val id: Long,
    val seriesId: Long,
    val date: LocalDate,
    val start: LocalDateTime?,
    val end: LocalDateTime?,
    val status: PlannedServiceStatus,
    val title: String,
    val clientId: Long,
    val clientFirstName: String,
    val clientLastName: String,
    val assistancePlanId: Long,
    val institutionId: Long,
    val assignedEmployeeId: Long?,
    val assignedEmployeeFirstname: String?,
    val assignedEmployeeLastname: String?,
    val takenOverServiceId: Long?,
    val takenOverByEmployeeId: Long?,
    val takenOverByEmployeeFirstname: String?,
    val takenOverByEmployeeLastname: String?
)
