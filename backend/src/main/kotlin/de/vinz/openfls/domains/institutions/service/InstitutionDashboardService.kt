package de.vinz.openfls.domains.institutions.service

import de.vinz.openfls.common.time.TimeDoubleService
import de.vinz.openfls.domains.assistancePlans.dto.AssistancePlanEndWarning
import de.vinz.openfls.domains.assistancePlans.dto.AssistancePlanHoursStatus
import de.vinz.openfls.domains.assistancePlans.dto.AssistancePlanPhase
import de.vinz.openfls.domains.assistancePlans.dto.AssistancePlanPreviewListResult
import de.vinz.openfls.domains.assistancePlans.dto.AssistancePlanPreviewResponse
import de.vinz.openfls.domains.assistancePlans.service.AssistancePlanPreviewService
import de.vinz.openfls.domains.assistancePlans.service.AssistancePlanSettingsService
import de.vinz.openfls.domains.contingents.dto.ContingentExpectedMinutesDto
import de.vinz.openfls.domains.contingents.dto.EmployeeContingentEvaluationResponse
import de.vinz.openfls.domains.contingents.service.ContingentEvaluationService
import de.vinz.openfls.domains.institutions.dto.InstitutionAttentionItemResponse
import de.vinz.openfls.domains.institutions.dto.InstitutionAttentionReason
import de.vinz.openfls.domains.institutions.dto.InstitutionContingentRowResponse
import de.vinz.openfls.domains.institutions.dto.InstitutionDashboardResponse
import de.vinz.openfls.domains.institutions.dto.InstitutionDashboardResult
import de.vinz.openfls.domains.institutions.dto.InstitutionPlanSummaryResponse
import de.vinz.openfls.domains.institutions.dto.InstitutionTeamActivityResponse
import de.vinz.openfls.domains.permissions.service.AccessService
import de.vinz.openfls.domains.services.service.ServiceService
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import de.vinz.openfls.domains.documents.dto.CrisisPlanStatus
import de.vinz.openfls.domains.documents.service.CrisisPlanStatusService
import java.time.Clock
import java.time.LocalDate
import java.time.temporal.ChronoUnit

/**
 * Bündelt den Bereichs-Hub aus den Lesemodellen der beteiligten Domänen. Abrufen dürfen ihn nur
 * die Leitung des Bereichs und Admins; es gibt keine Gesamtansicht über mehrere Bereiche.
 */
