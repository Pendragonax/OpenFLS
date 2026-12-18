package de.vinz.openfls.domains.allocations.service

import de.vinz.openfls.domains.absence.entity.Absence
import de.vinz.openfls.domains.absence.service.AbsenceService
import de.vinz.openfls.domains.allocations.dto.AllocationEmployeeStatus
import de.vinz.openfls.domains.allocations.dto.AllocationGranularity
import de.vinz.openfls.domains.allocations.dto.ClientAllocationResult
import de.vinz.openfls.domains.allocations.dto.AllocationOverviewResponse
import de.vinz.openfls.domains.allocations.dto.AllocationOverviewResult
import de.vinz.openfls.domains.allocations.dto.AllocationPlanStatus
import de.vinz.openfls.domains.allocations.dto.AllocationTimelineResponse
import de.vinz.openfls.domains.allocations.dto.AllocationTimelineResult
import de.vinz.openfls.domains.allocations.entity.AllocationSet
import de.vinz.openfls.domains.allocations.entity.AllocationShare
import de.vinz.openfls.domains.assistancePlans.dto.AssistancePlanPhase
import de.vinz.openfls.domains.assistancePlans.dto.AssistancePlanWeeklyBasisDto
import de.vinz.openfls.domains.assistancePlans.entity.AssistancePlanHourMode
import de.vinz.openfls.domains.assistancePlans.service.AssistancePlanPreviewService
import de.vinz.openfls.domains.contingents.entity.Contingent
import de.vinz.openfls.domains.contingents.service.ContingentService
import de.vinz.openfls.domains.employees.dto.EmployeeNameDto
import de.vinz.openfls.domains.employees.entity.Employee
import de.vinz.openfls.domains.employees.service.EmployeeService
import de.vinz.openfls.domains.institutions.dto.InstitutionAllocationSettingsResponse
import de.vinz.openfls.domains.institutions.entity.Institution
import de.vinz.openfls.domains.institutions.service.InstitutionService
import de.vinz.openfls.domains.permissions.service.AccessService
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.mockito.kotlin.any
import org.mockito.kotlin.mock
import org.mockito.kotlin.whenever
import java.time.Clock
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId

class AllocationEvaluationServiceTest {

    private val today = LocalDate.of(2026, 3, 10)
    private val clock: Clock = Clock.fixed(Instant.parse("2026-03-10T08:00:00Z"), ZoneId.of("UTC"))

    private val institutionService: InstitutionService = mock()
    private val accessService: AccessService = mock()
    private val assistancePlanPreviewService: AssistancePlanPreviewService = mock()
    private val allocationService: AllocationService = mock()
    private val contingentService: ContingentService = mock()
    private val absenceService: AbsenceService = mock()
    private val employeeService: EmployeeService = mock()
    private val factorService = AllocationFactorService()

    private val service = AllocationEvaluationService(
        institutionService, accessService, assistancePlanPreviewService, allocationService,
        contingentService, absenceService, employeeService, factorService, clock
    )

    private val institution = Institution(id = 1)

    private fun settings(factor: Boolean = false, threshold: Int = 30, enabled: Boolean = true, vacation: Int = 0, sick: Int = 0) =
        InstitutionAllocationSettingsResponse(enabled, factor, vacation, sick, threshold, 30)

    private fun basis(
        id: Long, weekly: Int, start: LocalDate = LocalDate.of(2026, 1, 1), end: LocalDate = LocalDate.of(2026, 12, 31),
        archived: Boolean = false
    ) = AssistancePlanWeeklyBasisDto(
        id, 100 + id, "Klient$id", "Muster$id", archived, 1, "Bereich", start, end, AssistancePlanHourMode.EXACT, weekly
    )

    private fun contingent(employeeId: Long, weekly: Int) =
        Contingent(id = employeeId, start = LocalDate.of(2026, 1, 1), end = null, weeklyMinutes = weekly,
            employee = Employee(id = employeeId), institution = institution)

    private fun allocationSet(planId: Long, validFrom: LocalDate, vararg shares: Pair<Long, Int>): AllocationSet {
        val set = AllocationSet(id = planId * 100 + validFrom.dayOfYear, assistancePlanId = planId, validFrom = validFrom)
        shares.forEachIndexed { index, share ->
            set.shares.add(AllocationShare(id = set.id * 10 + index, allocationSet = set, employeeId = share.first, percent = share.second))
        }
        return set
    }

