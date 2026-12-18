package de.vinz.openfls.domains.allocations.service

import de.vinz.openfls.common.audit.AuditActorService
import de.vinz.openfls.domains.allocations.dto.AllocationDeleteResult
import de.vinz.openfls.domains.allocations.dto.AllocationHistoryResult
import de.vinz.openfls.domains.allocations.dto.AllocationSaveRequest
import de.vinz.openfls.domains.allocations.dto.AllocationSaveResult
import de.vinz.openfls.domains.allocations.dto.AllocationShareRequest
import de.vinz.openfls.domains.allocations.entity.AllocationAuditAction
import de.vinz.openfls.domains.allocations.entity.AllocationAuditLog
import de.vinz.openfls.domains.allocations.entity.AllocationSet
import de.vinz.openfls.domains.allocations.entity.AllocationShare
import de.vinz.openfls.domains.allocations.repository.AllocationAuditLogRepository
import de.vinz.openfls.domains.allocations.repository.AllocationSetRepository
import de.vinz.openfls.domains.clients.entity.Client
import de.vinz.openfls.domains.assistancePlans.entity.AssistancePlan
import de.vinz.openfls.domains.assistancePlans.service.AssistancePlanService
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
import org.mockito.kotlin.argumentCaptor
import org.mockito.kotlin.mock
import org.mockito.kotlin.never
import org.mockito.kotlin.verify
import org.mockito.kotlin.whenever
import java.time.Clock
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId

class AllocationServiceTest {

    private val today = LocalDate.of(2026, 3, 10)
    private val clock: Clock = Clock.fixed(Instant.parse("2026-03-10T08:00:00Z"), ZoneId.of("UTC"))

    private val allocationSetRepository: AllocationSetRepository = mock()
    private val auditLogRepository: AllocationAuditLogRepository = mock()
    private val assistancePlanService: AssistancePlanService = mock()
    private val institutionService: InstitutionService = mock()
    private val contingentService: ContingentService = mock()
    private val employeeService: EmployeeService = mock()
    private val accessService: AccessService = mock()
    private val auditActorService: AuditActorService = mock()

    private val service = AllocationService(
        allocationSetRepository, auditLogRepository, assistancePlanService, institutionService,
        contingentService, employeeService, accessService, auditActorService, clock
    )

    private val institution = Institution(id = 1)
    private val plan = AssistancePlan(
        id = 5, start = LocalDate.of(2026, 1, 1), end = LocalDate.of(2026, 12, 31), institution = institution
    )

    private fun settings(enabled: Boolean = true) = InstitutionAllocationSettingsResponse(enabled, true, 30, 15, 30, 30)

    private fun contingent(employeeId: Long, end: LocalDate? = null) =
        Contingent(id = employeeId, start = LocalDate.of(2026, 1, 1), end = end, weeklyMinutes = 1200,
            employee = Employee(id = employeeId), institution = institution)

    private fun request(validFrom: LocalDate? = LocalDate.of(2026, 3, 1), vararg shares: Pair<Long, Int>) =
        AllocationSaveRequest(validFrom, shares.map { AllocationShareRequest(it.first, it.second) })

    @BeforeEach
    fun setUp() {
        whenever(assistancePlanService.getEntityById(5)).thenReturn(plan)
        whenever(accessService.isLeader(1)).thenReturn(true)
        whenever(institutionService.getAllocationSettingsById(1)).thenReturn(settings())
        whenever(contingentService.getAllEntitiesByInstitutionId(1)).thenReturn(listOf(contingent(7), contingent(8)))
        whenever(allocationSetRepository.findAllByAssistancePlanIds(listOf(5L))).thenReturn(emptyList())
        whenever(allocationSetRepository.save(any<AllocationSet>())).thenAnswer { it.arguments[0] }
        whenever(auditActorService.currentActor()).thenReturn("Lea Leitung")
        whenever(employeeService.getEmployeeNameById(7, true)).thenReturn(EmployeeNameDto(7, "Anna", "Alt", false))
        whenever(employeeService.getEmployeeNameById(8, true)).thenReturn(EmployeeNameDto(8, "Bert", "Bauer", false))
    }

    private fun stand(validFrom: LocalDate, vararg shares: Pair<Long, Int>): AllocationSet {
        val set = AllocationSet(assistancePlanId = 5, validFrom = validFrom)
        shares.forEach { set.shares.add(AllocationShare(allocationSet = set, employeeId = it.first, percent = it.second)) }
        return set
    }

