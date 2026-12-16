package de.vinz.openfls.domains.allocations.service

import de.vinz.openfls.domains.absence.service.AbsenceService
import de.vinz.openfls.domains.allocations.dto.AllocationEligibleEmployeeResponse
import de.vinz.openfls.domains.allocations.dto.ClientAllocationPlanResponse
import de.vinz.openfls.domains.allocations.dto.ClientAllocationResult
import de.vinz.openfls.domains.allocations.dto.AllocationEmployeeRowResponse
import de.vinz.openfls.domains.allocations.dto.AllocationEmployeeStatus
import de.vinz.openfls.domains.allocations.dto.AllocationFactorResponse
import de.vinz.openfls.domains.allocations.dto.AllocationGranularity
import de.vinz.openfls.domains.allocations.dto.AllocationOverviewResponse
import de.vinz.openfls.domains.allocations.dto.AllocationOverviewResult
import de.vinz.openfls.domains.allocations.dto.AllocationPlanRowResponse
import de.vinz.openfls.domains.allocations.dto.AllocationPlanStatus
import de.vinz.openfls.domains.allocations.dto.AllocationSetResponse
import de.vinz.openfls.domains.allocations.dto.AllocationShareResponse
import de.vinz.openfls.domains.allocations.dto.AllocationSummaryResponse
import de.vinz.openfls.domains.allocations.dto.AllocationTimelinePeriodResponse
import de.vinz.openfls.domains.allocations.dto.AllocationTimelineResponse
import de.vinz.openfls.domains.allocations.dto.AllocationTimelineResult
import de.vinz.openfls.domains.allocations.service.AllocationCalculation.ContingentInput
import de.vinz.openfls.domains.allocations.service.AllocationCalculation.SetInput
import de.vinz.openfls.domains.assistancePlans.dto.AssistancePlanPhase
import de.vinz.openfls.domains.assistancePlans.dto.AssistancePlanWeeklyBasisDto
import de.vinz.openfls.domains.assistancePlans.service.AssistancePlanPreviewService
import de.vinz.openfls.domains.contingents.service.ContingentService
import de.vinz.openfls.domains.employees.dto.EmployeeNameDto
import de.vinz.openfls.domains.employees.service.EmployeeService
import de.vinz.openfls.domains.institutions.service.InstitutionService
import de.vinz.openfls.domains.permissions.service.AccessService
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import java.time.Clock
import java.time.LocalDate
import java.time.temporal.ChronoUnit
import kotlin.math.abs

/**
 * Auswertung der Zuteilungen für die Leitung eines Bereichs: Stand heute (Hilfepläne und Mitarbeitende) und Zeitreihe
 * je Woche, Monat oder Quartal. Ist der Planungsfaktor an, wird zugeteilt gegen Kontingent mit den zu planenden Stunden verglichen.
 */