@Service
class InstitutionDashboardService(
    private val institutionService: InstitutionService,
    private val accessService: AccessService,
    private val assistancePlanPreviewService: AssistancePlanPreviewService,
    private val contingentEvaluationService: ContingentEvaluationService,
    private val serviceService: ServiceService,
    private val settingsService: AssistancePlanSettingsService,
    private val crisisPlanStatusService: CrisisPlanStatusService,
    private val clock: Clock
) {

    companion object {
        const val LATEST_SERVICE_COUNT = 5
    }

    @Transactional(readOnly = true)
    fun getDashboard(institutionId: Long): InstitutionDashboardResult {
        if (!accessService.isLeader(institutionId)) {
            return InstitutionDashboardResult.Forbidden
        }
        val institution = institutionService.getWithPermissionsById(institutionId)
            ?: return InstitutionDashboardResult.NotFound

        val previews = when (val result = assistancePlanPreviewService.getPreviewsByInstitutionId(institutionId)) {
            is AssistancePlanPreviewListResult.Success -> result.previews
            AssistancePlanPreviewListResult.Forbidden -> return InstitutionDashboardResult.Forbidden
        }
        val today = LocalDate.now(clock)
        val settings = settingsService.get()

        val activePlans = previews.filter { it.phase == AssistancePlanPhase.ACTIVE && !it.clientArchived }
        val lastServiceByClientId = serviceService.getLastServiceStartsByClientInstitutionId(institutionId)
            .associate { it.clientId to it.lastStart.toLocalDate() }
        val crisisPlanStatuses = crisisPlanStatusService.getStatusesByClientIds(activePlans.map { it.clientId }.distinct())
        val findings = activePlans.map { plan ->
            val daysSinceLastService = lastServiceByClientId[plan.clientId]
                ?.let { ChronoUnit.DAYS.between(it, today).coerceAtLeast(0) }
            PlanFinding(
                plan,
                daysSinceLastService,
                reasonsOf(plan, daysSinceLastService, settings.serviceStaleWarningDays, crisisPlanStatuses[plan.clientId]?.status)
            )
        }
        val attentionItems = findings.filter { it.reasons.isNotEmpty() }
            .map { it.toItem(settings.serviceStaleCriticalDays) }
            .sortedWith(
                compareByDescending<InstitutionAttentionItemResponse> { it.critical }
                    .thenBy { it.clientLastName.lowercase() }
                    .thenBy { it.clientFirstName.lowercase() }
            )

        val planSummary = InstitutionPlanSummaryResponse(
            activeCount = findings.size,
            endingCount = findings.count { InstitutionAttentionReason.PLAN_ENDING in it.reasons },
            hoursOffCount = findings.count {
                InstitutionAttentionReason.HOURS_OFF in it.reasons || InstitutionAttentionReason.ILLEGAL_HOURS in it.reasons
            },
            inOrderCount = findings.count { it.reasons.isEmpty() }
        )

        val expectedByEmployeeId = contingentEvaluationService.getExpectedMinutesUntil(institutionId, today).associateBy { it.employeeId }
        val contingents = contingentEvaluationService.generateContingentEvaluationFor(today.year, institutionId)
            .employees
            .map { it.toRow(today.monthValue, expectedByEmployeeId[it.employeeId]) }

        return InstitutionDashboardResult.Success(
            InstitutionDashboardResponse(
                institutionId = institution.id,
                institutionName = institution.name,
                planSummary = planSummary,
                attentionItems = attentionItems,
                documentationErrorCount = serviceService.countServicesOutsideAssistancePlanPeriodByInstitutionId(institutionId),
                year = today.year,
                month = today.monthValue,
                contingents = contingents,
                weeklyMinutes = serviceService.getWeeklyMinutesByInstitutionId(institutionId, settings.weeklyOverviewWeeks, today),
                approvedHoursPerWeek = activePlans.fold(0.0) { sum, plan -> TimeDoubleService.sumTimeDoubles(sum, plan.approvedHoursPerWeek) },
                latestServices = serviceService.getLatestServicesByInstitutionId(institutionId, LATEST_SERVICE_COUNT),
                teamActivity = serviceService.getLastServiceStartsByInstitutionId(institutionId)
                    .map { InstitutionTeamActivityResponse(it.employeeId, it.lastStart.toLocalDate()) }
            )
        )
    }

    private fun reasonsOf(
        plan: AssistancePlanPreviewResponse,
        daysSinceLastService: Long?,
        staleWarningDays: Int,
        crisisPlanStatus: CrisisPlanStatus?
    ): List<InstitutionAttentionReason> = buildList {
        if (plan.endWarning != AssistancePlanEndWarning.NONE) add(InstitutionAttentionReason.PLAN_ENDING)
        if (daysSinceLastService != null && daysSinceLastService >= staleWarningDays) add(InstitutionAttentionReason.SERVICE_STALE)
        if (plan.hoursStatusThisYear == AssistancePlanHoursStatus.OFF || plan.hoursStatusThisAssistancePlan == AssistancePlanHoursStatus.OFF) {
            add(InstitutionAttentionReason.HOURS_OFF)
        }
        if (plan.hasIllegalHours) add(InstitutionAttentionReason.ILLEGAL_HOURS)
        when (crisisPlanStatus) {
            CrisisPlanStatus.MISSING -> add(InstitutionAttentionReason.CRISIS_PLAN_MISSING)
            CrisisPlanStatus.REVIEW_DUE -> add(InstitutionAttentionReason.CRISIS_PLAN_REVIEW_DUE)
            else -> Unit
        }
    }

    private fun PlanFinding.toItem(staleCriticalDays: Int) = InstitutionAttentionItemResponse(
        clientId = plan.clientId,
        clientFirstName = plan.clientFirstname,
        clientLastName = plan.clientLastname,
        assistancePlanId = plan.id,
        reasons = reasons,
        critical = plan.endWarning == AssistancePlanEndWarning.CRITICAL ||
            (daysSinceLastService != null && InstitutionAttentionReason.SERVICE_STALE in reasons && daysSinceLastService >= staleCriticalDays),
        daysUntilEnd = plan.daysUntilEnd,
        daysSinceLastService = daysSinceLastService
    )

    private fun EmployeeContingentEvaluationResponse.toRow(month: Int, expected: ContingentExpectedMinutesDto?) = InstitutionContingentRowResponse(
        employeeId = employeeId,
        firstName = firstname,
        lastName = lastname,
        contingentHoursYear = contingentHours[0],
        executedHoursYear = executedHours[0],
        missingHoursYear = missingHours[0],
        executedPercentYear = executedPercent[0],
        contingentHoursMonth = contingentHours[month],
        executedHoursMonth = executedHours[month],
        missingHoursMonth = missingHours[month],
        executedPercentMonth = executedPercent[month],
        absenceDaysYear = absenceDays[0],
        absenceDaysMonth = absenceDays[month],
        expectedMinutesMonth = expected?.monthMinutes ?: 0,
        expectedMinutesYear = expected?.yearMinutes ?: 0
    )

    private class PlanFinding(
        val plan: AssistancePlanPreviewResponse,
        val daysSinceLastService: Long?,
        val reasons: List<InstitutionAttentionReason>
    )
}
