package de.vinz.openfls.domains.allocations.service

import de.vinz.openfls.domains.absence.entity.Absence
import de.vinz.openfls.domains.absence.service.AbsenceService
import de.vinz.openfls.domains.allocations.dto.AllocationCoverageResult
import de.vinz.openfls.domains.allocations.dto.AllocationCoverageStatus
import de.vinz.openfls.domains.allocations.dto.EmployeeCoverageResult
import de.vinz.openfls.domains.allocations.entity.AllocationSet
import de.vinz.openfls.domains.allocations.entity.AllocationShare
import de.vinz.openfls.domains.assistancePlans.dto.AssistancePlanWeeklyBasisDto
import de.vinz.openfls.domains.assistancePlans.entity.AssistancePlanHourMode
import de.vinz.openfls.domains.assistancePlans.service.AssistancePlanPreviewService
import de.vinz.openfls.domains.employees.dto.EmployeeNameDto
import de.vinz.openfls.domains.employees.service.EmployeeService
import de.vinz.openfls.domains.institutions.dto.InstitutionAllocationSettingsResponse
import de.vinz.openfls.domains.institutions.service.InstitutionService
import de.vinz.openfls.domains.permissions.service.AccessService
import de.vinz.openfls.domains.plannedServices.dto.PlannedServiceOpenSlotDto
import de.vinz.openfls.domains.plannedServices.service.PlannedServiceService
import de.vinz.openfls.domains.services.dto.AssistancePlanEmployeeServiceMinutesDto
import de.vinz.openfls.domains.services.service.ServiceService
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.mockito.kotlin.any
import org.mockito.kotlin.mock
import org.mockito.kotlin.whenever
import java.time.Clock
import java.time.Instant
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.ZoneId

class AllocationCoverageServiceTest {

    // Dienstag, 10. März 2026, 09:00 Uhr; Woche vom 9. bis 15. März ohne Feiertag.
    private val clock: Clock = Clock.fixed(Instant.parse("2026-03-10T09:00:00Z"), ZoneId.of("UTC"))
    private val monday = LocalDate.of(2026, 3, 9)
    private val institutionService: InstitutionService = mock()
    private val accessService: AccessService = mock()
    private val assistancePlanPreviewService: AssistancePlanPreviewService = mock()
    private val allocationService: AllocationService = mock()
    private val absenceService: AbsenceService = mock()
    private val employeeService: EmployeeService = mock()
    private val serviceService: ServiceService = mock()
    private val plannedServiceService: PlannedServiceService = mock()

    private val service = AllocationCoverageService(
        institutionService, accessService, assistancePlanPreviewService, allocationService, absenceService, employeeService,
        serviceService, plannedServiceService, AllocationFactorService(), clock
    )

    private fun settings(enabled: Boolean = true, threshold: Int = 30) =
        InstitutionAllocationSettingsResponse(enabled, false, 30, 15, 30, threshold)

    private fun basis(
        id: Long, institutionId: Long = 1, weekly: Int = 600, archived: Boolean = false,
        start: LocalDate = LocalDate.of(2026, 1, 1), end: LocalDate = LocalDate.of(2026, 12, 31)
    ) = AssistancePlanWeeklyBasisDto(
        id, 100 + id, "Klient$id", "Muster$id", archived, institutionId, "Bereich$institutionId", start, end, AssistancePlanHourMode.EXACT, weekly
    )

    private fun set(planId: Long, vararg shares: Pair<Long, Int>): AllocationSet {
        val set = AllocationSet(id = planId, assistancePlanId = planId, validFrom = LocalDate.of(2026, 1, 1))
        shares.forEachIndexed { index, share ->
            set.shares.add(AllocationShare(id = planId * 10 + index, allocationSet = set, employeeId = share.first, percent = share.second))
        }
        return set
    }

    private fun done(planId: Long, employeeId: Long, day: LocalDate, minutes: Int) =
        AssistancePlanEmployeeServiceMinutesDto(planId, employeeId, day.atTime(9, 0), minutes)

    private fun slot(planId: Long, employeeId: Long?, day: LocalDate, from: Int?, minutes: Int = 60) = PlannedServiceOpenSlotDto(
        planId, employeeId, day, from?.let { day.atTime(it, 0) }, from?.let { day.atTime(it, 0).plusMinutes(minutes.toLong()) }
    )

    private fun stubDone(vararg items: AssistancePlanEmployeeServiceMinutesDto) =
        whenever(serviceService.getMinutesWithEmployeeByAssistancePlanIdsAndPeriod(any(), any(), any())).thenReturn(items.toList())

    private fun stubSlots(vararg items: PlannedServiceOpenSlotDto) =
        whenever(plannedServiceService.getOpenSlotsByAssistancePlanIdsAndPeriod(any(), any(), any())).thenReturn(items.toList())

