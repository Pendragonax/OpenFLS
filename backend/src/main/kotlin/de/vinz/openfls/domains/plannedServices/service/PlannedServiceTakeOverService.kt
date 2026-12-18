package de.vinz.openfls.domains.plannedServices.service

import de.vinz.openfls.domains.employees.service.EmployeeService
import de.vinz.openfls.domains.permissions.service.AccessService
import de.vinz.openfls.domains.plannedServices.PlannedServiceStatus
import de.vinz.openfls.domains.plannedServices.dto.PlannedServiceResponse
import de.vinz.openfls.domains.plannedServices.dto.PlannedServiceTakeOverPrefillResponse
import de.vinz.openfls.domains.plannedServices.dto.PlannedServiceTakeOverPrefillResult
import de.vinz.openfls.domains.plannedServices.dto.PlannedServiceTakeOverRequest
import de.vinz.openfls.domains.plannedServices.dto.PlannedServiceTakeOverResult
import de.vinz.openfls.domains.plannedServices.entity.PlannedService
import de.vinz.openfls.domains.services.dto.ServiceCreateRequest
import de.vinz.openfls.domains.services.dto.ServiceCreateResult
import de.vinz.openfls.domains.services.service.ServiceService
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional

/**
 * Übernahme einer geplanten Leistung: Eine Person mit Schreibrecht im Bereich erfasst die Leistung (vorbelegt aus der Planung,
 * in allen Feldern änderbar). Danach gilt der Termin als übernommen und ist für niemanden mehr übernehmbar.
 */
@Service
class PlannedServiceTakeOverService(
    private val plannedServiceService: PlannedServiceService,
    private val serviceService: ServiceService,
    private val employeeService: EmployeeService,
    private val accessService: AccessService
) {

    @Transactional(readOnly = true)
    fun getPrefillById(id: Long): PlannedServiceTakeOverPrefillResult {
        val planned = (if (id > 0) plannedServiceService.getEntityById(id) else null)
            ?: return PlannedServiceTakeOverPrefillResult.NotFound
        if (!accessService.canWriteEntries(planned.institution?.id ?: 0)) return PlannedServiceTakeOverPrefillResult.Forbidden
        when (planned.status) {
            PlannedServiceStatus.TAKEN_OVER -> return PlannedServiceTakeOverPrefillResult.AlreadyTakenOver
            PlannedServiceStatus.CANCELLED -> return PlannedServiceTakeOverPrefillResult.Cancelled
            PlannedServiceStatus.OPEN -> Unit
        }

        val response = PlannedServiceResponse.from(planned)
        val hourTypeReset = planned.hourType != null && !isHourTypeInPlan(planned)
        return PlannedServiceTakeOverPrefillResult.Success(
            PlannedServiceTakeOverPrefillResponse(if (hourTypeReset) response.copy(hourTypeId = null) else response, hourTypeReset)
        )
    }

    @Transactional
    fun takeOver(id: Long, request: PlannedServiceTakeOverRequest): PlannedServiceTakeOverResult {
        val planned = (if (id > 0) plannedServiceService.getEntityByIdForUpdate(id) else null)
            ?: return PlannedServiceTakeOverResult.NotFound
        if (!accessService.canWriteEntries(planned.institution?.id ?: 0)) return PlannedServiceTakeOverResult.Forbidden
        when (planned.status) {
            PlannedServiceStatus.TAKEN_OVER -> return PlannedServiceTakeOverResult.AlreadyTakenOver
            PlannedServiceStatus.CANCELLED -> return PlannedServiceTakeOverResult.Cancelled
            PlannedServiceStatus.OPEN -> Unit
        }

        val created = when (val result = serviceService.create(request.toServiceRequest(planned))) {
            is ServiceCreateResult.Success -> result.response
            ServiceCreateResult.Forbidden -> return PlannedServiceTakeOverResult.Forbidden
            ServiceCreateResult.ClientArchived -> return PlannedServiceTakeOverResult.ClientArchived
            ServiceCreateResult.InvalidTimeRange -> return PlannedServiceTakeOverResult.InvalidTimeRange
            ServiceCreateResult.HourTypeNotFound -> return PlannedServiceTakeOverResult.ReferenceNotFound("hour type not found")
            ServiceCreateResult.GoalNotFound -> return PlannedServiceTakeOverResult.ReferenceNotFound("goal not found")
            ServiceCreateResult.CategoryNotFound -> return PlannedServiceTakeOverResult.ReferenceNotFound("category not found")
            ServiceCreateResult.ClientNotFound, ServiceCreateResult.AssistancePlanNotFound, ServiceCreateResult.InstitutionNotFound ->
                return PlannedServiceTakeOverResult.NotFound
        }

        val takenOverService = serviceService.getEntityById(created.id)
            ?: throw IllegalStateException("created service ${created.id} not found")
        val taker = employeeService.getEntityById(accessService.getId())
            ?: throw IllegalStateException("current user not found")
        plannedServiceService.markTakenOver(planned, takenOverService, taker)
        return PlannedServiceTakeOverResult.Success(created)
    }

    private fun isHourTypeInPlan(planned: PlannedService): Boolean =
        planned.assistancePlan?.containsHourType(planned.hourType?.id) == true

    private fun PlannedServiceTakeOverRequest.toServiceRequest(planned: PlannedService) = ServiceCreateRequest(
        start = start,
        end = end,
        title = title,
        content = content,
        unfinished = unfinished,
        groupService = groupService,
        clientId = planned.client?.id ?: 0,
        institutionId = planned.institution?.id ?: 0,
        assistancePlanId = planned.assistancePlan?.id ?: 0,
        hourTypeId = hourTypeId,
        goals = goals,
        categorys = categorys
    )
}