    private fun arrange(
        bases: List<AssistancePlanWeeklyBasisDto>,
        sets: List<AllocationSet>,
        contingents: List<Contingent>,
        settings: InstitutionAllocationSettingsResponse = settings()
    ) {
        whenever(institutionService.getAllocationSettingsById(1)).thenReturn(settings)
        whenever(assistancePlanPreviewService.getWeeklyBasesByInstitutionId(1)).thenReturn(bases)
        whenever(allocationService.getAllEntitiesByAssistancePlanIds(any())).thenReturn(sets)
        whenever(contingentService.getAllEntitiesByInstitutionId(1)).thenReturn(contingents)
    }

    @BeforeEach
    fun setUp() {
        whenever(accessService.isLeader(1)).thenReturn(true)
        whenever(employeeService.getEmployeeNameById(7, true)).thenReturn(EmployeeNameDto(7, "Anna", "Alt", false))
        whenever(employeeService.getEmployeeNameById(8, true)).thenReturn(EmployeeNameDto(8, "Bert", "Bauer", false))
        whenever(employeeService.getEmployeeNameById(9, true)).thenReturn(EmployeeNameDto(9, "Cora", "Claus", true))
    }

    private fun overview(): AllocationOverviewResponse =
        (service.getOverviewByInstitutionId(1) as AllocationOverviewResult.Success).overview

    private fun timeline(
        granularity: AllocationGranularity = AllocationGranularity.MONTH, from: LocalDate? = LocalDate.of(2026, 3, 1), periods: Int = 1,
        employeeId: Long? = null
    ): AllocationTimelineResponse =
        (service.getTimelineByInstitutionId(1, granularity, from, periods, employeeId) as AllocationTimelineResult.Success).timeline

    @Test
    fun overview_notLeader_isForbidden() {
        whenever(accessService.isLeader(1)).thenReturn(false)

        assertThat(service.getOverviewByInstitutionId(1)).isEqualTo(AllocationOverviewResult.Forbidden)
    }

    @Test
    fun overview_unknownInstitution_isNotFound() {
        whenever(institutionService.getAllocationSettingsById(1)).thenReturn(null)

        assertThat(service.getOverviewByInstitutionId(1)).isEqualTo(AllocationOverviewResult.InstitutionNotFound)
    }

    @Test
    fun overview_switchedOff_isDisabled() {
        arrange(emptyList(), emptyList(), emptyList(), settings(enabled = false))

        assertThat(service.getOverviewByInstitutionId(1)).isEqualTo(AllocationOverviewResult.Disabled)
    }

    @Test
    fun overview_endedPlans_onlyOnRequest_andNotCounted() {
        arrange(
            bases = listOf(basis(1, 600), basis(2, 600, LocalDate.of(2025, 1, 1), LocalDate.of(2026, 2, 28))),
            sets = listOf(allocationSet(2, LocalDate.of(2025, 1, 1), 7L to 100)),
            contingents = listOf(contingent(7, 1800))
        )

        assertThat(overview().plans.map { it.assistancePlanId }).containsExactly(1L)

        val ended = (service.getOverviewByInstitutionId(1, true) as AllocationOverviewResult.Success).overview
        assertThat(ended.plans.map { it.assistancePlanId }).containsExactly(2L)
        assertThat(ended.plans.single().phase).isEqualTo(AssistancePlanPhase.ENDED)
        assertThat(ended.plans.single().status).isEqualTo(AllocationPlanStatus.ASSIGNED)
        assertThat(ended.summary.plansWithoutAllocation).isEqualTo(1)
        // Beendete Pläne nennen die Personen mit Kontingent im Planzeitraum, laufende nicht.
        assertThat(ended.plans.single().eligibleEmployees.map { it.employeeId }).containsExactly(7L)
        assertThat(overview().plans.single().eligibleEmployees).isEmpty()
    }