    @BeforeEach
    fun setUp() {
        whenever(accessService.getId()).thenReturn(7)
        whenever(accessService.isLeader(1)).thenReturn(true)
        whenever(institutionService.getAllocationSettingsById(1)).thenReturn(settings())
        whenever(institutionService.getAllocationSettingsById(2)).thenReturn(settings(enabled = false))
        whenever(employeeService.getEmployeeNameById(7, true)).thenReturn(EmployeeNameDto(7, "Anna", "Alt", false))
        whenever(employeeService.getEmployeeNameById(8, true)).thenReturn(EmployeeNameDto(8, "Ben", "Bauer", false))
        whenever(absenceService.getAllEntitiesByYear(2026)).thenReturn(emptyList())
        stubDone()
        stubSlots()
    }

    private fun stubInstitutionPlans(vararg bases: AssistancePlanWeeklyBasisDto, sets: List<AllocationSet>) {
        whenever(assistancePlanPreviewService.getWeeklyBasesByInstitutionId(1)).thenReturn(bases.toList())
        whenever(allocationService.getAllEntitiesByAssistancePlanIds(any())).thenReturn(sets)
    }

    private fun institutionCoverage() =
        (service.getCoverageByInstitutionId(1, LocalDate.of(2026, 3, 12)) as AllocationCoverageResult.Success).coverage

    @Test
    fun institution_comparesDonePlusOpenWithTheTargetPerPersonAndPlan() {
        stubInstitutionPlans(basis(1), sets = listOf(set(1, 7L to 60, 8L to 40)))
        stubDone(done(1, 7, monday, 120), done(1, 8, monday, 240))
        stubSlots(
            slot(1, 7, monday.plusDays(2), 10),
            slot(1, 7, monday.plusDays(3), null),
            slot(1, null, monday.plusDays(2), 14, 90),
            slot(1, 7, monday, 8) // Montag, schon vorbei: verpasst
        )

        val coverage = institutionCoverage()
        val plan = coverage.plans.single()
        val anna = plan.shares.first { it.employeeId == 7L }
        val ben = plan.shares.first { it.employeeId == 8L }

        assertThat(coverage.weekStart).isEqualTo(monday)
        assertThat(coverage.weekEnd).isEqualTo(monday.plusDays(6))
        assertThat(anna.targetMinutes).isEqualTo(360)
        assertThat(anna.doneMinutes).isEqualTo(120)
        assertThat(anna.openMinutes).isEqualTo(60)
        assertThat(anna.openWithoutTimeCount).isEqualTo(1)
        assertThat(anna.differenceMinutes).isEqualTo(-180)
        assertThat(anna.status).isEqualTo(AllocationCoverageStatus.UNDER)
        assertThat(ben.targetMinutes).isEqualTo(240)
        assertThat(ben.differenceMinutes).isEqualTo(0)
        assertThat(ben.status).isEqualTo(AllocationCoverageStatus.OK)
        assertThat(plan.targetMinutes).isEqualTo(600)
        assertThat(plan.doneMinutes).isEqualTo(360)
        assertThat(plan.openMinutes).isEqualTo(150)
        assertThat(plan.unassignedOpenMinutes).isEqualTo(90)
        assertThat(plan.openWithoutTimeCount).isEqualTo(1)
        assertThat(plan.differenceMinutes).isEqualTo(-90)
        assertThat(plan.status).isEqualTo(AllocationCoverageStatus.UNDER)
    }

    @Test
    fun institution_thresholdDecidesWhenADifferenceCounts() {
        whenever(institutionService.getAllocationSettingsById(1)).thenReturn(settings(threshold = 200))
        stubInstitutionPlans(basis(1), sets = listOf(set(1, 7L to 100)))
        stubDone(done(1, 7, monday, 450))

        val plan = institutionCoverage().plans.single()

        assertThat(plan.differenceMinutes).isEqualTo(-150)
        assertThat(plan.status).isEqualTo(AllocationCoverageStatus.OK)
    }

    @Test
    fun institution_absenceShortensTheTargetAndDoesNotCountDoneMinutes() {
        stubInstitutionPlans(basis(1), sets = listOf(set(1, 7L to 100)))
        whenever(absenceService.getAllEntitiesByYear(2026)).thenReturn(listOf(Absence(1, monday.plusDays(4), 7)))
        stubDone(done(1, 7, monday, 100), done(1, 7, monday.plusDays(4), 60))

        val share = institutionCoverage().plans.single().shares.single()

        assertThat(share.targetMinutes).isEqualTo(480)
        assertThat(share.doneMinutes).isEqualTo(100)
    }

    @Test
    fun institution_plansWithoutAllocationAndArchivedClientsAreLeftOut() {
        stubInstitutionPlans(basis(1), basis(2), basis(3, archived = true), sets = listOf(set(1, 7L to 100), set(3, 7L to 100)))

        assertThat(institutionCoverage().plans.map { it.assistancePlanId }).containsExactly(1L)
    }

    @Test
    fun institution_onlyPlansRunningTodayAreShown() {
        // Heute ist Dienstag, der 10. März 2026.
        stubInstitutionPlans(
            basis(1),
            basis(2, start = LocalDate.of(2026, 3, 13)), // startet erst am Freitag der Woche
            basis(3, end = LocalDate.of(2026, 3, 9)), // endete gestern
            sets = listOf(set(1, 7L to 100), set(2, 7L to 100), set(3, 7L to 100))
        )

        assertThat(institutionCoverage().plans.map { it.assistancePlanId }).containsExactly(1L)
    }

