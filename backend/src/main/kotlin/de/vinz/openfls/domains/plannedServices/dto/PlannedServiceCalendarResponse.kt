package de.vinz.openfls.domains.plannedServices.dto

import de.vinz.openfls.domains.plannedServices.PlannedServiceStatus
import java.time.LocalDate
import java.time.LocalDateTime

/** Eine Kalenderwoche (Montag bis Sonntag): links die Planung, rechts die erfassten Leistungen. */
data class PlannedServiceCalendarResponse(
    val weekStart: LocalDate,
    val weekEnd: LocalDate,
    val plannedServices: List<PlannedServiceCalendarItemResponse>,
    val services: List<PlannedServiceCalendarServiceResponse>
)

/** `missed`: offen und das Ende liegt in der Vergangenheit. `takenOverBy…`: wer den Termin übernommen hat. */
data class PlannedServiceCalendarItemResponse(
    val id: Long,
    val seriesId: Long,
    val date: LocalDate,
    /** Ohne Uhrzeit leer. */
    val start: LocalDateTime?,
    val end: LocalDateTime?,
    val status: PlannedServiceStatus,
    val missed: Boolean,
    val title: String,
    val clientId: Long,
    val clientName: String,
    val assistancePlanId: Long,
    val institutionId: Long,
    val assignedEmployeeId: Long?,
    val assignedEmployeeName: String?,
    val takenOverServiceId: Long?,
    val takenOverByEmployeeId: Long?,
    val takenOverByEmployeeName: String?
)

/** `plannedServiceId`: der geplante Termin, den diese Leistung übernommen hat; ohne Wert ist sie ungeplant. */
data class PlannedServiceCalendarServiceResponse(
    val id: Long,
    val start: LocalDateTime,
    val end: LocalDateTime,
    val title: String,
    val clientId: Long,
    val clientName: String,
    val assistancePlanId: Long,
    val institutionId: Long,
    val employeeId: Long,
    val employeeName: String,
    val plannedServiceId: Long?
)