@Service
class AllocationEvaluationService(
    private val institutionService: InstitutionService,
    private val accessService: AccessService,
    private val assistancePlanPreviewService: AssistancePlanPreviewService,
    private val allocationService: AllocationService,
    private val contingentService: ContingentService,
    private val absenceService: AbsenceService,
    private val employeeService: EmployeeService,
    private val factorService: AllocationFactorService,
    private val clock: Clock
) {

    @Transactional(readOnly = true)
    fun getOverviewByInstitutionId(institutionId: Long, ended: Boolean = false): AllocationOverviewResult {
        if (!accessService.isLeader(institutionId)) return AllocationOverviewResult.Forbidden
        val settings = institutionService.getAllocationSettingsById(institutionId)
            ?: return AllocationOverviewResult.InstitutionNotFound
        if (!settings.enabled) return AllocationOverviewResult.Disabled

        val today = LocalDate.now(clock)
        val allBases = assistancePlanPreviewService.getWeeklyBasesByInstitutionId(institutionId).filter { !it.clientArchived }
        val bases = allBases.filter { !it.end.isBefore(today) }
        val endedBases = if (ended) allBases.filter { it.end.isBefore(today) } else emptyList()
        val setsByPlanId = allocationService.getAllEntitiesByAssistancePlanIds((bases + endedBases).map { it.assistancePlanId }).toInputsByPlanId()
        val contingents = loadContingents(institutionId)
        val factors = HashMap<Int, AllocationFactorResponse>()
        fun factorOf(year: Int) = factors.getOrPut(year) { factorService.getFactorByYear(year, settings) }
        val names = HashMap<Long, EmployeeNameDto?>()
        fun nameOf(employeeId: Long) = names.getOrPut(employeeId) { employeeService.getEmployeeNameById(employeeId, true) }
        fun toSetResponse(assistancePlanId: Long, set: SetInput) = AllocationSetResponse(
            assistancePlanId, set.validFrom,
            set.percentByEmployeeId.map { (employeeId, percent) ->
                AllocationShareResponse(employeeId, nameOf(employeeId)?.firstName.orEmpty(), nameOf(employeeId)?.lastName.orEmpty(), percent)
            }.sortedWith(compareBy({ it.employeeLastName.lowercase() }, { it.employeeFirstName.lowercase() }))
        )

        fun toPlanRow(basis: AssistancePlanWeeklyBasisDto): AllocationPlanRowResponse {
            // Beendete Pläne gelten zum Ende, laufende heute, kommende zum Beginn.
            val reference = if (basis.end.isBefore(today)) basis.end else maxOf(today, basis.start)
            val sets = setsByPlanId[basis.assistancePlanId].orEmpty()
            val current = AllocationCalculation.activeSet(sets, reference)
            val employeesWithContingent = contingents.filter { it.isActiveOn(reference) }.map { it.employeeId }.toSet()
            val status = when {
                current == null -> AllocationPlanStatus.NONE
                current.percentByEmployeeId.keys.any { it !in employeesWithContingent } -> AllocationPlanStatus.INVALID
                else -> AllocationPlanStatus.ASSIGNED
            }
            return AllocationPlanRowResponse(
                assistancePlanId = basis.assistancePlanId,
                clientId = basis.clientId,
                clientFirstname = basis.clientFirstname,
                clientLastname = basis.clientLastname,
                start = basis.start,
                end = basis.end,
                phase = when {
                    basis.end.isBefore(today) -> AssistancePlanPhase.ENDED
                    basis.start.isAfter(today) -> AssistancePlanPhase.UPCOMING
                    else -> AssistancePlanPhase.ACTIVE
                },
                hourMode = basis.hourMode,
                approvedWeeklyMinutes = basis.weeklyMinutes,
                plannedWeeklyMinutes = Math.round(basis.weeklyMinutes * factorOf(reference.year).factor).toInt(),
                status = status,
                validFrom = current?.validFrom,
                shares = current?.let { toSetResponse(basis.assistancePlanId, it).shares }.orEmpty(),
                earlier = current?.let { c -> sets.filter { it.validFrom.isBefore(c.validFrom) }.map { toSetResponse(basis.assistancePlanId, it) } }.orEmpty(),
                upcoming = sets.filter { it.validFrom.isAfter(reference) }.map { toSetResponse(basis.assistancePlanId, it) },
                eligibleEmployees = if (basis.end.isBefore(today)) {
                    contingents.filter { AllocationCalculation.isEligible(it.start, it.end, basis.start, basis.end, today) }
                        .map { it.employeeId }.distinct()
                        .mapNotNull { id -> nameOf(id)?.takeIf { !it.archived }?.let { AllocationEligibleEmployeeResponse(id, it.firstName, it.lastName) } }
                        .sortedWith(compareBy({ it.lastName.lowercase() }, { it.firstName.lowercase() }))
                } else emptyList()
            )
        }
        val byClientName = compareBy<AllocationPlanRowResponse>({ it.clientLastname.lowercase() }, { it.clientFirstname.lowercase() })
        val planRows = bases.map(::toPlanRow).sortedWith(byClientName)

        // Mitarbeitende: nur laufende Pläne zählen gegen das heutige Kontingent; geplante Pläne zeigt die Zeitreihe.
        val factorToday = factorOf(today.year)
        val allocatedApproved = HashMap<Long, Double>()
        val allocatedPlanned = HashMap<Long, Double>()
        planRows.filter { it.phase == AssistancePlanPhase.ACTIVE }.forEach { plan ->
            plan.shares.forEach { share ->
                allocatedApproved.merge(share.employeeId, plan.approvedWeeklyMinutes * share.percent / 100.0, Double::plus)
                allocatedPlanned.merge(
                    share.employeeId, plan.approvedWeeklyMinutes * factorToday.factor * share.percent / 100.0, Double::plus
                )
            }
        }
        val contingentByEmployeeId = contingents.filter { it.isActiveOn(today) }
            .groupBy { it.employeeId }.mapValues { (_, items) -> items.sumOf { it.weeklyMinutes } }

        val employeeRows = (contingentByEmployeeId.keys + allocatedApproved.keys).map { employeeId ->
            val contingent = contingentByEmployeeId[employeeId] ?: 0
            val approved = Math.round(allocatedApproved[employeeId] ?: 0.0).toInt()
            val planned = Math.round(allocatedPlanned[employeeId] ?: 0.0).toInt()
            val difference = contingent - if (factorToday.applied) planned else approved
            AllocationEmployeeRowResponse(
                employeeId = employeeId,
                firstName = nameOf(employeeId)?.firstName.orEmpty(),
                lastName = nameOf(employeeId)?.lastName.orEmpty(),
                archived = nameOf(employeeId)?.archived ?: false,
                contingentWeeklyMinutes = contingent,
                allocatedApprovedWeeklyMinutes = approved,
                allocatedPlannedWeeklyMinutes = planned,
                differenceWeeklyMinutes = difference,
                status = when {
                    difference > 0 && difference >= settings.thresholdMinutes -> AllocationEmployeeStatus.FREE
                    difference < 0 && abs(difference) >= settings.thresholdMinutes -> AllocationEmployeeStatus.OVER
                    else -> AllocationEmployeeStatus.OK
                }
            )
        }.sortedWith(compareBy({ it.lastName.lowercase() }, { it.firstName.lowercase() }))

        val activePlans = planRows.filter { it.phase == AssistancePlanPhase.ACTIVE }
        val basisOf = { plan: AllocationPlanRowResponse -> if (factorToday.applied) plan.plannedWeeklyMinutes else plan.approvedWeeklyMinutes }
        val summary = AllocationSummaryResponse(
            plansWithoutAllocation = planRows.count { it.status == AllocationPlanStatus.NONE },
            plansInvalid = planRows.count { it.status == AllocationPlanStatus.INVALID },
            employeesFree = employeeRows.count { it.status == AllocationEmployeeStatus.FREE },
            employeesOver = employeeRows.count { it.status == AllocationEmployeeStatus.OVER },
            approvedWeeklyMinutes = activePlans.sumOf { it.approvedWeeklyMinutes },
            plannedWeeklyMinutes = activePlans.sumOf { it.plannedWeeklyMinutes },
            contingentWeeklyMinutes = employeeRows.sumOf { it.contingentWeeklyMinutes },
            allocatedWeeklyMinutes = employeeRows.sumOf {
                if (factorToday.applied) it.allocatedPlannedWeeklyMinutes else it.allocatedApprovedWeeklyMinutes
            },
            unallocatedWeeklyMinutes = activePlans.filter { it.status == AllocationPlanStatus.NONE }.sumOf(basisOf)
        )

        return AllocationOverviewResult.Success(
            AllocationOverviewResponse(
                institutionId, settings, factorToday, if (ended) endedBases.map(::toPlanRow).sortedWith(byClientName) else planRows, employeeRows, summary
            )
        )
    }

    /**
     * Zuteilungen der laufenden und kommenden Hilfepläne einer Klient:in, nur aus Bereichen, die die angemeldete Person leitet (Admins: alle) und in
     * denen Zuteilungen eingeschaltet sind. Ohne Leitungsrecht Forbidden.
     */
    @Transactional(readOnly = true)
    fun getPlansByClientId(clientId: Long): ClientAllocationResult {
        val isAdmin = accessService.isAdmin()
        val ledInstitutionIds = accessService.getLeadingInstitutionIds().toSet()
        if (!isAdmin && ledInstitutionIds.isEmpty()) return ClientAllocationResult.Forbidden

        val today = LocalDate.now(clock)
        val bases = assistancePlanPreviewService.getWeeklyBasesByClientId(clientId)
            .filter { !it.clientArchived && !it.end.isBefore(today) && (isAdmin || it.institutionId in ledInstitutionIds) }
        val settingsByInstitutionId = bases.map { it.institutionId }.distinct().mapNotNull { id ->
            institutionService.getAllocationSettingsById(id)?.takeIf { it.enabled }?.let { id to it }
        }.toMap()
        val allowed = bases.filter { it.institutionId in settingsByInstitutionId }
        val setsByPlanId = allocationService.getAllEntitiesByAssistancePlanIds(allowed.map { it.assistancePlanId }).toInputsByPlanId()
        val names = HashMap<Long, EmployeeNameDto?>()
        fun nameOf(employeeId: Long) = names.getOrPut(employeeId) { employeeService.getEmployeeNameById(employeeId, true) }

        val plans = allowed.map { basis ->
            val settings = settingsByInstitutionId.getValue(basis.institutionId)
            val reference = maxOf(today, basis.start)
            val sets = setsByPlanId[basis.assistancePlanId].orEmpty()
            val factor = factorService.getFactorByYear(reference.year, settings)
            ClientAllocationPlanResponse(
                assistancePlanId = basis.assistancePlanId,
                institutionId = basis.institutionId,
                institutionName = basis.institutionName,
                start = basis.start,
                end = basis.end,
                phase = if (basis.start.isAfter(today)) AssistancePlanPhase.UPCOMING else AssistancePlanPhase.ACTIVE,
                factor = factor,
                approvedWeeklyMinutes = basis.weeklyMinutes,
                plannedWeeklyMinutes = Math.round(basis.weeklyMinutes * factor.factor).toInt(),
                currentValidFrom = AllocationCalculation.activeSet(sets, reference)?.validFrom,
                stands = sets.map { set ->
                    AllocationSetResponse(
                        basis.assistancePlanId, set.validFrom,
                        set.percentByEmployeeId.map { (employeeId, percent) ->
                            AllocationShareResponse(employeeId, nameOf(employeeId)?.firstName.orEmpty(), nameOf(employeeId)?.lastName.orEmpty(), percent)
                        }.sortedWith(compareBy({ it.employeeLastName.lowercase() }, { it.employeeFirstName.lowercase() }))
                    )
                }
            )
        }.sortedWith(compareBy({ it.institutionName.lowercase() }, { it.start }))
        return ClientAllocationResult.Success(plans)
    }

    /**
     * Zeitreihe ab dem Zeitraum von [from] (Standard: zwei Zeiträume vor dem heutigen) über [periods] Zeiträume. Mit [employeeId] nur für diese Person
     * (ihr Kontingent in diesem Bereich und ihr Anteil an den Hilfeplänen).
     */
    @Transactional(readOnly = true)
    fun getTimelineByInstitutionId(
        institutionId: Long,
        granularity: AllocationGranularity,
        from: LocalDate?,
        periods: Int,
        employeeId: Long? = null
    ): AllocationTimelineResult {
        if (!accessService.isLeader(institutionId)) return AllocationTimelineResult.Forbidden
        val settings = institutionService.getAllocationSettingsById(institutionId)
            ?: return AllocationTimelineResult.InstitutionNotFound
        if (!settings.enabled) return AllocationTimelineResult.Disabled
        if (periods !in 1..MAX_PERIODS) return AllocationTimelineResult.InvalidRange

        val today = LocalDate.now(clock)
        val firstStart = AllocationCalculation.periodStart(
            granularity,
            from ?: AllocationCalculation.plusPeriods(granularity, AllocationCalculation.periodStart(granularity, today), -2)
        )
        val rangeEnd = AllocationCalculation.plusPeriods(granularity, firstStart, periods.toLong()).minusDays(1)
        if (ChronoUnit.DAYS.between(firstStart, rangeEnd) > MAX_RANGE_DAYS) return AllocationTimelineResult.InvalidRange

        val bases = assistancePlanPreviewService.getWeeklyBasesByInstitutionId(institutionId)
            .filter { !it.clientArchived && !it.end.isBefore(firstStart) && !it.start.isAfter(rangeEnd) }
        val plans = bases.map { AllocationCalculation.PlanInput(it.assistancePlanId, it.start, it.end, it.weeklyMinutes) }
        val setsByPlanId = allocationService.getAllEntitiesByAssistancePlanIds(bases.map { it.assistancePlanId }).toInputsByPlanId()
        val contingents = loadContingents(institutionId)
        val years = (firstStart.year..rangeEnd.year).toList()
        val absences = loadAbsences(years, contingents)

        fun periodOf(start: LocalDate, end: LocalDate): AllocationTimelinePeriodResponse {
            val totals = AllocationCalculation.totals(
                start, end, plans, setsByPlanId, contingents, absences, today, settings.plannedVacationDays + settings.plannedSickDays, employeeId
            )
            return AllocationTimelinePeriodResponse(
                start = start,
                end = end,
                approvedMinutes = Math.round(totals.approved).toInt(),
                contingentMinutes = Math.round(totals.contingent).toInt(),
                allocatedMinutes = Math.round(totals.allocated).toInt()
            )
        }

        val periodResponses = (0 until periods).map { index ->
            periodOf(
                AllocationCalculation.plusPeriods(granularity, firstStart, index.toLong()),
                AllocationCalculation.plusPeriods(granularity, firstStart, index + 1L).minusDays(1)
            )
        }
        return AllocationTimelineResult.Success(
            AllocationTimelineResponse(granularity, periodResponses)
        )
    }

    private fun loadContingents(institutionId: Long): List<ContingentInput> =
        contingentService.getAllEntitiesByInstitutionId(institutionId).mapNotNull { contingent ->
            contingent.employee?.id?.let { ContingentInput(it, contingent.start, contingent.end, contingent.weeklyMinutes) }
        }

    private fun loadAbsences(years: List<Int>, contingents: List<ContingentInput>): Map<Long, Set<LocalDate>> {
        val employeeIds = contingents.map { it.employeeId }.toSet()
        return years.flatMap { absenceService.getAllEntitiesByYear(it) }
            .filter { it.employeeId in employeeIds }
            .groupBy({ it.employeeId }, { it.absenceDate })
            .mapValues { it.value.toSet() }
    }

    companion object {
        const val MAX_PERIODS = 60
        private const val MAX_RANGE_DAYS = 3660L
    }
}