    @Test
    fun own_onlyPlansRunningTodayAreShown() {
        whenever(allocationService.getAllEntitiesByEmployeeId(7)).thenReturn(listOf(set(1, 7L to 100), set(2, 7L to 100)))
        whenever(assistancePlanPreviewService.getWeeklyBasesByAssistancePlanIds(any())).thenReturn(
            listOf(basis(1), basis(2, start = LocalDate.of(2026, 3, 13)))
        )

        assertThat(service.getCoverageOfCurrentEmployee(null).single().plans.map { it.assistancePlanId }).containsExactly(1L)
    }

    @Test
    fun institution_leaderOnlyAndOnlyWithAllocationsEnabled() {
        whenever(accessService.isLeader(2)).thenReturn(true)
        whenever(accessService.isLeader(3)).thenReturn(false)
        whenever(institutionService.getAllocationSettingsById(9)).thenReturn(null)
        whenever(accessService.isLeader(9)).thenReturn(true)

        assertThat(service.getCoverageByInstitutionId(3, null)).isEqualTo(AllocationCoverageResult.Forbidden)
        assertThat(service.getCoverageByInstitutionId(2, null)).isEqualTo(AllocationCoverageResult.Disabled)
        assertThat(service.getCoverageByInstitutionId(9, null)).isEqualTo(AllocationCoverageResult.InstitutionNotFound)
    }

    @Test
    fun own_showsOnlyTheOwnShare() {
        whenever(allocationService.getAllEntitiesByEmployeeId(7)).thenReturn(listOf(set(1, 7L to 60, 8L to 40), set(2, 8L to 100)))
        whenever(assistancePlanPreviewService.getWeeklyBasesByAssistancePlanIds(any())).thenReturn(listOf(basis(1), basis(2)))
        stubDone(done(1, 7, monday, 360), done(2, 8, monday, 600))

        val result = service.getCoverageOfCurrentEmployee(null).single()
        val plan = result.plans.single()

        assertThat(result.institutionName).isEqualTo("Bereich1")
        assertThat(plan.assistancePlanId).isEqualTo(1L)
        assertThat(plan.percent).isEqualTo(60)
        assertThat(plan.targetMinutes).isEqualTo(360)
        assertThat(plan.doneMinutes).isEqualTo(360)
        assertThat(plan.status).isEqualTo(AllocationCoverageStatus.OK)
    }

    @Test
    fun own_disabledInstitutionAndNoAllocationsAreEmpty() {
        whenever(allocationService.getAllEntitiesByEmployeeId(7)).thenReturn(listOf(set(1, 7L to 100)))
        whenever(assistancePlanPreviewService.getWeeklyBasesByAssistancePlanIds(any())).thenReturn(listOf(basis(1, institutionId = 2)))
        assertThat(service.getCoverageOfCurrentEmployee(null)).isEmpty()

        whenever(allocationService.getAllEntitiesByEmployeeId(7)).thenReturn(emptyList())
        assertThat(service.getCoverageOfCurrentEmployee(null)).isEmpty()
    }

    @Test
    fun byEmployee_checksTheRightsAndTheEmployee() {
        whenever(accessService.isAdmin()).thenReturn(false)
        whenever(accessService.getLeadingInstitutionIds()).thenReturn(emptyList())
        assertThat(service.getCoverageByEmployeeId(7, null)).isEqualTo(EmployeeCoverageResult.Forbidden)

        whenever(accessService.isAdmin()).thenReturn(true)
        whenever(employeeService.getEmployeeNameById(99, true)).thenReturn(null)
        assertThat(service.getCoverageByEmployeeId(99, null)).isEqualTo(EmployeeCoverageResult.EmployeeNotFound)
    }

    @Test
    fun byEmployee_leaderSeesOnlyLedInstitutions() {
        whenever(accessService.isAdmin()).thenReturn(false)
        whenever(accessService.getLeadingInstitutionIds()).thenReturn(listOf(1L))
        whenever(allocationService.getAllEntitiesByEmployeeId(7)).thenReturn(listOf(set(1, 7L to 100), set(4, 7L to 100)))
        whenever(institutionService.getAllocationSettingsById(5)).thenReturn(settings())
        whenever(assistancePlanPreviewService.getWeeklyBasesByAssistancePlanIds(any())).thenReturn(listOf(basis(1), basis(4, institutionId = 5)))

        val result = service.getCoverageByEmployeeId(7, null) as EmployeeCoverageResult.Success

        assertThat(result.institutions.map { it.institutionId }).containsExactly(1L)
    }

    @Test
    fun weekParameterPicksTheWeekOfAnyDay() {
        stubInstitutionPlans(basis(1), sets = listOf(set(1, 7L to 100)))

        val coverage = (service.getCoverageByInstitutionId(1, LocalDateTime.of(2026, 3, 15, 12, 0).toLocalDate()) as AllocationCoverageResult.Success).coverage

        assertThat(coverage.weekStart).isEqualTo(monday)
    }
}
