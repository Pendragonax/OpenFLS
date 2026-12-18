package de.vinz.openfls.domains.plannedServices.dto

import de.vinz.openfls.domains.plannedServices.PlannedServiceRecurrenceType
import de.vinz.openfls.domains.services.dto.IdReferenceRequest
import jakarta.validation.constraints.Max
import jakarta.validation.constraints.Min
import jakarta.validation.constraints.Size
import java.time.DayOfWeek
import java.time.LocalDate
import java.time.LocalTime

/**
 * Legt einen Termin oder eine Serie an. `date` ist der erste Termin. Bei Wiederholung gilt `intervalCount` als Tage (DAILY) bzw.
 * Wochen (WEEKLY); bei WEEKLY ohne `weekdays` gilt der Wochentag von `date`. `seriesUntil` ist Pflicht bei Wiederholung und
 * höchstens das Ende des Hilfeplans.
 */
data class PlannedServiceCreateRequest(
    val assistancePlanId: Long = 0,
    val date: LocalDate = LocalDate.now(),
    /** Uhrzeit optional: beide leer = Termin ohne Uhrzeit (wird erst bei der Übernahme festgelegt). */
    val startTime: LocalTime? = null,
    val endTime: LocalTime? = null,
    val recurrenceType: PlannedServiceRecurrenceType = PlannedServiceRecurrenceType.NONE,

    @field:Min(1) @field:Max(365)
    val intervalCount: Int = 1,
    val weekdays: Set<DayOfWeek> = emptySet(),
    val seriesUntil: LocalDate? = null,

    @field:Size(max = 64)
    val title: String = "",

    @field:Size(max = 1024)
    val content: String = "",

    val groupService: Boolean = false,
    val hourTypeId: Long? = null,
    val assignedEmployeeId: Long? = null,
    val goals: List<IdReferenceRequest> = emptyList(),
    val categorys: List<IdReferenceRequest> = emptyList()
)