    @Test
    fun delete_existingStand_removesItAndLogsRemovedPerPerson() {
        val target = stand(LocalDate.of(2026, 3, 1), 7L to 60, 8L to 40)
        whenever(allocationSetRepository.findAllByAssistancePlanIds(listOf(5L)))
            .thenReturn(listOf(stand(LocalDate.of(2026, 1, 1), 7L to 100), target))

        assertThat(service.delete(5, LocalDate.of(2026, 3, 1))).isEqualTo(AllocationDeleteResult.Success)

        verify(allocationSetRepository).delete(target)
        val logs = argumentCaptor<Iterable<AllocationAuditLog>>()
        verify(auditLogRepository).saveAll(logs.capture())
        assertThat(logs.firstValue.map { it.action }).containsOnly(AllocationAuditAction.REMOVED)
        assertThat(logs.firstValue.map { it.beforePercent }).containsExactlyInAnyOrder(60, 40)
        assertThat(logs.firstValue.map { it.validFrom }).containsOnly(LocalDate.of(2026, 3, 1))
    }

    @Test
    fun delete_unknownStand_returnsStandNotFoundAndWritesNothing() {
        whenever(allocationSetRepository.findAllByAssistancePlanIds(listOf(5L)))
            .thenReturn(listOf(stand(LocalDate.of(2026, 1, 1), 7L to 100)))

        assertThat(service.delete(5, LocalDate.of(2026, 3, 1))).isEqualTo(AllocationDeleteResult.StandNotFound)
        verify(allocationSetRepository, never()).delete(any<AllocationSet>())
    }

    @Test
    fun delete_guards_returnTheirResults() {
        whenever(assistancePlanService.getEntityById(5)).thenReturn(null)
        assertThat(service.delete(5, today)).isEqualTo(AllocationDeleteResult.PlanNotFound)

        whenever(assistancePlanService.getEntityById(5)).thenReturn(plan)
        whenever(accessService.isLeader(1)).thenReturn(false)
        assertThat(service.delete(5, today)).isEqualTo(AllocationDeleteResult.Forbidden)

        whenever(accessService.isLeader(1)).thenReturn(true)
        whenever(institutionService.getAllocationSettingsById(1)).thenReturn(settings(enabled = false))
        assertThat(service.delete(5, today)).isEqualTo(AllocationDeleteResult.Disabled)

        whenever(institutionService.getAllocationSettingsById(1)).thenReturn(settings())
        plan.client = Client(archived = true)
        assertThat(service.delete(5, today)).isEqualTo(AllocationDeleteResult.PlanNotEditable)
        verify(allocationSetRepository, never()).delete(any<AllocationSet>())
    }

    @Test
    fun save_unknownPlan_returnsPlanNotFound() {
        whenever(assistancePlanService.getEntityById(5)).thenReturn(null)

        assertThat(service.save(5, request(shares = arrayOf(7L to 100)))).isEqualTo(AllocationSaveResult.PlanNotFound)
    }

    @Test
    fun save_notLeader_returnsForbiddenAndWritesNothing() {
        whenever(accessService.isLeader(1)).thenReturn(false)

        assertThat(service.save(5, request(shares = arrayOf(7L to 100)))).isEqualTo(AllocationSaveResult.Forbidden)
        verify(allocationSetRepository, never()).save(any<AllocationSet>())
    }

    @Test
    fun save_allocationsSwitchedOff_returnsDisabled() {
        whenever(institutionService.getAllocationSettingsById(1)).thenReturn(settings(enabled = false))

        assertThat(service.save(5, request(shares = arrayOf(7L to 100)))).isEqualTo(AllocationSaveResult.Disabled)
    }

    @Test
    fun save_archivedClient_returnsPlanNotEditable() {
        plan.client = Client(archived = true)

        assertThat(service.save(5, request(LocalDate.of(2026, 2, 1), 7L to 100))).isEqualTo(AllocationSaveResult.PlanNotEditable)
    }

    @Test
    fun save_dateOutsidePlanOrMissing_returnsDateOutsidePlan() {
        assertThat(service.save(5, request(LocalDate.of(2025, 12, 31), 7L to 100))).isEqualTo(AllocationSaveResult.DateOutsidePlan)
        assertThat(service.save(5, request(LocalDate.of(2027, 1, 1), 7L to 100))).isEqualTo(AllocationSaveResult.DateOutsidePlan)
        assertThat(service.save(5, request(null, 7L to 100))).isEqualTo(AllocationSaveResult.DateOutsidePlan)
    }

    @Test
    fun save_percentOutsideOneToHundred_returnsInvalidPercent() {
        assertThat(service.save(5, request(shares = arrayOf(7L to 0, 8L to 100)))).isEqualTo(AllocationSaveResult.InvalidPercent)
        assertThat(service.save(5, request(shares = arrayOf(7L to 101)))).isEqualTo(AllocationSaveResult.InvalidPercent)
    }

    @Test
    fun save_sameEmployeeTwice_returnsDuplicateEmployee() {
        assertThat(service.save(5, request(shares = arrayOf(7L to 50, 7L to 50)))).isEqualTo(AllocationSaveResult.DuplicateEmployee)
    }

