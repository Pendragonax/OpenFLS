package de.vinz.openfls.domains.allocations.service

import de.vinz.openfls.domains.absence.service.AbsenceService
import de.vinz.openfls.domains.allocations.dto.AllocationCoveragePlanResponse
import de.vinz.openfls.domains.allocations.dto.AllocationCoverageResponse
import de.vinz.openfls.domains.allocations.dto.AllocationCoverageResult
import de.vinz.openfls.domains.allocations.dto.AllocationCoverageShareResponse
import de.vinz.openfls.domains.allocations.dto.EmployeeCoveragePlanResponse
import de.vinz.openfls.domains.allocations.dto.EmployeeCoverageResponse
import de.vinz.openfls.domains.allocations.dto.EmployeeCoverageResult
import de.vinz.openfls.domains.allocations.service.AllocationCalculation.PlanInput
import de.vinz.openfls.domains.allocations.service.AllocationCalculation.SetInput
import de.vinz.openfls.domains.assistancePlans.dto.AssistancePlanWeeklyBasisDto
import de.vinz.openfls.domains.assistancePlans.service.AssistancePlanPreviewService
import de.vinz.openfls.domains.employees.service.EmployeeService
import de.vinz.openfls.domains.institutions.dto.InstitutionAllocationSettingsResponse
import de.vinz.openfls.domains.institutions.service.InstitutionService
import de.vinz.openfls.domains.permissions.service.AccessService
import de.vinz.openfls.domains.plannedServices.service.PlannedServiceService
import de.vinz.openfls.domains.services.service.ServiceService
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import java.time.Clock
import java.time.DayOfWeek
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.temporal.TemporalAdjusters

/**
 * Wochenplanung der Zuteilungen: Je Hilfeplan, der heute läuft (nicht kommende oder beendete), und je Person das Soll der Woche (zu planende Stunden mit Anteil) gegen
 * Geleistetes plus offen Geplantes. Geleistet zählt nicht an Abwesenheitstagen der Person; offen zählt nur Termine mit Zuweisung
 * an die Person, die noch ausstehen; Termine ohne Uhrzeit werden nur gezählt. Nur für Bereiche mit eingeschalteten Zuteilungen.
 */
