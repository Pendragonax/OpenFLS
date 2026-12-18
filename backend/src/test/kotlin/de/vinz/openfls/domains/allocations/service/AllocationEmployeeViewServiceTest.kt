package de.vinz.openfls.domains.allocations.service

import de.vinz.openfls.domains.allocations.dto.EmployeeAllocationResult
import de.vinz.openfls.domains.allocations.entity.AllocationSet
import de.vinz.openfls.domains.allocations.entity.AllocationShare
import de.vinz.openfls.domains.assistancePlans.dto.AssistancePlanPhase
import de.vinz.openfls.domains.assistancePlans.dto.AssistancePlanWeeklyBasisDto
import de.vinz.openfls.domains.assistancePlans.entity.AssistancePlanHourMode
import de.vinz.openfls.domains.assistancePlans.service.AssistancePlanPreviewService
import de.vinz.openfls.domains.allocations.dto.AllocationEmployeeStatus
import de.vinz.openfls.domains.contingents.entity.Contingent
import de.vinz.openfls.domains.contingents.service.ContingentService
import de.vinz.openfls.domains.employees.entity.Employee
import de.vinz.openfls.domains.institutions.entity.Institution
import de.vinz.openfls.domains.employees.dto.EmployeeNameDto
import de.vinz.openfls.domains.employees.service.EmployeeService
import de.vinz.openfls.domains.institutions.dto.InstitutionAllocationSettingsResponse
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

class AllocationEmployeeViewServiceTest {

    private val clock: Clock = Clock.fixed(Instant.parse("2026-03-10T08:00:00Z"), ZoneId.of("UTC"))
    private val allocationService: AllocationService = mock()
    private val assistancePlanPreviewService: AssistancePlanPreviewService = mock()
    private val institutionService: InstitutionService = mock()
    private val employeeService: EmployeeService = mock()
    private val contingentService: ContingentService = mock()
    private val accessService: AccessService = mock()

    private val service = AllocationEmployeeViewService(
        allocationService, assistancePlanPreviewService, institutionService, employeeService, contingentService, accessService,
        AllocationFactorService(), clock
    )

    private fun settings(enabled: Boolean = true, factor: Boolean = false) =
        InstitutionAllocationSettingsResponse(enabled, factor, 30, 15, 30, 30)

    private fun basis(id: Long, institutionId: Long, weekly: Int, end: LocalDate = LocalDate.of(2026, 12, 31), archived: Boolean = false) =
        AssistancePlanWeeklyBasisDto(
            id, 100 + id, "Klient$id", "Muster$id", archived, institutionId, "Bereich$institutionId",
            LocalDate.of(2026, 1, 1), end, AssistancePlanHourMode.EXACT, weekly
        )

    private fun set(planId: Long, vararg shares: Pair<Long, Int>): AllocationSet {
        val set = AllocationSet(id = planId, assistancePlanId = planId, validFrom = LocalDate.of(2026, 1, 1))
        shares.forEachIndexed { index, share ->
            set.shares.add(AllocationShare(id = planId * 10 + index, allocationSet = set, employeeId = share.first, percent = share.second))
        }
        return set
    }

    @BeforeEach
    fun setUp() {
        whenever(accessService.getId()).thenReturn(7)
        whenever(institutionService.getAllocationSettingsById(1)).thenReturn(settings())
        whenever(institutionService.getAllocationSettingsById(2)).thenReturn(settings(enabled = false))
        whenever(employeeService.getEmployeeNameById(7, true)).thenReturn(EmployeeNameDto(7, "Anna", "Alt", false))
    }