    @Test
    fun save_sumNot100_returnsSumNot100() {
        assertThat(service.save(5, request(shares = arrayOf(7L to 50, 8L to 49)))).isEqualTo(AllocationSaveResult.SumNot100(99))
        assertThat(service.save(5, request(shares = arrayOf(7L to 60, 8L to 50)))).isEqualTo(AllocationSaveResult.SumNot100(110))
        assertThat(service.save(5, request())).isEqualTo(AllocationSaveResult.SumNot100(0))
    }

    @Test
    fun save_employeeWithoutCurrentContingentOrArchived_returnsEmployeeNotEligible() {
        // 9 hat kein Kontingent (oder ist archiviert und wird von der Abfrage nicht geliefert), 8 ist seit gestern beendet
        whenever(contingentService.getAllEntitiesByInstitutionId(1))
            .thenReturn(listOf(contingent(7), contingent(8, end = today.minusDays(1))))

        val result = service.save(5, request(shares = arrayOf(7L to 40, 8L to 30, 9L to 30)))

        assertThat(result).isEqualTo(AllocationSaveResult.EmployeeNotEligible(listOf(8L, 9L)))
        verify(allocationSetRepository, never()).save(any<AllocationSet>())
    }

    @Test
    fun save_changingExistingStand_keepsUnchangedSharesOfPeopleWithoutContingent() {
        // 9 hat kein Kontingent mehr, sein Anteil im bestehenden Stand bleibt aber unverändert; 7 wird geändert.
        val existing = stand(LocalDate.of(2026, 3, 1), 7L to 50, 9L to 50)
        whenever(allocationSetRepository.findAllByAssistancePlanIds(listOf(5L))).thenReturn(listOf(existing))
        whenever(employeeService.getEmployeeNameById(9, true)).thenReturn(EmployeeNameDto(9, "Cora", "Alt", false))

        val result = service.save(5, request(LocalDate.of(2026, 3, 1), 7L to 40, 9L to 50, 8L to 10))

        assertThat(result).isInstanceOf(AllocationSaveResult.Success::class.java)
        // Ein geänderter Anteil derselben Person braucht dagegen ein gültiges Kontingent.
        assertThat(service.save(5, request(LocalDate.of(2026, 3, 1), 7L to 50, 9L to 30, 8L to 20)))
            .isEqualTo(AllocationSaveResult.EmployeeNotEligible(listOf(9L)))
    }

    @Test
    fun save_contingentEndingTodayIsStillEligible() {
        whenever(contingentService.getAllEntitiesByInstitutionId(1)).thenReturn(listOf(contingent(7, end = today)))

        assertThat(service.save(5, request(shares = arrayOf(7L to 100)))).isInstanceOf(AllocationSaveResult.Success::class.java)
    }

    @Test
    fun save_endedPlan_acceptsPeopleWithContingentInThePlanPeriodOnly() {
        plan.start = LocalDate.of(2025, 1, 1)
        plan.end = LocalDate.of(2025, 12, 31)
        // 8: Kontingent nur im Planzeitraum (jetzt beendet) -> geeignet; 9: beginnt erst nach dem Planende -> nicht geeignet
        val inPeriod = Contingent(id = 8, start = LocalDate.of(2025, 1, 1), end = LocalDate.of(2025, 12, 31), weeklyMinutes = 1200, employee = Employee(id = 8), institution = institution)
        val afterwards = Contingent(id = 9, start = LocalDate.of(2026, 1, 1), end = null, weeklyMinutes = 1200, employee = Employee(id = 9), institution = institution)
        whenever(contingentService.getAllEntitiesByInstitutionId(1)).thenReturn(listOf(inPeriod, afterwards))

        assertThat(service.save(5, request(LocalDate.of(2025, 3, 1), 8L to 100))).isInstanceOf(AllocationSaveResult.Success::class.java)
        assertThat(service.save(5, request(LocalDate.of(2025, 3, 1), 9L to 100))).isEqualTo(AllocationSaveResult.EmployeeNotEligible(listOf(9L)))
    }

    @Test
    fun save_firstStand_createsSetAndLogsAddedPerPerson() {
        val result = service.save(5, request(shares = arrayOf(7L to 60, 8L to 40)))

        assertThat(result).isInstanceOf(AllocationSaveResult.Success::class.java)
        val response = (result as AllocationSaveResult.Success).allocationSet
        assertThat(response.validFrom).isEqualTo(LocalDate.of(2026, 3, 1))
        assertThat(response.shares.map { it.employeeLastName to it.percent }).containsExactly("Alt" to 60, "Bauer" to 40)

        val saved = argumentCaptor<AllocationSet>()
        verify(allocationSetRepository).save(saved.capture())
        assertThat(saved.firstValue.assistancePlanId).isEqualTo(5)
        assertThat(saved.firstValue.shares.map { it.employeeId to it.percent }).containsExactlyInAnyOrder(7L to 60, 8L to 40)

        val logs = argumentCaptor<Iterable<AllocationAuditLog>>()
        verify(auditLogRepository).saveAll(logs.capture())
        assertThat(logs.firstValue.map { it.action }).containsOnly(AllocationAuditAction.ADDED)
        assertThat(logs.firstValue.map { it.employeeName }).containsExactlyInAnyOrder("Anna Alt", "Bert Bauer")
        assertThat(logs.firstValue.map { it.actor }).containsOnly("Lea Leitung")
    }