    @Test
    fun clientPlans_onlyForLeadersAndOnlyLedInstitutions() {
        whenever(accessService.isAdmin()).thenReturn(false)
        whenever(accessService.getLeadingInstitutionIds()).thenReturn(emptyList())
        assertThat(service.getPlansByClientId(101)).isEqualTo(ClientAllocationResult.Forbidden)

        // Leitung eines anderen Bereichs sieht die Pläne dieser Klient:in nicht
        whenever(accessService.getLeadingInstitutionIds()).thenReturn(listOf(2L))
        whenever(assistancePlanPreviewService.getWeeklyBasesByClientId(101)).thenReturn(listOf(basis(1, 600)))
        whenever(institutionService.getAllocationSettingsById(1)).thenReturn(settings())
        assertThat((service.getPlansByClientId(101) as ClientAllocationResult.Success).plans).isEmpty()
    }

    @Test
    fun clientPlans_listsCurrentAndUpcomingPlansWithAllStands() {
        whenever(accessService.isAdmin()).thenReturn(false)
        whenever(accessService.getLeadingInstitutionIds()).thenReturn(listOf(1L))
        whenever(institutionService.getAllocationSettingsById(1)).thenReturn(settings())
        whenever(allocationService.getAllEntitiesByAssistancePlanIds(any())).thenReturn(
            listOf(allocationSet(1, LocalDate.of(2026, 1, 1), 7L to 100), allocationSet(1, LocalDate.of(2026, 6, 1), 7L to 50, 8L to 50))
        )
        whenever(assistancePlanPreviewService.getWeeklyBasesByClientId(101)).thenReturn(
            listOf(basis(1, 600), basis(2, 300, LocalDate.of(2025, 1, 1), LocalDate.of(2026, 2, 28)))
        )

        val plans = (service.getPlansByClientId(101) as ClientAllocationResult.Success).plans

        assertThat(plans.map { it.assistancePlanId }).containsExactly(1L)
        assertThat(plans.single().currentValidFrom).isEqualTo(LocalDate.of(2026, 1, 1))
        assertThat(plans.single().stands.map { it.validFrom }).containsExactly(LocalDate.of(2026, 1, 1), LocalDate.of(2026, 6, 1))
        assertThat(plans.single().stands[1].shares.map { it.percent }).containsExactlyInAnyOrder(50, 50)
    }

    @Test
    fun overview_planStatusesNoneAssignedInvalid() {
        arrange(
            bases = listOf(basis(1, 600), basis(2, 600), basis(3, 600)),
            sets = listOf(
                allocationSet(2, LocalDate.of(2026, 1, 1), 7L to 100),
                allocationSet(3, LocalDate.of(2026, 1, 1), 7L to 50, 9L to 50) // 9 hat kein Kontingent
            ),
            contingents = listOf(contingent(7, 1800))
        )

        val result = overview()

        assertThat(result.plans.associate { it.assistancePlanId to it.status }).containsExactlyInAnyOrderEntriesOf(
            mapOf(1L to AllocationPlanStatus.NONE, 2L to AllocationPlanStatus.ASSIGNED, 3L to AllocationPlanStatus.INVALID)
        )
        assertThat(result.summary.plansWithoutAllocation).isEqualTo(1)
        assertThat(result.summary.plansInvalid).isEqualTo(1)
        assertThat(result.summary.unallocatedWeeklyMinutes).isEqualTo(600)
    }

    @Test
    fun overview_endedAndArchivedClientPlansAreLeftOut() {
        arrange(
            bases = listOf(basis(1, 600), basis(2, 600, end = today.minusDays(1)), basis(3, 600, archived = true)),
            sets = emptyList(),
            contingents = emptyList()
        )

        assertThat(overview().plans.map { it.assistancePlanId }).containsExactly(1L)
    }

    @Test
    fun overview_employeeStatusUsesThresholdFreeOkOver() {
        arrange(
            bases = listOf(basis(1, 600), basis(2, 600)),
            sets = listOf(
                allocationSet(1, LocalDate.of(2026, 1, 1), 7L to 100),
                allocationSet(2, LocalDate.of(2026, 1, 1), 7L to 100)
            ),
            contingents = listOf(contingent(7, 600), contingent(8, 630), contingent(9, 20))
        )

        val byId = overview().employees.associateBy { it.employeeId }

        assertThat(byId.getValue(7).allocatedApprovedWeeklyMinutes).isEqualTo(1200)
        assertThat(byId.getValue(7).differenceWeeklyMinutes).isEqualTo(-600)
        assertThat(byId.getValue(7).status).isEqualTo(AllocationEmployeeStatus.OVER)
        assertThat(byId.getValue(8).differenceWeeklyMinutes).isEqualTo(630)
        assertThat(byId.getValue(8).status).isEqualTo(AllocationEmployeeStatus.FREE)
        assertThat(byId.getValue(9).status).isEqualTo(AllocationEmployeeStatus.OK) // 20 Min < Schwelle 30
    }