@Service
class AllocationCoverageService(
    private val institutionService: InstitutionService,
    private val accessService: AccessService,
    private val assistancePlanPreviewService: AssistancePlanPreviewService,
    private val allocationService: AllocationService,
    private val absenceService: AbsenceService,
    private val employeeService: EmployeeService,
    private val serviceService: ServiceService,
    private val plannedServiceService: PlannedServiceService,
    private val factorService: AllocationFactorService,
    private val clock: Clock
) {

    private data class ShareCoverage(
        val employeeId: Long, val percent: Int, val target: Int, val done: Int, val open: Int, val openWithoutTime: Int, val difference: Int
    )

    private data class PlanCoverage(
        val basis: AssistancePlanWeeklyBasisDto,
        val target: Int,
        val done: Int,
        val open: Int,
        val unassignedOpen: Int,
        val openWithoutTime: Int,
        val shares: List<ShareCoverage>
    )

    /** Für die Leitung des Bereichs und Admins. */
    @Transactional(readOnly = true)
    fun getCoverageByInstitutionId(institutionId: Long, date: LocalDate?): AllocationCoverageResult {
        if (!accessService.isLeader(institutionId)) return AllocationCoverageResult.Forbidden
        val settings = institutionService.getAllocationSettingsById(institutionId) ?: return AllocationCoverageResult.InstitutionNotFound
        if (!settings.enabled) return AllocationCoverageResult.Disabled

        val weekStart = weekStartOf(date)
        val bases = assistancePlanPreviewService.getWeeklyBasesByInstitutionId(institutionId).filter { !it.clientArchived }
        val setsByPlanId = allocationService.getAllEntitiesByAssistancePlanIds(bases.map { it.assistancePlanId }).toInputsByPlanId()
        val names = HashMap<Long, Pair<String, String>>()
        fun nameOf(employeeId: Long) = names.getOrPut(employeeId) {
            employeeService.getEmployeeNameById(employeeId, true)?.let { it.firstName to it.lastName } ?: ("" to "")
        }

        val plans = compute(settings, bases, setsByPlanId, weekStart).map { plan ->
            val difference = plan.done + plan.open - plan.target
            AllocationCoveragePlanResponse(
                assistancePlanId = plan.basis.assistancePlanId,
                clientId = plan.basis.clientId,
                clientFirstname = plan.basis.clientFirstname,
                clientLastname = plan.basis.clientLastname,
                start = plan.basis.start,
                end = plan.basis.end,
                targetMinutes = plan.target,
                doneMinutes = plan.done,
                openMinutes = plan.open,
                unassignedOpenMinutes = plan.unassignedOpen,
                openWithoutTimeCount = plan.openWithoutTime,
                differenceMinutes = difference,
                status = AllocationCoverageCalculation.statusOf(difference, settings.coverageThresholdMinutes),
                shares = plan.shares.map { share ->
                    AllocationCoverageShareResponse(
                        employeeId = share.employeeId,
                        firstName = nameOf(share.employeeId).first,
                        lastName = nameOf(share.employeeId).second,
                        percent = share.percent,
                        targetMinutes = share.target,
                        doneMinutes = share.done,
                        openMinutes = share.open,
                        openWithoutTimeCount = share.openWithoutTime,
                        differenceMinutes = share.difference,
                        status = AllocationCoverageCalculation.statusOf(share.difference, settings.coverageThresholdMinutes)
                    )
                }.sortedWith(compareBy({ it.lastName.lowercase() }, { it.firstName.lowercase() }))
            )
        }.sortedWith(compareBy({ it.clientLastname.lowercase() }, { it.clientFirstname.lowercase() }))

        return AllocationCoverageResult.Success(
            AllocationCoverageResponse(institutionId, weekStart, weekStart.plusDays(6), settings.coverageThresholdMinutes, plans)
        )
    }

    @Transactional(readOnly = true)
    fun getCoverageOfCurrentEmployee(date: LocalDate?): List<EmployeeCoverageResponse> =
        collectByEmployeeId(accessService.getId(), null, weekStartOf(date))

    /** Für die Leitung (nur ihre Bereiche) und Admins (alle Bereiche). */
    @Transactional(readOnly = true)
    fun getCoverageByEmployeeId(employeeId: Long, date: LocalDate?): EmployeeCoverageResult {
        val visibleInstitutionIds: Set<Long>? = if (accessService.isAdmin()) {
            null
        } else {
            accessService.getLeadingInstitutionIds().toSet().ifEmpty { return EmployeeCoverageResult.Forbidden }
        }
        if (employeeService.getEmployeeNameById(employeeId, true) == null) return EmployeeCoverageResult.EmployeeNotFound
        return EmployeeCoverageResult.Success(collectByEmployeeId(employeeId, visibleInstitutionIds, weekStartOf(date)))
    }

    private fun collectByEmployeeId(employeeId: Long, visibleInstitutionIds: Set<Long>?, weekStart: LocalDate): List<EmployeeCoverageResponse> {
        val setsByPlanId = allocationService.getAllEntitiesByEmployeeId(employeeId).toInputsByPlanId()
        if (setsByPlanId.isEmpty()) return emptyList()
        val basesByInstitutionId = assistancePlanPreviewService.getWeeklyBasesByAssistancePlanIds(setsByPlanId.keys.toList())
            .filter { !it.clientArchived }
            .filter { visibleInstitutionIds == null || it.institutionId in visibleInstitutionIds }
            .groupBy { it.institutionId }

        return basesByInstitutionId.mapNotNull { (institutionId, bases) ->
            val settings = institutionService.getAllocationSettingsById(institutionId)?.takeIf { it.enabled } ?: return@mapNotNull null
            val plans = compute(settings, bases, setsByPlanId, weekStart).mapNotNull { plan ->
                val share = plan.shares.firstOrNull { it.employeeId == employeeId } ?: return@mapNotNull null
                EmployeeCoveragePlanResponse(
                    assistancePlanId = plan.basis.assistancePlanId,
                    clientId = plan.basis.clientId,
                    clientFirstname = plan.basis.clientFirstname,
                    clientLastname = plan.basis.clientLastname,
                    start = plan.basis.start,
                    end = plan.basis.end,
                    percent = share.percent,
                    targetMinutes = share.target,
                    doneMinutes = share.done,
                    openMinutes = share.open,
                    openWithoutTimeCount = share.openWithoutTime,
                    differenceMinutes = share.difference,
                    status = AllocationCoverageCalculation.statusOf(share.difference, settings.coverageThresholdMinutes)
                )
            }.sortedWith(compareBy({ it.clientLastname.lowercase() }, { it.clientFirstname.lowercase() }))
            if (plans.isEmpty()) return@mapNotNull null
            EmployeeCoverageResponse(
                institutionId, bases.first().institutionName, weekStart, weekStart.plusDays(6), settings.coverageThresholdMinutes, plans
            )
        }.sortedBy { it.institutionName.lowercase() }
    }

    /** Rechnet die Pläne, die in der Woche gelten und dort einen Zuteilungsstand haben; Personen mit Anteil in der Woche. */
    private fun compute(
        settings: InstitutionAllocationSettingsResponse,
        bases: List<AssistancePlanWeeklyBasisDto>,
        setsByPlanId: Map<Long, List<SetInput>>,
        weekStart: LocalDate
    ): List<PlanCoverage> {
        val weekEnd = weekStart.plusDays(6)
        val weekDays = (0L..6L).map { weekStart.plusDays(it) }
        val now = LocalDateTime.now(clock)
        val today = now.toLocalDate()
        // Nur Hilfepläne, die heute laufen; kommende und schon beendete haben keine Wochenplanung.
        val inWeek = bases.filter { !it.start.isAfter(today) && !it.end.isBefore(today) }
            .filter { !it.start.isAfter(weekEnd) && !it.end.isBefore(weekStart) }
            .filter { basis ->
                val lastDay = minOf(basis.end, weekEnd)
                AllocationCalculation.activeSet(setsByPlanId[basis.assistancePlanId].orEmpty(), lastDay) != null
            }
        if (inWeek.isEmpty()) return emptyList()

        val planIds = inWeek.map { it.assistancePlanId }
        val done = serviceService.getMinutesWithEmployeeByAssistancePlanIdsAndPeriod(planIds, weekStart, weekEnd)
        val open = plannedServiceService.getOpenSlotsByAssistancePlanIdsAndPeriod(planIds, weekStart, weekEnd)
            .filter { AllocationCoverageCalculation.isPending(it.date, it.end, now) }
        val employeeIds = (setsByPlanId.filterKeys { it in planIds }.values.flatten().flatMap { it.percentByEmployeeId.keys } +
            done.map { it.employeeId }).toSet()
        val absences = loadAbsences(weekStart, weekEnd, employeeIds)
        val factors = HashMap<Int, Double>()
        fun factorOf(year: Int) = factors.getOrPut(year) { factorService.getFactorByYear(year, settings).factor }

        return inWeek.map { basis ->
            val sets = setsByPlanId[basis.assistancePlanId].orEmpty()
            val target = AllocationCoverageCalculation.target(
                weekDays, PlanInput(basis.assistancePlanId, basis.start, basis.end, basis.weeklyMinutes), sets, ::factorOf, absences
            )
            val planDone = done.filter { it.assistancePlanId == basis.assistancePlanId && it.start.toLocalDate() !in absences[it.employeeId].orEmpty() }
            val planOpen = open.filter { it.assistancePlanId == basis.assistancePlanId }
            val reference = today.coerceIn(maxOf(weekStart, basis.start), minOf(weekEnd, basis.end))
            val percentByEmployeeId = AllocationCalculation.activeSet(sets, reference)?.percentByEmployeeId.orEmpty()
            val shareEmployeeIds = (percentByEmployeeId.keys + target.minutesByEmployeeId.keys).toSet()
            val shares = shareEmployeeIds.map { employeeId ->
                val shareTarget = Math.round(target.minutesByEmployeeId[employeeId] ?: 0.0).toInt()
                val shareDone = planDone.filter { it.employeeId == employeeId }.sumOf { it.minutes }
                val shareOpen = planOpen.filter { it.assignedEmployeeId == employeeId }
                val shareOpenMinutes = shareOpen.sumOf { AllocationCoverageCalculation.minutesOf(it.start, it.end) ?: 0 }
                ShareCoverage(
                    employeeId = employeeId,
                    percent = percentByEmployeeId[employeeId] ?: 0,
                    target = shareTarget,
                    done = shareDone,
                    open = shareOpenMinutes,
                    openWithoutTime = shareOpen.count { it.start == null },
                    difference = shareDone + shareOpenMinutes - shareTarget
                )
            }
            PlanCoverage(
                basis = basis,
                target = Math.round(target.totalMinutes).toInt(),
                done = planDone.sumOf { it.minutes },
                open = planOpen.sumOf { AllocationCoverageCalculation.minutesOf(it.start, it.end) ?: 0 },
                unassignedOpen = planOpen.filter { it.assignedEmployeeId == null }.sumOf { AllocationCoverageCalculation.minutesOf(it.start, it.end) ?: 0 },
                openWithoutTime = planOpen.count { it.start == null },
                shares = shares
            )
        }
    }

    private fun loadAbsences(weekStart: LocalDate, weekEnd: LocalDate, employeeIds: Set<Long>): Map<Long, Set<LocalDate>> =
        listOf(weekStart.year, weekEnd.year).distinct().flatMap { absenceService.getAllEntitiesByYear(it) }
            .filter { it.employeeId in employeeIds && !it.absenceDate.isBefore(weekStart) && !it.absenceDate.isAfter(weekEnd) }
            .groupBy({ it.employeeId }, { it.absenceDate })
            .mapValues { it.value.toSet() }

    private fun weekStartOf(date: LocalDate?): LocalDate =
        (date ?: LocalDate.now(clock)).with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY))
}
