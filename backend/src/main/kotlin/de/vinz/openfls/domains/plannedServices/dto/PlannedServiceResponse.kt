package de.vinz.openfls.domains.plannedServices.dto

import de.vinz.openfls.domains.plannedServices.PlannedServiceStatus
import de.vinz.openfls.domains.plannedServices.entity.PlannedService
import java.time.LocalDate
import java.time.LocalDateTime

data class PlannedServiceResponse(
    val id: Long,
    val seriesId: Long,
    val assistancePlanId: Long,
    val clientId: Long,
    val institutionId: Long,
    val date: LocalDate,
    /** Ohne Uhrzeit leer. */
    val start: LocalDateTime?,
    val end: LocalDateTime?,
    val status: PlannedServiceStatus,
    val title: String,
    val content: String,
    val groupService: Boolean,
    val hourTypeId: Long?,
    val assignedEmployeeId: Long?,
    val takenOverServiceId: Long?,
    val goalIds: List<Long>,
    val categoryIds: List<Long>
) {
    companion object {
        fun from(entity: PlannedService) = PlannedServiceResponse(
            id = entity.id,
            seriesId = entity.series?.id ?: 0,
            assistancePlanId = entity.assistancePlan?.id ?: 0,
            clientId = entity.client?.id ?: 0,
            institutionId = entity.institution?.id ?: 0,
            date = entity.plannedDate,
            start = entity.start,
            end = entity.end,
            status = entity.status,
            title = entity.title,
            content = entity.content,
            groupService = entity.groupService,
            hourTypeId = entity.hourType?.id,
            assignedEmployeeId = entity.assignedEmployee?.id,
            takenOverServiceId = entity.takenOverService?.id,
            goalIds = entity.goals.map { it.id }.sorted(),
            categoryIds = entity.categories.map { it.id }.sorted()
        )
    }
}