    @Test
    fun overview_differenceExactlyAtThresholdCountsAsFree() {
        arrange(listOf(basis(1, 570)), listOf(allocationSet(1, LocalDate.of(2026, 1, 1), 7L to 100)), listOf(contingent(7, 600)))

        assertThat(overview().employees.single().status).isEqualTo(AllocationEmployeeStatus.FREE)
    }

    @Test
    fun overview_upcomingPlanIsListedButNotCountedAgainstTodaysContingent() {
        arrange(
            bases = listOf(basis(1, 600, start = LocalDate.of(2026, 6, 1))),
            sets = listOf(allocationSet(1, LocalDate.of(2026, 6, 1), 7L to 100)),
            contingents = listOf(contingent(7, 600))
        )

        val result = overview()

        assertThat(result.plans.single().phase).isEqualTo(AssistancePlanPhase.UPCOMING)
        assertThat(result.plans.single().status).isEqualTo(AllocationPlanStatus.ASSIGNED)
        assertThat(result.plans.single().shares.single().percent).isEqualTo(100)
        assertThat(result.employees.single().allocatedApprovedWeeklyMinutes).isEqualTo(0)
        assertThat(result.summary.approvedWeeklyMinutes).isEqualTo(0)
    }

    @Test
    fun overview_laterStandsAreReportedAsUpcomingAndCurrentIsTheOneInForce() {
        arrange(
            bases = listOf(basis(1, 600)),
            sets = listOf(
                allocationSet(1, LocalDate.of(2026, 1, 1), 7L to 100),
                allocationSet(1, LocalDate.of(2026, 5, 1), 8L to 100)
            ),
            contingents = listOf(contingent(7, 600), contingent(8, 600))
        )

        val plan = overview().plans.single()

        assertThat(plan.validFrom).isEqualTo(LocalDate.of(2026, 1, 1))
        assertThat(plan.shares.map { it.employeeId }).containsExactly(7L)
        assertThat(plan.upcoming.map { it.validFrom }).containsExactly(LocalDate.of(2026, 5, 1))
        assertThat(plan.upcoming.single().shares.map { it.employeeId }).containsExactly(8L)
    }

    @Test
    fun overview_standsBeforeTheCurrentOneAreReportedAsEarlier() {
        arrange(
            bases = listOf(basis(1, 600)),
            sets = listOf(
                allocationSet(1, LocalDate.of(2026, 1, 1), 7L to 100),
                allocationSet(1, LocalDate.of(2026, 2, 1), 8L to 100),
                allocationSet(1, LocalDate.of(2026, 5, 1), 7L to 100)
            ),
            contingents = listOf(contingent(7, 600), contingent(8, 600))
        )

        val plan = overview().plans.single()

        assertThat(plan.validFrom).isEqualTo(LocalDate.of(2026, 2, 1))
        assertThat(plan.earlier.map { it.validFrom }).containsExactly(LocalDate.of(2026, 1, 1))
        assertThat(plan.earlier.single().shares.map { it.employeeId }).containsExactly(7L)
        assertThat(plan.upcoming.map { it.validFrom }).containsExactly(LocalDate.of(2026, 5, 1))
    }

    @Test
    fun overview_factorOn_comparesPlannedHoursAndReportsBoth() {
        arrange(
            bases = listOf(basis(1, 600)),
            sets = listOf(allocationSet(1, LocalDate.of(2026, 1, 1), 7L to 100)),
            contingents = listOf(contingent(7, 650)),
            settings = settings(factor = true, vacation = 30, sick = 15)
        )

        val result = overview()
        val plan = result.plans.single()
        val employee = result.employees.single()

        assertThat(result.factor.applied).isTrue()
        assertThat(plan.approvedWeeklyMinutes).isEqualTo(600)
        assertThat(plan.plannedWeeklyMinutes).isEqualTo(Math.round(600 * result.factor.factor).toInt())
        assertThat(plan.plannedWeeklyMinutes).isGreaterThan(650) // ≈ 729: mit Faktor mehr als das Kontingent
        assertThat(employee.allocatedApprovedWeeklyMinutes).isEqualTo(600)
        assertThat(employee.allocatedPlannedWeeklyMinutes).isEqualTo(plan.plannedWeeklyMinutes)
        assertThat(employee.differenceWeeklyMinutes).isEqualTo(650 - plan.plannedWeeklyMinutes)
        assertThat(employee.status).isEqualTo(AllocationEmployeeStatus.OVER)
    }

