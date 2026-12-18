package de.vinz.openfls.domains.plannedServices.dto

import de.vinz.openfls.domains.plannedServices.PlannedServiceRecurrenceType
import de.vinz.openfls.domains.plannedServices.PlannedServiceScope
import de.vinz.openfls.domains.services.dto.IdReferenceRequest
import jakarta.validation.constraints.Max
import jakarta.validation.constraints.Min
import jakarta.validation.constraints.Size
import java.time.DayOfWeek
import java.time.LocalDate
import java.time.LocalTime

/**
 * Ändert einen nicht übernommenen Termin (THIS) oder die offenen Termine ab ihm bzw. der ganzen Serie. Der Hilfeplan bleibt fest.
 * - THIS: `date` verschiebt den Termin; Wiederholungsfelder werden ignoriert.
 * - THIS_AND_FOLLOWING: Die Regel gilt ab dem Tag des Termins (Serie wird dort geteilt); `date` wird ignoriert.
 * - ALL: Die Regel gilt ab Serienbeginn; `date` wird ignoriert.
 * Übernommene und abgesagte Termine bleiben unberührt; ihre Tage werden nicht neu erzeugt.
 */
data class PlannedServiceUpdateRequest(
    val scope: PlannedServiceScope = PlannedServiceScope.THIS,
    val date: LocalDate = LocalDate.now(),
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
