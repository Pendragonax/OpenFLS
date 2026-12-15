package de.vinz.openfls.domains.clients.service

import de.vinz.openfls.common.time.TimeDoubleService
import de.vinz.openfls.domains.assistancePlans.dto.AssistancePlanPhase
import de.vinz.openfls.domains.assistancePlans.entity.AssistancePlanHourMode
import de.vinz.openfls.domains.assistancePlans.service.AssistancePlanPreviewService
import de.vinz.openfls.domains.clients.dto.ClientProjectionAvailability
import de.vinz.openfls.domains.clients.dto.ClientProjectionPeriod
import de.vinz.openfls.domains.clients.dto.ClientProjectionResponse
import de.vinz.openfls.domains.clients.dto.ClientProjectionResult
import de.vinz.openfls.domains.permissions.service.AccessService
import de.vinz.openfls.domains.services.service.ServiceService
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import java.time.Clock
import java.time.LocalDate

/**
 * Hochrechnung bis zum Ende des Hilfeplans bzw. Kalenderjahres. Sie ist teurer als der Rest der
 * Übersicht und wird deshalb nur auf Anfrage berechnet. Gelesen werden darf sie von allen, die die
 * Dokumentation der Klient:in lesen dürfen (wie der Hilfeplan-Abschnitt der Übersicht).
 */
@Service
class ClientProjectionService(
    private val clientService: ClientService,
    private val accessService: AccessService,
    private val assistancePlanPreviewService: AssistancePlanPreviewService,
    private val serviceService: ServiceService,
    private val clock: Clock
) {

    @Transactional(readOnly = true)
    fun getProjection(clientId: Long, period: ClientProjectionPeriod): ClientProjectionResult {
        val institutionId = clientService.getById(
            id = clientId,
            includeArchived = true,
            leadingInstitutionIds = emptyList()
        )?.institution?.id ?: return ClientProjectionResult.NotFound

        val isLeader = accessService.isLeader(institutionId)
        val canRead = accessService.isAdmin() || isLeader || accessService.isAffiliated(institutionId) ||
            accessService.getReadRightsInstitutionIds().contains(institutionId)
        if (!canRead) {
            return ClientProjectionResult.Forbidden
        }

        val today = LocalDate.now(clock)
        val plan = assistancePlanPreviewService
            .getPreviewsByClientIdAndEmployeeId(clientId, accessService.getId(), accessService.isAdmin() || isLeader)
            .firstOrNull { it.phase == AssistancePlanPhase.ACTIVE }
            ?: return ClientProjectionResult.Success(unavailable(period, today, ClientProjectionAvailability.NO_RUNNING_PLAN))

        val rangeStart = if (period == ClientProjectionPeriod.YEAR) maxOf(plan.start, LocalDate.of(today.year, 1, 1)) else plan.start
        val rangeEnd = if (period == ClientProjectionPeriod.YEAR) minOf(plan.end, LocalDate.of(today.year, 12, 31)) else plan.end

        val exact = plan.hourMode == AssistancePlanHourMode.EXACT
        val weeklyFrom = TimeDoubleService.convertTimeDoubleToDouble(if (exact) plan.approvedHoursPerWeek else plan.approvedHoursFrom) * 60
        val weeklyTill = TimeDoubleService.convertTimeDoubleToDouble(if (exact) plan.approvedHoursPerWeek else plan.approvedHoursTo) * 60

        val calculation = ClientProjectionCalculator.calculate(
            rangeStart = rangeStart,
            rangeEnd = rangeEnd,
            today = today,
            weeklyFromMinutes = weeklyFrom,
            weeklyTillMinutes = weeklyTill,
            executed = serviceService.getMinutesByAssistancePlanIdAndPeriod(plan.id, rangeStart, today)
        ) ?: return ClientProjectionResult.Success(
            unavailable(period, today, ClientProjectionAvailability.TOO_LITTLE_DATA, rangeStart, rangeEnd)
        )

        return ClientProjectionResult.Success(
            ClientProjectionResponse(
                availability = ClientProjectionAvailability.AVAILABLE,
                period = period,
                rangeStart = rangeStart,
                rangeEnd = rangeEnd,
                today = today,
                hourMode = plan.hourMode,
                longTerm = calculation.longTerm,
                recent = calculation.recent,
                sollEndFromMinutes = calculation.sollEndFromMinutes,
                sollEndTillMinutes = calculation.sollEndTillMinutes,
                points = calculation.points
            )
        )
    }

    private fun unavailable(
        period: ClientProjectionPeriod,
        today: LocalDate,
        availability: ClientProjectionAvailability,
        rangeStart: LocalDate? = null,
        rangeEnd: LocalDate? = null
    ) = ClientProjectionResponse(
        availability = availability,
        period = period,
        rangeStart = rangeStart,
        rangeEnd = rangeEnd,
        today = today,
        hourMode = null,
        longTerm = null,
        recent = null,
        sollEndFromMinutes = null,
        sollEndTillMinutes = null,
        points = emptyList()
    )
}