    @Test
    fun overview_factorOff_plannedEqualsApprovedAndFactorIsNotApplied() {
        arrange(listOf(basis(1, 600)), emptyList(), listOf(contingent(7, 600)))

        val result = overview()

        assertThat(result.factor.applied).isFalse()
        assertThat(result.plans.single().plannedWeeklyMinutes).isEqualTo(600)
    }

    @Test
    fun overview_allocationToArchivedEmployeeIsShownAndMarksPlanInvalid() {
        arrange(
            bases = listOf(basis(1, 600)),
            sets = listOf(allocationSet(1, LocalDate.of(2026, 1, 1), 9L to 100)),
            contingents = emptyList()
        )

        val result = overview()

        assertThat(result.plans.single().status).isEqualTo(AllocationPlanStatus.INVALID)
        assertThat(result.employees.single().archived).isTrue()
        assertThat(result.employees.single().status).isEqualTo(AllocationEmployeeStatus.OVER)
    }

    @Test
    fun timeline_invalidPeriodCount_isInvalidRange() {
        arrange(emptyList(), emptyList(), emptyList())

        assertThat(service.getTimelineByInstitutionId(1, AllocationGranularity.MONTH, null, 0)).isEqualTo(AllocationTimelineResult.InvalidRange)
        assertThat(service.getTimelineByInstitutionId(1, AllocationGranularity.MONTH, null, 61)).isEqualTo(AllocationTimelineResult.InvalidRange)
    }

    @Test
    fun timeline_notLeader_isForbidden() {
        whenever(accessService.isLeader(1)).thenReturn(false)

        assertThat(service.getTimelineByInstitutionId(1, AllocationGranularity.MONTH, null, 3)).isEqualTo(AllocationTimelineResult.Forbidden)
    }

    @Test
    fun timeline_march2026_has22WorkdaysSoWeeklyMinutesTimes4Point4() {
        arrange(
            bases = listOf(basis(1, 600)),
            sets = listOf(allocationSet(1, LocalDate.of(2026, 1, 1), 7L to 100)),
            contingents = listOf(contingent(7, 600))
        )
        whenever(absenceService.getAllEntitiesByYear(2026)).thenReturn(emptyList())

        val period = timeline().periods.single()

        assertThat(period.start).isEqualTo(LocalDate.of(2026, 3, 1))
        assertThat(period.end).isEqualTo(LocalDate.of(2026, 3, 31))
        assertThat(period.approvedMinutes).isEqualTo(2640)
        assertThat(period.contingentMinutes).isEqualTo(2640)
        assertThat(period.allocatedMinutes).isEqualTo(2640)
    }

    @Test
    fun timeline_forOneEmployee_countsOnlyHerContingentAndHerShareOfThePlans() {
        arrange(
            bases = listOf(basis(1, 600)),
            sets = listOf(allocationSet(1, LocalDate.of(2026, 1, 1), 7L to 60, 8L to 40)),
            contingents = listOf(contingent(7, 600), contingent(8, 300))
        )
        whenever(absenceService.getAllEntitiesByYear(2026)).thenReturn(emptyList())

        val period = timeline(employeeId = 8).periods.single()

        // März 2026: 22 Arbeitstage × 120 Min. Plan; 40 % davon und 300 Min. Wochenkontingent (60 Min. am Tag).
        assertThat(period.approvedMinutes).isEqualTo((22 * 120 * 0.4).toInt())
        assertThat(period.allocatedMinutes).isEqualTo(period.approvedMinutes)
        assertThat(period.contingentMinutes).isEqualTo(22 * 60)
    }