    @Test
    fun own_showsOnlyOwnShareWithApprovedAndPlannedMinutes() {
        whenever(allocationService.getAllEntitiesByEmployeeId(7)).thenReturn(listOf(set(1, 7L to 60, 8L to 40)))
        whenever(assistancePlanPreviewService.getWeeklyBasesByAssistancePlanIds(any())).thenReturn(listOf(basis(1, 1, 600)))

        val result = service.getAllocationsOfCurrentEmployee()

        assertThat(result).hasSize(1)
        val plan = result.single().plans.single()
        assertThat(plan.percent).isEqualTo(60)
        assertThat(plan.approvedWeeklyMinutes).isEqualTo(360)
        assertThat(plan.plannedWeeklyMinutes).isEqualTo(360) // Faktor aus
        assertThat(plan.phase).isEqualTo(AssistancePlanPhase.ACTIVE)
    }

    @Test
    fun own_factorOn_plannedIsApprovedTimesFactor() {
        whenever(institutionService.getAllocationSettingsById(1)).thenReturn(settings(factor = true))
        whenever(allocationService.getAllEntitiesByEmployeeId(7)).thenReturn(listOf(set(1, 7L to 100)))
        whenever(assistancePlanPreviewService.getWeeklyBasesByAssistancePlanIds(any())).thenReturn(listOf(basis(1, 1, 120)))

        val result = service.getAllocationsOfCurrentEmployee().single()
        val plan = result.plans.single()

        assertThat(result.factor.applied).isTrue()
        assertThat(plan.approvedWeeklyMinutes).isEqualTo(120)
        assertThat(plan.plannedWeeklyMinutes).isEqualTo(Math.round(120 * result.factor.factor).toInt())
        assertThat(plan.plannedWeeklyMinutes).isBetween(145, 146)
    }

    @Test
    fun own_leavesOutEndedPlansArchivedClientsDisabledInstitutionsAndPlansWithoutOwnShare() {
        whenever(allocationService.getAllEntitiesByEmployeeId(7)).thenReturn(
            listOf(set(1, 7L to 100), set(2, 7L to 100), set(3, 7L to 100), set(4, 7L to 100), set(5, 8L to 100))
        )
        whenever(assistancePlanPreviewService.getWeeklyBasesByAssistancePlanIds(any())).thenReturn(
            listOf(
                basis(1, 1, 600),
                basis(2, 1, 600, end = LocalDate.of(2026, 3, 9)),
                basis(3, 1, 600, archived = true),
                basis(4, 2, 600),
                basis(5, 1, 600)
            )
        )

        val result = service.getAllocationsOfCurrentEmployee()

        assertThat(result.flatMap { it.plans }.map { it.assistancePlanId }).containsExactly(1L)
    }

    @Test
    fun own_noAllocations_isEmpty() {
        whenever(allocationService.getAllEntitiesByEmployeeId(7)).thenReturn(emptyList())

        assertThat(service.getAllocationsOfCurrentEmployee()).isEmpty()
    }

    @Test
    fun byEmployee_notAdminAndNotLeader_isForbidden() {
        whenever(accessService.isAdmin()).thenReturn(false)
        whenever(accessService.getLeadingInstitutionIds()).thenReturn(emptyList())

        assertThat(service.getAllocationsByEmployeeId(7)).isEqualTo(EmployeeAllocationResult.Forbidden)
    }

    @Test
    fun byEmployee_unknownEmployee_isNotFound() {
        whenever(accessService.isAdmin()).thenReturn(true)
        whenever(employeeService.getEmployeeNameById(99, true)).thenReturn(null)

        assertThat(service.getAllocationsByEmployeeId(99)).isEqualTo(EmployeeAllocationResult.EmployeeNotFound)
    }

    @Test
    fun byEmployee_leaderSeesOnlyTheirInstitutions() {
        whenever(institutionService.getAllocationSettingsById(2)).thenReturn(settings())
        whenever(accessService.isAdmin()).thenReturn(false)
        whenever(accessService.getLeadingInstitutionIds()).thenReturn(listOf(1))
        whenever(allocationService.getAllEntitiesByEmployeeId(7)).thenReturn(listOf(set(1, 7L to 100), set(4, 7L to 100)))
        whenever(assistancePlanPreviewService.getWeeklyBasesByAssistancePlanIds(any())).thenReturn(listOf(basis(1, 1, 600), basis(4, 2, 600)))

        val result = service.getAllocationsByEmployeeId(7) as EmployeeAllocationResult.Success

        assertThat(result.institutions.map { it.institutionId }).containsExactly(1L)
    }