    @Test
    fun save_sameValidFrom_updatesSharesInPlaceAndLogsChangedRemovedAdded() {
        val existing = AllocationSet(id = 11, assistancePlanId = 5, validFrom = LocalDate.of(2026, 3, 1))
        val share7 = AllocationShare(id = 21, allocationSet = existing, employeeId = 7, percent = 50)
        val share8 = AllocationShare(id = 22, allocationSet = existing, employeeId = 8, percent = 50)
        existing.shares.addAll(listOf(share7, share8))
        whenever(allocationSetRepository.findAllByAssistancePlanIds(listOf(5L))).thenReturn(listOf(existing))
        whenever(contingentService.getAllEntitiesByInstitutionId(1)).thenReturn(listOf(contingent(7), contingent(9)))
        whenever(employeeService.getEmployeeNameById(9, true)).thenReturn(EmployeeNameDto(9, "Cora", "Claus", false))

        val result = service.save(5, request(LocalDate.of(2026, 3, 1), 7L to 70, 9L to 30))

        assertThat(result).isInstanceOf(AllocationSaveResult.Success::class.java)
        assertThat(existing.shares).contains(share7)
        assertThat(share7.percent).isEqualTo(70)
        assertThat(existing.shares.map { it.employeeId }).containsExactlyInAnyOrder(7L, 9L)

        val logs = argumentCaptor<Iterable<AllocationAuditLog>>()
        verify(auditLogRepository).saveAll(logs.capture())
        val byName = logs.firstValue.associateBy { it.employeeName }
        assertThat(byName["Anna Alt"]!!.action).isEqualTo(AllocationAuditAction.CHANGED)
        assertThat(byName["Anna Alt"]!!.beforePercent).isEqualTo(50)
        assertThat(byName["Anna Alt"]!!.afterPercent).isEqualTo(70)
        assertThat(byName["Bert Bauer"]!!.action).isEqualTo(AllocationAuditAction.REMOVED)
        assertThat(byName["Cora Claus"]!!.action).isEqualTo(AllocationAuditAction.ADDED)
    }

    @Test
    fun save_laterStand_comparesWithTheStandThatGaveUntilThen() {
        val earlier = AllocationSet(id = 11, assistancePlanId = 5, validFrom = LocalDate.of(2026, 1, 1))
        earlier.shares.add(AllocationShare(id = 21, allocationSet = earlier, employeeId = 7, percent = 100))
        whenever(allocationSetRepository.findAllByAssistancePlanIds(listOf(5L))).thenReturn(listOf(earlier))

        service.save(5, request(LocalDate.of(2026, 4, 1), 7L to 100))
        verify(auditLogRepository, never()).saveAll(any<Iterable<AllocationAuditLog>>())

        service.save(5, request(LocalDate.of(2026, 5, 1), 7L to 50, 8L to 50))
        val logs = argumentCaptor<Iterable<AllocationAuditLog>>()
        verify(auditLogRepository).saveAll(logs.capture())
        assertThat(logs.firstValue.map { it.action }).containsExactlyInAnyOrder(AllocationAuditAction.CHANGED, AllocationAuditAction.ADDED)
    }

    @Test
    fun getAuditHistory_leader_returnsEntries() {
        whenever(auditLogRepository.findAllByAssistancePlanIdOrderByChangedAtDescIdDesc(5)).thenReturn(emptyList())

        assertThat(service.getAuditHistoryByAssistancePlanId(5)).isEqualTo(AllocationHistoryResult.Success(emptyList()))
    }

    @Test
    fun getAuditHistory_notLeader_returnsForbidden() {
        whenever(accessService.isLeader(1)).thenReturn(false)

        assertThat(service.getAuditHistoryByAssistancePlanId(5)).isEqualTo(AllocationHistoryResult.Forbidden)
    }

    @Test
    fun getAuditHistory_unknownPlan_returnsPlanNotFound() {
        whenever(assistancePlanService.getEntityById(5)).thenReturn(null)

        assertThat(service.getAuditHistoryByAssistancePlanId(5)).isEqualTo(AllocationHistoryResult.PlanNotFound)
    }
}