    @Test
    fun timeline_yearGranularity_hasOnePeriodPerCalendarYear() {
        arrange(
            bases = listOf(basis(1, 600)),
            sets = listOf(allocationSet(1, LocalDate.of(2026, 1, 1), 7L to 100)),
            contingents = listOf(contingent(7, 600))
        )
        whenever(absenceService.getAllEntitiesByYear(2026)).thenReturn(emptyList())

        val result = timeline(granularity = AllocationGranularity.YEAR, from = LocalDate.of(2026, 6, 15), periods = 1)

        assertThat(result.periods.single().start).isEqualTo(LocalDate.of(2026, 1, 1))
        assertThat(result.periods.single().end).isEqualTo(LocalDate.of(2026, 12, 31))
        assertThat(result.periods).hasSize(1)
    }

    @Test
    fun timeline_subtractsEnteredAbsenceFromContingent() {
        arrange(listOf(basis(1, 600)), emptyList(), listOf(contingent(7, 600)))
        whenever(absenceService.getAllEntitiesByYear(2026))
            .thenReturn(listOf(Absence(absenceDate = LocalDate.of(2026, 3, 10), employeeId = 7)))

        assertThat(timeline().periods.single().contingentMinutes).isEqualTo(2640 - 120)
    }

    @Test
    fun timeline_factorOn_stillComparesApprovedHoursAndUsesPlannedAbsenceForTheFuture() {
        arrange(
            bases = listOf(basis(1, 600)),
            sets = listOf(allocationSet(1, LocalDate.of(2026, 1, 1), 7L to 100)),
            contingents = listOf(contingent(7, 600)),
            settings = settings(factor = true, vacation = 30, sick = 15)
        )
        whenever(absenceService.getAllEntitiesByYear(2026))
            .thenReturn(listOf(Absence(absenceDate = LocalDate.of(2026, 3, 10), employeeId = 7)))

        val period = timeline().periods.single()

        // Der Faktor wirkt nicht in der Zeitreihe: genehmigte Stunden, zugeteilt in genehmigten Stunden.
        assertThat(period.approvedMinutes).isEqualTo(2640)
        assertThat(period.allocatedMinutes).isEqualTo(2640)
        // 10.3. eingetragen (heute), ab 11.3. anteilig die restlichen geplanten Tage.
        assertThat(period.contingentMinutes).isLessThan(2640 - 120)
    }

    @Test
    fun timeline_future_planEndingAndContingentEndingFreeCapacity() {
        arrange(
            bases = listOf(basis(1, 600, end = LocalDate.of(2026, 3, 31))),
            sets = listOf(allocationSet(1, LocalDate.of(2026, 1, 1), 7L to 100)),
            contingents = listOf(contingent(7, 600))
        )
        whenever(absenceService.getAllEntitiesByYear(2026)).thenReturn(emptyList())

        val periods = timeline(from = LocalDate.of(2026, 3, 1), periods = 2).periods

        assertThat(periods[0].allocatedMinutes).isEqualTo(2640)
        assertThat(periods[1].approvedMinutes).isEqualTo(0)
        assertThat(periods[1].allocatedMinutes).isEqualTo(0)
        assertThat(periods[1].contingentMinutes).isGreaterThan(0)
    }

    @Test
    fun timeline_withoutFrom_startsTwoPeriodsBeforeToday() {
        arrange(emptyList(), emptyList(), emptyList())
        whenever(absenceService.getAllEntitiesByYear(2026)).thenReturn(emptyList())

        val periods = timeline(from = null, periods = 9).periods

        assertThat(periods).hasSize(9)
        assertThat(periods.first().start).isEqualTo(LocalDate.of(2026, 1, 1))
        assertThat(periods.last().start).isEqualTo(LocalDate.of(2026, 9, 1))
    }

    @Test
    fun timeline_weeksAndQuartersAlignToPeriodStart() {
        arrange(emptyList(), emptyList(), emptyList())
        whenever(absenceService.getAllEntitiesByYear(2026)).thenReturn(emptyList())

        assertThat(timeline(AllocationGranularity.WEEK, LocalDate.of(2026, 3, 12), 2).periods.map { it.start })
            .containsExactly(LocalDate.of(2026, 3, 9), LocalDate.of(2026, 3, 16))
        assertThat(timeline(AllocationGranularity.QUARTER, LocalDate.of(2026, 5, 20), 2).periods.map { it.start })
            .containsExactly(LocalDate.of(2026, 4, 1), LocalDate.of(2026, 7, 1))
    }
}
