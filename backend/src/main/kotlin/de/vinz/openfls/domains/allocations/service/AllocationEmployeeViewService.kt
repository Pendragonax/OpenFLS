package de.vinz.openfls.domains.allocations.service

import de.vinz.openfls.domains.allocations.dto.AllocationEmployeeStatus
import de.vinz.openfls.domains.allocations.dto.AllocationFactorResponse
import de.vinz.openfls.domains.allocations.dto.EmployeeAllocationPlanResponse
import de.vinz.openfls.domains.allocations.dto.EmployeeAllocationResponse
import de.vinz.openfls.domains.allocations.dto.EmployeeAllocationResult
import de.vinz.openfls.domains.assistancePlans.dto.AssistancePlanPhase
import de.vinz.openfls.domains.assistancePlans.service.AssistancePlanPreviewService
import de.vinz.openfls.domains.contingents.service.ContingentService
import de.vinz.openfls.domains.employees.service.EmployeeService
import de.vinz.openfls.domains.institutions.service.InstitutionService
import de.vinz.openfls.domains.permissions.service.AccessService
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import java.time.Clock
import java.time.LocalDate
import kotlin.math.abs

/**
 * Eigene Zuteilungen einer Person: je laufendem oder geplantem Hilfeplan nur ihr eigener Anteil (nie die anderer), mit
 * genehmigten und zu planenden Stunden pro Woche. Nur für Bereiche, in denen Zuteilungen eingeschaltet sind.
 */
@Service
class AllocationEmployeeViewService(
    private val allocationService: AllocationService,
    private val assistancePlanPreviewService: AssistancePlanPreviewService,
    private val institutionService: InstitutionService,
    private val employeeService: EmployeeService,
    private val contingentService: ContingentService,
    private val accessService: AccessService,
    private val factorService: AllocationFactorService,
    private val clock: Clock
) {

    @Transactional(readOnly = true)
    fun getAllocationsOfCurrentEmployee(): List<EmployeeAllocationResponse> =
        collect(accessService.getId(), null)

    /** Für die Leitung (nur ihre Bereiche) und Admins (alle Bereiche). */
    @Transactional(readOnly = true)
    fun getAllocationsByEmployeeId(employeeId: Long): EmployeeAllocationResult {
        val visibleInstitutionIds: Set<Long>? = if (accessService.isAdmin()) {
            null
        } else {
            accessService.getLeadingInstitutionIds().toSet().ifEmpty { return EmployeeAllocationResult.Forbidden }
        }
        if (employeeService.getEmployeeNameById(employeeId, true) == null) return EmployeeAllocationResult.EmployeeNotFound
        return EmployeeAllocationResult.Success(collect(employeeId, visibleInstitutionIds))
    }

    private fun collect(employeeId: Long, visibleInstitutionIds: Set<Long>?): List<EmployeeAllocationResponse> {
        val setsByPlanId = allocationService.getAllEntitiesByEmployeeId(employeeId).toInputsByPlanId()
        val today = LocalDate.now(clock)
        val bases = if (setsByPlanId.isEmpty()) emptyList() else
            assistancePlanPreviewService.getWeeklyBasesByAssistancePlanIds(setsByPlanId.keys.toList())
                .filter { !it.clientArchived && !it.end.isBefore(today) }
                .filter { visibleInstitutionIds == null || it.institutionId in visibleInstitutionIds }
        val basesByInstitutionId = bases.groupBy { it.institutionId }

        // Bereiche, in denen die Person heute ein Kontingent hat, erscheinen auch ohne Zuteilung (alles übrig).
        val contingentByInstitutionId = contingentService.getAllEntitiesByEmployeeId(employeeId, true)
            .filter { !it.start.isAfter(today) && (it.end == null || !it.end!!.isBefore(today)) }
            .mapNotNull { c -> c.institution?.let { institution -> institution.id?.let { Triple(it, institution.name, c.weeklyMinutes) } } }
            .filter { visibleInstitutionIds == null || it.first in visibleInstitutionIds }
            .groupBy { it.first }
        val institutionIds = basesByInstitutionId.keys + contingentByInstitutionId.keys

        return institutionIds.mapNotNull { institutionId ->
            val settings = institutionService.getAllocationSettingsById(institutionId)?.takeIf { it.enabled }
                ?: return@mapNotNull null
            val institutionBases = basesByInstitutionId[institutionId].orEmpty()
            val contingentEntries = contingentByInstitutionId[institutionId].orEmpty()
            val factors = HashMap<Int, AllocationFactorResponse>()
            val plans = institutionBases.mapNotNull { basis ->
                val reference = maxOf(today, basis.start)
                val current = AllocationCalculation.activeSet(setsByPlanId[basis.assistancePlanId].orEmpty(), reference)
                val percent = current?.percentByEmployeeId?.get(employeeId) ?: return@mapNotNull null
                val factor = factors.getOrPut(reference.year) { factorService.getFactorByYear(reference.year, settings) }
                EmployeeAllocationPlanResponse(
                    assistancePlanId = basis.assistancePlanId,
                    clientId = basis.clientId,
                    clientFirstname = basis.clientFirstname,
                    clientLastname = basis.clientLastname,
                    start = basis.start,
                    end = basis.end,
                    phase = if (basis.start.isAfter(today)) AssistancePlanPhase.UPCOMING else AssistancePlanPhase.ACTIVE,
                    percent = percent,
                    validFrom = current.validFrom,
                    approvedWeeklyMinutes = Math.round(basis.weeklyMinutes * percent / 100.0).toInt(),
                    plannedWeeklyMinutes = Math.round(basis.weeklyMinutes * factor.factor * percent / 100.0).toInt()
                )
            }.sortedWith(compareBy({ it.clientLastname.lowercase() }, { it.clientFirstname.lowercase() }))
            if (plans.isEmpty() && contingentEntries.isEmpty()) return@mapNotNull null

            val factorToday = factorService.getFactorByYear(today.year, settings)
            val running = plans.filter { it.phase == AssistancePlanPhase.ACTIVE }
            val approved = running.sumOf { it.approvedWeeklyMinutes }
            val planned = running.sumOf { it.plannedWeeklyMinutes }
            val contingent = contingentEntries.sumOf { it.third }
            val difference = contingent - if (factorToday.applied) planned else approved
            EmployeeAllocationResponse(
                institutionId = institutionId,
                institutionName = institutionBases.firstOrNull()?.institutionName ?: contingentEntries.first().second,
                factor = factorToday,
                contingentWeeklyMinutes = contingent,
                allocatedApprovedWeeklyMinutes = approved,
                allocatedPlannedWeeklyMinutes = planned,
                differenceWeeklyMinutes = difference,
                status = when {
                    difference > 0 && difference >= settings.thresholdMinutes -> AllocationEmployeeStatus.FREE
                    difference < 0 && abs(difference) >= settings.thresholdMinutes -> AllocationEmployeeStatus.OVER
                    else -> AllocationEmployeeStatus.OK
                },
                plans = plans
            )
        }.sortedBy { it.institutionName.lowercase() }
    }
}