    @Test
    fun byEmployee_adminSeesAllInstitutionsWithAllocationsOn() {
        whenever(institutionService.getAllocationSettingsById(2)).thenReturn(settings())
        whenever(accessService.isAdmin()).thenReturn(true)
        whenever(allocationService.getAllEntitiesByEmployeeId(7)).thenReturn(listOf(set(1, 7L to 100), set(4, 7L to 100)))
        whenever(assistancePlanPreviewService.getWeeklyBasesByAssistancePlanIds(any())).thenReturn(listOf(basis(1, 1, 600), basis(4, 2, 600)))

        val result = service.getAllocationsByEmployeeId(7) as EmployeeAllocationResult.Success

        assertThat(result.institutions.map { it.institutionId }).containsExactly(1L, 2L)
    }

    private fun contingent(institutionId: Long, weekly: Int, start: LocalDate = LocalDate.of(2026, 1, 1), end: LocalDate? = null) =
        Contingent(id = institutionId * 10, start = start, end = end, weeklyMinutes = weekly, employee = Employee(id = 7),
            institution = Institution(id = institutionId, name = "Bereich$institutionId"))

    @Test
    fun own_reportsContingentAllocatedAndStatusOfTheInstitution() {
        whenever(allocationService.getAllEntitiesByEmployeeId(7)).thenReturn(listOf(set(1, 7L to 100)))
        whenever(assistancePlanPreviewService.getWeeklyBasesByAssistancePlanIds(any())).thenReturn(listOf(basis(1, 1, 600)))
        whenever(contingentService.getAllEntitiesByEmployeeId(7, true)).thenReturn(listOf(contingent(1, 1500)))

        val result = service.getAllocationsOfCurrentEmployee().single()

        assertThat(result.contingentWeeklyMinutes).isEqualTo(1500)
        assertThat(result.allocatedApprovedWeeklyMinutes).isEqualTo(600)
        assertThat(result.differenceWeeklyMinutes).isEqualTo(900)
        assertThat(result.status).isEqualTo(AllocationEmployeeStatus.FREE)
    }

    @Test
    fun own_overAllocated_isOver() {
        whenever(allocationService.getAllEntitiesByEmployeeId(7)).thenReturn(listOf(set(1, 7L to 100)))
        whenever(assistancePlanPreviewService.getWeeklyBasesByAssistancePlanIds(any())).thenReturn(listOf(basis(1, 1, 600)))
        whenever(contingentService.getAllEntitiesByEmployeeId(7, true)).thenReturn(listOf(contingent(1, 300)))

        val result = service.getAllocationsOfCurrentEmployee().single()

        assertThat(result.differenceWeeklyMinutes).isEqualTo(-300)
        assertThat(result.status).isEqualTo(AllocationEmployeeStatus.OVER)
    }

    @Test
    fun own_institutionWithContingentButWithoutAllocationIsListedWithEverythingFree() {
        whenever(allocationService.getAllEntitiesByEmployeeId(7)).thenReturn(emptyList())
        whenever(contingentService.getAllEntitiesByEmployeeId(7, true)).thenReturn(
            listOf(contingent(1, 600), contingent(2, 600), contingent(1, 600, start = LocalDate.of(2027, 1, 1)))
        )

        val result = service.getAllocationsOfCurrentEmployee()

        // Bereich 2 hat die Zuteilungen ausgeschaltet; das Kontingent ab 2027 gilt heute nicht.
        assertThat(result.map { it.institutionId }).containsExactly(1L)
        assertThat(result.single().plans).isEmpty()
        assertThat(result.single().contingentWeeklyMinutes).isEqualTo(600)
        assertThat(result.single().status).isEqualTo(AllocationEmployeeStatus.FREE)
    }
}
